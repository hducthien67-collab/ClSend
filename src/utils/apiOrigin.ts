/**
 * Runtime API Origin & Network Interceptor for ClSend Web + Desktop (.exe Tauri/Electron).
 *
 * Inside packaged Windows `.exe` builds (Tauri `http://tauri.localhost` or Electron static local port),
 * there is no local Express `/api/*` backend. Any relative `/api/*` request for media playback,
 * downloads, or uploads must resolve to the live Cloud backend (default `https://clsend.vercel.app`,
 * or a validated custom origin configured in Developer Mode).
 */

export const DEFAULT_CLOUD_API_ORIGIN = 'https://clsend.vercel.app';
export const CUSTOM_API_ORIGIN_KEY = 'clsend_custom_api_origin_v1';
const NETWORK_MONITOR_EVENT = 'clsend-network-monitor-update';

export interface NetworkMonitorEvent {
  id: string;
  method: string;
  url: string;
  status: number | string;
  durationMs: number;
  ok: boolean;
  error?: string;
  timestamp: number;
}

export interface DevNetworkChaosConfig {
  latencyMs: number;
  simulateOffline: boolean;
}

const MAX_NETWORK_LOG_ITEMS = 45;
const networkLogBuffer: NetworkMonitorEvent[] = [];
let chaosConfig: DevNetworkChaosConfig = { latencyMs: 0, simulateOffline: false };
let interceptorInstalled = false;

export function setDevNetworkChaos(next: Partial<DevNetworkChaosConfig>): void {
  chaosConfig = {
    latencyMs: Math.max(0, Math.min(5000, Number(next.latencyMs ?? chaosConfig.latencyMs) || 0)),
    simulateOffline:
      typeof next.simulateOffline === 'boolean' ? next.simulateOffline : chaosConfig.simulateOffline,
  };
}

export function getDevNetworkChaos(): DevNetworkChaosConfig {
  return { ...chaosConfig };
}

export function getRecentNetworkEvents(): NetworkMonitorEvent[] {
  return [...networkLogBuffer];
}

export function clearNetworkEvents(): void {
  networkLogBuffer.length = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NETWORK_MONITOR_EVENT));
  }
}

export function subscribeNetworkEvents(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(NETWORK_MONITOR_EVENT, cb);
  return () => window.removeEventListener(NETWORK_MONITOR_EVENT, cb);
}

function sanitizeLoggedUrl(rawUrl: string): string {
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : DEFAULT_CLOUD_API_ORIGIN;
    const u = new URL(rawUrl, base);
    if (u.searchParams.has('botToken')) {
      u.searchParams.set('botToken', '***');
    }
    if (u.searchParams.has('token')) {
      u.searchParams.set('token', '***');
    }
    return `${u.origin === base ? '' : u.origin}${u.pathname}${u.search}`;
  } catch {
    return rawUrl.slice(0, 140);
  }
}

function pushNetworkEvent(entry: NetworkMonitorEvent): void {
  networkLogBuffer.unshift(entry);
  if (networkLogBuffer.length > MAX_NETWORK_LOG_ITEMS) {
    networkLogBuffer.length = MAX_NETWORK_LOG_ITEMS;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NETWORK_MONITOR_EVENT));
  }
}

export function isPackagedDesktopOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  const proto = (window.location.protocol || '').toLowerCase();
  const port = String(window.location.port || '');

  if (
    proto === 'tauri:' ||
    proto === 'file:' ||
    host === 'tauri.localhost' ||
    Boolean((window as any).__TAURI_INTERNALS__) ||
    Boolean((window as any).__TAURI__)
  ) {
    return true;
  }

  // Packaged Electron loads built `dist/` over a random ephemeral localhost port without `/api`
  if (Boolean((window as any).electronAPI) && port !== '3000') {
    return true;
  }

  return false;
}

/**
 * Validates and normalizes a user-supplied custom backend origin.
 * Only permits `https://...` origins, or `http://localhost(:port)` / `http://127.0.0.1(:port)`.
 */
export function validateApiOriginUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();
    if (proto === 'https:') {
      return parsed.origin;
    }
    if (proto === 'http:' && (host === 'localhost' || host === '127.0.0.1')) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCustomApiOrigin(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem(CUSTOM_API_ORIGIN_KEY) || '';
    return validateApiOriginUrl(raw) || '';
  } catch {
    return '';
  }
}

export function setCustomApiOrigin(raw: string): boolean {
  if (typeof window === 'undefined') return false;
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(CUSTOM_API_ORIGIN_KEY);
    } catch {}
    return true;
  }
  const valid = validateApiOriginUrl(trimmed);
  if (!valid) return false;
  try {
    localStorage.setItem(CUSTOM_API_ORIGIN_KEY, valid);
  } catch {}
  return true;
}

export function getRuntimeApiOrigin(): string {
  const custom = getCustomApiOrigin();
  if (custom) return custom;
  if (isPackagedDesktopOrigin()) {
    return DEFAULT_CLOUD_API_ORIGIN;
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin;
  }
  return DEFAULT_CLOUD_API_ORIGIN;
}

/**
 * Resolves any `/api/*` relative path (or an `/api/*` path accidentally anchored to `tauri.localhost` /
 * packaged Electron localhost) against `getRuntimeApiOrigin()`.
 */
export function resolveApiUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return rawUrl;
  }

  const targetOrigin = getRuntimeApiOrigin();

  if (trimmed.startsWith('/api/')) {
    return `${targetOrigin}${trimmed}`;
  }

  try {
    const u = new URL(trimmed);
    if (u.pathname.startsWith('/api/')) {
      const host = u.hostname.toLowerCase();
      const isTauriStaticHost = host === 'tauri.localhost' || u.protocol === 'tauri:';
      const isStaticLocalOrigin =
        typeof window !== 'undefined' &&
        isPackagedDesktopOrigin() &&
        u.origin === window.location.origin;

      if (isTauriStaticHost || isStaticLocalOrigin) {
        return `${targetOrigin}${u.pathname}${u.search}${u.hash}`;
      }
    }
  } catch {}

  return rawUrl;
}

/**
 * Installs idempotent global fetch + XMLHttpRequest wrappers so packaged `.exe` apps seamlessly route
 * `/api/*` requests to `getRuntimeApiOrigin()`, while supporting Dev Mode network telemetry & throttle simulation.
 */
export function installGlobalNetworkInterceptor(): void {
  if (typeof window === 'undefined' || interceptorInstalled) return;
  interceptorInstalled = true;

  try {
    const currentFetch = typeof window.fetch === 'function' ? window.fetch : null;
    if (currentFetch) {
      const nativeFetch = currentFetch.bind(window);

      const wrappedFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const startedAt = performance.now();
        let method = (init?.method || 'GET').toUpperCase();
        let rawUrl = '';

        if (typeof input === 'string') {
          rawUrl = input;
        } else if (input instanceof URL) {
          rawUrl = input.toString();
        } else if (typeof Request !== 'undefined' && input instanceof Request) {
          rawUrl = input.url;
          method = (init?.method || input.method || 'GET').toUpperCase();
        }

        const resolvedUrl = resolveApiUrl(rawUrl);
        const shouldLog = resolvedUrl.includes('/api/') || resolvedUrl.includes('api.telegram.org');

        // Respect Dev Mode throttle / offline simulator (never block health checks or local blobs)
        const isExempt =
          rawUrl.startsWith('blob:') ||
          rawUrl.startsWith('data:') ||
          resolvedUrl.includes('/api/health');

        if (!isExempt && chaosConfig.simulateOffline) {
          const err = new TypeError('Simulated Offline (ClSend Developer Mode)');
          if (shouldLog) {
            pushNetworkEvent({
              id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              method,
              url: sanitizeLoggedUrl(resolvedUrl),
              status: 'OFFLINE',
              durationMs: 0,
              ok: false,
              error: 'Simulated offline mode',
              timestamp: Date.now(),
            });
          }
          throw err;
        }

        if (!isExempt && chaosConfig.latencyMs > 0) {
          await new Promise((r) => setTimeout(r, chaosConfig.latencyMs));
        }

        let finalInput: RequestInfo | URL = input;
        if (resolvedUrl !== rawUrl) {
          if (typeof input === 'string' || input instanceof URL) {
            finalInput = resolvedUrl;
          } else if (typeof Request !== 'undefined' && input instanceof Request) {
            finalInput = new Request(resolvedUrl, input);
          }
        }

        try {
          const res = await nativeFetch(finalInput, init);
          if (shouldLog) {
            pushNetworkEvent({
              id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              method,
              url: sanitizeLoggedUrl(resolvedUrl),
              status: res.status,
              durationMs: Math.round(performance.now() - startedAt),
              ok: res.ok || res.status === 206,
              timestamp: Date.now(),
            });
          }
          return res;
        } catch (err: any) {
          if (shouldLog) {
            pushNetworkEvent({
              id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              method,
              url: sanitizeLoggedUrl(resolvedUrl),
              status: 'ERR',
              durationMs: Math.round(performance.now() - startedAt),
              ok: false,
              error: err?.message || 'Network Error',
              timestamp: Date.now(),
            });
          }
          throw err;
        }
      };

      const ownDesc = Object.getOwnPropertyDescriptor(window, 'fetch');
      if (!ownDesc || ownDesc.configurable) {
        Object.defineProperty(window, 'fetch', {
          value: wrappedFetch,
          writable: true,
          configurable: true,
          enumerable: true,
        });
      } else if (ownDesc.writable) {
        (window as unknown as { fetch: typeof wrappedFetch }).fetch = wrappedFetch;
      }
    }
  } catch (err) {
    console.warn('[ClSend] Unable to wrap window.fetch; continuing with native fetch:', err);
  }

  try {
    if (typeof XMLHttpRequest !== 'undefined' && XMLHttpRequest.prototype) {
      const openDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'open');
      if (!openDesc || openDesc.writable || openDesc.configurable) {
        const origOpen = XMLHttpRequest.prototype.open;
        const wrappedOpen = function (
          this: XMLHttpRequest,
          method: string,
          url: string | URL,
          async?: boolean,
          username?: string | null,
          password?: string | null
        ) {
          const resolved = resolveApiUrl(typeof url === 'string' ? url : url.toString());
          return origOpen.call(
            this,
            method,
            resolved,
            async === undefined ? true : async,
            username ?? null,
            password ?? null
          );
        };
        if (!openDesc || openDesc.configurable) {
          Object.defineProperty(XMLHttpRequest.prototype, 'open', {
            value: wrappedOpen,
            writable: true,
            configurable: true,
            enumerable: openDesc ? openDesc.enumerable : false,
          });
        } else {
          XMLHttpRequest.prototype.open = wrappedOpen as typeof XMLHttpRequest.prototype.open;
        }
      }
    }
  } catch (err) {
    console.warn('[ClSend] Unable to wrap XMLHttpRequest.prototype.open:', err);
  }
}
