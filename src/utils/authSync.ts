import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  collection,
  query,
  where,
  limit,
  serverTimestamp,
} from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import { AppUser, UserDevice, AppSettings } from '../types';
import { getClientDeviceId } from '../context/AuthContext';
import { pickActiveLang } from '../context/LanguageContext';

export interface AuthSyncPayload {
  userSession: AppUser;
  profileData: UserDevice;
  settings?: Partial<AppSettings>;
  authorizedDeviceName?: string;
  authorizedAt?: string;
}

export interface AuthSyncSessionDoc {
  sessionId: string;
  code: string;
  status: 'waiting' | 'authenticated' | 'expired' | 'cancelled';
  rotateNonce?: string;
  rotateReason?: string | null;
  createdAt?: any;
  createdAtMs: number;
  expiresAt: number;
  desktopDeviceId?: string;
  desktopDeviceName?: string;
  payload?: AuthSyncPayload;
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALPHANUMERIC = LETTERS + DIGITS;

const getCryptoRandomIndex = (max: number): number => {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
};

export const generateRandomToken = (length = 8): string => {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHANUMERIC[getCryptoRandomIndex(ALPHANUMERIC.length)];
  }
  return out;
};

/**
 * Generates a shuffled mixed uppercase letters + digits code (e.g. "7K9M2P").
 * Guarantees both letters and numbers mixed in random order.
 */
export const generateSyncCode = (length = 6): string => {
  const chars: string[] = [
    LETTERS[getCryptoRandomIndex(LETTERS.length)],
    LETTERS[getCryptoRandomIndex(LETTERS.length)],
    DIGITS[getCryptoRandomIndex(DIGITS.length)],
    DIGITS[getCryptoRandomIndex(DIGITS.length)],
  ];
  while (chars.length < length) {
    chars.push(ALPHANUMERIC[getCryptoRandomIndex(ALPHANUMERIC.length)]);
  }
  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getCryptoRandomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
};

/**
 * Formats an alphanumeric code for clean display, e.g. "7K9 M2P"
 */
export const formatSyncCode = (code: string): string => {
  const clean = normalizeQuickCode(code);
  if (clean.length === 6) {
    return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  }
  return clean;
};

export const normalizeQuickCode = (raw: string): string =>
  (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').trim();

export interface ParsedQuickLoginTarget {
  code: string;
  sessionId?: string;
}

/**
 * Extracts sessionId and/or alphanumeric code from a scanned QR URL or raw typed code.
 */
export const parseQuickLoginTarget = (rawText: string): ParsedQuickLoginTarget => {
  if (!rawText) return { code: '' };
  const trimmed = rawText.trim();
  try {
    if (/^https?:\/\//i.test(trimmed) || trimmed.includes('syncCode=') || trimmed.includes('sync=')) {
      const urlObj = new URL(trimmed.startsWith('http') ? trimmed : `https://clsend.local/${trimmed.replace(/^\/+/, '')}`);
      const paramCode = urlObj.searchParams.get('syncCode') || urlObj.searchParams.get('sync') || '';
      const paramSessionId = urlObj.searchParams.get('sessionId') || undefined;
      const clean = normalizeQuickCode(paramCode);
      if (clean.length >= 6 && clean.length <= 8) {
        return { code: clean, sessionId: paramSessionId };
      }
    }
  } catch {
    // fallback
  }

  const queryMatch = trimmed.match(/(?:syncCode|sync)=([A-Za-z0-9]{6,8})/i);
  const sessMatch = trimmed.match(/sessionId=([A-Za-z0-9_\-]+)/i);
  if (queryMatch?.[1]) {
    return {
      code: normalizeQuickCode(queryMatch[1]),
      sessionId: sessMatch?.[1],
    };
  }

  const clean = normalizeQuickCode(trimmed);
  if (clean.length >= 6 && clean.length <= 8) {
    return { code: clean };
  }
  return { code: '' };
};

export const parseQuickLoginInput = (rawText: string): string =>
  parseQuickLoginTarget(rawText).code;

const buildQuickQrDataUrl = async (sessionId: string, code: string) => {
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://clsend.app';
  const directSyncUrl = `${baseUrl}/?page=quick-approve&sessionId=${encodeURIComponent(sessionId)}&syncCode=${encodeURIComponent(code)}`;
  const QRCode = (await import('qrcode')).default;
  const qrDataUrl = await QRCode.toDataURL(directSyncUrl, {
    width: 300,
    margin: 2,
    color: {
      dark: '#022c22',
      light: '#f0fdf4',
    },
    errorCorrectionLevel: 'M',
  });
  return { directSyncUrl, qrDataUrl };
};

/**
 * Builds a sanitized session payload without ever copying passwords, salts, or private tokens.
 */
export const buildSanitizedAuthPayload = (
  userSession: AppUser,
  profileData: UserDevice,
  settings?: AppSettings
): AuthSyncPayload => ({
  userSession: {
    uid: userSession.uid,
    email: userSession.email || null,
    displayName: userSession.displayName || profileData.displayName || null,
    photoURL: userSession.photoURL || profileData.customAvatarUrl || null,
    authProvider: profileData.authProvider || userSession.authProvider || 'sync',
    linkedEmail: userSession.linkedEmail || profileData.linkedEmail || null,
    phone: userSession.phone || profileData.phone || profileData.linkedPhone || null,
    linkedPhone: userSession.linkedPhone || profileData.linkedPhone || null,
    linkedUids: userSession.linkedUids || profileData.linkedUids,
    googleUid: userSession.googleUid || profileData.googleUid,
    facebookUid: userSession.facebookUid || profileData.facebookUid,
    githubUid: userSession.githubUid || profileData.githubUid,
  },
  profileData: {
    uid: profileData.uid,
    email: profileData.email || userSession.email || '',
    username: profileData.username,
    displayName: profileData.displayName || userSession.displayName || 'ClSend User',
    deviceName: profileData.deviceName || settings?.deviceName || 'ClSend Device',
    deviceType: profileData.deviceType || settings?.deviceType || 'desktop',
    avatarColor: profileData.avatarColor || settings?.avatarColor || '#10B981',
    customAvatarUrl: profileData.customAvatarUrl,
    bannerUrl: profileData.bannerUrl,
    customBio: profileData.customBio,
    customBadgeText: profileData.customBadgeText,
    equippedBadgeId: profileData.equippedBadgeId ?? null,
    authProvider: profileData.authProvider || userSession.authProvider || 'sync',
    linkedEmail: profileData.linkedEmail,
    phone: profileData.phone,
    linkedPhone: profileData.linkedPhone,
    isEmailVerified: profileData.isEmailVerified,
    isPhoneVerified: profileData.isPhoneVerified,
    linkedUids: profileData.linkedUids,
    googleUid: profileData.googleUid,
    facebookUid: profileData.facebookUid,
    githubUid: profileData.githubUid,
    createdAt: profileData.createdAt || new Date().toISOString(),
  },
  settings: settings
    ? {
        deviceName: settings.deviceName,
        avatarColor: settings.avatarColor,
        customAvatarUrl: settings.customAvatarUrl,
        soundEnabled: settings.soundEnabled,
        autoAccept: settings.autoAccept,
        equippedBadgeId: settings.equippedBadgeId ?? null,
        customBadgeText: settings.customBadgeText,
        customBio: settings.customBio,
      }
    : undefined,
  authorizedDeviceName: settings?.deviceName || pickActiveLang('Thiết bị đã đăng nhập', 'Signed-in Device', '已登录设备'),
  authorizedAt: new Date().toISOString(),
});

export interface QuickCodeRotatedEvent {
  code: string;
  qrDataUrl: string;
  directSyncUrl: string;
  expiresAt: number;
  reason?: string | null;
}

/**
 * Creates a Quick Sign-In session on an unauthenticated device (Mobile or Desktop).
 * Supports real-time approval AND automatic code+QR rotation whenever an invalid attempt occurs.
 */
export const createDesktopSyncSession = async (
  deviceName: string,
  onAuthenticated: (payload: AuthSyncPayload) => void,
  onError?: (err: any) => void,
  onCodeRotated?: (update: QuickCodeRotatedEvent) => void
): Promise<{
  sessionId: string;
  code: string;
  qrDataUrl: string;
  directSyncUrl: string;
  expiresAt: number;
  rotateCode: () => Promise<QuickCodeRotatedEvent>;
  cancel: () => void;
}> => {
  const sessionId = `qs_${Date.now()}_${generateRandomToken(6)}`;
  let currentCode = generateSyncCode(6);
  let currentNonce = generateRandomToken(8);
  const deviceId = getClientDeviceId();
  const expiresAt = Date.now() + 5 * 60 * 1000;

  const { directSyncUrl, qrDataUrl } = await buildQuickQrDataUrl(sessionId, currentCode);

  const syncDocRef = doc(db, 'auth_sync', sessionId);
  await setDoc(syncDocRef, {
    sessionId,
    code: currentCode,
    status: 'waiting',
    rotateNonce: currentNonce,
    rotateReason: null,
    createdAt: serverTimestamp(),
    createdAtMs: Date.now(),
    expiresAt,
    desktopDeviceId: deviceId,
    desktopDeviceName: deviceName || pickActiveLang('Trình duyệt ClSend', 'ClSend Browser', 'ClSend 浏览器'),
  });

  let isCompleted = false;

  const unsubscribe = onSnapshot(
    syncDocRef,
    async (snapshot) => {
      if (!snapshot.exists() || isCompleted) return;
      const data = snapshot.data() as AuthSyncSessionDoc;

      if (data.status === 'authenticated' && data.payload) {
        isCompleted = true;
        deleteDoc(syncDocRef).catch(() => {});
        onAuthenticated(data.payload);
        return;
      }

      if (
        data.status === 'waiting' &&
        data.rotateNonce &&
        data.rotateNonce !== currentNonce &&
        data.code
      ) {
        currentNonce = data.rotateNonce;
        currentCode = normalizeQuickCode(data.code);
        try {
          const rebuilt = await buildQuickQrDataUrl(sessionId, currentCode);
          onCodeRotated?.({
            code: currentCode,
            qrDataUrl: rebuilt.qrDataUrl,
            directSyncUrl: rebuilt.directSyncUrl,
            expiresAt: data.expiresAt,
            reason: data.rotateReason || 'wrong_attempt',
          });
        } catch (err) {
          console.warn('Could not rebuild rotated QR:', err);
        }
      }
    },
    (err) => {
      console.warn('Auth sync snapshot listener notice:', err);
      onError?.(err);
    }
  );

  const rotateCode = async (): Promise<QuickCodeRotatedEvent> => {
    const nextCode = generateSyncCode(6);
    const nextNonce = generateRandomToken(8);
    const nextExpiresAt = Date.now() + 5 * 60 * 1000;
    currentCode = nextCode;
    currentNonce = nextNonce;
    const rebuilt = await buildQuickQrDataUrl(sessionId, nextCode);
    await setDoc(
      syncDocRef,
      {
        code: nextCode,
        status: 'waiting',
        rotateNonce: nextNonce,
        rotateReason: 'manual',
        expiresAt: nextExpiresAt,
      },
      { merge: true }
    );
    return {
      code: nextCode,
      qrDataUrl: rebuilt.qrDataUrl,
      directSyncUrl: rebuilt.directSyncUrl,
      expiresAt: nextExpiresAt,
      reason: 'manual',
    };
  };

  const cancel = () => {
    isCompleted = true;
    unsubscribe();
    deleteDoc(syncDocRef).catch(() => {});
  };

  return {
    sessionId,
    code: currentCode,
    qrDataUrl,
    directSyncUrl,
    expiresAt,
    rotateCode,
    cancel,
  };
};

/**
 * Finds an active waiting AuthSync session either by sessionId (from QR) or by mixed alphanumeric code.
 */
export const verifySyncCode = async (
  rawCode: string,
  sessionIdHint?: string
): Promise<{
  valid: boolean;
  message?: string;
  sessionId?: string;
  data?: AuthSyncSessionDoc;
}> => {
  const cleanCode = normalizeQuickCode(rawCode);
  if (cleanCode.length < 6 || cleanCode.length > 8) {
    return {
      valid: false,
      message: pickActiveLang(
        'Mã không hợp lệ. Vui lòng kiểm tra lại mã trên thiết bị mới.',
        'Invalid code. Please check the code on the new device.',
        '代码无效，请检查新设备上显示的代码。'
      ),
    };
  }

  // Direct lookup when QR supplied sessionId
  if (sessionIdHint) {
    const byIdSnap = await getDoc(doc(db, 'auth_sync', sessionIdHint));
    if (byIdSnap.exists()) {
      const data = byIdSnap.data() as AuthSyncSessionDoc;
      if (data.status === 'waiting' && normalizeQuickCode(data.code) === cleanCode) {
        if (Date.now() > data.expiresAt) {
          deleteDoc(byIdSnap.ref).catch(() => {});
          return {
            valid: false,
            message: pickActiveLang(
              'Mã đã hết hạn. Thiết bị mới cần tạo mã mới.',
              'This code has expired. Refresh on the new device.',
              '此代码已过期，请在新设备上刷新。'
            ),
          };
        }
        return { valid: true, sessionId: byIdSnap.id, data };
      }
    }
  }

  // Legacy doc-id == code fallback + sessionId collection query
  const q = query(
    collection(db, 'auth_sync'),
    where('code', '==', cleanCode),
    where('status', '==', 'waiting'),
    limit(5)
  );
  const querySnap = await getDocs(q);
  for (const docSnap of querySnap.docs) {
    const data = docSnap.data() as AuthSyncSessionDoc;
    if (Date.now() > data.expiresAt) {
      deleteDoc(docSnap.ref).catch(() => {});
      continue;
    }
    return { valid: true, sessionId: docSnap.id, data };
  }

  // Direct legacy ID check
  const directSnap = await getDoc(doc(db, 'auth_sync', cleanCode));
  if (directSnap.exists()) {
    const data = directSnap.data() as AuthSyncSessionDoc;
    if (data.status === 'waiting' && Date.now() <= data.expiresAt) {
      return { valid: true, sessionId: directSnap.id, data };
    }
  }

  return {
    valid: false,
    message: pickActiveLang(
      'Mã không đúng hoặc đã hết hạn.',
      'Incorrect or expired code.',
      '代码不正确或已过期。'
    ),
  };
};

/**
 * Rotates active waiting quick-login code(s) when a wrong code is submitted,
 * preventing brute-force guessing on the new device.
 */
export const triggerQuickCodeRotationOnFailure = async (sessionIdHint?: string): Promise<number> => {
  const now = Date.now();
  let rotatedCount = 0;

  try {
    if (sessionIdHint) {
      const targetRef = doc(db, 'auth_sync', sessionIdHint);
      const snap = await getDoc(targetRef);
      if (snap.exists()) {
        const data = snap.data() as AuthSyncSessionDoc;
        if (data.status === 'waiting' && now <= data.expiresAt) {
          await updateDoc(targetRef, {
            code: generateSyncCode(6),
            rotateNonce: generateRandomToken(8),
            rotateReason: 'wrong_attempt',
            expiresAt: now + 5 * 60 * 1000,
          });
          rotatedCount++;
          return rotatedCount;
        }
      }
    }

    const recentWaitingQuery = query(
      collection(db, 'auth_sync'),
      where('status', '==', 'waiting'),
      limit(10)
    );
    const waitingSnap = await getDocs(recentWaitingQuery);
    const updates: Promise<void>[] = [];

    for (const d of waitingSnap.docs) {
      const data = d.data() as AuthSyncSessionDoc;
      if (now > data.expiresAt) {
        deleteDoc(d.ref).catch(() => {});
        continue;
      }
      if (data.sessionId && now - (data.createdAtMs || 0) <= 6 * 60 * 1000) {
        updates.push(
          updateDoc(d.ref, {
            code: generateSyncCode(6),
            rotateNonce: generateRandomToken(8),
            rotateReason: 'wrong_attempt',
            expiresAt: now + 5 * 60 * 1000,
          }).then(() => {
            rotatedCount++;
          })
        );
      }
    }

    await Promise.all(updates);
  } catch (err) {
    console.warn('Quick code rotation on failure notice:', err);
  }

  return rotatedCount;
};

/**
 * Authorizes a requesting device using the logged-in device's credentials.
 * If the entered code is invalid, rotates waiting code(s) immediately to prevent guessing.
 */
export const authorizeSyncCode = async (
  rawCode: string,
  userSession: AppUser,
  profileData: UserDevice,
  settings?: AppSettings,
  sessionIdHint?: string
): Promise<{ success: boolean; message: string; rotated?: boolean }> => {
  const check = await verifySyncCode(rawCode, sessionIdHint);
  if (!check.valid || !check.data || !check.sessionId) {
    const rotatedCount = await triggerQuickCodeRotationOnFailure(sessionIdHint);
    return {
      success: false,
      rotated: rotatedCount > 0,
      message: pickActiveLang(
        'Mã không đúng hoặc đã hết hạn. Thiết bị mới đã tự động đổi sang mã khác để bảo mật — vui lòng kiểm tra lại.',
        'Incorrect or expired code. For security, the code on the new device has changed — please check the new code.',
        '代码不正确或已过期。为确保安全，新设备上的代码已更换，请查看新代码。'
      ),
    };
  }

  const syncDocRef = doc(db, 'auth_sync', check.sessionId);
  const payload = buildSanitizedAuthPayload(userSession, profileData, settings);

  await setDoc(
    syncDocRef,
    {
      status: 'authenticated',
      payload,
    },
    { merge: true }
  );

  return {
    success: true,
    message: pickActiveLang(
      'Đã cấp quyền đăng nhập thành công cho {device}!',
      'Successfully authorized sign-in for {device}!',
      '已成功为 {device} 授权登录！'
    ).replace('{device}', check.data.desktopDeviceName || pickActiveLang('thiết bị mới', 'new device', '新设备')),
  };
};
