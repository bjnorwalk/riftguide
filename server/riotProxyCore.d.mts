export declare const PLATFORM_TO_REGIONAL: Record<string, string>;
export declare const VALID_PLATFORM_ROUTINGS: Set<string>;
export declare const VALID_REGIONAL_ROUTINGS: Set<string>;
export declare const VALID_QUEUES: Set<string>;

export declare class RiotApiError extends Error {
  status: number;
  constructor(status: number, message: string);
}

export declare function isSafeRiotIdPart(value: unknown): boolean;
export declare function parseAllowedOrigins(value?: string | string[], fallback?: string[]): string[];
export declare function resolveRouting(options?: {
  regionParam?: string | null;
  regionalParam?: string | null;
  defaultPlatform?: string;
  defaultRegional?: string;
}):
  | { platformRouting: string; regionalRouting: string; accountRouting: string; error?: undefined }
  | { error: string; platformRouting?: undefined; regionalRouting?: undefined; accountRouting?: undefined };
export declare function resolveRequestPathname(url: URL): string;
export declare function loadLocalEnv(cwd?: string): Record<string, string | undefined>;
export declare function buildVercelAllowedOrigins(env?: Record<string, string | undefined>): {
  allowedOrigins: string[];
  allowSameHostOrigin: boolean;
};

export type RiotProxyConfig = {
  apiKey?: string;
  mode?: 'local' | 'serverless';
  regionalRouting?: string;
  platformRouting?: string;
  allowedOrigins?: string | string[];
  allowSameHostOrigin?: boolean;
  proxyWindowMs?: number;
  proxyMaxRequests?: number;
  aggregateCachePath?: string | null;
  cacheTtlMs?: {
    profile?: number;
    leaderboard?: number;
    highElo?: number;
    aggregate?: number;
  };
  fetchImpl?: typeof fetch;
  now?: () => number;
};

export type ProxyRequestInput = {
  method?: string;
  url?: string | URL;
  headers?: Record<string, string | string[] | undefined>;
  clientId?: string;
};

export type ProxyResponseOutput = {
  status: number;
  headers: Record<string, string>;
  body: unknown;
};

export type RiotProxyInstance = {
  handleRequest: (input?: ProxyRequestInput) => Promise<ProxyResponseOutput>;
  nodeHandler: (
    request: {
      method?: string;
      url?: string;
      headers?: Record<string, string | string[] | undefined>;
      socket?: { remoteAddress?: string };
    },
    response: {
      writeHead: (status: number, headers: Record<string, string>) => unknown;
      end: (body?: string) => unknown;
    }
  ) => Promise<void>;
  clearCache: () => void;
  resetRateLimits: () => void;
};

export declare function createRiotProxy(config?: RiotProxyConfig): RiotProxyInstance;
