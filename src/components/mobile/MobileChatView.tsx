import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { yieldToMain } from '../../utils/scheduler';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, pickLang, getLocaleTag, normalizeLanguageCode } from '../../context/LanguageContext';
import { db } from '../../supabase/config';
import { isFirestoreQuotaCooldownActive, markFirestoreWriteError } from '../../utils/firestoreQuota';
import {
  collection,
  query,
  orderBy,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  where,
  serverTimestamp
} from '../../supabase/firestoreCompat';
import { ChatAttachment, ChatMessage, ChatRoom, CloudDriveFile, RoomMember } from '../../types';
import {
  getCachedRoomMessages,
  setCachedRoomMessages,
  removeCachedRoomMessage,
} from '../../utils/chatMessageCache';
import {
  Send,
  Image as ImageIcon,
  Camera,
  Paperclip,
  ShieldAlert,
  Loader2,
  Sparkles,
  ArrowDown,
  X,
  ChevronLeft,
  Info,
  Lock,
  Plus,
  MessagesSquare,
  Crown,
  Zap,
  Clipboard,
  AlertTriangle,
  Video,
  Cloud,
  Megaphone,
  Rocket,
  MessageCircle,
  UserPlus,
  Shield,
  Bell,
  Phone
} from 'lucide-react';
import { useCall } from '../../context/CallContext';
import { uploadFileToServer, ensureReadableFileSnapshot, isImageFile, isVideoFile, isGifFile, generateImageThumbnail, compressImageForDirectTransfer, extractVideoModerationFrames, fileToBase64, createClientFallbackFileInfo } from '../../utils/fileUpload';
import { formatFileSize } from '../../utils/device';
import { wrapSecureBase64Message, unwrapSecureBase64Message } from '../../utils/base64Security';
import { playSendSound, playChatSendSound, playChatReceiveSound, playReceiveSound, playDeleteSound, playShieldAlertSound } from '../../utils/sound';
import { cleanFirestoreObject } from '../../utils/firestoreClean';
import { censorProfanity, moderateUploadedImage, moderateUploadedVideo, deleteServerUploadedFile } from '../../utils/moderation';
import { inspectFileSecurity } from '../../utils/fileSecurity';
import { checkContentWithAI } from '../../utils/aiModeration';
import { isDevUser, autoPruneWeeklyMessages } from '../../utils/devModeration';
import { extractRoomMediaFromMessages } from '../../utils/mediaViewerSession';
import { UserGifItem } from '../../utils/gifLibrary';
import { resolveEffectiveBadge } from '../../utils/badges';
import { trackAchievementActivity } from '../../utils/achievements';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  getAnnouncementRoomTitle,
  getAnnouncementRoomDesc,
} from '../../utils/announcements';
import { notifyScrolling } from '../../utils/scrollPerformance';
import {
  getRoomScrollMemory,
  setRoomScrollMemory,
  captureContainerScrollSnapshot,
  applyContainerScrollSnapshot,
  RoomScrollSnapshot,
} from '../../utils/chatScrollMemory';
import {
  useChatUserPreferences,
  resolveDirectPeer,
  openOrCreateDirectRoom,
  writeChatUserPreferences,
  DirectPeerInput,
} from '../../utils/chatPreferences';
import {
  subscribeUserFriendships,
  acceptFriendRequest,
  declineOrCancelFriendship,
  getDirectRoomPeerUid,
  isWaitingDirectRoom,
  type FriendshipRecord,
  type FriendshipSnapshotState,
} from '../../utils/friends';
import { triggerIncomingChatMessageNotification } from '../../utils/tabNotification';
import { isChatMessageNotificationEnabled } from '../../utils/notificationPrefs';
import {
  sendDesktopMessageNotification,
  requestNotificationPermission,
  getDesktopNotificationPermission,
  isElectronApp,
  isNotificationBannerDismissed,
  dismissNotificationBanner,
  DESKTOP_NOTIFY_CHANGE_EVENT,
  DesktopNotificationPermissionState,
} from '../../utils/desktopNotification';
import {
  MobileChatMessageFeed,
  MobileMemberMetaEntry,
  mergeMobileNamesMapIfChanged,
  mergeMobileMetaMapIfChanged,
} from './chat/MobileChatMessageFeed';
import { MobileChatModals, MobileNewDmModal } from './chat/MobileChatModals';
import { MobileRoomsListView } from './chat/MobileRoomsListView';
import {
  PRESENCE_TTL_MS,
  getPresenceTimestampMs,
  isPeerCurrentlyOnline,
  parseLastSeenMs,
  formatOfflineDuration,
} from '../../utils/presence';

export const MobileChatView: React.FC = () => {
  const { currentUser, userProfile, settings } = useAuth();
  const { startCall, callStatus } = useCall();
  const { t, currentLang, messageLang } = useLanguage();
  const pick = <T = string,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);
  const [groupCallPickerMode, setGroupCallPickerMode] = useState<'audio' | 'video' | null>(null);
  
  // Room navigation state: 'rooms_list' | 'chat_feed'
  const [viewMode, setViewMode] = useState<'rooms_list' | 'chat_feed'>('chat_feed');
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>('public-relay-lounge');
  // Message state: today & yesterday loaded by default, older messages loaded when scrolling up
  const [recentMessages, setRecentMessages] = useState<ChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [memberMetaMap, setMemberMetaMap] = useState<Record<string, MobileMemberMetaEntry>>({});
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setPresenceNowMs(Date.now());
    }, 5_000);
    return () => clearInterval(timer);
  }, []);

  const messages = React.useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of olderMessages) map.set(m.id, m);
    for (const m of recentMessages) map.set(m.id, m);
    const arr = Array.from(map.values());
    arr.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
    return arr;
  }, [olderMessages, recentMessages]);
  
  // Input & Upload state
  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [announcementUpdateLevel, setAnnouncementUpdateLevel] = useState<'major' | 'minor' | 'info'>('minor');
  const [isDraggingOverChat, setIsDraggingOverChat] = useState(false);
  const [dragDropZone, setDragDropZone] = useState<'feed' | 'composer' | null>(null);
  const pendingUploadPromisesRef = useRef<Map<string, Promise<ChatAttachment | null>>>(new Map());
  const cancelledUploadClientIdsRef = useRef<Set<string>>(new Set());
  const lastReportedPctRef = useRef<Map<string, number>>(new Map());
  const [moderationWarning, setModerationWarning] = useState<string | null>(null);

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

  // Modals & Viewers
  const [showRoomDetails, setShowRoomDetails] = useState(false);
  const [showResetServerModal, setShowResetServerModal] = useState(false);

  // Discord / Zalo / Messenger cursor pagination & instant room cache
  const [isInitialLoadingMessages, setIsInitialLoadingMessages] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [unreadNewCount, setUnreadNewCount] = useState(0);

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
  const soundEnabledRef = useRef(Boolean(settings?.soundEnabled));
  soundEnabledRef.current = Boolean(settings?.soundEnabled);
  const initialMessageIdsRef = useRef<Set<string>>(new Set());
  const roomsRef = useRef<ChatRoom[]>(rooms);
  roomsRef.current = rooms;
  const memberNamesMapRef = useRef<Record<string, string>>({});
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

  const [reportTarget, setReportTarget] = useState<ChatMessage | null>(null);
  const [showRoomReportModal, setShowRoomReportModal] = useState(false);
  const [selectedProfileUser, setSelectedProfileUser] = useState<any | null>(null);
  const [viewingZoomImage, setViewingZoomImage] = useState<{ url: string; name?: string; size?: number } | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const showScrollBottomRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const scrollRafRef = useRef<number | null>(null);
  const lastLoadOlderRef = useRef(0);
  const lastScrollSaveTimeRef = useRef(0);
  const scrollSaveDebounceRef = useRef<number | null>(null);
  const [memberNamesMap, setMemberNamesMap] = useState<Record<string, string>>({});
  memberNamesMapRef.current = memberNamesMap;

  const { prefs: chatPrefs } = useChatUserPreferences(currentUser?.uid);
  const mutedRoomIdsRef = useRef<string[]>([]);
  mutedRoomIdsRef.current = chatPrefs.mutedRoomIds;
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
  const [sidebarFilter, setSidebarFilter] = useState<'all' | 'groups' | 'direct' | 'waiting'>('all');
  const [showHiddenRooms, setShowHiddenRooms] = useState(false);
  const [showNewDmModal, setShowNewDmModal] = useState(false);
  const [dmDirectorySearch, setDmDirectorySearch] = useState('');
  const [knownUsersDirectory, setKnownUsersDirectory] = useState<DirectPeerInput[]>([]);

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

  // Room Create & Join state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [roomSearchQuery, setRoomSearchQuery] = useState('');
  const [isCloudPickerOpen, setIsCloudPickerOpen] = useState(false);
  const [isGifPickerOpen, setIsGifPickerOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const feedContentRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const isFirstLoadRef = useRef(true);
  const attemptedRoomJoinRef = useRef<Set<string>>(new Set());
  const publicRoomEnsuredRef = useRef<boolean>(false);

  const activeRoom = useMemo(() => {
    return rooms.find(r => r.id === activeRoomId) || rooms[0] || {
      id: PUBLIC_ANNOUNCEMENT_ROOM_ID,
      name: getAnnouncementRoomTitle(currentLang),
      code: 'OFFICIAL',
      isPrivate: false,
      avatarColor: '#059669',
      membersCount: 1,
      members: []
    };
  }, [rooms, activeRoomId, currentLang]);

  const persistCurrentRoomScroll = useCallback((roomIdToSave?: string) => {
    const rid = roomIdToSave || activeRoomIdRef.current;
    const el = messagesContainerRef.current;
    if (!rid || !el || el.clientHeight === 0 || el.scrollHeight === 0) return;
    if (pendingRestoreSnapRef.current || isInitialLoadingMessagesRef.current) return;

    const snap = captureContainerScrollSnapshot(el);
    if (snap.mode === 'anchored') {
      setRoomScrollMemory('mobile', rid, {
        ...snap,
        olderMessages: olderMessagesRef.current,
        hasMoreOlder: hasMoreOlderRef.current,
        olderCursorDoc: oldestCursorDocRef.current,
        hasLoadedOlder: hasLoadedOlderHistoryRef.current,
      });
    } else {
      setRoomScrollMemory('mobile', rid, {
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

  useEffect(() => {
    return () => {
      if (scrollSaveDebounceRef.current !== null) {
        window.clearTimeout(scrollSaveDebounceRef.current);
        scrollSaveDebounceRef.current = null;
      }
      persistCurrentRoomScroll(activeRoomIdRef.current);
    };
  }, [persistCurrentRoomScroll]);

  const scrollToBottom = (smooth = true) => {
    setUnreadNewCount(0);
    showScrollBottomRef.current = false;
    setShowScrollBottom(false);
    isNearBottomRef.current = true;
    userScrolledUpRef.current = false;
    activeAnchorGuardRef.current = null;
    anchorGuardUntilRef.current = 0;
    pendingRestoreSnapRef.current = null;
    stickyBottomUntilRef.current = Date.now() + 1200;
    programmaticScrollGuardUntilRef.current = Date.now() + (smooth ? 450 : 180);

    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
      lastScrollTopRef.current = messagesContainerRef.current.scrollHeight;
      setRoomScrollMemory('mobile', activeRoomIdRef.current, {
        mode: 'bottom',
        anchorMessageId: null,
        anchorOffsetTop: 0,
        scrollTop: messagesContainerRef.current.scrollHeight,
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

  // Deterministic layered member cache: self > canonical users/{uid} > presence > stale room.members
  const selfMemberLayerRef = useRef<{ uid: string; entry: MobileMemberMetaEntry } | null>(null);
  const roomMembersLayerRef = useRef<{ names: Record<string, string>; meta: Record<string, MobileMemberMetaEntry> }>({ names: {}, meta: {} });
  const presenceLayerRef = useRef<{ names: Record<string, string>; meta: Record<string, MobileMemberMetaEntry> }>({ names: {}, meta: {} });
  const usersLayerRef = useRef<{ names: Record<string, string>; meta: Record<string, MobileMemberMetaEntry> }>({ names: {}, meta: {} });

  const rebuildMemberMaps = useCallback(() => {
    const names: Record<string, string> = {};
    const meta: Record<string, MobileMemberMetaEntry> = {};

    const applyLayer = (
      layer: { names: Record<string, string>; meta: Record<string, MobileMemberMetaEntry> },
      preserveOnline = false
    ) => {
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

    applyLayer(roomMembersLayerRef.current, false);
    applyLayer(presenceLayerRef.current, false);
    applyLayer(usersLayerRef.current, true);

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

    setMemberNamesMap((prev) => mergeMobileNamesMapIfChanged(prev, names));
    setMemberMetaMap((prev) => mergeMobileMetaMapIfChanged(prev, meta));
  }, []);

  // Keep self & active room members layers synced
  useEffect(() => {
    if (currentUser?.uid) {
      const myName = (userProfile?.displayName || currentUser.displayName || settings?.deviceName || pick('Bạn', 'You', '你')).trim();
      const myIsDev = isDevUser(currentUser.email);
      selfMemberLayerRef.current = {
        uid: currentUser.uid,
        entry: {
          displayName: myName,
          avatarUrl: userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser.photoURL || undefined,
          avatarColor: userProfile?.avatarColor || settings?.avatarColor || '#10b981',
          isDev: myIsDev,
          isWebAdmin: !myIsDev && Boolean(userProfile?.isWebAdmin),
          equippedBadgeId: settings?.equippedBadgeId ?? userProfile?.equippedBadgeId ?? null,
        },
      };
    } else {
      selfMemberLayerRef.current = null;
    }

    const rNames: Record<string, string> = {};
    const rMeta: Record<string, MobileMemberMetaEntry> = {};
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
  }, [currentUser?.uid, currentUser?.displayName, currentUser?.email, currentUser?.photoURL, userProfile?.displayName, userProfile?.customAvatarUrl, userProfile?.avatarColor, userProfile?.isWebAdmin, userProfile?.equippedBadgeId, settings?.deviceName, settings?.customAvatarUrl, settings?.avatarColor, settings?.equippedBadgeId, rooms, activeRoomId, rebuildMemberMaps]);

  // Real-time member display names & avatars synchronization from presence and canonical users collection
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
    const unsubPresence = onSnapshot(presenceRef, (snapshot) => {
      const names: Record<string, string> = {};
      const meta: Record<string, MobileMemberMetaEntry> = {};
      const presDir: DirectPeerInput[] = [];
      const now = Date.now();
      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const uid = data.uid || docSnap.id;
        const displayName = resolveFallbackName(data, uid);
        const avatarUrl = data.customAvatarUrl || data.photoURL || undefined;
        const avatarColor = data.avatarColor || '#10b981';
        const isDev = Boolean(data.isDev || isDevUser(data.email));
        const isWebAdmin = !isDev && Boolean(data.isWebAdmin);

        const peerTime = getPresenceTimestampMs(data);
        const isOnline = peerTime > 0 && Math.abs(now - peerTime) <= PRESENCE_TTL_MS && data.status !== 'offline';

        if (displayName) {
          const item: MobileMemberMetaEntry = {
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
              equippedBadgeId: data.equippedBadgeId ?? null,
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
      console.warn('Mobile presence listener notice:', err);
    });

    const usersRef = collection(db, 'users');
    const unsubUsers = onSnapshot(usersRef, (snapshot) => {
      const names: Record<string, string> = {};
      const meta: Record<string, MobileMemberMetaEntry> = {};
      const directory: DirectPeerInput[] = [];
      snapshot.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const uid = data.uid || docSnap.id;
        const displayName = resolveFallbackName(data, uid);
        const avatarUrl = data.customAvatarUrl || data.photoURL || undefined;
        const avatarColor = data.avatarColor || '#10b981';
        const isDev = Boolean(data.isDev || isDevUser(data.email));
        const isWebAdmin = !isDev && Boolean(data.isWebAdmin);

        if (displayName) {
          const item: MobileMemberMetaEntry = {
            displayName,
            avatarUrl,
            avatarColor,
            isDev,
            isWebAdmin,
            ...(data.equippedBadgeId !== undefined ? { equippedBadgeId: data.equippedBadgeId } : {}),
          };
          names[docSnap.id] = displayName;
          meta[docSnap.id] = item;
          if (data.uid) {
            names[data.uid] = displayName;
            meta[data.uid] = item;
          }
          directory.push({
            uid,
            displayName,
            username: data.username || '',
            email: data.email || '',
            avatarUrl,
            avatarColor,
            deviceName: data.deviceName || '',
            isDev,
            isWebAdmin,
            equippedBadgeId: data.equippedBadgeId ?? null,
          });
        }
      });
      usersDirLayer = directory;
      usersLayerRef.current = { names, meta };
      syncCombinedDirectory();
      rebuildMemberMaps();
    }, (err) => {
      console.warn('Mobile users listener notice:', err);
    });

    return () => {
      unsubPresence();
      unsubUsers();
    };
  }, [rebuildMemberMaps]);

  useEffect(() => {
    const unsub = subscribeUserFriendships(db, currentUser?.uid, setFriendshipState);
    return () => unsub();
  }, [currentUser?.uid]);

  // Listen to available chat rooms
  useEffect(() => {
    if (!currentUser) return;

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
          console.warn('Mobile init public room error:', err);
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

      // Sort so public announcement room is first, then newest
      roomList.sort((a, b) => {
        if (a.id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return -1;
        if (b.id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return 1;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });

      setRooms(roomList);
    }, (err) => {
      console.warn('Mobile rooms listener notice:', err);
    });

    return () => unsubscribe();
  }, [currentUser]);

  // Watch for active room deletion by owner (Auto-redirect to lounge)
  useEffect(() => {
    if (activeRoomId && activeRoomId !== 'public-relay-lounge' && rooms.length > 0) {
      const roomStillExists = rooms.some((r) => r.id === activeRoomId);
      if (!roomStillExists) {
        setActiveRoomId('public-relay-lounge');
        setRecentMessages([]);
        setOlderMessages([]);
      }
    }
  }, [rooms, activeRoomId]);

  // Zero-jump scroll restoration BEFORE paint when prepending older messages
  useLayoutEffect(() => {
    const el = messagesContainerRef.current;
    if (!el || !pendingScrollAnchorRef.current) return;
    programmaticScrollGuardUntilRef.current = Date.now() + 180;
    const heightDiff = el.scrollHeight - pendingScrollAnchorRef.current.prevScrollHeight;
    el.scrollTop = pendingScrollAnchorRef.current.prevScrollTop + heightDiff;
    lastScrollTopRef.current = el.scrollTop;
    pendingScrollAnchorRef.current = null;
  }, [olderMessages]);

  // Restore saved scroll anchor OR snap cleanly to newest messages before paint once feed is mounted & visible
  useLayoutEffect(() => {
    const el = messagesContainerRef.current;
    const snap = pendingRestoreSnapRef.current;
    if (!el || !snap || recentMessages.length === 0) return;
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
  }, [recentMessages, olderMessages, activeRoomId, viewMode]);

  // Keep bottom pinned (or anchor stable) while lazy images/videos finish decoding & resizing the feed
  useEffect(() => {
    if (viewMode !== 'chat_feed') return;
    const contentEl = feedContentRef.current;
    const scrollEl = messagesContainerRef.current;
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
  }, [activeRoomId, viewMode]);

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
      setHasMoreOlder(snap.docs.length >= OLDER_PAGE_CHUNK_SIZE);

      if (olderBatch.length > 0) {
        const el = messagesContainerRef.current;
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
      console.warn('Mobile load older messages error:', err);
    } finally {
      isFetchingOlderRef.current = false;
      if (activeRoomIdRef.current === targetRoomId) {
        setIsLoadingOlder(false);
      }
    }
  };

  // Single stable live listener for latest 20 messages across all users & media types + scroll memory hydration on room switch
  useEffect(() => {
    if (!currentUser || !activeRoomId) return;

    const targetRoomId = activeRoomId;
    isFirstLoadRef.current = true;
    initialMessageIdsRef.current.clear();
    isFetchingOlderRef.current = false;
    pendingScrollAnchorRef.current = null;
    setIsLoadingOlder(false);
    setUnreadNewCount(0);
    activeAnchorGuardRef.current = null;
    anchorGuardUntilRef.current = 0;

    const savedMem = getRoomScrollMemory('mobile', targetRoomId);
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
      const far = (savedMem.distanceFromBottom || 0) > 280;
      showScrollBottomRef.current = far;
      setShowScrollBottom(far);
    } else {
      oldestCursorDocRef.current = null;
      hasLoadedOlderHistoryRef.current = false;
      setOlderMessages([]);
      userScrolledUpRef.current = false;
      isNearBottomRef.current = true;
      stickyBottomUntilRef.current = Date.now() + 1800;
      showScrollBottomRef.current = false;
      setShowScrollBottom(false);
      pendingRestoreSnapRef.current = {
        mode: 'bottom',
        anchorMessageId: null,
        anchorOffsetTop: 0,
        scrollTop: 0,
        distanceFromBottom: 0,
        updatedAt: Date.now(),
      };
    }

    const cached = getCachedRoomMessages(targetRoomId);
    if (cached && cached.messages.length > 0) {
      cached.messages.forEach((m) => initialMessageIdsRef.current.add(m.id));
      setRecentMessages(cached.messages);
      setHasMoreOlder(shouldRestoreAnchored && savedMem?.hasMoreOlder !== undefined ? savedMem.hasMoreOlder : cached.hasMore);
      setIsInitialLoadingMessages(false);
    } else {
      setRecentMessages([]);
      setHasMoreOlder(shouldRestoreAnchored && savedMem?.hasMoreOlder !== undefined ? savedMem.hasMoreOlder : false);
      setIsInitialLoadingMessages(true);
    }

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

        const list: ChatMessage[] = [];
        const confirmedTempIds = new Set<string>();
        let externalCount = 0;
        let latestExternalMsg: ChatMessage | null = null;

        snapshot.docs.forEach((docSnap) => {
          const data = docSnap.data({ serverTimestamps: 'estimate' });
          const msg = { id: docSnap.id, ...data } as ChatMessage;
          list.push(msg);
          if (msg.clientTempId) {
            confirmedTempIds.add(msg.clientTempId);
          }
          if (isFirstLoadRef.current) {
            initialMessageIdsRef.current.add(docSnap.id);
          } else if (!initialMessageIdsRef.current.has(docSnap.id)) {
            initialMessageIdsRef.current.add(docSnap.id);
            if (msg.senderId !== currentUser?.uid) {
              externalCount += 1;
              latestExternalMsg = msg;
            }
          }
        });

        if (!hasLoadedOlderHistoryRef.current) {
          oldestCursorDocRef.current =
            snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
          setHasMoreOlder(snapshot.docs.length >= INITIAL_LIVE_PAGE_SIZE);
        }

        list.sort(
          (a, b) =>
            new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
        );

        const liveIds = new Set(list.map((m) => m.id));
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
          if (pendingOptimistic.length === 0) return list;
          const combined = [...list, ...pendingOptimistic];
          combined.sort(
            (a, b) =>
              new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
          );
          return combined;
        });

        setCachedRoomMessages(
          targetRoomId,
          list,
          snapshot.docs.length >= INITIAL_LIVE_PAGE_SIZE
        );

        if (externalCount > 0 && !mutedRoomIdsRef.current.includes(targetRoomId)) {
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
              triggerIncomingChatMessageNotification(externalCount);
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

        const wasFirst = isFirstLoadRef.current;
        isFirstLoadRef.current = false;
        setIsInitialLoadingMessages(false);

        if (wasFirst) {
          const savedMem = getRoomScrollMemory('mobile', targetRoomId);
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
        } else {
          const latestMsg = list.length > 0 ? list[list.length - 1] : null;
          if (latestMsg?.senderId === currentUser?.uid || isNearBottomRef.current) {
            setUnreadNewCount(0);
            requestAnimationFrame(() => scrollToBottom(true));
          } else if (externalCount > 0) {
            setUnreadNewCount((prev) => prev + externalCount);
            showScrollBottomRef.current = true;
            setShowScrollBottom(true);
          }
        }
      },
      (err) => {
        console.warn('Mobile room messages listener notice:', err);
        setIsInitialLoadingMessages(false);
      }
    );

    return () => unsubscribe();
  }, [activeRoomId, currentUser?.uid]);

  // Restore saved scroll position (or open cleanly at bottom) when entering chat feed from rooms list
  useEffect(() => {
    if (viewMode === 'chat_feed') {
      setIsLoadingOlder(false);
      const savedMem = getRoomScrollMemory('mobile', activeRoomId);
      const isAnchoredRestore = Boolean(
        savedMem?.mode === 'anchored' &&
        (savedMem.anchorMessageId || (savedMem.olderMessages && savedMem.olderMessages.length > 0))
      );
      if (isAnchoredRestore && savedMem) {
        userScrolledUpRef.current = true;
        isNearBottomRef.current = false;
        stickyBottomUntilRef.current = 0;
        pendingRestoreSnapRef.current = savedMem;
      } else {
        userScrolledUpRef.current = false;
        isNearBottomRef.current = true;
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
    }
  }, [viewMode, activeRoomId]);

  // Auto maintenance for DEV / rooms with weekly auto-reset (never wipe official ClSend announcement history)
  useEffect(() => {
    if (!currentUser || !activeRoomId || !isDevUser(currentUser.email)) return;
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID) return;
    if (activeRoom && (activeRoom as any).autoWeeklyReset) {
      autoPruneWeeklyMessages(activeRoomId).catch(() => {});
    }
  }, [activeRoomId, currentUser?.email, (activeRoom as any)?.autoWeeklyReset]);

  // Auto register current user into active room members with DEV role if applicable (skip DMs)
  useEffect(() => {
    if (!currentUser || !activeRoomId || !activeRoom || activeRoom.isDirect) return;
    const members = activeRoom.members || [];
    const isMember = members.some(m => m.uid === currentUser.uid);
    if (!isMember && !isFirestoreQuotaCooldownActive()) {
      const joinKey = `${currentUser.uid}:${activeRoomId}`;
      if (attemptedRoomJoinRef.current.has(joinKey)) return;
      attemptedRoomJoinRef.current.add(joinKey);

      const isDev = isDevUser(currentUser.email);
      const isRoomOwner = activeRoom.ownerId === currentUser.uid || activeRoom.createdBy === currentUser.uid;
      const newMember: RoomMember = {
        uid: currentUser.uid,
        displayName: userProfile?.displayName || currentUser.displayName || settings?.deviceName || pick('Người dùng', 'User', '用户'),
        deviceName: settings?.deviceName || pick('Điện thoại', 'Mobile', '手机'),
        avatarColor: settings?.avatarColor || '#10b981',
        role: isRoomOwner ? 'owner' : 'member',
        joinedAt: new Date().toISOString(),
        email: currentUser.email || '',
        isDev: isDev
      };
      updateDoc(doc(db, 'rooms', activeRoomId), {
        members: [...members, newMember],
        membersCount: members.length + 1
      }).catch(err => {
        if (!markFirestoreWriteError(err)) {
          console.warn('Auto register member error:', err);
        }
      });
    }
  }, [currentUser?.uid, activeRoomId, activeRoom?.id]);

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

  const startMobileBackgroundUploads = (fileList: FileList | File[]): ChatAttachment[] => {
    const files = Array.from(fileList).slice(0, 10);
    if (files.length === 0) return [];

    const initialAttachments: ChatAttachment[] = [];

    for (const rawFile of files) {
      const secCheck = inspectFileSecurity(rawFile);
      if (!secCheck.isSafe) {
        playShieldAlertSound();
        setModerationWarning(
          secCheck.error ||
          pick('Tệp "{name}" không đáp ứng tiêu chuẩn an toàn.', 'File "{name}" failed security checks.', '文件“{name}”未通过安全检查。').replace('{name}', rawFile.name)
        );
        setTimeout(() => setModerationWarning(null), 6000);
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
          const file = await ensureReadableFileSnapshot(rawFile);
          const isGif = isGifFile(file.name, file.type);
          const isPublicRoom = activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true);
          const fileIsImage = isImageFile(file);
          const fileIsVideo = isVideoFile(file);

          let thumb: string | null = null;
          if (fileIsImage) {
            reportClientAttachmentProgress(clientId, 8);
            thumb = await generateImageThumbnail(file, 480, 0.75).catch(() => null);
            if (thumb && !isGif) {
              reportClientAttachmentProgress(clientId, 16, { data: thumb });
            }
          }

          let fileUrl = '';
          let serverThumb: string | undefined;
          let isFallback = false;

          const precheckPromise = (async () => {
            if (fileIsImage && thumb && isPublicRoom) {
              try {
                const imgMod = await moderateUploadedImage(thumb, file.name);
                if (!imgMod.safe) return { blocked: true, reason: imgMod.reason, verified: false };
                return { blocked: false, verified: true };
              } catch {}
            } else if (fileIsVideo && isPublicRoom) {
              try {
                const frames = await extractVideoModerationFrames(file, 4);
                if (frames.length > 0) {
                  const vidMod = await moderateUploadedVideo(frames, file.name);
                  if (!vidMod.safe) return { blocked: true, reason: vidMod.reason, verified: false };
                  return { blocked: false, verified: true };
                }
              } catch {}
            }
            return { blocked: false, verified: !isPublicRoom || (!fileIsImage && !fileIsVideo) };
          })();

          const uploadPromise = (async () => {
            try {
              const uploaded = await uploadFileToServer(file, (pct) => {
                reportClientAttachmentProgress(clientId, Math.min(98, Math.max(18, pct)));
              });
              return {
                url: (isGif || fileIsVideo) ? (uploaded.viewUrl || uploaded.url) : uploaded.url,
                thumb: !isGif ? uploaded.thumbnail : undefined,
                isFallback: false,
              };
            } catch {
              const fallback = await createClientFallbackFileInfo(file);
              return {
                url: fallback.viewUrl || fallback.url,
                thumb: isGif
                  ? await fileToBase64(file).catch(() => fallback.thumbnail || undefined)
                  : fallback.thumbnail || undefined,
                isFallback: true,
              };
            }
          })();

          const [precheck, uploadedRes] = await Promise.all([precheckPromise, uploadPromise]);
          fileUrl = uploadedRes.url;
          serverThumb = uploadedRes.thumb;
          isFallback = uploadedRes.isFallback;

          if (cancelledUploadClientIdsRef.current.has(clientId)) {
            if (!isFallback && fileUrl) deleteServerUploadedFile(fileUrl);
            updateClientAttachmentState(clientId, () => null);
            return null;
          }

          if (precheck.blocked) {
            if (!isFallback && fileUrl) deleteServerUploadedFile(fileUrl);
            playShieldAlertSound();
            setModerationWarning(
              precheck.reason ||
              (fileIsVideo
                ? pick('🚫 Cảnh báo: Video "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Video "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：视频“{name}”包含 18+/色情内容，已被立即删除！').replace('{name}', file.name)
                : pick('🚫 Cảnh báo: Ảnh "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Image "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：图片“{name}”包含 18+/色情内容，已被立即删除！').replace('{name}', file.name))
            );
            setTimeout(() => setModerationWarning(null), 9000);
            updateClientAttachmentState(clientId, () => null);
            return null;
          }

          let verified = precheck.verified;
          if (isPublicRoom && fileIsImage && !verified) {
            const imgMod = await moderateUploadedImage(serverThumb || thumb || fileUrl || '', file.name);
            if (!imgMod.safe) {
              if (!isFallback && fileUrl) deleteServerUploadedFile(fileUrl);
              playShieldAlertSound();
              setModerationWarning(
                imgMod.reason ||
                pick('🚫 Cảnh báo: Ảnh "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Image "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：图片“{name}”包含 18+/色情内容，已被立即删除！').replace('{name}', file.name)
              );
              setTimeout(() => setModerationWarning(null), 9000);
              updateClientAttachmentState(clientId, () => null);
              return null;
            }
            verified = true;
          } else if (isPublicRoom && fileIsVideo && !verified) {
            const vidMod = await moderateUploadedVideo([], file.name, fileUrl);
            if (!vidMod.safe) {
              if (!isFallback && fileUrl) deleteServerUploadedFile(fileUrl);
              playShieldAlertSound();
              setModerationWarning(
                vidMod.reason ||
                pick('🚫 Cảnh báo: Video "{name}" chứa nội dung 18+/khiêu dâm nên đã bị xóa ngay lập tức!', '🚫 Warning: Video "{name}" contains 18+/explicit content and was removed immediately!', '🚫 警告：视频“{name}”包含 18+/色情内容，已被立即删除！').replace('{name}', file.name)
              );
              setTimeout(() => setModerationWarning(null), 9000);
              updateClientAttachmentState(clientId, () => null);
              return null;
            }
            verified = true;
          }

          const safeUrl = fileUrl && fileUrl.length < 700000 ? fileUrl : '';
          let safeData = (serverThumb || thumb || '');
          if (safeData.length >= 700000) safeData = '';
          if (isGif) {
            if (safeUrl) {
              safeData = '';
            } else if (file.size <= 600 * 1024) {
              const rawGif = await fileToBase64(file).catch(() => '');
              safeData = rawGif.length < 700000 ? rawGif : safeData;
            }
          } else if (!safeData && !safeUrl && fileIsImage) {
            safeData = await compressImageForDirectTransfer(file, 1080, 0.8).catch(() => '');
          }

          const finalAtt: ChatAttachment = {
            clientId,
            name: file.name,
            size: file.size,
            type: file.type || (isGif ? 'image/gif' : 'application/octet-stream'),
            data: safeData,
            url: safeUrl || undefined,
            aiVerifiedSafe: verified,
            isUploading: false,
            uploadProgress: 100,
          };
          updateClientAttachmentState(clientId, () => finalAtt);
          return finalAtt;
        } catch (err: any) {
          console.error('Mobile background upload error:', err);
          updateClientAttachmentState(clientId, () => null);
          return null;
        } finally {
          if (previewBlobUrl) {
            setTimeout(() => URL.revokeObjectURL(previewBlobUrl), 2500);
          }
          pendingUploadPromisesRef.current.delete(clientId);
          lastReportedPctRef.current.delete(clientId);
        }
      })();

      pendingUploadPromisesRef.current.set(clientId, workerPromise);
    }

    return initialAttachments;
  };

  // Attach picked files to Composer bar with live progress bars (never auto-sends without user pressing Send)
  const attachFilesToComposer = (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0 || !currentUser) return;
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser.email)) return;

    const placeholders = startMobileBackgroundUploads(fileList);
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
  };

  const dispatchMobileMessage = async ({
    rawTextOriginal,
    attachmentsDraft,
    clearComposer,
  }: {
    rawTextOriginal: string;
    attachmentsDraft: ChatAttachment[];
    clearComposer: boolean;
  }) => {
    if (!currentUser) return;
    if (!rawTextOriginal.trim() && attachmentsDraft.length === 0) return;

    const isAnnouncementRoom = activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID;
    const isDev = isDevUser(currentUser.email);
    if (isAnnouncementRoom && !isDev) {
      setModerationWarning(
        pick(
          '🔒 Chỉ Nhà phát triển (DEV) mới có quyền đăng thông báo cập nhật trong kênh này.',
          '🔒 Only Developers (DEV) can post announcements in this channel.',
          '🔒 仅开发者 (DEV) 可在此频道发布更新公告。'
        )
      );
      setTimeout(() => setModerationWarning(null), 4000);
      return;
    }

    if (clearComposer) {
      setInputText('');
      setAttachments([]);
    }
    await yieldToMain();

    const isPublicRoom = !isAnnouncementRoom && activeRoom && activeRoom.isPrivate !== true;
    const profanityResult = isPublicRoom
      ? censorProfanity(rawTextOriginal)
      : { cleanText: rawTextOriginal, hasProfanity: false, matchCount: 0, detectedList: [] };
    const sanitizedText = profanityResult.cleanText;
    const hasProfanity = profanityResult.hasProfanity;
    const detectedList = profanityResult.detectedList || [];

    if (hasProfanity) {
      playShieldAlertSound();
      setModerationWarning(
        pick('⚠️ Cảnh báo: Tin nhắn chứa từ ngữ vi phạm tiêu chuẩn cộng đồng ("{words}"). Hệ thống đã tự động lọc dấu sao ***.', '⚠️ Warning: Message contains inappropriate words ("{words}"). Filtered automatically with ***.', '⚠️ 警告：消息包含不当词汇（“{words}”），系统已自动替换为 ***。')
          .replace('{words}', detectedList.join(', '))
      );
      setTimeout(() => setModerationWarning(null), 5000);
    }

    if (sanitizedText && sanitizedText.length >= 2 && isPublicRoom) {
      checkContentWithAI(sanitizedText, currentUser?.email || undefined, currentUser?.uid)
        .then((aiCheck) => {
          if (aiCheck?.isFlagged && (aiCheck.severity === 'high' || aiCheck.severity === 'critical')) {
            playShieldAlertSound();
            setModerationWarning(
              pick('🚫 [AI Kiểm Duyệt] Cảnh báo vi phạm: {msg}. Nhắc nhở: "{remind}"', '🚫 [AI Moderation] Policy violation: {msg}. Reminder: "{remind}"', '🚫 [AI 审核] 违规警告：{msg}。提示：“{remind}”')
                .replace('{msg}', aiCheck.message || aiCheck.matchedRule || '')
                .replace('{remind}', aiCheck.remindText || pick('Vui lòng tuân thủ nội quy', 'Please follow community rules', '请遵守社区规则'))
            );
            setTimeout(() => setModerationWarning(null), 7000);
          }
        })
        .catch(() => {});
    }

    const myIsWebAdmin = !isDev && Boolean(userProfile?.isWebAdmin);
    const myBadgeId =
      resolveEffectiveBadge({
        equippedBadgeId: settings?.equippedBadgeId ?? userProfile?.equippedBadgeId,
        isDev,
        isWebAdmin: myIsWebAdmin,
      })?.id || null;
    const tempId = 'temp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9);
    const nowIso = new Date().toISOString();
    const hasUploadingAttachments = attachmentsDraft.some((a) => Boolean(a.isUploading));

    const basePayload: any = {
      id: tempId,
      roomId: activeRoomId,
      senderId: currentUser.uid,
      senderName: userProfile?.displayName || currentUser.displayName || settings?.deviceName || pick('Người dùng di động', 'Mobile User', '移动用户'),
      senderEmail: currentUser.email || '',
      senderDevice: settings?.deviceName || pick('Điện thoại', 'Mobile', '手机'),
      senderAvatar: userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser?.photoURL || '',
      senderAvatarColor: userProfile?.avatarColor || settings?.avatarColor || '#10b981',
      senderBadgeId: myBadgeId,
      text: wrapSecureBase64Message(sanitizedText),
      rawText: wrapSecureBase64Message(rawTextOriginal),
      hasProfanity,
      detectedProfanity: detectedList,
      isDevMessage: isDev,
      isWebAdminMessage: myIsWebAdmin,
      createdAt: nowIso,
      clientTempId: tempId,
      attachments: attachmentsDraft,
      isUploading: hasUploadingAttachments,
      ...(isAnnouncementRoom
        ? {
            updateLevel: announcementUpdateLevel,
            sourceLang: currentLang,
            translations: {},
          }
        : {}),
    };

    if (settings?.soundEnabled) playChatSendSound();
    setRecentMessages((prev) => [...prev.filter((m) => m.id !== tempId), basePayload as ChatMessage]);
    requestAnimationFrame(() => scrollToBottom(true));

    let finalAttachments: ChatAttachment[] = [];
    if (attachmentsDraft.length > 0) {
      const resolvedResults = await Promise.all(
        attachmentsDraft.map(async (att) => {
          if (att.clientId) {
            const pending = pendingUploadPromisesRef.current.get(att.clientId);
            if (pending) return await pending;
          }
          return att.isUploading ? null : att;
        })
      );
      finalAttachments = resolvedResults.filter(Boolean) as ChatAttachment[];
    }

    if (!sanitizedText.trim() && finalAttachments.length === 0) {
      setRecentMessages((prev) => prev.filter((m) => m.id !== tempId));
      return;
    }

    const safeAttachments = finalAttachments.map((att) => ({
      name: att.name || 'file',
      size: att.size || 0,
      type: att.type || 'application/octet-stream',
      data: att.data && !att.data.startsWith('blob:') && att.data.length < 700000 ? att.data : '',
      url: att.url && att.url.length < 700000 ? att.url : undefined,
    }));

    const commitPayload: any = {
      ...basePayload,
      serverTimestamp: serverTimestamp(),
    };
    delete commitPayload.id;
    delete commitPayload.isUploading;
    if (safeAttachments.length === 1) {
      commitPayload.fileName = safeAttachments[0].name;
      commitPayload.fileSize = safeAttachments[0].size;
      commitPayload.fileType = safeAttachments[0].type;
      commitPayload.fileData = safeAttachments[0].data || '';
      if (safeAttachments[0].url) commitPayload.fileUrl = safeAttachments[0].url;
    }
    if (safeAttachments.length > 0) {
      commitPayload.attachments = safeAttachments;
    } else {
      delete commitPayload.attachments;
    }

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
      const payload = cleanFirestoreObject(commitPayload);
      await addDoc(collection(db, 'rooms', activeRoomId, 'messages'), payload);
      if (activeRoom?.isDirect) {
        updateDoc(doc(db, 'rooms', activeRoomId), {
          lastMessageSenderId: currentUser.uid,
          lastMessageAt: nowIso,
        }).catch(() => {});
      }

      const achievementHints = { isDev, isWebAdmin: myIsWebAdmin };
      if (sanitizedText.trim()) {
        trackAchievementActivity(currentUser.uid, 'message', 1, achievementHints).catch(() => {});
      }
      if (safeAttachments.length > 0) {
        const gifCount = safeAttachments.filter((a) => isGifFile(a.name || a.url || '', a.type)).length;
        if (gifCount > 0) {
          trackAchievementActivity(currentUser.uid, 'gif', gifCount, achievementHints).catch(() => {});
        }
        trackAchievementActivity(currentUser.uid, 'file', safeAttachments.length, achievementHints).catch(() => {});
      }
    } catch (err) {
      console.error('Send message error:', err);
      setRecentMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (clearComposer && rawTextOriginal) setInputText(rawTextOriginal);
    }
  };

  const handleSendMessage = async (textOverride?: string) => {
    const rawText = typeof textOverride === 'string' ? textOverride : inputText;
    const attachmentsDraft = [...attachments];
    if ((!rawText.trim() && attachmentsDraft.length === 0) || !currentUser) return;

    await dispatchMobileMessage({
      rawTextOriginal: rawText.trim(),
      attachmentsDraft,
      clearComposer: true,
    });
  };

  const sendFilesImmediately = (fileList: FileList | File[] | null) => {
    if (!fileList || !currentUser) return;
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser.email)) return;

    const placeholders = startMobileBackgroundUploads(fileList);
    if (placeholders.length === 0) return;

    dispatchMobileMessage({
      rawTextOriginal: '',
      attachmentsDraft: placeholders,
      clearComposer: false,
    });
  };

  // Handle files chosen from Cloud Drive
  const handleCloudFilesSelected = async (chosen: CloudDriveFile[]) => {
    setIsCloudPickerOpen(false);
    if (!chosen.length || !currentUser) return;
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser.email)) return;

    const isPublicRoom = activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true);
    let sentAny = false;
    const blockedNames: string[] = [];

    for (const cf of chosen) {
      const isImg = isImageFile(cf);
      const isVid = isVideoFile(cf);
      if (isPublicRoom && isImg) {
        const imgMod = await moderateUploadedImage(cf.thumbnail || cf.viewUrl || cf.url || '', cf.name);
        if (!imgMod.safe) {
          blockedNames.push(cf.name);
          continue;
        }
      } else if (isPublicRoom && isVid) {
        const vidMod = await moderateUploadedVideo([], cf.name, cf.viewUrl || cf.url || '');
        if (!vidMod.safe) {
          blockedNames.push(cf.name);
          continue;
        }
      }

      const isDev = isDevUser(currentUser.email);
      const myIsWebAdmin = !isDev && Boolean(userProfile?.isWebAdmin);
      const myBadgeId =
        resolveEffectiveBadge({
          equippedBadgeId: settings?.equippedBadgeId ?? userProfile?.equippedBadgeId,
          isDev,
          isWebAdmin: myIsWebAdmin,
        })?.id || null;

      const payload = cleanFirestoreObject({
        roomId: activeRoomId,
        senderId: currentUser.uid,
        senderName: userProfile?.displayName || currentUser.displayName || settings?.deviceName || pick('Người dùng', 'User', '用户'),
        senderEmail: currentUser.email || '',
        senderDevice: settings?.deviceName || pick('Điện thoại', 'Mobile', '手机'),
        senderAvatar: userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser?.photoURL || '',
        senderAvatarColor: userProfile?.avatarColor || settings?.avatarColor || '#10b981',
        senderBadgeId: myBadgeId,
        text: isImg ? pick('Đã chia sẻ một hình ảnh từ Kho Cloud', 'Shared an image from Cloud Drive', '从云盘分享了一张图片') : pick('Đã chia sẻ tệp từ Kho Cloud: {name}', 'Shared file from Cloud: {name}', '从云盘分享了文件：{name}').replace('{name}', cf.name),
        fileName: cf.name,
        fileSize: cf.size,
        fileType: cf.type || 'application/octet-stream',
        fileUrl: cf.viewUrl || cf.url,
        fileData: cf.thumbnail || '',
        isDevMessage: isDev,
        isWebAdminMessage: myIsWebAdmin,
        createdAt: new Date().toISOString(),
        serverTimestamp: serverTimestamp()
      });

      await addDoc(collection(db, 'rooms', activeRoomId, 'messages'), payload);
      trackAchievementActivity(currentUser.uid, 'file', 1, {
        isDev,
        isWebAdmin: myIsWebAdmin,
      }).catch(() => {});
      sentAny = true;
    }

    if (blockedNames.length > 0) {
      playShieldAlertSound();
      setModerationWarning(
        pick('🚫 Cảnh báo: AI đã phát hiện và xóa ngay {count} ảnh/video 18+/khiêu dâm ("{names}") khỏi phòng công cộng!', '🚫 Warning: AI detected and immediately removed {count} 18+/explicit media item(s) ("{names}") from this public channel!', '🚫 警告：AI 检测到并立即从公共频道移除了 {count} 个 18+/色情媒体（“{names}”）！')
          .replace('{count}', String(blockedNames.length))
          .replace('{names}', blockedNames.join(', '))
      );
      setTimeout(() => setModerationWarning(null), 9000);
    }

    if (sentAny) {
      if (settings?.soundEnabled) playChatSendSound();
      scrollToBottom(true);
    }
  };

  // Send 1-click GIF from User GIF Shelf directly into Mobile Chat
  const handleSendGif = async (gif: UserGifItem) => {
    if (!currentUser) return;
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser.email)) return;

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
                '🚫 Ảnh GIF này không phù hợp với phòng công cộng.',
                '🚫 This GIF violates public channel safety rules.',
                '🚫 此 GIF 不符合公共频道安全规范。'
              )
          );
          setTimeout(() => setModerationWarning(null), 7000);
          return;
        }
      }
    }

    if (settings?.soundEnabled) playChatSendSound();

    const isDev = isDevUser(currentUser.email);
    const myIsWebAdmin = !isDev && Boolean(userProfile?.isWebAdmin);
    const myBadgeId =
      resolveEffectiveBadge({
        equippedBadgeId: settings?.equippedBadgeId ?? userProfile?.equippedBadgeId,
        isDev,
        isWebAdmin: myIsWebAdmin,
      })?.id || null;
    const tempId = 'temp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9);
    const nowIso = new Date().toISOString();

    const gifAtt = {
      name: gif.name || 'animated.gif',
      size: gif.size || 0,
      type: 'image/gif',
      data: gif.data && gif.data.length < 500000 ? gif.data : '',
      url: gif.url && gif.url.length < 700000 ? gif.url : undefined,
      aiVerifiedSafe: true,
    };

    const optimisticPayload: ChatMessage = {
      id: tempId,
      roomId: activeRoomId,
      senderId: currentUser.uid,
      senderName: userProfile?.displayName || currentUser.displayName || settings?.deviceName || pick('Người dùng di động', 'Mobile User', '移动用户'),
      senderEmail: currentUser.email || '',
      senderDevice: settings?.deviceName || pick('Điện thoại', 'Mobile', '手机'),
      senderAvatar: userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser?.photoURL || '',
      senderAvatarColor: userProfile?.avatarColor || settings?.avatarColor || '#10b981',
      senderBadgeId: myBadgeId,
      text: '',
      fileName: gifAtt.name,
      fileSize: gifAtt.size,
      fileType: 'image/gif',
      fileData: gifAtt.data || '',
      ...(gifAtt.url ? { fileUrl: gifAtt.url } : {}),
      attachments: [gifAtt],
      isDevMessage: isDev,
      isWebAdminMessage: myIsWebAdmin,
      createdAt: nowIso,
      clientTempId: tempId,
    };

    setRecentMessages((prev) => [...prev.filter((m) => m.id !== tempId), optimisticPayload]);
    requestAnimationFrame(() => scrollToBottom(true));

    try {
      const payload = cleanFirestoreObject({
        ...optimisticPayload,
        serverTimestamp: serverTimestamp(),
      });
      await addDoc(collection(db, 'rooms', activeRoomId, 'messages'), payload);
      if (activeRoom?.isDirect) {
        updateDoc(doc(db, 'rooms', activeRoomId), {
          lastMessageSenderId: currentUser.uid,
          lastMessageAt: nowIso,
        }).catch(() => {});
      }
      trackAchievementActivity(currentUser.uid, 'gif', 1, {
        isDev,
        isWebAdmin: myIsWebAdmin,
      }).catch(() => {});
    } catch (err) {
      console.error('Mobile send GIF error:', err);
      setRecentMessages((prev) => prev.filter((m) => m.id !== tempId));
    }
  };

  // Clipboard Paste Support on Mobile (Images and Text)
  const handlePasteEvent = async (e: React.ClipboardEvent) => {
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      attachFilesToComposer(imageFiles);
    }
  };

  const handlePasteFromClipboard = async () => {
    if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) return;
    try {
      if (navigator.clipboard?.read) {
        const clipboardItems = await navigator.clipboard.read();
        for (const item of clipboardItems) {
          for (const type of item.types) {
            if (type.startsWith('image/')) {
              const blob = await item.getType(type);
              const ext = type.split('/')[1] || 'png';
              const file = new File([blob], `clipboard_${Date.now()}.${ext}`, { type });
              attachFilesToComposer([file]);
              return;
            }
          }
        }
      }
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setInputText(prev => prev ? `${prev} ${text}` : text);
        }
      }
    } catch (err) {
      console.warn('Clipboard read error:', err);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    playDeleteSound();
    setRecentMessages(prev => prev.filter(m => m.id !== msgId));
    setOlderMessages(prev => prev.filter(m => m.id !== msgId));
    removeCachedRoomMessage(activeRoomId, msgId);

    try {
      await deleteDoc(doc(db, 'rooms', activeRoomId, 'messages', msgId));
    } catch (err) {
      console.error('Delete message error:', err);
    }
  };

  const handleJoinRoomByCode = async (rawCode: string, clearSearch = true): Promise<boolean> => {
    setJoinError(null);
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code) return false;

    let found = rooms.find(r => r.code?.toUpperCase() === code || r.id === code);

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
      setViewMode('chat_feed');
      if (clearSearch) setRoomSearchQuery('');
      return true;
    }

    setJoinError(pick('Không tìm thấy phòng với mã này.', 'No room found with this code.', '未找到该代码的房间。'));
    return false;
  };

  const handleMobileUserInteraction = (deltaY?: number) => {
    activeAnchorGuardRef.current = null;
    anchorGuardUntilRef.current = 0;
    if (typeof deltaY === 'number' && deltaY < 0) {
      userScrolledUpRef.current = true;
      stickyBottomUntilRef.current = 0;
    } else if (deltaY === undefined) {
      stickyBottomUntilRef.current = 0;
    }
  };

  const handleScroll = () => {
    notifyScrolling(messagesContainerRef.current);
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = messagesContainerRef.current;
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

      if (
        !isProgrammatic &&
        userScrolledUpRef.current &&
        el.scrollTop <= 120 &&
        el.scrollHeight > el.clientHeight + 220 &&
        effectiveHasMoreOlder &&
        !isFetchingOlderRef.current &&
        now - lastLoadOlderRef.current > 350
      ) {
        lastLoadOlderRef.current = now;
        handleLoadOlderMessages();
      }

      const nearBottom = distanceToBottom < 140;
      isNearBottomRef.current = nearBottom;
      if (nearBottom) {
        setUnreadNewCount(0);
      }

      const isFarFromBottom = distanceToBottom > 280;
      if (showScrollBottomRef.current !== isFarFromBottom) {
        showScrollBottomRef.current = isFarFromBottom;
        setShowScrollBottom(isFarFromBottom);
      }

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
          setViewMode('chat_feed');
          setShowNewDmModal(false);
        }
      } catch (err) {
        console.warn('Mobile open direct room error:', err);
      }
    },
    [currentUser, userProfile, settings, rooms, selectRoom]
  );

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
      const isDev = isDevUser(currentUser.email);
      return isOwner || isMember || isDev;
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

    const q = roomSearchQuery.trim().toLowerCase();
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
        const searchableName = (dmPeer ? `${dmPeer.displayName} ${dmPeer.originalName}` : room.name || '').toLowerCase();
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
    currentUser?.email,
    roomSearchQuery,
    chatPrefs.hiddenRoomIds,
    chatPrefs.pinnedRoomIds,
    chatPrefs.dmNicknames,
    showHiddenRooms,
    sidebarFilter,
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
    const raw = roomSearchQuery.trim();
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
  }, [roomSearchQuery, knownUsersDirectory, currentUser?.uid, chatPrefs.dmNicknames, memberMetaMap]);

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
        const msgTime = new Date(m.createdAt || 0).getTime();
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
    merged.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());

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

  const onReportMessageStable = useCallback((msg: ChatMessage) => setReportTarget(msg), []);
  const onOpenUserProfileStable = useCallback((profileUser: any) => setSelectedProfileUser(profileUser), []);

  // ================= VIEW 1: ROOMS LIST / BROWSER =================
  // ================= VIEW 1: ROOMS LIST / BROWSER =================
  if (viewMode === 'rooms_list') {
    return (
      <>
        <MobileRoomsListView
          db={db}
          currentUser={currentUser}
          userProfile={userProfile}
          settings={settings}
          activeRoomId={activeRoomId}
          roomSearchQuery={roomSearchQuery}
          onChangeRoomSearchQuery={setRoomSearchQuery}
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
          showCreateModal={showCreateModal}
          onOpenCreateModal={() => setShowCreateModal(true)}
          onCloseCreateModal={() => setShowCreateModal(false)}
          onJoinRoomByCode={handleJoinRoomByCode}
          onStartDirectMessage={handleStartDirectMessage}
          onSelectRoomAndOpenFeed={(roomId) => {
            selectRoom(roomId);
            setViewMode('chat_feed');
          }}
          onOpenNewDmModal={() => {
            setDmDirectorySearch('');
            setShowNewDmModal(true);
          }}
        />
        <MobileNewDmModal
          isOpen={showNewDmModal}
          onClose={() => setShowNewDmModal(false)}
          search={dmDirectorySearch}
          onChangeSearch={setDmDirectorySearch}
          currentUserUid={currentUser?.uid}
          knownUsersDirectory={knownUsersDirectory}
          memberMetaMap={memberMetaMap}
          onStartDirectMessage={handleStartDirectMessage}
        />
      </>
    );
  }

  // ================= VIEW 2: ACTIVE ROOM CHAT FEED =================
  return (
    <div
      onDragOver={(e) => {
        if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) return;
        if (e.dataTransfer?.types && !Array.from(e.dataTransfer.types).includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();
        if (!isDraggingOverChat) setIsDraggingOverChat(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingOverChat(false);
        setDragDropZone(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOverChat(false);
        setDragDropZone(null);
        if (activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email)) return;
        if (e.dataTransfer.files?.length) {
          attachFilesToComposer(e.dataTransfer.files);
        }
      }}
      className="flex flex-col h-full w-full bg-[#0b0f19] overflow-hidden relative"
    >
      {/* Dual Large Interactive Drag-Drop Panels: Upper = Send Now | Lower = Add to Composer */}
      {isDraggingOverChat && (
        <div className="absolute inset-0 z-40 bg-slate-950/95 md:backdrop-blur-md flex flex-col gap-2.5 p-3 animate-in fade-in duration-150">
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
              if (e.dataTransfer.files?.length) {
                sendFilesImmediately(e.dataTransfer.files);
              }
            }}
            className={`flex-1 min-h-[140px] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-4 text-center transition-colors duration-150 ${
              dragDropZone === 'feed'
                ? 'bg-emerald-500/20 border-emerald-400 shadow-2xl'
                : 'bg-slate-900/75 border-emerald-500/45'
            }`}
          >
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-2 border ${
              dragDropZone === 'feed'
                ? 'bg-emerald-500 text-slate-950 border-emerald-300 scale-105'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}>
              <Send className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-extrabold text-white mb-0.5">
              {pick('Thả vào Khung Chat để gửi ngay', 'Drop into Chat Feed to Send Now', '拖放到聊天区立即发送')}
            </h3>
            <p className="text-[11px] text-emerald-200/90">
              {pick('Gửi ngay kèm thanh tiến trình tải trực tiếp trong tin nhắn', 'Send immediately with live upload progress inside the bubble', '立即发送并在消息中实时显示上传进度')}
            </p>
          </div>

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
              if (e.dataTransfer.files?.length) {
                attachFilesToComposer(e.dataTransfer.files);
              }
            }}
            className={`h-36 shrink-0 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center p-4 text-center transition-colors duration-150 ${
              dragDropZone === 'composer'
                ? 'bg-sky-500/20 border-sky-400 shadow-2xl'
                : 'bg-slate-900/75 border-sky-500/45'
            }`}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-1.5 border ${
              dragDropZone === 'composer'
                ? 'bg-sky-400 text-slate-950 border-sky-200 scale-105'
                : 'bg-sky-500/20 text-sky-300 border-sky-500/40'
            }`}>
              <Paperclip className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-extrabold text-white mb-0.5">
              {pick('Thả vào Khung Soạn để thêm tin nhắn', 'Drop into Composer to Add Message', '拖放到输入栏继续编辑消息')}
            </h3>
            <p className="text-[10px] text-sky-200/90">
              {pick('Giữ tệp ở khung soạn để viết thêm chữ trước khi bấm gửi', 'Keep files in composer to type text before sending', '保留文件在输入栏以便添加文字后再发送')}
            </p>
          </div>
        </div>
      )}

      {/* Hidden file inputs */}
      <input
        type="file"
        multiple
        ref={fileInputRef}
        onChange={(e) => {
          const picked = e.currentTarget.files;
          if (picked && picked.length > 0) attachFilesToComposer(picked);
          e.currentTarget.value = '';
        }}
        className="hidden"
      />
      <input
        type="file"
        accept="image/*"
        capture="environment"
        ref={cameraInputRef}
        onChange={(e) => {
          const picked = e.currentTarget.files;
          if (picked && picked.length > 0) attachFilesToComposer(picked);
          e.currentTarget.value = '';
        }}
        className="hidden"
      />

      {/* Modern Room Header Bar with Back Button, Avatar, Title, and (i) Info Button */}
      <div className="clsend-enter px-2 py-1 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between shrink-0 shadow-sm z-20">
        {/* Left: Back to Rooms List button */}
        <button
          type="button"
          onClick={() => {
            persistCurrentRoomScroll(activeRoomId);
            setViewMode('rooms_list');
          }}
          className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 text-[11px] font-semibold shrink-0 border border-slate-700/60 active:scale-95 transition-[background-color,transform] duration-150 mr-1.5"
          title={pick("Chọn phòng khác", "Switch room", "切换房间")}
        >
          <ChevronLeft className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden xs:inline">{pick('Phòng', 'Rooms', '房间')}</span>
        </button>

        {/* Center: Room / DM Avatar + Title + Status */}
        <div 
          className="flex-1 min-w-0 flex items-center gap-1.5 cursor-pointer"
          onClick={() => setShowRoomDetails(true)}
        >
          {activeRoom.isDirect && activeDmPeer ? (
            <div className="relative shrink-0">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm border border-white/10 overflow-hidden"
                style={{ backgroundColor: activeDmPeer.avatarColor || '#10b981' }}
              >
                {activeDmPeer.avatarUrl ? (
                  <img src={activeDmPeer.avatarUrl} alt={activeDmPeer.displayName} className="w-full h-full object-cover" />
                ) : (
                  <span>{(activeDmPeer.displayName || 'U').charAt(0).toUpperCase()}</span>
                )}
              </div>
              {activeDmPeer.isOnline && (
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-slate-900" />
              )}
            </div>
          ) : (
            <div 
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-sm shrink-0 border border-white/10 overflow-hidden"
              style={{ backgroundColor: activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? '#059669' : (activeRoom.avatarColor || '#10b981') }}
            >
              {activeRoom.avatar ? (
                <img src={activeRoom.avatar} alt="Room" className="w-full h-full object-cover" />
              ) : activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
                <img src={DEFAULT_ANNOUNCEMENT_ROOM_AVATAR} alt="ClSend Announcements" className="w-full h-full object-cover" />
              ) : (
                <span>{(activeRoom.name || 'R').charAt(0).toUpperCase()}</span>
              )}
            </div>
          )}

          <div className="min-w-0">
            <h2 className="text-xs font-bold text-white truncate flex items-center gap-1 leading-tight">
              <span>
                {activeRoom.isDirect && activeDmPeer
                  ? activeDmPeer.displayName
                  : activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                  ? getAnnouncementRoomTitle(currentLang)
                  : activeRoom.name}
              </span>
              {!activeRoom.isDirect && activeRoom.isPrivate !== false && <Lock className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
              {activeRoom.blockExternalShare && <Shield className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
            </h2>
            <p className="text-[9px] text-slate-400 truncate flex items-center gap-1 tabular-nums">
              {activeRoom.isDirect && activeDmPeer ? (
                <>
                  <span className={`w-1.5 h-1.5 rounded-full inline-block ${activeDmPeer.isOnline ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                  <span>
                    {activeDmPeer.isOnline
                      ? pick('Đang hoạt động · Tin nhắn riêng', 'Active now · Direct', '在线 · 私聊')
                      : formatOfflineDuration(activeDmPeer.lastSeenMs || activeDmPeer.lastSeen, currentLang, presenceNowMs)}
                  </span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                  <span>{pick('{count} thành viên', '{count} members', '{count} 位成员').replace('{count}', String(activeRoom.members?.length || activeRoom.membersCount || 1))}</span>
                  <span>·</span>
                  <span className="font-mono text-emerald-400/90">{pick('{count} tin', '{count} msgs', '{count} 条').replace('{count}', String(visibleMessages.length))}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Right: Call, DEV Reset & Info (i) buttons */}
        <div className="flex items-center gap-1 shrink-0 ml-1.5 relative">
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
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-emerald-500/20 disabled:opacity-40 text-emerald-400 flex items-center justify-center shrink-0 border border-slate-700/60 active:scale-95 transition-all"
                title={pick('Gọi thoại', 'Voice call', '语音通话')}
              >
                <Phone className="w-3.5 h-3.5" />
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
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-sky-500/20 disabled:opacity-40 text-sky-400 flex items-center justify-center shrink-0 border border-slate-700/60 active:scale-95 transition-all"
                title={pick('Gọi video', 'Video call', '视频通话')}
              >
                <Video className="w-3.5 h-3.5" />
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
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-emerald-500/20 disabled:opacity-40 text-emerald-400 flex items-center justify-center shrink-0 border border-slate-700/60 active:scale-95 transition-all"
                title={pick('Gọi thoại thành viên', 'Voice call member', '语音呼叫成员')}
              >
                <Phone className="w-3.5 h-3.5" />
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
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-sky-500/20 disabled:opacity-40 text-sky-400 flex items-center justify-center shrink-0 border border-slate-700/60 active:scale-95 transition-all"
                title={pick('Gọi video thành viên', 'Video call member', '视频呼叫成员')}
              >
                <Video className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {groupCallPickerMode && !activeRoom.isDirect && (
            <div className="clsend-pop-in absolute right-0 top-9 z-50 w-56 rounded-2xl bg-[#0e1627] border border-slate-700/80 shadow-2xl p-2 space-y-1">
              <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-800">
                <span className="text-[10.5px] font-bold text-slate-200">
                  {groupCallPickerMode === 'video'
                    ? pick('Gọi video tới...', 'Video call...', '视频呼叫...')
                    : pick('Gọi thoại tới...', 'Voice call...', '语音呼叫...')}
                </span>
                <button type="button" onClick={() => setGroupCallPickerMode(null)} className="text-slate-400 hover:text-white p-0.5">
                  <X className="w-3 h-3" />
                </button>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1">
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
                        className="w-full px-2 py-1.5 rounded-xl hover:bg-slate-800 flex items-center justify-between gap-2 text-left"
                      >
                        <span className="text-xs font-semibold text-white truncate">{name}</span>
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
          {isDevUser(currentUser?.email) && (
            <button
              type="button"
              onClick={() => setShowResetServerModal(true)}
              className="w-7 h-7 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 flex items-center justify-center shrink-0 active:scale-95 transition-[background-color,transform] duration-150"
              title={pick("Quyền DEV: Reset máy chủ trò chuyện để chống lag", "DEV Action: Reset chat server to clear lag", "DEV 权限：重置聊天服务器以消除卡顿")}
            >
              <Zap className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRoomDetails(true)}
            className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-400 flex items-center justify-center shrink-0 border border-slate-700/60 active:scale-95 transition-[background-color,color,transform] duration-150"
            title={pick("Thông tin hội thoại", "Conversation info", "会话信息")}
          >
            <Info className="w-3.5 h-3.5 text-emerald-400" />
          </button>
        </div>
      </div>

      {!isElectronApp() && notifPermission === 'default' && !notifBannerDismissed && (
        <div className="px-3 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-[11px] text-slate-200 truncate">
              {pick(
                'Bật thông báo để nhận tin nhắn khi đang xem tab khác.',
                'Enable alerts to receive messages while viewing other tabs.',
                '开启通知，切换标签页时也能收到消息提醒。'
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
                      'Đã bật thông báo nổi ở góc màn hình.',
                      'Screen corner notifications enabled.',
                      '桌面角标通知已开启。'
                    ),
                  });
                }
              }}
              className="px-2.5 py-1 rounded-md bg-emerald-500 text-slate-950 text-[11px] font-bold shrink-0 cursor-pointer"
            >
              {pick('Bật ngay', 'Enable', '开启')}
            </button>
            <button
              type="button"
              onClick={() => {
                dismissNotificationBanner();
                setNotifBannerDismissed(true);
              }}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Messages Scroll Area - Hardware composited smooth scroll */}
      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        onWheel={(e) => handleMobileUserInteraction(e.deltaY)}
        onTouchMove={() => handleMobileUserInteraction()}
        className="flex-1 chat-scroll-container no-scrollbar p-2"
      >
        {isActiveRoomWaitingDM && activeDmPeerUid ? (
          <div className="h-full min-h-[240px] flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-3xl bg-slate-900/90 border border-slate-800 p-5 text-center space-y-3.5 shadow-xl">
              <div
                className="w-14 h-14 mx-auto rounded-full flex items-center justify-center text-white font-bold text-lg border border-white/10 overflow-hidden"
                style={{ backgroundColor: activeDmPeer?.avatarColor || '#10b981' }}
              >
                {activeDmPeer?.avatarUrl ? (
                  <img src={activeDmPeer.avatarUrl} alt={activeDmPeer.displayName} className="w-full h-full object-cover" />
                ) : (
                  <span>{(activeDmPeer?.displayName || 'U').charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white">
                  {activeDmPeer?.displayName || pick('Người dùng mới', 'New user', '新用户')}
                </h3>
                <p className="text-xs text-slate-400">
                  {pick('Kết bạn để hiển thị tin nhắn.', 'Accept friendship to show messages.', '成为好友后即可显示消息。')}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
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
                    setActiveRoomId(PUBLIC_ANNOUNCEMENT_ROOM_ID);
                    setViewMode('rooms_list');
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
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
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-md inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{pick('Kết bạn', 'Add Friend', '同意好友')}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div key={activeRoomId} ref={feedContentRef} className={`clsend-enter space-y-1.5 ${activeRoom?.blockExternalShare ? 'select-none' : ''}`}>
            <MobileChatMessageFeed
              visibleMessages={visibleMessages}
              isLoadingOlder={isLoadingOlder}
              hasMoreOlder={effectiveHasMoreOlder}
              isInitialLoadingMessages={isInitialLoadingMessages}
              activeRoomId={activeRoomId}
              activeRoom={activeRoom}
              currentUserUid={currentUser?.uid}
              currentUserDisplayName={currentUser?.displayName}
              currentUserEmail={currentUser?.email}
              currentUserPhotoURL={currentUser?.photoURL}
              userProfileDisplayName={userProfile?.displayName}
              userProfileAvatarUrl={userProfile?.customAvatarUrl}
              userProfileAvatarColor={userProfile?.avatarColor}
              userProfileIsWebAdmin={userProfile?.isWebAdmin}
              userProfileEquippedBadgeId={userProfile?.equippedBadgeId}
              settingsDeviceName={settings?.deviceName}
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
              onOpenUserProfile={onOpenUserProfileStable}
              dmFriendship={activeDmPeerUid ? friendshipState.byPeerUid[activeDmPeerUid] || null : null}
              isDmFriend={Boolean(activeDmPeerUid && friendshipState.acceptedFriendUids.has(activeDmPeerUid))}
            />
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Floating Scroll to Bottom / New Message Pill */}
      {(showScrollBottom || unreadNewCount > 0) && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="absolute right-4 bottom-16 px-2.5 py-2 rounded-full bg-emerald-500 text-slate-950 font-bold text-[11px] flex items-center gap-1 shadow-xl active:scale-95 transition-all z-30 cursor-pointer"
        >
          <ArrowDown className="w-4 h-4" />
          {unreadNewCount > 0 && <span>{unreadNewCount}</span>}
        </button>
      )}

      {/* Composer Attachments Preview Strip (with per-file live upload progress bar) */}
      {attachments.length > 0 && (
        <div className="px-2.5 py-2 bg-slate-950/95 border-t border-slate-800 space-y-1.5 shrink-0 z-20">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5 tabular-nums truncate">
              {attachments.some((a) => a.isUploading) ? (
                <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              )}
              <span className="truncate">
                {pick('{count} tệp đính kèm ({size})', '{count} attachment(s) ({size})', '{count} 个附件（{size}）')
                  .replace('{count}', String(attachments.length))
                  .replace('{size}', formatFileSize(attachments.reduce((acc, cur) => acc + cur.size, 0)))}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                playDeleteSound();
                attachments.forEach((att) => {
                  if (att.clientId) cancelledUploadClientIdsRef.current.add(att.clientId);
                });
                setAttachments([]);
              }}
              className="text-[11px] text-slate-400 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
            >
              {pick('Xóa hết', 'Clear', '清空')}
            </button>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {attachments.map((att, idx) => {
              const isImg = isImageFile(att);
              const isVid = isVideoFile(att);
              const pct = Math.max(0, Math.min(100, Math.round(att.uploadProgress ?? (att.isUploading ? 0 : 100))));
              const displaySrc = att.data || att.url || '';
              return (
                <div
                  key={att.clientId || idx}
                  className="relative shrink-0 w-16 h-16 rounded-xl overflow-hidden bg-slate-900 border border-emerald-500/40 flex items-center justify-center"
                >
                  {isImg && displaySrc ? (
                    <img
                      src={displaySrc}
                      alt={att.name}
                      className={`w-full h-full object-cover ${att.isUploading ? 'opacity-75' : ''}`}
                    />
                  ) : isVid ? (
                    <div className="w-full h-full flex flex-col items-center justify-center p-1 text-center bg-slate-900">
                      <Video className="w-5 h-5 text-emerald-400 mb-0.5" />
                      <span className="text-[8px] text-slate-300 truncate w-full px-0.5">{att.name}</span>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-1 text-center bg-slate-900">
                      <Paperclip className="w-4 h-4 text-sky-400 mb-0.5" />
                      <span className="text-[8px] text-slate-300 truncate w-full px-0.5">{att.name}</span>
                    </div>
                  )}
                  {att.isUploading && (
                    <div className="absolute inset-x-0 bottom-0 p-1 bg-slate-950/90 border-t border-white/10 space-y-0.5">
                      <div className="text-[8px] font-mono font-bold text-emerald-300 text-right tabular-nums leading-none">
                        {pct}%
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
                    onClick={() => {
                      playDeleteSound();
                      if (att.clientId) cancelledUploadClientIdsRef.current.add(att.clientId);
                      setAttachments((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-slate-950/85 hover:bg-rose-600 text-white cursor-pointer z-10"
                    title={pick('Xóa tệp này', 'Remove', '移除')}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && !isDevUser(currentUser?.email) ? (
        <div
          className="px-3 py-2.5 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-2 shrink-0 z-20"
          style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom, 8px))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
              <Megaphone className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-slate-100 truncate">
                {pick('Kênh thông báo chính thức (Chỉ đọc)', 'Official Announcements (Read-Only)', '官方更新公告（只读）')}
              </p>
              <p className="text-[9.5px] text-slate-400 truncate">
                {pick('Chỉ DEV mới có quyền đăng thông báo cập nhật', 'Only Developers (DEV) can post update announcements', '仅开发者 (DEV) 可发布更新公告')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setViewMode('rooms_list')}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold shrink-0 flex items-center gap-1 active:scale-95 transition-all"
          >
            <MessagesSquare className="w-3 h-3" />
            <span>{pick('Phòng khác', 'Rooms', '其他房间')}</span>
          </button>
        </div>
      ) : (
        <>
          {/* DEV Identity Badge Bar above input on Mobile - Slim & Compact with Server Reset Button */}
          {isDevUser(currentUser?.email) && (
            <div className="flex items-center justify-between gap-1 px-2.5 py-1 text-[8.5px] text-amber-300/90 bg-amber-500/10 border-t border-amber-500/20 shrink-0 flex-wrap">
              <div className="flex items-center gap-1 min-w-0 truncate">
                <Crown className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />
                <span className="font-bold text-amber-200 truncate">
                  {(userProfile?.displayName || currentUser?.displayName || settings?.deviceName || 'Admin').trim()} (DEV)
                </span>
              </div>
              {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAnnouncementUpdateLevel('major')}
                    className={`px-1.5 py-0.5 rounded text-[8.5px] font-bold border flex items-center gap-0.5 ${
                      announcementUpdateLevel === 'major'
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-900/70 border-slate-700 text-slate-400'
                    }`}
                  >
                    <Rocket className="w-2.5 h-2.5" />
                    <span>{pick('Lớn', 'Major', '重大')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnouncementUpdateLevel('minor')}
                    className={`px-1.5 py-0.5 rounded text-[8.5px] font-bold border flex items-center gap-0.5 ${
                      announcementUpdateLevel === 'minor'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-slate-900/70 border-slate-700 text-slate-400'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>{pick('Nhỏ', 'Minor', '小版本')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnouncementUpdateLevel('info')}
                    className={`px-1.5 py-0.5 rounded text-[8.5px] font-bold border flex items-center gap-0.5 ${
                      announcementUpdateLevel === 'info'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900/70 border-slate-700 text-slate-400'
                    }`}
                  >
                    <Megaphone className="w-2.5 h-2.5" />
                    <span>{pick('Tin', 'Info', '公告')}</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowResetServerModal(true)}
                    className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-[7.5px] font-bold flex items-center gap-0.5 transition-all active:scale-95"
                    title={pick("Quyền DEV: Reset máy chủ trò chuyện để dọn dẹp tin nhắn và chống lag", "DEV Action: Reset chat server to clear messages and lag", "DEV 权限：重置聊天服务器以清理消息并防止卡顿")}
                  >
                    <Zap className="w-2 h-2 text-rose-400 fill-rose-400" />
                    <span>{pick('Reset Server', 'Reset Server', '重置服务器')}</span>
                  </button>
                  <span className="text-[7.5px] font-mono font-bold px-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                    👑 DEV
                  </span>
                </div>
              )}
            </div>
          )}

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
              <div className={`mx-2 mb-1 p-2 rounded-xl text-[11px] flex items-center justify-between gap-2 shadow-xl animate-in fade-in duration-150 z-20 ${
                isSevereBlock
                  ? 'bg-rose-950/95 border border-rose-500/80 text-rose-100'
                  : 'bg-[#020712] border border-[#1e3a5f] text-cyan-300 italic'
              }`}>
                <div className="flex items-center gap-1.5 min-w-0">
                  {isSevereBlock ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  )}
                  <span className={`font-sans leading-snug break-words ${isSevereBlock ? 'text-rose-100 font-medium' : 'italic text-cyan-300'}`}>
                    {moderationWarning}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setModerationWarning(null)}
                  aria-label={pick("Đóng cảnh báo", "Dismiss warning", "关闭警告")}
                  className={`p-1 rounded shrink-0 ${isSevereBlock ? 'text-rose-300 hover:text-white' : 'text-slate-400 hover:text-white'}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })()}

          {/* Sticky Bottom Input Bar - Ultra-compact */}
          <div
            className="p-1.5 bg-slate-900/95 border-t border-slate-800 flex items-center gap-1.5 shrink-0 z-20"
            style={{ paddingBottom: 'max(4px, env(safe-area-inset-bottom, 4px))' }}
          >
            {/* Camera Quick Button */}
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white active:scale-95 transition-[color,transform] duration-150 shrink-0"
              title={pick("Chụp ảnh gửi ngay", "Take photo & send now", "拍照并立即发送")}
              aria-label={pick("Chụp ảnh gửi ngay", "Take photo & send now", "拍照并立即发送")}
            >
              <Camera className="w-3.5 h-3.5 text-emerald-400" />
            </button>

            {/* Gallery / File Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white active:scale-95 transition-[color,transform] duration-150 shrink-0"
              title={pick("Chọn tệp đính kèm từ thiết bị", "Attach file from device", "从设备添加附件")}
              aria-label={pick("Chọn tệp đính kèm từ thiết bị", "Attach file from device", "从设备添加附件")}
            >
              <Paperclip className="w-3.5 h-3.5 text-sky-400" />
            </button>

            {/* Cloud Drive Button */}
            <button
              type="button"
              onClick={() => setIsCloudPickerOpen(true)}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white active:scale-95 transition-[color,transform] duration-150 shrink-0 cursor-pointer"
              title={pick("Chọn tệp từ Kho Cloud", "Select files from Cloud Drive", "从云盘选择文件")}
              aria-label={pick("Chọn tệp từ Kho Cloud", "Select files from Cloud Drive", "从云盘选择文件")}
            >
              <Cloud className="w-3.5 h-3.5 text-indigo-400" />
            </button>

            {/* GIF Shelf Button */}
            <button
              type="button"
              onClick={() => setIsGifPickerOpen((prev) => !prev)}
              className={`px-1.5 py-1 rounded-lg border text-[10px] font-mono font-extrabold active:scale-95 transition-[background-color,border-color,color,transform] duration-150 shrink-0 cursor-pointer whitespace-nowrap ${
                isGifPickerOpen
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-emerald-400 hover:text-emerald-300'
              }`}
              title={pick("Mở kho GIF của bạn để tải lên và gửi ngay", "Open your GIF shelf to upload & send", "打开你的 GIF 库以上传并发送")}
              aria-label={pick("Mở kho GIF", "Open GIF shelf", "打开 GIF 库")}
            >
              GIF
            </button>

            {/* Clipboard Image Paste Button */}
            <button
              type="button"
              onClick={handlePasteFromClipboard}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white active:scale-95 transition-[color,transform] duration-150 shrink-0"
              title={pick("Dán ảnh hoặc văn bản từ bộ nhớ tạm (Clipboard)", "Paste image or text from clipboard", "从剪贴板粘贴图片或文本")}
              aria-label={pick("Dán từ bộ nhớ tạm", "Paste from clipboard", "从剪贴板粘贴")}
            >
              <Clipboard className="w-3.5 h-3.5 text-amber-400" />
            </button>

            {/* Text Input Field */}
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onPaste={handlePasteEvent}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if ((e.nativeEvent as any).isComposing) return;
                  e.preventDefault();
                  handleSendMessage(e.currentTarget.value);
                }
              }}
              placeholder={
                activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                  ? pick('Đăng thông báo cập nhật mới...', 'Post update announcement...', '发布版本更新公告...')
                  : t('chat.placeholder')
              }
              aria-label={
                activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                  ? pick('Đăng thông báo cập nhật mới', 'Post update announcement', '发布版本更新公告')
                  : pick('Nhập tin nhắn', 'Type a message', '输入消息')
              }
              className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />

            {/* Send Button (INP Optimized < 16ms - Enabled for text and/or composer attachments) */}
            <button
              type="button"
              onClick={() => handleSendMessage()}
              disabled={!inputText.trim() && attachments.length === 0}
              title={pick("Gửi tin nhắn", "Send message", "发送消息")}
              aria-label={pick("Gửi tin nhắn", "Send message", "发送消息")}
              className="p-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold will-change-transform transform-gpu select-none transition-transform duration-75 ease-out active:scale-95 active:opacity-90 shrink-0 shadow-sm cursor-pointer"
              style={{ transform: 'translateZ(0)', contain: 'layout paint' }}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </>
      )}


      <MobileChatModals
        currentUser={currentUser}
        userProfile={userProfile}
        settings={settings}
        showRoomDetails={showRoomDetails}
        onCloseRoomDetails={() => setShowRoomDetails(false)}
        activeRoomId={activeRoomId}
        activeRoom={activeRoom}
        rooms={rooms}
        visibleMessages={visibleMessages}
        messagesCount={messages.length}
        memberMetaMap={memberMetaMap}
        memberNamesMap={memberNamesMap}
        onSelectRoomAndFeed={(rid) => {
          selectRoom(rid);
          setViewMode('chat_feed');
        }}
        onStartDirectMessage={handleStartDirectMessage}
        onOpenUserProfileStable={onOpenUserProfileStable}
        onOpenRoomReportModal={() => setShowRoomReportModal(true)}
        onRoomResetToList={() => {
          setActiveRoomId('public-relay-lounge');
          setViewMode('rooms_list');
        }}
        showNewDmModal={showNewDmModal}
        onCloseNewDmModal={() => setShowNewDmModal(false)}
        dmDirectorySearch={dmDirectorySearch}
        onChangeDmDirectorySearch={setDmDirectorySearch}
        knownUsersDirectory={knownUsersDirectory}
        acceptedFriendUids={friendshipState.acceptedFriendUids}
        dmNicknames={chatPrefs.dmNicknames}
        reportTarget={reportTarget}
        onCloseReportTarget={() => setReportTarget(null)}
        showRoomReportModal={showRoomReportModal}
        onCloseRoomReportModal={() => setShowRoomReportModal(false)}
        viewingZoomImage={viewingZoomImage}
        onCloseViewingZoomImage={() => setViewingZoomImage(null)}
        showResetServerModal={showResetServerModal}
        onCloseResetServerModal={() => setShowResetServerModal(false)}
        isCloudPickerOpen={isCloudPickerOpen}
        onCloseCloudPicker={() => setIsCloudPickerOpen(false)}
        onCloudFilesSelected={handleCloudFilesSelected}
        isGifPickerOpen={isGifPickerOpen}
        onCloseGifPicker={() => setIsGifPickerOpen(false)}
        onSendGif={handleSendGif}
        selectedProfileUser={selectedProfileUser}
        onCloseSelectedProfileUser={() => setSelectedProfileUser(null)}
      />
    </div>
  );
};
