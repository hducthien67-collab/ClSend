import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { formatFileSize } from '../utils/device';
import { loadPreviewFileBlob } from '../utils/previewFileLoader';
import { openSafeExternalTab } from '../utils/fileDownload';

export function isPdfPreviewableFile(fileName?: string, mimeType?: string): boolean {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const cleanName = (fileName || '').split('?')[0].split('#')[0].trim();
  const ext = cleanName.includes('.') ? cleanName.split('.').pop()?.toLowerCase() || '' : '';
  return mime === 'application/pdf' || mime.endsWith('/pdf') || ext === 'pdf';
}

export interface PdfFilePreviewProps {
  src?: string;
  fileId?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  onDownload?: () => void;
  maxHeightClass?: string;
}

const MAX_PDF_BYTES = 80 * 1024 * 1024;

export const PdfFilePreview: React.FC<PdfFilePreviewProps> = ({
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
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [actualBytes, setActualBytes] = useState<number>(fileSize || 0);
  const [isFullscreen, setIsFullscreen] = useState(false);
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

  useEffect(() => {
    let cancelled = false;
    let createdBlobUrl: string | null = null;
    const controller = new AbortController();

    const loadPdf = async () => {
      setLoading(true);
      setError(null);
      setPdfBlobUrl(null);

      try {
        const blob = await loadPreviewFileBlob({
          src,
          fileId,
          fileName,
          fileSize,
          maxBytes: MAX_PDF_BYTES,
          signal: controller.signal,
        });

        const head = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
        const headAscii = new TextDecoder('latin1').decode(head);
        if (!headAscii.includes('%PDF-')) {
          throw new Error(
            pick(
              'Dữ liệu tải về không đúng định dạng PDF hợp lệ.',
              'Downloaded payload is not a valid PDF document.',
              '下载的数据不是有效的 PDF 文档。'
            )
          );
        }

        if (cancelled) return;
        const typedPdf = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
        createdBlobUrl = URL.createObjectURL(typedPdf);
        setActualBytes(typedPdf.size);
        setPdfBlobUrl(createdBlobUrl);
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(err?.message || pick('Không thể hiển thị tệp PDF này.', 'Could not preview this PDF file.', '无法预览此 PDF 文件。'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      controller.abort();
      if (createdBlobUrl) {
        try {
          URL.revokeObjectURL(createdBlobUrl);
        } catch {}
      }
    };
  }, [src, fileId, fileName, fileSize, reloadNonce]);

  if (loading) {
    return (
      <div className="w-full py-14 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-rose-400" />
        <p className="text-xs font-medium">{pick('Đang tải tài liệu PDF...', 'Loading PDF document...', '正在加载 PDF 文档...')}</p>
      </div>
    );
  }

  if (error || !pdfBlobUrl) {
    return (
      <div className="w-full py-10 px-4 flex flex-col items-center justify-center text-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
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
          <FileText className="w-4 h-4 text-rose-400 shrink-0" />
          <span className="font-mono font-bold text-rose-300 uppercase">PDF</span>
          {actualBytes > 0 && (
            <>
              <span>•</span>
              <span className="tabular-nums">{formatFileSize(actualBytes)}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => openSafeExternalTab(pdfBlobUrl)}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            title={pick('Mở PDF trong tab mới', 'Open PDF in new tab', '在新标签页打开 PDF')}
          >
            <ExternalLink className="w-3.5 h-3.5 text-rose-400" />
            <span>{pick('Mở tab mới', 'Open tab', '新标签打开')}</span>
          </button>

          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pick('Tải về', 'Download', '下载')}</span>
            </button>
          )}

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

      {/* Inline PDF Viewer */}
      <div className="w-full flex-1 min-h-[340px] rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-inner">
        <object data={`${pdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`} type="application/pdf" className="w-full h-full">
          <iframe
            src={`${pdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`}
            title={fileName}
            className="w-full h-full border-0 bg-white"
          />
        </object>
      </div>
    </div>
  );
};

export default PdfFilePreview;
