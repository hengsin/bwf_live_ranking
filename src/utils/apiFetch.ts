interface ChromeRuntimeLike {
  id?: string;
  lastError?: { message?: string };
  sendMessage?: (
    message: unknown,
    callback: (response?: { status?: number; data?: unknown; error?: string }) => void,
  ) => void;
}

interface CapacitorGlobalLike {
  isNativePlatform?: () => boolean;
}

function getChromeRuntime(): ChromeRuntimeLike | null {
  const g = globalThis as unknown as { chrome?: { runtime?: ChromeRuntimeLike } };
  const rt = g.chrome?.runtime;
  return rt && rt.id && typeof rt.sendMessage === 'function' ? rt : null;
}

export function isChromeExtensionContext(): boolean {
  return Boolean(getChromeRuntime());
}

export function isCapacitorNativeContext(): boolean {
  const g = globalThis as unknown as { Capacitor?: CapacitorGlobalLike };
  return typeof g.Capacitor?.isNativePlatform === 'function' && g.Capacitor.isNativePlatform();
}

let localCorePromise: Promise<typeof import('../../bwfApiCore.ts')> | null = null;
function loadLocalBwfApiCore(): Promise<typeof import('../../bwfApiCore.ts')> {
  if (!localCorePromise) {
    localCorePromise = import('../../bwfApiCore.ts');
  }
  return localCorePromise;
}

const CLIENT_CACHE_MAX_ENTRIES = 80;
const CLIENT_LIVE_TTL_MS = 2 * 60 * 1000;
const CLIENT_STATIC_TTL_MS = 5 * 60 * 1000;

interface CachedApiPayload {
  status: number;
  bodyText: string;
  contentType: string;
  expiresAt: number;
}

const clientApiCache = new Map<string, CachedApiPayload>();

function resolveClientCacheTtl(method: string, path: string): number {
  if (method === 'GET') {
    if (path.includes('refresh=true')) return 0;
    if (path.startsWith('/api/tournaments/current-week')) return CLIENT_LIVE_TTL_MS;
    if (path.startsWith('/api/rankings')) {
      return 0;
    }
    return 0;
  }
  if (method === 'POST') {
    if (path === '/api/player-profile' || path === '/api/compare') {
      return CLIENT_STATIC_TTL_MS;
    }
  }
  return 0;
}

function buildClientCacheKey(method: string, path: string, body?: BodyInit | null): string | null {
  if (method === 'GET') return `GET:${path}`;
  if (method === 'POST' && typeof body === 'string') {
    return `POST:${path}:${body}`;
  }
  return null;
}

function writeClientCache(key: string, record: CachedApiPayload): void {
  if (clientApiCache.has(key)) {
    clientApiCache.delete(key);
  } else if (clientApiCache.size >= CLIENT_CACHE_MAX_ENTRIES) {
    const oldestKey = clientApiCache.keys().next().value;
    if (oldestKey !== undefined) clientApiCache.delete(oldestKey);
  }
  clientApiCache.set(key, record);
}

/**
 * Clears cached client-side API responses (e.g., on manual Refresh or after an Extranet sync).
 */
export function invalidateApiCache(pathPrefix?: string): void {
  if (!pathPrefix) {
    clientApiCache.clear();
    return;
  }
  for (const key of clientApiCache.keys()) {
    if (key.includes(pathPrefix)) {
      clientApiCache.delete(key);
    }
  }
}

/**
 * Drop-in fetch wrapper for ShuttleRank API endpoints (`/api/*`).
 * - In Web and Electron Desktop builds: performs standard `fetch()` with a short in-memory cache.
 * - In Chrome Extension (MV3) builds: routes `/api/*` calls through the extension's
 *   background service worker (which runs the full BWF Live Engine with host_permissions).
 * - In Capacitor Native (Android) builds: dynamically loads `bwfApiCore` in-app and uses
 *   CapacitorHttp's native network bridge (zero CORS, no backend server required).
 * - If `VITE_API_BASE_URL` is configured at build time, forwards `/api/*` there.
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const configuredBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  const isApiPath = input.startsWith('/api/');
  const method = (init?.method ?? 'GET').toUpperCase();
  const skipCache = init?.cache === 'no-store' || init?.cache === 'reload';
  const ttlMs = isApiPath && !skipCache ? resolveClientCacheTtl(method, input) : 0;
  const cacheKey = ttlMs > 0 ? buildClientCacheKey(method, input, init?.body) : null;

  if (cacheKey) {
    const cached = clientApiCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return new Response(cached.bodyText, {
        status: cached.status,
        headers: { 'Content-Type': cached.contentType },
      });
    }
    if (cached) {
      clientApiCache.delete(cacheKey);
    }
  }

  const execute = async (): Promise<Response> => {
    if (isApiPath && configuredBase) {
      const base = configuredBase.replace(/\/+$/, '');
      return fetch(`${base}${input}`, init);
    }

    const runtime = isApiPath ? getChromeRuntime() : null;
    if (runtime && runtime.sendMessage) {
      if (init?.signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      let parsedBody: Record<string, unknown> | undefined;
      if (typeof init?.body === 'string' && init.body.trim()) {
        try {
          parsedBody = JSON.parse(init.body) as Record<string, unknown>;
        } catch {
          parsedBody = undefined;
        }
      }

      return new Promise<Response>((resolve, reject) => {
        const onAbort = () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        };
        init?.signal?.addEventListener('abort', onAbort, { once: true });

        runtime.sendMessage!(
          {
            type: 'SHUTTLERANK_API',
            method,
            path: input,
            body: parsedBody,
          },
          (reply) => {
            init?.signal?.removeEventListener('abort', onAbort);
            if (init?.signal?.aborted) return;

            if (runtime.lastError) {
              reject(new Error(runtime.lastError.message || 'Extension background worker unavailable.'));
              return;
            }

            if (!reply) {
              reject(new Error('No response from ShuttleRank extension service worker.'));
              return;
            }

            const status = typeof reply.status === 'number' ? reply.status : 500;
            const payload = reply.data ?? { error: reply.error || 'Extension API error' };
            resolve(
              new Response(JSON.stringify(payload), {
                status,
                headers: { 'Content-Type': 'application/json' },
              }),
            );
          },
        );
      });
    }

    if (isApiPath && isCapacitorNativeContext()) {
      if (init?.signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      let parsedBody: Record<string, unknown> | undefined;
      if (typeof init?.body === 'string' && init.body.trim()) {
        try {
          parsedBody = JSON.parse(init.body) as Record<string, unknown>;
        } catch {
          parsedBody = undefined;
        }
      }

      const { dispatchApiRequest } = await loadLocalBwfApiCore();
      if (init?.signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      const result = await dispatchApiRequest(method, input, parsedBody);
      if (init?.signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError');
      }

      return new Response(JSON.stringify(result.data), {
        status: result.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const networkInit: RequestInit | undefined = isApiPath
      ? { ...init, cache: 'no-store' }
      : init;
    return fetch(input, networkInit);
  };

  const response = await execute();
  if (cacheKey && response.ok) {
    try {
      const bodyText = await response.clone().text();
      const contentType = response.headers.get('content-type') || 'application/json';
      writeClientCache(cacheKey, {
        status: response.status,
        bodyText,
        contentType,
        expiresAt: Date.now() + ttlMs,
      });
    } catch {
      // Ignore cache cloning errors
    }
  }
  return response;
}
