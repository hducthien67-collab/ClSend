import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  RotateCcw,
  RotateCw,
  FolderOpen,
  Info,
  Link2,
  CheckCircle2,
  UploadCloud,
  Save,
  Trash2,
  X,
  AlertCircle,
  Film,
  Download,
  RefreshCw
} from 'lucide-react';
import { downloadFileSafely, fetchVerifiedBlobFromUrl, resolveMediaFallbackUrl } from '../utils/fileDownload';
import { resolveApiUrl } from '../utils/apiOrigin';
import { getFileBlobLocally, storeFileBlobLocally } from '../utils/idbStorage';
import { useOptionalAuth } from '../context/AuthContext';
import { useLanguage, pickLang, pickActiveLang } from '../context/LanguageContext';
import { subscribeUserCloudFiles, syncVideoFileToCloud } from '../utils/cloudSync';
import { ViewportModalPortal } from './ViewportModalPortal';
import { prewarmTelegramMediaOnServer, resolveFastPreviewUrlForFile } from '../utils/sqliteFileEngine';

/* 1. TYPES NỘI BỘ (Không cần file types riêng) */
export interface VideoItem {
  id: string;
  title: string;
  src: string;
  type?: string;
  size?: string;
  resolution?: string;
  isLocal?: boolean;
  blob?: Blob;
}

export interface AllInOneVideoPlayerProps {
  isOpen?: boolean;
  onClose?: () => void;
  isEmbedded?: boolean;
  framelessStage?: boolean;
  disableCloudPlaylist?: boolean;
  initialId?: string;
  initialSrc?: string;
  initialTitle?: string;
  initialFile?: File | Blob;
  initialSize?: string | number;
  onDownload?: () => void;
}

function parseFormattedByteHint(size?: string | number): number {
  if (typeof size === 'number' && Number.isFinite(size)) return size;
  if (typeof size !== 'string') return 0;
  const trimmed = size.trim();
  const m = trimmed.match(/^([\d.,]+)\s*(B|KB|MB|GB|TB)?$/i);
  if (!m) return 0;
  const num = parseFloat(m[1].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return 0;
  const unit = (m[2] || 'B').toUpperCase();
  if (unit === 'KB') return Math.round(num * 1024);
  if (unit === 'MB') return Math.round(num * 1024 * 1024);
  if (unit === 'GB') return Math.round(num * 1024 * 1024 * 1024);
  if (unit === 'TB') return Math.round(num * 1024 * 1024 * 1024 * 1024);
  return Math.round(num);
}

/* 2. HỆ THỐNG LƯU TRỮ INDEXEDDB NỘI BỘ (F5 Không mất, không cần thư viện ngoài) */
const DB_NAME = 'AllInOneVideoDB';
const STORE_NAME = 'saved_videos';

export function openVideoDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error(pickActiveLang('IndexedDB không được hỗ trợ', 'IndexedDB is not supported', '不支持 IndexedDB')));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveVideoToIndexedDB(item: { id: string; title: string; blob: Blob; size: string }): Promise<void> {
  const db = await openVideoDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ ...item, savedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllSavedVideosFromDB(): Promise<Array<{ id: string; title: string; blob: Blob; size: string }>> {
  const db = await openVideoDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function deleteVideoFromIndexedDB(id: string): Promise<void> {
  const db = await openVideoDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getSavedVideoBlobFromAllInOneDB(keys: string[]): Promise<Blob | null> {
  if (keys.length === 0) return null;
  try {
    const db = await openVideoDatabase();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items: Array<{ id?: string; title?: string; blob?: Blob }> = req.result || [];
        const keySet = new Set(keys);
        const hit = items.find(
          (item) => item?.blob instanceof Blob && item.blob.size > 0 && ((item.id && keySet.has(item.id)) || (item.title && keySet.has(item.title)))
        );
        resolve(hit?.blob || null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function formatBytes(bytes?: number): string {
  if (!bytes || isNaN(bytes)) return '';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

/* 4. COMPONENT VIDEO CHÍNH (All-In-One Single File Component) */
export default function AllInOneVideoPlayer({
  isOpen = true,
  onClose,
  isEmbedded = false,
  framelessStage = false,
  disableCloudPlaylist = false,
  initialId = '',
  initialSrc = '',
  initialTitle = '',
  initialFile,
  initialSize,
  onDownload
}: AllInOneVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const playPromiseRef = useRef<Promise<void> | null>(null);
  const wantsPlayRef = useRef<boolean>(false);

  const [playlist, setPlaylist] = useState<VideoItem[]>([]);
  const [currentVideo, setCurrentVideo] = useState<VideoItem | null>(null);
  const [pendingSaveFile, setPendingSaveFile] = useState<File | Blob | null>(null);
  const [savedDbIds, setSavedDbIds] = useState<Set<string>>(new Set());

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.9);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [hoverSeekTime, setHoverSeekTime] = useState<number | null>(null);
  const [hoverSeekPos, setHoverSeekPos] = useState<number>(0);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isPlayPending, setIsPlayPending] = useState<boolean>(false);
  const [isMetadataLoading, setIsMetadataLoading] = useState<boolean>(false);
  const [retrySeed, setRetrySeed] = useState<number>(0);

  // Tab dưới thanh công cụ: 'files' | 'details' | 'url' | 'tips' | null (đóng)
  const [activeBottomTab, setActiveBottomTab] = useState<'files' | 'details' | 'url' | 'tips' | null>(null);
  const [customUrlInput, setCustomUrlInput] = useState<string>('');
  const [notification, setNotification] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  }, []);

  const auth = useOptionalAuth();
  const { t, currentLang } = useLanguage();
  const syncedCloudKeyRef = useRef<Set<string>>(new Set());
  const tRef = useRef(t);
  tRef.current = t;
  const prevVideoSrcRef = useRef<string>('');
  const waitingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const metadataWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoRetriedMetadataRef = useRef<boolean>(false);
  const lastNetworkProgressAtRef = useRef<number>(Date.now());
  const triedMediaFallbackRef = useRef<boolean>(false);
  const canonicalOriginSrcRef = useRef<string>('');
  const triedOriginFallbackRef = useRef<boolean>(false);

  // Đọc danh sách video đã lưu trong IndexedDB khi khởi tạo (chỉ dùng cho chế độ standalone playlist)
  useEffect(() => {
    if (disableCloudPlaylist) return;
    let isMounted = true;
    getAllSavedVideosFromDB()
      .then((savedItems) => {
        if (!isMounted) return;
        if (savedItems.length > 0) {
          const ids = new Set<string>();
          const loadedVideos: VideoItem[] = savedItems.map((item) => {
            ids.add(item.id);
            return {
              id: item.id,
              title: item.title,
              src: URL.createObjectURL(item.blob),
              type: item.blob?.type || 'video/mp4',
              size: item.size,
              isLocal: true,
              blob: item.blob,
            };
          });
          setSavedDbIds(ids);
          setPlaylist((prev) => {
            const nonSaved = prev.filter((v) => !ids.has(v.id));
            return [...loadedVideos, ...nonSaved];
          });
        }
      })
      .catch(console.warn);

    return () => {
      isMounted = false;
    };
  }, [disableCloudPlaylist]);

  // Đồng bộ thời gian thực video đã lưu trên Tài khoản ClSend (tắt khi được nhúng trong VideoPlayerPage đã có bộ sync riêng)
  useEffect(() => {
    if (disableCloudPlaylist) return;
    const activeUser = auth?.currentUser;
    if (!activeUser?.uid) return;

    const unsubscribe = subscribeUserCloudFiles(
      activeUser,
      auth?.userProfile,
      (cloudFiles) => {
        const cloudVideos: VideoItem[] = cloudFiles
          .filter((f) => f.category === 'video' || (f.type && f.type.startsWith('video/')) || /\.(mp4|webm|mov|mkv|avi|m4v|3gp)$/i.test(f.name || ''))
          .map((f) => ({
            id: `cloud_${f.id}`,
            title: f.name,
            src: f.viewUrl || f.url,
            type: f.type || 'video/mp4',
            size: typeof f.size === 'number' && f.size > 0 ? formatBytes(f.size) : 'Cloud',
            isLocal: false,
          }));

        setPlaylist((prev) => {
          const nonCloud = prev.filter((v) => !v.id.startsWith('cloud_'));
          const localTitles = new Set(nonCloud.map((v) => v.title));
          const uniqueCloud = cloudVideos.filter((cv) => !localTitles.has(cv.title));
          return [...uniqueCloud, ...nonCloud];
        });

        setCurrentVideo((prev) => {
          if (prev || initialSrc || initialFile || cloudVideos.length === 0) return prev;
          return cloudVideos[0];
        });

        // Auto-sync any previously local-only saved IndexedDB videos that aren't in Firestore yet
        getAllSavedVideosFromDB()
          .then(async (localSaved) => {
            const existingCloudNames = new Set(cloudFiles.map((f) => f.name));
            for (const item of localSaved) {
              if (!item?.blob || !item?.title) continue;
              const syncKey = `${activeUser.uid}:${item.id}`;
              if (existingCloudNames.has(item.title) || syncedCloudKeyRef.current.has(syncKey)) continue;
              syncedCloudKeyRef.current.add(syncKey);
              try {
                await syncVideoFileToCloud({
                  file: item.blob,
                  name: item.title,
                  size: item.blob.size,
                  mimeType: item.blob.type || 'video/mp4',
                  user: activeUser,
                  deviceName: auth?.settings?.deviceName,
                });
              } catch {}
            }
          })
          .catch(() => {});
      }
    );

    return () => unsubscribe();
  }, [disableCloudPlaylist, initialSrc, initialFile, auth?.currentUser?.uid, auth?.currentUser?.email, auth?.currentUser?.linkedEmail, (auth?.currentUser?.linkedUids || []).join(','), auth?.userProfile?.linkedEmail]);

  // Nạp video ban đầu nếu được truyền qua props (initialFile hoặc initialSrc) — kiểm tra nhanh IDB trước để không bị nháy / remount giữa chừng
  useEffect(() => {
    let isCancelled = false;

    if (initialFile) {
      try {
        if (activeBlobUrlRef.current) {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        }
        const objectUrl = URL.createObjectURL(initialFile);
        activeBlobUrlRef.current = objectUrl;

        const sizeStr = typeof initialSize === 'number'
          ? formatBytes(initialSize)
          : (initialSize || (initialFile.size ? formatBytes(initialFile.size) : ''));

        const titleStr = initialTitle || (initialFile instanceof File ? initialFile.name : tRef.current('player.video_label', 'Video'));
        const videoId = 'file-' + titleStr;

        const initialItem: VideoItem = {
          id: videoId,
          title: titleStr,
          src: objectUrl,
          type: (initialFile as any).type || 'video/mp4',
          size: sizeStr || tRef.current('player.local_file_badge', 'Tệp trên máy'),
          isLocal: true,
          blob: initialFile,
        };

        saveVideoToIndexedDB({ id: videoId, title: titleStr, blob: initialFile, size: sizeStr || 'Local' }).catch(() => {});
        storeFileBlobLocally(titleStr, initialFile).catch(() => {});

        setPendingSaveFile(initialFile);
        setCurrentVideo(initialItem);
        setPlaylist((prev) => [initialItem, ...prev.filter((v) => v.id !== initialItem.id)]);
        setPlaybackError(null);
      } catch (err: any) {
        console.error('Error loading initialFile:', err);
      }
    } else if (initialSrc) {
      const normalizedInitialSrc = resolveApiUrl(initialSrc);
      canonicalOriginSrcRef.current = normalizedInitialSrc;
      triedOriginFallbackRef.current = false;

      if (!normalizedInitialSrc.startsWith('blob:') && !normalizedInitialSrc.startsWith('data:')) {
        prewarmTelegramMediaOnServer({
          id: initialId,
          name: initialTitle,
          url: initialSrc,
          viewUrl: initialSrc,
          size: typeof initialSize === 'number' ? initialSize : undefined,
        });
      }

      const sizeStr = typeof initialSize === 'number' ? formatBytes(initialSize) : (initialSize || tRef.current('player.online_badge', 'Trực tuyến'));
      const titleStr = initialTitle || initialSrc.split('/').pop()?.split('?')[0] || tRef.current('player.video_label', 'Video');
      const stableId = initialSrc;

      let urlFileId: string | undefined;
      try {
        urlFileId = new URL(initialSrc, 'http://localhost').searchParams.get('fileId') || undefined;
      } catch {}

      const lookupKeys = Array.from(new Set([
        initialId,
        urlFileId,
        initialSrc.split('/api/files/view/')[1]?.split('?')[0],
        initialSrc.split('/api/files/download/')[1]?.split('?')[0],
        initialSrc.split('/api/storage/view/')[1]?.split('?')[0],
        initialSrc.split('/api/storage/download/')[1]?.split('?')[0],
        titleStr,
      ].filter(Boolean) as string[]));

      const tryFastLocalOrSqliteLookup = async (): Promise<{
        blob?: Blob | null;
        fastUrl?: string;
        fastSource?: string;
        revoke?: boolean;
      }> => {
        if (initialSrc.startsWith('blob:') || initialSrc.startsWith('data:')) return {};
        const [idbResults, legacyVideoBlob, sqliteFast] = await Promise.all([
          Promise.all(lookupKeys.map((k) => getFileBlobLocally(k).catch(() => null))),
          getSavedVideoBlobFromAllInOneDB(lookupKeys).catch(() => null),
          resolveFastPreviewUrlForFile(
            {
              id: initialId,
              name: titleStr,
              url: initialSrc,
              viewUrl: initialSrc,
            },
            { mediaKind: 'video' }
          ).catch(() => null),
        ]);
        const hitBlob =
          idbResults.find((b): b is Blob => Boolean(b && b.size > 0)) ||
          (legacyVideoBlob && legacyVideoBlob.size > 0 ? legacyVideoBlob : null);
        if (hitBlob) {
          return { blob: hitBlob };
        }
        if (
          sqliteFast?.url &&
          (sqliteFast.source === 'idb' || sqliteFast.source === 'sqlite_b2')
        ) {
          return {
            fastUrl: sqliteFast.url,
            fastSource: sqliteFast.source,
            revoke: sqliteFast.revoke,
          };
        }
        return {};
      };

      (async () => {
        // Check IndexedDB + Web SQLite direct URLs in parallel (200ms budget) before hitting origin proxy
        const fastHit = await Promise.race([
          tryFastLocalOrSqliteLookup(),
          new Promise<{}>((resolve) => setTimeout(() => resolve({}), 200)),
        ]);

        if (isCancelled) return;

        if ('blob' in fastHit && fastHit.blob) {
          if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
          const resolvedSrc = URL.createObjectURL(fastHit.blob);
          activeBlobUrlRef.current = resolvedSrc;

          const cachedItem: VideoItem = {
            id: stableId,
            title: titleStr,
            src: resolvedSrc,
            type: fastHit.blob?.type || 'video/mp4',
            size: sizeStr,
            isLocal: true,
            blob: fastHit.blob
          };
          setPendingSaveFile(fastHit.blob);
          setCurrentVideo(cachedItem);
          setPlaylist((prev) => [cachedItem, ...prev.filter((v) => v.id !== stableId)]);
          setPlaybackError(null);
          return;
        }

        if ('fastUrl' in fastHit && fastHit.fastUrl) {
          if (fastHit.revoke) {
            if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
            activeBlobUrlRef.current = fastHit.fastUrl;
          }
          const fastItem: VideoItem = {
            id: stableId,
            title: titleStr,
            src: fastHit.fastUrl,
            type: 'video/mp4',
            size: sizeStr,
            isLocal: Boolean(fastHit.revoke),
          };
          setCurrentVideo(fastItem);
          setPlaylist((prev) => [fastItem, ...prev.filter((v) => v.id !== stableId)]);
          setPlaybackError(null);
          return;
        }

        const networkItem: VideoItem = {
          id: stableId,
          title: titleStr,
          src: normalizedInitialSrc,
          type: 'video/mp4',
          size: sizeStr,
          isLocal: normalizedInitialSrc.startsWith('blob:'),
        };
        setCurrentVideo(networkItem);
        setPlaylist((prev) => [networkItem, ...prev.filter((v) => v.id !== stableId)]);
        setPlaybackError(null);

        // If cold SQLite/IDB finished right after 200ms and <video> still has readyState === 0, upgrade only for local IDB Blob or cached B2 URL
        if (!normalizedInitialSrc.startsWith('blob:') && !normalizedInitialSrc.startsWith('data:')) {
          const lateHit = await tryFastLocalOrSqliteLookup();
          if (isCancelled) return;
          if (videoRef.current && videoRef.current.readyState > 0) {
            if ('fastUrl' in lateHit && lateHit.fastUrl && lateHit.revoke) {
              try { URL.revokeObjectURL(lateHit.fastUrl); } catch {}
            }
            return;
          }
          if ('blob' in lateHit && lateHit.blob) {
            if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
            const resolvedSrc = URL.createObjectURL(lateHit.blob);
            activeBlobUrlRef.current = resolvedSrc;
            setPendingSaveFile(lateHit.blob);
            setCurrentVideo((prev) => (prev ? { ...prev, src: resolvedSrc, isLocal: true, blob: lateHit.blob! } : prev));
          } else if (
            'fastUrl' in lateHit &&
            lateHit.fastUrl &&
            lateHit.fastSource === 'sqlite_b2' &&
            lateHit.fastUrl !== normalizedInitialSrc
          ) {
            setCurrentVideo((prev) => (prev ? { ...prev, src: lateHit.fastUrl!, isLocal: false } : prev));
          }
        }
      })();
    }

    return () => {
      isCancelled = true;
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }
    };
  }, [initialFile, initialId, initialSrc, initialTitle, initialSize]);

  const wakeControls = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    if (isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3500);
    }
  };

  // Đặt lại trạng thái UI khi đổi sang video khác (không gọi video.load() lại lúc vừa mount để tránh giật/ẩn khung hình)
  useEffect(() => {
    const nextSrc = currentVideo?.src || '';
    if (prevVideoSrcRef.current === nextSrc) return;
    prevVideoSrcRef.current = nextSrc;
    playPromiseRef.current = null;
    wantsPlayRef.current = false;
    autoRetriedMetadataRef.current = false;
    triedMediaFallbackRef.current = false;
    lastNetworkProgressAtRef.current = Date.now();
    setIsPlaying(false);
    setIsPlayPending(false);
    setCurrentTime(0);
    setDuration(0);
    setPlaybackError(null);
    setIsBuffering(false);
    setIsMetadataLoading(Boolean(nextSrc && !nextSrc.startsWith('blob:') && !nextSrc.startsWith('data:')));
  }, [currentVideo?.src]);

  // Phát hiện stream treo thực sự (không ngắt ngang khi trình duyệt đang tải hợp lệ hoặc ép tải 260MB vào RAM)
  useEffect(() => {
    if (metadataWatchdogRef.current) {
      clearTimeout(metadataWatchdogRef.current);
      metadataWatchdogRef.current = null;
    }
    const src = currentVideo?.src || '';
    if (!src || src.startsWith('blob:') || src.startsWith('data:') || playbackError) {
      return;
    }

    let cancelled = false;
    const startedAt = Date.now();
    lastNetworkProgressAtRef.current = startedAt;

    const checkStall = async () => {
      if (cancelled) return;
      const v = videoRef.current;
      if (!v || playbackError) return;
      if (v.readyState > 0 || v.buffered.length > 0) {
        setIsMetadataLoading(false);
        return;
      }

      const now = Date.now();
      const elapsed = now - startedAt;
      const sinceProgress = now - lastNetworkProgressAtRef.current;
      const isActivelyDownloading =
        v.networkState === HTMLMediaElement.NETWORK_LOADING && sinceProgress < 20000;

      // Nếu trình duyệt vẫn đang nhận dữ liệu hoặc mới mở, giữ nguyên kết nối để phát progressive từ giây đầu
      if (isActivelyDownloading && elapsed < 75000) {
        metadataWatchdogRef.current = setTimeout(() => {
          void checkStall();
        }, 8000);
        return;
      }

      // Chỉ thử đường dẫn dự phòng nhẹ (IDB / B2 / proxy) khi stream đứng im không có tiến trình mạng >= 15s
      if (sinceProgress >= 15000) {
        if (
          canonicalOriginSrcRef.current &&
          src !== canonicalOriginSrcRef.current &&
          !triedOriginFallbackRef.current
        ) {
          triedOriginFallbackRef.current = true;
          setCurrentVideo((prev) =>
            prev ? { ...prev, src: canonicalOriginSrcRef.current, isLocal: false } : prev
          );
          setIsMetadataLoading(true);
          return;
        }

        if (!triedMediaFallbackRef.current) {
          triedMediaFallbackRef.current = true;
          try {
            const fb = await resolveMediaFallbackUrl(src, initialId, {
              allowManifestAssembly: false,
              mediaKind: 'video'
            });
            if (!cancelled && fb?.url && fb.url !== src) {
              if (fb.revoke) {
                if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
                activeBlobUrlRef.current = fb.url;
              }
              setCurrentVideo((prev) =>
                prev ? { ...prev, src: fb.url, isLocal: Boolean(fb.revoke) } : prev
              );
              setIsMetadataLoading(true);
              return;
            }
          } catch {}
        }
      }

      if (!autoRetriedMetadataRef.current && sinceProgress >= 22000 && elapsed < 75000) {
        autoRetriedMetadataRef.current = true;
        setIsMetadataLoading(true);
        setRetrySeed((s) => s + 1);
      } else if (elapsed >= 90000 && sinceProgress >= 25000) {
        wantsPlayRef.current = false;
        setIsMetadataLoading(false);
        setIsPlayPending(false);
        setIsBuffering(false);
        setPlaybackError(tRef.current('player.stream_failed', 'Không thể tải luồng video trực tiếp. Vui lòng thử lại hoặc tải tệp về máy.'));
      } else {
        metadataWatchdogRef.current = setTimeout(() => {
          void checkStall();
        }, 8000);
      }
    };

    metadataWatchdogRef.current = setTimeout(() => {
      void checkStall();
    }, 15000);

    return () => {
      cancelled = true;
      if (metadataWatchdogRef.current) {
        clearTimeout(metadataWatchdogRef.current);
        metadataWatchdogRef.current = null;
      }
    };
  }, [currentVideo?.src, retrySeed, playbackError, initialId]);

  const togglePlay = (e?: React.SyntheticEvent) => {
    e?.stopPropagation?.();
    wakeControls();
    const video = videoRef.current;
    if (!video) return;

    const shouldPause = wantsPlayRef.current || (!video.paused && !video.ended);
    if (shouldPause) {
      wantsPlayRef.current = false;
      setIsPlaying(false);
      setIsPlayPending(false);
      const pendingPlay = playPromiseRef.current;
      if (pendingPlay) {
        pendingPlay
          .then(() => {
            if (!wantsPlayRef.current && videoRef.current && !videoRef.current.paused) {
              videoRef.current.pause();
            }
          })
          .catch(() => {});
      } else if (!video.paused) {
        video.pause();
      }
      return;
    }

    if (!currentVideo?.src) {
      setPlaybackError(t('player.cannot_play_default'));
      return;
    }

    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      try {
        video.load();
      } catch {}
    }

    setPlaybackError(null);
    wantsPlayRef.current = true;
    setIsPlayPending(true);
    setIsBuffering(true);

    if (playPromiseRef.current) {
      return;
    }

    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromiseRef.current = playPromise;
      playPromise
        .then(() => {
          if (playPromiseRef.current === playPromise) {
            playPromiseRef.current = null;
          }
          setIsPlayPending(false);
          if (!wantsPlayRef.current) {
            if (!video.paused) video.pause();
            setIsPlaying(false);
            setIsBuffering(false);
          } else {
            setIsPlaying(true);
            if (video.readyState >= 3) setIsBuffering(false);
            setPlaybackError(null);
          }
        })
        .catch((err: any) => {
          if (playPromiseRef.current === playPromise) {
            playPromiseRef.current = null;
          }
          if (err?.name === 'AbortError') {
            setIsPlayPending(false);
            setIsBuffering(false);
            setIsPlaying(false);
            return;
          }
          console.warn('Playback warning:', err);
          if (err?.name === 'NotAllowedError') {
            try {
              video.muted = true;
              setIsMuted(true);
              const retryPromise = video.play();
              if (retryPromise !== undefined) {
                playPromiseRef.current = retryPromise;
                retryPromise
                  .then(() => {
                    if (playPromiseRef.current === retryPromise) {
                      playPromiseRef.current = null;
                    }
                    setIsPlayPending(false);
                    if (!wantsPlayRef.current) {
                      if (!video.paused) video.pause();
                      setIsPlaying(false);
                      setIsBuffering(false);
                    } else {
                      setIsPlaying(true);
                      if (video.readyState >= 3) setIsBuffering(false);
                      setPlaybackError(null);
                    }
                  })
                  .catch((retryErr: any) => {
                    if (playPromiseRef.current === retryPromise) {
                      playPromiseRef.current = null;
                    }
                    setIsPlayPending(false);
                    setIsBuffering(false);
                    if (retryErr?.name !== 'AbortError') {
                      setPlaybackError(t('player.click_to_play'));
                    }
                    setIsPlaying(false);
                  });
                return;
              }
            } catch {}
            setPlaybackError(t('player.click_to_play'));
          } else if (err?.name === 'NotSupportedError' || err?.message?.toLowerCase().includes('no supported sources')) {
            setPlaybackError(t('player.cannot_play_default'));
          } else {
            setPlaybackError(t('player.cannot_play_title') + ': ' + (err?.message || 'Unknown error'));
          }
          wantsPlayRef.current = false;
          setIsPlayPending(false);
          setIsBuffering(false);
          setIsPlaying(false);
        });
    } else {
      setIsPlayPending(false);
    }
  };

  // Nạp tệp từ máy tính bằng Blob URL trực tiếp (0-copy GPU Decode, Không bao giờ giật lag hay format error)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const objectUrl = URL.createObjectURL(file);
      const sizeMB = formatBytes(file.size);
      const newVideo: VideoItem = {
        id: 'local-' + Date.now(),
        title: file.name,
        src: objectUrl,
        type: file.type || 'video/mp4',
        size: sizeMB,
        isLocal: true,
        blob: file,
      };
      setPendingSaveFile(file);
      setPlaylist((prev) => [newVideo, ...prev.filter((v) => v.id !== newVideo.id)]);
      setCurrentVideo(newVideo);
      setPlaybackError(null);
      setIsPlaying(false);
      showToast(t('player.opened_local_toast', 'Đã mở "{name}"').replace('{name}', file.name));
    } catch (err: any) {
      setPlaybackError(err?.message || t('player.cannot_play_title'));
    }
  };

  const handleSaveToDB = async () => {
    if (!currentVideo) return;
    try {
      const activeUser = auth?.currentUser;

      // 1. Nếu đã có blob trong RAM / máy tính
      const blobToSave = currentVideo.blob || pendingSaveFile;
      if (blobToSave) {
        const sizeMB = formatBytes(blobToSave.size);
        const id = currentVideo.id.startsWith('saved-') ? currentVideo.id : 'saved-' + Date.now();
        await saveVideoToIndexedDB({ id, title: currentVideo.title, blob: blobToSave, size: sizeMB });
        await storeFileBlobLocally(currentVideo.title, blobToSave);
        setSavedDbIds((prev) => new Set(prev).add(id));
        setSavedDbIds((prev) => new Set(prev).add(currentVideo.id));
        setPendingSaveFile(null);

        if (activeUser?.uid) {
          showToast(pickLang(currentLang, 'Đã lưu cục bộ! Đang đồng bộ lên tài khoản ClSend...', 'Saved locally! Syncing to your ClSend account...', '已本地保存！正在同步至 ClSend 账户...'));
          try {
            const synced = await syncVideoFileToCloud({
              file: blobToSave,
              url: currentVideo.src && !currentVideo.src.startsWith('blob:') ? currentVideo.src : undefined,
              name: currentVideo.title,
              size: blobToSave.size,
              mimeType: blobToSave.type || 'video/mp4',
              user: activeUser,
              deviceName: auth?.settings?.deviceName,
            });
            if (synced) {
              showToast(pickLang(currentLang, '✓ Đã lưu và đồng bộ video lên Tài khoản ClSend (Mọi thiết bị/Google đều thấy)!', '✓ Saved & synced video to ClSend Account (accessible across devices)!', '✓ 已保存并同步视频至 ClSend 账户（跨设备可见）！'));
              return;
            }
          } catch (cloudErr) {
            console.warn('Cloud sync video error:', cloudErr);
          }
        }

        showToast(pickLang(currentLang, '✓ Đã lưu video vào bộ nhớ trình duyệt!', '✓ Saved video to browser storage!', '✓ 视频已保存至浏览器缓存！'));
        return;
      }

      // 2. Nếu là video từ Cloud Drive / phòng chat / đường dẫn mạng
      if (currentVideo.src && !currentVideo.src.startsWith('blob:')) {
        if (activeUser?.uid) {
          try {
            await syncVideoFileToCloud({
              url: currentVideo.src,
              name: currentVideo.title,
              mimeType: currentVideo.type || 'video/mp4',
              user: activeUser,
              deviceName: auth?.settings?.deviceName,
            });
          } catch {}
        }

        showToast(pickLang(currentLang, 'Đang tải dữ liệu để lưu ngoại tuyến & đồng bộ...', 'Downloading data for offline save & sync...', '正在下载数据以离线保存并同步...'));
        const downloadedBlob = await fetchVerifiedBlobFromUrl(
          resolveApiUrl(currentVideo.src),
          currentVideo.title || 'video.mp4',
          parseFormattedByteHint(initialSize) || undefined,
          { forceRangeProbe: true }
        );
        const sizeMB = formatBytes(downloadedBlob.size);
        const id = 'saved-' + Date.now();
        await saveVideoToIndexedDB({ id, title: currentVideo.title, blob: downloadedBlob, size: sizeMB });
        await storeFileBlobLocally(currentVideo.title, downloadedBlob);
        setSavedDbIds((prev) => new Set(prev).add(id));
        setSavedDbIds((prev) => new Set(prev).add(currentVideo.id));
        setCurrentVideo((prev) => (prev ? {
          ...prev,
          isLocal: true,
          blob: downloadedBlob,
          src: URL.createObjectURL(downloadedBlob)
        } : prev));
        showToast(
          activeUser?.uid
            ? pickLang(currentLang, '✓ Đã lưu & đồng bộ video vào Tài khoản ClSend!', '✓ Saved & synced video to ClSend Account!', '✓ 已保存并同步视频至 ClSend 账户！')
            : pickLang(currentLang, '✓ Đã lưu video vĩnh viễn vào bộ nhớ (F5 không mất)!', '✓ Video saved offline (persists across reloads)!', '✓ 视频已持久保存至本地（刷新不丢失）！')
        );
        return;
      }

      showToast(pickLang(currentLang, 'Video này đã được lưu trong bộ nhớ', 'This video is already saved in storage', '此视频已保存在本地存储中'));
    } catch (err: any) {
      console.error('Lỗi khi lưu video vào IndexedDB:', err);
      showToast(pickLang(currentLang, 'Lỗi lưu: ', 'Save error: ', '保存出错：') + (err.message || pickLang(currentLang, 'Không thể lưu video', 'Unable to save video', '无法保存视频')));
    }
  };

  const handleDeleteFromDB = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteVideoFromIndexedDB(id);
      setSavedDbIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      const nextList = playlist.filter((v) => v.id !== id);
      setPlaylist(nextList);
      if (currentVideo?.id === id) setCurrentVideo(nextList[0] || null);
      showToast(pickLang(currentLang, 'Đã xóa video khỏi bộ nhớ', 'Removed video from storage', '已从存储中移除视频'));
    } catch (err: any) {
      showToast(pickLang(currentLang, 'Không thể xóa: ', 'Unable to delete: ', '无法删除：') + err.message);
    }
  };

  // TÍNH NĂNG TẢI VIDEO VỀ MÁY TÍNH ("và có thể tải về")
  const handleDownload = () => {
    if (!currentVideo) return;
    if (onDownload && currentVideo.src === initialSrc) {
      onDownload();
      return;
    }

    try {
      if (currentVideo.blob) {
        const blobUrl = URL.createObjectURL(currentVideo.blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = currentVideo.title.endsWith('.mp4') || currentVideo.title.includes('.')
          ? currentVideo.title
          : `${currentVideo.title}.mp4`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
        showToast(t('player.downloading_toast', 'Đang tải "{name}"...').replace('{name}', currentVideo.title));
        return;
      }

      if (currentVideo.src) {
        let downloadUrl = currentVideo.src;
        if (downloadUrl.includes('/api/files/view/')) {
          downloadUrl = downloadUrl.replace('/api/files/view/', '/api/files/download/');
        }
        downloadFileSafely(downloadUrl, currentVideo.title, undefined, [initialId, currentVideo.id].filter(Boolean));
      }
    } catch (err: any) {
      console.error('Download error:', err);
      showToast(err?.message || t('player.stream_failed'));
    }
  };

  const handleLoadCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrlInput.trim()) return;
    const url = customUrlInput.trim();
    const newVideo: VideoItem = {
      id: 'url-' + Date.now(),
      title: url.split('/').pop()?.split('?')[0] || 'Video URL',
      src: resolveApiUrl(url),
      type: 'video/mp4',
      isLocal: false,
    };
    setPlaylist((prev) => [newVideo, ...prev]);
    setCurrentVideo(newVideo);
    setPlaybackError(null);
    setCustomUrlInput('');
    setActiveBottomTab(null);
    showToast(pickLang(currentLang, 'Đã nạp video từ đường dẫn mạng!', 'Loaded video from stream URL!', '已加载网络视频链接！'));
  };

  const formatTime = (secs: number) => {
    if (!isFinite(secs) || isNaN(secs) || secs < 0) return '00:00';
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const toggleBottomTab = (tab: 'files' | 'details' | 'url' | 'tips') => {
    setActiveBottomTab((prev) => (prev === tab ? null : tab));
  };

  const handleProgressBarMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !duration) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverSeekPos(ratio * 100);
    setHoverSeekTime(ratio * duration);
  };

  const handleProgressBarMouseLeave = () => {
    setHoverSeekTime(null);
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressBarRef.current || !duration || !videoRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * duration;
    videoRef.current.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  // Keyboard controls (Space: play/pause, Arrow Left/Right: seek, M: mute, F: fullscreen)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (videoRef.current) videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 5);
      } else if (e.key === 'm' || e.key === 'M') {
        if (videoRef.current) {
          videoRef.current.muted = !isMuted;
          setIsMuted(!isMuted);
        }
      } else if (e.key === 'f' || e.key === 'F') {
        if (!document.fullscreenElement) {
          containerRef.current?.requestFullscreen?.();
        } else {
          document.exitFullscreen?.();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [duration, isMuted, isPlaying]);

  if (!isOpen) return null;

  const playedPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const videoCardContent = (
    <div
      ref={containerRef}
      onMouseMove={wakeControls}
      onTouchStart={wakeControls}
      className={
        framelessStage
          ? 'w-full h-full flex flex-col justify-center overflow-hidden select-none relative bg-transparent'
          : 'bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col w-full max-w-5xl mx-auto transition-all select-none relative'
      }
    >
      <input ref={fileInputRef} type="file" accept="video/*,.mp4,.webm,.mov,.ogg,.mkv" onChange={handleFileUpload} className="hidden" />

      {/* Header (omitted in framelessStage mode since parent viewer supplies slim unified chrome) */}
      {!framelessStage && (
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-slate-950/95 border-b border-slate-800 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shrink-0">
              <Film className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold truncate max-w-xs sm:max-w-md">
                  {currentVideo?.title || t('player.empty_stage_title')}
                </h2>
                {currentVideo && (
                  currentVideo.isLocal ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">
                      {t('player.local_file_badge')}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
                      {t('player.online_badge')}
                    </span>
                  )
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {currentVideo
                  ? `${currentVideo.resolution || t('player.adaptive_stream')} • ${currentVideo.size || 'Stream'} • ${t('player.gpu_sub')}`
                  : t('player.empty_stage_desc')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentVideo?.src && (
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 transition-colors shadow-sm cursor-pointer"
                title={t('player.download_tooltip')}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline-block">{t('player.download')}</span>
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer group"
                title={t('player.exit')}
              >
                <span className="hidden sm:inline-block">{t('player.exit')}</span>
                <X className="w-4 h-4 transition-transform group-hover:rotate-90 duration-200" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Notification Banner */}
      {notification && (
        <div className="w-full px-4 py-2 bg-emerald-950/80 text-emerald-300 border-b border-emerald-500/30 text-xs font-medium flex items-center gap-2 animate-in fade-in duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{notification}</span>
        </div>
      )}

      {/* Stage */}
      <div
        className={
          framelessStage
            ? 'relative w-full h-full flex items-center justify-center overflow-hidden group select-none bg-transparent'
            : 'relative aspect-video w-full bg-black flex items-center justify-center overflow-hidden group select-none'
        }
      >
        {!currentVideo?.src && (
          <div className="absolute inset-0 z-20 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <Film className="w-10 h-10 text-slate-600" />
            <h3 className="text-sm font-bold text-white">{t('player.empty_stage_title')}</h3>
            <p className="text-xs text-slate-400 max-w-md">{t('player.empty_stage_desc')}</p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer flex items-center gap-1.5"
            >
              <FolderOpen className="w-4 h-4" />
              <span>{t('player.empty_stage_btn')}</span>
            </button>
          </div>
        )}

        {currentVideo?.src && playbackError && (
          <div className="absolute inset-0 z-20 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mb-3 border border-rose-500/30">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-white mb-1">{t('player.cannot_play_title')}</h3>
            <p className="text-xs text-slate-300 max-w-md leading-relaxed mb-4">{playbackError}</p>
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => {
                  autoRetriedMetadataRef.current = false;
                  setPlaybackError(null);
                  setIsBuffering(true);
                  setIsMetadataLoading(true);
                  setRetrySeed((s) => s + 1);
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('player.retry')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                }}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer flex items-center gap-1.5"
              >
                <FolderOpen className="w-4 h-4" />
                <span>{t('player.pick_another')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('player.download')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Metadata preloading subtle pill */}
        {isMetadataLoading && !isPlayPending && !isPlaying && !playbackError && currentVideo?.src && (
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/85 border border-white/10 text-[11px] font-medium text-slate-200 pointer-events-none">
            <span className="w-2.5 h-2.5 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
            <span>{t('player.loading_video', 'Đang tải video...')}</span>
          </div>
        )}

        {/* Buffering Spinner (active both while play() is starting and while mid-playback buffering) */}
        {(isPlayPending || (isBuffering && (isPlaying || wantsPlayRef.current))) && !playbackError && (
          <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none bg-black/40 backdrop-blur-xs">
            <div className="flex flex-col items-center gap-2">
              <div className="w-12 h-12 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
              <span className="text-xs text-indigo-300 font-medium bg-slate-900/80 px-2.5 py-1 rounded-full border border-slate-700">{t('player.syncing_stream')}</span>
            </div>
          </div>
        )}

        {currentVideo?.src && (() => {
          const isMobileUa = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
          const saveData = typeof navigator !== 'undefined' && Boolean((navigator as any).connection?.saveData);
          const preloadMode: 'auto' | 'metadata' = (!isMobileUa && !saveData) ? 'auto' : 'metadata';
          return (
          <video
            key={`${currentVideo.src}::${retrySeed}`}
            ref={videoRef}
            src={currentVideo.src}
            preload={preloadMode}
            playsInline
            {...({ 'webkit-playsinline': 'true', 'x-webkit-playsinline': 'true', 'x-webkit-airplay': 'allow' } as any)}
            onClick={togglePlay}
            onLoadStart={() => {
              lastNetworkProgressAtRef.current = Date.now();
              if (!currentVideo.src.startsWith('blob:') && !currentVideo.src.startsWith('data:')) {
                setIsMetadataLoading(true);
              }
            }}
            onProgress={() => {
              lastNetworkProgressAtRef.current = Date.now();
            }}
            onTimeUpdate={() => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              if (videoRef.current) {
                setCurrentTime(videoRef.current.currentTime);
                const d = videoRef.current.duration;
                if (isFinite(d) && d > 0) setDuration(d);
                setIsBuffering(false);
                setIsPlayPending(false);
              }
            }}
            onLoadedMetadata={() => {
              if (metadataWatchdogRef.current) {
                clearTimeout(metadataWatchdogRef.current);
                metadataWatchdogRef.current = null;
              }
              setIsMetadataLoading(false);
              if (videoRef.current) {
                const d = videoRef.current.duration;
                setDuration(isFinite(d) && d > 0 ? d : 0);
                setPlaybackError(null);
                setIsBuffering(false);
                if (videoRef.current.videoWidth && videoRef.current.videoHeight) {
                  const res = `${videoRef.current.videoWidth} × ${videoRef.current.videoHeight}`;
                  setCurrentVideo((prev) => (prev && prev.resolution !== res ? { ...prev, resolution: res } : prev));
                }
              }
            }}
            onDurationChange={() => {
              if (videoRef.current) {
                const d = videoRef.current.duration;
                if (isFinite(d) && d > 0) {
                  setDuration(d);
                }
              }
            }}
            onLoadedData={() => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              if (metadataWatchdogRef.current) {
                clearTimeout(metadataWatchdogRef.current);
                metadataWatchdogRef.current = null;
              }
              setPlaybackError(null);
              setIsMetadataLoading(false);
              setIsBuffering(false);
            }}
            onCanPlay={() => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              if (metadataWatchdogRef.current) {
                clearTimeout(metadataWatchdogRef.current);
                metadataWatchdogRef.current = null;
              }
              setPlaybackError(null);
              setIsMetadataLoading(false);
              setIsBuffering(false);
            }}
            onCanPlayThrough={() => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              setIsMetadataLoading(false);
              setIsBuffering(false);
            }}
            onSeeked={() => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              setIsBuffering(false);
              if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
            }}
            onWaiting={() => {
              if (videoRef.current && (!videoRef.current.paused || wantsPlayRef.current)) {
                if (waitingTimerRef.current) clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = setTimeout(() => {
                  if (videoRef.current && (!videoRef.current.paused || wantsPlayRef.current) && videoRef.current.readyState < 3) {
                    setIsBuffering(true);
                  }
                }, 200);
              }
            }}
            onPlaying={() => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              if (metadataWatchdogRef.current) {
                clearTimeout(metadataWatchdogRef.current);
                metadataWatchdogRef.current = null;
              }
              setIsMetadataLoading(false);
              setIsPlayPending(false);
              setIsBuffering(false);
              setIsPlaying(true);
              setPlaybackError(null);
            }}
            onPause={() => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              setIsPlayPending(false);
              setIsPlaying(false);
              setIsBuffering(false);
            }}
            onError={async () => {
              if (waitingTimerRef.current) {
                clearTimeout(waitingTimerRef.current);
                waitingTimerRef.current = null;
              }
              if (metadataWatchdogRef.current) {
                clearTimeout(metadataWatchdogRef.current);
                metadataWatchdogRef.current = null;
              }
              setIsMetadataLoading(false);
              setIsPlayPending(false);
              const mediaErrCode = videoRef.current?.error?.code;

              // 1. Full IndexedDB fallback check before displaying playback error
              if (currentVideo?.src && !currentVideo.src.startsWith('blob:')) {
                try {
                  let fid: string | undefined;
                  try { fid = new URL(currentVideo.src, 'http://localhost').searchParams.get('fileId') || undefined; } catch {}
                  const viewId = currentVideo.src.split('/api/files/view/')[1]?.split('?')[0];
                  const dlId = currentVideo.src.split('/api/files/download/')[1]?.split('?')[0];
                  const stViewId = currentVideo.src.split('/api/storage/view/')[1]?.split('?')[0];
                  const stDlId = currentVideo.src.split('/api/storage/download/')[1]?.split('?')[0];
                  const candidates = Array.from(new Set([initialId, fid, viewId, dlId, stViewId, stDlId, currentVideo.title].filter(Boolean) as string[]));
                  for (const k of candidates) {
                    const blob = await getFileBlobLocally(k);
                    if (blob && blob.size > 0) {
                      if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
                      const blobUrl = URL.createObjectURL(blob);
                      activeBlobUrlRef.current = blobUrl;
                      setCurrentVideo((prev) => prev ? { ...prev, src: blobUrl, isLocal: true, blob } : prev);
                      setPlaybackError(null);
                      setIsBuffering(false);
                      return;
                    }
                  }
                  const savedLegacyBlob = await getSavedVideoBlobFromAllInOneDB(candidates);
                  if (savedLegacyBlob && savedLegacyBlob.size > 0) {
                    if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
                    const blobUrl = URL.createObjectURL(savedLegacyBlob);
                    activeBlobUrlRef.current = blobUrl;
                    setCurrentVideo((prev) => prev ? { ...prev, src: blobUrl, isLocal: true, blob: savedLegacyBlob } : prev);
                    setPlaybackError(null);
                    setIsBuffering(false);
                    return;
                  }
                } catch {}

                // 2. If fast/cached URL failed, immediately restore canonical server proxy URL first
                if (
                  canonicalOriginSrcRef.current &&
                  currentVideo.src !== canonicalOriginSrcRef.current &&
                  !triedOriginFallbackRef.current
                ) {
                  triedOriginFallbackRef.current = true;
                  setCurrentVideo((prev) =>
                    prev ? { ...prev, src: canonicalOriginSrcRef.current, isLocal: false } : prev
                  );
                  setPlaybackError(null);
                  setIsMetadataLoading(true);
                  return;
                }

                // 3. Fallback URL recovery (?proxy=1 for B2/storage endpoints, typed Blob assembly for Telegram)
                const numericHint = parseFormattedByteHint(initialSize);
                const isMobileUa = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
                const maxBlobFallbackBytes = isMobileUa ? 120 * 1024 * 1024 : 260 * 1024 * 1024;
                const fallbackTargetUrl = canonicalOriginSrcRef.current || currentVideo.src;
                if (!triedMediaFallbackRef.current) {
                  triedMediaFallbackRef.current = true;
                  try {
                    const fb = await resolveMediaFallbackUrl(fallbackTargetUrl, initialId, {
                      allowManifestAssembly: true,
                      maxManifestBytes: maxBlobFallbackBytes,
                      mediaKind: 'video'
                    });
                    if (fb?.url && fb.url !== currentVideo.src) {
                      if (fb.revoke) {
                        if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
                        activeBlobUrlRef.current = fb.url;
                      }
                      setCurrentVideo((prev) =>
                        prev ? { ...prev, src: fb.url, isLocal: Boolean(fb.revoke) } : prev
                      );
                      setPlaybackError(null);
                      setIsMetadataLoading(true);
                      return;
                    }
                  } catch {}
                }

                // 4. If streaming failed on a moderate network file (<= 260MB desktop / 120MB mobile), attempt clean multi-range Blob assembly once
                if (
                  numericHint <= maxBlobFallbackBytes &&
                  (fallbackTargetUrl.includes('/api/telegram/download') ||
                    fallbackTargetUrl.includes('/api/files/view/') ||
                    fallbackTargetUrl.includes('/api/storage/view/'))
                ) {
                  try {
                    const assembledBlob = await fetchVerifiedBlobFromUrl(
                      resolveApiUrl(fallbackTargetUrl),
                      currentVideo.title || 'video.mp4',
                      numericHint || undefined,
                      { forceRangeProbe: true }
                    );
                    if (assembledBlob.size > 0 && assembledBlob.size <= maxBlobFallbackBytes) {
                      if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
                      const blobUrl = URL.createObjectURL(assembledBlob);
                      activeBlobUrlRef.current = blobUrl;
                      setCurrentVideo((prev) => prev ? { ...prev, src: blobUrl, isLocal: true, blob: assembledBlob } : prev);
                      setPlaybackError(null);
                      setIsBuffering(false);
                      return;
                    }
                  } catch {}
                }
              }
              wantsPlayRef.current = false;
              const isCodecOrFormatError = mediaErrCode === 3 || mediaErrCode === 4;
              setPlaybackError(
                isCodecOrFormatError
                  ? tRef.current('player.cannot_play_default')
                  : tRef.current('player.stream_failed', 'Không thể tải luồng video trực tiếp.')
              );
              setIsBuffering(false);
              setIsPlaying(false);
            }}
            className="w-full h-full object-contain cursor-pointer"
          />
          );
        })()}

        {currentVideo?.src && !isPlaying && !isPlayPending && !playbackError && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              togglePlay(e);
            }}
            className="absolute z-10 w-16 h-16 rounded-full bg-indigo-600/90 hover:bg-indigo-600 text-white flex items-center justify-center shadow-xl shadow-indigo-600/30 transition-all hover:scale-110 active:scale-95 cursor-pointer backdrop-blur-xs"
          >
            <Play className="w-8 h-8 translate-x-0.5 fill-current" />
          </button>
        )}

        {/* 🎬 THANH TIẾN TRÌNH MINI Ở ĐÁY KHI CONTROLS TỰ ẨN (Luôn biết đã xem tới đâu) */}
        {!showControls && isPlaying && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-black/40 z-10 pointer-events-none">
            <div
              className="h-full bg-indigo-500 shadow-xs transition-all duration-100"
              style={{ width: `${playedPercent}%` }}
            />
          </div>
        )}

        {/* Thanh điều khiển video */}
        <div
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => {
            e.stopPropagation();
            wakeControls();
          }}
          className={`absolute bottom-0 inset-x-0 z-20 bg-gradient-to-t from-black/95 via-black/60 to-transparent px-3 pb-3 pt-10 sm:p-4 sm:pt-10 transition-opacity duration-300 flex flex-col gap-1.5 sm:gap-2 ${
            showControls || !isPlaying ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* 🌟 THANH TIẾN TRÌNH TRỰC QUAN (Xem video tới đâu với chấm tròn tím & nhãn thời gian) */}
          <div
            ref={progressBarRef}
            onClick={handleProgressBarClick}
            onMouseMove={handleProgressBarMouseMove}
            onMouseLeave={handleProgressBarMouseLeave}
            className="relative group/bar py-2.5 sm:py-2 flex items-center cursor-pointer select-none"
          >
            {/* Tooltip thời gian khi di chuột xem trước */}
            {hoverSeekTime !== null && (
              <div
                className="absolute bottom-6 -translate-x-1/2 px-2 py-0.5 rounded-md bg-slate-900/95 border border-slate-700 text-[10px] font-mono text-white pointer-events-none shadow-xl z-30 transition-opacity whitespace-nowrap"
                style={{ left: `${hoverSeekPos}%` }}
              >
                {formatTime(hoverSeekTime)}
              </div>
            )}

            {/* Thanh ray (Track nền) */}
            <div className="relative w-full h-1.5 group-hover/bar:h-2 bg-white/25 rounded-full overflow-hidden transition-all duration-150">
              {/* Phần đã phát (Played Progress - màu tím/xanh nổi bật) */}
              <div
                className="h-full bg-indigo-500 rounded-full transition-all duration-75 relative"
                style={{ width: `${playedPercent}%` }}
              />
            </div>

            {/* 🟣 CHẤM TRÒN ĐIỂM DỪNG (Scrubber Thumb / Knob) - Cho biết mình đã xem tới đâu */}
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-indigo-500 border-2 border-white shadow-md shadow-indigo-600/60 pointer-events-none group-hover/bar:scale-125 transition-transform"
              style={{ left: `${playedPercent}%` }}
            />

            {/* Input range ẩn mượt mà để kéo thả tua mượt mà */}
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              step={0.1}
              onChange={(e) => {
                const target = parseFloat(e.target.value);
                setCurrentTime(target);
                if (videoRef.current) videoRef.current.currentTime = target;
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between text-white text-xs pt-0.5 gap-1">
            <div className="flex items-center gap-0.5 sm:gap-2 min-w-0">
              <button type="button" onClick={togglePlay} className="min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg hover:bg-white/10 active:bg-white/20 flex items-center justify-center cursor-pointer" title={t('player.shortcut_space')}>
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
                }}
                className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg hover:bg-white/10 active:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                title="-10s"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 10);
                }}
                className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg hover:bg-white/10 active:bg-white/20 text-slate-300 flex items-center justify-center cursor-pointer"
                title="+10s"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-1.5 group/vol sm:ml-1">
                <button
                  type="button"
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.muted = !isMuted;
                      setIsMuted(!isMuted);
                    }
                  }}
                  className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg hover:bg-white/10 active:bg-white/20 flex items-center justify-center cursor-pointer"
                  title="Mute / Unmute (M)"
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setVolume(val);
                    setIsMuted(val === 0);
                    if (videoRef.current) videoRef.current.volume = val;
                  }}
                  className="hidden sm:block w-16 h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>

              <span className="font-mono text-[11px] text-slate-300 ml-1 sm:ml-2 tabular-nums whitespace-nowrap">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleDownload}
                className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg hover:bg-white/10 active:bg-white/20 text-emerald-400 hover:text-emerald-300 cursor-pointer flex items-center justify-center gap-1 text-[11px]"
                title={t('player.download_tooltip')}
              >
                <Download className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const rates = [1, 1.25, 1.5, 2];
                  const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
                  const nextRate = rates[nextIdx];
                  setPlaybackRate(nextRate);
                  if (videoRef.current) videoRef.current.playbackRate = nextRate;
                }}
                className="px-2 py-1.5 sm:py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer tabular-nums"
                title={t('player.speed')}
              >
                {playbackRate}x
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!document.fullscreenElement) {
                    const el = containerRef.current as any;
                    if (el?.requestFullscreen) {
                      el.requestFullscreen().catch(() => {});
                    } else if ((videoRef.current as any)?.webkitEnterFullscreen) {
                      (videoRef.current as any).webkitEnterFullscreen();
                    }
                  } else {
                    document.exitFullscreen?.().catch(() => {});
                  }
                }}
                className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg hover:bg-white/10 active:bg-white/20 flex items-center justify-center cursor-pointer"
                title={t('player.shortcut_fullscreen')}
              >
                <Maximize className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (isEmbedded) return videoCardContent;

  return (
    <ViewportModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto overscroll-none"
        onClick={(e) => {
          if (e.target === e.currentTarget && onClose) onClose();
        }}
      >
        <div className="my-auto w-full max-w-5xl flex items-center justify-center">
          {videoCardContent}
        </div>
      </div>
    </ViewportModalPortal>
  );
}

export { AllInOneVideoPlayer };
