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

/**
 * Drop-in fetch wrapper for ShuttleRank API endpoints (`/api/*`).
 * - In Web and Electron Desktop builds: performs standard `fetch()`.
 * - In Chrome Extension (MV3) builds: routes `/api/*` calls through the extension's
 *   background service worker (which runs the full BWF Live Engine with host_permissions).
 * - In Capacitor Native (Android) builds: dynamically loads `bwfApiCore` in-app and uses
 *   CapacitorHttp's native network bridge (zero CORS, no backend server required).
 * - If `VITE_API_BASE_URL` is configured at build time, forwards `/api/*` there.
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const configuredBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  const isApiPath = input.startsWith('/api/');

  if (isApiPath && configuredBase) {
    const base = configuredBase.replace(/\/+$/, '');
    return fetch(`${base}${input}`, init);
  }

  const runtime = isApiPath ? getChromeRuntime() : null;
  if (runtime && runtime.sendMessage) {
    if (init?.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }

    const method = (init?.method ?? 'GET').toUpperCase();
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

    const method = (init?.method ?? 'GET').toUpperCase();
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

  return fetch(input, init);
}
