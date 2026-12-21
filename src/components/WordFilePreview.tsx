import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { renderDocx, type DocxView } from 'ooxml-pages/docx';
import { metafileToPng } from 'ooxml-pages/metafile';
import 'ooxml-pages/docx.css';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  MoveHorizontal,
  RefreshCw,
  Search,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { formatFileSize } from '../utils/device';
import { getOfficeOnlineEmbedUrl, loadPreviewFileBlob } from '../utils/previewFileLoader';
import { OnlineDocViewerFrame } from './OnlineDocViewerFrame';

const WORD_EXTENSIONS = new Set(['docx', 'docm', 'dotx', 'dotm', 'odt', 'rtf', 'doc']);

export function isWordPreviewableFile(fileName?: string, mimeType?: string): boolean {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const cleanName = (fileName || '').split('?')[0].split('#')[0].trim();
  const ext = cleanName.includes('.') ? cleanName.split('.').pop()?.toLowerCase() || '' : '';

  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.template' ||
    mime === 'application/vnd.ms-word.document.macroenabled.12' ||
    mime === 'application/msword' ||
    mime === 'application/vnd.oasis.opendocument.text' ||
    mime === 'application/rtf' ||
    mime === 'text/rtf' ||
    mime.includes('wordprocessingml')
  ) {
    return true;
  }

  return Boolean(ext && WORD_EXTENSIONS.has(ext));
}

type WordBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'list'; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'image'; url: string; alt: string };

export interface WordFilePreviewProps {
  src?: string;
  fileId?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  onDownload?: () => void;
  maxHeightClass?: string;
}

const MAX_WORD_BYTES = 50 * 1024 * 1024;

function getImageMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'jfif') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'bmp') return 'image/bmp';
  return 'application/octet-stream';
}

async function getBlobImageSize(blob: Blob): Promise<{ w: number; h: number } | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      const size = { w: bmp.width, h: bmp.height };
      bmp.close();
      return size;
    } catch {}
  }
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const size = { w: img.naturalWidth, h: img.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(size);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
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

function extractParagraphText(p: Element): string {
  const nodes = Array.from(p.getElementsByTagName('*')).filter(
    (el) => el.localName === 't' || el.localName === 'tab' || el.localName === 'br'
  );
  let out = '';
  for (const n of nodes) {
    if (n.localName === 'tab') out += '  ';
    else if (n.localName === 'br') out += '\n';
    else out += n.textContent || '';
  }
  return out.replace(/\s+\n/g, '\n').trim();
}

async function parseDocxArchiveFallback(zip: JSZip, createdUrls: string[]): Promise<WordBlock[]> {
  const docFile = zip.file('word/document.xml');
  if (!docFile) return [];

  const relMap = new Map<string, string>();
  const relsFile = zip.file('word/_rels/document.xml.rels');
  if (relsFile) {
    try {
      const relsXml = await relsFile.async('text');
      const relDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
      const rels = Array.from(relDoc.getElementsByTagName('*')).filter((el) => el.localName === 'Relationship');
      for (const rel of rels) {
        const id = rel.getAttribute('Id') || '';
        const target = rel.getAttribute('Target') || '';
        if (id && target) {
          relMap.set(id, normalizeZipPath('word/', target));
        }
      }
    } catch {}
  }

  const imageCache = new Map<string, string>();
  const getImageUrl = async (zipPath: string): Promise<string | null> => {
    const exact = Object.keys(zip.files).find((k) => k.toLowerCase() === zipPath.toLowerCase());
    if (!exact) return null;
    if (imageCache.has(exact)) return imageCache.get(exact)!;
    const ext = exact.split('.').pop()?.toLowerCase() || '';
    if (!['png', 'jpg', 'jpeg', 'jfif', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) return null;
    const f = zip.file(exact);
    if (!f) return null;
    const ab = await f.async('arraybuffer');
    const url = URL.createObjectURL(new Blob([ab], { type: getImageMime(exact) }));
    createdUrls.push(url);
    imageCache.set(exact, url);
    return url;
  };

  const xmlStr = await docFile.async('text');
  const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const body = Array.from(xmlDoc.getElementsByTagName('*')).find((el) => el.localName === 'body');
  if (!body) return [];

  const blocks: WordBlock[] = [];

  const walkContainer = async (container: Element) => {
    for (const child of Array.from(container.children)) {
      if (child.localName === 'sdt') {
        const sdtContent = Array.from(child.children).find((el) => el.localName === 'sdtContent');
        if (sdtContent) await walkContainer(sdtContent);
        continue;
      }
      if (child.localName === 'p') {
        const blips = Array.from(child.getElementsByTagName('*')).filter(
          (el) => el.localName === 'blip' || el.localName === 'imagedata'
        );
        for (const blip of blips) {
          const rId =
            blip.getAttribute('r:embed') ||
            blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
            blip.getAttribute('r:id') ||
            blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
          if (rId && relMap.has(rId)) {
            const url = await getImageUrl(relMap.get(rId)!);
            if (url) blocks.push({ kind: 'image', url, alt: 'Embedded image' });
          }
        }

        const text = extractParagraphText(child);
        if (!text) continue;

        const pPr = Array.from(child.children).find((el) => el.localName === 'pPr');
        const pStyle = pPr
          ? Array.from(pPr.children).find((el) => el.localName === 'pStyle')?.getAttribute('w:val') ||
            Array.from(pPr.children).find((el) => el.localName === 'pStyle')?.getAttribute('val') ||
            ''
          : '';
        const hasNumPr = pPr ? Array.from(pPr.children).some((el) => el.localName === 'numPr') : false;

        if (/^Title$/i.test(pStyle)) {
          blocks.push({ kind: 'heading', level: 1, text });
        } else if (/Heading([1-6])/i.test(pStyle)) {
          const lvl = parseInt(pStyle.match(/Heading([1-6])/i)?.[1] || '2', 10);
          blocks.push({ kind: 'heading', level: lvl, text });
        } else if (hasNumPr || /List/i.test(pStyle)) {
          blocks.push({ kind: 'list', text });
        } else {
          blocks.push({ kind: 'paragraph', text });
        }
      } else if (child.localName === 'tbl') {
        const rows: string[][] = [];
        const trs = Array.from(child.children).filter((el) => el.localName === 'tr');
        for (const tr of trs) {
          const cells = Array.from(tr.children)
            .filter((el) => el.localName === 'tc')
            .map((tc) => {
              const ps = Array.from(tc.getElementsByTagName('*')).filter((el) => el.localName === 'p');
              return ps.map(extractParagraphText).filter(Boolean).join('\n');
            });
          if (cells.length > 0) rows.push(cells);
        }
        if (rows.length > 0) blocks.push({ kind: 'table', rows });
      }
    }
  };

  await walkContainer(body);
  return blocks;
}

async function parseOdtArchive(zip: JSZip, createdUrls: string[]): Promise<WordBlock[]> {
  const contentFile = zip.file('content.xml');
  if (!contentFile) return [];
  const xmlStr = await contentFile.async('text');
  const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const officeText = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'text');
  if (!officeText) return [];

  const blocks: WordBlock[] = [];
  for (const child of Array.from(officeText.children)) {
    if (child.localName === 'h') {
      const txt = (child.textContent || '').replace(/\s+/g, ' ').trim();
      const lvl = parseInt(child.getAttribute('text:outline-level') || '1', 10) || 1;
      if (txt) blocks.push({ kind: 'heading', level: lvl, text: txt });
    } else if (child.localName === 'p') {
      const imgEls = Array.from(child.getElementsByTagName('*')).filter((el) => el.localName === 'image');
      for (const imgEl of imgEls) {
        const href =
          imgEl.getAttribute('xlink:href') ||
          imgEl.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ||
          '';
        if (href && zip.file(href)) {
          const ab = await zip.file(href)!.async('arraybuffer');
          const url = URL.createObjectURL(new Blob([ab], { type: getImageMime(href) }));
          createdUrls.push(url);
          blocks.push({ kind: 'image', url, alt: href });
        }
      }
      const txt = (child.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) blocks.push({ kind: 'paragraph', text: txt });
    } else if (child.localName === 'list') {
      const items = Array.from(child.getElementsByTagName('*')).filter((el) => el.localName === 'p');
      for (const item of items) {
        const txt = (item.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt) blocks.push({ kind: 'list', text: txt });
      }
    } else if (child.localName === 'table') {
      const rows: string[][] = [];
      const trs = Array.from(child.getElementsByTagName('*')).filter((el) => el.localName === 'table-row');
      for (const tr of trs) {
        const cells = Array.from(tr.children)
          .filter((el) => el.localName === 'table-cell')
          .map((cell) => (cell.textContent || '').replace(/\s+/g, ' ').trim());
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) blocks.push({ kind: 'table', rows });
    }
  }
  return blocks;
}

function parseRtfToBlocks(rtfText: string): WordBlock[] {
  const skipDestinations = new Set([
    'fonttbl',
    'colortbl',
    'stylesheet',
    'info',
    'pict',
    'object',
    'header',
    'footer',
    'headerl',
    'headerr',
    'headerf',
    'footerl',
    'footerr',
    'footerf',
    'footnote',
    'xmlnstbl',
    'themedata',
    'colorschememapping',
    'latentstyles',
    'datastore',
  ]);
  const stack: { skip: boolean; uc: number }[] = [{ skip: false, uc: 1 }];
  let out = '';
  let i = 0;
  let ignoreBytes = 0;

  while (i < rtfText.length) {
    const ch = rtfText[i];
    const top = stack[stack.length - 1];

    if (ch === '{') {
      stack.push({ skip: top.skip, uc: top.uc });
      i++;
      continue;
    }
    if (ch === '}') {
      if (stack.length > 1) stack.pop();
      ignoreBytes = 0;
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      i++;
      continue;
    }
    if (ch === '\\') {
      i++;
      if (i >= rtfText.length) break;
      const next = rtfText[i];
      if (next === '\\' || next === '{' || next === '}') {
        if (!top.skip) out += next;
        i++;
        continue;
      }
      if (next === "'") {
        const hex = rtfText.slice(i + 1, i + 3);
        const code = parseInt(hex, 16);
        if (!top.skip && !isNaN(code)) {
          if (ignoreBytes > 0) ignoreBytes--;
          else out += String.fromCharCode(code);
        }
        i += 3;
        continue;
      }
      if (next === '*') {
        top.skip = true;
        i++;
        continue;
      }
      if (next === '~') {
        if (!top.skip) out += ' ';
        i++;
        continue;
      }
      const wordMatch = rtfText.slice(i).match(/^([a-zA-Z]+)(-?\d+)? ?/);
      if (wordMatch) {
        const word = wordMatch[1];
        const param = wordMatch[2] !== undefined ? parseInt(wordMatch[2], 10) : null;
        i += wordMatch[0].length;
        if (skipDestinations.has(word)) {
          top.skip = true;
        } else if (word === 'uc' && param !== null) {
          top.uc = Math.max(0, param);
        } else if (word === 'u' && param !== null) {
          const code = param < 0 ? 65536 + param : param;
          if (!top.skip) out += String.fromCharCode(code);
          ignoreBytes = top.uc;
        } else if (!top.skip) {
          if (word === 'par' || word === 'line') out += '\n';
          else if (word === 'tab') out += '  ';
        }
        continue;
      }
      i++;
      continue;
    }
    if (!top.skip) {
      if (ignoreBytes > 0) ignoreBytes--;
      else out += ch;
    }
    i++;
  }

  return out
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text) => ({ kind: 'paragraph', text }));
}

function extractLegacyDocBlocks(buf: ArrayBuffer): WordBlock[] {
  const bytes = new Uint8Array(buf);
  const lines: string[] = [];
  let cur = '';
  const limit = Math.min(bytes.length, 4 * 1024 * 1024);

  const noiseRe = /^(Root Entry|WordDocument|1Table|0Table|SummaryInformation|DocumentSummaryInformation|CompObj|MsoDataStore|Microsoft Word|Times New Roman|Calibri|Cambria|Normal|Heading \d|Default Paragraph Font|Table Normal)/i;

  for (let i = 0; i + 1 < limit; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    const ok =
      code === 0x0a ||
      code === 0x0d ||
      code === 0x20 ||
      (code >= 0x21 && code <= 0x7e) ||
      (code >= 0x00c0 && code <= 0x1ef9) ||
      (code >= 0x4e00 && code <= 0x9fff);
    if (ok) {
      cur += code === 0x0d ? '\n' : String.fromCharCode(code);
    } else {
      const parts = cur.split('\n');
      for (const p of parts) {
        const cleaned = p.replace(/\s+/g, ' ').trim();
        if (cleaned.length >= 4 && /[a-zA-Z0-9\u00C0-\u1EF9]/.test(cleaned) && !noiseRe.test(cleaned)) {
          lines.push(cleaned);
        }
      }
      cur = '';
    }
  }

  const deduped = Array.from(new Set(lines));
  if (deduped.length > 0) {
    return deduped.map((text) => ({ kind: 'paragraph', text }));
  }

  let asciiCur = '';
  const asciiLines: string[] = [];
  for (let i = 0; i < Math.min(bytes.length, 2 * 1024 * 1024); i++) {
    const b = bytes[i];
    if (b === 0x0d || b === 0x0a || (b >= 0x20 && b <= 0x7e)) {
      asciiCur += b === 0x0d ? '\n' : String.fromCharCode(b);
    } else {
      const c = asciiCur.replace(/\s+/g, ' ').trim();
      if (c.length >= 6 && /[a-zA-Z]/.test(c) && !noiseRe.test(c)) {
        asciiLines.push(c);
      }
      asciiCur = '';
    }
  }
  return Array.from(new Set(asciiLines)).map((text) => ({ kind: 'paragraph', text }));
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  if (parts.length <= 1) return text;
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="bg-amber-300 text-slate-950 rounded px-0.5 font-semibold">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function isSafeImageSrc(src: string): boolean {
  return src.startsWith('blob:') || src.startsWith('data:image/') || src.startsWith('https://');
}

function isSafeAnchorHref(href: string): boolean {
  try {
    const u = new URL(href, 'https://localhost');
    return u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Safely converts Mammoth's semantic HTML string into clean React JSX elements
 * without raw innerHTML injection.
 */
function renderSafeHtmlNodes(
  node: ChildNode,
  key: string | number,
  paperMode: boolean,
  searchQuery: string
): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return highlightMatch(node.textContent || '', searchQuery);
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((c, idx) =>
    renderSafeHtmlNodes(c, `${key}_${idx}`, paperMode, searchQuery)
  );

  switch (tag) {
    case 'h1':
      return (
        <h1
          key={key}
          className={`text-[1.55em] font-extrabold pb-2 mb-3 border-b leading-snug ${
            paperMode ? 'text-slate-900 border-slate-200' : 'text-white border-slate-800'
          }`}
        >
          {children}
        </h1>
      );
    case 'h2':
      return (
        <h2
          key={key}
          className={`text-[1.28em] font-bold pt-2 mb-2 leading-snug ${
            paperMode ? 'text-slate-800' : 'text-sky-300'
          }`}
        >
          {children}
        </h2>
      );
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return (
        <h3
          key={key}
          className={`text-[1.08em] font-bold pt-1 mb-1.5 leading-snug ${
            paperMode ? 'text-slate-800' : 'text-emerald-300'
          }`}
        >
          {children}
        </h3>
      );
    case 'p': {
      const pAlign = el.getAttribute('data-align') || '';
      const alignCls =
        pAlign === 'center'
          ? 'text-center'
          : pAlign === 'right'
          ? 'text-right'
          : pAlign === 'justify'
          ? 'text-justify'
          : '';
      return (
        <p
          key={key}
          className={`leading-relaxed mb-2.5 ${alignCls} ${
            paperMode ? 'text-slate-800' : 'text-slate-200'
          }`}
        >
          {children.length > 0 ? children : '\u00A0'}
        </p>
      );
    }
    case 'strong':
    case 'b':
      return (
        <strong key={key} className={`font-bold ${paperMode ? 'text-slate-950' : 'text-white'}`}>
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <u key={key} className="underline underline-offset-2">
          {children}
        </u>
      );
    case 's':
    case 'del':
      return (
        <s key={key} className="line-through opacity-75">
          {children}
        </s>
      );
    case 'sup':
      return <sup key={key}>{children}</sup>;
    case 'sub':
      return <sub key={key}>{children}</sub>;
    case 'br':
      return <br key={key} />;
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className={`border-l-4 pl-3.5 py-1 my-2.5 italic text-[0.95em] ${
            paperMode ? 'border-sky-500 text-slate-700 bg-sky-50/70' : 'border-sky-400 text-slate-300 bg-slate-900/60'
          }`}
        >
          {children}
        </blockquote>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc pl-6 space-y-1 mb-3 text-[0.98em]">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal pl-6 space-y-1 mb-3 text-[0.98em]">
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} className={`leading-relaxed ${paperMode ? 'text-slate-800' : 'text-slate-200'}`}>
          {children}
        </li>
      );
    case 'a': {
      const href = el.getAttribute('href') || '';
      if (!isSafeAnchorHref(href)) {
        return <span key={key}>{children}</span>;
      }
      return (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline underline-offset-2 ${
            paperMode ? 'text-sky-600 hover:text-sky-700' : 'text-sky-400 hover:text-sky-300'
          }`}
        >
          {children}
        </a>
      );
    }
    case 'img': {
      const imgSrc = el.getAttribute('src') || '';
      if (!isSafeImageSrc(imgSrc)) return null;
      const attrW = parseInt(el.getAttribute('width') || '', 10);
      const attrH = parseInt(el.getAttribute('height') || '', 10);
      const isFormula = el.getAttribute('data-metafile') === '1';
      const imgStyle: React.CSSProperties =
        !isNaN(attrW) && attrW > 0
          ? {
              width: `${attrW}px`,
              height: !isNaN(attrH) && attrH > 0 ? `${attrH}px` : 'auto',
              maxWidth: '100%',
              objectFit: 'contain',
            }
          : { maxWidth: '100%', maxHeight: '24rem', objectFit: 'contain' };
      return (
        <img
          key={key}
          src={imgSrc}
          alt={el.getAttribute('alt') || ''}
          style={imgStyle}
          className={isFormula ? 'inline-block align-middle mx-0.5' : 'max-w-full inline-block align-middle'}
          loading="lazy"
        />
      );
    }
    case 'table':
      return (
        <div
          key={key}
          className={`overflow-x-auto rounded-xl border my-3 ${
            paperMode ? 'border-slate-300' : 'border-slate-700'
          }`}
        >
          <table className="w-full text-left border-collapse text-[0.9em]">{children}</table>
        </div>
      );
    case 'thead':
      return (
        <thead key={key} className={paperMode ? 'bg-slate-100 font-bold text-slate-900' : 'bg-slate-800/90 font-bold text-white'}>
          {children}
        </thead>
      );
    case 'tbody':
      return <tbody key={key}>{children}</tbody>;
    case 'tr':
      return (
        <tr
          key={key}
          className={
            paperMode
              ? 'border-t border-slate-200 first:border-t-0 even:bg-slate-50/70'
              : 'border-t border-slate-800 first:border-t-0 even:bg-slate-900/40'
          }
        >
          {children}
        </tr>
      );
    case 'th':
      return (
        <th
          key={key}
          className={`px-3 py-2 font-bold border-r last:border-r-0 align-top ${
            paperMode ? 'border-slate-200 bg-slate-100 text-slate-900' : 'border-slate-800 bg-slate-800/80 text-white'
          }`}
        >
          {children}
        </th>
      );
    case 'td':
      return (
        <td
          key={key}
          className={`px-3 py-2 border-r last:border-r-0 align-top ${
            paperMode ? 'border-slate-200 text-slate-800' : 'border-slate-800/70 text-slate-200'
          }`}
        >
          {children}
        </td>
      );
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export const WordFilePreview: React.FC<WordFilePreviewProps> = ({
  src,
  fileId,
  fileName,
  fileSize,
  onDownload,
  maxHeightClass = 'h-full',
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [docxBlob, setDocxBlob] = useState<Blob | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [basePageWidth, setBasePageWidth] = useState<number>(794);
  const [pageRenderFailed, setPageRenderFailed] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const [isRenderingPages, setIsRenderingPages] = useState<boolean>(false);
  const [pageRenderTick, setPageRenderTick] = useState<number>(0);
  const [richHtml, setRichHtml] = useState<string | null>(null);
  const [rawExtractedText, setRawExtractedText] = useState<string>('');
  const [blocks, setBlocks] = useState<WordBlock[]>([]);
  const [isLegacyNotice, setIsLegacyNotice] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fitWidth, setFitWidth] = useState(true);
  const [zoomPct, setZoomPct] = useState(100);
  const [paperMode, setPaperMode] = useState(true);
  const [viewMode, setViewMode] = useState<'page' | 'local' | 'office'>('local');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [docVisualSize, setDocVisualSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const pageScrollRef = useRef<HTMLDivElement>(null);
  const pageHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    if (!rootRef.current) return;
    try {
      if (!document.fullscreenElement) await rootRef.current.requestFullscreen();
      else await document.exitFullscreen();
    } catch {}
  };

  const ext = useMemo(() => {
    const clean = (fileName || '').split('?')[0].split('#')[0].trim();
    return clean.includes('.') ? clean.split('.').pop()?.toLowerCase() || '' : '';
  }, [fileName]);

  const officeOnline = useMemo(() => getOfficeOnlineEmbedUrl(src, fileName), [src, fileName]);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];
    const controller = new AbortController();

    const loadWord = async () => {
      setLoading(true);
      setError(null);
      setIsLegacyNotice(false);
      setDocxBlob(null);
      setPageCount(0);
      setPageRenderFailed(false);
      setRichHtml(null);
      setRawExtractedText('');
      setBlocks([]);
      setViewMode('local');

      try {
        const blob = await loadPreviewFileBlob({
          src,
          fileId,
          fileName,
          fileSize,
          maxBytes: MAX_WORD_BYTES,
          signal: controller.signal,
        });
        const arrayBuf = await blob.arrayBuffer();
        if (cancelled) return;

        const header = new Uint8Array(arrayBuf.slice(0, 4));
        const isZip = header[0] === 0x50 && header[1] === 0x4b;

        if (ext === 'rtf') {
          const text = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(arrayBuf));
          const parsed = parseRtfToBlocks(text);
          if (parsed.length === 0) throw new Error(pick('Không tìm thấy nội dung RTF.', 'No readable RTF content.', '未找到 RTF 文本内容。'));
          setBlocks(parsed);
        } else if (ext === 'doc' && !isZip) {
          const parsed = extractLegacyDocBlocks(arrayBuf);
          if (parsed.length === 0) {
            throw new Error(
              pick(
                'Định dạng Word cũ (.doc) dạng nhị phân không chứa văn bản Unicode đọc được. Vui lòng tải về máy.',
                'Legacy binary .doc has no extractable Unicode text. Please download to open.',
                '旧版二进制 .doc 无法直接提取文本，请下载后打开。'
              )
            );
          }
          setIsLegacyNotice(true);
          setBlocks(parsed);
        } else if (isZip) {
          const zip = await JSZip.loadAsync(arrayBuf);
          if (ext === 'odt' || zip.file('content.xml')) {
            const parsed = await parseOdtArchive(zip, createdUrls);
            if (parsed.length === 0) throw new Error(pick('Không đọc được nội dung ODT.', 'No readable ODT content.', '无法读取 ODT 内容。'));
            setBlocks(parsed);
          } else {
            const hasDocxXml = Boolean(zip.file('word/document.xml'));
            if (hasDocxXml && !cancelled) {
              setDocxBlob(
                new Blob([arrayBuf], {
                  type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                })
              );
              setViewMode('page');
            }

            let mammothOk = false;
            try {
              const htmlResult = await mammoth.convertToHtml(
                { arrayBuffer: arrayBuf },
                {
                  styleMap: [
                    "p[style-name='Title'] => h1:fresh",
                    "p[style-name='Subtitle'] => h2:fresh",
                    "p[style-name='Quote'] => blockquote:fresh",
                    "p[style-name='Intense Quote'] => blockquote:fresh",
                    'u => u',
                  ],
                  convertImage: mammoth.images.imgElement(async (image) => {
                    const ab = await image.readAsArrayBuffer();
                    const ct = (image.contentType || 'image/png').toLowerCase();
                    if (ct.includes('wmf') || ct.includes('emf') || ct.includes('metafile')) {
                      const pngBlob = await metafileToPng(new Uint8Array(ab)).catch(() => null);
                      if (pngBlob) {
                        const pngUrl = URL.createObjectURL(pngBlob);
                        createdUrls.push(pngUrl);
                        // metafileToPng renders at 4x device pixels; divide by 4 for true CSS document size
                        const nat = await getBlobImageSize(pngBlob);
                        if (nat && nat.w > 0 && nat.h > 0) {
                          const cssW = Math.max(8, Math.round(nat.w / 4));
                          const cssH = Math.max(8, Math.round(nat.h / 4));
                          return {
                            src: pngUrl,
                            width: String(cssW),
                            height: String(cssH),
                            'data-metafile': '1',
                          };
                        }
                        return { src: pngUrl, 'data-metafile': '1' };
                      }
                      return { src: '' };
                    }
                    const imgBlob = new Blob([ab], { type: image.contentType || 'image/png' });
                    const url = URL.createObjectURL(imgBlob);
                    createdUrls.push(url);
                    return { src: url };
                  }),
                }
              );
              const rawRes = await mammoth.extractRawText({ arrayBuffer: arrayBuf }).catch(() => ({ value: '' }));
              if (!cancelled && htmlResult.value && htmlResult.value.trim()) {
                setRichHtml(htmlResult.value);
                setRawExtractedText(rawRes.value || '');
                mammothOk = true;
              }
            } catch {}

            if (!mammothOk && !cancelled) {
              const parsed = await parseDocxArchiveFallback(zip, createdUrls);
              if (!hasDocxXml && parsed.length === 0) {
                throw new Error(
                  pick(
                    'Không trích xuất được nội dung văn bản từ tài liệu này (tệp có thể trống hoặc được đặt mật khẩu).',
                    'No readable content found in this document (it may be empty or password-protected).',
                    '无法从此文档提取可读内容（文件可能为空或受密码保护）。'
                  )
                );
              }
              if (parsed.length > 0) setBlocks(parsed);
            }
          }
        } else {
          const parsed = extractLegacyDocBlocks(arrayBuf);
          if (parsed.length === 0) {
            throw new Error(
              pick(
                'Không trích xuất được nội dung văn bản từ tài liệu này.',
                'No readable content found in this document.',
                '无法从此文档提取可读内容。'
              )
            );
          }
          setIsLegacyNotice(true);
          setBlocks(parsed);
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(err?.message || pick('Không thể đọc tài liệu Word.', 'Could not read Word document.', '无法读取 Word 文档。'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadWord();
    return () => {
      cancelled = true;
      controller.abort();
      createdUrls.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
    };
  }, [src, fileId, fileName, ext, fileSize, reloadNonce]);

  useEffect(() => {
    const el = pageScrollRef.current;
    if (!el || viewMode !== 'page') return;
    const updateSize = () => {
      setContainerWidth(el.clientWidth);
    };
    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [viewMode, loading]);

  useEffect(() => {
    if (loading || viewMode !== 'page' || !docxBlob || !pageHostRef.current || pageRenderFailed) {
      setIsRenderingPages(false);
      return;
    }
    let cancelled = false;
    let activeView: DocxView | null = null;
    const host = pageHostRef.current;
    host.textContent = '';
    setIsRenderingPages(true);

    const run = async () => {
      try {
        const view = await renderDocx(docxBlob, host, { lazy: false });
        if (cancelled) {
          view.destroy();
          return;
        }
        activeView = view;
        const pages = view.layout?.pages || [];
        setPageCount(pages.length);
        const widest = pages.reduce((max, p) => Math.max(max, p.width || 0), 0);
        if (widest > 0) setBasePageWidth(widest);
        await view.settled().catch(() => {});
        if (!cancelled) {
          setIsRenderingPages(false);
          setPageRenderTick((t) => t + 1);
        }
      } catch (err) {
        console.warn('[WordFilePreview] ooxml-pages render failed, falling back to text view:', err);
        if (!cancelled) {
          setIsRenderingPages(false);
          setPageRenderFailed(true);
          setViewMode('local');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
      if (activeView) {
        try {
          activeView.destroy();
        } catch {}
      }
    };
  }, [loading, viewMode, docxBlob, pageRenderFailed]);

  const effectivePageScale = useMemo(() => {
    const fitScale =
      fitWidth && containerWidth > 0 && basePageWidth > 0
        ? Math.min(1.25, Math.max(0.32, (containerWidth - 40) / basePageWidth))
        : 1;
    return Number((fitScale * (zoomPct / 100)).toFixed(3));
  }, [fitWidth, containerWidth, basePageWidth, zoomPct]);

  useEffect(() => {
    if (viewMode !== 'page' || !pageHostRef.current) return;
    const host = pageHostRef.current;
    const raf = requestAnimationFrame(() => {
      const w = host.scrollWidth || basePageWidth;
      const h = host.scrollHeight || 0;
      setDocVisualSize({ w, h });
    });
    return () => cancelAnimationFrame(raf);
  }, [viewMode, pageRenderTick, basePageWidth, effectivePageScale, containerWidth]);

  const richHtmlElements = useMemo(() => {
    if (!richHtml) return [] as Element[];
    const doc = new DOMParser().parseFromString(richHtml, 'text/html');
    return Array.from(doc.body.children);
  }, [richHtml]);

  const filteredRichElements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return richHtmlElements;
    return richHtmlElements.filter((el) => (el.textContent || '').toLowerCase().includes(q));
  }, [richHtmlElements, searchQuery]);

  const plainText = useMemo(() => {
    if (rawExtractedText.trim()) return rawExtractedText.trim();
    if (richHtmlElements.length > 0) {
      return richHtmlElements
        .map((el) => (el.textContent || '').trim())
        .filter(Boolean)
        .join('\n\n');
    }
    return blocks
      .map((b) => {
        if (b.kind === 'heading' || b.kind === 'paragraph' || b.kind === 'list') return b.text;
        if (b.kind === 'table') return b.rows.map((r) => r.join(' | ')).join('\n');
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  }, [rawExtractedText, richHtmlElements, blocks]);

  const wordCount = useMemo(() => {
    if (!plainText) return 0;
    return plainText.split(/\s+/).filter(Boolean).length;
  }, [plainText]);

  const filteredBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return blocks;
    return blocks.filter((b) => {
      if (b.kind === 'image') return false;
      if (b.kind === 'table') {
        return b.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q)));
      }
      return b.text.toLowerCase().includes(q);
    });
  }, [blocks, searchQuery]);

  const handleCopyAll = async () => {
    if (!plainText) return;
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (loading) {
    return (
      <div className="w-full py-12 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
        <p className="text-xs font-medium">{pick('Đang đọc tài liệu Word...', 'Reading Word document...', '正在加载 Word 文档...')}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full py-10 px-4 flex flex-col items-center justify-center text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <p className="text-xs text-slate-300 max-w-md leading-relaxed">{error}</p>
        <div className="flex items-center gap-2 mt-1">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{pick('Thử lại', 'Retry', '重试')}</span>
          </button>
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pick('Tải về máy', 'Download', '下载文件')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={`w-full flex flex-col gap-2.5 flex-1 min-h-0 ${
        isFullscreen ? 'bg-slate-950 p-3 sm:p-5 h-screen' : maxHeightClass
      }`}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-800 shrink-0">
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <FileText className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="font-mono font-bold text-sky-300 uppercase">{ext || 'DOCX'}</span>
          {pageCount > 0 && viewMode === 'page' && (
            <>
              <span>•</span>
              <span className="tabular-nums">
                {pageCount} {pick('trang', pageCount === 1 ? 'page' : 'pages', '页')}
              </span>
            </>
          )}
          <span>•</span>
          <span className="tabular-nums">
            {wordCount.toLocaleString()} {pick('từ', 'words', '词')}
          </span>
          {fileSize ? (
            <>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline tabular-nums">{formatFileSize(fileSize)}</span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {viewMode === 'local' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={pick('Tìm trong tài liệu...', 'Find in doc...', '文档内搜索...')}
                className="pl-7 pr-6 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500 w-32 sm:w-44"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {viewMode !== 'office' && (
            <>
              <div className="flex items-center gap-0.5 bg-slate-800/90 border border-slate-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.max(60, z - 15))}
                  className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                  title={pick('Thu nhỏ', 'Zoom out', '缩小')}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomPct(100)}
                  className="px-1.5 text-[11px] font-mono text-slate-300 hover:text-white tabular-nums cursor-pointer"
                  title={pick('Đặt lại 100%', 'Reset to 100%', '重置为 100%')}
                >
                  {zoomPct}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.min(200, z + 15))}
                  className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                  title={pick('Phóng to', 'Zoom in', '放大')}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFitWidth((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer border ${
                  fitWidth
                    ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                }`}
                title={fitWidth ? pick('Khổ trang chuẩn', 'Page width', '页面宽度') : pick('Co dãn vừa khung', 'Fit width', '适应宽度')}
              >
                <MoveHorizontal className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{fitWidth ? pick('Vừa khung', 'Fit', '适应') : pick('Khổ gốc', 'Actual', '原尺寸')}</span>
              </button>
            </>
          )}

          {viewMode === 'local' && (
            <button
              type="button"
              onClick={() => setPaperMode((v) => !v)}
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              title={paperMode ? pick('Nền tối', 'Dark page', '深色模式') : pick('Trang giấy sáng', 'Paper mode', '纸张模式')}
            >
              {paperMode ? <Moon className="w-3.5 h-3.5 text-sky-400" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
            </button>
          )}

          {docxBlob && !pageRenderFailed && (
            <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-800/80 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('page')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  viewMode === 'page'
                    ? 'bg-sky-500/25 text-sky-300'
                    : 'text-slate-300 hover:text-white'
                }`}
                title={pick('Xem đúng bố cục trang Word gốc', 'Original Word page layout', '原版 Word 页面排版')}
              >
                <BookOpen className="w-3 h-3" />
                <span>{pick('Trang gốc', 'Page', '原版')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('local')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  viewMode === 'local'
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : 'text-slate-300 hover:text-white'
                }`}
                title={pick('Chế độ văn bản (hỗ trợ tìm kiếm và nền tối)', 'Text mode (supports search and dark mode)', '文本模式（支持搜索和深色背景）')}
              >
                <FileText className="w-3 h-3" />
                <span>{pick('Văn bản', 'Text', '文本')}</span>
              </button>
            </div>
          )}

          {officeOnline.available && (
            <button
              type="button"
              onClick={() =>
                setViewMode((m) => (m === 'office' ? (docxBlob && !pageRenderFailed ? 'page' : 'local') : 'office'))
              }
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                viewMode === 'office'
                  ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{viewMode === 'office' ? pick('Bản nội bộ', 'Built-in', '内置预览') : 'Office Online'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyAll}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copied ? pick('Đã chép', 'Copied', '已复制') : pick('Chép chữ', 'Copy', '复制')}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title={isFullscreen ? pick('Thoát toàn màn hình', 'Exit fullscreen', '退出全屏') : pick('Toàn màn hình', 'Fullscreen', '全屏')}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {isLegacyNotice && viewMode === 'local' && (
        <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 shrink-0">
          {pick(
            'Định dạng Word cũ (.doc) — đã trích xuất nội dung văn bản đọc được. Tải về nếu cần giữ nguyên bố cục in.',
            'Legacy Word format (.doc) — extracted readable document text. Download to preserve original print layout.',
            '旧版 Word 格式 (.doc) — 已提取可读文本内容。如需保留原始排版请下载查看。'
          )}
        </div>
      )}

      {viewMode === 'office' && officeOnline.embedUrl ? (
        <OnlineDocViewerFrame
          msUrl={officeOnline.embedUrl}
          googleUrl={officeOnline.googleEmbedUrl}
          title={fileName}
        />
      ) : viewMode === 'page' && docxBlob && !pageRenderFailed ? (
        <div
          ref={pageScrollRef}
          className="w-full flex-1 min-h-[300px] overflow-auto rounded-2xl border border-slate-800 bg-slate-900/80 p-3 sm:p-5 shadow-inner modal-scrollable relative"
        >
          {isRenderingPages && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300 bg-slate-900/60 z-10 pointer-events-none">
              <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
              <span className="text-xs font-medium">
                {pick('Đang dựng trang Word gốc...', 'Rendering Word pages...', '正在渲染 Word 页面...')}
              </span>
            </div>
          )}
          <div
            className="mx-auto relative"
            style={{
              width: docVisualSize.w > 0 ? Math.ceil(docVisualSize.w * effectivePageScale) : undefined,
              height: docVisualSize.h > 0 ? Math.ceil(docVisualSize.h * effectivePageScale) : undefined,
              minHeight: 200,
            }}
          >
            <div
              ref={pageHostRef}
              className="origin-top-left select-text"
              style={{
                width: basePageWidth > 0 ? basePageWidth : undefined,
                transform: effectivePageScale !== 1 ? `scale(${effectivePageScale})` : undefined,
                transformOrigin: 'top left',
              }}
            />
          </div>
        </div>
      ) : (
        <div
          className={`w-full flex-1 min-h-[260px] overflow-auto rounded-2xl border p-3 sm:p-6 shadow-inner modal-scrollable ${
            paperMode ? 'bg-[#fcfcfd] border-slate-300 text-slate-900' : 'bg-slate-950/95 border-slate-800 text-slate-200'
          }`}
        >
          {richHtml !== null ? (
            filteredRichElements.length === 0 ? (
              <p className="text-center py-8 text-xs text-slate-400">
                {pick('Không tìm thấy đoạn văn bản nào khớp với từ khóa.', 'No paragraphs match your search.', '未找到匹配内容。')}
              </p>
            ) : (
              <div
                className={`${fitWidth ? 'max-w-none' : 'max-w-4xl'} mx-auto transition-all`}
                style={{ fontSize: `${Math.round(14 * (zoomPct / 100))}px` }}
              >
                {filteredRichElements.map((el, idx) => renderSafeHtmlNodes(el, idx, paperMode, searchQuery))}
              </div>
            )
          ) : filteredBlocks.length === 0 ? (
            <p className="text-center py-8 text-xs text-slate-400">
              {pick('Không tìm thấy đoạn văn bản nào khớp với từ khóa.', 'No paragraphs match your search.', '未找到匹配内容。')}
            </p>
          ) : (
            <div
              className={`${fitWidth ? 'max-w-none' : 'max-w-4xl'} mx-auto space-y-3.5 transition-all`}
              style={{ fontSize: `${Math.round(14 * (zoomPct / 100))}px` }}
            >
              {filteredBlocks.map((block, idx) => {
                if (block.kind === 'heading') {
                  const sizeCls =
                    block.level === 1
                      ? `text-[1.45em] font-extrabold border-b pb-2 ${paperMode ? 'text-slate-900 border-slate-200' : 'text-white border-slate-800'}`
                      : block.level === 2
                      ? `text-[1.22em] font-bold pt-2 ${paperMode ? 'text-slate-800' : 'text-sky-300'}`
                      : `text-[1.06em] font-bold pt-1 ${paperMode ? 'text-slate-800' : 'text-emerald-300'}`;
                  return (
                    <h3 key={idx} className={`${sizeCls} leading-snug select-text`}>
                      {highlightMatch(block.text, searchQuery)}
                    </h3>
                  );
                }
                if (block.kind === 'list') {
                  return (
                    <div
                      key={idx}
                      className={`flex items-start gap-2.5 pl-2 text-[0.98em] leading-relaxed select-text ${
                        paperMode ? 'text-slate-800' : 'text-slate-200'
                      }`}
                    >
                      <span className="text-sky-500 font-bold mt-0.5">•</span>
                      <span className="whitespace-pre-wrap">{highlightMatch(block.text, searchQuery)}</span>
                    </div>
                  );
                }
                if (block.kind === 'image') {
                  return (
                    <div key={idx} className="py-2 flex justify-center">
                      <img
                        src={block.url}
                        alt={block.alt}
                        className="max-h-80 rounded-xl border border-slate-300/60 object-contain shadow"
                        loading="lazy"
                      />
                    </div>
                  );
                }
                if (block.kind === 'table') {
                  return (
                    <div
                      key={idx}
                      className={`overflow-x-auto rounded-xl border my-2 ${paperMode ? 'border-slate-300' : 'border-slate-800'}`}
                    >
                      <table className={`w-full text-left border-collapse text-[0.9em] ${paperMode ? 'text-slate-800' : 'text-slate-200'}`}>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={
                                rIdx === 0
                                  ? paperMode
                                    ? 'bg-slate-100 font-semibold text-slate-900'
                                    : 'bg-slate-800/80 font-semibold text-white'
                                  : paperMode
                                  ? 'border-t border-slate-200 odd:bg-slate-50/70'
                                  : 'border-t border-slate-800/80 odd:bg-slate-900/40'
                              }
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`px-3 py-2 border-r last:border-r-0 whitespace-pre-wrap align-top ${
                                    paperMode ? 'border-slate-200' : 'border-slate-800/60'
                                  }`}
                                >
                                  {highlightMatch(cell, searchQuery)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }
                return (
                  <p
                    key={idx}
                    className={`text-[0.98em] leading-relaxed whitespace-pre-wrap select-text ${
                      paperMode ? 'text-slate-800' : 'text-slate-200'
                    }`}
                  >
                    {highlightMatch(block.text, searchQuery)}
                  </p>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
