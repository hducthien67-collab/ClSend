import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth, getClientDeviceId } from '../../context/AuthContext';
import { useLanguage, pickLang, getLocaleTag } from '../../context/LanguageContext';
import { auth } from '../../firebase/config';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Laptop,
  Smartphone,
  Monitor,
  Tablet,
  Tv,
  Volume2,
  VolumeX,
  DownloadCloud,
  LogOut,
  Check,
  Palette,
  RefreshCw,
  Shuffle,
  Mail,
  Copy,
  ShieldCheck,
  Trash2,
  HardDrive,
  Phone,
  Globe,
  KeyRound,
  MonitorSmartphone,
  Database,
  Scale,
  AlertCircle,
  CheckCircle2,
  Code2,
  Trophy,
  ShieldAlert,
  Ban,
  Unlock,
  Languages,
  Bell,
  BellRing,
  Bug,
  Clock,
  Loader2,
  Users,
  QrCode
} from 'lucide-react';
import { AccountSwitcherModal } from '../auth/AccountSwitcherModal';
import { LoginSession } from '../types';
import { getDeviceTypeInfo, generateDefaultDeviceName } from '../../utils/device';
import { playReceiveSound, snapVolumeStep } from '../../utils/sound';
import { getPwaStorageEstimate, cleanAllPwaCachesAndBloat, StorageEstimateInfo } from '../../utils/pwaStorageCleaner';
import { isDevUser } from '../../utils/devModeration';
import { useLocalDevMode } from '../../utils/localDevMode';
import { DeveloperModePanel } from '../DeveloperModePanel';
import { processProfileImageFile, ProfileMediaTarget } from '../../utils/profileMedia';
import { AchievementsShowcase } from '../AchievementsShowcase';
import {
  ProfileAppearanceStudio,
  SettingsDropZone,
  StudioSectionFilter,
} from '../settings/ProfileAppearanceStudio';
import { NotificationsSoundSettingsTab } from '../settings/NotificationsSoundSettingsTab';
import { useAchievements } from '../../context/AchievementContext';
import { usePeerSafety } from '../../utils/peerSafety';
import { MessageTranslationPreview } from '../MessageTranslationPreview';
import {
  requestNotificationPermission,
  getDesktopNotificationPermission,
  isDesktopNotificationsEnabled,
  setDesktopNotificationsEnabled,
  sendDesktopMessageNotification,
  DESKTOP_NOTIFY_CHANGE_EVENT,
  DesktopNotificationPermissionState,
} from '../../utils/desktopNotification';

export interface MobileSettingsViewProps {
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
  initialScreen?: string;
}

type MobileSettingsScreen =
  | 'hub'
  | 'device'
  | 'profile_appearance'
  | 'alerts_sound'
  | 'language'
  | 'message_language'
  | 'security'
  | 'sessions'
  | 'achievements'
  | 'developer';

function normalizeMobileSettingsScreen(raw?: string): MobileSettingsScreen {
  if (raw === 'device' || raw === 'account') return 'device';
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
  if (raw === 'language') return 'language';
  if (raw === 'message_language') return 'message_language';
  if (raw === 'security' || raw === 'notifications') return 'security';
  if (raw === 'sessions') return 'sessions';
  if (raw === 'achievements') return 'achievements';
  if (raw === 'developer') return 'developer';
  return 'hub';
}

function getInitialMobileStudioSection(raw?: string): StudioSectionFilter {
  if (raw === 'profile') return 'profile';
  if (raw === 'appearance') return 'appearance';
  return 'all';
}

export const MobileSettingsView: React.FC<MobileSettingsViewProps> = ({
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
  initialScreen,
}) => {
  const {
    currentUser,
    userProfile,
    settings,
    updateSettings,
    logout,
    savedAccounts,
    changePassword,
    updateDisplayName,
    linkPhoneNumber,
    sendEmailVerificationCode,
    verifyEmailCodeAndLink,
    getLoginSessions,
    logoutSession,
    logoutAllDevices
  } = useAuth();
  const [isAccountSwitcherOpen, setIsAccountSwitcherOpen] = useState(false);
  const { t, currentLang, setLanguage, messageLang, hasCustomMessageLang, setMessageLang, languages } = useLanguage();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);
  const activeMessageLangObj = useMemo(
    () => languages.find((l) => l.code === messageLang) || languages[0],
    [languages, messageLang]
  );
  const isDev = isDevUser(currentUser?.email);
  const { unlocked100Count, achievementLevel } = useAchievements();
  const { canAccessDevTab, audioOverclockActive, maxSoundVolume } = useLocalDevMode(isDev);
  const { blockedPeers, guardMode, setGuardMode, unblockPeer } = usePeerSafety();

  const [screen, setScreen] = useState<MobileSettingsScreen>(() => normalizeMobileSettingsScreen(initialScreen));
  const [studioInitialSection, setStudioInitialSection] = useState<StudioSectionFilter>(() =>
    getInitialMobileStudioSection(initialScreen)
  );
  const wasOpenRef = useRef(false);
  const lastAppliedInitialScreenRef = useRef<string | undefined>(initialScreen);
  const selfReportedTabRef = useRef<string | undefined>(undefined);

  const getMobileTabSegment = (nextScreen: MobileSettingsScreen) =>
    nextScreen === 'hub'
      ? undefined
      : nextScreen === 'alerts_sound'
      ? 'notifications-sound'
      : nextScreen === 'profile_appearance'
      ? 'profile-appearance'
      : nextScreen;

  const syncMobileSettingsRoute = (nextScreen: MobileSettingsScreen) => {
    const segName = getMobileTabSegment(nextScreen);
    selfReportedTabRef.current = segName;
    onActiveTabChange?.(segName);
  };

  const navigateScreen = (nextScreen: MobileSettingsScreen) => {
    setScreen(nextScreen);
    syncMobileSettingsRoute(nextScreen);
  };

  useEffect(() => {
    if (screen === 'developer' && !canAccessDevTab) {
      setScreen('hub');
    }
  }, [screen, canAccessDevTab]);

  // Form states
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
  const [avatarColor, setAvatarColor] = useState(settings.avatarColor);
  const [customBadgeText, setCustomBadgeText] = useState<string>(settings.customBadgeText || pick('Thành viên ClSend', 'ClSend Member', 'ClSend 成员'));
  const [customBio, setCustomBio] = useState<string>(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed data transfer.', '随时准备高速收发数据。'));
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | undefined>(settings.customAvatarUrl);
  const [customBannerUrl, setCustomBannerUrl] = useState<string | undefined>(settings.bannerUrl);
  const [viewMode, setViewMode] = useState<'auto' | 'mobile' | 'desktop'>(settings.viewMode || 'auto');
  const [activeDropZone, setActiveDropZone] = useState<SettingsDropZone>(null);
  const [isDraggingOverSettings, setIsDraggingOverSettings] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState<ProfileMediaTarget | null>(null);

  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Account & Username
  const rawUsername =
    userProfile?.username ||
    (currentUser?.email?.includes('@cloudsend.local')
      ? currentUser.email.split('@')[0]
      : currentUser?.displayName || '');
  const [editDisplayName, setEditDisplayName] = useState(userProfile?.displayName || currentUser?.displayName || '');

  // Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Email OTP Linking
  const isSocialOnlyAccount = Boolean(
    !userProfile?.username &&
      auth.currentUser?.providerData?.some(
        (p: any) => p.providerId === 'google.com' || p.providerId === 'facebook.com' || p.providerId === 'github.com'
      )
  );
  const isLinkedEmail = Boolean(
    currentUser?.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_')
  );
  const isEmailFullyVerified = Boolean(userProfile?.isEmailVerified || (isLinkedEmail && userProfile?.linkedEmail));
  const [linkEmailInput, setLinkEmailInput] = useState(
    isLinkedEmail ? currentUser?.email || userProfile?.linkedEmail || '' : ''
  );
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

  // Phone Linking
  const currentLinkedPhone =
    userProfile?.phone || userProfile?.linkedPhone || userProfile?.phoneNumber || currentUser?.phone || '';
  const [phoneInput, setPhoneInput] = useState(currentLinkedPhone);
  const [isLinkingPhone, setIsLinkingPhone] = useState(false);
  const [phoneLinkSuccess, setPhoneLinkSuccess] = useState<string | null>(null);
  const [phoneLinkError, setPhoneLinkError] = useState<string | null>(null);

  // Storage
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo | null>(null);
  const [isCleaningStorage, setIsCleaningStorage] = useState(false);

  // Sessions
  const [sessions, setSessions] = useState<LoginSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [showLogoutAllConfirm, setShowLogoutAllConfirm] = useState(false);
  const [isLoggingOutAll, setIsLoggingOutAll] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Pairing Code
  const [copiedPairingCode, setCopiedPairingCode] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>(() =>
    typeof window !== 'undefined' ? getClientDeviceId() : ''
  );

  const pairingCode = useMemo(() => {
    if (!currentDeviceId) return '------';
    return currentDeviceId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  }, [currentDeviceId]);

  const showQuickToast = (msg: string) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(null), 2400);
  };

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }

    const justOpened = !wasOpenRef.current;
    const externalInitialChanged =
      initialScreen !== lastAppliedInitialScreenRef.current &&
      initialScreen !== selfReportedTabRef.current;

    if (justOpened || externalInitialChanged) {
      wasOpenRef.current = true;
      lastAppliedInitialScreenRef.current = initialScreen;
      const normalized = normalizeMobileSettingsScreen(initialScreen);
      setScreen(normalized);
      setStudioInitialSection(getInitialMobileStudioSection(initialScreen));
      const tabSeg = getMobileTabSegment(normalized);
      selfReportedTabRef.current = tabSeg;
      onActiveTabChange?.(tabSeg);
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
      setPasswordError(null);
      setPasswordSuccess(null);
      setShowLogoutAllConfirm(false);
    }
  }, [isOpen, initialScreen]);

  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen]);

  // Keep local form fields synced with live settings/profile without kicking user off their active screen
  useEffect(() => {
    if (!isOpen) return;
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
    setCustomBio(settings.customBio || pick('Sẵn sàng truyền nhận dữ liệu tốc độ cao.', 'Ready for high-speed data transfer.', '随时准备高速收发数据。'));
    setCustomAvatarUrl(settings.customAvatarUrl);
    setCustomBannerUrl(settings.bannerUrl);
    setViewMode(settings.viewMode || 'auto');
    setEditDisplayName(userProfile?.displayName || currentUser?.displayName || '');
    setLinkEmailInput(isLinkedEmail ? currentUser?.email || userProfile?.linkedEmail || '' : '');
    setPhoneInput(currentLinkedPhone);
  }, [isOpen, settings, currentUser, userProfile, isLinkedEmail, currentLinkedPhone]);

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

  useEffect(() => {
    if (isOpen && screen === 'sessions') {
      fetchSessions();
    }
  }, [isOpen, screen]);

  useEffect(() => {
    if (!isOtpSent || !otpExpiresTimestamp) return;
    const updateTimer = () => {
      const diffMs = otpExpiresTimestamp - Date.now();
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
      showQuickToast(t('settings.save_success_toast'));
    } catch (err: any) {
      const msg =
        err?.message ||
        pick('Không thể xử lý tệp ảnh.', 'Could not process image.', '无法处理图片。');
      setMediaError(msg);
      showQuickToast(msg);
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

  const handleToggleAutoAccept = async () => {
    const next = !autoAccept;
    setAutoAccept(next);
    await updateSettings({ autoAccept: next });
    showQuickToast(t('settings.save_success_toast'));
  };

  const handleToggleSound = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    await updateSettings({ soundEnabled: next });
    if (next) playReceiveSound(true);
    showQuickToast(t('settings.save_success_toast'));
  };

  const handleSaveChanges = async () => {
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
      } catch {}
    }
    setIsSaving(false);
    showQuickToast(t('settings.save_success_toast'));
  };

  const handleCleanStorage = async () => {
    setIsCleaningStorage(true);
    try {
      const { freedMb } = await cleanAllPwaCachesAndBloat();
      const updated = await getPwaStorageEstimate();
      setStorageInfo(updated);
      showQuickToast(
        pick(
          'Đã dọn {amount}',
          'Freed {amount}',
          '已清理 {amount}'
        ).replace('{amount}', freedMb > 0 ? `${freedMb} MB` : pick('bộ nhớ đệm', 'cache', '缓存'))
      );
    } catch {
      // ignore
    } finally {
      setIsCleaningStorage(false);
    }
  };

  const handleCopyPairingCode = () => {
    if (!pairingCode) return;
    navigator.clipboard.writeText(pairingCode);
    setCopiedPairingCode(true);
    setTimeout(() => setCopiedPairingCode(false), 1800);
  };

  const handleRegeneratePairingCode = () => {
    const newId = 'dev_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
    localStorage.setItem('cloudsend_client_device_id', newId);
    setCurrentDeviceId(newId);
    showQuickToast(pick('Đã tạo mã ghép mới', 'Generated new pairing PIN', '已生成新配对码'));
  };

  const handleCopyUsername = () => {
    if (!rawUsername) return;
    navigator.clipboard.writeText(rawUsername);
    setCopiedUsername(true);
    setTimeout(() => setCopiedUsername(false), 1800);
  };

  const handleLinkPhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneLinkError(null);
    setPhoneLinkSuccess(null);
    setIsLinkingPhone(true);
    try {
      const saved = await linkPhoneNumber(phoneInput);
      setPhoneInput(saved);
      setPhoneLinkSuccess(pick('Đã liên kết {val}!', 'Linked {val}!', '已绑定 {val}！').replace('{val}', saved));
    } catch (err: any) {
      setPhoneLinkError(err?.message || pick('Không thể liên kết SĐT.', 'Unable to link phone.', '无法绑定手机号。'));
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
              'Hệ thống đã tạo mã OTP 6 chữ số (hiệu lực 15 phút).',
              'Generated a 6-digit OTP code (valid for 15 minutes).',
              '已生成 6 位 OTP 验证码（15 分钟内有效）。'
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
        pick('Xác thực OTP và liên kết {val} thành công!', 'Verified OTP and linked {val}!', 'OTP 验证并绑定 {val} 成功！').replace(
          '{val}',
          linkEmailInput.trim().toLowerCase()
        )
      );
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

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);
    if (!currentPassword) {
      setPasswordError(pick('Vui lòng nhập mật khẩu cũ.', 'Enter current password.', '请输入当前密码。'));
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setPasswordError(pick('Mật khẩu mới tối thiểu 6 ký tự.', 'New password min 6 chars.', '新密码至少 6 个字符。'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(pick('Mật khẩu xác nhận không khớp.', 'Passwords do not match.', '两次密码不一致。'));
      return;
    }
    setIsUpdatingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess(pick('Đổi mật khẩu thành công!', 'Password updated!', '密码修改成功！'));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err: any) {
      setPasswordError(err?.message || pick('Không thể đổi mật khẩu.', 'Could not update password.', '无法修改密码。'));
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleDirectLogout = async () => {
    setIsLoggingOut(true);
    onClose();
    await logout();
  };

  const handleLogoutAllConfirm = async () => {
    setIsLoggingOutAll(true);
    try {
      await logoutAllDevices();
      onClose();
    } finally {
      setIsLoggingOutAll(false);
    }
  };

  if (!isOpen) return null;

  const deviceInfo = getDeviceTypeInfo(settings.deviceType, currentLang);
  const displayName = editDisplayName || userProfile?.displayName || currentUser?.displayName || settings.deviceName || 'ClSend';
  const displayUsername = rawUsername || 'user';
  const displayAvatar =
    customAvatarUrl ||
    currentUser?.photoURL ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`;
  const activeLanguageObj = languages.find((l) => l.code === currentLang) || languages[0];

  const renderDeviceIcon = (type: string, sizeClass = 'w-5 h-5') => {
    switch (type) {
      case 'mobile':
        return <Smartphone className={`${sizeClass} text-emerald-400`} />;
      case 'tablet':
        return <Tablet className={`${sizeClass} text-emerald-400`} />;
      case 'desktop':
        return <Monitor className={`${sizeClass} text-sky-400`} />;
      case 'tv':
        return <Tv className={`${sizeClass} text-amber-400`} />;
      case 'laptop':
      default:
        return <Laptop className={`${sizeClass} text-emerald-400`} />;
    }
  };

  const formatSessionTime = (isoString?: string) => {
    if (!isoString) return pick('Vừa xong', 'Just now', '刚刚');
    try {
      return new Date(isoString).toLocaleString(getLocaleTag(currentLang), {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const screenTitles: Record<MobileSettingsScreen, string> = {
    hub: t('nav.mobile_settings', 'Cài đặt'),
    device: t('settings.tab_device', 'Thiết Bị & Mạng'),
    profile_appearance: pick('Hồ sơ & Giao diện', 'Profile & Appearance', '个人资料与外观'),
    alerts_sound: pick('Thông báo và âm thanh', 'Notifications & Sound', '通知与声音'),
    language: t('settings.language', 'Ngôn ngữ giao diện'),
    message_language: pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言'),
    security: t('settings.tab_account', 'Tài Khoản & Bảo Mật'),
    sessions: t('settings.sessions_title', 'Thiết bị đang đăng nhập').replace(/^\d+\.\s*/, ''),
    achievements: pick('Thành tựu', 'Achievements', '成就'),
    developer: pick('Chế độ Nhà phát triển', 'Developer Mode', '开发者模式')
  };

  if (screen === 'profile_appearance') {
    return (
      <ProfileAppearanceStudio
        currentLang={currentLang}
        initialSection={studioInitialSection}
        onBack={() => navigateScreen('hub')}
        onCloseAll={onClose}
        onSave={handleSaveChanges}
        isSaving={isSaving}
        savedSuccess={Boolean(savedToast)}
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
      id="mobile-settings-frame"
      className={`fixed inset-0 z-50 bg-[#0b0f19] text-slate-100 flex flex-col w-full h-[100dvh] overflow-hidden ${isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'}`}
    >
      {/* Mobile Top App Bar (~54px compact sticky header) */}
      <header className="shrink-0 h-[54px] px-2 bg-[#0b0f19]/98 border-b border-slate-800/80 flex items-center justify-between safe-top safe-left safe-right">
        <button
          type="button"
          onClick={() => {
            if (screen === 'hub') {
              onClose();
            } else {
              navigateScreen('hub');
            }
          }}
          className="min-w-[44px] min-h-[44px] px-2 flex items-center justify-start gap-1 text-slate-300 hover:text-white active:scale-95 transition-transform cursor-pointer"
          aria-label={screen === 'hub' ? t('settings.close_btn', 'Đóng') : 'Back'}
        >
          {screen === 'hub' ? (
            <X className="w-5 h-5" />
          ) : (
            <>
              <ChevronLeft className="w-5 h-5 text-emerald-400" />
              <span className="text-xs font-semibold text-emerald-400">
                {pick('Cài đặt', 'Settings', '设置')}
              </span>
            </>
          )}
        </button>

        <h1 className="text-sm font-bold text-white truncate px-2 text-center">
          {screenTitles[screen]}
        </h1>

        {screen === 'device' ? (
          <button
            type="button"
            onClick={handleSaveChanges}
            disabled={isSaving}
            className="min-w-[44px] min-h-[44px] px-3 flex items-center justify-end text-xs font-bold text-emerald-400 active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
          >
            {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : pick('Lưu', 'Save', '保存')}
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] px-2 flex items-center justify-end text-slate-400 hover:text-white active:scale-95 transition-transform cursor-pointer"
            aria-label={t('settings.close_btn', 'Đóng')}
          >
            {screen !== 'hub' ? <X className="w-5 h-5" /> : <span className="w-5" />}
          </button>
        )}
      </header>

      {/* Floating Feedback Toast */}
      {savedToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-emerald-500 text-slate-950 text-xs font-bold shadow-xl flex items-center gap-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedToast}</span>
        </div>
      )}

      {screen === 'achievements' ? (
        <div key="achievements" className="clsend-enter flex-1 min-h-0 flex flex-col overflow-hidden max-w-lg mx-auto w-full">
          <AchievementsShowcase compact />
        </div>
      ) : (
      /* Scrollable Viewport Content */
      <div
        className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4 space-y-5"
        style={{ paddingBottom: 'max(28px, calc(env(safe-area-inset-bottom, 0px) + 24px))' }}
      >
        <div key={screen} className="clsend-enter max-w-lg mx-auto w-full space-y-5">
          {/* ======================= HUB SCREEN ======================= */}
          {screen === 'hub' && (
            <>
              {/* Profile Summary Card with Taller Mobile Cover Banner */}
              <button
                type="button"
                onClick={() => {
                  setStudioInitialSection('all');
                  navigateScreen('profile_appearance');
                }}
                className="w-full text-left rounded-3xl bg-slate-900/95 border border-slate-800/90 hover:border-emerald-500/40 overflow-hidden shadow-xl active:scale-[0.99] transition-colors duration-150 cursor-pointer group"
              >
                <div
                  className="h-32 sm:h-36 w-full relative overflow-hidden"
                  style={{
                    background: 'linear-gradient(125deg, #047857 0%, #0f766e 50%, #1e293b 100%)'
                  }}
                >
                  {customBannerUrl && (
                    <img
                      src={customBannerUrl}
                      alt={displayName}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0f172a] via-[#0f172a]/50 to-transparent pointer-events-none" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                    {customBadgeText ? (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-white/10 text-[11px] font-semibold text-emerald-300 truncate max-w-[70%]">
                        {customBadgeText}
                      </span>
                    ) : <span />}
                    <span className="px-2 py-1 rounded-lg bg-slate-950/85 border border-white/10 text-[10px] font-semibold text-slate-200 shrink-0">
                      {pick('Tùy chỉnh', 'Customize', '自定义')}
                    </span>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-1 flex items-end justify-between gap-3 relative bg-[#0f172a]">
                  <div className="flex items-end gap-3.5 min-w-0">
                    <img
                      src={displayAvatar}
                      alt={displayName}
                      className="w-16 h-16 -mt-8 rounded-full object-cover ring-4 ring-[#0f172a] bg-slate-800 shadow-lg shrink-0 relative z-10"
                    />
                    <div className="min-w-0 pb-0.5">
                      <div className="text-base font-bold text-white truncate">{displayName}</div>
                      <div className="text-xs text-slate-400 truncate font-mono mt-0.5">
                        @{displayUsername}
                      </div>
                    </div>
                  </div>
                  <div className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800/70 flex items-center justify-center text-slate-300 shrink-0">
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </button>

              {/* 2-Column Mobile Stat & Utility Tiles */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-col justify-between gap-2">
                  <div className="text-[11px] font-medium text-slate-400">
                    {pick('Mã Ghép PIN', 'Pairing PIN', '配对码')}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-base font-mono font-black text-emerald-400 tracking-wider">
                      #{pairingCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPairingCode}
                      className="min-w-[44px] min-h-[44px] -my-2 -mr-2 rounded-xl flex items-center justify-center text-emerald-400 hover:bg-emerald-500/10 active:scale-95 transition-transform cursor-pointer"
                      aria-label={t('settings.copy', 'Sao chép')}
                    >
                      {copiedPairingCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-col justify-between gap-2">
                  <div className="text-[11px] font-medium text-slate-400">
                    {pick('Bộ nhớ đệm', 'Cache Usage', '缓存占用')}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-base font-bold text-white tabular-nums">
                      {storageInfo ? `${storageInfo.usageMb} MB` : '—'}
                    </span>
                    <button
                      type="button"
                      onClick={handleCleanStorage}
                      disabled={isCleaningStorage}
                      className="min-w-[44px] min-h-[44px] -my-2 -mr-2 px-2.5 rounded-xl flex items-center justify-center text-xs font-bold text-teal-400 hover:bg-teal-500/10 active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
                    >
                      {isCleaningStorage ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Group 1: Device & Transfer Controls */}
              <div className="space-y-1.5">
                <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('settings.tab_device', 'Thiết Bị & Mạng')}
                </div>
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => navigateScreen('device')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        {renderDeviceIcon(settings.deviceType, 'w-4 h-4')}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{deviceName || displayName}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {deviceInfo.label} · #{pairingCode}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  {/* Native iOS-style Switch: Auto-Accept */}
                  <div className="min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                        <DownloadCloud className="w-4 h-4 text-sky-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {t('settings.quick_save', 'Tự động nhận tệp')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {t('settings.auto_accept_desc', 'Lưu trực tiếp tệp gửi tới mà không cần bấm')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoAccept}
                      onClick={handleToggleAutoAccept}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span
                        className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                          autoAccept ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            autoAccept ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  {/* Native iOS-style Switch: Notification Sound */}
                  <div className="min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                        {soundEnabled ? (
                          <Volume2 className="w-4 h-4 text-amber-400" />
                        ) : (
                          <VolumeX className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {t('settings.sound_notif', 'Âm thanh thông báo')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {t('settings.sound_notif_desc', 'Chuông nhẹ khi gửi/nhận tệp & tin nhắn')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => playReceiveSound(true)}
                      className="min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:text-white active:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      {t('settings.test_sound', 'Thử')}
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={soundEnabled}
                      onClick={handleToggleSound}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span
                        className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                          soundEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            soundEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Group 2: Personalization & Language */}
              <div className="space-y-1.5">
                <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {pick('Hồ sơ & Giao diện', 'Profile & Appearance', '个人资料与外观')}
                </div>
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                  <button
                    id="mobile-settings-profile-appearance-btn"
                    type="button"
                    onClick={() => {
                      setStudioInitialSection('all');
                      navigateScreen('profile_appearance');
                    }}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        <Palette className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Hồ sơ & Giao diện', 'Profile & Appearance', '个人资料与外观')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick(
                            'Ảnh đại diện, ảnh bìa, tiểu sử, con trỏ chuột & bố cục',
                            'Avatar, banner, bio, rounded cursor & layout',
                            '头像、横幅、简介、圆角指针与布局'
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    id="mobile-settings-alerts-sound-btn"
                    type="button"
                    onClick={() => navigateScreen('alerts_sound')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                        <BellRing className="w-4 h-4 text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Thông báo và âm thanh', 'Notifications & Sound', '通知与声音')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick(
                            'Bật tắt thông báo truyền tệp, chat, cảnh báo & âm lượng theo nấc',
                            'Toggle transfer, chat, alert notifications & stepped sound volumes',
                            '开关传输、聊天、警告通知与分段音量'
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateScreen('language')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-teal-500/15 border border-teal-500/25 flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4 text-teal-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{t('settings.language', 'Ngôn ngữ giao diện')}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {activeLanguageObj.flag} {activeLanguageObj.name}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateScreen('message_language')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                        <Languages className="w-4 h-4 text-sky-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {activeMessageLangObj.flag} {activeMessageLangObj.name}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Group 3: Account Security & Sessions */}
              <div className="space-y-1.5">
                <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {t('settings.tab_account', 'Tài Khoản & Bảo Mật')}
                </div>
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                  {/* Native iOS-style Switch: Shield Verified Only */}
                  <div className="min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                        guardMode === 'verified_only'
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}>
                        {guardMode === 'verified_only' ? (
                          <ShieldCheck className="w-4 h-4" />
                        ) : (
                          <ShieldAlert className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Khiên: Chỉ nick xác minh', 'Shield: Verified only', '防护：仅已验证')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Chặn tệp gửi từ tài khoản Khách ẩn danh', 'Block files from Guest accounts', '拦截匿名访客发送的文件')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={guardMode === 'verified_only'}
                      onClick={() => {
                        const next = guardMode === 'verified_only' ? 'standard' : 'verified_only';
                        setGuardMode(next);
                        showQuickToast(
                          next === 'verified_only'
                            ? pick('Đã bật Khiên: Chỉ nick xác minh', 'Verified-only shield enabled', '已开启仅接收已验证模式')
                            : pick('Đã chuyển về Khiên: Tiêu chuẩn', 'Standard shield enabled', '已切换为标准防护')
                        );
                      }}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span
                        className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                          guardMode === 'verified_only' ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            guardMode === 'verified_only' ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigateScreen('security')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4 text-indigo-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Liên kết SĐT, Email & Mật khẩu', 'Phone, Email & Password', '绑定手机、邮箱与密码')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {[
                            currentLinkedPhone || pick('Chưa có SĐT', 'No phone', '未绑定手机'),
                            isLinkedEmail ? currentUser?.email : pick('Chưa có Email', 'No email', '未绑定邮箱')
                          ].join(' · ')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateScreen('sessions')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        <MonitorSmartphone className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Thiết bị đang đăng nhập', 'Active Sessions', '已登录设备')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {t('settings.sessions_desc', 'Theo dõi thiết bị và đăng xuất từ xa')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  {onOpenQuickLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenQuickLogin();
                      }}
                      className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                          <QrCode className="w-4 h-4 text-sky-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white">
                            {pick('Đăng nhập nhanh', 'Quick Sign-In', '快速登录')}
                          </div>
                          <div className="text-xs text-slate-400 truncate">
                            {pick('Nhập mã xác nhận hoặc quét QR từ thiết bị mới', 'Enter code or scan QR from a new device', '输入代码或扫描新设备上的二维码')}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsAccountSwitcherOpen(true)}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4 text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white flex items-center gap-2">
                          <span>{pick('Đổi tài khoản', 'Switch Account', '切换账号')}</span>
                          {savedAccounts.length > 0 && (
                            <span className="text-[11px] font-mono px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                              {savedAccounts.length}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Chuyển nhanh, thêm hoặc tạo tài khoản mới', 'Switch quickly, add or create account', '快速切换、添加或创建账号')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>

                  <button
                    id="mobile-settings-achievements-btn"
                    type="button"
                    onClick={() => navigateScreen('achievements')}
                    className="w-full min-h-[60px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                        <Trophy className="w-4 h-4 text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white flex items-center gap-2">
                          <span>{pick('Thành tựu', 'Achievements', '成就')}</span>
                          <span className="text-xs font-mono text-amber-300 tabular-nums">
                            Lv.{achievementLevel.level} · {unlocked100Count}/100
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick(
                            '100 cột mốc sử dụng, bảo mật & đóng góp trên ClSend',
                            '100 transfer, security & community milestones',
                            '100 项传输、安全与社区里程碑'
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Group 4: Bug Tracker, Community Rules & DEV Tools */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {onOpenBugsPage && (
                  <button
                    id="mobile-settings-bugs-btn"
                    type="button"
                    onClick={() => {
                      onOpenBugsPage();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                        <Bug className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">
                          {pick('Báo lỗi & Phản hồi DEV', 'Bug Tracker & DEV Feedback', '缺陷反馈与开发者回应')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Theo dõi tiến độ sửa lỗi và gửi báo cáo mới', 'Track bug fixes and submit reports', '追踪修复进度并提交反馈')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                )}

                {onOpenRules && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenRules();
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center shrink-0">
                        <Scale className="w-4 h-4 text-slate-300" />
                      </div>
                      <div className="text-sm font-semibold text-white">
                        {t('settings.view_rules', 'Nội Quy & Điều Khoản')}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                )}

                {isDev && (onOpenDevPage || onOpenDevConsole) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenDevPage) onOpenDevPage();
                      else if (onOpenDevConsole) {
                        onClose();
                        onOpenDevConsole();
                      }
                    }}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                        <Database className="w-4 h-4 text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-amber-300">
                          {t('settings.open_datastore', 'DEV DataStore')}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Quản trị dữ liệu & kiểm duyệt', 'Admin & moderation tools', '数据与审核管理')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-amber-400 shrink-0" />
                  </button>
                )}

                {canAccessDevTab && (
                  <button
                    id="mobile-settings-dev-mode-btn"
                    type="button"
                    onClick={() => navigateScreen('developer')}
                    className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <Code2 className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-emerald-300 flex items-center gap-1.5">
                          <span>{pick('Chế độ Nhà phát triển', 'Developer Mode', '开发者模式')}</span>
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300">
                            {isDev ? 'DEV' : 'LOCAL'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {pick('Debug Log, hiệu năng & cài đặt máy cục bộ', 'Debug Log, performance & local device tweaks', '调试日志、性能与本地设备设置')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-400 shrink-0" />
                  </button>
                )}
              </div>

              {/* Logout CTA */}
              <button
                type="button"
                onClick={handleDirectLogout}
                disabled={isLoggingOut}
                className="w-full h-12 rounded-2xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/35 text-rose-300 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('settings.logout_this_btn', 'Đăng xuất tài khoản')}</span>
              </button>
            </>
          )}

          {/* ======================= DEVICE SUB-PAGE ======================= */}
          {screen === 'device' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {t('settings.device_name_label', 'Tên thiết bị hiển thị')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextName = generateDefaultDeviceName(settings.deviceType);
                      setDeviceName(nextName);
                      setEditDisplayName(nextName);
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 text-emerald-400 text-xs font-semibold flex items-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>{t('settings.random_name', 'Ngẫu nhiên')}</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={deviceName}
                  onChange={(e) => {
                    setDeviceName(e.target.value);
                    setEditDisplayName(e.target.value);
                  }}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-emerald-500 outline-none"
                />
              </div>

              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0">
                    {renderDeviceIcon(settings.deviceType, 'w-5 h-5')}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">{deviceInfo.label}</div>
                    <div className="text-xs text-slate-400">{deviceInfo.description}</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">{t('settings.pairing_code_label', 'Mã Ghép Nối PIN')}</div>
                    <div className="text-lg font-mono font-black text-emerald-400 tracking-widest mt-0.5">
                      #{pairingCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRegeneratePairingCode}
                      className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold flex items-center justify-center active:scale-95 cursor-pointer"
                      title={t('settings.refresh_pairing_code', 'Đổi mã mới')}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPairingCode}
                      className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1.5 active:scale-95 cursor-pointer"
                    >
                      {copiedPairingCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedPairingCode ? t('settings.copied', 'Đã chép') : t('settings.copy', 'Chép')}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">
                    {pick('Bộ nhớ đệm PWA', 'PWA Cache Storage', 'PWA 缓存')}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {storageInfo ? `${storageInfo.usageMb} MB` : '—'} ·{' '}
                    {pick('Dọn dẹp tệp đệm tạm', 'Clean cached blobs', '清理临时缓存')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCleanStorage}
                  disabled={isCleaningStorage}
                  className="min-h-[44px] px-4 rounded-xl bg-teal-600/25 border border-teal-500/35 text-teal-300 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{pick('Dọn dẹp', 'Clean', '清理')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveChanges}
                disabled={isSaving}
                className="w-full h-12 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              >
                {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 stroke-[3]" />}
                <span>{t('settings.save_changes_btn', 'Lưu thay đổi')}</span>
              </button>
            </div>
          )}

          {/* ======================= LANGUAGE SUB-PAGE ======================= */}
          {screen === 'language' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => navigateScreen('message_language')}
                className="w-full rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between gap-3 text-left active:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                    <Languages className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white">
                      {pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言')}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {activeMessageLangObj.flag} {activeMessageLangObj.name} · {pick('Xem trước & tùy chỉnh', 'Preview & customize', '预览与自定义')}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              </button>

              <div translate="no" className="notranslate rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {languages.map((lang) => {
                  const isSelected = currentLang === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code);
                        showQuickToast(`${lang.flag} ${lang.name}`);
                      }}
                      className={`w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-emerald-500/15' : 'active:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl shrink-0">{lang.flag}</span>
                        <div className="min-w-0">
                          <div className={`text-sm font-bold truncate ${isSelected ? 'text-emerald-300' : 'text-white'}`}>
                            {lang.name}
                          </div>
                          <div className="text-xs text-slate-400 truncate">{lang.label}</div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-5 h-5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ======================= MESSAGE LANGUAGE SUB-PAGE ======================= */}
          {screen === 'message_language' && (
            <div className="space-y-4">
              <MessageTranslationPreview targetLang={messageLang} uiLang={currentLang} compact />

              <button
                type="button"
                onClick={() => {
                  setMessageLang(null);
                  showQuickToast(pick('Đã đồng bộ theo ngôn ngữ giao diện', 'Synced with UI language', '已跟随界面语言'));
                }}
                className={`w-full min-h-[48px] px-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  !hasCustomMessageLang
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900/90 border-slate-800 text-slate-200 active:bg-slate-800/70'
                }`}
              >
                <span>{pick('Theo ngôn ngữ giao diện', 'Match UI language', '跟随界面语言')}</span>
                {!hasCustomMessageLang && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
              </button>

              <div translate="no" className="notranslate rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {languages.map((lang) => {
                  const isSelected = messageLang === lang.code;
                  return (
                    <button
                      key={`mob_msg_lang_${lang.code}`}
                      type="button"
                      onClick={() => {
                        setMessageLang(lang.code);
                        showQuickToast(`${lang.flag} ${lang.name}`);
                      }}
                      className={`w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-sky-500/15' : 'active:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl shrink-0">{lang.flag}</span>
                        <div className="min-w-0">
                          <div className={`text-sm font-bold truncate ${isSelected ? 'text-sky-300' : 'text-white'}`}>
                            {lang.name}
                          </div>
                          <div className="text-xs text-slate-400 truncate">{lang.label}</div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-5 h-5 text-sky-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ======================= ALERTS & SOUND SUB-PAGE ======================= */}
          {screen === 'alerts_sound' && (
            <NotificationsSoundSettingsTab
              compact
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

          {/* ======================= SECURITY SUB-PAGE ======================= */}
          {screen === 'security' && (
            <div className="space-y-4">
              {/* Screen Corner / OS Notifications */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                      <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{pick('Thông báo góc màn hình', 'Corner Notifications', '桌面弹窗通知')}</span>
                      {desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                          {desktopNotifEnabled ? pick('Đã bật', 'On', '已开启') : pick('Đang tắt', 'Paused', '已暂停')}
                        </span>
                      ) : desktopNotifPermission === 'denied' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                          {pick('Đang bị chặn', 'Blocked', '已拦截')}
                        </span>
                      ) : desktopNotifPermission === 'default' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                          {pick('Chưa cấp quyền', 'Needed', '需授权')}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {desktopNotifPermission === 'denied'
                        ? pick(
                            'Mở cài đặt trình duyệt (biểu tượng ổ khóa trên thanh địa chỉ) và chuyển Thông báo sang Cho phép.',
                            'Open browser site settings (lock icon in address bar) and set Notifications to Allow.',
                            '请点击地址栏锁图标并在网站设置中将“通知”改为“允许”。'
                          )
                        : pick(
                            'Nhận thông báo nổi khi có tin nhắn mới lúc bạn đang xem tab khác.',
                            'Get pop-up alerts for new messages while browsing other tabs.',
                            '切换至其他标签页时也能弹出新消息通知。'
                          )}
                    </p>
                  </div>

                  {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={desktopNotifEnabled}
                      onClick={() => {
                        const next = !desktopNotifEnabled;
                        setDesktopNotificationsEnabled(next);
                        setDesktopNotifEnabled(next);
                      }}
                      className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                    >
                      <span className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${desktopNotifEnabled ? 'bg-emerald-500' : 'bg-slate-700'}`}>
                        <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${desktopNotifEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                      </span>
                    </button>
                  )}
                </div>

                {desktopNotifPermission === 'default' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const perm = await requestNotificationPermission();
                      setDesktopNotifPermission(perm);
                      if (perm === 'granted') {
                        setDesktopNotificationsEnabled(true);
                        setDesktopNotifEnabled(true);
                        sendDesktopMessageNotification({
                          senderName: 'ClSend',
                          text: pick(
                            'Đã bật thông báo nổi khi xem tab khác.',
                            'Background corner alerts enabled.',
                            '后台弹窗通知已开启。'
                          ),
                        });
                      }
                    }}
                    className="w-full h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    {pick('Cấp quyền thông báo ngay', 'Allow notifications', '立即开启通知权限')}
                  </button>
                )}

                {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && desktopNotifEnabled && (
                  <button
                    type="button"
                    onClick={() => {
                      sendDesktopMessageNotification({
                        senderName: 'ClSend',
                        text: pick(
                          'Thông báo hoạt động tốt! Tin nhắn mới sẽ hiện tại đây.',
                          'Notifications work! New messages will appear here.',
                          '通知正常！新消息将显示在这里。'
                        ),
                      });
                    }}
                    className="w-full h-10 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    {pick('Thử gửi thông báo', 'Test notification', '测试通知')}
                  </button>
                )}
              </div>

              {/* Receive Shield Toggle & Blocked Devices */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-1.5">
                      {guardMode === 'verified_only' ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span>{pick('Khiên: Chỉ nick xác minh', 'Shield: Verified only', '防护：仅已验证')}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {pick('Chặn tệp gửi từ tài khoản Khách ẩn danh.', 'Blocks transfers from anonymous Guest accounts.', '拦截来自匿名访客账号的文件传输。')}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={guardMode === 'verified_only'}
                    onClick={() => setGuardMode(guardMode === 'verified_only' ? 'standard' : 'verified_only')}
                    className="min-w-[52px] min-h-[44px] flex items-center justify-end cursor-pointer shrink-0"
                  >
                    <span className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${guardMode === 'verified_only' ? 'bg-emerald-500' : 'bg-slate-700'}`}>
                      <span className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${guardMode === 'verified_only' ? 'translate-x-5' : 'translate-x-0'}`} />
                    </span>
                  </button>
                </div>

                {blockedPeers.length > 0 && (
                  <div className="pt-2.5 border-t border-slate-800 space-y-2">
                    <div className="text-[11px] font-semibold text-rose-300 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5" />
                      <span>{pick('Thiết bị đã chặn ({count})', 'Blocked devices ({count})', '已屏蔽设备 ({count})').replace('{count}', String(blockedPeers.length))}</span>
                    </div>
                    <div className="space-y-1.5">
                      {blockedPeers.map((bp) => (
                        <div key={bp.uid} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800">
                          <span className="text-xs text-slate-200 truncate">{bp.deviceName || bp.name}</span>
                          <button
                            type="button"
                            onClick={() => unblockPeer(bp.uid)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 text-emerald-300 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>{pick('Bỏ chặn', 'Unblock', '解除')}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Username Card */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-400">{pick('Tên tài khoản', 'Username', '用户名')}</div>
                  <div className="text-sm font-mono font-bold text-white truncate mt-0.5">@{displayUsername}</div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUsername}
                  className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 cursor-pointer"
                >
                  {copiedUsername ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedUsername ? t('settings.copied', 'Đã chép') : t('settings.copy', 'Chép')}</span>
                </button>
              </div>

              {/* Phone Linking */}
              <form onSubmit={handleLinkPhoneSubmit} className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Phone className="w-4 h-4 text-emerald-400" />
                    <span>{pick('Số điện thoại liên kết', 'Linked Phone', '绑定手机号')}</span>
                  </div>
                  {currentLinkedPhone && (
                    <span className="text-xs font-semibold text-emerald-400">
                      {pick('Đã lưu', 'Saved', '已绑定')}
                    </span>
                  )}
                </div>
                {phoneLinkError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{phoneLinkError}</span>
                  </div>
                )}
                {phoneLinkSuccess && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{phoneLinkSuccess}</span>
                  </div>
                )}
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="09xx xxx xxx / +84..."
                  className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={isLinkingPhone}
                  className="w-full h-11 rounded-xl bg-emerald-600/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
                >
                  {isLinkingPhone ? '...' : pick('Lưu Số Điện Thoại', 'Save Phone Number', '保存手机号')}
                </button>
              </form>

              {/* Email / Gmail + OTP Verification (Full-width directly below Phone, OTP popup modal) */}
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Mail className="w-4 h-4 text-sky-400" />
                    <span>{pick('Email / Gmail & Xác thực OTP', 'Email / Gmail & OTP', '邮箱 / Gmail 与 OTP 验证')}</span>
                  </div>
                  {isEmailFullyVerified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {t('settings.email_verified_badge')}
                    </span>
                  ) : isLinkedEmail ? (
                    <span className="text-[11px] font-semibold text-sky-400">
                      {t('settings.email_linked_badge')}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-amber-400">
                      {t('settings.email_unverified_badge')}
                    </span>
                  )}
                </div>

                {linkEmailError && !isOtpSent && (
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{linkEmailError}</span>
                  </div>
                )}
                {linkEmailSuccess && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{linkEmailSuccess}</span>
                  </div>
                )}

                {isEmailFullyVerified && !isEditingLinkedEmail ? (
                  <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/25 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-400">{t('settings.secure_email_label')}</div>
                      <div className="text-xs font-mono font-bold text-emerald-300 truncate mt-0.5">{linkEmailInput}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsEditingLinkedEmail(true)}
                      className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {t('settings.change_email')}
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendEmailOtp();
                    }}
                    className="space-y-2.5"
                  >
                    <input
                      type="email"
                      value={linkEmailInput}
                      onChange={(e) => setLinkEmailInput(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono outline-none focus:border-emerald-500"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isSendingOtp}
                        className="flex-1 h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
                      >
                        {isSendingOtp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                        <span>{isSendingOtp ? t('settings.sending_otp') : pick('Liên kết', 'Link', '绑定')}</span>
                      </button>
                      {isEditingLinkedEmail && (
                        <button
                          type="button"
                          onClick={() => setIsEditingLinkedEmail(false)}
                          className="h-11 px-4 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                        >
                          {t('settings.cancel_btn')}
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>

              {/* Compact OTP Verification Modal on Mobile */}
              {isOtpSent && (
                <div
                  className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 md:backdrop-blur-sm animate-in fade-in duration-150"
                  onClick={handleCancelEmailOtp}
                >
                  <form
                    onSubmit={handleVerifyEmailOtp}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-sm bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl p-5 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-white leading-tight">
                            {pick('Nhập mã xác thực OTP', 'Enter OTP Code', '输入 OTP 验证码')}
                          </h4>
                          <p className="text-[11px] text-slate-400 font-mono truncate max-w-[200px]">
                            {linkEmailInput.trim().toLowerCase()}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCancelEmailOtp}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-300 leading-relaxed bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                      {otpServerNote || t('settings.otp_sent_note').replace('{email}', linkEmailInput.trim().toLowerCase())}
                    </div>

                    {otpBackupCode && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-200">
                          {pick('Mã OTP dự phòng:', 'Backup OTP:', '备用 OTP：')}
                        </span>
                        <span className="font-mono font-black text-sm tracking-widest text-emerald-300 bg-slate-950 px-2.5 py-0.5 rounded border border-emerald-500/30">
                          {otpBackupCode}
                        </span>
                      </div>
                    )}

                    {linkEmailError && (
                      <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{linkEmailError}</span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 font-medium">{t('settings.enter_otp_label')}</span>
                        <span className={`inline-flex items-center gap-1 font-mono font-bold ${isOtpExpired ? 'text-rose-400' : 'text-amber-300'}`}>
                          <Clock className="w-3 h-3" />
                          {isOtpExpired ? pick('Hết hạn', 'Expired', '已过期') : formatOtpCountdown(otpTimeLeftSeconds)}
                        </span>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        maxLength={6}
                        value={otpCodeInput}
                        onChange={(e) => setOtpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full h-12 px-3 bg-slate-950 border border-slate-700 rounded-xl text-center text-lg text-white font-mono tracking-[0.35em] font-bold outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isVerifyingOtp || isOtpExpired || otpCodeInput.trim().length !== 6}
                        className="flex-1 h-11 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isVerifyingOtp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{isVerifyingOtp ? t('settings.verifying_btn') : t('settings.verify_and_link_btn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSendEmailOtp}
                        disabled={isSendingOtp}
                        className="h-11 px-3.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isSendingOtp ? '...' : t('settings.resend_otp_btn')}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Change Password */}
              {!isSocialOnlyAccount && (
                <form onSubmit={handleChangePasswordSubmit} className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    <span>{pick('Đổi Mật Khẩu', 'Change Password', '修改密码')}</span>
                  </div>
                  {passwordError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-300 text-xs">{passwordError}</div>
                  )}
                  {passwordSuccess && (
                    <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 text-xs">{passwordSuccess}</div>
                  )}
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder={pick('Mật khẩu cũ', 'Current password', '当前密码')}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-amber-500"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={pick('Mật khẩu mới', 'New password', '新密码')}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-amber-500"
                  />
                  <input
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder={pick('Nhập lại mật khẩu mới', 'Confirm new password', '确认新密码')}
                    className="w-full h-11 px-3.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={isUpdatingPassword}
                    className="w-full h-11 rounded-xl bg-amber-500/20 border border-amber-500/35 text-amber-300 text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
                  >
                    {pick('Cập Nhật Mật Khẩu', 'Update Password', '更新密码')}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ======================= SESSIONS SUB-PAGE ======================= */}
          {screen === 'sessions' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {pick('Thiết bị ({count})', 'Devices ({count})', '设备 ({count})').replace('{count}', String(sessions.length))}
                </div>
                <button
                  type="button"
                  onClick={fetchSessions}
                  disabled={isLoadingSessions}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSessions ? 'animate-spin' : ''}`} />
                  <span>{t('settings.refresh', 'Làm mới')}</span>
                </button>
              </div>

              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 overflow-hidden">
                {sessions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    {isLoadingSessions
                      ? pick('Đang tải danh sách thiết bị...', 'Loading sessions...', '加载设备中...')
                      : t('settings.no_sessions', 'Chưa có dữ liệu phiên.')}
                  </div>
                ) : (
                  sessions.map((sess) => (
                    <div key={sess.id} className="min-h-[64px] px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center shrink-0">
                          {renderDeviceIcon(sess.deviceType || 'laptop', 'w-4 h-4')}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{sess.deviceName}</div>
                          <div className="text-xs text-slate-400 truncate">
                            {sess.location || pick('Không rõ vị trí', 'Unknown location', '未知位置')} · {formatSessionTime(sess.loginAt)}
                          </div>
                        </div>
                      </div>
                      {sess.isCurrent ? (
                        <span className="text-xs font-bold text-emerald-400 shrink-0">
                          {t('settings.current_device', 'Máy này')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await logoutSession(sess.id);
                            await fetchSessions();
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-rose-500/15 text-rose-300 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          {t('settings.logout_session', 'Đăng xuất')}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {!showLogoutAllConfirm ? (
                <button
                  type="button"
                  onClick={() => setShowLogoutAllConfirm(true)}
                  className="w-full h-12 rounded-2xl bg-rose-600/15 border border-rose-500/35 text-rose-300 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('settings.logout_all_btn', 'Đăng xuất tất cả thiết bị')}</span>
                </button>
              ) : (
                <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 p-4 space-y-3">
                  <div className="text-xs text-rose-200 leading-relaxed">
                    {t(
                      'settings.logout_all_confirm_desc',
                      'Toàn bộ các phiên làm việc trên các máy khác sẽ bị đăng xuất ngay lập tức.'
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowLogoutAllConfirm(false)}
                      className="h-11 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      {t('settings.cancel_btn', 'Hủy')}
                    </button>
                    <button
                      type="button"
                      onClick={handleLogoutAllConfirm}
                      disabled={isLoggingOutAll}
                      className="h-11 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isLoggingOutAll ? '...' : t('settings.logout_all_btn', 'Xác nhận')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ======================= DEVELOPER MODE SUB-PAGE ======================= */}
          {screen === 'developer' && canAccessDevTab && (
            <DeveloperModePanel
              isDev={isDev}
              compact
              onAfterLock={() => setScreen('hub')}
            />
          )}
        </div>
      </div>
      )}

      <AccountSwitcherModal
        isOpen={isAccountSwitcherOpen}
        onClose={() => setIsAccountSwitcherOpen(false)}
        onOpenQuickLoginApprover={onOpenQuickLogin}
      />
    </div>
  );
};
