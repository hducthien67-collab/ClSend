import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { getOfficeOnlineEmbedUrl, loadPreviewFileBlob } from '../utils/previewFileLoader';

const SPREADSHEET_EXTENSIONS = new Set(['xlsx', 'xlsm', 'xltx', 'xltm', 'xlsb', 'ods', 'csv', 'tsv', 'xls']);

export function isSpreadsheetPreviewableFile(fileName?: string, mimeType?: string): boolean {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const cleanName = (fileName || '').split('?')[0].split('#')[0].trim();
  const ext = cleanName.includes('.') ? cleanName.split('.').pop()?.toLowerCase() || '' : '';

  if (
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.template' ||
    mime === 'application/vnd.ms-excel.sheet.macroenabled.12' ||
    mime === 'application/vnd.ms-excel.sheet.binary.macroenabled.12' ||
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

function parseWorkbookViaSheetJs(arrayBuf: ArrayBuffer): ParsedSheet[] {
  const wb = XLSX.read(new Uint8Array(arrayBuf), {
    type: 'array',
    cellDates: true,
    cellNF: true,
    cellText: true,
  });

  const sheets: ParsedSheet[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;

    const rawMatrix = XLSX.utils.sheet_to_json<any[]>(ws, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false,
    });

    const totalRows = rawMatrix.length;
    const rows = rawMatrix
      .slice(0, MAX_RENDER_ROWS)
      .map((r) => {
        const arr = (Array.isArray(r) ? r : []).slice(0, MAX_RENDER_COLS).map((cell) => {
          if (cell === null || cell === undefined) return '';
          if (cell instanceof Date && !isNaN(cell.getTime())) {
            return cell.toLocaleDateString();
          }
          return String(cell);
        });
        while (arr.length > 0 && arr[arr.length - 1] === '') arr.pop();
        return arr;
      })
      .filter((r) => r.some((c) => c !== ''));

    sheets.push({
      name: name || `Sheet${sheets.length + 1}`,
      rows,
      totalRows: Math.max(totalRows, rows.length),
      truncated: totalRows > MAX_RENDER_ROWS,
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
  maxHeightClass = 'h-full',
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [isLegacyNotice, setIsLegacyNotice] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);
  const [wrapCells, setWrapCells] = useState(true);
  const [viewMode, setViewMode] = useState<'local' | 'office'>('local');
  const [reloadNonce, setReloadNonce] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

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
    const controller = new AbortController();

    const loadWorkbook = async () => {
      setLoading(true);
      setError(null);
      setSheets([]);
      setActiveSheetIdx(0);
      setIsLegacyNotice(false);

      try {
        const blob = await loadPreviewFileBlob({
          src,
          fileId,
          fileName,
          fileSize,
          maxBytes: MAX_SPREADSHEET_BYTES,
          signal: controller.signal,
        });
        const arrayBuf = await blob.arrayBuffer();
        if (cancelled) return;

        let parsed: ParsedSheet[] = [];
        if (ext === 'csv' || ext === 'tsv') {
          const txt = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(arrayBuf));
          parsed = [parseDelimitedText(txt, ext === 'tsv' ? '\t' : undefined)];
        } else {
          try {
            parsed = parseWorkbookViaSheetJs(arrayBuf);
          } catch {
            parsed = extractLegacyXlsSheet(arrayBuf);
            if (parsed.length > 0) setIsLegacyNotice(true);
          }
        }

        if (cancelled) return;
        if (parsed.length === 0 || parsed.every((s) => s.rows.length === 0)) {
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
        if (cancelled || err?.name === 'AbortError') return;
        setError(err?.message || pick('Không thể đọc bảng tính Excel.', 'Could not read spreadsheet.', '无法读取电子表格。'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadWorkbook();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [src, fileId, fileName, ext, fileSize, reloadNonce]);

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
    <div
      ref={rootRef}
      className={`w-full flex flex-col gap-2.5 flex-1 min-h-0 ${
        isFullscreen ? 'bg-slate-950 p-3 sm:p-5 h-screen' : maxHeightClass
      }`}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-800 shrink-0">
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
          {viewMode === 'local' && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={pick('Lọc dòng...', 'Filter rows...', '筛选行...')}
                  className="pl-7 pr-6 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 w-32 sm:w-44"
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

              <div className="flex items-center gap-0.5 bg-slate-800/90 border border-slate-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.max(70, z - 15))}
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
                  onClick={() => setZoomPct((z) => Math.min(160, z + 15))}
                  className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-700 cursor-pointer"
                  title={pick('Phóng to', 'Zoom in', '放大')}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setWrapCells((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer border ${
                  wrapCells
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                }`}
                title={pick('Xuống dòng trong ô', 'Wrap cell text', '单元格换行')}
              >
                <WrapText className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{pick('Xuống dòng', 'Wrap', '换行')}</span>
              </button>
            </>
          )}

          {officeOnline.available && (
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'local' ? 'office' : 'local'))}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                viewMode === 'office'
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{viewMode === 'office' ? pick('Bảng nội bộ', 'Built-in', '内置表格') : 'Office Online'}</span>
            </button>
          )}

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
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title={isFullscreen ? pick('Thoát toàn màn hình', 'Exit fullscreen', '退出全屏') : pick('Toàn màn hình', 'Fullscreen', '全屏')}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {viewMode === 'office' && officeOnline.embedUrl ? (
        <div className="w-full flex-1 min-h-[380px] rounded-2xl overflow-hidden border border-slate-800 bg-white">
          <iframe src={officeOnline.embedUrl} title={fileName} className="w-full h-full border-0" />
        </div>
      ) : (
        <>
          {/* Sheet Tabs */}
          {sheets.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar shrink-0">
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
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 shrink-0">
              {pick(
                'Định dạng Excel cũ — hiển thị chuỗi dữ liệu trích xuất. Tải về để xem đầy đủ công thức & định dạng.',
                'Legacy Excel format — showing extracted strings. Download for full formulas and formatting.',
                '旧版 Excel — 显示提取文本。请下载查看完整公式与格式。'
              )}
            </div>
          )}

          {/* Grid Table */}
          <div className="w-full flex-1 min-h-[260px] overflow-auto rounded-2xl bg-slate-950 border border-slate-800 shadow-inner modal-scrollable">
            {filteredRows.length === 0 ? (
              <p className="text-center py-8 text-xs text-slate-400">
                {pick('Không có dữ liệu phù hợp.', 'No matching rows.', '没有匹配的行。')}
              </p>
            ) : (
              <table
                className="w-full text-left border-collapse"
                style={{ fontSize: `${Math.round(12 * (zoomPct / 100))}px` }}
              >
                <thead className="sticky top-0 z-10 bg-slate-900 border-b border-slate-800">
                  <tr>
                    <th className="sticky left-0 z-20 bg-slate-900 px-2.5 py-2 text-[10px] font-mono text-slate-500 border-r border-slate-800 w-10 text-center">
                      #
                    </th>
                    {Array.from({ length: maxCols }, (_, colIdx) => (
                      <th
                        key={colIdx}
                        className="px-3 py-2 text-[10px] font-mono font-bold text-slate-400 border-r border-slate-800/80 last:border-r-0 min-w-[96px]"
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
                        const isNum = val !== '' && /^-?[$€£¥₫]?\s*\d[\d,.]*%?$/.test(val.trim());
                        return (
                          <td
                            key={colIdx}
                            className={`px-3 py-1.5 border-r border-slate-800/50 last:border-r-0 select-text ${
                              wrapCells ? 'whitespace-pre-wrap max-w-[360px]' : 'whitespace-nowrap'
                            } ${isNum ? 'font-mono tabular-nums text-emerald-300 text-right' : ''}`}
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
            <p className="text-[11px] text-slate-400 text-center shrink-0">
              {pick(
                `Hiển thị ${MAX_RENDER_ROWS.toLocaleString()} dòng đầu tiên trên tổng ${activeSheet.totalRows.toLocaleString()} dòng.`,
                `Showing first ${MAX_RENDER_ROWS.toLocaleString()} of ${activeSheet.totalRows.toLocaleString()} rows.`,
                `显示前 ${MAX_RENDER_ROWS.toLocaleString()} 行（共 ${activeSheet.totalRows.toLocaleString()} 行）。`
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
};
