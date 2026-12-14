import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { X, Calendar as CalendarIcon, Check } from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';

interface CompactWheelDatePickerProps {
  value: string; // YYYY-MM-DD
  onSave: (dateStr: string) => void;
  onClose: () => void;
}

const ITEM_HEIGHT = 38;
const VISIBLE_COUNT = 5;

interface WheelColumnProps {
  items: number[];
  selectedValue: number;
  onSelect: (val: number) => void;
  formatLabel: (val: number) => string;
  withSideBorders?: boolean;
  ariaLabel: string;
}

const WheelColumn: React.FC<WheelColumnProps> = React.memo(({
  items,
  selectedValue,
  onSelect,
  formatLabel,
  withSideBorders = false,
  ariaLabel,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const selectedValueRef = useRef(selectedValue);
  selectedValueRef.current = selectedValue;

  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const animRafRef = useRef<number | null>(null);
  const scrollSyncRafRef = useRef<number | null>(null);
  const snapIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isProgrammaticAnimRef = useRef(false);
  const targetIdxRef = useRef(Math.max(0, items.indexOf(selectedValue)));
  const wheelAccumRef = useRef(0);
  const lastWheelAtRef = useRef(0);
  const wheelResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mouse drag-to-scroll state
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startScrollTop: number;
    moved: boolean;
  }>({ active: false, pointerId: null, startY: 0, startScrollTop: 0, moved: false });

  const stopAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
    isProgrammaticAnimRef.current = false;
  }, []);

  const animateToIndex = useCallback((idx: number, instant = false) => {
    const el = listRef.current;
    if (!el) return;
    const clampedIdx = Math.max(0, Math.min(idx, itemsRef.current.length - 1));
    targetIdxRef.current = clampedIdx;
    const targetTop = clampedIdx * ITEM_HEIGHT;

    stopAnimation();

    if (instant || Math.abs(el.scrollTop - targetTop) < 1) {
      el.scrollTop = targetTop;
      return;
    }

    isProgrammaticAnimRef.current = true;
    const step = () => {
      const node = listRef.current;
      if (!node) {
        isProgrammaticAnimRef.current = false;
        animRafRef.current = null;
        return;
      }
      const diff = targetTop - node.scrollTop;
      if (Math.abs(diff) <= 0.75) {
        node.scrollTop = targetTop;
        isProgrammaticAnimRef.current = false;
        animRafRef.current = null;
        return;
      }
      node.scrollTop += diff * 0.34;
      animRafRef.current = requestAnimationFrame(step);
    };
    animRafRef.current = requestAnimationFrame(step);
  }, [stopAnimation]);

  // Initial mount position
  useEffect(() => {
    const idx = Math.max(0, itemsRef.current.indexOf(selectedValueRef.current));
    animateToIndex(idx, true);
    return () => {
      stopAnimation();
      if (scrollSyncRafRef.current !== null) cancelAnimationFrame(scrollSyncRafRef.current);
      if (snapIdleTimerRef.current) clearTimeout(snapIdleTimerRef.current);
      if (wheelResetTimerRef.current) clearTimeout(wheelResetTimerRef.current);
    };
  }, [animateToIndex, stopAnimation]);

  // Keep column synced if selectedValue changes externally (e.g., maxDays clamp)
  useEffect(() => {
    if (isProgrammaticAnimRef.current || dragStateRef.current.active) return;
    const el = listRef.current;
    if (!el) return;
    const idx = items.indexOf(selectedValue);
    if (idx === -1) return;
    const currentIdx = Math.round(el.scrollTop / ITEM_HEIGHT);
    if (currentIdx !== idx) {
      animateToIndex(idx, false);
    }
  }, [selectedValue, items, animateToIndex]);

  // Non-passive wheel listener: zero dropped ticks, responsive for both mouse wheel & trackpad
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const list = itemsRef.current;
      if (list.length === 0) return;

      let deltaPx = e.deltaY;
      if (e.deltaMode === 1) deltaPx *= 40;
      else if (e.deltaMode === 2) deltaPx *= ITEM_HEIGHT * VISIBLE_COUNT;
      if (Math.abs(deltaPx) < 1) return;

      if (!isProgrammaticAnimRef.current) {
        targetIdxRef.current = Math.max(0, Math.min(Math.round(el.scrollTop / ITEM_HEIGHT), list.length - 1));
      }

      const now = performance.now();
      const isDiscreteMouseNotch = Math.abs(deltaPx) >= 48;

      if (isDiscreteMouseNotch) {
        // Discrete mouse wheel notch: strictly 1 value (+1 or -1) per click, short 45ms guard for OS duplicate bursts
        if (now - lastWheelAtRef.current < 45) return;
        lastWheelAtRef.current = now;
        wheelAccumRef.current = 0;

        const step = deltaPx > 0 ? 1 : -1;
        const nextIdx = Math.max(0, Math.min(targetIdxRef.current + step, list.length - 1));
        if (nextIdx !== targetIdxRef.current) {
          const nextVal = list[nextIdx];
          if (nextVal !== undefined && nextVal !== selectedValueRef.current) {
            selectedValueRef.current = nextVal;
            onSelectRef.current(nextVal);
          }
          animateToIndex(nextIdx, false);
        }
        return;
      }

      // Precision trackpad: accumulate smooth sub-pixel deltas and step strictly by +1 / -1
      wheelAccumRef.current += deltaPx;
      if (wheelResetTimerRef.current) clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = setTimeout(() => {
        wheelAccumRef.current = 0;
      }, 120);
      if (Math.abs(wheelAccumRef.current) >= 38) {
        const step = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        const nextIdx = Math.max(0, Math.min(targetIdxRef.current + step, list.length - 1));
        if (nextIdx !== targetIdxRef.current) {
          const nextVal = list[nextIdx];
          if (nextVal !== undefined && nextVal !== selectedValueRef.current) {
            selectedValueRef.current = nextVal;
            onSelectRef.current(nextVal);
          }
          animateToIndex(nextIdx, false);
        }
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [animateToIndex]);

  const handleScroll = useCallback(() => {
    if (isProgrammaticAnimRef.current) return;

    if (scrollSyncRafRef.current === null) {
      scrollSyncRafRef.current = requestAnimationFrame(() => {
        scrollSyncRafRef.current = null;
        const el = listRef.current;
        if (!el || isProgrammaticAnimRef.current) return;

        const list = itemsRef.current;
        const idx = Math.max(0, Math.min(Math.round(el.scrollTop / ITEM_HEIGHT), list.length - 1));
        targetIdxRef.current = idx;
        const val = list[idx];
        if (val !== undefined && val !== selectedValueRef.current) {
          selectedValueRef.current = val;
          onSelectRef.current(val);
        }
      });
    }

    if (snapIdleTimerRef.current) clearTimeout(snapIdleTimerRef.current);
    if (!dragStateRef.current.active) {
      snapIdleTimerRef.current = setTimeout(() => {
        const el = listRef.current;
        if (!el || isProgrammaticAnimRef.current || dragStateRef.current.active) return;
        const list = itemsRef.current;
        const idx = Math.max(0, Math.min(Math.round(el.scrollTop / ITEM_HEIGHT), list.length - 1));
        animateToIndex(idx, false);
      }, 105);
    }
  }, [animateToIndex]);

  // Smooth mouse drag support on desktop (touch uses native 120Hz inertial scroll)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = listRef.current;
    if (!el) return;
    stopAnimation();
    if (snapIdleTimerRef.current) clearTimeout(snapIdleTimerRef.current);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startScrollTop: el.scrollTop,
      moved: false,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const el = listRef.current;
    if (!el) return;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dy) > 4) {
      drag.moved = true;
    }
    if (drag.moved) {
      el.scrollTop = drag.startScrollTop - dy;
    }
  };

  const endMouseDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const wasMoved = drag.moved;
    drag.active = false;
    const el = listRef.current;
    if (el && drag.pointerId !== null) {
      try {
        el.releasePointerCapture(drag.pointerId);
      } catch {}
    }
    drag.pointerId = null;
    if (wasMoved && el) {
      const list = itemsRef.current;
      const idx = Math.max(0, Math.min(Math.round(el.scrollTop / ITEM_HEIGHT), list.length - 1));
      const val = list[idx];
      if (val !== undefined && val !== selectedValueRef.current) {
        selectedValueRef.current = val;
        onSelectRef.current(val);
      }
      animateToIndex(idx, false);
    }
  };

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={ariaLabel}
      tabIndex={0}
      onScroll={handleScroll}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endMouseDrag}
      onPointerCancel={endMouseDrag}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const step = e.key === 'ArrowDown' ? 1 : -1;
          const idx = Math.max(0, items.indexOf(selectedValueRef.current));
          const nextIdx = Math.max(0, Math.min(idx + step, items.length - 1));
          const val = items[nextIdx];
          if (val !== undefined) {
            selectedValueRef.current = val;
            onSelectRef.current(val);
            animateToIndex(nextIdx, false);
          }
        }
      }}
      style={{ contain: 'layout style paint', willChange: 'scroll-position' }}
      className={`h-full overflow-y-auto scrollbar-none text-center relative z-20 touch-pan-y overscroll-contain focus:outline-hidden cursor-grab active:cursor-grabbing ${
        withSideBorders ? 'border-x border-slate-800/70' : ''
      }`}
    >
      <div style={{ height: `${ITEM_HEIGHT * 2}px` }} />
      {items.map((itemVal, idx) => {
        const isSelected = itemVal === selectedValue;
        return (
          <div
            key={itemVal}
            role="option"
            aria-selected={isSelected}
            onClick={() => {
              if (dragStateRef.current.moved) return;
              if (itemVal !== selectedValueRef.current) {
                selectedValueRef.current = itemVal;
                onSelectRef.current(itemVal);
              }
              animateToIndex(idx, false);
            }}
            style={{ height: `${ITEM_HEIGHT}px` }}
            className={`flex items-center justify-center cursor-pointer font-mono tabular-nums transition-colors duration-100 ${
              isSelected
                ? 'text-white font-bold text-base'
                : 'text-slate-500 hover:text-slate-300 font-medium text-sm'
            }`}
          >
            {formatLabel(itemVal)}
          </div>
        );
      })}
      <div style={{ height: `${ITEM_HEIGHT * 2}px` }} />
    </div>
  );
});

WheelColumn.displayName = 'WheelColumn';

export const CompactWheelDatePicker: React.FC<CompactWheelDatePickerProps> = ({
  value,
  onSave,
  onClose,
}) => {
  const { currentLang } = useLanguage();
  const pick = useCallback(
    (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh),
    [currentLang]
  );
  const currentYear = useMemo(() => new Date().getFullYear(), []);

  const parsed = useMemo(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split('-').map(Number);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return { year: y, month: m, day: d };
      }
    }
    return { year: currentYear - 18, month: 1, day: 1 };
  }, [value, currentYear]);

  const [selectedDay, setSelectedDay] = useState<number>(parsed.day || 1);
  const [selectedMonth, setSelectedMonth] = useState<number>(parsed.month || 1);
  const [selectedYear, setSelectedYear] = useState<number>(parsed.year || currentYear - 18);

  const containerRef = useRef<HTMLDivElement>(null);

  const maxDays = useMemo(() => {
    return new Date(selectedYear, selectedMonth, 0).getDate();
  }, [selectedYear, selectedMonth]);

  useEffect(() => {
    if (selectedDay > maxDays) {
      setSelectedDay(maxDays);
    }
  }, [maxDays, selectedDay]);

  const days = useMemo(() => Array.from({ length: maxDays }, (_, i) => i + 1), [maxDays]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), []);
  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = currentYear; y >= 1920; y--) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  const formatDay = useCallback((d: number) => String(d).padStart(2, '0'), []);
  const formatMonth = useCallback(
    (m: number) => pick('Tháng {m}', 'Month {m}', '{m}月').replace('{m}', String(m)),
    [pick]
  );
  const formatYear = useCallback((y: number) => String(y), []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const calculatedAge = useMemo(() => {
    const age = currentYear - selectedYear;
    return age >= 0 ? pick('{n} tuổi', '{n} yrs', '{n} 岁').replace('{n}', String(age)) : '';
  }, [selectedYear, currentYear, pick]);

  const handleApply = () => {
    const formattedMonth = String(selectedMonth).padStart(2, '0');
    const formattedDay = String(selectedDay).padStart(2, '0');
    onSave(`${selectedYear}-${formattedMonth}-${formattedDay}`);
    onClose();
  };

  const handleClear = () => {
    onSave('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-4"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        className="relative w-full max-w-[340px] sm:max-w-[360px] bg-[#0b1322] border border-emerald-500/45 rounded-2xl shadow-2xl shadow-black/80 p-3.5 space-y-3 text-slate-100 select-none ring-1 ring-emerald-500/15"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
              <CalendarIcon className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <span>{pick('Cuộn chọn ngày sinh', 'Scroll to pick date', '滑动选择日期')}</span>
                {calculatedAge && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-mono font-semibold tabular-nums">
                    {calculatedAge}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400">
                {pick('Lăn chuột, kéo hoặc vuốt để cuộn', 'Scroll, drag or swipe to pick', '滚轮、拖拽或滑动选择')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title={pick('Đóng bảng', 'Close', '关闭')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Date Preview Display */}
        <div className="py-1.5 px-3 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between">
          <span className="text-[11px] text-slate-400 font-medium">
            {pick('Ngày đang chọn:', 'Selected date:', '已选日期：')}
          </span>
          <span className="text-sm font-bold font-mono tabular-nums text-emerald-400 tracking-wider">
            {String(selectedDay).padStart(2, '0')} / {String(selectedMonth).padStart(2, '0')} / {selectedYear}
          </span>
        </div>

        {/* 3 Drum Columns: Ngày • Tháng • Năm */}
        <div className="relative bg-slate-950 rounded-xl border border-slate-800/90 p-1.5 overflow-hidden">
          <div className="grid grid-cols-3 text-center pb-1 border-b border-slate-800/70 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <span>{pick('Ngày', 'Day', '日')}</span>
            <span>{pick('Tháng', 'Month', '月')}</span>
            <span>{pick('Năm', 'Year', '年')}</span>
          </div>

          <div
            className="relative grid grid-cols-3"
            style={{ height: `${ITEM_HEIGHT * VISIBLE_COUNT}px` }}
          >
            {/* Active Highlight Band in the Middle */}
            <div
              className="absolute left-0 right-0 pointer-events-none z-10 rounded-lg bg-emerald-500/15 border-y border-emerald-500/55"
              style={{
                top: `${ITEM_HEIGHT * 2}px`,
                height: `${ITEM_HEIGHT}px`,
              }}
            />

            {/* Static edge fade masks */}
            <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-slate-950 via-slate-950/75 to-transparent pointer-events-none z-10" />
            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950 via-slate-950/75 to-transparent pointer-events-none z-10" />

            <WheelColumn
              items={days}
              selectedValue={selectedDay}
              onSelect={setSelectedDay}
              formatLabel={formatDay}
              ariaLabel={pick('Ngày', 'Day', '日')}
            />
            <WheelColumn
              items={months}
              selectedValue={selectedMonth}
              onSelect={setSelectedMonth}
              formatLabel={formatMonth}
              withSideBorders
              ariaLabel={pick('Tháng', 'Month', '月')}
            />
            <WheelColumn
              items={years}
              selectedValue={selectedYear}
              onSelect={setSelectedYear}
              formatLabel={formatYear}
              ariaLabel={pick('Năm', 'Year', '年')}
            />
          </div>
        </div>

        {/* Action Footer Buttons */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={handleClear}
            className="px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 text-xs font-medium transition-colors cursor-pointer"
          >
            {pick('Xóa', 'Clear', '清除')}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
            >
              {pick('Hủy', 'Cancel', '取消')}
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-950/40 transition-colors cursor-pointer active:scale-95"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>{pick('Xong', 'Done', '完成')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
