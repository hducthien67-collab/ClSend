import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, startTransition } from 'react';
import { yieldToMain } from '../utils/scheduler';
import { useAuth } from '../context/AuthContext';
import { useLanguage, pickLang, getLocaleTag, normalizeLanguageCode } from '../context/LanguageContext';
import { db } from '../supabase/config';
import { isFirestoreQuotaCooldownActive, markFirestoreWriteError } from '../utils/firestoreQuota';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  setDoc,
  updateDoc,
  doc,
  getDoc,
  getDocs,
  where,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
  serverTimestamp,
  deleteDoc,
  writeBatch
} from '../supabase/firestoreCompat';
import { ChatRoom, ChatMessage, ChatAttachment, RoomMember, CloudDriveFile } from './types';
import {
  getCachedRoomMessages,
  setCachedRoomMessages,
  removeCachedRoomMessage,
} from '../utils/chatMessageCache';
import {
  MessagesSquare,
  Plus,
  Hash,
  Send,
  Paperclip,
  FileText,
  Image as ImageIcon,
  Copy,
  Check,
  Users,
  X,
  Sparkles,
  ArrowRight,
  ChevronLeft,
  Info,
  Lock,
  Globe,
  Crown,
  AlertTriangle,
  ChevronDown,
  Flame,
  Clock,
  ShieldAlert,
  Trash2,
  Scale,
  Flag,
  Bold,
  Italic,
  Code,
  Wand2,
  Zap,
  Loader2,
  Film,
  Cloud,
  Megaphone,
  Rocket,
  PanelLeftClose,
  PanelLeftOpen,
  MessageCircle,
  UserPlus,
  Shield,
  Bell,
  Phone,
  Video
} from 'lucide-react';
import { useCall } from '../context/CallContext';
import { formatFileSize } from '../utils/device';
import { playSendSound, playChatSendSound, playChatReceiveSound, playReceiveSound, playDestructSound, playDeleteSound, playShieldAlertSound } from '../utils/sound';
import { censorProfanity, moderateUploadedImage, moderateUploadedVideo, deleteServerUploadedFile } from '../utils/moderation';
import { inspectFileSecurity } from '../utils/fileSecurity';
import { checkContentWithAI } from '../utils/aiModeration';
import {
  isDevUser,
  isMessageFromToday,
  getYesterdayStartIso,
  isMessageFromTodayOrYesterday,
  autoPruneWeeklyMessages
} from '../utils/devModeration';
import { cleanAndFormatUserText, sanitizeDisplayText } from '../utils/textFormat';
import { wrapSecureBase64Message, unwrapSecureBase64Message } from '../utils/base64Security';
import {
  uploadFileToServer,
  ensureReadableFileSnapshot,
  generateImageThumbnail,
  compressImageForDirectTransfer,
  extractVideoModerationFrames,
  fileToBase64,
  isImageFile,
  isVideoFile,
  isGifFile,
  MAX_FILE_SIZE,
  MAX_FILE_SIZE_LABEL
} from '../utils/fileUpload';
import { FileDocIcon } from './FileDocIcon';
import { resolveApiUrl } from '../utils/apiOrigin';
import { RichChatInput, RichChatInputHandle } from './RichChatInput';
import { cleanFirestoreObject } from '../utils/firestoreClean';
import { triggerIncomingChatMessageNotification } from '../utils/tabNotification';
import { isChatMessageNotificationEnabled } from '../utils/notificationPrefs';
import {
  sendDesktopMessageNotification,
  requestNotificationPermission,
  getDesktopNotificationPermission,
  isElectronApp,
  isNotificationBannerDismissed,
  dismissNotificationBanner,
  DESKTOP_NOTIFY_CHANGE_EVENT,
  DesktopNotificationPermissionState,
} from '../utils/desktopNotification';
import { extractRoomMediaFromMessages } from '../utils/mediaViewerSession';
import { ChatGifPicker } from './ChatGifPicker';
import { UserGifItem } from '../utils/gifLibrary';
import { resolveEffectiveBadge } from '../utils/badges';
import { trackAchievementActivity } from '../utils/achievements';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  getAnnouncementRoomTitle,
  getAnnouncementRoomDesc,
} from '../utils/announcements';
import { notifyScrolling } from '../utils/scrollPerformance';
import {
  useChatUserPreferences,
  openOrCreateDirectRoom,
  resolveDirectPeer,
  writeChatUserPreferences,
  DirectPeerInput,
} from '../utils/chatPreferences';
import {
  subscribeUserFriendships,
  acceptFriendRequest,
  declineOrCancelFriendship,
  getDirectRoomPeerUid,
  isWaitingDirectRoom,
  type FriendshipRecord,
  type FriendshipSnapshotState,
} from '../utils/friends';
import {
  getRoomScrollMemory,
  setRoomScrollMemory,
  captureContainerScrollSnapshot,
  applyContainerScrollSnapshot,
  RoomScrollSnapshot,
} from '../utils/chatScrollMemory';
import {
  ChatMessageFeed,
  MemberMetaEntry,
  areMemberMetaEntriesEquivalent,
  mergeNamesMapIfChanged,
  mergeMetaMapIfChanged,
  getMsgTimeMs,
} from './chat/ChatMessageFeed';
import { ChatRoomModals } from './chat/ChatRoomModals';
import { ChatRoomSidebar } from './chat/ChatRoomSidebar';
import {
  PRESENCE_TTL_MS,
  getPresenceTimestampMs,
  isPeerCurrentlyOnline,
  parseLastSeenMs,
  formatOfflineDuration,
} from '../utils/presence';

const ChatRoomViewComponent: React.FC = () => {
  const { currentUser, userProfile, settings } = useAuth();
  const { startCall, callStatus } = useCall();
  const { currentLang, messageLang, t } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const [groupCallPickerMode, setGroupCallPickerMode] = useState<'audio' | 'video' | null>(null);
  
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>(PUBLIC_ANNOUNCEMENT_ROOM_ID);
  // Message state: today & yesterday loaded by default, older messages loaded when scrolling up
  const [recentMessages, setRecentMessages] = useState<ChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [announcementUpdateLevel, setAnnouncementUpdateLevel] = useState<'major' | 'minor' | 'info'>('major');
  const [memberNamesMap, setMemberNamesMap] = useState<Record<string, string>>({});
  const [memberMetaMap, setMemberMetaMap] = useState<Record<string, {
    displayName: string;
    avatarUrl?: string;
    avatarColor?: string;
    isDev?: boolean;
    isWebAdmin?: boolean;
    isOnline?: boolean;
    lastSeen?: string;
    lastSeenMs?: number;
    email?: string;
    deviceName?: string;
    deviceType?: string;
    bannerUrl?: string;
    customBio?: string;
    customBadgeText?: string;
    equippedBadgeId?: string | null;
    createdAt?: string;
  }>>({});
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setPresenceNowMs(Date.now());
    }, 5_000);
    return () => clearInterval(timer);
  }, []);
  const [selectedProfileUser, setSelectedProfileUser] = useState<any>(null);
  const [profileAnchor, setProfileAnchor] = useState<{
    top: number;
    bottom?: number;
    left: number;
    right?: number;
    width?: number;
    height?: number;
    isRightHalf?: boolean;
    isMe?: boolean;
  } | null>(null);

  // Helper to extract a reliable numeric timestamp from a message (prioritizes true atomic server time)
  const getMessageTime = (msg: Partial<ChatMessage>): number => {
    if (msg.serverTimestamp && typeof (msg.serverTimestamp as any).toMillis === 'function') {
      return (msg.serverTimestamp as any).toMillis();
    }
    if (msg.serverTimestamp && typeof (msg.serverTimestamp as any).seconds === 'number') {
      return (msg.serverTimestamp as any).seconds * 1000;
    }
    if (typeof msg.timestamp === 'number' && msg.timestamp > 0) {
      return msg.timestamp;
    }
    if (msg.createdAt) {
      const parsed = new Date(msg.createdAt).getTime();
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    return 0;
  };

  // Combine olderMessages + recentMessages with deduplication and chronological ordering
  const messages = React.useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of olderMessages) map.set(m.id, m);
    for (const m of recentMessages) map.set(m.id, m);
    const arr = Array.from(map.values());
    arr.sort((a, b) => {
      const timeA = getMessageTime(a);
      const timeB = getMessageTime(b);
      if (timeA !== timeB) return timeA - timeB;
      const strA = a.createdAt || '';
      const strB = b.createdAt || '';
      if (strA !== strB) return strA.localeCompare(strB);
      return a.id.localeCompare(b.id);
    });
    return arr;
  }, [olderMessages, recentMessages]);

  const [viewingZoomImage, setViewingZoomImage] = useState<{ url: string; name?: string; size?: number } | null>(null);

  const roomMediaGallery = React.useMemo(() => {
    return extractRoomMediaFromMessages(messages, {
      roomId: activeRoomId,
      currentUserUid: currentUser?.uid,
      currentUserName: memberNamesMap[currentUser?.uid || ''] || userProfile?.displayName || pick('Bạn', 'You', '你'),
      currentUserAvatar: userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser?.photoURL || null,
      memberNamesMap,
      memberMetaMap,
    });
  }, [messages, activeRoomId, currentUser?.uid, currentUser?.photoURL, userProfile?.displayName, userProfile?.customAvatarUrl, settings?.customAvatarUrl, memberNamesMap, memberMetaMap]);
  const roomMediaGalleryRef = useRef(roomMediaGallery);
  roomMediaGalleryRef.current = roomMediaGallery;
  
  // Create / Join Room state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Room details & structure panel ("i" button)
  const [showRoomDetails, setShowRoomDetails] = useState(false);
  const [reportingMessage, setReportingMessage] = useState<ChatMessage | null>(null);
  const { prefs: chatPrefs } = useChatUserPreferences(currentUser?.uid);
  const mutedRoomIdsRef = useRef<string[]>([]);
  mutedRoomIdsRef.current = chatPrefs.mutedRoomIds;

  // Friendships & Waiting Request state
  const [friendshipState, setFriendshipState] = useState<FriendshipSnapshotState>({
    friendships: [],
    acceptedFriendUids: new Set(),
    incomingPending: [],
    incomingPendingUids: new Set(),
    outgoingPendingUids: new Set(),
    byPeerUid: {},
  });
  const acceptedFriendUidsRef = useRef<Set<string>>(new Set());
  acceptedFriendUidsRef.current = friendshipState.acceptedFriendUids;
  const [friendBusyUid, setFriendBusyUid] = useState<string | null>(null);

  // Sidebar DM / Room filters & New DM picker
  const [sidebarFilter, setSidebarFilter] = useState<'all' | 'groups' | 'direct' | 'waiting'>('all');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [showHiddenRooms, setShowHiddenRooms] = useState(false);
  const [showNewDmModal, setShowNewDmModal] = useState(false);
  const [dmDirectorySearch, setDmDirectorySearch] = useState('');
  const [knownUsersDirectory, setKnownUsersDirectory] = useState<DirectPeerInput[]>([]);

  // Moderation warning notification
  const [moderationWarning, setModerationWarning] = useState<string | null>(null);

  // Self-destruct image mode ('off' | 'view_once' | '10s' | '30s')
  const [selfDestructMode, setSelfDestructMode] = useState<'off' | 'view_once' | '10s' | '30s'>('off');
  const [showSelfDestructMenu, setShowSelfDestructMenu] = useState(false);
  const [activeDestructMessage, setActiveDestructMessage] = useState<ChatMessage | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showRoomReportModal, setShowRoomReportModal] = useState(false);

  const draftSaveTimerRef = useRef<number | null>(null);
  const attemptedRoomJoinRef = useRef<Set<string>>(new Set());
  const publicRoomEnsuredRef = useRef<boolean>(false);

  // Restore draft when active room changes
  useEffect(() => {
    if (draftSaveTimerRef.current !== null) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    try {
      const savedDraft = localStorage.getItem(`cloudsend_chat_draft_${activeRoomId}`) || '';
      setInputText(savedDraft);
      richInputRef.current?.setText(savedDraft);
    } catch {
      // ignore
    }
    return () => {
      if (draftSaveTimerRef.current !== null) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
    };
  }, [activeRoomId]);

  // Formatting & anti-glitch text toolbar
  const richInputRef = useRef<RichChatInputHandle>(null);
  const [formatNotice, setFormatNotice] = useState<string | null>(null);
  const [hasSelection, setHasSelection] = useState(false);
  const [enterKeyMode, setEnterKeyMode] = useState<'send' | 'newline'>(() => {
    return (localStorage.getItem('chat_enter_key_mode') as 'send' | 'newline') || 'send';
  });

  // Toggle or apply formatting on selection / cursor (WYSIWYG: in đậm / in nghiêng / mã trực tiếp)
  const toggleFormatting = (type: 'bold' | 'italic' | 'code' | 'codeblock') => {
    if (type === 'bold') {
      richInputRef.current?.applyBold();
      setFormatNotice(t('chat.bold_applied'));
      setTimeout(() => setFormatNotice(null), 2500);
    } else if (type === 'italic') {
      richInputRef.current?.applyItalic();
      setFormatNotice(t('chat.italic_applied'));
      setTimeout(() => setFormatNotice(null), 2500);
    } else if (type === 'code' || type === 'codeblock') {
      richInputRef.current?.applyCode?.();
      setFormatNotice(t('chat.code_applied'));
      setTimeout(() => setFormatNotice(null), 2500);
    }
  };

  // Smart Clean / Format Text (Làm gọn văn bản - chống văn bản rác, khoảng trắng thừa, BiDi rác, layout vỡ)
  const handleCleanInputText = () => {
    richInputRef.current?.cleanText();
    setFormatNotice(t('chat.cleaned'));
    setTimeout(() => setFormatNotice(null), 3500);
  };

  // Multiple file attachments in chat
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmittingMessage, setIsSubmittingMessage] = useState(false);
  const sendTimestampsRef = useRef<number[]>([]);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [isDraggingOverChat, setIsDraggingOverChat] = useState(false);
  const [dragDropZone, setDragDropZone] = useState<'feed' | 'composer' | null>(null);
  const pendingUploadPromisesRef = useRef<Map<string, Promise<ChatAttachment | null>>>(new Map());
  const cancelledUploadClientIdsRef = useRef<Set<string>>(new Set());
  const lastReportedPctRef = useRef<Map<string, number>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [isCloudPickerOpen, setIsCloudPickerOpen] = useState(false);
  const [isGifPickerOpen, setIsGifPickerOpen] = useState(false);

  useEffect(() => {
    const clearDrag = () => {
      setIsDraggingOverChat(false);
      setDragDropZone(null);
    };
    window.addEventListener('dragend', clearDrag);
    window.addEventListener('drop', clearDrag);
    return () => {
      window.removeEventListener('dragend', clearDrag);
      window.removeEventListener('drop', clearDrag);
    };
  }, []);

  const INITIAL_LIVE_PAGE_SIZE = 20;
  const OLDER_PAGE_CHUNK_SIZE = 20;

  const [copiedCode, setCopiedCode] = useState(false);
  const [showResetServerModal, setShowResetServerModal] = useState(false);

  // Discord / Zalo / Messenger cursor-based message pagination & instant cache
  const [isInitialLoadingMessages, setIsInitialLoadingMessages] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [unreadNewCount, setUnreadNewCount] = useState(0);
  const [isScrolledUpFar, setIsScrolledUpFar] = useState(false);
  const isScrolledUpFarRef = useRef(false);

  const oldestCursorDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const hasLoadedOlderHistoryRef = useRef(false);
  const isFetchingOlderRef = useRef(false);
  const pendingScrollAnchorRef = useRef<{ prevScrollHeight: number; prevScrollTop: number } | null>(null);
  const pendingRestoreSnapRef = useRef<RoomScrollSnapshot | null>(null);
  const activeAnchorGuardRef = useRef<RoomScrollSnapshot | null>(null);
  const anchorGuardUntilRef = useRef<number>(0);
  const stickyBottomUntilRef = useRef<number>(0);
  const programmaticScrollGuardUntilRef = useRef<number>(0);
  const userScrolledUpRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const activeRoomIdRef = useRef(activeRoomId);
  activeRoomIdRef.current = activeRoomId;
  const olderMessagesRef = useRef<ChatMessage[]>(olderMessages);
  olderMessagesRef.current = olderMessages;
  const hasMoreOlderRef = useRef(hasMoreOlder);
  hasMoreOlderRef.current = hasMoreOlder;
  const isInitialLoadingMessagesRef = useRef(isInitialLoadingMessages);
  isInitialLoadingMessagesRef.current = isInitialLoadingMessages;
  const soundEnabledRef = useRef(Boolean(settings.soundEnabled));
  soundEnabledRef.current = Boolean(settings.soundEnabled);
  const roomsRef = useRef<ChatRoom[]>(rooms);
  roomsRef.current = rooms;
  const memberNamesMapRef = useRef<Record<string, string>>(memberNamesMap);
  memberNamesMapRef.current = memberNamesMap;

  const [notifPermission, setNotifPermission] = useState<DesktopNotificationPermissionState>(() =>
    getDesktopNotificationPermission()
  );
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(() =>
    isNotificationBannerDismissed()
  );

  useEffect(() => {
    const syncNotifyState = () => {
      setNotifPermission(getDesktopNotificationPermission());
      setNotifBannerDismissed(isNotificationBannerDismissed());
    };
    window.addEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncNotifyState);
    window.addEventListener('focus', syncNotifyState);
    return () => {
      window.removeEventListener(DESKTOP_NOTIFY_CHANGE_EVENT, syncNotifyState);
      window.removeEventListener('focus', syncNotifyState);
    };
  }, []);

  const [mobileTab, setMobileTab] = useState<'rooms' | 'chat'>('chat');
  const [isRoomsSidebarCollapsed, setIsRoomsSidebarCollapsed] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const feedContentRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const [hasUnreadNewMessage, setHasUnreadNewMessage] = useState(false);
  const hasUnreadNewMessageRef = useRef(false);
  const lastSeenMessageIdRef = useRef<string | null>(null);
  const latestMessageIdRef = useRef<string | null>(null);
  const initialLoadRef = useRef(true);
  const initialMessageIdsRef = useRef<Set<string>>(new Set());
  const roomMountTimeRef = useRef<number>(Date.now());
  const lastScrollSaveTimeRef = useRef<number>(0);
  const scrollSaveDebounceRef = useRef<number | null>(null);
  const showScrollBottomBtnRef = useRef(false);
  const scrollRafIdRef = useRef<number | null>(null);
  const lastLoadOlderTimeRef = useRef(0);

  const persistCurrentRoomScroll = useCallback((roomIdToSave?: string) => {
    const rid = roomIdToSave || activeRoomIdRef.current;
    const el = chatContainerRef.current;
    if (!rid || !el || el.clientHeight === 0 || el.scrollHeight === 0) return;
    if (pendingRestoreSnapRef.current || isInitialLoadingMessagesRef.current) return;

    const snap = captureContainerScrollSnapshot(el);
    if (snap.mode === 'anchored') {
      setRoomScrollMemory('desktop', rid, {
        ...snap,
        olderMessages: olderMessagesRef.current,
        hasMoreOlder: hasMoreOlderRef.current,
        olderCursorDoc: oldestCursorDocRef.current,
        hasLoadedOlder: hasLoadedOlderHistoryRef.current,
      });
    } else {
      setRoomScrollMemory('desktop', rid, {
        ...snap,
        olderMessages: [],
        hasMoreOlder: hasMoreOlderRef.current,
        olderCursorDoc: null,
        hasLoadedOlder: false,
      });
    }
  }, []);

  const selectRoom = useCallback((nextRoomId: string) => {
    if (nextRoomId && nextRoomId !== activeRoomIdRef.current) {
      persistCurrentRoomScroll(activeRoomIdRef.current);
      setActiveRoomId(nextRoomId);
    }
  }, [persistCurrentRoomScroll]);

  // Save on component unmount (e.g. switching top-level tabs Chat -> Send -> Cloud)
  useEffect(() => {
    return () => {
      if (scrollSaveDebounceRef.current !== null) {
        window.clearTimeout(scrollSaveDebounceRef.current);
        scrollSaveDebounceRef.current = null;
      }
      persistCurrentRoomScroll(activeRoomIdRef.current);
    };
  }, [persistCurrentRoomScroll]);

  // Instant cache hydration & scroll-memory restoration when switching rooms
  useEffect(() => {
    initialLoadRef.current = true;
    initialMessageIdsRef.current.clear();
    roomMountTimeRef.current = Date.now();
    lastSeenMessageIdRef.current = null;
    latestMessageIdRef.current = null;
    hasUnreadNewMessageRef.current = false;
    setHasUnreadNewMessage(false);
    setUnreadNewCount(0);
    setShowScrollBottomBtn(false);
    showScrollBottomBtnRef.current = false;
    setIsScrolledUpFar(false);
    isScrolledUpFarRef.current = false;
    isFetchingOlderRef.current = false;
    pendingScrollAnchorRef.current = null;
    setIsLoadingOlder(false);
    activeAnchorGuardRef.current = null;
    anchorGuardUntilRef.current = 0;

    const savedMem = getRoomScrollMemory('desktop', activeRoomId);
    const shouldRestoreAnchored = Boolean(
      savedMem &&
      savedMem.mode === 'anchored' &&
      (savedMem.anchorMessageId || (savedMem.olderMessages && savedMem.olderMessages.length > 0))
    );

    if (shouldRestoreAnchored && savedMem) {
      oldestCursorDocRef.current = savedMem.olderCursorDoc ?? null;
      hasLoadedOlderHistoryRef.current = Boolean(savedMem.hasLoadedOlder);
      setOlderMessages(savedMem.olderMessages || []);
      userScrolledUpRef.current = true;
      isNearBottomRef.current = false;
      stickyBottomUntilRef.current = 0;
      pendingRestoreSnapRef.current = savedMem;
      const far = (savedMem.distanceFromBottom || 0) > 360;
      isScrolledUpFarRef.current = far;
      setIsScrolledUpFar(far);
    } else {
      oldestCursorDocRef.current = null;
      hasLoadedOlderHistoryRef.current = false;
      setOlderMessages([]);
      userScrolledUpRef.current = false;
      isNearBottomRef.current = true;
      stickyBottomUntilRef.current = Date.now() + 1800;
      pendingRestoreSnapRef.current = {
        mode: 'bottom',
        anchorMessageId: null,
        anchorOffsetTop: 0,
        scrollTop: 0,
        distanceFromBottom: 0,
        updatedAt: Date.now(),
      };
    }

    const cached = getCachedRoomMessages(activeRoomId);
    if (cached && cached.messages.length > 0) {
      cached.messages.forEach((m) => initialMessageIdsRef.current.add(m.id));
      const latestCached = cached.messages[cached.messages.length - 1];
      if (latestCached) {
        lastSeenMessageIdRef.current = latestCached.id;
        latestMessageIdRef.current = latestCached.id;
      }
      setRecentMessages(cached.messages);
      setHasMoreOlder(shouldRestoreAnchored && savedMem?.hasMoreOlder !== undefined ? savedMem.hasMoreOlder : cached.hasMore);
      setIsInitialLoadingMessages(false);
    } else {
      setRecentMessages([]);
      setHasMoreOlder(shouldRestoreAnchored && savedMem?.hasMoreOlder !== undefined ? savedMem.hasMoreOlder : false);
      setIsInitialLoadingMessages(true);
    }
  }, [activeRoomId]);

  // Zero-jump scroll restoration BEFORE browser paint when prepending older messages
  useLayoutEffect(() => {
    const el = chatContainerRef.current;
    if (!el || !pendingScrollAnchorRef.current) return;
    programmaticScrollGuardUntilRef.current = Date.now() + 180;
    const heightDiff = el.scrollHeight - pendingScrollAnchorRef.current.prevScrollHeight;
    el.scrollTop = pendingScrollAnchorRef.current.prevScrollTop + heightDiff;
    lastScrollTopRef.current = el.scrollTop;
    pendingScrollAnchorRef.current = null;
  }, [olderMessages]);

  // Restore saved scroll anchor OR snap cleanly to newest messages before paint once container is visible
  useLayoutEffect(() => {
    const el = chatContainerRef.current;
    const snap = pendingRestoreSnapRef.current;
    if (!el || !snap || recentMessages.length === 0) return;
    // Wait until container is actually visible & laid out (e.g. mobileTab switched from 'rooms' to 'chat')
    if (el.clientHeight === 0 || el.scrollHeight === 0) return;

    programmaticScrollGuardUntilRef.current = Date.now() + 260;
    applyContainerScrollSnapshot(el, snap);
    lastScrollTopRef.current = el.scrollTop;

    const distanceFromBottom = Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight);
    if (snap.mode === 'anchored' && distanceFromBottom > 80) {
      activeAnchorGuardRef.current = snap;
      anchorGuardUntilRef.current = Date.now() + 1200;
      stickyBottomUntilRef.current = 0;
      userScrolledUpRef.current = true;
      isNearBottomRef.current = false;
    } else {
      activeAnchorGuardRef.current = null;
      anchorGuardUntilRef.current = 0;
      stickyBottomUntilRef.current = Date.now() + 1600;
      userScrolledUpRef.current = false;
      isNearBottomRef.current = true;
    }

    pendingRestoreSnapRef.current = null;
  }, [recentMessages, olderMessages, activeRoomId, mobileTab]);

  // Keep bottom pinned (or anchor stable) while lazy images/videos finish decoding & resizing the feed
  useEffect(() => {
    const contentEl = feedContentRef.current;
    const scrollEl = chatContainerRef.current;
    if (!contentEl || !scrollEl || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      if (scrollEl.clientHeight === 0 || scrollEl.scrollHeight === 0) return;
      if (pendingScrollAnchorRef.current || pendingRestoreSnapRef.current || isFetchingOlderRef.current) return;

      const now = Date.now();
      if (stickyBottomUntilRef.current > now && !userScrolledUpRef.current) {
        programmaticScrollGuardUntilRef.current = now + 150;
        scrollEl.scrollTop = scrollEl.scrollHeight;
        lastScrollTopRef.current = scrollEl.scrollTop;
      } else if (activeAnchorGuardRef.current && anchorGuardUntilRef.current > now) {
        programmaticScrollGuardUntilRef.current = now + 150;
        applyContainerScrollSnapshot(scrollEl, activeAnchorGuardRef.current);
        lastScrollTopRef.current = scrollEl.scrollTop;
      }
    });

    ro.observe(contentEl);
    return () => ro.disconnect();
  }, [activeRoomId, mobileTab]);

  // Optimized scroll to bottom of messages
  const scrollToBottom = (smooth = true) => {
    if (latestMessageIdRef.current) {
      lastSeenMessageIdRef.current = latestMessageIdRef.current;
    }
    hasUnreadNewMessageRef.current = false;
    setHasUnreadNewMessage(false);
    setUnreadNewCount(0);
    setShowScrollBottomBtn(false);
    showScrollBottomBtnRef.current = false;
    setIsScrolledUpFar(false);
    isScrolledUpFarRef.current = false;
    isNearBottomRef.current = true;
    userScrolledUpRef.current = false;
    activeAnchorGuardRef.current = null;
    anchorGuardUntilRef.current = 0;
    pendingRestoreSnapRef.current = null;
    stickyBottomUntilRef.current = Date.now() + 1200;
    programmaticScrollGuardUntilRef.current = Date.now() + (smooth ? 450 : 180);

    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
      });
      lastScrollTopRef.current = chatContainerRef.current.scrollHeight;
      setRoomScrollMemory('desktop', activeRoomIdRef.current, {
        mode: 'bottom',
        anchorMessageId: null,
        anchorOffsetTop: 0,
        scrollTop: chatContainerRef.current.scrollHeight,
        distanceFromBottom: 0,
        olderMessages: [],
        hasMoreOlder: hasMoreOlderRef.current,
        olderCursorDoc: null,
        hasLoadedOlder: false,
      });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
  };

  // Count-based pagination: load 20 older messages per page across all users & all attachment types (text, image, video, file)
  const handleLoadOlderMessages = async () => {
    if (isFetchingOlderRef.current || !activeRoomId || !hasMoreOlder) return;
    const cursorDoc = oldestCursorDocRef.current;
    if (!cursorDoc) return;

    const targetRoomId = activeRoomId;
    isFetchingOlderRef.current = true;
    setIsLoadingOlder(true);

    try {
      const messagesRef = collection(db, 'rooms', targetRoomId, 'messages');
      const olderQuery = query(
        messagesRef,
        orderBy('createdAt', 'desc'),
        startAfter(cursorDoc),
        limit(OLDER_PAGE_CHUNK_SIZE)
      );
      const snap = await getDocs(olderQuery);

      if (activeRoomIdRef.current !== targetRoomId) return;

      const olderBatch: ChatMessage[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data({ serverTimestamps: 'estimate' });
        const msg = { id: docSnap.id, ...data } as ChatMessage;
        olderBatch.push(msg);
        initialMessageIdsRef.current.add(docSnap.id);
      });

      if (snap.docs.length > 0) {
        oldestCursorDocRef.current = snap.docs[snap.docs.length - 1];
      }
      hasLoadedOlderHistoryRef.current = true;
      const stillHasMore = snap.docs.length >= OLDER_PAGE_CHUNK_SIZE;
      setHasMoreOlder(stillHasMore);

      if (olderBatch.length > 0) {
        const el = chatContainerRef.current;
        if (el) {
          pendingScrollAnchorRef.current = {
            prevScrollHeight: el.scrollHeight,
            prevScrollTop: el.scrollTop,
          };
        }
        setOlderMessages((prev) => {
          const map = new Map<string, ChatMessage>();
          for (const m of prev) map.set(m.id, m);
          for (const m of olderBatch) map.set(m.id, m);
          return Array.from(map.values());
        });
      }
    } catch (err) {
      console.warn('Load older messages error:', err);
    } finally {
      isFetchingOlderRef.current = false;
      if (activeRoomIdRef.current === targetRoomId) {
        setIsLoadingOlder(false);
      }
    }
  };

  const handleChatUserInteraction = (deltaY?: number) => {
    activeAnchorGuardRef.current = null;
    anchorGuardUntilRef.current = 0;
    if (typeof deltaY === 'number' && deltaY < 0) {
      userScrolledUpRef.current = true;
      stickyBottomUntilRef.current = 0;
    } else if (deltaY === undefined) {
      // Touch move can scroll either direction; let handleScrollChat confirm direction without fighting ResizeObserver
      stickyBottomUntilRef.current = 0;
    }
  };

  // Smooth pre-fetch near top + unread / scroll-to-bottom tracking + reliable scroll-memory capture
  const handleScrollChat = () => {
    notifyScrolling(chatContainerRef.current);
    if (scrollRafIdRef.current !== null) return;

    scrollRafIdRef.current = requestAnimationFrame(() => {
      scrollRafIdRef.current = null;
      const el = chatContainerRef.current;
      if (!el || el.clientHeight === 0 || el.scrollHeight === 0) return;

      const now = Date.now();
      const distanceToBottom = Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight);
      const isProgrammatic = now < programmaticScrollGuardUntilRef.current || Boolean(pendingRestoreSnapRef.current);

      if (!isProgrammatic) {
        if (el.scrollTop < lastScrollTopRef.current - 2 && distanceToBottom > 90) {
          userScrolledUpRef.current = true;
          stickyBottomUntilRef.current = 0;
          activeAnchorGuardRef.current = null;
        } else if (distanceToBottom <= 75) {
          userScrolledUpRef.current = false;
        }
      }
      lastScrollTopRef.current = el.scrollTop;

      // Pre-fetch next 20-message chunk ONLY when user genuinely scrolled up toward the top
      if (
        !isProgrammatic &&
        userScrolledUpRef.current &&
        el.scrollTop <= 120 &&
        el.scrollHeight > el.clientHeight + 220 &&
        effectiveHasMoreOlder &&
        !isFetchingOlderRef.current &&
        now - lastLoadOlderTimeRef.current > 350
      ) {
        lastLoadOlderTimeRef.current = now;
        handleLoadOlderMessages();
      }

      const nearBottom = distanceToBottom < 120;
      const farFromBottom = distanceToBottom > 360;
      isNearBottomRef.current = nearBottom;

      if (isScrolledUpFarRef.current !== farFromBottom) {
        isScrolledUpFarRef.current = farFromBottom;
        setIsScrolledUpFar(farFromBottom);
      }

      if (nearBottom) {
        if (latestMessageIdRef.current) {
          lastSeenMessageIdRef.current = latestMessageIdRef.current;
        }
        if (hasUnreadNewMessageRef.current) {
          hasUnreadNewMessageRef.current = false;
          setHasUnreadNewMessage(false);
          setUnreadNewCount(0);
        }
        if (showScrollBottomBtnRef.current) {
          showScrollBottomBtnRef.current = false;
          setShowScrollBottomBtn(false);
        }
      } else {
        const hasUnread = Boolean(
          hasUnreadNewMessageRef.current &&
          latestMessageIdRef.current &&
          latestMessageIdRef.current !== lastSeenMessageIdRef.current
        );
        if (showScrollBottomBtnRef.current !== hasUnread) {
          showScrollBottomBtnRef.current = hasUnread;
          setShowScrollBottomBtn(hasUnread);
        }
      }

      // Throttled + debounced persistence so switching rooms or tabs always restores exact position
      if (!isProgrammatic && !isInitialLoadingMessagesRef.current) {
        if (now - lastScrollSaveTimeRef.current > 140) {
          lastScrollSaveTimeRef.current = now;
          persistCurrentRoomScroll(activeRoomIdRef.current);
        }
        if (scrollSaveDebounceRef.current !== null) {
          window.clearTimeout(scrollSaveDebounceRef.current);
        }
        scrollSaveDebounceRef.current = window.setTimeout(() => {
          scrollSaveDebounceRef.current = null;
          persistCurrentRoomScroll(activeRoomIdRef.current);
        }, 160);
      }
    });
  };

  // Listen to available rooms
  useEffect(() => {
    if (!currentUser) return;

    // Ensure Official ClSend Thông báo room exists and migrate legacy metadata cleanly (once per session)
    const ensurePublicRoom = async () => {
      if (publicRoomEnsuredRef.current || isFirestoreQuotaCooldownActive()) return;
      publicRoomEnsuredRef.current = true;
      try {
        const publicRoomRef = doc(db, 'rooms', PUBLIC_ANNOUNCEMENT_ROOM_ID);
        const snap = await getDoc(publicRoomRef);
        if (!snap.exists()) {
          await setDoc(publicRoomRef, {
            id: PUBLIC_ANNOUNCEMENT_ROOM_ID,
            name: 'ClSend Thông báo',
            code: 'OFFICIAL',
            isPrivate: false,
            autoWeeklyReset: false,
            createdBy: 'system',
            createdByName: 'Hệ thống ClSend',
            ownerId: 'system',
            ownerName: 'Hệ thống ClSend',
            avatar: '',
            avatarColor: '#059669',
            createdAt: '2026-01-01T00:00:00.000Z',
            description: getAnnouncementRoomDesc('vi'),
            members: [],
          });
        } else {
          const data = snap.data() as Partial<ChatRoom>;
          const needsMigration =
            !data.name ||
            data.name.includes('Đại Sảnh') ||
            data.name.includes('Global Lounge') ||
            data.name.includes('<') ||
            data.description?.includes('Tự động dịch') ||
            data.code === 'PUBLIC' ||
            data.autoWeeklyReset === true;
          if (needsMigration) {
            await updateDoc(publicRoomRef, {
              name: 'ClSend Thông báo',
              code: 'OFFICIAL',
              avatar: '',
              avatarColor: '#059669',
              autoWeeklyReset: false,
              description: getAnnouncementRoomDesc('vi'),
            }).catch((err) => {
              markFirestoreWriteError(err);
            });
          }
        }
      } catch (err) {
        if (!markFirestoreWriteError(err)) {
          console.warn('Init public room error:', err);
        }
      }
    };
    ensurePublicRoom();

    const roomsRef = collection(db, 'rooms');
    const unsubscribe = onSnapshot(roomsRef, (snapshot) => {
      const roomList: ChatRoom[] = [];
      snapshot.forEach((docSnap) => {
        roomList.push({ id: docSnap.id, ...docSnap.data() } as ChatRoom);
      });
      // Sort so public room is first, then newest
      roomList.sort((a, b) => {
        if (a.id === 'public-relay-lounge') return -1;
        if (b.id === 'public-relay-lounge') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      setRooms(roomList);
    }, (err) => {
      console.warn('Rooms listener notice:', err);
    });

    return () => unsubscribe();
  }, [currentUser]);

  // Watch for active room deletion/dissolution by owner (Auto-redirect to lounge)
  useEffect(() => {
    if (activeRoomId && activeRoomId !== 'public-relay-lounge' && rooms.length > 0) {
      const roomStillExists = rooms.some((r) => r.id === activeRoomId);
      if (!roomStillExists) {
        setActiveRoomId('public-relay-lounge');
        setRecentMessages([]);
        setOlderMessages([]);
        setModerationWarning(
          pick(
            '📢 Phòng chat bạn đang tham gia đã được Chủ phòng giải tán. Bạn đã được chuyển về ClSend Thông báo.',
            '📢 The chat room you were in was disbanded by the room owner. You have been moved back to ClSend Announcements.',
            '📢 您所在的聊天室已被房主解散，已为您切换回 ClSend 公告。'
          )
        );
        setTimeout(() => setModerationWarning(null), 8000);
      }
    }
  }, [rooms, activeRoomId]);

  // Deterministic layered member cache: self > canonical users/{uid} > presence > stale room.members
  const selfMemberLayerRef = useRef<{ uid: string; entry: MemberMetaEntry } | null>(null);
  const roomMembersLayerRef = useRef<{ names: Record<string, string>; meta: Record<string, MemberMetaEntry> }>({ names: {}, meta: {} });
  const presenceLayerRef = useRef<{ names: Record<string, string>; meta: Record<string, MemberMetaEntry> }>({ names: {}, meta: {} });
  const usersLayerRef = useRef<{ names: Record<string, string>; meta: Record<string, MemberMetaEntry> }>({ names: {}, meta: {} });

  const rebuildMemberMaps = useCallback(() => {
    const names: Record<string, string> = {};
    const meta: Record<string, MemberMetaEntry> = {};

    const applyLayer = (layer: { names: Record<string, string>; meta: Record<string, MemberMetaEntry> }, preserveOnline = false) => {
      for (const key of Object.keys(layer.names)) {
        if (layer.names[key]) names[key] = layer.names[key];
      }
      for (const key of Object.keys(layer.meta)) {
        const prevEntry = meta[key];
        const nextEntry = layer.meta[key];
        meta[key] = preserveOnline && prevEntry
          ? {
              ...prevEntry,
              ...nextEntry,
              isOnline: prevEntry.isOnline ?? nextEntry.isOnline,
              lastSeen: prevEntry.lastSeen ?? nextEntry.lastSeen,
              lastSeenMs: prevEntry.lastSeenMs ?? nextEntry.lastSeenMs,
            }
          : { ...(prevEntry || {}), ...nextEntry };
      }
    };

    // 1. Lowest priority: room.members snapshot
    applyLayer(roomMembersLayerRef.current, false);
    // 2. Live presence (also provides isOnline / lastSeen)
    applyLayer(presenceLayerRef.current, false);
    // 3. Canonical users/{uid} collection (always wins for displayName over presence & room.members while keeping online state)
    applyLayer(usersLayerRef.current, true);
    // 4. Highest priority: active signed-in user's own profile
    const selfLayer = selfMemberLayerRef.current;
    if (selfLayer?.uid) {
      names[selfLayer.uid] = selfLayer.entry.displayName;
      const existingSelf = meta[selfLayer.uid];
      meta[selfLayer.uid] = {
        ...(existingSelf || {}),
        ...selfLayer.entry,
        isOnline: true,
      };
    }

    setMemberNamesMap((prev) => mergeNamesMapIfChanged(prev, names));
    setMemberMetaMap((prev) => mergeMetaMapIfChanged(prev, meta));
  }, []);

  // Keep self & active room members layers synced
  useEffect(() => {
    if (currentUser?.uid) {
      const myName = (userProfile?.displayName || currentUser.displayName || settings.deviceName || pick('Bạn', 'You', '你')).trim();
      const myIsDev = isDevUser(currentUser.email);
      selfMemberLayerRef.current = {
        uid: currentUser.uid,
        entry: {
          displayName: myName,
          avatarUrl: userProfile?.customAvatarUrl || settings.customAvatarUrl || currentUser.photoURL || undefined,
          avatarColor: userProfile?.avatarColor || settings.avatarColor || '#10b981',
          isDev: myIsDev,
          isWebAdmin: !myIsDev && Boolean(userProfile?.isWebAdmin),
          equippedBadgeId: settings.equippedBadgeId ?? userProfile?.equippedBadgeId ?? null,
        },
      };
    } else {
      selfMemberLayerRef.current = null;
    }

    const rNames: Record<string, string> = {};
    const rMeta: Record<string, MemberMetaEntry> = {};
    const currentRoom = rooms.find((r) => r.id === activeRoomId);
    if (currentRoom?.members) {
      currentRoom.members.forEach((m) => {
        if (m.uid && m.displayName) {
          rNames[m.uid] = m.displayName;
          rMeta[m.uid] = {
            displayName: m.displayName,
            avatarUrl: (m as any).customAvatarUrl || undefined,
            avatarColor: m.avatarColor || '#10b981',
            isDev: Boolean(m.isDev),
            isWebAdmin: !m.isDev && Boolean(m.isWebAdmin),
          };
        }
      });
    }
    roomMembersLayerRef.current = { names: rNames, meta: rMeta };
    rebuildMemberMaps();
  }, [currentUser?.uid, currentUser?.displayName, currentUser?.email, currentUser?.photoURL, userProfile?.displayName, userProfile?.customAvatarUrl, userProfile?.avatarColor, userProfile?.isWebAdmin, userProfile?.equippedBadgeId, settings.deviceName, settings.customAvatarUrl, settings.avatarColor, settings.equippedBadgeId, rooms, activeRoomId, rebuildMemberMaps]);

  // Listen to presence and canonical users collections
  useEffect(() => {
    let usersDirLayer: DirectPeerInput[] = [];
    let presenceDirLayer: DirectPeerInput[] = [];

    const syncCombinedDirectory = () => {
      const seen = new Set<string>();
      const merged: DirectPeerInput[] = [];
      for (const entry of usersDirLayer) {
        if (entry.uid && !seen.has(entry.uid)) {
          seen.add(entry.uid);
          merged.push(entry);
        }
      }
      for (const entry of presenceDirLayer) {
        if (entry.uid && !seen.has(entry.uid)) {
          seen.add(entry.uid);
          merged.push(entry);
        }
      }
      setKnownUsersDirectory(merged);
    };

    const resolveFallbackName = (data: any, fallbackUid: string) => {
      const emailPrefix = (data.linkedEmail || data.email || '').split('@')[0];
      const phoneFallback = data.phone || data.linkedPhone || '';
      return (
        data.displayName ||
        data.deviceName ||
        data.username ||
        emailPrefix ||
        phoneFallback ||
        (fallbackUid ? `Người dùng ${fallbackUid.slice(0, 4)}` : '')
      ).trim();
    };

    const presenceRef = collection(db, 'presence');
    const unsubscribePresence = onSnapshot(presenceRef, (snapshot) => {
      const names: Record<string, string> = {};
      const meta: Record<string, MemberMetaEntry> = {};
      const presDir: DirectPeerInput[] = [];
      const now = Date.now();
      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const userUid = data.uid || docSnap.id;
        const displayName = resolveFallbackName(data, userUid);
        const avatarUrl = data.customAvatarUrl || data.photoURL || undefined;
        const avatarColor = data.avatarColor || '#10b981';
        const isDev = Boolean(data.isDev || isDevUser(data.email));
        const isWebAdmin = !isDev && Boolean(data.isWebAdmin);

        const peerTime = getPresenceTimestampMs(data);
        const isOnline = peerTime > 0 && Math.abs(now - peerTime) <= PRESENCE_TTL_MS && data.status !== 'offline';

        if (displayName) {
          const item: MemberMetaEntry = {
            displayName,
            avatarUrl,
            avatarColor,
            isDev,
            isWebAdmin,
            isOnline,
            lastSeen: data.lastSeen,
            lastSeenMs: peerTime || undefined,
            ...(data.equippedBadgeId !== undefined ? { equippedBadgeId: data.equippedBadgeId } : {}),
          };
          if (data.uid) {
            names[data.uid] = displayName;
            meta[data.uid] = item;
            presDir.push({
              uid: data.uid,
              displayName,
              username: data.username || '',
              email: data.email || '',
              avatarUrl,
              avatarColor,
              deviceName: data.deviceName || '',
              isDev,
              isWebAdmin,
            });
          }
          if (data.deviceName) {
            names[data.deviceName] = displayName;
            meta[data.deviceName] = item;
          }
          meta[docSnap.id] = item;
        }
      });
      presenceDirLayer = presDir;
      presenceLayerRef.current = { names, meta };
      syncCombinedDirectory();
      rebuildMemberMaps();
    }, (err) => {
      console.warn('Presence listener notice:', err);
    });

    const usersRef = collection(db, 'users');
    const unsubscribeUsers = onSnapshot(usersRef, (snapshot) => {
      const names: Record<string, string> = {};
      const meta: Record<string, MemberMetaEntry> = {};
      const usersDir: DirectPeerInput[] = [];
      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const userUid = data.uid || docSnap.id;
        const displayName = resolveFallbackName(data, userUid);
        const avatarUrl = data.customAvatarUrl || data.photoURL || undefined;
        const avatarColor = data.avatarColor || '#10b981';
        const isDev = Boolean(data.isDev || isDevUser(data.email));
        const isWebAdmin = !isDev && Boolean(data.isWebAdmin);
        const bannerUrl = data.bannerUrl || undefined;
        const customBio = (data.customBio || data.bio || '').replace(/^\$+\s*/, '').replace(/\$/g, '').trim();
        const customBadgeText = data.customBadgeText || undefined;
        const equippedBadgeId = data.equippedBadgeId !== undefined ? data.equippedBadgeId : undefined;
        const email = data.email || '';
        const deviceName = data.deviceName || '';
        const deviceType = data.deviceType || '';
        const createdAt = data.createdAt || '';

        if (displayName) {
          const item: MemberMetaEntry = { 
            displayName, 
            avatarUrl, 
            avatarColor, 
            isDev,
            isWebAdmin,
            bannerUrl,
            customBio,
            customBadgeText,
            equippedBadgeId,
            email,
            deviceName,
            deviceType,
            createdAt
          };
          names[docSnap.id] = displayName;
          meta[docSnap.id] = item;
          if (data.uid) {
            names[data.uid] = displayName;
            meta[data.uid] = item;
          }
          if (userUid) {
            usersDir.push({
              uid: userUid,
              displayName,
              username: data.username || '',
              email,
              avatarUrl,
              avatarColor,
              deviceName,
              isDev,
              isWebAdmin,
            });
          }
        }
      });
      usersDirLayer = usersDir;
      usersLayerRef.current = { names, meta };
      syncCombinedDirectory();
      rebuildMemberMaps();
    }, (err) => {
      console.warn('Users listener notice:', err);
    });

    return () => {
      unsubscribePresence();
      unsubscribeUsers();
    };
  }, [rebuildMemberMaps]);

  // Subscribe to current user's friendships
  useEffect(() => {
    const unsub = subscribeUserFriendships(db, currentUser?.uid, setFriendshipState);
    return () => unsub();
  }, [currentUser?.uid]);

  // Single stable live listener for latest 20 messages across all users & all media types
  useEffect(() => {
    if (!currentUser || !activeRoomId) return;

    const targetRoomId = activeRoomId;
    const messagesRef = collection(db, 'rooms', targetRoomId, 'messages');
    const q = query(
      messagesRef,
      orderBy('createdAt', 'desc'),
      limit(INITIAL_LIVE_PAGE_SIZE)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (activeRoomIdRef.current !== targetRoomId) return;

        const msgs: ChatMessage[] = [];
        const confirmedTempIds = new Set<string>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data({ serverTimestamps: 'estimate' });
          const msg = { id: docSnap.id, ...data } as ChatMessage;
          msgs.push(msg);
          if (msg.clientTempId) {
            confirmedTempIds.add(msg.clientTempId);
          }
        });

        let addedExternalCount = 0;
        let latestExternalMsg: ChatMessage | null = null;
        if (initialLoadRef.current) {
          snapshot.forEach((docSnap) => {
            initialMessageIdsRef.current.add(docSnap.id);
          });
        } else {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const data = change.doc.data();
              const msgTime = getMessageTime(data as any);
              if (!initialMessageIdsRef.current.has(change.doc.id)) {
                initialMessageIdsRef.current.add(change.doc.id);
                if (
                  data.senderId !== currentUser.uid &&
                  msgTime > roomMountTimeRef.current - 500
                ) {
                  addedExternalCount += 1;
                  latestExternalMsg = { id: change.doc.id, ...data } as ChatMessage;
                }
              }
            }
          });
        }

        // Only update cursor & hasMoreOlder from the live window before user has paged deeper
        if (!hasLoadedOlderHistoryRef.current) {
          oldestCursorDocRef.current =
            snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
          setHasMoreOlder(snapshot.docs.length >= INITIAL_LIVE_PAGE_SIZE);
        }

        // Sort ascending oldest -> newest
        msgs.sort((a, b) => {
          const timeA = getMessageTime(a);
          const timeB = getMessageTime(b);
          if (timeA !== timeB) return timeA - timeB;
          const strA = a.createdAt || '';
          const strB = b.createdAt || '';
          if (strA !== strB) return strA.localeCompare(strB);
          return a.id.localeCompare(b.id);
        });

        const liveIds = new Set(msgs.map((m) => m.id));
        // Merge with optimistic messages and preserve any confirmed messages that scrolled past the 20-doc live window when paging older history
        setRecentMessages((prev) => {
          if (hasLoadedOlderHistoryRef.current) {
            const rolledOff = prev.filter(
              (m) => !m.id.startsWith('temp-') && !liveIds.has(m.id) && !m.deletedBySender && !m.isDeletedBySender
            );
            if (rolledOff.length > 0) {
              setOlderMessages((oldPrev) => {
                const map = new Map<string, ChatMessage>();
                for (const m of oldPrev) map.set(m.id, m);
                for (const m of rolledOff) map.set(m.id, m);
                return Array.from(map.values());
              });
            }
          }
          const pendingOptimistic = prev.filter(
            (m) => m.id.startsWith('temp-') && !confirmedTempIds.has(m.id)
          );
          if (pendingOptimistic.length === 0) return msgs;
          const combined = [...msgs, ...pendingOptimistic];
          combined.sort((a, b) => getMessageTime(a) - getMessageTime(b));
          return combined;
        });

        setCachedRoomMessages(
          targetRoomId,
          msgs,
          snapshot.docs.length >= INITIAL_LIVE_PAGE_SIZE
        );

        if (addedExternalCount > 0 && !mutedRoomIdsRef.current.includes(targetRoomId)) {
          const targetRoomForNotify = roomsRef.current.find((r) => r.id === targetRoomId);
          const isUnacceptedDirect = Boolean(
            targetRoomForNotify?.isDirect &&
              (() => {
                const peerUid = getDirectRoomPeerUid(targetRoomForNotify, currentUser?.uid);
                return !peerUid || !acceptedFriendUidsRef.current.has(peerUid);
              })()
          );

          if (!isUnacceptedDirect) {
            if (soundEnabledRef.current) {
              playChatReceiveSound();
            }
            if (
              typeof document !== 'undefined' &&
              (document.hidden || !document.hasFocus()) &&
              isChatMessageNotificationEnabled()
            ) {
              triggerIncomingChatMessageNotification(addedExternalCount);
              if (latestExternalMsg) {
                const extMsg = latestExternalMsg as ChatMessage;
                const targetRoom = targetRoomForNotify;
                const isProtectedRoom = Boolean(targetRoom?.blockExternalShare);
              const senderLabel =
                (extMsg.senderId && memberNamesMapRef.current[extMsg.senderId]) ||
                extMsg.senderName ||
                pick('Người dùng', 'User', '用户');
              const roomTitle =
                targetRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                  ? getAnnouncementRoomTitle(currentLang)
                  : targetRoom?.isDirect
                  ? undefined
                  : targetRoom?.name;
              let previewBody = '';
              if (isProtectedRoom) {
                previewBody = pick('Đã gửi một tin nhắn mới', 'Sent a new message', '发送了一条新消息');
              } else if (extMsg.text) {
                previewBody = unwrapSecureBase64Message(extMsg.text);
              } else if (extMsg.attachments && extMsg.attachments.length > 0) {
                previewBody = pick('Đã gửi {count} tệp đính kèm', 'Sent {count} attachment(s)', '发送了 {count} 个附件').replace('{count}', String(extMsg.attachments.length));
              }
              sendDesktopMessageNotification({
                senderName: senderLabel,
                text: previewBody,
                roomName: roomTitle,
                roomId: targetRoomId,
                messageId: extMsg.id,
                isDirect: Boolean(targetRoom?.isDirect),
              });
              }
            }
          }
        }

        const latestMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
        if (latestMsg) {
          latestMessageIdRef.current = latestMsg.id;
        }

        const isFirst = initialLoadRef.current;
        initialLoadRef.current = false;
        setIsInitialLoadingMessages(false);

        if (isFirst) {
          if (latestMsg) {
            lastSeenMessageIdRef.current = latestMsg.id;
          }
          hasUnreadNewMessageRef.current = false;
          setHasUnreadNewMessage(false);
          setUnreadNewCount(0);
          setShowScrollBottomBtn(false);
          showScrollBottomBtnRef.current = false;

          const savedMem = getRoomScrollMemory('desktop', targetRoomId);
          const isAnchoredRestore = Boolean(
            savedMem?.mode === 'anchored' &&
            (savedMem.anchorMessageId || (savedMem.olderMessages && savedMem.olderMessages.length > 0))
          );
          if (!isAnchoredRestore && !userScrolledUpRef.current && isNearBottomRef.current) {
            stickyBottomUntilRef.current = Date.now() + 1600;
            pendingRestoreSnapRef.current = {
              mode: 'bottom',
              anchorMessageId: null,
              anchorOffsetTop: 0,
              scrollTop: 0,
              distanceFromBottom: 0,
              updatedAt: Date.now(),
            };
          }
        } else if (!latestMsg) {
          setShowScrollBottomBtn(false);
          showScrollBottomBtnRef.current = false;
        } else if (latestMsg.senderId === currentUser.uid || isNearBottomRef.current) {
          lastSeenMessageIdRef.current = latestMsg.id;
          hasUnreadNewMessageRef.current = false;
          setHasUnreadNewMessage(false);
          setUnreadNewCount(0);
          setShowScrollBottomBtn(false);
          showScrollBottomBtnRef.current = false;
          requestAnimationFrame(() => {
            scrollToBottom(true);
          });
        } else if (latestMsg.id !== lastSeenMessageIdRef.current) {
          hasUnreadNewMessageRef.current = true;
          setHasUnreadNewMessage(true);
          if (addedExternalCount > 0) {
            setUnreadNewCount((prev) => prev + addedExternalCount);
          }
          showScrollBottomBtnRef.current = true;
          setShowScrollBottomBtn(true);
        }
      },
      (err) => {
        console.warn('Room messages listener notice:', err);
        setIsInitialLoadingMessages(false);
      }
    );

    return () => unsubscribe();
  }, [currentUser, activeRoomId]);

  // Auto-detect and register user as a member when entering any room
  useEffect(() => {
    if (!currentUser || !activeRoomId || rooms.length === 0) return;
    const currentRoom = rooms.find(r => r.id === activeRoomId);
    if (!currentRoom || currentRoom.isDirect) return;

    const existingMembers = currentRoom.members || [];
    const isAlreadyMember = existingMembers.some(m => m.uid === currentUser.uid);

    if (!isAlreadyMember && !isFirestoreQuotaCooldownActive()) {
      const joinKey = `${currentUser.uid}:${activeRoomId}`;
      if (attemptedRoomJoinRef.current.has(joinKey)) return;
      attemptedRoomJoinRef.current.add(joinKey);

      const isRoomOwner = currentRoom.ownerId === currentUser.uid || currentRoom.createdBy === currentUser.uid;
      const isDev = isDevUser(currentUser.email);
      const newMember: RoomMember = {
        uid: currentUser.uid,
        displayName: userProfile?.displayName || currentUser.displayName || pick('Thành viên', 'Member', '成员'),
        deviceName: settings.deviceName,
        avatarColor: settings.avatarColor || '#10b981',
        role: isRoomOwner ? 'owner' : 'member',
        joinedAt: new Date().toISOString(),
        email: currentUser.email || '',
        isDev: isDev
      };

      const updatedMembers = [...existingMembers, newMember];
      updateDoc(doc(db, 'rooms', activeRoomId), {
        members: updatedMembers,
        membersCount: updatedMembers.length
      }).catch(err => {
        if (!markFirestoreWriteError(err)) {
          console.warn('Auto register member error:', err);
        }
      });
    }
  }, [currentUser, activeRoomId, rooms]);

  // Atomically sync upload progress & completion across BOTH composer preview strip AND optimistic sent bubbles
  const updateClientAttachmentState = useCallback(
    (clientId: string, updater: (prevAtt: ChatAttachment) => ChatAttachment | null) => {
      setAttachments((prev) => {
        let changed = false;
        const next: ChatAttachment[] = [];
        for (const att of prev) {
          if (att.clientId === clientId) {
            changed = true;
            const res = updater(att);
            if (res) next.push(res);
          } else {
            next.push(att);
          }
        }
        return changed ? next : prev;
      });

      setRecentMessages((prev) => {
        let changed = false;
        const nextMsgs: ChatMessage[] = [];
        for (const msg of prev) {
          if (!msg.id.startsWith('temp-') || !msg.attachments || !msg.attachments.some((a) => a.clientId === clientId)) {
            nextMsgs.push(msg);
            continue;
          }
          changed = true;
          const nextAtts: ChatAttachment[] = [];
          for (const att of msg.attachments) {
            if (att.clientId === clientId) {
              const res = updater(att);
              if (res) nextAtts.push(res);
            } else {
              nextAtts.push(att);
            }
          }
          if (nextAtts.length === 0 && !unwrapSecureBase64Message(msg.text || '').trim()) {
            continue;
          }
          nextMsgs.push({
            ...msg,
            attachments: nextAtts,
            isUploading: nextAtts.some((a) => Boolean(a.isUploading)),
          });
        }
        return changed ? nextMsgs : prev;
      });
    },
    []
  );

  const reportClientAttachmentProgress = useCallback(
    (clientId: string, pct: number, extraPatch?: Partial<ChatAttachment>) => {
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      const prevPct = lastReportedPctRef.current.get(clientId);
      if (prevPct === clamped && !extraPatch) return;
      lastReportedPctRef.current.set(clientId, clamped);
      updateClientAttachmentState(clientId, (att) => ({
        ...att,
        ...(extraPatch || {}),
        uploadProgress: clamped,
      }));
    },
    [updateClientAttachmentState]
  );

  // Compress a single image file (keeping animated GIFs untouched) and upload original for GIF/heavy files
  const compressImage = async (
    file: File,
    onProgress?: (pct: number, thumbPreview?: string) => void
  ): Promise<ChatAttachment | null> => {
    const isGif = isGifFile(file.name, file.type);
    onProgress?.(6);
    const thumb = await generateImageThumbnail(file, 800, 0.75);
    if (thumb) {
      onProgress?.(16, isGif ? undefined : thumb);
    }

    const isPublicRoom = activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true);
    let imageVerified = !isPublicRoom;

    if (isPublicRoom && thumb) {
      setUploadProgressText(
        pick('🛡️ AI đang kiểm tra an toàn ảnh "{name}"...', '🛡️ AI is checking safety of image "{name}"...', '🛡️ AI 正在检查图片“{name}”的安全性...')
          .replace('{name}', file.name)
      );
      const imgMod = await moderateUploadedImage(thumb, file.name);
      if (!imgMod.safe) {
        playShieldAlertSound();
        setModerationWarning(
          imgMod.reason ||
          pick('🚫 Cảnh báo: Ảnh "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Image "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：图片“{name}”包含 18+/色情内容，已被立即删除！')
            .replace('{name}', file.name)
        );
        setTimeout(() => setModerationWarning(null), 9000);
        return null;
      }
      imageVerified = true;
    }

    let fileUrl: string | undefined = undefined;
    let serverThumb: string | undefined = undefined;
    const isHeic = file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif') || file.type === 'image/heic' || file.type === 'image/heif';

    if (file.size > 200 * 1024 || isHeic || isGif || !thumb) {
      try {
        const uploaded = await uploadFileToServer(file, (pct) => {
          onProgress?.(Math.min(98, Math.max(18, pct)));
          setUploadProgressText(
            (isGif
              ? pick('Đang xử lý GIF "{name}" ({pct}%)...', 'Processing GIF "{name}" ({pct}%)...', '正在处理 GIF“{name}”({pct}%)...')
              : pick('Đang xử lý ảnh "{name}" ({pct}%)...', 'Processing image "{name}" ({pct}%)...', '正在处理图片“{name}”({pct}%)...'))
              .replace('{name}', file.name)
              .replace('{pct}', String(pct))
          );
        });
        fileUrl = isGif ? (uploaded.viewUrl || uploaded.url) : uploaded.url;
        if (uploaded.thumbnail && !isGif) {
          serverThumb = uploaded.thumbnail;
        }
      } catch (err: any) {
        if (err?.isPolicyError) throw err;
        console.warn('Could not upload original image to server, fallback to thumbnail:', err);
      }
    }

    let finalData = isGif ? '' : (serverThumb || thumb || '');
    if (isGif && !fileUrl && file.size <= 600 * 1024) {
      finalData = await fileToBase64(file).catch(() => '');
    }
    if (!finalData && !fileUrl) {
      finalData = isGif ? (thumb || '') : await compressImageForDirectTransfer(file, 1080, 0.8);
    }

    if (isPublicRoom && !imageVerified) {
      setUploadProgressText(
        pick('🛡️ AI đang kiểm tra an toàn ảnh "{name}"...', '🛡️ AI is checking safety of image "{name}"...', '🛡️ AI 正在检查图片“{name}”的安全性...')
          .replace('{name}', file.name)
      );
      const imgMod = await moderateUploadedImage(thumb || finalData || fileUrl || '', file.name);
      if (!imgMod.safe) {
        deleteServerUploadedFile(fileUrl);
        playShieldAlertSound();
        setModerationWarning(
          imgMod.reason ||
          pick('🚫 Cảnh báo: Ảnh "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Image "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：图片“{name}”包含 18+/色情内容，已被立即删除！')
            .replace('{name}', file.name)
        );
        setTimeout(() => setModerationWarning(null), 9000);
        return null;
      }
      imageVerified = true;
    }

    onProgress?.(100);
    return {
      name: file.name,
      size: file.size,
      type: isHeic ? 'image/heic' : (file.type || (isGif ? 'image/gif' : 'image/jpeg')),
      data: finalData,
      url: fileUrl,
      aiVerifiedSafe: imageVerified
    };
  };

  // Convert and upload heavy non-image file with security extension checks + AI video moderation in public rooms
  const processGeneralFile = async (
    file: File,
    onProgress?: (pct: number) => void
  ): Promise<ChatAttachment | null> => {
    const securityCheck = inspectFileSecurity(file);
    if (!securityCheck.isSafe) {
      playShieldAlertSound();
      setModerationWarning(
        `🚫 ${securityCheck.error || pick('Tệp "{name}" không an toàn và đã bị chặn.', 'File "{name}" is unsafe and has been blocked.', '文件“{name}”不安全，已被拦截。').replace('{name}', file.name)}`
      );
      setTimeout(() => setModerationWarning(null), 7000);
      return null;
    }

    if (file.size > MAX_FILE_SIZE) {
      setModerationWarning(
        pick('⚠️ Tệp "{name}" ({size}) vượt quá giới hạn tối đa {limit}.', '⚠️ File "{name}" ({size}) exceeds the maximum limit of {limit}.', '⚠️ 文件“{name}”({size}) 超出最大限制 {limit}。')
          .replace('{name}', file.name)
          .replace('{size}', formatFileSize(file.size))
          .replace('{limit}', MAX_FILE_SIZE_LABEL)
      );
      setTimeout(() => setModerationWarning(null), 5000);
      return null;
    }

    const isPublicRoom = activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true);
    const fileIsVideo = isVideoFile(file);
    let videoVerified = !isPublicRoom || !fileIsVideo;

    try {
      onProgress?.(4);
      setUploadProgressText(
        pick('Đang tải tệp "{name}"...', 'Uploading file "{name}"...', '正在上传文件“{name}”...')
          .replace('{name}', file.name)
      );

      const uploadPromise = uploadFileToServer(file, (pct) => {
        onProgress?.(Math.min(98, Math.max(4, pct)));
        setUploadProgressText(
          pick('Đang tải tệp "{name}" ({pct}%)...', 'Uploading file "{name}" ({pct}%)...', '正在上传文件“{name}”({pct}%)...')
            .replace('{name}', file.name)
            .replace('{pct}', String(pct))
        );
      });

      const clientModPromise = (isPublicRoom && fileIsVideo)
        ? (async (): Promise<{ blocked: boolean; reason?: string; verified: boolean }> => {
            try {
              const frames = await extractVideoModerationFrames(file, 4);
              if (frames.length > 0) {
                const vidMod = await moderateUploadedVideo(frames, file.name);
                if (!vidMod.safe) {
                  return { blocked: true, reason: vidMod.reason, verified: false };
                }
                return { blocked: false, verified: true };
              }
            } catch {}
            return { blocked: false, verified: false };
          })()
        : Promise.resolve<{ blocked: boolean; reason?: string; verified: boolean }>({ blocked: false, verified: true });

      const [uploaded, modResult] = await Promise.all([uploadPromise, clientModPromise]);
      const uploadedUrl = uploaded.viewUrl || uploaded.url;

      if (modResult.blocked) {
        deleteServerUploadedFile(uploadedUrl);
        playShieldAlertSound();
        setModerationWarning(
          modResult.reason ||
          pick('🚫 Cảnh báo: Video "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Video "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：视频“{name}”包含 18+/色情内容，已被立即删除！')
            .replace('{name}', file.name)
        );
        setTimeout(() => setModerationWarning(null), 9000);
        return null;
      }
      videoVerified = modResult.verified;

      if (isPublicRoom && fileIsVideo && !videoVerified) {
        setUploadProgressText(
          pick('🛡️ AI đang phân tích nội dung video "{name}"...', '🛡️ AI is analyzing video "{name}"...', '🛡️ AI 正在分析视频“{name}”的内容...')
            .replace('{name}', file.name)
        );
        const vidMod = await moderateUploadedVideo([], file.name, uploadedUrl);
        if (!vidMod.safe) {
          deleteServerUploadedFile(uploadedUrl);
          playShieldAlertSound();
          setModerationWarning(
            vidMod.reason ||
            pick('🚫 Cảnh báo: Video "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Video "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：视频“{name}”包含 18+/色情内容，已被立即删除！')
              .replace('{name}', file.name)
          );
          setTimeout(() => setModerationWarning(null), 9000);
          return null;
        }
        videoVerified = true;
      }

      onProgress?.(100);
      return {
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        data: '',
        url: uploadedUrl,
        aiVerifiedSafe: videoVerified
      };
    } catch (err: any) {
      setModerationWarning(err?.message || pick('Lỗi khi tải tệp lên máy chủ.', 'Failed to upload file to server.', '上传文件到服务器失败。'));
      setTimeout(() => setModerationWarning(null), 5000);
      return null;
    }
  };

  // Start non-blocking upload for a file list, returning instant placeholders + live progress sync
  const startBackgroundUploads = (fileList: FileList | File[]): ChatAttachment[] => {
    const files = Array.from(fileList).slice(0, 10);
    if (files.length === 0) return [];

    const initialAttachments: ChatAttachment[] = [];

    for (const rawFile of files) {
      const sec = inspectFileSecurity(rawFile);
      if (!sec.isSafe) {
        playShieldAlertSound();
        setModerationWarning(
          `🚫 ${sec.error || pick('Tệp "{name}" không an toàn và đã bị chặn.', 'File "{name}" is unsafe and has been blocked.', '文件“{name}”不安全，已被拦截。').replace('{name}', rawFile.name)}`
        );
        setTimeout(() => setModerationWarning(null), 7000);
        continue;
      }
      if (rawFile.size > MAX_FILE_SIZE) {
        setModerationWarning(
          pick('⚠️ Tệp "{name}" ({size}) vượt quá giới hạn tối đa {limit}.', '⚠️ File "{name}" ({size}) exceeds the maximum limit of {limit}.', '⚠️ 文件“{name}”({size}) 超出最大限制 {limit}。')
            .replace('{name}', rawFile.name)
            .replace('{size}', formatFileSize(rawFile.size))
            .replace('{limit}', MAX_FILE_SIZE_LABEL)
        );
        setTimeout(() => setModerationWarning(null), 5000);
        continue;
      }

      const clientId = 'att-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      const isImg = isImageFile(rawFile);
      const previewBlobUrl = isImg ? URL.createObjectURL(rawFile) : '';

      const placeholder: ChatAttachment = {
        clientId,
        name: rawFile.name,
        size: rawFile.size,
        type: rawFile.type || 'application/octet-stream',
        data: previewBlobUrl,
        isUploading: true,
        uploadProgress: 2,
      };
      initialAttachments.push(placeholder);
      lastReportedPctRef.current.set(clientId, 2);

      const workerPromise = (async (): Promise<ChatAttachment | null> => {
        try {
          const readableFile = await ensureReadableFileSnapshot(rawFile);
          let resolved: ChatAttachment | null = null;
          if (isImageFile(readableFile)) {
            resolved = await compressImage(readableFile, (pct, thumbPreview) => {
              reportClientAttachmentProgress(
                clientId,
                pct,
                thumbPreview ? { data: thumbPreview } : undefined
              );
            });
          } else {
            resolved = await processGeneralFile(readableFile, (pct) => {
              reportClientAttachmentProgress(clientId, pct);
            });
          }

          if (cancelledUploadClientIdsRef.current.has(clientId)) {
            if (resolved?.url) deleteServerUploadedFile(resolved.url);
            updateClientAttachmentState(clientId, () => null);
            return null;
          }

          if (!resolved) {
            updateClientAttachmentState(clientId, () => null);
            return null;
          }

          const finalAtt: ChatAttachment = {
            ...resolved,
            clientId,
            isUploading: false,
            uploadProgress: 100,
          };
          updateClientAttachmentState(clientId, () => finalAtt);
          return finalAtt;
        } catch (err: any) {
          console.error('Background upload error:', err);
          if (err?.isPolicyError && err?.message) {
            setModerationWarning(err.message);
            setTimeout(() => setModerationWarning(null), 7000);
          }
          updateClientAttachmentState(clientId, () => null);
          return null;
        } finally {
          if (previewBlobUrl) {
            setTimeout(() => URL.revokeObjectURL(previewBlobUrl), 2500);
          }
          pendingUploadPromisesRef.current.delete(clientId);
          lastReportedPctRef.current.delete(clientId);
          if (pendingUploadPromisesRef.current.size === 0) {
            setUploadProgressText(null);
          }
        }
      })();

      pendingUploadPromisesRef.current.set(clientId, workerPromise);
    }

    return initialAttachments;
  };

  // Attach picked/pasted/composer-dropped files into the composer bar immediately with live progress bars
  const processAndAttachFiles = async (fileList: FileList | File[]) => {
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) {
      setModerationWarning(
        pick('🔒 Chỉ Nhà phát triển (DEV) mới có quyền đăng cập nhật trong kênh ClSend Thông báo.', '🔒 Only Developers (DEV) can post in ClSend Announcements.', '🔒 仅开发者 (DEV) 可在 ClSend 公告 频道发布内容。')
      );
      setTimeout(() => setModerationWarning(null), 4000);
      return;
    }

    const placeholders = startBackgroundUploads(fileList);
    if (placeholders.length === 0) return;

    setAttachments((prev) => {
      const combined = [...prev];
      for (const item of placeholders) {
        if (!combined.some((c) => c.name === item.name && c.size === item.size)) {
          combined.push(item);
        } else if (item.clientId) {
          cancelledUploadClientIdsRef.current.add(item.clientId);
        }
      }
      return combined.slice(0, 10);
    });

    setTimeout(() => {
      richInputRef.current?.focus();
    }, 50);
  };

  const handleRemoveAttachment = (indexToRemove: number) => {
    playDeleteSound();
    setAttachments((prev) => {
      const target = prev[indexToRemove];
      if (target?.clientId) {
        cancelledUploadClientIdsRef.current.add(target.clientId);
      }
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  };

  // Handle files selected from Cloud Drive (direct attach with AI safety check in public rooms)
  const handleCloudFilesSelected = async (chosen: CloudDriveFile[]) => {
    if (!chosen.length) return;
    setIsCloudPickerOpen(false);
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) {
      setModerationWarning(
        pick('🔒 Chỉ Nhà phát triển (DEV) mới có quyền đăng cập nhật trong kênh ClSend Thông báo.', '🔒 Only Developers (DEV) can post in ClSend Announcements.', '🔒 仅开发者 (DEV) 可在 ClSend 公告 频道发布内容。')
      );
      setTimeout(() => setModerationWarning(null), 4000);
      return;
    }

    const isPublicRoom = activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true);
    const blockedNames: string[] = [];
    const safeChosen: ChatAttachment[] = [];

    if (isPublicRoom) {
      setIsCompressing(true);
      setUploadProgressText(pick('🛡️ AI đang kiểm tra an toàn ảnh từ Kho Cloud...', '🛡️ AI is verifying safety of media from Cloud Drive...', '🛡️ AI 正在检查来自云盘的媒体安全性...'));
    }

    try {
      for (const cf of chosen) {
        const rawAtt: ChatAttachment = {
          name: cf.name,
          size: cf.size,
          type: cf.type || 'application/octet-stream',
          data: cf.thumbnail || '',
          url: cf.viewUrl || cf.url,
          aiVerifiedSafe: !isPublicRoom
        };

        if (isPublicRoom && isImageFile(rawAtt)) {
          const checkSrc = cf.thumbnail || cf.viewUrl || cf.url || '';
          const imgMod = await moderateUploadedImage(checkSrc, cf.name);
          if (!imgMod.safe) {
            blockedNames.push(cf.name);
            continue;
          }
          rawAtt.aiVerifiedSafe = true;
        } else if (isPublicRoom && isVideoFile(rawAtt)) {
          const vidMod = await moderateUploadedVideo([], cf.name, cf.viewUrl || cf.url || '');
          if (!vidMod.safe) {
            blockedNames.push(cf.name);
            continue;
          }
          rawAtt.aiVerifiedSafe = true;
        }
        safeChosen.push(rawAtt);
      }

      if (blockedNames.length > 0) {
        playShieldAlertSound();
        setModerationWarning(
          pick('🚫 Cảnh báo: AI đã phát hiện và xóa ngay {count} ảnh/video 18+/khiêu dâm ("{names}") do vi phạm tiêu chuẩn Đại Sảnh Toàn Cầu!', '🚫 Warning: AI detected and immediately removed {count} 18+/explicit media item(s) ("{names}") violating Global Lounge rules!', '🚫 警告：AI 检测到并立即移除了 {count} 个违反全球大厅规范的 18+/色情媒体文件（“{names}”）！')
            .replace('{count}', String(blockedNames.length))
            .replace('{names}', blockedNames.join(', '))
        );
        setTimeout(() => setModerationWarning(null), 9000);
      }

      if (safeChosen.length > 0) {
        setAttachments((prev) => {
          const combined = [...prev];
          for (const item of safeChosen) {
            if (!combined.some(c => c.name === item.name && c.size === item.size)) {
              combined.push(item);
            }
          }
          return combined.slice(0, 10);
        });
      }
    } finally {
      setIsCompressing(false);
      setUploadProgressText(null);
      setTimeout(() => {
        richInputRef.current?.focus();
      }, 50);
    }
  };

  // Handle drag & drop over chat (triggers dual large drop zones)
  const handleChatDragOver = (e: React.DragEvent) => {
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) return;
    if (e.dataTransfer?.types && !Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingOverChat) {
      setIsDraggingOverChat(true);
    }
  };

  const handleChatDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDraggingOverChat(false);
    setDragDropZone(null);
  };

  const handleChatDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOverChat(false);
    setDragDropZone(null);
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) return;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processAndAttachFiles(e.dataTransfer.files);
    }
  };

  // Handle pasting images from clipboard directly in input (Ctrl+V / Cmd+V)
  const handleChatPaste = (e: React.ClipboardEvent) => {
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) return;
    const items = e.clipboardData?.items;
    if (!items) return;

    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          pastedFiles.push(file);
        }
      }
    }

    if (pastedFiles.length > 0) {
      processAndAttachFiles(pastedFiles);
      e.preventDefault();
    }
  };

  // Core message dispatcher supporting both pre-uploaded attachments & in-progress background uploads (shows progress inside sent bubble)
  const dispatchMessagePayload = async ({
    rawTextOriginal,
    attachmentsDraft,
    selfDestructSnapshot,
    clearComposer,
  }: {
    rawTextOriginal: string;
    attachmentsDraft: ChatAttachment[];
    selfDestructSnapshot: 'off' | 'view_once' | '10s' | '30s';
    clearComposer: boolean;
  }) => {
    if (!currentUser) return;

    const isAnnouncementRoom = activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID;
    const isSenderDev = isDevUser(currentUser.email);
    if (isAnnouncementRoom && !isSenderDev) {
      setModerationWarning(
        pick('🔒 Chỉ Nhà phát triển (DEV) mới có quyền đăng cập nhật trong kênh ClSend Thông báo.', '🔒 Only Developers (DEV) can post in ClSend Announcements.', '🔒 仅开发者 (DEV) 可在 ClSend 公告 频道发布内容。')
      );
      setTimeout(() => setModerationWarning(null), 4000);
      return;
    }

    if (!rawTextOriginal.trim() && attachmentsDraft.length === 0) return;

    const now = Date.now();
    sendTimestampsRef.current = sendTimestampsRef.current.filter((t) => now - t < 3000);
    if (sendTimestampsRef.current.length >= 5) {
      setModerationWarning(pick('⚠️ Bạn đang gửi tin nhắn quá nhanh. Vui lòng chậm lại 1-2 giây.', '⚠️ You are sending messages too fast. Please slow down 1-2 seconds.', '⚠️ 您发送消息过快，请稍等 1-2 秒。'));
      setTimeout(() => setModerationWarning(null), 3000);
      return;
    }
    sendTimestampsRef.current.push(now);

    if (rawTextOriginal.length > 5000) {
      setModerationWarning(pick('⚠️ Độ dài tin nhắn vượt quá giới hạn 5,000 ký tự cho phép.', '⚠️ Message length exceeds the maximum 5,000 characters allowed.', '⚠️ 消息长度超出允许的 5,000 个字符上限。'));
      setTimeout(() => setModerationWarning(null), 4000);
      return;
    }

    if (clearComposer) {
      setInputText('');
      richInputRef.current?.clear();
      setAttachments([]);
      setSelfDestructMode('off');
      setShowSelfDestructMenu(false);
      if (draftSaveTimerRef.current !== null) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      try {
        localStorage.removeItem(`cloudsend_chat_draft_${activeRoomId}`);
      } catch {}
    }

    if (settings.soundEnabled) {
      requestAnimationFrame(() => playChatSendSound());
    }

    await yieldToMain();

    const isPublicRoom = isAnnouncementRoom || (activeRoom && activeRoom.isPrivate !== true);
    const sanitizedInput = sanitizeDisplayText(rawTextOriginal);
    const shouldCensorInput = isPublicRoom && !isAnnouncementRoom;
    const { cleanText, hasProfanity, detectedList } = shouldCensorInput
      ? censorProfanity(sanitizedInput)
      : { cleanText: sanitizedInput, hasProfanity: false, detectedList: [] };
    const textToSend = cleanText;

    if (hasProfanity) {
      setModerationWarning(
        pick('⚠️ Phát hiện từ ngữ thô tục ({words}). Đã tự động thay bằng ***.', '⚠️ Inappropriate language detected ({words}). Automatically masked with ***.', '⚠️ 检测到不当用语（{words}），已自动替换为 ***。')
          .replace('{words}', detectedList.slice(0, 3).join(', '))
      );
      setTimeout(() => setModerationWarning(null), 4000);
    }

    const isSelfDestruct = selfDestructSnapshot !== 'off' && attachmentsDraft.length > 0;
    const selfDestructDuration = selfDestructSnapshot === '10s' ? 10 : selfDestructSnapshot === '30s' ? 30 : 0;

    const tempId = 'temp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9);
    const effectiveTimeMs = Date.now();
    const effectiveIso = new Date(effectiveTimeMs).toISOString();
    const isDev = isDevUser(currentUser.email);
    const myIsWebAdmin = !isDev && Boolean(userProfile?.isWebAdmin);
    const myBadgeId =
      resolveEffectiveBadge({
        equippedBadgeId: settings?.equippedBadgeId ?? userProfile?.equippedBadgeId,
        isDev,
        isWebAdmin: myIsWebAdmin,
      })?.id || null;

    const hasUploadingAttachments = attachmentsDraft.some((a) => Boolean(a.isUploading));

    const basePayload: any = {
      roomId: activeRoomId,
      senderId: currentUser.uid,
      senderName: userProfile?.displayName || currentUser.displayName || settings.deviceName || pick('Người dùng', 'User', '用户'),
      senderEmail: currentUser.email || userProfile?.email || '',
      senderDevice: settings.deviceName,
      senderAvatar: userProfile?.customAvatarUrl || settings.customAvatarUrl || currentUser.photoURL || '',
      senderAvatarColor: userProfile?.avatarColor || settings.avatarColor || '#10b981',
      senderBadgeId: myBadgeId,
      text: wrapSecureBase64Message(textToSend),
      rawText: wrapSecureBase64Message(rawTextOriginal),
      hasProfanity: hasProfanity,
      detectedProfanity: detectedList,
      createdAt: effectiveIso,
      timestamp: effectiveTimeMs,
      serverTimestamp: serverTimestamp(),
      clientTempId: tempId,
      isDevMessage: isDev,
      isWebAdminMessage: myIsWebAdmin,
      ...(isAnnouncementRoom
        ? {
            updateLevel: announcementUpdateLevel,
            sourceLang: currentLang,
            translations: {},
          }
        : {}),
    };

    if (isSelfDestruct) {
      basePayload.isSelfDestruct = true;
      basePayload.selfDestructDuration = selfDestructDuration;
      basePayload.viewedBy = [];
    }

    // 1. OPTIMISTIC UPDATE: Show bubble immediately (with live upload progress bars if still uploading!)
    const optimisticMessage: ChatMessage = {
      id: tempId,
      ...basePayload,
      attachments: attachmentsDraft,
      isUploading: hasUploadingAttachments,
      serverTimestamp: null,
    };
    setRecentMessages((prev) => [...prev.filter((m) => m.id !== tempId), optimisticMessage]);
    requestAnimationFrame(() => scrollToBottom(true));

    // 2. Await any in-progress uploads while user watches real-time progress inside the sent bubble
    let finalAttachments: ChatAttachment[] = [];
    if (attachmentsDraft.length > 0) {
      const resolvedResults = await Promise.all(
        attachmentsDraft.map(async (att) => {
          if (att.clientId) {
            const pending = pendingUploadPromisesRef.current.get(att.clientId);
            if (pending) {
              return await pending;
            }
          }
          return att.isUploading ? null : att;
        })
      );
      finalAttachments = resolvedResults.filter(Boolean) as ChatAttachment[];
    }

    // 3. Verify any unverified attachments (e.g. Cloud Drive picks) in public rooms before Firestore commit
    if (isPublicRoom && finalAttachments.some((att) => (isImageFile(att) || isVideoFile(att)) && !att.aiVerifiedSafe)) {
      const verified: ChatAttachment[] = [];
      const blockedNames: string[] = [];
      for (const att of finalAttachments) {
        if (isImageFile(att) && !att.aiVerifiedSafe) {
          const imgMod = await moderateUploadedImage(att.data || att.url || '', att.name);
          if (!imgMod.safe) {
            blockedNames.push(att.name);
            deleteServerUploadedFile(att.url);
            continue;
          }
        } else if (isVideoFile(att) && !att.aiVerifiedSafe) {
          const vidMod = await moderateUploadedVideo(att.data ? [att.data] : [], att.name, att.url || '');
          if (!vidMod.safe) {
            blockedNames.push(att.name);
            deleteServerUploadedFile(att.url);
            continue;
          }
        }
        verified.push({ ...att, aiVerifiedSafe: true });
      }
      finalAttachments = verified;
      if (blockedNames.length > 0) {
        playShieldAlertSound();
        setModerationWarning(
          pick('🚫 Cảnh báo: AI phát hiện ảnh/video 18+/khiêu dâm ("{names}") và đã xóa ngay lập tức khỏi Đại Sảnh Toàn Cầu!', '🚫 Warning: AI detected 18+/explicit media ("{names}") and removed it immediately from Global Lounge!', '🚫 警告：AI 检测到 18+/色情媒体（“{names}”），已立即从全球大厅移除！')
            .replace('{names}', blockedNames.join(', '))
        );
        setTimeout(() => setModerationWarning(null), 9000);
      }
    }

    if (!textToSend.trim() && finalAttachments.length === 0) {
      setRecentMessages((prev) => prev.filter((m) => m.id !== tempId));
      return;
    }

    // Strip transient client fields & never persist temporary blob: URLs to Firestore
    const safeAttachments = finalAttachments.map((att) => ({
      name: att.name || 'file',
      size: att.size || 0,
      type: att.type || 'application/octet-stream',
      data: att.data && !att.data.startsWith('blob:') && att.data.length < 500000 ? att.data : '',
      url: att.url && att.url.length < 700000 ? att.url : undefined,
    }));

    const commitPayload: any = {
      ...basePayload,
      timestamp: Date.now(),
      serverTimestamp: serverTimestamp(),
    };
    if (safeAttachments.length === 1) {
      commitPayload.fileName = safeAttachments[0].name;
      commitPayload.fileSize = safeAttachments[0].size;
      commitPayload.fileType = safeAttachments[0].type;
      commitPayload.fileData = safeAttachments[0].data || '';
      if (safeAttachments[0].url) commitPayload.fileUrl = safeAttachments[0].url;
    }
    if (safeAttachments.length > 0) {
      commitPayload.attachments = safeAttachments;
    } else if (isSelfDestruct) {
      delete commitPayload.isSelfDestruct;
      delete commitPayload.selfDestructDuration;
      delete commitPayload.viewedBy;
    }

    // Update optimistic message right before Firestore snapshot arrives so progress bars vanish cleanly at 100%
    setRecentMessages((prev) =>
      prev.map((m) =>
        m.id === tempId
          ? {
              ...m,
              isUploading: false,
              attachments: safeAttachments,
              fileName: commitPayload.fileName,
              fileSize: commitPayload.fileSize,
              fileType: commitPayload.fileType,
              fileData: commitPayload.fileData,
              fileUrl: commitPayload.fileUrl,
            }
          : m
      )
    );

    try {
      const sanitizedPayload = cleanFirestoreObject(commitPayload);
      const docRef = await addDoc(collection(db, 'rooms', activeRoomId, 'messages'), sanitizedPayload);

      if (activeRoom?.isDirect) {
        updateDoc(doc(db, 'rooms', activeRoomId), {
          lastMessageSenderId: currentUser.uid,
          lastMessageAt: effectiveIso,
        }).catch(() => {});
      }

      const achievementHints = { isDev, isWebAdmin: myIsWebAdmin };
      if (textToSend.trim()) {
        trackAchievementActivity(currentUser.uid, 'message', 1, achievementHints).catch(() => {});
      }
      if (safeAttachments.length > 0) {
        const gifCount = safeAttachments.filter((a) => isGifFile(a.name || a.url || '', a.type)).length;
        if (gifCount > 0) {
          trackAchievementActivity(currentUser.uid, 'gif', gifCount, achievementHints).catch(() => {});
        }
        trackAchievementActivity(currentUser.uid, 'file', safeAttachments.length, achievementHints).catch(() => {});
      }

      setDoc(doc(db, 'rooms', activeRoomId, 'audit_messages', docRef.id), {
        ...sanitizedPayload,
        id: docRef.id,
        archivedAt: effectiveIso,
        isDeletedBySender: false
      }).catch(() => {});
    } catch (err: any) {
      console.error('Send message background error:', err);
      setRecentMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (clearComposer && rawTextOriginal) setInputText(rawTextOriginal);
      setModerationWarning(pick('Lỗi khi gửi tin nhắn lên máy chủ. Vui lòng thử lại.', 'Failed to send message to server. Please try again.', '发送消息到服务器失败，请重试。'));
      setTimeout(() => setModerationWarning(null), 4000);
    }

    // 5. Background AI safety audit (only in non-announcement public rooms to save tokens)
    if (sanitizedInput && sanitizedInput.length >= 2 && isPublicRoom && !isAnnouncementRoom) {
      checkContentWithAI(sanitizedInput, currentUser?.email || undefined, currentUser?.uid)
        .then(aiCheck => {
          if (aiCheck?.isFlagged && (aiCheck.severity === 'high' || aiCheck.severity === 'critical')) {
            playShieldAlertSound();
            setModerationWarning(
              pick('🚫 [AI Kiểm Duyệt] Cảnh báo vi phạm: {msg}. Nhắc nhở: "{remind}"', '🚫 [AI Moderation] Policy violation: {msg}. Reminder: "{remind}"', '🚫 [AI 审核] 违规警告：{msg}。提示：“{remind}”')
                .replace('{msg}', aiCheck.message || aiCheck.matchedRule || '')
                .replace('{remind}', aiCheck.remindText || pick('Vui lòng tuân thủ nội quy', 'Please follow community rules', '请遵守社区规则'))
            );
            setTimeout(() => setModerationWarning(null), 9000);
          }
        })
        .catch(() => {});
    }
  };

  // Instant Drop-to-Send handler for Upper Drop Zone (creates sent bubble immediately + shows upload progress inside bubble)
  const sendFilesImmediately = async (fileList: FileList | File[]) => {
    if (!currentUser) return;
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser.email)) {
      setModerationWarning(
        pick('🔒 Chỉ Nhà phát triển (DEV) mới có quyền đăng cập nhật trong kênh ClSend Thông báo.', '🔒 Only Developers (DEV) can post in ClSend Announcements.', '🔒 仅开发者 (DEV) 可在 ClSend 公告 频道发布内容。')
      );
      setTimeout(() => setModerationWarning(null), 4000);
      return;
    }

    const placeholders = startBackgroundUploads(fileList);
    if (placeholders.length === 0) return;

    await dispatchMessagePayload({
      rawTextOriginal: '',
      attachmentsDraft: placeholders,
      selfDestructSnapshot: selfDestructMode,
      clearComposer: false,
    });
  };

  // Send message from Composer (text + any ready or in-progress attachments)
  const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    if (!currentUser) return;

    const rawTextOriginal = typeof customText === 'string' ? customText : inputText;
    const attachmentsDraft = [...attachments];
    if (!rawTextOriginal.trim() && attachmentsDraft.length === 0) return;

    await dispatchMessagePayload({
      rawTextOriginal,
      attachmentsDraft,
      selfDestructSnapshot: selfDestructMode,
      clearComposer: true,
    });
  };

  // Send 1-click GIF from User GIF Shelf directly into chat
  const handleSendGif = async (gif: UserGifItem) => {
    if (!currentUser) return;
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser.email)) {
      setModerationWarning(
        pick('🔒 Chỉ Nhà phát triển (DEV) mới có quyền đăng cập nhật trong kênh ClSend Thông báo.', '🔒 Only Developers (DEV) can post in ClSend Announcements.', '🔒 仅开发者 (DEV) 可在 ClSend 公告 频道发布内容。')
      );
      setTimeout(() => setModerationWarning(null), 4000);
      return;
    }

    const isPublicRoom = activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true);
    if (isPublicRoom && !gif.aiVerifiedSafe) {
      const checkSrc = gif.url || gif.data || '';
      if (checkSrc) {
        const imgMod = await moderateUploadedImage(checkSrc, gif.name);
        if (!imgMod.safe) {
          playShieldAlertSound();
          setModerationWarning(
            imgMod.reason ||
              pick(
                '🚫 Ảnh GIF này không phù hợp với Đại Sảnh Toàn Cầu.',
                '🚫 This GIF violates Global Lounge safety rules.',
                '🚫 此 GIF 不符合全球大厅安全规范。'
              )
          );
          setTimeout(() => setModerationWarning(null), 7000);
          return;
        }
      }
    }

    if (settings.soundEnabled) {
      requestAnimationFrame(() => playChatSendSound());
    }

    const tempId = 'temp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9);
    const effectiveTimeMs = Date.now();
    const effectiveIso = new Date(effectiveTimeMs).toISOString();
    const isDev = isDevUser(currentUser.email);
    const myIsWebAdmin = !isDev && Boolean(userProfile?.isWebAdmin);
    const myBadgeId =
      resolveEffectiveBadge({
        equippedBadgeId: settings?.equippedBadgeId ?? userProfile?.equippedBadgeId,
        isDev,
        isWebAdmin: myIsWebAdmin,
      })?.id || null;

    const gifAtt: ChatAttachment = {
      name: gif.name || 'animated.gif',
      size: gif.size || 0,
      type: 'image/gif',
      data: gif.data && gif.data.length < 500000 ? gif.data : '',
      url: gif.url && gif.url.length < 700000 ? gif.url : undefined,
      aiVerifiedSafe: true,
    };

    const messagePayload: any = {
      roomId: activeRoomId,
      senderId: currentUser.uid,
      senderName: userProfile?.displayName || currentUser.displayName || settings.deviceName || pick('Người dùng', 'User', '用户'),
      senderEmail: currentUser.email || userProfile?.email || '',
      senderDevice: settings.deviceName,
      senderAvatar: userProfile?.customAvatarUrl || settings.customAvatarUrl || currentUser.photoURL || '',
      senderAvatarColor: userProfile?.avatarColor || settings.avatarColor || '#10b981',
      senderBadgeId: myBadgeId,
      text: '',
      fileName: gifAtt.name,
      fileSize: gifAtt.size,
      fileType: 'image/gif',
      fileData: gifAtt.data || '',
      ...(gifAtt.url ? { fileUrl: gifAtt.url } : {}),
      attachments: [gifAtt],
      createdAt: effectiveIso,
      timestamp: effectiveTimeMs,
      serverTimestamp: serverTimestamp(),
      clientTempId: tempId,
      isDevMessage: isDev,
      isWebAdminMessage: myIsWebAdmin,
    };

    const optimisticMessage: ChatMessage = {
      id: tempId,
      ...messagePayload,
      serverTimestamp: null,
    };
    setRecentMessages((prev) => [...prev.filter((m) => m.id !== tempId), optimisticMessage]);
    requestAnimationFrame(() => scrollToBottom(true));

    try {
      const sanitizedPayload = cleanFirestoreObject(messagePayload);
      const docRef = await addDoc(collection(db, 'rooms', activeRoomId, 'messages'), sanitizedPayload);
      if (activeRoom?.isDirect) {
        updateDoc(doc(db, 'rooms', activeRoomId), {
          lastMessageSenderId: currentUser.uid,
          lastMessageAt: effectiveIso,
        }).catch(() => {});
      }
      trackAchievementActivity(currentUser.uid, 'gif', 1, {
        isDev,
        isWebAdmin: myIsWebAdmin,
      }).catch(() => {});
      setDoc(doc(db, 'rooms', activeRoomId, 'audit_messages', docRef.id), {
        ...sanitizedPayload,
        id: docRef.id,
        archivedAt: effectiveIso,
        isDeletedBySender: false,
      }).catch(() => {});
    } catch (err) {
      console.error('Send GIF error:', err);
      setRecentMessages((prev) => prev.filter((m) => m.id !== tempId));
      setModerationWarning(
        pick('Không thể gửi GIF, vui lòng thử lại.', 'Failed to send GIF. Please try again.', '发送 GIF 失败，请重试。')
      );
      setTimeout(() => setModerationWarning(null), 4000);
    }
  };

  // Delete message (destruct manually or upon self-destruct trigger)
  const handleDeleteMessage = async (messageId: string) => {
    try {
      const nowIso = new Date().toISOString();

      // 1. Mark in audit_messages archive so DEV Frame 4 always retains it uncensored
      try {
        await setDoc(doc(db, 'rooms', activeRoomId, 'audit_messages', messageId), {
          deletedBySender: true,
          isDeletedBySender: true,
          deletedAt: nowIso
        }, { merge: true });
      } catch (err) {
        console.warn('Audit update error:', err);
      }

      // 2. Update active room messages with soft-delete flag so client disappears instantly without breaking or losing data
      setRecentMessages(prev => prev.filter(m => m.id !== messageId));
      setOlderMessages(prev => prev.filter(m => m.id !== messageId));
      removeCachedRoomMessage(activeRoomId, messageId);

      try {
        await updateDoc(doc(db, 'rooms', activeRoomId, 'messages', messageId), {
          deletedBySender: true,
          isDeletedBySender: true,
          deletedAt: nowIso
        });
      } catch (err) {
        // Fallback hard-delete if update fails
        await deleteDoc(doc(db, 'rooms', activeRoomId, 'messages', messageId));
      }

      playDeleteSound();
    } catch (err) {
      console.error('Delete message error:', err);
    }
  };

  // Join room by ID / Code (unified search bar or explicit code entry)
  const handleJoinRoomByCode = async (rawCode: string, clearSearch = true): Promise<boolean> => {
    setJoinError(null);
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) return false;

    let found = rooms.find(r => r.code?.toUpperCase() === code || r.id === code);

    // Fallback: query Firestore server directly if not yet in local state
    if (!found) {
      try {
        const qCode = query(collection(db, 'rooms'), where('code', '==', code));
        const snap = await getDocs(qCode);
        if (!snap.empty) {
          const docSnap = snap.docs[0];
          found = { id: docSnap.id, ...docSnap.data() } as ChatRoom;
        }
      } catch (e) {
        console.warn('Room code direct query error:', e);
      }
    }

    if (found) {
      const existingMembers = found.members || [];
      const isAlreadyMember = existingMembers.some(m => m.uid === currentUser?.uid);

      if (!isAlreadyMember) {
        if (found.isDirect || (found.isPrivate !== false && found.allowJoinByCode !== true)) {
          setJoinError(
            pick(
              'Phòng riêng tư này chưa bật chế độ ghép phòng bằng mã.',
              'This private room does not allow joining by code.',
              '此私密房间未开启房间码加入功能。'
            )
          );
          return false;
        }
      }

      if (!isAlreadyMember && currentUser) {
        const isDev = isDevUser(currentUser.email);
        const myIsWebAdmin = !isDev && Boolean(userProfile?.isWebAdmin);
        const newMember: RoomMember = {
          uid: currentUser.uid,
          displayName: userProfile?.displayName || currentUser.displayName || pick('Thành viên', 'Member', '成员'),
          deviceName: settings.deviceName,
          avatarColor: settings.avatarColor || '#3b82f6',
          role: 'member',
          joinedAt: new Date().toISOString(),
          email: currentUser.email || '',
          isDev: isDev,
          isWebAdmin: myIsWebAdmin,
        };

        try {
          await updateDoc(doc(db, 'rooms', found.id), {
            members: [...existingMembers, newMember],
            membersCount: existingMembers.length + 1
          });
          trackAchievementActivity(currentUser.uid, 'room_join_or_create', 1, {
            isDev,
            isWebAdmin: myIsWebAdmin,
          }).catch(() => {});
        } catch (err) {
          console.warn('Update room members error:', err);
        }
      }

      selectRoom(found.id);
      if (clearSearch) setSidebarSearch('');
      setMobileTab('chat');
      return true;
    }

    setJoinError(pick('Không tìm thấy phòng với mã này.', 'No room found with this code.', '未找到该代码的房间。'));
    return false;
  };

  const handleCopyRoomCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Open or create 1-on-1 direct message room
  const handleStartDirectMessage = useCallback(
    async (peer: Omit<DirectPeerInput, 'uid' | 'displayName'> & { uid?: string; displayName?: string }) => {
      if (!currentUser?.uid || !peer.uid) return;
      try {
        const dmId = await openOrCreateDirectRoom({
          db,
          currentUser,
          userProfile,
          settings,
          peer: {
            ...peer,
            uid: peer.uid,
            displayName: peer.displayName || pick('Người dùng', 'User', '用户'),
          },
          existingRooms: rooms,
          isCurrentUserDev: isDevUser(currentUser.email),
        });
        if (dmId) {
          selectRoom(dmId);
          setMobileTab('chat');
          setShowNewDmModal(false);
        }
      } catch (err) {
        console.warn('Open direct room error:', err);
      }
    },
    [currentUser, userProfile, settings, rooms, selectRoom]
  );

  // Filter visible rooms: respect DM participant privacy, waiting-for-friend queue, hidden chats, pinned order, and search/tab filter
  const { visibleRooms, hiddenAccessibleCount, waitingRoomsCount, waitingDmPeerUids } = useMemo(() => {
    const accessible = rooms.filter((room) => {
      if (room.isDirect) {
        if (!currentUser?.uid) return false;
        const inParticipants = (room.dmParticipantIds || []).includes(currentUser.uid);
        const inMembers = (room.members || []).some((m) => m.uid === currentUser.uid);
        return inParticipants || inMembers;
      }
      if (room.id === 'public-relay-lounge' || room.isPrivate === false) return true;
      if (!currentUser) return false;
      const isOwner = room.ownerId === currentUser.uid || room.createdBy === currentUser.uid;
      const isMember = (room.members || []).some((m) => m.uid === currentUser.uid);
      return isOwner || isMember;
    });

    const hiddenSet = new Set(chatPrefs.hiddenRoomIds);
    const hiddenCount = accessible.filter(
      (r) => r.id !== PUBLIC_ANNOUNCEMENT_ROOM_ID && hiddenSet.has(r.id)
    ).length;

    const waitingSet = new Set<string>();
    const waitingPeerUids = new Set<string>();
    accessible.forEach((r) => {
      if (
        isWaitingDirectRoom({
          room: r,
          currentUserUid: currentUser?.uid,
          acceptedFriendUids: friendshipState.acceptedFriendUids,
          byPeerUid: friendshipState.byPeerUid,
        })
      ) {
        waitingSet.add(r.id);
        const pUid = getDirectRoomPeerUid(r, currentUser?.uid);
        if (pUid) waitingPeerUids.add(pUid);
      }
    });

    const visibleWaitingCount = accessible.filter(
      (r) => waitingSet.has(r.id) && !hiddenSet.has(r.id)
    ).length;

    const q = sidebarSearch.trim().toLowerCase();
    const filtered = accessible.filter((room) => {
      if (!showHiddenRooms && room.id !== PUBLIC_ANNOUNCEMENT_ROOM_ID && hiddenSet.has(room.id)) {
        return false;
      }
      const isWaiting = waitingSet.has(room.id);
      if (sidebarFilter === 'waiting') {
        if (!isWaiting) return false;
      } else {
        if (isWaiting) return false;
        if (sidebarFilter === 'direct' && !room.isDirect) return false;
        if (sidebarFilter === 'groups' && room.isDirect) return false;
      }
      if (q) {
        const dmPeer = room.isDirect
          ? resolveDirectPeer(room, currentUser?.uid, memberMetaMap, memberNamesMap, chatPrefs.dmNicknames)
          : null;
        const searchableName = (
          dmPeer ? `${dmPeer.displayName} ${dmPeer.originalName}` : room.name || ''
        ).toLowerCase();
        const searchableCode = (room.code || '').toLowerCase();
        if (!searchableName.includes(q) && !searchableCode.includes(q)) return false;
      }
      return true;
    });

    const pinnedOrder = new Map<string, number>();
    chatPrefs.pinnedRoomIds.forEach((id, idx) => pinnedOrder.set(id, idx));

    filtered.sort((a, b) => {
      if (a.id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return -1;
      if (b.id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return 1;
      const pinA = pinnedOrder.has(a.id);
      const pinB = pinnedOrder.has(b.id);
      if (pinA && !pinB) return -1;
      if (!pinA && pinB) return 1;
      if (pinA && pinB) return (pinnedOrder.get(a.id) ?? 0) - (pinnedOrder.get(b.id) ?? 0);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    return {
      visibleRooms: filtered,
      hiddenAccessibleCount: hiddenCount,
      waitingRoomsCount: visibleWaitingCount,
      waitingDmPeerUids: waitingPeerUids,
    };
  }, [
    rooms,
    currentUser?.uid,
    chatPrefs.hiddenRoomIds,
    chatPrefs.pinnedRoomIds,
    chatPrefs.dmNicknames,
    showHiddenRooms,
    sidebarFilter,
    sidebarSearch,
    memberMetaMap,
    memberNamesMap,
    friendshipState.acceptedFriendUids,
    friendshipState.byPeerUid,
  ]);

  const unlinkedIncomingRequests = useMemo(
    () => friendshipState.incomingPending.filter((req) => !waitingDmPeerUids.has(req.requesterId)),
    [friendshipState.incomingPending, waitingDmPeerUids]
  );

  const totalWaitingBadgeCount = waitingRoomsCount + unlinkedIncomingRequests.length;

  const unifiedSearchUsers = useMemo(() => {
    const raw = sidebarSearch.trim();
    if (!raw) return [];
    const q = raw.toLowerCase();
    const qClean = q.replace(/^@+/, '');
    return knownUsersDirectory
      .filter((u) => u.uid && u.uid !== currentUser?.uid)
      .filter((u) => {
        const nickname = (chatPrefs.dmNicknames[u.uid] || '').toLowerCase();
        const displayName = (memberMetaMap[u.uid]?.displayName || u.displayName || '').toLowerCase();
        const username = (u.username || '').toLowerCase().replace(/^@+/, '');
        const uid = u.uid.toLowerCase();
        const email = (u.email || '').toLowerCase();
        return (
          displayName.includes(q) ||
          nickname.includes(q) ||
          (qClean && username.includes(qClean)) ||
          uid.includes(q) ||
          email.includes(q)
        );
      })
      .slice(0, 6);
  }, [sidebarSearch, knownUsersDirectory, currentUser?.uid, chatPrefs.dmNicknames, memberMetaMap]);

  const activeRoom = useMemo(
    () => rooms.find(r => r.id === activeRoomId) || rooms[0],
    [rooms, activeRoomId]
  );

  const activeDmPeer = useMemo(() => {
    if (!activeRoom?.isDirect) return null;
    const resolved = resolveDirectPeer(activeRoom, currentUser?.uid, memberMetaMap, memberNamesMap, chatPrefs.dmNicknames);
    if (!resolved) return null;
    const lastSeenMs = parseLastSeenMs(resolved.lastSeenMs, resolved.lastSeen);
    const liveOnline = isPeerCurrentlyOnline(resolved.isOnline, lastSeenMs, presenceNowMs);
    return { ...resolved, lastSeenMs: lastSeenMs || undefined, isOnline: liveOnline };
  }, [activeRoom, currentUser?.uid, memberMetaMap, memberNamesMap, chatPrefs.dmNicknames, presenceNowMs]);

  const activeDmPeerUid = useMemo(
    () => (activeRoom?.isDirect ? getDirectRoomPeerUid(activeRoom, currentUser?.uid) : ''),
    [activeRoom, currentUser?.uid]
  );

  const isActiveRoomWaitingDM = useMemo(
    () =>
      Boolean(
        activeRoom?.isDirect &&
          activeDmPeerUid &&
          isWaitingDirectRoom({
            room: activeRoom,
            currentUserUid: currentUser?.uid,
            acceptedFriendUids: friendshipState.acceptedFriendUids,
            byPeerUid: friendshipState.byPeerUid,
          })
      ),
    [activeRoom, activeDmPeerUid, currentUser?.uid, friendshipState.acceptedFriendUids, friendshipState.byPeerUid]
  );

  const { visibleMessages, effectiveHasMoreOlder } = useMemo(() => {
    const clearedBeforeMs = chatPrefs.clearedAtByRoom[activeRoomId] || 0;
    const autoDeleteSeconds = Number(activeRoom?.autoDeleteSeconds || 0);
    const autoDeleteCutoffMs = autoDeleteSeconds > 0 ? Date.now() - autoDeleteSeconds * 1000 : 0;
    const minKeepTimeMs = Math.max(clearedBeforeMs, autoDeleteCutoffMs);

    const keepMsg = (m: ChatMessage) => {
      if (m.deletedBySender || m.isDeletedBySender) return false;
      if (minKeepTimeMs > 0) {
        const msgTime = getMessageTime(m);
        if (msgTime > 0 && msgTime <= minKeepTimeMs) return false;
      }
      return true;
    };

    const cleanOlder = olderMessages.filter(keepMsg);
    const cleanRecent = recentMessages.filter(keepMsg);

    const map = new Map<string, ChatMessage>();
    for (const m of cleanOlder) map.set(m.id, m);
    for (const m of cleanRecent) map.set(m.id, m);
    const merged = Array.from(map.values());
    merged.sort((a, b) => {
      const timeA = getMessageTime(a);
      const timeB = getMessageTime(b);
      if (timeA !== timeB) return timeA - timeB;
      const strA = a.createdAt || '';
      const strB = b.createdAt || '';
      if (strA !== strB) return strA.localeCompare(strB);
      return a.id.localeCompare(b.id);
    });

    return {
      visibleMessages: merged,
      effectiveHasMoreOlder: hasMoreOlder,
    };
  }, [olderMessages, recentMessages, hasMoreOlder, chatPrefs.clearedAtByRoom, activeRoomId, activeRoom?.autoDeleteSeconds]);

  const handleLoadOlderRef = useRef(handleLoadOlderMessages);
  handleLoadOlderRef.current = handleLoadOlderMessages;
  const onLoadOlderStable = useCallback(() => handleLoadOlderRef.current(), []);

  const handleDeleteMessageRef = useRef(handleDeleteMessage);
  handleDeleteMessageRef.current = handleDeleteMessage;
  const onDeleteMessageStable = useCallback((id: string) => handleDeleteMessageRef.current(id), []);

  const onReportMessageStable = useCallback((msg: ChatMessage) => setReportingMessage(msg), []);
  const onOpenSelfDestructStable = useCallback((msg: ChatMessage) => setActiveDestructMessage(msg), []);
  const onOpenUserProfileStable = useCallback((anchor: any, profileUser: any) => {
    setProfileAnchor(anchor);
    setSelectedProfileUser(profileUser);
  }, []);

  // Auto maintenance for DEV / non-announcement rooms with weekly auto-reset
  useEffect(() => {
    if (!currentUser || !activeRoomId || activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID || !isDevUser(currentUser.email)) return;
    if (activeRoom && (activeRoom as any).autoWeeklyReset) {
      autoPruneWeeklyMessages(activeRoomId).catch(() => {});
    }
  }, [activeRoomId, currentUser?.email, (activeRoom as any)?.autoWeeklyReset]);

  return (
    <div className="flex-1 h-full min-h-0 w-full flex flex-col md:flex-row gap-0 overflow-hidden bg-slate-900 border-t border-slate-800/90">
      <ChatRoomSidebar
        db={db}
        currentUserUid={currentUser?.uid}
        mobileTab={mobileTab}
        isRoomsSidebarCollapsed={isRoomsSidebarCollapsed}
        activeRoomId={activeRoomId}
        sidebarSearch={sidebarSearch}
        onChangeSidebarSearch={setSidebarSearch}
        joinError={joinError}
        onClearJoinError={() => setJoinError(null)}
        sidebarFilter={sidebarFilter}
        onChangeSidebarFilter={setSidebarFilter}
        totalWaitingBadgeCount={totalWaitingBadgeCount}
        visibleRooms={visibleRooms}
        unifiedSearchUsers={unifiedSearchUsers}
        unlinkedIncomingRequests={unlinkedIncomingRequests}
        hiddenAccessibleCount={hiddenAccessibleCount}
        showHiddenRooms={showHiddenRooms}
        onToggleShowHiddenRooms={() => setShowHiddenRooms((p) => !p)}
        knownUsersDirectory={knownUsersDirectory}
        friendshipState={friendshipState}
        friendBusyUid={friendBusyUid}
        onSetFriendBusyUid={setFriendBusyUid}
        chatPrefs={chatPrefs}
        memberMetaMap={memberMetaMap}
        memberNamesMap={memberNamesMap}
        onJoinRoomByCode={handleJoinRoomByCode}
        onStartDirectMessage={handleStartDirectMessage}
        onSelectRoom={selectRoom}
        onSwitchToChatTab={() => setMobileTab('chat')}
        onOpenNewDmModal={() => {
          setDmDirectorySearch('');
          setShowNewDmModal(true);
        }}
        onOpenCreateModal={() => setShowCreateModal(true)}
      />

      {/* Main Chat Area (Seamlessly joined edge-to-edge) */}
      <div 
        onDragOver={handleChatDragOver}
        onDragLeave={handleChatDragLeave}
        onDrop={handleChatDrop}
        className={`${mobileTab === 'chat' ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 bg-slate-900/45 flex-col overflow-hidden min-h-[350px] relative transition-colors ${
          isDraggingOverChat ? 'bg-slate-900/90' : ''
        }`}
      >
        {/* Dual Large Interactive Drag-Drop Panels: Upper = Send Immediately | Lower = Add to Composer */}
        {isDraggingOverChat && (
          <div className="absolute inset-0 z-40 bg-slate-950/94 flex flex-col gap-3 p-3 sm:p-5 animate-in fade-in duration-150">
            {/* Upper Large Panel: Drop directly into Chat Feed to send immediately */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (dragDropZone !== 'feed') setDragDropZone('feed');
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingOverChat(false);
                setDragDropZone(null);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  sendFilesImmediately(e.dataTransfer.files);
                }
              }}
              className={`flex-1 min-h-[160px] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-6 text-center transition-all duration-150 ${
                dragDropZone === 'feed'
                  ? 'bg-emerald-500/20 border-emerald-400 shadow-2xl shadow-emerald-950/50 scale-[1.005]'
                  : 'bg-slate-900/75 border-emerald-500/45 hover:border-emerald-400/75'
              }`}
            >
              <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center mb-3 border transition-transform ${
                dragDropZone === 'feed'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300 scale-110 shadow-lg shadow-emerald-500/30'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              }`}>
                <Send className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white mb-1">
                {pick('Thả vào Khung Chat để gửi ngay', 'Drop into Chat Feed to Send Now', '拖放到聊天区立即发送')}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-200/90 max-w-md">
                {pick('Tin nhắn chứa tệp sẽ được gửi ngay lập tức kèm thanh tiến trình tải trực tiếp.', 'Files will be sent immediately with live upload progress inside the message bubble.', '文件将立即发送，并在消息气泡内实时显示上传进度条。')}
              </p>
            </div>

            {/* Lower Large Panel: Drop into Composer to write accompanying text */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (dragDropZone !== 'composer') setDragDropZone('composer');
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingOverChat(false);
                setDragDropZone(null);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  processAndAttachFiles(e.dataTransfer.files);
                }
              }}
              className={`h-40 sm:h-48 shrink-0 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-5 text-center transition-all duration-150 ${
                dragDropZone === 'composer'
                  ? 'bg-sky-500/20 border-sky-400 shadow-2xl shadow-sky-950/50 scale-[1.005]'
                  : 'bg-slate-900/75 border-sky-500/45 hover:border-sky-400/75'
              }`}
            >
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-2.5 border transition-transform ${
                dragDropZone === 'composer'
                  ? 'bg-sky-400 text-slate-950 border-sky-200 scale-110 shadow-lg shadow-sky-500/30'
                  : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
              }`}>
                <Paperclip className="w-6 h-6" />
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-white mb-0.5">
                {pick('Thả vào Khung Soạn để soạn thêm tin nhắn', 'Drop into Composer to Add Message', '拖放到输入栏继续编辑消息')}
              </h3>
              <p className="text-xs text-sky-200/90 max-w-md">
                {pick('Giữ tệp ở khung soạn chat cùng thanh tiến trình để nhập thêm lời nhắn trước khi gửi.', 'Keep files in the composer with upload progress so you can type a message before sending.', '将文件保留在输入栏并显示上传进度，方便添加文字后再发送。')}
              </p>
            </div>
          </div>
        )}

        {/* Room / DM Header (Aligned 54px height with Sidebar & Details Panel Header) */}
        {activeRoom && (
          <div className="clsend-enter h-[54px] px-3 sm:px-4 border-b border-slate-800/90 bg-slate-950/80 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  persistCurrentRoomScroll(activeRoomId);
                  setMobileTab('rooms');
                }}
                className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                title={pick('Danh sách phòng', 'Room list', '房间列表')}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setIsRoomsSidebarCollapsed((prev) => !prev)}
                className="hidden md:flex w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-emerald-400 border border-slate-800 items-center justify-center transition-colors shrink-0 cursor-pointer"
                title={isRoomsSidebarCollapsed
                  ? pick('Mở danh sách phòng', 'Show room list', '显示房间列表')
                  : pick('Thu gọn danh sách phòng', 'Collapse room list', '收起房间列表')}
              >
                {isRoomsSidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>

              {/* Header Avatar (Peer profile in DM, Room info in group) */}
              {activeRoom.isDirect && activeDmPeer ? (
                <button
                  type="button"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    onOpenUserProfileStable(
                      {
                        top: rect.top,
                        bottom: rect.bottom,
                        left: rect.left,
                        right: rect.right,
                        width: rect.width,
                        height: rect.height,
                        isRightHalf: false,
                        isMe: false,
                      },
                      {
                        uid: activeDmPeer.uid,
                        displayName: activeDmPeer.originalName,
                        email: activeDmPeer.email,
                        avatarUrl: activeDmPeer.avatarUrl,
                        avatarColor: activeDmPeer.avatarColor,
                        isDev: activeDmPeer.isDev,
                        isWebAdmin: activeDmPeer.isWebAdmin,
                        isOnline: activeDmPeer.isOnline,
                        equippedBadgeId: activeDmPeer.equippedBadgeId,
                      }
                    );
                  }}
                  className="relative w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0 border border-white/10 overflow-visible cursor-pointer group"
                  style={{ backgroundColor: activeDmPeer.avatarColor || '#10b981' }}
                  title={pick('Xem hồ sơ người dùng', 'View user profile', '查看用户资料')}
                >
                  <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                    {activeDmPeer.avatarUrl ? (
                      <img src={activeDmPeer.avatarUrl} alt={activeDmPeer.displayName} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    ) : (
                      <span>{(activeDmPeer.displayName || 'U').charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  {activeDmPeer.isOnline && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-950" />
                  )}
                </button>
              ) : (
                <div 
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0 border border-white/10 overflow-hidden relative cursor-pointer group"
                  style={{ backgroundColor: activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? '#059669' : (activeRoom.avatarColor || '#10b981') }}
                  onClick={() => setShowRoomDetails((prev) => !prev)}
                  title={pick('Xem & Chỉnh sửa thông tin hội thoại (nút i)', 'View & Edit Conversation Details (i button)', '查看与编辑会话信息 (i 按钮)')}
                >
                  {activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
                    <img src={DEFAULT_ANNOUNCEMENT_ROOM_AVATAR} alt={getAnnouncementRoomTitle(currentLang)} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  ) : activeRoom.avatar ? (
                    <img src={activeRoom.avatar} alt={activeRoom.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  ) : (
                    <span>{(activeRoom.name || 'P').charAt(0).toUpperCase()}</span>
                  )}
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white truncate">
                    {activeRoom.isDirect && activeDmPeer
                      ? activeDmPeer.displayName
                      : activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                      ? getAnnouncementRoomTitle(currentLang)
                      : activeRoom.name}
                  </h2>
                  {!activeRoom.isDirect && activeRoom.isPrivate !== false && activeRoom.id !== PUBLIC_ANNOUNCEMENT_ROOM_ID && (
                    <button
                      type="button"
                      onClick={() => handleCopyRoomCode(activeRoom.code)}
                      title={pick('Sao chép mã phòng', 'Copy room code', '复制房间代码')}
                      className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-800/90 text-amber-400 hover:bg-slate-700 transition-colors border border-amber-500/25 shrink-0 cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-400" />}
                      <span className="copyable-text select-text cursor-text" data-copyable="true">ID: {activeRoom.code}</span>
                    </button>
                  )}
                  {activeRoom.blockExternalShare && (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-300/90 shrink-0"
                      title={pick('Đang bật chặn chia sẻ & bảo vệ nội dung', 'Content protection enabled', '已开启防分享保护')}
                    >
                      <Shield className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 truncate leading-tight">
                  {activeRoom.isDirect && activeDmPeer
                    ? activeDmPeer.isOnline
                      ? pick('Đang hoạt động · Tin nhắn riêng', 'Active now · Direct message', '当前在线 · 私聊')
                      : formatOfflineDuration(activeDmPeer.lastSeenMs || activeDmPeer.lastSeen, currentLang, presenceNowMs)
                    : activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                    ? getAnnouncementRoomDesc(currentLang)
                    : (activeRoom.description || (activeRoom.isPrivate !== false ? pick('Phòng riêng tư bảo mật', 'Private secure room', '私密安全房间') : pick('Sảnh kết nối công khai', 'Public connection lounge', '公共连接大厅')))}
                </p>
              </div>
            </div>

            {/* Action buttons: Voice/Video Call, Report & Docked Conversation Info Panel Toggle */}
            <div className="flex items-center gap-1.5 shrink-0 relative">
              {activeRoom.isDirect && activeDmPeer && activeDmPeer.uid !== currentUser?.uid && (
                <>
                  <button
                    type="button"
                    disabled={callStatus !== 'idle'}
                    onClick={() =>
                      void startCall({
                        targetUid: activeDmPeer.uid,
                        displayName: activeDmPeer.displayName,
                        avatarUrl: activeDmPeer.avatarUrl,
                        avatarColor: activeDmPeer.avatarColor,
                        callType: 'audio',
                        roomContext: { roomId: activeRoom.id, roomName: activeDmPeer.displayName, isDirect: true },
                      })
                    }
                    title={pick('Gọi thoại', 'Voice call', '语音通话')}
                    className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-emerald-600/20 disabled:opacity-40 text-slate-300 hover:text-emerald-400 border border-slate-800 hover:border-emerald-500/40 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  >
                    <Phone className="w-4 h-4 text-emerald-400" />
                  </button>
                  <button
                    type="button"
                    disabled={callStatus !== 'idle'}
                    onClick={() =>
                      void startCall({
                        targetUid: activeDmPeer.uid,
                        displayName: activeDmPeer.displayName,
                        avatarUrl: activeDmPeer.avatarUrl,
                        avatarColor: activeDmPeer.avatarColor,
                        callType: 'video',
                        roomContext: { roomId: activeRoom.id, roomName: activeDmPeer.displayName, isDirect: true },
                      })
                    }
                    title={pick('Gọi video', 'Video call', '视频通话')}
                    className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-sky-600/20 disabled:opacity-40 text-slate-300 hover:text-sky-400 border border-slate-800 hover:border-sky-500/40 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  >
                    <Video className="w-4 h-4 text-sky-400" />
                  </button>
                </>
              )}

              {!activeRoom.isDirect && activeRoom.id !== PUBLIC_ANNOUNCEMENT_ROOM_ID && (activeRoom.members || []).some((m) => m.uid && m.uid !== currentUser?.uid) && (
                <>
                  <button
                    type="button"
                    disabled={callStatus !== 'idle'}
                    onClick={() => {
                      const others = (activeRoom.members || []).filter((m) => m.uid && m.uid !== currentUser?.uid);
                      if (others.length === 1) {
                        const target = others[0];
                        const meta = memberMetaMap[target.uid];
                        void startCall({
                          targetUid: target.uid,
                          displayName: meta?.displayName || target.displayName || memberNamesMap[target.uid] || 'Member',
                          avatarUrl: meta?.avatarUrl || target.customAvatarUrl,
                          avatarColor: meta?.avatarColor || target.avatarColor,
                          callType: 'audio',
                          roomContext: { roomId: activeRoom.id, roomName: activeRoom.name, isDirect: false },
                        });
                      } else {
                        setGroupCallPickerMode((prev) => (prev === 'audio' ? null : 'audio'));
                      }
                    }}
                    title={pick('Gọi thoại thành viên trong phòng', 'Call a room member', '语音呼叫群成员')}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center active:scale-95 transition-all cursor-pointer disabled:opacity-40 ${
                      groupCallPickerMode === 'audio'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : 'bg-slate-900 hover:bg-emerald-600/20 text-slate-300 hover:text-emerald-400 border-slate-800 hover:border-emerald-500/40'
                    }`}
                  >
                    <Phone className="w-4 h-4 text-emerald-400" />
                  </button>
                  <button
                    type="button"
                    disabled={callStatus !== 'idle'}
                    onClick={() => {
                      const others = (activeRoom.members || []).filter((m) => m.uid && m.uid !== currentUser?.uid);
                      if (others.length === 1) {
                        const target = others[0];
                        const meta = memberMetaMap[target.uid];
                        void startCall({
                          targetUid: target.uid,
                          displayName: meta?.displayName || target.displayName || memberNamesMap[target.uid] || 'Member',
                          avatarUrl: meta?.avatarUrl || target.customAvatarUrl,
                          avatarColor: meta?.avatarColor || target.avatarColor,
                          callType: 'video',
                          roomContext: { roomId: activeRoom.id, roomName: activeRoom.name, isDirect: false },
                        });
                      } else {
                        setGroupCallPickerMode((prev) => (prev === 'video' ? null : 'video'));
                      }
                    }}
                    title={pick('Gọi video thành viên trong phòng', 'Video call a room member', '视频呼叫群成员')}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center active:scale-95 transition-all cursor-pointer disabled:opacity-40 ${
                      groupCallPickerMode === 'video'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                        : 'bg-slate-900 hover:bg-sky-600/20 text-slate-300 hover:text-sky-400 border-slate-800 hover:border-sky-500/40'
                    }`}
                  >
                    <Video className="w-4 h-4 text-sky-400" />
                  </button>
                </>
              )}

              {groupCallPickerMode && !activeRoom.isDirect && (
                <div className="clsend-pop-in absolute right-0 top-10 z-50 w-64 rounded-2xl bg-[#0e1627] border border-slate-700/80 shadow-2xl p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between px-1.5 pb-1 border-b border-slate-800">
                    <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                      {groupCallPickerMode === 'video' ? <Video className="w-3.5 h-3.5 text-sky-400" /> : <Phone className="w-3.5 h-3.5 text-emerald-400" />}
                      {groupCallPickerMode === 'video'
                        ? pick('Chọn người gọi video', 'Pick member for video call', '选择视频通话成员')
                        : pick('Chọn người gọi thoại', 'Pick member for voice call', '选择语音通话成员')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGroupCallPickerMode(null)}
                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    {(activeRoom.members || [])
                      .filter((m) => m.uid && m.uid !== currentUser?.uid)
                      .map((m) => {
                        const meta = memberMetaMap[m.uid];
                        const name = meta?.displayName || m.displayName || memberNamesMap[m.uid] || 'Member';
                        const avatar = meta?.avatarUrl || m.customAvatarUrl;
                        const color = meta?.avatarColor || m.avatarColor || '#10B981';
                        return (
                          <button
                            key={m.uid}
                            type="button"
                            onClick={() => {
                              const mode = groupCallPickerMode;
                              setGroupCallPickerMode(null);
                              void startCall({
                                targetUid: m.uid,
                                displayName: name,
                                avatarUrl: avatar,
                                avatarColor: color,
                                callType: mode,
                                roomContext: { roomId: activeRoom.id, roomName: activeRoom.name, isDirect: false },
                              });
                            }}
                            className="w-full px-2 py-1.5 rounded-xl hover:bg-slate-800/90 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 overflow-hidden relative"
                                style={{ backgroundColor: color }}
                              >
                                <span>{name.charAt(0).toUpperCase()}</span>
                                {avatar && <img src={avatar} alt={name} className="absolute inset-0 w-full h-full object-cover" />}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-white truncate">{name}</p>
                                <p className="text-[10px] text-slate-400">
                                  {meta?.isOnline ? pick('Đang hoạt động', 'Online', '在线') : pick('Ngoại tuyến', 'Offline', '离线')}
                                </p>
                              </div>
                            </div>
                            {groupCallPickerMode === 'video' ? (
                              <Video className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            ) : (
                              <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              <button
                id="room-report-btn"
                type="button"
                onClick={() => setShowRoomReportModal(true)}
                title={pick("Báo cáo vi phạm phòng chat / Gửi phản hồi tới DEV", "Report room violation / Send report to DEV", "举报聊天室违规 / 向 DEV 发送反馈")}
                className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 border border-slate-800 hover:border-rose-500/40 flex items-center justify-center active:scale-95 transition-all group cursor-pointer"
              >
                <Flag className="w-4 h-4 text-rose-400 group-hover:scale-110 transition-transform" />
              </button>

              <button
                id="room-info-i-btn"
                type="button"
                onClick={() => setShowRoomDetails((prev) => !prev)}
                title={pick("Thông tin hội thoại (thanh bên phải)", "Conversation info (right sidebar)", "会话信息（右侧栏）")}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center active:scale-95 transition-all group cursor-pointer ${
                  showRoomDetails
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                    : 'bg-slate-900 hover:bg-emerald-600/20 text-slate-300 hover:text-emerald-400 border-slate-800 hover:border-emerald-500/40'
                }`}
              >
                <span className="font-serif italic font-bold text-sm text-emerald-400 group-hover:scale-110 transition-transform">
                  i
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Message Feed */}
        <div className="flex-1 min-h-0 relative flex flex-col">
          {!isElectronApp() && notifPermission === 'default' && !notifBannerDismissed && (
            <div className="px-3 sm:px-5 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-xs text-slate-200 truncate">
                  {pick(
                    'Bật thông báo góc màn hình để nhận tin nhắn mới ngay cả khi bạn đang xem tab khác.',
                    'Enable desktop notifications to get alerts even when viewing another browser tab.',
                    '开启桌面通知，即使切换至其他标签页也能实时收到消息提醒。'
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const perm = await requestNotificationPermission();
                    setNotifPermission(perm);
                    if (perm === 'granted') {
                      sendDesktopMessageNotification({
                        senderName: 'ClSend',
                        text: pick(
                          'Đã bật thông báo nổi ở góc màn hình khi xem tab khác.',
                          'Desktop corner notifications are now enabled.',
                          '桌面右下角通知已成功开启。'
                        ),
                      });
                    }
                  }}
                  className="px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {pick('Bật thông báo', 'Enable alerts', '开启通知')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismissNotificationBanner();
                    setNotifBannerDismissed(true);
                  }}
                  title={pick('Ẩn', 'Dismiss', '关闭')}
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          <div 
            ref={chatContainerRef}
            onScroll={handleScrollChat}
            onWheel={(e) => handleChatUserInteraction(e.deltaY)}
            onTouchMove={() => handleChatUserInteraction()}
            className="flex-1 chat-scroll-container px-3 sm:px-5 py-3"
          >
            {isActiveRoomWaitingDM && activeDmPeerUid ? (
              <div className="h-full min-h-[280px] flex items-center justify-center p-4">
                <div className="clsend-modal-enter w-full max-w-md rounded-3xl bg-slate-950/85 border border-slate-800 p-6 text-center space-y-4 shadow-xl">
                  <div
                    className="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-white font-bold text-xl border border-white/10 overflow-hidden"
                    style={{ backgroundColor: activeDmPeer?.avatarColor || '#10b981' }}
                  >
                    {activeDmPeer?.avatarUrl ? (
                      <img src={activeDmPeer.avatarUrl} alt={activeDmPeer.displayName} className="w-full h-full object-cover" />
                    ) : (
                      <span>{(activeDmPeer?.displayName || 'U').charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-white">
                      {activeDmPeer?.displayName || pick('Người dùng mới', 'New user', '新用户')}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {pick('Kết bạn để hiển thị tin nhắn.', 'Accept friendship to show messages.', '成为好友后即可显示消息。')}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser?.uid) return;
                        declineOrCancelFriendship(db, currentUser.uid, activeDmPeerUid);
                        writeChatUserPreferences(currentUser.uid, (prev) => ({
                          ...prev,
                          hiddenRoomIds: prev.hiddenRoomIds.includes(activeRoomId)
                            ? prev.hiddenRoomIds
                            : [...prev.hiddenRoomIds, activeRoomId],
                        }));
                        selectRoom(PUBLIC_ANNOUNCEMENT_ROOM_ID);
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {pick('Bỏ qua', 'Ignore', '忽略')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!currentUser?.uid) return;
                        await acceptFriendRequest(db, currentUser.uid, activeDmPeerUid);
                        writeChatUserPreferences(currentUser.uid, (prev) => ({
                          ...prev,
                          hiddenRoomIds: prev.hiddenRoomIds.filter((id) => id !== activeRoomId),
                        }));
                      }}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{pick('Kết bạn', 'Add Friend', '同意好友')}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div key={activeRoomId} ref={feedContentRef} className={`clsend-enter space-y-3 ${activeRoom?.blockExternalShare ? 'select-none' : ''}`}>
                <ChatMessageFeed
                  visibleMessages={visibleMessages}
                  isLoadingOlder={isLoadingOlder}
                  hasMoreOlder={effectiveHasMoreOlder}
                  isInitialLoadingMessages={isInitialLoadingMessages}
                  activeRoomId={activeRoomId}
                  activeRoom={activeRoom}
                  currentUserUid={currentUser?.uid}
                  currentUserEmail={currentUser?.email}
                  currentUserPhotoURL={currentUser?.photoURL}
                  userProfileDisplayName={userProfile?.displayName}
                  userProfileAvatarUrl={userProfile?.customAvatarUrl}
                  userProfileAvatarColor={userProfile?.avatarColor}
                  userProfileIsWebAdmin={userProfile?.isWebAdmin}
                  userProfileEquippedBadgeId={userProfile?.equippedBadgeId}
                  settingsAvatarUrl={settings?.customAvatarUrl}
                  settingsAvatarColor={settings?.avatarColor}
                  settingsEquippedBadgeId={settings?.equippedBadgeId}
                  memberMetaMap={memberMetaMap}
                  memberNamesMap={memberNamesMap}
                  roomMediaGalleryRef={roomMediaGalleryRef}
                  currentLang={currentLang}
                  roomTranslationEnabled={Boolean(chatPrefs.roomTranslationByRoom?.[activeRoomId]?.enabled)}
                  roomTranslationLang={normalizeLanguageCode(chatPrefs.roomTranslationByRoom?.[activeRoomId]?.targetLang || messageLang)}
                  t={t}
                  onLoadOlder={onLoadOlderStable}
                  onDeleteMessage={onDeleteMessageStable}
                  onReportMessage={onReportMessageStable}
                  onOpenSelfDestruct={onOpenSelfDestructStable}
                  onOpenUserProfile={onOpenUserProfileStable}
                  dmFriendship={activeDmPeerUid ? friendshipState.byPeerUid[activeDmPeerUid] || null : null}
                  isDmFriend={Boolean(activeDmPeerUid && friendshipState.acceptedFriendUids.has(activeDmPeerUid))}
                />
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Discord / Zalo / Messenger Quick Jump to Bottom / New Message Pill (Outside scroll container to avoid sticky blur repaints) */}
          {(showScrollBottomBtn || isScrolledUpFar || unreadNewCount > 0) && (
            <button
              id="scroll-to-bottom-btn"
              type="button"
              onClick={() => scrollToBottom(true)}
              className={`absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3.5 py-2 rounded-full border shadow-xl text-xs font-semibold transition-colors z-20 cursor-pointer ${
                unreadNewCount > 0 || showScrollBottomBtn
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400/60'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border-slate-700'
              }`}
              title={pick("Cuộn xuống tin nhắn mới nhất", "Scroll to latest messages", "滚动到最新消息")}
            >
              <ChevronDown className={`w-4 h-4 ${unreadNewCount > 0 || showScrollBottomBtn ? 'text-white' : 'text-emerald-400'}`} />
              <span>
                {unreadNewCount > 0
                  ? pick('{count} tin nhắn mới', '{count} new message(s)', '{count} 条新消息').replace('{count}', String(unreadNewCount))
                  : showScrollBottomBtn
                  ? pick('Tin nhắn mới nhất', 'Latest messages', '最新消息')
                  : pick('Xuống cuối', 'Jump to bottom', '回到底部')}
              </span>
            </button>
          )}
        </div>

        {/* Multiple File/Image Preview Bar directly above input with live upload progress */}
        {attachments.length > 0 && (() => {
          const uploadingCount = attachments.filter((a) => a.isUploading).length;
          return (
            <div className="px-4 py-3 bg-slate-950/95 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5 tabular-nums">
                  {uploadingCount > 0 ? (
                    <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  <span>
                    {pick('Đã chọn {count} ảnh/tệp ({size})', 'Selected {count} file(s) ({size})', '已选择 {count} 个文件（{size}）')
                      .replace('{count}', String(attachments.length))
                      .replace('{size}', formatFileSize(attachments.reduce((acc, cur) => acc + cur.size, 0)))}
                  </span>
                  {uploadingCount > 0 && (
                    <span className="text-emerald-400 font-medium">
                      · {pick('Đang tải {count} tệp...', 'Uploading {count}...', '正在上传 {count} 个...').replace('{count}', String(uploadingCount))}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    attachments.forEach((att) => {
                      if (att.clientId) cancelledUploadClientIdsRef.current.add(att.clientId);
                    });
                    setAttachments([]);
                  }}
                  className="text-xs text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                >
                  {pick('Xóa tất cả', 'Clear all', '全部清除')}
                </button>
              </div>

              {/* Horizontal Scrollable Thumbnails + Per-file Progress Bar */}
              <div className="flex items-center gap-3 overflow-x-auto pb-1 pt-0.5">
                {attachments.map((att, idx) => {
                  const isImg = isImageFile(att);
                  const isVid = isVideoFile(att);
                  const viewUrl = att.url
                    ? (att.url.includes('/api/telegram/download')
                        ? (att.url.includes('inline=true') ? att.url : `${att.url}${att.url.includes('?') ? '&' : '?'}inline=true`)
                        : att.url.replace('/api/files/download/', '/api/files/view/'))
                    : '';
                  const displaySrc = resolveApiUrl(att.data || viewUrl);
                  const pct = Math.max(0, Math.min(100, Math.round(att.uploadProgress ?? (att.isUploading ? 0 : 100))));
                  return (
                    <div
                      key={att.clientId || idx}
                      className="relative group shrink-0 w-24 h-24 rounded-xl overflow-hidden bg-slate-900 border border-emerald-500/40 shadow-md flex items-center justify-center"
                    >
                      {isImg && displaySrc ? (
                        <img
                          src={displaySrc}
                          alt={att.name}
                          className={`w-full h-full object-cover ${att.isUploading ? 'opacity-75' : ''}`}
                        />
                      ) : isVid ? (
                        <div className="w-full h-full flex flex-col items-center justify-center p-1.5 text-center bg-slate-900/90 text-emerald-400">
                          <Film className="w-6 h-6 text-emerald-400 mb-1" />
                          <span className="text-[10px] text-slate-300 truncate w-full px-1 font-medium">{att.name}</span>
                        </div>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-1.5 text-center bg-slate-900">
                          <FileDocIcon fileName={att.name} mimeType={att.type} size="sm" />
                          <span className="text-[10px] text-slate-300 truncate w-full px-1 mt-1 font-medium">{att.name}</span>
                        </div>
                      )}

                      {att.isUploading && (
                        <div className="absolute inset-x-0 bottom-0 p-1.5 bg-slate-950/90 border-t border-white/10 space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-mono font-bold text-emerald-300 tabular-nums">
                            <span>{pick('Đang tải', 'Uploading', '上传中')}</span>
                            <span>{pct}%</span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full w-full bg-emerald-400 origin-left transition-transform duration-150 ease-out"
                              style={{ transform: `scaleX(${Math.max(0.04, pct / 100)})` }}
                            />
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(idx)}
                        title={pick("Xóa tệp này", "Remove this file", "移除此文件")}
                        className="absolute top-1 right-1 p-1 rounded-full bg-slate-950/85 hover:bg-rose-600 text-white transition-colors cursor-pointer z-10"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Moderation Warning Toast/Banner */}
        {moderationWarning && (() => {
          const isSevereBlock =
            moderationWarning.includes('🚫') ||
            moderationWarning.includes('18+') ||
            moderationWarning.includes('khiêu dâm') ||
            moderationWarning.toLowerCase().includes('explicit') ||
            moderationWarning.toLowerCase().includes('nsfw') ||
            moderationWarning.includes('色情');
          return (
            <div className={`mx-4 mb-2 p-3 rounded-xl text-xs sm:text-sm flex items-center justify-between gap-3 animate-in fade-in duration-200 shadow-xl ${
              isSevereBlock
                ? 'bg-rose-950/95 border border-rose-500/80 text-rose-100'
                : 'bg-[#020712] border border-[#1e3a5f] text-cyan-300 italic'
            }`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  isSevereBlock
                    ? 'bg-rose-500/25 border border-rose-400/50 animate-pulse'
                    : 'bg-cyan-500/20 border border-cyan-500/30'
                }`}>
                  {isSevereBlock ? (
                    <ShieldAlert className="w-4 h-4 text-rose-300" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-cyan-300" />
                  )}
                </div>
                <div className="min-w-0">
                  {isSevereBlock && (
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300 mb-0.5">
                      {pick('Cảnh báo kiểm duyệt nội dung 18+ (Ảnh / Video)', '18+ Content Moderation Warning (Image / Video)', '18+ 内容审核警告（图片 / 视频）')}
                    </div>
                  )}
                  <span className={`font-sans leading-relaxed break-words ${isSevereBlock ? 'text-rose-100 font-medium' : 'italic text-cyan-300'}`}>
                    {moderationWarning}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModerationWarning(null)}
                className={`p-1 rounded-lg shrink-0 transition-colors ${
                  isSevereBlock ? 'hover:bg-rose-500/30 text-rose-300 hover:text-white' : 'hover:bg-cyan-500/20 text-slate-400 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })()}

        {/* Self-Destruct Active Indicator Banner */}
        {selfDestructMode !== 'off' && (
          <div className="mx-4 mb-2 px-3.5 py-2 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-200 text-xs flex items-center justify-between animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400 animate-pulse" />
              <span>
                {pick('Chế độ Ảnh tự hủy đang bật:', 'Self-destruct image mode enabled:', '阅后即焚图片模式已开启：')}{' '}
                <strong className="text-orange-300">
                  {selfDestructMode === 'view_once'
                    ? pick('Xem 1 lần rồi biến mất vĩnh viễn', 'View once then disappear permanently', '仅限查看 1 次后永久销毁')
                    : selfDestructMode === '10s'
                    ? pick('Tự tiêu hủy sau 10 giây', 'Auto-destruct after 10 seconds', '10 秒后自动销毁')
                    : pick('Tự tiêu hủy sau 30 giây', 'Auto-destruct after 30 seconds', '30 秒后自动销毁')}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelfDestructMode('off')}
              className="text-orange-400 hover:text-white font-semibold underline text-xs"
            >
              {pick('Tắt tự hủy', 'Disable self-destruct', '关闭阅后即焚')}
            </button>
          </div>
        )}

        {/* Input Bar (or Read-Only Notice for non-DEV users inside ClSend <Announcements>) */}
        <div className="border-t border-slate-800 bg-slate-950/80 shrink-0">
          {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email) ? (
            <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-950/90">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-100 truncate">
                    {pick(
                      'Kênh thông báo chính thức từ ClSend (Chỉ đọc)',
                      'Official ClSend Announcement Channel (Read-Only)',
                      'ClSend 官方更新公告频道（只读）'
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    {pick(
                      'Chỉ Nhà phát triển (DEV) mới có quyền đăng thông báo cập nhật lớn/nhỏ trong kênh này.',
                      'Only Developers (DEV) can post major/minor update announcements in this channel.',
                      '仅开发者 (DEV) 可在此频道发布大/小版本更新公告。'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('chat.new_room')}</span>
              </button>
            </div>
          ) : (
            <>
              {isDevUser(currentUser?.email) && (
                <div className="flex items-center gap-1.5 px-3 py-1 text-[10px] sm:text-[11px] text-amber-300 bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-transparent border-b border-amber-500/25 font-medium flex-wrap">
                  <Crown className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                  <span>{pick('Gửi tin với tư cách:', 'Sending as:', '发送身份：')}</span>
                  <span className="font-bold text-amber-200">
                    {(userProfile?.displayName || currentUser?.displayName || settings.deviceName || 'Admin').trim()} (DEV)
                  </span>
                  {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
                    <div className="flex items-center gap-1 ml-auto flex-wrap">
                      <button
                        type="button"
                        onClick={() => setAnnouncementUpdateLevel('major')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                          announcementUpdateLevel === 'major'
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-sm'
                            : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-amber-300'
                        }`}
                      >
                        <Rocket className="w-3 h-3" />
                        <span>{pick('Cập nhật lớn', 'Major Update', '重大更新')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnnouncementUpdateLevel('minor')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                          announcementUpdateLevel === 'minor'
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200 shadow-sm'
                            : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-sky-300'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{pick('Cập nhật nhỏ', 'Minor Update', '小版本更新')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnnouncementUpdateLevel('info')}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                          announcementUpdateLevel === 'info'
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-sm'
                            : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-emerald-300'
                        }`}
                      >
                        <Megaphone className="w-3 h-3" />
                        <span>{pick('Thông báo', 'Notice', '公告')}</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] font-mono font-bold text-amber-300/90 ml-auto">
                      {pick('DEV Chính Chủ', 'Official DEV', '官方 DEV')}
                    </span>
                  )}
                </div>
              )}

              <div className="px-2.5 py-2 sm:px-3 sm:py-2 space-y-1.5 relative">
                {/* Desktop GIF Shelf Popover */}
                {isGifPickerOpen && currentUser?.uid && (
                  <div className="absolute bottom-full left-2 sm:left-3 mb-2 z-50">
                    <ChatGifPicker
                      isOpen={isGifPickerOpen}
                      onClose={() => setIsGifPickerOpen(false)}
                      userId={currentUser.uid}
                      isPublicRoom={activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID || (activeRoom && activeRoom.isPrivate !== true)}
                      onSendGif={handleSendGif}
                      variant="popover"
                    />
                  </div>
                )}

                {/* Typing Indicator & Character Count */}
                {inputText.trim().length > 0 && (
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                      <span className="flex items-center gap-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce [animation-delay:-0.3s]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce [animation-delay:-0.15s]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" />
                      </span>
                      <span className="italic">{t('chat.composing')}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {inputText.length} {currentLang === 'en' ? (inputText.length === 1 ? 'character' : 'characters') : t('chat.characters')}
                    </span>
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="flex items-end gap-1.5 sm:gap-2">
                  {/* Hidden general file input (multiple enabled) */}
                  <input
                    type="file"
                    multiple
                    ref={fileInputRef}
                    onChange={async (e) => {
                      const inputEl = e.currentTarget;
                      const picked = inputEl.files ? Array.from(inputEl.files) : [];
                      if (picked.length > 0) await processAndAttachFiles(picked);
                      inputEl.value = '';
                    }}
                    className="hidden"
                  />
                  
                  {/* Hidden dedicated image input (supports phone photos, iPhone HEIC/HEIF, RAW) */}
                  <input
                    type="file"
                    multiple
                    accept="image/*,.heic,.heif,.dng,.raw"
                    ref={imageInputRef}
                    onChange={async (e) => {
                      const inputEl = e.currentTarget;
                      const picked = inputEl.files ? Array.from(inputEl.files) : [];
                      if (picked.length > 0) await processAndAttachFiles(picked);
                      inputEl.value = '';
                    }}
                    className="hidden"
                  />

                  {/* Hidden dedicated video input (MP4, WebM, MOV, MKV, AVI, etc.) */}
                  <input
                    type="file"
                    multiple
                    accept="video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v,.3gp,.flv,.wmv,.ts,.ogv"
                    ref={videoInputRef}
                    onChange={async (e) => {
                      const inputEl = e.currentTarget;
                      const picked = inputEl.files ? Array.from(inputEl.files) : [];
                      if (picked.length > 0) await processAndAttachFiles(picked);
                      inputEl.value = '';
                    }}
                    className="hidden"
                  />

                  {/* Quick Image Picker Button */}
                  <button
                    id="attach-image-btn"
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    title={pick("Chọn một hoặc nhiều ảnh để gửi (hỗ trợ tới 250MB hoặc kéo thả / dán Ctrl+V)", "Select one or more images to send (up to 250MB, or drag & drop / paste)", "选择一张或多张图片发送（最高 250MB，支持拖放或粘贴）")}
                    className="p-2 sm:p-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-emerald-400 border border-slate-700 transition-colors shrink-0"
                  >
                    <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  {/* Dedicated Video Picker Button */}
                  <button
                    id="attach-video-btn"
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    title={pick("Chọn một hoặc nhiều video để gửi (hỗ trợ MP4, WebM, MOV, MKV... lên tới 2GB)", "Select one or more videos to send (MP4, WebM, MOV, MKV... up to 2GB)", "选择一个或多个视频发送（支持 MP4、WebM、MOV、MKV 等，最高 2GB）")}
                    className="p-2 sm:p-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-emerald-400 border border-slate-700 transition-colors shrink-0"
                  >
                    <Film className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  {/* General File Attachment Button */}
                  <button
                    id="attach-file-btn"
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title={pickLang(currentLang, "Đính kèm tệp tin từ máy tính / điện thoại (tài liệu, ZIP, ứng dụng...)", "Attach files from computer / phone (up to 2GB)", "从电脑/手机添加附件（最高 2GB）")}
                    className="p-2 sm:p-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 transition-colors shrink-0 cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  {/* Cloud Drive File Picker Button */}
                  <button
                    id="attach-cloud-btn"
                    type="button"
                    onClick={() => setIsCloudPickerOpen(true)}
                    title={pickLang(currentLang, "Chọn tệp từ Kho Cloud (gửi ngay không tốn dung lượng upload)", "Attach files from Cloud Drive (zero upload bandwidth)", "从云盘选择文件（免上传流量秒发）")}
                    className="p-2 sm:p-2.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-sky-400 border border-slate-700 hover:border-sky-500/40 transition-all shrink-0 cursor-pointer group"
                  >
                    <Cloud className="w-4 h-4 sm:w-5 sm:h-5 text-sky-400 group-hover:scale-110 transition-transform" />
                  </button>

                  {/* User GIF Shelf Button */}
                  <button
                    id="attach-gif-btn"
                    type="button"
                    onClick={() => setIsGifPickerOpen((prev) => !prev)}
                    title={pick("Mở kho ảnh GIF của bạn — Tải GIF lên và bấm để gửi ngay", "Open your GIF shelf — Upload GIFs and tap to send", "打开你的 GIF 库 — 上传 GIF 并点击发送")}
                    className={`px-2.5 py-2 sm:py-2.5 rounded-xl border text-[11px] font-mono font-extrabold transition-all shrink-0 cursor-pointer whitespace-nowrap ${
                      isGifPickerOpen
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-slate-800 hover:bg-slate-750 border-slate-700 hover:border-emerald-500/40 text-emerald-400 hover:text-emerald-300'
                    }`}
                  >
                    GIF
                  </button>

                  {/* Smart Rich Input with WYSIWYG Bold / Italic / Code & Gliding Neon Caret */}
                  <div className="flex-1 relative min-w-0">
                    <RichChatInput
                      id="chat-message-input"
                      ref={richInputRef}
                      value={inputText}
                      onChange={(md, _plain) => {
                        setInputText(md);
                        if (draftSaveTimerRef.current !== null) {
                          window.clearTimeout(draftSaveTimerRef.current);
                        }
                        const targetRoom = activeRoomId;
                        draftSaveTimerRef.current = window.setTimeout(() => {
                          draftSaveTimerRef.current = null;
                          try {
                            if (md.trim()) {
                              localStorage.setItem(`cloudsend_chat_draft_${targetRoom}`, md);
                            } else {
                              localStorage.removeItem(`cloudsend_chat_draft_${targetRoom}`);
                            }
                          } catch {}
                        }, 350);
                      }}
                      onSend={(text) => handleSendMessage(undefined, text)}
                      onPasteFiles={processAndAttachFiles}
                      onSelectionChange={setHasSelection}
                      onFormatNotice={(notice) => {
                        setFormatNotice(notice);
                        setTimeout(() => setFormatNotice(null), 2500);
                      }}
                      enterKeyMode={enterKeyMode}
                      disabled={false}
                      placeholder={
                        activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                          ? pick('Đăng thông báo cập nhật mới...', 'Post a new update announcement...', '发布新版本更新公告...')
                          : t('chat.placeholder')
                      }
                      className="smooth-input"
                    />
                  </div>

                  {/* Send Button (INP Optimized < 16ms - Enabled even while attachments are still uploading) */}
                  <button
                    id="send-message-btn"
                    type="submit"
                    disabled={!inputText.trim() && attachments.length === 0}
                    className="p-2 sm:p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white will-change-transform transform-gpu select-none transition-transform duration-75 ease-out active:scale-95 active:opacity-90 shadow-md shrink-0 cursor-pointer"
                    style={{ transform: 'translateZ(0)', contain: 'layout paint' }}
                    title={t('chat.send_btn')}
                  >
                    <Send className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>

      <ChatRoomModals
        db={db}
        currentUser={currentUser}
        userProfile={userProfile}
        settings={settings}
        showRoomDetails={showRoomDetails}
        onCloseRoomDetails={() => setShowRoomDetails(false)}
        activeRoom={activeRoom}
        rooms={rooms}
        visibleMessages={visibleMessages}
        messagesCount={messages.length}
        memberMetaMap={memberMetaMap}
        memberNamesMap={memberNamesMap}
        onSelectRoom={selectRoom}
        onStartDirectMessage={handleStartDirectMessage}
        onOpenUserProfileStable={onOpenUserProfileStable}
        onOpenRoomReportModal={() => setShowRoomReportModal(true)}
        onResetToPublicRoom={() => setActiveRoomId('public-relay-lounge')}
        showCreateModal={showCreateModal}
        onCloseCreateModal={() => setShowCreateModal(false)}
        knownUsersDirectory={knownUsersDirectory}
        acceptedFriendUids={friendshipState.acceptedFriendUids}
        dmNicknames={chatPrefs.dmNicknames}
        onSetMobileTabChat={() => setMobileTab('chat')}
        showNewDmModal={showNewDmModal}
        onCloseNewDmModal={() => setShowNewDmModal(false)}
        dmDirectorySearch={dmDirectorySearch}
        onChangeDmDirectorySearch={setDmDirectorySearch}
        activeDestructMessage={activeDestructMessage}
        onCloseActiveDestruct={() => setActiveDestructMessage(null)}
        onDeleteMessage={handleDeleteMessage}
        showRules={showRules}
        onCloseRules={() => setShowRules(false)}
        reportingMessage={reportingMessage}
        onCloseReportingMessage={() => setReportingMessage(null)}
        showRoomReportModal={showRoomReportModal}
        onCloseRoomReportModal={() => setShowRoomReportModal(false)}
        viewingZoomImage={viewingZoomImage}
        onCloseViewingZoomImage={() => setViewingZoomImage(null)}
        selectedProfileUser={selectedProfileUser}
        profileAnchor={profileAnchor}
        onCloseSelectedProfileUser={() => {
          setSelectedProfileUser(null);
          setProfileAnchor(null);
        }}
        showResetServerModal={showResetServerModal}
        onCloseResetServerModal={() => setShowResetServerModal(false)}
        isCloudPickerOpen={isCloudPickerOpen}
        onCloseCloudPicker={() => setIsCloudPickerOpen(false)}
        onCloudFilesSelected={handleCloudFilesSelected}
        attachments={attachments}
      />
    </div>
  );
};

export const ChatRoomView = React.memo(ChatRoomViewComponent);
