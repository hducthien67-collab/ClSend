import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth, getClientDeviceId } from '../context/AuthContext';
import { useLanguage, pickLang, getLocaleTag } from '../context/LanguageContext';
import { auth } from '../firebase/config';
import { 
  X, 
  User, 
  Check, 
  Palette, 
  RefreshCw, 
  Bell,
  BellRing,
  Code2,
  Trophy,
  Bug,
  Scale
} from 'lucide-react';
import { LoginSession } from './types';
import { getDeviceTypeInfo, generateDefaultDeviceName } from '../utils/device';
import {
  getDesktopNotificationPermission,
  isDesktopNotificationsEnabled,
  DESKTOP_NOTIFY_CHANGE_EVENT,
  DesktopNotificationPermissionState,
} from '../utils/desktopNotification';
import { getPwaStorageEstimate, cleanAllPwaCachesAndBloat, StorageEstimateInfo } from '../utils/pwaStorageCleaner';
import { processProfileImageFile, ProfileMediaTarget } from '../utils/profileMedia';

import { isDevUser } from '../utils/devModeration';
import { useLocalDevMode } from '../utils/localDevMode';
import { DeveloperModePanel } from './DeveloperModePanel';
import { MobileSettingsView } from './mobile/MobileSettingsView';
import { AchievementsShowcase } from './AchievementsShowcase';
import { useAchievements } from '../context/AchievementContext';
import { usePeerSafety } from '../utils/peerSafety';
import { AccountSettingsTab } from './settings/AccountSettingsTab';
import {
  ProfileAppearanceStudio,
  SettingsDropZone,
  StudioSectionFilter,
} from './settings/ProfileAppearanceStudio';
import { SecuritySettingsTab } from './settings/SecuritySettingsTab';
import { NotificationsSoundSettingsTab } from './settings/NotificationsSoundSettingsTab';
import { AccountSwitcherModal } from './auth/AccountSwitcherModal';
import { snapVolumeStep } from '../utils/sound';

interface SettingsModalProps {
  isOpen: boolean;
  isClosing?: boolean;
  onClose: () => void;
  onOpenRules?: () => void;
  onOpenDevConsole?: () => void;
  onOpenDevPage?: () => void;
  onOpenAchievementsPage?: () => void;
  onOpenBugsPage?: () => void;
  onOpenQuickLogin?: () => void;
  onActiveTabChange?: (tabSeg?: string) => void;
  basePage?: string;
  initialTab?: string;
  showDataChannelAvatars?: boolean;
  forceMobileLayout?: boolean;
}

type SettingsTab = 'account' | 'profile_appearance' | 'alerts_sound' | 'notifications' | 'achievements' | 'developer';

function normalizeDesktopSettingsTab(raw?: string): SettingsTab {
  if (
    raw === 'profile_appearance' ||
    raw === 'profile-appearance' ||
    raw === 'profile' ||
    raw === 'appearance'
  ) {
    return 'profile_appearance';
  }
  if (
    raw === 'alerts_sound' ||
    raw === 'notifications-sound' ||
    raw === 'notifications_sound' ||
    raw === 'sound'
  ) {
    return 'alerts_sound';
  }
  if (raw === 'notifications' || raw === 'security' || raw === 'sessions') return 'notifications';
  if (raw === 'achievements') return 'achievements';
  if (raw === 'developer') return 'developer';
  return 'account';
}

function getInitialStudioSection(raw?: string): StudioSectionFilter {
  if (raw === 'profile') return 'profile';
  if (raw === 'appearance') return 'appearance';
  return 'all';
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ 
  isOpen, 
  isClosing = false,
  onClose, 
  onOpenRules, 
  onOpenDevConsole,
  onOpenDevPage,
  onOpenAchievementsPage,
  onOpenBugsPage,
  onOpenQuickLogin,
  onActiveTabChange,
  basePage = 'send',
  initialTab,
  forceMobileLayout = false,
}) => {
  const [isAccountSwitcherOpen, setIsAccountSwitcherOpen] = useState(false);
  const [isSmallScreen, setIsSmallScreen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = () => setIsSmallScreen(mq.matches);
    handleChange();
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);
  const { 
    currentUser, 
    userProfile, 
    settings, 
    updateSettings, 
    logout,
    changePassword,
    updateDisplayName,
    linkPhoneNumber,
    sendEmailVerificationCode,
    verifyEmailCodeAndLink,
    getLoginSessions,
    logoutSession,
    logoutAllDevices,
  } = useAuth();
  const { t, currentLang, setLanguage, messageLang, hasCustomMessageLang, setMessageLang, languages } = useLanguage();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);
  
  // Tab Management
  const [activeTab, setActiveTab] = useState<SettingsTab>(() => normalizeDesktopSettingsTab(initialTab));
  const [studioInitialSection, setStudioInitialSection] = useState<StudioSectionFilter>(() =>
    getInitialStudioSection(initialTab)
  );
  const [isMessageLangExpanded, setIsMessageLangExpanded] = useState(false);
  const activeMessageLangObj = useMemo(
    () => languages.find((l) => l.code === messageLang) || languages[0],
    [languages, messageLang]
  );
  const isDev = isDevUser(currentUser?.email);
  const { unlocked100Count, achievementLevel } = useAchievements();
  const { canAccessDevTab, audioOverclockActive, maxSoundVolume } = useLocalDevMode(isDev);
  const { blockedPeers, guardMode, setGuardMode, unblockPeer } = usePeerSafety();

  const prevTabBeforeStudioRef = useRef<SettingsTab>('account');
  const wasOpenRef = useRef(false);
  const lastAppliedInitialTabRef = useRef<string | undefined>(initialTab);
  const selfReportedTabRef = useRef<string | undefined>(undefined);

  const getTabSegment = (tab: SettingsTab) =>
    tab === 'notifications'
      ? 'security'
      : tab === 'alerts_sound'
      ? 'notifications-sound'
      : tab === 'profile_appearance'
      ? 'profile-appearance'
      : tab;

  const syncSettingsRoute = (tab: SettingsTab) => {
    const tabSeg = getTabSegment(tab);
    selfReportedTabRef.current = tabSeg;
    onActiveTabChange?.(tabSeg);
  };

  const handleSelectSettingsTab = (tab: SettingsTab) => {
    if (tab === 'profile_appearance' && activeTab !== 'profile_appearance') {
      prevTabBeforeStudioRef.current = activeTab;
    }
    setActiveTab(tab);
    syncSettingsRoute(tab);
  };

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    const justOpened = !wasOpenRef.current;
    const externalTabChanged =
      Boolean(initialTab) &&
      initialTab !== lastAppliedInitialTabRef.current &&
      initialTab !== selfReportedTabRef.current;

    if (justOpened || externalTabChanged) {
      wasOpenRef.current = true;
      lastAppliedInitialTabRef.current = initialTab;
      if (initialTab) {
        const normalized = normalizeDesktopSettingsTab(initialTab);
        setActiveTab(normalized);
        setStudioInitialSection(getInitialStudioSection(initialTab));
        if (!forceMobileLayout && !isSmallScreen) {
          const seg = getTabSegment(normalized);
          selfReportedTabRef.current = seg;
          onActiveTabChange?.(seg);
        }
      } else if (!forceMobileLayout && !isSmallScreen) {
        const seg = getTabSegment(activeTab);
        selfReportedTabRef.current = seg;
        onActiveTabChange?.(seg);
      }
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (activeTab === 'developer' && !canAccessDevTab) {
      setActiveTab('account');
    }
  }, [activeTab, canAccessDevTab]);

  // Device & Preference Form States
  const [deviceName, setDeviceName] = useState(settings.deviceName);
  const [autoAccept, setAutoAccept] = useState(settings.autoAccept);
  const [soundEnabled, setSoundEnabled] = useState(settings.soundEnabled);
  const [notifyFileTransfer, setNotifyFileTransfer] = useState(settings.notifyFileTransfer ?? true);
  const [notifyChatMessages, setNotifyChatMessages] = useState(settings.notifyChatMessages ?? true);
  const [notifyWebAlerts, setNotifyWebAlerts] = useState(settings.notifyWebAlerts ?? true);
  const [masterSoundVolume, setMasterSoundVolume] = useState(() => snapVolumeStep(settings.masterSoundVolume, 100));
  const [transferSoundVolume, setTransferSoundVolume] = useState(() => snapVolumeStep(settings.transferSoundVolume, 100));
  const [chatSoundVolume, setChatSoundVolume] = useState(() => snapVolumeStep(settings.chatSoundVolume, 100));
  const [clickSoundVolume, setClickSoundVolume] = useState(() => snapVolumeStep(settings.clickSoundVolume, 100));
  const [alertSoundVolume, setAlertSoundVolume] = useState(() => snapVolumeStep(settings.alertSoundVolume, 100));
  const [desktopNotifPermission, setDesktopNotifPermission] = useState<DesktopNotificationPermissionState>(() =>
    getDesktopNotificationPermission()
  );
  const [desktopNotifEnabled, setDesktopNotifEnabled] = useState<boolean>(() =>
    isDesktopNotificationsEnabled()
  );

  useEffect(() => {
    const syncDesktopNotif = () => {
      setDesktopNotifPermission(getDesktopNotificationPermission());
      setDesktopNotifEnabled(isDesktopNotificationsEnabled());
    };
    window.addEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncDesktopNotif);
    window.addEventListener('focus', syncDesktopNotif);
    return () => {
      window.removeEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncDesktopNotif);
      window.removeEventListener('focus', syncDesktopNotif);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const wasAlreadyModalOpen = document.body.classList.contains('modal-open');
    document.body.classList.add('modal-open');
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isAccountSwitcherOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
      if (!wasAlreadyModalOpen) {
        document.body.classList.remove('modal-open');
      }
    };
  }, [isOpen, isAccountSwitcherOpen, onClose]);

  // Clamp volumes down ONLY if the overclock ceiling was turned off or lowered below current slider levels
  useEffect(() => {
    const patch: Record<string, number> = {};
    if (masterSoundVolume > maxSoundVolume) {
      const clamped = snapVolumeStep(maxSoundVolume, 100, maxSoundVolume);
      setMasterSoundVolume(clamped);
      patch.masterSoundVolume = clamped;
    }
    if (transferSoundVolume > maxSoundVolume) {
      const clamped = snapVolumeStep(maxSoundVolume, 100, maxSoundVolume);
      setTransferSoundVolume(clamped);
      patch.transferSoundVolume = clamped;
    }
    if (chatSoundVolume > maxSoundVolume) {
      const clamped = snapVolumeStep(maxSoundVolume, 100, maxSoundVolume);
      setChatSoundVolume(clamped);
      patch.chatSoundVolume = clamped;
    }
    if (clickSoundVolume > maxSoundVolume) {
      const clamped = snapVolumeStep(maxSoundVolume, 100, maxSoundVolume);
      setClickSoundVolume(clamped);
      patch.clickSoundVolume = clamped;
    }
    if (alertSoundVolume > maxSoundVolume) {
      const clamped = snapVolumeStep(maxSoundVolume, 100, maxSoundVolume);
      setAlertSoundVolume(clamped);
      patch.alertSoundVolume = clamped;
    }
    if (Object.keys(patch).length > 0) {
      void updateSettings(patch);
    }
  }, [maxSoundVolume]);
  
  // Profile Form States
  const [avatarColor, setAvatarColor] = useState(settings.avatarColor);
  const [customBadgeText, setCustomBadgeText] = useState<string>(settings.customBadgeText || pick('Thành viên ClSend', 'ClSend Member', 'ClSend 成员'));
  const [customBio, setCustomBio] = useState<string>(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed file transfer.', '随时准备高速收发文件。'));
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | undefined>(settings.customAvatarUrl);
  const [customBannerUrl, setCustomBannerUrl] = useState<string | undefined>(settings.bannerUrl);

  const [viewMode, setViewMode] = useState<'auto' | 'mobile' | 'desktop'>(settings.viewMode || 'auto');

  const [activeDropZone, setActiveDropZone] = useState<SettingsDropZone>(null);
  const [isDraggingOverSettings, setIsDraggingOverSettings] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState<ProfileMediaTarget | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  // Saving state
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Account & Security States
  const rawUsername = userProfile?.username || (currentUser?.email?.includes('@cloudsend.local') ? currentUser.email.split('@')[0] : (currentUser?.displayName || ''));
  const [copiedUsername, setCopiedUsername] = useState(false);

  // Change Password States
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Display Name States
  const [editDisplayName, setEditDisplayName] = useState(userProfile?.displayName || currentUser?.displayName || '');
  const [isUpdatingDisplayName, setIsUpdatingDisplayName] = useState(false);
  const [displayNameSuccess, setDisplayNameSuccess] = useState<string | null>(null);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);

  // Gmail OTP Verification & Linking
  const isSocialOnlyAccount = Boolean(
    !userProfile?.username &&
      auth.currentUser?.providerData?.some(
        (p: any) => p.providerId === 'google.com' || p.providerId === 'facebook.com' || p.providerId === 'github.com'
      )
  );
  const isGoogleUser = Boolean(
    auth.currentUser?.providerData?.some((p: any) => p.providerId === 'google.com')
  );
  const isLinkedEmail = Boolean(currentUser?.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_'));
  const isEmailFullyVerified = Boolean(userProfile?.isEmailVerified || (isLinkedEmail && userProfile?.linkedEmail));
  const [linkEmailInput, setLinkEmailInput] = useState(isLinkedEmail ? (currentUser?.email || userProfile?.linkedEmail || '') : '');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpExpiresTimestamp, setOtpExpiresTimestamp] = useState<number | null>(null);
  const [otpTimeLeftSeconds, setOtpTimeLeftSeconds] = useState<number>(0);
  const [isOtpExpired, setIsOtpExpired] = useState(false);
  const [otpServerNote, setOtpServerNote] = useState<string | null>(null);
  const [otpBackupCode, setOtpBackupCode] = useState<string | null>(null);
  const [isEditingLinkedEmail, setIsEditingLinkedEmail] = useState(false);
  const [linkEmailSuccess, setLinkEmailSuccess] = useState<string | null>(null);
  const [linkEmailError, setLinkEmailError] = useState<string | null>(null);

  // Phone Number Linking
  const currentLinkedPhone = userProfile?.phone || userProfile?.linkedPhone || userProfile?.phoneNumber || currentUser?.phone || '';
  const [phoneInput, setPhoneInput] = useState(currentLinkedPhone);
  const [isLinkingPhone, setIsLinkingPhone] = useState(false);
  const [phoneLinkSuccess, setPhoneLinkSuccess] = useState<string | null>(null);
  const [phoneLinkError, setPhoneLinkError] = useState<string | null>(null);

  // Storage Cache Cleaner State
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(null);
  const [isCleaningStorage, setIsCleaningStorage] = useState(false);
  const [storageCleanSuccess, setStorageCleanSuccess] = useState<string | null>(null);

  // Login Sessions State
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);

  // Logout States
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [showLogoutAllConfirm, setShowLogoutAllConfirm] = useState(false);

  // Pairing Code
  const [copiedPairingCode, setCopiedPairingCode] = useState(false);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>(() => {
    return typeof window !== 'undefined' ? getClientDeviceId() : '';
  });

  const pairingCode = useMemo(() => {
    if (!currentDeviceId) return '------';
    return currentDeviceId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  }, [currentDeviceId]);

  useEffect(() => {
    if (isOpen) {
      setDeviceName(settings.deviceName);
      setAvatarColor(settings.avatarColor);
      setAutoAccept(settings.autoAccept);
      setSoundEnabled(settings.soundEnabled);
      setNotifyFileTransfer(settings.notifyFileTransfer ?? true);
      setNotifyChatMessages(settings.notifyChatMessages ?? true);
      setNotifyWebAlerts(settings.notifyWebAlerts ?? true);
      setMasterSoundVolume(snapVolumeStep(settings.masterSoundVolume, 100, maxSoundVolume));
      setTransferSoundVolume(snapVolumeStep(settings.transferSoundVolume, 100, maxSoundVolume));
      setChatSoundVolume(snapVolumeStep(settings.chatSoundVolume, 100, maxSoundVolume));
      setClickSoundVolume(snapVolumeStep(settings.clickSoundVolume, 100, maxSoundVolume));
      setAlertSoundVolume(snapVolumeStep(settings.alertSoundVolume, 100, maxSoundVolume));
      setCustomBadgeText(settings.customBadgeText || pick('Thành viên ClSend', 'ClSend Member', 'ClSend 成员'));
      setCustomBio(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed file transfer.', '随时准备高速收发文件。'));
      setCustomAvatarUrl(settings.customAvatarUrl);
      setCustomBannerUrl(settings.bannerUrl);
      setViewMode(settings.viewMode || 'auto');
      setEditDisplayName(userProfile?.displayName || currentUser?.displayName || '');
      setLinkEmailInput(isLinkedEmail ? (currentUser?.email || userProfile?.linkedEmail || '') : '');
      setPhoneInput(currentLinkedPhone);
      setLinkEmailError(null);
      setLinkEmailSuccess(null);
      setOtpServerNote(null);
      setOtpBackupCode(null);
      setIsOtpSent(false);
      setOtpCodeInput('');
      setOtpExpiresTimestamp(null);
      setIsOtpExpired(false);
      setIsEditingLinkedEmail(false);
      setPhoneLinkError(null);
      setPhoneLinkSuccess(null);
      setMediaError(null);
      setActiveDropZone(null);
      setIsDraggingOverSettings(false);
    }
  }, [isOpen, settings, currentUser, userProfile, isLinkedEmail, currentLinkedPhone]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'account') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      getPwaStorageEstimate()
        .then((info) => {
          if (!cancelled) setStorageInfo(info);
        })
        .catch(() => {});
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const clearDragState = () => {
      setIsDraggingOverSettings(false);
      setActiveDropZone(null);
    };
    window.addEventListener('dragend', clearDragState);
    window.addEventListener('drop', clearDragState);
    return () => {
      window.removeEventListener('dragend', clearDragState);
      window.removeEventListener('drop', clearDragState);
    };
  }, [isOpen]);

  const fetchSessions = async () => {
    setIsLoadingSessions(true);
    try {
      const list = await getLoginSessions();
      setSessions(list);
    } catch {
      // ignore
    } finally {
      setIsLoadingSessions(false);
    }
  };

  const handleLogoutSession = async (sessionId: string) => {
    await logoutSession(sessionId);
    await fetchSessions();
  };

  useEffect(() => {
    if (isOpen && activeTab === 'notifications') {
      fetchSessions();
    }
  }, [isOpen, activeTab]);

  useEffect(() => {
    if (!isOtpSent || !otpExpiresTimestamp) return;

    const updateTimer = () => {
      const now = Date.now();
      const diffMs = otpExpiresTimestamp - now;
      const secondsLeft = Math.max(0, Math.floor(diffMs / 1000));
      setOtpTimeLeftSeconds(secondsLeft);

      if (secondsLeft <= 0) {
        setIsOtpExpired(true);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [isOtpSent, otpExpiresTimestamp]);

  const formatOtpCountdown = (totalSec: number) => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleProfileMediaFile = async (file: File, target: ProfileMediaTarget) => {
    setMediaError(null);
    setIsUploadingMedia(target);
    try {
      const result = await processProfileImageFile(file, target);
      if (!result) return;
      if (target === 'avatar') {
        setCustomAvatarUrl(result);
        await updateSettings({ customAvatarUrl: result });
      } else {
        setCustomBannerUrl(result);
        await updateSettings({ bannerUrl: result });
      }
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } catch (err: any) {
      setMediaError(
        err?.message ||
          pick(
            'Không thể xử lý tệp ảnh này. Vui lòng thử ảnh PNG, JPG, WebP hoặc GIF khác.',
            'Could not process this image file. Please try another PNG, JPG, WebP or GIF.',
            '无法处理该图片文件，请尝试其他 PNG、JPG、WebP 或 GIF。'
          )
      );
    } finally {
      setIsUploadingMedia(null);
    }
  };

  const handleAvatarFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleProfileMediaFile(file, 'avatar');
  };

  const handleBannerFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleProfileMediaFile(file, 'banner');
  };

  const handleCleanStorage = async () => {
    setIsCleaningStorage(true);
    setStorageCleanSuccess(null);
    try {
      const { freedMb } = await cleanAllPwaCachesAndBloat();
      const updated = await getPwaStorageEstimate();
      setStorageInfo(updated);
      setStorageCleanSuccess(
        pick('Đã giải phóng {size} bộ nhớ đệm.', 'Freed {size} of cache storage.', '已释放 {size} 缓存空间。').replace(
          '{size}',
          freedMb > 0 ? `${freedMb} MB` : pick('toàn bộ', 'all', '全部')
        )
      );
      setTimeout(() => setStorageCleanSuccess(null), 3500);
    } catch (e: any) {
      console.warn('Storage clean error:', e);
    } finally {
      setIsCleaningStorage(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    const nextDeviceName = (deviceName || settings.deviceName).trim();
    const nextDisplayName = (editDisplayName || userProfile?.displayName || currentUser?.displayName || nextDeviceName).trim();
    const currentCanonicalName = (userProfile?.displayName || currentUser?.displayName || '').trim();
    await updateSettings({
      deviceName: nextDeviceName,
      avatarColor,
      autoAccept,
      soundEnabled,
      notifyFileTransfer,
      notifyChatMessages,
      notifyWebAlerts,
      masterSoundVolume,
      transferSoundVolume,
      chatSoundVolume,
      clickSoundVolume,
      alertSoundVolume,
      customBadgeText: customBadgeText.trim(),
      customBio: customBio.trim(),
      customAvatarUrl,
      bannerUrl: customBannerUrl,
      viewMode,
    });
    if (nextDisplayName && nextDisplayName !== currentCanonicalName) {
      try {
        await updateDisplayName(nextDisplayName);
      } catch {
        // ignore
      }
    }
    setIsSaving(false);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2200);
  };

  const handleCopyPairingCode = () => {
    if (!pairingCode) return;
    navigator.clipboard.writeText(pairingCode);
    setCopiedPairingCode(true);
    setTimeout(() => setCopiedPairingCode(false), 2000);
  };

  const handleRegeneratePairingCode = () => {
    const newId = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
    localStorage.setItem('cloudsend_client_device_id', newId);
    setCurrentDeviceId(newId);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleRandomizeDeviceName = () => {
    const newName = generateDefaultDeviceName(settings.deviceType);
    setDeviceName(newName);
    setEditDisplayName(newName);
  };

  const handleCopyUsername = () => {
    if (rawUsername) {
      navigator.clipboard.writeText(rawUsername);
      setCopiedUsername(true);
      setTimeout(() => setCopiedUsername(false), 2000);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError(pick('Vui lòng nhập mật khẩu hiện tại.', 'Please enter your current password.', '请输入当前密码。'));
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError(pick('Mật khẩu mới phải có ít nhất 6 ký tự.', 'New password must be at least 6 characters.', '新密码至少需要 6 个字符。'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(pick('Mật khẩu xác nhận mới không khớp.', 'New confirm password does not match.', '两次输入的新密码不一致。'));
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess(pick('Đổi mật khẩu tài khoản thành công!', 'Password updated successfully!', '账号密码修改成功！'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => setPasswordSuccess(null), 3000);
    } catch (err: any) {
      setPasswordError(err?.message || pick('Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu cũ.', 'Failed to update password. Please verify your current password.', '无法修改密码，请检查当前密码是否正确。'));
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleDirectLogout = async () => {
    setIsLoggingOut(true);
    onClose();
    await logout();
  };

  const deviceInfo = getDeviceTypeInfo(settings.deviceType, currentLang);

  const handleLinkPhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneLinkError(null);
    setPhoneLinkSuccess(null);
    setIsLinkingPhone(true);
    try {
      const saved = await linkPhoneNumber(phoneInput);
      setPhoneInput(saved);
      setPhoneLinkSuccess(pick('Đã liên kết SĐT {val} thành công!', 'Linked phone {val} successfully!', '已成功绑定手机号 {val}！').replace('{val}', saved));
      setTimeout(() => setPhoneLinkSuccess(null), 4000);
    } catch (err: any) {
      setPhoneLinkError(err?.message || pick('Không thể liên kết số điện thoại.', 'Unable to link phone number.', '无法绑定手机号。'));
    } finally {
      setIsLinkingPhone(false);
    }
  };

  const handleSendEmailOtp = async () => {
    setLinkEmailError(null);
    setLinkEmailSuccess(null);
    setIsSendingOtp(true);
    try {
      const res = await sendEmailVerificationCode(linkEmailInput);
      setIsOtpSent(true);
      setOtpCodeInput('');
      setOtpExpiresTimestamp(res.expiresTimestamp);
      setOtpTimeLeftSeconds(Math.max(0, Math.floor((res.expiresTimestamp - Date.now()) / 1000)));
      setIsOtpExpired(false);
      if (res.isRealSmtp) {
        setOtpServerNote(null);
        setOtpBackupCode(null);
      } else {
        setOtpServerNote(
          res.serverMessage ||
            pick(
              'Hệ thống đã tạo mã xác thực OTP 6 chữ số (hiệu lực 15 phút).',
              'Generated a 6-digit OTP verification code (valid for 15 minutes).',
              '已生成 6 位 OTP 验证码（有效期 15 分钟）。'
            )
        );
        setOtpBackupCode(res.code);
      }
    } catch (err: any) {
      setLinkEmailError(err?.message || pick('Không thể gửi mã OTP.', 'Could not send OTP code.', '无法发送 OTP 验证码。'));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkEmailError(null);
    setLinkEmailSuccess(null);
    setIsVerifyingOtp(true);
    try {
      await verifyEmailCodeAndLink(linkEmailInput, otpCodeInput);
      setIsOtpSent(false);
      setOtpCodeInput('');
      setOtpExpiresTimestamp(null);
      setIsOtpExpired(false);
      setOtpServerNote(null);
      setOtpBackupCode(null);
      setIsEditingLinkedEmail(false);
      setLinkEmailSuccess(
        pick('Xác thực OTP và liên kết Email {val} thành công!', 'Verified OTP and linked {val} successfully!', 'OTP 验证并绑定邮箱 {val} 成功！').replace(
          '{val}',
          linkEmailInput.trim().toLowerCase()
        )
      );
      setTimeout(() => setLinkEmailSuccess(null), 5000);
    } catch (err: any) {
      if (err?.code === 'OTP_EXPIRED') {
        setIsOtpExpired(true);
      }
      setLinkEmailError(err?.message || pick('Mã xác thực OTP không hợp lệ.', 'Invalid OTP verification code.', 'OTP 验证码无效。'));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleCancelEmailOtp = () => {
    setIsOtpSent(false);
    setOtpCodeInput('');
    setOtpExpiresTimestamp(null);
    setIsOtpExpired(false);
    setOtpServerNote(null);
    setOtpBackupCode(null);
    setLinkEmailError(null);
  };

  const formatSessionTime = (isoString?: string) => {
    if (!isoString) return pick('Vừa xong', 'Just now', '刚刚');
    try {
      const d = new Date(isoString);
      return d.toLocaleString(getLocaleTag(currentLang), {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return isoString;
    }
  };

  if (!isOpen) return null;

  if (forceMobileLayout || isSmallScreen) {
    return (
      <MobileSettingsView
        isOpen={isOpen}
        isClosing={isClosing}
        onClose={onClose}
        onOpenRules={onOpenRules}
        onOpenDevConsole={onOpenDevConsole}
        onOpenDevPage={onOpenDevPage}
        onOpenAchievementsPage={onOpenAchievementsPage}
        onOpenBugsPage={onOpenBugsPage}
        onOpenQuickLogin={onOpenQuickLogin}
        onActiveTabChange={onActiveTabChange}
        basePage={basePage}
        initialScreen={initialTab}
      />
    );
  }

  const displayName = userProfile?.displayName || currentUser?.displayName || pick('Người dùng ClSend', 'ClSend User', 'ClSend 用户');
  const displayUsername = rawUsername || 'hducthien';
  const displayAvatar = customAvatarUrl || currentUser?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`;

  if (activeTab === 'profile_appearance') {
    return (
      <ProfileAppearanceStudio
        currentLang={currentLang}
        initialSection={studioInitialSection}
        onBack={() => handleSelectSettingsTab(prevTabBeforeStudioRef.current)}
        onCloseAll={onClose}
        onSave={handleSave}
        isSaving={isSaving}
        savedSuccess={savedSuccess}
        mediaError={mediaError}
        editDisplayName={editDisplayName}
        onChangeDisplayName={(val) => {
          setEditDisplayName(val);
          setDeviceName(val);
        }}
        avatarColor={avatarColor}
        onChangeAvatarColor={setAvatarColor}
        customAvatarUrl={customAvatarUrl}
        onClearAvatarUrl={() => {
          setCustomAvatarUrl(undefined);
          updateSettings({ customAvatarUrl: undefined });
        }}
        customBannerUrl={customBannerUrl}
        onClearBannerUrl={() => {
          setCustomBannerUrl(undefined);
          updateSettings({ bannerUrl: undefined });
        }}
        customBadgeText={customBadgeText}
        onChangeCustomBadgeText={setCustomBadgeText}
        customBio={customBio}
        onChangeCustomBio={setCustomBio}
        displayName={displayName}
        displayUsername={displayUsername}
        activeDropZone={activeDropZone}
        setActiveDropZone={setActiveDropZone}
        isDraggingOverSettings={isDraggingOverSettings}
        setIsDraggingOverSettings={setIsDraggingOverSettings}
        isUploadingMedia={isUploadingMedia}
        avatarFileInputRef={avatarFileInputRef}
        bannerFileInputRef={bannerFileInputRef}
        onAvatarFileUpload={handleAvatarFileUpload}
        onBannerFileUpload={handleBannerFileUpload}
        onProfileMediaFile={handleProfileMediaFile}
        viewMode={viewMode}
        onChangeViewMode={(mode) => {
          setViewMode(mode);
          updateSettings({ viewMode: mode });
        }}
        pick={pick}
      />
    );
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 ${isClosing ? 'clsend-backdrop-exit' : 'clsend-backdrop-enter'}`}
      onDragEnter={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingOverSettings(false);
          setActiveDropZone(null);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOverSettings(false);
        setActiveDropZone(null);
      }}
    >
      
      {/* Main Settings Frame Modal */}
      <div 
        id="settings-modal-card"
        data-modal-drop-boundary="true"
        className={`${isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'} relative w-full ${
          activeTab === 'achievements' || (activeTab === 'alerts_sound' && audioOverclockActive)
            ? 'max-w-6xl'
            : 'max-w-5xl'
        } h-[86vh] min-h-[480px] md:min-h-[620px] max-h-[90vh] bg-slate-900 rounded-2xl shadow-2xl border border-slate-800 flex flex-col md:flex-row overflow-hidden z-10`}
      >
        
        {/* NÚT THOÁT Ở TRÊN GÓC PHẢI */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <span>{t('settings.close_btn')}</span>
          <X className="w-4 h-4" />
        </button>

        {/* CỘT BÊN TRÁI (SIDEBAR) */}
        <aside className="w-full md:w-72 bg-slate-950 p-5 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col justify-between shrink-0 md:h-full">
          <div>
            {/* Góc trên trái: Ảnh đại diện + Tên hiển thị & Username đặt SÁT BÊN CẠNH avatar */}
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-800">
              <img
                src={displayAvatar}
                alt={displayName}
                className="w-10 h-10 rounded-full object-cover border border-slate-700 shadow-sm shrink-0 bg-slate-800"
              />
              <div className="min-w-0 text-left">
                <h3 className="font-semibold text-sm text-white truncate leading-snug">
                  {displayName}
                </h3>
                <p className="text-xs text-slate-400 truncate leading-none mt-0.5 font-mono">
                  @{displayUsername}
                </p>
              </div>
            </div>

            {/* Navigation tabs */}
            <nav className="mt-4 space-y-1.5">
              <button
                type="button"
                onClick={() => handleSelectSettingsTab('account')}
                className={`clsend-nav-item clsend-chip-interactive w-full flex items-center gap-2.5 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'account'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <User className="w-4 h-4" />
                <span>{t('settings.tab_account')}</span>
              </button>

              <button
                id="settings-tab-profile-appearance"
                type="button"
                onClick={() => {
                  setStudioInitialSection('all');
                  handleSelectSettingsTab('profile_appearance');
                }}
                className="clsend-nav-item clsend-chip-interactive w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer text-slate-300 hover:bg-slate-800/60 hover:text-white"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Palette className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">{pick('Hồ sơ & Giao diện', 'Profile & Appearance', '个人资料与外观')}</span>
                </div>
              </button>

              <button
                id="settings-tab-alerts-sound"
                type="button"
                onClick={() => handleSelectSettingsTab('alerts_sound')}
                className={`clsend-nav-item clsend-chip-interactive w-full flex items-center gap-2.5 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'alerts_sound'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <BellRing className={`w-4 h-4 shrink-0 ${activeTab === 'alerts_sound' ? 'text-white' : 'text-emerald-400'}`} />
                <span className="truncate">{pick('Thông báo và âm thanh', 'Notifications & Sound', '通知与声音')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectSettingsTab('notifications')}
                className={`clsend-nav-item clsend-chip-interactive w-full flex items-center gap-2.5 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'notifications'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>{t('settings.tab_security')}</span>
              </button>

              <button
                id="settings-tab-achievements"
                type="button"
                onClick={() => handleSelectSettingsTab('achievements')}
                className={`clsend-nav-item clsend-chip-interactive w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                  activeTab === 'achievements'
                    ? 'bg-emerald-600 text-white shadow-sm font-bold'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span className="truncate">{pick('Thành tựu', 'Achievements', '成就')}</span>
                </div>
                <span className={`text-[11px] font-mono tabular-nums shrink-0 ${
                  activeTab === 'achievements' ? 'text-emerald-100' : 'text-slate-500'
                }`}>
                  Lv.{achievementLevel.level} · {unlocked100Count}/100
                </span>
              </button>

              {onOpenBugsPage && (
                <button
                  id="settings-tab-bugs"
                  type="button"
                  onClick={() => {
                    onOpenBugsPage();
                  }}
                  className="clsend-nav-item clsend-chip-interactive w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800/60 hover:text-emerald-300 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Bug className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="truncate">{pick('Báo lỗi & Phản hồi DEV', 'Bug Tracker & DEV', '缺陷反馈')}</span>
                  </div>
                </button>
              )}

              {onOpenRules && (
                <button
                  id="settings-tab-rules"
                  type="button"
                  onClick={() => {
                    onOpenRules();
                  }}
                  className="clsend-nav-item clsend-chip-interactive w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800/60 hover:text-emerald-300 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Scale className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate">{pick('Xem Nội Quy & Điều Khoản', 'Rules & Terms', '社区规范与条款')}</span>
                  </div>
                </button>
              )}

              {canAccessDevTab && (
                <button
                  id="settings-tab-developer"
                  type="button"
                  onClick={() => handleSelectSettingsTab('developer')}
                  className={`clsend-nav-item clsend-chip-interactive w-full flex items-center justify-between gap-2 px-3 py-3 rounded-xl text-xs font-medium transition-colors text-left cursor-pointer ${
                    activeTab === 'developer'
                      ? 'bg-emerald-600 text-white shadow-sm font-bold'
                      : 'text-emerald-300/90 hover:bg-emerald-500/15 hover:text-emerald-200 border border-emerald-500/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Code2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">{pick('Chế độ Nhà phát triển', 'Developer Mode', '开发者模式')}</span>
                  </div>
                  <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                    activeTab === 'developer' ? 'bg-black/25 text-white' : 'bg-emerald-500/15 text-emerald-300'
                  }`}>
                    {isDev ? 'DEV' : 'LOCAL'}
                  </span>
                </button>
              )}
            </nav>
          </div>

          {/* Footer inside sidebar with Save button */}
          <div className="pt-4 border-t border-slate-800 flex flex-col gap-2">
            {savedSuccess && (
              <span className="text-emerald-400 font-bold text-[11px] animate-in fade-in flex items-center gap-1 justify-center">
                <Check className="w-3.5 h-3.5" /> {t('settings.save_success_toast')}
              </span>
            )}
            <button
              id="save-settings-btn"
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md transition-[background-color,transform] duration-150 flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 stroke-[3]" />}
              <span>{t('settings.save_changes_btn')}</span>
            </button>
          </div>
        </aside>

        {/* NỘI DUNG TƯƠNG ỨNG CỦA CÁC TAB PHÍA BÊN PHẢI */}
        <main className={activeTab === 'achievements' ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : 'flex-1 min-h-0 p-6 md:p-8 overflow-y-auto no-scrollbar'}>
          <div key={activeTab} className={activeTab === 'achievements' ? 'flex-1 min-h-0 flex flex-col overflow-hidden animate-tab-switch' : 'animate-tab-switch space-y-5'}>
          
          {/* TAB 1: TÀI KHOẢN & THIẾT BỊ */}
          {activeTab === 'account' && (
            <AccountSettingsTab
              deviceName={deviceName}
              onChangeDeviceName={(val) => {
                setDeviceName(val);
                setEditDisplayName(val);
              }}
              onRandomizeDeviceName={handleRandomizeDeviceName}
              deviceType={settings.deviceType}
              deviceInfo={deviceInfo}
              pairingCode={pairingCode}
              copiedPairingCode={copiedPairingCode}
              onCopyPairingCode={handleCopyPairingCode}
              autoAccept={autoAccept}
              onChangeAutoAccept={setAutoAccept}
              soundEnabled={soundEnabled}
              onChangeSoundEnabled={setSoundEnabled}
              guardMode={guardMode}
              onChangeGuardMode={setGuardMode}
              blockedPeers={blockedPeers}
              onUnblockPeer={unblockPeer}
              storageInfo={storageInfo}
              storageCleanSuccess={storageCleanSuccess}
              isCleaningStorage={isCleaningStorage}
              onCleanStorage={handleCleanStorage}
              currentLang={currentLang}
              setLanguage={setLanguage}
              messageLang={messageLang}
              hasCustomMessageLang={hasCustomMessageLang}
              setMessageLang={setMessageLang}
              languages={languages}
              activeMessageLangObj={activeMessageLangObj}
              isMessageLangExpanded={isMessageLangExpanded}
              onToggleMessageLangExpanded={() => setIsMessageLangExpanded((prev) => !prev)}
              t={t}
              pick={pick}
            />
          )}

          {/* TAB 1B: THÔNG BÁO VÀ ÂM THANH */}
          {activeTab === 'alerts_sound' && (
            <NotificationsSoundSettingsTab
              notifyFileTransfer={notifyFileTransfer}
              onChangeNotifyFileTransfer={(val) => {
                setNotifyFileTransfer(val);
                void updateSettings({ notifyFileTransfer: val });
              }}
              notifyChatMessages={notifyChatMessages}
              onChangeNotifyChatMessages={(val) => {
                setNotifyChatMessages(val);
                void updateSettings({ notifyChatMessages: val });
              }}
              notifyWebAlerts={notifyWebAlerts}
              onChangeNotifyWebAlerts={(val) => {
                setNotifyWebAlerts(val);
                void updateSettings({ notifyWebAlerts: val });
              }}
              soundEnabled={soundEnabled}
              onChangeSoundEnabled={(val) => {
                setSoundEnabled(val);
                void updateSettings({ soundEnabled: val });
              }}
              masterSoundVolume={masterSoundVolume}
              onChangeMasterSoundVolume={(val) => {
                setMasterSoundVolume(val);
                void updateSettings({ masterSoundVolume: val });
              }}
              transferSoundVolume={transferSoundVolume}
              onChangeTransferSoundVolume={(val) => {
                setTransferSoundVolume(val);
                void updateSettings({ transferSoundVolume: val });
              }}
              chatSoundVolume={chatSoundVolume}
              onChangeChatSoundVolume={(val) => {
                setChatSoundVolume(val);
                void updateSettings({ chatSoundVolume: val });
              }}
              clickSoundVolume={clickSoundVolume}
              onChangeClickSoundVolume={(val) => {
                setClickSoundVolume(val);
                void updateSettings({ clickSoundVolume: val });
              }}
              alertSoundVolume={alertSoundVolume}
              onChangeAlertSoundVolume={(val) => {
                setAlertSoundVolume(val);
                void updateSettings({ alertSoundVolume: val });
              }}
              maxSoundVolume={maxSoundVolume}
              audioOverclockEnabled={audioOverclockActive}
              desktopNotifPermission={desktopNotifPermission}
              setDesktopNotifPermission={setDesktopNotifPermission}
              desktopNotifEnabled={desktopNotifEnabled}
              setDesktopNotifEnabled={setDesktopNotifEnabled}
              onResetDefaults={() => {
                setNotifyFileTransfer(true);
                setNotifyChatMessages(true);
                setNotifyWebAlerts(true);
                setSoundEnabled(true);
                setMasterSoundVolume(100);
                setTransferSoundVolume(100);
                setChatSoundVolume(100);
                setClickSoundVolume(100);
                setAlertSoundVolume(100);
                void updateSettings({
                  notifyFileTransfer: true,
                  notifyChatMessages: true,
                  notifyWebAlerts: true,
                  soundEnabled: true,
                  masterSoundVolume: 100,
                  transferSoundVolume: 100,
                  chatSoundVolume: 100,
                  clickSoundVolume: 100,
                  alertSoundVolume: 100,
                });
              }}
              pick={pick}
            />
          )}

          {/* TAB 2: THÔNG BÁO & BẢO MẬT */}
          {activeTab === 'notifications' && (
            <SecuritySettingsTab
              desktopNotifPermission={desktopNotifPermission}
              setDesktopNotifPermission={setDesktopNotifPermission}
              desktopNotifEnabled={desktopNotifEnabled}
              setDesktopNotifEnabled={setDesktopNotifEnabled}
              currentLinkedPhone={currentLinkedPhone}
              phoneInput={phoneInput}
              setPhoneInput={setPhoneInput}
              isLinkingPhone={isLinkingPhone}
              phoneLinkError={phoneLinkError}
              phoneLinkSuccess={phoneLinkSuccess}
              onLinkPhoneSubmit={handleLinkPhoneSubmit}
              isLinkedEmail={isLinkedEmail}
              isEmailFullyVerified={isEmailFullyVerified}
              isEditingLinkedEmail={isEditingLinkedEmail}
              setIsEditingLinkedEmail={setIsEditingLinkedEmail}
              linkEmailInput={linkEmailInput}
              setLinkEmailInput={setLinkEmailInput}
              linkEmailError={linkEmailError}
              linkEmailSuccess={linkEmailSuccess}
              otpCodeInput={otpCodeInput}
              setOtpCodeInput={setOtpCodeInput}
              isOtpSent={isOtpSent}
              isSendingOtp={isSendingOtp}
              isVerifyingOtp={isVerifyingOtp}
              otpTimeLeftSeconds={otpTimeLeftSeconds}
              isOtpExpired={isOtpExpired}
              otpServerNote={otpServerNote}
              otpBackupCode={otpBackupCode}
              formatOtpCountdown={formatOtpCountdown}
              onSendEmailOtp={handleSendEmailOtp}
              onVerifyEmailOtp={handleVerifyEmailOtp}
              onCancelEmailOtp={handleCancelEmailOtp}
              isGoogleUser={isGoogleUser}
              canChangePassword={!isSocialOnlyAccount}
              currentPassword={currentPassword}
              setCurrentPassword={setCurrentPassword}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              confirmNewPassword={confirmNewPassword}
              setConfirmNewPassword={setConfirmNewPassword}
              isUpdatingPassword={isUpdatingPassword}
              passwordError={passwordError}
              passwordSuccess={passwordSuccess}
              onChangePasswordSubmit={handleChangePasswordSubmit}
              sessions={sessions}
              onRefreshSessions={fetchSessions}
              onLogoutSession={handleLogoutSession}
              onDirectLogout={handleDirectLogout}
              onOpenSwitchAccount={() => setIsAccountSwitcherOpen(true)}
              onOpenQuickLogin={onOpenQuickLogin}
              formatSessionTime={formatSessionTime}
              t={t}
              pick={pick}
            />
          )}

          {/* TAB 4: 100 THÀNH TỰU CLSEND */}
          {activeTab === 'achievements' && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
              <AchievementsShowcase onOpenFullView={onOpenAchievementsPage} />
            </div>
          )}

          {/* TAB 5 (ẨN): CHẾ ĐỘ NHÀ PHÁT TRIỂN CỤC BỘ */}
          {activeTab === 'developer' && canAccessDevTab && (
            <DeveloperModePanel
              isDev={isDev}
              onAfterLock={() => setActiveTab('account')}
            />
          )}

          </div>
        </main>

      </div>

      <AccountSwitcherModal
        isOpen={isAccountSwitcherOpen}
        onClose={() => setIsAccountSwitcherOpen(false)}
        onOpenQuickLoginApprover={onOpenQuickLogin}
      />
    </div>
  );
};
