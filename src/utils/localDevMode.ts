import { useCallback, useEffect, useRef, useState } from 'react';
import { pickActiveLang } from '../context/LanguageContext';
import { showGlobalToast } from './toast';
import { setDevNetworkChaos } from './apiOrigin';
import {
  AUDIO_OVERCLOCK_DEFAULT_MAX,
  VOLUME_NORMAL_MAX,
  clampAudioOverclockPercent,
  setAudioOverclockConfig,
} from './sound';

const STORAGE_KEY_DEV_UNLOCKED = 'clsend_local_dev_mode_unlocked_v1';
const STORAGE_KEY_DEV_SETTINGS = 'clsend_local_dev_settings_v1';
const DEV_MODE_CHANGE_EVENT = 'clsend-local-dev-change';

export type DevRadiusPreset = 'default' | 'sharp' | 'bubble';
export type DevAccentTheme = 'emerald' | 'cyan' | 'purple' | 'rose' | 'amber' | 'rainbow';
export type DevScreenFilter = 'none' | 'crt' | 'cyberpunk' | 'matrix' | 'grayscale' | 'invert';
export type DevCursorTrailMode = 'off' | 'sparks' | 'fireworks';
export type DevAtmosphereEffect = 'none' | 'matrix' | 'snow' | 'stars';
export type DevFontPreset = 'default' | 'mono' | 'serif' | 'wide';
export type DevViewportPreview = 'full' | 'tablet' | 'mobile';

export interface LocalDevSettings {
  /** Undefined until explicitly toggled by user/dev; defaults to true for DEV, false for unlocked non-DEV */
  debugLogEnabled?: boolean;
  verboseConsoleLogs: boolean;
  reduceMotion: boolean;
  layoutOutlines: boolean;
  showDiagnosticsBadge: boolean;
  audioOverclockEnabled: boolean;
  audioOverclockMax: number;

  // 10 Visual Customization & Playground ("Nghịch phá") features
  uiScale: number; // 75 - 130 (%)
  radiusPreset: DevRadiusPreset;
  accentTheme: DevAccentTheme;
  screenFilter: DevScreenFilter;
  glassBlurPx: number; // 0 - 24
  animSpeed: number; // 0.25 | 0.5 | 1 | 2 | 3
  cursorTrailMode: DevCursorTrailMode;
  gravityTiltDeg: number; // -25 to 25
  flip180: boolean;
  glitchShake: boolean;
  atmosphereEffect: DevAtmosphereEffect;
  fontPreset: DevFontPreset;
  liveTextEdit: boolean;
  card3dTilt: boolean;
  xrayDepth: boolean;

  // Power Utilities persisted toggles & tweaks
  floatingHud: boolean;
  uploadConcurrencyOverride: number; // 0 = auto, 1 - 12
  downloadConcurrencyOverride: number; // 0 = auto, 1 - 12
  forceSkipImageCompress: boolean;
  viewportPreview: DevViewportPreview;
  bossKeyEnabled: boolean;
  networkLatencyMs: number; // 0, 300, 1200, or 0..3000
  simulateOffline: boolean;
}

export const DEFAULT_LOCAL_DEV_SETTINGS: LocalDevSettings = {
  debugLogEnabled: undefined,
  verboseConsoleLogs: false,
  reduceMotion: false,
  layoutOutlines: false,
  showDiagnosticsBadge: false,
  audioOverclockEnabled: false,
  audioOverclockMax: AUDIO_OVERCLOCK_DEFAULT_MAX,

  uiScale: 100,
  radiusPreset: 'default',
  accentTheme: 'emerald',
  screenFilter: 'none',
  glassBlurPx: 12,
  animSpeed: 1,
  cursorTrailMode: 'off',
  gravityTiltDeg: 0,
  flip180: false,
  glitchShake: false,
  atmosphereEffect: 'none',
  fontPreset: 'default',
  liveTextEdit: false,
  card3dTilt: false,
  xrayDepth: false,

  floatingHud: false,
  uploadConcurrencyOverride: 0,
  downloadConcurrencyOverride: 0,
  forceSkipImageCompress: false,
  viewportPreview: 'full',
  bossKeyEnabled: true,
  networkLatencyMs: 0,
  simulateOffline: false,
};

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeSettings(parsed: any): LocalDevSettings {
  const radius: DevRadiusPreset =
    parsed?.radiusPreset === 'sharp' || parsed?.radiusPreset === 'bubble' ? parsed.radiusPreset : 'default';
  const accent: DevAccentTheme =
    parsed?.accentTheme === 'cyan' ||
    parsed?.accentTheme === 'purple' ||
    parsed?.accentTheme === 'rose' ||
    parsed?.accentTheme === 'amber' ||
    parsed?.accentTheme === 'rainbow'
      ? parsed.accentTheme
      : 'emerald';
  const filter: DevScreenFilter =
    parsed?.screenFilter === 'crt' ||
    parsed?.screenFilter === 'cyberpunk' ||
    parsed?.screenFilter === 'matrix' ||
    parsed?.screenFilter === 'grayscale' ||
    parsed?.screenFilter === 'invert'
      ? parsed.screenFilter
      : 'none';
  const trail: DevCursorTrailMode =
    parsed?.cursorTrailMode === 'sparks' || parsed?.cursorTrailMode === 'fireworks'
      ? parsed.cursorTrailMode
      : 'off';
  const atmo: DevAtmosphereEffect =
    parsed?.atmosphereEffect === 'matrix' ||
    parsed?.atmosphereEffect === 'snow' ||
    parsed?.atmosphereEffect === 'stars'
      ? parsed.atmosphereEffect
      : 'none';
  const font: DevFontPreset =
    parsed?.fontPreset === 'mono' || parsed?.fontPreset === 'serif' || parsed?.fontPreset === 'wide'
      ? parsed.fontPreset
      : 'default';
  const vp: DevViewportPreview =
    parsed?.viewportPreview === 'tablet' || parsed?.viewportPreview === 'mobile'
      ? parsed.viewportPreview
      : 'full';

  return {
    debugLogEnabled:
      typeof parsed?.debugLogEnabled === 'boolean' ? parsed.debugLogEnabled : undefined,
    verboseConsoleLogs: Boolean(parsed?.verboseConsoleLogs),
    reduceMotion: Boolean(parsed?.reduceMotion),
    layoutOutlines: Boolean(parsed?.layoutOutlines),
    showDiagnosticsBadge: Boolean(parsed?.showDiagnosticsBadge),
    audioOverclockEnabled: Boolean(parsed?.audioOverclockEnabled),
    audioOverclockMax: clampAudioOverclockPercent(
      parsed?.audioOverclockMax,
      AUDIO_OVERCLOCK_DEFAULT_MAX
    ),

    uiScale: Math.round(clampNumber(parsed?.uiScale, 75, 130, 100)),
    radiusPreset: radius,
    accentTheme: accent,
    screenFilter: filter,
    glassBlurPx: Math.round(clampNumber(parsed?.glassBlurPx, 0, 24, 12)),
    animSpeed: clampNumber(parsed?.animSpeed, 0.25, 3, 1),
    cursorTrailMode: trail,
    gravityTiltDeg: Math.round(clampNumber(parsed?.gravityTiltDeg, -25, 25, 0)),
    flip180: Boolean(parsed?.flip180),
    glitchShake: Boolean(parsed?.glitchShake),
    atmosphereEffect: atmo,
    fontPreset: font,
    liveTextEdit: Boolean(parsed?.liveTextEdit),
    card3dTilt: Boolean(parsed?.card3dTilt),
    xrayDepth: Boolean(parsed?.xrayDepth),

    floatingHud: Boolean(parsed?.floatingHud),
    uploadConcurrencyOverride: Math.round(clampNumber(parsed?.uploadConcurrencyOverride, 0, 12, 0)),
    downloadConcurrencyOverride: Math.round(clampNumber(parsed?.downloadConcurrencyOverride, 0, 12, 0)),
    forceSkipImageCompress: Boolean(parsed?.forceSkipImageCompress),
    viewportPreview: vp,
    bossKeyEnabled: parsed?.bossKeyEnabled !== undefined ? Boolean(parsed.bossKeyEnabled) : true,
    networkLatencyMs: Math.round(clampNumber(parsed?.networkLatencyMs, 0, 3000, 0)),
    simulateOffline: Boolean(parsed?.simulateOffline),
  };
}

export function isLocalDevModeUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY_DEV_UNLOCKED) === 'true';
  } catch {
    return false;
  }
}

export function getLocalDevSettings(): LocalDevSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_LOCAL_DEV_SETTINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DEV_SETTINGS);
    if (!raw) return { ...DEFAULT_LOCAL_DEV_SETTINGS };
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LOCAL_DEV_SETTINGS };
  }
}

/**
 * Synchronous transfer tweaks reader used by fileUpload.ts / telegramStorage.ts / fileDownload.ts.
 * Only applies overrides when Dev Mode is active (or unlocked).
 */
export function getDevTransferTweaks(): {
  uploadConcurrency: number;
  downloadConcurrency: number;
  skipImageCompress: boolean;
} {
  if (typeof window === 'undefined') {
    return { uploadConcurrency: 0, downloadConcurrency: 0, skipImageCompress: false };
  }
  const unlocked = isLocalDevModeUnlocked() || Boolean((window as any).__CLSEND_IS_DEV__);
  if (!unlocked) {
    return { uploadConcurrency: 0, downloadConcurrency: 0, skipImageCompress: false };
  }
  const s = getLocalDevSettings();
  return {
    uploadConcurrency: s.uploadConcurrencyOverride,
    downloadConcurrency: s.downloadConcurrencyOverride,
    skipImageCompress: s.forceSkipImageCompress,
  };
}

export function resolveDebugLogActive(
  isDevAccount: boolean,
  unlocked: boolean,
  settings: LocalDevSettings
): boolean {
  if (!isDevAccount && !unlocked) return false;
  if (typeof settings.debugLogEnabled === 'boolean') {
    return settings.debugLogEnabled;
  }
  return isDevAccount;
}

export function hasActiveVisualChaos(settings: LocalDevSettings): boolean {
  return (
    settings.flip180 ||
    settings.gravityTiltDeg !== 0 ||
    settings.glitchShake ||
    settings.liveTextEdit ||
    settings.screenFilter === 'invert' ||
    settings.xrayDepth ||
    settings.simulateOffline
  );
}

export function applyLocalDevDomEffects(
  isDevAccount: boolean,
  unlocked: boolean,
  settings: LocalDevSettings
): void {
  const active = isDevAccount || unlocked;
  if (typeof window !== 'undefined') {
    (window as any).__CLSEND_IS_DEV__ = isDevAccount;
    (window as any).__CLSEND_VERBOSE_LOG__ = active && settings.verboseConsoleLogs;
  }

  setAudioOverclockConfig({
    enabled: active && settings.audioOverclockEnabled,
    maxPercent: settings.audioOverclockMax,
  });

  setDevNetworkChaos({
    latencyMs: active ? settings.networkLatencyMs : 0,
    simulateOffline: active ? settings.simulateOffline : false,
  });

  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const stage = document.getElementById('clsend-stage-root');

  // Legacy toggles
  root.classList.toggle('clsend-reduce-motion', active && settings.reduceMotion);
  root.classList.toggle('clsend-debug-outlines', active && settings.layoutOutlines);

  // 1. UI Scale & Radius Preset
  const scalePct = active ? settings.uiScale : 100;
  root.style.setProperty('--clsend-ui-scale', String(scalePct / 100));
  root.style.fontSize = scalePct !== 100 ? `${scalePct}%` : '';

  root.classList.remove('clsend-dev-radius-sharp', 'clsend-dev-radius-bubble');
  if (active && settings.radiusPreset === 'sharp') root.classList.add('clsend-dev-radius-sharp');
  if (active && settings.radiusPreset === 'bubble') root.classList.add('clsend-dev-radius-bubble');

  // 2. Accent Theme & Rainbow RGB
  root.classList.remove(
    'clsend-dev-accent-cyan',
    'clsend-dev-accent-purple',
    'clsend-dev-accent-rose',
    'clsend-dev-accent-amber',
    'clsend-dev-accent-rainbow'
  );
  if (active && settings.accentTheme !== 'emerald') {
    root.classList.add(`clsend-dev-accent-${settings.accentTheme}`);
  }

  // 3. Screen Visual Filters
  root.classList.remove(
    'clsend-dev-filter-crt',
    'clsend-dev-filter-cyberpunk',
    'clsend-dev-filter-matrix',
    'clsend-dev-filter-grayscale',
    'clsend-dev-filter-invert'
  );
  if (active && settings.screenFilter !== 'none') {
    root.classList.add(`clsend-dev-filter-${settings.screenFilter}`);
  }

  // 4. Glass Blur & Animation Speed / Time-Warp
  root.style.setProperty('--clsend-glass-blur', active ? `${settings.glassBlurPx}px` : '12px');
  root.classList.toggle('clsend-dev-custom-blur', active && settings.glassBlurPx !== 12);

  const speed = active ? settings.animSpeed : 1;
  root.style.setProperty('--clsend-anim-speed', String(speed));
  try {
    if (typeof document.getAnimations === 'function') {
      const anims = document.getAnimations();
      for (let i = 0; i < anims.length; i++) {
        const a = anims[i];
        if (a && typeof a.playbackRate === 'number' && a.playbackRate !== speed) {
          a.playbackRate = speed;
        }
      }
    }
  } catch {}

  // 6. Gravity Tilt, Flip 180 & Glitch Shake (applied on stage wrapper so HUD & Panic Reset stay upright!)
  if (stage) {
    stage.classList.toggle('clsend-dev-glitch-shake', active && settings.glitchShake);
    stage.classList.remove('clsend-dev-viewport-tablet', 'clsend-dev-viewport-mobile');
    if (active && settings.viewportPreview === 'tablet') {
      stage.classList.add('clsend-dev-viewport-tablet');
    } else if (active && settings.viewportPreview === 'mobile') {
      stage.classList.add('clsend-dev-viewport-mobile');
    }

    const tilt = active ? settings.gravityTiltDeg : 0;
    const flip = active && settings.flip180 ? 180 : 0;
    const totalDeg = tilt + flip;
    if (totalDeg !== 0) {
      stage.style.transform = `rotate(${totalDeg}deg)`;
      stage.style.transformOrigin = 'center center';
      stage.style.transition = 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)';
    } else {
      stage.style.transform = '';
      stage.style.transformOrigin = '';
    }
  }

  // 8. Global Typography Switcher
  root.classList.remove('clsend-dev-font-mono', 'clsend-dev-font-serif', 'clsend-dev-font-wide');
  if (active && settings.fontPreset !== 'default') {
    root.classList.add(`clsend-dev-font-${settings.fontPreset}`);
  }

  // 9. Live Text Edit Mode
  try {
    document.designMode = active && settings.liveTextEdit ? 'on' : 'off';
  } catch {}

  // 10. 3D Perspective Hover Tilt & X-Ray Depth
  root.classList.toggle('clsend-dev-3d-cards', active && settings.card3dTilt);
  root.classList.toggle('clsend-dev-xray', active && settings.xrayDepth);
}

function notifyDevModeChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(DEV_MODE_CHANGE_EVENT));
}

export function unlockLocalDevMode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_DEV_UNLOCKED, 'true');
  } catch {}
  notifyDevModeChanged();
}

export function lockLocalDevMode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY_DEV_UNLOCKED);
    localStorage.setItem(
      STORAGE_KEY_DEV_SETTINGS,
      JSON.stringify({
        ...DEFAULT_LOCAL_DEV_SETTINGS,
        debugLogEnabled: false,
      })
    );
  } catch {}
  applyLocalDevDomEffects(false, false, DEFAULT_LOCAL_DEV_SETTINGS);
  notifyDevModeChanged();
}

export function resetAllDevVisualsAndChaos(): LocalDevSettings {
  const current = getLocalDevSettings();
  const next: LocalDevSettings = {
    ...DEFAULT_LOCAL_DEV_SETTINGS,
    debugLogEnabled: current.debugLogEnabled,
    verboseConsoleLogs: current.verboseConsoleLogs,
    floatingHud: current.floatingHud,
    bossKeyEnabled: current.bossKeyEnabled,
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_DEV_SETTINGS, JSON.stringify(next));
    } catch {}
  }
  const isDev = typeof window !== 'undefined' && Boolean((window as any).__CLSEND_IS_DEV__);
  applyLocalDevDomEffects(isDev, isLocalDevModeUnlocked(), next);
  notifyDevModeChanged();
  return next;
}

export function exportDevConfigJson(): string {
  return JSON.stringify(getLocalDevSettings(), null, 2);
}

export function importDevConfigJson(rawJson: string): LocalDevSettings | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;
    const normalized = normalizeSettings(parsed);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_DEV_SETTINGS, JSON.stringify(normalized));
    }
    notifyDevModeChanged();
    return normalized;
  } catch {
    return null;
  }
}

export function updateLocalDevSettings(patch: Partial<LocalDevSettings>): LocalDevSettings {
  const current = getLocalDevSettings();
  const next = normalizeSettings({
    ...current,
    ...patch,
    audioOverclockMax: clampAudioOverclockPercent(
      patch.audioOverclockMax !== undefined ? patch.audioOverclockMax : current.audioOverclockMax,
      AUDIO_OVERCLOCK_DEFAULT_MAX
    ),
  });
  setAudioOverclockConfig({
    enabled: next.audioOverclockEnabled,
    maxPercent: next.audioOverclockMax,
  });
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_DEV_SETTINGS, JSON.stringify(next));
    } catch {}
    if (next.verboseConsoleLogs) {
      console.info('[ClSend DevMode] Local developer settings updated:', next);
    }
  }
  notifyDevModeChanged();
  return next;
}

export function clearLocalDevPerfLogs(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('clsend_perf_debug_logs_v2');
  } catch {}
  notifyDevModeChanged();
}

export function devConsoleLog(tag: string, ...args: unknown[]): void {
  if (typeof window !== 'undefined' && (window as any).__CLSEND_VERBOSE_LOG__) {
    console.info(`[ClSend:${tag}]`, ...args);
  }
}

export function useLocalDevMode(isDevAccount: boolean) {
  const [unlocked, setUnlocked] = useState<boolean>(() => isLocalDevModeUnlocked());
  const [settings, setSettings] = useState<LocalDevSettings>(() => getLocalDevSettings());

  useEffect(() => {
    const sync = () => {
      const nextUnlocked = isLocalDevModeUnlocked();
      const nextSettings = getLocalDevSettings();
      setUnlocked(nextUnlocked);
      setSettings(nextSettings);
      applyLocalDevDomEffects(isDevAccount, nextUnlocked, nextSettings);
    };

    sync();

    window.addEventListener(DEV_MODE_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DEV_MODE_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [isDevAccount]);

  const canAccessDevTab = isDevAccount || unlocked;
  const isDebugLogActive = resolveDebugLogActive(isDevAccount, unlocked, settings);
  const audioOverclockActive = canAccessDevTab && Boolean(settings.audioOverclockEnabled);
  const maxSoundVolume = audioOverclockActive
    ? clampAudioOverclockPercent(settings.audioOverclockMax, AUDIO_OVERCLOCK_DEFAULT_MAX)
    : VOLUME_NORMAL_MAX;

  return {
    unlocked,
    canAccessDevTab,
    isDebugLogActive,
    audioOverclockActive,
    maxSoundVolume,
    settings,
    updateSettings: updateLocalDevSettings,
    resetAll: resetAllDevVisualsAndChaos,
    unlock: unlockLocalDevMode,
    lock: lockLocalDevMode,
  };
}

const REQUIRED_TAPS = 7;
const TAP_RESET_MS = 2500;

export function useLogoDevUnlock(isDevAccount: boolean) {
  const tapCountRef = useRef<number>(0);
  const lastTapRef = useRef<number>(0);

  const handleLogoTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current > TAP_RESET_MS) {
      tapCountRef.current = 0;
    }
    lastTapRef.current = now;
    tapCountRef.current += 1;

    const alreadyUnlocked = isDevAccount || isLocalDevModeUnlocked();

    if (alreadyUnlocked) {
      if (tapCountRef.current >= REQUIRED_TAPS) {
        tapCountRef.current = 0;
        showGlobalToast(
          pickActiveLang(
            'Chế độ Nhà phát triển đã được kích hoạt trong Cài đặt!',
            'Developer Mode is already active in Settings!',
            '开发者模式已在设置中启用！'
          ),
          'info'
        );
      }
      return;
    }

    const remaining = REQUIRED_TAPS - tapCountRef.current;

    if (remaining <= 0) {
      tapCountRef.current = 0;
      unlockLocalDevMode();
      showGlobalToast(
        pickActiveLang(
          '🛠️ Đã bật Chế độ Nhà phát triển! Mở Cài đặt để xem tab ẩn.',
          '🛠️ Developer Mode unlocked! Open Settings to access the hidden tab.',
          '🛠️ 已开启开发者模式！打开设置即可查看隐藏标签页。'
        ),
        'success'
      );
      return;
    }

    // Subtle countdown only on taps 4, 5, 6 so regular single/double logo clicks stay silent
    if (tapCountRef.current >= 4) {
      showGlobalToast(
        pickActiveLang(
          'Nhấn thêm {n} lần nữa để bật Chế độ Nhà phát triển',
          '{n} more taps to enable Developer Mode',
          '再点击 {n} 次即可开启开发者模式'
        ).replace('{n}', String(remaining)),
        'info'
      );
    }
  }, [isDevAccount]);

  return handleLogoTap;
}
