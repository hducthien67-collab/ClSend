import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { AchievementStats } from '../types';
import {
  PROFILE_BADGES,
  ProfileBadgeDef,
  getBadgeById,
  getBadgeLabel,
} from '../utils/badges';
import {
  ACHIEVEMENTS_100_BASELINE_VERSION,
  computeUnlockedBadgeIds,
  registerAchievementUnlockListener,
  seedAchievementMemoryCache,
  syncRetroactiveAchievements,
} from '../utils/achievements';
import {
  AchievementLevelInfo,
  AchievementProgressOverride,
  computeAchievementLevel,
  resolveAchievements100,
} from '../data/achievements100';
import { isDevUser } from '../utils/devModeration';
import { playReceiveSound } from '../utils/sound';

export interface AchievementToastItem {
  toastId: string;
  badge: ProfileBadgeDef;
  unlockedAt: number;
}

interface AchievementContextType {
  unlockedBadgeIds: string[];
  achievementStats: AchievementStats;
  achievements100Progress: Record<string, AchievementProgressOverride>;
  unlocked100Count: number;
  earned100Xp: number;
  achievementLevel: AchievementLevelInfo;
  isWebAdmin: boolean;
  isVerified: boolean;
  isDev: boolean;
  toastQueue: AchievementToastItem[];
  dismissToast: (toastId: string) => void;
  equipFromToast: (badge: ProfileBadgeDef, toastId: string) => Promise<void>;
}

const AchievementContext = createContext<AchievementContextType | undefined>(undefined);

const SEEN_BADGE_TOASTS_KEY_PREFIX = 'clsend_seen_badge_toasts_';

function readSeenBadgeToasts(uid: string): Set<string> {
  if (typeof window === 'undefined' || !uid) return new Set();
  try {
    const raw = localStorage.getItem(`${SEEN_BADGE_TOASTS_KEY_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function persistSeenBadgeToasts(uid: string, set: Set<string>) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(`${SEEN_BADGE_TOASTS_KEY_PREFIX}${uid}`, JSON.stringify(Array.from(set)));
  } catch {}
}

export const AchievementProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, settings, updateSettings } = useAuth();
  const { currentLang } = useLanguage();

  const uid = currentUser?.uid || '';
  const isDev = isDevUser(currentUser?.email || userProfile?.email || userProfile?.linkedEmail);

  const [liveUserDoc, setLiveUserDoc] = useState<Record<string, any> | null>(null);
  const [toastQueue, setToastQueue] = useState<AchievementToastItem[]>([]);

  const hydratedUidRef = useRef<string | null>(null);
  const knownUnlockedRef = useRef<Set<string>>(new Set());
  const seenToastIdsRef = useRef<Set<string>>(new Set());
  const prevWebAdminRef = useRef<boolean | null>(null);
  const prevVerifiedRef = useRef<boolean | null>(null);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const userProfileRef = useRef(userProfile);
  userProfileRef.current = userProfile;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const updateSettingsRef = useRef(updateSettings);
  updateSettingsRef.current = updateSettings;

  const dismissToast = useCallback((toastId: string) => {
    const timer = toastTimersRef.current.get(toastId);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(toastId);
    }
    setToastQueue((prev) => prev.filter((item) => item.toastId !== toastId));
  }, []);

  const pushToast = useCallback((badge: ProfileBadgeDef) => {
    if (!uid) return;
    if (seenToastIdsRef.current.has(badge.id)) return;
    seenToastIdsRef.current.add(badge.id);
    persistSeenBadgeToasts(uid, seenToastIdsRef.current);

    const toastId = `${badge.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToastQueue((prev) => {
      if (prev.some((item) => item.badge.id === badge.id)) {
        return prev;
      }
      return [...prev.slice(-2), { toastId, badge, unlockedAt: Date.now() }];
    });

    if (settingsRef.current?.soundEnabled) {
      playReceiveSound();
    }

    const timer = setTimeout(() => {
      toastTimersRef.current.delete(toastId);
      setToastQueue((prev) => prev.filter((item) => item.toastId !== toastId));
    }, 5800);
    toastTimersRef.current.set(toastId, timer);
  }, [uid]);

  const pushToastRef = useRef(pushToast);
  pushToastRef.current = pushToast;

  // Reset tracking when switching accounts or logging out
  useEffect(() => {
    if (!uid) {
      hydratedUidRef.current = null;
      knownUnlockedRef.current = new Set();
      seenToastIdsRef.current = new Set();
      prevWebAdminRef.current = null;
      prevVerifiedRef.current = null;
      setLiveUserDoc(null);
      setToastQueue([]);
      return;
    }

    if (hydratedUidRef.current !== uid) {
      hydratedUidRef.current = null;
      knownUnlockedRef.current = readSeenBadgeToasts(uid);
      seenToastIdsRef.current = readSeenBadgeToasts(uid);
      prevWebAdminRef.current = null;
      prevVerifiedRef.current = null;
      setLiveUserDoc(null);
    }
  }, [uid]);

  const isVerified = useMemo(() => {
    const u = liveUserDoc || {};
    const linkedEmail = currentUser?.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_');
    return Boolean(
      userProfile?.isEmailVerified ||
        userProfile?.isPhoneVerified ||
        userProfile?.linkedEmail ||
        userProfile?.phone ||
        userProfile?.linkedPhone ||
        u.isEmailVerified ||
        u.isPhoneVerified ||
        u.linkedEmail ||
        u.phone ||
        u.linkedPhone ||
        linkedEmail ||
        currentUser?.phone
    );
  }, [liveUserDoc, userProfile, currentUser]);

  const isWebAdmin = useMemo(() => {
    if (liveUserDoc && liveUserDoc.isWebAdmin !== undefined) {
      return Boolean(liveUserDoc.isWebAdmin);
    }
    return Boolean(userProfile?.isWebAdmin);
  }, [liveUserDoc, userProfile?.isWebAdmin]);

  const achievementStats = useMemo<AchievementStats>(() => {
    const dbStats = liveUserDoc?.achievementStats || {};
    const profStats = userProfile?.achievementStats || {};
    return {
      messagesSent: Math.max(Number(dbStats.messagesSent || 0), Number(profStats.messagesSent || 0)),
      gifsSent: Math.max(Number(dbStats.gifsSent || 0), Number(profStats.gifsSent || 0)),
      cloudUploads: Math.max(Number(dbStats.cloudUploads || 0), Number(profStats.cloudUploads || 0)),
      p2pTransfers: Math.max(Number(dbStats.p2pTransfers || 0), Number(profStats.p2pTransfers || 0)),
      filesTransferred: Math.max(Number(dbStats.filesTransferred || 0), Number(profStats.filesTransferred || 0)),
      nightActions: Math.max(Number(dbStats.nightActions || 0), Number(profStats.nightActions || 0)),
      roomsJoinedOrCreated: Math.max(Number(dbStats.roomsJoinedOrCreated || 0), Number(profStats.roomsJoinedOrCreated || 0)),
      totalActions: Math.max(Number(dbStats.totalActions || 0), Number(profStats.totalActions || 0)),
      lastUpdatedAt: dbStats.lastUpdatedAt || profStats.lastUpdatedAt,
    };
  }, [liveUserDoc?.achievementStats, userProfile?.achievementStats]);

  const unlockedBadgeIds = useMemo(() => {
    const combinedRaw = Array.from(
      new Set([
        ...(Array.isArray(userProfile?.unlockedBadgeIds) ? userProfile.unlockedBadgeIds : []),
        ...(Array.isArray(liveUserDoc?.unlockedBadgeIds) ? liveUserDoc.unlockedBadgeIds : []),
      ])
    );
    return computeUnlockedBadgeIds({
      isDev,
      isWebAdmin,
      isVerified,
      unlockedBadgeIds: combinedRaw,
      stats: achievementStats,
    });
  }, [userProfile?.unlockedBadgeIds, liveUserDoc?.unlockedBadgeIds, isDev, isWebAdmin, isVerified, achievementStats]);

  const achievements100Progress = useMemo<Record<string, AchievementProgressOverride>>(() => {
    const dbMap =
      Number(liveUserDoc?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
        ? liveUserDoc?.achievements100Progress || {}
        : {};
    const profMap =
      Number((userProfile as any)?.achievements100Version || 0) >= ACHIEVEMENTS_100_BASELINE_VERSION
        ? userProfile?.achievements100Progress || {}
        : {};
    const keys = new Set([...Object.keys(dbMap), ...Object.keys(profMap)]);
    const merged: Record<string, AchievementProgressOverride> = {};
    keys.forEach((id) => {
      const a = dbMap[id];
      const b = profMap[id];
      const cur = Math.max(Number(a?.current || 0), Number(b?.current || 0));
      const unlockedAt = a?.unlockedAt || b?.unlockedAt || null;
      if (cur > 0 || unlockedAt) {
        merged[id] = { current: cur, unlockedAt };
      }
    });
    return merged;
  }, [liveUserDoc?.achievements100Progress, liveUserDoc?.achievements100Version, userProfile?.achievements100Progress, (userProfile as any)?.achievements100Version]);

  const { unlocked100Count, earned100Xp, achievementLevel } = useMemo(() => {
    const list = resolveAchievements100(achievements100Progress);
    let unlocked = 0;
    let xp = 0;
    for (const item of list) {
      if (item.isUnlocked) {
        unlocked += 1;
        xp += item.xp;
      }
    }
    return {
      unlocked100Count: unlocked,
      earned100Xp: xp,
      achievementLevel: computeAchievementLevel(xp),
    };
  }, [achievements100Progress]);

  // Listen to local activity unlock events immediately
  useEffect(() => {
    if (!uid) return;
    const unsub = registerAchievementUnlockListener((ev) => {
      if (ev.uid !== uid) return;
      if (!knownUnlockedRef.current.has(ev.badge.id)) {
        knownUnlockedRef.current.add(ev.badge.id);
        pushToastRef.current(ev.badge);
      }
      setLiveUserDoc((prev) => ({
        ...(prev || {}),
        achievementStats: ev.stats,
        unlockedBadgeIds: ev.unlockedBadgeIds,
      }));
    });
    return () => unsub();
  }, [uid]);

  // Subscribe to users/{uid} in real time with stable dependencies [uid, isDev]
  useEffect(() => {
    if (!uid) return;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        const data = snap.exists() ? (snap.data() as Record<string, any>) : {};
        setLiveUserDoc(data);

        const prof = userProfileRef.current;
        const authUser = currentUserRef.current;
        const nextIsWebAdmin = Boolean(data.isWebAdmin);
        const nextVerified = Boolean(
          data.isEmailVerified ||
            data.isPhoneVerified ||
            data.linkedEmail ||
            data.phone ||
            data.linkedPhone ||
            prof?.isEmailVerified ||
            prof?.isPhoneVerified ||
            prof?.linkedEmail ||
            prof?.phone ||
            prof?.linkedPhone ||
            (authUser?.email && !authUser.email.includes('@cloudsend.local') && !authUser.email.startsWith('guest_')) ||
            authUser?.phone
        );

        const nextUnlocked = computeUnlockedBadgeIds({
          isDev,
          isWebAdmin: nextIsWebAdmin,
          isVerified: nextVerified,
          unlockedBadgeIds: Array.isArray(data.unlockedBadgeIds) ? data.unlockedBadgeIds : [],
          stats: data.achievementStats || {},
        });

        const dbVersion = Number(data.achievements100Version || 0);
        const safe100Progress =
          dbVersion >= ACHIEVEMENTS_100_BASELINE_VERSION ? data.achievements100Progress || {} : {};

        seedAchievementMemoryCache(uid, {
          stats: data.achievementStats || {},
          unlockedBadgeIds: nextUnlocked,
          achievementUnlockedAt: data.achievementUnlockedAt || {},
          achievements100Progress: safe100Progress,
          achievements100Version: dbVersion,
          isDev,
          isWebAdmin: nextIsWebAdmin,
          isVerified: nextVerified,
        });

        // Initial hydration for this UID: quietly mark all unlocked badges as seen so reload never replays toasts
        if (hydratedUidRef.current !== uid) {
          hydratedUidRef.current = uid;
          const seen = readSeenBadgeToasts(uid);
          nextUnlocked.forEach((id) => seen.add(id));
          knownUnlockedRef.current = new Set(seen);
          seenToastIdsRef.current = seen;
          persistSeenBadgeToasts(uid, seen);
          prevWebAdminRef.current = nextIsWebAdmin;
          prevVerifiedRef.current = nextVerified;
          syncRetroactiveAchievements(uid, {
            isDev,
            isWebAdmin: nextIsWebAdmin,
            isVerified: nextVerified,
            stats: data.achievementStats || {},
            unlockedBadgeIds: nextUnlocked,
            achievements100Version: dbVersion,
          }).catch(() => {});
          return;
        }

        // If Owner revoked Web Admin, unequip if currently worn
        if (prevWebAdminRef.current === true && !nextIsWebAdmin) {
          knownUnlockedRef.current.delete('web_admin');
          seenToastIdsRef.current.delete('web_admin');
          persistSeenBadgeToasts(uid, seenToastIdsRef.current);
          if (settingsRef.current?.equippedBadgeId === 'web_admin') {
            updateSettingsRef.current({ equippedBadgeId: null }).catch(() => {});
          }
        }
        prevWebAdminRef.current = nextIsWebAdmin;

        // Detect newly unlocked badges during active session (never replay previously seen badges)
        for (const id of nextUnlocked) {
          if (!knownUnlockedRef.current.has(id)) {
            knownUnlockedRef.current.add(id);
            if (!seenToastIdsRef.current.has(id)) {
              const badge = getBadgeById(id);
              if (badge) {
                pushToastRef.current(badge);
              }
            }
          }
        }
      },
      (err) => {
        console.warn('Achievement listener notice:', err);
      }
    );

    return () => unsub();
  }, [uid, isDev]);

  // Only fire zero_trust toast on an actual live false -> true verification transition
  useEffect(() => {
    if (!uid || hydratedUidRef.current !== uid) return;
    const wasVerified = prevVerifiedRef.current;
    prevVerifiedRef.current = isVerified;
    if (wasVerified === false && isVerified && !knownUnlockedRef.current.has('zero_trust')) {
      knownUnlockedRef.current.add('zero_trust');
      const badge = getBadgeById('zero_trust');
      if (badge) pushToastRef.current(badge);
      syncRetroactiveAchievements(uid, {
        isDev,
        isWebAdmin,
        isVerified,
        stats: achievementStats,
        unlockedBadgeIds,
      }).catch(() => {});
    }
  }, [uid, isVerified, isDev, isWebAdmin, achievementStats, unlockedBadgeIds]);

  const equipFromToast = useCallback(
    async (badge: ProfileBadgeDef, toastId: string) => {
      const label = getBadgeLabel(badge, currentLang);
      await updateSettings({
        equippedBadgeId: badge.id,
        customBadgeText: label,
      });
      dismissToast(toastId);
    },
    [currentLang, updateSettings, dismissToast]
  );

  const value = useMemo<AchievementContextType>(
    () => ({
      unlockedBadgeIds,
      achievementStats,
      achievements100Progress,
      unlocked100Count,
      earned100Xp,
      achievementLevel,
      isWebAdmin,
      isVerified,
      isDev,
      toastQueue,
      dismissToast,
      equipFromToast,
    }),
    [unlockedBadgeIds, achievementStats, achievements100Progress, unlocked100Count, earned100Xp, achievementLevel, isWebAdmin, isVerified, isDev, toastQueue, dismissToast, equipFromToast]
  );

  return <AchievementContext.Provider value={value}>{children}</AchievementContext.Provider>;
};

export const useAchievements = (): AchievementContextType => {
  const ctx = useContext(AchievementContext);
  if (!ctx) {
    return {
      unlockedBadgeIds: [],
      achievementStats: {},
      achievements100Progress: {},
      unlocked100Count: 0,
      earned100Xp: 0,
      achievementLevel: computeAchievementLevel(0),
      isWebAdmin: false,
      isVerified: false,
      isDev: false,
      toastQueue: [],
      dismissToast: () => {},
      equipFromToast: async () => {},
    };
  }
  return ctx;
};
