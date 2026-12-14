import React, { useEffect, useState } from 'react';
import {
  Activity,
  Box,
  Check,
  Code2,
  Copy,
  Cpu,
  Download,
  EyeOff,
  FilePlus2,
  Flame,
  Gauge,
  Globe,
  Grid,
  HardDrive,
  Laptop,
  Layers,
  MonitorSmartphone,
  Palette,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  Type,
  Upload,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import {
  clearLocalDevPerfLogs,
  devConsoleLog,
  DevAccentTheme,
  DevAtmosphereEffect,
  DevCursorTrailMode,
  DevFontPreset,
  DevRadiusPreset,
  DevScreenFilter,
  DevViewportPreview,
  exportDevConfigJson,
  importDevConfigJson,
  useLocalDevMode,
} from '../utils/localDevMode';
import {
  clearNetworkEvents,
  DEFAULT_CLOUD_API_ORIGIN,
  getCustomApiOrigin,
  getRecentNetworkEvents,
  getRuntimeApiOrigin,
  isPackagedDesktopOrigin,
  NetworkMonitorEvent,
  setCustomApiOrigin,
  subscribeNetworkEvents,
  validateApiOriginUrl,
} from '../utils/apiOrigin';
import {
  AUDIO_OVERCLOCK_MAX,
  AUDIO_OVERCLOCK_MIN,
  clampAudioOverclockPercent,
} from '../utils/sound';
import { BOSS_KEY_TOGGLE_EVENT } from './DevPlaygroundOverlay';
import { sanitizeFilename } from '../utils/fileSecurity';
import { showGlobalToast } from '../utils/toast';

interface DeveloperModePanelProps {
  isDev: boolean;
  compact?: boolean;
  onAfterLock?: () => void;
}

interface LocalEnvMetrics {
  viewport: string;
  dpr: string;
  online: boolean;
  standalone: boolean;
  webrtc: boolean;
  storageKb: string;
  logCount: number;
}

interface StorageInspection {
  localStorageKb: number;
  sessionStorageKb: number;
  idbEntries: number;
  idbMb: number;
  swCacheCount: number;
}

interface BenchmarkReport {
  apiPingMs: string;
  sha256Mbps: string;
  idbWriteReadMs: string;
  webrtcStun: string;
  ranAt: string;
}

function readLocalMetrics(): LocalEnvMetrics {
  if (typeof window === 'undefined') {
    return {
      viewport: '—',
      dpr: '1',
      online: true,
      standalone: false,
      webrtc: false,
      storageKb: '0 KB',
      logCount: 0,
    };
  }

  let totalBytes = 0;
  let logCount = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      const v = localStorage.getItem(k) || '';
      totalBytes += (k.length + v.length) * 2;
    }
    const rawLogs = localStorage.getItem('clsend_perf_debug_logs_v2');
    if (rawLogs) {
      const parsed = JSON.parse(rawLogs);
      if (Array.isArray(parsed)) logCount = parsed.length;
    }
  } catch {}

  const standalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    Boolean((window.navigator as any).standalone);

  return {
    viewport: `${window.innerWidth} × ${window.innerHeight} px`,
    dpr: `${(window.devicePixelRatio || 1).toFixed(2)}x`,
    online: navigator.onLine,
    standalone,
    webrtc: typeof RTCPeerConnection !== 'undefined',
    storageKb: `${(totalBytes / 1024).toFixed(1)} KB`,
    logCount,
  };
}

async function inspectStorageUsage(): Promise<StorageInspection> {
  let localBytes = 0;
  let sessionBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      localBytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
    }
  } catch {}
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i) || '';
      sessionBytes += (k.length + (sessionStorage.getItem(k) || '').length) * 2;
    }
  } catch {}

  let idbEntries = 0;
  let idbBytes = 0;
  try {
    if (typeof indexedDB !== 'undefined') {
      await new Promise<void>((resolve) => {
        const req = indexedDB.open('ClSend_FileCache_DB');
        req.onerror = () => resolve();
        req.onupgradeneeded = () => {
          // Keep existing schema untouched
          req.transaction?.abort();
          resolve();
        };
        req.onsuccess = () => {
          const db = req.result;
          try {
            if (!db.objectStoreNames.contains('files')) {
              db.close();
              resolve();
              return;
            }
            const tx = db.transaction('files', 'readonly');
            const store = tx.objectStore('files');
            const getAllReq = store.getAll();
            getAllReq.onsuccess = () => {
              const items = Array.isArray(getAllReq.result) ? getAllReq.result : [];
              idbEntries = items.length;
              for (const item of items) {
                if (item?.blob instanceof Blob) idbBytes += item.blob.size;
                else if (item instanceof Blob) idbBytes += item.size;
              }
              db.close();
              resolve();
            };
            getAllReq.onerror = () => {
              db.close();
              resolve();
            };
          } catch {
            db.close();
            resolve();
          }
        };
      });
    }
  } catch {}

  let swCacheCount = 0;
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      swCacheCount = names.length;
    }
  } catch {}

  return {
    localStorageKb: +(localBytes / 1024).toFixed(1),
    sessionStorageKb: +(sessionBytes / 1024).toFixed(1),
    idbEntries,
    idbMb: +(idbBytes / (1024 * 1024)).toFixed(2),
    swCacheCount,
  };
}

export const DeveloperModePanel: React.FC<DeveloperModePanelProps> = ({
  isDev,
  compact = false,
  onAfterLock,
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);
  const { unlocked, isDebugLogActive, settings, updateSettings, resetAll, lock } = useLocalDevMode(isDev);

  const [subTab, setSubTab] = useState<'playground' | 'utilities' | 'system'>('playground');
  const [metrics, setMetrics] = useState<LocalEnvMetrics>(() => readLocalMetrics());
  const [clearedLocal, setClearedLocal] = useState(false);
  const [overclockInput, setOverclockInput] = useState<string>(() =>
    String(clampAudioOverclockPercent(settings.audioOverclockMax, AUDIO_OVERCLOCK_MIN))
  );

  // Utilities state
  const [customOriginInput, setCustomOriginInput] = useState<string>(() => getCustomApiOrigin());
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkReport, setBenchmarkReport] = useState<BenchmarkReport | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageInspection | null>(null);
  const [netEvents, setNetEvents] = useState<NetworkMonitorEvent[]>(() => getRecentNetworkEvents());
  const [dummySizeMb, setDummySizeMb] = useState<1 | 10 | 50 | 100>(10);
  const [dummyExt, setDummyExt] = useState<'bin' | 'mp4' | 'txt'>('bin');
  const [presetText, setPresetText] = useState<string>('');
  const [copiedPreset, setCopiedPreset] = useState(false);

  useEffect(() => {
    setOverclockInput(
      String(clampAudioOverclockPercent(settings.audioOverclockMax, AUDIO_OVERCLOCK_MIN))
    );
  }, [settings.audioOverclockMax]);

  const refreshMetrics = () => {
    setMetrics(readLocalMetrics());
  };

  const refreshStorage = async () => {
    const info = await inspectStorageUsage();
    setStorageInfo(info);
  };

  useEffect(() => {
    refreshMetrics();
    void refreshStorage();
    const onResize = () => refreshMetrics();
    const unsubNet = subscribeNetworkEvents(() => setNetEvents(getRecentNetworkEvents()));
    window.addEventListener('resize', onResize);
    window.addEventListener('online', onResize);
    window.addEventListener('offline', onResize);
    window.addEventListener('clsend-local-dev-change', onResize);
    return () => {
      unsubNet();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('online', onResize);
      window.removeEventListener('offline', onResize);
      window.removeEventListener('clsend-local-dev-change', onResize);
    };
  }, []);

  const handleToggleDebugLog = () => {
    const next = !isDebugLogActive;
    if (next) {
      try {
        localStorage.setItem('clsend_perf_debug_visible_v2', 'true');
      } catch {}
    }
    updateSettings({ debugLogEnabled: next });
    devConsoleLog('DebugLog', next ? 'Enabled locally' : 'Disabled locally');
    showGlobalToast(
      next
        ? pick('Đã bật Debug Log trên thiết bị này.', 'Debug Log enabled on this device.', '已在此设备上启用调试日志。')
        : pick('Đã tắt Debug Log.', 'Debug Log disabled.', '已关闭调试日志。'),
      'info'
    );
  };

  const handleClearLogs = () => {
    clearLocalDevPerfLogs();
    refreshMetrics();
    setClearedLocal(true);
    setTimeout(() => setClearedLocal(false), 1800);
    showGlobalToast(
      pick('Đã xóa toàn bộ lịch sử Debug Log cục bộ.', 'Cleared all local Debug Log history.', '已清空本地调试日志记录。'),
      'success'
    );
  };

  const handleShowDebugWidget = () => {
    try {
      localStorage.setItem('clsend_perf_debug_visible_v2', 'true');
      localStorage.setItem('clsend_perf_debug_expanded_v2', 'true');
    } catch {}
    updateSettings({ debugLogEnabled: true });
    showGlobalToast(
      pick('Đã hiển thị cửa sổ Debug Log ở góc dưới trái.', 'Debug Log panel is now visible at bottom-left.', '调试日志面板已显示在左下角。'),
      'info'
    );
  };

  const handleLockDevMode = () => {
    lock();
    showGlobalToast(
      pick('Đã tắt và ẩn tab Chế độ Nhà phát triển.', 'Developer Mode turned off and hidden.', '已关闭并隐藏开发者模式标签页。'),
      'info'
    );
    onAfterLock?.();
  };

  const handlePanicReset = () => {
    resetAll();
    showGlobalToast(
      pick('Đã khôi phục toàn bộ hiệu ứng & tinh chỉnh về mặc định!', 'Restored all playground effects & tweaks to default!', '已将所有特效与调试选项恢复默认！'),
      'success'
    );
  };

  const handleToggleAudioOverclock = () => {
    const next = !settings.audioOverclockEnabled;
    const clampedMax = clampAudioOverclockPercent(overclockInput, settings.audioOverclockMax);
    setOverclockInput(String(clampedMax));
    updateSettings({
      audioOverclockEnabled: next,
      audioOverclockMax: clampedMax,
    });
    showGlobalToast(
      next
        ? pick(
            `Đã bật Ép xung âm thanh (giới hạn kéo tối đa ${clampedMax}% trong Thông báo & Âm thanh).`,
            `Audio Overclock enabled (slider ceiling set to ${clampedMax}% in Notifications & Sound).`,
            `已开启音频超频（“通知与声音”滑块上限已扩展至 ${clampedMax}%）。`
          )
        : pick(
            'Đã tắt Ép xung âm thanh (giới hạn thanh trượt về lại 100%).',
            'Audio Overclock disabled (slider ceiling restored to 100%).',
            '已关闭音频超频（滑块上限恢复至 100%）。'
          ),
      'info'
    );
  };

  const commitOverclockLimit = (rawValue?: string | number, silent = false) => {
    const source = rawValue !== undefined ? rawValue : overclockInput;
    const clamped = clampAudioOverclockPercent(source, settings.audioOverclockMax);
    setOverclockInput(String(clamped));
    updateSettings({ audioOverclockMax: clamped });
    if (!silent) {
      showGlobalToast(
        pick(
          `Đã đặt mức ép xung âm thanh tối đa ${clamped}% và đồng bộ sang Thông báo & Âm thanh.`,
          `Audio Overclock ceiling set to ${clamped}% and synced to Notifications & Sound.`,
          `已将音频超频上限设为 ${clamped}% 并同步至“通知与声音”。`
        ),
        'success'
      );
    }
  };

  const handleRunBenchmark = async () => {
    if (benchmarkRunning) return;
    setBenchmarkRunning(true);
    try {
      // 1. Real Cloud API Ping
      const origin = getRuntimeApiOrigin();
      let apiPingMs = 'ERR';
      try {
        const t0 = performance.now();
        const res = await fetch(`${origin}/api/health`, { cache: 'no-store' });
        const dt = Math.round(performance.now() - t0);
        apiPingMs = res.ok ? `${dt} ms` : `HTTP ${res.status}`;
      } catch {
        apiPingMs = 'OFFLINE / ERR';
      }

      // 2. Real WebCrypto SHA-256 throughput on 8 MB buffer
      let sha256Mbps = 'N/A';
      try {
        if (crypto?.subtle) {
          const buf = new Uint8Array(8 * 1024 * 1024);
          buf[0] = 0x43;
          buf[buf.length - 1] = 0x53;
          const t0 = performance.now();
          await crypto.subtle.digest('SHA-256', buf);
          const sec = Math.max(0.001, (performance.now() - t0) / 1000);
          sha256Mbps = `${(8 / sec).toFixed(0)} MB/s`;
        }
      } catch {}

      // 3. Real IndexedDB write + read latency
      let idbWriteReadMs = 'N/A';
      try {
        const t0 = performance.now();
        await new Promise<void>((resolve) => {
          const req = indexedDB.open('ClSend_DevBench_DB', 1);
          req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains('bench')) {
              req.result.createObjectStore('bench');
            }
          };
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction('bench', 'readwrite');
            tx.objectStore('bench').put(new Uint8Array(64 * 1024), 'probe');
            tx.oncomplete = () => {
              const rtx = db.transaction('bench', 'readonly');
              const greq = rtx.objectStore('bench').get('probe');
              greq.onsuccess = () => {
                db.close();
                resolve();
              };
              greq.onerror = () => {
                db.close();
                resolve();
              };
            };
            tx.onerror = () => {
              db.close();
              resolve();
            };
          };
          req.onerror = () => resolve();
        });
        idbWriteReadMs = `${Math.round(performance.now() - t0)} ms`;
      } catch {}

      // 4. Real WebRTC STUN ICE probe
      let webrtcStun = 'Unsupported';
      if (typeof RTCPeerConnection !== 'undefined') {
        webrtcStun = await new Promise<string>((resolve) => {
          let settled = false;
          const pc = new RTCPeerConnection({
            iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
          });
          const done = (txt: string) => {
            if (settled) return;
            settled = true;
            try {
              pc.close();
            } catch {}
            resolve(txt);
          };
          const timer = setTimeout(() => done('Timeout (Local OK)'), 3500);
          pc.onicecandidate = (ev) => {
            if (ev.candidate?.candidate?.includes('srflx')) {
              clearTimeout(timer);
              done('OK (STUN Relay Ready)');
            } else if (!ev.candidate) {
              clearTimeout(timer);
              done('Host Only');
            }
          };
          try {
            pc.createDataChannel('bench');
            pc.createOffer()
              .then((offer) => pc.setLocalDescription(offer))
              .catch(() => {
                clearTimeout(timer);
                done('Error');
              });
          } catch {
            clearTimeout(timer);
            done('Error');
          }
        });
      }

      setBenchmarkReport({
        apiPingMs,
        sha256Mbps,
        idbWriteReadMs,
        webrtcStun,
        ranAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setBenchmarkRunning(false);
    }
  };

  const handleSaveCustomOrigin = (valToSave?: string) => {
    const candidate = (valToSave !== undefined ? valToSave : customOriginInput).trim();
    if (!candidate) {
      setCustomApiOrigin('');
      setCustomOriginInput('');
      showGlobalToast(
        pick('Đã đặt lại máy chủ API về mặc định.', 'Reset backend API origin to default.', '已重置 API 服务器地址为默认值。'),
        'success'
      );
      return;
    }
    const valid = validateApiOriginUrl(candidate);
    if (!valid) {
      showGlobalToast(
        pick(
          'URL không hợp lệ! Chỉ chấp nhận https://... hoặc http://localhost:port.',
          'Invalid URL! Only https://... or http://localhost:port origins are allowed.',
          'URL 无效！仅允许 https://... 或 http://localhost:port。'
        ),
        'error'
      );
      return;
    }
    setCustomApiOrigin(valid);
    setCustomOriginInput(valid);
    showGlobalToast(
      pick(`Đã chuyển máy chủ API sang: ${valid}`, `Backend API switched to: ${valid}`, `已切换后端服务器至：${valid}`),
      'success'
    );
  };

  const handleClearSelectiveCache = async (target: 'sw' | 'idb' | 'logs') => {
    if (target === 'sw') {
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        showGlobalToast(pick('Đã xóa bộ nhớ đệm Service Worker.', 'Cleared Service Worker caches.', '已清理 Service Worker 缓存。'), 'success');
      } catch {}
    } else if (target === 'idb') {
      try {
        indexedDB.deleteDatabase('ClSend_FileCache_DB');
        showGlobalToast(pick('Đã xóa bộ nhớ đệm tệp IndexedDB.', 'Cleared IndexedDB file cache.', '已清理 IndexedDB 文件缓存。'), 'success');
      } catch {}
    } else {
      clearLocalDevPerfLogs();
      clearNetworkEvents();
      showGlobalToast(pick('Đã xóa nhật ký hiệu năng & mạng.', 'Cleared performance & network logs.', '已清理性能与网络日志。'), 'success');
    }
    await refreshStorage();
    refreshMetrics();
  };

  const buildDummyFile = (): File => {
    const bytes = dummySizeMb * 1024 * 1024;
    const chunk = new Uint8Array(Math.min(bytes, 1024 * 1024));
    for (let i = 0; i < chunk.length; i++) {
      chunk[i] = dummyExt === 'txt' ? 65 + (i % 26) : (i * 31 + 17) & 0xff;
    }
    const parts: BlobPart[] = [];
    let remaining = bytes;
    while (remaining > 0) {
      const sliceLen = Math.min(remaining, chunk.length);
      parts.push(sliceLen === chunk.length ? chunk : chunk.subarray(0, sliceLen));
      remaining -= sliceLen;
    }
    const safeName = sanitizeFilename(`ClSend_Test_${dummySizeMb}MB.${dummyExt}`);
    const mime =
      dummyExt === 'mp4'
        ? 'video/mp4'
        : dummyExt === 'txt'
        ? 'text/plain'
        : 'application/octet-stream';
    return new File(parts, safeName, { type: mime });
  };

  const handleGenerateDummy = (mode: 'download' | 'queue') => {
    const file = buildDummyFile();
    if (mode === 'download') {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      showGlobalToast(
        pick(`Đã tạo và tải xuống ${file.name}!`, `Generated and downloaded ${file.name}!`, `已生成并下载 ${file.name}！`),
        'success'
      );
    } else {
      window.dispatchEvent(new CustomEvent('clsend-dev-inject-files', { detail: { files: [file] } }));
      showGlobalToast(
        pick(`Đã đưa ${file.name} vào hàng chờ tab Gửi!`, `Queued ${file.name} into Send tab!`, `已将 ${file.name} 加入发送队列！`),
        'success'
      );
    }
  };

  const handleCopyNetworkJson = () => {
    try {
      navigator.clipboard.writeText(JSON.stringify(netEvents, null, 2));
      showGlobalToast(pick('Đã sao chép nhật ký mạng JSON.', 'Copied network log JSON.', '已复制网络日志 JSON。'), 'success');
    } catch {}
  };

  const handleExportNetworkTxt = () => {
    const lines = netEvents.map(
      (ev) => `[${new Date(ev.timestamp).toISOString()}] ${ev.method} ${ev.url} -> ${ev.status} (${ev.durationMs}ms)`
    );
    const blob = new Blob([lines.join('\n') || 'No network events recorded'], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clsend-netlog-${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleExportPreset = () => {
    const json = exportDevConfigJson();
    setPresetText(json);
    try {
      navigator.clipboard.writeText(json);
      setCopiedPreset(true);
      setTimeout(() => setCopiedPreset(false), 1800);
    } catch {}
    showGlobalToast(pick('Đã xuất cấu hình Dev Mode JSON!', 'Exported Dev Mode preset JSON!', '已导出开发者配置 JSON！'), 'success');
  };

  const handleImportPreset = () => {
    if (!presetText.trim()) return;
    const imported = importDevConfigJson(presetText);
    if (!imported) {
      showGlobalToast(pick('Chuỗi JSON cấu hình không hợp lệ.', 'Invalid JSON config string.', '无效的配置 JSON 字符串。'), 'error');
      return;
    }
    showGlobalToast(pick('Đã nạp cấu hình Dev Mode!', 'Imported Dev Mode preset!', '已成功导入开发者配置！'), 'success');
  };

  const renderSwitch = (checked: boolean, onToggle: () => void, ariaLabel: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className="min-w-[48px] min-h-[36px] flex items-center justify-end cursor-pointer shrink-0"
    >
      <span
        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
          checked ? 'bg-emerald-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        {!compact ? (
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-emerald-400" />
              <span>{pick('Chế độ Nhà phát triển (Cục bộ)', 'Developer Mode (Local)', '开发者模式（本地）')}</span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {isDev ? 'DEV' : 'LOCAL'}
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {pick(
                '20+ công cụ tùy biến giao diện, thử nghiệm hiệu ứng & tiện ích kỹ thuật cục bộ.',
                '20+ UI playground customizations, chaos experiments & power utilities.',
                '20+ 界面定制、特效实验与本地高级工具。'
              )}
            </p>
          </div>
        ) : (
          <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
            <Code2 className="w-4 h-4" />
            <span>{pick('Lab Nhà phát triển (20+ tính năng)', 'Developer Lab (20+ tools)', '开发者实验室（20+ 功能）')}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handlePanicReset}
          className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{pick('Khôi phục mặc định 1 chạm', '1-Click Panic Reset', '一键恢复默认')}</span>
        </button>
      </div>

      {/* Segmented Sub-Tab Navigation */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-950/90 border border-slate-800">
        <button
          type="button"
          onClick={() => setSubTab('playground')}
          className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            subTab === 'playground'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{pick('Giao diện (10)', 'Playground (10)', '界面玩法 (10)')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('utilities')}
          className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            subTab === 'utilities'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{pick('Tiện ích (10)', 'Utilities (10)', '实用工具 (10)')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('system')}
          className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            subTab === 'system'
              ? 'bg-purple-500/20 text-purple-300 border border-purple-500/35'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Cpu className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{pick('Hệ thống', 'System', '系统诊断')}</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* SUB-TAB 1: 10 VISUAL CUSTOMIZATION & PLAYGROUND ("NGHỊCH PHÁ")     */}
      {/* =================================================================== */}
      {subTab === 'playground' && (
        <div className="space-y-3 animate-in fade-in duration-150">
          {/* 1. UI Scale & Border Radius */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <Box className="w-4 h-4 text-emerald-400" />
                <span>{pick('1. Tỷ lệ giao diện & Bo góc', '1. UI Scale & Border Radius', '1. 界面缩放与圆角风格')}</span>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-400">{settings.uiScale}%</span>
            </div>
            <input
              type="range"
              min={75}
              max={130}
              step={5}
              value={settings.uiScale}
              onChange={(e) => updateSettings({ uiScale: Number(e.target.value) })}
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'default', label: pick('Mặc định', 'Default', '默认') },
                { id: 'sharp', label: pick('Góc vuông 2px', 'Sharp 2px', '硬朗直角') },
                { id: 'bubble', label: pick('Bo tròn Bubble', 'Bubble Round', '圆润气泡') },
              ] as Array<{ id: DevRadiusPreset; label: string }>).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateSettings({ radiusPreset: opt.id })}
                  className={`py-2 px-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    settings.radiusPreset === opt.id
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Accent Theme & Rainbow RGB */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <Palette className="w-4 h-4 text-pink-400" />
              <span>{pick('2. Tông màu chủ đạo & Cầu vồng RGB', '2. Accent Palette & Rainbow RGB', '2. 主题色调与 RGB 彩虹循环')}</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {([
                { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-500' },
                { id: 'cyan', label: 'Cyan', swatch: 'bg-cyan-400' },
                { id: 'purple', label: 'Purple', swatch: 'bg-purple-500' },
                { id: 'rose', label: 'Rose', swatch: 'bg-rose-500' },
                { id: 'amber', label: 'Amber', swatch: 'bg-amber-400' },
                { id: 'rainbow', label: 'RGB Cycle', swatch: 'bg-gradient-to-r from-rose-500 via-emerald-400 to-sky-500' },
              ] as Array<{ id: DevAccentTheme; label: string; swatch: string }>).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => updateSettings({ accentTheme: item.id })}
                  className={`p-2 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer ${
                    settings.accentTheme === item.id
                      ? 'bg-slate-800 border-emerald-400/60 text-white'
                      : 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full shrink-0 ${item.swatch}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Screen Visual Filters & CRT */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-sky-400" />
              <span>{pick('3. Bộ lọc màn hình & Quét CRT', '3. Screen Filters & CRT Scanlines', '3. 屏幕滤镜与 CRT 扫描线')}</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {([
                { id: 'none', label: pick('Tắt', 'None', '关闭') },
                { id: 'crt', label: 'CRT TV' },
                { id: 'cyberpunk', label: 'Cyberpunk' },
                { id: 'matrix', label: 'Matrix' },
                { id: 'grayscale', label: pick('Đen trắng', 'Grayscale', '黑白') },
                { id: 'invert', label: pick('Đảo màu', 'Invert', '反色') },
              ] as Array<{ id: DevScreenFilter; label: string }>).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateSettings({ screenFilter: f.id })}
                  className={`py-2 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                    settings.screenFilter === f.id
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Glass Blur & Time-Warp Animation Speed */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>{pick('4. Độ mờ Kính & Tốc độ Animation', '4. Glass Blur & Animation Time-Warp', '4. 毛玻璃模糊与动画倍速')}</span>
              </div>
              <span className="text-xs font-mono text-amber-300">{settings.glassBlurPx}px · {settings.animSpeed}x</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={2}
              value={settings.glassBlurPx}
              onChange={(e) => updateSettings({ glassBlurPx: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="grid grid-cols-5 gap-1.5">
              {[0.25, 0.5, 1, 2, 3].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => updateSettings({ animSpeed: spd })}
                  className={`py-1.5 rounded-xl border text-xs font-mono font-bold cursor-pointer ${
                    settings.animSpeed === spd
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {/* 5. Cursor Trail & Click Fireworks */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-yellow-400" />
              <span>{pick('5. Vệt hạt con trỏ & Pháo hoa khi Click', '5. Cursor Particle Trail & Click Fireworks', '5. 光标粒子轨迹与点击烟花')}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'off', label: pick('Tắt', 'Off', '关闭') },
                { id: 'sparks', label: pick('Vệt tia sáng', 'Spark Trail', '星火轨迹') },
                { id: 'fireworks', label: pick('Pháo hoa nổ', 'Fireworks', '点击烟花') },
              ] as Array<{ id: DevCursorTrailMode; label: string }>).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ cursorTrailMode: m.id })}
                  className={`py-2 px-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    settings.cursorTrailMode === m.id
                      ? 'bg-yellow-500/20 border-yellow-400/60 text-yellow-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* 6. Gravity Tilt, Flip 180 & Glitch Shake */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs sm:text-sm font-bold text-white">
                {pick('6. Nghiêng trọng lực, Lật ngược 180° & Rung Glitch', '6. Gravity Tilt, 180° Flip & Glitch Shake', '6. 重力倾斜、180° 倒置与故障抖动')}
              </div>
              <span className="text-xs font-mono text-rose-300">{settings.gravityTiltDeg}°</span>
            </div>
            <input
              type="range"
              min={-25}
              max={25}
              step={1}
              value={settings.gravityTiltDeg}
              onChange={(e) => updateSettings({ gravityTiltDeg: Number(e.target.value) })}
              className="w-full accent-rose-500 cursor-pointer"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateSettings({ flip180: !settings.flip180 })}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.flip180
                    ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                {pick('Lật ngược 180° (Troll)', 'Flip 180° (Troll)', '倒置 180°')}
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ glitchShake: !settings.glitchShake })}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.glitchShake
                    ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                }`}
              >
                {pick('Rung Glitch', 'Glitch Shake', '故障抖动')}
              </button>
              {settings.gravityTiltDeg !== 0 && (
                <button
                  type="button"
                  onClick={() => updateSettings({ gravityTiltDeg: 0 })}
                  className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800 text-xs text-slate-200 cursor-pointer"
                >
                  {pick('Cân bằng 0°', 'Reset 0°', '归零 0°')}
                </button>
              )}
            </div>
          </div>

          {/* 7. Atmospheric Overlay Canvas */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-white">
              {pick('7. Hiệu ứng không khí toàn màn hình', '7. Fullscreen Atmospheric Overlay', '7. 全屏氛围粒子画布')}
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([
                { id: 'none', label: pick('Tắt', 'Off', '关闭') },
                { id: 'matrix', label: 'Matrix Rain' },
                { id: 'snow', label: pick('Tuyết rơi', 'Snow', '下雪') },
                { id: 'stars', label: pick('Sao lấp lánh', 'Stars', '星空') },
              ] as Array<{ id: DevAtmosphereEffect; label: string }>).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => updateSettings({ atmosphereEffect: a.id })}
                  className={`py-2 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                    settings.atmosphereEffect === a.id
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          {/* 8. Global Typography Switcher */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <Type className="w-4 h-4 text-teal-400" />
              <span>{pick('8. Chuyển đổi phông chữ toàn cục', '8. Global Typography Switcher', '8. 全局字体风格切换')}</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([
                { id: 'default', label: pick('Mặc định', 'Default', '默认') },
                { id: 'mono', label: 'Hacker Mono' },
                { id: 'serif', label: 'Editorial Serif' },
                { id: 'wide', label: 'Wide Tracking' },
              ] as Array<{ id: DevFontPreset; label: string }>).map((fp) => (
                <button
                  key={fp.id}
                  type="button"
                  onClick={() => updateSettings({ fontPreset: fp.id })}
                  className={`py-2 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                    settings.fontPreset === fp.id
                      ? 'bg-teal-500/20 border-teal-400/60 text-teal-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {fp.label}
                </button>
              ))}
            </div>
          </div>

          {/* 9 & 10. Live Text Edit Mode + 3D Tilt & X-Ray Wireframe */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-semibold text-white">
                  {pick('9. Sửa chữ trực tiếp trên màn hình (DesignMode)', '9. Live On-Screen Text Edit Mode', '9. 屏幕文字实时编辑模式')}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {pick(
                    'Nhấp vào bất kỳ dòng chữ nào trên trang để gõ sửa tùy ý (tạm thời trên máy bạn).',
                    'Click any text on screen to edit it live locally.',
                    '点击屏幕上任意文字即可本地实时修改（仅本地临时生效）。'
                  )}
                </div>
              </div>
              {renderSwitch(
                settings.liveTextEdit,
                () => updateSettings({ liveTextEdit: !settings.liveTextEdit }),
                'Live Text Edit'
              )}
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-semibold text-white">
                  {pick('10. Nghiêng thẻ 3D khi rê chuột', '10. 3D Perspective Card Hover Tilt', '10. 卡片 3D 悬停倾斜')}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {pick('Tạo chiều sâu nổi 3D khi di chuyển chuột qua các thẻ.', 'Adds subtle 3D depth on card hover.', '鼠标悬停卡片时呈现 3D 立体倾斜效果。')}
                </div>
              </div>
              {renderSwitch(
                settings.card3dTilt,
                () => updateSettings({ card3dTilt: !settings.card3dTilt }),
                '3D Hover Tilt'
              )}
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-semibold text-white">
                  {pick('Chế độ X-Ray khung xương DOM', 'X-Ray Wireframe Depth Mode', 'X-Ray 骨架透视模式')}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {pick('Làm trong suốt nền khối để soi cấu trúc lớp giao diện.', 'Reveals DOM container layers in wireframe.', '透视所有容器层级结构。')}
                </div>
              </div>
              {renderSwitch(
                settings.xrayDepth,
                () => updateSettings({ xrayDepth: !settings.xrayDepth }),
                'X-Ray Depth'
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 2: 10 POWER UTILITIES ("TIỆN ÍCH CHUYÊN SÂU")               */}
      {/* =================================================================== */}
      {subTab === 'utilities' && (
        <div className="space-y-3 animate-in fade-in duration-150">
          {/* U1. Draggable Floating HUD & U6. Viewport Preview & U7. Boss Key */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>{pick('1. HUD hiệu năng nổi kéo thả (FPS / Ping / RAM)', '1. Draggable Floating Performance HUD', '1. 可拖拽性能悬浮窗')}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {pick('Hiển thị FPS thực, Ping API, JS Heap và trạng thái mạng mọi lúc.', 'Live FPS, API latency, JS heap and network badge.', '实时显示 FPS、API 延迟、内存与网络状态。')}
                </div>
              </div>
              {renderSwitch(
                settings.floatingHud,
                () => updateSettings({ floatingHud: !settings.floatingHud }),
                'Floating HUD'
              )}
            </div>

            <div className="p-4 space-y-2.5">
              <div className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
                <MonitorSmartphone className="w-4 h-4 text-sky-400" />
                <span>{pick('6. Giả lập khung màn hình thiết bị', '6. Quick Viewport Frame Preview', '6. 快捷设备屏幕预览')}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'full', label: pick('Toàn màn hình', 'Full Desktop', '桌面全屏') },
                  { id: 'tablet', label: 'Tablet (768px)' },
                  { id: 'mobile', label: 'Mobile (390px)' },
                ] as Array<{ id: DevViewportPreview; label: string }>).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => updateSettings({ viewportPreview: v.id })}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                      settings.viewportPreview === v.id
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
                  <EyeOff className="w-4 h-4 text-indigo-400" />
                  <span>{pick('7. Boss Key che màn hình (Shift + Esc)', '7. Boss Key Privacy Cover (Shift + Esc)', '7. 老板键隐私遮罩（Shift + Esc）')}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {pick('Nhấn Shift + Esc để chuyển ngay sang màn hình bảng tính công việc trung tính.', 'Press Shift + Esc anytime to toggle a neutral work spreadsheet screen.', '随时按 Shift + Esc 切换为中性工作表格页面。')}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event(BOSS_KEY_TOGGLE_EVENT))}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-semibold cursor-pointer"
                >
                  {pick('Che ngay', 'Cover', '立即遮罩')}
                </button>
                {renderSwitch(
                  settings.bossKeyEnabled,
                  () => updateSettings({ bossKeyEnabled: !settings.bossKeyEnabled }),
                  'Boss Key'
                )}
              </div>
            </div>
          </div>

          {/* U2. 1-Click Speed & Health Benchmark */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <Gauge className="w-4 h-4 text-emerald-400" />
                <span>{pick('2. Đo hiệu năng & Kiểm tra kết nối 1 chạm', '2. 1-Click Speed & Health Benchmark', '2. 一键速度与健康基准测试')}</span>
              </div>
              <button
                type="button"
                disabled={benchmarkRunning}
                onClick={() => void handleRunBenchmark()}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{benchmarkRunning ? pick('Đang đo...', 'Running...', '测试中...') : pick('Chạy Benchmark', 'Run Benchmark', '运行基准')}</span>
              </button>
            </div>
            {benchmarkReport && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">API Ping</div>
                  <div className="font-mono font-bold text-emerald-400 mt-0.5">{benchmarkReport.apiPingMs}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">SHA-256 (8MB)</div>
                  <div className="font-mono font-bold text-sky-400 mt-0.5">{benchmarkReport.sha256Mbps}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">IndexedDB R/W</div>
                  <div className="font-mono font-bold text-purple-300 mt-0.5">{benchmarkReport.idbWriteReadMs}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">WebRTC STUN</div>
                  <div className="font-mono font-bold text-amber-300 mt-0.5 truncate">{benchmarkReport.webrtcStun}</div>
                </div>
              </div>
            )}
          </div>

          {/* U3. Storage Inspector & Selective Cache Cleaner */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-purple-400" />
                <span>{pick('3. Soi bộ nhớ đệm & Dọn dẹp chọn lọc', '3. Storage Inspector & Selective Cleaner', '3. 本地存储检查与选择性清理')}</span>
              </div>
              <button
                type="button"
                onClick={() => void refreshStorage()}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
                title={pick('Quét lại', 'Rescan', '重新扫描')}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            {storageInfo && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">LocalStorage</div>
                  <div className="font-mono font-bold text-white">{storageInfo.localStorageKb} KB</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">SessionStorage</div>
                  <div className="font-mono font-bold text-white">{storageInfo.sessionStorageKb} KB</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">IndexedDB Cache</div>
                  <div className="font-mono font-bold text-purple-300">{storageInfo.idbEntries} ({storageInfo.idbMb} MB)</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-slate-400">SW Cache Buckets</div>
                  <div className="font-mono font-bold text-sky-300">{storageInfo.swCacheCount}</div>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleClearSelectiveCache('idb')}
                className="px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-xs font-semibold cursor-pointer"
              >
                {pick('Xóa Cache tệp IDB', 'Clear IDB Media Cache', '清理 IDB 文件缓存')}
              </button>
              <button
                type="button"
                onClick={() => void handleClearSelectiveCache('sw')}
                className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-200 text-xs font-semibold cursor-pointer"
              >
                {pick('Xóa Cache PWA/SW', 'Clear SW Caches', '清理 SW 缓存')}
              </button>
              <button
                type="button"
                onClick={() => void handleClearSelectiveCache('logs')}
                className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 text-xs font-semibold cursor-pointer"
              >
                {pick('Xóa Log Mạng/Perf', 'Clear Net/Perf Logs', '清理日志')}
              </button>
            </div>
          </div>

          {/* U4. Transfer Engine Tweaks & Desktop API Server Origin */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              <span>{pick('4. Tinh chỉnh luồng truyền tải & URL Máy chủ API (.exe)', '4. Transfer Engine & Custom Backend Origin', '4. 传输并发与桌面端服务器 URL')}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex justify-between text-slate-300 font-semibold">
                  <span>{pick('Luồng Upload song song', 'Upload Concurrency', '上传并发数')}</span>
                  <span className="font-mono text-emerald-400">
                    {settings.uploadConcurrencyOverride === 0 ? 'Auto' : `${settings.uploadConcurrencyOverride}x`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={settings.uploadConcurrencyOverride}
                  onChange={(e) => updateSettings({ uploadConcurrencyOverride: Number(e.target.value) })}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-slate-300 font-semibold">
                  <span>{pick('Luồng Download song song', 'Download Concurrency', '下载并发数')}</span>
                  <span className="font-mono text-sky-400">
                    {settings.downloadConcurrencyOverride === 0 ? 'Auto' : `${settings.downloadConcurrencyOverride}x`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={settings.downloadConcurrencyOverride}
                  onChange={(e) => updateSettings({ downloadConcurrencyOverride: Number(e.target.value) })}
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <div>
                <div className="text-xs font-semibold text-white">
                  {pick('Giữ ảnh gốc 100% (Tắt tự nén > 3.5MB)', 'Force Original Uncompressed Images', '强制原图上传（关闭自动压缩）')}
                </div>
                <div className="text-[11px] text-slate-400">
                  {pick('Bỏ qua smartOptimizeImage khi gửi ảnh dung lượng cao.', 'Skips client-side JPEG resize for heavy photos.', '跳过高像素图片的前端自动压缩。')}
                </div>
              </div>
              {renderSwitch(
                settings.forceSkipImageCompress,
                () => updateSettings({ forceSkipImageCompress: !settings.forceSkipImageCompress }),
                'Skip Image Compress'
              )}
            </div>

            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-300">
                  {pick('Máy chủ API hiện tại:', 'Active API Backend:', '当前 API 后端：')}
                </span>
                <span className="font-mono text-emerald-300 truncate max-w-[260px]">
                  {getRuntimeApiOrigin()} {isPackagedDesktopOrigin() ? '(Desktop .exe)' : '(Web)'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={customOriginInput}
                  onChange={(e) => setCustomOriginInput(e.target.value)}
                  placeholder={DEFAULT_CLOUD_API_ORIGIN}
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-white focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleSaveCustomOrigin()}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  {pick('Lưu', 'Save', '保存')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveCustomOrigin('')}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer shrink-0"
                >
                  {pick('Mặc định', 'Default', '默认')}
                </button>
              </div>
            </div>
          </div>

          {/* U5. Dummy Test File Generator */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <FilePlus2 className="w-4 h-4 text-amber-400" />
              <span>{pick('5. Trình tạo tệp mẫu kiểm thử tốc độ (Dummy File)', '5. Dummy Speed-Test File Generator', '5. 测试大文件生成器')}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {([1, 10, 50, 100] as const).map((mb) => (
                <button
                  key={mb}
                  type="button"
                  onClick={() => setDummySizeMb(mb)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                    dummySizeMb === mb
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  {mb} MB
                </button>
              ))}
              {(['bin', 'mp4', 'txt'] as const).map((ext) => (
                <button
                  key={ext}
                  type="button"
                  onClick={() => setDummyExt(ext)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                    dummyExt === ext
                      ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  .{ext}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleGenerateDummy('queue')}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{pick('Đưa vào hàng chờ Gửi', 'Queue into Send Tab', '加入发送队列')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleGenerateDummy('download')}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{pick('Tạo & Tải về máy', 'Generate & Save', '生成并下载')}</span>
              </button>
            </div>
          </div>

          {/* U8. Live Network Event Monitor */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-sky-400" />
                <span>{pick('8. Giám sát HTTP/API trực tiếp', '8. Live HTTP/API Event Monitor', '8. 实时 API 请求监控')}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  {netEvents.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyNetworkJson}
                  className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportNetworkTxt}
                  className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>.txt</span>
                </button>
                <button
                  type="button"
                  onClick={() => clearNetworkEvents()}
                  className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] text-rose-200 cursor-pointer"
                >
                  {pick('Xóa', 'Clear', '清空')}
                </button>
              </div>
            </div>
            <div className="max-h-40 overflow-y-auto rounded-xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/70 font-mono text-[10px]">
              {netEvents.length === 0 ? (
                <div className="p-3 text-slate-500 text-center">
                  {pick('Chưa ghi nhận yêu cầu /api/* nào trong phiên này.', 'No /api/* requests captured yet.', '当前会话暂无 /api/* 请求记录。')}
                </div>
              ) : (
                netEvents.slice(0, 20).map((ev) => (
                  <div key={ev.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-1.5 truncate">
                      <span className={`font-bold ${ev.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {ev.status}
                      </span>
                      <span className="text-sky-300">{ev.method}</span>
                      <span className="text-slate-300 truncate">{ev.url}</span>
                    </div>
                    <span className="text-slate-400 shrink-0">{ev.durationMs}ms</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* U9. Network Throttle & Offline Simulator */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-rose-400" />
                <span>{pick('9. Giả lập mạng chậm & Mất mạng (Chaos)', '9. Network Latency & Offline Simulator', '9. 弱网延迟与断网模拟')}</span>
              </div>
              <span className="text-xs font-mono text-amber-300">+{settings.networkLatencyMs}ms</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[0, 300, 1200, 2500].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => updateSettings({ networkLatencyMs: ms })}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                      settings.networkLatencyMs === ms
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {ms === 0 ? '0ms' : `+${ms}ms`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-300 font-semibold">
                  {pick('Giả lập Offline', 'Sim Offline', '模拟断网')}
                </span>
                {renderSwitch(
                  settings.simulateOffline,
                  () => updateSettings({ simulateOffline: !settings.simulateOffline }),
                  'Simulate Offline'
                )}
              </div>
            </div>
          </div>

          {/* U10. Preset Export/Import JSON + Panic Reset */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-400" />
              <span>{pick('10. Xuất / Nhập cấu hình JSON & Khôi phục', '10. Export / Import Preset JSON & Reset', '10. 配置导出/导入与重置')}</span>
            </div>
            <textarea
              rows={3}
              value={presetText}
              onChange={(e) => setPresetText(e.target.value)}
              placeholder={pick('Bấm "Xuất JSON" để lấy mã cấu hình hoặc dán mã vào đây để nạp...', 'Click "Export JSON" or paste preset JSON here...', '点击“导出 JSON”或在此粘贴配置 JSON...')}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 p-2.5 text-[11px] font-mono text-slate-200 focus:border-emerald-400 focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportPreset}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPreset ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPreset ? pick('Đã chép JSON', 'Copied', '已复制') : pick('Xuất & Chép JSON', 'Export & Copy', '导出并复制')}</span>
              </button>
              <button
                type="button"
                onClick={handleImportPreset}
                className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{pick('Nạp cấu hình', 'Import JSON', '导入配置')}</span>
              </button>
              <button
                type="button"
                onClick={handlePanicReset}
                className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{pick('Reset toàn bộ', 'Reset All', '全部重置')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SUB-TAB 3: SYSTEM & DIAGNOSTICS (ORIGINAL TOOLS PRESERVED)          */}
      {/* =================================================================== */}
      {subTab === 'system' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* 1. Debug Log & FPS Monitor */}
          <div className="bg-slate-950/70 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                    <span>{pick('Debug Log & Đo hiệu năng FPS', 'Debug Log & FPS Monitor', '调试日志与 FPS 监控')}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-300">
                      {metrics.logCount} logs
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {pick(
                      'Theo dõi độ trễ thao tác (ms), FPS thời gian thực và lịch sử click cục bộ.',
                      'Track UI interaction latency (ms), live FPS, and local click history.',
                      '实时追踪交互延迟（ms）、FPS 与本地点击日志。'
                    )}
                  </div>
                </div>
              </div>
              {renderSwitch(
                isDebugLogActive,
                handleToggleDebugLog,
                pick('Bật tắt Debug Log', 'Toggle Debug Log', '切换调试日志')
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={handleShowDebugWidget}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{pick('Mở bảng Debug Log', 'Open Debug Log panel', '打开调试日志面板')}</span>
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {clearedLocal ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{clearedLocal ? pick('Đã xóa', 'Cleared', '已清空') : pick('Xóa lịch sử Log', 'Clear Log history', '清空日志历史')}</span>
              </button>
            </div>
          </div>

          {/* 1.5 Audio Overclock (500% - 1000%) */}
          <div
            className={`rounded-2xl p-4 space-y-3 border transition-colors ${
              settings.audioOverclockEnabled
                ? 'bg-gradient-to-br from-rose-950/35 via-slate-950/85 to-slate-950/90 border-rose-500/40'
                : 'bg-slate-950/70 border-slate-800'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                    settings.audioOverclockEnabled
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                      : 'bg-slate-800/80 border-slate-700 text-slate-400'
                  }`}
                >
                  <Flame className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                    <span>{pick('Ép xung âm thanh', 'Audio Overclock', '音频超频')}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                        settings.audioOverclockEnabled
                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/35 font-bold'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {settings.audioOverclockEnabled
                        ? `MAX ${settings.audioOverclockMax}%`
                        : pick('TẮT · 100%', 'OFF · 100%', '关闭 · 100%')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                    {pick(
                      'Mở rộng giới hạn thanh trượt âm lượng trong Thông báo & Âm thanh vượt 100% (500% – 1000%).',
                      'Expand volume slider limits in Notifications & Sound past 100% (500% – 1000%).',
                      '将“通知与声音”中的音量滑块上限扩展至 500%–1000%。'
                    )}
                  </p>
                </div>
              </div>
              {renderSwitch(
                settings.audioOverclockEnabled,
                handleToggleAudioOverclock,
                pick('Bật tắt Ép xung âm thanh', 'Toggle Audio Overclock', '切换音频超频')
              )}
            </div>

            {settings.audioOverclockEnabled && (
              <div className="pt-2.5 border-t border-slate-800/80 space-y-2.5 animate-in fade-in duration-150">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="dev-audio-overclock-input"
                    className="text-[11px] font-semibold text-slate-300"
                  >
                    {pick(
                      `Giới hạn tối đa (${AUDIO_OVERCLOCK_MIN}% – ${AUDIO_OVERCLOCK_MAX}%):`,
                      `Overclock ceiling (${AUDIO_OVERCLOCK_MIN}% – ${AUDIO_OVERCLOCK_MAX}%):`,
                      `超频上限（${AUDIO_OVERCLOCK_MIN}% – ${AUDIO_OVERCLOCK_MAX}%）：`
                    )}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex items-center">
                      <input
                        id="dev-audio-overclock-input"
                        type="number"
                        min={AUDIO_OVERCLOCK_MIN}
                        max={AUDIO_OVERCLOCK_MAX}
                        step={5}
                        inputMode="numeric"
                        value={overclockInput}
                        onChange={(e) => setOverclockInput(e.target.value)}
                        onBlur={() => commitOverclockLimit(overclockInput, true)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitOverclockLimit(overclockInput, false);
                          }
                        }}
                        className="w-24 pl-2.5 pr-6 py-1.5 rounded-lg bg-slate-900 border border-slate-700 focus:border-rose-400 focus:outline-none text-xs font-mono font-bold text-white tabular-nums"
                      />
                      <span className="absolute right-2 text-[11px] font-mono text-slate-400 pointer-events-none">%</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => commitOverclockLimit(overclockInput, false)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-xs font-bold cursor-pointer"
                    >
                      {pick('Áp dụng', 'Apply', '应用')}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[500, 750, 1000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => commitOverclockLimit(preset, false)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer ${
                        settings.audioOverclockMax === preset
                          ? 'bg-rose-500/25 border-rose-400/50 text-rose-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Local Performance & Inspection Toggles */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-white">
                    {pick('Giảm chuyển động & Hiệu ứng nền', 'Reduce Motion & Background Effects', '减少动画与背景特效')}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {pick('Tắt animation nặng giúp máy yếu chạy mượt hơn.', 'Disable heavy CSS animations on this device.', '关闭高负载动画以提升流畅度。')}
                  </div>
                </div>
              </div>
              {renderSwitch(
                settings.reduceMotion,
                () => updateSettings({ reduceMotion: !settings.reduceMotion }),
                pick('Giảm chuyển động', 'Reduce Motion', '减少动画')
              )}
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                  <Grid className="w-4 h-4 text-sky-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-white">
                    {pick('Khung viền gỡ lỗi bố cục (Layout Outlines)', 'Show Layout Debug Outlines', '显示布局调试边框')}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {pick('Hiển thị đường nét đứt quanh các khối giao diện.', 'Draw dashed outlines around UI containers.', '在界面容器周围绘制虚线边框。')}
                  </div>
                </div>
              </div>
              {renderSwitch(
                settings.layoutOutlines,
                () => updateSettings({ layoutOutlines: !settings.layoutOutlines }),
                pick('Khung viền gỡ lỗi', 'Layout Outlines', '布局调试边框')
              )}
            </div>

            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/25 flex items-center justify-center shrink-0">
                  <Terminal className="w-4 h-4 text-purple-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-white">
                    {pick('Nhật ký chẩn đoán Console (DevTools)', 'Verbose Console Diagnostics', '详细控制台诊断日志')}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {pick('In thông tin trạng thái cục bộ ra Console.', 'Output local diagnostics to browser console.', '在浏览器控制台输出本地诊断日志。')}
                  </div>
                </div>
              </div>
              {renderSwitch(
                settings.verboseConsoleLogs,
                () => updateSettings({ verboseConsoleLogs: !settings.verboseConsoleLogs }),
                pick('Nhật ký Console chi tiết', 'Verbose Console Logs', '详细控制台日志')
              )}
            </div>
          </div>

          {/* 3. Live Local Device Diagnostics */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-teal-400" />
                <span>{pick('Thông số máy cục bộ', 'Local Device Diagnostics', '本地设备诊断信息')}</span>
              </div>
              <button
                type="button"
                onClick={refreshMetrics}
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                title={pick('Làm mới', 'Refresh', '刷新')}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-slate-400">{pick('Khung hình', 'Viewport', '视口尺寸')}</div>
                <div className="font-mono font-bold text-white mt-0.5">{metrics.viewport}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-slate-400">{pick('Mật độ điểm ảnh', 'Pixel Ratio', '像素比')}</div>
                <div className="font-mono font-bold text-white mt-0.5">{metrics.dpr}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-slate-400">{pick('Mạng cục bộ', 'Network', '网络状态')}</div>
                <div className={`font-mono font-bold mt-0.5 ${metrics.online ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {metrics.online ? 'Online' : 'Offline'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-slate-400">PWA Standalone</div>
                <div className="font-mono font-bold text-white mt-0.5">
                  {metrics.standalone ? pick('Có (App)', 'Yes (App)', '是（应用）') : pick('Web Tab', 'Web Tab', '网页标签')}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-slate-400">WebRTC P2P</div>
                <div className={`font-mono font-bold mt-0.5 ${metrics.webrtc ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {metrics.webrtc ? pick('Hỗ trợ', 'Supported', '支持') : pick('Không', 'Unsupported', '不支持')}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <div className="text-slate-400">LocalStorage</div>
                <div className="font-mono font-bold text-white mt-0.5">{metrics.storageKb}</div>
              </div>
            </div>
          </div>

          {/* 4. Hide / Disable Developer Mode */}
          {!isDev && unlocked && (
            <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Laptop className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {pick('Ẩn Chế độ Nhà phát triển', 'Hide Developer Mode', '隐藏开发者模式')}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {pick(
                      'Tắt toàn bộ tinh chỉnh và ẩn tab này (nhấn logo 7 lần để mở lại).',
                      'Reset tweaks and hide this tab (tap logo 7 times to reopen).',
                      '关闭所有调试并隐藏此标签页（连点 Logo 7 次可重新开启）。'
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLockDevMode}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>{pick('Tắt & Ẩn', 'Turn off', '关闭并隐藏')}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
