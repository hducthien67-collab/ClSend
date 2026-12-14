import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { useAchievements } from '../context/AchievementContext';
import { useLanguage, pickLang } from '../context/LanguageContext';
import {
  BADGE_DIFFICULTY_META,
  getBadgeLabel,
  getBadgeMission,
  getBadgeTierLabel,
} from '../utils/badges';

export const AchievementToastContainer: React.FC = () => {
  const { toastQueue, dismissToast } = useAchievements();
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  if (toastQueue.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-[999999] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-[365px] pointer-events-none"
    >
      {toastQueue.map(({ toastId, badge }) => {
        const tier = BADGE_DIFFICULTY_META[badge.difficulty];
        const tierLabel = getBadgeTierLabel(badge.difficulty, currentLang);
        const badgeLabel = getBadgeLabel(badge, currentLang);
        const missionText = getBadgeMission(badge, currentLang);

        return (
          <div
            key={toastId}
            className={`pointer-events-auto relative overflow-hidden rounded-2xl border bg-slate-950/95 backdrop-blur-xl shadow-2xl p-3.5 animate-achievement-in ${tier.borderColor}`}
            style={{
              boxShadow: `0 16px 38px -12px rgba(2, 6, 23, 0.9), 0 0 22px -6px ${tier.accentHex}38`,
            }}
          >
            <div className="flex items-start gap-3">
              {/* Glossy Sheen Emblem */}
              <div
                className={`badge-sheen-frame badge-sheen-frame-fast w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${badge.pillBg} ${badge.pillBorder}`}
                style={{ boxShadow: `0 0 18px -4px ${badge.accentHex}66` }}
              >
                {badge.renderIcon('w-7 h-7 relative z-[1]')}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                    <span>{pick('Thành Tựu Mới Mở Khóa!', 'Achievement Unlocked!', '解锁新成就！')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissToast(toastId)}
                    className="p-1 -mr-1 -mt-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
                    aria-label={pick('Đóng', 'Close', '关闭')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-sm font-extrabold text-white truncate">{badgeLabel}</span>
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${tier.surfaceTint} ${tier.borderColor} ${tier.textColor}`}>
                    {tierLabel}
                  </span>
                </div>

                <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                  {missionText}
                </p>
              </div>
            </div>

            {/* Bottom Countdown Progress Bar */}
            <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-slate-800/80 overflow-hidden">
              <div
                className="h-full w-full animate-achievement-bar"
                style={{ backgroundColor: tier.accentHex }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
