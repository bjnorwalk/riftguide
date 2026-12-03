import { describe, expect, it, vi } from 'vitest';
import {
  buildVercelAllowedOrigins,
  createRiotProxy,
  isSafeRiotIdPart,
  resolveRequestPathname,
  resolveRouting
} from '../server/riotProxyCore.mjs';

function mockJsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body))
  } as Response;
}

describe('riotProxyCore helpers', () => {
  it('validates safe Riot ID parts and rejects path/script characters', () => {
    expect(isSafeRiotIdPart('Ahri Main')).toBe(true);
    expect(isSafeRiotIdPart('NA1')).toBe(true);
    expect(isSafeRiotIdPart('Hide_on-bush.1')).toBe(true);
    expect(isSafeRiotIdPart('')).toBe(false);
    expect(isSafeRiotIdPart('../admin')).toBe(false);
    expect(isSafeRiotIdPart('bad<script>')).toBe(false);
    expect(isSafeRiotIdPart('a'.repeat(33))).toBe(false);
  });

  it('resolves platform/regional routing and rejects unsupported regions', () => {
    expect(resolveRouting({ regionParam: 'euw1' })).toEqual({
      platformRouting: 'euw1',
      regionalRouting: 'europe',
      accountRouting: 'europe'
    });
    expect(resolveRouting({ regionParam: 'kr' })).toEqual({
      platformRouting: 'kr',
      regionalRouting: 'asia',
      accountRouting: 'asia'
    });
    expect(resolveRouting({ regionParam: 'oc1' })).toEqual({
      platformRouting: 'oc1',
      regionalRouting: 'sea',
      accountRouting: 'asia'
    });
    expect(resolveRouting({ regionParam: 'mars1' }).error).toContain('Invalid Riot region');
    expect(resolveRouting({ regionalParam: 'pluto' }).error).toContain('Invalid Riot regional routing');
  });

  it('normalizes both direct paths and Vercel rewrite route query paths', () => {
    expect(resolveRequestPathname(new URL('https://riftguide.app/api/riot/profile?gameName=Ahri'))).toBe('/api/riot/profile');
    expect(resolveRequestPathname(new URL('https://riftguide.app/api/riot?route=riot/profile&gameName=Ahri'))).toBe('/api/riot/profile');
    expect(resolveRequestPathname(new URL('https://riftguide.app/api/riot?route=health'))).toBe('/api/health');
    expect(resolveRequestPathname(new URL('https://riftguide.app/api/riot?route=riot/compliance'))).toBe('/api/riot/compliance');
  });

  it('builds Vercel CORS origins from deployment env vars when RIOT_ALLOWED_ORIGINS is unset', () => {
    const inferred = buildVercelAllowedOrigins({
      VERCEL_URL: 'riftguide-preview.vercel.app',
      VERCEL_PROJECT_PRODUCTION_URL: 'riftguide.vercel.app'
    });
    expect(inferred.allowSameHostOrigin).toBe(true);
    expect(inferred.allowedOrigins).toContain('https://riftguide-preview.vercel.app');
    expect(inferred.allowedOrigins).toContain('https://riftguide.vercel.app');

    const explicit = buildVercelAllowedOrigins({
      RIOT_ALLOWED_ORIGINS: 'https://custom.example.com'
    });
    expect(explicit.allowSameHostOrigin).toBe(false);
    expect(explicit.allowedOrigins).toEqual(['https://custom.example.com']);
  });
});

describe('createRiotProxy', () => {
  it('returns graceful 503 JSON when RIOT_API_KEY is unset without crashing', async () => {
    const proxy = createRiotProxy({ apiKey: '', mode: 'serverless' });

    const profileRes = await proxy.handleRequest({
      method: 'GET',
      url: '/api/riot/profile?gameName=Faker&tagLine=KR1'
    });
    expect(profileRes.status).toBe(503);
    expect(profileRes.headers['Cache-Control']).toBe('no-store');
    expect(profileRes.body).toEqual({
      error: 'Riot API proxy is not configured (missing RIOT_API_KEY).',
      configured: false
    });

    const leaderboardRes = await proxy.handleRequest({
      method: 'GET',
      url: '/api/riot?route=riot/leaderboard&queue=RANKED_SOLO_5x5'
    });
    expect(leaderboardRes.status).toBe(503);
    expect(leaderboardRes.body).toEqual({
      error: 'Riot API proxy is not configured (missing RIOT_API_KEY).',
      configured: false
    });
  });

  it('serves /api/health and /api/riot/compliance with accurate configuration status', async () => {
    const unconfiguredProxy = createRiotProxy({ apiKey: '', mode: 'serverless' });
    const unconfiguredHealth = await unconfiguredProxy.handleRequest({
      method: 'GET',
      url: '/api/riot?route=health'
    });
    expect(unconfiguredHealth.status).toBe(200);
    expect(unconfiguredHealth.body).toMatchObject({
      ok: true,
      configured: false,
      mode: 'serverless',
      apiKeyInBrowser: false
    });

    const configuredProxy = createRiotProxy({
      apiKey: 'RGAPI-test-key',
      mode: 'local',
      regionalRouting: 'europe',
      platformRouting: 'euw1'
    });
    const health = await configuredProxy.handleRequest({
      method: 'GET',
      url: '/api/health'
    });
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({
      ok: true,
      configured: true,
      mode: 'local',
      regionalRouting: 'europe',
      platformRouting: 'euw1'
    });

    const compliance = await configuredProxy.handleRequest({
      method: 'GET',
      url: '/api/riot/compliance'
    });
    expect(compliance.status).toBe(200);
    expect(compliance.body).toMatchObject({
      product: 'RiftGuide',
      configured: true
    });
  });

  it('returns 404 for unknown routes and 405 for unsupported HTTP methods', async () => {
    const proxy = createRiotProxy({ apiKey: 'RGAPI-test-key' });

    const notFound = await proxy.handleRequest({
      method: 'GET',
      url: '/api/riot/unknown-endpoint'
    });
    expect(notFound.status).toBe(404);
    expect(notFound.body).toEqual({ error: 'Not found.' });

    const vercelNotFound = await proxy.handleRequest({
      method: 'GET',
      url: '/api/riot?route=riot/does-not-exist'
    });
    expect(vercelNotFound.status).toBe(404);

    const methodNotAllowed = await proxy.handleRequest({
      method: 'POST',
      url: '/api/riot/profile'
    });
    expect(methodNotAllowed.status).toBe(405);
    expect(methodNotAllowed.body).toEqual({ error: 'Method not allowed.' });
  });

  it('validates Riot ID, region, regional routing, and queue inputs before calling Riot API', async () => {
    const fetchSpy = vi.fn();
    const proxy = createRiotProxy({
      apiKey: 'RGAPI-test-key',
      fetchImpl: fetchSpy as unknown as typeof fetch
    });

    const missingParams = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Ahri'
    });
    expect(missingParams.status).toBe(400);
    expect(missingParams.body).toEqual({ error: 'gameName and tagLine are required.' });

    const unsafeId = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Ahri/../hack&tagLine=NA1'
    });
    expect(unsafeId.status).toBe(400);
    expect(unsafeId.body).toEqual({ error: 'Riot ID contains unsupported characters.' });

    const badRegion = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Ahri&tagLine=NA1&region=evil.com'
    });
    expect(badRegion.status).toBe(400);
    expect((badRegion.body as { error: string }).error).toContain('Invalid Riot region');

    const badQueue = await proxy.handleRequest({
      url: '/api/riot/leaderboard?queue=FAKE_QUEUE'
    });
    expect(badQueue.status).toBe(400);
    expect((badQueue.body as { error: string }).error).toContain('Invalid queue');

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('enforces CORS allowlist and supports OPTIONS preflight and serverless same-host origins', async () => {
    const proxy = createRiotProxy({
      apiKey: 'RGAPI-test-key',
      allowedOrigins: ['https://riftguide.example.com']
    });

    const denied = await proxy.handleRequest({
      method: 'GET',
      url: '/api/health',
      headers: { origin: 'https://evil.example.net' }
    });
    expect(denied.status).toBe(403);
    expect(denied.headers['Access-Control-Allow-Origin']).toBeUndefined();
    expect(denied.body).toEqual({ error: 'Origin is not allowed for this Riot API proxy.' });

    const deniedPreflight = await proxy.handleRequest({
      method: 'OPTIONS',
      url: '/api/riot/profile',
      headers: { origin: 'https://evil.example.net' }
    });
    expect(deniedPreflight.status).toBe(403);

    const allowedPreflight = await proxy.handleRequest({
      method: 'OPTIONS',
      url: '/api/riot/profile',
      headers: { origin: 'https://riftguide.example.com' }
    });
    expect(allowedPreflight.status).toBe(204);
    expect(allowedPreflight.headers['Access-Control-Allow-Origin']).toBe('https://riftguide.example.com');
    expect(allowedPreflight.headers['Vary']).toBe('Origin');

    const serverlessProxy = createRiotProxy({
      apiKey: 'RGAPI-test-key',
      mode: 'serverless',
      allowedOrigins: ['http://127.0.0.1:5174'],
      allowSameHostOrigin: true
    });
    const sameHost = await serverlessProxy.handleRequest({
      method: 'GET',
      url: '/api/health',
      headers: {
        host: 'riftguide.vercel.app',
        origin: 'https://riftguide.vercel.app'
      }
    });
    expect(sameHost.status).toBe(200);
    expect(sameHost.headers['Access-Control-Allow-Origin']).toBe('https://riftguide.vercel.app');
  });

  it('performs mocked Riot profile round-trip and serves subsequent hits from in-memory cache', async () => {
    let clock = 1_700_000_000_000;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string> | undefined;
      expect(headers?.['X-Riot-Token']).toBe('RGAPI-live-test');

      if (url.includes('/riot/account/v1/accounts/by-riot-id/')) {
        expect(url).toContain('https://europe.api.riotgames.com/');
        return mockJsonResponse({ gameName: 'Caps', tagLine: 'EUW', puuid: 'puuid-123' });
      }
      if (url.includes('/lol/match/v5/matches/by-puuid/puuid-123/ids')) {
        return mockJsonResponse(['EUW1_1001']);
      }
      if (url.endsWith('/lol/match/v5/matches/EUW1_1001')) {
        return mockJsonResponse({
          info: {
            gameMode: 'CLASSIC',
            queueId: 420,
            gameDuration: 1800,
            gameCreation: 1700000000000,
            participants: [
              {
                participantId: 1,
                puuid: 'puuid-123',
                championName: 'Ahri',
                championId: 103,
                teamPosition: 'MIDDLE',
                win: true,
                kills: 8,
                deaths: 2,
                assists: 7,
                champLevel: 16,
                goldEarned: 13200,
                totalMinionsKilled: 210,
                neutralMinionsKilled: 12,
                totalDamageDealtToChampions: 28500,
                totalDamageTaken: 14100,
                visionScore: 26,
                wardsPlaced: 9,
                wardsKilled: 3,
                summoner1Id: 4,
                summoner2Id: 12,
                item0: 6655,
                item1: 3020,
                item2: 4645,
                item3: 0,
                item4: 0,
                item5: 0,
                item6: 3340,
                perks: {
                  styles: [
                    { style: 8100, selections: [{ perk: 8112 }] },
                    { style: 8200, selections: [{ perk: 8226 }] }
                  ]
                },
                challenges: { kda: 7.5, damagePerMinute: 950 }
              }
            ]
          }
        });
      }
      if (url.endsWith('/lol/match/v5/matches/EUW1_1001/timeline')) {
        return mockJsonResponse({
          info: {
            frames: [
              {
                timestamp: 840_000,
                participantFrames: {
                  1: {
                    totalGold: 5400,
                    currentGold: 350,
                    level: 10,
                    minionsKilled: 112,
                    jungleMinionsKilled: 4
                  }
                },
                events: [
                  { type: 'ITEM_PURCHASED', participantId: 1, itemId: 6655, timestamp: 720_000 }
                ]
              }
            ]
          }
        });
      }
      if (url.includes('/lol/summoner/v4/summoners/by-puuid/')) {
        expect(url).toContain('https://euw1.api.riotgames.com/');
        return mockJsonResponse({ id: 'sum-1', profileIconId: 29, summonerLevel: 412 });
      }
      if (url.includes('/lol/champion-mastery/v4/')) {
        return mockJsonResponse([
          { championId: 103, championLevel: 10, championPoints: 245000, lastPlayTime: 1700000000000 }
        ]);
      }
      if (url.includes('/lol/league/v4/entries/by-summoner/sum-1')) {
        return mockJsonResponse([
          { queueType: 'RANKED_SOLO_5x5', tier: 'CHALLENGER', rank: 'I', leaguePoints: 1120, wins: 120, losses: 80 }
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const proxy = createRiotProxy({
      apiKey: 'RGAPI-live-test',
      mode: 'serverless',
      cacheTtlMs: { profile: 30_000 },
      fetchImpl: fetchMock as unknown as typeof fetch,
      now: () => clock
    });

    const first = await proxy.handleRequest({
      url: '/api/riot?route=riot/profile&gameName=Caps&tagLine=EUW&region=euw1&count=1'
    });
    expect(first.status).toBe(200);
    expect(first.headers['Cache-Control']).toBe('no-store');
    expect(first.headers['X-Riot-Cache']).toBe('MISS');
    expect(first.body).toMatchObject({
      account: { gameName: 'Caps', tagLine: 'EUW', puuid: 'puuid-123' },
      platformRouting: 'euw1',
      regionalRouting: 'europe',
      championSummary: [{ championName: 'Ahri', games: 1, wins: 1, winRate: 100 }],
      modeSummary: [{ gameMode: 'CLASSIC', games: 1, wins: 1, losses: 0, winRate: 100 }]
    });
    const firstFetchCount = fetchMock.mock.calls.length;
    expect(firstFetchCount).toBe(7);

    // Second request within TTL returns cached result without touching Riot API.
    clock += 10_000;
    const second = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Caps&tagLine=EUW&region=euw1&count=1'
    });
    expect(second.status).toBe(200);
    expect(second.headers['X-Riot-Cache']).toBe('HIT');
    expect(fetchMock.mock.calls.length).toBe(firstFetchCount);

    // After TTL expiration, fetches fresh data again.
    clock += 25_000;
    const third = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Caps&tagLine=EUW&region=euw1&count=1'
    });
    expect(third.status).toBe(200);
    expect(third.headers['X-Riot-Cache']).toBe('MISS');
    expect(fetchMock.mock.calls.length).toBe(firstFetchCount * 2);
  });

  it('caches public leaderboard responses in memory with edge-friendly Cache-Control headers', async () => {
    const fetchMock = vi.fn(async () =>
      mockJsonResponse({
        queue: 'RANKED_SOLO_5x5',
        tier: 'CHALLENGER',
        name: "Ahri's Foxes",
        entries: [
          { summonerId: 's2', puuid: 'p2', leaguePoints: 900, wins: 60, losses: 40, veteran: false, freshBlood: false, hotStreak: false },
          { summonerId: 's1', puuid: 'p1', leaguePoints: 1250, wins: 80, losses: 20, veteran: true, freshBlood: false, hotStreak: true }
        ]
      })
    );

    const proxy = createRiotProxy({
      apiKey: 'RGAPI-live-test',
      mode: 'serverless',
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    const first = await proxy.handleRequest({
      url: '/api/riot/leaderboard?queue=RANKED_SOLO_5x5&limit=2'
    });
    expect(first.status).toBe(200);
    expect(first.headers['Cache-Control']).toContain('s-maxage=300');
    expect(first.headers['X-Riot-Cache']).toBe('MISS');
    expect((first.body as { entries: Array<{ summonerId: string; winRate: number }> }).entries).toEqual([
      expect.objectContaining({ summonerId: 's1', leaguePoints: 1250, winRate: 80 }),
      expect.objectContaining({ summonerId: 's2', leaguePoints: 900, winRate: 60 })
    ]);

    const second = await proxy.handleRequest({
      url: '/api/riot/leaderboard?queue=RANKED_SOLO_5x5&limit=2'
    });
    expect(second.status).toBe(200);
    expect(second.headers['X-Riot-Cache']).toBe('HIT');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('aggregates high-elo builds and respects aggregate cache and refresh=true bypass', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/challengerleagues/by-queue/')) {
        return mockJsonResponse({
          queue: 'RANKED_SOLO_5x5',
          tier: 'CHALLENGER',
          name: 'Challenger',
          entries: [
            { summonerId: 's1', puuid: 'p1', leaguePoints: 1200, wins: 70, losses: 30, veteran: false, freshBlood: false, hotStreak: true }
          ]
        });
      }
      if (url.includes('/lol/match/v5/matches/by-puuid/p1/ids')) {
        return mockJsonResponse(['NA1_9001']);
      }
      if (url.endsWith('/lol/match/v5/matches/NA1_9001')) {
        return mockJsonResponse({
          info: {
            gameDuration: 1900,
            teams: [{ bans: [{ championId: 103 }] }],
            participants: [
              {
                championName: 'Ahri',
                championId: 103,
                teamPosition: 'MIDDLE',
                win: true,
                kills: 10,
                deaths: 2,
                assists: 8,
                totalDamageDealtToChampions: 32000,
                goldEarned: 14500,
                summoner1Id: 4,
                summoner2Id: 12,
                item0: 6655,
                item1: 3020,
                item2: 4645,
                item3: 0,
                item4: 0,
                item5: 0,
                perks: { styles: [{ selections: [{ perk: 8112 }] }] }
              }
            ]
          }
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const proxy = createRiotProxy({
      apiKey: 'RGAPI-live-test',
      mode: 'serverless',
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    const highElo = await proxy.handleRequest({
      url: '/api/riot/high-elo-builds?queue=RANKED_SOLO_5x5&limit=1&matchCount=1'
    });
    expect(highElo.status).toBe(200);
    expect(highElo.headers['Cache-Control']).toContain('s-maxage=300');
    expect(highElo.body).toMatchObject({
      sampledMatches: 1,
      builds: [expect.objectContaining({ championName: 'Ahri', role: 'MIDDLE', games: 1, winRate: 100 })]
    });

    const agg1 = await proxy.handleRequest({
      url: '/api/riot/aggregate-builds?queue=RANKED_SOLO_5x5&limit=1&matchCount=1'
    });
    expect(agg1.status).toBe(200);
    expect((agg1.body as { cacheHit: boolean; rows: Array<{ championName: string; role: string }> })).toMatchObject({
      cacheHit: false,
      rows: [expect.objectContaining({ championName: 'Ahri', role: 'Mid' })]
    });

    const callsAfterFirstAgg = fetchMock.mock.calls.length;
    const agg2 = await proxy.handleRequest({
      url: '/api/riot/aggregate-builds?queue=RANKED_SOLO_5x5&limit=1&matchCount=1'
    });
    expect(agg2.status).toBe(200);
    expect(agg2.headers['X-Riot-Cache']).toBe('HIT');
    expect((agg2.body as { cacheHit: boolean }).cacheHit).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirstAgg);

    const aggRefresh = await proxy.handleRequest({
      url: '/api/riot/aggregate-builds?queue=RANKED_SOLO_5x5&limit=1&matchCount=1&refresh=true'
    });
    expect(aggRefresh.status).toBe(200);
    expect(aggRefresh.headers['Cache-Control']).toBe('no-store');
    expect(aggRefresh.headers['X-Riot-Cache']).toBe('MISS');
    expect((aggRefresh.body as { cacheHit: boolean }).cacheHit).toBe(false);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsAfterFirstAgg);
  });

  it('enforces per-client rate limiting and maps upstream Riot errors cleanly', async () => {
    let clock = 1_700_000_000_000;
    const fetchMock = vi.fn(async () => mockJsonResponse('Not found', 404));

    const proxy = createRiotProxy({
      apiKey: 'RGAPI-live-test',
      proxyWindowMs: 60_000,
      proxyMaxRequests: 2,
      fetchImpl: fetchMock as unknown as typeof fetch,
      now: () => clock
    });

    const first = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Missing&tagLine=NA1',
      clientId: 'client-a'
    });
    expect(first.status).toBe(404);
    expect((first.body as { error: string }).error).toContain('Riot API 404');

    const second = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Missing&tagLine=NA1',
      clientId: 'client-a'
    });
    expect(second.status).toBe(404);

    const rateLimited = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Missing&tagLine=NA1',
      clientId: 'client-a'
    });
    expect(rateLimited.status).toBe(429);

    // After rate window elapses, requests are allowed again.
    clock += 61_000;
    const recovered = await proxy.handleRequest({
      url: '/api/riot/profile?gameName=Missing&tagLine=NA1',
      clientId: 'client-a'
    });
    expect(recovered.status).toBe(404);
  });

  it('writes status, headers, and serialized JSON via nodeHandler', async () => {
    const proxy = createRiotProxy({ apiKey: '', mode: 'serverless' });
    let capturedStatus = 0;
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = '';

    await proxy.nodeHandler(
      {
        method: 'GET',
        url: '/api/riot?route=health',
        headers: { host: 'riftguide.vercel.app' },
        socket: { remoteAddress: '127.0.0.1' }
      },
      {
        writeHead(status, headers) {
          capturedStatus = status;
          capturedHeaders = headers;
        },
        end(body) {
          capturedBody = body ?? '';
        }
      }
    );

    expect(capturedStatus).toBe(200);
    expect(capturedHeaders['Content-Type']).toContain('application/json');
    expect(JSON.parse(capturedBody)).toMatchObject({ ok: true, configured: false, mode: 'serverless' });
  });
});
