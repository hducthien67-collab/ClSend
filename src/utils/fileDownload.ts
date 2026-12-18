/**
 * Universal, integrity-verified safe file download utility.
 * Supports:
 * - Multi-Range (HTTP 206) parallel assembly (works seamlessly across Vercel 2.5MB serverless caps)
 * - Automatic ClSend Telegram Manifest v2 shard expansion & verification
 * - HTML / JSON error response detection (never saves broken HTML/manifest JSON as a media/zip file)
 * - Direct browser streaming for huge Express files (> 80MB) after verified HEAD probe
 * - IndexedDB instant offline cache with automatic corruption validation
 */

import { isSafeDownloadUrl, sanitizeFilename } from './fileSecurity';
import { getFileBlobLocally, storeFileBlobLocally } from './idbStorage';
import { pickActiveLang } from '../context/LanguageContext';
import { extractTelegramParamsFromUrl, resolveDirectTelegramFileUrl } from './telegramStorage';
import { getRuntimeApiOrigin, isPackagedDesktopOrigin, resolveApiUrl } from './apiOrigin';
import { getDevTransferTweaks } from './localDevMode';
import { extractObjectIdFromUrl, getCachedResolvedUrlSqlite, setCachedResolvedUrlSqlite } from './sqliteFileEngine';

// Global toast listener registry for download feedback
type DownloadToastCallback = (msg: { text: string; type: 'info' | 'success' | 'error' }) => void;
const downloadToastListeners: Set<DownloadToastCallback> = new Set();

export function registerDownloadToast(cb: DownloadToastCallback): () => void {
  downloadToastListeners.add(cb);
  return () => downloadToastListeners.delete(cb);
}

function notifyDownload(text: string, type: 'info' | 'success' | 'error' = 'info') {
  downloadToastListeners.forEach((cb) => {
    try {
      cb({ text, type });
    } catch {}
  });
}

export type ErrorChatInfo = {
  fileName: string;
  errorMessage: string;
  diagnosticInfo?: { blobType: string; blobSize: number };
  onRetry?: () => void;
  onDirectCDN?: () => void;
};

const errorChatListeners: Set<(info: ErrorChatInfo) => void> = new Set();

export function registerErrorChatListener(cb: (info: ErrorChatInfo) => void): () => void {
  errorChatListeners.add(cb);
  return () => errorChatListeners.delete(cb);
}

export function notifyErrorChat(info: ErrorChatInfo) {
  errorChatListeners.forEach((cb) => {
    try {
      cb(info);
    } catch {}
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) {
    throw new Error(pickActiveLang('Định dạng data URL không hợp lệ', 'Invalid data URL format', '无效的 Data URL 格式'));
  }

  const header = dataUrl.substring(0, commaIndex);
  const rawBase64 = dataUrl.substring(commaIndex + 1).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const paddedBase64 = rawBase64 + '='.repeat((4 - (rawBase64.length % 4)) % 4);
  const mimeMatch = header.match(/:(.*?);/);
  let mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  if (mime === 'image/jpg') mime = 'image/jpeg';

  const binaryString = atob(paddedBase64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function isHtmlOrMarkupFilename(name: string): boolean {
  const lower = (name || '').toLowerCase();
  return lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.svg') || lower.endsWith('.xml');
}

function isJsonFilename(name: string): boolean {
  return (name || '').toLowerCase().endsWith('.json');
}

function resolveDownloadMime(fileName: string, serverContentType?: string | null): string {
  const ct = (serverContentType || '').split(';')[0].trim().toLowerCase();
  if (ct && ct !== 'application/octet-stream' && ct !== 'text/html' && ct !== 'application/json') {
    return ct;
  }
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  if (ext === 'mp4' || ext === 'm4v') return 'video/mp4';
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'mkv') return 'video/x-matroska';
  if (ext === 'avi') return 'video/x-msvideo';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'wav') return 'audio/wav';
  if (ext === 'ogg' || ext === 'opus') return 'audio/ogg';
  if (ext === 'm4a' || ext === 'aac') return 'audio/mp4';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'zip') return 'application/zip';
  return ct || 'application/octet-stream';
}

function parseContentRangeHeader(header: string | null): { start: number; end: number; total: number } | null {
  if (!header) return null;
  const m = header.match(/bytes\s+(\d+)-(\d+)\/(\d+)/i);
  if (!m) return null;
  const start = parseInt(m[1], 10);
  const end = parseInt(m[2], 10);
  const total = parseInt(m[3], 10);
  if (isNaN(start) || isNaN(end) || isNaN(total) || total <= 0 || end < start) return null;
  return { start, end, total };
}

/**
 * Inspect first bytes of a Blob/ArrayBuffer to detect masquerading HTML error pages,
 * JSON API errors, or raw Telegram manifest JSONs.
 */
export async function inspectDownloadedPayload(
  blob: Blob,
  targetFileName: string
): Promise<{
  kind: 'valid' | 'html_error' | 'json_error' | 'tg_manifest';
  errorMessage?: string;
  manifest?: any;
}> {
  if (blob.size === 0) {
    return { kind: 'html_error', errorMessage: pickActiveLang('Tệp tải về rỗng (0 bytes).', 'Downloaded file is empty (0 bytes).', '下载的文件为空（0 字节）。') };
  }

  const headSize = Math.min(blob.size, 2048);
  const headText = await blob.slice(0, headSize).text().catch(() => '');
  const trimmed = headText.trimStart();

  if (
    !isHtmlOrMarkupFilename(targetFileName) &&
    (blob.type.includes('text/html') ||
      /^<!doctype\s+html/i.test(trimmed) ||
      /^<html[\s>]/i.test(trimmed) ||
      trimmed.includes('Cannot GET /api') ||
      trimmed.includes('404 Not Found') ||
      trimmed.includes('Tệp không tồn tại'))
  ) {
    return { kind: 'html_error', errorMessage: 'FILE_NOT_FOUND_ON_SERVER' };
  }

  if (trimmed.startsWith('{') && blob.size <= 1024 * 1024) {
    const fullText = blob.size <= headSize ? headText : await blob.text().catch(() => '');
    try {
      const parsed = JSON.parse(fullText);
      if (
        parsed &&
        ((parsed.schema === 'clsend_tg_manifest_v2' || Array.isArray(parsed.shards)) &&
          Array.isArray(parsed.shards) &&
          parsed.shards.length > 0) ||
        (parsed && parsed.totalParts && Array.isArray(parsed.parts) && parsed.parts.length > 0)
      ) {
        return { kind: 'tg_manifest', manifest: parsed };
      }
      if (!isJsonFilename(targetFileName) && (parsed?.success === false || parsed?.ok === false || parsed?.error)) {
        return {
          kind: 'json_error',
          errorMessage: parsed?.message || parsed?.error || pickActiveLang('Máy chủ từ chối yêu cầu tải tệp.', 'The server rejected the download request.', '服务器拒绝了文件下载请求。')
        };
      }
    } catch {
      // Not valid JSON, treat as regular binary
    }
  }

  return { kind: 'valid' };
}

function normalizeDownloadSourceUrl(source: string, safeFileName: string): {
  fetchUrl: string;
  telegramOriginalUrl: string;
  cacheKey: string;
} {
  let resolvedSource = source.trim();
  let telegramOriginalUrl = '';

  if (resolvedSource.startsWith('https://api.telegram.org/file/bot')) {
    telegramOriginalUrl = resolvedSource;
    resolvedSource = `/api/telegram/download?url=${encodeURIComponent(resolvedSource)}&name=${encodeURIComponent(safeFileName)}`;
  } else if (resolvedSource.includes('api.telegram.org/file/bot')) {
    try {
      const match = resolvedSource.match(/url=([^&]+)/);
      if (match && match[1]) {
        const decoded = decodeURIComponent(match[1]);
        if (decoded.startsWith('https://api.telegram.org/file/bot')) {
          telegramOriginalUrl = decoded;
        }
      }
    } catch {}
  }

  // Rewrite inline /view URLs to attachment /download URLs so original untouched binary is saved
  if (resolvedSource.includes('/api/files/view/')) {
    const idPart = resolvedSource.split('/api/files/view/')[1]?.split('?')[0];
    if (idPart) {
      resolvedSource = `/api/files/download/${idPart}?name=${encodeURIComponent(safeFileName)}`;
    }
  } else if (resolvedSource.includes('/api/storage/view/')) {
    const idPart = resolvedSource.split('/api/storage/view/')[1]?.split('?')[0];
    if (idPart) {
      resolvedSource = `/api/storage/download/${idPart}?name=${encodeURIComponent(safeFileName)}`;
    }
  }

  // Strip &inline=true or &view=true on Telegram proxy URLs so server delivers raw original file as attachment
  if (resolvedSource.includes('/api/telegram/download')) {
    try {
      const u = new URL(resolvedSource, window.location.origin);
      u.searchParams.delete('inline');
      u.searchParams.delete('view');
      if (!u.searchParams.get('name') && safeFileName) {
        u.searchParams.set('name', safeFileName);
      }
      resolvedSource = `${u.pathname}${u.search}`;
    } catch {}
  }

  let cacheKey = '';
  try {
    const u = new URL(resolvedSource, window.location.origin);
    if (u.pathname.includes('/api/files/download/')) {
      cacheKey = u.pathname.split('/api/files/download/')[1] || '';
    } else if (u.pathname.includes('/api/storage/download/')) {
      cacheKey = u.pathname.split('/api/storage/download/')[1] || '';
    } else if (u.pathname.includes('/api/telegram/download')) {
      cacheKey = u.searchParams.get('fileId') || '';
    } else if (telegramOriginalUrl) {
      cacheKey = telegramOriginalUrl.split('/').pop()?.split('?')[0] || '';
    }
  } catch {}

  const fetchUrl = resolveApiUrl(resolvedSource);

  return { fetchUrl, telegramOriginalUrl, cacheKey };
}

/**
 * Resolves a client-side fallback source URL when an inline `<img>` or `<video>` fails to load
 * (e.g. HTTP 403 from a preview gateway on `/api/telegram/download`).
 * Checks IndexedDB cache first, then storage `?proxy=1`, then Telegram direct `getFile` CDN URL.
 */
export async function resolveMediaFallbackUrl(
  srcUrl: string,
  itemId?: string,
  options?: {
    allowManifestAssembly?: boolean;
    maxManifestBytes?: number;
    mediaKind?: 'video' | 'audio' | 'image';
  }
): Promise<{ url: string; revoke?: boolean } | null> {
  if (!srcUrl || srcUrl.startsWith('data:') || srcUrl.startsWith('blob:')) return null;

  const candidateKeys: string[] = [];
  if (itemId) candidateKeys.push(itemId);

  try {
    const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const u = new URL(srcUrl, baseOrigin);
    const tgFileId = u.searchParams.get('fileId') || u.searchParams.get('file_id');
    if (tgFileId) candidateKeys.push(tgFileId);

    if (u.pathname.includes('/api/files/view/')) {
      const id = u.pathname.split('/api/files/view/')[1];
      if (id) candidateKeys.push(id);
    } else if (u.pathname.includes('/api/files/download/')) {
      const id = u.pathname.split('/api/files/download/')[1];
      if (id) candidateKeys.push(id);
    } else if (u.pathname.includes('/api/storage/view/')) {
      const id = u.pathname.split('/api/storage/view/')[1];
      if (id) candidateKeys.push(id);
    } else if (u.pathname.includes('/api/storage/download/')) {
      const id = u.pathname.split('/api/storage/download/')[1];
      if (id) candidateKeys.push(id);
    }
  } catch {}

  for (const key of Array.from(new Set(candidateKeys.filter(Boolean)))) {
    try {
      const cachedBlob = await getFileBlobLocally(key);
      if (cachedBlob && cachedBlob.size > 0) {
        const probe = await inspectDownloadedPayload(cachedBlob, '');
        if (probe.kind === 'valid') {
          return { url: URL.createObjectURL(cachedBlob), revoke: true };
        }
      }
    } catch {}
  }

  // Fast-path check in Web SQLite for Backblaze B2 presigned URL
  const b2ObjectId = extractObjectIdFromUrl(srcUrl);
  if (b2ObjectId) {
    const cachedB2 = await getCachedResolvedUrlSqlite(`b2:${b2ObjectId}`);
    if (cachedB2?.resolvedUrl && cachedB2.resolvedUrl !== srcUrl) {
      return { url: cachedB2.resolvedUrl, revoke: false };
    }
  }

  if (
    (srcUrl.includes('/api/storage/view/') || srcUrl.includes('/api/files/view/')) &&
    !srcUrl.includes('proxy=1')
  ) {
    const resolvedBase = resolveApiUrl(srcUrl);
    return {
      url: `${resolvedBase}${resolvedBase.includes('?') ? '&' : '?'}proxy=1`,
      revoke: false
    };
  }

  const tgParams = extractTelegramParamsFromUrl(srcUrl);
  if (tgParams) {
    const tgSqliteKey = `tg:${tgParams.botToken}:${tgParams.fileId}`;
    const sqlTg = await getCachedResolvedUrlSqlite(tgSqliteKey);
    if (sqlTg?.manifest) {
      const totalBytes = Number(sqlTg.manifest?.size || 0);
      const maxAllowed = options?.allowManifestAssembly
        ? (options.maxManifestBytes ?? 260 * 1024 * 1024)
        : 60 * 1024 * 1024;
      if (options?.allowManifestAssembly && totalBytes > 0 && totalBytes <= maxAllowed) {
        try {
          const assembledBlob = await downloadTelegramManifestBlob(sqlTg.manifest, String(sqlTg.manifest?.name || 'media'));
          if (assembledBlob.size > 0) {
            return { url: URL.createObjectURL(assembledBlob), revoke: true };
          }
        } catch {}
      }
    }

    const resolved = await resolveDirectTelegramFileUrl(tgParams.fileId, tgParams.botToken);
    if (resolved && resolved.directUrl) {
      if (!resolved.isLikelyManifest) {
        const isPlayableStream = options?.mediaKind === 'video' || options?.mediaKind === 'audio';
        if (!isPlayableStream) {
          return { url: resolved.directUrl, revoke: false };
        }
        // For video/audio, raw api.telegram.org returns application/octet-stream which browsers reject.
        // Only download as a properly MIME-typed Blob if explicitly allowed and compact (<= 60MB).
        if (options?.allowManifestAssembly && (!resolved.fileSize || resolved.fileSize <= 60 * 1024 * 1024)) {
          try {
            const directRes = await fetchWithTimeout(resolved.directUrl, { method: 'GET', cache: 'no-cache' }, 45000);
            if (directRes.ok) {
              const rawBlob = await directRes.blob();
              if (rawBlob.size > 0) {
                const defaultMime = options.mediaKind === 'audio' ? 'audio/mpeg' : 'video/mp4';
                let guessedMime = defaultMime;
                try {
                  const u = new URL(srcUrl, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
                  const nameHint = u.searchParams.get('name') || resolved.filePath || '';
                  guessedMime = resolveDownloadMime(nameHint, rawBlob.type || defaultMime);
                  if (guessedMime === 'application/octet-stream') guessedMime = defaultMime;
                } catch {}
                const typedBlob = rawBlob.type === guessedMime ? rawBlob : new Blob([rawBlob], { type: guessedMime });
                return { url: URL.createObjectURL(typedBlob), revoke: true };
              }
            }
          } catch {}
        }
        return null;
      }

      // Manifest file (.clsend_manifest.json): assemble shards client-side directly from Telegram CDN / proxy when requested
      try {
        const manifestRes = await fetchWithTimeout(resolved.directUrl, { method: 'GET', cache: 'no-cache' }, 15000);
        if (manifestRes.ok) {
          const manifestJson = await manifestRes.json();
          void setCachedResolvedUrlSqlite({
            cacheKey: tgSqliteKey,
            storageType: 'telegram',
            resolvedUrl: resolved.directUrl,
            filePath: resolved.filePath,
            fileSize: Number(manifestJson?.size || resolved.fileSize || 0) || undefined,
            isManifest: true,
            manifest: manifestJson,
            expiresAt: Date.now() + 24 * 60 * 60 * 1000,
          });
          const totalBytes = Number(manifestJson?.size || 0);
          const maxAllowed = options?.allowManifestAssembly
            ? (options.maxManifestBytes ?? 260 * 1024 * 1024)
            : 60 * 1024 * 1024;
          if (options?.allowManifestAssembly && totalBytes > 0 && totalBytes <= maxAllowed) {
            const targetName = String(manifestJson?.name || 'media');
            const assembledBlob = await downloadTelegramManifestBlob(manifestJson, targetName);
            if (assembledBlob.size > 0) {
              return { url: URL.createObjectURL(assembledBlob), revoke: true };
            }
          }
        }
      } catch {}
    }
  }

  return null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 45000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        pickActiveLang(
          'Hết thời gian kết nối máy chủ khi tải dữ liệu.',
          'Server request timed out while downloading.',
          '下载数据时服务器连接超时。'
        )
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const VERCEL_SAFE_RANGE_SLICE_BYTES = 2 * 1024 * 1024;
const MAX_PROXY_RANGE_SLICE_BYTES = 8 * 1024 * 1024;

function getPreferredSliceBytes(url: string, isExpressStream?: boolean): number {
  if (isExpressStream) return MAX_PROXY_RANGE_SLICE_BYTES;
  if (url.includes('/api/telegram/download')) return VERCEL_SAFE_RANGE_SLICE_BYTES;
  return MAX_PROXY_RANGE_SLICE_BYTES;
}

function concatArrayBuffers(parts: ArrayBuffer[]): ArrayBuffer {
  if (parts.length === 1) return parts[0];
  const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(new Uint8Array(part), offset);
    offset += part.byteLength;
  }
  return out.buffer;
}

type ExactWindowResult =
  | { kind: 'window'; buffer: ArrayBuffer }
  | { kind: 'manifest'; manifest: any }
  | { kind: 'full200'; buffer: ArrayBuffer; contentType: string | null };

async function fetchExactRangeWindow(
  url: string,
  winStart: number,
  winEnd: number,
  targetFileName: string,
  mimeHint: string,
  options?: {
    probeFirstBytes?: boolean;
    onChunkReceived?: (bytesAdded: number) => void;
  }
): Promise<ExactWindowResult> {
  const parts: ArrayBuffer[] = [];
  let cursor = winStart;
  let total206Expected = winEnd - winStart + 1;

  while (cursor <= winEnd) {
    let lastErr: any = null;
    let chunkReceived = false;

    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetchWithTimeout(
          url,
          {
            method: 'GET',
            headers: {
              Accept: '*/*',
              Range: `bytes=${cursor}-${winEnd}`
            },
            cache: 'no-cache'
          },
          45000
        );

        if (!res.ok && res.status !== 206) {
          if (res.status === 404) throw new Error('FILE_NOT_FOUND_ON_SERVER');
          throw new Error(`HTTP ${res.status}`);
        }

        const ab = await res.arrayBuffer();

        if (cursor === winStart && options?.probeFirstBytes) {
          const probe = await inspectDownloadedPayload(
            new Blob([ab.slice(0, Math.min(ab.byteLength, 1024 * 1024))], { type: mimeHint }),
            targetFileName
          );
          if (probe.kind === 'html_error') {
            throw new Error(probe.errorMessage || 'FILE_NOT_FOUND_ON_SERVER');
          }
          if (probe.kind === 'json_error') {
            throw new Error(probe.errorMessage || pickActiveLang('Lỗi tải tệp.', 'File download error.', '文件下载出错。'));
          }
          if (probe.kind === 'tg_manifest' && probe.manifest) {
            return { kind: 'manifest', manifest: probe.manifest };
          }
        }

        if (res.status === 200) {
          if (ab.byteLength >= winEnd + 1) {
            const slice = ab.slice(cursor, winEnd + 1);
            options?.onChunkReceived?.(slice.byteLength);
            parts.push(slice);
            return { kind: 'window', buffer: concatArrayBuffers(parts) };
          }
          if (cursor === winStart && winStart === 0) {
            return { kind: 'full200', buffer: ab, contentType: res.headers.get('content-type') };
          }
          throw new Error(`Incomplete 200 slice (${ab.byteLength}/${winEnd - cursor + 1})`);
        }

        if (ab.byteLength === 0) {
          throw new Error(`Empty 206 slice at byte ${cursor}`);
        }

        const subRange = parseContentRangeHeader(res.headers.get('content-range'));
        if (subRange && subRange.start > cursor) {
          throw new Error(`Misaligned 206 range (${subRange.start} > ${cursor})`);
        }

        let effectiveSlice = ab;
        if (subRange && subRange.start < cursor) {
          const offsetInside = cursor - subRange.start;
          const takeLen = Math.min(ab.byteLength - offsetInside, winEnd - cursor + 1);
          if (takeLen <= 0) {
            throw new Error(`Empty adjusted 206 range at byte ${cursor}`);
          }
          effectiveSlice = ab.slice(offsetInside, offsetInside + takeLen);
        } else if (ab.byteLength > winEnd - cursor + 1) {
          effectiveSlice = ab.slice(0, winEnd - cursor + 1);
        }

        parts.push(effectiveSlice);
        cursor += effectiveSlice.byteLength;
        options?.onChunkReceived?.(effectiveSlice.byteLength);
        chunkReceived = true;
        lastErr = null;
        break;
      } catch (e: any) {
        lastErr = e;
        if (
          e?.message === 'FILE_NOT_FOUND_ON_SERVER' ||
          e?.message?.includes('từ chối') ||
          e?.message?.includes('rejected')
        ) {
          throw e;
        }
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }

    if (!chunkReceived) {
      throw lastErr || new Error(`Failed to fetch bytes ${cursor}-${winEnd}`);
    }
  }

  const finalBuf = concatArrayBuffers(parts);
  if (finalBuf.byteLength !== total206Expected) {
    throw new Error(`Incomplete window (${finalBuf.byteLength}/${total206Expected})`);
  }
  return { kind: 'window', buffer: finalBuf };
}

/**
 * Fetches a full verified binary Blob from any URL, transparently stitching HTTP 206
 * Range slices (automatically matching 2MB Vercel caps or looping sub-slices cleanly)
 * and expanding Telegram manifests if returned raw.
 */
export async function fetchVerifiedBlobFromUrl(
  url: string,
  targetFileName: string,
  expectedTotalHint?: number,
  options?: {
    forceRangeProbe?: boolean;
    onProgress?: (loadedBytes: number, totalBytes: number) => void;
    knownTotalSize?: number;
    acceptsRanges?: boolean;
    isExpressStream?: boolean;
  }
): Promise<Blob> {
  const mimeHint = resolveDownloadMime(targetFileName);
  const sliceBytes = getPreferredSliceBytes(url, options?.isExpressStream);

  // Fast path: HEAD already confirmed exact totalSize and Accept-Ranges: bytes -> launch parallel workers from t=0ms
  if (
    options?.acceptsRanges &&
    typeof options.knownTotalSize === 'number' &&
    options.knownTotalSize > sliceBytes &&
    !url.startsWith('data:') &&
    !url.startsWith('blob:')
  ) {
    const totalSize = options.knownTotalSize;
    const windows: Array<{ start: number; end: number }> = [];
    for (let cursor = 0; cursor < totalSize; cursor += sliceBytes) {
      windows.push({ start: cursor, end: Math.min(totalSize - 1, cursor + sliceBytes - 1) });
    }

    const collected: ArrayBuffer[] = new Array(windows.length);
    let loadedBytes = 0;
    let nextIdx = 0;
    let detectedManifest: any = null;
    let fatalProbeErr: Error | null = null;
    let full200Fallback: Blob | null = null;
    const isMobileDev = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const devDlConcurrency = getDevTransferTweaks().downloadConcurrency;
    const CONCURRENCY = Math.min(
      devDlConcurrency > 0 ? devDlConcurrency : (isMobileDev ? 6 : 10),
      Math.max(1, windows.length)
    );

    const runFastWorker = async () => {
      while (nextIdx < windows.length && !detectedManifest && !fatalProbeErr && !full200Fallback) {
        const idx = nextIdx++;
        const win = windows[idx];
        try {
          const result = await fetchExactRangeWindow(url, win.start, win.end, targetFileName, mimeHint, {
            probeFirstBytes: idx === 0,
            onChunkReceived: (bytesAdded) => {
              loadedBytes += bytesAdded;
              options?.onProgress?.(Math.min(loadedBytes, totalSize), totalSize);
            }
          });
          if (result.kind === 'manifest') {
            detectedManifest = result.manifest;
            return;
          }
          if (result.kind === 'full200') {
            if (result.buffer.byteLength === totalSize) {
              const ct = resolveDownloadMime(targetFileName, result.contentType);
              full200Fallback = new Blob([result.buffer], { type: ct });
              return;
            }
            throw new Error(`Incomplete 200 payload (${result.buffer.byteLength}/${totalSize})`);
          }
          collected[idx] = result.buffer;
        } catch (err: any) {
          fatalProbeErr = err;
          throw err;
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => runFastWorker()));

    if (fatalProbeErr) throw fatalProbeErr;
    if (detectedManifest) {
      return await downloadTelegramManifestBlob(detectedManifest, targetFileName, options?.onProgress);
    }
    if (full200Fallback) {
      return full200Fallback;
    }

    const fullBlob = new Blob(collected, { type: mimeHint });
    if (fullBlob.size !== totalSize) {
      throw new Error(
        pickActiveLang('Tệp tải về không đủ dung lượng ({loaded}/{total} bytes).', 'Downloaded file is incomplete ({loaded}/{total} bytes).', '下载的文件大小不完整（{loaded}/{total} 字节）。')
          .replace('{loaded}', String(fullBlob.size))
          .replace('{total}', String(totalSize))
      );
    }
    return fullBlob;
  }

  const shouldUseRange =
    Boolean(options?.forceRangeProbe) ||
    (typeof expectedTotalHint === 'number' && expectedTotalHint > sliceBytes) ||
    url.includes('/api/telegram/download') ||
    url.includes('/api/files/download/') ||
    url.includes('/api/files/view/') ||
    url.includes('/api/storage/download/') ||
    url.includes('/api/storage/view/') ||
    url.includes('/api/proxy-download');

  const initialHeaders: Record<string, string> = { Accept: '*/*' };
  if (shouldUseRange && !url.startsWith('data:') && !url.startsWith('blob:')) {
    initialHeaders.Range = `bytes=0-${sliceBytes - 1}`;
  }

  let firstRes = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: initialHeaders,
      cache: 'no-cache'
    },
    45000
  );

  if (firstRes.status === 416 && initialHeaders.Range) {
    firstRes = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: { Accept: '*/*' },
        cache: 'no-cache'
      },
      45000
    );
  }

  if (!firstRes.ok && firstRes.status !== 206) {
    let errMsg = pickActiveLang('Máy chủ trả về mã HTTP {status}', 'Server returned HTTP {status}', '服务器返回 HTTP {status}').replace('{status}', String(firstRes.status));
    try {
      const ct = firstRes.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const j = await firstRes.json();
        errMsg = j?.message || j?.error || errMsg;
      }
    } catch {}
    if (firstRes.status === 404) {
      throw new Error('FILE_NOT_FOUND_ON_SERVER');
    }
    throw new Error(errMsg);
  }

  // Case A: Server returned HTTP 206 Partial Content
  if (firstRes.status === 206) {
    const rangeMeta = parseContentRangeHeader(firstRes.headers.get('content-range'));
    const firstBuf = await firstRes.arrayBuffer();
    if (!rangeMeta) {
      throw new Error(pickActiveLang('Phản hồi 206 thiếu thông tin Content-Range.', '206 response is missing Content-Range header.', '206 响应缺少 Content-Range 信息。'));
    }

    const totalSize = rangeMeta.total;
    const firstEnd = rangeMeta.start + firstBuf.byteLength - 1;
    const sliceWindow = Math.min(
      sliceBytes,
      Math.max(512 * 1024, firstBuf.byteLength)
    );
    const mime = resolveDownloadMime(targetFileName, firstRes.headers.get('content-type'));

    const firstProbe = await inspectDownloadedPayload(new Blob([firstBuf], { type: mime }), targetFileName);
    if (firstProbe.kind === 'html_error') {
      throw new Error(firstProbe.errorMessage || 'FILE_NOT_FOUND_ON_SERVER');
    }
    if (firstProbe.kind === 'json_error') {
      throw new Error(firstProbe.errorMessage || pickActiveLang('Lỗi tải tệp.', 'File download error.', '文件下载出错。'));
    }
    if (firstProbe.kind === 'tg_manifest' && firstProbe.manifest) {
      return await downloadTelegramManifestBlob(firstProbe.manifest, targetFileName, options?.onProgress);
    }

    let loadedBytes = firstBuf.byteLength;
    options?.onProgress?.(loadedBytes, totalSize);

    if (firstEnd >= totalSize - 1 && rangeMeta.start === 0) {
      return new Blob([firstBuf], { type: mime });
    }

    // Build remaining byte ranges starting after firstEnd
    const windows: Array<{ start: number; end: number }> = [];
    let cursor = firstEnd + 1;
    while (cursor < totalSize) {
      const wEnd = Math.min(totalSize - 1, cursor + sliceWindow - 1);
      windows.push({ start: cursor, end: wEnd });
      cursor = wEnd + 1;
    }

    const collected: ArrayBuffer[] = new Array(windows.length + 1);
    collected[0] = firstBuf;

    let nextIdx = 0;
    const isMobileDev = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const devDlConcurrency = getDevTransferTweaks().downloadConcurrency;
    const CONCURRENCY = Math.min(
      devDlConcurrency > 0 ? devDlConcurrency : (isMobileDev ? 6 : 10),
      Math.max(1, windows.length)
    );

    const runSliceWorker = async () => {
      while (nextIdx < windows.length) {
        const idx = nextIdx++;
        const win = windows[idx];
        const result = await fetchExactRangeWindow(url, win.start, win.end, targetFileName, mime, {
          onChunkReceived: (bytesAdded) => {
            loadedBytes += bytesAdded;
            options?.onProgress?.(Math.min(loadedBytes, totalSize), totalSize);
          }
        });
        if (result.kind !== 'window') {
          throw new Error('Unexpected payload during sliced assembly');
        }
        collected[idx + 1] = result.buffer;
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => runSliceWorker()));

    const fullBlob = new Blob(collected, { type: mime });
    if (fullBlob.size !== totalSize) {
      throw new Error(
        pickActiveLang('Tệp tải về không đủ dung lượng ({loaded}/{total} bytes).', 'Downloaded file is incomplete ({loaded}/{total} bytes).', '下载的文件大小不完整（{loaded}/{total} 字节）。')
          .replace('{loaded}', String(fullBlob.size))
          .replace('{total}', String(totalSize))
      );
    }
    return fullBlob;
  }

  // Case B: Server returned HTTP 200 OK
  const expectedLen = Number(firstRes.headers.get('content-length') || expectedTotalHint || 0);
  const blob = await firstRes.blob();

  const inspection = await inspectDownloadedPayload(blob, targetFileName);
  if (inspection.kind === 'html_error') {
    throw new Error(inspection.errorMessage || 'FILE_NOT_FOUND_ON_SERVER');
  }
  if (inspection.kind === 'json_error') {
    throw new Error(inspection.errorMessage || pickActiveLang('Lỗi khi tải tệp.', 'Error downloading file.', '下载文件时出错。'));
  }
  if (inspection.kind === 'tg_manifest' && inspection.manifest) {
    return await downloadTelegramManifestBlob(inspection.manifest, targetFileName, options?.onProgress);
  }

  if (expectedLen > 0 && blob.size < expectedLen) {
    throw new Error(
      pickActiveLang('Đường truyền bị ngắt giữa chừng ({loaded}/{total} bytes). Vui lòng tải lại.', 'Connection interrupted ({loaded}/{total} bytes). Please download again.', '传输中途中断（{loaded}/{total} 字节），请重新下载。')
        .replace('{loaded}', String(blob.size))
        .replace('{total}', String(expectedLen))
    );
  }

  const finalMime = resolveDownloadMime(targetFileName, blob.type || firstRes.headers.get('content-type'));
  return blob.type === finalMime ? blob : new Blob([blob], { type: finalMime });
}

function normalizeManifestShards(manifest: any): any[] {
  let shards: any[] = Array.isArray(manifest?.shards) ? manifest.shards : [];
  if (shards.length === 0 && Array.isArray(manifest?.parts) && manifest.parts.length > 0) {
    const total = Number(manifest.size || 0);
    const estChunk = Number(manifest.chunkSize || Math.ceil(total / manifest.parts.length));
    shards = manifest.parts.map((partId: string, idx: number) => ({
      fileId: partId,
      botToken: '',
      size: idx === manifest.parts.length - 1 && total > 0 ? Math.max(0, total - estChunk * idx) : estChunk
    }));
  }
  return shards;
}

async function fetchSingleManifestShardBlob(s: any, idx: number, targetFileName: string): Promise<Blob> {
  const shardSize = Number(s.size) || 0;
  const partName = `${targetFileName}.part${idx}`;
  const shardUrl = resolveApiUrl(
    `/api/telegram/download?fileId=${encodeURIComponent(String(s.fileId || ''))}&botToken=${encodeURIComponent(String(s.botToken || ''))}&name=${encodeURIComponent(partName)}`
  );
  try {
    return await fetchVerifiedBlobFromUrl(shardUrl, partName, shardSize || undefined, {
      forceRangeProbe: shardSize > VERCEL_SAFE_RANGE_SLICE_BYTES,
      acceptsRanges: shardSize > VERCEL_SAFE_RANGE_SLICE_BYTES,
      knownTotalSize: shardSize || undefined,
      isExpressStream: false
    });
  } catch (shardErr) {
    const directShard = await resolveDirectTelegramFileUrl(String(s.fileId || ''), String(s.botToken || ''));
    if (!directShard?.directUrl) throw shardErr;
    const directRes = await fetchWithTimeout(directShard.directUrl, { method: 'GET', cache: 'no-cache' }, 45000);
    if (!directRes.ok) throw shardErr;
    const directBlob = await directRes.blob();
    if (shardSize > 0 && directBlob.size !== shardSize) {
      throw shardErr;
    }
    return directBlob;
  }
}

async function downloadTelegramManifestBlob(
  manifest: any,
  targetFileName: string,
  onProgress?: (loadedBytes: number, totalBytes: number) => void
): Promise<Blob> {
  const shards = normalizeManifestShards(manifest);
  if (shards.length === 0) {
    throw new Error(pickActiveLang('Cấu trúc tệp chia mảnh không hợp lệ.', 'Invalid sharded file structure.', '无效的分片文件结构。'));
  }
  const shardBlobs: Blob[] = new Array(shards.length);
  const totalBytes = Number(manifest?.size || shards.reduce((sum, s) => sum + (Number(s.size) || 0), 0));
  let loadedBytes = 0;
  let nextIdx = 0;
  const CONCURRENCY = Math.min(8, shards.length);

  const worker = async () => {
    while (nextIdx < shards.length) {
      const idx = nextIdx++;
      shardBlobs[idx] = await fetchSingleManifestShardBlob(shards[idx], idx, targetFileName);
      loadedBytes += shardBlobs[idx].size;
      if (totalBytes > 0) {
        onProgress?.(Math.min(loadedBytes, totalBytes), totalBytes);
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const finalMime = resolveDownloadMime(targetFileName, manifest?.type);
  const assembled = new Blob(shardBlobs, { type: finalMime });
  if (manifest?.size && assembled.size !== Number(manifest.size)) {
    throw new Error(
      pickActiveLang('Tệp ghép thiếu dữ liệu ({loaded}/{total} bytes).', 'Reassembled file is missing data ({loaded}/{total} bytes).', '合并的文件缺少数据（{loaded}/{total} 字节）。')
        .replace('{loaded}', String(assembled.size))
        .replace('{total}', String(manifest.size))
    );
  }
  return assembled;
}

function triggerBrowserSaveHref(href: string, fileName: string, revokeAfterMs = 0) {
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();

  setTimeout(() => {
    try {
      document.body.removeChild(a);
    } catch {}
    if (revokeAfterMs > 0 && href.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(href);
      } catch {}
    }
  }, Math.max(1500, revokeAfterMs));
}

export function openSafeExternalTab(url: string): void {
  if (!url || typeof document === 'undefined') return;
  try {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        document.body.removeChild(a);
      } catch {}
    }, 1000);
  } catch (err) {
    console.warn('Could not open external link:', err);
  }
}

/**
 * Streams huge files (e.g. 1GB-5GB) directly to user's disk using 4MB HTTP 206 Range slices
 * via File System Access API, keeping RAM usage under ~16MB and bypassing Cloud Run 32MB caps.
 * Returns 'saved' if completed, 'cancelled' if user closed picker, or 'unsupported' to fall back.
 */
async function tryStreamLargeFileToSavePicker(
  url: string,
  safeFileName: string,
  totalSize: number,
  onSliceProgress?: (loadedBytes: number, totalBytes: number) => void,
  options?: { isExpressStream?: boolean }
): Promise<'saved' | 'cancelled' | 'unsupported'> {
  if (typeof window === 'undefined') return 'unsupported';
  // File System Access API throws SecurityError inside cross-origin iframes (like preview panes)
  try {
    if (window.self !== window.top) return 'unsupported';
  } catch {
    return 'unsupported';
  }
  const picker = (window as any).showSaveFilePicker;
  if (typeof picker !== 'function' || totalSize <= 0) return 'unsupported';

  let fileHandle: any;
  try {
    fileHandle = await picker({ suggestedName: safeFileName });
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'cancelled';
    // SecurityError / NotAllowedError (e.g. expired user activation after async HEAD) -> fallback seamlessly
    return 'unsupported';
  }

  let writable: any = null;
  try {
    writable = await fileHandle.createWritable();

    const sliceSize = getPreferredSliceBytes(url, options?.isExpressStream);
    const mimeHint = resolveDownloadMime(safeFileName);
    const windows: Array<{ start: number; end: number }> = [];
    for (let cursor = 0; cursor < totalSize; cursor += sliceSize) {
      windows.push({ start: cursor, end: Math.min(totalSize - 1, cursor + sliceSize - 1) });
    }

    const fetchRangeSlice = async (win: { start: number; end: number }, probeFirstBytes = false): Promise<ExactWindowResult> => {
      return await fetchExactRangeWindow(url, win.start, win.end, safeFileName, mimeHint, {
        probeFirstBytes
      });
    };

    // Probe first window synchronously before prefetching so raw tg_manifest JSONs or HTML 404s short-circuit cleanly
    const firstResult = await fetchRangeSlice(windows[0], true);
    if (firstResult.kind === 'manifest') {
      const shards = normalizeManifestShards(firstResult.manifest);
      const manifestTotal = Number(firstResult.manifest?.size || totalSize);
      let writtenBytes = 0;
      for (let sIdx = 0; sIdx < shards.length; sIdx++) {
        const shardBlob = await fetchSingleManifestShardBlob(shards[sIdx], sIdx, safeFileName);
        await writable.write(await shardBlob.arrayBuffer());
        writtenBytes += shardBlob.size;
        onSliceProgress?.(Math.min(writtenBytes, manifestTotal), manifestTotal);
      }
      await writable.close();
      return 'saved';
    }
    if (firstResult.kind === 'full200') {
      await writable.write(firstResult.buffer);
      onSliceProgress?.(firstResult.buffer.byteLength, firstResult.buffer.byteLength);
      await writable.close();
      return 'saved';
    }

    await writable.write(firstResult.buffer);
    let writtenBytes = firstResult.buffer.byteLength;
    onSliceProgress?.(Math.min(writtenBytes, totalSize), totalSize);

    // Keep up to 10 slices in flight while writing sequentially to disk (or Dev Mode override)
    const devDlPrefetch = getDevTransferTweaks().downloadConcurrency;
    const PREFETCH_DEPTH = devDlPrefetch > 0 ? devDlPrefetch : 10;
    const pending = new Map<number, Promise<ExactWindowResult>>();
    for (let k = 1; k < Math.min(1 + PREFETCH_DEPTH, windows.length); k++) {
      pending.set(k, fetchRangeSlice(windows[k], false));
    }

    for (let i = 1; i < windows.length; i++) {
      const lookahead = i + PREFETCH_DEPTH;
      if (lookahead < windows.length && !pending.has(lookahead)) {
        pending.set(lookahead, fetchRangeSlice(windows[lookahead], false));
      }
      const slicePromise = pending.get(i)!;
      pending.delete(i);
      const result = await slicePromise;
      if (result.kind !== 'window') {
        throw new Error('Unexpected slice kind during disk stream');
      }
      await writable.write(result.buffer);
      writtenBytes += result.buffer.byteLength;
      onSliceProgress?.(Math.min(writtenBytes, totalSize), totalSize);
    }

    await writable.close();
    return 'saved';
  } catch (streamErr) {
    try {
      if (writable) await writable.abort();
    } catch {}
    throw streamErr;
  }
}

export interface DownloadOptions {
  mimeType?: string;
  isUrlLink?: boolean;
  fallbackDataUrl?: string;
}

/**
 * Main safe download function
 */
export async function downloadFileSafely(
  source: string,
  fileName: string,
  onProgress?: (status: 'starting' | 'downloading' | 'completed' | 'error', pct?: number) => void,
  fallbackCacheKeys?: string[],
  options?: DownloadOptions
): Promise<boolean> {
  if (!source || !source.trim()) {
    notifyDownload(pickActiveLang('Không tìm thấy nguồn dữ liệu tệp để tải về.', 'No file source found to download.', '未找到可下载的文件来源。'), 'error');
    if (onProgress) onProgress('error');
    return false;
  }

  if (!isSafeDownloadUrl(source)) {
    notifyDownload(pickActiveLang('Liên kết tải về không an toàn và đã bị ClSend chặn.', 'Unsafe download link was blocked by ClSend.', '不安全的下载链接已被 ClSend 拦截。'), 'error');
    if (onProgress) onProgress('error');
    return false;
  }

  const safeFileName = sanitizeFilename(fileName || 'clsend-file');
  if (onProgress) onProgress('starting');
  notifyDownload(
    pickActiveLang('Đang chuẩn bị tải về "{name}"...', 'Preparing to download "{name}"...', '正在准备下载“{name}”...').replace('{name}', safeFileName),
    'info'
  );

  try {
    const { fetchUrl, telegramOriginalUrl, cacheKey } = normalizeDownloadSourceUrl(source, safeFileName);
    const idbCandidates = Array.from(new Set([cacheKey, ...(fallbackCacheKeys || [])].filter(Boolean)));

    // 1. Check IndexedDB cache (verify it is genuinely valid, not previously cached corrupt HTML/manifest)
    for (const candidateKey of idbCandidates) {
      const cachedBlob = await getFileBlobLocally(candidateKey).catch(() => null);
      if (cachedBlob && cachedBlob.size > 0) {
        const check = await inspectDownloadedPayload(cachedBlob, safeFileName);
        if (check.kind === 'valid') {
          const blobUrl = URL.createObjectURL(cachedBlob);
          triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
          if (onProgress) onProgress('completed');
          notifyDownload(
            pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
            'success'
          );
          return true;
        }
      }
    }

    // 2. Data URL
    if (fetchUrl.startsWith('data:')) {
      const blob = dataUrlToBlob(fetchUrl);
      const blobUrl = URL.createObjectURL(blob);
      triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
      if (onProgress) onProgress('completed');
      notifyDownload(
        pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
        'success'
      );
      return true;
    }

    // 3. In-memory Blob URL
    if (fetchUrl.startsWith('blob:')) {
      triggerBrowserSaveHref(fetchUrl, safeFileName, 0);
      if (onProgress) onProgress('completed');
      notifyDownload(
        pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
        'success'
      );
      return true;
    }

    if (onProgress) onProgress('downloading');

    // 4. Probe Content-Length via HEAD; stream huge (> 150MB) files straight to disk when File System Access API is available,
    // or delegate ultra-huge files (> 500MB desktop / > 250MB mobile) to direct streaming endpoint to avoid browser RAM OOM.
    let headSize = 0;
    let acceptsRanges = false;
    let isExpressStream = false;
    let lastProgressBucket = -1;
    const handleSliceProgress = (loadedBytes: number, totalBytes: number) => {
      if (!totalBytes) return;
      const pct = Math.min(99, Math.floor((loadedBytes / totalBytes) * 100));
      if (onProgress) onProgress('downloading', pct);
      if (totalBytes <= 8 * 1024 * 1024) return;
      const bucket = Math.floor(pct / 20);
      if (bucket > lastProgressBucket && pct > 0) {
        lastProgressBucket = bucket;
        notifyDownload(
          pickActiveLang('Đang tải "{name}" ({pct}%)...', 'Downloading "{name}" ({pct}%)...', '正在下载“{name}” ({pct}%)...')
            .replace('{name}', safeFileName)
            .replace('{pct}', String(pct)),
          'info'
        );
      }
    };

    const isUriListLink =
      options?.isUrlLink ||
      options?.mimeType === 'text/uri-list' ||
      (safeFileName.endsWith('_link') && /^https?:\/\//i.test(fetchUrl) && !fetchUrl.includes('/api/'));

    if (isUriListLink && /^https?:\/\//i.test(fetchUrl)) {
      const shortcutContent = `[InternetShortcut]\r\nURL=${fetchUrl}\r\n`;
      const shortcutName = safeFileName.toLowerCase().endsWith('.url') ? safeFileName : `${safeFileName}.url`;
      const shortcutBlob = new Blob([shortcutContent], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(shortcutBlob);
      triggerBrowserSaveHref(blobUrl, shortcutName, 30000);
      if (onProgress) onProgress('completed', 100);
      notifyDownload(
        pickActiveLang('Đã lưu lối tắt liên kết "{name}"!', 'Saved link shortcut "{name}"!', '已保存链接快捷方式“{name}”！').replace('{name}', shortcutName),
        'success'
      );
      return true;
    }

    try {
      const headRes = await fetchWithTimeout(fetchUrl, { method: 'HEAD', cache: 'no-cache' }, 5000);
      if (headRes.ok) {
        const headCt = (headRes.headers.get('content-type') || '').toLowerCase();
        if (!headCt.includes('text/html') || isHtmlOrMarkupFilename(safeFileName)) {
          headSize = Number(headRes.headers.get('content-length') || 0);
          acceptsRanges = (headRes.headers.get('accept-ranges') || '').toLowerCase().includes('bytes');
          isExpressStream = (headRes.headers.get('x-clsend-stream') || '').toLowerCase() === 'express';

        const runtimeOrigin = getRuntimeApiOrigin();
        const isClsendBackendEndpoint =
          (fetchUrl.startsWith(window.location.origin) || fetchUrl.startsWith(runtimeOrigin)) &&
          (fetchUrl.includes('/api/files/download/') ||
            fetchUrl.includes('/api/storage/download/') ||
            fetchUrl.includes('/api/telegram/download'));
        const isNativeSameOrigin = fetchUrl.startsWith(window.location.origin);

        const isTelegramProxyStream = fetchUrl.includes('/api/telegram/download');

        // Fast Path: Express backend handles direct disk/B2 streaming natively.
        // For Telegram proxy streams (>8MB), DO NOT downgrade to 1-connection browser GET: use parallel sliced Range below!
        if (
          isNativeSameOrigin &&
          isClsendBackendEndpoint &&
          isExpressStream &&
          !isTelegramProxyStream &&
          headSize > 8 * 1024 * 1024 &&
          !headCt.includes('application/json')
        ) {
          triggerBrowserSaveHref(fetchUrl, safeFileName, 0);
          if (onProgress) onProgress('completed', 100);
          notifyDownload(
            pickActiveLang('Đang tải xuống "{name}"...', 'Downloading "{name}"...', '正在下载“{name}”...').replace('{name}', safeFileName),
            'success'
          );
          return true;
        }

        const isRangeBackendEndpoint = isClsendBackendEndpoint && (acceptsRanges || headSize > 0);

        // Zero-RAM disk streaming using parallel HTTP 206 slices for huge files (>120MB on Telegram or serverless proxies)
        if (
          isRangeBackendEndpoint &&
          ((!isExpressStream && headSize > 150 * 1024 * 1024) || (isTelegramProxyStream && headSize > 120 * 1024 * 1024))
        ) {
          const pickerOutcome = await tryStreamLargeFileToSavePicker(
            fetchUrl,
            safeFileName,
            headSize,
            handleSliceProgress,
            { isExpressStream }
          );
          if (pickerOutcome === 'saved') {
            if (onProgress) onProgress('completed', 100);
            notifyDownload(
              pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
              'success'
            );
            return true;
          }
          if (pickerOutcome === 'cancelled') {
            if (onProgress) onProgress('completed');
            return false;
          }
        }

        const isMobileDevice = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        const directStreamThreshold = isMobileDevice ? 250 * 1024 * 1024 : 500 * 1024 * 1024;
        const isUltraHugeDirectStream =
          isClsendBackendEndpoint &&
          headSize > directStreamThreshold;
        if (isUltraHugeDirectStream) {
          triggerBrowserSaveHref(fetchUrl, safeFileName, 0);
          if (onProgress) onProgress('completed', 100);
          notifyDownload(
            pickActiveLang('Đang tải xuống "{name}"...', 'Downloading "{name}"...', '正在下载“{name}”...').replace('{name}', safeFileName),
            'success'
          );
          return true;
        }
        }
      }
    } catch {
      // Allow GET + fallback resolution even if HEAD fails or returns 404/405
    }

    try {
      const preferredSliceBytes = getPreferredSliceBytes(fetchUrl, isExpressStream);
      const shouldRangeProbe =
        acceptsRanges ||
        headSize > preferredSliceBytes ||
        fetchUrl.includes('/api/telegram/download') ||
        fetchUrl.includes('/api/files/download/') ||
        fetchUrl.includes('/api/storage/download/');

      let verifiedBlob: Blob;
      try {
        verifiedBlob = await fetchVerifiedBlobFromUrl(fetchUrl, safeFileName, headSize || undefined, {
          forceRangeProbe: shouldRangeProbe,
          onProgress: handleSliceProgress,
          knownTotalSize: headSize || undefined,
          acceptsRanges,
          isExpressStream
        });
      } catch (primaryErr: any) {
        if ((fetchUrl.includes('/api/storage/') || fetchUrl.includes('/api/files/')) && !fetchUrl.includes('proxy=1')) {
          const proxyUrl = `${fetchUrl}${fetchUrl.includes('?') ? '&' : '?'}proxy=1`;
          verifiedBlob = await fetchVerifiedBlobFromUrl(proxyUrl, safeFileName, headSize || undefined, {
            forceRangeProbe: shouldRangeProbe,
            onProgress: handleSliceProgress,
            knownTotalSize: headSize || undefined,
            acceptsRanges,
            isExpressStream
          });
        } else {
          throw primaryErr;
        }
      }

      // Only cache lightweight files in IndexedDB (<= 15MB) to preserve browser/PWA storage quota
      if (cacheKey && verifiedBlob.size <= 15 * 1024 * 1024) {
        storeFileBlobLocally(cacheKey, verifiedBlob).catch(() => {});
      }

      const blobUrl = URL.createObjectURL(verifiedBlob);
      triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
      if (onProgress) onProgress('completed');
      notifyDownload(
        pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
        'success'
      );
      return true;
    } catch (fetchErr: any) {
      const saveDirectTelegramUrl = async (directUrl: string) => {
        try {
          const directRes = await fetchWithTimeout(directUrl, { method: 'GET', cache: 'no-cache' }, 45000);
          if (directRes.ok) {
            const rawBlob = await directRes.blob();
            const probe = await inspectDownloadedPayload(rawBlob, safeFileName);
            if (probe.kind === 'tg_manifest' && probe.manifest) {
              const assembled = await downloadTelegramManifestBlob(probe.manifest, safeFileName, handleSliceProgress);
              const blobUrl = URL.createObjectURL(assembled);
              triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
              return;
            }
            if (probe.kind === 'valid' && rawBlob.size > 0) {
              const typedBlob = new Blob([rawBlob], { type: resolveDownloadMime(safeFileName, rawBlob.type) });
              const blobUrl = URL.createObjectURL(typedBlob);
              triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
              return;
            }
          }
        } catch {}
        triggerBrowserSaveHref(directUrl, safeFileName, 0);
      };

      // Priority Fallback 1: Direct Telegram CDN URL if extracted from legacy URL
      if (telegramOriginalUrl) {
        await saveDirectTelegramUrl(telegramOriginalUrl);
        if (onProgress) onProgress('completed');
        notifyDownload(
          pickActiveLang('Đã tải về "{name}" trực tiếp từ Telegram!', 'Downloaded "{name}" directly from Telegram!', '已从 Telegram 直接下载“{name}”！').replace('{name}', safeFileName),
          'success'
        );
        return true;
      }

      // Priority Fallback 2: Resolve direct Telegram CDN URL via getFile even if /api/telegram/download failed
      const tgParams = extractTelegramParamsFromUrl(fetchUrl);
      if (tgParams) {
        const resolved = await resolveDirectTelegramFileUrl(tgParams.fileId, tgParams.botToken);
        if (resolved && resolved.directUrl) {
          if (resolved.isLikelyManifest) {
            try {
              const manifestRes = await fetchWithTimeout(resolved.directUrl, { method: 'GET', cache: 'no-cache' }, 15000);
              if (manifestRes.ok) {
                const manifestJson = await manifestRes.json();
                const assembledBlob = await downloadTelegramManifestBlob(manifestJson, safeFileName, handleSliceProgress);
                const blobUrl = URL.createObjectURL(assembledBlob);
                triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
                if (onProgress) onProgress('completed', 100);
                notifyDownload(
                  pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
                  'success'
                );
                return true;
              }
            } catch {}
          } else {
            await saveDirectTelegramUrl(resolved.directUrl);
            if (onProgress) onProgress('completed');
            notifyDownload(
              pickActiveLang('Đã tải về "{name}" trực tiếp từ Telegram!', 'Downloaded "{name}" directly from Telegram!', '已从 Telegram 直接下载“{name}”！').replace('{name}', safeFileName),
              'success'
            );
            return true;
          }
        }
      }

      // Priority Fallback 3: Inline fallbackDataUrl when provided and remote server endpoint expired
      if (options?.fallbackDataUrl && options.fallbackDataUrl.startsWith('data:')) {
        try {
          const fallbackBlob = dataUrlToBlob(options.fallbackDataUrl);
          if (fallbackBlob.size > 0) {
            const blobUrl = URL.createObjectURL(fallbackBlob);
            triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
            if (onProgress) onProgress('completed', 100);
            notifyDownload(
              pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
              'success'
            );
            return true;
          }
        } catch {}
      }

      // Priority Fallback 4: Cross-origin external file URL -> Express /api/proxy-download -> native browser save
      const runtimeOriginForExt = getRuntimeApiOrigin();
      const isCrossOriginExternal =
        /^https?:\/\//i.test(fetchUrl) &&
        !fetchUrl.startsWith(window.location.origin) &&
        !fetchUrl.startsWith(runtimeOriginForExt) &&
        !telegramOriginalUrl;

      if (isCrossOriginExternal && fetchErr?.message !== 'FILE_NOT_FOUND_ON_SERVER') {
        try {
          const proxyUrl = resolveApiUrl(`/api/proxy-download?url=${encodeURIComponent(fetchUrl)}&name=${encodeURIComponent(safeFileName)}`);
          const proxiedBlob = await fetchVerifiedBlobFromUrl(proxyUrl, safeFileName, headSize || undefined, {
            forceRangeProbe: headSize > MAX_PROXY_RANGE_SLICE_BYTES,
            onProgress: handleSliceProgress
          });
          if (cacheKey && proxiedBlob.size <= 15 * 1024 * 1024) {
            storeFileBlobLocally(cacheKey, proxiedBlob).catch(() => {});
          }
          const blobUrl = URL.createObjectURL(proxiedBlob);
          triggerBrowserSaveHref(blobUrl, safeFileName, 60000);
          if (onProgress) onProgress('completed');
          notifyDownload(
            pickActiveLang('Đã tải về thành công "{name}"!', 'Successfully downloaded "{name}"!', '“{name}”下载成功！').replace('{name}', safeFileName),
            'success'
          );
          return true;
        } catch {
          triggerBrowserSaveHref(fetchUrl, safeFileName, 0);
          if (onProgress) onProgress('completed');
          notifyDownload(
            pickActiveLang('Đang tải xuống "{name}"...', 'Downloading "{name}"...', '正在下载“{name}”...').replace('{name}', safeFileName),
            'success'
          );
          return true;
        }
      }

      throw fetchErr;
    }
  } catch (err: any) {
    if (onProgress) onProgress('error');
    if (err?.message === 'FILE_NOT_FOUND_ON_SERVER') {
      const desktopHint = isPackagedDesktopOrigin()
        ? pickActiveLang(
            ` (App Desktop đang kết nối: ${getRuntimeApiOrigin()}. Nếu tệp được tải lên từ một máy chủ tạm khác, hãy đổi URL máy chủ trong Chế độ Nhà phát triển.)`,
            ` (Desktop App connected to: ${getRuntimeApiOrigin()}. If uploaded on another temporary server, switch Server URL in Developer Mode.)`,
            `（桌面应用当前连接：${getRuntimeApiOrigin()}。若文件上传自其他临时服务器，请在开发者模式更改服务器 URL。）`
          )
        : '';
      notifyDownload(
        pickActiveLang(
          'Tệp "{name}" không tồn tại trên máy chủ hiện tại (có thể tệp được tải lên ở máy chủ khác hoặc bộ nhớ tạm đã làm mới).',
          'File "{name}" does not exist on the current server (it may have been uploaded to another server or temporary storage was refreshed).',
          '文件“{name}”在当前服务器上不存在（可能上传于其他服务器或临时缓存已刷新）。'
        ).replace('{name}', safeFileName) + desktopHint,
        'error'
      );
      return false;
    }

    const msg = err?.message || pickActiveLang('Không thể tải xuống tệp.', 'Unable to download file.', '无法下载文件。');
    notifyDownload(
      pickActiveLang('Lỗi khi tải "{name}": {error}', 'Error downloading "{name}": {error}', '下载“{name}”出错：{error}')
        .replace('{name}', safeFileName)
        .replace('{error}', msg),
      'error'
    );
    return false;
  }
}
