import { LanguageCode, WORLD_LANGUAGES, normalizeLanguageCode } from '../context/LanguageContext';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  ANNOUNCEMENT_ROOM_TITLES,
  ANNOUNCEMENT_ROOM_DESCS,
  ANNOUNCEMENT_UPDATE_LABELS,
  getAnnouncementRoomTitle as getRawAnnouncementRoomTitle,
  getAnnouncementRoomDesc as getRawAnnouncementRoomDesc,
  getUpdateLevelLabel as getRawUpdateLevelLabel,
} from './announcementLocales';

export {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  ANNOUNCEMENT_ROOM_TITLES,
  ANNOUNCEMENT_ROOM_DESCS,
  ANNOUNCEMENT_UPDATE_LABELS,
};

export function getAnnouncementRoomTitle(lang: LanguageCode | string): string {
  return getRawAnnouncementRoomTitle(normalizeLanguageCode(lang));
}

export function getAnnouncementRoomDesc(lang: LanguageCode | string): string {
  return getRawAnnouncementRoomDesc(normalizeLanguageCode(lang));
}

export function getUpdateLevelLabel(level: 'major' | 'minor' | 'info' | undefined, lang: LanguageCode | string): string {
  return getRawUpdateLevelLabel(level, normalizeLanguageCode(lang));
}

export const ALL_ANNOUNCEMENT_LANG_CODES: LanguageCode[] = WORLD_LANGUAGES.map((l) => l.code);

const CLIENT_STORAGE_KEY = 'clsend_ann_tr_cache_v1';
const memoryCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

function makeCacheKey(text: string, lang: LanguageCode): string {
  return `${lang}::${text}`;
}

function hydrateLocalStorageCache(): Record<string, string> {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CLIENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getCachedAnnouncementTranslation(text: string, lang: LanguageCode | string): string | null {
  const clean = (text || '').trim();
  if (!clean) return null;
  const normalized = normalizeLanguageCode(lang);
  const key = makeCacheKey(clean, normalized);
  const mem = memoryCache.get(key);
  if (mem) return mem;

  const store = hydrateLocalStorageCache();
  if (typeof store[key] === 'string' && store[key].trim()) {
    memoryCache.set(key, store[key]);
    return store[key];
  }
  return null;
}

export function saveCachedAnnouncementTranslation(text: string, lang: LanguageCode | string, translated: string): void {
  const clean = (text || '').trim();
  const cleanTr = (translated || '').trim();
  if (!clean || !cleanTr) return;
  const normalized = normalizeLanguageCode(lang);
  const key = makeCacheKey(clean, normalized);
  memoryCache.set(key, cleanTr);

  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    const store = hydrateLocalStorageCache();
    store[key] = cleanTr;
    const keys = Object.keys(store);
    if (keys.length > 350) {
      for (let i = 0; i < keys.length - 350; i++) {
        delete store[keys[i]];
      }
    }
    localStorage.setItem(CLIENT_STORAGE_KEY, JSON.stringify(store));
  } catch {}
}

function toGtxLang(lang: LanguageCode): string {
  if (lang === 'fil') return 'tl';
  if (lang === 'he') return 'iw';
  return lang;
}

async function translateSingleViaPublicFallback(text: string, lang: LanguageCode): Promise<string | null> {
  try {
    const tl = encodeURIComponent(toGtxLang(lang));
    const q = encodeURIComponent(text);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
    try {
      const res = await fetch(
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${tl}&dt=t&q=${q}`,
        controller ? { signal: controller.signal } : undefined
      );
      if (!res.ok) return null;
      const data = await res.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
      const translated = data[0]
        .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
        .trim();
      return translated || null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function requestAnnouncementTranslations(
  text: string,
  targetLangs: LanguageCode[]
): Promise<Record<string, string>> {
  const clean = (text || '').trim();
  if (!clean || !targetLangs.length) return {};

  const out: Record<string, string> = {};
  const missing: LanguageCode[] = [];

  for (const lang of targetLangs) {
    const norm = normalizeLanguageCode(lang);
    const cached = getCachedAnnouncementTranslation(clean, norm);
    if (cached) {
      out[norm] = cached;
    } else if (!missing.includes(norm)) {
      missing.push(norm);
    }
  }

  if (missing.length === 0) return out;

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutMs = missing.length <= 4 ? 1800 : 12000;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch('/api/announcements/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          targetLangs: missing,
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (res.ok) {
        const data = await res.json();
        const trMap = data?.translations || {};
        for (const [k, v] of Object.entries(trMap)) {
          if (typeof v === 'string' && v.trim()) {
            const norm = normalizeLanguageCode(k);
            out[norm] = v.trim();
            saveCachedAnnouncementTranslation(clean, norm, v.trim());
          }
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    // Graceful fast fallback below
  }

  // Instant direct fallback for any missing on-demand languages
  const remaining = missing.filter((lang) => !out[lang]);
  if (remaining.length > 0 && remaining.length <= 4) {
    await Promise.all(
      remaining.map(async (lang) => {
        const tr = await translateSingleViaPublicFallback(clean, lang);
        if (tr) {
          out[lang] = tr;
          saveCachedAnnouncementTranslation(clean, lang, tr);
        }
      })
    );
  }

  return out;
}

// Micro-batch queue so switching language translates all visible DEV / announcement messages in a single fast request
type BatchJob = {
  text: string;
  lang: LanguageCode;
  resolve: (val: string | null) => void;
};

let pendingBatchJobs: BatchJob[] = [];
let pendingBatchTimer: ReturnType<typeof setTimeout> | null = null;

async function flushTranslationBatch(): Promise<void> {
  const jobs = pendingBatchJobs;
  pendingBatchJobs = [];
  pendingBatchTimer = null;
  if (jobs.length === 0) return;

  // Deduplicate identical (text, lang) pairs inside the batch
  const grouped = new Map<string, { text: string; lang: LanguageCode; resolvers: Array<(v: string | null) => void> }>();
  for (const job of jobs) {
    const key = makeCacheKey(job.text, job.lang);
    const existing = grouped.get(key);
    if (existing) {
      existing.resolvers.push(job.resolve);
    } else {
      grouped.set(key, { text: job.text, lang: job.lang, resolvers: [job.resolve] });
    }
  }

  const entries = Array.from(grouped.values());
  if (entries.length === 1) {
    const only = entries[0];
    const res = await requestAnnouncementTranslations(only.text, [only.lang]);
    const tr = res[only.lang] || null;
    for (const r of only.resolvers) r(tr);
    return;
  }

  const resolvedValues = new Array<string | null>(entries.length).fill(null);

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2200) : null;
    try {
      const res = await fetch('/api/announcements/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: entries.map((e) => ({ text: e.text, targetLangs: [e.lang] })),
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (res.ok) {
        const data = await res.json();
        const results = Array.isArray(data?.results) ? data.results : [];
        for (let i = 0; i < entries.length; i++) {
          const itemMap = results[i] || {};
          const val = itemMap[entries[i].lang];
          if (typeof val === 'string' && val.trim()) {
            const cleanVal = val.trim();
            resolvedValues[i] = cleanVal;
            saveCachedAnnouncementTranslation(entries[i].text, entries[i].lang, cleanVal);
          }
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    // Fallback below for any unresolved entries
  }

  // Parallel GTX fallback for any missing entries
  const missingIndices: number[] = [];
  for (let i = 0; i < entries.length; i++) {
    if (!resolvedValues[i]) missingIndices.push(i);
  }
  if (missingIndices.length > 0) {
    await Promise.all(
      missingIndices.map(async (idx) => {
        const tr = await translateSingleViaPublicFallback(entries[idx].text, entries[idx].lang);
        if (tr) {
          resolvedValues[idx] = tr;
          saveCachedAnnouncementTranslation(entries[idx].text, entries[idx].lang, tr);
        }
      })
    );
  }

  for (let i = 0; i < entries.length; i++) {
    const val = resolvedValues[i];
    for (const r of entries[i].resolvers) r(val);
  }
}

export async function requestSingleAnnouncementTranslation(
  text: string,
  targetLang: LanguageCode | string
): Promise<string | null> {
  const clean = (text || '').trim();
  if (!clean) return null;
  const norm = normalizeLanguageCode(targetLang);

  const cached = getCachedAnnouncementTranslation(clean, norm);
  if (cached) return cached;

  const key = makeCacheKey(clean, norm);
  const existing = inFlightRequests.get(key);
  if (existing) return existing;

  const promise = new Promise<string | null>((resolve) => {
    pendingBatchJobs.push({ text: clean, lang: norm, resolve });
    if (pendingBatchTimer === null) {
      pendingBatchTimer = setTimeout(() => {
        void flushTranslationBatch();
      }, 12);
    }
  }).finally(() => {
    inFlightRequests.delete(key);
  });

  inFlightRequests.set(key, promise);
  return promise;
}

export async function translateAnnouncementAllLanguages(text: string): Promise<Record<string, string>> {
  return requestAnnouncementTranslations(text, ALL_ANNOUNCEMENT_LANG_CODES);
}
