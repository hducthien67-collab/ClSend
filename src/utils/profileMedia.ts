import { uploadFileToServer } from './fileUpload';
import { pickActiveLang } from '../context/LanguageContext';

export type ProfileMediaTarget = 'avatar' | 'banner';

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i;

export function isSupportedProfileImageFile(file?: File | null): boolean {
  if (!file) return false;
  if (file.type && file.type.startsWith('image/')) return true;
  return IMAGE_EXT_REGEX.test(file.name || '');
}

export function isAnimatedGifFile(file?: File | null): boolean {
  if (!file) return false;
  return file.type === 'image/gif' || /\.gif$/i.test(file.name || '');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(typeof e.target?.result === 'string' ? e.target.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

function compressStaticImageToDataUrl(
  rawData: string,
  maxDim: number,
  quality: number,
  preserveAlpha: boolean
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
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
        if (!ctx) {
          resolve(rawData);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        if (preserveAlpha) {
          const webpUrl = canvas.toDataURL('image/webp', quality);
          if (webpUrl.startsWith('data:image/webp')) {
            resolve(webpUrl);
            return;
          }
          resolve(canvas.toDataURL('image/png'));
          return;
        }

        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(rawData);
      }
    };
    img.onerror = () => resolve(rawData);
    img.src = rawData;
  });
}

/**
 * Processes an uploaded or dropped profile Avatar / Banner image.
 * - Preserves animated GIF frames (inline Data URL if <= 350KB for instant Firestore sync,
 *   or uploads via server/cloud storage for larger GIFs up to 15MB).
 * - Optimizes static photos (PNG, JPG, WebP, SVG, AVIF, BMP) while preserving alpha on PNG/WebP/SVG.
 */
export async function processProfileImageFile(
  file: File,
  target: ProfileMediaTarget
): Promise<string> {
  if (!isSupportedProfileImageFile(file)) {
    throw new Error(
      pickActiveLang(
        'Vui lòng chọn tệp hình ảnh hoặc GIF hợp lệ (PNG, JPG, WebP, GIF, SVG...)',
        'Please select a valid image or GIF file (PNG, JPG, WebP, GIF, SVG...)',
        '请选择有效的图片或 GIF 文件（PNG、JPG、WebP、GIF、SVG 等）'
      )
    );
  }

  const maxGifSizeBytes = 15 * 1024 * 1024; // 15 MB cap for animated GIFs
  const maxStaticReadBytes = 25 * 1024 * 1024;

  if (isAnimatedGifFile(file)) {
    if (file.size > maxGifSizeBytes) {
      throw new Error(
        pickActiveLang(
          'Ảnh GIF quá lớn (tối đa 15 MB). Vui lòng chọn GIF nhẹ hơn.',
          'GIF file is too large (max 15 MB). Please choose a smaller GIF.',
          'GIF 图片过大（最大 15 MB），请选择更小的 GIF。'
        )
      );
    }

    // Keep compact GIFs inline as Data URL so they sync immediately inside Firestore user docs (< 1MB total)
    if (file.size <= 350 * 1024) {
      const gifDataUrl = await readFileAsDataUrl(file);
      if (gifDataUrl.startsWith('data:image/')) {
        return gifDataUrl;
      }
    }

    // Larger animated GIFs: upload cleanly to preserve full animation without exceeding Firestore 1MB doc limit
    const uploaded = await uploadFileToServer(file);
    const resolvedUrl = uploaded.viewUrl || uploaded.url;
    if (!resolvedUrl) {
      throw new Error(
        pickActiveLang(
          'Không thể tải ảnh GIF lên máy chủ. Vui lòng thử lại.',
          'Could not upload GIF to server. Please try again.',
          '无法上传 GIF 到服务器，请重试。'
        )
      );
    }
    return resolvedUrl;
  }

  if (file.size > maxStaticReadBytes) {
    throw new Error(
      pickActiveLang(
        'Ảnh tĩnh quá lớn (tối đa 25 MB).',
        'Image file is too large (max 25 MB).',
        '图片文件过大（最大 25 MB）。'
      )
    );
  }

  const rawData = await readFileAsDataUrl(file);
  if (!rawData) {
    throw new Error(
      pickActiveLang(
        'Không thể đọc dữ liệu ảnh. Vui lòng thử lại.',
        'Unable to read image file. Please try again.',
        '无法读取图片文件，请重试。'
      )
    );
  }

  // Keep lightweight SVGs inline directly
  if ((file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) && rawData.length <= 180_000) {
    return rawData;
  }

  const maxDim = target === 'avatar' ? 256 : 960;
  const quality = target === 'avatar' ? 0.86 : 0.84;
  const preserveAlpha =
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    file.type === 'image/svg+xml' ||
    /\.(png|webp|svg|avif)$/i.test(file.name);

  return compressStaticImageToDataUrl(rawData, maxDim, quality, preserveAlpha);
}
