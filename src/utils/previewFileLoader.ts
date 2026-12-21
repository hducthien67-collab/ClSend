import { getFileBlobLocally, storeFileBlobLocally } from './idbStorage';
import { resolveApiUrl } from './apiOrigin';
import { pickActiveLang } from '../context/LanguageContext';
import {
  dataUrlToBlob,
  fetchVerifiedBlobFromUrl,
  inspectDownloadedPayload,
  resolveMediaFallbackUrl,
} from './fileDownload';

export interface LoadPreviewFileOptions {
  src?: string;
  fileId?: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  maxBytes?: number;
  signal?: AbortSignal;
}

function extractCandidateCacheKeys(src?: string, fileId?: string, fileName?: string): string[] {
  const keys: string[] = [];
  if (fileId) keys.push(fileId);
  if (fileName) keys.push(fileName);

  if (src && !src.startsWith('data:') && !src.startsWith('blob:')) {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
      const u = new URL(src, origin);
      const tgFileId = u.searchParams.get('fileId') || u.searchParams.get('file_id');
      if (tgFileId) keys.push(tgFileId);

      const patterns = [
        '/api/files/view/',
        '/api/files/download/',
        '/api/storage/view/',
        '/api/storage/download/',
      ];
      for (const prefix of patterns) {
        if (u.pathname.includes(prefix)) {
          const id = u.pathname.split(prefix)[1]?.split('/')[0];
          if (id) keys.push(id);
        }
      }
    } catch {}
  }

  return Array.from(new Set(keys.filter(Boolean)));
}

function buildSizeLimitError(maxBytes: number): Error {
  const mb = Math.round(maxBytes / (1024 * 1024));
  return new Error(
    pickActiveLang(
      `Tệp vượt quá giới hạn ${mb} MB để xem trực tiếp trên trình duyệt. Vui lòng bấm "Tải về" để mở.`,
      `File exceeds the ${mb} MB limit for browser preview. Please download to open.`,
      `文件超过 ${mb} MB 的浏览器预览限制，请下载后查看。`
    )
  );
}

/**
 * Loads verified, uncorrupted file bytes for inline previewers.
 * Handles:
 * - IndexedDB local cache (P2P / previously cached files)
 * - Data URLs and Blob URLs
 * - HTTP 206 sliced assembly & Telegram chunked manifests (`clsend_tg_manifest_v2`)
 * - Storage `?proxy=1` fallback when Backblaze B2 presigned redirects hit browser CORS
 * - Direct Telegram `getFile` CDN fallback
 * - HTML 404 / JSON API error detection
 */
export async function loadPreviewFileBlob(options: LoadPreviewFileOptions): Promise<Blob> {
  const { src, fileId, fileName, fileSize, mimeType, maxBytes = 60 * 1024 * 1024, signal } = options;

  if (fileSize && fileSize > maxBytes) {
    throw buildSizeLimitError(maxBytes);
  }

  const candidateKeys = extractCandidateCacheKeys(src, fileId, fileName);

  // 1. Check IndexedDB first
  for (const key of candidateKeys) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      const localBlob = await getFileBlobLocally(key);
      if (localBlob && localBlob.size > 0) {
        if (localBlob.size > maxBytes) {
          throw buildSizeLimitError(maxBytes);
        }
        const probe = await inspectDownloadedPayload(localBlob, fileName);
        if (probe.kind === 'valid') {
          return localBlob;
        }
      }
    } catch (err: any) {
      if (err?.message && err.message.includes('MB')) throw err;
    }
  }

  const rawSrc = (src || '').trim();
  if (!rawSrc) {
    throw new Error(
      pickActiveLang(
        'Không tìm thấy nguồn dữ liệu tệp để xem trước.',
        'File source not found for preview.',
        '未找到可用于预览的文件源。'
      )
    );
  }

  const isUriListLink =
    mimeType === 'text/uri-list' ||
    (Boolean(fileName?.endsWith('_link')) && /^https?:\/\//i.test(rawSrc) && !rawSrc.includes('/api/'));

  // 2. Data URL
  if (rawSrc.startsWith('data:')) {
    const blob = dataUrlToBlob(rawSrc);
    if (blob.size === 0) {
      throw new Error(pickActiveLang('Dữ liệu tệp rỗng.', 'File data is empty.', '文件数据为空。'));
    }
    if (blob.size > maxBytes) throw buildSizeLimitError(maxBytes);
    return blob;
  }

  // 3. Blob URL (local P2P or object URL)
  if (rawSrc.startsWith('blob:')) {
    const res = await fetch(rawSrc, { signal });
    if (!res.ok) {
      throw new Error(
        pickActiveLang(
          'Phiên dữ liệu tệp tạm đã hết hạn. Vui lòng tải lại hoặc nhận lại tệp.',
          'Temporary file session expired. Please reload or re-transfer.',
          '临时文件会话已过期，请重新加载或传输。'
        )
      );
    }
    const blob = await res.blob();
    if (blob.size > maxBytes) throw buildSizeLimitError(maxBytes);
    const probe = await inspectDownloadedPayload(blob, fileName);
    if (probe.kind !== 'valid') {
      throw new Error(probe.errorMessage || pickActiveLang('Dữ liệu tệp không hợp lệ.', 'Invalid file payload.', '无效文件数据。'));
    }
    return blob;
  }

  // 3b. Direct URL link item (e.g. x.com_link / text/uri-list): return URL text cleanly without scraping webpage HTML
  if (isUriListLink && /^https?:\/\//i.test(rawSrc)) {
    return new Blob([rawSrc], { type: 'text/uri-list;charset=utf-8' });
  }

  // 4. Remote / API URL via verified downloader (handles HTTP 206 + Telegram manifest v2)
  const resolvedUrl = resolveApiUrl(rawSrc);
  const tryFetchVerified = async (urlToFetch: string): Promise<Blob> => {
    const blob = await fetchVerifiedBlobFromUrl(urlToFetch, fileName, fileSize || undefined, {
      forceRangeProbe: Boolean(fileSize && fileSize > 2 * 1024 * 1024),
      knownTotalSize: fileSize || undefined,
    });
    if (blob.size > maxBytes) {
      throw buildSizeLimitError(maxBytes);
    }
    return blob;
  };

  let lastErr: any = null;
  try {
    const blob = await tryFetchVerified(resolvedUrl);
    if (fileId && blob.size <= 15 * 1024 * 1024) {
      storeFileBlobLocally(fileId, blob).catch(() => {});
    }
    return blob;
  } catch (err: any) {
    lastErr = err;
    if (err?.message && err.message.includes('MB')) throw err;
  }

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  // 5. Fallback A: Proxy stream for Backblaze / Storage / Files endpoints (avoids presigned redirect CORS error)
  if ((resolvedUrl.includes('/api/storage/') || resolvedUrl.includes('/api/files/')) && !resolvedUrl.includes('proxy=1')) {
    try {
      const proxyUrl = `${resolvedUrl}${resolvedUrl.includes('?') ? '&' : '?'}proxy=1`;
      const blob = await tryFetchVerified(proxyUrl);
      if (fileId && blob.size <= 15 * 1024 * 1024) {
        storeFileBlobLocally(fileId, blob).catch(() => {});
      }
      return blob;
    } catch (proxyErr: any) {
      lastErr = proxyErr;
    }
  }

  // 6. Fallback B: External CORS URL proxy via Express /api/proxy-download
  const runtimeOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  if (
    /^https?:\/\//i.test(resolvedUrl) &&
    runtimeOrigin &&
    !resolvedUrl.startsWith(runtimeOrigin) &&
    !resolvedUrl.includes('api.telegram.org') &&
    !resolvedUrl.includes('/api/telegram/download')
  ) {
    try {
      const externalProxyUrl = resolveApiUrl(
        `/api/proxy-download?url=${encodeURIComponent(resolvedUrl)}&name=${encodeURIComponent(fileName)}`
      );
      const blob = await tryFetchVerified(externalProxyUrl);
      if (fileId && blob.size <= 15 * 1024 * 1024) {
        storeFileBlobLocally(fileId, blob).catch(() => {});
      }
      return blob;
    } catch {}
  }

  // 7. Fallback C: Telegram getFile / SQLite B2 / Manifest client-side assembly
  try {
    const fb = await resolveMediaFallbackUrl(resolvedUrl, fileId, {
      allowManifestAssembly: true,
      maxManifestBytes: maxBytes,
    });
    if (fb?.url && fb.url !== resolvedUrl) {
      try {
        if (fb.url.startsWith('blob:')) {
          const fbRes = await fetch(fb.url, { signal });
          if (fbRes.ok) {
            const blob = await fbRes.blob();
            if (blob.size > maxBytes) throw buildSizeLimitError(maxBytes);
            const probe = await inspectDownloadedPayload(blob, fileName);
            if (probe.kind === 'valid') return blob;
          }
        } else {
          const blob = await tryFetchVerified(fb.url);
          if (fileId && blob.size <= 15 * 1024 * 1024) {
            storeFileBlobLocally(fileId, blob).catch(() => {});
          }
          return blob;
        }
      } finally {
        if (fb.revoke && fb.url.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(fb.url);
          } catch {}
        }
      }
    }
  } catch (fbErr: any) {
    lastErr = fbErr;
  }

  if (lastErr?.message === 'FILE_NOT_FOUND_ON_SERVER') {
    throw new Error(
      pickActiveLang(
        'Tệp không còn tồn tại trên máy chủ (có thể bộ nhớ tạm đã làm mới hoặc tệp bị xóa).',
        'File no longer exists on the server (temporary storage may have refreshed or file was deleted).',
        '文件在服务器上已不存在（临时存储可能已刷新或文件已删除）。'
      )
    );
  }

  throw lastErr || new Error(
    pickActiveLang(
      'Không thể tải dữ liệu tệp để xem trước.',
      'Could not load file data for preview.',
      '无法加载文件数据进行预览。'
    )
  );
}

const OFFICE_ONLINE_EXTENSIONS = new Set([
  'doc',
  'docx',
  'docm',
  'dot',
  'dotx',
  'xls',
  'xlsx',
  'xlsm',
  'xlsb',
  'ppt',
  'pptx',
  'pptm',
  'pps',
  'ppsx',
  'odt',
  'ods',
  'odp',
]);

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) {
    return true;
  }
  return false;
}

/**
 * Returns a valid Microsoft Office Online embed URL ONLY when the file is publicly
 * reachable by Microsoft servers over public HTTPS.
 * Note: `https://live.com` blocks iframes; `https://view.officeapps.live.com/op/embed.aspx`
 * is Microsoft's actual document embed endpoint, and requires a public HTTPS file URL.
 */
export function getOfficeOnlineEmbedUrl(
  src?: string,
  fileName?: string
): {
  available: boolean;
  embedUrl: string | null;
  googleEmbedUrl: string | null;
  reason: 'ok' | 'unsupported_format' | 'blob_or_data' | 'local_or_private';
} {
  const cleanName = (fileName || '').split('?')[0].split('#')[0].trim();
  const ext = cleanName.includes('.') ? cleanName.split('.').pop()?.toLowerCase() || '' : '';
  if (!ext || !OFFICE_ONLINE_EXTENSIONS.has(ext)) {
    return { available: false, embedUrl: null, googleEmbedUrl: null, reason: 'unsupported_format' };
  }

  const raw = (src || '').trim();
  if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) {
    return { available: false, embedUrl: null, googleEmbedUrl: null, reason: 'blob_or_data' };
  }

  try {
    const resolved = resolveApiUrl(raw);
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const parsed = new URL(resolved, origin);
    if (parsed.protocol !== 'https:' || isPrivateOrLocalHost(parsed.hostname)) {
      return { available: false, embedUrl: null, googleEmbedUrl: null, reason: 'local_or_private' };
    }
    // Telegram direct/proxy URLs often return JSON manifests or bot-token endpoints not safe/compatible with MS/Google fetchers
    if (parsed.pathname.includes('/api/telegram/download')) {
      return { available: false, embedUrl: null, googleEmbedUrl: null, reason: 'local_or_private' };
    }
    const encoded = encodeURIComponent(parsed.toString());
    const embedUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encoded}`;
    const googleEmbedUrl = `https://docs.google.com/gview?url=${encoded}&embedded=true`;
    return { available: true, embedUrl, googleEmbedUrl, reason: 'ok' };
  } catch {
    return { available: false, embedUrl: null, googleEmbedUrl: null, reason: 'local_or_private' };
  }
}
