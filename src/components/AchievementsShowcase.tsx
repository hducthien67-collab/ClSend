import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Info,
  Lock,
  Maximize2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trophy,
  X,
} from 'lucide-react';
import { useLanguage, pickLang, getLocaleTag } from '../context/LanguageContext';
import { useAchievements } from '../context/AchievementContext';
import {
  ACHIEVEMENTS_APP_TITLE,
  ACHIEVEMENTS_TOTAL_COUNT,
  AchievementCategory,
  AchievementTier,
  CATEGORY_META_100,
  CATEGORY_ORDER_100,
  ResolvedAchievementItem,
  TIER_META_100,
  TIER_ORDER_100,
  computeAchievementLevel,
  getAchievementHowToSteps,
  getXpRequiredForNextLevel,
  resolveAchievements100,
} from '../data/achievements100';
import { AchievementMotifIcon } from './AchievementMotifIcon';
import { notifyScrolling } from '../utils/scrollPerformance';

type StatusFilter = 'all' | 'unlocked' | 'locked';
type SortMode = 'default' | 'progress' | 'xp' | 'recent';

interface AchievementsShowcaseProps {
  compact?: boolean;
  standalone?: boolean;
  initialCategory?: 'all' | AchievementCategory;
  onCategoryChange?: (category: 'all' | AchievementCategory) => void;
  onOpenFullView?: () => void;
}

interface HoveredAchievementState {
  item: ResolvedAchievementItem;
  x: number;
  y: number;
}

const INITIAL_RENDER_BATCH = 30;
const LOAD_MORE_BATCH = 30;
const numberFormatter = new Intl.NumberFormat('vi-VN');

function formatMetricNumber(val: number): string {
  return numberFormatter.format(val);
}

function formatUnlockDate(iso: string | null, lang: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleDateString(getLocaleTag(lang as any), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return date.toLocaleDateString('vi-VN');
  }
}

const TIER_ROMAN: Record<AchievementTier, string> = {
  bronze: 'I',
  silver: 'II',
  gold: 'III',
  platinum: 'IV',
  diamond: 'V',
};

interface SteamAchievementRowProps {
  item: ResolvedAchievementItem;
  compact?: boolean;
  onSelect: (item: ResolvedAchievementItem) => void;
  onHoverEnter: (item: ResolvedAchievementItem, x: number, y: number) => void;
  onHoverMove: (item: ResolvedAchievementItem, x: number, y: number) => void;
  onHoverLeave: (itemId: string) => void;
}

const SteamAchievementRow: React.FC<SteamAchievementRowProps> = React.memo(
  ({ item, compact, onSelect, onHoverEnter, onHoverMove, onHoverLeave }) => {
    const tierMeta = TIER_META_100[item.tier];
    const ratio = Math.max(0, Math.min(1, item.percent / 100));

    return (
      <button
        type="button"
        onClick={() => onSelect(item)}
        onMouseEnter={(e) => onHoverEnter(item, e.clientX, e.clientY)}
        onMouseMove={(e) => onHoverMove(item, e.clientX, e.clientY)}
        onMouseLeave={() => onHoverLeave(item.id)}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible')) {
            const r = e.currentTarget.getBoundingClientRect();
            onHoverEnter(item, r.left + Math.min(120, r.width * 0.3), r.bottom);
          }
        }}
        onBlur={() => onHoverLeave(item.id)}
        className={`group w-full text-left scroll-card-item achievement-card-interactive rounded-xl border flex items-center justify-between gap-3 sm:gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 transition-[background-color,border-color,transform] duration-150 ${
          compact ? 'px-3 py-2.5' : 'px-3.5 sm:px-4 py-2.5 sm:py-3'
        } ${
          item.isUnlocked
            ? `bg-[#121a2a] ${tierMeta.borderClass} hover:bg-[#162033]`
            : 'bg-[#0b101b] border-slate-800/85 hover:border-slate-700 hover:bg-[#101726]'
        }`}
      >
        {/* Left: Steam-style Square Emblem */}
        <div
          className={`achievement-card-emblem w-11 h-11 sm:w-12 sm:h-12 rounded-xl border flex items-center justify-center shrink-0 relative ${
            item.isUnlocked
              ? tierMeta.iconBgClass
              : 'bg-slate-900/95 border-slate-800 text-slate-500 group-hover:text-slate-300 group-hover:border-slate-700'
          }`}
        >
          <AchievementMotifIcon motif={item.iconMotif} className="w-5 h-5 relative z-10" />
          {!item.isUnlocked && (
            <span
              aria-hidden="true"
              className="absolute -bottom-1 -right-1 w-4 h-4 rounded-md bg-[#0b101b] border border-slate-800 flex items-center justify-center text-slate-500"
            >
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </div>

        {/* Center: Clean Title + Concise Description */}
        <div className="min-w-0 flex-1">
          <h3
            className={`text-[13px] sm:text-sm font-bold leading-snug truncate transition-colors ${
              item.isUnlocked ? 'text-white' : 'text-slate-200 group-hover:text-white'
            }`}
          >
            {item.title}
          </h3>
          <p className="text-xs text-slate-400 leading-snug line-clamp-1 mt-0.5">
            {item.description}
          </p>
        </div>

        {/* Right: Minimal Progress Bar or Unlocked Indicator (extra metadata reveals on hover) */}
        <div className="shrink-0 flex items-center justify-end gap-2.5">
          {item.isUnlocked ? (
            <div className="inline-flex items-center gap-1.5 text-emerald-400">
              <CheckCircle2 className="w-4.5 h-4.5 shrink-0" />
              <span className="hidden sm:inline text-xs font-semibold tabular-nums">100%</span>
            </div>
          ) : (
            <div className="flex flex-col items-end gap-1 w-20 sm:w-32">
              <span className="font-mono text-[11px] font-semibold text-slate-300 tabular-nums leading-none">
                {formatMetricNumber(item.current)}/{formatMetricNumber(item.target)}
              </span>
              <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden border border-slate-800/80">
                <div
                  className={`h-full w-full rounded-full achievement-progress-scale ${tierMeta.barClass}`}
                  style={{ transform: `scaleX(${Math.max(0.03, ratio)})` }}
                />
              </div>
            </div>
          )}
        </div>
      </button>
    );
  }
);

export const AchievementsShowcase: React.FC<AchievementsShowcaseProps> = ({
  compact = false,
  standalone = false,
  initialCategory = 'all',
  onCategoryChange,
  onOpenFullView,
}) => {
  const { currentLang } = useLanguage();
  const { achievements100Progress } = useAchievements();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AchievementCategory>(initialCategory);
  const [tierFilter, setTierFilter] = useState<'all' | AchievementTier>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [showLevelCurve, setShowLevelCurve] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [hoveredState, setHoveredState] = useState<HoveredAchievementState | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_RENDER_BATCH);

  const activeMobileFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (tierFilter !== 'all' ? 1 : 0) +
    (sortMode !== 'default' ? 1 : 0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    setCategoryFilter(initialCategory);
  }, [initialCategory]);

  const handleCategorySelect = (nextCat: 'all' | AchievementCategory) => {
    setCategoryFilter(nextCat);
    onCategoryChange?.(nextCat);
  };

  const applyTooltipTransform = useCallback((clientX: number, clientY: number) => {
    const el = tooltipRef.current;
    if (!el || typeof window === 'undefined') return;

    const offset = 14;
    const margin = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = el.offsetWidth || Math.min(390, vw - 20);
    const height = el.offsetHeight || 195;

    let left = clientX + offset;
    if (left + width > vw - margin) {
      const flippedLeft = clientX - width - offset;
      left = flippedLeft >= margin ? flippedLeft : Math.max(margin, vw - width - margin);
    }

    let top = clientY + offset;
    if (top + height > vh - margin) {
      const flippedTop = clientY - height - offset;
      top = flippedTop >= margin ? flippedTop : Math.max(margin, vh - height - margin);
    }

    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }, []);

  const handleHoverEnter = useCallback((item: ResolvedAchievementItem, x: number, y: number) => {
    if (typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(hover: hover)').matches) {
      return;
    }
    pointerPosRef.current = { x, y };
    setHoveredState({ item, x, y });
  }, []);

  const handleHoverMove = useCallback(
    (item: ResolvedAchievementItem, x: number, y: number) => {
      if (typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(hover: hover)').matches) {
        return;
      }
      pointerPosRef.current = { x, y };
      if (!tooltipRef.current) {
        setHoveredState({ item, x, y });
        return;
      }
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        applyTooltipTransform(pointerPosRef.current.x, pointerPosRef.current.y);
      });
    },
    [applyTooltipTransform]
  );

  const handleHoverLeave = useCallback((itemId: string) => {
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    setHoveredState((prev) => (prev?.item.id === itemId ? null : prev));
  }, []);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const resolvedList = useMemo(
    () => resolveAchievements100(achievements100Progress),
    [achievements100Progress]
  );

  const summary = useMemo(() => {
    let unlocked = 0;
    let earnedXp = 0;
    let totalXp = 0;
    const tierCounts: Record<AchievementTier, { total: number; unlocked: number }> = {
      bronze: { total: 0, unlocked: 0 },
      silver: { total: 0, unlocked: 0 },
      gold: { total: 0, unlocked: 0 },
      platinum: { total: 0, unlocked: 0 },
      diamond: { total: 0, unlocked: 0 },
    };
    const categoryCounts: Record<AchievementCategory, { total: number; unlocked: number }> = {
      transfer: { total: 0, unlocked: 0 },
      chat: { total: 0, unlocked: 0 },
      security: { total: 0, unlocked: 0 },
      device: { total: 0, unlocked: 0 },
      support: { total: 0, unlocked: 0 },
      donate: { total: 0, unlocked: 0 },
      ban: { total: 0, unlocked: 0 },
    };

    for (const item of resolvedList) {
      totalXp += item.xp;
      categoryCounts[item.category].total += 1;
      tierCounts[item.tier].total += 1;
      if (item.isUnlocked) {
        unlocked += 1;
        earnedXp += item.xp;
        tierCounts[item.tier].unlocked += 1;
        categoryCounts[item.category].unlocked += 1;
      }
    }

    const percent = Math.round((unlocked / ACHIEVEMENTS_TOTAL_COUNT) * 100);
    const levelInfo = computeAchievementLevel(earnedXp);
    return { unlocked, earnedXp, totalXp, tierCounts, categoryCounts, percent, levelInfo };
  }, [resolvedList]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = resolvedList.filter((item) => {
      if (statusFilter === 'unlocked' && !item.isUnlocked) return false;
      if (statusFilter === 'locked' && item.isUnlocked) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (tierFilter !== 'all' && item.tier !== tierFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.description} ${item.requirementHint} ${item.unit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      if (sortMode === 'progress') {
        if (a.isUnlocked !== b.isUnlocked) return a.isUnlocked ? 1 : -1;
        if (b.percent !== a.percent) return b.percent - a.percent;
        return a.order - b.order;
      }
      if (sortMode === 'xp') {
        if (b.xp !== a.xp) return b.xp - a.xp;
        return a.order - b.order;
      }
      if (sortMode === 'recent') {
        const tA = a.unlockedAt ? new Date(a.unlockedAt).getTime() : 0;
        const tB = b.unlockedAt ? new Date(b.unlockedAt).getTime() : 0;
        if (tB !== tA) return tB - tA;
        return a.order - b.order;
      }
      return a.order - b.order;
    });
  }, [resolvedList, searchQuery, statusFilter, categoryFilter, tierFilter, sortMode]);

  useEffect(() => {
    setVisibleCount(INITIAL_RENDER_BATCH);
    setHoveredState(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [searchQuery, statusFilter, categoryFilter, tierFilter, sortMode]);

  const displayedList = useMemo(
    () => filteredList.slice(0, visibleCount),
    [filteredList, visibleCount]
  );

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    const rootEl = scrollContainerRef.current;
    if (!sentinel || !rootEl || visibleCount >= filteredList.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(filteredList.length, prev + LOAD_MORE_BATCH));
        }
      },
      { root: rootEl, rootMargin: '260px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, filteredList.length]);

  const selectedIndex = useMemo(
    () => (selectedItemId ? filteredList.findIndex((i) => i.id === selectedItemId) : -1),
    [filteredList, selectedItemId]
  );

  const selectedItem = useMemo(
    () => (selectedItemId ? resolvedList.find((i) => i.id === selectedItemId) || null : null),
    [resolvedList, selectedItemId]
  );

  useEffect(() => {
    if (selectedItem) {
      setHoveredState(null);
    }
  }, [selectedItem]);

  useEffect(() => {
    if (!selectedItemId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedItemId(null);
      } else if (e.key === 'ArrowRight' && selectedIndex >= 0 && selectedIndex < filteredList.length - 1) {
        setSelectedItemId(filteredList[selectedIndex + 1].id);
      } else if (e.key === 'ArrowLeft' && selectedIndex > 0) {
        setSelectedItemId(filteredList[selectedIndex - 1].id);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [selectedItemId, selectedIndex, filteredList]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    tierFilter !== 'all' ||
    sortMode !== 'default';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    handleCategorySelect('all');
    setTierFilter('all');
    setSortMode('default');
  };

  const levelMeta = summary.levelInfo;
  const levelTierVisual = TIER_META_100[levelMeta.rankTier];
  const levelRankTitle = pick(levelMeta.titleVi, levelMeta.titleEn, levelMeta.titleZh);

  const previewLevels = useMemo(() => {
    const start = Math.max(1, levelMeta.level - 1);
    return Array.from({ length: 5 }, (_, idx) => {
      const lv = start + idx;
      return {
        level: lv,
        req: getXpRequiredForNextLevel(lv),
        isCurrent: lv === levelMeta.level,
      };
    });
  }, [levelMeta.level]);

  useLayoutEffect(() => {
    if (hoveredState && !selectedItem) {
      applyTooltipTransform(pointerPosRef.current.x, pointerPosRef.current.y);
    }
  }, [hoveredState, selectedItem, applyTooltipTransform]);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0c111c] relative">
      {/* Structured Non-Overlapping Header + Summary Strip + Filter Toolbar */}
      <div
        className={`${
          compact ? 'px-3 pt-2.5 pb-2.5' : 'px-4 sm:px-6 pt-3.5 pb-3'
        } border-b border-slate-800/80 bg-[#0e1422] space-y-2.5 shrink-0`}
      >
        {/* Row 1: Title + Quick Actions (clean clearance for modal Close button) */}
        {(!standalone || !compact) && (
          <div
            className={`flex items-center justify-between gap-3 ${
              !compact && !standalone ? 'pr-20 sm:pr-24' : ''
            }`}
          >
            <div className={`${standalone ? 'hidden sm:flex' : 'flex'} items-center gap-2 min-w-0`}>
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight whitespace-nowrap truncate">
                {ACHIEVEMENTS_APP_TITLE}
              </h2>
              <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap">
                · {pick('100 thành tựu', '100 achievements', '100 项成就')}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <button
                type="button"
                onClick={() => setShowLevelCurve((v) => !v)}
                className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  showLevelCurve
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-emerald-300 hover:border-slate-700'
                }`}
              >
                <Info className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Mốc XP', 'XP curve', '升级曲线')}</span>
              </button>

              {onOpenFullView && (
                <button
                  type="button"
                  onClick={onOpenFullView}
                  className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-emerald-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>{pick('Toàn màn hình', 'Full view', '全屏查看')}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Row 2: Steam-like Level & Overall Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 font-mono font-extrabold text-[11px] tabular-nums ${levelTierVisual.iconBgClass}`}
              >
                Lv{levelMeta.level}
              </div>
              <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
                <span className={`font-bold text-xs whitespace-nowrap ${levelTierVisual.textClass}`}>
                  {levelRankTitle}
                </span>
                <span className="font-mono text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
                  {formatMetricNumber(levelMeta.currentLevelXp)}/{formatMetricNumber(levelMeta.xpForNextLevel)} XP
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 text-[11px] sm:text-xs font-mono tabular-nums text-slate-300 shrink-0">
              <span>
                <span className="text-slate-400 font-sans">{pick('Đã mở:', 'Unlocked:', '已解锁：')} </span>
                <strong className="text-white">{summary.unlocked}/{ACHIEVEMENTS_TOTAL_COUNT}</strong>{' '}
                <span className="text-emerald-400 font-semibold">({summary.percent}%)</span>
              </span>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <span className="hidden xs:inline">
                <span className="text-slate-400 font-sans">{pick('Tổng XP:', 'Total XP:', '总经验：')} </span>
                <strong className="text-amber-300">
                  {formatMetricNumber(summary.earnedXp)}/{formatMetricNumber(summary.totalXp)}
                </strong>
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-950 border border-slate-800/80 overflow-hidden">
            <div
              className={`h-full w-full rounded-full achievement-progress-scale ${levelTierVisual.barClass}`}
              style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, levelMeta.percentToNext / 100))})` }}
            />
          </div>

          {showLevelCurve && (
            <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 animate-in fade-in duration-150">
              <span className="font-mono text-emerald-300 font-semibold tabular-nums">
                Lv.{levelMeta.level} → Lv.{levelMeta.level + 1}:{' '}
                {pick(
                  `Còn ${formatMetricNumber(levelMeta.xpRemaining)} XP`,
                  `${formatMetricNumber(levelMeta.xpRemaining)} XP left`,
                  `还需 ${formatMetricNumber(levelMeta.xpRemaining)} XP`
                )}
              </span>
              {previewLevels.map((step) => (
                <div
                  key={step.level}
                  className={`font-mono tabular-nums inline-flex items-center gap-1 ${
                    step.isCurrent ? 'text-emerald-300 font-bold' : 'text-slate-400'
                  }`}
                >
                  <span>Lv.{step.level}→{step.level + 1}:</span>
                  <span>{formatMetricNumber(step.req)} XP</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Row 3: Tier Strip (Desktop/Tablet) + Search / Status / Sort + Categories */}
        <div className="space-y-2 pt-0.5">
          <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setTierFilter('all')}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs transition-colors shrink-0 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                tierFilter === 'all'
                  ? 'bg-slate-800 border-emerald-500/50 text-white font-semibold'
                  : 'bg-[#090d16] border-slate-800/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span>{pick('Tất cả cấp', 'All Tiers', '全部等级')}</span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {summary.unlocked}/{ACHIEVEMENTS_TOTAL_COUNT}
              </span>
            </button>

            {TIER_ORDER_100.map((tierId) => {
              const meta = TIER_META_100[tierId];
              const counts = summary.tierCounts[tierId];
              const isSelected = tierFilter === tierId;
              const label = pick(meta.labelVi, meta.labelEn, meta.labelZh);

              return (
                <button
                  key={tierId}
                  type="button"
                  onClick={() => setTierFilter(isSelected ? 'all' : tierId)}
                  className={`flex-1 min-w-[96px] min-h-[32px] px-2.5 py-1 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 whitespace-nowrap ${
                    isSelected
                      ? `bg-slate-800/95 ${meta.borderClass}`
                      : 'bg-[#090d16] border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/70'
                  }`}
                >
                  <span className={`text-[11px] font-bold ${meta.textClass}`}>
                    {TIER_ROMAN[tierId]}. {label}
                  </span>
                  <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                    {counts.unlocked}/{counts.total}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pick(
                  'Tìm thành tựu...',
                  'Search achievements...',
                  '搜索成就...'
                )}
                className="w-full min-h-[36px] pl-8.5 pr-8 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500/60 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                  aria-label={pick('Xóa tìm kiếm', 'Clear search', '清除搜索')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              className={`sm:hidden min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                showMobileFilters || activeMobileFilterCount > 0
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45'
                  : 'bg-slate-950 text-slate-300 border-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{pick('Lọc', 'Filter', '筛选')}</span>
              {activeMobileFilterCount > 0 && (
                <span className="font-mono text-[11px] tabular-nums">({activeMobileFilterCount})</span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <div className="flex items-center p-0.5 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
                {(
                  [
                    { id: 'all', label: pick('Tất cả', 'All', '全部') },
                    { id: 'unlocked', label: pick('Đã mở', 'Unlocked', '已解锁') },
                    { id: 'locked', label: pick('Chưa mở', 'In Progress', '进行中') },
                  ] as { id: StatusFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === tab.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative flex items-center shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label={pick('Sắp xếp thành tựu', 'Sort achievements', '排序方式')}
                  className="min-h-[36px] pl-8 pr-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-emerald-500/60 cursor-pointer"
                >
                  <option value="default">{pick('Mặc định', 'Default order', '默认顺序')}</option>
                  <option value="progress">{pick('Gần hoàn thành', 'Closest to unlock', '最接近完成')}</option>
                  <option value="xp">{pick('XP cao nhất', 'Highest XP', '最高经验值')}</option>
                  <option value="recent">{pick('Mở gần đây', 'Recently unlocked', '最近解锁')}</option>
                </select>
              </div>
            </div>
          </div>

          {showMobileFilters && (
            <div className="sm:hidden p-2.5 rounded-xl bg-[#090d16] border border-slate-800 space-y-2">
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
                {(
                  [
                    { id: 'all', label: pick('Tất cả', 'All', '全部') },
                    { id: 'unlocked', label: pick('Đã mở', 'Unlocked', '已解锁') },
                    { id: 'locked', label: pick('Chưa mở', 'Locked', '未解锁') },
                  ] as { id: StatusFilter; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`min-h-[34px] px-2 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      statusFilter === tab.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value as 'all' | AchievementTier)}
                  className="min-h-[36px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-200 outline-none"
                >
                  <option value="all">{pick('Mọi cấp bậc', 'All tiers', '全部等级')}</option>
                  {TIER_ORDER_100.map((tierId) => {
                    const meta = TIER_META_100[tierId];
                    return (
                      <option key={tierId} value={tierId}>
                        {TIER_ROMAN[tierId]}. {pick(meta.labelVi, meta.labelEn, meta.labelZh)}
                      </option>
                    );
                  })}
                </select>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="min-h-[36px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 text-xs text-slate-200 outline-none"
                >
                  <option value="default">{pick('Mặc định', 'Default', '默认')}</option>
                  <option value="progress">{pick('Gần xong nhất', 'Progress', '进度')}</option>
                  <option value="xp">{pick('XP cao nhất', 'Top XP', '经验')}</option>
                  <option value="recent">{pick('Mở gần đây', 'Recent', '最近')}</option>
                </select>
              </div>
            </div>
          )}

          {/* Category Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => handleCategorySelect('all')}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                categoryFilter === 'all'
                  ? 'bg-slate-800 text-white border-slate-700 font-semibold'
                  : 'bg-[#090d16] border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {pick('Tất cả', 'All', '全部')} ({filteredList.length})
            </button>
            {CATEGORY_ORDER_100.map((catId) => {
              const cat = CATEGORY_META_100[catId];
              const counts = summary.categoryCounts[catId];
              const active = categoryFilter === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => handleCategorySelect(active ? 'all' : catId)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-slate-800 text-white border-slate-600 font-semibold'
                      : 'bg-[#090d16] border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span>{pick(cat.labelVi, cat.labelEn, cat.labelZh)}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums hidden sm:inline">
                    {counts.unlocked}/{counts.total}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Steam-Style Full-Width Vertical List */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          notifyScrolling(e.currentTarget);
          if (hoveredState) setHoveredState(null);
        }}
        className={`flex-1 min-h-0 overflow-y-auto smooth-scroll-pane ${
          compact ? 'p-3 pb-16' : 'p-4 sm:p-5'
        }`}
      >
        {filteredList.length === 0 ? (
          <div className="min-h-[240px] rounded-2xl border border-dashed border-slate-800 bg-[#090d16] flex flex-col items-center justify-center p-6 text-center gap-3">
            <Trophy className="w-8 h-8 text-slate-600" />
            <div className="space-y-1 max-w-sm">
              <p className="text-sm font-semibold text-white">
                {pick('Không tìm thấy thành tựu phù hợp', 'No matching achievements found', '未找到符合条件的成就')}
              </p>
              <p className="text-xs text-slate-400">
                {pick(
                  'Thử đổi từ khóa tìm kiếm hoặc xóa bộ lọc hạng, danh mục đang chọn.',
                  'Try adjusting your search query or clearing active tier and category filters.',
                  '尝试更换搜索关键词或清除当前的等级与分类筛选。'
                )}
              </p>
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{pick('Đặt lại bộ lọc', 'Reset filters', '重置筛选')}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div
              className="flex flex-col gap-2 w-full"
              onMouseLeave={() => setHoveredState(null)}
            >
              {displayedList.map((item) => (
                <SteamAchievementRow
                  key={item.id}
                  item={item}
                  compact={compact}
                  onSelect={(picked) => setSelectedItemId(picked.id)}
                  onHoverEnter={handleHoverEnter}
                  onHoverMove={handleHoverMove}
                  onHoverLeave={handleHoverLeave}
                />
              ))}
            </div>

            {visibleCount < filteredList.length && (
              <div ref={loadMoreSentinelRef} className="pt-4 pb-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => Math.min(filteredList.length, prev + LOAD_MORE_BATCH))}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  {pick(
                    `Hiển thị thêm (${filteredList.length - visibleCount} còn lại)`,
                    `Show more (${filteredList.length - visibleCount} remaining)`,
                    `显示更多（剩余 ${filteredList.length - visibleCount} 项）`
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Floating Cursor-Following Hover Detail Frame rendered in document.body portal (never clipped by modal overflow/transform) */}
      {hoveredState && !selectedItem && typeof document !== 'undefined' && createPortal((() => {
        const hItem = hoveredState.item;
        const hTier = TIER_META_100[hItem.tier];
        const hCat = CATEGORY_META_100[hItem.category];
        const tierLabel = pick(hTier.labelVi, hTier.labelEn, hTier.labelZh);
        const catLabel = pick(hCat.labelVi, hCat.labelEn, hCat.labelZh);
        const levelShare = Math.min(100, Math.round((hItem.xp / Math.max(1, levelMeta.xpForNextLevel)) * 100));

        return (
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              top: 0,
              left: 0,
              width: 'min(390px, calc(100vw - 20px))',
              transform: `translate3d(${Math.round(hoveredState.x + 14)}px, ${Math.round(hoveredState.y + 14)}px, 0)`,
            }}
            className={`fixed z-[99999] pointer-events-none will-change-transform rounded-2xl bg-[#0d1422] border ${
              hItem.isUnlocked ? hTier.borderClass : 'border-slate-700/95'
            } shadow-2xl shadow-black/90 p-3.5 space-y-2.5`}
          >
            {/* Unboxed Metadata Header */}
            <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
              <div className="flex items-center gap-1.5 min-w-0 truncate text-slate-400">
                <span className="font-mono font-semibold text-slate-500 tabular-nums">
                  #{String(hItem.order).padStart(3, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${hTier.textClass}`}>
                  {TIER_ROMAN[hItem.tier]}. {tierLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{catLabel}</span>
              </div>

              {hItem.isUnlocked ? (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{pick('Đã mở khóa', 'Unlocked', '已解锁')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                  <Lock className="w-3 h-3" />
                  <span>{pick('Chưa mở khóa', 'Locked', '未解锁')}</span>
                </span>
              )}
            </div>

            {/* Full Title & Description */}
            <div>
              <h4 className="text-sm font-bold text-white leading-snug">{hItem.title}</h4>
              <p className="text-xs text-slate-300 leading-relaxed mt-0.5">{hItem.description}</p>
            </div>

            {/* XP + Condition + Progress Details */}
            <div className="pt-2 border-t border-slate-800/90 space-y-2 text-[11.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{pick('Kinh nghiệm:', 'Experience:', '经验奖励：')}</span>
                <div className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-300 tabular-nums">
                  <Award className="w-3.5 h-3.5 shrink-0" />
                  <span>+{formatMetricNumber(hItem.xp)} XP</span>
                  <span className="text-slate-500 font-sans font-normal">
                    ({levelShare}% {pick(`mốc Lv.${levelMeta.level + 1}`, `of Lv.${levelMeta.level + 1}`, `Lv.${levelMeta.level + 1}`)})
                  </span>
                </div>
              </div>

              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-400 shrink-0">{pick('Điều kiện:', 'Requirement:', '达成条件：')}</span>
                <span className="text-slate-200 text-right leading-snug">{hItem.requirementHint}</span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">{pick('Tiến độ:', 'Progress:', '当前进度：')}</span>
                  <span className={`font-mono font-semibold tabular-nums ${hItem.isUnlocked ? 'text-emerald-300' : 'text-slate-200'}`}>
                    {formatMetricNumber(hItem.current)} / {formatMetricNumber(hItem.target)} {hItem.unit} ({hItem.percent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-950 border border-slate-800/80 overflow-hidden">
                  <div
                    className={`h-full w-full rounded-full ${hItem.isUnlocked ? 'bg-emerald-400' : hTier.barClass}`}
                    style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, hItem.percent / 100))})`, transformOrigin: 'left center' }}
                  />
                </div>
              </div>

              {hItem.isUnlocked && hItem.unlockedAt && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-300/90">
                  <span className="text-slate-400">{pick('Ngày đạt được:', 'Unlocked on:', '解锁时间：')}</span>
                  <span className="font-mono tabular-nums">{formatUnlockDate(hItem.unlockedAt, currentLang)}</span>
                </div>
              )}
            </div>

            <div className="text-[10.5px] text-slate-500 pt-0.5">
              {pick('Nhấn vào để xem hướng dẫn chi tiết', 'Click to view step-by-step guide', '点击查看详细攻略')}
            </div>
          </div>
        );
      })(), document.body)}

      {/* Achievement Detail Inspector Modal — Bottom-sheet on Mobile */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 md:backdrop-blur-sm"
          onClick={() => setSelectedItemId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className={`animate-achievement-modal-pop w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-[#101624] border-t sm:border ${
              selectedItem.isUnlocked ? TIER_META_100[selectedItem.tier].borderClass : 'border-slate-800'
            } shadow-2xl p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 max-h-[90dvh] overflow-y-auto`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 badge-sheen-frame ${
                    selectedItem.isUnlocked
                      ? TIER_META_100[selectedItem.tier].iconBgClass
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <AchievementMotifIcon motif={selectedItem.iconMotif} className="w-6 h-6 relative z-10" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>#{String(selectedItem.order).padStart(3, '0')}</span>
                    <span aria-hidden="true">·</span>
                    <span className={TIER_META_100[selectedItem.tier].textClass}>
                      {TIER_ROMAN[selectedItem.tier]}.{' '}
                      {pick(
                        TIER_META_100[selectedItem.tier].labelVi,
                        TIER_META_100[selectedItem.tier].labelEn,
                        TIER_META_100[selectedItem.tier].labelZh
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">
                      {pick(
                        CATEGORY_META_100[selectedItem.category].labelVi,
                        CATEGORY_META_100[selectedItem.category].labelEn,
                        CATEGORY_META_100[selectedItem.category].labelZh
                      )}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-white leading-snug mt-0.5">
                    {selectedItem.title}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label={pick('Đóng', 'Close', '关闭')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{selectedItem.description}</p>

            {/* Step-by-Step How To Complete */}
            <div className="rounded-xl bg-[#090d16] border border-slate-800/90 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>{pick('Cách hoàn thành', 'How to complete', '达成方法')}</span>
              </div>
              <ol className="space-y-1.5 text-xs text-slate-300 list-decimal list-inside">
                {getAchievementHowToSteps(selectedItem, currentLang).map((step, i) => (
                  <li key={i} className="leading-relaxed">
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">{selectedItem.requirementHint}</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {formatMetricNumber(selectedItem.current)} / {formatMetricNumber(selectedItem.target)}{' '}
                  {selectedItem.unit} ({selectedItem.percent}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                <div
                  className={`h-full w-full rounded-full achievement-progress-scale ${
                    selectedItem.isUnlocked ? 'bg-emerald-400' : TIER_META_100[selectedItem.tier].barClass
                  }`}
                  style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, selectedItem.percent / 100))})` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-amber-300 font-semibold">
                  <Award className="w-3.5 h-3.5" />
                  <span>+{formatMetricNumber(selectedItem.xp)} XP</span>
                  <span className="text-slate-500 font-sans font-normal">
                    ({Math.min(100, Math.round((selectedItem.xp / levelMeta.xpForNextLevel) * 100))}%{' '}
                    {pick(`mốc Lv.${levelMeta.level + 1}`, `of Lv.${levelMeta.level + 1}`, `Lv.${levelMeta.level + 1} 进度`)})
                  </span>
                </div>

                {selectedItem.isUnlocked ? (
                  <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {pick('Đã mở khóa', 'Unlocked', '已解锁')}
                      {selectedItem.unlockedAt ? ` · ${formatUnlockDate(selectedItem.unlockedAt, currentLang)}` : ''}
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-400 inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    <span>{pick('Chưa mở khóa', 'In progress', '未解锁')}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                disabled={selectedIndex <= 0}
                onClick={() => selectedIndex > 0 && setSelectedItemId(filteredList[selectedIndex - 1].id)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{pick('Trước', 'Previous', '上一个')}</span>
              </button>

              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {selectedIndex >= 0 ? `${selectedIndex + 1} / ${filteredList.length}` : ''}
              </span>

              <button
                type="button"
                disabled={selectedIndex < 0 || selectedIndex >= filteredList.length - 1}
                onClick={() =>
                  selectedIndex >= 0 &&
                  selectedIndex < filteredList.length - 1 &&
                  setSelectedItemId(filteredList[selectedIndex + 1].id)
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{pick('Tiếp', 'Next', '下一个')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
