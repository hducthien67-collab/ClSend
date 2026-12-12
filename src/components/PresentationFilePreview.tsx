import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Grid,
  Loader2,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
  StickyNote,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { resolveApiUrl } from '../utils/apiOrigin';
import { getFileBlobLocally } from '../utils/idbStorage';
import { resolveMediaFallbackUrl } from '../utils/fileDownload';
import { formatFileSize } from '../utils/device';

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

interface ParsedSlide {
  index: number;
  title: string;
  paragraphs: string[];
  images: string[];
  notes: string;
  bgColor?: string;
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

function decodeDataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    if (header.includes(';base64')) {
      const bin = atob(payload);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes.buffer;
    }
    const decoded = decodeURIComponent(payload);
    return new TextEncoder().encode(decoded).buffer;
  } catch {
    return null;
  }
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

function extractXmlTextRuns(container: Element): string[] {
  const lines: string[] = [];
  const paragraphs = Array.from(container.getElementsByTagName('*')).filter(
    (el) => el.localName === 'p'
  );

  for (const p of paragraphs) {
    const textNodes = Array.from(p.getElementsByTagName('*')).filter(
      (el) => el.localName === 't' || el.localName === 'br'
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

async function parsePptxArchive(
  zip: JSZip,
  createdUrls: string[]
): Promise<ParsedSlide[]> {
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slideEntries.length === 0) return [];

  const mediaUrlCache = new Map<string, string>();
  const getMediaObjectUrl = async (zipPath: string): Promise<string | null> => {
    const exactKey = Object.keys(zip.files).find(
      (k) => k.toLowerCase() === zipPath.toLowerCase()
    );
    if (!exactKey) return null;
    if (mediaUrlCache.has(exactKey)) return mediaUrlCache.get(exactKey)!;
    const fileObj = zip.file(exactKey);
    if (!fileObj) return null;
    const ext = exactKey.split('.').pop()?.toLowerCase() || '';
    if (!['png', 'jpg', 'jpeg', 'jfif', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) {
      return null;
    }
    const blobData = await fileObj.async('arraybuffer');
    const blob = new Blob([blobData], { type: getMimeFromMediaPath(exactKey) });
    const objUrl = URL.createObjectURL(blob);
    createdUrls.push(objUrl);
    mediaUrlCache.set(exactKey, objUrl);
    return objUrl;
  };

  const parser = new DOMParser();
  const slides: ParsedSlide[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const slidePath = slideEntries[i];
    const slideNumMatch = slidePath.match(/slide(\d+)\.xml/i);
    const slideNum = slideNumMatch ? slideNumMatch[1] : String(i + 1);
    const xmlStr = await zip.file(slidePath)!.async('text');
    const doc = parser.parseFromString(xmlStr, 'application/xml');

    // Parse slide relationships for images and speaker notes
    const relsPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
    const relMap = new Map<string, string>();
    let notesPath: string | null = null;
    const relsFile = zip.file(relsPath);
    if (relsFile) {
      const relsXml = await relsFile.async('text');
      const relsDoc = parser.parseFromString(relsXml, 'application/xml');
      const relNodes = Array.from(relsDoc.getElementsByTagName('*')).filter(
        (el) => el.localName === 'Relationship'
      );
      for (const rel of relNodes) {
        const id = rel.getAttribute('Id') || '';
        const target = rel.getAttribute('Target') || '';
        const type = rel.getAttribute('Type') || '';
        if (id && target) {
          const resolved = normalizeZipPath('ppt/slides/', target);
          relMap.set(id, resolved);
          if (type.includes('notesSlide')) {
            notesPath = resolved;
          }
        }
      }
    }

    // Background color (if explicit srgbClr inside p:bg)
    let bgColor: string | undefined;
    const bgNode = Array.from(doc.getElementsByTagName('*')).find((el) => el.localName === 'bg');
    if (bgNode) {
      const srgb = Array.from(bgNode.getElementsByTagName('*')).find(
        (el) => el.localName === 'srgbClr'
      );
      const val = srgb?.getAttribute('val');
      if (val && /^[0-9a-f]{6}$/i.test(val)) {
        bgColor = `#${val}`;
      }
    }

    // Extract title & text shapes
    let title = '';
    const paragraphs: string[] = [];
    const shapes = Array.from(doc.getElementsByTagName('*')).filter(
      (el) => el.localName === 'sp' || el.localName === 'graphicFrame'
    );

    for (const sp of shapes) {
      if (sp.localName === 'graphicFrame') {
        const rows = Array.from(sp.getElementsByTagName('*')).filter((el) => el.localName === 'tr');
        if (rows.length > 0) {
          for (const tr of rows) {
            const cells = Array.from(tr.children)
              .filter((el) => el.localName === 'tc')
              .map((tc) => extractXmlTextRuns(tc).join(' '))
              .filter(Boolean);
            if (cells.length > 0) paragraphs.push(cells.join('  |  '));
          }
          continue;
        }
      }
      const ph = Array.from(sp.getElementsByTagName('*')).find((el) => el.localName === 'ph');
      const phType = (ph?.getAttribute('type') || '').toLowerCase();
      const lines = extractXmlTextRuns(sp);
      if (lines.length === 0) continue;

      if (!title && (phType === 'title' || phType === 'ctrtitle')) {
        title = lines.join(' ');
      } else {
        for (const l of lines) {
          if (phType === 'sldnum') continue;
          paragraphs.push(l);
        }
      }
    }

    if (!title && paragraphs.length > 0) {
      title = paragraphs.shift() || '';
    }

    // Extract embedded images
    const images: string[] = [];
    const blips = Array.from(doc.getElementsByTagName('*')).filter(
      (el) => el.localName === 'blip'
    );
    for (const blip of blips) {
      const rId =
        blip.getAttribute('r:embed') ||
        blip.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'embed'
        ) ||
        blip.getAttribute('r:link');
      if (rId && relMap.has(rId)) {
        const mediaUrl = await getMediaObjectUrl(relMap.get(rId)!);
        if (mediaUrl && !images.includes(mediaUrl)) {
          images.push(mediaUrl);
        }
      }
    }

    // Extract speaker notes
    let notes = '';
    const fallbackNotesPath = notesPath || `ppt/notesSlides/notesSlide${slideNum}.xml`;
    const notesFile = zip.file(fallbackNotesPath);
    if (notesFile) {
      try {
        const notesXml = await notesFile.async('text');
        const notesDoc = parser.parseFromString(notesXml, 'application/xml');
        const noteLines = extractXmlTextRuns(notesDoc.documentElement).filter(
          (line) => line !== slideNum
        );
        notes = noteLines.join('\n');
      } catch {}
    }

    slides.push({
      index: i + 1,
      title,
      paragraphs,
      images,
      notes,
      bgColor,
    });
  }

  return slides;
}

async function parseOdpArchive(
  zip: JSZip,
  createdUrls: string[]
): Promise<ParsedSlide[]> {
  const contentFile = zip.file('content.xml');
  if (!contentFile) return [];
  const xmlStr = await contentFile.async('text');
  const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const pages = Array.from(doc.getElementsByTagName('*')).filter(
    (el) => el.localName === 'page'
  );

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
    const imgEls = Array.from(page.getElementsByTagName('*')).filter(
      (el) => el.localName === 'image'
    );
    for (const imgEl of imgEls) {
      const href =
        imgEl.getAttribute('xlink:href') ||
        imgEl.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ||
        '';
      if (href && zip.file(href)) {
        const ext = href.split('.').pop()?.toLowerCase() || '';
        if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) {
          const buf = await zip.file(href)!.async('arraybuffer');
          const url = URL.createObjectURL(
            new Blob([buf], { type: getMimeFromMediaPath(href) })
          );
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
    });
  }
  return slides;
}

function extractLegacyPptTextSlides(buf: ArrayBuffer): ParsedSlide[] {
  // Attempt to extract readable UTF-16LE / ASCII text runs from legacy .ppt binary records
  const bytes = new Uint8Array(buf);
  const candidates: string[] = [];

  // 1. Scan for UTF-16LE text runs (Office PowerPoint stores Unicode strings as UTF-16LE in TextCharsAtom)
  let current = '';
  for (let i = 0; i + 1 < Math.min(bytes.length, 4 * 1024 * 1024); i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    const isReadable =
      code === 0x0a ||
      code === 0x0d ||
      code === 0x20 ||
      (code >= 0x21 && code <= 0x7e) ||
      (code >= 0x00c0 && code <= 0x1ef9) || // Vietnamese / Latin Extended
      (code >= 0x4e00 && code <= 0x9fff); // CJK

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
  if (deduped.length === 0) return [];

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
    });
  }
  return slides;
}

export const PresentationFilePreview: React.FC<PresentationFilePreviewProps> = ({
  src,
  fileId,
  fileName,
  fileSize,
  onDownload,
  maxHeightClass = 'max-h-[62dvh]',
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [slides, setSlides] = useState<ParsedSlide[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isLegacyExtracted, setIsLegacyExtracted] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [showNotes, setShowNotes] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [reloadTick, setReloadTick] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    const loadPresentation = async () => {
      setLoading(true);
      setError(null);
      setSlides([]);
      setCurrentIndex(0);
      setIsLegacyExtracted(false);

      try {
        let buffer: ArrayBuffer | null = null;

        // 1. Check IndexedDB cached blob
        const idbKeys = [fileId, fileName].filter(Boolean) as string[];
        for (const key of idbKeys) {
          const localBlob = await getFileBlobLocally(key).catch(() => null);
          if (localBlob && localBlob.size > 0) {
            if (localBlob.size > MAX_PRESENTATION_BYTES) {
              throw new Error(
                pick(
                  'Tệp trình chiếu quá lớn để giải mã trực tiếp trên trình duyệt (>80 MB). Hãy tải về máy để xem.',
                  'Presentation file is too large to parse in browser (>80 MB). Please download to view.',
                  '演示文稿过大（>80 MB），请下载后查看。'
                )
              );
            }
            buffer = await localBlob.arrayBuffer();
            break;
          }
        }

        // 2. Fetch from URL or Data URL if not in IndexedDB
        if (!buffer) {
          const rawSrc = (src || '').trim();
          if (!rawSrc) {
            throw new Error(
              pick('Không tìm thấy dữ liệu tệp trình chiếu.', 'Presentation source not found.', '未找到演示文稿数据源。')
            );
          }

          if (rawSrc.startsWith('data:')) {
            buffer = decodeDataUrlToArrayBuffer(rawSrc);
          } else {
            const resolved = resolveApiUrl(rawSrc);
            let fetchedBuffer: ArrayBuffer | null = null;
            try {
              const res = await fetch(resolved, {
                credentials: resolved.startsWith('/') ? 'include' : 'omit',
              });
              if (res.ok) {
                fetchedBuffer = await res.arrayBuffer();
              }
            } catch {}

            if (!fetchedBuffer || fetchedBuffer.byteLength === 0) {
              const fb = await resolveMediaFallbackUrl(resolved, fileId, {
                allowManifestAssembly: true,
                maxManifestBytes: MAX_PRESENTATION_BYTES,
              });
              if (fb?.url) {
                const fbRes = await fetch(fb.url);
                if (fbRes.ok) {
                  fetchedBuffer = await fbRes.arrayBuffer();
                }
              }
            }
            buffer = fetchedBuffer;
          }
        }

        if (!buffer || buffer.byteLength === 0) {
          throw new Error(
            pick(
              'Không thể tải dữ liệu tệp trình chiếu từ máy chủ.',
              'Could not load presentation file from server.',
              '无法从服务器加载演示文稿。'
            )
          );
        }

        // 3. Detect ZIP signature (PK\x03\x04) vs Legacy OLE2 (.ppt)
        const header = new Uint8Array(buffer.slice(0, 4));
        const isZip = header[0] === 0x50 && header[1] === 0x4b;

        let parsed: ParsedSlide[] = [];
        let legacyMode = false;

        if (isZip) {
          const zip = await JSZip.loadAsync(buffer);
          const lowerName = fileName.toLowerCase();
          if (lowerName.endsWith('.odp') || zip.file('content.xml')) {
            parsed = await parseOdpArchive(zip, createdUrls);
          } else {
            parsed = await parsePptxArchive(zip, createdUrls);
          }
        } else {
          legacyMode = true;
          parsed = extractLegacyPptTextSlides(buffer);
        }

        if (cancelled) return;

        if (parsed.length === 0) {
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

        setSlides(parsed);
        setIsLegacyExtracted(legacyMode);
        setLoading(false);
      } catch (err: any) {
        if (cancelled) return;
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
      for (const url of createdUrls) {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }
    };
  }, [src, fileId, fileName, reloadTick]);

  // Keyboard navigation between slides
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

  if (loading) {
    return (
      <div className="w-full py-12 flex flex-col items-center justify-center gap-3 text-slate-300">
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

  return (
    <div className={`w-full flex flex-col gap-3 ${zoomed ? 'max-w-5xl' : 'max-w-4xl'} mx-auto clsend-enter`}>
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-800 text-xs">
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
              {pick('Văn bản trích xuất .PPT', 'Extracted .PPT text', '提取的 .PPT 文本')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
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
            onClick={() => setZoomed((v) => !v)}
            className="hidden sm:flex p-1.5 rounded-lg bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title={zoomed ? pick('Thu gọn', 'Compact', '紧凑') : pick('Phóng rộng', 'Expand', '放大')}
          >
            {zoomed ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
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

      {/* Main Slide Canvas OR Slide Grid */}
      {showGrid ? (
        <div className={`overflow-y-auto ${maxHeightClass} grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-1 modal-scrollable clsend-enter`}>
          {slides.map((s, idx) => (
            <button
              key={s.index}
              type="button"
              onClick={() => {
                setCurrentIndex(idx);
                setShowGrid(false);
              }}
              className={`clsend-card-interactive text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between min-h-[116px] ${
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
                {s.paragraphs[0] && (
                  <p className="text-[10px] text-slate-400 line-clamp-2">{s.paragraphs[0]}</p>
                )}
              </div>
              {s.images.length > 0 && (
                <div className="mt-2 h-12 rounded-lg overflow-hidden border border-slate-700/60 bg-slate-950">
                  <img src={s.images[0]} alt="" className="w-full h-full object-cover" />
                </div>
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="relative flex flex-col gap-2.5">
          {/* 16:9 Slide Stage */}
          <div
            key={activeSlide.index}
            className={`clsend-enter relative w-full rounded-2xl border border-slate-700/80 shadow-2xl overflow-y-auto modal-scrollable ${maxHeightClass} min-h-[240px] sm:min-h-[340px] p-5 sm:p-8 flex flex-col justify-between`}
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
                  <div
                    className={`grid gap-2.5 ${
                      activeSlide.images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {activeSlide.images.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl overflow-hidden border border-slate-700/70 bg-slate-950/70 flex items-center justify-center p-1.5"
                      >
                        <img
                          src={imgUrl}
                          alt={`Slide ${activeSlide.index} graphic ${idx + 1}`}
                          className="max-h-56 w-auto max-w-full object-contain rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {!activeSlide.title &&
                  activeSlide.paragraphs.length === 0 &&
                  activeSlide.images.length === 0 && (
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

          {/* Speaker Notes Drawer */}
          {showNotes && activeSlide.notes && (
            <div className="clsend-enter p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100 leading-relaxed max-h-32 overflow-y-auto">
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
      {slides.length > 1 && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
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
            {slides.slice(0, 24).map((s, idx) => (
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
            {slides.length > 24 && (
              <span className="text-[11px] text-slate-500 font-mono px-1">
                +{slides.length - 24}
              </span>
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
