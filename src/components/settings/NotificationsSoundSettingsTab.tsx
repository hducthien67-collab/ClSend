import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  DownloadCloud,
  MessageSquare,
  ShieldAlert,
  Volume2,
  Volume1,
  VolumeX,
  MousePointerClick,
  Play,
  RotateCcw,
  Sliders,
  Flame,
} from 'lucide-react';
import {
  VOLUME_STEP_SIZE,
  VOLUME_NORMAL_MAX,
  getVolumeTrackTicks,
  getVolumeQuickNotches,
  snapVolumeStep,
  setSoundVolumes,
  playMasterVolumePreview,
  playReceiveSound,
  playChatReceiveSound,
  playClickSound,
  playShieldAlertSound,
} from '../../utils/sound';
import {
  requestNotificationPermission,
  setDesktopNotificationsEnabled,
  sendDesktopMessageNotification,
  DesktopNotificationPermissionState,
} from '../../utils/desktopNotification';

export interface NotificationsSoundSettingsTabProps {
  compact?: boolean;
  notifyFileTransfer: boolean;
  onChangeNotifyFileTransfer: (val: boolean) => void;
  notifyChatMessages: boolean;
  onChangeNotifyChatMessages: (val: boolean) => void;
  notifyWebAlerts: boolean;
  onChangeNotifyWebAlerts: (val: boolean) => void;
  soundEnabled: boolean;
  onChangeSoundEnabled: (val: boolean) => void;
  masterSoundVolume: number;
  onChangeMasterSoundVolume: (val: number) => void;
  transferSoundVolume: number;
  onChangeTransferSoundVolume: (val: number) => void;
  chatSoundVolume: number;
  onChangeChatSoundVolume: (val: number) => void;
  clickSoundVolume: number;
  onChangeClickSoundVolume: (val: number) => void;
  alertSoundVolume: number;
  onChangeAlertSoundVolume: (val: number) => void;
  maxSoundVolume?: number;
  audioOverclockEnabled?: boolean;
  desktopNotifPermission: DesktopNotificationPermissionState;
  setDesktopNotifPermission: (perm: DesktopNotificationPermissionState) => void;
  desktopNotifEnabled: boolean;
  setDesktopNotifEnabled: (enabled: boolean) => void;
  onResetDefaults?: () => void;
  pick: (vi: string, en: string, zh: string) => string;
}

interface SteppedVolumeSliderProps {
  id: string;
  label: string;
  description: string;
  value: number;
  maxValue?: number;
  disabled?: boolean;
  highlighted?: boolean;
  accent: 'violet' | 'emerald' | 'sky' | 'amber' | 'rose';
  icon: React.ReactNode;
  onChange: (nextStep: number) => void;
  onPreview: (vol: number) => void;
  testLabel: string;
}

const ACCENT_CLASSES: Record<
  SteppedVolumeSliderProps['accent'],
  {
    badge: string;
    fill: string;
    thumbBorder: string;
    thumbGlow: string;
    activeTick: string;
    activeLabel: string;
    iconBox: string;
    cardHighlight: string;
  }
> = {
  violet: {
    badge: 'bg-teal-500/20 text-teal-200 border-teal-400/40',
    fill: 'from-emerald-400 via-teal-400 to-cyan-400',
    thumbBorder: 'border-teal-400',
    thumbGlow: 'shadow-[0_0_14px_rgba(45,212,191,0.65)]',
    activeTick: 'bg-teal-300 border-teal-400',
    activeLabel: 'text-teal-300 font-bold',
    iconBox: 'bg-teal-500/20 border-teal-400/35 text-teal-300',
    cardHighlight: 'border-teal-500/35 bg-gradient-to-br from-teal-950/35 via-slate-950/85 to-slate-950/90',
  },
  emerald: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    fill: 'from-emerald-500 to-teal-400',
    thumbBorder: 'border-emerald-400',
    thumbGlow: 'shadow-[0_0_12px_rgba(16,185,129,0.55)]',
    activeTick: 'bg-emerald-300 border-emerald-400',
    activeLabel: 'text-emerald-300 font-bold',
    iconBox: 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400',
    cardHighlight: 'border-slate-800/90 bg-slate-950/70',
  },
  sky: {
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    fill: 'from-sky-500 to-cyan-400',
    thumbBorder: 'border-sky-400',
    thumbGlow: 'shadow-[0_0_12px_rgba(56,189,248,0.55)]',
    activeTick: 'bg-sky-300 border-sky-400',
    activeLabel: 'text-sky-300 font-bold',
    iconBox: 'bg-sky-500/15 border-sky-500/25 text-sky-400',
    cardHighlight: 'border-slate-800/90 bg-slate-950/70',
  },
  amber: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    fill: 'from-amber-500 to-yellow-400',
    thumbBorder: 'border-amber-400',
    thumbGlow: 'shadow-[0_0_12px_rgba(245,158,11,0.55)]',
    activeTick: 'bg-amber-300 border-amber-400',
    activeLabel: 'text-amber-300 font-bold',
    iconBox: 'bg-amber-500/15 border-amber-500/25 text-amber-400',
    cardHighlight: 'border-slate-800/90 bg-slate-950/70',
  },
  rose: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    fill: 'from-rose-500 to-orange-400',
    thumbBorder: 'border-rose-400',
    thumbGlow: 'shadow-[0_0_12px_rgba(244,63,94,0.55)]',
    activeTick: 'bg-rose-300 border-rose-400',
    activeLabel: 'text-rose-300 font-bold',
    iconBox: 'bg-rose-500/15 border-rose-500/25 text-rose-400',
    cardHighlight: 'border-slate-800/90 bg-slate-950/70',
  },
};

const SteppedVolumeSlider: React.FC<SteppedVolumeSliderProps> = ({
  id,
  label,
  description,
  value,
  maxValue = VOLUME_NORMAL_MAX,
  disabled = false,
  highlighted = false,
  accent,
  icon,
  onChange,
  onPreview,
  testLabel,
}) => {
  const maxVol = Math.max(VOLUME_NORMAL_MAX, Math.round(maxValue));
  const isOverclocked = maxVol > VOLUME_NORMAL_MAX;
  const snappedPropValue = snapVolumeStep(value, 100, maxVol);
  const styles = ACCENT_CLASSES[accent];
  const ticks = getVolumeTrackTicks(maxVol);
  const quickNotches = getVolumeQuickNotches(maxVol);
  const baselineLeftPct = (VOLUME_NORMAL_MAX / maxVol) * 100;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const thumbCarrierRef = useRef<HTMLDivElement | null>(null);
  const thumbKnobRef = useRef<HTMLDivElement | null>(null);
  const badgeRef = useRef<HTMLSpanElement | null>(null);

  const trackRectRef = useRef<{ left: number; width: number } | null>(null);
  const draggingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const latestRawPctRef = useRef<number>(snappedPropValue);
  const lastBadgePctRef = useRef<number>(snappedPropValue);

  const [displayNotch, setDisplayNotch] = useState<number>(snappedPropValue);

  const applyVisualDom = (visualVal: number, badgeVal: number, activeDrag: boolean) => {
    const ratio = maxVol > 0 ? Math.max(0, Math.min(1, visualVal / maxVol)) : 0;
    const transitionStr = activeDrag ? 'none' : 'transform 105ms cubic-bezier(0.16, 1, 0.3, 1)';
    if (fillRef.current) {
      fillRef.current.style.transition = transitionStr;
      fillRef.current.style.transform = `scaleX(${ratio}) translateZ(0)`;
    }
    if (thumbCarrierRef.current) {
      thumbCarrierRef.current.style.transition = transitionStr;
      thumbCarrierRef.current.style.transform = `translate3d(${ratio * 100}%, 0, 0)`;
    }
    if (thumbKnobRef.current) {
      thumbKnobRef.current.style.transform = activeDrag
        ? 'scale(1.12) translateZ(0)'
        : 'scale(1) translateZ(0)';
    }
    if (lastBadgePctRef.current !== badgeVal) {
      lastBadgePctRef.current = badgeVal;
      if (badgeRef.current) {
        badgeRef.current.textContent = `${badgeVal}%`;
      }
      if (trackRef.current) {
        trackRef.current.setAttribute('aria-valuenow', String(badgeVal));
        trackRef.current.setAttribute('aria-valuetext', `${badgeVal}%`);
      }
    }
  };

  // Sync external updates or overclock limit changes when user is not dragging
  useEffect(() => {
    if (!draggingRef.current) {
      latestRawPctRef.current = snappedPropValue;
      setDisplayNotch(snappedPropValue);
      applyVisualDom(snappedPropValue, snappedPropValue, false);
    }
  }, [snappedPropValue, maxVol]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const computeValFromClientX = (clientX: number): number => {
    const rect = trackRectRef.current;
    if (!rect || rect.width <= 0) return snappedPropValue;
    const raw = ((clientX - rect.left) / rect.width) * maxVol;
    return Math.max(0, Math.min(maxVol, raw));
  };

  const commitStep = (nextStep: number, playTone: boolean) => {
    const snapped = snapVolumeStep(nextStep, 100, maxVol);
    latestRawPctRef.current = snapped;
    applyVisualDom(snapped, snapped, false);
    setDisplayNotch(snapped);
    if (snapped !== snappedPropValue) {
      onChange(snapped);
    }
    if (playTone && snapped > 0) {
      onPreview(snapped);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    trackRectRef.current = { left: rect.left, width: Math.max(1, rect.width) };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}

    draggingRef.current = true;
    const raw = computeValFromClientX(e.clientX);
    latestRawPctRef.current = raw;
    applyVisualDom(raw, snapVolumeStep(raw, 100, maxVol), true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    latestRawPctRef.current = computeValFromClientX(e.clientX);

    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (!draggingRef.current) return;
        const raw = latestRawPctRef.current;
        applyVisualDom(raw, snapVolumeStep(raw, 100, maxVol), true);
      });
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    draggingRef.current = false;
    trackRectRef.current = null;

    const finalSnapped = snapVolumeStep(latestRawPctRef.current, 100, maxVol);
    commitStep(finalSnapped, true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = Math.min(maxVol, displayNotch + VOLUME_STEP_SIZE);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = Math.max(0, displayNotch - VOLUME_STEP_SIZE);
    } else if (e.key === 'PageUp') {
      next = Math.min(maxVol, displayNotch + (isOverclocked ? 50 : 20));
    } else if (e.key === 'PageDown') {
      next = Math.max(0, displayNotch - (isOverclocked ? 50 : 20));
    } else if (e.key === 'Home') {
      next = 0;
    } else if (e.key === 'End') {
      next = maxVol;
    }
    if (next !== null) {
      e.preventDefault();
      commitStep(next, true);
    }
  };

  const VolumeIcon = displayNotch === 0 ? VolumeX : displayNotch <= 40 ? Volume1 : Volume2;
  const initialRatio = maxVol > 0 ? Math.max(0, Math.min(1, snappedPropValue / maxVol)) : 0;
  const isValueOverclocked = displayNotch > VOLUME_NORMAL_MAX;

  const muteBtn = (
    <button
      type="button"
      onClick={() => {
        const next = displayNotch === 0 ? 100 : 0;
        commitStep(next, true);
      }}
      className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 flex items-center justify-center text-slate-300 shrink-0 cursor-pointer"
      aria-label={label}
    >
      <VolumeIcon className="w-3.5 h-3.5" />
    </button>
  );

  return (
    <div
      style={{ contain: 'layout style' }}
      className={`rounded-xl border p-3.5 sm:p-4 space-y-3 transition-opacity duration-200 ${
        highlighted ? styles.cardHighlight : 'border-slate-800/90 bg-slate-950/70'
      } ${disabled ? 'opacity-55' : 'opacity-100'}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${styles.iconBox}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
              <span>{label}</span>
              <span
                ref={badgeRef}
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded border ${
                  isValueOverclocked
                    ? 'bg-rose-500/20 text-rose-200 border-rose-400/45 font-bold'
                    : styles.badge
                }`}
              >
                {displayNotch}%
              </span>
              {isOverclocked && (
                <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/25">
                  MAX {maxVol}%
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">{description}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isOverclocked && muteBtn}
          <button
            type="button"
            onClick={() => onPreview(displayNotch > 0 ? displayNotch : 60)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 transition-transform"
            title={testLabel}
          >
            <Play className="w-3 h-3 fill-current" />
            <span>{testLabel}</span>
          </button>
        </div>
      </div>

      {/* Zero-React-Render GPU Slider Track (expands full card width when Overclocked) */}
      <div className="pt-1 pb-0.5">
        <div className="flex items-center gap-2.5">
          {!isOverclocked && muteBtn}

          <div
            ref={trackRef}
            id={id}
            role="slider"
            tabIndex={0}
            data-no-ripple="true"
            data-no-click-sound="true"
            data-no-tap-scale="true"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={maxVol}
            aria-valuenow={displayNotch}
            aria-valuetext={`${displayNotch}%`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onKeyDown={handleKeyDown}
            className="relative flex-1 h-9 flex items-center select-none touch-none cursor-ew-resize px-0.5 focus:outline-none"
          >
            {/* Base track */}
            <div
              className={`w-full rounded-full bg-slate-800 border relative overflow-hidden pointer-events-none ${
                isOverclocked ? 'h-3 border-rose-500/35' : 'h-2.5 border-slate-700/70'
              }`}
            >
              {/* Overclock zone backdrop beyond 100% */}
              {isOverclocked && (
                <div
                  className="absolute inset-y-0 right-0 bg-rose-500/10 pointer-events-none"
                  style={{ left: `${baselineLeftPct}%` }}
                />
              )}

              {/* Filled track driven purely by direct GPU scaleX DOM transform */}
              <div
                ref={fillRef}
                className={`w-full h-full rounded-full bg-gradient-to-r ${
                  isOverclocked
                    ? 'from-emerald-400 via-amber-400 to-rose-500'
                    : styles.fill
                } origin-left`}
                style={{
                  transform: `scaleX(${initialRatio}) translateZ(0)`,
                  willChange: 'transform',
                }}
              />
            </div>

            {/* 100% Normal Ceiling Baseline Marker when Overclocked */}
            {isOverclocked && (
              <div
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 w-[2px] h-4 bg-amber-300/85 rounded-full pointer-events-none z-10 shadow-[0_0_6px_rgba(252,211,77,0.6)]"
                style={{ left: `${baselineLeftPct}%` }}
              />
            )}

            {/* Static tick marks */}
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between pointer-events-none px-[2px]">
              {ticks.map((tick, idx) => {
                const isMajor = isOverclocked ? idx % 5 === 0 : tick % 25 === 0;
                return (
                  <span
                    key={`${tick}-${idx}`}
                    className={`rounded-full ${
                      isMajor ? 'w-1.5 h-1.5 bg-white/35' : 'w-[3px] h-[3px] bg-white/15'
                    }`}
                  />
                );
              })}
            </div>

            {/* Snapped Thumb Carrier driven purely by direct GPU translate3d DOM transform */}
            <div
              ref={thumbCarrierRef}
              className="pointer-events-none absolute inset-y-0 left-0 right-0 flex items-center z-20"
              style={{
                transform: `translate3d(${initialRatio * 100}%, 0, 0)`,
                willChange: 'transform',
              }}
            >
              <div
                ref={thumbKnobRef}
                className={`w-5 h-5 -ml-2.5 rounded-full bg-white border-2 ${
                  isValueOverclocked ? 'border-rose-400 shadow-[0_0_14px_rgba(244,63,94,0.7)]' : `${styles.thumbBorder} ${styles.thumbGlow}`
                } flex items-center justify-center transition-transform duration-100`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
              </div>
            </div>
          </div>
        </div>

        {/* Clickable Major Notch Labels below track for effortless 1-tap snap */}
        <div className={`${isOverclocked ? 'pl-0' : 'pl-9'} mt-1 flex items-center justify-between`}>
          {quickNotches.map((notch) => {
            const isSelected = notch === displayNotch;
            return (
              <button
                key={`${id}-notch-${notch}`}
                type="button"
                onClick={() => commitStep(notch, true)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums transition-colors cursor-pointer ${
                  isSelected
                    ? isValueOverclocked
                      ? 'text-rose-300 font-bold'
                      : styles.activeLabel
                    : notch === VOLUME_NORMAL_MAX && isOverclocked
                    ? 'text-amber-300/80 hover:text-amber-200 font-semibold'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {notch}%
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface ToggleRowProps {
  id: string;
  icon: React.ReactNode;
  iconBgClass: string;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  icon,
  iconBgClass,
  title,
  description,
  checked,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 hover:border-slate-700/80 transition-colors">
    <div className="flex items-start gap-3 min-w-0">
      <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBgClass}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-bold text-white">{title}</div>
        <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">{description}</p>
      </div>
    </div>

    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        const next = !checked;
        onChange(next);
        playClickSound();
      }}
      className="min-w-[50px] min-h-[36px] flex items-center justify-end cursor-pointer shrink-0"
    >
      <span
        className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center ${
          checked ? 'bg-emerald-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  </div>
);

export const NotificationsSoundSettingsTab: React.FC<NotificationsSoundSettingsTabProps> = ({
  compact = false,
  notifyFileTransfer,
  onChangeNotifyFileTransfer,
  notifyChatMessages,
  onChangeNotifyChatMessages,
  notifyWebAlerts,
  onChangeNotifyWebAlerts,
  soundEnabled,
  onChangeSoundEnabled,
  masterSoundVolume,
  onChangeMasterSoundVolume,
  transferSoundVolume,
  onChangeTransferSoundVolume,
  chatSoundVolume,
  onChangeChatSoundVolume,
  clickSoundVolume,
  onChangeClickSoundVolume,
  alertSoundVolume,
  onChangeAlertSoundVolume,
  maxSoundVolume = VOLUME_NORMAL_MAX,
  audioOverclockEnabled = false,
  desktopNotifPermission,
  setDesktopNotifPermission,
  desktopNotifEnabled,
  setDesktopNotifEnabled,
  onResetDefaults,
  pick,
}) => {
  const testLabel = pick('Nghe thử', 'Test', '试听');
  const effectiveMax = Math.max(VOLUME_NORMAL_MAX, Math.round(maxSoundVolume));
  const isOverclockActive = audioOverclockEnabled && effectiveMax > VOLUME_NORMAL_MAX;

  const isModified =
    !notifyFileTransfer ||
    !notifyChatMessages ||
    !notifyWebAlerts ||
    !soundEnabled ||
    masterSoundVolume !== 100 ||
    transferSoundVolume !== 100 ||
    chatSoundVolume !== 100 ||
    clickSoundVolume !== 100 ||
    alertSoundVolume !== 100;

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {!compact && (
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <BellRing className="w-5 h-5 text-emerald-400" />
              <span>{pick('Thông báo và âm thanh', 'Notifications & Sound', '通知与声音')}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {pick(
                'Bật tắt từng loại thông báo và kéo thanh trượt có nấc để tinh chỉnh âm lượng chính xác.',
                'Toggle each notification channel individually and snap stepped sliders to tune audio levels.',
                '独立开关各类通知，并使用带刻度的滑块精确调节每类音量。'
              )}
            </p>
          </div>

          {onResetDefaults && isModified && (
            <button
              type="button"
              onClick={() => {
                setSoundVolumes({
                  master: 100,
                  transfer: 100,
                  chat: 100,
                  click: 100,
                  alert: 100,
                });
                onResetDefaults();
                playClickSound(true, 100);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{pick('Mặc định', 'Reset', '重置')}</span>
            </button>
          )}
        </div>
      )}

      {/* SECTION 1: BẬT / TẮT TỪNG LOẠI THÔNG BÁO */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              {pick('Bật / Tắt Thông Báo Theo Mục', 'Notification Channels', '分类通知开关')}
            </h3>
          </div>
          {compact && onResetDefaults && isModified && (
            <button
              type="button"
              onClick={() => {
                setSoundVolumes({
                  master: 100,
                  transfer: 100,
                  chat: 100,
                  click: 100,
                  alert: 100,
                });
                onResetDefaults();
                playClickSound(true, 100);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{pick('Mặc định', 'Reset', '重置')}</span>
            </button>
          )}
        </div>

        <ToggleRow
          id="toggle-notify-file-transfer"
          icon={<DownloadCloud className="w-4 h-4 text-emerald-400" />}
          iconBgClass="bg-emerald-500/15 border-emerald-500/30"
          title={pick('Thông báo truyền tệp', 'File transfer notifications', '文件传输通知')}
          description={pick(
            'Hiện thẻ thông báo nổi và thông báo P2P khi có tệp hoặc dữ liệu mới gửi tới bạn.',
            'Show floating cards and P2P alerts when incoming files or data arrive.',
            '当收到新文件或 P2P 传输数据时显示悬浮提醒卡片。'
          )}
          checked={notifyFileTransfer}
          onChange={onChangeNotifyFileTransfer}
        />

        <ToggleRow
          id="toggle-notify-chat-messages"
          icon={<MessageSquare className="w-4 h-4 text-sky-400" />}
          iconBgClass="bg-sky-500/15 border-sky-500/30"
          title={pick('Thông báo nhắn tin trong phòng chat', 'Chat room message notifications', '聊天室消息通知')}
          description={pick(
            'Thông báo tin nhắn mới từ bạn bè, phòng chat và kênh thông báo khi bạn đang ở tab khác.',
            'Notify about new messages from friends, rooms, and announcements while viewing other tabs.',
            '浏览其他页面时接收好友、群组及公告频道的新消息提醒。'
          )}
          checked={notifyChatMessages}
          onChange={onChangeNotifyChatMessages}
        />

        <ToggleRow
          id="toggle-notify-web-alerts"
          icon={<ShieldAlert className="w-4 h-4 text-rose-400" />}
          iconBgClass="bg-rose-500/15 border-rose-500/30"
          title={pick('Thông báo lỗi & cảnh báo của web', 'Web error & warning alerts', '网页错误与警告通知')}
          description={pick(
            'Hiển thị banner cảnh báo lỗi kết nối, tải tệp thất bại hoặc nhắc nhở an toàn của hệ thống.',
            'Show system banners for connection errors, failed downloads, and safety warnings.',
            '显示连接异常、下载失败或系统安全警告提示。'
          )}
          checked={notifyWebAlerts}
          onChange={onChangeNotifyWebAlerts}
        />

        {/* Desktop / OS Corner Notifications integration */}
        <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                <span>{pick('Thông báo nổi góc màn hình (Desktop / OS)', 'OS Corner Pop-up Alerts', '系统角落弹窗通知')}</span>
                {desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron' ? (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                    {desktopNotifEnabled ? pick('Đã bật', 'On', '已开启') : pick('Đang tắt', 'Paused', '已暂停')}
                  </span>
                ) : desktopNotifPermission === 'denied' ? (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                    {pick('Trình duyệt chặn', 'Blocked', '已被拦截')}
                  </span>
                ) : desktopNotifPermission === 'default' ? (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                    {pick('Chưa cấp quyền', 'Permission needed', '需要授权')}
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                {desktopNotifPermission === 'denied'
                  ? pick(
                      'Mở cài đặt trình duyệt cạnh thanh địa chỉ để cho phép ClSend gửi thông báo.',
                      'Open browser site settings next to the address bar to allow notifications.',
                      '请在地址栏旁的网站设置中允许通知权限。'
                    )
                  : pick(
                      'Đẩy thông báo ra góc màn hình Windows / macOS / điện thoại ngay cả khi ẩn cửa sổ.',
                      'Push native corner notifications even when the window is minimized or unfocused.',
                      '即使窗口在后台也能向系统角落推送原生通知。'
                    )}
              </p>
            </div>

            {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && (
              <button
                type="button"
                role="switch"
                aria-checked={desktopNotifEnabled}
                onClick={() => {
                  const next = !desktopNotifEnabled;
                  setDesktopNotificationsEnabled(next);
                  setDesktopNotifEnabled(next);
                  playClickSound();
                }}
                className="min-w-[50px] min-h-[36px] flex items-center justify-end cursor-pointer shrink-0"
              >
                <span
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center ${
                    desktopNotifEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                      desktopNotifEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {desktopNotifPermission === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  const perm = await requestNotificationPermission();
                  setDesktopNotifPermission(perm);
                  if (perm === 'granted') {
                    setDesktopNotificationsEnabled(true);
                    setDesktopNotifEnabled(true);
                    sendDesktopMessageNotification({
                      senderName: 'ClSend',
                      force: true,
                      text: pick(
                        'Đã bật thông báo nổi ở góc màn hình!',
                        'Corner notifications enabled!',
                        '系统角落通知已开启！'
                      ),
                    });
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                {pick('Cấp quyền thông báo', 'Allow notifications', '允许通知权限')}
              </button>
            )}

            {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && desktopNotifEnabled && (
              <button
                type="button"
                onClick={() => {
                  sendDesktopMessageNotification({
                    senderName: 'ClSend',
                    force: true,
                    text: pick(
                      'Thông báo góc màn hình đang hoạt động tốt!',
                      'Corner notifications are working!',
                      '桌面弹窗通知运行正常！'
                    ),
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {pick('Thử thông báo góc màn hình', 'Test corner alert', '测试角落通知')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: TÙY CHỈNH ÂM THANH VỚI THANH TRƯỢT CÓ NẤC */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3 pb-1">
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <span>{pick('Tùy Chỉnh Âm Lượng (Theo Nấc)', 'Stepped Volume Controls', '分段音量调节')}</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {isOverclockActive
                ? pick(
                    `Kéo mượt từng nấc 5% (0% – ${effectiveMax}%). Thanh kéo đã được nới dài theo mức Ép xung âm thanh.`,
                    `Slide smoothly in 5% steps (0% – ${effectiveMax}%). Track extended to match your Audio Overclock limit.`,
                    `按 5% 精度顺滑拖动（0% – ${effectiveMax}%），滑块已根据音频超频上限延长。`
                  )
                : pick(
                    'Kéo mượt từng nấc 5% (0% – 100%) hoặc chạm vào các mốc chính để chỉnh nhanh.',
                    'Slide smoothly in 5% steps (0% – 100%) or tap quick markers below to jump.',
                    '按 5% 精度顺滑拖动（0% – 100%），松手时自动吸附到对应刻度。'
                  )}
            </p>
          </div>

          <button
            id="toggle-master-sound-btn"
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            onClick={() => {
              const next = !soundEnabled;
              onChangeSoundEnabled(next);
              if (next) {
                playReceiveSound(true, transferSoundVolume > 0 ? transferSoundVolume : 60);
              }
            }}
            className="min-w-[50px] min-h-[36px] flex items-center justify-end cursor-pointer shrink-0"
          >
            <span
              className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center ${
                soundEnabled ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                  soundEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>

        {isOverclockActive && (
          <div className="px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-[11px] text-rose-200">
            <Flame className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-bold">
                {pick(
                  `Ép xung âm thanh đang bật (tối đa ${effectiveMax}%):`,
                  `Audio Overclock active (up to ${effectiveMax}%):`,
                  `音频超频已开启（最高 ${effectiveMax}%）：`
                )}
              </span>{' '}
              <span className="text-rose-200/85">
                {pick(
                  'Các thanh trượt đã được kéo dài giới hạn vượt 100% (vạch vàng là mốc 100%). Âm lượng hiện tại giữ nguyên cho đến khi bạn tự kéo lên.',
                  'Sliders are extended past 100% (amber line marks 100%). Current volume stays unchanged until you drag higher.',
                  '滑块上限已延长（琥珀色竖线为 100% 基准线），当前音量保持不变，需要时可自行向上拖动。'
                )}
              </span>
            </div>
          </div>
        )}

        {/* ÂM THANH TỔNG (Master Volume — adjusts total loudness without changing individual sliders) */}
        <SteppedVolumeSlider
          id="slider-master-sound-volume"
          highlighted
          label={pick('Âm thanh tổng', 'Master volume', '总音量')}
          description={pick(
            'Điều chỉnh độ to nhỏ của toàn bộ âm thanh cùng lúc mà không tự thay đổi vị trí các thanh trượt bên dưới.',
            'Adjusts overall loudness for all sounds at once without moving any individual slider below.',
            '统一缩放全部音效的响度，不会自动改变下方各独立滑块的位置。'
          )}
          value={masterSoundVolume}
          maxValue={effectiveMax}
          disabled={!soundEnabled}
          accent="violet"
          icon={<Sliders className="w-4 h-4" />}
          onChange={(vol) => {
            setSoundVolumes({ master: vol });
            onChangeMasterSoundVolume(vol);
          }}
          onPreview={(vol) => playMasterVolumePreview(vol)}
          testLabel={testLabel}
        />

        {masterSoundVolume === 0 && soundEnabled && (
          <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300">
            {pick(
              'Âm thanh tổng đang ở mức 0% — mọi âm thanh đều tạm im lặng, vị trí các thanh trượt riêng vẫn được giữ nguyên.',
              'Master volume is at 0% — all sounds are muted while your individual slider positions stay preserved.',
              '总音量为 0% — 所有声音已静音，下方滑块设置保持不变。'
            )}
          </div>
        )}

        <div className="pt-1 border-t border-slate-800/80 space-y-3">
          <SteppedVolumeSlider
            id="slider-transfer-sound-volume"
            label={pick('Âm thanh truyền tệp & hoàn tất', 'File transfer & completion sound', '文件传输与完成提示音')}
            description={pick(
              'Chuông báo khi gửi tệp lên hoặc nhận được tệp mới qua Cloud / P2P.',
              'Chime played when sending or receiving new Cloud / P2P transfers.',
              '通过云端或 P2P 收发文件时播放的提示音。'
            )}
            value={transferSoundVolume}
            maxValue={effectiveMax}
            disabled={!soundEnabled}
            accent="emerald"
            icon={<DownloadCloud className="w-4 h-4" />}
            onChange={(vol) => {
              setSoundVolumes({ transfer: vol });
              onChangeTransferSoundVolume(vol);
            }}
            onPreview={(vol) => playReceiveSound(true, vol)}
            testLabel={testLabel}
          />

          <SteppedVolumeSlider
            id="slider-chat-sound-volume"
            label={pick('Âm thanh nhắn tin phòng chat', 'Chat messaging sound', '聊天室消息提示音')}
            description={pick(
              'Âm thanh khi gửi tin nhắn và tiếng chuông hai nốt khi người khác nhắn tới.',
              'Whoosh when sending messages and two-note chime when others message you.',
              '发送消息及收到好友或群聊消息时的双音提醒。'
            )}
            value={chatSoundVolume}
            maxValue={effectiveMax}
            disabled={!soundEnabled}
            accent="sky"
            icon={<MessageSquare className="w-4 h-4" />}
            onChange={(vol) => {
              setSoundVolumes({ chat: vol });
              onChangeChatSoundVolume(vol);
            }}
            onPreview={(vol) => playChatReceiveSound(true, vol)}
            testLabel={testLabel}
          />

          <SteppedVolumeSlider
            id="slider-click-sound-volume"
            label={pick('Âm thanh nhấn nút & xóa mục', 'Click & delete interaction sound', '点击与删除交互音效')}
            description={pick(
              'Âm thanh phản hồi khi bấm nút giao diện, chuyển tab hoặc xóa tệp / tin nhắn.',
              'Tactile click feedback on buttons, tabs, and delete actions.',
              '点击按钮、切换标签页或删除内容时的触感反馈音效。'
            )}
            value={clickSoundVolume}
            maxValue={effectiveMax}
            disabled={!soundEnabled}
            accent="amber"
            icon={<MousePointerClick className="w-4 h-4" />}
            onChange={(vol) => {
              setSoundVolumes({ click: vol });
              onChangeClickSoundVolume(vol);
            }}
            onPreview={(vol) => playClickSound(true, vol)}
            testLabel={testLabel}
          />

          <SteppedVolumeSlider
            id="slider-alert-sound-volume"
            label={pick('Âm thanh cảnh báo & lỗi của web', 'Web error & alert sound', '网页警告与错误提示音')}
            description={pick(
              'Âm cảnh báo khi gặp lỗi tải xuống, chặn khiên bảo mật hoặc thao tác không hợp lệ.',
              'Alert tone for download errors, security shield blocks, and invalid actions.',
              '发生下载错误、安全防护拦截或无效操作时的提示音。'
            )}
            value={alertSoundVolume}
            maxValue={effectiveMax}
            disabled={!soundEnabled}
            accent="rose"
            icon={<ShieldAlert className="w-4 h-4" />}
            onChange={(vol) => {
              setSoundVolumes({ alert: vol });
              onChangeAlertSoundVolume(vol);
            }}
            onPreview={(vol) => playShieldAlertSound(true, vol)}
            testLabel={testLabel}
          />
        </div>
      </div>
    </div>
  );
};
