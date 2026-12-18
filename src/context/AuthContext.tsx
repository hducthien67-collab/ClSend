import React, { createContext, useContext, useEffect, useState, useRef, useMemo } from 'react';
import { 
  onAuthStateChanged, 
  signInWithPopup,
  signInWithRedirect, 
  signOut,
  sendSignInLinkToEmail,
  AuthProvider as FirebaseAuthProvider,
  AuthCredential,
  FacebookAuthProvider,
  GithubAuthProvider,
  OAuthProvider,
  linkWithCredential,
  linkWithPopup,
  fetchSignInMethodsForEmail,
  updateProfile,
  getRedirectResult,
  getAdditionalUserInfo,
  signInWithSupabaseEmailPassword,
  signUpWithSupabaseEmailPassword,
  sendSupabaseEmailOtp,
  verifySupabaseEmailOtp,
  OAUTH_PROVIDER_LABELS,
  type SupportedOAuthProvider,
  User as FirebaseUser
} from '../supabase/authCompat';
import { 
  doc, 
  getDoc, 
  setDoc, 
  deleteDoc,
  collection,
  query,
  where,
  limit,
  getDocs,
  onSnapshot,
  serverTimestamp
} from '../supabase/firestoreCompat';
import {
  auth,
  db,
  googleProvider,
  facebookProvider,
  githubProvider,
  OAUTH_PROVIDERS_MAP,
  handleFirestoreError,
  OperationType,
} from '../supabase/config';
import { UserDevice, DeviceType, AppSettings, AppUser, LoginSession, EmailVerificationRecord, AuthProviderType } from '../types';
import { detectDeviceType, generateDefaultDeviceName, getRandomColor, isSmartTv, getRecommendedTvDpi, detectBrowserInfo, detectLocationInfo, fetchSpecificLocation } from '../utils/device';
import { getClientNetworkFingerprint, getCachedClientNetworkFingerprint } from '../utils/networkContext';
import { 
  CustomAuthAccount, 
  hashPassword, 
  getAccountKey,
  getEmailKey, 
  generateSalt, 
  generateUid,
  normalizePhoneNumber,
  sanitizeSocialAvatarUrl,
  convertAvatarUrlToDataUrl
} from '../utils/authHelper';
import { checkUserBanStatus, isRealEmail, isDevUser } from '../utils/devModeration';
import { canEquipBadge } from '../utils/badges';
import { snapVolumeStep } from '../utils/sound';
import { pickLang, getLocaleTag } from './LanguageContext';
import {
  SavedAccountEntry,
  readSavedAccounts,
  upsertSavedAccountFromSession,
  removeSavedAccountByUid,
} from '../utils/savedAccounts';
import { isFirestoreQuotaCooldownActive, markFirestoreWriteError } from '../utils/firestoreQuota';

const getActiveAppLang = (): string => {
  try {
    return typeof window !== 'undefined' ? (localStorage.getItem('app_language') || 'vi') : 'vi';
  } catch {
    return 'vi';
  }
};
const pickAuth = (vi: string, en: string, zh?: string): string =>
  pickLang(getActiveAppLang(), vi, en, zh);

interface AuthContextType {
  currentUser: AppUser | null;
  userProfile: UserDevice | null;
  settings: AppSettings;
  loading: boolean;
  loginWithGoogle: () => Promise<void>;
  loginWithFacebook: () => Promise<void>;
  loginWithGithub: () => Promise<void>;
  loginWithDiscord: () => Promise<void>;
  loginWithSpotify: () => Promise<void>;
  loginWithTwitch: () => Promise<void>;
  loginWithGitlab: () => Promise<void>;
  loginWithFigma: () => Promise<void>;
  loginWithBitbucket: () => Promise<void>;
  loginWithOAuthProvider: (provider: SupportedOAuthProvider) => Promise<void>;
  pendingCredentialLink: {
    email: string;
    providerLabel: string;
    suggestedProvider: SupportedOAuthProvider | null;
  } | null;
  confirmPendingCredentialLink: (existingProvider: SupportedOAuthProvider) => Promise<void>;
  clearPendingCredentialLink: () => void;
  loginWithEmail: (emailOrUsername: string, pass: string) => Promise<void>;
  loginWithAccount: (usernameOrEmail: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string, name: string, deviceName?: string) => Promise<void>;
  registerWithSupabaseEmail: (
    email: string,
    pass: string,
    displayName?: string,
    deviceName?: string
  ) => Promise<{ needsEmailConfirmation: boolean; email: string }>;
  sendSupabaseEmailMagicOrOtp: (targetEmail: string) => Promise<{ recipientEmail: string }>;
  verifySupabaseEmailOtpCode: (targetEmail: string, token: string) => Promise<void>;
  registerWithAccount: (
    dataOrUsername: string | {
      username: string;
      pass: string;
      email?: string;
      phone?: string;
      dob?: string;
      gender?: 'Nam' | 'Nữ' | 'Không Muốn Trả Lời' | string;
      deviceName?: string;
    },
    passArg?: string,
    extra?: {
      email?: string;
      phone?: string;
      dob?: string;
      gender?: 'Nam' | 'Nữ' | 'Không Muốn Trả Lời' | string;
      deviceName?: string;
    }
  ) => Promise<void>;
  loginAsGuest: (customDisplayName?: string, customDeviceName?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateSettings: (newSettings: Partial<AppSettings>) => Promise<void>;
  changePassword: (currentPass: string, newPass: string) => Promise<void>;
  updateDisplayName: (newDisplayName: string) => Promise<void>;
  linkEmail: (newEmail: string) => Promise<void>;
  linkPhoneNumber: (newPhone: string) => Promise<string>;
  sendEmailVerificationCode: (targetEmail: string) => Promise<{
    code: string;
    expiresAt: string;
    expiresTimestamp: number;
    emailMessage: string;
    recipientEmail: string;
    isRealSmtp?: boolean;
    serverMessage?: string | null;
  }>;
  verifyEmailCodeAndLink: (targetEmail: string, inputCode: string) => Promise<void>;
  sendEmailLoginOtp: (targetEmail: string, requiredUsername: string) => Promise<{
    recipientEmail: string;
    expiresTimestamp: number;
  }>;
  verifyEmailLoginOtp: (targetEmail: string, inputCode: string, requiredUsername: string) => Promise<void>;
  getLoginSessions: () => Promise<LoginSession[]>;
  logoutSession: (sessionId: string) => Promise<void>;
  logoutAllDevices: () => Promise<void>;
  syncGoogleProfilePhoto: () => Promise<string | null>;
  linkWithGoogleAccount: () => Promise<{ email: string; photoURL: string | null; displayName?: string | null } | null>;
  linkWithFacebookAccount: () => Promise<{ email: string; photoURL: string | null; displayName?: string | null } | null>;
  linkWithGithubAccount: () => Promise<{ email: string; photoURL: string | null; displayName?: string | null } | null>;
  updatePresence: (
    uid?: string,
    profile?: Partial<UserDevice>,
    options?: { force?: boolean; syncUserDoc?: boolean }
  ) => Promise<void>;
  loginWithSyncPayload: (payload: { userSession: AppUser; profileData: UserDevice; settings?: Partial<AppSettings> }) => Promise<void>;
  savedAccounts: SavedAccountEntry[];
  switchToSavedAccount: (uid: string) => Promise<void>;
  removeSavedAccount: (uid: string) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const getClientDeviceId = (): string => {
  if (typeof window === 'undefined') return 'server_node';
  let id = localStorage.getItem('cloudsend_client_device_id');
  if (!id) {
    id = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
    localStorage.setItem('cloudsend_client_device_id', id);
  }
  return id;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Restore session synchronously from localStorage to prevent UI flashing or logout on F5
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = localStorage.getItem('cloudsend_custom_session');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.uid) {
          return {
            ...parsed,
            photoURL: sanitizeSocialAvatarUrl(parsed.photoURL) || null,
          };
        }
      } catch {
        // fallback
      }
    }
    return null;
  });

  const [userProfile, setUserProfile] = useState<UserDevice | null>(() => {
    if (typeof window === 'undefined') return null;
    const savedProfile = localStorage.getItem('cloudsend_user_profile');
    if (savedProfile) {
      try {
        const parsed = JSON.parse(savedProfile);
        if (parsed?.uid) {
          return {
            ...parsed,
            customAvatarUrl: sanitizeSocialAvatarUrl(parsed.customAvatarUrl),
            avatarUrl: sanitizeSocialAvatarUrl(parsed.avatarUrl),
            photoURL: sanitizeSocialAvatarUrl(parsed.photoURL),
          };
        }
      } catch {
        // fallback
      }
    }
    return null;
  });

  // If a session already exists locally, do not block with full screen loading
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !localStorage.getItem('cloudsend_custom_session');
  });
  
  const currentUserRef = useRef<AppUser | null>(currentUser);
  const isLinkingAccountRef = useRef<boolean>(false);
  const isExplicitGoogleLoginRef = useRef<boolean>(false);
  const isSuppressingAuthListenerRef = useRef<boolean>(false);
  const pendingCredentialRef = useRef<{
    credential: AuthCredential;
    email: string;
    providerLabel: string;
  } | null>(null);
  const [pendingCredentialLink, setPendingCredentialLink] = useState<{
    email: string;
    providerLabel: string;
    suggestedProvider: SupportedOAuthProvider | null;
  } | null>(null);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Keep user profile persisted in localStorage
  const userProfileRef = useRef<UserDevice | null>(userProfile);
  useEffect(() => {
    userProfileRef.current = userProfile;
    if (userProfile) {
      try {
        localStorage.setItem('cloudsend_user_profile', JSON.stringify(userProfile));
      } catch {
        // ignore
      }
    }
  }, [userProfile]);

  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>(() => readSavedAccounts());

  useEffect(() => {
    if (!currentUser?.uid) return;
    const nextSaved = upsertSavedAccountFromSession(currentUser, userProfile);
    setSavedAccounts(nextSaved);
  }, [
    currentUser?.uid,
    currentUser?.displayName,
    currentUser?.email,
    currentUser?.photoURL,
    currentUser?.authProvider,
    currentUser?.linkedEmail,
    currentUser?.phone,
    currentUser?.linkedPhone,
    userProfile?.displayName,
    userProfile?.username,
    userProfile?.customAvatarUrl,
    userProfile?.avatarColor,
    userProfile?.authProvider,
  ]);

  // Keep role & achievement fields in userProfile synced live from Firestore (e.g. remote Web Admin promotion by Owner)
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) return;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, any>;
        setUserProfile((prev) => {
          if (!prev || prev.uid !== uid) return prev;
          const nextDisplayName = typeof data.displayName === 'string' && data.displayName.trim() ? data.displayName.trim() : prev.displayName;
          const nextDeviceName = typeof data.deviceName === 'string' && data.deviceName.trim() ? data.deviceName.trim() : prev.deviceName;
          const nextHasSetName = data.hasSetName !== undefined ? Boolean(data.hasSetName) : prev.hasSetName;
          const nextIsWebAdmin = Boolean(data.isWebAdmin);
          const nextGrantedBy = data.webAdminGrantedBy ?? prev.webAdminGrantedBy ?? null;
          const nextGrantedAt = data.webAdminGrantedAt ?? prev.webAdminGrantedAt ?? null;
          const nextUnlockedBadgeIds = Array.isArray(data.unlockedBadgeIds) ? data.unlockedBadgeIds : prev.unlockedBadgeIds;
          const nextAchievementStats = data.achievementStats ?? prev.achievementStats;
          const nextAchievementUnlockedAt = data.achievementUnlockedAt ?? prev.achievementUnlockedAt;
          const prevEquipped = prev.equippedBadgeId ?? null;
          const nextEquipped = !nextIsWebAdmin && prevEquipped === 'web_admin' ? null : (data.equippedBadgeId !== undefined ? data.equippedBadgeId : prevEquipped);

          if (nextDisplayName && currentUserRef.current?.uid === uid && currentUserRef.current.displayName !== nextDisplayName) {
            const syncedSession: AppUser = { ...currentUserRef.current, displayName: nextDisplayName };
            currentUserRef.current = syncedSession;
            setCurrentUser(syncedSession);
            try {
              localStorage.setItem('cloudsend_custom_session', JSON.stringify(syncedSession));
            } catch {}
          }

          const badgesUnchanged =
            prev.unlockedBadgeIds === nextUnlockedBadgeIds ||
            (Array.isArray(prev.unlockedBadgeIds) &&
              Array.isArray(nextUnlockedBadgeIds) &&
              prev.unlockedBadgeIds.length === nextUnlockedBadgeIds.length &&
              prev.unlockedBadgeIds.every((id, idx) => id === nextUnlockedBadgeIds[idx]));
          const statsUnchanged =
            prev.achievementStats === nextAchievementStats ||
            JSON.stringify(prev.achievementStats || null) === JSON.stringify(nextAchievementStats || null);
          const unlockedAtUnchanged =
            prev.achievementUnlockedAt === nextAchievementUnlockedAt ||
            JSON.stringify(prev.achievementUnlockedAt || null) === JSON.stringify(nextAchievementUnlockedAt || null);

          if (
            prev.displayName === nextDisplayName &&
            prev.deviceName === nextDeviceName &&
            Boolean(prev.hasSetName) === Boolean(nextHasSetName) &&
            Boolean(prev.isWebAdmin) === nextIsWebAdmin &&
            (prev.webAdminGrantedBy ?? null) === nextGrantedBy &&
            (prev.webAdminGrantedAt ?? null) === nextGrantedAt &&
            prevEquipped === nextEquipped &&
            badgesUnchanged &&
            statsUnchanged &&
            unlockedAtUnchanged
          ) {
            return prev;
          }

          return {
            ...prev,
            displayName: nextDisplayName,
            deviceName: nextDeviceName,
            hasSetName: nextHasSetName,
            isWebAdmin: nextIsWebAdmin,
            webAdminGrantedBy: nextGrantedBy,
            webAdminGrantedAt: nextGrantedAt,
            unlockedBadgeIds: nextUnlockedBadgeIds,
            achievementStats: nextAchievementStats,
            achievementUnlockedAt: nextAchievementUnlockedAt,
            equippedBadgeId: nextEquipped,
          };
        });
      },
      () => {}
    );
    return () => unsub();
  }, [currentUser?.uid]);

  const defaultDeviceType = detectDeviceType();
  const [settings, setSettings] = useState<AppSettings>(() => {
    const isTv = isSmartTv();
    const isTvStored = typeof window !== 'undefined' && localStorage.getItem('cloudsend_tv_mode') === 'true';
    const detected = detectDeviceType();
    const isTvEffective = isTv || isTvStored;
    const effectiveType: DeviceType = isTvEffective ? 'tv' : detected;
    const defaultDpi = isTvEffective ? getRecommendedTvDpi() : 1.0;

    const saved = typeof window !== 'undefined' ? localStorage.getItem('cloudsend_settings') : null;
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const tvActive = parsed.tvModeEnabled ?? isTvEffective;
        const currentType: DeviceType = tvActive ? 'tv' : detected;
        const cursorV2Migrated = (parsed.customCursorVersion ?? 1) >= 2;
        return {
          ...parsed,
          customAvatarUrl: sanitizeSocialAvatarUrl(parsed.customAvatarUrl),
          deviceType: currentType,
          tvModeEnabled: tvActive,
          tvDpiScale: parsed.tvDpiScale || (tvActive ? getRecommendedTvDpi() : 1.0),
          autoAccept: false,
          soundEnabled: parsed.soundEnabled ?? true,
          notifyFileTransfer: parsed.notifyFileTransfer ?? true,
          notifyChatMessages: parsed.notifyChatMessages ?? true,
          notifyWebAlerts: parsed.notifyWebAlerts ?? true,
          masterSoundVolume: snapVolumeStep(parsed.masterSoundVolume, 100),
          transferSoundVolume: snapVolumeStep(parsed.transferSoundVolume, 100),
          chatSoundVolume: snapVolumeStep(parsed.chatSoundVolume, 100),
          clickSoundVolume: snapVolumeStep(parsed.clickSoundVolume, 100),
          alertSoundVolume: snapVolumeStep(parsed.alertSoundVolume, 100),
          customCursorEnabled: parsed.customCursorEnabled ?? true,
          customCursorVersion: 2,
          customCursorPreset: cursorV2Migrated ? (parsed.customCursorPreset || 'original') : 'original',
          customCursorFill: cursorV2Migrated ? (parsed.customCursorFill || '#FFFFFF') : '#FFFFFF',
          customCursorStroke: cursorV2Migrated ? (parsed.customCursorStroke || '#2D3136') : '#2D3136',
          customCursorSize: parsed.customCursorSize || 'md',
          customCursorSizePx: parsed.customCursorSizePx ?? 28,
          customCursorStrokeWidth: parsed.customCursorStrokeWidth ?? 2.2,
          customCursorShadow: parsed.customCursorShadow ?? true,
          customCursorOpacity: parsed.customCursorOpacity ?? 1,
          customCursorImageUrl: parsed.customCursorImageUrl || undefined,
          customCursorHotspot: parsed.customCursorHotspot === 'center' ? 'center' : 'top-left',
        };
      } catch {
        // fallback
      }
    }
    return {
      deviceName: generateDefaultDeviceName(effectiveType),
      deviceType: effectiveType,
      avatarColor: getRandomColor(),
      autoAccept: false,
      soundEnabled: true,
      notifyFileTransfer: true,
      notifyChatMessages: true,
      notifyWebAlerts: true,
      masterSoundVolume: 100,
      transferSoundVolume: 100,
      chatSoundVolume: 100,
      clickSoundVolume: 100,
      alertSoundVolume: 100,
      tvModeEnabled: isTvEffective,
      tvDpiScale: defaultDpi,
      dpiScaleMode: isTvEffective ? 'tv_150' : 'auto',
      customCursorEnabled: true,
      customCursorVersion: 2,
      customCursorPreset: 'original',
      customCursorFill: '#FFFFFF',
      customCursorStroke: '#2D3136',
      customCursorSize: 'md',
      customCursorSizePx: 28,
      customCursorStrokeWidth: 2.2,
      customCursorShadow: true,
      customCursorOpacity: 1,
      customCursorHotspot: 'top-left',
    };
  });

  const settingsRef = useRef<AppSettings>(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Keep deviceType synchronized if window dimensions / hardware context changes
  useEffect(() => {
    const handleResize = () => {
      if (settingsRef.current.tvModeEnabled || isSmartTv()) {
        return; // Retain TV mode if enabled or on TV
      }
      const current = detectDeviceType();
      if (current !== settingsRef.current.deviceType) {
        setSettings(prev => ({ ...prev, deviceType: current }));
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const heartbeatTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPresenceWriteRef = useRef<{ uid: string; at: number }>({ uid: '', at: 0 });
  const presenceWriteInFlightRef = useRef<boolean>(false);
  const lastSessionRecordRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  useEffect(() => {
    localStorage.setItem('cloudsend_settings', JSON.stringify(settings));
  }, [settings]);

  // Handle Presence Heartbeat in Firestore using latest settings & real detected hardware
  const updatePresence = async (
    uid?: string,
    profile?: Partial<UserDevice>,
    options?: { force?: boolean; syncUserDoc?: boolean }
  ) => {
    const targetUid = uid || currentUserRef.current?.uid;
    if (!targetUid) return;

    const force = Boolean(options?.force);
    const now = Date.now();
    if (!force) {
      if (isFirestoreQuotaCooldownActive()) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (presenceWriteInFlightRef.current) return;
      if (
        lastPresenceWriteRef.current.uid === targetUid &&
        now - lastPresenceWriteRef.current.at < 55_000
      ) {
        return;
      }
    }

    lastPresenceWriteRef.current = { uid: targetUid, at: now };
    presenceWriteInFlightRef.current = true;
    try {
      const currentSettings = settingsRef.current;
      const currentHwType = currentSettings.deviceType || (isSmartTv() ? 'tv' : detectDeviceType());
      const currentUsr = currentUserRef.current;
      const avatarImg = sanitizeSocialAvatarUrl(
        currentSettings.customAvatarUrl || profile?.customAvatarUrl || currentUsr?.photoURL
      );
      const deviceId = getClientDeviceId();
      const connectCode = deviceId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
      const presenceKey = `${targetUid}_${deviceId}`;
      const presenceRef = doc(db, 'presence', presenceKey);
      const latestProfile = { ...(userProfileRef.current || {}), ...(profile || {}) };
      const rawBadgeId =
        profile && Object.prototype.hasOwnProperty.call(profile, 'equippedBadgeId')
          ? profile.equippedBadgeId
          : currentSettings.equippedBadgeId;
      const isVerifiedUser = Boolean(
        latestProfile.isEmailVerified ||
          latestProfile.isPhoneVerified ||
          latestProfile.linkedEmail ||
          latestProfile.phone ||
          latestProfile.linkedPhone ||
          (currentUsr?.email && !currentUsr.email.includes('@cloudsend.local') && !currentUsr.email.startsWith('guest_'))
      );
      const safeBadgeId = canEquipBadge(rawBadgeId, {
        isDev: isDevUser(currentUsr?.email),
        isWebAdmin: Boolean(latestProfile.isWebAdmin),
        isVerified: isVerifiedUser,
        unlockedBadgeIds: latestProfile.unlockedBadgeIds,
        stats: latestProfile.achievementStats,
      })
        ? (rawBadgeId || null)
        : null;
      const resolvedDisplayName = (
        profile?.displayName ||
        latestProfile.displayName ||
        currentUsr?.displayName ||
        currentUsr?.email?.split('@')[0] ||
        pickAuth('Người dùng', 'User', '用户')
      ).trim();
      const resolvedDeviceName = (
        currentSettings.deviceName ||
        profile?.deviceName ||
        latestProfile.deviceName ||
        pickAuth('Thiết bị', 'Device', '设备')
      ).trim();
      let netFp = getCachedClientNetworkFingerprint();
      if (!netFp.ipHash && !netFp.subnetHash) {
        netFp = await Promise.race([
          getClientNetworkFingerprint(),
          new Promise<{ ipHash: string; subnetHash: string; isPrivateLan: boolean }>((r) =>
            setTimeout(() => r({ ipHash: '', subnetHash: '', isPrivateLan: false }), 450)
          ),
        ]);
      }

      await setDoc(presenceRef, {
        uid: targetUid,
        deviceId,
        connectCode,
        displayName: resolvedDisplayName,
        deviceName: resolvedDeviceName,
        deviceType: currentHwType,
        avatarColor: currentSettings.avatarColor || profile?.avatarColor || '#10B981',
        customAvatarUrl: avatarImg || null,
        equippedBadgeId: safeBadgeId,
        isWebAdmin: Boolean(latestProfile.isWebAdmin),
        isVerified: isVerifiedUser,
        isGuest: targetUid.startsWith('guest_') || latestProfile.authProvider === 'guest',
        customBadgeText:
          profile && Object.prototype.hasOwnProperty.call(profile, 'customBadgeText')
            ? (profile.customBadgeText || null)
            : (currentSettings.customBadgeText || null),
        ipHash: netFp.ipHash || null,
        subnetHash: netFp.subnetHash || null,
        status: 'online',
        lastSeen: new Date().toISOString(),
        lastSeenMs: Date.now(),
        lastSeenServer: serverTimestamp(),
      }, { merge: true });

      // Only touch users/{uid} when explicitly requested (never on periodic 75s heartbeats)
      if (options?.syncUserDoc && !isFirestoreQuotaCooldownActive()) {
        const userDocRef = doc(db, 'users', targetUid);
        setDoc(userDocRef, {
          deviceType: currentHwType,
          lastSeen: new Date().toISOString(),
          lastActive: new Date().toISOString(),
          lastBrowser: detectBrowserInfo(),
          status: 'online',
        }, { merge: true }).catch((err) => {
          markFirestoreWriteError(err);
        });
      }
    } catch (err) {
      if (!markFirestoreWriteError(err)) {
        console.warn('Presence update error:', err);
      }
    } finally {
      presenceWriteInFlightRef.current = false;
    }
  };

  const removePresence = async (uid: string) => {
    if (isFirestoreQuotaCooldownActive()) return;
    try {
      const deviceId = getClientDeviceId();
      const presenceKey = `${uid}_${deviceId}`;
      const presenceRef = doc(db, 'presence', presenceKey);
      await deleteDoc(presenceRef).catch((err) => {
        markFirestoreWriteError(err);
      });
    } catch {
      // ignore
    }
  };

  const hydrateFirebaseUser = async (
    user: FirebaseUser,
    overrideResolvedAvatar?: string | null
  ) => {
    // Enforce Dev Ban Check on Firebase Auth (Email, UID, Phone)
    const normFirebasePhone = normalizePhoneNumber(user.phoneNumber);
    const banCheck = await checkUserBanStatus(user.email, user.uid, {
      phone: normFirebasePhone || null,
      linkedEmail: user.email || null,
    });
    if (banCheck.isBanned) {
      console.warn('User is banned by Dev:', banCheck.message);
      await signOut(auth);
      localStorage.removeItem('cloudsend_custom_session');
      localStorage.removeItem('cloudsend_user_profile');
      setCurrentUser(null);
      currentUserRef.current = null;
      setUserProfile(null);
      return;
    }

    // Detect Supabase Auth provider ('google' | 'facebook' | 'github' | 'discord' | 'spotify' | 'twitch' | 'gitlab' | 'figma' | 'bitbucket' | 'email' | 'phone')
    const rawProviderId = (user.providerData?.[0]?.providerId || '').toLowerCase();
    const detectedAuthProvider: AuthProviderType =
      rawProviderId === 'facebook.com' || rawProviderId === 'facebook'
        ? 'facebook'
        : rawProviderId === 'github.com' || rawProviderId === 'github'
        ? 'github'
        : rawProviderId === 'discord' || rawProviderId === 'discord.com'
        ? 'discord'
        : rawProviderId === 'spotify' || rawProviderId === 'spotify.com'
        ? 'spotify'
        : rawProviderId === 'twitch' || rawProviderId === 'twitch.tv'
        ? 'twitch'
        : rawProviderId === 'gitlab' || rawProviderId === 'gitlab.com'
        ? 'gitlab'
        : rawProviderId === 'figma' || rawProviderId === 'figma.com'
        ? 'figma'
        : rawProviderId === 'bitbucket' || rawProviderId === 'bitbucket.org'
        ? 'bitbucket'
        : rawProviderId === 'password' || rawProviderId === 'email'
        ? 'email'
        : rawProviderId === 'phone' || (!!normFirebasePhone && !user.email)
        ? 'phone'
        : 'google';

    // Keep each OAuth / Email provider strictly isolated to its own account UID
    // (never auto-merge sibling accounts or files just because they share an email address)
    const discoveredLinkedUids = new Set<string>();
    const cleanAuthEmail = (user.email || '').trim().toLowerCase();

    const fallbackEmail =
      cleanAuthEmail ||
      (normFirebasePhone
        ? `${normFirebasePhone.replace(/\+/g, '')}@phone.cloudsend.local`
        : `${user.uid}@cloudsend.local`);
    const fallbackDisplayName =
      user.displayName ||
      (cleanAuthEmail ? cleanAuthEmail.split('@')[0] : '') ||
      (normFirebasePhone ? `${pickAuth('Người dùng', 'User', '用户')} ${normFirebasePhone.slice(-4)}` : '') ||
      pickAuth('Người dùng', 'User', '用户');

    // Prefer any previously saved custom displayName for this uid so Google Auth never flashes the Google name
    let cachedCustomDisplayName = '';
    if (userProfileRef.current?.uid === user.uid && userProfileRef.current.displayName?.trim()) {
      cachedCustomDisplayName = userProfileRef.current.displayName.trim();
    } else if (typeof window !== 'undefined') {
      try {
        const savedProf = JSON.parse(localStorage.getItem('cloudsend_user_profile') || 'null');
        if (savedProf?.uid === user.uid && typeof savedProf.displayName === 'string' && savedProf.displayName.trim()) {
          cachedCustomDisplayName = savedProf.displayName.trim();
        } else {
          const savedSess = JSON.parse(localStorage.getItem('cloudsend_custom_session') || 'null');
          if (savedSess?.uid === user.uid && typeof savedSess.displayName === 'string' && savedSess.displayName.trim()) {
            cachedCustomDisplayName = savedSess.displayName.trim();
          }
        }
      } catch {}
    }

    const rawProviderAvatar = sanitizeSocialAvatarUrl(
      overrideResolvedAvatar ??
        (user.photoURL ||
          user.providerData?.find((p) => Boolean(p?.photoURL))?.photoURL)
    );

    const appUser: AppUser = {
      uid: user.uid,
      email: user.email || fallbackEmail,
      displayName: cachedCustomDisplayName || fallbackDisplayName,
      photoURL: rawProviderAvatar || null,
      authProvider: detectedAuthProvider,
      linkedEmail: cleanAuthEmail || undefined,
      phone: normFirebasePhone || user.phoneNumber || undefined,
      linkedPhone: normFirebasePhone || user.phoneNumber || undefined,
      linkedUids: Array.from(discoveredLinkedUids),
    };
    setCurrentUser(appUser);
    currentUserRef.current = appUser;
    localStorage.setItem('cloudsend_custom_session', JSON.stringify(appUser));

    try {
      const userDocRef = doc(db, 'users', user.uid);
      let userDocSnap;
      try {
        userDocSnap = await getDoc(userDocRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }

      let profileData: UserDevice;
      const providerAvatar = rawProviderAvatar;
      const nowIso = new Date().toISOString();
      if (userDocSnap && userDocSnap.exists()) {
        profileData = userDocSnap.data() as UserDevice;
        const canonicalDisplayName =
          (typeof profileData.displayName === 'string' && profileData.displayName.trim()) ||
          cachedCustomDisplayName ||
          fallbackDisplayName;
        profileData.displayName = canonicalDisplayName;
        const mergedUids = Array.from(new Set([
          ...(profileData.linkedUids || []),
          ...Array.from(discoveredLinkedUids),
        ]));
        profileData.linkedUids = mergedUids;
        profileData.authProvider = detectedAuthProvider;
        if (cleanAuthEmail) {
          profileData.linkedEmail = profileData.linkedEmail || cleanAuthEmail;
          profileData.isEmailVerified = profileData.isEmailVerified ?? Boolean(user.emailVerified);
        }
        if (normFirebasePhone) {
          profileData.phone = profileData.phone || normFirebasePhone;
          profileData.linkedPhone = profileData.linkedPhone || normFirebasePhone;
          profileData.phoneNumber = profileData.phoneNumber || user.phoneNumber || normFirebasePhone;
          profileData.isPhoneVerified = true;
        }
        const cleanExistingCustom = sanitizeSocialAvatarUrl(profileData.customAvatarUrl);
        const cleanExistingAvatar = sanitizeSocialAvatarUrl(profileData.avatarUrl);
        const cleanExistingPhoto = sanitizeSocialAvatarUrl(profileData.photoURL);
        const isPermanentLocalAvatar = Boolean(cleanExistingCustom?.startsWith('data:image/'));
        const effectiveAvatar =
          overrideResolvedAvatar !== undefined
            ? sanitizeSocialAvatarUrl(overrideResolvedAvatar) ||
              (isPermanentLocalAvatar ? cleanExistingCustom : cleanExistingCustom || cleanExistingAvatar)
            : isPermanentLocalAvatar
            ? cleanExistingCustom
            : (providerAvatar || cleanExistingCustom || cleanExistingAvatar || cleanExistingPhoto);

        profileData.customAvatarUrl = effectiveAvatar || undefined;
        profileData.avatarUrl = effectiveAvatar || undefined;
        profileData.photoURL = effectiveAvatar || undefined;

        let shouldSyncAppUser = false;
        if (canonicalDisplayName && appUser.displayName !== canonicalDisplayName) {
          appUser.displayName = canonicalDisplayName;
          shouldSyncAppUser = true;
        }
        if (effectiveAvatar && appUser.photoURL !== effectiveAvatar) {
          appUser.photoURL = effectiveAvatar;
          shouldSyncAppUser = true;
        }
        if (shouldSyncAppUser) {
          setCurrentUser({ ...appUser });
          currentUserRef.current = { ...appUser };
          localStorage.setItem('cloudsend_custom_session', JSON.stringify(appUser));
        }

        const updatePatch: Record<string, any> = {
          authProvider: detectedAuthProvider,
          lastBrowser: detectBrowserInfo(),
          lastSeen: nowIso,
          customAvatarUrl: effectiveAvatar || null,
          avatarUrl: effectiveAvatar || null,
          photoURL: effectiveAvatar || null,
          linkedUids: mergedUids,
        };
        if (detectedAuthProvider === 'facebook') updatePatch.facebookUid = user.uid;
        if (detectedAuthProvider === 'github') updatePatch.githubUid = user.uid;
        if (detectedAuthProvider === 'google') updatePatch.googleUid = user.uid;
        if (detectedAuthProvider === 'discord') updatePatch.discordUid = user.uid;
        if (detectedAuthProvider === 'spotify') updatePatch.spotifyUid = user.uid;
        if (detectedAuthProvider === 'twitch') updatePatch.twitchUid = user.uid;
        if (detectedAuthProvider === 'gitlab') updatePatch.gitlabUid = user.uid;
        if (detectedAuthProvider === 'figma') updatePatch.figmaUid = user.uid;
        if (detectedAuthProvider === 'bitbucket') updatePatch.bitbucketUid = user.uid;
        if (normFirebasePhone) {
          updatePatch.phone = profileData.phone;
          updatePatch.linkedPhone = profileData.linkedPhone;
          updatePatch.phoneNumber = profileData.phoneNumber;
          updatePatch.isPhoneVerified = true;
        }
        setDoc(userDocRef, updatePatch, { merge: true }).catch(() => {});
        if (mergedUids.length > 0) {
          appUser.linkedUids = mergedUids;
          localStorage.setItem('cloudsend_custom_session', JSON.stringify(appUser));
        }
        setSettings((prev) => ({
          ...prev,
          deviceName: profileData.deviceName || prev.deviceName,
          deviceType: detectDeviceType(),
          avatarColor: profileData.avatarColor || prev.avatarColor,
          customAvatarUrl: effectiveAvatar || undefined,
          bannerUrl: profileData.bannerUrl ?? prev.bannerUrl,
          customBio: profileData.customBio ?? prev.customBio,
          customBadgeText: profileData.customBadgeText ?? prev.customBadgeText,
          equippedBadgeId: profileData.equippedBadgeId !== undefined ? profileData.equippedBadgeId : prev.equippedBadgeId,
        }));
      } else {
        profileData = {
          uid: user.uid,
          email: user.email || fallbackEmail,
          ...(cleanAuthEmail ? { linkedEmail: cleanAuthEmail, isEmailVerified: Boolean(user.emailVerified) } : {}),
          ...(normFirebasePhone
            ? {
                phone: normFirebasePhone,
                linkedPhone: normFirebasePhone,
                phoneNumber: user.phoneNumber || normFirebasePhone,
                isPhoneVerified: true,
              }
            : {}),
          ...(detectedAuthProvider === 'google' ? { googleUid: user.uid } : {}),
          ...(detectedAuthProvider === 'facebook' ? { facebookUid: user.uid } : {}),
          ...(detectedAuthProvider === 'github' ? { githubUid: user.uid } : {}),
          ...(detectedAuthProvider === 'discord' ? { discordUid: user.uid } : {}),
          ...(detectedAuthProvider === 'spotify' ? { spotifyUid: user.uid } : {}),
          ...(detectedAuthProvider === 'twitch' ? { twitchUid: user.uid } : {}),
          ...(detectedAuthProvider === 'gitlab' ? { gitlabUid: user.uid } : {}),
          ...(detectedAuthProvider === 'figma' ? { figmaUid: user.uid } : {}),
          ...(detectedAuthProvider === 'bitbucket' ? { bitbucketUid: user.uid } : {}),
          authProvider: detectedAuthProvider,
          lastBrowser: detectBrowserInfo(),
          linkedUids: Array.from(discoveredLinkedUids),
          displayName: fallbackDisplayName,
          deviceName: settingsRef.current.deviceName,
          deviceType: detectDeviceType(),
          avatarColor: settingsRef.current.avatarColor,
          ...(providerAvatar ? {
            customAvatarUrl: providerAvatar,
            avatarUrl: providerAvatar,
            photoURL: providerAvatar,
          } : {}),
          createdAt: nowIso,
          lastSeen: nowIso,
        };
        try {
          await setDoc(userDocRef, profileData);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        }
        setSettings((prev) => ({
          ...prev,
          customAvatarUrl: providerAvatar || undefined,
          bannerUrl: undefined,
          customBio: undefined,
          customBadgeText: undefined,
          equippedBadgeId: null,
        }));
      }

      userProfileRef.current = profileData;
      setUserProfile(profileData);
      localStorage.setItem('cloudsend_user_profile', JSON.stringify(profileData));
      await updatePresence(user.uid, profileData);
    } catch (error) {
      console.error('Error fetching user profile:', error);
      await updatePresence(user.uid);
    }
  };

  useEffect(() => {
    let isMounted = true;

    // Immediately announce presence if user is restored from localStorage
    if (currentUser?.uid) {
      updatePresence(currentUser.uid, userProfile || undefined);
    }

    // Handle redirect-based OAuth results (e.g. when popup was blocked on mobile/PWA)
    getRedirectResult(auth)
      .then(async (redirectRes) => {
        if (redirectRes?.user) {
          const fbCred =
            FacebookAuthProvider.credentialFromResult(redirectRes) ||
            OAuthProvider.credentialFromResult(redirectRes);
          if (fbCred?.accessToken || redirectRes.user.providerData?.[0]?.providerId === 'facebook.com') {
            isSuppressingAuthListenerRef.current = true;
            try {
              const additionalInfo = getAdditionalUserInfo(redirectRes);
              const resolvedFb = await resolveFacebookAvatarFromAuth(
                redirectRes.user,
                (fbCred as any)?.accessToken,
                additionalInfo?.profile as Record<string, any> | undefined
              );
              await hydrateFirebaseUser(redirectRes.user, resolvedFb);
            } finally {
              isSuppressingAuthListenerRef.current = false;
            }
          }
        }
      })
      .catch(() => {});

    // Listen to Electron desktop Google login IPC bridge
    if (typeof window !== 'undefined' && (window as any).electronAPI?.onGoogleLogin) {
      (window as any).electronAPI.onGoogleLogin(async (data: { uid: string; email: string; displayName: string; photoURL: string }) => {
        if (data && data.uid) {
          let existingProfile: UserDevice | null = null;
          try {
            const snap = await getDoc(doc(db, 'users', data.uid));
            if (snap.exists()) {
              existingProfile = snap.data() as UserDevice;
            }
          } catch {}

          const resolvedName =
            existingProfile?.displayName?.trim() ||
            data.displayName ||
            data.email?.split('@')[0] ||
            pickAuth('Người dùng Google', 'Google User', 'Google 用户');
          const resolvedAvatar =
            existingProfile?.customAvatarUrl ||
            data.photoURL ||
            undefined;

          const appUser: AppUser = {
            uid: data.uid,
            email: data.email || `${data.uid}@cloudsend.local`,
            displayName: resolvedName,
            photoURL: resolvedAvatar || null,
          };
          setCurrentUser(appUser);
          currentUserRef.current = appUser;
          localStorage.setItem('cloudsend_custom_session', JSON.stringify(appUser));

          const profileData: UserDevice = {
            ...(existingProfile || {
              uid: data.uid,
              email: data.email || '',
              deviceType: detectDeviceType(),
              avatarColor: settingsRef.current.avatarColor,
              createdAt: new Date().toISOString(),
            }),
            displayName: resolvedName,
            deviceName: existingProfile?.deviceName || settingsRef.current.deviceName,
            customAvatarUrl: resolvedAvatar,
          };
          userProfileRef.current = profileData;
          setUserProfile(profileData);
          localStorage.setItem('cloudsend_user_profile', JSON.stringify(profileData));
          if (resolvedAvatar) {
            setSettings(prev => ({ ...prev, customAvatarUrl: resolvedAvatar }));
          }

          try {
            await setDoc(doc(db, 'users', data.uid), profileData, { merge: true });
          } catch {}

          await updatePresence(data.uid, profileData);
          if (isMounted) setLoading(false);
        }
      });
    }

    const restoreCustomSession = async () => {
      const saved = localStorage.getItem('cloudsend_custom_session');
      if (saved) {
        try {
          const session: AppUser = JSON.parse(saved);
          if (session && session.uid) {
            // Check if user (or any synced email/phone/linked UID) is currently banned
            const banCheck = await checkUserBanStatus(session.email, session.uid, {
              phone: session.phone || session.linkedPhone,
              linkedEmail: session.linkedEmail,
              linkedUids: session.linkedUids,
            });
            if (banCheck.isBanned) {
              localStorage.removeItem('cloudsend_custom_session');
              localStorage.removeItem('cloudsend_user_profile');
              setCurrentUser(null);
              currentUserRef.current = null;
              setUserProfile(null);
              if (isMounted) setLoading(false);
              return;
            }

            if (!isMounted) return;
            setCurrentUser(session);
            currentUserRef.current = session;
            
            try {
              const userDocSnap = await getDoc(doc(db, 'users', session.uid));
              if (userDocSnap.exists() && isMounted) {
                const profileData = userDocSnap.data() as UserDevice;
                // Re-verify ban after loading latest phone / linkedEmail from Firestore
                const freshBanCheck = await checkUserBanStatus(profileData.email, session.uid, {
                  phone: profileData.phone || profileData.linkedPhone || profileData.phoneNumber,
                  linkedEmail: profileData.linkedEmail,
                  linkedUids: profileData.linkedUids,
                });
                if (freshBanCheck.isBanned) {
                  localStorage.removeItem('cloudsend_custom_session');
                  localStorage.removeItem('cloudsend_user_profile');
                  setCurrentUser(null);
                  currentUserRef.current = null;
                  setUserProfile(null);
                  if (isMounted) setLoading(false);
                  return;
                }

                userProfileRef.current = profileData;
                setUserProfile(profileData);
                localStorage.setItem('cloudsend_user_profile', JSON.stringify(profileData));
                // Merge latest linkedEmail / phone / linkedUids / displayName from Firestore into active session
                const mergedLinkedUids = Array.from(new Set([
                  ...(session.linkedUids || []),
                  ...(profileData.linkedUids || []),
                ].filter(Boolean)));
                const enrichedSession: AppUser = {
                  ...session,
                  displayName: profileData.displayName || session.displayName,
                  email: profileData.linkedEmail || profileData.email || session.email,
                  linkedEmail: profileData.linkedEmail || session.linkedEmail,
                  phone: profileData.phone || profileData.linkedPhone || session.phone,
                  linkedPhone: profileData.linkedPhone || profileData.phone || session.linkedPhone,
                  linkedUids: mergedLinkedUids.length > 0 ? mergedLinkedUids : session.linkedUids,
                };
                setCurrentUser(enrichedSession);
                currentUserRef.current = enrichedSession;
                localStorage.setItem('cloudsend_custom_session', JSON.stringify(enrichedSession));

                const hasLocalSettings = Boolean(localStorage.getItem('cloudsend_settings'));
                if (!hasLocalSettings && profileData.deviceName) {
                  setSettings((prev) => ({
                    ...prev,
                    deviceName: profileData.deviceName,
                    deviceType: detectDeviceType(),
                    avatarColor: profileData.avatarColor || prev.avatarColor,
                    equippedBadgeId: profileData.equippedBadgeId !== undefined ? profileData.equippedBadgeId : prev.equippedBadgeId,
                    customBadgeText: profileData.customBadgeText ?? prev.customBadgeText,
                  }));
                } else if (profileData.equippedBadgeId !== undefined) {
                  setSettings((prev) => ({
                    ...prev,
                    equippedBadgeId: profileData.equippedBadgeId ?? null,
                  }));
                }
                await updatePresence(session.uid, profileData);
              } else {
                // User document not found in Firestore yet, announce with current session
                await updatePresence(session.uid);
              }
            } catch (err) {
              console.warn('Could not refresh custom session profile from firestore:', err);
              await updatePresence(session.uid);
            }
          }
        } catch {
          localStorage.removeItem('cloudsend_custom_session');
        }
      }
    };

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (isLinkingAccountRef.current || isSuppressingAuthListenerRef.current) {
        // Account linking or explicit account switch is running - do not overwrite
        return;
      }

      if (user) {
        if (typeof window !== 'undefined' && window.location.search.includes('desktopAuth=true')) {
          window.location.href = `/auth-success?uid=${encodeURIComponent(user.uid)}&email=${encodeURIComponent(user.email || '')}&displayName=${encodeURIComponent(user.displayName || '')}&photoURL=${encodeURIComponent(user.photoURL || '')}`;
          return;
        }

        // Prevent a residual Firebase Auth Google session on this Chrome profile from hijacking
        // an explicitly logged-in ClSend custom account!
        if (!isExplicitGoogleLoginRef.current) {
          const savedRaw = localStorage.getItem('cloudsend_custom_session');
          if (savedRaw) {
            try {
              const savedSession: AppUser = JSON.parse(savedRaw);
              if (
                savedSession?.uid &&
                (
                  savedSession.uid !== user.uid ||
                  savedSession.authProvider === 'account' ||
                  savedSession.authProvider === 'sync' ||
                  savedSession.uid.startsWith('u_')
                )
              ) {
                await restoreCustomSession();
                if (isMounted) setLoading(false);
                return;
              }
            } catch {}
          }
        }

        await hydrateFirebaseUser(user);
      } else {
        // No Firebase Auth user, restore custom session from localStorage
        await restoreCustomSession();
      }

      if (isMounted) {
        setLoading(false);
      }
    });

    // Presence Heartbeat loop: ping every 75s when visible (well within 3-minute / 180,000ms lifetime window)
    if (heartbeatTimer.current) clearInterval(heartbeatTimer.current);
    heartbeatTimer.current = setInterval(() => {
      if (
        currentUserRef.current &&
        (typeof document === 'undefined' || !document.hidden) &&
        !isFirestoreQuotaCooldownActive()
      ) {
        updatePresence(currentUserRef.current.uid);
      }
    }, 75000);

    const handleVisibilityChange = () => {
      if (currentUserRef.current && typeof document !== 'undefined' && !document.hidden) {
        updatePresence(currentUserRef.current.uid);
      }
    };
    const handleFocus = () => {
      if (currentUserRef.current) {
        updatePresence(currentUserRef.current.uid);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    // Lưu ý: Chuẩn Facebook giữ thời gian sống 3 phút (180.000ms).
    // Không xóa presence tức thì khi tải lại trang / chuyển tab để duy trì trạng thái online 3 phút
    // Chỉ khi quá 3 phút không có heartbeat/phản hồi từ client thì các máy khác mới coi là offline.

    return () => {
      isMounted = false;
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
      if (heartbeatTimer.current) clearInterval(heartbeatTimer.current);
    };
  }, []);

  const resolveFacebookAvatarFromAuth = async (
    fbUser: FirebaseUser,
    accessToken?: string | null,
    additionalProfile?: Record<string, any>
  ): Promise<string | null> => {
    let cdnUrl: string | null = null;
    let isSilhouette = false;

    // 1. Check Firebase-provided additionalUserInfo.profile.picture.data first
    const infoPic = additionalProfile?.picture?.data;
    if (infoPic?.is_silhouette === true) {
      isSilhouette = true;
    } else if (infoPic?.url && !String(infoPic.url).includes('static.xx.fbcdn.net/rsrc.php')) {
      cdnUrl = String(infoPic.url);
    }

    if (accessToken) {
      // 2. Primary Graph API /me?fields=picture query
      if (!cdnUrl && !isSilhouette) {
        try {
          const meResp = await fetch(
            `https://graph.facebook.com/v19.0/me?fields=id,name,picture.type(large).width(256).height(256)&access_token=${encodeURIComponent(accessToken)}`
          );
          if (meResp.ok) {
            const meJson = await meResp.json();
            const picData = meJson?.picture?.data;
            if (picData?.is_silhouette === true) {
              isSilhouette = true;
            } else if (picData?.url) {
              cdnUrl = String(picData.url);
            }
          }
        } catch {}
      }

      // 3. Fallback /me/picture?redirect=false query if needed
      if (!cdnUrl && !isSilhouette) {
        try {
          const picResp = await fetch(
            `https://graph.facebook.com/me/picture?type=large&width=256&height=256&redirect=false&access_token=${encodeURIComponent(accessToken)}`
          );
          if (picResp.ok) {
            const picJson = await picResp.json();
            if (picJson?.data?.is_silhouette === true) {
              isSilhouette = true;
            } else if (picJson?.data?.url) {
              cdnUrl = String(picJson.data.url);
            }
          }
        } catch {}
      }

      // 4. Direct authenticated picture stream fallback (token-bearing URL)
      if (!cdnUrl && !isSilhouette) {
        const fbProviderUid = fbUser.providerData?.find((p) => p?.providerId === 'facebook.com')?.uid || 'me';
        cdnUrl = `https://graph.facebook.com/${encodeURIComponent(fbProviderUid)}/picture?type=large&width=256&height=256&access_token=${encodeURIComponent(accessToken)}`;
      }
    }

    // 5. Fallback to non-silhouette photoURL provided on Firebase user/providerData if available
    if (!cdnUrl && !isSilhouette) {
      cdnUrl =
        sanitizeSocialAvatarUrl(
          fbUser.photoURL ||
            fbUser.providerData?.find((p) => p?.providerId === 'facebook.com')?.photoURL
        ) || null;
    }

    if (isSilhouette || !cdnUrl) {
      return null;
    }

    const permanentDataUrl = await convertAvatarUrlToDataUrl(cdnUrl);
    if (/^https?:\/\//i.test(cdnUrl) && cdnUrl.length < 1800) {
      await updateProfile(fbUser, { photoURL: cdnUrl }).catch(() => {});
    }
    return permanentDataUrl || sanitizeSocialAvatarUrl(cdnUrl) || null;
  };

  const loginWithFirebaseProvider = async (
    provider: FirebaseAuthProvider,
    providerLabel: string
  ) => {
    isExplicitGoogleLoginRef.current = true;
    isSuppressingAuthListenerRef.current = true;
    try {
      const res = await signInWithPopup(auth, provider);
      if (res.user) {
        const normPhone = normalizePhoneNumber(res.user.phoneNumber);
        const banCheck = await checkUserBanStatus(res.user.email, res.user.uid, {
          phone: normPhone || null,
          linkedEmail: res.user.email || null,
        });
        if (banCheck.isBanned) {
          await signOut(auth);
          throw new Error(banCheck.message || pickAuth('Tài khoản của bạn đã bị DEV cấm tham gia hệ thống.', 'Your account has been banned by DEV from using the system.', '您的账号已被 DEV 禁止使用本系统。'));
        }

        let resolvedOverrideAvatar: string | null | undefined = undefined;
        if (providerLabel === 'Facebook') {
          const fbCred =
            FacebookAuthProvider.credentialFromResult(res) ||
            OAuthProvider.credentialFromResult(res);
          const additionalInfo = getAdditionalUserInfo(res);
          resolvedOverrideAvatar = await resolveFacebookAvatarFromAuth(
            res.user,
            (fbCred as any)?.accessToken,
            additionalInfo?.profile as Record<string, any> | undefined
          );
        }

        await hydrateFirebaseUser(res.user, resolvedOverrideAvatar);
      }
    } catch (error: any) {
      if (error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request') {
        console.info(`${providerLabel} Sign-In popup was closed by user.`);
        throw error;
      }
      if (error?.code === 'auth/popup-blocked') {
        const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
        if (isInIframe) {
          throw error;
        }
        console.warn(`${providerLabel} popup blocked, falling back to signInWithRedirect...`);
        await signInWithRedirect(auth, provider);
        return;
      }
      if (error?.code === 'auth/account-exists-with-different-credential') {
        const pendingCred =
          FacebookAuthProvider.credentialFromError(error) ||
          GithubAuthProvider.credentialFromError(error) ||
          OAuthProvider.credentialFromError(error);
        const conflictEmail = (error?.customData?.email as string) || '';
        let suggestedProvider: SupportedOAuthProvider | null =
          providerLabel === 'Google' ? 'facebook' : 'google';
        if (conflictEmail) {
          try {
            const methods = await fetchSignInMethodsForEmail(auth, conflictEmail);
            if (methods.includes('google.com')) suggestedProvider = 'google';
            else if (methods.includes('github.com')) suggestedProvider = 'github';
            else if (methods.includes('facebook.com')) suggestedProvider = 'facebook';
          } catch {}
        }
        if (pendingCred) {
          pendingCredentialRef.current = {
            credential: pendingCred,
            email: conflictEmail,
            providerLabel,
          };
          setPendingCredentialLink({
            email: conflictEmail,
            providerLabel,
            suggestedProvider,
          });
        }
      }
      console.warn(`${providerLabel} Sign-In notice:`, error?.message || error);
      throw error;
    } finally {
      isSuppressingAuthListenerRef.current = false;
      setTimeout(() => {
        isExplicitGoogleLoginRef.current = false;
      }, 1500);
    }
  };

  const clearPendingCredentialLink = () => {
    pendingCredentialRef.current = null;
    setPendingCredentialLink(null);
  };

  const confirmPendingCredentialLink = async (existingProvider: SupportedOAuthProvider) => {
    const pending = pendingCredentialRef.current;
    const targetProvider = OAUTH_PROVIDERS_MAP[existingProvider] || googleProvider;

    isExplicitGoogleLoginRef.current = true;
    try {
      const res = await signInWithPopup(auth, targetProvider);
      if (res.user && pending?.credential) {
        try {
          await linkWithCredential(res.user, pending.credential);
        } catch (linkErr: any) {
          if (linkErr?.code !== 'auth/provider-already-linked') {
            throw linkErr;
          }
        }
        try {
          const providerPatch: Record<string, any> = {};
          if (pending.providerLabel === 'Facebook') providerPatch.facebookUid = res.user.uid;
          if (pending.providerLabel === 'GitHub') providerPatch.githubUid = res.user.uid;
          if (pending.providerLabel === 'Google') providerPatch.googleUid = res.user.uid;
          if (pending.providerLabel === 'Discord') providerPatch.discordUid = res.user.uid;
          if (pending.providerLabel === 'Spotify') providerPatch.spotifyUid = res.user.uid;
          if (pending.providerLabel === 'Twitch') providerPatch.twitchUid = res.user.uid;
          if (pending.providerLabel === 'GitLab') providerPatch.gitlabUid = res.user.uid;
          if (pending.providerLabel === 'Figma') providerPatch.figmaUid = res.user.uid;
          if (pending.providerLabel === 'Bitbucket') providerPatch.bitbucketUid = res.user.uid;
          if (Object.keys(providerPatch).length > 0) {
            await setDoc(doc(db, 'users', res.user.uid), providerPatch, { merge: true }).catch(() => {});
          }
        } catch {}
      }
      clearPendingCredentialLink();
    } finally {
      setTimeout(() => {
        isExplicitGoogleLoginRef.current = false;
      }, 1500);
    }
  };

  const loginWithOAuthProvider = async (providerId: SupportedOAuthProvider) => {
    const providerInstance = OAUTH_PROVIDERS_MAP[providerId] || googleProvider;
    const label = OAUTH_PROVIDER_LABELS[providerId] || providerId;
    return loginWithFirebaseProvider(providerInstance, label);
  };

  const loginWithGoogle = async () => loginWithOAuthProvider('google');
  const loginWithFacebook = async () => loginWithOAuthProvider('facebook');
  const loginWithGithub = async () => loginWithOAuthProvider('github');
  const loginWithDiscord = async () => loginWithOAuthProvider('discord');
  const loginWithSpotify = async () => loginWithOAuthProvider('spotify');
  const loginWithTwitch = async () => loginWithOAuthProvider('twitch');
  const loginWithGitlab = async () => loginWithOAuthProvider('gitlab');
  const loginWithFigma = async () => loginWithOAuthProvider('figma');
  const loginWithBitbucket = async () => loginWithOAuthProvider('bitbucket');

  const loginWithAccount = async (usernameOrEmail: string, pass: string) => {
    const cleanIdentifier = usernameOrEmail.trim();
    if (!cleanIdentifier) {
      throw new Error(pickAuth('Vui lòng nhập tên tài khoản hoặc Email.', 'Please enter your username or email.', '请输入用户名或邮箱。'));
    }
    if (!pass) {
      throw new Error(pickAuth('Vui lòng nhập mật khẩu tài khoản.', 'Please enter your account password.', '请输入账号密码。'));
    }

    const normalized = cleanIdentifier.toLowerCase();
    const normPhone = normalizePhoneNumber(cleanIdentifier);

    // Check ban status by identifier (email or phone) first
    const banCheck = await checkUserBanStatus(normalized.includes('@') ? normalized : null, null, {
      phone: normPhone || null,
    });
    if (banCheck.isBanned) {
      throw new Error(banCheck.message || pickAuth('Tài khoản này đã bị DEV cấm đăng nhập.', 'This account has been banned by DEV.', '此账号已被 DEV 禁止登录。'));
    }

    const accountKey = await getAccountKey(normalized);
    const accountRef = doc(db, 'accounts', accountKey);
    let accountSnap: any = await getDoc(accountRef);

    // Fallback lookup by linkedEmail or email if user logs in using their linked Gmail/email
    if (!accountSnap.exists() && normalized.includes('@')) {
      try {
        const [byLinkedEmail, byEmail] = await Promise.all([
          getDocs(query(collection(db, 'accounts'), where('linkedEmail', '==', normalized))),
          getDocs(query(collection(db, 'accounts'), where('email', '==', normalized))),
        ]);
        if (!byLinkedEmail.empty) {
          accountSnap = byLinkedEmail.docs[0];
        } else if (!byEmail.empty) {
          accountSnap = byEmail.docs[0];
        }
      } catch {}
    }

    // Fallback lookup by normalized phone number if user logs in with Phone Number
    if (!accountSnap.exists() && normPhone) {
      try {
        const [byPhone, byLinkedPhone] = await Promise.all([
          getDocs(query(collection(db, 'accounts'), where('phone', '==', normPhone))),
          getDocs(query(collection(db, 'accounts'), where('linkedPhone', '==', normPhone))),
        ]);
        if (!byPhone.empty) {
          accountSnap = byPhone.docs[0];
        } else if (!byLinkedPhone.empty) {
          accountSnap = byLinkedPhone.docs[0];
        }
      } catch {}
    }

    if (!accountSnap.exists()) {
      // Fallback to native Supabase Email + Password auth when logging in with an Email address
      if (normalized.includes('@') && isRealEmail(normalized)) {
        try {
          isExplicitGoogleLoginRef.current = true;
          isSuppressingAuthListenerRef.current = true;
          const supaRes = await signInWithSupabaseEmailPassword(normalized, pass);
          if (supaRes.user) {
            const supaBan = await checkUserBanStatus(supaRes.user.email, supaRes.user.uid, {
              linkedEmail: supaRes.user.email || normalized,
            });
            if (supaBan.isBanned) {
              await signOut(auth);
              throw new Error(
                supaBan.message ||
                  pickAuth('Tài khoản của bạn đã bị DEV cấm tham gia hệ thống.', 'Your account has been banned by DEV.', '您的账号已被 DEV 封禁。')
              );
            }
            await hydrateFirebaseUser(supaRes.user);
            return;
          }
        } catch (supaErr: any) {
          if (supaErr?.code === 'auth/email-not-confirmed') {
            throw new Error(
              pickAuth(
                'Email này chưa được xác nhận. Vui lòng kiểm tra hộp thư để nhấn liên kết xác nhận hoặc đăng nhập bằng Mã OTP / Magic Link.',
                'This email is not confirmed yet. Check your inbox or sign in with Magic Link / Email OTP.',
                '该邮箱尚未验证，请检查收件箱或使用 Magic Link / 邮箱验证码登录。'
              )
            );
          }
          if (supaErr?.message && !String(supaErr?.code || '').includes('invalid-credential')) {
            throw supaErr;
          }
        } finally {
          isSuppressingAuthListenerRef.current = false;
          setTimeout(() => {
            isExplicitGoogleLoginRef.current = false;
          }, 1500);
        }
      }

      const err = new Error(pickAuth('Tên tài khoản, Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.', 'Incorrect username, email or password. Please check and try again.', '用户名、邮箱或密码不正确，请检查后重试。'));
      (err as any).code = 'auth/user-not-found';
      throw err;
    }

    const account = accountSnap.data() as CustomAuthAccount;

    // Check ban status by UID, linkedEmail, phone, and linkedUids
    const uidBanCheck = await checkUserBanStatus(account.linkedEmail || account.email, account.uid, {
      phone: account.phone || account.linkedPhone || normPhone || null,
      linkedEmail: account.linkedEmail,
      linkedUids: account.linkedUids,
    });
    if (uidBanCheck.isBanned) {
      throw new Error(uidBanCheck.message || pickAuth('Tài khoản này (hoặc Email / SĐT liên kết) đã bị DEV cấm.', 'This account (or its linked Email / Phone) has been banned by DEV.', '此账号（或关联的邮箱/手机号）已被 DEV 封禁。'));
    }

    const computedHash = await hashPassword(pass, account.salt);

    if (computedHash !== account.passwordHash) {
      const err = new Error(pickAuth('Tên tài khoản hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.', 'Incorrect username or password. Please check and try again.', '用户名或密码不正确，请检查后重试。'));
      (err as any).code = 'auth/wrong-password';
      throw err;
    }

    // Sign out any lingering Supabase OAuth/Email session on this browser so it can never hijack this ClSend account
    isSuppressingAuthListenerRef.current = true;
    try {
      await signOut(auth);
    } catch {
    } finally {
      setTimeout(() => {
        isSuppressingAuthListenerRef.current = false;
      }, 1000);
    }

    // Load or generate user profile
    let profileData: UserDevice;
    try {
      const userDocSnap = await getDoc(doc(db, 'users', account.uid));
      if (userDocSnap.exists()) {
        profileData = userDocSnap.data() as UserDevice;
      } else {
        profileData = {
          uid: account.uid,
          email: account.linkedEmail || account.email || `${account.username || account.displayName}@cloudsend.local`,
          linkedEmail: account.linkedEmail,
          linkedUids: account.linkedUids,
          googleUid: account.googleUid,
          username: account.username || cleanIdentifier,
          dob: account.dob,
          gender: account.gender,
          displayName: account.displayName || cleanIdentifier,
          deviceName: account.deviceName || settings.deviceName,
          deviceType: detectDeviceType(),
          avatarColor: account.avatarColor || settings.avatarColor,
          createdAt: account.createdAt,
        };
        await setDoc(doc(db, 'users', account.uid), profileData);
      }
    } catch {
      profileData = {
        uid: account.uid,
        email: account.linkedEmail || account.email || `${account.username || account.displayName}@cloudsend.local`,
        linkedEmail: account.linkedEmail,
        linkedUids: account.linkedUids,
        googleUid: account.googleUid,
        username: account.username || cleanIdentifier,
        dob: account.dob,
        gender: account.gender,
        displayName: account.displayName || cleanIdentifier,
        deviceName: account.deviceName || settings.deviceName,
        deviceType: detectDeviceType(),
        avatarColor: account.avatarColor || settings.avatarColor,
        createdAt: account.createdAt,
      };
    }

    const mergedLinkedUids = Array.from(new Set([
      ...(account.linkedUids || []),
      ...(profileData.linkedUids || []),
      ...(account.googleUid ? [account.googleUid] : []),
      ...(profileData.googleUid ? [profileData.googleUid] : []),
    ].filter((u) => u && u !== account.uid)));

    const effectiveEmail = profileData.linkedEmail || account.linkedEmail || profileData.email || account.email || `${account.username || account.displayName}@cloudsend.local`;
    const effectivePhone = profileData.phone || profileData.linkedPhone || account.phone || account.linkedPhone || null;

    // Authenticated successfully!
    const userSession: AppUser = {
      uid: account.uid,
      email: effectiveEmail,
      linkedEmail: profileData.linkedEmail || account.linkedEmail || null,
      phone: effectivePhone,
      linkedPhone: profileData.linkedPhone || account.linkedPhone || effectivePhone,
      linkedUids: mergedLinkedUids,
      displayName: profileData.displayName || account.displayName || account.username || cleanIdentifier,
      photoURL: profileData.customAvatarUrl || profileData.avatarUrl || profileData.photoURL || null,
      authProvider: 'account',
    };

    localStorage.setItem('cloudsend_custom_session', JSON.stringify(userSession));
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(profileData));
    setCurrentUser(userSession);
    currentUserRef.current = userSession;
    setUserProfile(profileData);
    if (profileData.deviceName || profileData.equippedBadgeId !== undefined) {
      setSettings((prev) => ({
        ...prev,
        deviceName: profileData.deviceName || prev.deviceName,
        deviceType: detectDeviceType(),
        customAvatarUrl: profileData.customAvatarUrl || prev.customAvatarUrl,
        avatarColor: profileData.avatarColor || prev.avatarColor,
        equippedBadgeId: profileData.equippedBadgeId !== undefined ? profileData.equippedBadgeId : prev.equippedBadgeId,
        customBadgeText: profileData.customBadgeText ?? prev.customBadgeText,
      }));
    }
    try {
      await setDoc(doc(db, 'users', account.uid), {
        authProvider: 'account',
        lastBrowser: detectBrowserInfo(),
        lastSeen: new Date().toISOString(),
      }, { merge: true });
    } catch {}
    await updatePresence(account.uid, profileData);
  };

  const loginWithEmail = async (emailOrUsername: string, pass: string) => {
    return loginWithAccount(emailOrUsername, pass);
  };

  const loginWithSyncPayload = async (payload: { userSession: AppUser; profileData: UserDevice; settings?: Partial<AppSettings> }) => {
    if (!payload?.userSession?.uid) return;
    const syncBanCheck = await checkUserBanStatus(payload.userSession.email, payload.userSession.uid, {
      phone: payload.profileData?.phone || payload.profileData?.linkedPhone || payload.userSession.phone,
      linkedEmail: payload.profileData?.linkedEmail || payload.userSession.linkedEmail,
      linkedUids: payload.profileData?.linkedUids || payload.userSession.linkedUids,
    });
    if (syncBanCheck.isBanned) {
      throw new Error(syncBanCheck.message || pickAuth('Tài khoản này (hoặc Email / SĐT liên kết) đã bị DEV cấm.', 'This account (or its linked Email / Phone) has been banned by DEV.', '此账号（或关联的邮箱/手机号）已被 DEV 封禁。'));
    }
    if (auth.currentUser) {
      isSuppressingAuthListenerRef.current = true;
      try {
        await signOut(auth);
      } catch {
      } finally {
        setTimeout(() => {
          isSuppressingAuthListenerRef.current = false;
        }, 1000);
      }
    }

    const session: AppUser = {
      ...payload.userSession,
      authProvider: payload.userSession.authProvider || 'sync',
    };
    const profile = payload.profileData;

    localStorage.setItem('cloudsend_custom_session', JSON.stringify(session));
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(profile));

    setCurrentUser(session);
    currentUserRef.current = session;
    setUserProfile(profile);

    if (payload.settings) {
      setSettings((prev) => ({ ...prev, ...payload.settings }));
    }

    try {
      await setDoc(doc(db, 'users', session.uid), profile, { merge: true });
    } catch {}

    setSavedAccounts(upsertSavedAccountFromSession(session, profile));
    await recordLoginSession(session.uid);
    await updatePresence(session.uid, profile);
  };

  const switchToSavedAccount = async (targetUid: string) => {
    const cleanUid = (targetUid || '').trim();
    if (!cleanUid) {
      throw new Error(pickAuth('Tài khoản chuyển đổi không hợp lệ.', 'Invalid account selected.', '所选账号无效。'));
    }

    const existingList = readSavedAccounts();
    const targetEntry = existingList.find((item) => item.uid === cleanUid);
    if (!targetEntry) {
      throw new Error(pickAuth('Không tìm thấy tài khoản này trong danh sách đã lưu.', 'Account was not found in saved accounts.', '未在已保存账号列表中找到此账号。'));
    }

    if (currentUserRef.current?.uid === cleanUid) {
      return;
    }

    // Verify ban status before switching
    const banCheck = await checkUserBanStatus(
      targetEntry.linkedEmail || targetEntry.email || null,
      cleanUid,
      {
        phone: targetEntry.linkedPhone || targetEntry.phone || null,
        linkedEmail: targetEntry.linkedEmail || null,
        linkedUids: targetEntry.linkedUids,
      }
    );
    if (banCheck.isBanned) {
      throw new Error(
        banCheck.message ||
          pickAuth(
            'Tài khoản này (hoặc Email / SĐT liên kết) đã bị DEV cấm.',
            'This account (or its linked Email / Phone) has been banned by DEV.',
            '此账号（或关联的邮箱/手机号）已被 DEV 封禁。'
          )
      );
    }

    // Remove previous account's presence on this physical device cleanly
    const previousUid = currentUserRef.current?.uid;
    if (previousUid && previousUid !== cleanUid) {
      removePresence(previousUid).catch(() => {});
    }

    // Clear any lingering Supabase Auth session if switching to a different UID so it never hijacks on reload
    if (!auth.currentUser || auth.currentUser.uid !== cleanUid) {
      isSuppressingAuthListenerRef.current = true;
      try {
        await signOut(auth);
      } catch {
      } finally {
        setTimeout(() => {
          isSuppressingAuthListenerRef.current = false;
        }, 1200);
      }
    }

    let freshProfile: UserDevice | null = null;
    try {
      const snap = await getDoc(doc(db, 'users', cleanUid));
      if (snap.exists()) {
        freshProfile = snap.data() as UserDevice;
        const freshBan = await checkUserBanStatus(freshProfile.email, cleanUid, {
          phone: freshProfile.phone || freshProfile.linkedPhone || freshProfile.phoneNumber,
          linkedEmail: freshProfile.linkedEmail,
          linkedUids: freshProfile.linkedUids,
        });
        if (freshBan.isBanned) {
          throw new Error(
            freshBan.message ||
              pickAuth(
                'Tài khoản này đã bị DEV cấm.',
                'This account has been banned by DEV.',
                '此账号已被 DEV 封禁。'
              )
          );
        }
      }
    } catch (err: any) {
      if (err?.message && err.message.includes('DEV')) {
        throw err;
      }
    }

    const nowIso = new Date().toISOString();
    const resolvedProvider: AuthProviderType =
      freshProfile?.authProvider || targetEntry.authProvider || 'account';
    const resolvedEmail =
      freshProfile?.linkedEmail ||
      freshProfile?.email ||
      targetEntry.linkedEmail ||
      targetEntry.email ||
      `${cleanUid}@cloudsend.local`;
    const resolvedDisplayName =
      freshProfile?.displayName || targetEntry.displayName || targetEntry.username || 'ClSend User';
    const resolvedAvatar =
      sanitizeSocialAvatarUrl(
        freshProfile?.customAvatarUrl || freshProfile?.avatarUrl || freshProfile?.photoURL || targetEntry.photoURL
      ) || null;

    const nextUserSession: AppUser = {
      uid: cleanUid,
      email: resolvedEmail,
      displayName: resolvedDisplayName,
      photoURL: resolvedAvatar,
      authProvider: resolvedProvider,
      linkedEmail: freshProfile?.linkedEmail || targetEntry.linkedEmail || null,
      phone: freshProfile?.phone || freshProfile?.linkedPhone || targetEntry.phone || null,
      linkedPhone: freshProfile?.linkedPhone || freshProfile?.phone || targetEntry.linkedPhone || null,
      linkedUids: freshProfile?.linkedUids || targetEntry.linkedUids,
      googleUid: freshProfile?.googleUid || targetEntry.googleUid,
      facebookUid: freshProfile?.facebookUid || targetEntry.facebookUid,
      githubUid: freshProfile?.githubUid || targetEntry.githubUid,
    };

    const nextProfile: UserDevice = {
      ...(freshProfile || {}),
      uid: cleanUid,
      email: resolvedEmail,
      username: freshProfile?.username || targetEntry.username,
      displayName: resolvedDisplayName,
      deviceName: freshProfile?.deviceName || targetEntry.deviceName || settingsRef.current.deviceName,
      deviceType: freshProfile?.deviceType || detectDeviceType(),
      avatarColor: freshProfile?.avatarColor || targetEntry.avatarColor || settingsRef.current.avatarColor || '#10B981',
      customAvatarUrl: resolvedAvatar || freshProfile?.customAvatarUrl,
      authProvider: resolvedProvider,
      createdAt: freshProfile?.createdAt || targetEntry.addedAt || nowIso,
      lastSeen: nowIso,
    };

    localStorage.setItem('cloudsend_custom_session', JSON.stringify(nextUserSession));
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(nextProfile));

    setCurrentUser(nextUserSession);
    currentUserRef.current = nextUserSession;
    setUserProfile(nextProfile);
    userProfileRef.current = nextProfile;

    setSettings((prev) => ({
      ...prev,
      deviceName: nextProfile.deviceName || prev.deviceName,
      avatarColor: nextProfile.avatarColor || prev.avatarColor,
      customAvatarUrl: nextProfile.customAvatarUrl || undefined,
      equippedBadgeId: nextProfile.equippedBadgeId !== undefined ? nextProfile.equippedBadgeId : prev.equippedBadgeId,
      customBadgeText: nextProfile.customBadgeText ?? prev.customBadgeText,
    }));

    setSavedAccounts(upsertSavedAccountFromSession(nextUserSession, nextProfile));
    await recordLoginSession(cleanUid);
    await updatePresence(cleanUid, nextProfile);
  };

  const removeSavedAccount = (uid: string) => {
    if (!uid || currentUserRef.current?.uid === uid) return;
    setSavedAccounts(removeSavedAccountByUid(uid));
  };

  const registerWithAccount = async (
    dataOrUsername: string | {
      username: string;
      pass: string;
      email?: string;
      phone?: string;
      dob?: string;
      gender?: 'Nam' | 'Nữ' | 'Không Muốn Trả Lời' | string;
      deviceName?: string;
    },
    passArg?: string,
    extra?: {
      email?: string;
      phone?: string;
      dob?: string;
      gender?: 'Nam' | 'Nữ' | 'Không Muốn Trả Lời' | string;
      deviceName?: string;
    }
  ) => {
    let data: {
      username: string;
      pass: string;
      email?: string;
      phone?: string;
      dob?: string;
      gender?: 'Nam' | 'Nữ' | 'Không Muốn Trả Lời' | string;
      deviceName?: string;
    };

    if (typeof dataOrUsername === 'string') {
      data = {
        username: dataOrUsername,
        pass: passArg || '',
        email: extra?.email,
        phone: extra?.phone,
        dob: extra?.dob,
        gender: extra?.gender,
        deviceName: extra?.deviceName,
      };
    } else {
      data = dataOrUsername || { username: '', pass: '' };
    }

    const cleanUsername = (data.username || '').trim();
    if (!cleanUsername) {
      throw new Error(pickAuth('Vui lòng nhập tên tài khoản.', 'Please enter your username.', '请输入用户名。'));
    }
    if (!data.pass || data.pass.length < 6) {
      throw new Error(pickAuth('Mật khẩu phải có ít nhất 6 ký tự.', 'Password must be at least 6 characters.', '密码至少需要 6 个字符。'));
    }

    const normalizedUsername = cleanUsername.toLowerCase();
    const cleanInputEmail = (data.email || '').trim().toLowerCase();
    const hasProvidedRealEmail = Boolean(cleanInputEmail && isRealEmail(cleanInputEmail));
    if (cleanInputEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanInputEmail)) {
      throw new Error(pickAuth('Địa chỉ Email không hợp lệ. Vui lòng kiểm tra lại.', 'Invalid Email address. Please check again.', '电子邮箱地址无效，请检查。'));
    }

    const rawPhone = (data.phone || '').trim();
    const normPhone = normalizePhoneNumber(rawPhone);
    if (rawPhone && !normPhone) {
      throw new Error(pickAuth('Số điện thoại không hợp lệ (tối thiểu 7 chữ số).', 'Invalid phone number (minimum 7 digits).', '电话号码无效（至少需要 7 位数字）。'));
    }

    // Ban gate: Block if provided email or phone number belongs to a banned account (never bans clean new accounts/devices!)
    if (hasProvidedRealEmail || normPhone) {
      const contactBanCheck = await checkUserBanStatus(hasProvidedRealEmail ? cleanInputEmail : null, null, {
        phone: normPhone || null,
        linkedEmail: hasProvidedRealEmail ? cleanInputEmail : null,
      });
      if (contactBanCheck.isBanned) {
        throw new Error(
          contactBanCheck.message ||
            pickAuth(
              'Email hoặc Số điện thoại này đang gắn với một tài khoản bị CẤM. Hệ thống chặn đăng ký để chống lách luật.',
              'This Email or Phone number is linked to a BANNED account. Registration is blocked.',
              '此邮箱或手机号已关联到一个被封禁的账号，系统已阻止注册。'
            )
        );
      }
    }

    const devName = data.deviceName?.trim() || settings.deviceName;
    const accountKey = await getAccountKey(normalizedUsername);
    const accountRef = doc(db, 'accounts', accountKey);
    const accountSnap = await getDoc(accountRef);

    if (accountSnap.exists()) {
      const err = new Error(pickAuth(
        'Tên tài khoản này đã được sử dụng. Vui lòng chọn tên khác hoặc chuyển sang Đăng nhập.',
        'This username is already taken. Please choose another or switch to Sign In.',
        '此用户名已被使用，请选择其他用户名或切换至登录。'
      ));
      (err as any).code = 'auth/email-already-in-use';
      throw err;
    }

    const salt = generateSalt();
    const passwordHash = await hashPassword(data.pass, salt);
    const uid = generateUid();
    const emailEquivalent = hasProvidedRealEmail
      ? cleanInputEmail
      : `${normalizedUsername.replace(/\s+/g, '_')}@cloudsend.local`;

    const newAccount: CustomAuthAccount = {
      uid,
      email: emailEquivalent,
      ...(hasProvidedRealEmail ? { linkedEmail: cleanInputEmail } : {}),
      ...(normPhone ? { phone: normPhone, linkedPhone: normPhone } : {}),
      username: cleanUsername,
      dob: data.dob?.trim() || undefined,
      gender: data.gender || 'Không Muốn Trả Lời',
      passwordHash,
      salt,
      displayName: cleanUsername,
      deviceName: devName,
      deviceType: settings.deviceType,
      avatarColor: settings.avatarColor,
      createdAt: new Date().toISOString(),
    };

    await setDoc(accountRef, newAccount);

    const newProfile: UserDevice = {
      uid,
      email: emailEquivalent,
      ...(hasProvidedRealEmail ? { linkedEmail: cleanInputEmail } : {}),
      ...(normPhone ? { phone: normPhone, linkedPhone: normPhone } : {}),
      username: cleanUsername,
      dob: data.dob?.trim() || undefined,
      gender: data.gender || 'Không Muốn Trả Lời',
      authProvider: 'account',
      lastBrowser: detectBrowserInfo(),
      displayName: cleanUsername,
      deviceName: devName,
      deviceType: settings.deviceType,
      avatarColor: settings.avatarColor,
      createdAt: newAccount.createdAt,
      lastSeen: newAccount.createdAt,
    };

    await setDoc(doc(db, 'users', uid), newProfile);

    isSuppressingAuthListenerRef.current = true;
    try {
      await signOut(auth);
    } catch {
    } finally {
      setTimeout(() => {
        isSuppressingAuthListenerRef.current = false;
      }, 1000);
    }

    const userSession: AppUser = {
      uid,
      email: emailEquivalent,
      linkedEmail: hasProvidedRealEmail ? cleanInputEmail : null,
      phone: normPhone || null,
      linkedPhone: normPhone || null,
      displayName: cleanUsername,
      authProvider: 'account',
    };

    localStorage.setItem('cloudsend_custom_session', JSON.stringify(userSession));
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(newProfile));
    setCurrentUser(userSession);
    currentUserRef.current = userSession;
    setUserProfile(newProfile);
    setSettings((prev) => ({
      ...prev,
      deviceName: devName,
      customAvatarUrl: undefined,
      bannerUrl: undefined,
      customBio: undefined,
      customBadgeText: undefined,
      equippedBadgeId: null,
    }));
    await updatePresence(uid, newProfile);
  };

  const registerWithEmail = async (email: string, pass: string, name: string, customDeviceName?: string) => {
    return registerWithAccount({
      username: name || email,
      pass,
      email,
      deviceName: customDeviceName,
    });
  };

  const registerWithSupabaseEmail = async (
    email: string,
    pass: string,
    displayName?: string,
    customDeviceName?: string
  ): Promise<{ needsEmailConfirmation: boolean; email: string }> => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail) || !isRealEmail(cleanEmail)) {
      throw new Error(
        pickAuth(
          'Địa chỉ Email không hợp lệ. Vui lòng nhập đúng định dạng email.',
          'Invalid email address format.',
          '邮箱格式无效。'
        )
      );
    }
    if (!pass || pass.length < 6) {
      throw new Error(
        pickAuth(
          'Mật khẩu phải có tối thiểu 6 ký tự.',
          'Password must be at least 6 characters.',
          '密码至少需要 6 个字符。'
        )
      );
    }

    const banCheck = await checkUserBanStatus(cleanEmail, null, { linkedEmail: cleanEmail });
    if (banCheck.isBanned) {
      throw new Error(
        banCheck.message ||
          pickAuth('Email này đang bị DEV cấm đăng ký.', 'This email is banned by DEV.', '此邮箱已被 DEV 禁止注册。')
      );
    }

    const cleanName = (displayName || '').trim() || cleanEmail.split('@')[0];
    isExplicitGoogleLoginRef.current = true;
    isSuppressingAuthListenerRef.current = true;
    try {
      const res = await signUpWithSupabaseEmailPassword(cleanEmail, pass, {
        full_name: cleanName,
        device_name: customDeviceName?.trim() || settings.deviceName,
      });
      if (res.user && !res.needsEmailConfirmation) {
        await hydrateFirebaseUser(res.user);
      }
      return { needsEmailConfirmation: res.needsEmailConfirmation, email: cleanEmail };
    } finally {
      isSuppressingAuthListenerRef.current = false;
      setTimeout(() => {
        isExplicitGoogleLoginRef.current = false;
      }, 1500);
    }
  };

  const sendSupabaseEmailMagicOrOtp = async (targetEmail: string): Promise<{ recipientEmail: string }> => {
    const cleanEmail = (targetEmail || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail) || !isRealEmail(cleanEmail)) {
      throw new Error(
        pickAuth(
          'Email nhập sai định dạng. Vui lòng nhập đúng địa chỉ email (ví dụ: tenban@gmail.com).',
          'Email address format is invalid. Please enter a valid email address.',
          '邮箱格式不正确，请输入有效的邮箱地址。'
        )
      );
    }

    const banCheck = await checkUserBanStatus(cleanEmail, null, { linkedEmail: cleanEmail });
    if (banCheck.isBanned) {
      throw new Error(
        banCheck.message ||
          pickAuth(
            'Email này đang bị DEV cấm đăng nhập.',
            'This email has been banned by DEV.',
            '此邮箱已被 DEV 禁止登录。'
          )
      );
    }

    await sendSupabaseEmailOtp(cleanEmail, { shouldCreateUser: true });
    return { recipientEmail: cleanEmail };
  };

  const verifySupabaseEmailOtpCode = async (targetEmail: string, token: string): Promise<void> => {
    const cleanEmail = (targetEmail || '').trim().toLowerCase();
    const cleanToken = (token || '').trim().replace(/\s+/g, '');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      throw new Error(pickAuth('Email không hợp lệ.', 'Invalid email address.', '邮箱无效。'));
    }
    if (!cleanToken || cleanToken.length < 4) {
      throw new Error(
        pickAuth(
          'Vui lòng nhập đầy đủ mã OTP trong hộp thư.',
          'Please enter the full OTP code from your email.',
          '请输入邮箱中的完整验证码。'
        )
      );
    }

    isExplicitGoogleLoginRef.current = true;
    isSuppressingAuthListenerRef.current = true;
    try {
      const cred = await verifySupabaseEmailOtp(cleanEmail, cleanToken);
      if (cred.user) {
        const banCheck = await checkUserBanStatus(cleanEmail, cred.user.uid, {
          linkedEmail: cleanEmail,
        });
        if (banCheck.isBanned) {
          await signOut(auth);
          throw new Error(
            banCheck.message ||
              pickAuth('Tài khoản này đã bị DEV cấm đăng nhập.', 'This account is banned by DEV.', '此账号已被 DEV 禁止登录。')
          );
        }
        await hydrateFirebaseUser(cred.user);
      }
    } catch (err: any) {
      const rawMsg = String(err?.message || '').toLowerCase();
      if (rawMsg.includes('expired') || rawMsg.includes('invalid')) {
        throw new Error(
          pickAuth(
            'Mã OTP không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại hoặc gửi lại mã mới.',
            'OTP code is incorrect or expired. Please try again or request a new one.',
            '验证码错误或已过期，请检查或重新发送。'
          )
        );
      }
      throw err;
    } finally {
      isSuppressingAuthListenerRef.current = false;
      setTimeout(() => {
        isExplicitGoogleLoginRef.current = false;
      }, 1500);
    }
  };

  const loginAsGuest = async (customDisplayName?: string, customDeviceName?: string) => {
    isSuppressingAuthListenerRef.current = true;
    try {
      await signOut(auth);
    } catch {
    } finally {
      setTimeout(() => {
        isSuppressingAuthListenerRef.current = false;
      }, 1000);
    }

    // Reuse existing guest UID if already created on this browser to avoid ghost duplicate devices
    let uid = typeof window !== 'undefined' ? localStorage.getItem('cloudsend_guest_uid') : null;
    if (!uid) {
      uid = 'guest_' + generateUid();
      if (typeof window !== 'undefined') {
        localStorage.setItem('cloudsend_guest_uid', uid);
      }
    }

    const devName = customDeviceName?.trim() || settings.deviceName;
    const dispName = customDisplayName?.trim() || devName || `${pickAuth('Khách', 'Guest', '访客')} ${Math.floor(1000 + Math.random() * 9000)}`;
    const guestUser: AppUser = {
      uid,
      email: `${uid}@cloudsend.local`,
      displayName: dispName,
      authProvider: 'guest',
    };

    localStorage.setItem('cloudsend_custom_session', JSON.stringify(guestUser));
    setCurrentUser(guestUser);
    currentUserRef.current = guestUser;

    const profileData: UserDevice = {
      uid,
      email: guestUser.email || '',
      authProvider: 'guest',
      lastBrowser: detectBrowserInfo(),
      displayName: dispName,
      deviceName: devName,
      deviceType: settings.deviceType,
      avatarColor: settings.avatarColor || getRandomColor(),
      createdAt: new Date().toISOString(),
      lastSeen: new Date().toISOString(),
    };

    setUserProfile(profileData);
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(profileData));
    setSettings((prev) => ({
      ...prev,
      deviceName: devName,
      customAvatarUrl: undefined,
      bannerUrl: undefined,
      customBio: undefined,
      customBadgeText: undefined,
      equippedBadgeId: null,
    }));

    // Persist to users collection in Firestore so guest accounts are first-class peers
    try {
      await setDoc(doc(db, 'users', uid), profileData, { merge: true });
    } catch (e) {
      console.warn('Could not save guest profile to firestore:', e);
    }

    // Clean up any stale presence records for this physical device from earlier sessions
    const deviceId = getClientDeviceId();
    try {
      const presenceKey = `${uid}_${deviceId}`;
      const snap = await getDocs(query(collection(db, 'presence'), where('deviceId', '==', deviceId)));
      for (const d of snap.docs) {
        if (d.id !== presenceKey) {
          deleteDoc(d.ref).catch(() => {});
        }
      }
    } catch {}

    await updatePresence(uid, profileData);
  };

  const getOrCreateSessionId = (): string => {
    if (typeof window === 'undefined') return 'sess_server';
    let sid = localStorage.getItem('cloudsend_session_id');
    if (!sid) {
      sid = 'sess_' + generateUid();
      localStorage.setItem('cloudsend_session_id', sid);
      localStorage.setItem('cloudsend_session_time', new Date().toISOString());
    }
    return sid;
  };

  const recordLoginSession = async (uid: string, customSettings?: AppSettings) => {
    if (isFirestoreQuotaCooldownActive()) return;
    try {
      const sid = getOrCreateSessionId();
      const sessionCacheKey = `${uid}_${sid}`;
      const now = Date.now();
      const SESSION_PING_COOLDOWN_MS = 15 * 60 * 1000;

      if (
        lastSessionRecordRef.current.key === sessionCacheKey &&
        now - lastSessionRecordRef.current.at < SESSION_PING_COOLDOWN_MS
      ) {
        return;
      }

      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        const lastPingRaw = sessionStorage.getItem(`clsend_sess_ping_${sessionCacheKey}`);
        if (lastPingRaw && now - Number(lastPingRaw) < SESSION_PING_COOLDOWN_MS) {
          lastSessionRecordRef.current = { key: sessionCacheKey, at: Number(lastPingRaw) };
          return;
        }
      }

      lastSessionRecordRef.current = { key: sessionCacheKey, at: now };
      if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(`clsend_sess_ping_${sessionCacheKey}`, String(now));
      }

      const currentSet = customSettings || settingsRef.current;
      const browserInfo = detectBrowserInfo();
      const locInfo = detectLocationInfo();
      const sessionRef = doc(db, 'sessions', sid);
      const sessionData: LoginSession = {
        id: sid,
        uid,
        deviceName: currentSet.deviceName || pickAuth('Thiết bị', 'Device', '设备'),
        deviceType: currentSet.deviceType || (isSmartTv() ? 'tv' : detectDeviceType()),
        browser: browserInfo,
        location: locInfo,
        loginAt: localStorage.getItem('cloudsend_session_time') || new Date().toISOString(),
        lastActive: new Date().toISOString(),
      };
      await setDoc(sessionRef, sessionData, { merge: true });
      await setDoc(doc(db, 'users', uid), {
        lastBrowser: browserInfo,
        lastLocation: locInfo,
        lastActive: sessionData.lastActive,
      }, { merge: true }).catch((err) => {
        markFirestoreWriteError(err);
      });
    } catch (err) {
      if (!markFirestoreWriteError(err)) {
        console.warn('Could not record login session:', err);
      }
    }
  };

  // Listen to remote Logout All Trigger
  useEffect(() => {
    if (!currentUser?.uid) return;
    
    // Announce session
    recordLoginSession(currentUser.uid);

    const sessionLoginTime = localStorage.getItem('cloudsend_session_time') || new Date().toISOString();
    if (!localStorage.getItem('cloudsend_session_time')) {
      localStorage.setItem('cloudsend_session_time', sessionLoginTime);
    }

    const unsubUser = onSnapshot(doc(db, 'users', currentUser.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data?.logoutAllTimestamp) {
          const logoutTime = new Date(data.logoutAllTimestamp).getTime();
          const myTime = new Date(sessionLoginTime).getTime();
          // If a global logout all was issued after this session was created
          if (logoutTime >= myTime) {
            logout();
          }
        }
      }
    }, (err) => {
      console.warn('User session listener notice:', err);
    });

    return () => unsubUser();
  }, [currentUser?.uid]);

  const logout = async () => {
    const currentUid = currentUserRef.current?.uid;
    const sid = typeof window !== 'undefined' ? localStorage.getItem('cloudsend_session_id') : null;
    
    if (sid) {
      try {
        await deleteDoc(doc(db, 'sessions', sid));
      } catch {
        // ignore
      }
      localStorage.removeItem('cloudsend_session_id');
      localStorage.removeItem('cloudsend_session_time');
    }

    if (currentUid) {
      await removePresence(currentUid);
    }
    if (heartbeatTimer.current) {
      clearInterval(heartbeatTimer.current);
      heartbeatTimer.current = null;
    }
    localStorage.removeItem('cloudsend_custom_session');
    localStorage.removeItem('cloudsend_user_profile');
    await signOut(auth).catch(() => {});
    setSettings((prev) => ({
      ...prev,
      customAvatarUrl: undefined,
      bannerUrl: undefined,
      customBio: undefined,
      customBadgeText: undefined,
      equippedBadgeId: null,
    }));
    setCurrentUser(null);
    currentUserRef.current = null;
    setUserProfile(null);
  };

  const changePassword = async (currentPass: string, newPass: string) => {
    if (!currentUserRef.current) {
      throw new Error(pickAuth('Vui lòng đăng nhập để đổi mật khẩu.', 'Please sign in to change your password.', '请先登录再修改密码。'));
    }
    if (!currentPass) {
      throw new Error(pickAuth('Vui lòng nhập mật khẩu hiện tại.', 'Please enter your current password.', '请输入当前密码。'));
    }
    if (!newPass || newPass.length < 6) {
      throw new Error(pickAuth('Mật khẩu mới phải có ít nhất 6 ký tự.', 'New password must be at least 6 characters.', '新密码至少需要 6 个字符。'));
    }

    const usr = currentUserRef.current;
    const prof = userProfile;
    const identifier = prof?.username || usr.displayName || usr.email || '';
    const cleanId = identifier.trim().toLowerCase();

    const accountKey = await getAccountKey(cleanId);
    const accountRef = doc(db, 'accounts', accountKey);
    let accountSnap = await getDoc(accountRef);

    // If not found by identifier, search by email if different
    if (!accountSnap.exists() && usr.email) {
      const emailKey = await getAccountKey(usr.email.trim().toLowerCase());
      const emailSnap = await getDoc(doc(db, 'accounts', emailKey));
      if (emailSnap.exists()) {
        accountSnap = emailSnap;
      }
    }

    if (!accountSnap.exists()) {
      throw new Error(pickAuth(
        'Không tìm thấy bản ghi tài khoản để cập nhật mật khẩu. Nếu bạn dùng Google, vui lòng đăng nhập bằng Google.',
        'Account record not found to update password. If you use Google, please sign in with Google.',
        '未找到可更新密码的账号记录。如果您使用 Google 账号，请通过 Google 登录。'
      ));
    }

    const account = accountSnap.data() as CustomAuthAccount;
    const computedCurrentHash = await hashPassword(currentPass, account.salt);
    if (computedCurrentHash !== account.passwordHash) {
      throw new Error(pickAuth('Mật khẩu hiện tại không chính xác. Vui lòng kiểm tra lại.', 'Current password is incorrect. Please check again.', '当前密码不正确，请检查。'));
    }

    // Generate fresh salt and new hash
    const newSalt = generateSalt();
    const newPasswordHash = await hashPassword(newPass, newSalt);

    await setDoc(accountSnap.ref, {
      passwordHash: newPasswordHash,
      salt: newSalt,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  };

  const updateDisplayName = async (newDisplayName: string) => {
    const cleanName = newDisplayName.trim();
    if (!cleanName) {
      throw new Error(pickAuth('Tên hiển thị không được để trống.', 'Display name cannot be empty.', '显示名称不能为空。'));
    }
    if (cleanName.length < 2) {
      throw new Error(pickAuth('Tên hiển thị phải có ít nhất 2 ký tự.', 'Display name must be at least 2 characters.', '显示名称至少需要 2 个字符。'));
    }

    const currentUsr = currentUserRef.current;
    if (!currentUsr) {
      throw new Error(pickAuth('Chưa đăng nhập.', 'Not signed in.', '尚未登录。'));
    }

    const updatedUser: AppUser = {
      ...currentUsr,
      displayName: cleanName,
    };
    setCurrentUser(updatedUser);
    currentUserRef.current = updatedUser;
    localStorage.setItem('cloudsend_custom_session', JSON.stringify(updatedUser));

    setSettings((prev) => ({
      ...prev,
      deviceName: cleanName,
    }));

    const updatedProfile: UserDevice = {
      ...(userProfileRef.current || userProfile || {
        uid: currentUsr.uid,
        email: currentUsr.email || '',
        displayName: cleanName,
        deviceName: cleanName,
        deviceType: settings.deviceType,
        avatarColor: settings.avatarColor || '#10B981',
        createdAt: new Date().toISOString(),
      }),
      displayName: cleanName,
      deviceName: cleanName,
      hasSetName: true,
    };
    userProfileRef.current = updatedProfile;
    setUserProfile(updatedProfile);
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(updatedProfile));

    try {
      if (auth.currentUser && auth.currentUser.uid === currentUsr.uid) {
        updateProfile(auth.currentUser, { displayName: cleanName }).catch(() => {});
      }
      await setDoc(doc(db, 'users', currentUsr.uid), { 
        displayName: cleanName,
        deviceName: cleanName,
        hasSetName: true,
      }, { merge: true });
      await updatePresence(currentUsr.uid, updatedProfile);

      // Also update account doc if custom account
      const identifier = userProfileRef.current?.username || currentUsr.displayName || currentUsr.email || '';
      if (identifier) {
        const accountKey = await getAccountKey(identifier.trim().toLowerCase());
        await setDoc(doc(db, 'accounts', accountKey), { displayName: cleanName }, { merge: true }).catch(() => {});
      }
    } catch (err) {
      console.error('Error updating display name in firestore:', err);
    }
  };

  const linkEmail = async (newEmail: string) => {
    const cleanEmail = newEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      throw new Error(pickAuth('Địa chỉ email không hợp lệ. Vui lòng nhập đúng định dạng (ví dụ: yourname@gmail.com).', 'Invalid email address. Please enter a valid format (e.g. yourname@gmail.com).', '电子邮箱地址无效，请输入正确格式（例如 yourname@gmail.com）。'));
    }

    const banCheck = await checkUserBanStatus(cleanEmail, null, { linkedEmail: cleanEmail });
    if (banCheck.isBanned) {
      throw new Error(banCheck.message || pickAuth('Email này đang bị CẤM trong hệ thống. Không thể liên kết Email bị cấm!', 'This Email is BANNED in the system. Cannot link a banned email!', '此邮箱已被系统封禁，无法绑定！'));
    }

    const currentUsr = currentUserRef.current;
    if (!currentUsr) {
      throw new Error(pickAuth('Chưa đăng nhập.', 'Not signed in.', '尚未登录。'));
    }

    const updatedUser: AppUser = {
      ...currentUsr,
      email: cleanEmail,
      linkedEmail: cleanEmail,
    };
    setCurrentUser(updatedUser);
    currentUserRef.current = updatedUser;
    localStorage.setItem('cloudsend_custom_session', JSON.stringify(updatedUser));

    const updatedProfile: UserDevice = {
      ...(userProfile || {
        uid: currentUsr.uid,
        displayName: currentUsr.displayName || pickAuth('Người dùng', 'User', '用户'),
        deviceName: settings.deviceName,
        deviceType: settings.deviceType,
        avatarColor: settings.avatarColor || '#10B981',
        createdAt: new Date().toISOString(),
      }),
      email: cleanEmail,
      linkedEmail: cleanEmail,
    };
    setUserProfile(updatedProfile);
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(updatedProfile));

    try {
      await setDoc(doc(db, 'users', currentUsr.uid), { email: cleanEmail, linkedEmail: cleanEmail }, { merge: true });
      
      const identifier = userProfile?.username || currentUsr.displayName || '';
      if (identifier) {
        const accountKey = await getAccountKey(identifier.trim().toLowerCase());
        await setDoc(doc(db, 'accounts', accountKey), { email: cleanEmail, linkedEmail: cleanEmail }, { merge: true }).catch(() => {});
      }
    } catch (err) {
      console.error('Error linking email:', err);
      throw err;
    }
  };

  const linkPhoneNumber = async (newPhone: string): Promise<string> => {
    const normPhone = normalizePhoneNumber(newPhone);
    if (!normPhone) {
      throw new Error(pickAuth('Số điện thoại không hợp lệ. Vui lòng nhập ít nhất 7 chữ số.', 'Invalid phone number. Please enter at least 7 digits.', '电话号码无效，请至少输入 7 位数字。'));
    }

    const banCheck = await checkUserBanStatus(null, null, { phone: normPhone });
    if (banCheck.isBanned) {
      throw new Error(banCheck.message || pickAuth('Số điện thoại này đang gắn với tài khoản bị CẤM. Không thể liên kết!', 'This phone number is linked to a BANNED account. Cannot link!', '此手机号已关联到一个被封禁的账号，无法绑定！'));
    }

    const currentUsr = currentUserRef.current;
    if (!currentUsr) {
      throw new Error(pickAuth('Chưa đăng nhập.', 'Not signed in.', '尚未登录。'));
    }

    const nowIso = new Date().toISOString();
    const updatedUser: AppUser = {
      ...currentUsr,
      phone: normPhone,
      linkedPhone: normPhone,
    };
    setCurrentUser(updatedUser);
    currentUserRef.current = updatedUser;
    localStorage.setItem('cloudsend_custom_session', JSON.stringify(updatedUser));

    const updatedProfile: UserDevice = {
      ...(userProfile || {
        uid: currentUsr.uid,
        email: currentUsr.email || '',
        displayName: currentUsr.displayName || pickAuth('Người dùng', 'User', '用户'),
        deviceName: settings.deviceName,
        deviceType: settings.deviceType,
        avatarColor: settings.avatarColor || '#10B981',
        createdAt: nowIso,
      }),
      phone: normPhone,
      linkedPhone: normPhone,
      phoneNumber: normPhone,
      isPhoneVerified: true,
    };
    setUserProfile(updatedProfile);
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(updatedProfile));

    try {
      await setDoc(doc(db, 'users', currentUsr.uid), {
        phone: normPhone,
        linkedPhone: normPhone,
        phoneNumber: normPhone,
        isPhoneVerified: true,
      }, { merge: true });

      const identifier = userProfile?.username || currentUsr.displayName || '';
      if (identifier) {
        const accountKey = await getAccountKey(identifier.trim().toLowerCase());
        const accSnap = await getDoc(doc(db, 'accounts', accountKey));
        if (accSnap.exists()) {
          await setDoc(accSnap.ref, { phone: normPhone, linkedPhone: normPhone }, { merge: true }).catch(() => {});
        }
      }
      const byUid = await getDocs(query(collection(db, 'accounts'), where('uid', '==', currentUsr.uid)));
      for (const d of byUid.docs) {
        await setDoc(d.ref, { phone: normPhone, linkedPhone: normPhone }, { merge: true }).catch(() => {});
      }
    } catch (err) {
      console.error('Error linking phone:', err);
      throw err;
    }

    return normPhone;
  };

  const sendEmailVerificationCode = async (targetEmail: string) => {
    const cleanEmail = targetEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      throw new Error(pickAuth('Địa chỉ email không hợp lệ. Vui lòng nhập đúng định dạng (ví dụ: yourname@gmail.com).', 'Invalid email address. Please enter a valid format (e.g. yourname@gmail.com).', '电子邮箱地址无效，请输入正确格式（例如 yourname@gmail.com）。'));
    }

    const currentUsr = currentUserRef.current;
    if (!currentUsr) {
      throw new Error(pickAuth('Chưa đăng nhập.', 'Not signed in.', '尚未登录。'));
    }

    // Generate secure 6-digit code (e.g. 849201)
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const now = Date.now();
    const expiresTimestamp = now + 15 * 60 * 1000; // strictly 15 minutes
    const expiresAt = new Date(expiresTimestamp).toISOString();
    const createdAt = new Date(now).toISOString();
    const verificationId = `otp_${currentUsr.uid}_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`;

    const localeTag = getLocaleTag(getActiveAppLang());
    const formattedTimeSent = new Date(now).toLocaleString(localeTag, {
      hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
    });
    const formattedTimeExpires = new Date(expiresTimestamp).toLocaleString(localeTag, {
      hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
    });

    const userLabel = currentUsr.displayName || pickAuth('Người dùng', 'User', '用户');
    const emailMessage = pickAuth(
      'Kính gửi người dùng ClSend,\n\nHệ thống đã tiếp nhận yêu cầu liên kết địa chỉ Email [{email}] với tài khoản của bạn ({user}).\n\nMÃ XÁC THỰC BẢO MẬT 6 CHỮ SỐ CỦA BẠN LÀ:\n\n    >>>  {code}  <<<\n\nTHỜI HẠN VÀ ĐIỀU KHOẢN HIỆU LỰC:\n• Mã số này CHỈ CÓ HIỆU LỰC TRONG VÒNG 15 PHÚT (Từ: {sent} - Hết hạn lúc: {exp}).\n• Khi quá 15 phút, mã sẽ tự động hết hiệu lực.\n• Tuyệt đối không cung cấp mã 6 chữ số này cho bất kỳ ai.\n\nTrân trọng,\nĐội ngũ Bảo mật ClSend Relay Network',
      'Dear ClSend user,\n\nWe received a request to link email [{email}] to your account ({user}).\n\nYOUR 6-DIGIT SECURITY VERIFICATION CODE IS:\n\n    >>>  {code}  <<<\n\nVALIDITY:\n• Valid for 15 minutes only (From: {sent} - Expires: {exp}).\n• Never share this 6-digit code with anyone.\n\nBest regards,\nClSend Relay Network Security Team',
      '尊敬的 ClSend 用户：\n\n系统已收到将邮箱 [{email}] 绑定到您账号 ({user}) 的请求。\n\n您的 6 位安全验证码是：\n\n    >>>  {code}  <<<\n\n有效期说明：\n• 此验证码仅在 15 分钟内有效（发送时间：{sent} - 过期时间：{exp}）。\n• 请勿向任何人泄露此 6 位验证码。\n\n此致，\nClSend 中继网络安全团队'
    )
      .replace('{email}', cleanEmail)
      .replace('{user}', userLabel)
      .replace('{code}', code)
      .replace('{sent}', formattedTimeSent)
      .replace('{exp}', formattedTimeExpires);

    const record: EmailVerificationRecord = {
      id: verificationId,
      uid: currentUsr.uid,
      email: cleanEmail,
      code,
      createdAt,
      expiresAt,
      expiresTimestamp,
      isUsed: false,
    };

    try {
      await setDoc(doc(db, 'email_verifications', verificationId), record);
    } catch (err) {
      console.warn('Error saving OTP to firestore:', err);
    }
    // Also save locally for instant response & offline stability
    localStorage.setItem(`cloudsend_active_otp_${currentUsr.uid}`, JSON.stringify(record));

    // Dispatch real email via backend SMTP server (clsendmailer@gmail.com)
    let serverRespData: any = null;
    try {
      const resp = await fetch('/api/auth/send-verification-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code,
          username: currentUsr.displayName || pickAuth('Người dùng ClSend', 'ClSend User', 'ClSend 用户'),
          durationMinutes: 15
        })
      });
      if (resp.ok) {
        serverRespData = await resp.json();
      }
    } catch (err) {
      console.warn('API send-verification-email call notice:', err);
    }

    return {
      code,
      expiresAt,
      expiresTimestamp,
      emailMessage,
      recipientEmail: cleanEmail,
      isRealSmtp: Boolean(serverRespData?.isRealSmtp),
      serverMessage: serverRespData?.message || null,
    };
  };

  const verifyEmailCodeAndLink = async (targetEmail: string, inputCode: string) => {
    const cleanEmail = targetEmail.trim().toLowerCase();
    const cleanCode = inputCode.trim();

    if (!cleanCode) {
      throw new Error(pickAuth('Vui lòng nhập mã xác nhận 6 chữ số.', 'Please enter the 6-digit verification code.', '请输入 6 位验证码。'));
    }
    if (cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
      throw new Error(pickAuth('Mã xác nhận phải gồm đúng 6 chữ số.', 'Verification code must be exactly 6 digits.', '验证码必须为 6 位数字。'));
    }

    const currentUsr = currentUserRef.current;
    if (!currentUsr) {
      throw new Error(pickAuth('Chưa đăng nhập.', 'Not signed in.', '尚未登录。'));
    }

    const verificationId = `otp_${currentUsr.uid}_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`;
    let record: EmailVerificationRecord | null = null;

    try {
      const snap = await getDoc(doc(db, 'email_verifications', verificationId));
      if (snap.exists()) {
        record = snap.data() as EmailVerificationRecord;
      }
    } catch {
      // fallback to local storage
    }

    if (!record) {
      const local = localStorage.getItem(`cloudsend_active_otp_${currentUsr.uid}`);
      if (local) {
        try {
          record = JSON.parse(local);
        } catch {}
      }
    }

    if (!record || record.email !== cleanEmail) {
      throw new Error(pickAuth('Không tìm thấy yêu cầu xác nhận cho email này. Vui lòng nhấn "Gửi mã xác nhận 6 số" trước.', 'No verification request found for this email. Please send the 6-digit code first.', '未找到此邮箱的验证请求，请先发送 6 位验证码。'));
    }

    // Check expiration: strictly 15 minutes
    const now = Date.now();
    if (now > record.expiresTimestamp) {
      const err = new Error(pickAuth('Mã xác nhận đã hết hạn (chỉ có hiệu lực trong 15 phút). Vui lòng nhấn "Gửi lại mã mới".', 'Verification code has expired (valid for 15 minutes only). Please request a new code.', '验证码已过期（有效期仅 15 分钟），请重新发送新验证码。'));
      (err as any).code = 'OTP_EXPIRED';
      throw err;
    }

    if (record.isUsed) {
      const err = new Error(pickAuth('Mã xác nhận này đã được sử dụng trước đó. Vui lòng gửi lại mã mới.', 'This verification code has already been used. Please request a new code.', '此验证码已被使用，请重新获取新验证码。'));
      (err as any).code = 'OTP_ALREADY_USED';
      throw err;
    }

    if (record.code !== cleanCode) {
      const err = new Error(pickAuth('Mã xác thực 6 số không chính xác. Vui lòng kiểm tra lại.', 'Incorrect 6-digit verification code. Please check again.', '6 位验证码不正确，请检查。'));
      (err as any).code = 'OTP_MISMATCH';
      throw err;
    }

    const banCheck = await checkUserBanStatus(cleanEmail, null, { linkedEmail: cleanEmail });
    if (banCheck.isBanned) {
      throw new Error(banCheck.message || pickAuth('Email này đang bị CẤM trong hệ thống. Không thể liên kết Email bị cấm!', 'This Email is BANNED in the system. Cannot link a banned email!', '此邮箱已被系统封禁，无法绑定！'));
    }

    // Code is valid! Mark as used & Link Email
    try {
      await setDoc(doc(db, 'email_verifications', verificationId), {
        isUsed: true,
        usedAt: new Date().toISOString()
      }, { merge: true });
    } catch {}
    localStorage.removeItem(`cloudsend_active_otp_${currentUsr.uid}`);

    // Update user record & profile (for registered accounts: verify email only, preserve avatar)
    const nowIso = new Date().toISOString();

    const updatedUser: AppUser = {
      ...currentUsr,
      email: cleanEmail,
      linkedEmail: cleanEmail,
    };
    setCurrentUser(updatedUser);
    currentUserRef.current = updatedUser;
    localStorage.setItem('cloudsend_custom_session', JSON.stringify(updatedUser));

    const updatedProfile: UserDevice = {
      ...(userProfile || {
        uid: currentUsr.uid,
        displayName: currentUsr.displayName || pickAuth('Người dùng', 'User', '用户'),
        deviceName: settings.deviceName,
        deviceType: settings.deviceType,
        avatarColor: settings.avatarColor || '#10B981',
        createdAt: nowIso,
      }),
      email: cleanEmail,
      linkedEmail: cleanEmail,
      isEmailVerified: true,
      emailVerifiedAt: nowIso,
    };
    setUserProfile(updatedProfile);
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(updatedProfile));

    try {
      await setDoc(doc(db, 'users', currentUsr.uid), {
        email: cleanEmail,
        linkedEmail: cleanEmail,
        isEmailVerified: true,
        emailVerifiedAt: nowIso,
      }, { merge: true });

      await updatePresence(currentUsr.uid, updatedProfile);

      const identifier = userProfile?.username || currentUsr.displayName || '';
      if (identifier) {
        const accountKey = await getAccountKey(identifier.trim().toLowerCase());
        await setDoc(doc(db, 'accounts', accountKey), {
          email: cleanEmail,
          linkedEmail: cleanEmail,
          isEmailVerified: true,
          emailVerifiedAt: nowIso,
        }, { merge: true }).catch(() => {});
      }
    } catch (err) {
      console.error('Error linking email in firestore:', err);
    }
  };

  const findLinkedAccountByUsernameAndEmail = async (
    requiredUsername: string,
    cleanEmail: string
  ): Promise<{ uid: string; profile: UserDevice }> => {
    const cleanUser = (requiredUsername || '').trim();
    if (!cleanUser) {
      const err = new Error(
        pickAuth(
          'Vui lòng nhập tên tài khoản trước khi sử dụng tính năng này.',
          'Please enter your username before using this sign-in method.',
          '请先输入用户名后再使用此登录方式。'
        )
      );
      (err as any).code = 'MISSING_USERNAME';
      throw err;
    }

    const lowerUser = cleanUser.toLowerCase();
    let targetUid: string | null = null;
    let targetProfile: UserDevice | null = null;
    let accountBackupEmail: string | undefined;
    let accountBackupLinkedEmail: string | undefined;

    // 1. Direct lookup on `accounts` by normalized username hash key
    try {
      const accountKey = await getAccountKey(lowerUser);
      const accountSnap = await getDoc(doc(db, 'accounts', accountKey));
      if (accountSnap.exists()) {
        const acc = accountSnap.data() as CustomAuthAccount;
        targetUid = acc.uid;
        accountBackupEmail = acc.email;
        accountBackupLinkedEmail = acc.linkedEmail;
        targetProfile = {
          uid: acc.uid,
          email: acc.linkedEmail || acc.email,
          linkedEmail: acc.linkedEmail,
          username: acc.username,
          displayName: acc.displayName || acc.username || cleanUser,
          deviceName: acc.deviceName || settingsRef.current.deviceName,
          deviceType: (acc.deviceType as DeviceType) || detectDeviceType(),
          avatarColor: acc.avatarColor || '#10B981',
          authProvider: 'account',
          isEmailVerified: Boolean((acc as any).isEmailVerified ?? acc.linkedEmail),
          createdAt: acc.createdAt || new Date().toISOString(),
        };
      }
    } catch (err) {
      console.warn('Accounts username lookup notice:', err);
    }

    // 2. Fallback lookup on `users` by exact username or displayName (supports mixed-case & OAuth profiles)
    if (!targetUid) {
      try {
        const [byUsername, byDisplayName] = await Promise.all([
          getDocs(query(collection(db, 'users'), where('username', '==', cleanUser), limit(3))),
          getDocs(query(collection(db, 'users'), where('displayName', '==', cleanUser), limit(3))),
        ]);
        const hitDoc = !byUsername.empty
          ? byUsername.docs[0]
          : !byDisplayName.empty
          ? byDisplayName.docs[0]
          : null;
        if (hitDoc) {
          const data = hitDoc.data() as UserDevice;
          targetUid = data.uid || hitDoc.id;
          targetProfile = { ...data, uid: targetUid };
        }
      } catch (err) {
        console.warn('Users username lookup notice:', err);
      }
    }

    // 3. Hydrate latest `users/{uid}` document so linkedEmail is always up to date
    if (targetUid) {
      try {
        const userSnap = await getDoc(doc(db, 'users', targetUid));
        if (userSnap.exists()) {
          const userData = userSnap.data() as UserDevice;
          targetProfile = {
            ...(targetProfile || {}),
            ...userData,
            uid: targetUid,
            linkedEmail: userData.linkedEmail || accountBackupLinkedEmail || targetProfile?.linkedEmail,
            email: userData.email || accountBackupEmail || targetProfile?.email || '',
          };
        }
      } catch {}
    }

    if (!targetUid || !targetProfile) {
      const err = new Error(
        pickAuth(
          `Không tìm thấy tài khoản nào có tên "${cleanUser}". Vui lòng kiểm tra lại tên tài khoản.`,
          `No account found with username "${cleanUser}". Please check the username.`,
          `未找到用户名为 "${cleanUser}" 的账号，请检查用户名。`
        )
      );
      (err as any).code = 'USERNAME_NOT_FOUND';
      throw err;
    }

    const linkedMail = (targetProfile.linkedEmail || accountBackupLinkedEmail || '').trim().toLowerCase();
    const realPrimaryMail = isRealEmail(targetProfile.email)
      ? (targetProfile.email || '').trim().toLowerCase()
      : isRealEmail(accountBackupEmail)
      ? (accountBackupEmail || '').trim().toLowerCase()
      : '';

    if (!linkedMail && !realPrimaryMail) {
      const err = new Error(
        pickAuth(
          `Tài khoản "${cleanUser}" chưa liên kết địa chỉ Email nào. Vui lòng vào Cài đặt → Bảo mật để liên kết Email trước.`,
          `Account "${cleanUser}" does not have a linked email address yet.`,
          `账号 "${cleanUser}" 尚未绑定任何邮箱地址。`
        )
      );
      (err as any).code = 'ACCOUNT_HAS_NO_LINKED_EMAIL';
      throw err;
    }

    if (cleanEmail !== linkedMail && cleanEmail !== realPrimaryMail) {
      const err = new Error(
        pickAuth(
          `Email "${cleanEmail}" không khớp hoặc chưa được liên kết với tài khoản "${cleanUser}".`,
          `Email "${cleanEmail}" does not match or is not linked to account "${cleanUser}".`,
          `邮箱 "${cleanEmail}" 与账号 "${cleanUser}" 不匹配或未绑定。`
        )
      );
      (err as any).code = 'EMAIL_NOT_MATCHED_TO_USER';
      throw err;
    }

    return { uid: targetUid, profile: targetProfile };
  };

  const generateSecureEmailLoginOtp = (): string => {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const digits = '23456789';
    const all = letters + digits;
    const randIdx = (max: number) => {
      if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return arr[0] % max;
      }
      return Math.floor(Math.random() * max);
    };
    const chars = [
      letters[randIdx(letters.length)],
      letters[randIdx(letters.length)],
      digits[randIdx(digits.length)],
      digits[randIdx(digits.length)],
      all[randIdx(all.length)],
      all[randIdx(all.length)],
    ];
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randIdx(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  };

  const sendEmailLoginOtp = async (targetEmail: string, requiredUsername: string) => {
    const cleanUser = (requiredUsername || '').trim();
    if (!cleanUser) {
      const err = new Error(
        pickAuth(
          'Vui lòng nhập tên tài khoản trước khi sử dụng tính năng này.',
          'Please enter your username first.',
          '请先输入用户名。'
        )
      );
      (err as any).code = 'MISSING_USERNAME';
      throw err;
    }

    const cleanEmail = (targetEmail || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanEmail || !emailRegex.test(cleanEmail) || !isRealEmail(cleanEmail)) {
      const err = new Error(
        pickAuth(
          'Email nhập sai định dạng. Vui lòng nhập đúng địa chỉ email (ví dụ: tenban@gmail.com).',
          'Email address format is invalid. Please enter a valid email address.',
          '邮箱格式不正确，请输入有效的邮箱地址。'
        )
      );
      (err as any).code = 'INVALID_EMAIL_FORMAT';
      throw err;
    }

    const found = await findLinkedAccountByUsernameAndEmail(cleanUser, cleanEmail);

    const banCheck = await checkUserBanStatus(cleanEmail, found.uid, {
      phone: found.profile.phone || found.profile.linkedPhone || null,
      linkedEmail: found.profile.linkedEmail || cleanEmail,
      linkedUids: found.profile.linkedUids,
    });
    if (banCheck.isBanned) {
      const err = new Error(
        banCheck.message ||
          pickAuth(
            'Tài khoản hoặc Email này đang bị DEV cấm đăng nhập.',
            'This account or email has been banned by DEV.',
            '此账号或邮箱已被 DEV 禁止登录。'
          )
      );
      (err as any).code = 'USER_BANNED';
      throw err;
    }

    const code = generateSecureEmailLoginOtp();
    const now = Date.now();
    const expiresTimestamp = now + 10 * 60 * 1000;
    const verificationId = `login_otp_${found.uid}_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`;
    const docPath = `email_verifications/${verificationId}`;

    const otpRecord = {
      id: verificationId,
      uid: found.uid,
      email: cleanEmail,
      code,
      purpose: 'login',
      attempts: 0,
      maxAttempts: 5,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(expiresTimestamp).toISOString(),
      expiresTimestamp,
      isUsed: false,
    };

    try {
      await setDoc(doc(db, 'email_verifications', verificationId), otpRecord);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    }

    let serverData: any = null;
    try {
      const resp = await fetch('/api/auth/send-verification-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code,
          username: found.profile.displayName || found.profile.username || cleanEmail,
          durationMinutes: 10,
          purpose: 'login',
        }),
      });
      serverData = await resp.json().catch(() => null);
      if (!resp.ok || !serverData?.success || !serverData?.isRealSmtp) {
        deleteDoc(doc(db, 'email_verifications', verificationId)).catch(() => {});
        throw new Error(
          serverData?.error ||
            pickAuth(
              'Không thể gửi email chứa mã xác nhận lúc này. Vui lòng thử lại sau ít phút.',
              'Could not deliver the verification email right now. Please try again shortly.',
              '暂时无法发送验证邮件，请稍后重试。'
            )
        );
      }
    } catch (err: any) {
      deleteDoc(doc(db, 'email_verifications', verificationId)).catch(() => {});
      throw new Error(
        err?.message ||
          pickAuth(
            'Lỗi kết nối máy chủ gửi Email. Vui lòng thử lại.',
            'Email delivery service error. Please try again.',
            '邮件发送服务连接错误，请重试。'
          )
      );
    }

    return {
      recipientEmail: cleanEmail,
      expiresTimestamp,
    };
  };

  const verifyEmailLoginOtp = async (targetEmail: string, inputCode: string, requiredUsername: string) => {
    const cleanUser = (requiredUsername || '').trim();
    const cleanEmail = (targetEmail || '').trim().toLowerCase();
    const cleanCode = (inputCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanUser) {
      throw new Error(
        pickAuth('Vui lòng nhập tên tài khoản trước.', 'Please enter your username first.', '请先输入用户名。')
      );
    }
    if (!cleanEmail || !emailRegex.test(cleanEmail) || !isRealEmail(cleanEmail)) {
      throw new Error(
        pickAuth(
          'Email nhập sai định dạng.',
          'Email address format is invalid.',
          '邮箱格式不正确。'
        )
      );
    }
    if (!cleanCode || cleanCode.length < 4) {
      throw new Error(
        pickAuth(
          'Vui lòng nhập đầy đủ mã xác nhận đã gửi về email.',
          'Please enter the full verification code sent to your email.',
          '请输入发送到您邮箱的完整验证码。'
        )
      );
    }

    const found = await findLinkedAccountByUsernameAndEmail(cleanUser, cleanEmail);

    const verificationId = `login_otp_${found.uid}_${cleanEmail.replace(/[^a-zA-Z0-9]/g, '_')}`;
    const docRef = doc(db, 'email_verifications', verificationId);
    const snap = await getDoc(docRef);

    if (!snap.exists()) {
      throw new Error(
        pickAuth(
          'Không tìm thấy mã xác nhận cho email này. Vui lòng nhấn gửi lại mã mới.',
          'No login code found for this email. Please request a new code.',
          '未找到该邮箱的登录验证码，请重新发送。'
        )
      );
    }

    const record = snap.data() as any;
    if (record.email !== cleanEmail) {
      throw new Error(pickAuth('Email không khớp với yêu cầu xác nhận.', 'Email does not match request.', '邮箱与验证请求不匹配。'));
    }
    if (record.isUsed) {
      throw new Error(
        pickAuth(
          'Mã này đã được sử dụng hoặc bị khóa sau nhiều lần nhập sai. Vui lòng gửi mã mới.',
          'This code has already been used or locked. Please request a new code.',
          '此验证码已被使用或锁定，请重新发送新验证码。'
        )
      );
    }
    if (Date.now() > (record.expiresTimestamp || 0)) {
      throw new Error(
        pickAuth(
          'Mã xác nhận đã hết hạn (10 phút). Vui lòng nhấn gửi lại mã mới.',
          'Verification code has expired (10 minutes). Please request a new one.',
          '验证码已过期（10 分钟），请重新获取。'
        )
      );
    }

    const attempts = Number(record.attempts || 0);
    const maxAttempts = Number(record.maxAttempts || 5);
    if (attempts >= maxAttempts) {
      await setDoc(docRef, { isUsed: true }, { merge: true }).catch(() => {});
      throw new Error(
        pickAuth(
          'Bạn đã nhập sai quá số lần cho phép. Vui lòng nhấn gửi lại mã mới.',
          'Too many incorrect attempts. Please request a new code.',
          '错误次数过多，请重新发送验证码。'
        )
      );
    }

    if (String(record.code || '').toUpperCase() !== cleanCode) {
      const nextAttempts = attempts + 1;
      await setDoc(
        docRef,
        {
          attempts: nextAttempts,
          ...(nextAttempts >= maxAttempts ? { isUsed: true } : {}),
        },
        { merge: true }
      ).catch(() => {});

      const err = new Error(
        nextAttempts >= maxAttempts
          ? pickAuth(
              'Bạn đã nhập sai quá 5 lần. Mã hiện tại đã bị hủy — vui lòng gửi mã mới.',
              'Too many failed attempts. Current code invalidated — please request a new code.',
              '错误超过 5 次，当前验证码已失效，请重新发送。'
            )
          : pickAuth(
              'Mã xác nhận không chính xác. Vui lòng kiểm tra lại hộp thư email.',
              'Incorrect verification code. Please check your email inbox.',
              '验证码不正确，请检查您的邮箱收件箱。'
            )
      );
      (err as any).code = 'OTP_MISMATCH';
      throw err;
    }

    // Consume OTP before creating session (single-use enforcement)
    await setDoc(
      docRef,
      {
        isUsed: true,
        usedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    const banCheck = await checkUserBanStatus(cleanEmail, found.uid, {
      phone: found.profile.phone || found.profile.linkedPhone || null,
      linkedEmail: found.profile.linkedEmail || cleanEmail,
      linkedUids: found.profile.linkedUids,
    });
    if (banCheck.isBanned) {
      throw new Error(
        banCheck.message ||
          pickAuth('Tài khoản này đã bị DEV cấm đăng nhập.', 'This account is banned by DEV.', '此账号已被 DEV 禁止登录。')
      );
    }

    if (auth.currentUser && auth.currentUser.uid !== found.uid) {
      isSuppressingAuthListenerRef.current = true;
      try {
        await signOut(auth);
      } catch {
      } finally {
        setTimeout(() => {
          isSuppressingAuthListenerRef.current = false;
        }, 1000);
      }
    }

    const nowIso = new Date().toISOString();
    const prof = found.profile;
    const resolvedDisplayName = prof.displayName || prof.username || cleanEmail.split('@')[0];
    const resolvedAvatar = sanitizeSocialAvatarUrl(prof.customAvatarUrl || prof.avatarUrl || prof.photoURL) || null;
    const resolvedProvider: AuthProviderType = prof.authProvider || 'account';

    const nextUserSession: AppUser = {
      uid: found.uid,
      email: prof.linkedEmail || prof.email || cleanEmail,
      displayName: resolvedDisplayName,
      photoURL: resolvedAvatar,
      authProvider: resolvedProvider,
      linkedEmail: prof.linkedEmail || cleanEmail,
      phone: prof.phone || prof.linkedPhone || null,
      linkedPhone: prof.linkedPhone || prof.phone || null,
      linkedUids: prof.linkedUids,
      googleUid: prof.googleUid,
      facebookUid: prof.facebookUid,
      githubUid: prof.githubUid,
    };

    const nextProfile: UserDevice = {
      ...prof,
      uid: found.uid,
      email: prof.linkedEmail || prof.email || cleanEmail,
      linkedEmail: prof.linkedEmail || cleanEmail,
      displayName: resolvedDisplayName,
      deviceName: prof.deviceName || settingsRef.current.deviceName,
      deviceType: detectDeviceType(),
      avatarColor: prof.avatarColor || settingsRef.current.avatarColor || '#10B981',
      customAvatarUrl: resolvedAvatar || prof.customAvatarUrl,
      authProvider: resolvedProvider,
      isEmailVerified: true,
      lastBrowser: detectBrowserInfo(),
      lastSeen: nowIso,
    };

    localStorage.setItem('cloudsend_custom_session', JSON.stringify(nextUserSession));
    localStorage.setItem('cloudsend_user_profile', JSON.stringify(nextProfile));

    setCurrentUser(nextUserSession);
    currentUserRef.current = nextUserSession;
    setUserProfile(nextProfile);
    userProfileRef.current = nextProfile;

    setSettings((prev) => ({
      ...prev,
      deviceName: nextProfile.deviceName || prev.deviceName,
      avatarColor: nextProfile.avatarColor || prev.avatarColor,
      customAvatarUrl: nextProfile.customAvatarUrl || prev.customAvatarUrl,
      equippedBadgeId:
        nextProfile.equippedBadgeId !== undefined ? nextProfile.equippedBadgeId : prev.equippedBadgeId,
      customBadgeText: nextProfile.customBadgeText ?? prev.customBadgeText,
    }));

    try {
      await setDoc(
        doc(db, 'users', found.uid),
        {
          lastBrowser: detectBrowserInfo(),
          lastSeen: nowIso,
        },
        { merge: true }
      );
    } catch {}

    setSavedAccounts(upsertSavedAccountFromSession(nextUserSession, nextProfile));
    await recordLoginSession(found.uid);
    await updatePresence(found.uid, nextProfile);
  };

  const getLoginSessions = async (): Promise<LoginSession[]> => {
    if (!currentUserRef.current) return [];
    const uid = currentUserRef.current.uid;
    const currentSid = typeof window !== 'undefined' ? localStorage.getItem('cloudsend_session_id') : null;

    let accurateLocation = detectLocationInfo();
    try {
      accurateLocation = await fetchSpecificLocation();
    } catch {
      accurateLocation = detectLocationInfo();
    }

    try {
      const q = query(collection(db, 'sessions'), where('uid', '==', uid));
      const snap = await getDocs(q);
      const list: LoginSession[] = [];

      snap.forEach((docSnap) => {
        const data = docSnap.data() as LoginSession;
        list.push({
          ...data,
          id: docSnap.id,
          isCurrent: docSnap.id === currentSid,
        });
      });

      // If current session is missing in list, construct and add it
      if (currentSid) {
        const currentSession: LoginSession = {
          id: currentSid,
          uid,
          deviceName: settingsRef.current.deviceName || pickAuth('Thiết bị này', 'This device', '当前设备'),
          deviceType: settingsRef.current.deviceType || (isSmartTv() ? 'tv' : detectDeviceType()),
          browser: detectBrowserInfo(),
          location: accurateLocation,
          loginAt: localStorage.getItem('cloudsend_session_time') || new Date().toISOString(),
          lastActive: new Date().toISOString(),
          isCurrent: true,
        };

        const existingIdx = list.findIndex(s => s.id === currentSid);
        if (existingIdx >= 0) {
          list[existingIdx] = {
            ...list[existingIdx],
            ...currentSession,
            browser: detectBrowserInfo(),
            location: accurateLocation,
          };
        } else {
          list.unshift(currentSession);
        }

        // Keep session record fresh in Firestore
        setDoc(doc(db, 'sessions', currentSid), currentSession, { merge: true }).catch(() => {});
      }

      // Sort current device first, then newest lastActive
      list.sort((a, b) => {
        if (a.isCurrent) return -1;
        if (b.isCurrent) return 1;
        return new Date(b.lastActive || b.loginAt).getTime() - new Date(a.lastActive || a.loginAt).getTime();
      });

      return list;
    } catch (err) {
      console.warn('Error fetching login sessions:', err);
      return [
        {
          id: currentSid || 'sess_current',
          uid,
          deviceName: settingsRef.current.deviceName || pickAuth('Thiết bị này', 'This device', '当前设备'),
          deviceType: settingsRef.current.deviceType || (isSmartTv() ? 'tv' : detectDeviceType()),
          browser: detectBrowserInfo(),
          location: accurateLocation,
          loginAt: localStorage.getItem('cloudsend_session_time') || new Date().toISOString(),
          lastActive: new Date().toISOString(),
          isCurrent: true,
        }
      ];
    }
  };

  const logoutSession = async (sessionId: string) => {
    const currentSid = typeof window !== 'undefined' ? localStorage.getItem('cloudsend_session_id') : null;
    try {
      await deleteDoc(doc(db, 'sessions', sessionId));
    } catch (err) {
      console.error('Failed to remove session:', err);
    }
    if (sessionId === currentSid) {
      await logout();
    }
  };

  const logoutAllDevices = async () => {
    const currentUsr = currentUserRef.current;
    if (!currentUsr) return;

    try {
      // 1. Delete all sessions in Firestore for this user
      const q = query(collection(db, 'sessions'), where('uid', '==', currentUsr.uid));
      const snap = await getDocs(q);
      const deletePromises = snap.docs.map(d => deleteDoc(d.ref));
      await Promise.all(deletePromises);

      // 2. Write logoutAllTimestamp trigger to users table
      await setDoc(doc(db, 'users', currentUsr.uid), {
        logoutAllTimestamp: new Date().toISOString(),
      }, { merge: true });
    } catch (err) {
      console.warn('Error during logout all devices broadcast:', err);
    }

    // 3. Log out current device as well
    await logout();
  };

  const updateSettings = async (newSettings: Partial<AppSettings>) => {
    if (newSettings.tvModeEnabled !== undefined) {
      if (newSettings.tvModeEnabled) {
        localStorage.setItem('cloudsend_tv_mode', 'true');
      } else {
        localStorage.removeItem('cloudsend_tv_mode');
      }
    }
    const isTvStored = typeof window !== 'undefined' && localStorage.getItem('cloudsend_tv_mode') === 'true';
    const isTv = isSmartTv() || isTvStored || newSettings.tvModeEnabled === true;
    const effectiveType: DeviceType = isTv ? 'tv' : detectDeviceType();

    const currentSettingsSnapshot = settingsRef.current;
    const currentUsr = currentUserRef.current;
    const latestProfile = userProfileRef.current;
    const isCurrentDev = isDevUser(currentUsr?.email);
    const isVerifiedUser = Boolean(
      latestProfile?.isEmailVerified ||
        latestProfile?.isPhoneVerified ||
        latestProfile?.linkedEmail ||
        latestProfile?.phone ||
        latestProfile?.linkedPhone ||
        (currentUsr?.email && !currentUsr.email.includes('@cloudsend.local') && !currentUsr.email.startsWith('guest_'))
    );
    const hasBadgeUpdate = Object.prototype.hasOwnProperty.call(newSettings, 'equippedBadgeId');
    const sanitizedNewBadge = hasBadgeUpdate
      ? (canEquipBadge(newSettings.equippedBadgeId, {
          isDev: isCurrentDev,
          isWebAdmin: Boolean(latestProfile?.isWebAdmin),
          isVerified: isVerifiedUser,
          unlockedBadgeIds: latestProfile?.unlockedBadgeIds,
          stats: latestProfile?.achievementStats,
        })
          ? (newSettings.equippedBadgeId || null)
          : null)
      : undefined;

    const normalizedVolumeUpdates: Partial<AppSettings> = {};
    if (newSettings.masterSoundVolume !== undefined) {
      normalizedVolumeUpdates.masterSoundVolume = snapVolumeStep(newSettings.masterSoundVolume, 100);
    }
    if (newSettings.transferSoundVolume !== undefined) {
      normalizedVolumeUpdates.transferSoundVolume = snapVolumeStep(newSettings.transferSoundVolume, 100);
    }
    if (newSettings.chatSoundVolume !== undefined) {
      normalizedVolumeUpdates.chatSoundVolume = snapVolumeStep(newSettings.chatSoundVolume, 100);
    }
    if (newSettings.clickSoundVolume !== undefined) {
      normalizedVolumeUpdates.clickSoundVolume = snapVolumeStep(newSettings.clickSoundVolume, 100);
    }
    if (newSettings.alertSoundVolume !== undefined) {
      normalizedVolumeUpdates.alertSoundVolume = snapVolumeStep(newSettings.alertSoundVolume, 100);
    }

    setSettings((prev) => {
      const updated = { 
        ...prev, 
        ...newSettings,
        ...normalizedVolumeUpdates,
        ...(hasBadgeUpdate ? { equippedBadgeId: sanitizedNewBadge } : {}),
        deviceType: effectiveType
      };
      return updated;
    });

    if (currentUsr) {
      const hasAvatarUpdate = Object.prototype.hasOwnProperty.call(newSettings, 'customAvatarUrl');
      const effectiveAvatar = hasAvatarUpdate
        ? newSettings.customAvatarUrl
        : (currentSettingsSnapshot.customAvatarUrl || userProfile?.customAvatarUrl || currentUsr.photoURL || undefined);

      const hasBannerUpdate = Object.prototype.hasOwnProperty.call(newSettings, 'bannerUrl');
      const effectiveBanner = hasBannerUpdate
        ? newSettings.bannerUrl
        : (userProfile?.bannerUrl || currentSettingsSnapshot.bannerUrl || undefined);

      if (hasAvatarUpdate) {
        const nextUserSession: AppUser = { ...currentUsr, photoURL: newSettings.customAvatarUrl || null };
        setCurrentUser(nextUserSession);
        currentUserRef.current = nextUserSession;
        localStorage.setItem('cloudsend_custom_session', JSON.stringify(nextUserSession));
      }

      const cleanUndefined = (obj: any): any => {
        if (!obj || typeof obj !== 'object') return obj;
        const cleaned: any = Array.isArray(obj) ? [] : {};
        for (const key of Object.keys(obj)) {
          const val = obj[key];
          if (val !== undefined) {
            cleaned[key] = (val && typeof val === 'object' && !(val instanceof Date)) ? cleanUndefined(val) : val;
          }
        }
        return cleaned;
      };

      const rawProfile = {
        uid: currentUsr.uid,
        email: currentUsr.email || '',
        displayName: userProfile?.displayName || currentUsr.displayName || newSettings.deviceName || currentUsr.email?.split('@')[0] || pickAuth('Người dùng', 'User', '用户'),
        createdAt: userProfile?.createdAt || new Date().toISOString(),
        ...(userProfile || {}),
        deviceName: newSettings.deviceName ?? currentSettingsSnapshot.deviceName,
        deviceType: effectiveType,
        avatarColor: newSettings.avatarColor ?? currentSettingsSnapshot.avatarColor,
        customAvatarUrl: effectiveAvatar || null,
        avatarUrl: effectiveAvatar || null,
        photoURL: effectiveAvatar || null,
        bannerUrl: effectiveBanner || null,
        customBio: newSettings.customBio !== undefined ? newSettings.customBio : (userProfile?.customBio || currentSettingsSnapshot.customBio || null),
        customBadgeText: newSettings.customBadgeText !== undefined ? newSettings.customBadgeText : (userProfile?.customBadgeText || currentSettingsSnapshot.customBadgeText || null),
        equippedBadgeId: hasBadgeUpdate
          ? sanitizedNewBadge
          : ((userProfile?.equippedBadgeId ?? currentSettingsSnapshot.equippedBadgeId) || null),
        customHexColor: (newSettings.customHexColor ?? userProfile?.customHexColor ?? currentSettingsSnapshot.customHexColor) || null,
      };

      const updatedProfile: UserDevice = cleanUndefined(rawProfile);
      userProfileRef.current = updatedProfile;
      setUserProfile(updatedProfile);
      localStorage.setItem('cloudsend_user_profile', JSON.stringify(updatedProfile));
      try {
        await setDoc(doc(db, 'users', currentUsr.uid), updatedProfile, { merge: true });
        await updatePresence(currentUsr.uid, updatedProfile, { force: true });
      } catch (err) {
        if (!markFirestoreWriteError(err)) {
          console.error('Failed to sync updated profile to firestore', err);
        }
      }
    }
  };

  const syncGoogleProfilePhoto = async (): Promise<string | null> => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user && res.user.photoURL) {
        const photoUrl = res.user.photoURL;
        const currentUsr = currentUserRef.current;
        if (currentUsr) {
          const updatedUser: AppUser = {
            ...currentUsr,
            photoURL: photoUrl,
          };
          setCurrentUser(updatedUser);
          currentUserRef.current = updatedUser;
          localStorage.setItem('cloudsend_custom_session', JSON.stringify(updatedUser));

          const updatedProf: UserDevice = {
            ...(userProfile || {
              uid: currentUsr.uid,
              displayName: currentUsr.displayName || pickAuth('Người dùng', 'User', '用户'),
              deviceName: settings.deviceName,
              deviceType: settings.deviceType,
              avatarColor: settings.avatarColor || '#10B981',
              createdAt: new Date().toISOString(),
              email: currentUsr.email || '',
            }),
            customAvatarUrl: photoUrl,
            avatarUrl: photoUrl,
            photoURL: photoUrl,
          };
          setUserProfile(updatedProf);
          localStorage.setItem('cloudsend_user_profile', JSON.stringify(updatedProf));

          setSettings((prev) => ({ ...prev, customAvatarUrl: photoUrl }));

          await setDoc(doc(db, 'users', currentUsr.uid), {
            customAvatarUrl: photoUrl,
            avatarUrl: photoUrl,
            photoURL: photoUrl,
          }, { merge: true });

          await updatePresence(currentUsr.uid, updatedProf, { force: true });
        }
        return photoUrl;
      }
      return null;
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return null;
      }
      console.warn('Sync Google photo error:', err);
      throw err;
    }
  };

  const linkSocialProvider = async (
    providerKey: 'google' | 'facebook' | 'github'
  ): Promise<{ email: string; photoURL: string | null; displayName?: string | null } | null> => {
    const providerObj =
      providerKey === 'google'
        ? googleProvider
        : providerKey === 'facebook'
        ? facebookProvider
        : githubProvider;
    const providerId =
      providerKey === 'google'
        ? 'google.com'
        : providerKey === 'facebook'
        ? 'facebook.com'
        : 'github.com';
    const providerLabel =
      providerKey === 'google' ? 'Google' : providerKey === 'facebook' ? 'Facebook' : 'GitHub';

    isLinkingAccountRef.current = true;
    isSuppressingAuthListenerRef.current = true;
    try {
      const currentUsr = currentUserRef.current;
      const isCustomOrGuest = Boolean(
        !currentUsr || currentUsr.authProvider === 'account' || currentUsr.uid.startsWith('u_') || currentUsr.uid.startsWith('guest_')
      );

      let resUser: FirebaseUser | null = null;
      let resAdditionalInfo: ReturnType<typeof getAdditionalUserInfo> = null;
      let fbAccessToken: string | undefined;

      if (!isCustomOrGuest && auth.currentUser) {
        const alreadyLinked = auth.currentUser.providerData?.some((p) => p.providerId === providerId);
        if (alreadyLinked) {
          resUser = auth.currentUser;
        } else {
          try {
            const linkedRes = await linkWithPopup(auth.currentUser, providerObj);
            resUser = linkedRes.user;
            resAdditionalInfo = getAdditionalUserInfo(linkedRes);
            if (providerKey === 'facebook') {
              const fbCred =
                FacebookAuthProvider.credentialFromResult(linkedRes) ||
                OAuthProvider.credentialFromResult(linkedRes);
              fbAccessToken = (fbCred as any)?.accessToken;
            }
          } catch (linkErr: any) {
            if (linkErr?.code === 'auth/provider-already-linked') {
              resUser = auth.currentUser;
            } else if (linkErr?.code === 'auth/credential-already-in-use') {
              throw new Error(
                pickAuth(
                  `Tài khoản ${providerLabel} này đã được gắn với một tài khoản ClSend khác trên hệ thống.`,
                  `This ${providerLabel} account is already linked to another ClSend account.`,
                  `该 ${providerLabel} 账号已绑定到其他 ClSend 账号。`
                )
              );
            } else {
              throw linkErr;
            }
          }
        }
      } else {
        const popupRes = await signInWithPopup(auth, providerObj);
        resUser = popupRes.user;
        resAdditionalInfo = getAdditionalUserInfo(popupRes);
        if (providerKey === 'facebook') {
          const fbCred =
            FacebookAuthProvider.credentialFromResult(popupRes) ||
            OAuthProvider.credentialFromResult(popupRes);
          fbAccessToken = (fbCred as any)?.accessToken;
        }
      }

      if (resUser) {
        const matchedProviderInfo = resUser.providerData?.find((p) => p.providerId === providerId);
        const rawEmail = (matchedProviderInfo?.email || resUser.email || '').trim().toLowerCase();
        const providerUid = matchedProviderInfo?.uid || resUser.uid;
        const socialDisplayName =
          (resAdditionalInfo?.profile as any)?.name ||
          (resAdditionalInfo?.profile as any)?.login ||
          matchedProviderInfo?.displayName ||
          resUser.displayName ||
          null;

        let photoUrl: string | null = matchedProviderInfo?.photoURL || resUser.photoURL || null;
        if (providerKey === 'facebook') {
          const resolvedFbPhoto = await resolveFacebookAvatarFromAuth(
            resUser,
            fbAccessToken,
            resAdditionalInfo?.profile as Record<string, any> | undefined
          );
          if (resolvedFbPhoto) photoUrl = resolvedFbPhoto;
        } else {
          photoUrl = sanitizeSocialAvatarUrl(photoUrl) || photoUrl;
        }

        const banCheck = await checkUserBanStatus(rawEmail || null, resUser.uid, {
          linkedEmail: rawEmail || null,
        });
        if (banCheck.isBanned) {
          if (isCustomOrGuest) {
            await signOut(auth).catch(() => {});
          }
          throw new Error(
            banCheck.message ||
              pickAuth(
                `Tài khoản ${providerLabel} này đã bị DEV CẤM. Không thể liên kết!`,
                `This ${providerLabel} account has been BANNED by DEV. Cannot link!`,
                `此 ${providerLabel} 账号已被 DEV 封禁，无法绑定！`
              )
          );
        }

        const nowIso = new Date().toISOString();

        if (currentUsr) {
          const mergedLinkedUids = Array.from(
            new Set(
              [
                ...(currentUsr.linkedUids || []),
                ...(userProfile?.linkedUids || []),
                ...(resUser.uid && resUser.uid !== currentUsr.uid ? [resUser.uid] : []),
                ...(providerUid && providerUid !== currentUsr.uid ? [providerUid] : []),
              ].filter(Boolean)
            )
          );

          const hasRealExistingEmail = Boolean(
            currentUsr.email && !currentUsr.email.includes('@cloudsend.local') && !currentUsr.email.startsWith('guest_')
          );
          const nextEmail =
            providerKey === 'google'
              ? rawEmail || currentUsr.email
              : hasRealExistingEmail
              ? currentUsr.email
              : rawEmail || currentUsr.email;
          const nextLinkedEmail =
            providerKey === 'google'
              ? rawEmail || currentUsr.linkedEmail
              : currentUsr.linkedEmail || rawEmail || null;

          const existingCustomAvatar = settingsRef.current.customAvatarUrl || userProfile?.customAvatarUrl;
          const nextAvatar = existingCustomAvatar || photoUrl || currentUsr.photoURL || null;

          const providerUidPatch: Record<string, any> = {};
          if (providerKey === 'google') providerUidPatch.googleUid = resUser.uid;
          if (providerKey === 'facebook') {
            providerUidPatch.facebookUid = resUser.uid;
            if (socialDisplayName) providerUidPatch.facebookName = socialDisplayName;
          }
          if (providerKey === 'github') {
            providerUidPatch.githubUid = resUser.uid;
            if (socialDisplayName) providerUidPatch.githubUsername = socialDisplayName;
          }

          const updatedUser: AppUser = {
            ...currentUsr,
            email: nextEmail,
            linkedEmail: nextLinkedEmail,
            linkedUids: mergedLinkedUids,
            photoURL: nextAvatar,
            ...(providerKey === 'google' ? { googleUid: resUser.uid } : {}),
            ...(providerKey === 'facebook' ? { facebookUid: resUser.uid } : {}),
            ...(providerKey === 'github' ? { githubUid: resUser.uid } : {}),
          };
          setCurrentUser(updatedUser);
          currentUserRef.current = updatedUser;
          localStorage.setItem('cloudsend_custom_session', JSON.stringify(updatedUser));

          const emailVerifiedPatch = rawEmail
            ? { isEmailVerified: true, emailVerifiedAt: nowIso }
            : {};

          const updatedProf: UserDevice = {
            ...(userProfile || {
              uid: currentUsr.uid,
              displayName: currentUsr.displayName || pickAuth('Người dùng', 'User', '用户'),
              deviceName: settings.deviceName,
              deviceType: settings.deviceType,
              avatarColor: settings.avatarColor || '#10B981',
              createdAt: nowIso,
            }),
            email: nextEmail || currentUsr.email || '',
            linkedEmail: nextLinkedEmail || currentUsr.email || '',
            linkedUids: mergedLinkedUids,
            ...providerUidPatch,
            ...emailVerifiedPatch,
            customAvatarUrl: nextAvatar || userProfile?.customAvatarUrl,
          };
          userProfileRef.current = updatedProf;
          setUserProfile(updatedProf);
          localStorage.setItem('cloudsend_user_profile', JSON.stringify(updatedProf));

          if (!existingCustomAvatar && photoUrl) {
            setSettings((prev) => ({ ...prev, customAvatarUrl: photoUrl || undefined }));
          }

          try {
            await setDoc(
              doc(db, 'users', currentUsr.uid),
              {
                email: nextEmail || currentUsr.email || '',
                linkedEmail: nextLinkedEmail || '',
                linkedUids: mergedLinkedUids,
                ...providerUidPatch,
                ...emailVerifiedPatch,
                ...(nextAvatar ? { customAvatarUrl: nextAvatar } : {}),
              },
              { merge: true }
            );
          } catch (e) {
            console.warn('Firestore set user notice:', e);
          }

          try {
            const identifier = userProfile?.username || currentUsr.displayName || '';
            let updatedAccount = false;
            const accPatch = {
              ...(nextEmail ? { email: nextEmail } : {}),
              ...(nextLinkedEmail ? { linkedEmail: nextLinkedEmail } : {}),
              linkedUids: mergedLinkedUids,
              ...providerUidPatch,
              ...emailVerifiedPatch,
            };
            if (identifier) {
              const accountKey = await getAccountKey(identifier.trim().toLowerCase());
              const accSnap = await getDoc(doc(db, 'accounts', accountKey));
              if (accSnap.exists()) {
                await setDoc(accSnap.ref, accPatch, { merge: true });
                updatedAccount = true;
              }
            }
            if (!updatedAccount) {
              const byUid = await getDocs(query(collection(db, 'accounts'), where('uid', '==', currentUsr.uid)));
              for (const d of byUid.docs) {
                await setDoc(d.ref, accPatch, { merge: true });
              }
            }
          } catch (e) {
            console.warn('Firestore set account notice:', e);
          }

          await updatePresence(currentUsr.uid, updatedProf).catch(() => {});

          if (currentUsr.authProvider === 'account' || currentUsr.uid.startsWith('u_')) {
            await signOut(auth).catch(() => {});
          }
        }
        return { email: rawEmail, photoURL: photoUrl, displayName: socialDisplayName };
      }
      return null;
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return null;
      }
      if (err?.code === 'auth/operation-not-allowed') {
        throw new Error(
          pickAuth(
            `Phương thức liên kết ${providerLabel} chưa được bật trong Firebase Console (Authentication → Sign-in method).`,
            `${providerLabel} sign-in provider is not enabled yet in Firebase Console.`,
            `Firebase 控制台中尚未启用 ${providerLabel} 登录方式。`
          )
        );
      }
      if (err?.code === 'auth/unauthorized-domain') {
        throw new Error(
          pickAuth(
            `Tên miền hiện tại chưa được cấp phép trong Firebase Console → Authentication → Authorized domains.`,
            `This domain is not authorized in Firebase Console → Authentication → Authorized domains.`,
            `当前域名尚未添加到 Firebase Console → Authentication → Authorized domains。`
          )
        );
      }
      console.warn(`Link ${providerLabel} account error:`, err);
      throw err;
    } finally {
      setTimeout(() => {
        isLinkingAccountRef.current = false;
        isSuppressingAuthListenerRef.current = false;
      }, 1500);
    }
  };

  const linkWithGoogleAccount = async () => linkSocialProvider('google');
  const linkWithFacebookAccount = async () => linkSocialProvider('facebook');
  const linkWithGithubAccount = async () => linkSocialProvider('github');

  const authMethodsRef = useRef({
    loginWithGoogle,
    loginWithFacebook,
    loginWithGithub,
    loginWithDiscord,
    loginWithSpotify,
    loginWithTwitch,
    loginWithGitlab,
    loginWithFigma,
    loginWithBitbucket,
    loginWithOAuthProvider,
    confirmPendingCredentialLink,
    clearPendingCredentialLink,
    loginWithEmail,
    loginWithAccount,
    registerWithEmail,
    registerWithSupabaseEmail,
    sendSupabaseEmailMagicOrOtp,
    verifySupabaseEmailOtpCode,
    registerWithAccount,
    loginAsGuest,
    logout,
    updateSettings,
    changePassword,
    updateDisplayName,
    linkEmail,
    linkPhoneNumber,
    sendEmailVerificationCode,
    verifyEmailCodeAndLink,
    sendEmailLoginOtp,
    verifyEmailLoginOtp,
    getLoginSessions,
    logoutSession,
    logoutAllDevices,
    syncGoogleProfilePhoto,
    linkWithGoogleAccount,
    linkWithFacebookAccount,
    linkWithGithubAccount,
    updatePresence,
    loginWithSyncPayload,
    switchToSavedAccount,
    removeSavedAccount,
  });

  authMethodsRef.current = {
    loginWithGoogle,
    loginWithFacebook,
    loginWithGithub,
    loginWithDiscord,
    loginWithSpotify,
    loginWithTwitch,
    loginWithGitlab,
    loginWithFigma,
    loginWithBitbucket,
    loginWithOAuthProvider,
    confirmPendingCredentialLink,
    clearPendingCredentialLink,
    loginWithEmail,
    loginWithAccount,
    registerWithEmail,
    registerWithSupabaseEmail,
    sendSupabaseEmailMagicOrOtp,
    verifySupabaseEmailOtpCode,
    registerWithAccount,
    loginAsGuest,
    logout,
    updateSettings,
    changePassword,
    updateDisplayName,
    linkEmail,
    linkPhoneNumber,
    sendEmailVerificationCode,
    verifyEmailCodeAndLink,
    sendEmailLoginOtp,
    verifyEmailLoginOtp,
    getLoginSessions,
    logoutSession,
    logoutAllDevices,
    syncGoogleProfilePhoto,
    linkWithGoogleAccount,
    linkWithFacebookAccount,
    linkWithGithubAccount,
    updatePresence,
    loginWithSyncPayload,
    switchToSavedAccount,
    removeSavedAccount,
  };

  const stableAuthMethods = useMemo(
    () => ({
      loginWithGoogle: (...args: Parameters<typeof loginWithGoogle>) => authMethodsRef.current.loginWithGoogle(...args),
      loginWithFacebook: (...args: Parameters<typeof loginWithFacebook>) => authMethodsRef.current.loginWithFacebook(...args),
      loginWithGithub: (...args: Parameters<typeof loginWithGithub>) => authMethodsRef.current.loginWithGithub(...args),
      loginWithDiscord: (...args: Parameters<typeof loginWithDiscord>) => authMethodsRef.current.loginWithDiscord(...args),
      loginWithSpotify: (...args: Parameters<typeof loginWithSpotify>) => authMethodsRef.current.loginWithSpotify(...args),
      loginWithTwitch: (...args: Parameters<typeof loginWithTwitch>) => authMethodsRef.current.loginWithTwitch(...args),
      loginWithGitlab: (...args: Parameters<typeof loginWithGitlab>) => authMethodsRef.current.loginWithGitlab(...args),
      loginWithFigma: (...args: Parameters<typeof loginWithFigma>) => authMethodsRef.current.loginWithFigma(...args),
      loginWithBitbucket: (...args: Parameters<typeof loginWithBitbucket>) => authMethodsRef.current.loginWithBitbucket(...args),
      loginWithOAuthProvider: (...args: Parameters<typeof loginWithOAuthProvider>) => authMethodsRef.current.loginWithOAuthProvider(...args),
      confirmPendingCredentialLink: (...args: Parameters<typeof confirmPendingCredentialLink>) => authMethodsRef.current.confirmPendingCredentialLink(...args),
      clearPendingCredentialLink: (...args: Parameters<typeof clearPendingCredentialLink>) => authMethodsRef.current.clearPendingCredentialLink(...args),
      loginWithEmail: (...args: Parameters<typeof loginWithEmail>) => authMethodsRef.current.loginWithEmail(...args),
      loginWithAccount: (...args: Parameters<typeof loginWithAccount>) => authMethodsRef.current.loginWithAccount(...args),
      registerWithEmail: (...args: Parameters<typeof registerWithEmail>) => authMethodsRef.current.registerWithEmail(...args),
      registerWithSupabaseEmail: (...args: Parameters<typeof registerWithSupabaseEmail>) => authMethodsRef.current.registerWithSupabaseEmail(...args),
      sendSupabaseEmailMagicOrOtp: (...args: Parameters<typeof sendSupabaseEmailMagicOrOtp>) => authMethodsRef.current.sendSupabaseEmailMagicOrOtp(...args),
      verifySupabaseEmailOtpCode: (...args: Parameters<typeof verifySupabaseEmailOtpCode>) => authMethodsRef.current.verifySupabaseEmailOtpCode(...args),
      registerWithAccount: (...args: Parameters<typeof registerWithAccount>) => authMethodsRef.current.registerWithAccount(...args),
      loginAsGuest: (...args: Parameters<typeof loginAsGuest>) => authMethodsRef.current.loginAsGuest(...args),
      logout: (...args: Parameters<typeof logout>) => authMethodsRef.current.logout(...args),
      updateSettings: (...args: Parameters<typeof updateSettings>) => authMethodsRef.current.updateSettings(...args),
      changePassword: (...args: Parameters<typeof changePassword>) => authMethodsRef.current.changePassword(...args),
      updateDisplayName: (...args: Parameters<typeof updateDisplayName>) => authMethodsRef.current.updateDisplayName(...args),
      linkEmail: (...args: Parameters<typeof linkEmail>) => authMethodsRef.current.linkEmail(...args),
      linkPhoneNumber: (...args: Parameters<typeof linkPhoneNumber>) => authMethodsRef.current.linkPhoneNumber(...args),
      sendEmailVerificationCode: (...args: Parameters<typeof sendEmailVerificationCode>) => authMethodsRef.current.sendEmailVerificationCode(...args),
      verifyEmailCodeAndLink: (...args: Parameters<typeof verifyEmailCodeAndLink>) => authMethodsRef.current.verifyEmailCodeAndLink(...args),
      sendEmailLoginOtp: (...args: Parameters<typeof sendEmailLoginOtp>) => authMethodsRef.current.sendEmailLoginOtp(...args),
      verifyEmailLoginOtp: (...args: Parameters<typeof verifyEmailLoginOtp>) => authMethodsRef.current.verifyEmailLoginOtp(...args),
      getLoginSessions: (...args: Parameters<typeof getLoginSessions>) => authMethodsRef.current.getLoginSessions(...args),
      logoutSession: (...args: Parameters<typeof logoutSession>) => authMethodsRef.current.logoutSession(...args),
      logoutAllDevices: (...args: Parameters<typeof logoutAllDevices>) => authMethodsRef.current.logoutAllDevices(...args),
      syncGoogleProfilePhoto: (...args: Parameters<typeof syncGoogleProfilePhoto>) => authMethodsRef.current.syncGoogleProfilePhoto(...args),
      linkWithGoogleAccount: (...args: Parameters<typeof linkWithGoogleAccount>) => authMethodsRef.current.linkWithGoogleAccount(...args),
      linkWithFacebookAccount: (...args: Parameters<typeof linkWithFacebookAccount>) => authMethodsRef.current.linkWithFacebookAccount(...args),
      linkWithGithubAccount: (...args: Parameters<typeof linkWithGithubAccount>) => authMethodsRef.current.linkWithGithubAccount(...args),
      updatePresence: (...args: Parameters<typeof updatePresence>) => authMethodsRef.current.updatePresence(...args),
      loginWithSyncPayload: (...args: Parameters<typeof loginWithSyncPayload>) => authMethodsRef.current.loginWithSyncPayload(...args),
      switchToSavedAccount: (...args: Parameters<typeof switchToSavedAccount>) => authMethodsRef.current.switchToSavedAccount(...args),
      removeSavedAccount: (...args: Parameters<typeof removeSavedAccount>) => authMethodsRef.current.removeSavedAccount(...args),
    }),
    []
  );

  const authContextValue = useMemo(
    () => ({
      currentUser,
      userProfile,
      settings,
      loading,
      pendingCredentialLink,
      savedAccounts,
      ...stableAuthMethods,
    }),
    [currentUser, userProfile, settings, loading, pendingCredentialLink, savedAccounts, stableAuthMethods]
  );

  return (
    <AuthContext.Provider value={authContextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const useOptionalAuth = () => {
  return useContext(AuthContext);
};

