import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Globe,
  Grid,
  LayoutTemplate,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
  RotateCcw,
  StickyNote,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { formatFileSize } from '../utils/device';
import { getOfficeOnlineEmbedUrl, loadPreviewFileBlob } from '../utils/previewFileLoader';

const PRESENTATION_EXTENSIONS = new Set([
  'pptx',
  'ppsx',
  'ppt',
  'pps',
  'pptm',
  'ppsm',
  'potx',
  'potm',
  'odp',
]);

export function isPresentationPreviewableFile(fileName?: string, mimeType?: string): boolean {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const cleanName = (fileName || '').split('?')[0].split('#')[0].trim();
  const ext = cleanName.includes('.') ? cleanName.split('.').pop()?.toLowerCase() || '' : '';

  if (
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.slideshow' ||
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.template' ||
    mime === 'application/vnd.ms-powerpoint' ||
    mime === 'application/vnd.ms-powerpoint.presentation.macroenabled.12' ||
    mime === 'application/vnd.oasis.opendocument.presentation' ||
    mime.includes('presentation') ||
    mime.includes('powerpoint')
  ) {
    return true;
  }

  return Boolean(ext && PRESENTATION_EXTENSIONS.has(ext));
}

interface SlideRun {
  text: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  fontFamily?: string;
}

interface SlideParagraph {
  runs: SlideRun[];
  text: string;
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  bulletPrefix?: string;
  level: number;
  marginLeftPt?: number;
  indentPt?: number;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  lineHeight?: number;
}

interface TableCellData {
  text: string;
  paragraphs: SlideParagraph[];
  fillColor?: string;
  borderColor?: string;
  colSpan?: number;
  rowSpan?: number;
  vAlign?: 'top' | 'middle' | 'bottom';
}

type SlideVisualElement =
  | {
      kind: 'textbox';
      xEmu: number;
      yEmu: number;
      wEmu: number;
      hEmu: number;
      rotationDeg?: number;
      fillCss?: string;
      fillColor?: string;
      borderColor?: string;
      borderWidthPx?: number;
      shapeType?: string;
      vAlign?: 'top' | 'middle' | 'bottom';
      padLeftPx?: number;
      padTopPx?: number;
      padRightPx?: number;
      padBottomPx?: number;
      fontScale?: number;
      paragraphs: SlideParagraph[];
      isTitle?: boolean;
    }
  | {
      kind: 'image';
      xEmu: number;
      yEmu: number;
      wEmu: number;
      hEmu: number;
      rotationDeg?: number;
      url: string;
    }
  | {
      kind: 'table';
      xEmu: number;
      yEmu: number;
      wEmu: number;
      hEmu: number;
      colWidthsPct?: number[];
      rows: TableCellData[][];
    };

interface ParsedSlide {
  index: number;
  title: string;
  paragraphs: string[];
  images: string[];
  notes: string;
  bgColor?: string;
  bgGradient?: string;
  bgImage?: string;
  elements: SlideVisualElement[];
}

interface ParsedDeck {
  slides: ParsedSlide[];
  slideWidthEmu: number;
  slideHeightEmu: number;
}

export interface PresentationFilePreviewProps {
  src?: string;
  fileId?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  onDownload?: () => void;
  maxHeightClass?: string;
}

const MAX_PRESENTATION_BYTES = 80 * 1024 * 1024;
const EMU_PER_INCH = 914400;
const EMU_PER_PT = 12700;
const DEFAULT_SLIDE_W = 12192000; // 16:9 widescreen 13.333in (1280px @ 96dpi)
const DEFAULT_SLIDE_H = 6858000;  // 7.5in (720px @ 96dpi)

interface EmuTransform {
  offX: number;
  offY: number;
  extX: number;
  extY: number;
  chOffX: number;
  chOffY: number;
  chExtX: number;
  chExtY: number;
}

interface ResolvedBox {
  xEmu: number;
  yEmu: number;
  wEmu: number;
  hEmu: number;
  rotationDeg?: number;
}

interface TextStyleDefaults {
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  fontFamily?: string;
  bulletChar?: string;
  noBullet?: boolean;
  marginLeftPt?: number;
  indentPt?: number;
}

interface PlaceholderTemplate {
  key: string;
  box?: ResolvedBox;
  spPr?: Element;
  bodyPr?: Element;
  lstStyle?: Element;
  txStyleType: 'title' | 'body' | 'other';
}

function getMimeFromMediaPath(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'avif') return 'image/avif';
  return 'application/octet-stream';
}

function normalizeZipPath(baseDir: string, target: string): string {
  const combined = target.startsWith('/') ? target.slice(1) : `${baseDir}${target}`;
  const parts: string[] = [];
  for (const part of combined.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

function isInsideAlternateFallback(el: Element, root: Element): boolean {
  let cur: Element | null = el;
  while (cur && cur !== root) {
    if (cur.localName === 'Fallback') return true;
    cur = cur.parentElement;
  }
  return false;
}

function directChild(el: Element | null | undefined, localName: string): Element | undefined {
  if (!el) return undefined;
  return Array.from(el.children).find((c) => c.localName === localName);
}

function directChildren(el: Element | null | undefined, localName: string): Element[] {
  if (!el) return [];
  return Array.from(el.children).filter((c) => c.localName === localName);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h, s, l };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: hue2rgb(p, q, h + 1 / 3) * 255,
    g: hue2rgb(p, q, h) * 255,
    b: hue2rgb(p, q, h - 1 / 3) * 255,
  };
}

function applyColorTransforms(hex: string, clrNode: Element): { color: string; alpha?: number } {
  const rgb = hexToRgb(hex);
  if (!rgb) return { color: hex };
  let { r, g, b } = rgb;
  let alpha: number | undefined;

  for (const mod of Array.from(clrNode.children)) {
    const val = parseInt(mod.getAttribute('val') || '', 10);
    if (!Number.isFinite(val)) continue;
    const pct = val / 100000;
    if (mod.localName === 'alpha') {
      alpha = Math.max(0, Math.min(1, pct));
    } else if (mod.localName === 'tint') {
      r = r + (255 - r) * (1 - pct);
      g = g + (255 - g) * (1 - pct);
      b = b + (255 - b) * (1 - pct);
    } else if (mod.localName === 'shade') {
      r = r * pct;
      g = g * pct;
      b = b * pct;
    } else if (mod.localName === 'lumMod' || mod.localName === 'lumOff') {
      const hsl = rgbToHsl(r, g, b);
      const nextL =
        mod.localName === 'lumMod'
          ? Math.max(0, Math.min(1, hsl.l * pct))
          : Math.max(0, Math.min(1, hsl.l + pct));
      const conv = hslToRgb(hsl.h, hsl.s, nextL);
      r = conv.r;
      g = conv.g;
      b = conv.b;
    }
  }

  const outHex = rgbToHex(r, g, b);
  if (alpha !== undefined && alpha < 0.99) {
    return {
      color: `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha.toFixed(2)})`,
      alpha,
    };
  }
  return { color: outHex };
}

function resolveSchemeColor(
  schemeName: string,
  themeColors: Record<string, string>,
  clrMap: Record<string, string>
): string | undefined {
  const mappedKey = clrMap[schemeName] || schemeName;
  return (
    themeColors[mappedKey] ||
    themeColors[schemeName] ||
    themeColors[
      schemeName === 'tx1'
        ? 'dk1'
        : schemeName === 'bg1'
        ? 'lt1'
        : schemeName === 'tx2'
        ? 'dk2'
        : schemeName === 'bg2'
        ? 'lt2'
        : schemeName
    ]
  );
}

function parseColorFromContainer(
  node: Element | null | undefined,
  themeColors: Record<string, string>,
  clrMap: Record<string, string>
): string | undefined {
  if (!node) return undefined;

  const srgb =
    directChild(node, 'srgbClr') ||
    Array.from(node.getElementsByTagName('*')).find((el) => el.localName === 'srgbClr');
  if (srgb) {
    const srgbVal = srgb.getAttribute('val');
    if (srgbVal && /^[0-9a-f]{6}$/i.test(srgbVal)) {
      return applyColorTransforms(`#${srgbVal}`, srgb).color;
    }
  }

  const scheme =
    directChild(node, 'schemeClr') ||
    Array.from(node.getElementsByTagName('*')).find((el) => el.localName === 'schemeClr');
  if (scheme) {
    const schemeVal = scheme.getAttribute('val');
    if (schemeVal) {
      const base = resolveSchemeColor(schemeVal, themeColors, clrMap);
      if (base) return applyColorTransforms(base, scheme).color;
    }
  }

  const prst =
    directChild(node, 'prstClr') ||
    Array.from(node.getElementsByTagName('*')).find((el) => el.localName === 'prstClr');
  if (prst) {
    const val = (prst.getAttribute('val') || '').toLowerCase();
    const presets: Record<string, string> = {
      white: '#ffffff',
      black: '#000000',
      red: '#ef4444',
      blue: '#2563eb',
      green: '#16a34a',
      yellow: '#eab308',
      orange: '#f97316',
      gray: '#64748b',
      grey: '#64748b',
    };
    if (presets[val]) return applyColorTransforms(presets[val], prst).color;
  }

  return undefined;
}

function parseFillFromSpPr(
  spPr: Element | undefined,
  themeColors: Record<string, string>,
  clrMap: Record<string, string>
): { fillCss?: string; fillColor?: string; explicitNoFill?: boolean } {
  if (!spPr) return {};
  if (directChild(spPr, 'noFill')) {
    return { explicitNoFill: true };
  }
  const solidFill = directChild(spPr, 'solidFill');
  if (solidFill) {
    const color = parseColorFromContainer(solidFill, themeColors, clrMap);
    if (color) return { fillCss: color, fillColor: color };
  }
  const gradFill = directChild(spPr, 'gradFill');
  if (gradFill) {
    const gsLst = directChild(gradFill, 'gsLst');
    const stops = directChildren(gsLst, 'gs')
      .map((gs) => {
        const pos = Math.max(0, Math.min(100, Math.round((parseInt(gs.getAttribute('pos') || '0', 10) || 0) / 1000)));
        const c = parseColorFromContainer(gs, themeColors, clrMap);
        return c ? { pos, c } : null;
      })
      .filter((s): s is { pos: number; c: string } => Boolean(s))
      .sort((a, b) => a.pos - b.pos);

    if (stops.length >= 2) {
      const lin = directChild(gradFill, 'lin');
      const angRaw = parseInt(lin?.getAttribute('ang') || '5400000', 10);
      const deg = Number.isFinite(angRaw) ? Math.round((angRaw / 60000 + 90) % 360) : 180;
      const stopStr = stops.map((s) => `${s.c} ${s.pos}%`).join(', ');
      return {
        fillCss: `linear-gradient(${deg}deg, ${stopStr})`,
        fillColor: stops[0].c,
      };
    } else if (stops.length === 1) {
      return { fillCss: stops[0].c, fillColor: stops[0].c };
    }
  }
  return {};
}

function readClrMap(doc: Document, fallbackMap: Record<string, string>): Record<string, string> {
  const next = { ...fallbackMap };
  const clrMapEl = Array.from(doc.getElementsByTagName('*')).find(
    (el) => el.localName === 'clrMap' || el.localName === 'overrideClrMapping'
  );
  if (!clrMapEl) return next;
  const keys = ['bg1', 'tx1', 'bg2', 'tx2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
  for (const k of keys) {
    const v = clrMapEl.getAttribute(k);
    if (v) next[k] = v;
  }
  return next;
}

function extractLevelDefaults(
  styleContainer: Element | undefined,
  level: number,
  themeColors: Record<string, string>,
  clrMap: Record<string, string>
): TextStyleDefaults {
  const out: TextStyleDefaults = {};
  if (!styleContainer) return out;
  const lvlName = `lvl${Math.min(9, Math.max(1, level + 1))}pPr`;
  const lvlNode = directChild(styleContainer, lvlName) || directChild(styleContainer, 'defPPr');
  if (!lvlNode) return out;

  const algn = lvlNode.getAttribute('algn');
  if (algn === 'ctr') out.align = 'center';
  else if (algn === 'r') out.align = 'right';
  else if (algn === 'just') out.align = 'justify';
  else if (algn === 'l') out.align = 'left';

  const marL = parseInt(lvlNode.getAttribute('marL') || '', 10);
  if (Number.isFinite(marL)) out.marginLeftPt = marL / EMU_PER_PT;
  const indent = parseInt(lvlNode.getAttribute('indent') || '', 10);
  if (Number.isFinite(indent)) out.indentPt = indent / EMU_PER_PT;

  if (directChild(lvlNode, 'buNone')) out.noBullet = true;
  const buChar = directChild(lvlNode, 'buChar');
  if (buChar?.getAttribute('char')) out.bulletChar = buChar.getAttribute('char')!;
  if (directChild(lvlNode, 'buAutoNum')) out.bulletChar = '•';

  const defRPr = directChild(lvlNode, 'defRPr');
  if (defRPr) {
    const sz = parseInt(defRPr.getAttribute('sz') || '', 10);
    if (Number.isFinite(sz) && sz > 0) out.fontSizePt = sz / 100;
    const b = defRPr.getAttribute('b');
    if (b === '1' || b === 'true') out.bold = true;
    else if (b === '0' || b === 'false') out.bold = false;
    const it = defRPr.getAttribute('i');
    if (it === '1' || it === 'true') out.italic = true;
    const solidFill = directChild(defRPr, 'solidFill');
    const clr = parseColorFromContainer(solidFill, themeColors, clrMap);
    if (clr) out.color = clr;
    const latin = directChild(defRPr, 'latin');
    const tf = latin?.getAttribute('typeface');
    if (tf && !tf.startsWith('+')) out.fontFamily = tf;
  }

  return out;
}

function mergeStyleDefaults(...layers: TextStyleDefaults[]): TextStyleDefaults {
  const res: TextStyleDefaults = {};
  for (const layer of layers) {
    if (layer.fontSizePt !== undefined) res.fontSizePt = layer.fontSizePt;
    if (layer.bold !== undefined) res.bold = layer.bold;
    if (layer.italic !== undefined) res.italic = layer.italic;
    if (layer.color !== undefined) res.color = layer.color;
    if (layer.align !== undefined) res.align = layer.align;
    if (layer.fontFamily !== undefined) res.fontFamily = layer.fontFamily;
    if (layer.marginLeftPt !== undefined) res.marginLeftPt = layer.marginLeftPt;
    if (layer.indentPt !== undefined) res.indentPt = layer.indentPt;
    if (layer.noBullet) {
      res.noBullet = true;
      res.bulletChar = undefined;
    } else if (layer.bulletChar !== undefined) {
      res.noBullet = false;
      res.bulletChar = layer.bulletChar;
    }
  }
  return res;
}

function parseParagraphsStyled(
  container: Element,
  themeColors: Record<string, string>,
  clrMap: Record<string, string>,
  options?: {
    isTitle?: boolean;
    shapeStyleColor?: string;
    lstStyle?: Element;
    masterTxStyle?: Element;
    themeFontHeading?: string;
    themeFontBody?: string;
  }
): SlideParagraph[] {
  const out: SlideParagraph[] = [];
  const txBody = directChild(container, 'txBody') || container;
  const txBodyLstStyle = directChild(txBody, 'lstStyle');
  const pList = Array.from(txBody.children).filter((el) => el.localName === 'p');
  const fallbackPList =
    pList.length > 0
      ? pList
      : Array.from(container.getElementsByTagName('*')).filter(
          (el) => el.localName === 'p' && !isInsideAlternateFallback(el, container)
        );

  let autoNumCounter = 1;

  for (const p of fallbackPList) {
    const pPr = directChild(p, 'pPr');
    const level = parseInt(pPr?.getAttribute('lvl') || '0', 10) || 0;

    const inherited = mergeStyleDefaults(
      extractLevelDefaults(options?.masterTxStyle, level, themeColors, clrMap),
      extractLevelDefaults(options?.lstStyle, level, themeColors, clrMap),
      extractLevelDefaults(txBodyLstStyle, level, themeColors, clrMap),
      extractLevelDefaultsFromPPr(pPr, themeColors, clrMap)
    );

    const algn = pPr?.getAttribute('algn');
    const align: SlideParagraph['align'] =
      algn === 'ctr'
        ? 'center'
        : algn === 'r'
        ? 'right'
        : algn === 'just'
        ? 'justify'
        : algn === 'l'
        ? 'left'
        : inherited.align;

    const hasBuNone = Boolean(directChild(pPr, 'buNone')) || Boolean(inherited.noBullet && !directChild(pPr, 'buChar') && !directChild(pPr, 'buAutoNum'));
    const buCharEl = directChild(pPr, 'buChar');
    const buAutoNumEl = directChild(pPr, 'buAutoNum');
    let bulletPrefix: string | undefined;
    if (!options?.isTitle && !hasBuNone) {
      if (buAutoNumEl) {
        bulletPrefix = `${autoNumCounter++}.`;
      } else if (buCharEl?.getAttribute('char')) {
        bulletPrefix = buCharEl.getAttribute('char')!;
      } else if (inherited.bulletChar) {
        bulletPrefix = inherited.bulletChar;
      } else if (level > 0) {
        bulletPrefix = '•';
      }
    }

    const spcAftNode = directChild(pPr, 'spcAft');
    const spcAftPts = parseInt(directChild(spcAftNode, 'spcPts')?.getAttribute('val') || '', 10);
    const spcBefNode = directChild(pPr, 'spcBef');
    const spcBefPts = parseInt(directChild(spcBefNode, 'spcPts')?.getAttribute('val') || '', 10);
    const lnSpcNode = directChild(pPr, 'lnSpc');
    const lnSpcPct = parseInt(directChild(lnSpcNode, 'spcPct')?.getAttribute('val') || '', 10);

    const runs: SlideRun[] = [];

    for (const child of Array.from(p.children)) {
      if (child.localName === 'r' || child.localName === 'fld') {
        const rPr = directChild(child, 'rPr');
        let runSizePt = inherited.fontSizePt;
        let runBold = inherited.bold;
        let runItalic = inherited.italic;
        let runUnderline = false;
        let runStrike = false;
        let runColor = inherited.color || options?.shapeStyleColor;
        let runFont = inherited.fontFamily;

        if (rPr) {
          const szRaw = parseInt(rPr.getAttribute('sz') || '', 10);
          if (Number.isFinite(szRaw) && szRaw > 0) runSizePt = szRaw / 100;
          const bAttr = rPr.getAttribute('b');
          if (bAttr === '1' || bAttr === 'true') runBold = true;
          else if (bAttr === '0' || bAttr === 'false') runBold = false;
          const iAttr = rPr.getAttribute('i');
          if (iAttr === '1' || iAttr === 'true') runItalic = true;
          else if (iAttr === '0' || iAttr === 'false') runItalic = false;
          const uAttr = rPr.getAttribute('u');
          if (uAttr && uAttr !== 'none') runUnderline = true;
          const sAttr = rPr.getAttribute('strike');
          if (sAttr && sAttr !== 'noStrike') runStrike = true;

          const solidFill = directChild(rPr, 'solidFill');
          const clr = parseColorFromContainer(solidFill, themeColors, clrMap);
          if (clr) runColor = clr;

          const latin = directChild(rPr, 'latin') || directChild(rPr, 'ea') || directChild(rPr, 'cs');
          const tf = latin?.getAttribute('typeface');
          if (tf) {
            if (tf === '+mj-lt' && options?.themeFontHeading) runFont = options.themeFontHeading;
            else if (tf === '+mn-lt' && options?.themeFontBody) runFont = options.themeFontBody;
            else if (!tf.startsWith('+')) runFont = tf;
          }
        }

        const tNodes = directChildren(child, 't');
        const txt = tNodes.map((t) => t.textContent || '').join('');
        if (txt) {
          runs.push({
            text: txt,
            fontSizePt: runSizePt,
            bold: runBold || options?.isTitle,
            italic: runItalic,
            underline: runUnderline,
            strike: runStrike,
            color: runColor,
            fontFamily: runFont,
          });
        }
      } else if (child.localName === 'br') {
        runs.push({ text: '\n' });
      }
    }

    const joined = runs.map((r) => r.text).join('').replace(/\s+\n/g, '\n').trim();
    if (joined) {
      out.push({
        runs,
        text: joined,
        fontSizePt: runs.find((r) => r.fontSizePt)?.fontSizePt || inherited.fontSizePt,
        bold: runs.some((r) => r.bold) || options?.isTitle,
        italic: runs.some((r) => r.italic),
        color: runs.find((r) => r.color)?.color || inherited.color || options?.shapeStyleColor,
        align,
        bulletPrefix,
        level,
        marginLeftPt: inherited.marginLeftPt,
        indentPt: inherited.indentPt,
        spaceBeforePt: Number.isFinite(spcBefPts) ? spcBefPts / 100 : undefined,
        spaceAfterPt: Number.isFinite(spcAftPts) ? spcAftPts / 100 : undefined,
        lineHeight: Number.isFinite(lnSpcPct) ? Math.max(0.95, Math.min(2.2, (lnSpcPct / 100000) * 1.15)) : undefined,
      });
    }
  }

  return out;
}

function extractLevelDefaultsFromPPr(
  pPr: Element | undefined,
  themeColors: Record<string, string>,
  clrMap: Record<string, string>
): TextStyleDefaults {
  const out: TextStyleDefaults = {};
  if (!pPr) return out;
  const marL = parseInt(pPr.getAttribute('marL') || '', 10);
  if (Number.isFinite(marL)) out.marginLeftPt = marL / EMU_PER_PT;
  const indent = parseInt(pPr.getAttribute('indent') || '', 10);
  if (Number.isFinite(indent)) out.indentPt = indent / EMU_PER_PT;

  const defRPr = directChild(pPr, 'defRPr');
  if (defRPr) {
    const sz = parseInt(defRPr.getAttribute('sz') || '', 10);
    if (Number.isFinite(sz) && sz > 0) out.fontSizePt = sz / 100;
    const b = defRPr.getAttribute('b');
    if (b === '1' || b === 'true') out.bold = true;
    const it = defRPr.getAttribute('i');
    if (it === '1' || it === 'true') out.italic = true;
    const solidFill = directChild(defRPr, 'solidFill');
    const clr = parseColorFromContainer(solidFill, themeColors, clrMap);
    if (clr) out.color = clr;
  }
  return out;
}

function mapEmuPoint(x: number, y: number, w: number, h: number, transforms: EmuTransform[]): { xEmu: number; yEmu: number; wEmu: number; hEmu: number } {
  let rx = x;
  let ry = y;
  let rw = w;
  let rh = h;

  for (let i = transforms.length - 1; i >= 0; i--) {
    const t = transforms[i];
    const scaleX = t.chExtX > 0 ? t.extX / t.chExtX : 1;
    const scaleY = t.chExtY > 0 ? t.extY / t.chExtY : 1;
    rx = t.offX + (rx - t.chOffX) * scaleX;
    ry = t.offY + (ry - t.chOffY) * scaleY;
    rw = rw * scaleX;
    rh = rh * scaleY;
  }

  return { xEmu: rx, yEmu: ry, wEmu: rw, hEmu: rh };
}

function parseRawBoxFromNode(node: Element, transforms: EmuTransform[]): ResolvedBox | null {
  const spPr = directChild(node, 'spPr') || directChild(node, 'grpSpPr') || directChild(node, 'xfrm');
  const xfrm =
    spPr?.localName === 'xfrm'
      ? spPr
      : spPr
      ? directChild(spPr, 'xfrm')
      : directChild(node, 'xfrm');
  if (!xfrm) return null;

  const off = directChild(xfrm, 'off');
  const ext = directChild(xfrm, 'ext');
  const x = parseInt(off?.getAttribute('x') || '0', 10);
  const y = parseInt(off?.getAttribute('y') || '0', 10);
  const cx = parseInt(ext?.getAttribute('cx') || '0', 10);
  const cy = parseInt(ext?.getAttribute('cy') || '0', 10);
  if (cx <= 0 && cy <= 0) return null;

  const rotRaw = parseInt(xfrm.getAttribute('rot') || '', 10);
  const rotationDeg = Number.isFinite(rotRaw) ? rotRaw / 60000 : undefined;

  const mapped = mapEmuPoint(x, y, Math.max(cx, 12700), Math.max(cy, 12700), transforms);
  return {
    ...mapped,
    rotationDeg,
  };
}

function extractXmlTextRuns(container: Element): string[] {
  const lines: string[] = [];
  const paragraphs = Array.from(container.getElementsByTagName('*')).filter(
    (el) => el.localName === 'p' && !isInsideAlternateFallback(el, container)
  );

  for (const p of paragraphs) {
    const textNodes = Array.from(p.getElementsByTagName('*')).filter(
      (el) => (el.localName === 't' || el.localName === 'br') && !isInsideAlternateFallback(el, p)
    );
    let line = '';
    for (const node of textNodes) {
      if (node.localName === 'br') {
        if (line.trim()) lines.push(line.trim());
        line = '';
      } else {
        line += node.textContent || '';
      }
    }
    const trimmed = line.replace(/\s+/g, ' ').trim();
    if (trimmed) lines.push(trimmed);
  }
  return lines;
}

async function parseThemeData(
  zip: JSZip,
  parser: DOMParser
): Promise<{ colors: Record<string, string>; headingFont?: string; bodyFont?: string }> {
  const map: Record<string, string> = {
    dk1: '#0f172a',
    lt1: '#ffffff',
    dk2: '#1e293b',
    lt2: '#f1f5f9',
    accent1: '#2563eb',
    accent2: '#f97316',
    accent3: '#10b981',
    accent4: '#0ea5e9',
    accent5: '#8b5cf6',
    accent6: '#ec4899',
    hlink: '#2563eb',
    folHlink: '#7c3aed',
  };
  let headingFont: string | undefined;
  let bodyFont: string | undefined;

  const themeKey =
    Object.keys(zip.files).find((k) => /^ppt\/theme\/theme1\.xml$/i.test(k)) ||
    Object.keys(zip.files).find((k) => /^ppt\/theme\/theme\d+\.xml$/i.test(k));
  if (!themeKey) return { colors: map };

  try {
    const xml = await zip.file(themeKey)!.async('text');
    const doc = parser.parseFromString(xml, 'application/xml');
    const clrScheme = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'clrScheme');
    if (clrScheme) {
      for (const child of Array.from(clrScheme.children)) {
        const srgb = Array.from(child.getElementsByTagName('*')).find((el) => el.localName === 'srgbClr');
        const sysClr = Array.from(child.getElementsByTagName('*')).find((el) => el.localName === 'sysClr');
        const val = srgb?.getAttribute('val') || sysClr?.getAttribute('lastClr');
        if (val && /^[0-9a-f]{6}$/i.test(val)) {
          map[child.localName] = `#${val}`;
        }
      }
    }
    const majorFont = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'majorFont');
    const minorFont = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'minorFont');
    headingFont = directChild(majorFont, 'latin')?.getAttribute('typeface') || undefined;
    bodyFont = directChild(minorFont, 'latin')?.getAttribute('typeface') || undefined;
  } catch {}
  return { colors: map, headingFont, bodyFont };
}

async function readRelsMap(
  zip: JSZip,
  parser: DOMParser,
  relsPath: string,
  baseDir: string
): Promise<{ relMap: Map<string, string>; layoutPath?: string; masterPath?: string; notesPath?: string }> {
  const relMap = new Map<string, string>();
  let layoutPath: string | undefined;
  let masterPath: string | undefined;
  let notesPath: string | undefined;

  const relsFile = zip.file(relsPath);
  if (!relsFile) return { relMap };

  try {
    const relsXml = await relsFile.async('text');
    const relsDoc = parser.parseFromString(relsXml, 'application/xml');
    const relNodes = Array.from(relsDoc.getElementsByTagName('*')).filter((el) => el.localName === 'Relationship');
    for (const rel of relNodes) {
      const id = rel.getAttribute('Id') || '';
      const target = rel.getAttribute('Target') || '';
      const type = rel.getAttribute('Type') || '';
      if (id && target) {
        const resolved = normalizeZipPath(baseDir, target);
        relMap.set(id, resolved);
        if (type.includes('notesSlide')) notesPath = resolved;
        if (type.includes('slideLayout')) layoutPath = resolved;
        if (type.includes('slideMaster')) masterPath = resolved;
      }
    }
  } catch {}
  return { relMap, layoutPath, masterPath, notesPath };
}

function getPlaceholderKey(ph: Element | undefined): string[] {
  if (!ph) return [];
  const type = (ph.getAttribute('type') || '').toLowerCase();
  const idx = ph.getAttribute('idx') || '';
  const keys: string[] = [];
  if (type && idx) keys.push(`${type}:${idx}`);
  if (type) keys.push(`type:${type}`);
  if (idx) keys.push(`idx:${idx}`);
  if (!type && !idx) keys.push('type:body');
  return keys;
}

function classifyTxStyle(phType: string): 'title' | 'body' | 'other' {
  if (phType === 'title' || phType === 'ctrtitle' || phType === 'subtitle') return 'title';
  if (phType === 'body' || phType === 'obj' || phType === 'tbl' || phType === 'chart' || phType === 'pic') return 'body';
  return 'other';
}

function collectPlaceholders(doc: Document): Map<string, PlaceholderTemplate> {
  const map = new Map<string, PlaceholderTemplate>();
  const spTree = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'spTree');
  if (!spTree) return map;

  const sps = Array.from(spTree.getElementsByTagName('*')).filter(
    (el) => el.localName === 'sp' && !isInsideAlternateFallback(el, spTree)
  );
  for (const sp of sps) {
    const nvSpPr = directChild(sp, 'nvSpPr');
    const nvPr = directChild(nvSpPr, 'nvPr');
    const ph = directChild(nvPr, 'ph');
    if (!ph) continue;
    const phType = (ph.getAttribute('type') || '').toLowerCase();
    const tpl: PlaceholderTemplate = {
      key: getPlaceholderKey(ph)[0] || 'type:body',
      box: parseRawBoxFromNode(sp, []) || undefined,
      spPr: directChild(sp, 'spPr'),
      bodyPr: directChild(directChild(sp, 'txBody'), 'bodyPr'),
      lstStyle: directChild(directChild(sp, 'txBody'), 'lstStyle'),
      txStyleType: classifyTxStyle(phType),
    };
    for (const k of getPlaceholderKey(ph)) {
      if (!map.has(k)) map.set(k, tpl);
    }
  }
  return map;
}

async function parsePptxArchive(zip: JSZip, createdUrls: string[]): Promise<ParsedDeck> {
  const parser = new DOMParser();

  let slideWidthEmu = DEFAULT_SLIDE_W;
  let slideHeightEmu = DEFAULT_SLIDE_H;
  const presFile = zip.file('ppt/presentation.xml');
  if (presFile) {
    try {
      const presXml = await presFile.async('text');
      const presDoc = parser.parseFromString(presXml, 'application/xml');
      const sldSz = Array.from(presDoc.getElementsByTagName('*')).find((el) => el.localName === 'sldSz');
      const cx = parseInt(sldSz?.getAttribute('cx') || '', 10);
      const cy = parseInt(sldSz?.getAttribute('cy') || '', 10);
      if (Number.isFinite(cx) && cx > 0 && Number.isFinite(cy) && cy > 0) {
        slideWidthEmu = cx;
        slideHeightEmu = cy;
      }
    } catch {}
  }

  const theme = await parseThemeData(zip, parser);
  const themeColors = theme.colors;
  const defaultClrMap: Record<string, string> = {
    bg1: 'lt1',
    tx1: 'dk1',
    bg2: 'lt2',
    tx2: 'dk2',
    accent1: 'accent1',
    accent2: 'accent2',
    accent3: 'accent3',
    accent4: 'accent4',
    accent5: 'accent5',
    accent6: 'accent6',
    hlink: 'hlink',
    folHlink: 'folHlink',
  };

  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slideEntries.length === 0) return { slides: [], slideWidthEmu, slideHeightEmu };

  const mediaUrlCache = new Map<string, string>();
  const getMediaObjectUrl = async (zipPath: string): Promise<string | null> => {
    const exactKey = Object.keys(zip.files).find((k) => k.toLowerCase() === zipPath.toLowerCase());
    if (!exactKey) return null;
    if (mediaUrlCache.has(exactKey)) return mediaUrlCache.get(exactKey)!;
    const fileObj = zip.file(exactKey);
    if (!fileObj) return null;
    const ext = exactKey.split('.').pop()?.toLowerCase() || '';
    if (!['png', 'jpg', 'jpeg', 'jfif', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) return null;
    const blobData = await fileObj.async('arraybuffer');
    const blob = new Blob([blobData], { type: getMimeFromMediaPath(exactKey) });
    const objUrl = URL.createObjectURL(blob);
    createdUrls.push(objUrl);
    mediaUrlCache.set(exactKey, objUrl);
    return objUrl;
  };

  const extractBgFromDoc = async (
    doc: Document,
    relMap: Map<string, string>,
    clrMap: Record<string, string>
  ): Promise<{ color?: string; gradient?: string; image?: string }> => {
    const bgNode = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'bg');
    if (!bgNode) return {};
    const blip = Array.from(bgNode.getElementsByTagName('*')).find((el) => el.localName === 'blip');
    if (blip) {
      const rId =
        blip.getAttribute('r:embed') ||
        blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
        '';
      if (rId && relMap.has(rId)) {
        const bgImg = await getMediaObjectUrl(relMap.get(rId)!);
        if (bgImg) return { image: bgImg };
      }
    }
    const bgPr = directChild(bgNode, 'bgPr');
    const bgRef = directChild(bgNode, 'bgRef');
    const fill = parseFillFromSpPr(bgPr, themeColors, clrMap);
    if (fill.fillCss || fill.fillColor) {
      return {
        color: fill.fillColor,
        gradient: fill.fillCss && fill.fillCss.startsWith('linear-gradient') ? fill.fillCss : undefined,
      };
    }
    const refColor = parseColorFromContainer(bgRef, themeColors, clrMap);
    return { color: refColor };
  };

  const slides: ParsedSlide[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const slidePath = slideEntries[i];
    const slideNum = slidePath.match(/slide(\d+)\.xml/i)?.[1] || String(i + 1);
    const xmlStr = await zip.file(slidePath)!.async('text');
    const doc = parser.parseFromString(xmlStr, 'application/xml');

    const { relMap, layoutPath, notesPath } = await readRelsMap(
      zip,
      parser,
      `ppt/slides/_rels/slide${slideNum}.xml.rels`,
      'ppt/slides/'
    );

    let layoutDoc: Document | null = null;
    let layoutRelMap = new Map<string, string>();
    let masterDoc: Document | null = null;
    let masterRelMap = new Map<string, string>();
    let activeClrMap = { ...defaultClrMap };

    if (layoutPath && zip.file(layoutPath)) {
      try {
        const layoutXml = await zip.file(layoutPath)!.async('text');
        layoutDoc = parser.parseFromString(layoutXml, 'application/xml');
        const layoutFileName = layoutPath.split('/').pop()!;
        const layoutDir = layoutPath.slice(0, layoutPath.length - layoutFileName.length);
        const layoutRels = await readRelsMap(zip, parser, `${layoutDir}_rels/${layoutFileName}.rels`, layoutDir);
        layoutRelMap = layoutRels.relMap;

        if (layoutRels.masterPath && zip.file(layoutRels.masterPath)) {
          const masterXml = await zip.file(layoutRels.masterPath)!.async('text');
          masterDoc = parser.parseFromString(masterXml, 'application/xml');
          const masterFileName = layoutRels.masterPath.split('/').pop()!;
          const masterDir = layoutRels.masterPath.slice(0, layoutRels.masterPath.length - masterFileName.length);
          const masterRels = await readRelsMap(zip, parser, `${masterDir}_rels/${masterFileName}.rels`, masterDir);
          masterRelMap = masterRels.relMap;
        }
      } catch {}
    }

    if (masterDoc) activeClrMap = readClrMap(masterDoc, activeClrMap);
    if (layoutDoc) activeClrMap = readClrMap(layoutDoc, activeClrMap);
    activeClrMap = readClrMap(doc, activeClrMap);

    let bgInfo = await extractBgFromDoc(doc, relMap, activeClrMap);
    if (!bgInfo.color && !bgInfo.gradient && !bgInfo.image && layoutDoc) {
      bgInfo = await extractBgFromDoc(layoutDoc, layoutRelMap, activeClrMap);
    }
    if (!bgInfo.color && !bgInfo.gradient && !bgInfo.image && masterDoc) {
      bgInfo = await extractBgFromDoc(masterDoc, masterRelMap, activeClrMap);
    }

    const masterPlaceholders = masterDoc ? collectPlaceholders(masterDoc) : new Map<string, PlaceholderTemplate>();
    const layoutPlaceholders = layoutDoc ? collectPlaceholders(layoutDoc) : new Map<string, PlaceholderTemplate>();
    const masterTxStyles = masterDoc
      ? Array.from(masterDoc.getElementsByTagName('*')).find((el) => el.localName === 'txStyles')
      : undefined;

    let title = '';
    const paragraphs: string[] = [];
    const images: string[] = [];
    const elements: SlideVisualElement[] = [];

    const parseTreeElements = async (
      container: Element,
      currentRelMap: Map<string, string>,
      transforms: EmuTransform[],
      options?: { decorativeOnly?: boolean; collectText?: boolean }
    ) => {
      for (const node of Array.from(container.children)) {
        if (node.localName === 'Fallback') continue;
        if (node.localName === 'AlternateContent') {
          const choice = directChild(node, 'Choice');
          if (choice) await parseTreeElements(choice, currentRelMap, transforms, options);
          continue;
        }
        if (node.localName === 'grpSp') {
          const grpSpPr = directChild(node, 'grpSpPr');
          const xfrm = directChild(grpSpPr, 'xfrm');
          const off = directChild(xfrm, 'off');
          const ext = directChild(xfrm, 'ext');
          const chOff = directChild(xfrm, 'chOff');
          const chExt = directChild(xfrm, 'chExt');
          if (xfrm && off && ext) {
            const grpTransform: EmuTransform = {
              offX: parseInt(off.getAttribute('x') || '0', 10) || 0,
              offY: parseInt(off.getAttribute('y') || '0', 10) || 0,
              extX: parseInt(ext.getAttribute('cx') || '0', 10) || 1,
              extY: parseInt(ext.getAttribute('cy') || '0', 10) || 1,
              chOffX: parseInt(chOff?.getAttribute('x') || '0', 10) || 0,
              chOffY: parseInt(chOff?.getAttribute('y') || '0', 10) || 0,
              chExtX: parseInt(chExt?.getAttribute('cx') || ext.getAttribute('cx') || '1', 10) || 1,
              chExtY: parseInt(chExt?.getAttribute('cy') || ext.getAttribute('cy') || '1', 10) || 1,
            };
            await parseTreeElements(node, currentRelMap, [...transforms, grpTransform], options);
          } else {
            await parseTreeElements(node, currentRelMap, transforms, options);
          }
          continue;
        }

        if (node.localName === 'pic') {
          const nvPicPr = directChild(node, 'nvPicPr');
          const ph = directChild(directChild(nvPicPr, 'nvPr'), 'ph');
          if (options?.decorativeOnly && ph) continue;

          const blip = Array.from(node.getElementsByTagName('*')).find(
            (el) => el.localName === 'blip' && !isInsideAlternateFallback(el, node)
          );
          const rId =
            blip?.getAttribute('r:embed') ||
            blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
            blip?.getAttribute('r:link');
          if (rId && currentRelMap.has(rId)) {
            const mediaUrl = await getMediaObjectUrl(currentRelMap.get(rId)!);
            if (mediaUrl) {
              if (!options?.decorativeOnly && !images.includes(mediaUrl)) images.push(mediaUrl);
              const box = parseRawBoxFromNode(node, transforms);
              if (box) {
                elements.push({ kind: 'image', ...box, url: mediaUrl });
              }
            }
          }
          continue;
        }

        if (node.localName === 'graphicFrame') {
          if (options?.decorativeOnly) continue;
          const tableEl = Array.from(node.getElementsByTagName('*')).find(
            (el) => el.localName === 'tbl' && !isInsideAlternateFallback(el, node)
          );
          if (tableEl) {
            const tblGrid = directChild(tableEl, 'tblGrid');
            const gridCols = directChildren(tblGrid, 'gridCol').map((c) => parseInt(c.getAttribute('w') || '0', 10) || 1);
            const gridTotal = gridCols.reduce((a, b) => a + b, 0);
            const colWidthsPct = gridTotal > 0 ? gridCols.map((w) => (w / gridTotal) * 100) : undefined;

            const trs = directChildren(tableEl, 'tr');
            const tableRows: TableCellData[][] = [];
            for (const tr of trs) {
              const cells: TableCellData[] = [];
              for (const tc of directChildren(tr, 'tc')) {
                const tcPr = directChild(tc, 'tcPr');
                const cellFill = parseFillFromSpPr(tcPr, themeColors, activeClrMap);
                const paras = parseParagraphsStyled(tc, themeColors, activeClrMap);
                const cellText = paras.map((p) => p.text).join('\n');
                const anchor = tcPr?.getAttribute('anchor');
                cells.push({
                  text: cellText,
                  paragraphs: paras,
                  fillColor: cellFill.fillColor,
                  colSpan: parseInt(tc.getAttribute('gridSpan') || '1', 10) || 1,
                  rowSpan: parseInt(tc.getAttribute('rowSpan') || '1', 10) || 1,
                  vAlign: anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top',
                });
              }
              if (cells.length > 0) {
                tableRows.push(cells);
                const rowText = cells.map((c) => c.text).filter(Boolean).join('  |  ');
                if (rowText) paragraphs.push(rowText);
              }
            }
            const box = parseRawBoxFromNode(node, transforms);
            if (tableRows.length > 0 && box) {
              elements.push({ kind: 'table', ...box, colWidthsPct, rows: tableRows });
            }
          }
          continue;
        }

        if (node.localName === 'sp' || node.localName === 'cxnSp') {
          const nvSpPr = directChild(node, 'nvSpPr') || directChild(node, 'nvCxnSpPr');
          const ph = directChild(directChild(nvSpPr, 'nvPr'), 'ph');
          if (options?.decorativeOnly && ph) continue;

          const phType = (ph?.getAttribute('type') || '').toLowerCase();
          if (phType === 'sldnum' || phType === 'dt' || phType === 'ftr') {
            if (options?.decorativeOnly) continue;
          }

          const phKeys = getPlaceholderKey(ph);
          let layoutPh: PlaceholderTemplate | undefined;
          let masterPh: PlaceholderTemplate | undefined;
          for (const k of phKeys) {
            if (!layoutPh && layoutPlaceholders.has(k)) layoutPh = layoutPlaceholders.get(k);
            if (!masterPh && masterPlaceholders.has(k)) masterPh = masterPlaceholders.get(k);
          }

          const box = parseRawBoxFromNode(node, transforms) || layoutPh?.box || masterPh?.box || null;
          if (!box) continue;

          const spPr = directChild(node, 'spPr');
          const ownFill = parseFillFromSpPr(spPr, themeColors, activeClrMap);
          const layoutFill = ownFill.explicitNoFill || ownFill.fillCss ? {} : parseFillFromSpPr(layoutPh?.spPr, themeColors, activeClrMap);
          const masterFill = ownFill.explicitNoFill || ownFill.fillCss || layoutFill.fillCss ? {} : parseFillFromSpPr(masterPh?.spPr, themeColors, activeClrMap);

          const styleNode = directChild(node, 'style');
          const styleFillRef = directChild(styleNode, 'fillRef');
          const styleFillColor =
            !ownFill.explicitNoFill &&
            !ownFill.fillCss &&
            !layoutFill.fillCss &&
            !masterFill.fillCss &&
            styleFillRef?.getAttribute('idx') !== '0'
              ? parseColorFromContainer(styleFillRef, themeColors, activeClrMap)
              : undefined;

          const fillCss = ownFill.explicitNoFill
            ? undefined
            : ownFill.fillCss || layoutFill.fillCss || masterFill.fillCss || styleFillColor;
          const fillColor = ownFill.explicitNoFill
            ? undefined
            : ownFill.fillColor || layoutFill.fillColor || masterFill.fillColor || styleFillColor;

          const ln = directChild(spPr, 'ln') || directChild(layoutPh?.spPr, 'ln');
          const lnNoFill = Boolean(directChild(ln, 'noFill'));
          const borderColor = lnNoFill
            ? undefined
            : parseColorFromContainer(directChild(ln, 'solidFill'), themeColors, activeClrMap) ||
              (directChild(styleNode, 'lnRef')?.getAttribute('idx') !== '0'
                ? parseColorFromContainer(directChild(styleNode, 'lnRef'), themeColors, activeClrMap)
                : undefined);
          const lnWidthEmu = parseInt(ln?.getAttribute('w') || '', 10);
          const borderWidthPx = Number.isFinite(lnWidthEmu) && lnWidthEmu > 0 ? Math.max(1, Math.min(8, (lnWidthEmu / EMU_PER_INCH) * 96)) : undefined;

          const prstGeom = directChild(spPr, 'prstGeom') || directChild(layoutPh?.spPr, 'prstGeom');
          const shapeType = prstGeom?.getAttribute('prst') || undefined;

          const txBody = directChild(node, 'txBody');
          const bodyPr = directChild(txBody, 'bodyPr') || layoutPh?.bodyPr || masterPh?.bodyPr;
          const anchor = bodyPr?.getAttribute('anchor');
          const vAlign: 'top' | 'middle' | 'bottom' =
            anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';

          const toPx = (raw: string | null | undefined, def: number) => {
            const v = parseInt(raw || '', 10);
            return Number.isFinite(v) ? Math.max(0, Math.round((v / EMU_PER_INCH) * 96)) : def;
          };
          const padLeftPx = toPx(bodyPr?.getAttribute('lIns'), 8);
          const padRightPx = toPx(bodyPr?.getAttribute('rIns'), 8);
          const padTopPx = toPx(bodyPr?.getAttribute('tIns'), 4);
          const padBottomPx = toPx(bodyPr?.getAttribute('bIns'), 4);

          const normAutofit = directChild(bodyPr, 'normAutofit');
          const fontScaleAttr = parseInt(normAutofit?.getAttribute('fontScale') || '', 10);
          const fontScale = Number.isFinite(fontScaleAttr) && fontScaleAttr > 0 ? fontScaleAttr / 100000 : 1;

          const fontRef = directChild(styleNode, 'fontRef');
          const shapeStyleColor = parseColorFromContainer(fontRef, themeColors, activeClrMap);

          const txStyleName = ph
            ? classifyTxStyle(phType) === 'title'
              ? 'titleStyle'
              : classifyTxStyle(phType) === 'body'
              ? 'bodyStyle'
              : 'otherStyle'
            : 'otherStyle';
          const masterTxStyle = masterTxStyles ? directChild(masterTxStyles, txStyleName) : undefined;

          const isTitleShape = phType === 'title' || phType === 'ctrtitle';
          const styledParas = options?.decorativeOnly
            ? []
            : parseParagraphsStyled(node, themeColors, activeClrMap, {
                isTitle: isTitleShape,
                shapeStyleColor,
                lstStyle: layoutPh?.lstStyle || masterPh?.lstStyle,
                masterTxStyle,
                themeFontHeading: theme.headingFont,
                themeFontBody: theme.bodyFont,
              });

          if (!options?.decorativeOnly && styledParas.length > 0) {
            const lines = styledParas.map((p) => p.text);
            if (!title && isTitleShape) {
              title = lines.join(' ');
            } else if (phType !== 'sldnum') {
              paragraphs.push(...lines);
            }
          }

          if (styledParas.length > 0 || fillCss || borderColor) {
            elements.push({
              kind: 'textbox',
              ...box,
              fillCss,
              fillColor,
              borderColor,
              borderWidthPx,
              shapeType,
              vAlign,
              padLeftPx,
              padTopPx,
              padRightPx,
              padBottomPx,
              fontScale,
              paragraphs: styledParas,
              isTitle: isTitleShape,
            });
          }
        }
      }
    };

    const slideShowMaster = doc.documentElement.getAttribute('showMasterSp') !== '0';
    const layoutShowMaster = layoutDoc?.documentElement.getAttribute('showMasterSp') !== '0';

    if (masterDoc && slideShowMaster && layoutShowMaster) {
      const mSpTree = Array.from(masterDoc.getElementsByTagName('*')).find((el) => el.localName === 'spTree');
      if (mSpTree) {
        await parseTreeElements(mSpTree, masterRelMap, [], { decorativeOnly: true });
      }
    }
    if (layoutDoc && slideShowMaster) {
      const lSpTree = Array.from(layoutDoc.getElementsByTagName('*')).find((el) => el.localName === 'spTree');
      if (lSpTree) {
        await parseTreeElements(lSpTree, layoutRelMap, [], { decorativeOnly: true });
      }
    }

    const spTree = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'spTree');
    if (spTree) {
      await parseTreeElements(spTree, relMap, [], { decorativeOnly: false, collectText: true });
    }

    const allBlips = Array.from(doc.getElementsByTagName('*')).filter(
      (el) => el.localName === 'blip' && !isInsideAlternateFallback(el, doc.documentElement)
    );
    for (const blip of allBlips) {
      const rId =
        blip.getAttribute('r:embed') ||
        blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
        blip.getAttribute('r:link');
      if (rId && relMap.has(rId)) {
        const mediaUrl = await getMediaObjectUrl(relMap.get(rId)!);
        if (mediaUrl && !images.includes(mediaUrl) && mediaUrl !== bgInfo.image) {
          images.push(mediaUrl);
        }
      }
    }

    if (!title && paragraphs.length > 0) {
      title = paragraphs.shift() || '';
    }

    let notes = '';
    const fallbackNotesPath = notesPath || `ppt/notesSlides/notesSlide${slideNum}.xml`;
    const notesFile = zip.file(fallbackNotesPath);
    if (notesFile) {
      try {
        const notesXml = await notesFile.async('text');
        const notesDoc = parser.parseFromString(notesXml, 'application/xml');
        const noteLines = extractXmlTextRuns(notesDoc.documentElement).filter((line) => line !== slideNum);
        notes = noteLines.join('\n');
      } catch {}
    }

    slides.push({
      index: i + 1,
      title,
      paragraphs,
      images,
      notes,
      bgColor: bgInfo.color || resolveSchemeColor('bg1', themeColors, activeClrMap) || '#ffffff',
      bgGradient: bgInfo.gradient,
      bgImage: bgInfo.image,
      elements,
    });
  }

  return { slides, slideWidthEmu, slideHeightEmu };
}

async function parseOdpArchive(zip: JSZip, createdUrls: string[]): Promise<ParsedDeck> {
  const contentFile = zip.file('content.xml');
  if (!contentFile) return { slides: [], slideWidthEmu: DEFAULT_SLIDE_W, slideHeightEmu: DEFAULT_SLIDE_H };
  const xmlStr = await contentFile.async('text');
  const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const pages = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'page');

  const slides: ParsedSlide[] = [];
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const lines: string[] = [];
    const textEls = Array.from(page.getElementsByTagName('*')).filter(
      (el) => el.localName === 'p' || el.localName === 'h'
    );
    for (const el of textEls) {
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt && !lines.includes(txt)) lines.push(txt);
    }

    const images: string[] = [];
    const imgEls = Array.from(page.getElementsByTagName('*')).filter((el) => el.localName === 'image');
    for (const imgEl of imgEls) {
      const href =
        imgEl.getAttribute('xlink:href') ||
        imgEl.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ||
        '';
      if (href && zip.file(href)) {
        const ext = href.split('.').pop()?.toLowerCase() || '';
        if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) {
          const buf = await zip.file(href)!.async('arraybuffer');
          const url = URL.createObjectURL(new Blob([buf], { type: getMimeFromMediaPath(href) }));
          createdUrls.push(url);
          images.push(url);
        }
      }
    }

    const title = lines.shift() || '';
    slides.push({
      index: i + 1,
      title,
      paragraphs: lines,
      images,
      notes: '',
      elements: [],
    });
  }
  return { slides, slideWidthEmu: DEFAULT_SLIDE_W, slideHeightEmu: DEFAULT_SLIDE_H };
}

function extractLegacyPptTextSlides(buf: ArrayBuffer): ParsedDeck {
  const bytes = new Uint8Array(buf);
  const candidates: string[] = [];

  let current = '';
  for (let i = 0; i + 1 < Math.min(bytes.length, 4 * 1024 * 1024); i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    const isReadable =
      code === 0x0a ||
      code === 0x0d ||
      code === 0x20 ||
      (code >= 0x21 && code <= 0x7e) ||
      (code >= 0x00c0 && code <= 0x1ef9) ||
      (code >= 0x4e00 && code <= 0x9fff);

    if (isReadable) {
      current += code === 0x0d ? '\n' : String.fromCharCode(code);
    } else {
      if (current.trim().length >= 5 && /[a-zA-Z0-9\u00C0-\u1EF9]/.test(current)) {
        const clean = current.replace(/\s+/g, ' ').trim();
        if (!/^Root Entry|PowerPoint Document|Current User|Pictures|SummaryInformation/i.test(clean)) {
          candidates.push(clean);
        }
      }
      current = '';
    }
  }

  const deduped = Array.from(new Set(candidates)).filter((s) => s.length >= 4 && s.length <= 500);
  if (deduped.length === 0) return { slides: [], slideWidthEmu: DEFAULT_SLIDE_W, slideHeightEmu: DEFAULT_SLIDE_H };

  const chunkSize = 6;
  const slides: ParsedSlide[] = [];
  for (let i = 0; i < deduped.length; i += chunkSize) {
    const group = deduped.slice(i, i + chunkSize);
    slides.push({
      index: slides.length + 1,
      title: group[0] || '',
      paragraphs: group.slice(1),
      images: [],
      notes: '',
      elements: [],
    });
  }
  return { slides, slideWidthEmu: DEFAULT_SLIDE_W, slideHeightEmu: DEFAULT_SLIDE_H };
}

function isLightColor(color?: string): boolean {
  if (!color) return false;
  if (color.startsWith('#') && color.length >= 7) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58;
  }
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (m) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.58;
  }
  return false;
}

export const PresentationFilePreview: React.FC<PresentationFilePreviewProps> = ({
  src,
  fileId,
  fileName,
  fileSize,
  onDownload,
  maxHeightClass = 'h-full',
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [slides, setSlides] = useState<ParsedSlide[]>([]);
  const [slideDimsEmu, setSlideDimsEmu] = useState<{ w: number; h: number }>({ w: DEFAULT_SLIDE_W, h: DEFAULT_SLIDE_H });
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isLegacyExtracted, setIsLegacyExtracted] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [showNotes, setShowNotes] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'visual' | 'outline' | 'office'>('visual');
  const [copied, setCopied] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [zoomFactor, setZoomFactor] = useState<number>(1);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 960, h: 540 });

  const officeOnline = useMemo(() => getOfficeOnlineEmbedUrl(src, fileName), [src, fileName]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const measure = () => {
      const cs = window.getComputedStyle(el);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const w = Math.max(0, el.clientWidth - padX);
      const h = Math.max(0, el.clientHeight - padY);
      if (w > 0 && h > 0) {
        setViewportSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);

    let removeDprListener: (() => void) | null = null;
    const watchDpr = () => {
      removeDprListener?.();
      if (typeof window.matchMedia !== 'function') return;
      const dpr = window.devicePixelRatio || 1;
      const mql = window.matchMedia(`(resolution: ${dpr}dppx)`);
      const onChange = () => {
        measure();
        watchDpr();
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange);
        removeDprListener = () => mql.removeEventListener('change', onChange);
      }
    };
    watchDpr();

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      removeDprListener?.();
    };
  }, [loading, slides.length, viewMode, showGrid, showNotes, currentIndex, isFullscreen]);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    const controller = new AbortController();

    const loadPresentation = async () => {
      setLoading(true);
      setError(null);
      setSlides([]);
      setCurrentIndex(0);
      setZoomFactor(1);
      setIsLegacyExtracted(false);

      try {
        const blob = await loadPreviewFileBlob({
          src,
          fileId,
          fileName,
          fileSize,
          maxBytes: MAX_PRESENTATION_BYTES,
          signal: controller.signal,
        });
        const buffer = await blob.arrayBuffer();
        if (cancelled) return;

        const header = new Uint8Array(buffer.slice(0, 4));
        const isZip = header[0] === 0x50 && header[1] === 0x4b;

        let deck: ParsedDeck;
        let legacyMode = false;

        if (isZip) {
          const zip = await JSZip.loadAsync(buffer);
          const lowerName = fileName.toLowerCase();
          if (lowerName.endsWith('.odp') || zip.file('content.xml')) {
            deck = await parseOdpArchive(zip, createdUrls);
          } else {
            deck = await parsePptxArchive(zip, createdUrls);
          }
        } else {
          legacyMode = true;
          deck = extractLegacyPptTextSlides(buffer);
        }

        if (cancelled) return;

        if (deck.slides.length === 0) {
          throw new Error(
            legacyMode
              ? pick(
                  'Định dạng .PPT cũ dạng nhị phân không hỗ trợ giải mã trực tiếp. Hãy bấm "Tải về" để mở bằng PowerPoint hoặc WPS.',
                  'Legacy binary .PPT format cannot be decoded directly in browser. Click "Download" to open in PowerPoint.',
                  '旧版二进制 .PPT 格式暂不支持直接预览，请点击“下载”在 PowerPoint 中打开。'
                )
              : pick(
                  'Không tìm thấy trang chiếu nào bên trong tệp trình chiếu này.',
                  'No slides found inside this presentation file.',
                  '此演示文稿中未找到幻灯片。'
                )
          );
        }

        const hasVisualElements = deck.slides.some((s) => s.elements.length > 0);
        setSlides(deck.slides);
        setSlideDimsEmu({
          w: Math.max(1000000, deck.slideWidthEmu),
          h: Math.max(1000000, deck.slideHeightEmu),
        });
        setIsLegacyExtracted(legacyMode);
        setViewMode(hasVisualElements && !legacyMode ? 'visual' : 'outline');
        setLoading(false);
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(
          err?.message ||
            pick('Không thể đọc tệp trình chiếu.', 'Failed to read presentation file.', '无法读取演示文稿。')
        );
        setLoading(false);
      }
    };

    void loadPresentation();

    return () => {
      cancelled = true;
      controller.abort();
      for (const url of createdUrls) {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }
    };
  }, [src, fileId, fileName, fileSize, reloadTick]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setCurrentIndex((prev) => Math.min(slides.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length]);

  const activeSlide = slides[currentIndex] || null;
  const slideCopyText = useMemo(() => {
    if (!activeSlide) return '';
    return [activeSlide.title, ...activeSlide.paragraphs].filter(Boolean).join('\n');
  }, [activeSlide]);

  const handleCopySlide = async () => {
    if (!slideCopyText) return;
    try {
      await navigator.clipboard.writeText(slideCopyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const toggleFullscreen = async () => {
    const target = rootRef.current;
    if (!target) return;
    try {
      if (!document.fullscreenElement) {
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  };

  if (loading) {
    return (
      <div className="w-full h-full min-h-[280px] py-12 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
        <p className="text-xs sm:text-sm font-medium">
          {pick('Đang giải mã các trang chiếu...', 'Decoding presentation slides...', '正在解析幻灯片...')}
        </p>
      </div>
    );
  }

  if (error || !activeSlide) {
    return (
      <div className="w-full max-w-md mx-auto py-8 px-4 flex flex-col items-center text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center text-orange-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-bold text-white break-all">{fileName}</h4>
        <p className="text-xs text-slate-400 leading-relaxed">{error}</p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setReloadTick((v) => v + 1)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{pick('Thử lại', 'Retry', '重试')}</span>
          </button>
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pick('Tải tệp về máy', 'Download file', '下载文件')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Exact 96 DPI natural pixel dimensions of the slide so 1pt = 1.3333px matches PowerPoint 1:1
  const slidePxW = Math.max(480, Math.round((slideDimsEmu.w / EMU_PER_INCH) * 96));
  const slidePxH = Math.max(320, Math.round((slideDimsEmu.h / EMU_PER_INCH) * 96));
  const availW = Math.max(160, viewportSize.w - 4);
  const availH = Math.max(120, viewportSize.h - 4);
  const fitScale = Math.max(0.15, Math.min(availW / slidePxW, availH / slidePxH));
  const effectiveScale = fitScale * zoomFactor;
  const scaledW = Math.max(1, Math.floor(slidePxW * effectiveScale));
  const scaledH = Math.max(1, Math.floor(slidePxH * effectiveScale));

  const slideBgHex = activeSlide.bgColor || '#ffffff';
  const hasExplicitLightSlide =
    activeSlide.elements.length > 0 && !activeSlide.bgImage && isLightColor(slideBgHex);

  return (
    <div
      ref={rootRef}
      className={`w-full flex flex-col gap-2.5 flex-1 min-h-0 ${
        isFullscreen ? 'bg-slate-950 p-3 sm:p-5 h-screen' : maxHeightClass
      }`}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-800 text-xs shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Presentation className="w-4 h-4 text-orange-400 shrink-0" />
          <span className="font-semibold text-white">
            {pick('Trang', 'Slide', '幻灯片')} {activeSlide.index} / {slides.length}
          </span>
          {fileSize ? (
            <span className="hidden sm:inline text-[11px] text-slate-400 font-mono">
              · {formatFileSize(fileSize)}
            </span>
          ) : null}
          {isLegacyExtracted && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]">
              {pick('Văn bản .PPT', 'Extracted .PPT', '提取的 .PPT')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {viewMode === 'visual' && activeSlide.elements.length > 0 && !showGrid && (
            <div className="flex items-center gap-0.5 bg-slate-800/90 border border-slate-700 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setZoomFactor((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                title={pick('Thu nhỏ', 'Zoom out', '缩小')}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomFactor(1)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                  zoomFactor === 1 ? 'text-orange-300 font-bold' : 'text-slate-300 hover:text-white'
                }`}
                title={pick('Vừa khít màn hình', 'Fit screen', '适应屏幕')}
              >
                {zoomFactor === 1 ? pick('Vừa', 'Fit', '适应') : `${Math.round(zoomFactor * 100)}%`}
              </button>
              <button
                type="button"
                onClick={() => setZoomFactor((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
                className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                title={pick('Phóng to', 'Zoom in', '放大')}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoomFactor !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoomFactor(1)}
                  className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
                  title={pick('Đặt lại co dãn', 'Reset fit', '重置缩放')}
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {activeSlide.elements.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setShowGrid(false);
                setViewMode((m) => (m === 'visual' ? 'outline' : 'visual'));
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                viewMode === 'visual'
                  ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title={viewMode === 'visual' ? pick('Xem dạng chữ gọn', 'Outline view', '大纲视图') : pick('Xem bố cục Slide', 'Visual Slide view', '幻灯片视图')}
            >
              {viewMode === 'visual' ? <List className="w-3.5 h-3.5" /> : <LayoutTemplate className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {viewMode === 'visual' ? pick('Dạng chữ', 'Outline', '大纲') : pick('Bố cục Slide', 'Slide', '幻灯片')}
              </span>
            </button>
          )}

          {officeOnline.available && (
            <button
              type="button"
              onClick={() => {
                setShowGrid(false);
                setViewMode((m) => (m === 'office' ? (activeSlide.elements.length > 0 ? 'visual' : 'outline') : 'office'));
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                viewMode === 'office'
                  ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Office Online</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
              showGrid
                ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
            }`}
            title={pick('Danh sách trang chiếu', 'All slides', '所有幻灯片')}
          >
            <Grid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pick('Tất cả trang', 'Slides', '全部')}</span>
          </button>

          {activeSlide.notes && (
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                showNotes
                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
              title={pick('Ghi chú diễn giả', 'Speaker notes', '演讲者备注')}
            >
              <StickyNote className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{pick('Ghi chú', 'Notes', '备注')}</span>
            </button>
          )}

          {slideCopyText && (
            <button
              type="button"
              onClick={handleCopySlide}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
              title={pick('Sao chép chữ trang này', 'Copy slide text', '复制本页文字')}
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {copied ? pick('Đã chép', 'Copied', '已复制') : pick('Chép chữ', 'Copy', '复制')}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title={isFullscreen ? pick('Thoát toàn màn hình', 'Exit fullscreen', '退出全屏') : pick('Toàn màn hình', 'Fullscreen', '全屏')}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{pick('Tải về', 'Download', '下载')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === 'office' && officeOnline.embedUrl ? (
        <div className="w-full flex-1 min-h-[380px] rounded-2xl overflow-hidden border border-slate-800 bg-white">
          <iframe src={officeOnline.embedUrl} title={fileName} className="w-full h-full border-0" />
        </div>
      ) : showGrid ? (
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 p-1 modal-scrollable clsend-enter">
          {slides.map((s, idx) => (
            <button
              key={s.index}
              type="button"
              onClick={() => {
                setCurrentIndex(idx);
                setShowGrid(false);
              }}
              className={`clsend-card-interactive text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between min-h-[120px] ${
                idx === currentIndex
                  ? 'bg-slate-800 border-orange-500/70 ring-2 ring-orange-500/20'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="space-y-1">
                <span className="inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-orange-400 font-bold">
                  #{s.index}
                </span>
                <p className="text-xs font-bold text-white line-clamp-2">
                  {s.title || pick(`Trang chiếu ${s.index}`, `Slide ${s.index}`, `第 ${s.index} 页`)}
                </p>
                {s.paragraphs[0] && <p className="text-[10px] text-slate-400 line-clamp-2">{s.paragraphs[0]}</p>}
              </div>
              {s.images.length > 0 && (
                <div className="mt-2 h-14 rounded-lg overflow-hidden border border-slate-700/60 bg-slate-950">
                  <img src={s.images[0]} alt="" className="w-full h-full object-cover" />
                </div>
              )}
            </button>
          ))}
        </div>
      ) : viewMode === 'visual' && activeSlide.elements.length > 0 ? (
        <div className="relative flex-1 min-h-0 flex flex-col gap-2">
          {/* Responsive Fit-to-Screen Viewport Container */}
          <div
            ref={viewportRef}
            className="relative flex-1 min-h-[240px] w-full rounded-2xl border border-slate-800/90 bg-slate-950/90 flex overflow-auto p-2 sm:p-3 modal-scrollable"
          >
            <div
              className="relative shrink-0 m-auto shadow-2xl rounded-xl overflow-hidden"
              style={{
                width: `${scaledW}px`,
                height: `${scaledH}px`,
              }}
            >
              {/* True-proportion fixed coordinate PowerPoint canvas scaled uniformly */}
              <div
                key={`v_${activeSlide.index}`}
                className="relative select-text overflow-hidden"
                style={{
                  width: `${slidePxW}px`,
                  height: `${slidePxH}px`,
                  transform: `scale(${effectiveScale})`,
                  transformOrigin: 'top left',
                  backgroundColor: slideBgHex,
                  backgroundImage: activeSlide.bgImage
                    ? `url(${activeSlide.bgImage})`
                    : activeSlide.bgGradient || undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                {activeSlide.elements.map((el, idx) => {
                  const xPx = (el.xEmu / EMU_PER_INCH) * 96;
                  const yPx = (el.yEmu / EMU_PER_INCH) * 96;
                  const wPx = (el.wEmu / EMU_PER_INCH) * 96;
                  const hPx = (el.hEmu / EMU_PER_INCH) * 96;

                  if (el.kind === 'image') {
                    return (
                      <img
                        key={idx}
                        src={el.url}
                        alt={`Slide ${activeSlide.index} graphic ${idx + 1}`}
                        className="absolute object-contain pointer-events-none"
                        style={{
                          left: `${xPx}px`,
                          top: `${yPx}px`,
                          width: `${wPx}px`,
                          height: `${hPx}px`,
                          transform: el.rotationDeg ? `rotate(${el.rotationDeg}deg)` : undefined,
                          transformOrigin: 'center center',
                        }}
                      />
                    );
                  }

                  if (el.kind === 'table') {
                    return (
                      <div
                        key={idx}
                        className="absolute overflow-auto rounded border border-slate-400/60 bg-white/95 text-slate-900 shadow-sm"
                        style={{
                          left: `${xPx}px`,
                          top: `${yPx}px`,
                          width: `${wPx}px`,
                          height: `${hPx}px`,
                          fontSize: '15px',
                        }}
                      >
                        <table className="w-full h-full border-collapse text-left table-fixed">
                          {el.colWidthsPct && (
                            <colgroup>
                              {el.colWidthsPct.map((wPct, cIdx) => (
                                <col key={cIdx} style={{ width: `${wPct}%` }} />
                              ))}
                            </colgroup>
                          )}
                          <tbody>
                            {el.rows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className={
                                  rIdx === 0
                                    ? 'bg-slate-200/80 font-bold border-b border-slate-300'
                                    : 'border-b border-slate-300/70'
                                }
                              >
                                {row.map((cell, cIdx) => {
                                  const cellBg = cell.fillColor;
                                  const cellDefaultColor = cellBg
                                    ? isLightColor(cellBg)
                                      ? '#0f172a'
                                      : '#f8fafc'
                                    : '#0f172a';
                                  return (
                                    <td
                                      key={cIdx}
                                      colSpan={cell.colSpan}
                                      rowSpan={cell.rowSpan}
                                      className="px-2.5 py-1.5 border-r border-slate-300/60 last:border-r-0 break-words"
                                      style={{
                                        backgroundColor: cellBg || undefined,
                                        color: cellDefaultColor,
                                        verticalAlign: cell.vAlign || 'middle',
                                      }}
                                    >
                                      {cell.paragraphs.length > 0 ? (
                                        cell.paragraphs.map((cp, cpIdx) => (
                                          <div
                                            key={cpIdx}
                                            style={{
                                              fontSize: `${Math.max(11, (cp.fontSizePt || 12) * 1.333)}px`,
                                              fontWeight: cp.bold ? 700 : undefined,
                                              color: cp.color || cellDefaultColor,
                                              textAlign: cp.align || 'left',
                                            }}
                                          >
                                            {cp.text}
                                          </div>
                                        ))
                                      ) : (
                                        cell.text
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  const boxTextColor = el.fillColor
                    ? isLightColor(el.fillColor)
                      ? '#0f172a'
                      : '#f8fafc'
                    : hasExplicitLightSlide
                    ? '#0f172a'
                    : '#f8fafc';

                  const radius =
                    el.shapeType === 'ellipse'
                      ? '9999px'
                      : el.shapeType === 'roundRect'
                      ? '14px'
                      : el.fillCss || el.borderColor
                      ? '4px'
                      : undefined;

                  return (
                    <div
                      key={idx}
                      className="absolute flex flex-col overflow-hidden"
                      style={{
                        left: `${xPx}px`,
                        top: `${yPx}px`,
                        width: `${wPx}px`,
                        height: `${hPx}px`,
                        background: el.fillCss || undefined,
                        border: el.borderColor
                          ? `${el.borderWidthPx || 1}px solid ${el.borderColor}`
                          : undefined,
                        borderRadius: radius,
                        transform: el.rotationDeg ? `rotate(${el.rotationDeg}deg)` : undefined,
                        transformOrigin: 'center center',
                        justifyContent:
                          el.vAlign === 'middle'
                            ? 'center'
                            : el.vAlign === 'bottom'
                            ? 'flex-end'
                            : 'flex-start',
                        paddingLeft: `${el.padLeftPx ?? 8}px`,
                        paddingRight: `${el.padRightPx ?? 8}px`,
                        paddingTop: `${el.padTopPx ?? 4}px`,
                        paddingBottom: `${el.padBottomPx ?? 4}px`,
                      }}
                    >
                      {el.paragraphs.map((p, pIdx) => {
                        const basePt = p.fontSizePt || (el.isTitle ? 32 : 18);
                        const px = Math.max(10, basePt * 1.3333 * (el.fontScale || 1));
                        const marginL = p.marginLeftPt ? (p.marginLeftPt / 72) * 96 : 0;
                        const textIndent = p.indentPt ? (p.indentPt / 72) * 96 : 0;
                        return (
                          <div
                            key={pIdx}
                            className="break-words"
                            style={{
                              fontSize: `${px}px`,
                              lineHeight: p.lineHeight || 1.24,
                              textAlign: p.align || (el.isTitle ? 'center' : 'left'),
                              marginLeft: marginL ? `${marginL}px` : undefined,
                              textIndent: textIndent && p.bulletPrefix ? `${textIndent}px` : undefined,
                              marginTop: p.spaceBeforePt ? `${(p.spaceBeforePt / 72) * 96}px` : undefined,
                              marginBottom: p.spaceAfterPt ? `${(p.spaceAfterPt / 72) * 96}px` : '4px',
                            }}
                          >
                            {p.bulletPrefix && (
                              <span
                                className="mr-1.5 inline-block"
                                style={{ color: p.color || boxTextColor, fontWeight: 700 }}
                              >
                                {p.bulletPrefix}
                              </span>
                            )}
                            {p.runs.map((run, rIdx) => {
                              const runPx = run.fontSizePt
                                ? Math.max(10, run.fontSizePt * 1.3333 * (el.fontScale || 1))
                                : px;
                              return (
                                <span
                                  key={rIdx}
                                  style={{
                                    fontSize: run.fontSizePt ? `${runPx}px` : undefined,
                                    fontWeight: run.bold ? 700 : 400,
                                    fontStyle: run.italic ? 'italic' : 'normal',
                                    textDecoration: run.underline
                                      ? 'underline'
                                      : run.strike
                                      ? 'line-through'
                                      : undefined,
                                    color: run.color || p.color || boxTextColor,
                                    fontFamily: run.fontFamily || undefined,
                                    whiteSpace: 'pre-wrap',
                                  }}
                                >
                                  {run.text}
                                </span>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {showNotes && activeSlide.notes && (
            <div className="clsend-enter shrink-0 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100 leading-relaxed max-h-28 overflow-y-auto">
              <div className="text-[11px] font-bold text-amber-300 mb-1 flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5" />
                <span>{pick('Ghi chú diễn giả', 'Speaker Notes', '演讲者备注')}</span>
              </div>
              <p className="whitespace-pre-wrap select-text">{activeSlide.notes}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="relative flex-1 min-h-0 flex flex-col gap-2.5">
          {/* Clean Outline / Mobile Readable Card Stage */}
          <div
            key={`o_${activeSlide.index}`}
            className="clsend-enter relative w-full flex-1 min-h-[240px] rounded-2xl border border-slate-700/80 shadow-2xl overflow-y-auto modal-scrollable p-5 sm:p-8 flex flex-col justify-between"
            style={{
              background:
                activeSlide.bgColor && activeSlide.bgColor.toLowerCase() !== '#ffffff'
                  ? `linear-gradient(145deg, ${activeSlide.bgColor}24, #0f172a 85%)`
                  : 'linear-gradient(145deg, #131c31 0%, #0b1120 100%)',
            }}
          >
            <div className="space-y-4">
              {activeSlide.title && (
                <h3 className="text-base sm:text-xl font-extrabold text-white tracking-tight leading-snug border-b border-slate-700/60 pb-3">
                  {activeSlide.title}
                </h3>
              )}

              <div
                className={`grid gap-4 ${
                  activeSlide.images.length > 0 && activeSlide.paragraphs.length > 0
                    ? 'grid-cols-1 md:grid-cols-2 items-start'
                    : 'grid-cols-1'
                }`}
              >
                {activeSlide.paragraphs.length > 0 && (
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {activeSlide.paragraphs.map((p, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                        <span className="break-words select-text">{p}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {activeSlide.images.length > 0 && (
                  <div className={`grid gap-2.5 ${activeSlide.images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {activeSlide.images.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl overflow-hidden border border-slate-700/70 bg-slate-950/70 flex items-center justify-center p-1.5"
                      >
                        <img
                          src={imgUrl}
                          alt={`Slide ${activeSlide.index} graphic ${idx + 1}`}
                          className="max-h-72 w-auto max-w-full object-contain rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {!activeSlide.title && activeSlide.paragraphs.length === 0 && activeSlide.images.length === 0 && (
                  <div className="py-10 flex flex-col items-center justify-center text-slate-500 gap-2">
                    <FileText className="w-8 h-8 opacity-60" />
                    <span className="text-xs">
                      {pick(
                        'Trang chiếu này chỉ chứa đồ họa vector hoặc hình khối.',
                        'This slide contains vector shapes or decorative elements only.',
                        '此幻灯片仅包含矢量图形或排版元素。'
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-slate-800/70 flex items-center justify-between text-[11px] text-slate-400 font-mono">
              <span className="truncate max-w-[70%]">{fileName}</span>
              <span>
                {activeSlide.index} / {slides.length}
              </span>
            </div>
          </div>

          {showNotes && activeSlide.notes && (
            <div className="clsend-enter shrink-0 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100 leading-relaxed max-h-28 overflow-y-auto">
              <div className="text-[11px] font-bold text-amber-300 mb-1 flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5" />
                <span>{pick('Ghi chú diễn giả', 'Speaker Notes', '演讲者备注')}</span>
              </div>
              <p className="whitespace-pre-wrap select-text">{activeSlide.notes}</p>
            </div>
          )}
        </div>
      )}

      {/* Bottom Slide Stepper & Strip */}
      {slides.length > 1 && viewMode !== 'office' && (
        <div className="flex items-center justify-between gap-2 pt-0.5 shrink-0">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{pick('Trang trước', 'Prev', '上一页')}</span>
          </button>

          <div className="flex-1 flex items-center justify-center gap-1.5 overflow-x-auto py-1 px-1 no-scrollbar">
            {slides.slice(0, 30).map((s, idx) => (
              <button
                key={s.index}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  setShowGrid(false);
                }}
                className={`min-w-[28px] h-7 px-2 rounded-lg text-[11px] font-mono font-bold transition-all cursor-pointer shrink-0 ${
                  idx === currentIndex
                    ? 'bg-orange-500 text-slate-950 shadow-md scale-105'
                    : 'bg-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
              >
                {s.index}
              </button>
            ))}
            {slides.length > 30 && (
              <span className="text-[11px] text-slate-500 font-mono px-1">+{slides.length - 30}</span>
            )}
          </div>

          <button
            type="button"
            disabled={currentIndex === slides.length - 1}
            onClick={() => setCurrentIndex((prev) => Math.min(slides.length - 1, prev + 1))}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-all"
          >
            <span>{pick('Trang sau', 'Next', '下一页')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default PresentationFilePreview;
