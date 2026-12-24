import { Component, ErrorInfo, ReactNode, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';
import { installGlobalNetworkInterceptor } from './utils/apiOrigin';
import { isOAuthPopupCallbackWindow } from './supabase/client';
import { relayOAuthPopupCallback, type OAuthPopupRelayResult } from './supabase/authCompat';

installGlobalNetworkInterceptor();

const SW_RELOAD_GUARD_KEY = 'clsend_sw_auto_reload_at';

function triggerDebouncedAppReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || 0);
    if (Date.now() - last < 8000) return false;
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
  } catch {}
  window.location.reload();
  return true;
}

function isStaleChunkOrReactMismatchError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    msg.includes('Invalid hook call') ||
    /Cannot read properties of null \(reading ['"]use[A-Z]/.test(msg) ||
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk')
  );
}

async function clearStaleCachesAndReload() {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {}
  window.location.reload();
}

class RootErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string; isChunkMismatch: boolean }
> {
  state = { hasError: false, message: '', isChunkMismatch: false };

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected error',
      isChunkMismatch: isStaleChunkOrReactMismatchError(error),
    };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    if (isStaleChunkOrReactMismatchError(error)) {
      triggerDebouncedAppReload();
    } else {
      console.error('RootErrorBoundary caught runtime error:', error);
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.state.isChunkMismatch) {
        return (
          <div className="min-h-screen bg-[#020617] text-slate-100 flex items-center justify-center p-6">
            <div className="max-w-sm w-full rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center space-y-4">
              <p className="text-sm font-semibold text-white">
                Phiên ứng dụng vừa được cập nhật
              </p>
              <p className="text-xs text-slate-400">
                Vui lòng tải lại trang để đồng bộ phiên bản mới nhất.
              </p>
              <button
                type="button"
                onClick={() => void clearStaleCachesAndReload()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Tải lại trang
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-[#020617] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center space-y-4">
            <p className="text-sm font-semibold text-white">
              Đã xảy ra lỗi hiển thị tạm thời
            </p>
            <p className="text-xs text-slate-400 break-words">
              {this.state.message || 'Không thể tải thành phần giao diện này.'}
            </p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '', isChunkMismatch: false })}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Thử lại
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Tải lại trang
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

if (typeof window !== 'undefined') {
  // Recover automatically if an older cached index.html requests a deleted hashed chunk after a new deploy
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerDebouncedAppReload();
  });

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let controllerReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || controllerReloaded) return;
      controllerReloaded = true;
      triggerDebouncedAppReload();
    });
  }
}

const isOAuthPopup = isOAuthPopupCallbackWindow();
const oauthPopupRelayPromise: Promise<OAuthPopupRelayResult> | null = isOAuthPopup
  ? relayOAuthPopupCallback()
  : null;

function OAuthPopupBridgeView() {
  const [status, setStatus] = useState<'relaying' | 'done' | 'error'>('relaying');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const res = oauthPopupRelayPromise
          ? await oauthPopupRelayPromise
          : await relayOAuthPopupCallback();
        if (!active) return;
        if (res.hasError) {
          setStatus('error');
          setErrorMsg(res.errorMessage || 'Đăng nhập OAuth bị hủy hoặc gặp lỗi.');
        } else {
          setStatus('done');
        }
      } catch (err: any) {
        if (!active) return;
        setStatus('error');
        setErrorMsg(err?.message || 'Không thể hoàn tất đồng bộ phiên đăng nhập.');
      }

      // Close popup automatically after handoff completes
      setTimeout(() => {
        try {
          window.close();
        } catch {
          // Ignore browser restriction if close is blocked
        }
      }, 150);
    };
    void run();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-sm w-full rounded-2xl bg-slate-900/95 border border-slate-800 p-6 text-center space-y-4 shadow-2xl">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
          {status === 'error' ? (
            <span className="text-rose-400 text-xl font-bold">!</span>
          ) : status === 'done' ? (
            <span className="text-emerald-400 text-xl font-bold">✓</span>
          ) : (
            <div className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
          )}
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-bold text-white">
            {status === 'error'
              ? 'Đăng nhập chưa hoàn tất'
              : status === 'done'
              ? 'Đăng nhập thành công!'
              : 'Đang hoàn tất đăng nhập ClSend...'}
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {status === 'error'
              ? errorMsg
              : status === 'done'
              ? 'Phiên đăng nhập đã được chuyển về ClSend. Cửa sổ này sẽ tự đóng — bạn có thể quay lại màn hình chính.'
              : 'Đang đồng bộ phiên xác thực về cửa sổ chính của bạn...'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              try {
                window.close();
              } catch {}
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Đóng cửa sổ
          </button>
          <button
            type="button"
            onClick={() => {
              window.location.replace('/');
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer transition-colors"
          >
            Mở ClSend tại đây
          </button>
        </div>
      </div>
    </div>
  );
}

if (isOAuthPopup) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <OAuthPopupBridgeView />
    </StrictMode>
  );
} else {
  // Register PWA service worker only in production builds so dev Vite modules are never intercepted
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        const checkForUpdate = () => {
          registration.update().catch(() => {});
        };
        // Defer initial SW update check so it never competes with first paint / LCP on mobile
        window.setTimeout(checkForUpdate, 4000);
        window.addEventListener('focus', checkForUpdate);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            checkForUpdate();
          }
        });
        window.setInterval(checkForUpdate, 15 * 60 * 1000);
      },
      onNeedRefresh() {
        console.info('PWA content refreshed');
      },
      onOfflineReady() {
        console.info('PWA ready for offline operation');
      },
    });
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => { r.unregister().catch(() => {}); });
    }).catch(() => {});
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RootErrorBoundary>
        <App />
      </RootErrorBoundary>
    </StrictMode>,
  );
}

