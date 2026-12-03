import { buildVercelAllowedOrigins, createRiotProxy } from '../server/riotProxyCore.mjs';

const { allowedOrigins, allowSameHostOrigin } = buildVercelAllowedOrigins(process.env);

const proxy = createRiotProxy({
  apiKey: process.env.RIOT_API_KEY,
  mode: 'serverless',
  regionalRouting: process.env.RIOT_REGIONAL_ROUTING || 'americas',
  platformRouting: process.env.RIOT_PLATFORM_ROUTING || 'na1',
  allowedOrigins,
  allowSameHostOrigin,
  proxyWindowMs: Number(process.env.RIOT_PROXY_RATE_WINDOW_MS || 120000),
  proxyMaxRequests: Number(process.env.RIOT_PROXY_RATE_MAX || 90)
});

export default async function handler(request, response) {
  return proxy.nodeHandler(request, response);
}
