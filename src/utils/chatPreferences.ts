import { useCallback, useEffect, useState } from 'react';
import { doc, setDoc } from '../supabase/firestoreCompat';
import { Firestore } from '../supabase/firestoreCompat';
import { ChatMessage, ChatRoom, RoomMember } from '../types';
import { isImageFile, isVideoFile } from './fileUpload';
import { normalizeMediaDownloadUrl, normalizeMediaViewUrl, resolveMediaTimeMs } from './mediaViewerSession';
import { unwrapSecureBase64Message } from './base64Security';
import { LanguageCode, normalizeLanguageCode, pickActiveLang } from '../context/LanguageContext';

export interface RoomReminder {
  id: string;
  text: string;
  dueAt?: string;
  createdAt: string;
  done?: boolean;
}

export interface RoomTranslationPref {
  enabled: boolean;
  targetLang?: LanguageCode;
}

export interface ChatUserPreferences {
  mutedRoomIds: string[];
  pinnedRoomIds: string[];
  hiddenRoomIds: string[];
  clearedAtByRoom: Record<string, number>;
  dmNicknames: Record<string, string>;
  remindersByRoom: Record<string, RoomReminder[]>;
  roomTranslationByRoom: Record<string, RoomTranslationPref>;
}

const DEFAULT_PREFS: ChatUserPreferences = {
  mutedRoomIds: [],
  pinnedRoomIds: [],
  hiddenRoomIds: [],
  clearedAtByRoom: {},
  dmNicknames: {},
  remindersByRoom: {},
  roomTranslationByRoom: {},
};

const PREFS_EVENT = 'clsend:chat-prefs-changed';

function getStorageKey(uid?: string | null): string {
  return `clsend_chat_prefs_${(uid || 'guest').trim()}`;
}

export function readChatUserPreferences(uid?: string | null): ChatUserPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      mutedRoomIds: Array.isArray(parsed.mutedRoomIds) ? parsed.mutedRoomIds : [],
      pinnedRoomIds: Array.isArray(parsed.pinnedRoomIds) ? parsed.pinnedRoomIds : [],
      hiddenRoomIds: Array.isArray(parsed.hiddenRoomIds) ? parsed.hiddenRoomIds : [],
      clearedAtByRoom:
        parsed.clearedAtByRoom && typeof parsed.clearedAtByRoom === 'object'
          ? parsed.clearedAtByRoom
          : {},
      dmNicknames:
        parsed.dmNicknames && typeof parsed.dmNicknames === 'object'
          ? parsed.dmNicknames
          : {},
      remindersByRoom:
        parsed.remindersByRoom && typeof parsed.remindersByRoom === 'object'
          ? parsed.remindersByRoom
          : {},
      roomTranslationByRoom:
        parsed.roomTranslationByRoom && typeof parsed.roomTranslationByRoom === 'object'
          ? parsed.roomTranslationByRoom
          : {},
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function writeChatUserPreferences(
  uid: string | null | undefined,
  updater: (prev: ChatUserPreferences) => ChatUserPreferences
): ChatUserPreferences {
  const prev = readChatUserPreferences(uid);
  const next = updater(prev);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(getStorageKey(uid), JSON.stringify(next));
      window.dispatchEvent(
        new CustomEvent(PREFS_EVENT, {
          detail: { uid: uid || 'guest', prefs: next },
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function useChatUserPreferences(uid?: string | null) {
  const [prefs, setPrefs] = useState<ChatUserPreferences>(() => readChatUserPreferences(uid));

  useEffect(() => {
    setPrefs(readChatUserPreferences(uid));
    if (typeof window === 'undefined') return;
    const handlePrefsChange = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || detail.uid === (uid || 'guest')) {
        setPrefs(readChatUserPreferences(uid));
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === getStorageKey(uid)) {
        setPrefs(readChatUserPreferences(uid));
      }
    };
    window.addEventListener(PREFS_EVENT, handlePrefsChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PREFS_EVENT, handlePrefsChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [uid]);

  const toggleMuteRoom = useCallback(
    (roomId: string) => {
      writeChatUserPreferences(uid, (prev) => {
        const exists = prev.mutedRoomIds.includes(roomId);
        return {
          ...prev,
          mutedRoomIds: exists
            ? prev.mutedRoomIds.filter((id) => id !== roomId)
            : [...prev.mutedRoomIds, roomId],
        };
      });
    },
    [uid]
  );

  const togglePinRoom = useCallback(
    (roomId: string) => {
      writeChatUserPreferences(uid, (prev) => {
        const exists = prev.pinnedRoomIds.includes(roomId);
        return {
          ...prev,
          pinnedRoomIds: exists
            ? prev.pinnedRoomIds.filter((id) => id !== roomId)
            : [roomId, ...prev.pinnedRoomIds],
        };
      });
    },
    [uid]
  );

  const setRoomHidden = useCallback(
    (roomId: string, hidden: boolean) => {
      writeChatUserPreferences(uid, (prev) => {
        const filtered = prev.hiddenRoomIds.filter((id) => id !== roomId);
        return {
          ...prev,
          hiddenRoomIds: hidden ? [...filtered, roomId] : filtered,
        };
      });
    },
    [uid]
  );

  const clearRoomHistoryForUser = useCallback(
    (roomId: string, timestampMs: number = Date.now()) => {
      writeChatUserPreferences(uid, (prev) => ({
        ...prev,
        clearedAtByRoom: {
          ...prev.clearedAtByRoom,
          [roomId]: timestampMs,
        },
      }));
    },
    [uid]
  );

  const setDmNickname = useCallback(
    (peerUid: string, nickname: string) => {
      writeChatUserPreferences(uid, (prev) => {
        const nextNicknames = { ...prev.dmNicknames };
        const trimmed = nickname.trim();
        if (trimmed) {
          nextNicknames[peerUid] = trimmed;
        } else {
          delete nextNicknames[peerUid];
        }
        return {
          ...prev,
          dmNicknames: nextNicknames,
        };
      });
    },
    [uid]
  );

  const addRoomReminder = useCallback(
    (roomId: string, text: string, dueAt?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      writeChatUserPreferences(uid, (prev) => {
        const list = prev.remindersByRoom[roomId] || [];
        const newReminder: RoomReminder = {
          id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          text: trimmed,
          dueAt: dueAt || undefined,
          createdAt: new Date().toISOString(),
          done: false,
        };
        return {
          ...prev,
          remindersByRoom: {
            ...prev.remindersByRoom,
            [roomId]: [newReminder, ...list],
          },
        };
      });
    },
    [uid]
  );

  const toggleRoomReminder = useCallback(
    (roomId: string, reminderId: string) => {
      writeChatUserPreferences(uid, (prev) => {
        const list = prev.remindersByRoom[roomId] || [];
        return {
          ...prev,
          remindersByRoom: {
            ...prev.remindersByRoom,
            [roomId]: list.map((r) =>
              r.id === reminderId ? { ...r, done: !r.done } : r
            ),
          },
        };
      });
    },
    [uid]
  );

  const deleteRoomReminder = useCallback(
    (roomId: string, reminderId: string) => {
      writeChatUserPreferences(uid, (prev) => {
        const list = prev.remindersByRoom[roomId] || [];
        return {
          ...prev,
          remindersByRoom: {
            ...prev.remindersByRoom,
            [roomId]: list.filter((r) => r.id !== reminderId),
          },
        };
      });
    },
    [uid]
  );

  const setRoomTranslation = useCallback(
    (roomId: string, config: RoomTranslationPref | null) => {
      if (!roomId) return;
      writeChatUserPreferences(uid, (prev) => {
        const nextMap = { ...prev.roomTranslationByRoom };
        if (!config) {
          delete nextMap[roomId];
        } else {
          nextMap[roomId] = {
            enabled: Boolean(config.enabled),
            ...(config.targetLang ? { targetLang: normalizeLanguageCode(config.targetLang) } : {}),
          };
        }
        return {
          ...prev,
          roomTranslationByRoom: nextMap,
        };
      });
    },
    [uid]
  );

  return {
    prefs,
    toggleMuteRoom,
    togglePinRoom,
    setRoomHidden,
    clearRoomHistoryForUser,
    setDmNickname,
    addRoomReminder,
    toggleRoomReminder,
    deleteRoomReminder,
    setRoomTranslation,
  };
}

export function getDirectRoomId(uidA: string, uidB: string): string {
  const pair = [uidA.trim(), uidB.trim()].sort();
  return `dm__${pair[0]}__${pair[1]}`;
}

export interface DirectPeerInfo {
  uid: string;
  displayName: string;
  originalName: string;
  avatarUrl?: string;
  avatarColor: string;
  isOnline: boolean;
  lastSeen?: string;
  lastSeenMs?: number;
  isDev: boolean;
  isWebAdmin: boolean;
  email?: string;
  deviceName?: string;
  deviceType?: string;
  bannerUrl?: string;
  customBio?: string;
  customBadgeText?: string;
  equippedBadgeId?: string | null;
  createdAt?: string;
}

export function resolveDirectPeer(
  room: ChatRoom | undefined | null,
  currentUserUid?: string | null,
  memberMetaMap?: Record<string, any>,
  memberNamesMap?: Record<string, string>,
  dmNicknames?: Record<string, string>
): DirectPeerInfo | null {
  if (!room || !room.isDirect) return null;

  const participantId =
    (room.dmParticipantIds || []).find((id) => id && id !== currentUserUid) ||
    (room.members || []).find((m) => m.uid && m.uid !== currentUserUid)?.uid ||
    '';

  const memberObj = (room.members || []).find((m) => m.uid === participantId);
  const meta = participantId ? memberMetaMap?.[participantId] : undefined;
  const originalName =
    memberNamesMap?.[participantId] ||
    meta?.displayName ||
    memberObj?.displayName ||
    room.name ||
    pickActiveLang('Người dùng', 'User', '用户');
  const customNickname = participantId && dmNicknames?.[participantId] ? dmNicknames[participantId] : '';

  return {
    uid: participantId,
    displayName: customNickname || originalName,
    originalName,
    avatarUrl: meta?.avatarUrl || memberObj?.customAvatarUrl || undefined,
    avatarColor: meta?.avatarColor || memberObj?.avatarColor || room.avatarColor || '#10b981',
    isOnline: Boolean(meta?.isOnline),
    lastSeen: meta?.lastSeen,
    lastSeenMs: meta?.lastSeenMs,
    isDev: Boolean(meta?.isDev || memberObj?.isDev),
    isWebAdmin: Boolean(!meta?.isDev && (meta?.isWebAdmin || memberObj?.isWebAdmin)),
    email: meta?.email || memberObj?.email || '',
    deviceName: meta?.deviceName || memberObj?.deviceName || '',
    deviceType: meta?.deviceType,
    bannerUrl: meta?.bannerUrl || memberObj?.bannerUrl,
    customBio: meta?.customBio || memberObj?.customBio,
    customBadgeText: meta?.customBadgeText || memberObj?.customBadgeText,
    equippedBadgeId: meta?.equippedBadgeId ?? memberObj?.equippedBadgeId ?? null,
    createdAt: meta?.createdAt,
  };
}

export interface DirectPeerInput {
  uid: string;
  displayName: string;
  username?: string;
  email?: string;
  avatarUrl?: string;
  avatarColor?: string;
  deviceName?: string;
  isDev?: boolean;
  isWebAdmin?: boolean;
  equippedBadgeId?: string | null;
}

export async function openOrCreateDirectRoom(params: {
  db: Firestore;
  currentUser: { uid: string; email?: string | null; displayName?: string | null; photoURL?: string | null };
  userProfile?: any;
  settings?: { deviceName?: string; avatarColor?: string; customAvatarUrl?: string };
  peer: DirectPeerInput;
  existingRooms: ChatRoom[];
  isCurrentUserDev?: boolean;
}): Promise<string | null> {
  const { db, currentUser, userProfile, settings, peer, existingRooms, isCurrentUserDev } = params;
  const targetUid = (peer.uid || '').trim();
  if (!currentUser?.uid || !targetUid || targetUid === currentUser.uid) return null;

  const dmId = getDirectRoomId(currentUser.uid, targetUid);
  const alreadyExists = existingRooms.some((r) => r.id === dmId);

  if (!alreadyExists) {
    const myName =
      userProfile?.displayName ||
      currentUser.displayName ||
      settings?.deviceName ||
      pickActiveLang('Người dùng', 'User', '用户');
    const peerName = peer.displayName || pickActiveLang('Thành viên', 'Member', '成员');
    const nowIso = new Date().toISOString();

    const selfMember: RoomMember = {
      uid: currentUser.uid,
      displayName: myName,
      deviceName: settings?.deviceName || 'Web',
      avatarColor: userProfile?.avatarColor || settings?.avatarColor || '#10b981',
      ...(userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser.photoURL
        ? { customAvatarUrl: userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser.photoURL || '' }
        : {}),
      role: 'owner',
      joinedAt: nowIso,
      email: currentUser.email || '',
      isDev: Boolean(isCurrentUserDev),
      isWebAdmin: !isCurrentUserDev && Boolean(userProfile?.isWebAdmin),
    };

    const peerMember: RoomMember = {
      uid: targetUid,
      displayName: peerName,
      deviceName: peer.deviceName || 'Web',
      avatarColor: peer.avatarColor || '#3b82f6',
      ...(peer.avatarUrl ? { customAvatarUrl: peer.avatarUrl } : {}),
      role: 'member',
      joinedAt: nowIso,
      email: peer.email || '',
      isDev: Boolean(peer.isDev),
      isWebAdmin: !peer.isDev && Boolean(peer.isWebAdmin),
    };

    const roomPayload: ChatRoom = {
      id: dmId,
      name: peerName,
      code: dmId.slice(-6).toUpperCase().replace(/[^A-Z0-9]/g, 'DM'),
      isPrivate: true,
      isDirect: true,
      dmParticipantIds: [currentUser.uid, targetUid],
      createdBy: currentUser.uid,
      createdByName: myName,
      ownerId: currentUser.uid,
      ownerName: myName,
      avatar: '',
      avatarColor: peer.avatarColor || '#10b981',
      createdAt: nowIso,
      description: '',
      members: [selfMember, peerMember],
      membersCount: 2,
    };

    await setDoc(doc(db, 'rooms', dmId), roomPayload, { merge: true });
  }

  // Ensure unhidden for current user
  writeChatUserPreferences(currentUser.uid, (prev) => ({
    ...prev,
    hiddenRoomIds: prev.hiddenRoomIds.filter((id) => id !== dmId),
  }));

  return dmId;
}

export interface RoomExtractedFile {
  id: string;
  name: string;
  size?: number;
  type: string;
  url: string;
  downloadUrl: string;
  sender: string;
  time: string;
  timeMs: number;
}

export function extractRoomFilesFromMessages(
  messages: ChatMessage[],
  options?: {
    currentUserUid?: string;
    currentUserName?: string;
    memberNamesMap?: Record<string, string>;
    memberMetaMap?: Record<string, { displayName?: string }>;
  }
): RoomExtractedFile[] {
  const files: RoomExtractedFile[] = [];
  const sorted = [...messages].sort((a, b) => resolveMediaTimeMs(b) - resolveMediaTimeMs(a));

  for (const msg of sorted) {
    if ((msg as any).isSelfDestruct) continue;
    const isMe = Boolean(options?.currentUserUid && msg.senderId === options.currentUserUid);
    const senderName = isMe
      ? options?.currentUserName || msg.senderName || pickActiveLang('Bạn', 'You', '你')
      : options?.memberNamesMap?.[msg.senderId] ||
        options?.memberMetaMap?.[msg.senderId]?.displayName ||
        msg.senderName ||
        pickActiveLang('Người dùng', 'User', '用户');

    const msgTimeMs = resolveMediaTimeMs(msg);
    const msgIso = msg.createdAt || (msgTimeMs ? new Date(msgTimeMs).toISOString() : '');

    const rawAttachments =
      Array.isArray(msg.attachments) && msg.attachments.length > 0
        ? msg.attachments
        : msg.fileUrl || msg.fileData || msg.fileName
        ? [
            {
              name: msg.fileName || 'file',
              size: msg.fileSize || 0,
              type: msg.fileType || '',
              data: msg.fileData || '',
              url: msg.fileUrl || '',
            },
          ]
        : [];

    rawAttachments.forEach((att, idx) => {
      if (isImageFile(att) || isVideoFile(att)) return;
      const rawUrl = att.url || att.data || '';
      if (!rawUrl && !att.name) return;
      const viewUrl = normalizeMediaViewUrl(att.url || '') || rawUrl;
      const downloadUrl = normalizeMediaDownloadUrl(att.url || '', viewUrl);
      files.push({
        id: `${msg.id}_f_${idx}`,
        name: att.name || msg.fileName || 'file',
        size: att.size ?? msg.fileSize,
        type: att.type || msg.fileType || '',
        url: viewUrl,
        downloadUrl: downloadUrl || viewUrl,
        sender: senderName,
        time: msgIso,
        timeMs: msgTimeMs,
      });
    });
  }

  return files;
}

export interface RoomExtractedLink {
  id: string;
  url: string;
  domain: string;
  title: string;
  sender: string;
  time: string;
  timeMs: number;
}

const URL_EXTRACT_REGEX = /https?:\/\/[^\s<>"'`)\]]+/gi;

export function extractRoomLinksFromMessages(
  messages: ChatMessage[],
  options?: {
    currentUserUid?: string;
    currentUserName?: string;
    memberNamesMap?: Record<string, string>;
    memberMetaMap?: Record<string, { displayName?: string }>;
  }
): RoomExtractedLink[] {
  const links: RoomExtractedLink[] = [];
  const seenUrls = new Set<string>();
  const sorted = [...messages].sort((a, b) => resolveMediaTimeMs(b) - resolveMediaTimeMs(a));

  for (const msg of sorted) {
    if ((msg as any).isSelfDestruct || !msg.text) continue;
    const rawText = unwrapSecureBase64Message(msg.text);
    const matches = rawText.match(URL_EXTRACT_REGEX);
    if (!matches || matches.length === 0) continue;

    const isMe = Boolean(options?.currentUserUid && msg.senderId === options.currentUserUid);
    const senderName = isMe
      ? options?.currentUserName || msg.senderName || pickActiveLang('Bạn', 'You', '你')
      : options?.memberNamesMap?.[msg.senderId] ||
        options?.memberMetaMap?.[msg.senderId]?.displayName ||
        msg.senderName ||
        pickActiveLang('Người dùng', 'User', '用户');

    const msgTimeMs = resolveMediaTimeMs(msg);
    const msgIso = msg.createdAt || (msgTimeMs ? new Date(msgTimeMs).toISOString() : '');

    matches.forEach((rawMatch, idx) => {
      const cleaned = rawMatch.replace(/[.,!?;:'"]+$/, '');
      if (!cleaned || seenUrls.has(cleaned)) return;
      seenUrls.add(cleaned);
      let domain = cleaned;
      let pathLabel = '';
      try {
        const parsed = new URL(cleaned);
        domain = parsed.hostname.replace(/^www\./, '');
        pathLabel = parsed.pathname && parsed.pathname !== '/' ? `${domain}${parsed.pathname}` : cleaned;
      } catch {
        // fallback to raw
      }

      links.push({
        id: `${msg.id}_l_${idx}`,
        url: cleaned,
        domain,
        title: pathLabel || cleaned,
        sender: senderName,
        time: msgIso,
        timeMs: msgTimeMs,
      });
    });
  }

  return links;
}
