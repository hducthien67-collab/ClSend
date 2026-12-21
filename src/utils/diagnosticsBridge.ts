import { isSupabaseConfigured, supabase, supabaseUrl } from '../supabase/config';
import { clsendWebRtcClient, getIceServersConfig } from './webrtcP2P';

export interface ClSendDiagAppSnapshot {
  supabaseConfigured: boolean;
  supabaseHost: string;
  authStatus: 'authenticated' | 'guest' | 'loading';
  signaling: ReturnType<typeof clsendWebRtcClient.getDiagnosticsSnapshot>;
  iceServerCount: number;
  hasTurnRelay: boolean;
}

export interface ClSendDiagSupabaseProbe {
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  error?: string;
}

export interface ClSendDiagBridge {
  getAppSnapshot: () => ClSendDiagAppSnapshot;
  probeSupabase: () => Promise<ClSendDiagSupabaseProbe>;
}

declare global {
  interface Window {
    __CLSEND_DIAG__?: ClSendDiagBridge;
  }
}

let getAuthStatusFn: () => 'authenticated' | 'guest' | 'loading' = () => 'loading';

export function registerDiagnosticsAuthState(
  getter: () => 'authenticated' | 'guest' | 'loading'
): void {
  getAuthStatusFn = getter;
}

function getSafeSupabaseHost(): string {
  if (!supabaseUrl) return '';
  try {
    return new URL(supabaseUrl).host;
  } catch {
    return '';
  }
}

export function installDiagnosticsBridge(): void {
  if (typeof window === 'undefined') return;

  window.__CLSEND_DIAG__ = {
    getAppSnapshot: (): ClSendDiagAppSnapshot => {
      let iceServerCount = 0;
      let hasTurnRelay = false;
      try {
        const servers = getIceServersConfig();
        iceServerCount = Array.isArray(servers) ? servers.length : 0;
        hasTurnRelay = Array.isArray(servers) && servers.some((s) => {
          const urls = Array.isArray(s?.urls) ? s.urls : [s?.urls];
          return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u));
        });
      } catch {}

      return {
        supabaseConfigured: Boolean(isSupabaseConfigured),
        supabaseHost: getSafeSupabaseHost(),
        authStatus: getAuthStatusFn(),
        signaling: clsendWebRtcClient.getDiagnosticsSnapshot(),
        iceServerCount,
        hasTurnRelay,
      };
    },

    probeSupabase: async (): Promise<ClSendDiagSupabaseProbe> => {
      if (!isSupabaseConfigured || !supabase) {
        return { ok: false, configured: false, latencyMs: 0, error: 'Chưa cấu hình biến môi trường' };
      }
      const start = performance.now();
      try {
        const timeoutPromise = new Promise<{ error: { message: string } }>((resolve) => {
          setTimeout(() => resolve({ error: { message: 'Quá thời gian chờ (5s)' } }), 5000);
        });
        const queryPromise = supabase
          .from('clsend_documents')
          .select('path', { head: true, count: 'exact' })
          .limit(1) as unknown as Promise<{
            error: { message?: string; code?: string } | null;
            status?: number;
            statusText?: string;
          }>;

        const result: any = await Promise.race([queryPromise, timeoutPromise]);
        const latencyMs = Math.max(1, Math.round(performance.now() - start));
        const httpStatus = typeof result?.status === 'number' ? result.status : 0;
        if (result?.error || httpStatus >= 400) {
          const code = result?.error?.code
            ? `[${String(result.error.code)}] `
            : httpStatus >= 400
              ? `[HTTP ${httpStatus}] `
              : '';
          const msg = String(
            result?.error?.message ||
            result?.statusText ||
            (httpStatus >= 400 ? 'Không truy vấn được bảng clsend_documents' : 'Lỗi truy vấn')
          ).slice(0, 80);
          return { ok: false, configured: true, latencyMs, error: `${code}${msg}` };
        }
        return { ok: true, configured: true, latencyMs };
      } catch (err: any) {
        const latencyMs = Math.max(1, Math.round(performance.now() - start));
        return {
          ok: false,
          configured: true,
          latencyMs,
          error: String(err?.message || 'Không kết nối được').slice(0, 80),
        };
      }
    },
  };
}
