import { clearCommunitySwarmCache, getCommunityNodeStats, saveCommunityNodeStats } from './p2pCommunitySwarm';
import { clearFileDatabase, getFileStorageStats } from './idbStorage';

export interface StorageEstimateInfo {
  usageMb: number;
  quotaMb: number;
  cacheCount: number;
  idbFilesCount: number;
  idbBytes: number;
}

/**
 * Calculates current client-side storage usage (CacheStorage + IndexedDB + LocalStorage)
 */
export async function getPwaStorageEstimate(): Promise<StorageEstimateInfo> {
  let usageMb = 0;
  let quotaMb = 0;
  let cacheCount = 0;

  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usageMb = Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10;
      quotaMb = Math.round(((est.quota || 0) / (1024 * 1024)) * 10) / 10;
    } catch {
      // fallback
    }
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      cacheCount = keys.length;
    } catch {}
  }

  const idbStats = await getFileStorageStats().catch(() => ({ count: 0, totalBytes: 0 }));

  return {
    usageMb,
    quotaMb,
    cacheCount,
    idbFilesCount: idbStats.count,
    idbBytes: idbStats.totalBytes,
  };
}

/**
 * Purges all bloated P2P caches, stale file blobs, and temporary dynamic caches.
 * Preserves user credentials, auth sessions, and custom settings.
 */
export async function cleanAllPwaCachesAndBloat(): Promise<{ freedMb: number }> {
  let initialMb = 0;
  try {
    const before = await getPwaStorageEstimate();
    initialMb = before.usageMb;
  } catch {}

  // 1. Purge community P2P cache
  try {
    await clearCommunitySwarmCache();
  } catch (e) {
    console.warn('P2P swarm clear notice:', e);
  }

  // 2. Clear dynamic, opaque-padded, and obsolete caches from CacheStorage
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cacheKeys = await window.caches.keys();
      for (const key of cacheKeys) {
        // Keep active workbox precache for offline PWA shell; delete runtime/opaque/file caches
        if (!key.startsWith('workbox-precache')) {
          await window.caches.delete(key);
        }
      }
    }
  } catch (e) {
    console.warn('Cache purge notice:', e);
  }

  // 3. Clear IndexedDB file stores (downloaded/uploaded file blobs & cached video blobs)
  try {
    await clearFileDatabase();
  } catch (e) {
    console.warn('IndexedDB clear notice:', e);
  }
  try {
    if (typeof indexedDB !== 'undefined') {
      await new Promise<void>((resolve) => {
        const req = indexedDB.open('AllInOneVideoDB', 1);
        req.onsuccess = () => {
          try {
            const db = req.result;
            if (db.objectStoreNames.contains('saved_videos')) {
              const tx = db.transaction('saved_videos', 'readwrite');
              tx.objectStore('saved_videos').clear();
              tx.oncomplete = () => { db.close(); resolve(); };
              tx.onerror = () => { db.close(); resolve(); };
            } else {
              db.close();
              resolve();
            }
          } catch {
            resolve();
          }
        };
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    }
  } catch (e) {
    console.warn('Video IndexedDB clear notice:', e);
  }

  // 4. Reset stats in localStorage
  try {
    const stats = getCommunityNodeStats();
    stats.isActive = false; // ensure disabled by default
    stats.usedCacheBytes = 0;
    stats.sharedFilesCount = 0;
    stats.maxCacheMb = 25;
    saveCommunityNodeStats(stats);
  } catch {}

  let afterMb = 0;
  try {
    const after = await getPwaStorageEstimate();
    afterMb = after.usageMb;
  } catch {}

  const freedMb = Math.max(0, Math.round((initialMb - afterMb) * 10) / 10);
  return { freedMb };
}
