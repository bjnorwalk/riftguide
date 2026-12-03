import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { createRiotProxy, loadLocalEnv, parseAllowedOrigins } from './riotProxyCore.mjs';

const env = loadLocalEnv();
const apiKey = env.RIOT_API_KEY;
const port = Number(env.RIOT_PROXY_PORT || 8787);

if (!apiKey) {
  console.error('RIOT_API_KEY is missing. Add it to .env before starting the API server.');
  process.exit(1);
}

const proxy = createRiotProxy({
  apiKey,
  mode: 'local',
  regionalRouting: env.RIOT_REGIONAL_ROUTING || 'americas',
  platformRouting: env.RIOT_PLATFORM_ROUTING || 'na1',
  allowedOrigins: parseAllowedOrigins(env.RIOT_ALLOWED_ORIGINS),
  allowSameHostOrigin: false,
  proxyWindowMs: Number(env.RIOT_PROXY_RATE_WINDOW_MS || 120000),
  proxyMaxRequests: Number(env.RIOT_PROXY_RATE_MAX || 90),
  aggregateCachePath: resolve(process.cwd(), 'server/data/aggregateBuilds.json')
});

const server = createServer((request, response) => {
  void proxy.nodeHandler(request, response);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Riot API proxy listening on http://127.0.0.1:${port}`);
});
