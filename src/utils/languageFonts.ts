import type { LanguageCode } from '../context/LanguageContext';

export type FontStyleId = 'sans' | 'rounded' | 'serif' | 'handwriting';

export const FONT_STYLE_STORAGE_KEY = 'clsend_font_style';
export const FONT_STYLE_CHANGE_EVENT = 'clsend:font-style-changed';

const BASE_SANS_FALLBACK =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const BASE_SERIF_FALLBACK = 'Georgia, Cambria, "Times New Roman", Times, serif';
const BASE_HAND_FALLBACK = '"Comic Sans MS", cursive, sans-serif';

type FontSpec = {
  family: string;
  googleQuery?: string; // Omit if already loaded upfront in index.html
  fallbacks?: string[];
  kind: 'sans' | 'serif' | 'handwriting';
};

type LanguageFontGroup = Record<FontStyleId, FontSpec>;

// Shared specs so deduplication works cleanly across groups
const INTER: FontSpec = {
  family: 'Inter',
  kind: 'sans',
};

const FONT_GROUPS = {
  latin: {
    sans: INTER,
    rounded: {
      family: 'Quicksand',
      googleQuery: 'Quicksand:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Lora',
      googleQuery: 'Lora:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Patrick Hand',
      googleQuery: 'Patrick+Hand',
      fallbacks: ['Inter'],
      kind: 'handwriting',
    },
  },
  cyrillic: {
    sans: INTER,
    rounded: {
      family: 'Rubik',
      googleQuery: 'Rubik:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Playfair Display',
      googleQuery: 'Playfair+Display:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Pacifico',
      googleQuery: 'Pacifico',
      fallbacks: ['Inter'],
      kind: 'handwriting',
    },
  },
  greek: {
    sans: INTER,
    rounded: {
      family: 'Comfortaa',
      googleQuery: 'Comfortaa:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'EB Garamond',
      googleQuery: 'EB+Garamond:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Bellota',
      googleQuery: 'Bellota:wght@400;700',
      fallbacks: ['Inter'],
      kind: 'handwriting',
    },
  },
  zhCN: {
    sans: {
      family: 'Noto Sans SC',
      googleQuery: 'Noto+Sans+SC:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'ZCOOL KuaiLe',
      googleQuery: 'ZCOOL+KuaiLe',
      fallbacks: ['Noto Sans SC', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Noto Serif SC',
      googleQuery: 'Noto+Serif+SC:wght@400;500;600;700',
      fallbacks: ['Noto Sans SC', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Ma Shan Zheng',
      googleQuery: 'Ma+Shan+Zheng',
      fallbacks: ['Noto Serif SC', 'Noto Sans SC'],
      kind: 'handwriting',
    },
  },
  zhTW: {
    sans: {
      family: 'Noto Sans TC',
      googleQuery: 'Noto+Sans+TC:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Huninn',
      googleQuery: 'Huninn',
      fallbacks: ['Noto Sans TC', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Noto Serif TC',
      googleQuery: 'Noto+Serif+TC:wght@400;500;600;700',
      fallbacks: ['Noto Sans TC', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'LXGW WenKai TC',
      googleQuery: 'LXGW+WenKai+TC:wght@400;700',
      fallbacks: ['Noto Serif TC', 'Noto Sans TC'],
      kind: 'handwriting',
    },
  },
  ja: {
    sans: {
      family: 'Noto Sans JP',
      googleQuery: 'Noto+Sans+JP:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Zen Maru Gothic',
      googleQuery: 'Zen+Maru+Gothic:wght@400;500;700',
      fallbacks: ['Noto Sans JP', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Shippori Mincho',
      googleQuery: 'Shippori+Mincho:wght@400;500;600;700',
      fallbacks: ['Noto Sans JP', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Yomogi',
      googleQuery: 'Yomogi',
      fallbacks: ['Noto Sans JP', 'Inter'],
      kind: 'handwriting',
    },
  },
  ko: {
    sans: {
      family: 'Noto Sans KR',
      googleQuery: 'Noto+Sans+KR:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Gowun Dodum',
      googleQuery: 'Gowun+Dodum',
      fallbacks: ['Noto Sans KR', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Noto Serif KR',
      googleQuery: 'Noto+Serif+KR:wght@400;500;600;700',
      fallbacks: ['Noto Sans KR', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Nanum Pen Script',
      googleQuery: 'Nanum+Pen+Script',
      fallbacks: ['Noto Sans KR', 'Inter'],
      kind: 'handwriting',
    },
  },
  arabic: {
    sans: {
      family: 'Vazirmatn',
      googleQuery: 'Vazirmatn:wght@400;500;600;700',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Cairo',
      googleQuery: 'Cairo:wght@400;500;600;700',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Amiri',
      googleQuery: 'Amiri:wght@400;700',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Lalezar',
      googleQuery: 'Lalezar',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'handwriting',
    },
  },
  urdu: {
    sans: {
      family: 'Vazirmatn',
      googleQuery: 'Vazirmatn:wght@400;500;600;700',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Cairo',
      googleQuery: 'Cairo:wght@400;500;600;700',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Amiri',
      googleQuery: 'Amiri:wght@400;700',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Lalezar',
      googleQuery: 'Lalezar',
      fallbacks: ['Noto Sans Arabic', 'Inter'],
      kind: 'handwriting',
    },
  },
  hebrew: {
    sans: {
      family: 'Heebo',
      googleQuery: 'Heebo:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Rubik',
      googleQuery: 'Rubik:wght@400;500;600;700',
      fallbacks: ['Heebo', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Frank Ruhl Libre',
      googleQuery: 'Frank+Ruhl+Libre:wght@400;500;700',
      fallbacks: ['Heebo', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Amatic SC',
      googleQuery: 'Amatic+SC:wght@400;700',
      fallbacks: ['Heebo', 'Inter'],
      kind: 'handwriting',
    },
  },
  hindi: {
    sans: {
      family: 'Noto Sans Devanagari',
      googleQuery: 'Noto+Sans+Devanagari:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Poppins',
      googleQuery: 'Poppins:wght@400;500;600;700',
      fallbacks: ['Noto Sans Devanagari', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Noto Serif Devanagari',
      googleQuery: 'Noto+Serif+Devanagari:wght@400;500;600;700',
      fallbacks: ['Noto Sans Devanagari', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Kalam',
      googleQuery: 'Kalam:wght@400;700',
      fallbacks: ['Noto Sans Devanagari', 'Inter'],
      kind: 'handwriting',
    },
  },
  bengali: {
    sans: {
      family: 'Noto Sans Bengali',
      googleQuery: 'Noto+Sans+Bengali:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Hind Siliguri',
      googleQuery: 'Hind+Siliguri:wght@400;500;600;700',
      fallbacks: ['Noto Sans Bengali', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Noto Serif Bengali',
      googleQuery: 'Noto+Serif+Bengali:wght@400;500;600;700',
      fallbacks: ['Noto Sans Bengali', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Galada',
      googleQuery: 'Galada',
      fallbacks: ['Noto Sans Bengali', 'Inter'],
      kind: 'handwriting',
    },
  },
  thai: {
    sans: {
      family: 'Noto Sans Thai',
      googleQuery: 'Noto+Sans+Thai:wght@400;500;600;700',
      fallbacks: ['Inter'],
      kind: 'sans',
    },
    rounded: {
      family: 'Prompt',
      googleQuery: 'Prompt:wght@400;500;600;700',
      fallbacks: ['Noto Sans Thai', 'Inter'],
      kind: 'sans',
    },
    serif: {
      family: 'Noto Serif Thai',
      googleQuery: 'Noto+Serif+Thai:wght@400;500;600;700',
      fallbacks: ['Noto Sans Thai', 'Inter'],
      kind: 'serif',
    },
    handwriting: {
      family: 'Sriracha',
      googleQuery: 'Sriracha',
      fallbacks: ['Noto Sans Thai', 'Inter'],
      kind: 'handwriting',
    },
  },
} satisfies Record<string, LanguageFontGroup>;

const NOTO_ARABIC_FALLBACK_QUERY = 'Noto+Sans+Arabic:wght@400;500;600;700';

const LOADED_FONT_QUERIES = new Set<string>();

function getGroupForLanguage(lang: LanguageCode): LanguageFontGroup {
  switch (lang) {
    case 'ru':
    case 'uk':
      return FONT_GROUPS.cyrillic;
    case 'el':
      return FONT_GROUPS.greek;
    case 'zh-CN':
      return FONT_GROUPS.zhCN;
    case 'zh-TW':
      return FONT_GROUPS.zhTW;
    case 'ja':
      return FONT_GROUPS.ja;
    case 'ko':
      return FONT_GROUPS.ko;
    case 'ar':
    case 'fa':
      return FONT_GROUPS.arabic;
    case 'ur':
      return FONT_GROUPS.urdu;
    case 'he':
      return FONT_GROUPS.hebrew;
    case 'hi':
      return FONT_GROUPS.hindi;
    case 'bn':
      return FONT_GROUPS.bengali;
    case 'th':
      return FONT_GROUPS.thai;
    default:
      return FONT_GROUPS.latin;
  }
}

function loadGoogleFontQuery(googleQuery?: string): void {
  if (!googleQuery || typeof document === 'undefined') return;
  if (LOADED_FONT_QUERIES.has(googleQuery)) return;
  const existing = document.querySelector(`link[data-clsend-font="${googleQuery}"]`);
  if (existing) {
    LOADED_FONT_QUERIES.add(googleQuery);
    return;
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${googleQuery}&display=swap`;
  link.setAttribute('data-clsend-font', googleQuery);
  document.head.appendChild(link);
  LOADED_FONT_QUERIES.add(googleQuery);
}

function buildFontStack(spec: FontSpec): string {
  const parts: string[] = [`"${spec.family}"`];
  if (spec.fallbacks) {
    for (const fb of spec.fallbacks) {
      parts.push(`"${fb}"`);
    }
  }
  if (spec.kind === 'serif') parts.push(BASE_SERIF_FALLBACK);
  else if (spec.kind === 'handwriting') parts.push(BASE_HAND_FALLBACK);
  else parts.push(BASE_SANS_FALLBACK);
  return parts.join(', ');
}

export function normalizeFontStyle(raw?: string | null): FontStyleId {
  if (raw === 'rounded' || raw === 'serif' || raw === 'handwriting' || raw === 'sans') {
    return raw;
  }
  return 'sans';
}

export function getSavedFontStyle(): FontStyleId {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      return normalizeFontStyle(localStorage.getItem(FONT_STYLE_STORAGE_KEY));
    }
  } catch {}
  return 'sans';
}

export function ensureLanguageFontLoaded(lang: LanguageCode, style: FontStyleId = getSavedFontStyle()): void {
  const group = getGroupForLanguage(lang);
  const spec = group[style] || group.sans;
  loadGoogleFontQuery(spec.googleQuery);
  // Ensure Noto Sans Arabic fallback is ready for Urdu extra glyphs (ٹ ڈ ڑ ں ے) and Arabic/Persian fallback
  if (lang === 'ur' || lang === 'ar' || lang === 'fa') {
    loadGoogleFontQuery(NOTO_ARABIC_FALLBACK_QUERY);
  }
}

export function preloadAllFontStylesForLanguage(lang: LanguageCode): void {
  const group = getGroupForLanguage(lang);
  (['sans', 'rounded', 'serif', 'handwriting'] as const).forEach((style) => {
    loadGoogleFontQuery(group[style].googleQuery);
  });
  if (lang === 'ur' || lang === 'ar' || lang === 'fa') {
    loadGoogleFontQuery(NOTO_ARABIC_FALLBACK_QUERY);
  }
}

export function getFontStackForLanguage(lang: LanguageCode, style: FontStyleId = getSavedFontStyle()): string {
  const group = getGroupForLanguage(lang);
  const spec = group[style] || group.sans;
  return buildFontStack(spec);
}

export function applyLanguageFont(lang: LanguageCode, style: FontStyleId = getSavedFontStyle()): void {
  ensureLanguageFontLoaded(lang, style);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.fontStyle = style;
    document.documentElement.style.setProperty('--clsend-font-sans', getFontStackForLanguage(lang, style));
  }
}

export function getFontSampleGlyph(lang: LanguageCode): string {
  switch (lang) {
    case 'zh-CN':
      return '你好';
    case 'zh-TW':
      return '你好';
    case 'ja':
      return 'あア';
    case 'ko':
      return '가나';
    case 'ar':
    case 'fa':
    case 'ur':
      return 'ابج';
    case 'he':
      return 'אב';
    case 'hi':
      return 'अक';
    case 'bn':
      return 'অক';
    case 'th':
      return 'กข';
    case 'ru':
    case 'uk':
      return 'Аа';
    case 'el':
      return 'Αα';
    default:
      return 'Aa';
  }
}

export interface FontStylePreviewItem {
  id: FontStyleId;
  fontName: string;
  fontFamily: string;
  sample: string;
}

export function getFontPreviewItems(lang: LanguageCode): FontStylePreviewItem[] {
  const group = getGroupForLanguage(lang);
  const sample = getFontSampleGlyph(lang);
  return (['sans', 'rounded', 'serif', 'handwriting'] as const).map((id) => ({
    id,
    fontName: group[id].family,
    fontFamily: buildFontStack(group[id]),
    sample,
  }));
}
