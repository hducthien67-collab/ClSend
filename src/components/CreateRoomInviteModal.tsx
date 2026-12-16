import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Check, MessagesSquare, Search, UserCheck, Users, X } from 'lucide-react';
import { doc, setDoc, updateDoc, type Firestore } from '../supabase/firestoreCompat';
import { ViewportModalPortal } from './ViewportModalPortal';
import type { ChatRoom, RoomMember } from '../types';
import type { DirectPeerInput } from '../utils/chatPreferences';
import { pickRandomVibrantRoomColor } from '../utils/friends';
import { cleanFirestoreObject } from '../utils/firestoreClean';
import { trackAchievementActivity } from '../utils/achievements';
import { pickLang, useLanguage } from '../context/LanguageContext';
import { compressGroupAvatarImage } from './room-details/types';

interface CreateRoomInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  db: Firestore;
  currentUser: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
  } | null;
  userProfile?: any;
  settings?: {
    deviceName?: string;
    avatarColor?: string;
  };
  isCurrentUserDev: boolean;
  knownUsersDirectory: DirectPeerInput[];
  acceptedFriendUids: Set<string>;
  dmNicknames?: Record<string, string>;
  memberMetaMap: Record<string, { displayName?: string; avatarUrl?: string; avatarColor?: string; isOnline?: boolean; isDev?: boolean; isWebAdmin?: boolean }>;
  onRoomReady: (roomId: string) => void;
}

export const CreateRoomInviteModal: React.FC<CreateRoomInviteModalProps> = ({
  isOpen,
  onClose,
  db,
  currentUser,
  userProfile,
  settings,
  isCurrentUserDev,
  knownUsersDirectory,
  acceptedFriendUids,
  dmNicknames = {},
  memberMetaMap,
  onRoomReady,
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [step, setStep] = useState<'details' | 'invite'>('details');
  const [roomName, setRoomName] = useState('');
  const [roomAvatar, setRoomAvatar] = useState('');
  const [allowJoinByCode, setAllowJoinByCode] = useState(false);
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);
  const [autoRoomColor, setAutoRoomColor] = useState(() => pickRandomVibrantRoomColor());
  const [isCreating, setIsCreating] = useState(false);

  const [createdRoom, setCreatedRoom] = useState<ChatRoom | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [isInviting, setIsInviting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep('details');
      setRoomName('');
      setRoomAvatar('');
      setAllowJoinByCode(false);
      setIsDraggingAvatar(false);
      setAutoRoomColor(pickRandomVibrantRoomColor());
      setCreatedRoom(null);
      setMemberSearch('');
      setSelectedUids([]);
      setIsCreating(false);
      setIsInviting(false);
    }
  }, [isOpen]);

  const handleAvatarFile = async (file?: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressGroupAvatarImage(file);
      if (compressed) setRoomAvatar(compressed);
    } catch {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setRoomAvatar((ev.target?.result as string) || '');
      };
      reader.readAsDataURL(file);
    }
  };

  const candidateUsers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const qClean = q.replace(/^@+/, '');

    const list = knownUsersDirectory
      .filter((u) => u.uid && u.uid !== currentUser?.uid)
      .filter((u) => {
        if (!q) return true;
        const nickname = (dmNicknames[u.uid] || '').toLowerCase();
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
      .sort((a, b) => {
        const friendA = acceptedFriendUids.has(a.uid) ? 1 : 0;
        const friendB = acceptedFriendUids.has(b.uid) ? 1 : 0;
        if (friendA !== friendB) return friendB - friendA;
        const onlineA = memberMetaMap[a.uid]?.isOnline ? 1 : 0;
        const onlineB = memberMetaMap[b.uid]?.isOnline ? 1 : 0;
        if (onlineA !== onlineB) return onlineB - onlineA;
        return (a.displayName || '').localeCompare(b.displayName || '');
      });

    return list;
  }, [knownUsersDirectory, memberSearch, currentUser?.uid, dmNicknames, memberMetaMap, acceptedFriendUids]);

  if (!isOpen) return null;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !roomName.trim() || isCreating) return;
    setIsCreating(true);

    const roomId = `room-${Date.now()}`;
    const isCreatorWebAdmin = !isCurrentUserDev && Boolean(userProfile?.isWebAdmin);
    const chosenColor = autoRoomColor || pickRandomVibrantRoomColor();
    const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();

    const creatorMember: RoomMember = {
      uid: currentUser.uid,
      displayName: userProfile?.displayName || currentUser.displayName || settings?.deviceName || pick('Trưởng phòng', 'Room Owner', '房主'),
      deviceName: settings?.deviceName || 'Web',
      avatarColor: settings?.avatarColor || '#10b981',
      role: 'owner',
      joinedAt: new Date().toISOString(),
      email: currentUser.email || '',
      isDev: isCurrentUserDev,
      isWebAdmin: isCreatorWebAdmin,
    };

    const roomPayload: ChatRoom = {
      id: roomId,
      name: roomName.trim(),
      code: randomCode,
      isPrivate: true,
      allowJoinByCode,
      createdBy: currentUser.uid,
      createdByName: userProfile?.displayName || currentUser.displayName || pick('Người dùng', 'User', '用户'),
      ownerId: currentUser.uid,
      ownerName: userProfile?.displayName || currentUser.displayName || pick('Trưởng phòng', 'Room Owner', '房主'),
      avatar: roomAvatar || '',
      avatarColor: chosenColor,
      createdAt: new Date().toISOString(),
      description: '',
      members: [creatorMember],
      membersCount: 1,
    };

    try {
      await setDoc(doc(db, 'rooms', roomId), cleanFirestoreObject(roomPayload));
      trackAchievementActivity(currentUser.uid, 'room_join_or_create', 1, {
        isDev: isCurrentUserDev,
        isWebAdmin: isCreatorWebAdmin,
      }).catch(() => {});
      setCreatedRoom(roomPayload);
      setStep('invite');
    } catch (err) {
      console.error('Create room error:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const toggleSelectUser = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSkipInvite = () => {
    if (!createdRoom) {
      onClose();
      return;
    }
    const rid = createdRoom.id;
    onClose();
    onRoomReady(rid);
  };

  const handleAcceptInvite = async () => {
    if (!createdRoom || selectedUids.length === 0 || isInviting) return;
    setIsInviting(true);
    try {
      const existingMembers = createdRoom.members || [];
      const existingUidSet = new Set(existingMembers.map((m) => m.uid));
      const nowIso = new Date().toISOString();

      const addedMembers: RoomMember[] = selectedUids
        .filter((uid) => !existingUidSet.has(uid))
        .map((uid) => {
          const peer = knownUsersDirectory.find((u) => u.uid === uid);
          const liveMeta = memberMetaMap[uid];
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

      const mergedMembers = [...existingMembers, ...addedMembers];
      await updateDoc(doc(db, 'rooms', createdRoom.id), {
        members: mergedMembers,
        membersCount: mergedMembers.length,
      });

      const rid = createdRoom.id;
      onClose();
      onRoomReady(rid);
    } catch (err) {
      console.error('Add members after create room error:', err);
    } finally {
      setIsInviting(false);
    }
  };

  return (
    <ViewportModalPortal onClose={step === 'invite' ? handleSkipInvite : onClose}>
      <div className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-150 overscroll-none">
        <div
          className={`bg-slate-900 border border-slate-800 rounded-3xl w-full shadow-2xl overflow-hidden flex flex-col ${
            step === 'details' ? 'max-w-xl' : 'max-w-2xl max-h-[88vh]'
          }`}
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {step === 'details' ? (
                <MessagesSquare className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <Users className="w-5 h-5 text-emerald-400 shrink-0" />
              )}
              <h3 className="text-base sm:text-lg font-bold text-white truncate">
                {step === 'details'
                  ? pick('Tạo phòng mới', 'Create Room', '创建房间')
                  : pick('Thêm thành viên', 'Add Members', '添加成员')}
              </h3>
            </div>
            <button
              type="button"
              onClick={step === 'invite' ? handleSkipInvite : onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {step === 'details' ? (
            <form onSubmit={handleCreateSubmit} className="p-6 space-y-5">
              {/* Avatar + Drag & Drop Upload */}
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingAvatar(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  e.dataTransfer.dropEffect = 'copy';
                  if (!isDraggingAvatar) setIsDraggingAvatar(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setIsDraggingAvatar(false);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingAvatar(false);
                  const file = e.dataTransfer.files?.[0];
                  void handleAvatarFile(file);
                }}
                className={`flex items-center gap-4 p-4 rounded-2xl border-2 border-dashed transition-colors ${
                  isDraggingAvatar
                    ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-500/25'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-2xl shadow-md shrink-0 border border-white/10 overflow-hidden"
                  style={{ backgroundColor: autoRoomColor }}
                >
                  {roomAvatar ? (
                    <img src={roomAvatar} alt="Room Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span>{(roomName.trim() || 'P').charAt(0).toUpperCase()}</span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="cursor-pointer px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-slate-700 flex items-center gap-2 transition-colors">
                      <Camera className="w-4 h-4 text-emerald-400" />
                      <span>{pick('Chọn ảnh', 'Upload photo', '选择头像')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          void handleAvatarFile(file);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    {roomAvatar && (
                      <button
                        type="button"
                        onClick={() => setRoomAvatar('')}
                        className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {pick('Xóa ảnh', 'Remove', '移除')}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {isDraggingAvatar
                      ? pick('Thả ảnh vào đây để đặt làm ảnh phòng', 'Drop image here as room avatar', '松开以设为房间头像')
                      : pick('Kéo thả ảnh vào khung này hoặc bấm Chọn ảnh', 'Drag & drop an image here or click Upload photo', '拖放图片到此处或点击选择头像')}
                  </p>
                </div>
              </div>

              {/* Room Name */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
                  {pick('Tên phòng', 'Room name', '房间名称')}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder={pick('Nhập tên phòng...', 'Enter room name...', '输入房间名称...')}
                  className="w-full px-4 py-3 bg-slate-950/80 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              {/* Allow Join By Code Toggle */}
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">
                    {pick('Cho phép ghép phòng bằng mã', 'Allow joining by room code', '允许通过房间码加入')}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {pick(
                      'Mặc định ẩn mã vì là phòng riêng tư. Bật nếu muốn xem và chia sẻ mã trong mục (i).',
                      'Code stays hidden on private rooms by default. Enable to view and share it in (i).',
                      '私密房间默认隐藏房间码。开启后可在 (i) 中查看和分享。'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowJoinByCode}
                  onClick={() => setAllowJoinByCode((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    allowJoinByCode ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      allowJoinByCode ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white rounded-xl bg-slate-800/70 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {pick('Hủy', 'Cancel', '取消')}
                </button>
                <button
                  type="submit"
                  disabled={!roomName.trim() || isCreating}
                  className="px-6 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white shadow-md shadow-emerald-600/20 transition-all active:scale-95 cursor-pointer"
                >
                  {isCreating ? pick('Đang tạo...', 'Creating...', '创建中...') : pick('Tạo phòng ngay', 'Create room now', '立即创建房间')}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Step 2: Select Friends / Search Users */}
              <div className="px-6 py-4 border-b border-slate-800/80 bg-slate-950/35 space-y-2.5 shrink-0">
                <p className="text-[11px] text-slate-400">
                  {pick(
                    'Có thể chọn thêm cả bạn bè lẫn người dùng chưa kết bạn trên ClSend.',
                    'You can add both friends and non-friends on ClSend.',
                    '您可以同时添加好友或尚未加好友的 ClSend 用户。'
                  )}
                </p>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder={pick('Tìm tên, tên đệm, @username hoặc ID...', 'Search name, @username or user ID...', '按姓名、@用户名或 ID 搜索...')}
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  {memberSearch && (
                    <button
                      type="button"
                      onClick={() => setMemberSearch('')}
                      className="absolute right-3 top-2.5 text-slate-500 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {selectedUids.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {selectedUids.map((uid) => {
                      const peer = knownUsersDirectory.find((u) => u.uid === uid);
                      const label = dmNicknames[uid] || memberMetaMap[uid]?.displayName || peer?.displayName || uid.slice(0, 6);
                      return (
                        <button
                          key={uid}
                          type="button"
                          onClick={() => toggleSelectUser(uid)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold hover:bg-rose-500/20 hover:border-rose-500/40 hover:text-rose-200 transition-colors cursor-pointer"
                        >
                          <span className="truncate max-w-[140px]">{label}</span>
                          <X className="w-3 h-3 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-1.5 min-h-[260px]">
                {candidateUsers.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-12">
                    {pick('Không tìm thấy người dùng.', 'No matching users.', '未找到用户。')}
                  </p>
                ) : (
                  candidateUsers.map((peer) => {
                    const isSelected = selectedUids.includes(peer.uid);
                    const isFriend = acceptedFriendUids.has(peer.uid);
                    const liveMeta = memberMetaMap[peer.uid];
                    const peerOnline = Boolean(liveMeta?.isOnline);
                    const peerAvatar = liveMeta?.avatarUrl || peer.avatarUrl;
                    const peerColor = liveMeta?.avatarColor || peer.avatarColor || '#10b981';
                    const peerName = dmNicknames[peer.uid] || liveMeta?.displayName || peer.displayName || pick('Người dùng', 'User', '用户');
                    const subLabel = [
                      peer.username ? `@${peer.username.replace(/^@+/, '')}` : '',
                      peer.uid.slice(0, 10),
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <button
                        key={peer.uid}
                        type="button"
                        onClick={() => toggleSelectUser(peer.uid)}
                        className={`w-full px-3.5 py-3 rounded-2xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                            : 'bg-slate-950/45 hover:bg-slate-800/70 border-slate-800/80 text-slate-200'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm overflow-hidden border border-white/10"
                            style={{ backgroundColor: peerColor }}
                          >
                            {peerAvatar ? (
                              <img src={peerAvatar} alt={peerName} className="w-full h-full object-cover" />
                            ) : (
                              <span>{peerName.charAt(0).toUpperCase()}</span>
                            )}
                          </div>
                          {peerOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-900" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold truncate">{peerName}</span>
                            {isFriend && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300 shrink-0">
                                <UserCheck className="w-3 h-3" />
                                {pick('Bạn bè', 'Friend', '好友')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 font-mono truncate">{subLabel}</p>
                        </div>

                        <div
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                              : 'bg-slate-900 border-slate-700 text-transparent'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer: Bỏ qua & Chấp nhận (disabled until >= 1 selected) */}
              <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
                <span className="text-xs text-slate-400 font-medium tabular-nums">
                  {selectedUids.length > 0
                    ? pick(`Đã chọn ${selectedUids.length}`, `${selectedUids.length} selected`, `已选择 ${selectedUids.length}`)
                    : pick('Chưa chọn thành viên', 'None selected', '未选择成员')}
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSkipInvite}
                    className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {pick('Bỏ qua', 'Skip', '跳过')}
                  </button>
                  <button
                    type="button"
                    disabled={selectedUids.length === 0 || isInviting}
                    onClick={handleAcceptInvite}
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all active:scale-95 cursor-pointer"
                  >
                    {isInviting ? pick('Đang thêm...', 'Adding...', '添加中...') : pick('Chấp nhận', 'Accept', '确认')}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </ViewportModalPortal>
  );
};
