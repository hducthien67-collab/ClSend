import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { VI_DICT, EN_DICT, ZH_CN_DICT } from './translations/viEnZh';
import { getAnnouncementRoomTitle, getAnnouncementRoomDesc } from '../utils/announcementLocales';
import {
  FontStyleId,
  FONT_STYLE_STORAGE_KEY,
  applyLanguageFont,
  ensureLanguageFontLoaded,
  getSavedFontStyle,
  normalizeFontStyle,
} from '../utils/languageFonts';
import { getAiWidgetStrings } from '../utils/aiWidgetLocales';

export type { FontStyleId };

export type LanguageCode =
  | 'vi'
  | 'en'
  | 'zh-CN'
  | 'zh-TW'
  | 'ja'
  | 'ko'
  | 'fr'
  | 'de'
  | 'es'
  | 'pt'
  | 'ru'
  | 'ar'
  | 'hi'
  | 'id'
  | 'th'
  | 'it'
  | 'nl'
  | 'tr'
  | 'pl'
  | 'uk'
  | 'fa'
  | 'he'
  | 'ur'
  | 'bn'
  | 'ms'
  | 'fil'
  | 'sw'
  | 'el'
  | 'cs'
  | 'sv'
  | 'da'
  | 'no'
  | 'fi';

export interface LanguageInfo {
  code: LanguageCode;
  name: string;
  flag: string;
  label: string;
}

export const WORLD_LANGUAGES: LanguageInfo[] = [
  { code: 'vi', name: 'Tiếng Việt', flag: '🇻🇳', label: 'Việt Nam' },
  { code: 'en', name: 'English', flag: '🇺🇸', label: 'English' },
  { code: 'zh-CN', name: '中文 (简体)', flag: '🇨🇳', label: '简体中文' },
  { code: 'zh-TW', name: '中文 (繁體)', flag: '🇹🇼', label: '繁體中文' },
  { code: 'ja', name: '日本語', flag: '🇯🇵', label: '日本' },
  { code: 'ko', name: '한국어', flag: '🇰🇷', label: '한국' },
  { code: 'fr', name: 'Français', flag: '🇫🇷', label: 'France' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪', label: 'Deutschland' },
  { code: 'es', name: 'Español', flag: '🇪🇸', label: 'España' },
  { code: 'pt', name: 'Português', flag: '🇧🇷', label: 'Brasil' },
  { code: 'ru', name: 'Русский', flag: '🇷🇺', label: 'Россия' },
  { code: 'ar', name: 'العربية', flag: '🇸🇦', label: 'العربية' },
  { code: 'hi', name: 'हिन्दी', flag: '🇮🇳', label: 'भारत' },
  { code: 'id', name: 'Bahasa Indonesia', flag: '🇮🇩', label: 'Indonesia' },
  { code: 'th', name: 'ไทย', flag: '🇹🇭', label: 'ประเทศไทย' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹', label: 'Italia' },
  { code: 'nl', name: 'Nederlands', flag: '🇳🇱', label: 'Nederland' },
  { code: 'tr', name: 'Türkçe', flag: '🇹🇷', label: 'Türkiye' },
  { code: 'pl', name: 'Polski', flag: '🇵🇱', label: 'Polska' },
  { code: 'uk', name: 'Українська', flag: '🇺🇦', label: 'Україна' },
  { code: 'fa', name: 'فارسی', flag: '🇮🇷', label: 'ایران' },
  { code: 'he', name: 'עברית', flag: '🇮🇱', label: 'ישראל' },
  { code: 'ur', name: 'اردو', flag: '🇵🇰', label: 'پاکستان' },
  { code: 'bn', name: 'বাংলা', flag: '🇧🇩', label: 'বাংলাদেশ' },
  { code: 'ms', name: 'Bahasa Melayu', flag: '🇲🇾', label: 'Malaysia' },
  { code: 'fil', name: 'Filipino', flag: '🇵🇭', label: 'Pilipinas' },
  { code: 'sw', name: 'Kiswahili', flag: '🇰🇪', label: 'Kenya' },
  { code: 'el', name: 'Ελληνικά', flag: '🇬🇷', label: 'Ελλάδα' },
  { code: 'cs', name: 'Čeština', flag: '🇨🇿', label: 'Česko' },
  { code: 'sv', name: 'Svenska', flag: '🇸🇪', label: 'Sverige' },
  { code: 'da', name: 'Dansk', flag: '🇩🇰', label: 'Danmark' },
  { code: 'no', name: 'Norsk', flag: '🇳🇴', label: 'Norge' },
  { code: 'fi', name: 'Suomi', flag: '🇫🇮', label: 'Suomi' },
];

const SUPPORTED_SET = new Set<LanguageCode>(WORLD_LANGUAGES.map((l) => l.code));
const RTL_LANGUAGES = new Set<LanguageCode>(['ar', 'fa', 'he', 'ur']);

export function normalizeLanguageCode(raw?: string | null): LanguageCode {
  if (!raw) return 'vi';
  const trimmed = raw.trim();
  if (SUPPORTED_SET.has(trimmed as LanguageCode)) {
    return trimmed as LanguageCode;
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'zh' || lower === 'zh_cn' || lower === 'zh-cn' || lower === 'zh-hans' || lower === 'zh-sg') return 'zh-CN';
  if (lower === 'zh_tw' || lower === 'zh-tw' || lower === 'zh-hant' || lower === 'zh-hk' || lower === 'zh-mo') return 'zh-TW';
  if (lower === 'tl' || lower === 'tl-ph' || lower === 'fil-ph') return 'fil';
  if (lower === 'nb' || lower === 'nn' || lower === 'nb-no' || lower === 'nn-no') return 'no';
  if (lower === 'iw') return 'he';
  if (lower === 'in') return 'id';
  const prefix = lower.split(/[-_]/)[0];
  if (prefix === 'tl') return 'fil';
  if (prefix === 'nb' || prefix === 'nn') return 'no';
  if (prefix === 'iw') return 'he';
  if (prefix === 'in') return 'id';
  if (SUPPORTED_SET.has(prefix as LanguageCode)) {
    return prefix as LanguageCode;
  }
  return 'vi';
}

export function getActiveLanguage(): LanguageCode {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('app_language');
      if (saved) return normalizeLanguageCode(saved);
    }
    if (typeof document !== 'undefined' && document.documentElement?.lang) {
      return normalizeLanguageCode(document.documentElement.lang);
    }
  } catch {}
  return 'vi';
}

export function getLocaleTag(lang: LanguageCode | string): string {
  const normalized = normalizeLanguageCode(lang);
  switch (normalized) {
    case 'vi': return 'vi-VN';
    case 'en': return 'en-US';
    case 'zh-CN': return 'zh-CN';
    case 'zh-TW': return 'zh-TW';
    case 'ja': return 'ja-JP';
    case 'ko': return 'ko-KR';
    case 'fr': return 'fr-FR';
    case 'de': return 'de-DE';
    case 'es': return 'es-ES';
    case 'pt': return 'pt-BR';
    case 'ru': return 'ru-RU';
    case 'ar': return 'ar-SA';
    case 'hi': return 'hi-IN';
    case 'id': return 'id-ID';
    case 'th': return 'th-TH';
    case 'it': return 'it-IT';
    case 'nl': return 'nl-NL';
    case 'tr': return 'tr-TR';
    case 'pl': return 'pl-PL';
    case 'uk': return 'uk-UA';
    case 'fa': return 'fa-IR';
    case 'he': return 'he-IL';
    case 'ur': return 'ur-PK';
    case 'bn': return 'bn-BD';
    case 'ms': return 'ms-MY';
    case 'fil': return 'fil-PH';
    case 'sw': return 'sw-KE';
    case 'el': return 'el-GR';
    case 'cs': return 'cs-CZ';
    case 'sv': return 'sv-SE';
    case 'da': return 'da-DK';
    case 'no': return 'nb-NO';
    case 'fi': return 'fi-FI';
    default: return 'vi-VN';
  }
}

type LoadedLangPack = {
  dict?: Record<string, string>;
  phrases: Record<string, string>;
};

const LANG_PACK_LOADERS: Partial<Record<LanguageCode, () => Promise<LoadedLangPack>>> = {
  'zh-CN': () => import('./translations/zhCnPhrases').then((m) => ({ phrases: m.ZH_CN_PHRASES })),
  'zh-TW': () => import('./translations/phrases/zhTw').then((m) => ({ dict: m.ZH_TW_DICT, phrases: m.ZH_TW_PHRASES })),
  ja: () => import('./translations/phrases/ja_2').then((m) => ({ dict: m.JA_DICT, phrases: m.JA_PHRASES })),
  ko: () => import('./translations/phrases/ko_2').then((m) => ({ dict: m.KO_DICT, phrases: m.KO_PHRASES })),
  fr: () => import('./translations/phrases/fr_2').then((m) => ({ dict: m.FR_DICT, phrases: m.FR_PHRASES })),
  de: () => import('./translations/phrases/de_2').then((m) => ({ dict: m.DE_DICT, phrases: m.DE_PHRASES })),
  es: () => import('./translations/phrases/es_2').then((m) => ({ dict: m.ES_DICT, phrases: m.ES_PHRASES })),
  pt: () => import('./translations/phrases/pt_2').then((m) => ({ dict: m.PT_DICT, phrases: m.PT_PHRASES })),
  ru: () => import('./translations/phrases/ru_2').then((m) => ({ dict: m.RU_DICT, phrases: m.RU_PHRASES })),
  ar: () => import('./translations/phrases/ar_2').then((m) => ({ dict: m.AR_DICT, phrases: m.AR_PHRASES })),
  hi: () => import('./translations/phrases/hi_2').then((m) => ({ dict: m.HI_DICT, phrases: m.HI_PHRASES })),
  id: () => import('./translations/phrases/id_2').then((m) => ({ dict: m.ID_DICT, phrases: m.ID_PHRASES })),
  th: () => import('./translations/phrases/th_2').then((m) => ({ dict: m.TH_DICT, phrases: m.TH_PHRASES })),
  it: () => import('./translations/phrases/it_2').then((m) => ({ dict: m.IT_DICT, phrases: m.IT_PHRASES })),
  nl: () => import('./translations/phrases/nl_2').then((m) => ({ dict: m.NL_DICT, phrases: m.NL_PHRASES })),
  tr: () => import('./translations/phrases/tr_2').then((m) => ({ dict: m.TR_DICT, phrases: m.TR_PHRASES })),
  pl: () => import('./translations/phrases/pl_2').then((m) => ({ dict: m.PL_DICT, phrases: m.PL_PHRASES })),
  uk: () => import('./translations/phrases/uk_2').then((m) => ({ dict: m.UK_DICT, phrases: m.UK_PHRASES })),
  fa: () => import('./translations/phrases/fa_2').then((m) => ({ dict: m.FA_DICT, phrases: m.FA_PHRASES })),
  he: () => import('./translations/phrases/he_2').then((m) => ({ dict: m.HE_DICT, phrases: m.HE_PHRASES })),
  ur: () => import('./translations/phrases/ur_2').then((m) => ({ dict: m.UR_DICT, phrases: m.UR_PHRASES })),
  bn: () => import('./translations/phrases/bn_2').then((m) => ({ dict: m.BN_DICT, phrases: m.BN_PHRASES })),
  ms: () => import('./translations/phrases/ms_2').then((m) => ({ dict: m.MS_DICT, phrases: m.MS_PHRASES })),
  fil: () => import('./translations/phrases/fil_2').then((m) => ({ dict: m.FIL_DICT, phrases: m.FIL_PHRASES })),
  sw: () => import('./translations/phrases/sw_2').then((m) => ({ dict: m.SW_DICT, phrases: m.SW_PHRASES })),
  el: () => import('./translations/phrases/el_2').then((m) => ({ dict: m.EL_DICT, phrases: m.EL_PHRASES })),
  cs: () => import('./translations/phrases/cs_2').then((m) => ({ dict: m.CS_DICT, phrases: m.CS_PHRASES })),
  sv: () => import('./translations/phrases/sv_2').then((m) => ({ dict: m.SV_DICT, phrases: m.SV_PHRASES })),
  da: () => import('./translations/phrases/da_2').then((m) => ({ dict: m.DA_DICT, phrases: m.DA_PHRASES })),
  no: () => import('./translations/phrases/no_2').then((m) => ({ dict: m.NO_DICT, phrases: m.NO_PHRASES })),
  fi: () => import('./translations/phrases/fi_2').then((m) => ({ dict: m.FI_DICT, phrases: m.FI_PHRASES })),
};

const PHRASE_MAPS: Partial<Record<LanguageCode, Record<string, string>>> = {};
const LOADED_LANG_PACKS = new Set<LanguageCode>(['vi', 'en']);
const PENDING_LANG_PACKS = new Map<LanguageCode, Promise<void>>();

export const TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> & {
  vi: Record<string, string>;
  en: Record<string, string>;
  'zh-CN': Record<string, string>;
} = {
  vi: VI_DICT,
  en: EN_DICT,
  'zh-CN': ZH_CN_DICT,
};

function ensureLanguagePackLoaded(lang: LanguageCode): Promise<void> {
  if (LOADED_LANG_PACKS.has(lang)) return Promise.resolve();
  const loader = LANG_PACK_LOADERS[lang];
  if (!loader) {
    LOADED_LANG_PACKS.add(lang);
    return Promise.resolve();
  }
  const existing = PENDING_LANG_PACKS.get(lang);
  if (existing) return existing;
  const promise = loader()
    .then((pack) => {
      if (pack.dict) {
        TRANSLATIONS[lang] = pack.dict;
      }
      PHRASE_MAPS[lang] = pack.phrases;
      LOADED_LANG_PACKS.add(lang);
    })
    .catch((err) => {
      console.warn('Could not load language pack:', lang, err);
    })
    .finally(() => {
      PENDING_LANG_PACKS.delete(lang);
    });
  PENDING_LANG_PACKS.set(lang, promise);
  return promise;
}

export function pickLang<T = string>(
  lang: LanguageCode | string,
  vi: T,
  en: T,
  zhCN?: T,
  extra?: Partial<Record<LanguageCode, T>>
): T {
  const normalized = normalizeLanguageCode(lang);
  if (extra && extra[normalized] !== undefined) {
    return extra[normalized]!;
  }
  if (normalized === 'vi') return vi;
  if (normalized === 'en') return en;
  if (typeof en === 'string') {
    const phraseMap = PHRASE_MAPS[normalized];
    if (phraseMap && phraseMap[en] !== undefined) {
      return phraseMap[en] as unknown as T;
    }
  }
  if (normalized === 'zh-CN') return zhCN !== undefined ? zhCN : en;
  if (normalized === 'zh-TW') return zhCN !== undefined ? zhCN : en;
  return en;
}

export function pickActiveLang<T = string>(
  vi: T,
  en: T,
  zhCN?: T,
  extra?: Partial<Record<LanguageCode, T>>
): T {
  return pickLang<T>(getActiveLanguage(), vi, en, zhCN, extra);
}

export function getMessageTargetLanguage(): LanguageCode {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const savedMsgLang = localStorage.getItem('app_message_language');
      if (savedMsgLang) return normalizeLanguageCode(savedMsgLang);
    }
  } catch {}
  return getActiveLanguage();
}

interface LanguageContextType {
  currentLang: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  messageLang: LanguageCode;
  hasCustomMessageLang: boolean;
  setMessageLang: (lang: LanguageCode | null) => void;
  fontStyle: FontStyleId;
  setFontStyle: (style: FontStyleId) => void;
  t: (key: string, fallback?: string) => string;
  languages: LanguageInfo[];
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentLang, setCurrentLangState] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('app_language');
      if (saved) {
        const normalized = normalizeLanguageCode(saved);
        if (saved !== normalized) {
          try { localStorage.setItem('app_language', normalized); } catch {}
        }
        return normalized;
      }
    } catch {}
    return 'vi';
  });

  const [customMessageLang, setCustomMessageLangState] = useState<LanguageCode | null>(() => {
    try {
      const saved = localStorage.getItem('app_message_language');
      if (saved) {
        const normalized = normalizeLanguageCode(saved);
        if (saved !== normalized) {
          try { localStorage.setItem('app_message_language', normalized); } catch {}
        }
        return normalized;
      }
    } catch {}
    return null;
  });

  const [fontStyle, setFontStyleState] = useState<FontStyleId>(() => getSavedFontStyle());

  const [langPackVersion, setLangPackVersion] = useState(0);

  useEffect(() => {
    const isRtl = RTL_LANGUAGES.has(currentLang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = currentLang;
      document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    }
    if (typeof window !== 'undefined') {
      const aiStrings = getAiWidgetStrings(currentLang);
      (window as unknown as Record<string, unknown>).__CLSEND_AI_I18N__ = {
        lang: currentLang,
        locale: getLocaleTag(currentLang),
        dir: isRtl ? 'rtl' : 'ltr',
        strings: aiStrings,
      };
      window.dispatchEvent(
        new CustomEvent('clsend:lang-changed', {
          detail: {
            lang: currentLang,
            locale: getLocaleTag(currentLang),
            dir: isRtl ? 'rtl' : 'ltr',
            strings: aiStrings,
          },
        })
      );
    }
    applyLanguageFont(currentLang, fontStyle);
    if (!LOADED_LANG_PACKS.has(currentLang)) {
      let active = true;
      void ensureLanguagePackLoaded(currentLang).then(() => {
        if (active) setLangPackVersion((v) => v + 1);
      });
      return () => {
        active = false;
      };
    }
  }, [currentLang, fontStyle]);

  useEffect(() => {
    if (customMessageLang && customMessageLang !== currentLang) {
      ensureLanguageFontLoaded(customMessageLang, fontStyle);
    }
  }, [customMessageLang, currentLang, fontStyle]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === FONT_STYLE_STORAGE_KEY) {
        setFontStyleState(normalizeFontStyle(ev.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setFontStyle = useCallback((style: FontStyleId) => {
    const normalized = normalizeFontStyle(style);
    setFontStyleState(normalized);
    try {
      localStorage.setItem(FONT_STYLE_STORAGE_KEY, normalized);
    } catch {}
    applyLanguageFont(currentLang, normalized);
  }, [currentLang]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    const normalized = normalizeLanguageCode(lang);
    setCurrentLangState(normalized);
    try {
      localStorage.setItem('app_language', normalized);
    } catch {}
    if (!LOADED_LANG_PACKS.has(normalized)) {
      void ensureLanguagePackLoaded(normalized).then(() => {
        setLangPackVersion((v) => v + 1);
      });
    }
  }, []);

  const setMessageLang = useCallback((lang: LanguageCode | null) => {
    if (lang === null) {
      setCustomMessageLangState(null);
      try {
        localStorage.removeItem('app_message_language');
      } catch {}
      return;
    }
    const normalized = normalizeLanguageCode(lang);
    setCustomMessageLangState(normalized);
    try {
      localStorage.setItem('app_message_language', normalized);
    } catch {}
  }, []);

  const messageLang = customMessageLang ?? currentLang;
  const hasCustomMessageLang = customMessageLang !== null;

  const t = useCallback((key: string, fallback?: string): string => {
    if (key === 'chat.public_lounge' || key === 'chat.global_lounge') {
      return getAnnouncementRoomTitle(currentLang);
    }
    if (key === 'chat.public_lounge_desc' || key === 'chat.global_lounge_desc') {
      return getAnnouncementRoomDesc(currentLang);
    }
    const dict = TRANSLATIONS[currentLang];
    if (dict && dict[key]) {
      return dict[key];
    }
    if (currentLang !== 'vi' && EN_DICT[key]) {
      return EN_DICT[key];
    }
    if (VI_DICT[key]) {
      return VI_DICT[key];
    }
    return fallback || key;
  }, [currentLang, langPackVersion]);

  const contextValue = useMemo(() => ({
    currentLang,
    setLanguage,
    messageLang,
    hasCustomMessageLang,
    setMessageLang,
    fontStyle,
    setFontStyle,
    t,
    languages: WORLD_LANGUAGES,
  }), [currentLang, setLanguage, messageLang, hasCustomMessageLang, setMessageLang, fontStyle, setFontStyle, t, langPackVersion]);

  return (
    <LanguageContext.Provider value={contextValue}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
