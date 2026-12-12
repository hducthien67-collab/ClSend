import React, { useState, useEffect, useMemo } from 'react';
import {
  Copy,
  Check,
  Download,
  Loader2,
  AlertCircle,
  WrapText,
  ListOrdered,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { resolveApiUrl } from '../utils/apiOrigin';
import { getFileBlobLocally } from '../utils/idbStorage';
import { resolveMediaFallbackUrl } from '../utils/fileDownload';
import { formatFileSize } from '../utils/device';

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'mdx', 'json', 'jsonc', 'json5', 'csv', 'tsv',
  'log', 'xml', 'yaml', 'yml', 'ini', 'conf', 'cfg', 'env', 'properties',
  'toml', 'sql', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'py', 'pyw',
  'html', 'htm', 'xhtml', 'css', 'scss', 'sass', 'less', 'rs', 'go',
  'java', 'kt', 'kts', 'c', 'cpp', 'cc', 'cxx', 'h', 'hpp', 'cs', 'php',
  'rb', 'pl', 'lua', 'r', 'swift', 'dart', 'sh', 'bash', 'zsh', 'fish',
  'bat', 'cmd', 'ps1', 'vue', 'svelte', 'astro', 'graphql', 'gql',
  'prisma', 'dockerfile', 'gitignore', 'gitattributes', 'editorconfig',
  'srt', 'vtt', 'ass', 'sub', 'tex', 'rtf', 'diff', 'patch',
]);

const TEXT_BASENAMES = new Set([
  'readme', 'license', 'licence', 'changelog', 'contributing', 'authors',
  'makefile', 'dockerfile', 'procfile', 'gemfile', 'rakefile', '.env',
  '.gitignore', '.gitattributes', '.editorconfig', '.npmrc', '.nvmrc',
]);

export function isTextPreviewableFile(fileName?: string, mimeType?: string): boolean {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const cleanName = (fileName || '').split('?')[0].split('#')[0].trim();
  const baseName = cleanName.split('/').pop()?.toLowerCase() || '';
  const ext = baseName.includes('.') ? baseName.split('.').pop()?.toLowerCase() || '' : '';

  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/ld+json' ||
    mime === 'application/xml' ||
    mime === 'application/xhtml+xml' ||
    mime === 'application/javascript' ||
    mime === 'application/x-javascript' ||
    mime === 'application/typescript' ||
    mime === 'application/x-typescript' ||
    mime === 'application/x-yaml' ||
    mime === 'application/yaml' ||
    mime === 'application/toml' ||
    mime === 'application/sql' ||
    mime === 'application/x-sh' ||
    mime === 'application/x-httpd-php'
  ) {
    return true;
  }

  if (ext && TEXT_EXTENSIONS.has(ext)) {
    return true;
  }

  if (baseName && TEXT_BASENAMES.has(baseName)) {
    return true;
  }

  return false;
}

const MAX_PREVIEW_BYTES = 1.5 * 1024 * 1024; // 1.5 MB preview ceiling to keep UI responsive

function decodeDataUrlToText(dataUrl: string): string | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    if (header.includes(';base64')) {
      const binary = atob(payload);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

export interface TextFilePreviewProps {
  src?: string;
  fileId?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  initialText?: string;
  onDownload?: () => void;
  maxHeightClass?: string;
}

export const TextFilePreview: React.FC<TextFilePreviewProps> = ({
  src,
  fileId,
  fileName,
  fileSize,
  initialText,
  onDownload,
  maxHeightClass = 'max-h-[58dvh]',
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [content, setContent] = useState<string>(initialText ?? '');
  const [loading, setLoading] = useState<boolean>(initialText === undefined);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [wordWrap, setWordWrap] = useState<boolean>(true);
  const [showLineNumbers, setShowLineNumbers] = useState<boolean>(true);
  const [reloadTick, setReloadTick] = useState<number>(0);

  useEffect(() => {
    if (initialText !== undefined) {
      setContent(initialText);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadText = async () => {
      setLoading(true);
      setError(null);
      setTruncated(false);

      try {
        // 1. Try IndexedDB local blob first (instant for P2P & cached files)
        const idbKeys = [fileId, fileName].filter(Boolean) as string[];
        for (const key of idbKeys) {
          const localBlob = await getFileBlobLocally(key).catch(() => null);
          if (localBlob && localBlob.size > 0) {
            const slice =
              localBlob.size > MAX_PREVIEW_BYTES
                ? localBlob.slice(0, MAX_PREVIEW_BYTES)
                : localBlob;
            const buf = await slice.arrayBuffer();
            const text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
            if (!cancelled) {
              setContent(text);
              setTruncated(localBlob.size > MAX_PREVIEW_BYTES);
              setLoading(false);
            }
            return;
          }
        }

        const rawSrc = (src || '').trim();
        if (!rawSrc) {
          throw new Error(pick('Không tìm thấy nguồn dữ liệu văn bản.', 'Text data source not found.', '未找到文本数据源。'));
        }

        // 2. Data URL fast decode
        if (rawSrc.startsWith('data:')) {
          const decoded = decodeDataUrlToText(rawSrc);
          if (decoded !== null) {
            if (!cancelled) {
              setContent(decoded);
              setLoading(false);
            }
            return;
          }
        }

        // 3. Fetch remote / API / blob URL (with fallback assembly support)
        const resolvedUrl = resolveApiUrl(rawSrc);
        let response = await fetch(resolvedUrl, { signal: controller.signal }).catch(() => null);

        if (!response || !response.ok) {
          const fb = await resolveMediaFallbackUrl(resolvedUrl, fileId, {
            allowManifestAssembly: true,
            maxManifestBytes: 15 * 1024 * 1024,
          }).catch(() => null);
          if (fb?.url) {
            response = await fetch(fb.url, { signal: controller.signal }).catch(() => null);
          }
        }

        if (!response || !response.ok) {
          throw new Error(
            pick(
              'Không thể tải nội dung tệp để xem trực tiếp.',
              'Could not load file content for preview.',
              '无法加载文件内容进行预览。'
            )
          );
        }

        const buf = await response.arrayBuffer();
        const isOverLimit = buf.byteLength > MAX_PREVIEW_BYTES;
        const view = isOverLimit ? buf.slice(0, MAX_PREVIEW_BYTES) : buf;
        const decodedText = new TextDecoder('utf-8', { fatal: false }).decode(view);

        if (!cancelled) {
          setContent(decodedText);
          setTruncated(isOverLimit);
          setLoading(false);
        }
      } catch (err: any) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(
          err?.message ||
            pick('Lỗi khi đọc nội dung tệp văn bản.', 'Error reading text file.', '读取文本文件出错。')
        );
        setLoading(false);
      }
    };

    void loadText();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [src, fileId, fileName, initialText, reloadTick]);

  const lines = useMemo(() => {
    if (!content) return [''];
    return content.replace(/\r\n/g, '\n').split('\n');
  }, [content]);

  const handleCopy = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (loading) {
    return (
      <div className="w-full py-14 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
        <p className="text-xs font-medium text-slate-400">
          {pick('Đang tải nội dung văn bản...', 'Loading text content...', '正在加载文本内容...')}
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full py-10 px-4 flex flex-col items-center justify-center gap-3 text-center">
        <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <p className="text-xs sm:text-sm text-rose-300 font-medium max-w-md">{error}</p>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{pick('Thử lại', 'Retry', '重试')}</span>
          </button>
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pick('Tải về máy', 'Download', '下载')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-2.5 text-left">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/95 border border-slate-800 text-xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
          <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
            <FileText className="w-3.5 h-3.5" />
            <span>UTF-8</span>
          </span>
          <span>•</span>
          <span className="tabular-nums">
            {lines.length.toLocaleString()} {pick('dòng', 'lines', '行')}
          </span>
          <span>•</span>
          <span className="tabular-nums">
            {content.length.toLocaleString()} {pick('ký tự', 'chars', '字符')}
          </span>
          {typeof fileSize === 'number' && fileSize > 0 && (
            <>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline tabular-nums">{formatFileSize(fileSize)}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowLineNumbers((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer ${
              showLineNumbers
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
            }`}
            title={pick('Hiện/ẩn số dòng', 'Toggle line numbers', '显示/隐藏行号')}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pick('Số dòng', 'Lines', '行号')}</span>
          </button>

          <button
            type="button"
            onClick={() => setWordWrap((v) => !v)}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer ${
              wordWrap
                ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
            }`}
            title={pick('Tự động xuống dòng', 'Toggle word wrap', '自动换行')}
          >
            <WrapText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{pick('Xuống dòng', 'Wrap', '换行')}</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 border transition-colors cursor-pointer ${
              copied
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? pick('Đã chép', 'Copied', '已复制') : pick('Sao chép', 'Copy', '复制')}</span>
          </button>
        </div>
      </div>

      {truncated && (
        <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] flex items-center justify-between gap-2">
          <span>
            {pick(
              'Tệp lớn hơn 1.5 MB — đang hiển thị phần đầu để đảm bảo mượt mà.',
              'File exceeds 1.5 MB — showing the first portion for smooth viewing.',
              '文件超过 1.5 MB，仅预览前部分以保证流畅。'
            )}
          </span>
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold shrink-0 cursor-pointer"
            >
              {pick('Tải đầy đủ', 'Download full', '下载完整版')}
            </button>
          )}
        </div>
      )}

      {/* Code / Document Viewport */}
      <div
        className={`w-full ${maxHeightClass} overflow-auto rounded-2xl bg-[#050912] border border-slate-800/90 shadow-inner select-text cursor-text modal-scrollable`}
      >
        {content.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 italic">
            {pick('(Tệp văn bản trống)', '(Empty text file)', '(空文本文件)')}
          </div>
        ) : showLineNumbers ? (
          <table className="w-full border-collapse font-mono text-xs sm:text-[13px] leading-relaxed">
            <tbody>
              {lines.map((line, i) => (
                <tr key={i} className="hover:bg-slate-900/60">
                  <td className="select-none text-right pr-3 pl-3 py-0.5 text-[11px] text-slate-600 border-r border-slate-800/70 w-10 align-top tabular-nums">
                    {i + 1}
                  </td>
                  <td
                    className={`pl-3 pr-4 py-0.5 text-slate-100 align-top ${
                      wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                    }`}
                  >
                    {line.length > 0 ? line : '\u00A0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <pre
            className={`p-4 font-mono text-xs sm:text-[13px] leading-relaxed text-slate-100 ${
              wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
            }`}
          >
            {content}
          </pre>
        )}
      </div>
    </div>
  );
};

export default TextFilePreview;
