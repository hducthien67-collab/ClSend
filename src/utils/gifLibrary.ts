import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import {
  uploadFileToServer,
  createClientFallbackFileInfo,
  fileToBase64,
  generateImageThumbnail,
} from './fileUpload';
import { moderateUploadedImage, deleteServerUploadedFile } from './moderation';
import { inspectFileSecurity } from './fileSecurity';

export interface UserGifItem {
  id: string;
  uid: string;
  name: string;
  url: string;
  data?: string;
  size: number;
  createdAt: string;
  aiVerifiedSafe?: boolean;
}

const LOCAL_CACHE_PREFIX = 'cloudsend_user_gifs_v1_';

export function getCachedUserGifs(uid?: string | null): UserGifItem[] {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_CACHE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setCachedUserGifs(uid: string, items: UserGifItem[]): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    // Keep up to 60 items cached locally without bloating localStorage
    const compact = items.slice(0, 60).map((item) => ({
      ...item,
      data: item.data && item.data.length > 180000 ? undefined : item.data,
    }));
    localStorage.setItem(`${LOCAL_CACHE_PREFIX}${uid}`, JSON.stringify(compact));
  } catch {
    // ignore storage quota overflow
  }
}

export function subscribeUserGifs(
  uid: string,
  onUpdate: (items: UserGifItem[]) => void
): () => void {
  if (!uid) {
    onUpdate([]);
    return () => {};
  }

  const cached = getCachedUserGifs(uid);
  if (cached.length > 0) {
    onUpdate(cached);
  }

  const q = query(collection(db, 'user_gifs'), where('uid', '==', uid));
  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const list: UserGifItem[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as UserGifItem;
        if (d && (d.url || d.data)) {
          list.push({ ...d, id: docSnap.id });
        }
      });
      list.sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      setCachedUserGifs(uid, list);
      onUpdate(list);
    },
    (err) => {
      console.warn('User GIFs listener notice:', err);
      onUpdate(getCachedUserGifs(uid));
    }
  );

  return unsubscribe;
}

export async function uploadGifToLibrary(params: {
  file: File;
  uid: string;
  checkPublicModeration?: boolean;
  onProgress?: (pct: number) => void;
}): Promise<UserGifItem> {
  const { file, uid, checkPublicModeration = true, onProgress } = params;

  const isGif =
    file.type === 'image/gif' ||
    /\.gif$/i.test(file.name) ||
    file.type.startsWith('image/');
  if (!isGif) {
    throw new Error('Vui lòng chọn tệp ảnh GIF (.gif).');
  }

  const sec = inspectFileSecurity(file);
  if (!sec.isSafe) {
    throw new Error(sec.error || 'Tệp GIF không đạt kiểm tra an toàn.');
  }

  // Max 25 MB for inline GIF smoothness
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('Ảnh GIF vượt quá giới hạn 25 MB.');
  }

  let thumb = '';
  try {
    thumb = (await generateImageThumbnail(file, 480, 0.75)) || '';
  } catch {}

  let verifiedSafe = !checkPublicModeration;
  if (checkPublicModeration && thumb) {
    const mod = await moderateUploadedImage(thumb, file.name);
    if (!mod.safe) {
      throw new Error(mod.reason || 'Ảnh GIF vi phạm kiểm duyệt an toàn 18+.');
    }
    verifiedSafe = true;
  }

  let resolvedUrl = '';
  let resolvedData = '';

  try {
    const uploaded = await uploadFileToServer(file, onProgress);
    resolvedUrl = uploaded.viewUrl || uploaded.url || '';
  } catch {
    if (file.size <= 550 * 1024) {
      resolvedData = await fileToBase64(file).catch(() => '');
    } else {
      const fb = await createClientFallbackFileInfo(file);
      resolvedUrl = fb.viewUrl || fb.url || '';
    }
  }

  if (!resolvedUrl && !resolvedData && file.size <= 550 * 1024) {
    resolvedData = await fileToBase64(file).catch(() => '');
  }

  if (!resolvedUrl && !resolvedData) {
    throw new Error('Không thể tải GIF lên máy chủ lưu trữ.');
  }

  if (checkPublicModeration && !verifiedSafe) {
    const mod = await moderateUploadedImage(resolvedUrl || resolvedData, file.name);
    if (!mod.safe) {
      if (resolvedUrl) deleteServerUploadedFile(resolvedUrl);
      throw new Error(mod.reason || 'Ảnh GIF vi phạm kiểm duyệt an toàn 18+.');
    }
    verifiedSafe = true;
  }

  const gifId = `gif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const item: UserGifItem = {
    id: gifId,
    uid,
    name: file.name || `gif_${Date.now()}.gif`,
    url: resolvedUrl || resolvedData,
    ...(resolvedData && resolvedData.length < 450000 ? { data: resolvedData } : {}),
    size: file.size || 0,
    createdAt: new Date().toISOString(),
    aiVerifiedSafe: verifiedSafe,
  };

  // Update local cache immediately
  const nextLocal = [item, ...getCachedUserGifs(uid)];
  setCachedUserGifs(uid, nextLocal);

  try {
    await setDoc(doc(db, 'user_gifs', gifId), item);
  } catch (err) {
    console.warn('Could not persist GIF to Firestore:', err);
  }

  return item;
}

export async function addGifUrlToLibrary(params: {
  url: string;
  name?: string;
  uid: string;
}): Promise<UserGifItem> {
  const cleanUrl = params.url.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    throw new Error('Liên kết GIF phải bắt đầu bằng http:// hoặc https://');
  }
  const derivedName =
    params.name?.trim() ||
    cleanUrl.split('/').pop()?.split('?')[0] ||
    `sticker_${Date.now()}.gif`;
  const finalName = /\.gif$/i.test(derivedName) ? derivedName : `${derivedName}.gif`;

  const gifId = `gif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const item: UserGifItem = {
    id: gifId,
    uid: params.uid,
    name: finalName,
    url: cleanUrl,
    size: 0,
    createdAt: new Date().toISOString(),
    aiVerifiedSafe: false,
  };

  const nextLocal = [item, ...getCachedUserGifs(params.uid)];
  setCachedUserGifs(params.uid, nextLocal);

  try {
    await setDoc(doc(db, 'user_gifs', gifId), item);
  } catch (err) {
    console.warn('Could not persist GIF URL to Firestore:', err);
  }
  return item;
}

export async function removeGifFromLibrary(uid: string, gifId: string): Promise<void> {
  const current = getCachedUserGifs(uid);
  setCachedUserGifs(
    uid,
    current.filter((g) => g.id !== gifId)
  );
  try {
    await deleteDoc(doc(db, 'user_gifs', gifId));
  } catch (err) {
    console.warn('Could not remove GIF from Firestore:', err);
  }
}
