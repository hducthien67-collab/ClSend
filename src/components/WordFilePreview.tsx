import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { resolveApiUrl } from '../utils/apiOrigin';
import { getFileBlobLocally } from '../utils/idbStorage';
import { resolveMediaFallbackUrl } from '../utils/fileDownload';
import { formatFileSize } from '../utils/device';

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

function decodeDataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    if (header.includes(';base64')) {
      const bin = atob(payload);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }
    return new TextEncoder().encode(decodeURIComponent(payload)).buffer;
  } catch {
    return null;
  }
}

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

async function parseDocxArchive(zip: JSZip, createdUrls: string[]): Promise<WordBlock[]> {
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
  const children = Array.from(body.children);

  for (const child of children) {
    if (child.localName === 'p') {
      // Check embedded images inside paragraph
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
      // Read control word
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
      const cleaned = cur.replace(/\s+/g, ' ').trim();
      if (
        cleaned.length >= 6 &&
        /[a-zA-Z0-9\u00C0-\u1EF9]/.test(cleaned) &&
        !/^(Root Entry|WordDocument|1Table|0Table|SummaryInformation|Microsoft Word)/i.test(cleaned)
      ) {
        lines.push(cleaned);
      }
      cur = '';
    }
  }

  const deduped = Array.from(new Set(lines));
  if (deduped.length > 0) {
    return deduped.map((text) => ({ kind: 'paragraph', text }));
  }

  // Fallback ASCII scan
  let asciiCur = '';
  const asciiLines: string[] = [];
  for (let i = 0; i < Math.min(bytes.length, 2 * 1024 * 1024); i++) {
    const b = bytes[i];
    if (b === 0x0d || b === 0x0a || (b >= 0x20 && b <= 0x7e)) {
      asciiCur += b === 0x0d ? '\n' : String.fromCharCode(b);
    } else {
      const c = asciiCur.replace(/\s+/g, ' ').trim();
      if (
        c.length >= 8 &&
        /[a-zA-Z]/.test(c) &&
        !/^(Microsoft|Root Entry|WordDocument|Times New Roman|Calibri|Cambria)/i.test(c)
      ) {
        asciiLines.push(c);
      }
      asciiCur = '';
    }
  }
  return Array.from(new Set(asciiLines)).map((text) => ({ kind: 'paragraph', text }));
}

export const WordFilePreview: React.FC<WordFilePreviewProps> = ({
  src,
  fileId,
  fileName,
  fileSize,
  onDownload,
  maxHeightClass = 'max-h-[64dvh]',
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<WordBlock[]>([]);
  const [isLegacyNotice, setIsLegacyNotice] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const ext = useMemo(() => {
    const clean = (fileName || '').split('?')[0].split('#')[0].trim();
    return clean.includes('.') ? clean.split('.').pop()?.toLowerCase() || '' : '';
  }, [fileName]);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    const loadWord = async () => {
      setLoading(true);
      setError(null);
      setIsLegacyNotice(false);
      setBlocks([]);

      if (fileSize && fileSize > MAX_WORD_BYTES) {
        setError(
          pick(
            'Tài liệu Word vượt quá 50 MB để xem trực tiếp trên trình duyệt. Vui lòng tải về máy để mở.',
            'Document exceeds 50 MB for browser preview. Please download to view.',
            '文档超过 50 MB，请下载到本地查看。'
          )
        );
        setLoading(false);
        return;
      }

      try {
        let arrayBuf: ArrayBuffer | null = null;

        if (fileId) {
          const cached = await getFileBlobLocally(fileId).catch(() => null);
          if (cached && cached.size > 0) {
            arrayBuf = await cached.arrayBuffer();
          }
        }

        if (!arrayBuf && src) {
          if (src.startsWith('data:')) {
            arrayBuf = decodeDataUrlToArrayBuffer(src);
          } else {
            const fetchUrl = src.startsWith('blob:') ? src : resolveApiUrl(src);
            const res = await fetch(fetchUrl);
            if (res.ok) {
              arrayBuf = await res.arrayBuffer();
            } else {
              const fb = await resolveMediaFallbackUrl(src, fileId, {
                allowManifestAssembly: true,
                maxManifestBytes: MAX_WORD_BYTES,
              });
              if (fb?.url) {
                const fbRes = await fetch(fb.url);
                if (fbRes.ok) arrayBuf = await fbRes.arrayBuffer();
              }
            }
          }
        }

        if (!arrayBuf || arrayBuf.byteLength === 0) {
          throw new Error(pick('Không tải được dữ liệu tài liệu.', 'Unable to load document data.', '无法加载文档数据。'));
        }
        if (cancelled) return;

        let parsed: WordBlock[] = [];
        if (ext === 'rtf') {
          const text = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(arrayBuf));
          parsed = parseRtfToBlocks(text);
        } else if (ext === 'doc') {
          parsed = extractLegacyDocBlocks(arrayBuf);
          setIsLegacyNotice(true);
        } else {
          try {
            const zip = await JSZip.loadAsync(arrayBuf);
            if (ext === 'odt' || zip.file('content.xml')) {
              parsed = await parseOdtArchive(zip, createdUrls);
            } else {
              parsed = await parseDocxArchive(zip, createdUrls);
            }
          } catch {
            parsed = extractLegacyDocBlocks(arrayBuf);
            setIsLegacyNotice(true);
          }
        }

        if (cancelled) {
          createdUrls.forEach((u) => URL.revokeObjectURL(u));
          return;
        }

        if (parsed.length === 0) {
          throw new Error(
            pick(
              'Không trích xuất được nội dung văn bản từ tài liệu này (tệp có thể trống hoặc được đặt mật khẩu bảo vệ).',
              'No readable content found in this document (it may be empty or password-protected).',
              '无法从此文档中提取可读内容（文件可能为空或受密码保护）。'
            )
          );
        }

        setBlocks(parsed);
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || pick('Không thể đọc tài liệu Word.', 'Could not read Word document.', '无法读取 Word 文档。'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadWord();
    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [src, fileId, ext, fileSize, reloadNonce]);

  const plainText = useMemo(() => {
    return blocks
      .map((b) => {
        if (b.kind === 'heading' || b.kind === 'paragraph' || b.kind === 'list') return b.text;
        if (b.kind === 'table') return b.rows.map((r) => r.join(' | ')).join('\n');
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  }, [blocks]);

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
    <div className="w-full flex flex-col gap-2.5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-800">
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <FileText className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="font-mono font-bold text-sky-300 uppercase">{ext || 'DOCX'}</span>
          <span>•</span>
          <span className="tabular-nums">
            {wordCount.toLocaleString()} {pick('từ', 'words', '词')}
          </span>
          {fileSize ? (
            <>
              <span>•</span>
              <span className="tabular-nums">{formatFileSize(fileSize)}</span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick('Tìm trong tài liệu...', 'Find in doc...', '文档内搜索...')}
              className="pl-7 pr-6 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500 w-36 sm:w-44"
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

          <button
            type="button"
            onClick={handleCopyAll}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? pick('Đã chép', 'Copied', '已复制') : pick('Chép văn bản', 'Copy text', '复制文本')}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title={expanded ? pick('Thu gọn', 'Collapse', '收起') : pick('Mở rộng', 'Expand', '展开')}
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {isLegacyNotice && (
        <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
          {pick(
            'Định dạng Word cũ (.doc) — đã trích xuất toàn bộ nội dung văn bản đọc được. Tải về nếu cần giữ nguyên bố cục in.',
            'Legacy Word format (.doc) — extracted readable document text. Download to preserve original print layout.',
            '旧版 Word 格式 (.doc) — 已提取可读文本内容。如需保留原始排版请下载查看。'
          )}
        </div>
      )}

      {/* Document Page Canvas */}
      <div
        className={`w-full overflow-y-auto rounded-2xl bg-slate-950/90 border border-slate-800 p-4 sm:p-7 space-y-3.5 shadow-inner ${
          expanded ? 'max-h-[76dvh]' : maxHeightClass
        }`}
      >
        {filteredBlocks.length === 0 ? (
          <p className="text-center py-8 text-xs text-slate-400">
            {pick('Không tìm thấy đoạn văn bản nào khớp với từ khóa.', 'No paragraphs match your search.', '未找到匹配内容。')}
          </p>
        ) : (
          filteredBlocks.map((block, idx) => {
            if (block.kind === 'heading') {
              const sizeCls =
                block.level === 1
                  ? 'text-lg sm:text-xl font-extrabold text-white border-b border-slate-800 pb-2'
                  : block.level === 2
                  ? 'text-base sm:text-lg font-bold text-sky-300 pt-2'
                  : 'text-sm sm:text-base font-bold text-emerald-300 pt-1';
              return (
                <h3 key={idx} className={`${sizeCls} leading-snug select-text`}>
                  {block.text}
                </h3>
              );
            }
            if (block.kind === 'list') {
              return (
                <div key={idx} className="flex items-start gap-2.5 pl-2 text-xs sm:text-sm text-slate-200 leading-relaxed select-text">
                  <span className="text-sky-400 font-bold mt-0.5">•</span>
                  <span className="whitespace-pre-wrap">{block.text}</span>
                </div>
              );
            }
            if (block.kind === 'image') {
              return (
                <div key={idx} className="py-2 flex justify-center">
                  <img
                    src={block.url}
                    alt={block.alt}
                    className="max-h-80 rounded-xl border border-slate-800 object-contain bg-slate-900 shadow"
                    loading="lazy"
                  />
                </div>
              );
            }
            if (block.kind === 'table') {
              return (
                <div key={idx} className="overflow-x-auto rounded-xl border border-slate-800 my-2">
                  <table className="w-full text-left border-collapse text-xs text-slate-200">
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={rIdx === 0 ? 'bg-slate-800/80 font-semibold text-white' : 'border-t border-slate-800/80 odd:bg-slate-900/40'}
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-2 border-r border-slate-800/60 last:border-r-0 whitespace-pre-wrap align-top">
                              {cell}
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
              <p key={idx} className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap select-text">
                {block.text}
              </p>
            );
          })
        )}
      </div>
    </div>
  );
};
