import { LanguageCode, getLocaleTag } from '../context/LanguageContext';

const scrollTimers = new WeakMap<HTMLElement, number>();
const scrollingElements = new WeakSet<HTMLElement>();
let bodyScrollTimer: number | null = null;
let isBodyScrolling = false;

/**
 * Zero-React-state scroll-activity toggle.
 * Adds `.is-scrolling` to the scrollable element and `document.body` while scrolling,
 * suppressing expensive hover hit-testing, CSS transitions, and background canvas/aurora repaints.
 */
export function notifyScrolling(el: HTMLElement | null, idleDelayMs = 130): void {
  if (typeof document === 'undefined') return;

  if (!isBodyScrolling) {
    isBodyScrolling = true;
    document.body.classList.add('is-scrolling');
  }
  if (bodyScrollTimer !== null) {
    window.clearTimeout(bodyScrollTimer);
  }
  bodyScrollTimer = window.setTimeout(() => {
    bodyScrollTimer = null;
    isBodyScrolling = false;
    document.body.classList.remove('is-scrolling');
  }, idleDelayMs);

  if (!el) return;
  if (!scrollingElements.has(el)) {
    scrollingElements.add(el);
    el.classList.add('is-scrolling');
  }
  const existingTimer = scrollTimers.get(el);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }
  const nextTimer = window.setTimeout(() => {
    scrollTimers.delete(el);
    scrollingElements.delete(el);
    el.classList.remove('is-scrolling');
  }, idleDelayMs);
  scrollTimers.set(el, nextTimer);
}

const formattedTimeCache = new Map<string, string>();

/**
 * Bounded LRU cache for HH:MM message timestamp formatting so scrolling/re-rendering
 * avoids repeated `Intl.DateTimeFormat` allocations.
 */
export function formatCachedMessageTime(
  timeInput: number | string | undefined | null,
  lang: LanguageCode
): string {
  if (!timeInput) return '';
  const ms = typeof timeInput === 'number' ? timeInput : new Date(timeInput).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return '';

  const minuteBucket = Math.floor(ms / 60000);
  const key = `${lang}:${minuteBucket}`;
  let formatted = formattedTimeCache.get(key);
  if (formatted === undefined) {
    formatted = new Date(ms).toLocaleTimeString(getLocaleTag(lang), {
      hour: '2-digit',
      minute: '2-digit',
    });
    if (formattedTimeCache.size > 600) {
      const oldestKey = formattedTimeCache.keys().next().value;
      if (oldestKey) formattedTimeCache.delete(oldestKey);
    }
    formattedTimeCache.set(key, formatted);
  }
  return formatted;
}
