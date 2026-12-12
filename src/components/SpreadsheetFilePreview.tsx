import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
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

const SPREADSHEET_EXTENSIONS = new Set(['xlsx', 'xlsm', 'xltx', 'xltm', 'ods', 'csv', 'tsv', 'xls']);

export function isSpreadsheetPreviewableFile(fileName?: string, mimeType?: string): boolean {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const cleanName = (fileName || '').split('?')[0].split('#')[0].trim();
  const ext = cleanName.includes('.') ? cleanName.split('.').pop()?.toLowerCase() || '' : '';

  if (
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.template' ||
    mime === 'application/vnd.ms-excel.sheet.macroenabled.12' ||
    mime === 'application/vnd.ms-excel' ||
    mime === 'application/vnd.oasis.opendocument.spreadsheet' ||
    mime === 'text/csv' ||
    mime === 'application/csv' ||
    mime === 'text/tab-separated-values' ||
    mime.includes('spreadsheetml')
  ) {
    return true;
  }

  return Boolean(ext && SPREADSHEET_EXTENSIONS.has(ext));
}

export interface ParsedSheet {
  name: string;
  rows: string[][];
  totalRows: number;
  truncated: boolean;
}

export interface SpreadsheetFilePreviewProps {
  src?: string;
  fileId?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  onDownload?: () => void;
  maxHeightClass?: string;
}

const MAX_SPREADSHEET_BYTES = 50 * 1024 * 1024;
const MAX_RENDER_ROWS = 2000;
const MAX_RENDER_COLS = 80;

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

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  if (!letters) return -1;
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function indexToColLabel(index: number): string {
  let n = index + 1;
  let label = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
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

function parseDelimitedText(text: string, forcedDelimiter?: string): ParsedSheet {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const delimiter =
    forcedDelimiter ||
    ((firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length
      ? '\t'
      : (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length
      ? ';'
      : ',');

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (rows.length >= MAX_RENDER_ROWS) break;
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (rows.length >= MAX_RENDER_ROWS) break;
    } else {
      cell += ch;
    }
  }
  if ((cell.length > 0 || row.length > 0) && rows.length < MAX_RENDER_ROWS) {
    row.push(cell);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((c) => c !== ''));
  const totalLines = clean.split(/\r?\n/).length;
  return {
    name: delimiter === '\t' ? 'TSV' : 'CSV',
    rows: nonEmpty,
    totalRows: Math.max(nonEmpty.length, totalLines),
    truncated: totalLines > MAX_RENDER_ROWS,
  };
}

async function parseXlsxArchive(zip: JSZip): Promise<ParsedSheet[]> {
  const parser = new DOMParser();

  // 1. Load shared strings
  const sharedStrings: string[] = [];
  const sstFile = zip.file('xl/sharedStrings.xml');
  if (sstFile) {
    const sstXml = await sstFile.async('text');
    const sstDoc = parser.parseFromString(sstXml, 'application/xml');
    const siList = Array.from(sstDoc.getElementsByTagName('*')).filter((el) => el.localName === 'si');
    for (const si of siList) {
      const ts = Array.from(si.getElementsByTagName('*')).filter((el) => el.localName === 't');
      sharedStrings.push(ts.map((t) => t.textContent || '').join(''));
    }
  }

  // 2. Map sheet names to paths via workbook.xml + workbook.xml.rels
  const relMap = new Map<string, string>();
  const relsFile = zip.file('xl/_rels/workbook.xml.rels');
  if (relsFile) {
    const relXml = await relsFile.async('text');
    const relDoc = parser.parseFromString(relXml, 'application/xml');
    const rels = Array.from(relDoc.getElementsByTagName('*')).filter((el) => el.localName === 'Relationship');
    for (const r of rels) {
      const id = r.getAttribute('Id') || '';
      const target = r.getAttribute('Target') || '';
      if (id && target) relMap.set(id, normalizeZipPath('xl/', target));
    }
  }

  const sheetSpecs: { name: string; path: string }[] = [];
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    const wbXml = await wbFile.async('text');
    const wbDoc = parser.parseFromString(wbXml, 'application/xml');
    const sheetEls = Array.from(wbDoc.getElementsByTagName('*')).filter((el) => el.localName === 'sheet');
    for (let idx = 0; idx < sheetEls.length; idx++) {
      const el = sheetEls[idx];
      const name = el.getAttribute('name') || `Sheet${idx + 1}`;
      const rId =
        el.getAttribute('r:id') ||
        el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
        '';
      const resolvedPath = (rId && relMap.get(rId)) || `xl/worksheets/sheet${idx + 1}.xml`;
      if (zip.file(resolvedPath)) {
        sheetSpecs.push({ name, path: resolvedPath });
      }
    }
  }

  if (sheetSpecs.length === 0) {
    const fallbackEntries = Object.keys(zip.files)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n))
      .sort((a, b) => {
        const na = parseInt(a.match(/sheet(\d+)\.xml/i)?.[1] || '0', 10);
        const nb = parseInt(b.match(/sheet(\d+)\.xml/i)?.[1] || '0', 10);
        return na - nb;
      });
    fallbackEntries.forEach((p, idx) => sheetSpecs.push({ name: `Sheet${idx + 1}`, path: p }));
  }

  const parsedSheets: ParsedSheet[] = [];

  for (const spec of sheetSpecs) {
    const wsFile = zip.file(spec.path);
    if (!wsFile) continue;
    const wsXml = await wsFile.async('text');
    const wsDoc = parser.parseFromString(wsXml, 'application/xml');
    const rowNodes = Array.from(wsDoc.getElementsByTagName('*')).filter((el) => el.localName === 'row');

    const rows: string[][] = [];
    const totalRows = rowNodes.length;
    const cappedCount = Math.min(totalRows, MAX_RENDER_ROWS);

    for (let r = 0; r < cappedCount; r++) {
      const rowEl = rowNodes[r];
      const cellNodes = Array.from(rowEl.children).filter((el) => el.localName === 'c');
      const rowArr: string[] = [];

      for (let cIdx = 0; cIdx < cellNodes.length; cIdx++) {
        const cEl = cellNodes[cIdx];
        const ref = cEl.getAttribute('r') || '';
        const colIdx = ref ? colRefToIndex(ref) : cIdx;
        if (colIdx < 0 || colIdx >= MAX_RENDER_COLS) continue;

        const tAttr = (cEl.getAttribute('t') || '').toLowerCase();
        const vEl = Array.from(cEl.children).find((x) => x.localName === 'v');
        const isEl = Array.from(cEl.children).find((x) => x.localName === 'is');
        let val = '';

        if (tAttr === 's' && vEl) {
          const sIdx = parseInt(vEl.textContent || '0', 10);
          val = sharedStrings[sIdx] ?? '';
        } else if (tAttr === 'inlineStr' || tAttr === 'inlinestr') {
          if (isEl) {
            val = Array.from(isEl.getElementsByTagName('*'))
              .filter((x) => x.localName === 't')
              .map((x) => x.textContent || '')
              .join('');
          }
        } else if (tAttr === 'b' && vEl) {
          val = vEl.textContent === '1' ? 'TRUE' : 'FALSE';
        } else if (vEl) {
          val = vEl.textContent || '';
        }

        while (rowArr.length <= colIdx) rowArr.push('');
        rowArr[colIdx] = val;
      }

      if (rowArr.some((x) => x !== '')) {
        rows.push(rowArr);
      }
    }

    parsedSheets.push({
      name: spec.name,
      rows,
      totalRows,
      truncated: totalRows > MAX_RENDER_ROWS,
    });
  }

  return parsedSheets;
}

async function parseOdsArchive(zip: JSZip): Promise<ParsedSheet[]> {
  const contentFile = zip.file('content.xml');
  if (!contentFile) return [];
  const xmlStr = await contentFile.async('text');
  const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const tables = Array.from(doc.getElementsByTagName('*')).filter((el) => el.localName === 'table');

  const sheets: ParsedSheet[] = [];
  for (let sIdx = 0; sIdx < tables.length; sIdx++) {
    const tbl = tables[sIdx];
    const sheetName = tbl.getAttribute('table:name') || tbl.getAttribute('name') || `Sheet${sIdx + 1}`;
    const rowNodes = Array.from(tbl.children).filter((el) => el.localName === 'table-row');
    const rows: string[][] = [];

    for (let r = 0; r < Math.min(rowNodes.length, MAX_RENDER_ROWS); r++) {
      const tr = rowNodes[r];
      const cells = Array.from(tr.children).filter(
        (el) => el.localName === 'table-cell' || el.localName === 'covered-table-cell'
      );
      const rowArr: string[] = [];
      for (const cell of cells) {
        const repeatRaw = parseInt(cell.getAttribute('table:number-columns-repeated') || '1', 10);
        const repeat = Math.min(Number.isFinite(repeatRaw) && repeatRaw > 0 ? repeatRaw : 1, 20);
        const txt = (cell.textContent || '').replace(/\s+/g, ' ').trim();
        for (let k = 0; k < repeat && rowArr.length < MAX_RENDER_COLS; k++) {
          rowArr.push(txt);
        }
      }
      while (rowArr.length > 0 && rowArr[rowArr.length - 1] === '') rowArr.pop();
      if (rowArr.length > 0) rows.push(rowArr);
    }

    sheets.push({
      name: sheetName,
      rows,
      totalRows: rowNodes.length,
      truncated: rowNodes.length > MAX_RENDER_ROWS,
    });
  }
  return sheets;
}

function extractLegacyXlsSheet(buf: ArrayBuffer): ParsedSheet[] {
  const bytes = new Uint8Array(buf);
  const strings: string[] = [];
  let cur = '';
  for (let i = 0; i + 1 < Math.min(bytes.length, 3 * 1024 * 1024); i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    const ok =
      code === 0x20 ||
      (code >= 0x21 && code <= 0x7e) ||
      (code >= 0x00c0 && code <= 0x1ef9) ||
      (code >= 0x4e00 && code <= 0x9fff);
    if (ok) {
      cur += String.fromCharCode(code);
    } else {
      const c = cur.replace(/\s+/g, ' ').trim();
      if (
        c.length >= 2 &&
        /[a-zA-Z0-9\u00C0-\u1EF9]/.test(c) &&
        !/^(Root Entry|Workbook|SummaryInformation|Calibri|Arial)/i.test(c)
      ) {
        strings.push(c);
      }
      cur = '';
    }
  }
  const unique = Array.from(new Set(strings));
  if (unique.length === 0) return [];
  const rows = unique.slice(0, 500).map((val, idx) => [String(idx + 1), val]);
  return [
    {
      name: 'Extracted Data',
      rows,
      totalRows: unique.length,
      truncated: unique.length > 500,
    },
  ];
}

export const SpreadsheetFilePreview: React.FC<SpreadsheetFilePreviewProps> = ({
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
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [isLegacyNotice, setIsLegacyNotice] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const ext = useMemo(() => {
    const clean = (fileName || '').split('?')[0].split('#')[0].trim();
    return clean.includes('.') ? clean.split('.').pop()?.toLowerCase() || '' : '';
  }, [fileName]);

  useEffect(() => {
    let cancelled = false;

    const loadWorkbook = async () => {
      setLoading(true);
      setError(null);
      setSheets([]);
      setActiveSheetIdx(0);
      setIsLegacyNotice(false);

      if (fileSize && fileSize > MAX_SPREADSHEET_BYTES) {
        setError(
          pick(
            'Bảng tính vượt quá 50 MB để xem trực tiếp trên trình duyệt. Vui lòng tải về máy.',
            'Spreadsheet exceeds 50 MB for browser preview. Please download to open.',
            '表格超过 50 MB，请下载后在本地查看。'
          )
        );
        setLoading(false);
        return;
      }

      try {
        let arrayBuf: ArrayBuffer | null = null;
        if (fileId) {
          const cached = await getFileBlobLocally(fileId).catch(() => null);
          if (cached && cached.size > 0) arrayBuf = await cached.arrayBuffer();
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
                maxManifestBytes: MAX_SPREADSHEET_BYTES,
              });
              if (fb?.url) {
                const fbRes = await fetch(fb.url);
                if (fbRes.ok) arrayBuf = await fbRes.arrayBuffer();
              }
            }
          }
        }

        if (!arrayBuf || arrayBuf.byteLength === 0) {
          throw new Error(pick('Không tải được dữ liệu bảng tính.', 'Unable to load spreadsheet data.', '无法加载表格数据。'));
        }
        if (cancelled) return;

        let parsed: ParsedSheet[] = [];
        if (ext === 'csv' || ext === 'tsv') {
          const txt = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(arrayBuf));
          parsed = [parseDelimitedText(txt, ext === 'tsv' ? '\t' : undefined)];
        } else if (ext === 'xls') {
          parsed = extractLegacyXlsSheet(arrayBuf);
          setIsLegacyNotice(true);
        } else {
          try {
            const zip = await JSZip.loadAsync(arrayBuf);
            if (ext === 'ods' || zip.file('content.xml')) {
              parsed = await parseOdsArchive(zip);
            } else {
              parsed = await parseXlsxArchive(zip);
            }
          } catch {
            parsed = extractLegacyXlsSheet(arrayBuf);
            setIsLegacyNotice(true);
          }
        }

        if (cancelled) return;
        if (parsed.length === 0) {
          throw new Error(
            pick(
              'Không đọc được dữ liệu ô bảng tính (tệp có thể trống hoặc được đặt mật khẩu).',
              'No readable cells found (the workbook may be empty or password-protected).',
              '无法读取单元格数据（文件可能为空或受密码保护）。'
            )
          );
        }
        setSheets(parsed);
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || pick('Không thể đọc bảng tính Excel.', 'Could not read spreadsheet.', '无法读取电子表格。'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadWorkbook();
    return () => {
      cancelled = true;
    };
  }, [src, fileId, ext, fileSize, reloadNonce]);

  const activeSheet = sheets[activeSheetIdx] || sheets[0];

  const maxCols = useMemo(() => {
    if (!activeSheet) return 0;
    return Math.min(
      MAX_RENDER_COLS,
      activeSheet.rows.reduce((max, r) => Math.max(max, r.length), 1)
    );
  }, [activeSheet]);

  const filteredRows = useMemo(() => {
    if (!activeSheet) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeSheet.rows;
    return activeSheet.rows.filter((r) => r.some((cell) => cell.toLowerCase().includes(q)));
  }, [activeSheet, searchQuery]);

  const handleDownloadActiveCsv = () => {
    if (!activeSheet) return;
    const csvLines = activeSheet.rows.map((r) =>
      r
        .map((cell) => {
          const s = String(cell ?? '');
          return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName.replace(/\.[^.]+$/, '')}_${activeSheet.name}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (loading) {
    return (
      <div className="w-full py-12 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
        <p className="text-xs font-medium">{pick('Đang đọc bảng tính Excel...', 'Loading spreadsheet...', '正在加载电子表格...')}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full py-10 px-4 flex flex-col items-center justify-center text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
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
          <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-mono font-bold text-emerald-300 uppercase">{ext || 'XLSX'}</span>
          <span>•</span>
          <span className="tabular-nums">
            {sheets.length} {pick('trang tính', sheets.length === 1 ? 'sheet' : 'sheets', '个工作表')}
          </span>
          {activeSheet && (
            <>
              <span>•</span>
              <span className="font-mono tabular-nums">
                {activeSheet.totalRows.toLocaleString()} × {maxCols}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick('Lọc dòng...', 'Filter rows...', '筛选行...')}
              className="pl-7 pr-6 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 w-36 sm:w-44"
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
            onClick={handleDownloadActiveCsv}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            title={pick('Xuất sheet hiện tại ra CSV', 'Export active sheet as CSV', '导出当前工作表为 CSV')}
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>CSV</span>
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

      {/* Sheet Tabs */}
      {sheets.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {sheets.map((s, idx) => (
            <button
              key={s.name + idx}
              type="button"
              onClick={() => setActiveSheetIdx(idx)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border cursor-pointer ${
                idx === activeSheetIdx
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                  : 'bg-slate-900 text-slate-400 hover:text-white border-slate-800'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {isLegacyNotice && (
        <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
          {pick(
            'Định dạng Excel cũ (.xls) — hiển thị chuỗi dữ liệu trích xuất. Tải về để xem đầy đủ công thức & định dạng.',
            'Legacy Excel format (.xls) — showing extracted strings. Download for full formulas and formatting.',
            '旧版 Excel (.xls) — 显示提取文本。请下载查看完整公式与格式。'
          )}
        </div>
      )}

      {/* Grid Table */}
      <div
        className={`w-full overflow-auto rounded-2xl bg-slate-950 border border-slate-800 shadow-inner ${
          expanded ? 'max-h-[76dvh]' : maxHeightClass
        }`}
      >
        {filteredRows.length === 0 ? (
          <p className="text-center py-8 text-xs text-slate-400">
            {pick('Không có dữ liệu phù hợp.', 'No matching rows.', '没有匹配的行。')}
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800">
              <tr>
                <th className="sticky left-0 z-20 bg-slate-900 px-2.5 py-2 text-[10px] font-mono text-slate-500 border-r border-slate-800 w-10 text-center">
                  #
                </th>
                {Array.from({ length: maxCols }, (_, colIdx) => (
                  <th
                    key={colIdx}
                    className="px-3 py-2 text-[10px] font-mono font-bold text-slate-400 border-r border-slate-800/80 last:border-r-0 min-w-[90px]"
                  >
                    {indexToColLabel(colIdx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={
                    rIdx === 0 && !searchQuery
                      ? 'bg-emerald-500/10 text-white font-semibold border-b border-slate-800'
                      : 'border-b border-slate-800/60 hover:bg-slate-900/60 text-slate-200'
                  }
                >
                  <td className="sticky left-0 bg-slate-900/95 px-2.5 py-1.5 text-[10px] font-mono text-slate-500 border-r border-slate-800 text-center tabular-nums">
                    {rIdx + 1}
                  </td>
                  {Array.from({ length: maxCols }, (_, colIdx) => {
                    const val = row[colIdx] ?? '';
                    const isNum = val !== '' && /^-?\d+([.,]\d+)?%?$/.test(val.trim());
                    return (
                      <td
                        key={colIdx}
                        className={`px-3 py-1.5 border-r border-slate-800/50 last:border-r-0 whitespace-pre-wrap max-w-[320px] ${
                          isNum ? 'font-mono tabular-nums text-emerald-300' : ''
                        }`}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {activeSheet?.truncated && (
        <p className="text-[11px] text-slate-400 text-center">
          {pick(
            `Hiển thị ${MAX_RENDER_ROWS.toLocaleString()} dòng đầu tiên trên tổng ${activeSheet.totalRows.toLocaleString()} dòng.`,
            `Showing first ${MAX_RENDER_ROWS.toLocaleString()} of ${activeSheet.totalRows.toLocaleString()} rows.`,
            `显示前 ${MAX_RENDER_ROWS.toLocaleString()} 行（共 ${activeSheet.totalRows.toLocaleString()} 行）。`
          )}
        </p>
      )}
    </div>
  );
};
