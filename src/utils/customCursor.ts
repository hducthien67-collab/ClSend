export type CustomCursorPresetId =
  | 'original'
  | 'white-green'
  | 'green-white'
  | 'mint-dark'
  | 'white-dark'
  | 'sky-dark'
  | 'amber-dark'
  | 'custom';

export type CustomCursorSize = 'sm' | 'md' | 'lg';
export type CustomCursorHotspot = 'top-left' | 'center';
export type CustomCursorVariant = 'normal' | 'click' | 'text' | 'unavailable';

export const CURRENT_CURSOR_VERSION = 2;

export interface CustomCursorConfig {
  enabled: boolean;
  preset: CustomCursorPresetId;
  fill: string;
  stroke: string;
  size: CustomCursorSize;
  sizePx: number;
  strokeWidth: number;
  shadow: boolean;
  opacity: number;
  customImageUrl?: string;
  hotspot: CustomCursorHotspot;
}

export interface CursorPresetOption {
  id: Exclude<CustomCursorPresetId, 'custom'>;
  nameVi: string;
  nameEn: string;
  nameZh: string;
  fill: string;
  stroke: string;
}

export const CURSOR_PRESETS: CursorPresetOption[] = [
  {
    id: 'original',
    nameVi: 'Chuẩn ảnh mẫu',
    nameEn: 'Original Classic',
    nameZh: '经典原版',
    fill: '#FFFFFF',
    stroke: '#2D3136',
  },
  {
    id: 'white-green',
    nameVi: 'Trắng · Xanh lá',
    nameEn: 'White · Green',
    nameZh: '白色 · 翠绿',
    fill: '#FFFFFF',
    stroke: '#10B981',
  },
  {
    id: 'green-white',
    nameVi: 'Xanh lá · Trắng',
    nameEn: 'Green · White',
    nameZh: '翠绿 · 白色',
    fill: '#10B981',
    stroke: '#FFFFFF',
  },
  {
    id: 'mint-dark',
    nameVi: 'Ngọc · Xanh đậm',
    nameEn: 'Mint · Deep Green',
    nameZh: '薄荷绿 · 深绿',
    fill: '#34D399',
    stroke: '#064E3B',
  },
  {
    id: 'sky-dark',
    nameVi: 'Trắng · Xanh dương',
    nameEn: 'White · Sky Blue',
    nameZh: '白色 · 天蓝',
    fill: '#FFFFFF',
    stroke: '#0284C7',
  },
  {
    id: 'amber-dark',
    nameVi: 'Trắng · Hổ phách',
    nameEn: 'White · Amber',
    nameZh: '白色 · 琥珀',
    fill: '#FFFBEB',
    stroke: '#D97706',
  },
];

export const DEFAULT_CURSOR_CONFIG: CustomCursorConfig = {
  enabled: true,
  preset: 'original',
  fill: '#FFFFFF',
  stroke: '#2D3136',
  size: 'md',
  sizePx: 28,
  strokeWidth: 2.2,
  shadow: true,
  opacity: 1,
  customImageUrl: undefined,
  hotspot: 'top-left',
};

const CURSOR_SIZE_PX: Record<CustomCursorSize, number> = {
  sm: 24,
  md: 28,
  lg: 34,
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function sanitizeCursorHex(color: string | undefined, fallback: string): string {
  if (!color || typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function clampCursorSizePx(val: number | undefined, sizeFallback: CustomCursorSize = 'md'): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.min(42, Math.max(20, Math.round(val)));
  }
  return CURSOR_SIZE_PX[sizeFallback] || 28;
}

export function clampCursorStrokeWidth(val: number | undefined): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.min(3.4, Math.max(1.2, Math.round(val * 10) / 10));
  }
  return DEFAULT_CURSOR_CONFIG.strokeWidth;
}

export function clampCursorOpacity(val: number | undefined): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.min(1, Math.max(0.55, Math.round(val * 100) / 100));
  }
  return DEFAULT_CURSOR_CONFIG.opacity;
}

export function sizeTagFromPx(px: number): CustomCursorSize {
  if (px <= 25) return 'sm';
  if (px >= 32) return 'lg';
  return 'md';
}

export function resolveCursorConfig(settings?: {
  customCursorEnabled?: boolean;
  customCursorPreset?: CustomCursorPresetId;
  customCursorFill?: string;
  customCursorStroke?: string;
  customCursorSize?: CustomCursorSize;
  customCursorSizePx?: number;
  customCursorStrokeWidth?: number;
  customCursorShadow?: boolean;
  customCursorOpacity?: number;
  customCursorImageUrl?: string;
  customCursorHotspot?: CustomCursorHotspot;
}): CustomCursorConfig {
  const enabled = settings?.customCursorEnabled !== false;
  const preset: CustomCursorPresetId = settings?.customCursorPreset || DEFAULT_CURSOR_CONFIG.preset;
  const matchedPreset = CURSOR_PRESETS.find((p) => p.id === preset);

  const fill = sanitizeCursorHex(
    settings?.customCursorFill || matchedPreset?.fill,
    DEFAULT_CURSOR_CONFIG.fill
  );
  const stroke = sanitizeCursorHex(
    settings?.customCursorStroke || matchedPreset?.stroke,
    DEFAULT_CURSOR_CONFIG.stroke
  );
  const size: CustomCursorSize =
    settings?.customCursorSize === 'sm' || settings?.customCursorSize === 'lg'
      ? settings.customCursorSize
      : 'md';
  const sizePx = clampCursorSizePx(settings?.customCursorSizePx, size);
  const strokeWidth = clampCursorStrokeWidth(settings?.customCursorStrokeWidth);
  const shadow = settings?.customCursorShadow !== false;
  const opacity = clampCursorOpacity(settings?.customCursorOpacity);
  const customImageUrl =
    typeof settings?.customCursorImageUrl === 'string' && settings.customCursorImageUrl.startsWith('data:')
      ? settings.customCursorImageUrl
      : undefined;
  const hotspot: CustomCursorHotspot =
    settings?.customCursorHotspot === 'center' ? 'center' : 'top-left';

  return {
    enabled,
    preset,
    fill,
    stroke,
    size,
    sizePx,
    strokeWidth,
    shadow,
    opacity,
    customImageUrl,
    hotspot,
  };
}

export function getCursorPixelSize(size: CustomCursorSize, sizePx?: number): number {
  return clampCursorSizePx(sizePx, size);
}

/**
 * NORMAL arrow silhouette matching the user's reference image:
 * sleek tilted kite-arrow with softly rounded outer corners, curved shallow bottom-tail indentation,
 * subtle cool bevel shading along the bottom-right edges, and crisp rounded border.
 */
export const NORMAL_CURSOR_PATH =
  'M 7.8 4.4 Q 5.6 2.8 5.9 5.5 L 8.9 23.6 Q 9.3 26.2 11.4 24.5 L 15.1 21.4 Q 16.3 20.4 17.8 20.0 L 22.8 18.7 Q 25.4 18.0 23.2 16.3 Z';

/**
 * CLICK variant: same rounded pointer shifted slightly down-right so 3 crisp burst rays sit cleanly
 * around the top-left pointer tip without clipping.
 */
export const CLICK_CURSOR_PATH =
  'M 9.8 7.8 Q 7.8 6.3 8.1 8.8 L 10.7 24.9 Q 11.1 27.3 13.0 25.7 L 16.3 22.9 Q 17.4 22.0 18.8 21.6 L 23.3 20.4 Q 25.7 19.8 23.7 18.2 Z';

/**
 * Inner bevel highlight along the bottom edges of the arrow to reproduce the subtle 3D shading in the reference image.
 */
export const NORMAL_SHADING_PATH =
  'M 10.2 23.8 L 15.1 19.7 Q 16.2 18.8 17.6 18.4 L 22.5 17.2 L 22.9 18.1 L 17.6 19.5 Q 16.1 19.9 15.0 20.8 L 11.1 24.1 Z';

export const CLICK_SHADING_PATH =
  'M 11.9 25.0 L 16.3 21.4 Q 17.3 20.6 18.6 20.2 L 23.0 19.1 L 23.4 19.9 L 18.6 21.1 Q 17.3 21.5 16.3 22.3 L 12.7 25.3 Z';

/**
 * TEXT (I-beam) rounded silhouette — compact, sleek proportions so it feels crisp over UI text.
 */
export const TEXT_IBEAM_PATH =
  'M 12.8 8.0 H 19.2 A 1.25 1.25 0 0 1 19.2 10.5 H 17.2 V 21.5 H 19.2 A 1.25 1.25 0 0 1 19.2 24.0 H 12.8 A 1.25 1.25 0 0 1 12.8 21.5 H 14.8 V 10.5 H 12.8 A 1.25 1.25 0 0 1 12.8 8.0 Z';

function buildArrowBodySvgMarkup(
  variant: 'normal' | 'click',
  fill: string,
  stroke: string,
  strokeWidth: number
): string {
  const pathD = variant === 'click' ? CLICK_CURSOR_PATH : NORMAL_CURSOR_PATH;
  const shadingD = variant === 'click' ? CLICK_SHADING_PATH : NORMAL_SHADING_PATH;

  const clickRays =
    variant === 'click'
      ? `
        <g stroke-linecap="round">
          <line x1="8.7" y1="2.2" x2="9.5" y2="5.1" stroke="#FFFFFF" stroke-width="3.6"/>
          <line x1="3.8" y1="4.7" x2="6.4" y2="6.8" stroke="#FFFFFF" stroke-width="3.6"/>
          <line x1="2.0" y1="9.6" x2="5.1" y2="9.9" stroke="#FFFFFF" stroke-width="3.6"/>
          <line x1="8.7" y1="2.2" x2="9.5" y2="5.1" stroke="${stroke}" stroke-width="${Math.max(1.8, strokeWidth)}"/>
          <line x1="3.8" y1="4.7" x2="6.4" y2="6.8" stroke="${stroke}" stroke-width="${Math.max(1.8, strokeWidth)}"/>
          <line x1="2.0" y1="9.6" x2="5.1" y2="9.9" stroke="${stroke}" stroke-width="${Math.max(1.8, strokeWidth)}"/>
        </g>`
      : '';

  return `
    ${clickRays}
    <path d="${pathD}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="${shadingD}" fill="#CBD5E1" fill-opacity="0.45"/>
    <path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round" stroke-linecap="round"/>
  `;
}

function buildTextCursorMarkup(): string {
  return `
    <path d="${TEXT_IBEAM_PATH}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="${TEXT_IBEAM_PATH}" fill="#2D3136" stroke="#2D3136" stroke-width="0.3" stroke-linejoin="round" stroke-linecap="round"/>
  `;
}

function buildUnavailableCursorMarkup(): string {
  // Compact mask-free prohibited symbol with white outer sticker border, charcoal outline, and red ring + diagonal slash
  return `
    <circle cx="16" cy="16" r="8.8" fill="#FFFFFF"/>
    <circle cx="16" cy="16" r="7.4" fill="#DC2626" stroke="#2D3136" stroke-width="1.05"/>
    <circle cx="16" cy="16" r="4.6" fill="#FFFFFF" stroke="#2D3136" stroke-width="1.0"/>
    <line x1="12.5" y1="19.5" x2="19.5" y2="12.5" stroke="#2D3136" stroke-width="3.2" stroke-linecap="butt"/>
    <line x1="12.1" y1="19.9" x2="19.9" y2="12.1" stroke="#DC2626" stroke-width="1.9" stroke-linecap="butt"/>
  `;
}

export function buildCursorVariantSvg(
  variant: CustomCursorVariant,
  config: CustomCursorConfig,
  sizePx = config.sizePx
): string {
  const safeFill = sanitizeCursorHex(config.fill, DEFAULT_CURSOR_CONFIG.fill);
  const safeStroke = sanitizeCursorHex(config.stroke, DEFAULT_CURSOR_CONFIG.stroke);
  const sw = clampCursorStrokeWidth(config.strokeWidth);
  const opacity = clampCursorOpacity(config.opacity);
  const filterId = `clcur_${variant}`;
  const filterAttr = config.shadow ? ` filter="url(#${filterId})"` : '';
  const filterDefs = config.shadow
    ? `<defs><filter id="${filterId}" x="-22%" y="-22%" width="148%" height="148%"><feDropShadow dx="0" dy="1.15" stdDeviation="0.95" flood-color="#020617" flood-opacity="0.42"/></filter></defs>`
    : '';

  let bodyMarkup = '';
  if (variant === 'text') {
    bodyMarkup = buildTextCursorMarkup();
  } else if (variant === 'unavailable') {
    bodyMarkup = buildUnavailableCursorMarkup();
  } else {
    bodyMarkup = buildArrowBodySvgMarkup(variant, safeFill, safeStroke, sw);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 32 32" fill="none">${filterDefs}<g opacity="${opacity}"${filterAttr}>${bodyMarkup}</g></svg>`;
}

export function buildCursorVariantDataUrl(
  variant: CustomCursorVariant,
  config: CustomCursorConfig,
  sizePx = config.sizePx
): string {
  const svg = buildCursorVariantSvg(variant, config, sizePx);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Scale an SVG or raster image file dropped by the user into a compact cursor-safe data URL
 * (max 96x96 so browsers never reject oversized cursor assets).
 */
export async function processCustomCursorFile(file: File): Promise<string> {
  if (!file) throw new Error('No file provided');
  const lowerName = (file.name || '').toLowerCase();
  const isSvg = file.type === 'image/svg+xml' || lowerName.endsWith('.svg');
  const isCurOrIco = lowerName.endsWith('.cur') || lowerName.endsWith('.ico') || file.type.includes('icon');

  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Tệp con trỏ vượt quá 2 MB. Vui lòng chọn ảnh nhẹ hơn.');
  }

  if (isSvg) {
    const rawSvg = await file.text();
    if (!rawSvg.includes('<svg')) {
      throw new Error('Tệp SVG không hợp lệ.');
    }
    const base64 = btoa(unescape(encodeURIComponent(rawSvg)));
    return `data:image/svg+xml;base64,${base64}`;
  }

  if (isCurOrIco && lowerName.endsWith('.cur')) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `data:image/x-icon;base64,${btoa(binary)}`;
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh con trỏ.'));
    reader.onload = () => {
      const srcUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!srcUrl) {
        reject(new Error('Không thể đọc dữ liệu ảnh.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không được hỗ trợ làm con trỏ.'));
      img.onload = () => {
        const target = 96;
        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh canvas.'));
          return;
        }
        ctx.clearRect(0, 0, target, target);
        const scale = Math.min(target / (img.width || target), target / (img.height || target));
        const drawW = Math.max(1, Math.round((img.width || target) * scale));
        const drawH = Math.max(1, Math.round((img.height || target) * scale));
        const offsetX = Math.round((target - drawW) / 2);
        const offsetY = Math.round((target - drawH) / 2);
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = srcUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Render a stored raster/SVG custom cursor data URL at exact target px & opacity for CSS cursor: url(...)
 * (Chromium & Firefox require <= 128x128px and apply CSS pixels 1:1 on PNG data URLs).
 */
export async function renderUploadedCursorAtSize(
  imageDataUrl: string,
  sizePx: number,
  opacity: number
): Promise<string> {
  if (!imageDataUrl) return '';
  if (imageDataUrl.startsWith('data:image/x-icon')) {
    return imageDataUrl;
  }
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(imageDataUrl);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = sizePx;
      canvas.height = sizePx;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageDataUrl);
        return;
      }
      ctx.clearRect(0, 0, sizePx, sizePx);
      ctx.globalAlpha = clampCursorOpacity(opacity);
      const scale = Math.min(sizePx / (img.width || sizePx), sizePx / (img.height || sizePx));
      const drawW = Math.max(1, Math.round((img.width || sizePx) * scale));
      const drawH = Math.max(1, Math.round((img.height || sizePx) * scale));
      const offsetX = Math.round((sizePx - drawW) / 2);
      const offsetY = Math.round((sizePx - drawH) / 2);
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
      resolve(canvas.toDataURL('image/png'));
    };
    img.src = imageDataUrl;
  });
}

export function buildCustomCursorCss(
  config: CustomCursorConfig,
  resolvedCustomImageUrl?: string
): string {
  if (!config.enabled) return '';

  const px = clampCursorSizePx(config.sizePx, config.size);
  const usingUploadedCursor = Boolean(resolvedCustomImageUrl || config.customImageUrl);

  const normalUrl = usingUploadedCursor
    ? resolvedCustomImageUrl || config.customImageUrl || ''
    : buildCursorVariantDataUrl('normal', config, px);

  const clickUrl = usingUploadedCursor
    ? normalUrl
    : buildCursorVariantDataUrl('click', config, px);

  const textUrl = buildCursorVariantDataUrl('text', config, px);
  const unavailableUrl = buildCursorVariantDataUrl('unavailable', config, px);

  const customHotX = config.hotspot === 'center' ? Math.round(px / 2) : Math.max(1, Math.round((4 / 32) * px));
  const customHotY = config.hotspot === 'center' ? Math.round(px / 2) : Math.max(1, Math.round((4 / 32) * px));

  const normalHotX = usingUploadedCursor ? customHotX : Math.max(1, Math.round((6 / 32) * px));
  const normalHotY = usingUploadedCursor ? customHotY : Math.max(1, Math.round((4 / 32) * px));
  const clickHotX = usingUploadedCursor ? customHotX : Math.max(1, Math.round((8 / 32) * px));
  const clickHotY = usingUploadedCursor ? customHotY : Math.max(1, Math.round((7 / 32) * px));
  const centerHot = Math.round(px / 2);

  return `
@media (hover: hover) and (pointer: fine) {
  /* Default & fallback cursor = NORMAL */
  html, body, .cursor-default {
    cursor: url("${normalUrl}") ${normalHotX} ${normalHotY}, auto;
  }

  /* Hovering enabled interactive controls still displays NORMAL ("khi chạm vẫn hiện trỏ normal") */
  a:not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]),
  button:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]),
  summary:not([aria-disabled="true"]):not(.cursor-not-allowed),
  select:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  label[for]:not([aria-disabled="true"]):not(.cursor-not-allowed),
  [role="button"]:not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]),
  [role="tab"]:not([aria-disabled="true"]):not(.cursor-not-allowed),
  [role="switch"]:not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="button"]:not(:disabled):not(.cursor-not-allowed),
  input[type="submit"]:not(:disabled):not(.cursor-not-allowed),
  input[type="reset"]:not(:disabled):not(.cursor-not-allowed),
  input[type="checkbox"]:not(:disabled):not(.cursor-not-allowed),
  input[type="radio"]:not(:disabled):not(.cursor-not-allowed),
  input[type="color"]:not(:disabled):not(.cursor-not-allowed),
  input[type="range"]:not(:disabled):not(.cursor-not-allowed),
  .cursor-pointer:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]) {
    cursor: url("${normalUrl}") ${normalHotX} ${normalHotY}, pointer !important;
  }

  /* Pressing down (click / mouse down) switches to CLICK burst cursor ("khi nhấn mới hiện trỏ nhấn") */
  html:active,
  body:active,
  .cursor-default:active,
  a:not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active,
  a:not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active *,
  button:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active,
  button:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active *,
  summary:not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  select:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  label[for]:not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  [role="button"]:not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active,
  [role="button"]:not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active *,
  [role="tab"]:not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  [role="switch"]:not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input[type="button"]:not(:disabled):not(.cursor-not-allowed):active,
  input[type="submit"]:not(:disabled):not(.cursor-not-allowed):active,
  input[type="reset"]:not(:disabled):not(.cursor-not-allowed):active,
  input[type="checkbox"]:not(:disabled):not(.cursor-not-allowed):active,
  input[type="radio"]:not(:disabled):not(.cursor-not-allowed):active,
  input[type="color"]:not(:disabled):not(.cursor-not-allowed):active,
  input[type="range"]:not(:disabled):not(.cursor-not-allowed):active,
  .cursor-pointer:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active,
  .cursor-pointer:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):not([data-disabled="true"]):active * {
    cursor: url("${clickUrl}") ${clickHotX} ${clickHotY}, pointer !important;
  }

  /* Compact I-beam text cursor (preserved while selecting inside text inputs) */
  input[type="text"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="text"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input[type="email"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="email"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input[type="password"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="password"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input[type="search"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="search"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input[type="tel"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="tel"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input[type="url"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="url"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input[type="number"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input[type="number"]:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  input:not([type]):not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  input:not([type]):not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  textarea:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  textarea:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  [contenteditable="true"]:not([aria-disabled="true"]):not(.cursor-not-allowed),
  [contenteditable="true"]:not([aria-disabled="true"]):not(.cursor-not-allowed):active,
  .cursor-text:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed),
  .cursor-text:not(:disabled):not([aria-disabled="true"]):not(.cursor-not-allowed):active {
    cursor: url("${textUrl}") ${centerHot} ${centerHot}, text !important;
  }

  /* Disabled / unclickable controls = compact UNAVAILABLE prohibited cursor (even on hover & press) */
  :disabled,
  :disabled *,
  :disabled:hover,
  :disabled:active,
  button:disabled,
  button:disabled *,
  button:disabled:hover,
  button:disabled:active,
  input:disabled,
  textarea:disabled,
  select:disabled,
  [disabled],
  [disabled] *,
  [aria-disabled="true"],
  [aria-disabled="true"] *,
  [aria-disabled="true"]:hover,
  [aria-disabled="true"]:active,
  [data-disabled="true"],
  [data-disabled="true"] *,
  .cursor-not-allowed,
  .cursor-not-allowed *,
  .cursor-not-allowed:hover,
  .cursor-not-allowed:active {
    cursor: url("${unavailableUrl}") ${centerHot} ${centerHot}, not-allowed !important;
  }
}
`.trim();
}
