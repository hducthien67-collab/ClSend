/**
 * Utility functions for local and Firestore-backed authentication
 */

export interface CustomAuthAccount {
  uid: string;
  email: string;
  linkedEmail?: string;
  phone?: string;
  linkedPhone?: string;
  linkedUids?: string[];
  googleUid?: string;
  username?: string;
  dob?: string;
  gender?: 'Nam' | 'Nữ' | 'Không Muốn Trả Lời' | string;
  passwordHash: string;
  salt: string;
  displayName: string;
  deviceName?: string;
  deviceType?: string;
  avatarColor?: string;
  createdAt: string;
}

export function normalizePhoneNumber(phone?: string | null): string {
  if (!phone) return '';
  let cleaned = phone.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  // Normalize 00 international prefix -> +
  if (/^00[1-9]\d{6,14}$/.test(cleaned)) {
    cleaned = '+' + cleaned.slice(2);
  }
  // Normalize common Vietnamese formats: 0xxxxxxxxx / 84xxxxxxxxx / +840xxxxxxxxx -> +84xxxxxxxxx
  if (/^\+840\d{8,10}$/.test(cleaned)) {
    cleaned = '+84' + cleaned.slice(4);
  } else if (/^0\d{8,10}$/.test(cleaned)) {
    cleaned = '+84' + cleaned.slice(1);
  } else if (/^84\d{8,10}$/.test(cleaned)) {
    cleaned = '+' + cleaned;
  } else if (/^\+0\d+$/.test(cleaned)) {
    cleaned = '+' + cleaned.slice(2);
  }
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) return '';
  return cleaned.startsWith('+') ? `+${digitsOnly}` : digitsOnly;
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${salt}:${password}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function getAccountKey(identifier: string): Promise<string> {
  const normalized = identifier.trim().toLowerCase();
  const enc = new TextEncoder();
  const data = enc.encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return 'acc_' + hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').substring(0, 48);
}

export const getEmailKey = getAccountKey;

export function generateSalt(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

export function generateUid(): string {
  return 'u_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
}

/**
 * Detects Facebook's deprecated unauthenticated Graph picture URL (which renders a grey silhouette)
 * as well as known static Facebook silhouette placeholder assets.
 */
export function isBrokenFacebookAvatarUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^https?:\/\/graph\.facebook\.com\/.*\/picture/i.test(trimmed) && !/[?&]access_token=/i.test(trimmed)) {
    return true;
  }
  if (/static\.xx\.fbcdn\.net\/rsrc\.php/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function sanitizeSocialAvatarUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed || isBrokenFacebookAvatarUrl(trimmed)) return undefined;
  return trimmed;
}

/**
 * Converts an external social avatar URL into a compact permanent JPEG data URL (<= 192px)
 * so expiring CDN signatures (such as Facebook platform-lookaside URLs) or strict CORS never break avatars.
 */
export async function convertAvatarUrlToDataUrl(imageUrl: string): Promise<string | null> {
  if (!imageUrl || isBrokenFacebookAvatarUrl(imageUrl)) return null;
  if (imageUrl.startsWith('data:image/')) return imageUrl;

  const tryFetchBlob = async (target: string): Promise<Blob | null> => {
    try {
      const resp = await fetch(target);
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!blob || !blob.type.startsWith('image/') || blob.size === 0) return null;
      return blob;
    } catch {
      return null;
    }
  };

  let blob = await tryFetchBlob(imageUrl);
  if (!blob && typeof window !== 'undefined' && /^https?:\/\//i.test(imageUrl)) {
    const proxyUrl = `${window.location.origin}/api/proxy-download?url=${encodeURIComponent(imageUrl)}&name=avatar.jpg`;
    blob = await tryFetchBlob(proxyUrl);
  }
  if (!blob) return null;

  return new Promise((resolve) => {
    try {
      const objectUrl = URL.createObjectURL(blob!);
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 192;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.max(1, Math.round((height * maxDim) / width));
              width = maxDim;
            } else {
              width = Math.max(1, Math.round((width * maxDim) / height));
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            URL.revokeObjectURL(objectUrl);
            resolve(dataUrl.startsWith('data:image/') ? dataUrl : null);
            return;
          }
        } catch {}
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      img.src = objectUrl;
    } catch {
      resolve(null);
    }
  });
}
