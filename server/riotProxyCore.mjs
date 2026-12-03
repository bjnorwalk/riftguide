import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export const PLATFORM_TO_REGIONAL = {
  na1: 'americas',
  br1: 'americas',
  la1: 'americas',
  la2: 'americas',
  euw1: 'europe',
  eun1: 'europe',
  tr1: 'europe',
  ru: 'europe',
  kr: 'asia',
  jp1: 'asia',
  oc1: 'sea'
};

export const VALID_PLATFORM_ROUTINGS = new Set(Object.keys(PLATFORM_TO_REGIONAL));
export const VALID_REGIONAL_ROUTINGS = new Set(['americas', 'europe', 'asia', 'sea']);
export const VALID_QUEUES = new Set(['RANKED_SOLO_5x5', 'RANKED_FLEX_SR', 'RANKED_FLEX_TT']);

const DEFAULT_LOCAL_ORIGINS = ['http://127.0.0.1:5174', 'http://localhost:5174'];
const DEFAULT_CACHE_TTLS = {
  profile: 60_000,
  leaderboard: 300_000,
  highElo: 600_000,
  aggregate: 900_000
};
const MAX_CACHE_ENTRIES = 200;

export class RiotApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'RiotApiError';
    this.status = status;
  }
}

export function isSafeRiotIdPart(value) {
  return typeof value === 'string' && value.length >= 1 && value.length <= 32 && /^[\p{L}\p{N} _.-]+$/u.test(value);
}

export function parseAllowedOrigins(value, fallback = DEFAULT_LOCAL_ORIGINS) {
  if (Array.isArray(value)) {
    return value.map((origin) => String(origin).trim()).filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
  return [...fallback];
}

export function resolveRouting({
  regionParam,
  regionalParam,
  defaultPlatform = 'na1',
  defaultRegional = 'americas'
} = {}) {
  const normalizedDefaultPlatform = String(defaultPlatform || 'na1').trim().toLowerCase();
  const normalizedDefaultRegional = String(defaultRegional || 'americas').trim().toLowerCase();

  let platformRouting = VALID_PLATFORM_ROUTINGS.has(normalizedDefaultPlatform) ? normalizedDefaultPlatform : 'na1';
  let regionalRouting = VALID_REGIONAL_ROUTINGS.has(normalizedDefaultRegional) ? normalizedDefaultRegional : 'americas';

  if (regionParam !== null && regionParam !== undefined && String(regionParam).trim() !== '') {
    const candidate = String(regionParam).trim().toLowerCase();
    if (!VALID_PLATFORM_ROUTINGS.has(candidate)) {
      return {
        error: `Invalid Riot region "${regionParam}". Supported regions: ${[...VALID_PLATFORM_ROUTINGS].join(', ')}.`
      };
    }
    platformRouting = candidate;
    if (!regionalParam) {
      regionalRouting = PLATFORM_TO_REGIONAL[candidate];
    }
  }

  if (regionalParam !== null && regionalParam !== undefined && String(regionalParam).trim() !== '') {
    const candidate = String(regionalParam).trim().toLowerCase();
    if (!VALID_REGIONAL_ROUTINGS.has(candidate)) {
      return {
        error: `Invalid Riot regional routing "${regionalParam}". Supported values: ${[...VALID_REGIONAL_ROUTINGS].join(', ')}.`
      };
    }
    regionalRouting = candidate;
  }

  // Riot Account-V1 is served on americas/europe/asia (not sea), whereas Match-V5 routes oc1 via sea.
  const accountRouting = regionalRouting === 'sea' ? 'asia' : regionalRouting;

  return {
    platformRouting,
    regionalRouting,
    accountRouting
  };
}

export function resolveRequestPathname(url) {
  const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  if (pathname === '/api/riot' && url.searchParams.has('route')) {
    const rawRoute = (url.searchParams.get('route') || '').replace(/^\/+/, '').replace(/\/+$/, '');
    if (!rawRoute) return '/api/riot';
    return rawRoute.startsWith('api/') ? `/${rawRoute}` : `/api/${rawRoute}`;
  }
  return pathname;
}

export function loadLocalEnv(cwd = process.cwd()) {
  const values = { ...process.env };
  const envPath = resolve(cwd, '.env');

  try {
    const file = readFileSync(envPath, 'utf8');
    file.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const separator = trimmed.indexOf('=');
      if (separator === -1) return;
      const key = trimmed.slice(0, separator).trim();
      let value = trimmed.slice(separator + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      values[key] = value;
    });
  } catch {
    // .env is optional for non-Riot workflows and serverless deployments.
  }

  return values;
}

export function buildVercelAllowedOrigins(env = process.env) {
  if (env.RIOT_ALLOWED_ORIGINS && env.RIOT_ALLOWED_ORIGINS.trim()) {
    return {
      allowedOrigins: parseAllowedOrigins(env.RIOT_ALLOWED_ORIGINS),
      allowSameHostOrigin: false
    };
  }

  const origins = [...DEFAULT_LOCAL_ORIGINS];
  const vercelHosts = [env.VERCEL_URL, env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_BRANCH_URL].filter(Boolean);
  vercelHosts.forEach((host) => {
    const normalized = String(host).replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (normalized) origins.push(`https://${normalized}`);
  });

  return {
    allowedOrigins: [...new Set(origins)],
    allowSameHostOrigin: true
  };
}

export function createRiotProxy(config = {}) {
  const apiKey = typeof config.apiKey === 'string' ? config.apiKey.trim() : '';
  const mode = config.mode === 'serverless' ? 'serverless' : 'local';
  const defaultPlatformRouting = VALID_PLATFORM_ROUTINGS.has(String(config.platformRouting || '').toLowerCase())
    ? String(config.platformRouting).toLowerCase()
    : 'na1';
  const defaultRegionalRouting = VALID_REGIONAL_ROUTINGS.has(String(config.regionalRouting || '').toLowerCase())
    ? String(config.regionalRouting).toLowerCase()
    : PLATFORM_TO_REGIONAL[defaultPlatformRouting] || 'americas';
  const allowedOrigins = parseAllowedOrigins(config.allowedOrigins, DEFAULT_LOCAL_ORIGINS);
  const allowSameHostOrigin = Boolean(config.allowSameHostOrigin);
  const proxyWindowMs = Number(config.proxyWindowMs || 120_000);
  const proxyMaxRequests = Number(config.proxyMaxRequests || 90);
  const aggregateCachePath = config.aggregateCachePath || null;
  const cacheTtlMs = { ...DEFAULT_CACHE_TTLS, ...(config.cacheTtlMs || {}) };
  const fetchImpl = config.fetchImpl || ((...args) => globalThis.fetch(...args));
  const now = config.now || (() => Date.now());

  const clientRequestLog = new Map();
  const memoryCache = new Map();

  function getCached(key) {
    const entry = memoryCache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now()) {
      memoryCache.delete(key);
      return undefined;
    }
    return entry.value;
  }

  function setCached(key, value, ttlMs) {
    if (!ttlMs || ttlMs <= 0) return;
    if (memoryCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey !== undefined) memoryCache.delete(oldestKey);
    }
    memoryCache.set(key, {
      value,
      expiresAt: now() + ttlMs
    });
  }

  function clearCache() {
    memoryCache.clear();
  }

  function resetRateLimits() {
    clientRequestLog.clear();
  }

  function isOriginAllowed(origin, hostHeader) {
    if (!origin) return true;
    if (allowedOrigins.includes(origin)) return true;
    if (allowSameHostOrigin && hostHeader) {
      const normalizedHost = String(hostHeader).split(',')[0].trim().toLowerCase();
      const normalizedOrigin = origin.trim().toLowerCase();
      if (normalizedOrigin === `https://${normalizedHost}` || normalizedOrigin === `http://${normalizedHost}`) {
        return true;
      }
    }
    return false;
  }

  function buildHeaders(origin, status, { privateData = false, edgeCache = false, cacheStatus = null, allowOriginHeader = true } = {}) {
    const headers = {
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,OPTIONS',
      'Cache-Control':
        status >= 400 || status === 204 || privateData || !edgeCache
          ? 'no-store'
          : 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'Content-Type': 'application/json; charset=utf-8',
      'Referrer-Policy': 'no-referrer',
      'Vary': 'Origin',
      'X-Content-Type-Options': 'nosniff'
    };

    if (allowOriginHeader) {
      const resolvedAllowOrigin = origin || allowedOrigins[0];
      if (resolvedAllowOrigin) {
        headers['Access-Control-Allow-Origin'] = resolvedAllowOrigin;
      }
    }

    if (cacheStatus) {
      headers['X-Riot-Cache'] = cacheStatus;
    }

    return headers;
  }

  function jsonResponse(origin, status, body, headerOptions = {}) {
    return {
      status,
      headers: buildHeaders(origin, status, headerOptions),
      body: status === 204 ? undefined : body
    };
  }

  function consumeProxyBudget(clientId) {
    const timestamp = now();
    const activeRequests = (clientRequestLog.get(clientId) || []).filter((entry) => timestamp - entry < proxyWindowMs);

    if (activeRequests.length >= proxyMaxRequests) {
      clientRequestLog.set(clientId, activeRequests);
      return false;
    }

    activeRequests.push(timestamp);
    clientRequestLog.set(clientId, activeRequests);
    return true;
  }

  async function riotFetch(url) {
    const response = await fetchImpl(url, {
      headers: {
        'X-Riot-Token': apiKey
      }
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      const message = readableRiotError(response.status, text || response.statusText);
      const mappedStatus = response.status === 404 ? 404 : response.status === 429 ? 429 : 502;
      throw new RiotApiError(mappedStatus, message);
    }

    return response.json();
  }

  async function getSummoner(puuid, platformRouting) {
    return riotFetch(
      `https://${platformRouting}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`
    );
  }

  async function getSummonerById(encryptedSummonerId, platformRouting) {
    return riotFetch(
      `https://${platformRouting}.api.riotgames.com/lol/summoner/v4/summoners/${encodeURIComponent(encryptedSummonerId)}`
    );
  }

  async function getRankedEntries(encryptedSummonerId, platformRouting) {
    return riotFetch(
      `https://${platformRouting}.api.riotgames.com/lol/league/v4/entries/by-summoner/${encodeURIComponent(encryptedSummonerId)}`
    );
  }

  async function getChampionMastery(puuid, platformRouting) {
    const rows = await riotFetch(
      `https://${platformRouting}.api.riotgames.com/lol/champion-mastery/v4/champion-masteries/by-puuid/${encodeURIComponent(puuid)}/top?count=8`
    );
    return rows.map((entry) => ({
      championId: entry.championId,
      championLevel: entry.championLevel,
      championPoints: entry.championPoints,
      lastPlayTime: entry.lastPlayTime
    }));
  }

  async function getMatchSummary(matchId, puuid, regionalRouting) {
    const [match, timeline] = await Promise.all([
      riotFetch(`https://${regionalRouting}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`),
      riotFetch(`https://${regionalRouting}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}/timeline`).catch(() => null)
    ]);
    const participant = match.info.participants.find((entry) => entry.puuid === puuid);

    if (!participant) {
      return { matchId, error: 'Player not found in match.' };
    }

    const timelineAudit = timeline ? summarizeTimeline(timeline, participant.participantId) : emptyTimelineAudit();

    return {
      matchId,
      gameMode: match.info.gameMode,
      queueId: match.info.queueId,
      championName: participant.championName,
      championId: participant.championId,
      teamPosition: participant.teamPosition || participant.individualPosition || 'UNKNOWN',
      win: participant.win,
      kills: participant.kills,
      deaths: participant.deaths,
      assists: participant.assists,
      champLevel: participant.champLevel,
      goldEarned: participant.goldEarned,
      totalMinionsKilled: participant.totalMinionsKilled,
      neutralMinionsKilled: participant.neutralMinionsKilled,
      totalDamageDealtToChampions: participant.totalDamageDealtToChampions,
      totalDamageTaken: participant.totalDamageTaken,
      visionScore: participant.visionScore,
      wardsPlaced: participant.wardsPlaced,
      wardsKilled: participant.wardsKilled,
      summonerSpells: [participant.summoner1Id, participant.summoner2Id].filter(Boolean),
      perks: {
        primaryStyle: participant.perks?.styles?.[0]?.style,
        subStyle: participant.perks?.styles?.[1]?.style,
        selected: participant.perks?.styles?.flatMap((style) => style.selections.map((selection) => selection.perk)) ?? []
      },
      challenges: {
        kda: participant.challenges?.kda,
        killParticipation: participant.challenges?.killParticipation,
        damagePerMinute: participant.challenges?.damagePerMinute,
        goldPerMinute: participant.challenges?.goldPerMinute,
        visionScorePerMinute: participant.challenges?.visionScorePerMinute
      },
      gameDuration: match.info.gameDuration,
      gameCreation: match.info.gameCreation,
      items: [
        participant.item0,
        participant.item1,
        participant.item2,
        participant.item3,
        participant.item4,
        participant.item5,
        participant.item6
      ].filter((itemId) => itemId && itemId > 0),
      timeline: timelineAudit
    };
  }

  async function getProfile(gameName, tagLine, count, routing) {
    const { platformRouting, regionalRouting, accountRouting } = routing;
    const cacheKey = `profile:${platformRouting}:${regionalRouting}:${gameName.toLowerCase()}#${tagLine.toLowerCase()}:${count}`;
    const cached = getCached(cacheKey);
    if (cached) {
      return { data: cached, cacheStatus: 'HIT' };
    }

    const account = await riotFetch(
      `https://${accountRouting}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
    );
    const matchIds = await riotFetch(
      `https://${regionalRouting}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(account.puuid)}/ids?start=0&count=${count}`
    );
    const [matches, summoner, mastery] = await Promise.all([
      Promise.all(matchIds.map((matchId) => getMatchSummary(matchId, account.puuid, regionalRouting))),
      getSummoner(account.puuid, platformRouting).catch((error) => ({ error: error.message })),
      getChampionMastery(account.puuid, platformRouting).catch(() => [])
    ]);
    const ranked = summoner.id
      ? await getRankedEntries(summoner.id, platformRouting).catch((error) => ({ error: error.message }))
      : [];

    const profile = {
      account: {
        gameName: account.gameName,
        tagLine: account.tagLine,
        puuid: account.puuid
      },
      regionalRouting,
      platformRouting,
      summoner,
      ranked,
      mastery,
      matches,
      championSummary: summarizeChampions(matches),
      modeSummary: summarizeModes(matches)
    };

    setCached(cacheKey, profile, cacheTtlMs.profile);
    return { data: profile, cacheStatus: 'MISS' };
  }

  async function getLeaderboard(queue, limit, routing) {
    const { platformRouting } = routing;
    const cacheKey = `leaderboard:${platformRouting}:${queue}:${limit}`;
    const cached = getCached(cacheKey);
    if (cached) {
      return { data: cached, cacheStatus: 'HIT' };
    }

    const payload = await riotFetch(
      `https://${platformRouting}.api.riotgames.com/lol/league/v4/challengerleagues/by-queue/${encodeURIComponent(queue)}`
    );
    const leaderboard = {
      queue: payload.queue,
      tier: payload.tier,
      name: payload.name,
      entries: [...(payload.entries || [])]
        .sort((a, b) => b.leaguePoints - a.leaguePoints)
        .slice(0, limit)
        .map((entry) => ({
          summonerId: entry.summonerId || entry.puuid,
          puuid: entry.puuid,
          leaguePoints: entry.leaguePoints,
          wins: entry.wins,
          losses: entry.losses,
          winRate: winRate(entry.wins, entry.losses),
          veteran: entry.veteran,
          freshBlood: entry.freshBlood,
          hotStreak: entry.hotStreak
        }))
    };

    setCached(cacheKey, leaderboard, cacheTtlMs.leaderboard);
    return { data: leaderboard, cacheStatus: 'MISS' };
  }

  async function getHighEloBuilds(queue, limit, matchCount, routing) {
    const { platformRouting, regionalRouting } = routing;
    const cacheKey = `highElo:${platformRouting}:${regionalRouting}:${queue}:${limit}:${matchCount}`;
    const cached = getCached(cacheKey);
    if (cached) {
      return { data: cached, cacheStatus: 'HIT' };
    }

    const { data: leaderboard } = await getLeaderboard(queue, limit, routing);
    const sampledPlayers = [];
    const matchIds = new Set();

    for (const entry of leaderboard.entries.slice(0, limit)) {
      try {
        const puuid = entry.puuid || (await getSummonerById(entry.summonerId, platformRouting)).puuid;
        sampledPlayers.push({
          summonerId: entry.summonerId,
          puuid,
          leaguePoints: entry.leaguePoints,
          winRate: entry.winRate
        });
        const ids = await riotFetch(
          `https://${regionalRouting}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?queue=420&start=0&count=${matchCount}`
        );
        ids.forEach((id) => matchIds.add(id));
      } catch {
        // Keep the aggregate preview resilient when one ladder entry fails or has hidden data.
      }
    }

    const matches = await Promise.all(
      [...matchIds].slice(0, limit * matchCount).map((matchId) =>
        riotFetch(`https://${regionalRouting}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`).catch(() => null)
      )
    );
    const validMatches = matches.filter(Boolean);
    const aggregate = aggregateHighEloMatches(validMatches);

    const payload = {
      queue,
      tier: leaderboard.tier,
      platformRouting,
      regionalRouting,
      sampledPlayers,
      sampledMatches: validMatches.length,
      generatedAt: now(),
      builds: aggregate.slice(0, 12)
    };

    setCached(cacheKey, payload, cacheTtlMs.highElo);
    return { data: payload, cacheStatus: 'MISS' };
  }

  async function getAggregateBuildData(queue, limit, matchCount, refresh, routing) {
    const { platformRouting, regionalRouting } = routing;
    const cacheKey = `aggregate:${platformRouting}:${regionalRouting}:${queue}:${limit}:${matchCount}`;

    if (!refresh) {
      const memCached = getCached(cacheKey);
      if (memCached) {
        return { data: { ...memCached, cacheHit: true }, cacheStatus: 'HIT' };
      }

      if (aggregateCachePath && existsSync(aggregateCachePath)) {
        try {
          const cached = JSON.parse(readFileSync(aggregateCachePath, 'utf8'));
          if (cached.platformRouting === platformRouting && cached.queue === queue) {
            setCached(cacheKey, cached, cacheTtlMs.aggregate);
            return { data: { ...cached, cacheHit: true }, cacheStatus: 'HIT' };
          }
        } catch {
          // Ignore malformed or unreadable local cache file and recompute.
        }
      }
    }

    const { data: leaderboard } = await getLeaderboard(queue, limit, routing);
    const sampledPlayers = [];
    const matchIds = new Set();

    for (const entry of leaderboard.entries.slice(0, limit)) {
      try {
        const puuid = entry.puuid || (await getSummonerById(entry.summonerId, platformRouting)).puuid;
        sampledPlayers.push({
          summonerId: entry.summonerId,
          puuid,
          leaguePoints: entry.leaguePoints,
          winRate: entry.winRate
        });
        const ids = await riotFetch(
          `https://${regionalRouting}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?queue=420&start=0&count=${matchCount}`
        );
        ids.forEach((id) => matchIds.add(id));
      } catch {
        // Keep the ingestion job moving when a player has hidden or unavailable data.
      }
    }

    const rawMatches = await Promise.all(
      [...matchIds].slice(0, limit * matchCount).map((matchId) =>
        riotFetch(`https://${regionalRouting}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`).catch(() => null)
      )
    );
    const matches = rawMatches.filter(Boolean);
    const aggregate = aggregateAuthoritativeMatches(matches, {
      queue,
      tier: leaderboard.tier,
      platformRouting,
      regionalRouting,
      sampledPlayers,
      sampledMatches: matches.length,
      generatedAt: now()
    });

    setCached(cacheKey, aggregate, cacheTtlMs.aggregate);

    if (aggregateCachePath) {
      try {
        mkdirSync(dirname(aggregateCachePath), { recursive: true });
        writeFileSync(aggregateCachePath, JSON.stringify(aggregate, null, 2));
      } catch {
        // Read-only filesystems (e.g. serverless containers) fall back to in-memory caching cleanly.
      }
    }

    return { data: { ...aggregate, cacheHit: false }, cacheStatus: 'MISS' };
  }

  async function handleRequest({ method = 'GET', url: rawUrl = '/', headers = {}, clientId = 'local' } = {}) {
    const normalizedHeaders = normalizeHeaders(headers);
    const hostHeader = normalizedHeaders['x-forwarded-host'] || normalizedHeaders.host || '127.0.0.1';
    const origin = normalizedHeaders.origin || '';
    const url = rawUrl instanceof URL ? rawUrl : new URL(rawUrl, `http://${hostHeader}`);
    const pathname = resolveRequestPathname(url);

    if (origin && !isOriginAllowed(origin, hostHeader)) {
      return jsonResponse(origin, 403, { error: 'Origin is not allowed for this Riot API proxy.' }, { allowOriginHeader: false });
    }

    if (method === 'OPTIONS') {
      return jsonResponse(origin, 204, undefined);
    }

    if (method !== 'GET') {
      return jsonResponse(origin, 405, { error: 'Method not allowed.' });
    }

    if (pathname === '/api/health') {
      return jsonResponse(origin, 200, {
        ok: true,
        configured: Boolean(apiKey),
        mode,
        regionalRouting: defaultRegionalRouting,
        platformRouting: defaultPlatformRouting,
        allowedOrigins,
        apiKeyInBrowser: false,
        policy: {
          keyStorage: 'server-env-only',
          cacheControl: 'private profile responses are no-store; public ladder and aggregate responses are edge-cacheable',
          localRateLimit: `${proxyMaxRequests} requests per ${Math.round(proxyWindowMs / 1000)} seconds per client`
        }
      });
    }

    if (pathname === '/api/riot/compliance') {
      return jsonResponse(
        origin,
        200,
        {
          product: 'RiftGuide',
          configured: Boolean(apiKey),
          mode,
          apiKeyHandling: 'RIOT_API_KEY is read only by the server proxy and is never sent to the browser client.',
          allowedOrigins,
          personalData: [
            'Riot ID entered by user',
            'PUUID returned by Riot',
            'recent match summaries and timelines requested by the user'
          ],
          retention: 'Profile data is held in browser memory for the current session unless the user explicitly saves local build notes.',
          visibleDisclosure: 'Footer disclaimer states Riot non-endorsement and server-side key handling.',
          gameIntegrity: 'The web app presents static build, rune, item, and post-game review data; it does not automate gameplay or track hidden players.'
        },
        { edgeCache: true }
      );
    }

    const riotDataRoutes = new Set([
      '/api/riot/profile',
      '/api/riot/leaderboard',
      '/api/riot/high-elo-builds',
      '/api/riot/aggregate-builds'
    ]);

    if (!riotDataRoutes.has(pathname)) {
      return jsonResponse(origin, 404, { error: 'Not found.' });
    }

    if (!consumeProxyBudget(clientId)) {
      return jsonResponse(origin, 429, {
        error: 'Riot proxy rate limit hit. Wait briefly before making more Riot API requests.'
      });
    }

    if (!apiKey) {
      return jsonResponse(origin, 503, {
        error: 'Riot API proxy is not configured (missing RIOT_API_KEY).',
        configured: false
      });
    }

    const routing = resolveRouting({
      regionParam: url.searchParams.get('region'),
      regionalParam: url.searchParams.get('regional'),
      defaultPlatform: defaultPlatformRouting,
      defaultRegional: defaultRegionalRouting
    });

    if (routing.error) {
      return jsonResponse(origin, 400, { error: routing.error });
    }

    try {
      if (pathname === '/api/riot/profile') {
        const gameName = url.searchParams.get('gameName')?.trim() || '';
        const tagLine = url.searchParams.get('tagLine')?.trim() || '';
        const count = clamp(Number(url.searchParams.get('count') || 10), 1, 10);

        if (!gameName || !tagLine) {
          return jsonResponse(origin, 400, { error: 'gameName and tagLine are required.' });
        }

        if (!isSafeRiotIdPart(gameName) || !isSafeRiotIdPart(tagLine)) {
          return jsonResponse(origin, 400, { error: 'Riot ID contains unsupported characters.' });
        }

        const { data, cacheStatus } = await getProfile(gameName, tagLine, count, routing);
        return jsonResponse(origin, 200, data, { privateData: true, cacheStatus });
      }

      const queue = url.searchParams.get('queue') || 'RANKED_SOLO_5x5';
      if (!VALID_QUEUES.has(queue)) {
        return jsonResponse(origin, 400, {
          error: `Invalid queue "${queue}". Supported queues: ${[...VALID_QUEUES].join(', ')}.`
        });
      }

      if (pathname === '/api/riot/leaderboard') {
        const limit = clamp(Number(url.searchParams.get('limit') || 10), 1, 25);
        const { data, cacheStatus } = await getLeaderboard(queue, limit, routing);
        return jsonResponse(origin, 200, data, { edgeCache: true, cacheStatus });
      }

      if (pathname === '/api/riot/high-elo-builds') {
        const limit = clamp(Number(url.searchParams.get('limit') || 3), 1, 5);
        const matchCount = clamp(Number(url.searchParams.get('matchCount') || 2), 1, 3);
        const { data, cacheStatus } = await getHighEloBuilds(queue, limit, matchCount, routing);
        return jsonResponse(origin, 200, data, { edgeCache: true, cacheStatus });
      }

      if (pathname === '/api/riot/aggregate-builds') {
        const limit = clamp(Number(url.searchParams.get('limit') || 5), 1, 10);
        const matchCount = clamp(Number(url.searchParams.get('matchCount') || 2), 1, 5);
        const refresh = url.searchParams.get('refresh') === 'true';
        const { data, cacheStatus } = await getAggregateBuildData(queue, limit, matchCount, refresh, routing);
        return jsonResponse(origin, 200, data, { edgeCache: !refresh, cacheStatus });
      }

      return jsonResponse(origin, 404, { error: 'Not found.' });
    } catch (error) {
      if (error instanceof RiotApiError) {
        return jsonResponse(origin, error.status, { error: error.message });
      }
      const message = error instanceof Error ? error.message : 'Unexpected Riot API error.';
      return jsonResponse(origin, 500, { error: message });
    }
  }

  async function nodeHandler(request, response) {
    try {
      const forwardedFor = request.headers?.['x-forwarded-for'];
      const clientId =
        (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) ||
        request.headers?.['x-real-ip'] ||
        request.socket?.remoteAddress ||
        'local';

      const result = await handleRequest({
        method: request.method || 'GET',
        url: request.url || '/',
        headers: request.headers || {},
        clientId: String(clientId)
      });

      response.writeHead(result.status, result.headers);
      response.end(result.status === 204 ? undefined : JSON.stringify(result.body));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected Riot API error.';
      response.writeHead(500, buildHeaders('', 500));
      response.end(JSON.stringify({ error: message }));
    }
  }

  return {
    handleRequest,
    nodeHandler,
    clearCache,
    resetRateLimits
  };
}

function normalizeHeaders(headers) {
  const result = {};
  if (!headers) return result;
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    result[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
  }
  return result;
}

function aggregateAuthoritativeMatches(matches, meta) {
  const championRoleRows = new Map();
  const totalParticipants = matches.reduce((sum, match) => sum + (match.info?.participants?.length ?? 0), 0);

  matches.forEach((match) => {
    const bansByChampion = new Map();
    (match.info?.teams ?? []).forEach((team) => {
      (team.bans ?? []).forEach((ban) => {
        if (ban.championId && ban.championId > 0) bansByChampion.set(ban.championId, (bansByChampion.get(ban.championId) ?? 0) + 1);
      });
    });

    (match.info?.participants ?? []).forEach((participant) => {
      const role = normalizeTeamPosition(participant.teamPosition || participant.individualPosition);
      if (!role || !participant.championName) return;

      const key = `${participant.championName}|${role}`;
      const current = championRoleRows.get(key) ?? {
        championName: participant.championName,
        championId: participant.championId,
        role,
        games: 0,
        wins: 0,
        bans: 0,
        itemSequences: new Map(),
        runePages: new Map(),
        spellPairs: new Map(),
        skillOrders: new Map(),
        totalDamage: 0,
        totalGold: 0,
        totalDuration: 0
      };
      const itemIds = [
        participant.item0,
        participant.item1,
        participant.item2,
        participant.item3,
        participant.item4,
        participant.item5
      ].filter((itemId) => itemId && itemId > 0).slice(0, 6);
      const runeIds = participant.perks?.styles?.flatMap((style) => style.selections.map((selection) => selection.perk)) ?? [];
      const spellIds = [participant.summoner1Id, participant.summoner2Id].filter(Boolean).sort((a, b) => a - b);

      current.games += 1;
      if (participant.win) current.wins += 1;
      current.bans += bansByChampion.get(participant.championId) ?? 0;
      current.totalDamage += participant.totalDamageDealtToChampions ?? 0;
      current.totalGold += participant.goldEarned ?? 0;
      current.totalDuration += match.info?.gameDuration ?? 0;
      incrementCounter(current.itemSequences, itemIds.join('-'));
      incrementCounter(current.runePages, runeIds.join('-'));
      incrementCounter(current.spellPairs, spellIds.join('-'));
      championRoleRows.set(key, current);
    });
  });

  const rows = [...championRoleRows.values()]
    .map((row) => ({
      championName: row.championName,
      championId: row.championId,
      role: row.role,
      games: row.games,
      wins: row.wins,
      losses: row.games - row.wins,
      winRate: winRate(row.wins, row.games - row.wins),
      pickRate: totalParticipants ? Number(((row.games / totalParticipants) * 100).toFixed(1)) : 0,
      banRate: matches.length ? Number(((row.bans / matches.length) * 100).toFixed(1)) : 0,
      confidence: confidenceFromGames(row.games),
      averageDamage: Math.round(row.totalDamage / Math.max(1, row.games)),
      averageGold: Math.round(row.totalGold / Math.max(1, row.games)),
      averageGameDuration: Math.round(row.totalDuration / Math.max(1, row.games)),
      topItemSequences: topCounterRows(row.itemSequences, 3, (value) => value.split('-').filter(Boolean).map(Number)),
      topRunePages: topCounterRows(row.runePages, 3, (value) => value.split('-').filter(Boolean).map(Number)),
      topSpellPairs: topCounterRows(row.spellPairs, 3, (value) => value.split('-').filter(Boolean).map(Number))
    }))
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

  return {
    ...meta,
    source: 'riot-api-aggregate',
    totalParticipants,
    rows
  };
}

function incrementCounter(map, key) {
  if (!key) return;
  map.set(key, (map.get(key) ?? 0) + 1);
}

function topCounterRows(map, limit, parseValue) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([value, games]) => ({ value: parseValue(value), games }));
}

function normalizeTeamPosition(position) {
  if (position === 'TOP') return 'Top';
  if (position === 'JUNGLE') return 'Jungle';
  if (position === 'MIDDLE') return 'Mid';
  if (position === 'BOTTOM') return 'ADC';
  if (position === 'UTILITY') return 'Support';
  return undefined;
}

function confidenceFromGames(games) {
  if (games >= 50) return 95;
  if (games >= 25) return 82;
  if (games >= 10) return 68;
  if (games >= 5) return 56;
  return 44;
}

function aggregateHighEloMatches(matches) {
  const rows = new Map();

  matches.forEach((match) => {
    (match.info?.participants ?? []).forEach((participant) => {
      const role = participant.teamPosition || participant.individualPosition || 'UNKNOWN';
      const items = [
        participant.item0,
        participant.item1,
        participant.item2,
        participant.item3,
        participant.item4,
        participant.item5
      ].filter((itemId) => itemId && itemId > 0);
      if (!participant.championName || role === 'UNKNOWN' || items.length < 2) return;

      const coreItems = items.slice(0, 3);
      const key = `${participant.championName}|${role}|${coreItems.join('-')}`;
      const current = rows.get(key) ?? {
        championName: participant.championName,
        role,
        itemIds: coreItems,
        games: 0,
        wins: 0,
        totalKills: 0,
        totalDeaths: 0,
        totalAssists: 0,
        totalDamage: 0,
        totalGold: 0
      };

      current.games += 1;
      if (participant.win) current.wins += 1;
      current.totalKills += participant.kills ?? 0;
      current.totalDeaths += participant.deaths ?? 0;
      current.totalAssists += participant.assists ?? 0;
      current.totalDamage += participant.totalDamageDealtToChampions ?? 0;
      current.totalGold += participant.goldEarned ?? 0;
      rows.set(key, current);
    });
  });

  return [...rows.values()]
    .map((row) => ({
      championName: row.championName,
      role: row.role,
      itemIds: row.itemIds,
      games: row.games,
      wins: row.wins,
      losses: row.games - row.wins,
      winRate: winRate(row.wins, row.games - row.wins),
      averageKda: Number(((row.totalKills + row.totalAssists) / Math.max(1, row.totalDeaths)).toFixed(2)),
      averageDamage: Math.round(row.totalDamage / Math.max(1, row.games)),
      averageGold: Math.round(row.totalGold / Math.max(1, row.games)),
      confidence: row.games >= 5 ? 'medium' : 'low'
    }))
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);
}

function summarizeTimeline(timeline, participantId) {
  const purchases = [];
  const deaths = [];
  const goldByMinute = [];
  const frames = timeline.info?.frames ?? [];

  frames.forEach((frame) => {
    const participantFrame = frame.participantFrames?.[participantId];
    if (participantFrame) {
      goldByMinute.push({
        minute: Math.round((frame.timestamp ?? 0) / 60000),
        totalGold: participantFrame.totalGold ?? 0,
        currentGold: participantFrame.currentGold ?? 0,
        level: participantFrame.level ?? 0,
        minionsKilled: participantFrame.minionsKilled ?? 0,
        jungleMinionsKilled: participantFrame.jungleMinionsKilled ?? 0,
        position: participantFrame.position ?? null
      });
    }

    (frame.events ?? []).forEach((event) => {
      if (event.participantId === participantId && event.type === 'ITEM_PURCHASED') {
        purchases.push({
          itemId: event.itemId,
          timestamp: event.timestamp,
          minute: Math.round((event.timestamp ?? 0) / 60000)
        });
      }

      if (event.victimId === participantId && event.type === 'CHAMPION_KILL') {
        deaths.push({
          timestamp: event.timestamp,
          minute: Math.round((event.timestamp ?? 0) / 60000),
          killerId: event.killerId,
          position: event.position ?? null
        });
      }
    });
  });

  return {
    available: true,
    purchases,
    deaths,
    goldByMinute,
    firstPurchaseMinute: purchases[0]?.minute,
    firstMajorPurchaseMinute: purchases.find((purchase) => purchase.minute >= 5)?.minute,
    earlyDeaths: deaths.filter((death) => death.minute <= 14).length,
    totalDeathsTracked: deaths.length
  };
}

function emptyTimelineAudit() {
  return {
    available: false,
    purchases: [],
    deaths: [],
    goldByMinute: [],
    earlyDeaths: 0,
    totalDeathsTracked: 0
  };
}

function readableRiotError(status, text) {
  if (status === 401 || status === 403) {
    return `Riot API ${status}: the API key is invalid, expired, or not allowed for this endpoint. Update RIOT_API_KEY and retry.`;
  }
  if (status === 404) {
    return 'Riot API 404: Riot ID not found for the selected routing values. Check Name#TAG and region settings.';
  }
  if (status === 429) {
    return 'Riot API 429: rate limit hit. Wait a minute and try again.';
  }
  return `Riot API ${status}: ${text}`;
}

function summarizeChampions(matches) {
  const summary = new Map();

  matches.forEach((match) => {
    if (!match.championName) return;
    const current = summary.get(match.championName) ?? {
      championName: match.championName,
      games: 0,
      wins: 0,
      roles: {}
    };
    current.games += 1;
    if (match.win) current.wins += 1;
    current.winRate = winRate(current.wins, current.games - current.wins);
    current.roles[match.teamPosition] = (current.roles[match.teamPosition] ?? 0) + 1;
    summary.set(match.championName, current);
  });

  return [...summary.values()].sort((a, b) => b.games - a.games);
}

function summarizeModes(matches) {
  const summary = new Map();

  matches.forEach((match) => {
    if (!match.gameMode) return;
    const current = summary.get(match.gameMode) ?? {
      gameMode: match.gameMode,
      games: 0,
      wins: 0,
      losses: 0,
      winRate: 0
    };
    current.games += 1;
    if (match.win) current.wins += 1;
    else current.losses += 1;
    current.winRate = winRate(current.wins, current.losses);
    summary.set(match.gameMode, current);
  });

  return [...summary.values()].sort((a, b) => b.games - a.games);
}

function winRate(wins, losses) {
  const total = wins + losses;
  return total ? Math.round((wins / total) * 1000) / 10 : 0;
}

function clamp(value, min, max) {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}
