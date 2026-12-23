import { isSupabaseConfigured, supabase, supabaseUrl } from '../supabase/config';
import { clsendWebRtcClient, getIceServersConfig } from './webrtcP2P';

export interface ClSendDiagRealtimeSnapshot {
  socketConnected: boolean;
  totalChannels: number;
  joined: number;
  joining: number;
  errored: number;
  closed: number;
}

export interface ClSendDiagAppSnapshot {
  supabaseConfigured: boolean;
  supabaseHost: string;
  authStatus: 'authenticated' | 'guest' | 'loading';
  signaling: ReturnType<typeof clsendWebRtcClient.getDiagnosticsSnapshot>;
  realtime: ClSendDiagRealtimeSnapshot;
  iceServerCount: number;
  hasTurnRelay: boolean;
}

export interface ClSendDiagSupabaseProbe {
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  httpStatus?: number;
  errorCode?: string;
  rowCount?: number | null;
  sessionStatus?: 'valid' | 'expiring_soon' | 'expired' | 'guest' | 'error';
  sessionExpiresInSec?: number | null;
  realtime?: ClSendDiagRealtimeSnapshot;
  diagnosis?: string;
  error?: string;
}

export interface ClSendDiagDeepReport {
  clockSkewSec: number | null;
  clockTone: 'is-ok' | 'is-warn' | 'is-err' | '';
  storage: {
    topKeys: Array<{ key: string; kb: number }>;
    corruptJsonKeys: string[];
    idbDbCount: number | null;
    cacheNames: Array<{ name: string; entries: number }>;
  };
  perf: {
    dnsMs: number;
    tcpMs: number;
    tlsMs: number;
    ttfbMs: number;
    domMs: number;
    loadMs: number;
    slowResources: Array<{ name: string; ms: number; kb: number }>;
    heavyMedia: Array<{ name: string; kb: number }>;
    failedSameOriginCount: number;
    jsHeapUsedMb: number | null;
    jsHeapLimitMb: number | null;
    jsHeapPct: number | null;
  };
  aiApi: {
    ok: boolean;
    status: number;
    latencyMs: number;
    spaFallback: boolean;
    note: string;
  };
  rootCauses: string[];
}

export interface ClSendDiagBridge {
  getAppSnapshot: () => ClSendDiagAppSnapshot;
  probeSupabase: () => Promise<ClSendDiagSupabaseProbe>;
  probeDeepSystem: () => Promise<ClSendDiagDeepReport>;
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

function inspectRealtimeInternals(): ClSendDiagRealtimeSnapshot {
  const empty: ClSendDiagRealtimeSnapshot = {
    socketConnected: false,
    totalChannels: 0,
    joined: 0,
    joining: 0,
    errored: 0,
    closed: 0,
  };
  if (!supabase) return empty;

  try {
    const rt: any = (supabase as any).realtime;
    const socketConnected = Boolean(rt && typeof rt.isConnected === 'function' ? rt.isConnected() : false);
    const channels: any[] = typeof supabase.getChannels === 'function' ? supabase.getChannels() : [];
    let joined = 0;
    let joining = 0;
    let errored = 0;
    let closed = 0;

    for (const ch of channels) {
      const state = String(ch?.state || '').toLowerCase();
      if (state === 'joined') joined++;
      else if (state === 'joining') joining++;
      else if (state === 'errored') errored++;
      else if (state === 'closed') closed++;
    }

    return {
      socketConnected,
      totalChannels: channels.length,
      joined,
      joining,
      errored,
      closed,
    };
  } catch {
    return empty;
  }
}

function classifySupabaseFailure(code: string, status: number, message: string): string {
  if (code === '42501' || status === 401 || status === 403) {
    return 'Thiếu quyền truy cập RLS hoặc token JWT đã hết hạn — thử đăng nhập lại hoặc kiểm tra policy bảng clsend_documents.';
  }
  if (code === 'PGRST116' || code === '42P01' || status === 404) {
    return 'Không tìm thấy bảng clsend_documents hoặc endpoint REST — kiểm tra schema Supabase.';
  }
  if (status === 429) {
    return 'Vượt giới hạn tốc độ Supabase (429) — giảm tần suất đọc/ghi hoặc đợi ít giây.';
  }
  if (status >= 500) {
    return `Máy chủ Supabase trả lỗi ${status} — có thể đang gián đoạn tạm thời.`;
  }
  if (/timeout|quá thời gian/i.test(message)) {
    return 'Truy vấn Supabase quá 5 giây — kiểm tra mạng, VPN hoặc khu vực máy chủ Supabase.';
  }
  return message || 'Lỗi kết nối Supabase không xác định.';
}

function shortResourceName(rawUrl: string): string {
  try {
    const u = new URL(rawUrl, window.location.origin);
    const path = u.pathname.length > 38 ? '…' + u.pathname.slice(-34) : u.pathname;
    return `${u.host === window.location.host ? '' : u.host}${path}`;
  } catch {
    return rawUrl.slice(-40);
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
        realtime: inspectRealtimeInternals(),
        iceServerCount,
        hasTurnRelay,
      };
    },

    probeSupabase: async (): Promise<ClSendDiagSupabaseProbe> => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          configured: false,
          latencyMs: 0,
          realtime: inspectRealtimeInternals(),
          diagnosis: 'Chưa cấu hình biến môi trường VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY.',
          error: 'Chưa cấu hình biến môi trường',
        };
      }

      const start = performance.now();

      const sessionCheckPromise = supabase.auth
        .getSession()
        .then(({ data, error }): {
          sessionStatus: NonNullable<ClSendDiagSupabaseProbe['sessionStatus']>;
          sessionExpiresInSec: number | null;
        } => {
          if (error) {
            return { sessionStatus: 'error', sessionExpiresInSec: null };
          }
          const session = data?.session;
          if (!session) {
            return { sessionStatus: 'guest', sessionExpiresInSec: null };
          }
          if (typeof session.expires_at === 'number') {
            const diffSec = Math.round(session.expires_at - Date.now() / 1000);
            if (diffSec <= 0) return { sessionStatus: 'expired', sessionExpiresInSec: diffSec };
            if (diffSec < 120) return { sessionStatus: 'expiring_soon', sessionExpiresInSec: diffSec };
            return { sessionStatus: 'valid', sessionExpiresInSec: diffSec };
          }
          return { sessionStatus: 'valid', sessionExpiresInSec: null };
        })
        .catch(() => ({
          sessionStatus: 'error' as const,
          sessionExpiresInSec: null as number | null,
        }));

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
            count?: number | null;
          }>;

        const [result, sessInfo] = await Promise.all([
          Promise.race([queryPromise, timeoutPromise]),
          sessionCheckPromise,
        ]);
        const { sessionStatus, sessionExpiresInSec } = sessInfo;
        const r: any = result;
        const latencyMs = Math.max(1, Math.round(performance.now() - start));
        const httpStatus = typeof r?.status === 'number' ? r.status : 0;
        const errorCode = r?.error?.code ? String(r.error.code) : '';
        const realtime = inspectRealtimeInternals();

        if (r?.error || httpStatus >= 400) {
          const codePrefix = errorCode
            ? `[${errorCode}] `
            : httpStatus >= 400
              ? `[HTTP ${httpStatus}] `
              : '';
          const msg = String(
            r?.error?.message ||
            r?.statusText ||
            (httpStatus >= 400 ? 'Không truy vấn được bảng clsend_documents' : 'Lỗi truy vấn')
          ).slice(0, 100);
          return {
            ok: false,
            configured: true,
            latencyMs,
            httpStatus,
            errorCode,
            sessionStatus,
            sessionExpiresInSec,
            realtime,
            diagnosis: classifySupabaseFailure(errorCode, httpStatus, msg),
            error: `${codePrefix}${msg}`,
          };
        }

        const diagnosis =
          sessionStatus === 'expired'
            ? 'Phiên đăng nhập JWT đã hết hạn — nên làm mới phiên hoặc đăng nhập lại.'
            : realtime.errored > 0
              ? `Có ${realtime.errored} kênh Supabase Realtime đang ở trạng thái lỗi.`
              : latencyMs > 1200
                ? 'Độ trễ truy vấn Supabase cao (>1.2s).'
                : 'REST, Auth và bảng clsend_documents đều phản hồi ổn định.';

        return {
          ok: true,
          configured: true,
          latencyMs,
          httpStatus,
          rowCount: typeof r?.count === 'number' ? r.count : null,
          sessionStatus,
          sessionExpiresInSec,
          realtime,
          diagnosis,
        };
      } catch (err: any) {
        const latencyMs = Math.max(1, Math.round(performance.now() - start));
        const msg = String(err?.message || 'Không kết nối được').slice(0, 100);
        const sessFallback = await sessionCheckPromise.catch(() => ({
          sessionStatus: 'error' as const,
          sessionExpiresInSec: null as number | null,
        }));
        return {
          ok: false,
          configured: true,
          latencyMs,
          sessionStatus: sessFallback.sessionStatus,
          sessionExpiresInSec: sessFallback.sessionExpiresInSec,
          realtime: inspectRealtimeInternals(),
          diagnosis: classifySupabaseFailure('', 0, msg),
          error: msg,
        };
      }
    },

    probeDeepSystem: async (): Promise<ClSendDiagDeepReport> => {
      const rootCauses: string[] = [];

      // 1. Server clock skew check via HTTP Date header
      let clockSkewSec: number | null = null;
      let clockTone: ClSendDiagDeepReport['clockTone'] = '';
      const clockPromise = (async () => {
        try {
          const res = await fetch(`/manifest.json?__clsend_clock=${Date.now()}`, {
            method: 'HEAD',
            cache: 'no-store',
          });
          const dateHeader = res.headers.get('date');
          if (dateHeader) {
            const serverMs = Date.parse(dateHeader);
            if (!Number.isNaN(serverMs)) {
              clockSkewSec = Math.round((Date.now() - serverMs) / 1000);
              const abs = Math.abs(clockSkewSec);
              if (abs > 120) {
                clockTone = 'is-err';
                rootCauses.push(`Đồng hồ thiết bị lệch ${clockSkewSec > 0 ? '+' : ''}${clockSkewSec}s so với máy chủ (dễ gây lỗi JWT Auth & TLS).`);
              } else if (abs > 30) {
                clockTone = 'is-warn';
              } else {
                clockTone = 'is-ok';
              }
            }
          }
        } catch {}
      })();

      // 2. AI API endpoint reachability & SPA HTML fallback check
      let aiApi: ClSendDiagDeepReport['aiApi'] = {
        ok: false,
        status: 0,
        latencyMs: 0,
        spaFallback: false,
        note: 'Chưa kiểm tra',
      };
      const aiPromise = (async () => {
        const start = performance.now();
        try {
          const res = await fetch(`/api/ai-assistant?__clsend_diag=1`, {
            method: 'OPTIONS',
            cache: 'no-store',
          });
          const latencyMs = Math.max(1, Math.round(performance.now() - start));
          const ctype = (res.headers.get('content-type') || '').toLowerCase();
          const spaFallback = ctype.includes('text/html');
          if (spaFallback) {
            aiApi = {
              ok: false,
              status: res.status,
              latencyMs,
              spaFallback: true,
              note: 'Bị trả HTML (SPA rewrite đè lên /api/ai-assistant)',
            };
            rootCauses.push('Route /api/ai-assistant đang trả về HTML thay vì API backend (kiểm tra rewrite Vercel/server).');
          } else if (res.ok || res.status === 204 || res.status === 405) {
            aiApi = {
              ok: true,
              status: res.status,
              latencyMs,
              spaFallback: false,
              note: `Sẵn sàng (${latencyMs} ms)`,
            };
          } else {
            aiApi = {
              ok: false,
              status: res.status,
              latencyMs,
              spaFallback: false,
              note: `HTTP ${res.status} (${latencyMs} ms)`,
            };
            rootCauses.push(`Endpoint /api/ai-assistant trả về HTTP ${res.status}.`);
          }
        } catch {
          aiApi = {
            ok: false,
            status: 0,
            latencyMs: Math.max(1, Math.round(performance.now() - start)),
            spaFallback: false,
            note: 'Không kết nối được',
          };
        }
      })();

      // 3. Storage forensics: top largest localStorage keys + corrupt JSON check + IDB & caches
      const topKeysRaw: Array<{ key: string; kb: number }> = [];
      const corruptJsonKeys: string[] = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          const v = localStorage.getItem(k) || '';
          const kb = Number((((k.length + v.length) * 2) / 1024).toFixed(1));
          topKeysRaw.push({ key: k, kb });
          if (
            /^clsend_|^cloudsend_/i.test(k) &&
            v.length > 1 &&
            (v[0] === '{' || v[0] === '[')
          ) {
            try {
              JSON.parse(v);
            } catch {
              corruptJsonKeys.push(k);
            }
          }
        }
        topKeysRaw.sort((a, b) => b.kb - a.kb);
      } catch {}

      if (corruptJsonKeys.length > 0) {
        rootCauses.push(`Phát hiện ${corruptJsonKeys.length} khóa localStorage bị hỏng JSON: ${corruptJsonKeys.slice(0, 3).join(', ')}.`);
      }

      let idbDbCount: number | null = null;
      const cacheNames: Array<{ name: string; entries: number }> = [];
      const storageAsyncPromise = (async () => {
        try {
          if (typeof indexedDB !== 'undefined' && typeof (indexedDB as any).databases === 'function') {
            const dbs = await (indexedDB as any).databases();
            if (Array.isArray(dbs)) idbDbCount = dbs.length;
          }
        } catch {}
        try {
          if (typeof caches !== 'undefined' && caches.keys) {
            const names = await caches.keys();
            for (const name of names.slice(0, 12)) {
              try {
                const c = await caches.open(name);
                const keys = await c.keys();
                cacheNames.push({ name, entries: keys.length });
              } catch {}
            }
          }
        } catch {}
      })();

      // 4. Performance, network timing, slow/heavy/failed resources & JS heap
      const navEntries = performance.getEntriesByType?.('navigation') || [];
      const nav = navEntries[0] as PerformanceNavigationTiming | undefined;
      const dnsMs = nav ? Math.max(0, Math.round(nav.domainLookupEnd - nav.domainLookupStart)) : 0;
      const tcpMs = nav ? Math.max(0, Math.round(nav.connectEnd - nav.connectStart)) : 0;
      const tlsMs = nav && nav.secureConnectionStart > 0 ? Math.max(0, Math.round(nav.connectEnd - nav.secureConnectionStart)) : 0;
      const ttfbMs = nav ? Math.max(0, Math.round(nav.responseStart - nav.requestStart)) : 0;
      const domMs = nav ? Math.max(0, Math.round(nav.domContentLoadedEventEnd)) : 0;
      const loadMs = nav && nav.loadEventEnd > 0 ? Math.max(0, Math.round(nav.loadEventEnd)) : 0;

      const slowResources: Array<{ name: string; ms: number; kb: number }> = [];
      const heavyMedia: Array<{ name: string; kb: number }> = [];
      let failedSameOriginCount = 0;

      try {
        const resEntries = (performance.getEntriesByType?.('resource') || []) as PerformanceResourceTiming[];
        for (const r of resEntries) {
          if (!r || !r.name || r.name.includes('__clsend_')) continue;
          const kb = Math.round(((r.transferSize || r.encodedBodySize || 0) as number) / 1024);
          const ms = Math.round(r.duration || 0);
          if (ms >= 1500) {
            slowResources.push({ name: shortResourceName(r.name), ms, kb });
          }
          if ((r.initiatorType === 'img' || r.initiatorType === 'video' || /\.(gif|png|jpg|jpeg|webp|mp4)(\?|$)/i.test(r.name)) && kb >= 500) {
            heavyMedia.push({ name: shortResourceName(r.name), kb });
          }
          if (
            r.name.startsWith(window.location.origin) &&
            r.responseEnd > 0 &&
            (r.responseStatus === 0 || (typeof r.responseStatus === 'number' && r.responseStatus >= 400))
          ) {
            failedSameOriginCount++;
          }
        }
        slowResources.sort((a, b) => b.ms - a.ms);
        heavyMedia.sort((a, b) => b.kb - a.kb);
      } catch {}

      let jsHeapUsedMb: number | null = null;
      let jsHeapLimitMb: number | null = null;
      let jsHeapPct: number | null = null;
      const mem = (performance as any).memory;
      if (mem && typeof mem.usedJSHeapSize === 'number' && typeof mem.jsHeapSizeLimit === 'number' && mem.jsHeapSizeLimit > 0) {
        jsHeapUsedMb = Math.round(mem.usedJSHeapSize / (1024 * 1024));
        jsHeapLimitMb = Math.round(mem.jsHeapSizeLimit / (1024 * 1024));
        jsHeapPct = Math.round((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100);
        if (jsHeapPct >= 80) {
          rootCauses.push(`Bộ nhớ JS Heap đang cao (${jsHeapPct}% — ${jsHeapUsedMb}/${jsHeapLimitMb} MB), nên tải lại trang nếu thấy giật.`);
        }
      }

      if (heavyMedia.length > 0) {
        rootCauses.push(`Phát hiện ${heavyMedia.length} ảnh/media nặng (>=500 KB), lớn nhất: ${heavyMedia[0].name} (${heavyMedia[0].kb} KB).`);
      }
      if (slowResources.length >= 3) {
        rootCauses.push(`Có ${slowResources.length} tài nguyên tải chậm (>=1.5s), chậm nhất: ${slowResources[0].name} (${slowResources[0].ms} ms).`);
      }
      if (failedSameOriginCount > 0) {
        rootCauses.push(`Có ${failedSameOriginCount} request nội bộ lỗi HTTP >=400 hoặc bị chặn.`);
      }

      await Promise.all([clockPromise, aiPromise, storageAsyncPromise]);

      return {
        clockSkewSec,
        clockTone,
        storage: {
          topKeys: topKeysRaw.slice(0, 3),
          corruptJsonKeys,
          idbDbCount,
          cacheNames,
        },
        perf: {
          dnsMs,
          tcpMs,
          tlsMs,
          ttfbMs,
          domMs,
          loadMs,
          slowResources: slowResources.slice(0, 5),
          heavyMedia: heavyMedia.slice(0, 5),
          failedSameOriginCount,
          jsHeapUsedMb,
          jsHeapLimitMb,
          jsHeapPct,
        },
        aiApi,
        rootCauses,
      };
    },
  };
}
