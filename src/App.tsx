/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider, useAuth, getClientDeviceId } from './context/AuthContext';
import { CallProvider } from './context/CallContext';
import { lazyWithRetry } from './utils/lazyWithRetry';
const CallOverlayModal = lazyWithRetry(() => import('./components/CallOverlayModal').then(m => ({ default: m.CallOverlayModal })));
import { AchievementProvider } from './context/AchievementContext';
import { AchievementToastContainer } from './components/AchievementToastContainer';
import { clsendWebRtcClient } from './utils/webrtcP2P';
import { installDiagnosticsBridge, registerDiagnosticsAuthState } from './utils/diagnosticsBridge';
import { LanguageProvider, useLanguage, pickLang, normalizeLanguageCode } from './context/LanguageContext';
const AuthModal = lazyWithRetry(() => import('./components/auth/AuthModal').then(m => ({ default: m.AuthModal })));
import { Navbar } from './components/Navbar';
const SendView = lazyWithRetry(() => import('./components/SendView').then(m => ({ default: m.SendView })));

const SettingsModal = lazyWithRetry(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })));

// High-Performance Lazy-Loaded Secondary Views, Modals & Secondary Pages
const ReceiveView = lazyWithRetry(() => import('./components/ReceiveView').then(m => ({ default: m.ReceiveView })));
const ChatRoomView = lazyWithRetry(() => import('./components/ChatRoomView').then(m => ({ default: m.ChatRoomView })));
const CloudDriveView = lazyWithRetry(() => import('./components/CloudDriveView').then(m => ({ default: m.CloudDriveView })));
const DevCloudConsoleModal = lazyWithRetry(() => import('./components/DevCloudConsoleModal').then(m => ({ default: m.DevCloudConsoleModal })));
const DevDatastorePage = lazyWithRetry(() => import('./components/DevDatastorePage').then(m => ({ default: m.DevDatastorePage })));
const RulesModal = lazyWithRetry(() => import('./components/RulesModal').then(m => ({ default: m.RulesModal })));
const TermsOfServicePage = lazyWithRetry(() => import('./components/TermsOfServicePage').then(m => ({ default: m.TermsOfServicePage })));
const AchievementsPage = lazyWithRetry(() => import('./components/AchievementsPage').then(m => ({ default: m.AchievementsPage })));
const BugFeedbackPage = lazyWithRetry(() => import('./components/BugFeedbackPage').then(m => ({ default: m.BugFeedbackPage })));
const GoogleDisplayNameModal = lazyWithRetry(() => import('./components/auth/GoogleDisplayNameModal').then(m => ({ default: m.GoogleDisplayNameModal })));
const RobloxModerationModal = lazyWithRetry(() => import('./components/RobloxModerationModal').then(m => ({ default: m.RobloxModerationModal })));
const ErrorChatAssistantModal = lazyWithRetry(() => import('./components/ErrorChatAssistantModal').then(m => ({ default: m.ErrorChatAssistantModal })));
const DataStorageAvatarsModal = lazyWithRetry(() => import('./components/DataStorageAvatars').then(m => ({ default: m.DataStorageAvatarsModal })));
const DesktopInstallModal = lazyWithRetry(() => import('./components/DesktopInstallModal').then(m => ({ default: m.DesktopInstallModal })));
const DesktopSyncModal = lazyWithRetry(() => import('./components/DesktopSyncModal').then(m => ({ default: m.DesktopSyncModal })));
const LandingPage = lazyWithRetry(() => import('./components/LandingPage').then(m => ({ default: m.LandingPage })));
const VideoPlayerPage = lazyWithRetry(() => import('./components/VideoPlayerPage').then(m => ({ default: m.VideoPlayerPage })));
import { registerErrorChatListener, registerDownloadToast, ErrorChatInfo } from './utils/fileDownload';
import { registerToastListener, showGlobalToast } from './utils/toast';
import { SilkFabricBackground } from './components/SilkFabricBackground';
import { sendDesktopMessageNotification, sendDesktopFileNotification, isDesktopOrStandaloneApp } from './utils/desktopNotification';
import { cleanAllPwaCachesAndBloat } from './utils/pwaStorageCleaner';
import { pullStagedFilesFromLanAgent } from './utils/lanAgentClient';
const MobileLayout = lazyWithRetry(() => import('./components/mobile/MobileLayout').then(m => ({ default: m.MobileLayout })));
import { PerfDebugWidget } from './components/PerfDebugWidget';
import { db, auth } from './supabase/config';
import { collection, query, where, onSnapshot, orderBy, limit, doc, updateDoc, setDoc } from './supabase/firestoreCompat';
import { 
  Send, 
  Loader2, 
  ShieldAlert, 
} from 'lucide-react';
import { isDevUser } from './utils/devModeration';
import { playReceiveSound, playChatReceiveSound, setSoundEffectsEnabled, setSoundVolumes } from './utils/sound';
import { setNotificationPreferences } from './utils/notificationPrefs';
import { formatFileSize, isSmartTv } from './utils/device';
import { autoCalibrateAndApplyDpi } from './utils/dpi';
import { setTabNotificationBadge, registerUnreadCountListener } from './utils/tabNotification';
import { notifyScrolling } from './utils/scrollPerformance';
import { unwrapSecureBase64Message } from './utils/base64Security';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  getAnnouncementRoomTitle,
  requestSingleAnnouncementTranslation,
} from './utils/announcements';
import { readChatUserPreferences } from './utils/chatPreferences';
import { subscribeUserFriendships } from './utils/friends';
import { getPageSegments, pushPageRoute, replacePageRoute } from './utils/urlRoute';
import { AchievementCategory } from './data/achievements100';
import { checkIsMobileDPI, parseAchievementCategorySegment } from './utils/appRouteHelpers';
import {
  AppToastState,
  ChatNotificationBanner,
  FloatingNotificationDock,
  IncomingTransferNotice,
} from './components/app/FloatingNotifications';
import { CustomCursorManager } from './components/CustomCursorManager';
import { TouchFeedbackManager } from './components/TouchFeedbackManager';
import { DevPlaygroundOverlay } from './components/DevPlaygroundOverlay';
import { useAnimatedUnmount } from './components/AnimatedPresence';

function MainApp() {
  const { currentUser, loading, settings, verifyEmailCodeAndLink, userProfile } = useAuth();
  const { currentLang, messageLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<string | undefined>(undefined);
  const [isDevConsoleOpen, setIsDevConsoleOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'dev-console';
  });
  const [devConsoleInitialTab, setDevConsoleInitialTab] = useState<string | undefined>(() => {
    const segs = getPageSegments();
    return segs[1] === 'dev-console' ? segs[2] || undefined : undefined;
  });
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isMandatoryRules, setIsMandatoryRules] = useState(false);
  const [isGoogleDisplayNameOpen, setIsGoogleDisplayNameOpen] = useState(false);
  const [incomingCount, setIncomingCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [chatNotification, setChatNotification] = useState<ChatNotificationBanner | null>(null);
  const [copiedNoticeText, setCopiedNoticeText] = useState(false);
  const [errorChatInfo, setErrorChatInfo] = useState<ErrorChatInfo | null>(null);
  const [showDataChannelAvatars, setShowDataChannelAvatars] = useState(false);
  const [isStorageAvatarsModalOpen, setIsStorageAvatarsModalOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'storage-avatars';
  });
  const [isDesktopModalOpen, setIsDesktopModalOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'install';
  });
  const [installModalTab, setInstallModalTab] = useState<'mobile' | 'pc'>(() => {
    const segs = getPageSegments();
    return segs[1] === 'install' && segs[2] === 'pc' ? 'pc' : 'mobile';
  });
  const [isDesktopSyncOpen, setIsDesktopSyncOpen] = useState<boolean>(() => {
    const segs = getPageSegments();
    return segs[1] === 'sync' || segs[0] === 'quick-approve';
  });
  const settingsModalAnim = useAnimatedUnmount(isSettingsOpen, 180);
  const rulesModalAnim = useAnimatedUnmount(isRulesOpen, 180);
  const desktopModalAnim = useAnimatedUnmount(isDesktopModalOpen, 180);

  type ReturnOrigin =
    | { kind: 'main'; tab: 'send' | 'receive' | 'chat' | 'drive' }
    | { kind: 'landing' }
    | { kind: 'login' }
    | { kind: 'settings'; baseTab: 'send' | 'receive' | 'chat' | 'drive'; settingsTab?: string }
    | { kind: 'dev_console'; baseTab: 'send' | 'receive' | 'chat' | 'drive'; consoleTab?: string }
    | { kind: 'bugs'; bugId?: string }
    | { kind: 'rules' };

  const returnOriginStackRef = useRef<ReturnOrigin[]>([]);
  const [currentReturnOrigin, setCurrentReturnOrigin] = useState<ReturnOrigin | null>(null);
  const activeSettingsTabRef = useRef<string | undefined>(settingsInitialTab);
  const [urlSyncCode, setUrlSyncCode] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('syncCode') || params.get('sync') || '';
      const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (clean.length >= 6 && clean.length <= 8) return clean;
      try {
        return sessionStorage.getItem('cloudsend_pending_sync_code') || '';
      } catch {}
    }
    return '';
  });
  const [urlSessionId, setUrlSessionId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sid = params.get('sessionId') || '';
      if (sid) return sid;
      try {
        return sessionStorage.getItem('cloudsend_pending_session_id') || '';
      } catch {}
    }
    return '';
  });
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  // Auto-detect ?syncCode=...&sessionId=... or ?page=quick-approve in URL (e.g. from phone camera QR scan)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('syncCode') || params.get('sync');
      const sid = params.get('sessionId') || '';
      const clean = code ? code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
      if (clean.length >= 6 && clean.length <= 8) {
        setUrlSyncCode(clean);
        if (sid) setUrlSessionId(sid);
        try {
          sessionStorage.setItem('cloudsend_pending_sync_code', clean);
          if (sid) sessionStorage.setItem('cloudsend_pending_session_id', sid);
        } catch {}
        if (currentUser) {
          setIsDesktopSyncOpen(true);
        } else {
          setShowAuthModal(true);
          setIsLandingTab(false);
        }
      }
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser || !urlSyncCode) return;
    try {
      const pending = sessionStorage.getItem('cloudsend_pending_sync_code');
      if (pending && pending.length >= 6) {
        setIsDesktopSyncOpen(true);
        sessionStorage.removeItem('cloudsend_pending_sync_code');
        sessionStorage.removeItem('cloudsend_pending_session_id');
      }
    } catch {}
  }, [currentUser?.uid, urlSyncCode]);

  // Automatic one-time cleanup of legacy 500MB bloated P2P caches and unused blobs
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const cleanedKey = 'cloudsend_pwa_500mb_bloat_cleared_v2';
      if (!localStorage.getItem(cleanedKey)) {
        cleanAllPwaCachesAndBloat()
          .then((res) => {
            localStorage.setItem(cleanedKey, 'true');
            if (res.freedMb > 0) {
              console.log(`[PWA Optimizer] Successfully freed ${res.freedMb} MB of legacy cache!`);
            }
          })
          .catch(() => {});
      }
    }
  }, []);
  // Dedicated Landing Page Tab (Reflected in URL ?page=landing or ?tab=landing or #landing) - skipped on installed desktop/PWA apps
  const [isLandingTab, setIsLandingTab] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      if (isDesktopOrStandaloneApp()) return false;
      const params = new URLSearchParams(window.location.search);
      const seg0 = getPageSegments()[0] || '';
      const tab = params.get('tab');
      return seg0 === 'landing' || seg0 === 'intro' || tab === 'landing' || window.location.hash === '#landing';
    }
    return false;
  });

  // Dedicated Official Rules & Terms of Service Page (?page=rules or ?page=terms)
  const [isRulesPage, setIsRulesPage] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const segs = getPageSegments();
      const seg0 = segs[0] || '';
      const seg1 = segs[1] || '';
      const tab = params.get('tab');
      if (seg0 === 'demo' && (seg1 === 'rules' || seg1 === 'terms')) return true;
      return seg0 === 'rules' || seg0 === 'terms' || seg0 === 'privacy' || seg0 === 'chinh-sach-bao-mat' || seg0 === 'dieu-khoan' || tab === 'rules' || tab === 'terms' || tab === 'privacy' || window.location.pathname === '/privacy' || window.location.hash === '#rules' || window.location.hash === '#terms' || window.location.hash === '#privacy';
    }
    return false;
  });

  // Dedicated 100 Achievements Page (?page=achievements or ?page=achievements/<category>)
  const [isAchievementsPage, setIsAchievementsPage] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const seg0 = getPageSegments()[0] || '';
      return seg0 === 'achievements';
    }
    return false;
  });
  const [achievementsCategory, setAchievementsCategory] = useState<'all' | AchievementCategory>(() => {
    if (typeof window !== 'undefined') {
      const segs = getPageSegments();
      if (segs[0] === 'achievements') {
        return parseAchievementCategorySegment(segs[1]);
      }
    }
    return 'all';
  });

  // Dedicated Bug Reports & Official DEV Feedback Page (?page=bugs or ?page=bugs/<bugId>)
  const [isBugsPage, setIsBugsPage] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const segs = getPageSegments();
      const seg0 = segs[0] || '';
      const seg1 = segs[1] || '';
      const tab = params.get('tab');
      if (seg0 === 'demo' && seg1 !== 'rules' && seg1 !== 'terms') return true;
      return (
        seg0 === 'bugs' ||
        seg0 === 'feedback' ||
        tab === 'bugs' ||
        tab === 'feedback' ||
        tab === 'demo' ||
        window.location.hash === '#bugs' ||
        window.location.hash === '#feedback' ||
        window.location.hash === '#demo'
      );
    }
    return false;
  });
  const [initialBugId, setInitialBugId] = useState<string | undefined>(() => {
    if (typeof window !== 'undefined') {
      const segs = getPageSegments();
      if ((segs[0] === 'bugs' || segs[0] === 'feedback') && segs[1]) {
        return segs[1];
      }
    }
    return undefined;
  });

  // Dedicated Video Player Page (?page=player or ?page=watch or ?tab=player or #player or #watch or pathname /watch)
  const [isPlayerPage, setIsPlayerPage] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const seg0 = getPageSegments()[0] || '';
      const tab = params.get('tab');
      const pathname = window.location.pathname;
      return seg0 === 'player' || seg0 === 'watch' || tab === 'player' || tab === 'watch' || 
             pathname === '/player' || pathname.startsWith('/watch') || 
             window.location.hash === '#player' || window.location.hash === '#watch';
    }
    return false;
  });

  // Track whether an unauthenticated visitor has clicked to open the AuthModal
  const [showAuthModal, setShowAuthModal] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      const segs = getPageSegments();
      const seg0 = segs[0] || '';
      return (
        seg0 === 'login' ||
        seg0 === 'auth' ||
        seg0 === 'register' ||
        seg0 === 'quick-login' ||
        seg0 === 'quick-approve' ||
        tab === 'login' ||
        tab === 'auth' ||
        tab === 'register' ||
        window.location.hash === '#login' ||
        window.location.hash === '#register'
      );
    }
    return false;
  });

  // Normalize legacy ?page=login/quick or ?page=demo/* -> official separate pages
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const segs = getPageSegments();
    if (segs[0] === 'quick-login' || (segs[0] === 'login' && segs[1] === 'quick')) {
      replacePageRoute(['login']);
    } else if (segs[0] === 'demo') {
      if (segs[1] === 'rules' || segs[1] === 'terms') {
        replacePageRoute(['rules']);
      } else {
        replacePageRoute(['bugs']);
      }
    }
  }, []);

  // Normalize URL route once user signs in from ?page=login
  useEffect(() => {
    if (!currentUser) return;
    const seg0 = getPageSegments()[0] || '';
    if (seg0 === 'login' || seg0 === 'auth' || seg0 === 'register' || seg0 === 'quick-login' || seg0 === 'quick-approve' || seg0 === 'landing' || seg0 === 'intro') {
      setShowAuthModal(false);
      setIsLandingTab(false);
      replacePageRoute([activeTabRef.current]);
    }
  }, [currentUser?.uid]);

  // Ensure unauthenticated web visitors see ?page=landing, while desktop/standalone apps skip directly to app/auth
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const seg0 = getPageSegments()[0] || '';
      if (isDesktopOrStandaloneApp()) {
        if (seg0 === 'landing' || seg0 === 'intro') {
          setIsLandingTab(false);
          replacePageRoute([currentUser ? 'send' : 'login']);
        }
        return;
      }
      if (
        !currentUser && 
        !showAuthModal && 
        !isRulesPage && 
        !isPlayerPage &&
        !isAchievementsPage &&
        !isBugsPage &&
        seg0 !== 'login' && 
        seg0 !== 'register' &&
        seg0 !== 'quick-approve' &&
        seg0 !== 'auth' && 
        seg0 !== 'datastore' &&
        seg0 !== 'rules' &&
        seg0 !== 'terms' &&
        seg0 !== 'privacy' &&
        seg0 !== 'chinh-sach-bao-mat' &&
        seg0 !== 'dieu-khoan' &&
        seg0 !== 'player' &&
        seg0 !== 'watch' &&
        seg0 !== 'achievements' &&
        seg0 !== 'bugs' &&
        seg0 !== 'feedback' &&
        seg0 !== 'demo'
      ) {
        if (seg0 !== 'landing') {
          replacePageRoute(['landing']);
          setIsLandingTab(true);
        }
      }
    }
  }, [currentUser, showAuthModal, isRulesPage, isPlayerPage, isAchievementsPage, isBugsPage]);

  const [activeTab, setActiveTab] = useState<'send' | 'receive' | 'chat' | 'drive'>(() => {
    if (typeof window !== 'undefined') {
      const seg0 = getPageSegments()[0] || '';
      if (seg0 === 'receive') return 'receive';
      if (seg0 === 'chat') return 'chat';
      if (seg0 === 'drive' || seg0 === 'storage') return 'drive';
    }
    return 'send';
  });

  const [visitedTabs, setVisitedTabs] = useState<Set<'send' | 'receive' | 'chat' | 'drive'>>(() => new Set([activeTab]));
  const [tabDirection, setTabDirection] = useState<'right' | 'left'>('right');
  const [tabVisitEpochs, setTabVisitEpochs] = useState<Record<'send' | 'receive' | 'chat' | 'drive', number>>(() => ({
    send: activeTab === 'send' ? 1 : 0,
    receive: activeTab === 'receive' ? 1 : 0,
    chat: activeTab === 'chat' ? 1 : 0,
    drive: activeTab === 'drive' ? 1 : 0,
  }));
  const prevTabForDirRef = useRef<'send' | 'receive' | 'chat' | 'drive'>(activeTab);

  useEffect(() => {
    const prevTab = prevTabForDirRef.current;
    if (prevTab !== activeTab) {
      const order: Record<'send' | 'receive' | 'chat' | 'drive', number> = { send: 0, receive: 1, chat: 2, drive: 3 };
      setTabDirection(order[activeTab] >= order[prevTab] ? 'right' : 'left');
      prevTabForDirRef.current = activeTab;
      setTabVisitEpochs((prev) => ({ ...prev, [activeTab]: prev[activeTab] + 1 }));
    }
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  // Capture PWA beforeinstallprompt event for 1-click desktop installation
  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  // Shortcut: Ctrl + Shift + A + S to reveal data channel avatars and open modal
  useEffect(() => {
    let pendingA = false;
    let lastKeyTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === 'a') {
          pendingA = true;
          lastKeyTime = Date.now();
        } else if (key === 's' && (pendingA || Date.now() - lastKeyTime < 2500)) {
          e.preventDefault();
          setShowDataChannelAvatars(true);
          setIsStorageAvatarsModalOpen(true);
          pushPageRoute([activeTabRef.current, 'storage-avatars']);
          pendingA = false;
        } else if (key === 's' && !pendingA) {
          e.preventDefault();
          setShowDataChannelAvatars(true);
          setIsStorageAvatarsModalOpen(true);
          pushPageRoute([activeTabRef.current, 'storage-avatars']);
        }
      } else {
        pendingA = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Electron desktop companion global shortcut quick-send bridge
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const api = (window as any).electronAPI;
    if (!api?.onQuickSend) return;
    const unsub = api.onQuickSend((payload: any) => {
      setIsLandingTab(false);
      setActiveTab('send');
      replacePageRoute(['send']);
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('clsend:electron-quick-send', { detail: payload }));
      }, 140);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  // PWA Web Share Target (?share_target=1) & LAN Agent Context Menu Staging (?agent_staged=1)
  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;
    const params = new URLSearchParams(window.location.search);
    const hasShareTarget = params.get('share_target') === '1';
    const hasAgentStaged = params.get('agent_staged') === '1';
    if (!hasShareTarget && !hasAgentStaged) return;

    let cancelled = false;
    (async () => {
      const files: File[] = [];
      let sharedText = [params.get('title'), params.get('text'), params.get('url')]
        .filter(Boolean)
        .join('\n')
        .trim();

      if (hasShareTarget && 'caches' in window) {
        try {
          const cache = await caches.open('clsend-share-target');
          const metaRes = await cache.match('/share-target-payload');
          if (metaRes) {
            const meta = await metaRes.json();
            const combined = [meta?.title, meta?.text, meta?.url].filter(Boolean).join('\n').trim();
            if (combined && !sharedText) sharedText = combined;
            const fileEntries = Array.isArray(meta?.fileEntries) ? meta.fileEntries : [];
            for (const entry of fileEntries) {
              try {
                const fileRes = await cache.match(entry.key);
                if (fileRes) {
                  const blob = await fileRes.blob();
                  files.push(new File([blob], entry.name || 'shared_file', { type: entry.type || blob.type || 'application/octet-stream' }));
                }
              } catch {}
            }
          }
          await caches.delete('clsend-share-target');
        } catch {}
      }

      if (hasAgentStaged) {
        try {
          const agentFiles = await pullStagedFilesFromLanAgent();
          files.push(...agentFiles);
        } catch {}
      }

      if (cancelled) return;
      setIsLandingTab(false);
      setActiveTab('send');
      replacePageRoute(['send']);
      if (files.length > 0 || sharedText) {
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('clsend:share-target-received', {
              detail: { files, text: sharedText },
            })
          );
        }, 160);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    const unregister = registerErrorChatListener((info) => {
      setErrorChatInfo(info);
    });
    return () => unregister();
  }, []);

  const [activeToast, setActiveToast] = useState<AppToastState | null>(null);

  useEffect(() => {
    const unregister = registerToastListener((text, type = 'success') => {
      const id = Date.now().toString();
      setActiveToast({ id, text, type });
      setTimeout(() => {
        setActiveToast(prev => prev?.id === id ? null : prev);
      }, type === 'error' ? 4800 : 3200);
    });
    const unregisterDownload = registerDownloadToast((msg) => {
      showGlobalToast(msg.text, msg.type, {
        category: msg.type === 'error' ? 'alert' : 'transfer',
      });
    });
    return () => {
      unregister();
      unregisterDownload();
    };
  }, []);

  const [isMobileScreen, setIsMobileScreen] = useState<boolean>(() => checkIsMobileDPI());
  const [manualViewOverride, setManualViewOverride] = useState<'mobile' | 'desktop' | null>(null);

  // Clear any old stuck localStorage preference from previous turns so user is never locked out of mobile view
  useEffect(() => {
    try {
      localStorage.removeItem('cloudsend_view_mode_pref');
    } catch {
      // ignore
    }
  }, []);

  // Listen for real-time window resize, orientation change, and media queries
  useEffect(() => {
    const handleResize = () => {
      const isMobile = checkIsMobileDPI();
      setIsMobileScreen(isMobile);
      // When screen size changes (e.g. user toggles device toolbar between PC and Phone in browser or AI Studio),
      // clear any manual override so the view follows the new device mode immediately
      setManualViewOverride(null);
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    const mqlWidth = window.matchMedia ? window.matchMedia('(max-width: 840px)') : null;
    const mqlPointer = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;

    if (mqlWidth?.addEventListener) {
      mqlWidth.addEventListener('change', handleResize);
    }
    if (mqlPointer?.addEventListener) {
      mqlPointer.addEventListener('change', handleResize);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      if (mqlWidth?.removeEventListener) {
        mqlWidth.removeEventListener('change', handleResize);
      }
      if (mqlPointer?.removeEventListener) {
        mqlPointer.removeEventListener('change', handleResize);
      }
    };
  }, []);

  // Reset manual temporary override whenever explicit viewMode setting changes
  useEffect(() => {
    setManualViewOverride(null);
  }, [settings?.viewMode]);

  // Active view mode: follows manual override if user explicitly clicked toggle during this screen size,
  // otherwise follows explicit settings.viewMode ('mobile' | 'desktop') or auto-detects device DPI / viewport width
  const isMobileMode =
    manualViewOverride !== null
      ? manualViewOverride === 'mobile'
      : settings?.viewMode === 'mobile'
      ? true
      : settings?.viewMode === 'desktop'
      ? false
      : isMobileScreen;

  const handleToggleViewMode = React.useCallback(() => {
    // If currently mobile, switch to desktop; if desktop, switch to mobile
    setManualViewOverride((prev) => {
      const currentMobile =
        prev !== null
          ? prev === 'mobile'
          : settings?.viewMode === 'mobile'
          ? true
          : settings?.viewMode === 'desktop'
          ? false
          : isMobileScreen;
      return currentMobile ? 'desktop' : 'mobile';
    });
  }, [isMobileScreen, settings?.viewMode]);

  const notifiedTransfersRef = useRef<Set<string>>(new Set());
  const initialTransfersLoadedRef = useRef(false);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const [incomingTransferNotice, setIncomingTransferNotice] = useState<IncomingTransferNotice | null>(null);

  // Keep global Web Audio sound effects, stepped volumes, and notification toggles synchronized
  useEffect(() => {
    setSoundEffectsEnabled(settings?.soundEnabled ?? true);
    setSoundVolumes({
      master: settings?.masterSoundVolume ?? 100,
      transfer: settings?.transferSoundVolume ?? 100,
      chat: settings?.chatSoundVolume ?? 100,
      click: settings?.clickSoundVolume ?? 100,
      alert: settings?.alertSoundVolume ?? 100,
    });
    setNotificationPreferences({
      fileTransfer: settings?.notifyFileTransfer ?? true,
      chatMessages: settings?.notifyChatMessages ?? true,
      webAlerts: settings?.notifyWebAlerts ?? true,
    });
  }, [
    settings?.soundEnabled,
    settings?.masterSoundVolume,
    settings?.transferSoundVolume,
    settings?.chatSoundVolume,
    settings?.clickSoundVolume,
    settings?.alertSoundVolume,
    settings?.notifyFileTransfer,
    settings?.notifyChatMessages,
    settings?.notifyWebAlerts,
  ]);

  // Prevent browser file navigation when dropping onto areas without an active dropzone
  useEffect(() => {
    const handleSafeWindowDragOver = (e: DragEvent) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'none';
      }
    };
    const handleSafeWindowDrop = (e: DragEvent) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
    };
    window.addEventListener('dragover', handleSafeWindowDragOver);
    window.addEventListener('drop', handleSafeWindowDrop);
    return () => {
      window.removeEventListener('dragover', handleSafeWindowDragOver);
      window.removeEventListener('drop', handleSafeWindowDrop);
    };
  }, []);

  // Keep tab notification badge (Facebook green dot favicon + Discord (N) title) synchronized with unreadMessagesCount
  useEffect(() => {
    setTabNotificationBadge(unreadMessagesCount);
  }, [unreadMessagesCount]);

  // Register unread listener so chat subcomponents or manual tests can trigger badges
  useEffect(() => {
    const unregister = registerUnreadCountListener((updater) => {
      setUnreadMessagesCount(updater);
    });
    return () => unregister();
  }, []);

  // When window gains focus or document becomes visible, clear unread count if user is already on Chat tab
  useEffect(() => {
    const handleClearIfFocusedChat = () => {
      if (activeTabRef.current === 'chat' && !document.hidden) {
        setUnreadMessagesCount(0);
        setChatNotification(null);
      }
    };

    document.addEventListener('visibilitychange', handleClearIfFocusedChat);
    window.addEventListener('focus', handleClearIfFocusedChat);
    return () => {
      document.removeEventListener('visibilitychange', handleClearIfFocusedChat);
      window.removeEventListener('focus', handleClearIfFocusedChat);
    };
  }, []);

  // Global Real-time Unread Message Tracking for ClSend <Announcements>
  useEffect(() => {
    if (!currentUser) return;
    if (isLandingTab || isRulesPage || isAchievementsPage || isBugsPage) return;
    const sessionStartTime = Date.now();
    const messagesRef = collection(db, 'rooms', PUBLIC_ANNOUNCEMENT_ROOM_ID, 'messages');
    const q = query(messagesRef, orderBy('createdAt', 'desc'), limit(1));

    let isInitialSnapshot = true;
    let initialDocId: string | null = null;
    let activeCancelled = false;
    const unsubscribe = onSnapshot(q, (snapshot) => {
      // Bỏ qua snapshot đầu tiên chứa tin nhắn cũ khi app vừa khởi động hoặc cập nhật
      if (isInitialSnapshot) {
        isInitialSnapshot = false;
        if (!snapshot.empty) {
          initialDocId = snapshot.docs[0].id;
        }
        return;
      }

      snapshot.docChanges().forEach(async (change) => {
        if (change.type === 'added') {
          if (initialDocId && change.doc.id === initialDocId) {
            return;
          }
          const msg = change.doc.data();
          const msgTime = (msg.serverTimestamp?.toMillis?.()) || 
                          (msg.serverTimestamp?.seconds ? msg.serverTimestamp.seconds * 1000 : 0) ||
                          msg.timestamp || 
                          (msg.createdAt ? new Date(msg.createdAt).getTime() : 0);
          if (msgTime > (sessionStartTime + 2000) && msg.senderId !== currentUser.uid && msg.senderDevice !== settings?.deviceName) {
            const isViewingChat = activeTabRef.current === 'chat' && !document.hidden && (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
            if (!isViewingChat) {
              const allowChatNotify = settings?.notifyChatMessages !== false;
              setUnreadMessagesCount((prev) => prev + 1);
              if (settings?.soundEnabled && allowChatNotify) {
                playChatReceiveSound();
              }
              if (!allowChatNotify) {
                return;
              }

              const annTransPref = readChatUserPreferences(currentUser.uid).roomTranslationByRoom?.[PUBLIC_ANNOUNCEMENT_ROOM_ID];
              const isAnnTranslateOn = Boolean(annTransPref?.enabled);
              const targetLang = normalizeLanguageCode(annTransPref?.targetLang || messageLang || currentLang);
              const rawText = msg.text ? unwrapSecureBase64Message(msg.text) : '';
              let translatedPreview = isAnnTranslateOn ? (msg.translations?.[targetLang] || rawText) : rawText;

              if (isAnnTranslateOn && rawText && !msg.translations?.[targetLang]) {
                try {
                  const fastTranslated = await Promise.race<string | null>([
                    requestSingleAnnouncementTranslation(rawText, targetLang),
                    new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
                  ]);
                  if (fastTranslated) {
                    translatedPreview = fastTranslated;
                  }
                } catch {}
              }

              if (activeCancelled) return;

              const previewText = translatedPreview || (msg.attachments?.length ? pick('Đã gửi {count} tệp đính kèm', 'Sent {count} attachment(s)', '发送了 {count} 个附件').replace('{count}', String(msg.attachments.length)) : pick('Thông báo cập nhật mới từ ClSend', 'New ClSend update announcement', 'ClSend 新更新公告'));
              const roomTitle = getAnnouncementRoomTitle(targetLang);
              const senderLabel = msg.senderName ? `${roomTitle} • ${msg.senderName}` : roomTitle;

              setChatNotification({
                id: change.doc.id,
                senderName: senderLabel,
                text: previewText
              });
              // Send native desktop notification (supported on both Windows Electron & Web PWA)
              sendDesktopMessageNotification({
                senderName: senderLabel,
                text: previewText,
                category: 'chat',
                onClick: () => {
                  handleTabChange('chat');
                  setChatNotification(null);
                }
              });
            }
          }
        }
      });
    }, (err) => {
      console.warn('Announcement channel listener notice:', err);
    });

    return () => {
      activeCancelled = true;
      unsubscribe();
    };
  }, [currentUser, settings?.soundEnabled, settings?.notifyChatMessages, currentLang, isLandingTab, isRulesPage, isAchievementsPage, isBugsPage]);

  // Global Background Listener for Direct Messages & Joined Rooms (triggers OS corner notifications even when on another tab or non-Chat tab)
  useEffect(() => {
    if (!currentUser?.uid) return;
    if (isLandingTab || isRulesPage || isAchievementsPage || isBugsPage) return;
    const sessionStartTime = Date.now();
    const roomUnsubMap = new Map<string, () => void>();
    const initialRoomMsgIds = new Map<string, string | null>();
    let acceptedFriendUids = new Set<string>();
    let cancelled = false;

    const unsubFriends = subscribeUserFriendships(db, currentUser.uid, (fState) => {
      acceptedFriendUids = fState.acceptedFriendUids;
    });

    const clearAllRoomWatchers = () => {
      roomUnsubMap.forEach((unsub) => {
        try {
          unsub();
        } catch {}
      });
      roomUnsubMap.clear();
    };

    const roomsQuery = query(collection(db, 'rooms'), limit(50));
    const unsubscribeRooms = onSnapshot(
      roomsQuery,
      (roomsSnap) => {
        if (cancelled) return;
        const prefs = readChatUserPreferences(currentUser.uid);
        const mutedSet = new Set(prefs.mutedRoomIds || []);

        const accessibleRooms: Array<{
          id: string;
          name?: string;
          isDirect?: boolean;
          blockExternalShare?: boolean;
          members?: any[];
          updatedAt?: any;
          lastMessageAt?: any;
        }> = [];

        roomsSnap.forEach((docSnap) => {
          const id = docSnap.id;
          if (id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return;
          if (mutedSet.has(id)) return;
          const data = docSnap.data() as any;

          const isDmParticipant =
            Boolean(data.isDirect) &&
            (Array.isArray(data.dmParticipantIds)
              ? data.dmParticipantIds.includes(currentUser.uid)
              : Array.isArray(data.members) && data.members.some((m: any) => m.uid === currentUser.uid));

          const isJoinedGroup =
            !data.isDirect &&
            (id === 'public-relay-lounge' ||
              data.ownerId === currentUser.uid ||
              data.createdBy === currentUser.uid ||
              (Array.isArray(data.members) && data.members.some((m: any) => m.uid === currentUser.uid)));

          if (isDmParticipant || isJoinedGroup) {
            accessibleRooms.push({ id, ...data });
          }
        });

        // Prioritize DMs & recently active rooms, cap at 12 listeners for optimal quota/perf
        accessibleRooms.sort((a, b) => {
          if (Boolean(a.isDirect) !== Boolean(b.isDirect)) return a.isDirect ? -1 : 1;
          const tA = new Date(a.lastMessageAt || a.updatedAt || 0).getTime() || 0;
          const tB = new Date(b.lastMessageAt || b.updatedAt || 0).getTime() || 0;
          return tB - tA;
        });

        const watchedRooms = accessibleRooms.slice(0, 12);
        const targetIds = new Set(watchedRooms.map((r) => r.id));

        // Remove stale listeners
        for (const [rid, unsub] of roomUnsubMap.entries()) {
          if (!targetIds.has(rid)) {
            try {
              unsub();
            } catch {}
            roomUnsubMap.delete(rid);
            initialRoomMsgIds.delete(rid);
          }
        }

        // Attach listeners to newly discovered rooms
        watchedRooms.forEach((room) => {
          if (roomUnsubMap.has(room.id)) return;
          const msgQ = query(
            collection(db, 'rooms', room.id, 'messages'),
            orderBy('createdAt', 'desc'),
            limit(1)
          );

          let firstSnap = true;
          const unsubMsg = onSnapshot(
            msgQ,
            (msgSnap) => {
              if (cancelled) return;
              if (firstSnap) {
                firstSnap = false;
                initialRoomMsgIds.set(room.id, msgSnap.empty ? null : msgSnap.docs[0].id);
                return;
              }

              msgSnap.docChanges().forEach((change) => {
                if (change.type !== 'added') return;
                const prevInitialId = initialRoomMsgIds.get(room.id);
                if (prevInitialId && change.doc.id === prevInitialId) return;

                const msg = change.doc.data() as any;
                const msgTime =
                  msg.serverTimestamp?.toMillis?.() ||
                  (msg.serverTimestamp?.seconds ? msg.serverTimestamp.seconds * 1000 : 0) ||
                  msg.timestamp ||
                  (msg.createdAt ? new Date(msg.createdAt).getTime() : 0);

                if (msgTime <= sessionStartTime + 1500) return;
                if (msg.senderId === currentUser.uid) return;
                if (msg.senderDevice && settings?.deviceName && msg.senderDevice === settings.deviceName) return;

                const currentPrefs = readChatUserPreferences(currentUser.uid);
                if (currentPrefs.mutedRoomIds?.includes(room.id)) return;

                // Non-friend DMs go silently to "Chờ" without floating notification bubbles or lag
                if (room.isDirect) {
                  const dmPeerUid =
                    (Array.isArray((room as any).dmParticipantIds)
                      ? (room as any).dmParticipantIds.find((id: string) => id && id !== currentUser.uid)
                      : '') ||
                    (Array.isArray(room.members)
                      ? room.members.find((m: any) => m.uid && m.uid !== currentUser.uid)?.uid
                      : '') ||
                    msg.senderId ||
                    '';
                  if (!dmPeerUid || !acceptedFriendUids.has(dmPeerUid)) {
                    return;
                  }
                }

                const isWindowFocused =
                  typeof document !== 'undefined' &&
                  !document.hidden &&
                  (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
                const isViewingChat = activeTabRef.current === 'chat' && isWindowFocused;

                // Always update unread badge & in-app toast if user is on another main tab (Send/Receive/Drive)
                if (!isViewingChat) {
                  const allowChatNotify = settings?.notifyChatMessages !== false;
                  setUnreadMessagesCount((prev) => prev + 1);
                  if (activeTabRef.current !== 'chat' && settings?.soundEnabled && allowChatNotify) {
                    playChatReceiveSound();
                  }
                  if (!allowChatNotify) {
                    return;
                  }

                  const rawText = msg.text ? unwrapSecureBase64Message(msg.text) : '';
                  const previewText = room.blockExternalShare
                    ? pick('Đã gửi một tin nhắn mới', 'Sent a new message', '发送了一条新消息')
                    : rawText ||
                      (msg.attachments?.length
                        ? pick('Đã gửi {count} tệp đính kèm', 'Sent {count} attachment(s)', '发送了 {count} 个附件').replace('{count}', String(msg.attachments.length))
                        : pick('Đã gửi một tin nhắn mới', 'Sent a new message', '发送了一条新消息'));

                  const senderName =
                    msg.senderName ||
                    (Array.isArray(room.members)
                      ? room.members.find((m: any) => m.uid === msg.senderId)?.displayName
                      : undefined) ||
                    pick('Người dùng', 'User', '用户');

                  const headerLabel =
                    !room.isDirect && room.name ? `${senderName} • ${room.name}` : senderName;

                  if (activeTabRef.current !== 'chat') {
                    setChatNotification({
                      id: change.doc.id,
                      senderName: headerLabel,
                      text: previewText,
                    });
                  }

                  if (!isWindowFocused) {
                    sendDesktopMessageNotification({
                      senderName,
                      text: previewText,
                      roomName: room.isDirect ? undefined : room.name,
                      roomId: room.id,
                      messageId: change.doc.id,
                      isDirect: Boolean(room.isDirect),
                      category: 'chat',
                      onClick: () => {
                        handleTabChange('chat');
                        setChatNotification(null);
                      },
                    });
                  }
                }
              });
            },
            () => {
              // ignore per-room background listener transient notices
            }
          );

          roomUnsubMap.set(room.id, unsubMsg);
        });
      },
      (err) => {
        console.warn('Background rooms notification listener notice:', err);
      }
    );

    return () => {
      cancelled = true;
      unsubFriends();
      unsubscribeRooms();
      clearAllRoomWatchers();
    };
  }, [currentUser?.uid, settings?.soundEnabled, settings?.deviceName, currentLang, isLandingTab, isRulesPage, isAchievementsPage, isBugsPage]);

  // When user switches to chat, clear unread count and notification banner
  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadMessagesCount(0);
      setChatNotification(null);
    }
  }, [activeTab]);

  // Auto-verify when user clicks the link from their Gmail inbox
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('emailVerifyCode');
    const email = params.get('email');
    if (code && email && currentUser && verifyEmailCodeAndLink) {
      verifyEmailCodeAndLink(email, code)
        .then(() => {
          window.history.replaceState(null, '', window.location.pathname);
        })
        .catch((err) => {
          console.warn('Auto verify email link error:', err);
        });
    }
  }, [currentUser, verifyEmailCodeAndLink]);

  // Check if first-time login / register needs to accept community rules & configure display name
  useEffect(() => {
    if (!currentUser) return;

    // Track user login count in localStorage and check if returning user
    const userLoginCountKey = `cloudsend_login_count_${currentUser.uid}`;
    const prevCount = parseInt(localStorage.getItem(userLoginCountKey) || '0', 10);
    const newCount = prevCount + 1;
    localStorage.setItem(userLoginCountKey, String(newCount));

    // Priority for users logging in more than once ("nếu người dùng đăng nhập trên 1 lần thì sẽ ko cần hiện cái bảng chấp nhận điều khoản và đặt tên nếu đã đặt tên hoặc ko thích đặt")
    const isReturningUser = newCount > 1 || prevCount >= 1;

    // 1. Mandatory rules modal:
    const userAccepted = localStorage.getItem(`cloudsend_rules_accepted_${currentUser.uid}`) === 'true';
    const globalAccepted = localStorage.getItem('cloudsend_rules_accepted') === 'true';
    const profileAccepted = Boolean(userProfile?.acceptedRules);

    if (!isReturningUser && !userAccepted && !globalAccepted && !profileAccepted) {
      setIsMandatoryRules(true);
      setIsRulesOpen(true);
    } else {
      setIsMandatoryRules(false);
      setIsRulesOpen(false);
    }

    // 2. Google Display Name modal:
    const isGoogle = Boolean(
      auth.currentUser?.providerData?.some((p: any) => p.providerId === 'google.com') ||
      (currentUser.email && !currentUser.email.includes('@cloudsend.local') && !currentUser.email.startsWith('guest_') && Boolean(currentUser.photoURL))
    );
    const googleNamePrompted = localStorage.getItem(`cloudsend_google_name_set_${currentUser.uid}`) === 'true' ||
      localStorage.getItem(`cloudsend_name_configured_${currentUser.uid}`) === 'true';
    const hasSetName = Boolean(userProfile?.hasSetName || (userProfile?.displayName && userProfile.displayName !== currentUser.email?.split('@')[0]));

    if (isGoogle && !googleNamePrompted && !isReturningUser && !hasSetName) {
      setIsGoogleDisplayNameOpen(true);
    } else {
      setIsGoogleDisplayNameOpen(false);
    }
  }, [currentUser?.uid, userProfile?.hasSetName, userProfile?.acceptedRules]);

  const handleAcceptRules = React.useCallback(() => {
    if (currentUser?.uid) {
      localStorage.setItem(`cloudsend_rules_accepted_${currentUser.uid}`, 'true');
      setDoc(doc(db, 'users', currentUser.uid), { acceptedRules: true }, { merge: true }).catch(() => {});
    }
    localStorage.setItem('cloudsend_rules_accepted', 'true');
    setIsRulesOpen(false);
    setIsMandatoryRules(false);
  }, [currentUser?.uid]);

  // Keep standard crisp responsive sizing on TV and automatic high-DPI handling
  const isTv = settings?.deviceType === 'tv' || settings?.tvModeEnabled || isSmartTv();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    // Automatically calibrate DPI, high-density screen adjustments, and TV adaptations
    autoCalibrateAndApplyDpi();

    let resizeTimer: number | null = null;
    const handleDpiChange = () => {
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      resizeTimer = window.setTimeout(() => {
        resizeTimer = null;
        autoCalibrateAndApplyDpi();
      }, 120);
    };

    window.addEventListener('resize', handleDpiChange, { passive: true });
    window.addEventListener('orientationchange', handleDpiChange, { passive: true });

    return () => {
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      window.removeEventListener('resize', handleDpiChange);
      window.removeEventListener('orientationchange', handleDpiChange);
    };
  }, [isTv]);

  // TV Remote Control Keyboard Navigation (Arrow Keys / Enter / Back / Tab Switch)
  useEffect(() => {
    if (!isTv) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      
      // Remote D-Pad Tab Switching (when not typing in form field)
      if (!isInput) {
        if (e.key === 'ArrowLeft') {
          setActiveTab(prev => (prev === 'chat' ? 'receive' : prev === 'receive' ? 'send' : 'chat'));
        } else if (e.key === 'ArrowRight') {
          setActiveTab(prev => (prev === 'send' ? 'receive' : prev === 'receive' ? 'chat' : 'send'));
        }
      }

      // Close modal on Escape or Remote Back key (10009 = Tizen Return, 461 = WebOS Back)
      if (e.key === 'Escape' || e.key === 'GoBack' || e.keyCode === 10009 || e.keyCode === 461) {
        if (isSettingsOpen) setIsSettingsOpen(false);
        if (isDevConsoleOpen) setIsDevConsoleOpen(false);
        if (isRulesOpen && !isMandatoryRules) setIsRulesOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTv, isSettingsOpen, isDevConsoleOpen, isRulesOpen, isMandatoryRules]);

  const isSettingsOpenRef = useRef(isSettingsOpen);
  isSettingsOpenRef.current = isSettingsOpen;
  const isDevConsoleOpenRef = useRef(isDevConsoleOpen);
  isDevConsoleOpenRef.current = isDevConsoleOpen;
  const isBugsPageRef = useRef(isBugsPage);
  isBugsPageRef.current = isBugsPage;
  const isRulesPageRef = useRef(isRulesPage);
  isRulesPageRef.current = isRulesPage;
  const isLandingTabRef = useRef(isLandingTab);
  isLandingTabRef.current = isLandingTab;
  const showAuthModalRef = useRef(showAuthModal);
  showAuthModalRef.current = showAuthModal;
  const initialBugIdRef = useRef(initialBugId);
  initialBugIdRef.current = initialBugId;
  const devConsoleInitialTabRef = useRef(devConsoleInitialTab);
  devConsoleInitialTabRef.current = devConsoleInitialTab;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const captureCurrentOrigin = React.useCallback((): ReturnOrigin => {
    if (isBugsPageRef.current) {
      return { kind: 'bugs', bugId: initialBugIdRef.current };
    }
    if (isRulesPageRef.current) {
      return { kind: 'rules' };
    }
    if (isDevConsoleOpenRef.current) {
      return {
        kind: 'dev_console',
        baseTab: activeTabRef.current,
        consoleTab: devConsoleInitialTabRef.current,
      };
    }
    if (isSettingsOpenRef.current) {
      return {
        kind: 'settings',
        baseTab: activeTabRef.current,
        settingsTab: activeSettingsTabRef.current,
      };
    }
    if (!currentUserRef.current) {
      if (isLandingTabRef.current) {
        return { kind: 'landing' };
      }
      if (showAuthModalRef.current) {
        return { kind: 'login' };
      }
      return { kind: 'landing' };
    }
    if (isLandingTabRef.current) {
      return { kind: 'landing' };
    }
    return { kind: 'main', tab: activeTabRef.current };
  }, []);

  const pushReturnOrigin = React.useCallback((origin: ReturnOrigin) => {
    returnOriginStackRef.current = [...returnOriginStackRef.current, origin];
    setCurrentReturnOrigin(origin);
  }, []);

  const clearReturnOrigins = React.useCallback(() => {
    returnOriginStackRef.current = [];
    setCurrentReturnOrigin(null);
  }, []);

  const popReturnOrigin = React.useCallback(() => {
    const stack = [...returnOriginStackRef.current];
    const popped = stack.pop();
    returnOriginStackRef.current = stack;
    setCurrentReturnOrigin(stack[stack.length - 1] || null);

    setIsAchievementsPage(false);
    setIsBugsPage(false);
    setIsRulesPage(false);
    setIsDatastorePage(false);
    setIsDesktopSyncOpen(false);

    let target: ReturnOrigin =
      popped ||
      (currentUserRef.current
        ? { kind: 'main', tab: activeTabRef.current }
        : { kind: 'landing' });

    if (
      !currentUserRef.current &&
      target.kind !== 'landing' &&
      target.kind !== 'login' &&
      target.kind !== 'bugs' &&
      target.kind !== 'rules'
    ) {
      target = { kind: 'landing' };
    }

    if (target.kind === 'login') {
      setIsSettingsOpen(false);
      setIsDevConsoleOpen(false);
      setIsLandingTab(false);
      setShowAuthModal(true);
      pushPageRoute(['login']);
      return;
    }

    if (target.kind === 'landing') {
      setIsSettingsOpen(false);
      setIsDevConsoleOpen(false);
      setShowAuthModal(false);
      setIsLandingTab(true);
      pushPageRoute(['landing']);
      return;
    }

    if (target.kind === 'settings') {
      setActiveTab(target.baseTab);
      setIsLandingTab(false);
      setIsDevConsoleOpen(false);
      setSettingsInitialTab(target.settingsTab);
      activeSettingsTabRef.current = target.settingsTab;
      setIsSettingsOpen(true);
      return;
    }

    if (target.kind === 'dev_console') {
      setActiveTab(target.baseTab);
      setIsLandingTab(false);
      setIsSettingsOpen(false);
      setDevConsoleInitialTab(target.consoleTab);
      setIsDevConsoleOpen(true);
      pushPageRoute(
        target.consoleTab
          ? [target.baseTab, 'dev-console', target.consoleTab]
          : [target.baseTab, 'dev-console']
      );
      return;
    }

    if (target.kind === 'bugs') {
      setIsLandingTab(false);
      setIsSettingsOpen(false);
      setIsDevConsoleOpen(false);
      setInitialBugId(target.bugId);
      setIsBugsPage(true);
      pushPageRoute(target.bugId ? ['bugs', target.bugId] : ['bugs']);
      return;
    }

    if (target.kind === 'rules') {
      setIsLandingTab(false);
      setIsSettingsOpen(false);
      setIsDevConsoleOpen(false);
      setIsRulesPage(true);
      pushPageRoute(['rules']);
      return;
    }

    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsLandingTab(false);
    setActiveTab(target.tab);
    pushPageRoute([target.tab]);
  }, []);

  const handleOpenRulesManually = React.useCallback(() => {
    pushReturnOrigin(captureCurrentOrigin());
    setIsMandatoryRules(false);
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsBugsPage(false);
    setIsAchievementsPage(false);
    setIsDatastorePage(false);
    pushPageRoute(['rules']);
    setIsRulesPage(true);
  }, [captureCurrentOrigin, pushReturnOrigin]);

  const handleTabChange = React.useCallback((tab: 'send' | 'receive' | 'chat' | 'drive') => {
    clearReturnOrigins();
    setIsAchievementsPage(false);
    setIsBugsPage(false);
    setIsRulesPage(false);
    setIsDatastorePage(false);
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsDesktopModalOpen(false);
    setActiveTab(tab);
    queueMicrotask(() => {
      pushPageRoute([tab]);
    });
  }, [clearReturnOrigins]);

  const handleOpenSettings = React.useCallback(() => {
    const initialTab = isMobileMode ? undefined : 'account';
    activeSettingsTabRef.current = initialTab;
    setSettingsInitialTab(initialTab);
    setIsSettingsOpen(true);
  }, [isMobileMode]);

  const handleCloseSettings = React.useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const handleOpenDevConsole = React.useCallback(() => {
    setDevConsoleInitialTab(undefined);
    setIsDevConsoleOpen(true);
    pushPageRoute([activeTabRef.current, 'dev-console', 'users']);
  }, []);

  const handleCloseDevConsole = React.useCallback(() => {
    setIsDevConsoleOpen(false);
    pushPageRoute([activeTabRef.current]);
  }, []);

  const handleOpenAchievementsPage = React.useCallback(() => {
    pushReturnOrigin(captureCurrentOrigin());
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsDesktopModalOpen(false);
    setIsRulesPage(false);
    setIsDatastorePage(false);
    setIsBugsPage(false);
    setAchievementsCategory('all');
    setIsAchievementsPage(true);
    pushPageRoute(['achievements']);
  }, [captureCurrentOrigin, pushReturnOrigin]);

  const handleOpenBugsPage = React.useCallback((bugId?: string) => {
    pushReturnOrigin(captureCurrentOrigin());
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsDesktopModalOpen(false);
    setIsRulesPage(false);
    setIsDatastorePage(false);
    setIsAchievementsPage(false);
    setIsLandingTab(false);
    setShowAuthModal(false);
    setInitialBugId(bugId);
    setIsBugsPage(true);
    pushPageRoute(bugId ? ['bugs', bugId] : ['bugs']);
  }, [captureCurrentOrigin, pushReturnOrigin]);

  const handleOpenDevPage = React.useCallback(() => {
    pushReturnOrigin(captureCurrentOrigin());
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsBugsPage(false);
    setIsRulesPage(false);
    setIsAchievementsPage(false);
    pushPageRoute(['datastore']);
    setIsDatastorePage(true);
  }, [captureCurrentOrigin, pushReturnOrigin]);

  const handleOpenQuickLogin = React.useCallback(() => {
    if (isSettingsOpenRef.current) {
      pushReturnOrigin(captureCurrentOrigin());
    }
    setIsSettingsOpen(false);
    setIsDevConsoleOpen(false);
    setIsDesktopSyncOpen(true);
    pushPageRoute([activeTabRef.current, 'sync']);
  }, [captureCurrentOrigin, pushReturnOrigin]);

  const handleCopyTransferNoticeText = React.useCallback((text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedNoticeText(true);
    setTimeout(() => setCopiedNoticeText(false), 2000);
  }, []);

  // Dedicated Datastore Page Mode (Direct Datastore Web Interface)
  const [isDatastorePage, setIsDatastorePage] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const seg0 = getPageSegments()[0] || '';
    return (
      seg0 === 'datastore' ||
      seg0 === 'dev-cloud' ||
      window.location.hash === '#datastore' ||
      window.location.hash === '#dev-cloud' ||
      window.location.pathname === '/datastore' ||
      window.location.pathname === '/dev-cloud'
    );
  });

  // Keep route in sync with browser navigation (Back / Forward / Hash)
  useEffect(() => {
    const handlePopState = () => {
      clearReturnOrigins();
      const params = new URLSearchParams(window.location.search);
      const segs = getPageSegments();
      const seg0 = segs[0] || '';
      const seg1 = segs[1] || '';
      const seg2 = segs[2] || '';
      const tabParam = params.get('tab');
      const pathname = window.location.pathname;

      const nextIsPlayer =
        seg0 === 'player' || seg0 === 'watch' || tabParam === 'player' || tabParam === 'watch' ||
        pathname === '/player' || pathname.startsWith('/watch') ||
        window.location.hash === '#player' || window.location.hash === '#watch';
      setIsPlayerPage(nextIsPlayer);

      if (
        seg0 === 'rules' || seg0 === 'terms' || seg0 === 'privacy' || seg0 === 'chinh-sach-bao-mat' || seg0 === 'dieu-khoan' ||
        (seg0 === 'demo' && (seg1 === 'rules' || seg1 === 'terms')) ||
        window.location.pathname === '/privacy' || window.location.hash === '#rules' || window.location.hash === '#terms' || window.location.hash === '#privacy'
      ) {
        setIsRulesPage(true);
        setIsAchievementsPage(false);
        setIsBugsPage(false);
        setIsLandingTab(false);
        setShowAuthModal(false);
        setIsDatastorePage(false);
        if (seg0 === 'demo') replacePageRoute(['rules']);
      } else if (seg0 === 'achievements') {
        setIsAchievementsPage(true);
        setAchievementsCategory(parseAchievementCategorySegment(seg1));
        setIsBugsPage(false);
        setIsRulesPage(false);
        setIsLandingTab(false);
        setShowAuthModal(false);
        setIsDatastorePage(false);
        setIsSettingsOpen(false);
      } else if (
        seg0 === 'bugs' || seg0 === 'feedback' || seg0 === 'demo' ||
        tabParam === 'bugs' || tabParam === 'feedback' || tabParam === 'demo' ||
        window.location.hash === '#bugs' || window.location.hash === '#feedback' || window.location.hash === '#demo'
      ) {
        setIsBugsPage(true);
        setInitialBugId(seg0 === 'demo' ? undefined : seg1 || undefined);
        setIsAchievementsPage(false);
        setIsRulesPage(false);
        setIsLandingTab(false);
        setShowAuthModal(false);
        setIsDatastorePage(false);
        setIsSettingsOpen(false);
        if (seg0 === 'demo') replacePageRoute(['bugs']);
      } else if (seg0 === 'landing' || seg0 === 'intro' || tabParam === 'landing' || window.location.hash === '#landing') {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsBugsPage(false);
        setIsLandingTab(true);
        setShowAuthModal(false);
        setIsDatastorePage(false);
      } else if (
        seg0 === 'login' ||
        seg0 === 'auth' ||
        seg0 === 'register' ||
        seg0 === 'quick-login' ||
        tabParam === 'login' ||
        tabParam === 'auth' ||
        tabParam === 'register' ||
        window.location.hash === '#login' ||
        window.location.hash === '#register'
      ) {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsBugsPage(false);
        setIsLandingTab(false);
        setShowAuthModal(true);
        setIsDatastorePage(false);
        if (seg0 === 'quick-login' || seg1 === 'quick') {
          replacePageRoute(['login']);
        }
      } else if (seg0 === 'datastore' || seg0 === 'dev-cloud') {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsBugsPage(false);
        setIsLandingTab(false);
        setIsDatastorePage(true);
      } else {
        setIsRulesPage(false);
        setIsAchievementsPage(false);
        setIsBugsPage(false);
        setIsLandingTab(false);
        setIsDatastorePage(false);
        if (seg0 === 'receive') setActiveTab('receive');
        else if (seg0 === 'chat') setActiveTab('chat');
        else if (seg0 === 'drive' || seg0 === 'storage') setActiveTab('drive');
        else if (seg0 === 'send') setActiveTab('send');
      }

      if (seg1 === 'settings') {
        replacePageRoute([seg0 || activeTabRef.current || 'send']);
      }

      if (seg1 === 'dev-console') {
        setIsDevConsoleOpen(true);
        setDevConsoleInitialTab(seg2 || undefined);
      } else {
        setIsDevConsoleOpen(false);
      }

      if (seg1 === 'install') {
        setIsDesktopModalOpen(true);
        setInstallModalTab(seg2 === 'pc' ? 'pc' : 'mobile');
      } else {
        setIsDesktopModalOpen(false);
      }

      setIsDesktopSyncOpen(seg1 === 'sync' || seg0 === 'quick-approve');
      setIsStorageAvatarsModalOpen(seg1 === 'storage-avatars');
    };

    const handleHashChange = () => {
      const hash = window.location.hash || '';
      // Ignore in-page anchor jumps inside legal/document pages so ReturnOrigin & modal state stay intact
      if (
        hash === '#privacy-policy' ||
        hash === '#terms-rules' ||
        hash.startsWith('#article-') ||
        hash.startsWith('#clause-')
      ) {
        return;
      }
      handlePopState();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  // Monitor pending incoming transfers for badge & instant floating alert in corner of screen
  // (Chuyên biệt bắt tin nhắn & tệp gửi trực tiếp từ tab Gửi, không phụ thuộc tab chat)
  useEffect(() => {
    if (!currentUser) return;
    const sessionStartTime = Date.now();
    const q = query(
      collection(db, 'transfers'),
      where('receiverId', '==', currentUser.uid),
      where('status', '==', 'pending')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setIncomingCount(snapshot.size);

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const docId = change.doc.id;
          const data = change.doc.data();
          const transferTime = data.createdAt ? new Date(data.createdAt).getTime() : Date.now();

          // Tránh lặp thông báo nếu đã hiển thị trong phiên này
          if (notifiedTransfersRef.current.has(docId)) return;

          // Nếu tin nhắn mới nhận hoặc tạo trong vòng 15 phút gần nhất
          const isRecent = transferTime > sessionStartTime - (15 * 60 * 1000);
          const shouldNotify = !initialTransfersLoadedRef.current || isRecent;

          if (shouldNotify && activeTabRef.current !== 'receive') {
            notifiedTransfersRef.current.add(docId);
            const allowTransferNotify = settings?.notifyFileTransfer !== false;
            if (allowTransferNotify) {
              if (settings?.soundEnabled) {
                playReceiveSound();
              }
              setIncomingTransferNotice({
                id: docId,
                senderName: data.senderName || pick('Người dùng', 'User', '用户'),
                senderDevice: data.senderDevice || pick('Thiết bị', 'Device', '设备'),
                fileName: data.fileName,
                fileSize: data.fileSize,
                textContent: data.textContent,
              });

              // Native desktop notification for incoming transfer/message
              if (data.textContent) {
                sendDesktopMessageNotification({
                  senderName: data.senderName || pick('Người dùng', 'User', '用户'),
                  text: data.textContent,
                  category: 'transfer',
                  onClick: () => {
                    handleTabChange('receive');
                    setIncomingTransferNotice(null);
                  }
                });
              } else if (data.fileName) {
                sendDesktopFileNotification({
                  fileName: data.fileName,
                  fileSize: formatFileSize(data.fileSize || 0),
                  senderName: data.senderName,
                  onClick: () => {
                    handleTabChange('receive');
                    setIncomingTransferNotice(null);
                  }
                });
              }
            }
          } else {
            notifiedTransfersRef.current.add(docId);
          }
        }
      });

      initialTransfersLoadedRef.current = true;
    }, (err) => {
      console.warn('Pending transfers count notice:', err);
    });
    return () => unsubscribe();
  }, [currentUser, settings?.soundEnabled, settings?.notifyFileTransfer]);

  // When user switches to receive tab, clear transfer notification banner
  useEffect(() => {
    if (activeTab === 'receive') {
      setIncomingTransferNotice(null);
    }
  }, [activeTab]);

  // Expose safe read-only runtime health snapshot to the built-in diagnostics tab
  useEffect(() => {
    installDiagnosticsBridge();
    registerDiagnosticsAuthState(() => {
      if (loading) return 'loading';
      return currentUser?.uid ? 'authenticated' : 'guest';
    });
  }, [loading, currentUser?.uid]);

  // Real-time WebRTC P2P Signaling & Zero-Cloud Direct File + Text Reception
  useEffect(() => {
    if (!currentUser?.uid) {
      clsendWebRtcClient.disconnect();
      return;
    }
    if (isLandingTab || isRulesPage || isAchievementsPage || isBugsPage) {
      return;
    }
    const devId = getClientDeviceId();
    const displayName = userProfile?.displayName || currentUser.displayName || settings?.deviceName || 'CLSend User';
    const deviceName = settings?.deviceName || 'Device';
    clsendWebRtcClient.connect(currentUser.uid, devId, displayName, deviceName);

    const unsubscribeP2P = clsendWebRtcClient.onFileReceived((item) => {
      const allowTransferNotify = settings?.notifyFileTransfer !== false;
      if (allowTransferNotify) {
        if (settings?.soundEnabled) {
          playReceiveSound();
        }
        const routePrefix = item.connectionType === 'lan' ? '⚡ LAN P2P' : '⚡ P2P';
        showGlobalToast(
          pick(
            `${routePrefix} Đã nhận trực tiếp "{name}" từ {sender}!`,
            `${routePrefix} Received direct "{name}" from {sender}!`,
            `${routePrefix} 已直传接收来自 {sender} 的 “{name}”！`
          )
            .replace('{name}', item.fileName)
            .replace('{sender}', item.senderName),
          'success',
          { category: 'transfer' }
        );
        sendDesktopFileNotification({
          fileName: item.fileName,
          fileSize: formatFileSize(item.fileSize || 0),
          senderName: item.senderName,
          onClick: () => handleTabChange('receive'),
        });
      }
    });

    const unsubscribeP2PText = clsendWebRtcClient.onTextReceived((item) => {
      const allowTransferNotify = settings?.notifyFileTransfer !== false;
      if (!allowTransferNotify) return;
      if (settings?.soundEnabled) {
        playReceiveSound();
      }
      const routePrefix = item.connectionType === 'lan' ? '⚡ LAN P2P' : '⚡ P2P';
      showGlobalToast(
        `${routePrefix} ${item.senderName}: ${item.textContent.slice(0, 72)}${item.textContent.length > 72 ? '...' : ''}`,
        'success',
        { category: 'transfer' }
      );
      sendDesktopMessageNotification({
        senderName: `${item.senderName} (${item.connectionType === 'lan' ? 'LAN P2P' : 'P2P'})`,
        text: item.textContent,
        category: 'transfer',
        onClick: () => handleTabChange('receive'),
      });
    });

    return () => {
      unsubscribeP2P();
      unsubscribeP2PText();
    };
  }, [currentUser?.uid, userProfile?.displayName, settings?.deviceName, settings?.soundEnabled, settings?.notifyFileTransfer, isLandingTab, isRulesPage, isAchievementsPage, isBugsPage]);

  const returnBackLabels = React.useMemo(() => {
    if (!currentReturnOrigin) return null;
    if (currentReturnOrigin.kind === 'settings') {
      return {
        full: pick('Quay lại Cài đặt', 'Back to Settings', '返回设置'),
        short: pick('Quay lại', 'Back', '返回'),
      };
    }
    if (currentReturnOrigin.kind === 'bugs') {
      return {
        full: pick('Quay lại Báo lỗi', 'Back to Bug Tracker', '返回缺陷反馈'),
        short: pick('Quay lại', 'Back', '返回'),
      };
    }
    if (currentReturnOrigin.kind === 'rules') {
      return {
        full: pick('Quay lại Điều khoản', 'Back to Terms', '返回条款'),
        short: pick('Quay lại', 'Back', '返回'),
      };
    }
    if (currentReturnOrigin.kind === 'dev_console') {
      return {
        full: pick('Quay lại DEV Console', 'Back to DEV Console', '返回控制台'),
        short: pick('Quay lại', 'Back', '返回'),
      };
    }
    if (currentReturnOrigin.kind === 'landing') {
      return {
        full: pick('Quay lại Trang chủ', 'Back to Home', '返回首页'),
        short: pick('Quay lại', 'Back', '返回'),
      };
    }
    if (currentReturnOrigin.kind === 'login') {
      return {
        full: pick('Quay lại Đăng nhập', 'Back to Sign In', '返回登录'),
        short: pick('Quay lại', 'Back', '返回'),
      };
    }
    return null;
  }, [currentReturnOrigin, currentLang]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
          <Send className="w-6 h-6 animate-pulse -rotate-12" />
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
          <span>{pick('Đang kết nối Supabase Realtime...', 'Connecting to Supabase Realtime...', '正在连接 Supabase 实时中继...')}</span>
        </div>
      </div>
    );
  }

  // === ROUTE: TRANG WEB DATASTORE DEV CLOUD (YÊU CẦU ĐĂNG NHẬP VÀ XÁC THỰC QUYỀN DEV CHÍNH CHỦ) ===
  if (isDatastorePage) {
    // 1. Chưa đăng nhập -> Buộc phải đăng nhập trước
    if (!currentUser) {
      return (
        <React.Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
          <AuthModal />
        </React.Suspense>
      );
    }

    // 2. Đã đăng nhập nhưng KHÔNG PHẢI tài khoản DEV -> Chặn truy cập 403
    if (!isDevUser(currentUser.email)) {
      return (
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center text-slate-100 selection:bg-rose-500 selection:text-white">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mb-4 shadow-lg shadow-rose-500/10">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-white mb-2">{pick('403 - Quyền Truy Cập Bị Từ Chối', '403 - Access Denied', '403 - 拒绝访问')}</h1>
          <p className="text-sm text-slate-400 max-w-md mb-2">
            {pick('Trang Quản Trị & DataStore chỉ dành riêng cho Quản trị viên và Nhà phát triển hệ thống ClSend.', 'The Admin & DataStore page is strictly reserved for ClSend Administrators and Developers.', '管理与 DataStore 页面仅限 ClSend 管理员和开发人员访问。')}
          </p>
          <p className="text-xs text-rose-300 font-mono bg-rose-500/10 px-3 py-1.5 rounded-lg border border-rose-500/20 mb-6">
            {pick('Tài khoản hiện tại của bạn ({account}) không có quyền truy cập chức năng này.', 'Your current account ({account}) does not have permission to access this feature.', '您当前的账号 ({account}) 无权访问此功能。').replace('{account}', currentUser.email || pick('Khách', 'Guest', '访客'))}
          </p>
          <button
            type="button"
            onClick={popReturnOrigin}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-[background-color,transform] duration-150 shadow-md active:scale-95"
          >
            {returnBackLabels?.full || pick('Quay lại ứng dụng CloudSend', 'Back to ClSend App', '返回 ClSend 应用')}
          </button>
        </div>
      );
    }

    // 3. Là DEV chính chủ -> Cho phép vào (tương thích 100% cả Mobile, Tablet, PC & TV)
    return (
      <DevDatastorePage
        backLabel={returnBackLabels?.full}
        onBackToApp={popReturnOrigin}
      />
    );
  }

  // Priority: Trang Riêng Biệt - Trình Phát Video Siêu Mượt (?page=player or ?page=watch)
  if (isPlayerPage) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#030712] flex items-center justify-center text-white text-xs">{pick('Đang tải Trình phát Video...', 'Loading Video Player...', '正在加载视频播放器...')}</div>}>
        <VideoPlayerPage
          onBack={(returnTab) => {
            setIsPlayerPage(false);
            const target = returnTab || activeTab;
            if (target === 'chat' || target === 'drive') {
              setActiveTab(target);
            }
            if (currentUser) {
              window.history.pushState(null, '', `/?page=${target}`);
            } else {
              window.history.pushState(null, '', '/?page=landing');
              setIsLandingTab(true);
            }
          }}
        />
      </React.Suspense>
    );
  }

  // Priority: Trang Riêng Biệt - Bộ Luật & Điều Khoản Sử Dụng Chính Thức (?page=rules or ?page=terms)
  if (isRulesPage) {
    return (
      <TermsOfServicePage
        backLabel={returnBackLabels?.full}
        onBack={popReturnOrigin}
      />
    );
  }

  // Priority: Trang Riêng Biệt - 100 Thành Tựu ClSend (?page=achievements or ?page=achievements/<category>)
  if (isAchievementsPage) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#070b13] flex items-center justify-center text-white text-xs">{pick('Đang tải Thành tựu...', 'Loading Achievements...', '正在加载成就...')}</div>}>
        <AchievementsPage
          initialCategory={achievementsCategory}
          backLabel={returnBackLabels?.full}
          backLabelShort={returnBackLabels?.short}
          onCategoryChange={(cat) => {
            setAchievementsCategory(cat);
            pushPageRoute(cat === 'all' ? ['achievements'] : ['achievements', cat]);
          }}
          onBack={popReturnOrigin}
        />
      </React.Suspense>
    );
  }

  // Priority: Trang Riêng Biệt - Trung tâm Báo lỗi & Phản hồi DEV (?page=bugs)
  if (isBugsPage) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#070b13] flex items-center justify-center text-white text-xs">{pick('Đang tải Trung tâm Báo lỗi...', 'Loading Bug Tracker...', '正在加载缺陷反馈...')}</div>}>
        <BugFeedbackPage
          initialBugId={initialBugId}
          backLabel={returnBackLabels?.full}
          backLabelShort={returnBackLabels?.short}
          onOpenRules={handleOpenRulesManually}
          onBack={popReturnOrigin}
        />
      </React.Suspense>
    );
  }

  const isInstalledApp = isDesktopOrStandaloneApp();

  // Priority 1: User explicitly viewing Landing Page tab on Web URL (?page=landing or ?tab=landing)
  if (isLandingTab && !isInstalledApp) {
    return (
      <>
        <LandingPage
          onEnterApp={() => {
            setIsLandingTab(false);
            if (currentUser) {
              pushPageRoute(['send']);
            } else {
              setShowAuthModal(true);
              pushPageRoute(['login']);
            }
          }}
          onOpenDownload={(tab) => {
            const targetTab = tab === 'pc' ? 'pc' : 'mobile';
            setInstallModalTab(targetTab);
            setIsDesktopModalOpen(true);
            pushPageRoute(['landing', 'install', targetTab]);
          }}
          onOpenRules={handleOpenRulesManually}
          onOpenBugsPage={() => handleOpenBugsPage()}
          isLoggedIn={Boolean(currentUser)}
          deferredPrompt={deferredInstallPrompt}
        />
        {isDesktopModalOpen && (
          <DesktopInstallModal
            isOpen={isDesktopModalOpen}
            onClose={() => {
              setIsDesktopModalOpen(false);
              pushPageRoute(['landing']);
            }}
            deferredPrompt={deferredInstallPrompt}
            initialTab={installModalTab}
            basePage="landing"
            onPwaInstalled={() => {
              setDeferredInstallPrompt(null);
              setIsDesktopModalOpen(false);
              pushPageRoute(['landing']);
            }}
          />
        )}
        {/* Rules / Terms of Service Modal */}
        {isRulesOpen && (
          <RulesModal
            isOpen={isRulesOpen}
            isMandatory={false}
            onAccept={handleAcceptRules}
            onClose={() => setIsRulesOpen(false)}
          />
        )}
      </>
    );
  }

  // Priority 2: If not signed in -> Prioritize Landing Page on Web, or AuthModal directly on Desktop / Nativefier / Tauri / PWA App
  if (!currentUser) {
    if (isInstalledApp) {
      return (
        <React.Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
          <AuthModal
            onOpenRules={handleOpenRulesManually}
            onOpenBugsPage={() => handleOpenBugsPage()}
          />
        </React.Suspense>
      );
    }

    // On Web: Prioritize Landing Page for new / unauthenticated visitors
    if (!showAuthModal) {
      return (
        <>
          <LandingPage
            onEnterApp={() => {
              setShowAuthModal(true);
              pushPageRoute(['login']);
            }}
            onOpenDownload={(tab) => {
              const targetTab = tab === 'pc' ? 'pc' : 'mobile';
              setInstallModalTab(targetTab);
              setIsDesktopModalOpen(true);
              pushPageRoute(['landing', 'install', targetTab]);
            }}
            onOpenRules={handleOpenRulesManually}
            onOpenBugsPage={() => handleOpenBugsPage()}
            isLoggedIn={false}
            deferredPrompt={deferredInstallPrompt}
          />
          {isDesktopModalOpen && (
            <DesktopInstallModal
              isOpen={isDesktopModalOpen}
              onClose={() => {
                setIsDesktopModalOpen(false);
                pushPageRoute(['landing']);
              }}
              deferredPrompt={deferredInstallPrompt}
              initialTab={installModalTab}
              basePage="landing"
              onPwaInstalled={() => {
                setDeferredInstallPrompt(null);
                setIsDesktopModalOpen(false);
                pushPageRoute(['landing']);
              }}
            />
          )}
          {/* Rules / Terms of Service Modal */}
          {isRulesOpen && (
            <RulesModal
              isOpen={isRulesOpen}
              isMandatory={false}
              onAccept={handleAcceptRules}
              onClose={() => setIsRulesOpen(false)}
            />
          )}
        </>
      );
    }

    // Visitor clicked to log in or register -> Show AuthModal
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
        <AuthModal
          onBackToLanding={() => {
            setShowAuthModal(false);
            setIsLandingTab(true);
            pushPageRoute(['landing']);
          }}
          onOpenRules={handleOpenRulesManually}
          onOpenBugsPage={() => handleOpenBugsPage()}
        />
      </React.Suspense>
    );
  }

  // Render Dedicated Mobile Native Layout if in Mobile mode
  if (isMobileMode) {
    return (
      <>
        <React.Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
          <MobileLayout
            activeTab={activeTab}
            onTabChange={handleTabChange}
            isSettingsOpen={isSettingsOpen}
            onOpenSettings={handleOpenSettings}
            onCloseSettings={handleCloseSettings}
            settingsInitialTab={settingsInitialTab}
            onOpenAchievementsPage={handleOpenAchievementsPage}
            onOpenBugsPage={() => handleOpenBugsPage()}
            onToggleViewMode={handleToggleViewMode}
            onOpenRules={handleOpenRulesManually}
            onOpenDevConsole={handleOpenDevConsole}
            onOpenDevPage={handleOpenDevPage}
            onOpenQuickLogin={handleOpenQuickLogin}
            onSettingsTabChange={(tabSeg) => {
              activeSettingsTabRef.current = tabSeg;
              setSettingsInitialTab(tabSeg);
            }}
            unreadMessagesCount={unreadMessagesCount}
            onResetUnreadChat={() => setUnreadMessagesCount(0)}
            onOpenInstall={() => {
              setInstallModalTab('mobile');
              if (deferredInstallPrompt) {
                deferredInstallPrompt.prompt().then((res: any) => {
                  if (res?.outcome === 'accepted') {
                    setDeferredInstallPrompt(null);
                  }
                }).catch(() => {
                  setIsDesktopModalOpen(true);
                  pushPageRoute([activeTab, 'install', 'mobile']);
                });
              } else {
                setIsDesktopModalOpen(true);
                pushPageRoute([activeTab, 'install', 'mobile']);
              }
            }}
          />
        </React.Suspense>

        {/* DEV Cloud Audit & Progressive Moderation Modal on Mobile */}
        {isDevConsoleOpen && (
          <DevCloudConsoleModal
            isOpen={isDevConsoleOpen}
            onClose={handleCloseDevConsole}
            basePage={activeTab}
            initialTab={devConsoleInitialTab}
            onSwitchToStandalone={handleOpenDevPage}
          />
        )}

        {/* First-Time Google Sign-In Display Name Setup Modal */}
        {isGoogleDisplayNameOpen && (
          <GoogleDisplayNameModal
            isOpen={isGoogleDisplayNameOpen}
            onClose={() => setIsGoogleDisplayNameOpen(false)}
          />
        )}

        {/* Roblox-Style Moderation & Ban Notice Window */}
        <RobloxModerationModal
          onOpenRules={handleOpenRulesManually}
        />

        {/* Community Rules & Terms of Service Modal */}
        {rulesModalAnim.shouldRender && (
          <RulesModal
            isOpen={rulesModalAnim.shouldRender}
            isClosing={rulesModalAnim.isClosing}
            isMandatory={isMandatoryRules}
            onAccept={handleAcceptRules}
            onClose={() => {
              if (!isMandatoryRules) {
                setIsRulesOpen(false);
              }
            }}
          />
        )}

        {/* Universal App Center (Điện Thoại & Máy Tính) on Mobile */}
        {desktopModalAnim.shouldRender && (
          <DesktopInstallModal
            isOpen={desktopModalAnim.shouldRender}
            isClosing={desktopModalAnim.isClosing}
            onClose={() => {
              setIsDesktopModalOpen(false);
              pushPageRoute([activeTab]);
            }}
            deferredPrompt={deferredInstallPrompt}
            initialTab={installModalTab}
            basePage={activeTab}
            onPwaInstalled={() => {
              setDeferredInstallPrompt(null);
              setIsDesktopModalOpen(false);
              pushPageRoute([activeTab]);
            }}
          />
        )}

        {/* Sign in on another device modal on Mobile */}
        {isDesktopSyncOpen && (
          <React.Suspense fallback={null}>
            <DesktopSyncModal
              isOpen={isDesktopSyncOpen}
              onClose={() => {
                if (returnOriginStackRef.current.length > 0) {
                  popReturnOrigin();
                } else {
                  setIsDesktopSyncOpen(false);
                  pushPageRoute([activeTab]);
                }
              }}
              initialCode={urlSyncCode}
              initialSessionId={urlSessionId}
            />
          </React.Suspense>
        )}

        <FloatingNotificationDock
          compactMobile={true}
          activeTab={activeTab}
          activeToast={activeToast}
          chatNotification={chatNotification}
          incomingTransferNotice={incomingTransferNotice}
          copiedNoticeText={copiedNoticeText}
          onCopyNoticeText={handleCopyTransferNoticeText}
          onDismissToast={() => setActiveToast(null)}
          onDismissChatNotification={() => setChatNotification(null)}
          onDismissTransferNotice={() => setIncomingTransferNotice(null)}
          onNavigateToTab={handleTabChange}
          pick={pick}
        />

        <PerfDebugWidget />
      </>
    );
  }

  return (
    <div className="w-full h-[100dvh] max-h-[100dvh] flex flex-col bg-slate-950 text-slate-100 selection:bg-emerald-500 selection:text-slate-900 relative overflow-hidden">
      {/* Living Dynamic Silk Wave Ribbons & Floating Luminescent Starlight Background */}
      <SilkFabricBackground className="fixed inset-0 pointer-events-none -z-10" intensity="normal" showParticles={true} showGrid={true} />

      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onOpenSettings={handleOpenSettings}
        onOpenRules={handleOpenRulesManually}
        onOpenBugsPage={() => handleOpenBugsPage()}
        onOpenDevConsole={handleOpenDevConsole}
        onToggleViewMode={handleToggleViewMode}
        onOpenDevPage={handleOpenDevPage}
        onOpenQuickLogin={handleOpenQuickLogin}
        incomingCount={incomingCount}
        unreadMessagesCount={unreadMessagesCount}
      />

      <FloatingNotificationDock
        compactMobile={false}
        activeTab={activeTab}
        activeToast={activeToast}
        chatNotification={chatNotification}
        incomingTransferNotice={incomingTransferNotice}
        copiedNoticeText={copiedNoticeText}
        onCopyNoticeText={handleCopyTransferNoticeText}
        onDismissToast={() => setActiveToast(null)}
        onDismissChatNotification={() => setChatNotification(null)}
        onDismissTransferNotice={() => setIncomingTransferNotice(null)}
        onNavigateToTab={handleTabChange}
        pick={pick}
      />

      {/* Main Content Area: Giữ layout cố định, cách ly DOM bằng content-visibility và CSS containment để chuyển tab 60 FPS < 25ms */}
      <main className="flex-1 min-h-0 w-full relative overflow-hidden">
        <React.Suspense fallback={
          <div className="w-full h-full flex flex-col items-center justify-center p-12 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
            <span className="text-xs font-mono">{pick('Đang tải mô-đun siêu tốc...', 'Loading high-speed module...', '正在加载高速模块...')}</span>
          </div>
        }>
          {visitedTabs.has('send') && (
            <div 
              onScroll={(e) => notifyScrolling(e.currentTarget)}
              className={`w-full h-full flex flex-col overflow-y-auto smooth-scroll-pane pb-20 md:pb-6 ${
                tabVisitEpochs.send % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
              } ${
                activeTab === 'send' 
                  ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <SendView
                isActive={
                  activeTab === 'send' &&
                  !isSettingsOpen &&
                  !isRulesOpen &&
                  !isDevConsoleOpen &&
                  !isDesktopModalOpen &&
                  !isDesktopSyncOpen &&
                  !isStorageAvatarsModalOpen &&
                  !isGoogleDisplayNameOpen
                }
              />
            </div>
          )}

          {visitedTabs.has('receive') && (
            <div 
              onScroll={(e) => notifyScrolling(e.currentTarget)}
              className={`w-full h-full flex flex-col overflow-y-auto smooth-scroll-pane pb-20 md:pb-6 ${
                tabVisitEpochs.receive % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
              } ${
                activeTab === 'receive' 
                  ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <ReceiveView />
            </div>
          )}

          {visitedTabs.has('drive') && (
            <div 
              onScroll={(e) => notifyScrolling(e.currentTarget)}
              className={`w-full h-full flex flex-col overflow-y-auto smooth-scroll-pane pb-20 md:pb-6 ${
                tabVisitEpochs.drive % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
              } ${
                activeTab === 'drive' 
                  ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <CloudDriveView />
            </div>
          )}

          {visitedTabs.has('chat') && (
            <div 
              className={`w-full h-full flex flex-col overflow-hidden pb-16 md:pb-0 ${
                tabVisitEpochs.chat % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
              } ${
                activeTab === 'chat' 
                  ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                  : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
              }`}
            >
              <ChatRoomView />
            </div>
          )}
        </React.Suspense>
      </main>

      {/* Settings Modal (lazy-loaded on demand) */}
      {settingsModalAnim.shouldRender && (
        <React.Suspense fallback={null}>
          <SettingsModal
            isOpen={settingsModalAnim.shouldRender}
            isClosing={settingsModalAnim.isClosing}
            onClose={handleCloseSettings}
            onOpenRules={handleOpenRulesManually}
            onOpenDevConsole={handleOpenDevConsole}
            onOpenDevPage={handleOpenDevPage}
            onOpenAchievementsPage={handleOpenAchievementsPage}
            onOpenBugsPage={() => handleOpenBugsPage()}
            onOpenQuickLogin={handleOpenQuickLogin}
            onActiveTabChange={(tabSeg) => {
              activeSettingsTabRef.current = tabSeg;
              setSettingsInitialTab(tabSeg);
            }}
            basePage={activeTab}
            initialTab={settingsInitialTab}
            showDataChannelAvatars={showDataChannelAvatars}
          />
        </React.Suspense>
      )}

      {/* Modal Kho 4 Avatar Kênh Lưu Trữ DataStorage */}
      {isStorageAvatarsModalOpen && (
        <DataStorageAvatarsModal
          isOpen={isStorageAvatarsModalOpen}
          onClose={() => {
            setIsStorageAvatarsModalOpen(false);
            pushPageRoute([activeTab]);
          }}
        />
      )}

      {/* DEV Cloud Audit & Progressive Moderation Modal */}
      {isDevConsoleOpen && (
        <DevCloudConsoleModal
          isOpen={isDevConsoleOpen}
          onClose={handleCloseDevConsole}
          basePage={activeTab}
          initialTab={devConsoleInitialTab}
          onSwitchToStandalone={handleOpenDevPage}
        />
      )}

      {/* First-Time Google Sign-In Display Name Setup Modal */}
      {isGoogleDisplayNameOpen && (
        <GoogleDisplayNameModal
          isOpen={isGoogleDisplayNameOpen}
          onClose={() => setIsGoogleDisplayNameOpen(false)}
        />
      )}

      {/* Roblox-Style Moderation & Ban Notice Window */}
      <RobloxModerationModal
        onOpenRules={handleOpenRulesManually}
      />

      {/* Community Rules & Terms of Service Modal */}
      {rulesModalAnim.shouldRender && (
        <RulesModal
          isOpen={rulesModalAnim.shouldRender}
          isClosing={rulesModalAnim.isClosing}
          isMandatory={isMandatoryRules}
          onAccept={handleAcceptRules}
          onClose={() => {
            if (!isMandatoryRules) {
              setIsRulesOpen(false);
            }
          }}
        />
      )}
      {/* Interactive Error Chat Assistant Modal */}
      {errorChatInfo && (
        <ErrorChatAssistantModal
          fileName={errorChatInfo.fileName}
          errorMessage={errorChatInfo.errorMessage}
          diagnosticInfo={errorChatInfo.diagnosticInfo}
          onRetry={errorChatInfo.onRetry}
          onDirectCDN={errorChatInfo.onDirectCDN}
          onClose={() => setErrorChatInfo(null)}
        />
      )}

      {/* Toast notifications are rendered in the bottom-left dock above */}
      {/* Desktop App Center (.exe & PWA 1-Click Install) */}
      {desktopModalAnim.shouldRender && (
        <DesktopInstallModal
          isOpen={desktopModalAnim.shouldRender}
          isClosing={desktopModalAnim.isClosing}
          onClose={() => {
            setIsDesktopModalOpen(false);
            pushPageRoute([activeTab]);
          }}
          deferredPrompt={deferredInstallPrompt}
          initialTab={installModalTab}
          basePage={activeTab}
          onPwaInstalled={() => {
            setDeferredInstallPrompt(null);
            setIsDesktopModalOpen(false);
            pushPageRoute([activeTab]);
          }}
        />
      )}
      {/* Sign in on another device modal */}
      {isDesktopSyncOpen && (
        <React.Suspense fallback={null}>
          <DesktopSyncModal
            isOpen={isDesktopSyncOpen}
            onClose={() => {
              if (returnOriginStackRef.current.length > 0) {
                popReturnOrigin();
              } else {
                setIsDesktopSyncOpen(false);
                pushPageRoute([activeTab]);
              }
            }}
            initialCode={urlSyncCode}
            initialSessionId={urlSessionId}
          />
        </React.Suspense>
      )}

      {/* Raw Performance Debug Widget */}
      <PerfDebugWidget />
    </div>
  );
}

import { AppHealthCheck } from './components/AppHealthCheck';

export default function App() {
  const initialLang = typeof window !== 'undefined' ? normalizeLanguageCode(localStorage.getItem('app_language')) : 'vi';
  return (
    <LanguageProvider>
      <AppHealthCheck>
        <AuthProvider>
          <CallProvider>
            <CustomCursorManager />
            <TouchFeedbackManager />
            <AchievementProvider>
              <React.Suspense fallback={
                <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 text-white">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mb-2" />
                  <span className="text-xs text-slate-400 font-mono">{pickLang(initialLang, 'Đang khởi chạy ClSend...', 'Starting ClSend...', '正在启动 ClSend...')}</span>
                </div>
              }>
                <div id="clsend-stage-root" className="w-full min-h-full flex-1 flex flex-col">
                  <MainApp />
                </div>
              </React.Suspense>
              <React.Suspense fallback={null}>
                <CallOverlayModal />
              </React.Suspense>
              <AchievementToastContainer />
              <DevPlaygroundOverlay />
            </AchievementProvider>
          </CallProvider>
        </AuthProvider>
      </AppHealthCheck>
    </LanguageProvider>
  );
}
