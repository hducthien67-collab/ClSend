import { inspectFileSecurity } from './fileSecurity';
import { isGifFile, getTelegramConfig, uploadToTelegram } from './telegramStorage';
import { storeFileBlobLocally } from './idbStorage';
import { calculateFullFileSha256, calculateByteRangeSha256 } from './fileDeduplication';
import { pickActiveLang } from '../context/LanguageContext';
import { getDevTransferTweaks } from './localDevMode';

export { isGifFile };

async function cacheAndReturn(file: File, fileInfo: UploadedFileInfo): Promise<UploadedFileInfo> {
  try {
    // Fire-and-forget IDB cache up to 25MB on desktop (12MB mobile) without blocking upload completion
    const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const maxIdbBytes = isMobile ? 12 * 1024 * 1024 : 25 * 1024 * 1024;
    if (file.size <= maxIdbBytes) {
      const url = fileInfo.url || '';
      let fileId = '';
      if (url.includes('/api/storage/download/')) {
        fileId = url.split('/api/storage/download/')[1]?.split('?')[0] || '';
      } else if (url.includes('/api/files/download/')) {
        fileId = url.split('/api/files/download/')[1]?.split('?')[0] || '';
      } else if (fileInfo.telegramFileId) {
        fileId = fileInfo.telegramFileId;
      } else if (fileInfo.objectId) {
        fileId = fileInfo.objectId;
      } else if (fileInfo.id) {
        fileId = fileInfo.id;
      }
      if (fileId) {
        void storeFileBlobLocally(fileId, file).catch(() => {});
      }
    }
  } catch (e) {
    console.warn('IDB caching warning:', e);
  }
  return fileInfo;
}

export interface UploadedFileInfo {
  id: string;
  name: string;
  originalName: string;
  size: number;
  type: string;
  url: string;
  viewUrl: string;
  thumbnail?: string;
  isHeic?: boolean;
  storageType?: 'telegram' | 'b2_s3' | 'local_disk' | 'legacy_telegram' | 'external_url';
  objectId?: string;
  telegramFileId?: string;
  telegramBotToken?: string;
  sha256?: string;
  dedupSaved?: boolean;
}

// 10 GB limit for high-speed local & cloud transfers (unlimited feel)
export const MAX_FILE_SIZE = 10 * 1024 * 1024 * 1024;
export const MAX_FILE_SIZE_LABEL = '10 GB';

/**
 * Checks if a file is an image based on mimeType or any image file extension
 * (handles JPG/JPEG/JFIF, PNG/APNG, GIF, WebP, AVIF, SVG, BMP, ICO, HEIC/HEIF, TIFF, RAW/DNG/CR2/NEF/ARW, etc.)
 */
export function isImageFile(file?: { name?: string; type?: string; url?: string } | null): boolean {
  if (!file) return false;
  if (file.type && file.type.toLowerCase().startsWith('image/')) return true;
  if (isGifFile(file.name || file.url || '', file.type)) return true;
  const candidate = `${file.name || ''} ${file.url || ''}`.toLowerCase();
  return /\.(jpe?g|jpe|jfif|pjpeg|pjp|png|apng|gif|webp|avif|svgz?|bmp|dib|ico|cur|heic|heif|tiff?|dng|raw|cr2|cr3|nef|nrw|arw|orf|rw2|raf|pef|srw|x3f|tga|psd|xcf|pcx|exr|hdr)([?#&]|$|\s)/i.test(candidate);
}

/**
 * Checks if a file is a video based on mimeType or any video file extension
 * (handles MP4, M4V, WebM, MOV, QT, MKV, AVI, WMV, FLV, F4V, 3GP/3G2, TS/MTS/M2TS, OGV, MPEG/MPG, VOB, etc.)
 */
export function isVideoFile(file?: { name?: string; type?: string; url?: string } | null): boolean {
  if (!file) return false;
  if (file.type && file.type.toLowerCase().startsWith('video/')) return true;
  const candidate = `${file.name || ''} ${file.url || ''}`.toLowerCase();
  return /\.(mp4|m4v|webm|mov|qt|mkv|avi|wmv|flv|f4v|3gp|3g2|ts|mts|m2ts|m2t|ogv|mpe?g|mpe|mpv|m2v|vob|divx|xvid|asf|rmvb?|dat|dv|mxf)([?#&]|$|\s)/i.test(candidate);
}

export function isAudioFile(file?: { name?: string; type?: string; url?: string } | null): boolean {
  if (!file) return false;
  if (file.type && file.type.toLowerCase().startsWith('audio/')) return true;
  const candidate = `${file.name || ''} ${file.url || ''}`.toLowerCase();
  return /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|wma|weba|aiff?|amr|mid|midi)([?#&]|$|\s)/i.test(candidate);
}

/**
 * Formats file size in readable units
 */
export function formatFileSize(bytes?: number): string {
  if (bytes === undefined || bytes === null || isNaN(bytes)) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Creates a fast lightweight base64 thumbnail for images (for immediate chat/card preview)
 * Safely handles HEIC and phone photos without corrupting base64.
 */
export function generateImageThumbnail(file: File, maxDim: number = 480, quality: number = 0.78): Promise<string> {
  return new Promise((resolve) => {
    if (!isImageFile(file)) {
      resolve('');
      return;
    }

    const lowerName = (file.name || '').toLowerCase();
    // Formats browsers generally cannot natively decode into <img>; server poster/sharp handles them
    if (
      /\.(heic|heif|dng|raw|cr2|cr3|nef|nrw|arw|orf|rw2|raf|pef|srw|x3f|psd|xcf|exr|hdr|tga|pcx)$/i.test(lowerName) ||
      file.type === 'image/heic' ||
      file.type === 'image/heif'
    ) {
      resolve('');
      return;
    }

    let objUrl = '';
    try {
      objUrl = URL.createObjectURL(file);
    } catch {
      resolve('');
      return;
    }

    let done = false;
    const finish = (val: string) => {
      if (done) return;
      done = true;
      try { URL.revokeObjectURL(objUrl); } catch {}
      resolve(val);
    };

    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (!width || !height) {
          width = maxDim;
          height = maxDim;
        }
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          finish(canvas.toDataURL('image/jpeg', quality));
          return;
        }
      } catch {}
      finish('');
    };
    img.onerror = () => finish('');
    setTimeout(() => finish(''), 3500);
    img.src = objUrl;
  });
}

/**
 * Captures the opening intro frame (~0.1s) of any video File or Blob across all supported video formats.
 * Returns a lightweight base64 JPEG thumbnail for instant card display on Cloud Drive & Send/Receive.
 */
export function generateVideoThumbnail(file: File | Blob): Promise<string> {
  return new Promise((resolve) => {
    if (!isVideoFile({ name: (file as File).name, type: file.type })) {
      resolve('');
      return;
    }

    if (file.size > 2 * 1024 * 1024 * 1024) {
      resolve('');
      return;
    }

    try {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const url = URL.createObjectURL(file);

      let finished = false;
      const cleanup = () => {
        if (!finished) {
          finished = true;
          try { URL.revokeObjectURL(url); } catch {}
          video.remove();
        }
      };

      const captureFrame = () => {
        if (finished) return;
        try {
          if (video.videoWidth <= 0 || video.videoHeight <= 0) return;
          const maxDim = 480;
          let w = video.videoWidth;
          let h = video.videoHeight;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(16, w);
          canvas.height = Math.max(16, h);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const thumb = canvas.toDataURL('image/jpeg', 0.78);
            cleanup();
            resolve(thumb);
            return;
          }
        } catch (e) {
          console.warn('Video frame capture error:', e);
        }
        cleanup();
        resolve('');
      };

      let seekAttempted = false;
      video.onloadedmetadata = () => {
        const dur = Number.isFinite(video.duration) ? video.duration : 0;
        const seekTime = dur > 0.25 ? 0.1 : 0;
        try {
          if (seekTime > 0) {
            seekAttempted = true;
            video.currentTime = seekTime;
          }
        } catch {
          seekAttempted = false;
        }
      };

      video.onseeked = captureFrame;
      video.onloadeddata = () => {
        if (!seekAttempted || video.currentTime === 0) {
          // Give seek 180ms to complete; otherwise capture opening frame directly
          setTimeout(() => {
            if (!finished) captureFrame();
          }, 180);
        }
      };

      video.onerror = () => {
        cleanup();
        resolve('');
      };

      video.src = url;
      setTimeout(() => {
        cleanup();
        resolve('');
      }, 4500);
    } catch {
      resolve('');
    }
  });
}

/**
 * Extracts up to 4 representative keyframes across a local video file (at ~12%, 38%, 65%, 88% duration)
 * for fast pre-upload AI video moderation in public chat rooms.
 */
export function extractVideoModerationFrames(file: File | Blob, maxFrames: number = 4): Promise<string[]> {
  return new Promise((resolve) => {
    if (!isVideoFile({ name: (file as File).name, type: file.type })) {
      resolve([]);
      return;
    }

    // For ultra-heavy files (> 250MB), skip client seeking and let server ffmpeg inspect safely
    if (file.size > 250 * 1024 * 1024) {
      resolve([]);
      return;
    }

    const frames: string[] = [];
    let finished = false;

    try {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const objectUrl = URL.createObjectURL(file);
      video.src = objectUrl;

      const cleanup = () => {
        if (!finished) {
          finished = true;
          try { URL.revokeObjectURL(objectUrl); } catch {}
          video.remove();
        }
      };

      const finishNow = () => {
        cleanup();
        resolve(frames);
      };

      let targets: number[] = [];
      let currentIndex = 0;

      const captureFrame = () => {
        if (finished) return;
        try {
          const maxDim = 480;
          let w = video.videoWidth || 480;
          let h = video.videoHeight || 270;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(16, w);
          canvas.height = Math.max(16, h);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
            if (dataUrl && dataUrl.startsWith('data:image/')) {
              frames.push(dataUrl);
            }
          }
        } catch {
          // ignore individual canvas draw failures
        }

        currentIndex++;
        if (currentIndex < targets.length && frames.length < maxFrames) {
          video.currentTime = targets[currentIndex];
        } else {
          finishNow();
        }
      };

      video.onloadedmetadata = () => {
        const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        if (dur > 1.5) {
          const ratios = [0.12, 0.38, 0.65, 0.88].slice(0, maxFrames);
          targets = ratios.map(r => Math.max(0.2, Math.min(dur - 0.1, dur * r)));
        } else if (dur > 0) {
          targets = [Math.min(dur * 0.25, 0.3), Math.min(dur * 0.75, dur - 0.05)].filter(t => t >= 0);
        } else {
          targets = [0.3];
        }
        currentIndex = 0;
        if (targets.length > 0) {
          video.currentTime = targets[0];
        } else {
          finishNow();
        }
      };

      video.onseeked = captureFrame;
      video.onerror = finishNow;

      // Hard timeout 6s so slow codecs never block UI
      setTimeout(finishNow, 6000);
    } catch {
      resolve(frames);
    }
  });
}

/**
 * Compresses an image to a high quality yet lightweight Base64 string (< 700KB)
 * for seamless direct transfer fallback when server proxy is unreachable.
 */
export function compressImageForDirectTransfer(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve) => {
    if (!isImageFile(file)) {
      resolve('');
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.heic') || lowerName.endsWith('.heif') || file.type === 'image/heic' || file.type === 'image/heif') {
      resolve('');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const rawData = e.target?.result as string;
      if (!rawData || !rawData.startsWith('data:image/')) {
        resolve('');
        return;
      }

      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const result = canvas.toDataURL('image/jpeg', quality);
          resolve(result);
        } else {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = rawData;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

/**
 * Converts a File object to Base64 string safely
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (e) => reject(e);
    reader.readAsDataURL(file);
  });
}

/**
 * Fallback upload via JSON/Base64 when multipart form-data is blocked or severed by proxy
 */
async function uploadViaBase64(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedFileInfo> {
  if (onProgress) onProgress(30);
  const base64Data = await fileToBase64(file);
  if (onProgress) onProgress(60);

  const res = await fetch('/api/upload-base64', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: file.name,
      data: base64Data,
      type: file.type || 'application/octet-stream'
    })
  });

  if (onProgress) onProgress(90);

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(
      errJson.error ||
        pickActiveLang('Tải tệp "{name}" thất bại.', 'Failed to upload "{name}".', '文件“{name}”上传失败。').replace('{name}', file.name)
    );
  }

  const json = await res.json();
  if (!json.success || !json.file) {
    throw new Error(json.error || pickActiveLang('Máy chủ không thể lưu tệp.', 'The server could not save the file.', '服务器无法保存文件。'));
  }

  if (onProgress) onProgress(100);
  return json.file;
}

/**
 * Generates a safe client-side representation of a file (under 600KB)
 * so it never exceeds Firestore document property size limits (1,048,487 bytes).
 */
export async function createClientFallbackFileInfo(file: File): Promise<UploadedFileInfo> {
  const ext = (file.name || '').split('.').pop()?.toLowerCase();
  const isHeic = ext === 'heic' || ext === 'heif';
  let thumb: string | undefined = undefined;
  let safeDataUrl = '';

  if (isImageFile(file)) {
    // Generate a lightweight thumbnail
    thumb = await generateImageThumbnail(file, 480, 0.75).catch(() => undefined);
    // For direct preview/transfer, compress image to safe size (< 400KB)
    safeDataUrl = await compressImageForDirectTransfer(file, 960, 0.75).catch(() => '');
  } else if (file.size <= 400 * 1024) {
    // Only small non-image files (< 400KB) can be safely embedded as Base64 in Firestore
    safeDataUrl = await fileToBase64(file).catch(() => '');
  }

  return {
    id: `local_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    name: file.name,
    originalName: file.name,
    size: file.size,
    type: file.type || 'application/octet-stream',
    url: safeDataUrl,
    viewUrl: safeDataUrl,
    thumbnail: thumb || (isImageFile(file) ? safeDataUrl : undefined),
    isHeic: isHeic
  };
}

/**
 * Standard fetch upload via multipart/form-data
 */
async function uploadViaFetch(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedFileInfo> {
  if (onProgress) onProgress(20);
  const formData = new FormData();
  formData.append('file', file);

  if (onProgress) onProgress(40);
  const res = await fetch('/api/upload', {
    method: 'POST',
    body: formData
  });

  if (onProgress) onProgress(80);
  const rawText = await res.text();

  if (rawText.startsWith('<') || rawText.includes('<!doctype') || rawText.includes('<html')) {
    throw new Error('HTML_RESPONSE');
  }

  let json: any;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error('INVALID_JSON');
  }

  if (!res.ok || !json.success || !json.file) {
    throw new Error(
      json?.error ||
        pickActiveLang('Lỗi tải tệp ({status})', 'File upload error ({status})', '文件上传错误 ({status})').replace('{status}', String(res.status))
    );
  }

  if (onProgress) onProgress(100);
  return json.file;
}

/**
 * Low-level XHR multipart upload attempt
 */
function uploadViaMultipart(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedFileInfo> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.timeout = 300000; // 5 minutes
    xhr.open('POST', '/api/upload', true);

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const percent = Math.min(98, Math.round((event.loaded / event.total) * 100));
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      const status = xhr.status;
      const rawText = (xhr.responseText || '').trim();
      const contentType = xhr.getResponseHeader('Content-Type') || '';

      if (rawText.startsWith('<') || rawText.startsWith('<!doctype') || contentType.includes('text/html')) {
        reject(new Error('HTML_RESPONSE'));
        return;
      }

      if (status >= 200 && status < 300) {
        try {
          const res = JSON.parse(rawText);
          if (res.success && res.file) {
            if (onProgress) onProgress(100);
            resolve(res.file);
          } else {
            reject(new Error(res.error || pickActiveLang('Tải tệp lên không thành công', 'File upload failed', '文件上传失败')));
          }
        } catch {
          reject(new Error('INVALID_JSON'));
        }
      } else {
        let msg = pickActiveLang('Lỗi HTTP {status}', 'HTTP error {status}', 'HTTP 错误 {status}').replace('{status}', String(status));
        try {
          const errRes = JSON.parse(rawText);
          if (errRes.error) msg = errRes.error;
        } catch {
          if (status === 413) {
            msg = pickActiveLang('Tệp vượt quá kích thước cho phép của hệ thống.', 'File exceeds the maximum system size limit.', '文件超过系统允许的最大大小。');
          }
        }
        reject(new Error(msg));
      }
    };

    xhr.onerror = () => {
      reject(new Error('NETWORK_ERROR'));
    };

    xhr.ontimeout = () => {
      reject(new Error('TIMEOUT_ERROR'));
    };

    xhr.onabort = () => {
      reject(new Error(pickActiveLang('Quá trình tải tệp đã bị hủy.', 'File upload was cancelled.', '文件上传已取消。')));
    };

    xhr.send(formData);
  });
}

/**
 * Resilient Chunked Upload (8MB chunks)
 * Completely bypasses Cloud Run 32MB request limits, proxy buffering, and timeouts.
 * Supports auto-retry per chunk for high reliability on mobile and desktop.
 */
export async function uploadViaChunks(
  file: File,
  onProgress?: (percent: number) => void,
  options?: { chunkSize?: number; concurrency?: number }
): Promise<UploadedFileInfo> {
  // Default 3MB chunk size stays strictly below Cloud Run / reverse-proxy body limits and recovers quickly
  const CHUNK_SIZE = options?.chunkSize || 3 * 1024 * 1024;
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
  const uploadId = `up_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  let assembledFile: UploadedFileInfo | null = null;
  const chunkLoadedBytes = new Array<number>(totalChunks).fill(0);

  let lastEmitAt = 0;
  const emitSmoothProgress = () => {
    if (!onProgress) return;
    const now = performance.now();
    if (now - lastEmitAt < 80) return;
    lastEmitAt = now;
    const totalLoaded = chunkLoadedBytes.reduce((sum, b) => sum + b, 0);
    const pct = Math.min(98, Math.max(5, Math.round((totalLoaded / Math.max(1, file.size)) * 100)));
    onProgress(pct);
  };

  // 4 parallel XHR streams saturate bandwidth without exhausting Chrome's 6-connection-per-origin limit
  const CONCURRENCY = Math.min(options?.concurrency || 4, totalChunks);
  let nextChunkIndex = 0;
  let fatalError: Error | null = null;

  const uploadSingleChunkXhr = (formData: FormData, chunkIdx: number, chunkByteLen: number): Promise<any> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload-chunk', true);
      xhr.timeout = 180000;

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          chunkLoadedBytes[chunkIdx] = Math.min(chunkByteLen, ev.loaded);
          emitSmoothProgress();
        }
      };

      xhr.onload = () => {
        const rawText = xhr.responseText || '';
        if (rawText.startsWith('<') || rawText.includes('<!doctype') || rawText.includes('<html')) {
          return reject(new Error('HTML_RESPONSE'));
        }
        if (xhr.status === 404 || xhr.status === 405) {
          return reject(new Error('ENDPOINT_NOT_FOUND'));
        }
        try {
          const data = JSON.parse(rawText);
          if (xhr.status < 200 || xhr.status >= 300 || !data.success) {
            return reject(
              new Error(
                data?.error ||
                  pickActiveLang('Lỗi tải mảnh HTTP {status}', 'Chunk upload HTTP error {status}', '分片上传 HTTP 错误 {status}').replace('{status}', String(xhr.status))
              )
            );
          }
          chunkLoadedBytes[chunkIdx] = chunkByteLen;
          emitSmoothProgress();
          resolve(data);
        } catch {
          reject(new Error('INVALID_JSON'));
        }
      };
      xhr.onerror = () => reject(new Error('NETWORK_ERROR'));
      xhr.ontimeout = () => reject(new Error('TIMEOUT_ERROR'));
      xhr.send(formData);
    });
  };

  async function chunkWorker() {
    while (nextChunkIndex < totalChunks && !fatalError && !assembledFile) {
      const chunkIndex = nextChunkIndex++;
      const start = chunkIndex * CHUNK_SIZE;
      const end = Math.min(file.size, start + CHUNK_SIZE);
      const chunkBlob = file.slice(start, end);

      let chunkSuccess = false;
      let lastChunkError: any = null;

      for (let attempt = 0; attempt < 4; attempt++) {
        if (assembledFile) {
          chunkSuccess = true;
          break;
        }

        try {
          // IMPORTANT: Append text metadata BEFORE binary chunk to guarantee parsing on streaming servers
          const formData = new FormData();
          formData.append('uploadId', uploadId);
          formData.append('chunkIndex', chunkIndex.toString());
          formData.append('totalChunks', totalChunks.toString());
          formData.append('fileName', file.name);
          formData.append('fileSize', file.size.toString());
          formData.append('fileType', file.type || 'application/octet-stream');
          formData.append('chunk', chunkBlob, `${file.name}.part${chunkIndex}`);

          const data = await uploadSingleChunkXhr(formData, chunkIndex, chunkBlob.size);

          if (data.assembled && data.file) {
            assembledFile = data.file;
          }

          chunkSuccess = true;
          break;
        } catch (err: any) {
          lastChunkError = err;
          chunkLoadedBytes[chunkIndex] = 0;
          if (err?.message === 'HTML_RESPONSE' || err?.message === 'ENDPOINT_NOT_FOUND') {
            fatalError = err;
            throw err;
          }
          try {
            const statusRes = await fetch(`/api/upload-chunk-status/${uploadId}`);
            const ct = statusRes.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              const statusData = await statusRes.json();
              if (statusData.success && statusData.assembled && statusData.file) {
                assembledFile = statusData.file;
                chunkSuccess = true;
                break;
              }
            }
          } catch {}
          await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
        }
      }

      if (!chunkSuccess && !assembledFile) {
        try {
          const statusRes = await fetch(`/api/upload-chunk-status/${uploadId}`);
          const statusData = await statusRes.json();
          if (statusData.success && statusData.assembled && statusData.file) {
            assembledFile = statusData.file;
            return;
          }
        } catch {}

        fatalError = new Error(
          lastChunkError?.message ||
            pickActiveLang('Lỗi tải lên phần {part}/{total}', 'Failed to upload part {part}/{total}', '分片 {part}/{total} 上传失败')
              .replace('{part}', String(chunkIndex + 1))
              .replace('{total}', String(totalChunks))
        );
        throw fatalError;
      }
    }
  }

  // Execute concurrent chunk worker streams
  const workers = Array.from({ length: CONCURRENCY }, () => chunkWorker());
  await Promise.all(workers);

  // If assembledFile wasn't returned in the last chunk response, poll the assembly status route
  if (!assembledFile) {
    // Up to 150 attempts (each 800ms = 120 seconds) to give 1GB-2GB files enough time to assemble sequentially on disk
    let idleChecks = 0;
    for (let check = 0; check < 150; check++) {
      try {
        const statusRes = await fetch(`/api/upload-chunk-status/${uploadId}`);
        const statusData = await statusRes.json();
        if (statusData.success && statusData.assembled && statusData.file) {
          assembledFile = statusData.file;
          break;
        }
        if (statusData.isAssembling) {
          idleChecks = 0;
          if (onProgress) onProgress(99);
        } else {
          idleChecks++;
          if (idleChecks >= 25) break;
        }
      } catch {
        idleChecks++;
        if (idleChecks >= 25) break;
      }
      await new Promise(r => setTimeout(r, check < 10 ? 250 : 600));
    }
  }

  if (!assembledFile) {
    throw new Error(
      pickActiveLang(
        'Máy chủ đang xử lý ghép tệp hoặc chưa nhận đủ các phần dữ liệu.',
        'The server is still assembling the file or has not received all parts yet.',
        '服务器正在合并文件或尚未收到全部分片数据。'
      )
    );
  }

  if (onProgress) onProgress(100);
  return assembledFile;
}

/**
 * Fast client-side image optimization for heavy photos (> 3.5MB, e.g. 12-48MP smartphone photos)
 * Resizes down to 2560px on longest edge with 86% quality JPEG/WebP in ~50ms.
 * Shrinks 10-18MB photos down to ~750KB with zero visible loss of quality,
 * resulting in 15x-20x faster uploads over 4G/WiFi.
 */
export async function smartOptimizeImage(file: File, maxDim = 2560, quality = 0.86): Promise<File> {
  if (getDevTransferTweaks().skipImageCompress) {
    return file;
  }
  // Only optimize raster images that are larger than 3.5MB
  if (!isImageFile(file) || file.size <= 3.5 * 1024 * 1024) {
    return file;
  }
  const ext = (file.name || '').toLowerCase();
  // Do not optimize animations or vectors
  if (ext.endsWith('.gif') || ext.endsWith('.svg') || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return file;
  }
  if (ext.endsWith('.heic') || ext.endsWith('.heif') || file.type === 'image/heic' || file.type === 'image/heif') {
    return file; // Let server Sharp handle HEIC
  }

  try {
    return await new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        let { width, height } = img;
        // If image is already smaller than maxDim, don't resize unless file is massive
        if (width <= maxDim && height <= maxDim && file.size < 6 * 1024 * 1024) {
          resolve(file);
          return;
        }

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size < file.size) {
              const safeName = file.name.replace(/\.[^/.]+$/, '.jpg');
              const optimizedFile = new File([blob], safeName, {
                type: 'image/jpeg',
                lastModified: Date.now()
              });
              resolve(optimizedFile);
            } else {
              resolve(file);
            }
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });
  } catch {
    return file;
  }
}

function getActiveSessionUserId(explicitUserId?: string): string {
  if (explicitUserId && explicitUserId.trim()) return explicitUserId.trim();
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('cloudsend_custom_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.uid) return String(parsed.uid);
      }
    } catch {}
  }
  return 'anonymous';
}

function createPolicyError(message: string, code?: string): Error & { code?: string; isPolicyError?: boolean } {
  const err: any = new Error(message);
  if (code) err.code = code;
  err.isPolicyError = true;
  return err;
}

const MAX_READABLE_SNAPSHOT_BYTES = 4 * 1024 * 1024;
const verifiedReadableFileCache = new WeakSet<File>();

function isNotReadableDomError(err: any): boolean {
  const name = String(err?.name || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    name === 'NotReadableError' ||
    name === 'SecurityError' ||
    name === 'NotFoundError' ||
    msg.includes('could not be read') ||
    msg.includes('permission problem')
  );
}

async function readBlobBytesWithFallback(blob: Blob): Promise<ArrayBuffer> {
  // Layer 1: Standard Blob.arrayBuffer()
  try {
    return await blob.arrayBuffer();
  } catch (err1) {
    // Layer 2: Response stream wrapper
    try {
      return await new Response(blob).arrayBuffer();
    } catch {
      // Layer 3: FileReader API
      try {
        return await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (reader.result instanceof ArrayBuffer) {
              resolve(reader.result);
            } else {
              reject(err1);
            }
          };
          reader.onerror = () => reject(reader.error || err1);
          reader.readAsArrayBuffer(blob);
        });
      } catch {
        // Layer 4: ReadableStream chunked reader
        try {
          if (typeof blob.stream === 'function') {
            const reader = blob.stream().getReader();
            const chunks: Uint8Array[] = [];
            let total = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength > 0) {
                chunks.push(value);
                total += value.byteLength;
              }
            }
            const merged = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            return merged.buffer;
          }
        } catch {}

        // Layer 5: Object URL fetch
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const objUrl = URL.createObjectURL(blob);
          try {
            const res = await fetch(objUrl);
            if (res.ok) {
              return await res.arrayBuffer();
            }
          } finally {
            URL.revokeObjectURL(objUrl);
          }
        }
        throw err1;
      }
    }
  }
}

function buildNotReadablePolicyError(fileName: string): Error & { code?: string; isPolicyError?: boolean } {
  return createPolicyError(
    pickActiveLang(
      'Không thể tải lên "{name}" vì trình duyệt không lấy được dữ liệu tệp từ thiết bị (ví dụ tệp đang nằm trong file .zip chưa giải nén, thư mục đám mây OneDrive/Drive chưa tải xuống, hoặc bị ứng dụng khác khóa). Hãy giải nén/lưu tệp ra thư mục thông thường trên máy rồi chọn lại.',
      'Unable to upload "{name}" because the browser could not access the file bytes on disk (e.g., inside an unextracted .zip archive, cloud-only OneDrive/Drive folder, or locked by another app). Extract or save a local copy to a normal folder and try again.',
      '无法上传“{name}”，因为浏览器无法从磁盘读取文件数据（例如文件位于未解压的 .zip 压缩包内、云盘仅在线目录，或被其他程序占用）。请将其解压或保存到本地普通文件夹后重试。'
    ).replace('{name}', fileName),
    'FILE_NOT_READABLE'
  );
}

/**
 * Attempts to read & materialize <= 85MB files into an immutable in-memory File
 * (or probes > 85MB files) WITHOUT blocking upload if the browser only allows
 * native FormData/XHR streaming.
 */
export async function tryMaterializeReadableFileSnapshot(
  rawFile: File
): Promise<{ file: File; readable: boolean }> {
  if (!rawFile || rawFile.size <= 0) {
    return { file: rawFile, readable: true };
  }
  if (verifiedReadableFileCache.has(rawFile)) {
    return { file: rawFile, readable: true };
  }

  const attemptMaterialize = async (): Promise<File> => {
    if (rawFile.size <= MAX_READABLE_SNAPSHOT_BYTES) {
      const buf = await readBlobBytesWithFallback(rawFile);
      const cloned = new File([buf], rawFile.name, {
        type: rawFile.type || 'application/octet-stream',
        lastModified: rawFile.lastModified || Date.now(),
      });
      verifiedReadableFileCache.add(cloned);
      return cloned;
    }
    // Probe a tiny head slice (<= 16KB) in <1ms without copying tens of MB into JS RAM
    const probeLen = Math.min(16384, rawFile.size);
    await readBlobBytesWithFallback(rawFile.slice(0, probeLen));
    verifiedReadableFileCache.add(rawFile);
    return rawFile;
  };

  try {
    return { file: await attemptMaterialize(), readable: true };
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 120));
    try {
      return { file: await attemptMaterialize(), readable: true };
    } catch {
      return { file: rawFile, readable: false };
    }
  }
}

export async function ensureReadableFileSnapshot(rawFile: File): Promise<File> {
  const res = await tryMaterializeReadableFileSnapshot(rawFile);
  return res.file;
}

function putPresignedXhr(
  url: string,
  body: Blob,
  headers?: Record<string, string>,
  onProgress?: (loaded: number, total: number) => void
): Promise<{ etag: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.timeout = 600000;
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        if (v) xhr.setRequestHeader(k, v);
      }
    }
    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          onProgress(ev.loaded, ev.total);
        }
      };
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const etag = (xhr.getResponseHeader('ETag') || xhr.getResponseHeader('etag') || '').trim();
        resolve({ etag });
      } else {
        reject(new Error(`B2_PUT_HTTP_${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('B2_PUT_CORS_OR_NETWORK'));
    xhr.ontimeout = () => reject(new Error('B2_PUT_TIMEOUT'));
    xhr.send(body);
  });
}

export interface UploadOptions {
  userId?: string;
  isTemporary?: boolean;
}

/**
 * Uploads a file through CLSend's Hybrid Storage Engine:
 * 1. Streaming SHA-256 + Instant Telegram Deduplication Check
 * 2. PRIMARY: Telegram 20-Bot Cluster across 4 specialized channels (unlimited storage)
 * 3. SECONDARY: Backblaze B2 Private S3 (with Zero-Trust Dedup, 1GB/user quota & 10GB/day bandwidth cap)
 * 4. TERTIARY FALLBACK: Express server local disk + server-to-B2 relay
 */
export async function uploadFileToServer(
  rawFile: File,
  onProgress?: (percent: number) => void,
  options?: UploadOptions
): Promise<UploadedFileInfo> {
  // Security Inspection: Block dangerous executable extensions, double extensions, and dangerous MIME types
  const securityCheck = inspectFileSecurity(rawFile);
  if (!securityCheck.isSafe) {
    throw createPolicyError(
      securityCheck.error ||
        pickActiveLang('Tệp "{name}" không đáp ứng tiêu chuẩn an toàn của ClSend.', 'File "{name}" does not meet ClSend security standards.', '文件“{name}”不符合 ClSend 安全标准。').replace('{name}', rawFile.name),
      'SECURITY_BLOCKED'
    );
  }

  if (rawFile.size > MAX_FILE_SIZE) {
    throw createPolicyError(
      pickActiveLang('Tệp "{name}" ({size}) vượt quá giới hạn tối đa {limit}.', 'File "{name}" ({size}) exceeds the maximum limit of {limit}.', '文件“{name}”({size}) 超出最大限制 {limit}。')
        .replace('{name}', rawFile.name)
        .replace('{size}', formatFileSize(rawFile.size))
        .replace('{limit}', MAX_FILE_SIZE_LABEL),
      'FILE_TOO_LARGE'
    );
  }

  // Try to materialize an immutable in-memory snapshot; if JS arrayBuffer is restricted, still proceed via direct FormData/XHR
  const { file: readableRawFile, readable: isJsReadable } = await tryMaterializeReadableFileSnapshot(rawFile);

  // Fast client-side image optimization for heavy photos (> 3.5MB)
  const file = await smartOptimizeImage(readableRawFile);
  const userId = getActiveSessionUserId(options?.userId);
  const isTemporary = Boolean(options?.isTemporary);
  const mimeType = file.type || 'application/octet-stream';

  if (onProgress) onProgress(2);

  const reportProgress = (realPct: number) => {
    if (onProgress) onProgress(Math.min(99, Math.max(2, Math.round(realPct))));
  };

  // Compute hardware WebCrypto SHA-256 fast for small/medium files, skipping heavy pre-upload hashing on large files so uploads start at t=0ms
  let sha256 = '';
  const shouldPreHash = isJsReadable && (isTemporary ? file.size <= 4 * 1024 * 1024 : file.size <= 32 * 1024 * 1024);
  if (shouldPreHash) {
    try {
      sha256 = await calculateFullFileSha256(file, (hashPct) => {
        reportProgress(2 + Math.round(hashPct * 0.05));
      });
    } catch (hashErr) {
      if (!isNotReadableDomError(hashErr)) {
        console.warn('[Upload] SHA-256 calculation notice:', hashErr);
      }
    }
  }

  // -------------------------------------------------------------
  // STEP 0: Instant Telegram Deduplication Check (0-second save!)
  // -------------------------------------------------------------
  if (sha256) {
    try {
      const dedupController = new AbortController();
      const dedupTimeout = setTimeout(() => dedupController.abort(), 1600);
      const tgDedupRes = await fetch('/api/storage/check-telegram-dedup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: dedupController.signal,
        body: JSON.stringify({
          userId,
          sha256,
          size: file.size,
          fileName: file.name,
          mimeType,
        }),
      }).finally(() => clearTimeout(dedupTimeout));
      const tgDedupCt = tgDedupRes.headers.get('content-type') || '';
      const tgDedupJson = tgDedupCt.includes('application/json') ? await tgDedupRes.json().catch(() => null) : null;
      if (tgDedupRes.ok && tgDedupJson?.matched && tgDedupJson.file) {
        if (onProgress) onProgress(100);
        return await cacheAndReturn(file, tgDedupJson.file);
      }
    } catch {}
  }

  // -------------------------------------------------------------
  // STEP 1 (PRIMARY): Telegram 20-Bot Cluster Storage
  // -------------------------------------------------------------
  const tgConfig = getTelegramConfig();
  if (tgConfig?.enabled && tgConfig.botToken && tgConfig.chatId) {
    try {
      reportProgress(10);
      const tgRes = await uploadToTelegram(file, undefined, (tgPct) => {
        reportProgress(10 + Math.round(tgPct * 0.87));
      });

      if (sha256) {
        void fetch('/api/storage/register-telegram', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            sha256,
            size: file.size,
            mimeType: tgRes.mimeType || mimeType,
            fileId: tgRes.fileId,
            botToken: tgRes.botToken,
            url: tgRes.downloadUrl,
            viewUrl: tgRes.viewUrl,
            isSharded: tgRes.isSharded,
          }),
          keepalive: true,
        }).catch(() => {});
      }

      const uploadedInfo: UploadedFileInfo = {
        id: tgRes.fileId,
        name: file.name,
        originalName: file.name,
        size: file.size,
        type: tgRes.mimeType || mimeType,
        url: tgRes.downloadUrl,
        viewUrl: tgRes.viewUrl,
        storageType: 'telegram',
        telegramFileId: tgRes.fileId,
        telegramBotToken: tgRes.botToken,
        sha256: sha256 || undefined,
      };
      if (onProgress) onProgress(100);
      return await cacheAndReturn(file, uploadedInfo);
    } catch (tgErr: any) {
      console.warn('[Upload] Telegram primary failed, falling back to Backblaze B2 secondary storage:', tgErr?.message || tgErr);
    }
  }

  // -------------------------------------------------------------
  // STEP 2 (SECONDARY): Backblaze B2 Private S3 Storage Engine
  // (Quota + Daily Bandwidth + Zero-Trust Dedup + Presigned S3 URLs)
  // -------------------------------------------------------------
  let preflightSessionId = '';
  if (sha256) {
    const preflightRes = await fetch('/api/storage/preflight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        fileName: file.name,
        size: file.size,
        mimeType,
        sha256,
        isTemporary,
      }),
    });

    const preflightCt = preflightRes.headers.get('content-type') || '';
    if (preflightCt.includes('application/json')) {
      const preflightJson = await preflightRes.json();

      if (!preflightRes.ok || !preflightJson.success) {
        if (
          preflightRes.status === 413 ||
          preflightRes.status === 429 ||
          preflightRes.status === 403 ||
          preflightJson.code === 'QUOTA_EXCEEDED' ||
          preflightJson.code === 'DAILY_BANDWIDTH_EXCEEDED'
        ) {
          throw createPolicyError(
            preflightJson.error || pickActiveLang('Vượt quá giới hạn dung lượng hoặc băng thông.', 'Storage quota or bandwidth limit exceeded.', '超出存储配额或带宽限制。'),
            preflightJson.code
          );
        }
      } else {
        preflightSessionId = String(preflightJson.sessionId || '');

        // A. Zero-Trust Proof-of-Ownership Deduplication (0-second instant save!)
        if (preflightJson.status === 'challenge_required') {
          reportProgress(55);
          const proofHash = await calculateByteRangeSha256(file, preflightJson.offset, preflightJson.length);
          const verifyRes = await fetch('/api/storage/verify-dedup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              challengeId: preflightJson.challengeId,
              proofHash,
            }),
          });
          const verifyJson = await verifyRes.json().catch(() => ({}));
          if (verifyRes.status === 413 || verifyRes.status === 429) {
            throw createPolicyError(verifyJson.error || 'Vượt quá giới hạn dung lượng.', verifyJson.code);
          }
          if (verifyRes.ok && verifyJson.success && verifyJson.file) {
            if (onProgress) onProgress(100);
            return await cacheAndReturn(file, verifyJson.file);
          }
          if (verifyRes.status === 403) {
            throw createPolicyError(verifyJson.error || 'Xác minh quyền sở hữu tệp thất bại.', 'DEDUP_PROOF_FAILED');
          }
        }

        // B. Direct Presigned Single PUT to Backblaze B2 Private Bucket
        if (preflightJson.status === 'presigned_single' && preflightJson.putUrl) {
          try {
            await putPresignedXhr(
              preflightJson.putUrl,
              file,
              preflightJson.headers,
              (loaded, total) => {
                reportProgress(10 + Math.round((loaded / Math.max(1, total)) * 84));
              }
            );
            const completeRes = await fetch('/api/storage/complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: preflightJson.sessionId }),
            });
            const completeJson = await completeRes.json().catch(() => ({}));
            if (completeRes.status === 413) {
              throw createPolicyError(completeJson.error || 'Vượt quá giới hạn dung lượng.', completeJson.code);
            }
            if (completeRes.ok && completeJson.success && completeJson.file) {
              if (onProgress) onProgress(100);
              return await cacheAndReturn(file, completeJson.file);
            }
            throw new Error(completeJson.error || 'COMPLETE_FAILED');
          } catch (b2SingleErr: any) {
            if (b2SingleErr?.isPolicyError) throw b2SingleErr;
            console.warn('[Upload] Direct B2 single PUT notice, falling back to Express server relay:', b2SingleErr?.message || b2SingleErr);
            await fetch('/api/storage/abort', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: preflightJson.sessionId }),
            }).catch(() => {});
            preflightSessionId = '';
          }
        }

        // C. Direct Presigned Multipart Upload to Backblaze B2 (>= 20 MB)
        if (preflightJson.status === 'presigned_multipart' && preflightJson.partSize && preflightJson.totalParts) {
          const partSize = Number(preflightJson.partSize);
          const totalParts = Number(preflightJson.totalParts);
          const partUrlMap = new Map<number, string>();
          for (const item of preflightJson.partUrls || []) {
            partUrlMap.set(Number(item.partNumber), String(item.url));
          }
          const partLoadedBytes = new Array<number>(totalParts).fill(0);
          const completedParts: Array<{ PartNumber: number; ETag: string }> = [];
          const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
          const devUpConcurrency = getDevTransferTweaks().uploadConcurrency;
          const concurrency = devUpConcurrency > 0 ? Math.min(devUpConcurrency, totalParts) : (isMobile ? 2 : Math.min(4, totalParts));
          let nextPartNum = 1;
          let abortReason: any = null;

          const getPartUrl = async (partNumber: number): Promise<string> => {
            const cached = partUrlMap.get(partNumber);
            if (cached) return cached;
            const moreRes = await fetch('/api/storage/multipart-urls', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sessionId: preflightJson.sessionId,
                startPart: partNumber,
                count: 40,
              }),
            });
            const moreJson = await moreRes.json();
            if (!moreRes.ok || !moreJson.success || !Array.isArray(moreJson.partUrls)) {
              throw new Error(moreJson?.error || 'MULTIPART_URL_SIGN_FAILED');
            }
            for (const p of moreJson.partUrls) {
              partUrlMap.set(Number(p.partNumber), String(p.url));
            }
            const resolved = partUrlMap.get(partNumber);
            if (!resolved) throw new Error('MISSING_PART_URL');
            return resolved;
          };

          const mpWorker = async () => {
            while (!abortReason) {
              const partNumber = nextPartNum++;
              if (partNumber > totalParts) break;
              const start = (partNumber - 1) * partSize;
              const end = Math.min(file.size, start + partSize);
              const blobPart = file.slice(start, end);
              const partUrl = await getPartUrl(partNumber);

              const { etag } = await putPresignedXhr(partUrl, blobPart, undefined, (loaded) => {
                partLoadedBytes[partNumber - 1] = Math.min(blobPart.size, loaded);
                const sumLoaded = partLoadedBytes.reduce((s, n) => s + n, 0);
                reportProgress(10 + Math.round((sumLoaded / Math.max(1, file.size)) * 84));
              });
              if (!etag) {
                throw new Error('MISSING_ETAG_CORS');
              }
              partLoadedBytes[partNumber - 1] = blobPart.size;
              completedParts.push({ PartNumber: partNumber, ETag: etag });
            }
          };

          try {
            await Promise.all(
              Array.from({ length: concurrency }, () =>
                mpWorker().catch((e) => {
                  if (!abortReason) abortReason = e;
                  throw e;
                })
              )
            );

            const completeRes = await fetch('/api/storage/complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                sessionId: preflightJson.sessionId,
                parts: completedParts,
              }),
            });
            const completeJson = await completeRes.json().catch(() => ({}));
            if (completeRes.status === 413) {
              throw createPolicyError(completeJson.error || 'Vượt quá giới hạn dung lượng.', completeJson.code);
            }
            if (completeRes.ok && completeJson.success && completeJson.file) {
              if (onProgress) onProgress(100);
              return await cacheAndReturn(file, completeJson.file);
            }
            throw new Error(completeJson.error || 'MULTIPART_COMPLETE_FAILED');
          } catch (b2MpErr: any) {
            if (b2MpErr?.isPolicyError) throw b2MpErr;
            console.warn('[Upload] Direct B2 multipart notice, falling back to Express server chunk relay:', b2MpErr?.message || b2MpErr);
            await fetch('/api/storage/abort', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: preflightJson.sessionId }),
            }).catch(() => {});
            preflightSessionId = '';
          }
        }
      }
    }
  }

  // -------------------------------------------------------------
  // STEP 2: Express Server Local Upload + Server-to-B2 Relay Commit
  // Handles small files directly or large files via proxy-safe parallel chunks
  // -------------------------------------------------------------
  let localRes: UploadedFileInfo | null = null;

  if (file.size <= 3.5 * 1024 * 1024) {
    try {
      localRes = await uploadViaMultipart(file, (pct) => reportProgress(10 + Math.round(pct * 0.78)));
    } catch (err: any) {
      console.warn(`Fast XHR upload notice for "${file.name}", trying fetch fallback:`, err?.message || err);
      try {
        localRes = await uploadViaFetch(file, (pct) => reportProgress(10 + Math.round(pct * 0.78)));
      } catch (fetchErr: any) {
        console.warn(`Fetch upload notice for "${file.name}":`, fetchErr?.message || fetchErr);
      }
    }
  }

  if (!localRes) {
    const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const primaryChunkSize = file.size > 32 * 1024 * 1024 ? 10 * 1024 * 1024 : file.size > 10 * 1024 * 1024 ? 6 * 1024 * 1024 : 3 * 1024 * 1024;
    const devUpConcurrency = getDevTransferTweaks().uploadConcurrency;
    const primaryConcurrency = devUpConcurrency > 0 ? devUpConcurrency : (file.size >= 24 * 1024 * 1024 && !isMobile ? 6 : 4);
    try {
      localRes = await uploadViaChunks(file, (pct) => reportProgress(10 + Math.round(pct * 0.78)), {
        chunkSize: primaryChunkSize,
        concurrency: primaryConcurrency,
      });
    } catch (chunkErr: any) {
      console.warn(`Chunked upload attempt 1 notice for "${file.name}":`, chunkErr?.message || chunkErr);
      if (chunkErr?.message !== 'HTML_RESPONSE' && chunkErr?.message !== 'ENDPOINT_NOT_FOUND') {
        const retryChunkSize = file.size > 20 * 1024 * 1024 ? 4 * 1024 * 1024 : 1 * 1024 * 1024;
        try {
          localRes = await uploadViaChunks(file, (pct) => reportProgress(10 + Math.round(pct * 0.78)), {
            chunkSize: retryChunkSize,
            concurrency: 2,
          });
        } catch (retryErr: any) {
          console.warn(`Chunked upload retry notice for "${file.name}":`, retryErr?.message || retryErr);
        }
      }
    }
  }

  if (!localRes && file.size <= 25 * 1024 * 1024) {
    try {
      localRes = await uploadViaBase64(file, (pct) => reportProgress(10 + Math.round(pct * 0.78)));
    } catch (b64Err: any) {
      console.warn(`Base64 fallback notice for "${file.name}":`, b64Err?.message || b64Err);
    }
  }

  if (localRes) {
    const localId = localRes.id || localRes.url.split('/').pop()?.split('?')[0] || '';
    if (localId) {
      try {
        reportProgress(92);
        const commitRes = await fetch('/api/storage/commit-local', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            localId,
            userId,
            fileName: file.name,
            mimeType,
            sha256,
            isTemporary,
            sessionId: preflightSessionId,
          }),
        });
        const commitJson = await commitRes.json().catch(() => ({}));
        if (commitRes.status === 413 || commitRes.status === 429 || commitRes.status === 403) {
          throw createPolicyError(commitJson.error || 'Vượt quá giới hạn dung lượng lưu trữ.', commitJson.code);
        }
        if (commitRes.ok && commitJson.success && commitJson.file) {
          const committed: UploadedFileInfo = {
            ...commitJson.file,
            thumbnail: localRes.thumbnail || commitJson.file.thumbnail,
            isHeic: localRes.isHeic,
          };
          if (onProgress) onProgress(100);
          return await cacheAndReturn(file, committed);
        }
      } catch (commitErr: any) {
        if (commitErr?.isPolicyError) throw commitErr;
        console.warn('[Upload] Storage commit-local notice:', commitErr?.message || commitErr);
      }
    }
    if (onProgress) onProgress(100);
    const shouldPrefixOrigin =
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      !/^(localhost|127\.0\.0\.1|tauri\.localhost)$/i.test(window.location.hostname || '');
    const qualifiedUrl =
      shouldPrefixOrigin && localRes.url?.startsWith('/')
        ? `${window.location.origin}${localRes.url}`
        : localRes.url;
    const qualifiedViewUrl =
      shouldPrefixOrigin && localRes.viewUrl?.startsWith('/')
        ? `${window.location.origin}${localRes.viewUrl}`
        : localRes.viewUrl;
    return await cacheAndReturn(file, {
      ...localRes,
      url: qualifiedUrl,
      viewUrl: qualifiedViewUrl,
      storageType: 'local_disk',
      sha256: sha256 || undefined,
    });
  }

  if (!isJsReadable) {
    throw buildNotReadablePolicyError(file.name);
  }

  throw new Error(
    pickActiveLang(
      'Không thể kết nối đến máy chủ lưu trữ cho tệp "{name}". Vui lòng thử lại.',
      'Unable to connect to storage server for "{name}". Please try again.',
      '无法连接“{name}”的存储服务器，请重试。'
    ).replace('{name}', file.name)
  );
}
