import React, { useState, useEffect, useRef, useMemo } from 'react';
import { db } from '../supabase/config';
import { doc, setDoc, updateDoc, deleteDoc } from '../supabase/firestoreCompat';
import { ChatRoom, ChatMessage, RoomMember } from './types';
import { ViewportModalPortal } from './ViewportModalPortal';
import { X, ChevronLeft } from 'lucide-react';
import { isDevUser } from '../utils/devModeration';
import { cleanFirestoreObject } from '../utils/firestoreClean';
import { useLanguage, pickLang, getLocaleTag, normalizeLanguageCode } from '../context/LanguageContext';
import {
  extractRoomMediaFromMessages,
  openMediaInLargeViewer,
  resolveMediaTimeMs,
} from '../utils/mediaViewerSession';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  getAnnouncementRoomTitle,
} from '../utils/announcements';
import {
  useChatUserPreferences,
  resolveDirectPeer,
  extractRoomFilesFromMessages,
  extractRoomLinksFromMessages,
  DirectPeerInput,
} from '../utils/chatPreferences';
import {
  CombinedMediaItem,
  DetailsSubView,
  compressGroupAvatarImage,
} from './room-details/types';
import { RoomDetailsOverview } from './room-details/RoomDetailsOverview';
import {
  RoomMediaGalleryView,
  RoomFilesView,
  RoomLinksView,
} from './room-details/RoomSharedMediaViews';
import {
  RoomMembersView,
  RoomMutualGroupsView,
} from './room-details/RoomMembersAndGroupsViews';
import {
  RoomRemindersView,
  RoomTranslateView,
  RoomEditGroupView,
} from './room-details/RoomUtilityViews';
import { RoomDetailsPortals } from './room-details/RoomDetailsPortals';

interface RoomDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: ChatRoom;
  allRooms?: ChatRoom[];
  currentUserUid: string;
  currentUserEmail?: string;
  currentUserName: string;
  currentDeviceName: string;
  messages: ChatMessage[];
  onRoomDeleted: () => void;
  onRoomLeft: () => void;
  variant?: 'docked' | 'modal';
  memberMetaMap?: Record<string, any>;
  memberNamesMap?: Record<string, string>;
  knownUsersDirectory?: DirectPeerInput[];
  acceptedFriendUids?: Set<string>;
  dmNicknames?: Record<string, string>;
  onSelectRoom?: (roomId: string) => void;
  onStartDirectMessage?: (peer: DirectPeerInput) => void;
  onOpenUserProfile?: (user: any) => void;
  onOpenReportModal?: () => void;
  onClearHistory?: () => void;
}

export const RoomDetailsModal: React.FC<RoomDetailsModalProps> = ({
  isOpen,
  onClose,
  room,
  allRooms = [],
  currentUserUid,
  currentUserEmail,
  currentUserName,
  currentDeviceName,
  messages,
  onRoomDeleted,
  onRoomLeft,
  variant = 'modal',
  memberMetaMap,
  memberNamesMap,
  knownUsersDirectory = [],
  acceptedFriendUids,
  dmNicknames = {},
  onSelectRoom,
  onStartDirectMessage,
  onOpenUserProfile,
  onOpenReportModal,
  onClearHistory,
}) => {
  const { currentLang, messageLang, languages } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);
  const localeTag = getLocaleTag(currentLang);

  const {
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
  } = useChatUserPreferences(currentUserUid);

  const [subView, setSubView] = useState<DetailsSubView>('overview');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'image' | 'video'>('all');
  const [subSearchQuery, setSubSearchQuery] = useState('');
  const [translateSearchQuery, setTranslateSearchQuery] = useState('');

  // Edit group state
  const [roomName, setRoomName] = useState(room.name);
  const [roomDesc, setRoomDesc] = useState(room.description || '');
  const [selectedColor, setSelectedColor] = useState(room.avatarColor || '#10b981');
  const [customAvatar, setCustomAvatar] = useState(room.avatar || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [avatarSaveSuccess, setAvatarSaveSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Create group with peer modal (in DM mode)
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [groupWithPeerName, setGroupWithPeerName] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);

  // Dissolve / Leave / Clear / Security state
  const isDissolvingRef = useRef(false);
  const [showDissolveModal, setShowDissolveModal] = useState(false);
  const [showResetServerModal, setShowResetServerModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [finalMessage, setFinalMessage] = useState(() =>
    pickLang(
      currentLang,
      'Cảm ơn mọi người đã cùng tham gia nhóm. Chúc các bạn luôn may mắn và thành công!',
      'Thank you everyone for joining the group. Wishing you all luck and success!',
      '感谢大家一起加入群组，祝大家一切顺利！'
    )
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [viewingZoomImage, setViewingZoomImage] = useState<{ url: string; name?: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isUpdatingSecurity, setIsUpdatingSecurity] = useState(false);

  useEffect(() => {
    setSubView('overview');
    setSubSearchQuery('');
    setTranslateSearchQuery('');
    setShowCreateGroupModal(false);
    setShowClearConfirm(false);
    setShowDissolveModal(false);
    setShowLeaveConfirm(false);
  }, [room.id]);

  useEffect(() => {
    if (isOpen) {
      setRoomName(room.name || '');
      setRoomDesc(room.description || '');
      setSelectedColor(room.avatarColor || '#10b981');
      setCustomAvatar(room.avatar || '');
      setSaveSuccess(false);
      setAvatarSaveSuccess(false);
    }
  }, [isOpen, room.id, room.name, room.description, room.avatarColor, room.avatar]);

  const showRoomError = (msg: string) => {
    setActionError(msg);
    setTimeout(() => setActionError(null), 5000);
  };

  const isOfficial = room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID;
  const isDirect = Boolean(room.isDirect);
  const isOwner = Boolean(
    currentUserUid &&
      ((room.ownerId && room.ownerId === currentUserUid) ||
        (room.createdBy && room.createdBy === currentUserUid) ||
        (room.members || []).some((m) => m.uid === currentUserUid && m.role === 'owner'))
  );
  const isDev = isDevUser(currentUserEmail);
  const canEditRoom = (isOwner || isDev) && !isOfficial && !isDirect;
  const canControlSecurity = isDirect || isOwner || isDev;
  const hasUnsavedChanges =
    canEditRoom &&
    (roomName !== (room.name || '') ||
      roomDesc !== (room.description || '') ||
      selectedColor !== (room.avatarColor || '#10b981') ||
      customAvatar !== (room.avatar || ''));

  const dmPeer = useMemo(
    () =>
      isDirect
        ? resolveDirectPeer(room, currentUserUid, memberMetaMap, memberNamesMap, prefs.dmNicknames)
        : null,
    [isDirect, room, currentUserUid, memberMetaMap, memberNamesMap, prefs.dmNicknames]
  );

  const mutualGroups = useMemo(() => {
    if (!isDirect || !dmPeer?.uid) return [];
    return allRooms.filter((r) => {
      if (r.isDirect || r.id === PUBLIC_ANNOUNCEMENT_ROOM_ID) return false;
      const members = r.members || [];
      const hasMe =
        r.isPrivate === false ||
        r.ownerId === currentUserUid ||
        r.createdBy === currentUserUid ||
        members.some((m) => m.uid === currentUserUid);
      const hasPeer =
        r.isPrivate === false ||
        r.ownerId === dmPeer.uid ||
        r.createdBy === dmPeer.uid ||
        members.some((m) => m.uid === dmPeer.uid);
      return hasMe && hasPeer;
    });
  }, [isDirect, dmPeer?.uid, allRooms, currentUserUid]);

  const { images: allImages, videos: allVideos, unifiedMedia: roomUnifiedMedia } = useMemo(() => {
    return extractRoomMediaFromMessages(messages, {
      roomId: room.id,
      currentUserUid,
      currentUserName,
      memberNamesMap,
      memberMetaMap,
    });
  }, [messages, room.id, currentUserUid, currentUserName, memberNamesMap, memberMetaMap]);

  const combinedMediaPreview = useMemo(() => {
    const items: CombinedMediaItem[] = [];
    allImages.forEach((img) => {
      items.push({
        kind: 'image',
        id: img.id,
        url: img.url,
        backupSrc: img.backupSrc,
        downloadUrl: img.downloadUrl,
        name: img.name,
        isGif: img.isGif,
        size: img.size,
        sender: img.sender,
        senderAvatar: img.senderAvatar,
        time: img.time,
        timeMs: resolveMediaTimeMs({ time: img.time }),
      });
    });
    allVideos.forEach((vid) => {
      items.push({
        kind: 'video',
        id: vid.id,
        url: vid.url,
        downloadUrl: vid.downloadUrl,
        poster: vid.poster,
        name: vid.name,
        size: vid.size,
        sender: vid.sender,
        senderAvatar: vid.senderAvatar,
        time: vid.time,
        timeMs: resolveMediaTimeMs({ time: vid.time }),
      });
    });
    items.sort((a, b) => b.timeMs - a.timeMs);
    return items;
  }, [allImages, allVideos]);

  const allFiles = useMemo(
    () =>
      extractRoomFilesFromMessages(messages, {
        currentUserUid,
        currentUserName,
        memberNamesMap,
        memberMetaMap,
      }),
    [messages, currentUserUid, currentUserName, memberNamesMap, memberMetaMap]
  );

  const allLinks = useMemo(
    () =>
      extractRoomLinksFromMessages(messages, {
        currentUserUid,
        currentUserName,
        memberNamesMap,
        memberMetaMap,
      }),
    [messages, currentUserUid, currentUserName, memberNamesMap, memberMetaMap]
  );

  const membersList: RoomMember[] = useMemo(() => {
    const list = [...(room.members || [])];
    list.sort((a, b) => {
      if (a.role === 'owner' && b.role !== 'owner') return -1;
      if (b.role === 'owner' && a.role !== 'owner') return 1;
      return new Date(a.joinedAt || 0).getTime() - new Date(b.joinedAt || 0).getTime();
    });
    return list;
  }, [room.members]);

  const roomTranslation = prefs.roomTranslationByRoom?.[room.id];
  const isRoomTranslationEnabled = Boolean(roomTranslation?.enabled);
  const effectiveRoomTranslationLang = normalizeLanguageCode(roomTranslation?.targetLang || messageLang);
  const activeRoomTranslationLangObj = useMemo(
    () => languages.find((l) => l.code === effectiveRoomTranslationLang) || languages[0],
    [languages, effectiveRoomTranslationLang]
  );
  const defaultMessageLangObj = useMemo(
    () => languages.find((l) => l.code === messageLang) || languages[0],
    [languages, messageLang]
  );

  if (!isOpen) return null;

  const isMuted = prefs.mutedRoomIds.includes(room.id);
  const isPinned = prefs.pinnedRoomIds.includes(room.id);
  const isHidden = prefs.hiddenRoomIds.includes(room.id);
  const roomReminders = prefs.remindersByRoom[room.id] || [];
  const activeRemindersCount = roomReminders.filter((r) => !r.done).length;

  const formatShortDate = (iso?: string, fallbackMs?: number) => {
    const ms = iso ? new Date(iso).getTime() : fallbackMs || 0;
    if (!ms || Number.isNaN(ms)) return '';
    return new Date(ms).toLocaleDateString(localeTag, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const formatDayMonth = (iso?: string, fallbackMs?: number) => {
    const ms = iso ? new Date(iso).getTime() : fallbackMs || 0;
    if (!ms || Number.isNaN(ms)) return '';
    return new Date(ms).toLocaleDateString(localeTag, {
      day: '2-digit',
      month: '2-digit',
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canEditRoom) return;
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showRoomError(
        pick(
          'Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP, GIF).',
          'Please select a valid image file (PNG, JPG, WEBP, GIF).',
          '请选择有效的图片文件 (PNG, JPG, WEBP, GIF)。'
        )
      );
      return;
    }
    try {
      const compressedDataUrl = await compressGroupAvatarImage(file);
      setCustomAvatar(compressedDataUrl);
      setAvatarSaveSuccess(true);
      setTimeout(() => setAvatarSaveSuccess(false), 2500);
    } catch {
      showRoomError(
        pick(
          'Có lỗi khi xử lý ảnh đại diện nhóm.',
          'Error processing group avatar image.',
          '处理群组头像时出错。'
        )
      );
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim() || !canEditRoom) return;
    setIsSaving(true);
    try {
      await setDoc(
        doc(db, 'rooms', room.id),
        {
          name: roomName.trim(),
          description: roomDesc.trim(),
          avatar: customAvatar,
          avatarColor: selectedColor,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch {
      showRoomError(
        pick(
          'Có lỗi xảy ra khi cập nhật thông tin phòng.',
          'An error occurred while updating room info.',
          '更新房间信息时出错。'
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateAutoDelete = async (seconds: number) => {
    if (!canControlSecurity || isOfficial) return;
    setIsUpdatingSecurity(true);
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        autoDeleteSeconds: seconds > 0 ? seconds : null,
      });
    } catch {
      showRoomError(
        pick(
          'Không thể cập nhật thiết lập tin nhắn tự xóa.',
          'Could not update auto-delete timer.',
          '无法更新自动删除设置。'
        )
      );
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  const handleToggleBlockShare = async () => {
    if (!canControlSecurity || isOfficial) return;
    setIsUpdatingSecurity(true);
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        blockExternalShare: !room.blockExternalShare,
      });
    } catch {
      showRoomError(
        pick(
          'Không thể cập nhật thiết lập bảo vệ nội dung.',
          'Could not update content protection setting.',
          '无法更新内容保护设置。'
        )
      );
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  const handleToggleAllowJoinByCode = async () => {
    if (!canEditRoom || isDirect || isOfficial) return;
    setIsUpdatingSecurity(true);
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        allowJoinByCode: !room.allowJoinByCode,
      });
    } catch {
      showRoomError(
        pick(
          'Không thể cập nhật chế độ ghép phòng bằng mã.',
          'Could not update join-by-code setting.',
          '无法更新房间码加入设置。'
        )
      );
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  const handleAddMembers = async (uids: string[]) => {
    if (isDirect || isOfficial || uids.length === 0) return;
    try {
      const existingMembers = room.members || [];
      const existingUidSet = new Set(existingMembers.map((m) => m.uid));
      const nowIso = new Date().toISOString();
      const added: RoomMember[] = uids
        .filter((uid) => !existingUidSet.has(uid))
        .map((uid) => {
          const peer = knownUsersDirectory.find((u) => u.uid === uid);
          const liveMeta = memberMetaMap?.[uid];
          return {
            uid,
            displayName: liveMeta?.displayName || peer?.displayName || pick('Thành viên', 'Member', '成员'),
            deviceName: peer?.deviceName || 'Web',
            avatarColor: liveMeta?.avatarColor || peer?.avatarColor || '#3b82f6',
            ...(liveMeta?.avatarUrl || peer?.avatarUrl
              ? { customAvatarUrl: liveMeta?.avatarUrl || peer?.avatarUrl }
              : {}),
            role: 'member',
            joinedAt: nowIso,
            email: peer?.email || '',
            isDev: Boolean(liveMeta?.isDev || peer?.isDev),
            isWebAdmin: !Boolean(liveMeta?.isDev || peer?.isDev) && Boolean(liveMeta?.isWebAdmin || peer?.isWebAdmin),
          };
        });

      if (added.length === 0) return;
      const mergedMembers = [...existingMembers, ...added];
      await updateDoc(doc(db, 'rooms', room.id), {
        members: mergedMembers,
        membersCount: mergedMembers.length,
      });
    } catch {
      showRoomError(
        pick(
          'Không thể thêm thành viên vào phòng lúc này.',
          'Could not add members to this room right now.',
          '暂时无法添加成员到房间。'
        )
      );
    }
  };

  const handleCreateGroupWithPeer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmPeer?.uid || !groupWithPeerName.trim() || !currentUserUid) return;
    setIsCreatingGroup(true);
    try {
      const newRoomId = `room-${Date.now()}`;
      const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const nowIso = new Date().toISOString();
      const isCreatorDev = isDevUser(currentUserEmail);

      const creatorMember: RoomMember = {
        uid: currentUserUid,
        displayName: currentUserName,
        deviceName: currentDeviceName,
        avatarColor: '#10b981',
        role: 'owner',
        joinedAt: nowIso,
        email: currentUserEmail || '',
        isDev: isCreatorDev,
      };
      const peerMember: RoomMember = {
        uid: dmPeer.uid,
        displayName: dmPeer.originalName || dmPeer.displayName,
        deviceName: dmPeer.deviceName || 'Web',
        avatarColor: dmPeer.avatarColor || '#3b82f6',
        ...(dmPeer.avatarUrl ? { customAvatarUrl: dmPeer.avatarUrl } : {}),
        role: 'member',
        joinedAt: nowIso,
        email: dmPeer.email || '',
        isDev: dmPeer.isDev,
        isWebAdmin: dmPeer.isWebAdmin,
      };

      const payload: ChatRoom = {
        id: newRoomId,
        name: groupWithPeerName.trim(),
        code: randomCode,
        isPrivate: true,
        allowJoinByCode: false,
        isDirect: false,
        createdBy: currentUserUid,
        createdByName: currentUserName,
        ownerId: currentUserUid,
        ownerName: currentUserName,
        avatar: '',
        avatarColor: '#10b981',
        createdAt: nowIso,
        description: '',
        members: [creatorMember, peerMember],
        membersCount: 2,
      };

      await setDoc(doc(db, 'rooms', newRoomId), payload);
      setShowCreateGroupModal(false);
      setGroupWithPeerName('');
      onSelectRoom?.(newRoomId);
    } catch {
      showRoomError(
        pick(
          'Không thể tạo nhóm trò chuyện mới.',
          'Failed to create group chat.',
          '无法创建群聊。'
        )
      );
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const executeLeaveRoom = async () => {
    try {
      const updatedMembers = (room.members || []).filter((m) => m.uid !== currentUserUid);
      await updateDoc(doc(db, 'rooms', room.id), {
        members: updatedMembers,
      });
      setShowLeaveConfirm(false);
      onRoomLeft();
      onClose();
    } catch {
      setShowLeaveConfirm(false);
      showRoomError(
        pick(
          'Không thể rời phòng vào lúc này.',
          'Unable to leave room at this time.',
          '暂时无法退出房间。'
        )
      );
    }
  };

  const handleDissolveRoom = async () => {
    if (!isOwner || isDissolvingRef.current) return;
    isDissolvingRef.current = true;
    setIsDeleting(true);

    try {
      const nowIso = new Date().toISOString();
      const messageText =
        finalMessage.trim() ||
        pick(
          'Phòng chat đã được Trưởng phòng giải tán.',
          'The chat room was dissolved by the Room Owner.',
          '聊天室已被房主解散。'
        );

      const seenUids = new Set<string>();
      const recipients = membersList.filter((member) => {
        if (!member.uid || member.uid === currentUserUid) return false;
        if (seenUids.has(member.uid)) return false;
        seenUids.add(member.uid);
        return true;
      });

      await Promise.all(
        recipients.map(async (member) => {
          try {
            const notifId = `dissolve_${room.id}_${member.uid}`;
            await setDoc(
              doc(db, 'transfers', notifId),
              cleanFirestoreObject({
                id: notifId,
                senderId: currentUserUid,
                senderName: `[${pick('Trưởng phòng', 'Owner', '房主')}] ${currentUserName}`,
                senderDevice: currentDeviceName,
                receiverId: member.uid,
                receiverName: member.displayName || pick('Thành viên', 'Member', '成员'),
                textContent: pick(
                  '📢 [THÔNG BÁO GIẢI TÁN PHÒNG: "{room}"]\n\n"{msg}"\n\n— Trưởng phòng {owner} đã chính thức giải tán phòng chat vào lúc {time} ngày {date}.',
                  '📢 [ROOM DISSOLVED NOTICE: "{room}"]\n\n"{msg}"\n\n— Room Owner {owner} officially dissolved the chat room at {time} on {date}.',
                  '📢 [房间解散通知：“{room}”]\n\n“{msg}”\n\n— 房主 {owner} 已于 {date} {time} 正式解散该聊天室。'
                )
                  .replace('{room}', room.name)
                  .replace('{msg}', messageText)
                  .replace('{owner}', currentUserName)
                  .replace('{time}', new Date().toLocaleTimeString(localeTag))
                  .replace('{date}', new Date().toLocaleDateString(localeTag)),
                status: 'completed',
                createdAt: nowIso,
              }),
              { merge: true }
            );
          } catch {
            // ignore individual notify failure
          }
        })
      );

      await deleteDoc(doc(db, 'rooms', room.id));
      setShowDissolveModal(false);
      onRoomDeleted();
      onClose();
    } catch {
      showRoomError(
        pick(
          'Không thể giải tán phòng vào lúc này.',
          'Unable to dissolve room at this time.',
          '暂时无法解散房间。'
        )
      );
    } finally {
      isDissolvingRef.current = false;
      setIsDeleting(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const openMediaItemInViewer = (item: CombinedMediaItem) => {
    if (variant === 'modal') onClose();
    openMediaInLargeViewer({
      source: 'chat',
      roomId: room.id,
      roomMedia: roomUnifiedMedia,
      activeItem: {
        id: item.id,
        name: item.name,
        title: item.name,
        src: item.url,
        downloadUrl: item.downloadUrl,
        thumbnail: item.kind === 'video' ? item.poster || null : item.url,
        size: item.size,
        type: item.kind,
        mimeType: item.kind === 'video' ? 'video/mp4' : item.isGif ? 'image/gif' : 'image/jpeg',
        isGif: item.isGif,
        senderName: item.sender,
        senderAvatar: item.senderAvatar || null,
        createdAt: item.time,
        roomId: room.id,
      },
    });
  };

  const displayTitle = isDirect
    ? dmPeer?.displayName || room.name
    : isOfficial
    ? getAnnouncementRoomTitle(currentLang)
    : roomName || room.name;

  const subViewTitle = (() => {
    switch (subView) {
      case 'media':
        return pick('Ảnh / Video', 'Photos & Videos', '图片与视频');
      case 'files':
        return pick('Tệp đã chia sẻ', 'Shared Files', '共享文件');
      case 'links':
        return pick('Liên kết đã gửi', 'Shared Links', '共享链接');
      case 'members':
        return pick('Thành viên nhóm', 'Group Members', '群成员');
      case 'reminders':
        return pick('Danh sách nhắc hẹn', 'Reminders', '提醒列表');
      case 'mutual_groups':
        return pick('Nhóm chung', 'Mutual Groups', '共同群聊');
      case 'edit_group':
        return pick('Tùy chỉnh nhóm', 'Group Settings', '群设置');
      case 'translate':
        return pick('Dịch tin nhắn', 'Translate messages', '消息翻译');
      default:
        return isDirect
          ? pick('Thông tin hội thoại', 'Conversation Info', '会话信息')
          : isOfficial
          ? pick('Thông tin kênh', 'Channel Info', '频道信息')
          : pick('Thông tin nhóm', 'Group Info', '群聊信息');
    }
  })();

  const panelBody = (
    <div className="flex flex-col h-full w-full bg-slate-950/90 md:bg-slate-950/75 text-slate-100 overflow-hidden select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarUpload}
        className="hidden"
      />

      <div className="h-[54px] px-3.5 border-b border-slate-800/90 bg-slate-950/85 flex items-center justify-between gap-2 shrink-0">
        {subView !== 'overview' ? (
          <button
            type="button"
            onClick={() => {
              setSubView('overview');
              setSubSearchQuery('');
            }}
            className="w-8 h-8 -ml-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/80 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            title={pick('Quay lại', 'Back', '返回')}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-8 shrink-0" />
        )}

        <h3 className="text-[13.5px] font-bold text-white truncate text-center flex-1">
          {subViewTitle}
        </h3>

        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 -mr-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          title={pick('Đóng bảng thông tin', 'Close info panel', '关闭信息栏')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {actionError && (
        <div className="px-3 py-2 bg-rose-500/15 border-b border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-2 shrink-0">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} className="text-rose-300 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto no-scrollbar">
        {subView === 'overview' && (
          <RoomDetailsOverview
            key={room.id}
            room={room}
            isDirect={isDirect}
            isOfficial={isOfficial}
            isOwner={isOwner}
            isDev={isDev}
            canEditRoom={canEditRoom}
            canControlSecurity={canControlSecurity}
            dmPeer={dmPeer}
            displayTitle={displayTitle}
            customAvatar={customAvatar}
            selectedColor={selectedColor}
            currentUserName={currentUserName}
            membersList={membersList}
            mutualGroupsCount={mutualGroups.length}
            combinedMediaPreview={combinedMediaPreview}
            allFiles={allFiles}
            allLinks={allLinks}
            isMuted={isMuted}
            isPinned={isPinned}
            isHidden={isHidden}
            activeRemindersCount={activeRemindersCount}
            copiedCode={copiedCode}
            isUpdatingSecurity={isUpdatingSecurity}
            isRoomTranslationEnabled={isRoomTranslationEnabled}
            activeRoomTranslationLangObj={activeRoomTranslationLangObj}
            dmNicknames={prefs.dmNicknames}
            formatShortDate={formatShortDate}
            formatDayMonth={formatDayMonth}
            onSetSubView={setSubView}
            onSetMediaFilter={setMediaFilter}
            onSetSubSearchQuery={setSubSearchQuery}
            onSetTranslateSearchQuery={setTranslateSearchQuery}
            onOpenUserProfile={onOpenUserProfile}
            onOpenZoomImage={setViewingZoomImage}
            onSetDmNickname={setDmNickname}
            onCopyCode={handleCopyCode}
            onToggleMuteRoom={toggleMuteRoom}
            onTogglePinRoom={togglePinRoom}
            onSetRoomHidden={setRoomHidden}
            onOpenCreateGroupWithPeer={(suggestedName) => {
              setGroupWithPeerName(suggestedName);
              setShowCreateGroupModal(true);
            }}
            onOpenResetServerModal={() => setShowResetServerModal(true)}
            onOpenMediaItemInViewer={openMediaItemInViewer}
            onUpdateAutoDelete={handleUpdateAutoDelete}
            onToggleBlockShare={handleToggleBlockShare}
            onToggleAllowJoinByCode={handleToggleAllowJoinByCode}
            onOpenReportModal={onOpenReportModal}
            onOpenClearConfirm={() => setShowClearConfirm(true)}
            onOpenDissolveModal={() => setShowDissolveModal(true)}
            onOpenLeaveConfirm={() => setShowLeaveConfirm(true)}
          />
        )}

        {subView === 'media' && (
          <RoomMediaGalleryView
            mediaFilter={mediaFilter}
            onSetMediaFilter={setMediaFilter}
            combinedMediaPreview={combinedMediaPreview}
            imagesCount={allImages.length}
            videosCount={allVideos.length}
            onOpenMediaItemInViewer={openMediaItemInViewer}
          />
        )}

        {subView === 'files' && (
          <RoomFilesView
            subSearchQuery={subSearchQuery}
            onSetSubSearchQuery={setSubSearchQuery}
            allFiles={allFiles}
            formatShortDate={formatShortDate}
          />
        )}

        {subView === 'links' && (
          <RoomLinksView
            subSearchQuery={subSearchQuery}
            onSetSubSearchQuery={setSubSearchQuery}
            allLinks={allLinks}
            formatDayMonth={formatDayMonth}
          />
        )}

        {subView === 'members' && (
          <RoomMembersView
            room={room}
            membersList={membersList}
            subSearchQuery={subSearchQuery}
            onSetSubSearchQuery={setSubSearchQuery}
            currentUserUid={currentUserUid}
            currentUserEmail={currentUserEmail}
            memberMetaMap={memberMetaMap}
            memberNamesMap={memberNamesMap}
            knownUsersDirectory={knownUsersDirectory}
            acceptedFriendUids={acceptedFriendUids}
            dmNicknames={dmNicknames}
            canInviteMembers={!isDirect && !isOfficial}
            onAddMembers={handleAddMembers}
            onOpenUserProfile={onOpenUserProfile}
            onStartDirectMessage={onStartDirectMessage}
          />
        )}

        {subView === 'mutual_groups' && (
          <RoomMutualGroupsView
            mutualGroups={mutualGroups}
            variant={variant}
            onSelectRoom={onSelectRoom}
            onClose={onClose}
          />
        )}

        {subView === 'reminders' && (
          <RoomRemindersView
            roomId={room.id}
            roomReminders={roomReminders}
            onAddReminder={addRoomReminder}
            onToggleReminder={toggleRoomReminder}
            onDeleteReminder={deleteRoomReminder}
          />
        )}

        {subView === 'translate' && (
          <RoomTranslateView
            roomId={room.id}
            isRoomTranslationEnabled={isRoomTranslationEnabled}
            effectiveRoomTranslationLang={effectiveRoomTranslationLang}
            activeRoomTranslationLangObj={activeRoomTranslationLangObj}
            defaultMessageLangObj={defaultMessageLangObj}
            translateSearchQuery={translateSearchQuery}
            onSetTranslateSearchQuery={setTranslateSearchQuery}
            onSetRoomTranslation={setRoomTranslation}
          />
        )}

        {subView === 'edit_group' && canEditRoom && (
          <RoomEditGroupView
            room={room}
            roomName={roomName}
            onSetRoomName={setRoomName}
            roomDesc={roomDesc}
            onSetRoomDesc={setRoomDesc}
            selectedColor={selectedColor}
            onSetSelectedColor={setSelectedColor}
            customAvatar={customAvatar}
            onSetCustomAvatar={setCustomAvatar}
            avatarSaveSuccess={avatarSaveSuccess}
            onNotifyAvatarSelected={() => {
              setAvatarSaveSuccess(true);
              setTimeout(() => setAvatarSaveSuccess(false), 2500);
            }}
            saveSuccess={saveSuccess}
            hasUnsavedChanges={hasUnsavedChanges}
            isSaving={isSaving}
            fileInputRef={fileInputRef}
            onOpenZoomImage={setViewingZoomImage}
            onSaveInfo={handleSaveInfo}
          />
        )}
      </div>

      <RoomDetailsPortals
        roomId={room.id}
        roomName={room.name}
        isOfficial={isOfficial}
        autoWeeklyReset={Boolean(room.autoWeeklyReset)}
        totalMessagesCount={messages.length}
        dmPeerDisplayName={dmPeer?.displayName}
        showResetServerModal={showResetServerModal}
        onCloseResetServerModal={() => setShowResetServerModal(false)}
        viewingZoomImage={viewingZoomImage}
        onCloseZoomImage={() => setViewingZoomImage(null)}
        showCreateGroupModal={showCreateGroupModal}
        onCloseCreateGroupModal={() => setShowCreateGroupModal(false)}
        groupWithPeerName={groupWithPeerName}
        onSetGroupWithPeerName={setGroupWithPeerName}
        isCreatingGroup={isCreatingGroup}
        onCreateGroupWithPeer={handleCreateGroupWithPeer}
        showClearConfirm={showClearConfirm}
        onCloseClearConfirm={() => setShowClearConfirm(false)}
        onConfirmClearHistory={() => {
          clearRoomHistoryForUser(room.id, Date.now());
          onClearHistory?.();
          setShowClearConfirm(false);
        }}
        showDissolveModal={showDissolveModal}
        onCloseDissolveModal={() => setShowDissolveModal(false)}
        finalMessage={finalMessage}
        onSetFinalMessage={setFinalMessage}
        isDeleting={isDeleting}
        onDissolveRoom={handleDissolveRoom}
        showLeaveConfirm={showLeaveConfirm}
        onCloseLeaveConfirm={() => setShowLeaveConfirm(false)}
        onExecuteLeaveRoom={executeLeaveRoom}
      />
    </div>
  );

  if (variant === 'docked') {
    return (
      <aside className="fixed inset-0 z-[80] md:static md:z-auto w-full md:w-[314px] lg:w-[336px] shrink-0 h-full md:border-l border-slate-800/90 flex flex-col overflow-hidden">
        {panelBody}
      </aside>
    );
  }

  return (
    <ViewportModalPortal onClose={onClose}>
      <div
        className="fixed inset-0 z-[90] flex justify-end bg-slate-950/60 animate-in fade-in duration-150 overscroll-none"
        onClick={onClose}
      >
        <div
          className="w-full max-w-[360px] h-full border-l border-slate-800 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {panelBody}
        </div>
      </div>
    </ViewportModalPortal>
  );
};
