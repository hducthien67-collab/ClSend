import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import { AchievementStats } from '../types';
import {
  BadgeEvaluationContext,
  PROFILE_BADGES,
  ProfileBadgeDef,
  getBadgeProgress,
} from './badges';
import { isDevUser } from './devModeration';
import {
  ACHIEVEMENTS_100,
  AchievementProgressOverride,
} from '../data/achievements100';

export const ACHIEVEMENTS_100_BASELINE_VERSION = 2;

export type AchievementEventType =
  | 'message'
  | 'gif'
  | 'cloud_upload'
  | 'p2p_transfer'
  | 'file'
  | 'room_join_or_create';

export interface AchievementUnlockEvent {
  uid: string;
  badge: ProfileBadgeDef;
  stats: AchievementStats;
  unlockedBadgeIds: string[];
  unlockedAt: string;
}

type AchievementUnlockListener = (event: AchievementUnlockEvent) => void;
const unlockListeners = new Set<AchievementUnlockListener>();

export function registerAchievementUnlockListener(cb: AchievementUnlockListener): () => void {
  unlockListeners.add(cb);
  return () => {
    unlockListeners.delete(cb);
  };
}

function emitAchievementUnlock(event: AchievementUnlockEvent) {
  unlockListeners.forEach((cb) => {
    try {
      cb(event);
    } catch (err) {
      console.warn('Achievement unlock listener error:', err);
    }
  });
}

// Per-UID in-memory cache + promise serialization so rapid loops (e.g. multi-file uploads)
// never overwrite each other's increments.
interface CachedUserProgress {
  stats: AchievementStats;
  unlockedBadgeIds: string[];
  unlockedAtMap: Record<string, string>;
  achievements100Progress: Record<string, AchievementProgressOverride>;
  achievements100Version: number;
  isDev: boolean;
  isWebAdmin: boolean;
  isVerified: boolean;
  loadedFromDb: boolean;
}

const progressCache = new Map<string, CachedUserProgress>();
const uidQueueMap = new Map<string, Promise<void>>();

function enqueueForUid(uid: string, task: () => Promise<void>): Promise<void> {
  const prev = uidQueueMap.get(uid) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(task);
  uidQueueMap.set(uid, next);
  return next;
}

function getLocalStorageKey(uid: string) {
  return `clsend_achievements_${uid}`;
}

function readLocalCache(uid: string): Partial<CachedUserProgress> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getLocalStorageKey(uid));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function merge100Progress(
  a?: Record<string, AchievementProgressOverride> | null,
  b?: Record<string, AchievementProgressOverride> | null
): Record<string, AchievementProgressOverride> {
  const res: Record<string, AchievementProgressOverride> = {};
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  keys.forEach((id) => {
    const p1 = a?.[id];
    const p2 = b?.[id];
    const cur = Math.max(Number(p1?.current || 0), Number(p2?.current || 0));
    const unlockedAt = p1?.unlockedAt || p2?.unlockedAt || null;
    if (cur > 0 || unlockedAt) {
      res[id] = { current: cur, unlockedAt };
    }
  });
  return res;
}

function writeLocalCache(uid: string, entry: CachedUserProgress) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      getLocalStorageKey(uid),
      JSON.stringify({
        stats: entry.stats,
        unlockedBadgeIds: entry.unlockedBadgeIds,
        unlockedAtMap: entry.unlockedAtMap,
        achievements100Progress: entry.achievements100Progress,
        achievements100Version: entry.achievements100Version,
        isDev: entry.isDev,
        isWebAdmin: entry.isWebAdmin,
        isVerified: entry.isVerified,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

function mergeStats(a?: AchievementStats | null, b?: AchievementStats | null): AchievementStats {
  const s1 = a || {};
  const s2 = b || {};
  return {
    messagesSent: Math.max(Number(s1.messagesSent || 0), Number(s2.messagesSent || 0)),
    gifsSent: Math.max(Number(s1.gifsSent || 0), Number(s2.gifsSent || 0)),
    cloudUploads: Math.max(Number(s1.cloudUploads || 0), Number(s2.cloudUploads || 0)),
    p2pTransfers: Math.max(Number(s1.p2pTransfers || 0), Number(s2.p2pTransfers || 0)),
    filesTransferred: Math.max(Number(s1.filesTransferred || 0), Number(s2.filesTransferred || 0)),
    nightActions: Math.max(Number(s1.nightActions || 0), Number(s2.nightActions || 0)),
    roomsJoinedOrCreated: Math.max(Number(s1.roomsJoinedOrCreated || 0), Number(s2.roomsJoinedOrCreated || 0)),
    totalActions: Math.max(Number(s1.totalActions || 0), Number(s2.totalActions || 0)),
    lastUpdatedAt: s2.lastUpdatedAt || s1.lastUpdatedAt || new Date().toISOString(),
  };
}

export function seedAchievementMemoryCache(
  uid: string,
  ctx: {
    stats?: AchievementStats | null;
    unlockedBadgeIds?: string[];
    achievementUnlockedAt?: Record<string, string>;
    achievements100Progress?: Record<string, AchievementProgressOverride>;
    achievements100Version?: number;
    isDev?: boolean;
    isWebAdmin?: boolean;
    isVerified?: boolean;
  }
) {
  if (!uid) return;
  const existing = progressCache.get(uid);
  const local = readLocalCache(uid);
  const mergedStats = mergeStats(local?.stats, mergeStats(existing?.stats, ctx.stats));
  const mergedUnlocked = Array.from(
    new Set([
      ...(local?.unlockedBadgeIds || []),
      ...(existing?.unlockedBadgeIds || []),
      ...(ctx.unlockedBadgeIds || []),
    ])
  ).filter((id) => (id === 'web_admin' ? Boolean(ctx.isWebAdmin || ctx.isDev) : true));

  const mergedAt: Record<string, string> = {
    ...(local?.unlockedAtMap || {}),
    ...(existing?.unlockedAtMap || {}),
    ...(ctx.achievementUnlockedAt || {}),
  };

  const local100 =
    Number(local?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
      ? local?.achievements100Progress
      : {};
  const existing100 =
    Number(existing?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
      ? existing?.achievements100Progress
      : {};
  const ctx100 =
    Number(ctx.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
      ? ctx.achievements100Progress
      : {};

  const merged100 = merge100Progress(local100, merge100Progress(existing100, ctx100));

  const entry: CachedUserProgress = {
    stats: mergedStats,
    unlockedBadgeIds: mergedUnlocked,
    unlockedAtMap: mergedAt,
    achievements100Progress: merged100,
    achievements100Version: ACHIEVEMENTS_100_BASELINE_VERSION,
    isDev: ctx.isDev !== undefined ? ctx.isDev : Boolean(existing?.isDev ?? local?.isDev),
    isWebAdmin: ctx.isWebAdmin !== undefined ? ctx.isWebAdmin : Boolean(existing?.isWebAdmin ?? local?.isWebAdmin),
    isVerified: ctx.isVerified !== undefined ? ctx.isVerified : Boolean(existing?.isVerified ?? local?.isVerified),
    loadedFromDb: true,
  };
  progressCache.set(uid, entry);
  writeLocalCache(uid, entry);
}

export function computeUnlockedBadgeIds(ctx: BadgeEvaluationContext): string[] {
  const nonLegendUnlocked = new Set<string>(
    (ctx.unlockedBadgeIds || []).filter((id) => {
      if (id === 'clsend_legend') return false;
      if (id === 'dev_architect') return Boolean(ctx.isDev);
      if (id === 'web_admin') return Boolean(ctx.isWebAdmin || ctx.isDev);
      return true;
    })
  );

  for (const badge of PROFILE_BADGES) {
    if (badge.id === 'clsend_legend') continue;
    const prog = getBadgeProgress(badge, {
      ...ctx,
      unlockedBadgeIds: Array.from(nonLegendUnlocked),
    });
    if (prog.unlocked) {
      nonLegendUnlocked.add(badge.id);
    } else if (badge.id === 'web_admin' && !ctx.isWebAdmin && !ctx.isDev) {
      nonLegendUnlocked.delete('web_admin');
    }
  }

  const list = Array.from(nonLegendUnlocked);
  const legendBadge = PROFILE_BADGES.find((b) => b.id === 'clsend_legend');
  if (
    legendBadge &&
    ((ctx.unlockedBadgeIds || []).includes('clsend_legend') || list.length >= legendBadge.targetCount)
  ) {
    list.push('clsend_legend');
  }

  return list;
}

async function ensureCacheLoaded(
  uid: string,
  hints?: { isDev?: boolean; isWebAdmin?: boolean; isVerified?: boolean }
): Promise<CachedUserProgress> {
  const existing = progressCache.get(uid);
  if (existing?.loadedFromDb) {
    if (hints?.isDev !== undefined) existing.isDev = hints.isDev;
    if (hints?.isWebAdmin !== undefined) existing.isWebAdmin = hints.isWebAdmin;
    if (hints?.isVerified !== undefined) existing.isVerified = hints.isVerified;
    return existing;
  }

  const local = readLocalCache(uid);
  let dbData: Record<string, any> = {};
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      dbData = snap.data() as Record<string, any>;
    }
  } catch {
    // Offline fallback uses local cache seamlessly
  }

  const isDev = Boolean(
    hints?.isDev ||
      existing?.isDev ||
      isDevUser(dbData.email || dbData.linkedEmail)
  );
  const isWebAdmin = Boolean(
    hints?.isWebAdmin !== undefined ? hints.isWebAdmin : dbData.isWebAdmin
  );
  const isVerified = Boolean(
    hints?.isVerified ||
      existing?.isVerified ||
      dbData.isEmailVerified ||
      dbData.isPhoneVerified ||
      Boolean(dbData.linkedEmail) ||
      Boolean(dbData.linkedPhone) ||
      Boolean(dbData.phone)
  );

  const stats = mergeStats(local?.stats, mergeStats(existing?.stats, dbData.achievementStats));
  const rawUnlocked = Array.from(
    new Set([
      ...(local?.unlockedBadgeIds || []),
      ...(existing?.unlockedBadgeIds || []),
      ...(Array.isArray(dbData.unlockedBadgeIds) ? dbData.unlockedBadgeIds : []),
    ])
  );
  const unlockedBadgeIds = computeUnlockedBadgeIds({
    isDev,
    isWebAdmin,
    isVerified,
    unlockedBadgeIds: rawUnlocked,
    stats,
  });

  const local100 =
    Number(local?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
      ? local?.achievements100Progress
      : {};
  const existing100 =
    Number(existing?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
      ? existing?.achievements100Progress
      : {};
  const db100 =
    Number(dbData.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
      ? dbData.achievements100Progress
      : {};

  const entry: CachedUserProgress = {
    stats,
    unlockedBadgeIds,
    unlockedAtMap: {
      ...(local?.unlockedAtMap || {}),
      ...(existing?.unlockedAtMap || {}),
      ...(dbData.achievementUnlockedAt || {}),
    },
    achievements100Progress: merge100Progress(
      local100,
      merge100Progress(existing100, db100)
    ),
    achievements100Version: ACHIEVEMENTS_100_BASELINE_VERSION,
    isDev,
    isWebAdmin,
    isVerified,
    loadedFromDb: true,
  };
  progressCache.set(uid, entry);
  writeLocalCache(uid, entry);
  return entry;
}

export async function syncRetroactiveAchievements(
  uid: string,
  ctx: {
    isDev?: boolean;
    isWebAdmin?: boolean;
    isVerified?: boolean;
    stats?: AchievementStats | null;
    unlockedBadgeIds?: string[];
    achievements100Version?: number;
    hasLegacy100Progress?: boolean;
  }
): Promise<string[]> {
  if (!uid) return [];
  seedAchievementMemoryCache(uid, ctx);
  const entry = progressCache.get(uid);
  if (!entry) return [];

  const computed = computeUnlockedBadgeIds({
    isDev: entry.isDev,
    isWebAdmin: entry.isWebAdmin,
    isVerified: entry.isVerified,
    unlockedBadgeIds: entry.unlockedBadgeIds,
    stats: entry.stats,
  });

  const nowIso = new Date().toISOString();
  let changed = computed.length !== entry.unlockedBadgeIds.length;
  for (const id of computed) {
    if (!entry.unlockedAtMap[id]) {
      entry.unlockedAtMap[id] = nowIso;
      changed = true;
    }
    if (!entry.unlockedBadgeIds.includes(id)) {
      changed = true;
    }
  }

  const needsBaselineMigration =
    ctx.achievements100Version !== undefined &&
    Number(ctx.achievements100Version || 0) < ACHIEVEMENTS_100_BASELINE_VERSION;

  entry.unlockedBadgeIds = computed;
  entry.achievements100Version = ACHIEVEMENTS_100_BASELINE_VERSION;
  progressCache.set(uid, entry);
  writeLocalCache(uid, entry);

  if (changed || needsBaselineMigration) {
    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          unlockedBadgeIds: computed,
          achievementUnlockedAt: entry.unlockedAtMap,
          ...(needsBaselineMigration
            ? {
                achievements100Progress: entry.achievements100Progress,
                achievements100Version: ACHIEVEMENTS_100_BASELINE_VERSION,
              }
            : {}),
        },
        { merge: true }
      );
    } catch {
      // ignore offline sync error
    }
  }

  return computed;
}

export async function trackAchievementActivity(
  uid: string | undefined | null,
  event: AchievementEventType,
  count = 1,
  hints?: { isDev?: boolean; isWebAdmin?: boolean; isVerified?: boolean }
): Promise<void> {
  if (!uid || count <= 0) return;

  return enqueueForUid(uid, async () => {
    const entry = await ensureCacheLoaded(uid, hints);
    const prevUnlocked = new Set(entry.unlockedBadgeIds);
    const now = new Date();
    const hour = now.getHours();
    const isNightHour = hour >= 22 || hour < 5;
    const nowIso = now.toISOString();

    const nextStats: AchievementStats = {
      ...entry.stats,
      messagesSent: Number(entry.stats.messagesSent || 0),
      gifsSent: Number(entry.stats.gifsSent || 0),
      cloudUploads: Number(entry.stats.cloudUploads || 0),
      p2pTransfers: Number(entry.stats.p2pTransfers || 0),
      filesTransferred: Number(entry.stats.filesTransferred || 0),
      nightActions: Number(entry.stats.nightActions || 0),
      roomsJoinedOrCreated: Number(entry.stats.roomsJoinedOrCreated || 0),
      totalActions: Number(entry.stats.totalActions || 0) + count,
      lastUpdatedAt: nowIso,
    };

    switch (event) {
      case 'message':
        nextStats.messagesSent = (nextStats.messagesSent || 0) + count;
        if (isNightHour) nextStats.nightActions = (nextStats.nightActions || 0) + count;
        break;
      case 'gif':
        nextStats.gifsSent = (nextStats.gifsSent || 0) + count;
        if (isNightHour) nextStats.nightActions = (nextStats.nightActions || 0) + count;
        break;
      case 'cloud_upload':
        nextStats.cloudUploads = (nextStats.cloudUploads || 0) + count;
        nextStats.filesTransferred = (nextStats.filesTransferred || 0) + count;
        if (isNightHour) nextStats.nightActions = (nextStats.nightActions || 0) + count;
        break;
      case 'p2p_transfer':
        nextStats.p2pTransfers = (nextStats.p2pTransfers || 0) + count;
        if (isNightHour) nextStats.nightActions = (nextStats.nightActions || 0) + count;
        break;
      case 'file':
        nextStats.filesTransferred = (nextStats.filesTransferred || 0) + count;
        if (isNightHour) nextStats.nightActions = (nextStats.nightActions || 0) + count;
        break;
      case 'room_join_or_create':
        nextStats.roomsJoinedOrCreated = (nextStats.roomsJoinedOrCreated || 0) + count;
        break;
    }

    const nextUnlocked = computeUnlockedBadgeIds({
      isDev: entry.isDev,
      isWebAdmin: entry.isWebAdmin,
      isVerified: entry.isVerified,
      unlockedBadgeIds: entry.unlockedBadgeIds,
      stats: nextStats,
    });

    const newlyUnlockedIds = nextUnlocked.filter((id) => !prevUnlocked.has(id));
    for (const id of newlyUnlockedIds) {
      entry.unlockedAtMap[id] = nowIso;
    }

    const next100 = { ...entry.achievements100Progress };
    const incrementAchievementById = (achId: string, delta: number) => {
      if (delta <= 0) return;
      const baseItem = ACHIEVEMENTS_100.find((item) => item.id === achId);
      if (!baseItem) return;
      const prevCur = Math.max(Number(baseItem.current || 0), Number(next100[achId]?.current || 0));
      const nextCur = prevCur + delta;
      const wasUnlocked = Boolean(next100[achId]?.unlockedAt || baseItem.unlockedAt || prevCur >= baseItem.target);
      const nowUnlocked = nextCur >= baseItem.target;
      next100[achId] = {
        current: nextCur,
        unlockedAt: next100[achId]?.unlockedAt || baseItem.unlockedAt || (nowUnlocked && !wasUnlocked ? nowIso : null),
      };
    };

    if (event === 'file' || event === 'cloud_upload' || event === 'p2p_transfer') {
      incrementAchievementById('first-dispatch', count);
      incrementAchievementById('swift-courier', count);
      incrementAchievementById('clsend-light-beacon', count);
      if (isNightHour) {
        incrementAchievementById('night-owl-dispatcher', count);
      }
    } else if (event === 'message') {
      incrementAchievementById('active-chat-pulse', count);
      incrementAchievementById('tag-master-thousand', count);
      if (hour >= 23 || hour < 5) {
        incrementAchievementById('midnight-dialogue', count);
      }
    } else if (event === 'gif') {
      incrementAchievementById('emoji-reactor', count);
    } else if (event === 'room_join_or_create') {
      incrementAchievementById('instant-room-host', count);
    }

    entry.stats = nextStats;
    entry.unlockedBadgeIds = nextUnlocked;
    entry.achievements100Progress = next100;
    entry.achievements100Version = ACHIEVEMENTS_100_BASELINE_VERSION;
    progressCache.set(uid, entry);
    writeLocalCache(uid, entry);

    // Emit celebratory game achievement toast for each newly unlocked badge
    for (const id of newlyUnlockedIds) {
      const badge = PROFILE_BADGES.find((b) => b.id === id);
      if (badge) {
        emitAchievementUnlock({
          uid,
          badge,
          stats: nextStats,
          unlockedBadgeIds: nextUnlocked,
          unlockedAt: nowIso,
        });
      }
    }

    // Persist asynchronously to Firestore users/{uid}
    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          achievementStats: nextStats,
          unlockedBadgeIds: nextUnlocked,
          achievementUnlockedAt: entry.unlockedAtMap,
          achievements100Progress: next100,
          achievements100Version: ACHIEVEMENTS_100_BASELINE_VERSION,
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Achievement sync error:', err);
    }
  });
}

export async function setUserWebAdminRole(params: {
  targetUid: string;
  grant: boolean;
  grantedByEmail?: string | null;
}): Promise<{ isWebAdmin: boolean; unlockedBadgeIds: string[] }> {
  const { targetUid, grant, grantedByEmail } = params;
  if (!isDevUser(grantedByEmail)) {
    throw new Error('Chỉ Owner / DEV mới có quyền cấp hoặc thu hồi Admin Web.');
  }
  if (!targetUid) {
    throw new Error('Không xác định được UID tài khoản.');
  }

  const userRef = doc(db, 'users', targetUid);
  const snap = await getDoc(userRef);
  const data = snap.exists() ? (snap.data() as Record<string, any>) : {};

  if (isDevUser(data.email || data.linkedEmail)) {
    throw new Error('Tài khoản DEV Chính Chủ đã sở hữu toàn quyền cao nhất.');
  }

  const nowIso = new Date().toISOString();
  const prevUnlocked: string[] = Array.isArray(data.unlockedBadgeIds) ? data.unlockedBadgeIds : [];
  const nextUnlockedSet = new Set(prevUnlocked);
  const nextAtMap: Record<string, string> = { ...(data.achievementUnlockedAt || {}) };

  if (grant) {
    nextUnlockedSet.add('web_admin');
    nextAtMap.web_admin = nowIso;
  } else {
    nextUnlockedSet.delete('web_admin');
    delete nextAtMap.web_admin;
  }

  const nextUnlocked = computeUnlockedBadgeIds({
    isDev: false,
    isWebAdmin: grant,
    isVerified: Boolean(data.isEmailVerified || data.isPhoneVerified || data.linkedEmail || data.phone),
    unlockedBadgeIds: Array.from(nextUnlockedSet),
    stats: data.achievementStats || {},
  });

  if (nextUnlocked.includes('clsend_legend') && !nextAtMap.clsend_legend) {
    nextAtMap.clsend_legend = nowIso;
  }

  const shouldUnequipWebAdmin = !grant && data.equippedBadgeId === 'web_admin';

  await setDoc(
    userRef,
    {
      isWebAdmin: grant,
      webAdminGrantedBy: grant ? grantedByEmail || 'DEV' : null,
      webAdminGrantedAt: grant ? nowIso : null,
      unlockedBadgeIds: nextUnlocked,
      achievementUnlockedAt: nextAtMap,
      ...(shouldUnequipWebAdmin ? { equippedBadgeId: null } : {}),
    },
    { merge: true }
  );

  // Also sync any active presence documents for this user so chat views update immediately
  try {
    const presSnap = await getDocs(
      query(collection(db, 'presence'), where('uid', '==', targetUid))
    );
    await Promise.all(
      presSnap.docs.map((pDoc) =>
        setDoc(
          pDoc.ref,
          {
            isWebAdmin: grant,
            ...(shouldUnequipWebAdmin ? { equippedBadgeId: null } : {}),
          },
          { merge: true }
        ).catch(() => {})
      )
    );
    await setDoc(
      doc(db, 'presence', targetUid),
      {
        isWebAdmin: grant,
        ...(shouldUnequipWebAdmin ? { equippedBadgeId: null } : {}),
      },
      { merge: true }
    ).catch(() => {});
  } catch {
    // ignore presence fan-out errors
  }

  return {
    isWebAdmin: grant,
    unlockedBadgeIds: nextUnlocked,
  };
}
