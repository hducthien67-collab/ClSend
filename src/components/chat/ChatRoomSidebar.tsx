import React, { useState } from 'react';
import type { Firestore } from '../../supabase/firestoreCompat';
import {
  BellOff,
  EyeOff,
  Key,
  Lock,
  MessageCircle,
  MessagesSquare,
  Pin,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { ChatRoom } from '../types';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  getAnnouncementRoomTitle,
  getAnnouncementRoomDesc,
} from '../../utils/announcements';
import {
  ChatUserPreferences,
  DirectPeerInput,
  resolveDirectPeer,
} from '../../utils/chatPreferences';
import {
  acceptFriendRequest,
  declineOrCancelFriendship,
  sendFriendRequest,
  type FriendshipRecord,
  type FriendshipSnapshotState,
} from '../../utils/friends';
import { MemberMetaEntry } from './ChatMessageFeed';
import { notifyScrolling } from '../../utils/scrollPerformance';

interface ChatRoomSidebarProps {
  db: Firestore;
  currentUserUid?: string;
  mobileTab: 'rooms' | 'chat';
  isRoomsSidebarCollapsed: boolean;
  activeRoomId: string;
  sidebarSearch: string;
  onChangeSidebarSearch: (val: string) => void;
  joinError: string | null;
  onClearJoinError: () => void;
  sidebarFilter: 'all' | 'groups' | 'direct' | 'waiting';
  onChangeSidebarFilter: (val: 'all' | 'groups' | 'direct' | 'waiting') => void;
  totalWaitingBadgeCount: number;
  visibleRooms: ChatRoom[];
  unifiedSearchUsers: DirectPeerInput[];
  unlinkedIncomingRequests: FriendshipRecord[];
  hiddenAccessibleCount: number;
  showHiddenRooms: boolean;
  onToggleShowHiddenRooms: () => void;
  knownUsersDirectory: DirectPeerInput[];
  friendshipState: FriendshipSnapshotState;
  friendBusyUid: string | null;
  onSetFriendBusyUid: (uid: string | null) => void;
  chatPrefs: ChatUserPreferences;
  memberMetaMap: Record<string, MemberMetaEntry>;
  memberNamesMap: Record<string, string>;
  onJoinRoomByCode: (code: string) => Promise<boolean> | void;
  onStartDirectMessage: (peer: Omit<DirectPeerInput, 'uid' | 'displayName'> & { uid?: string; displayName?: string }) => Promise<void>;
  onSelectRoom: (roomId: string) => void;
  onSwitchToChatTab: () => void;
  onOpenNewDmModal: () => void;
  onOpenCreateModal: () => void;
}

export const ChatRoomSidebar: React.FC<ChatRoomSidebarProps> = ({
  db,
  currentUserUid,
  mobileTab,
  isRoomsSidebarCollapsed,
  activeRoomId,
  sidebarSearch,
  onChangeSidebarSearch,
  joinError,
  onClearJoinError,
  sidebarFilter,
  onChangeSidebarFilter,
  totalWaitingBadgeCount,
  visibleRooms,
  unifiedSearchUsers,
  unlinkedIncomingRequests,
  hiddenAccessibleCount,
  showHiddenRooms,
  onToggleShowHiddenRooms,
  knownUsersDirectory,
  friendshipState,
  friendBusyUid,
  onSetFriendBusyUid,
  chatPrefs,
  memberMetaMap,
  memberNamesMap,
  onJoinRoomByCode,
  onStartDirectMessage,
  onSelectRoom,
  onSwitchToChatTab,
  onOpenNewDmModal,
  onOpenCreateModal,
}) => {
  const { t, currentLang } = useLanguage();
  const pick = <T = string,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isJoiningByCode, setIsJoiningByCode] = useState(false);

  return (
    <div
      className={`${
        mobileTab === 'rooms' ? 'flex' : isRoomsSidebarCollapsed ? 'hidden' : 'hidden md:flex'
      } w-full md:w-[276px] lg:w-[298px] bg-slate-950/60 md:border-r border-slate-800/90 flex-col overflow-hidden shrink-0`}
    >
      {/* Sidebar Header (Aligned 54px height with Chat Room Header) */}
      <div className="h-[54px] px-3.5 border-b border-slate-800/90 bg-slate-950/80 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MessagesSquare className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-sm font-bold text-white truncate">{t('chat.rooms')}</h2>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            id="new-dm-btn"
            type="button"
            onClick={onOpenNewDmModal}
            title={pick('Nhắn tin riêng với người dùng', 'New direct message', '新建私聊')}
            className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-emerald-400 border border-slate-800 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
          </button>
          <button
            id="create-room-btn"
            type="button"
            onClick={onOpenCreateModal}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('chat.new_room')}</span>
          </button>
        </div>
      </div>

      {/* Unified Search (Users/Friends + Chats) & Filter Tabs */}
      <div className="px-3 py-2 border-b border-slate-800/80 bg-slate-950/35 space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2 pointer-events-none" />
          <input
            type="text"
            value={sidebarSearch}
            onChange={(e) => onChangeSidebarSearch(e.target.value)}
            placeholder={pick('Tìm bạn bè, hội thoại...', 'Search friends or chats...', '搜索好友或会话...')}
            className="w-full pl-8 pr-7 py-1.5 bg-slate-950/80 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
          {sidebarSearch && (
            <button
              type="button"
              onClick={() => onChangeSidebarSearch('')}
              className="absolute right-2 top-1.5 text-slate-500 hover:text-slate-300 cursor-pointer"
              title={pick('Xóa tìm kiếm', 'Clear search', '清除搜索')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Segmented filter tabs: Tất cả / Nhóm / Cá nhân / Chờ */}
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-900/90 border border-slate-800/80 text-[11px] font-semibold">
          {(
            [
              { id: 'all', label: pick('Tất cả', 'All', '全部'), count: 0 },
              { id: 'groups', label: pick('Nhóm', 'Groups', '群聊'), count: 0 },
              { id: 'direct', label: pick('Cá nhân', 'Direct', '私聊'), count: 0 },
              { id: 'waiting', label: pick('Chờ', 'Waiting', '待确认'), count: totalWaitingBadgeCount },
            ] as const
          ).map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => onChangeSidebarFilter(tabItem.id)}
              className={`clsend-nav-item py-1 px-1 rounded-md transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 ${
                sidebarFilter === tabItem.id
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tabItem.label}</span>
              {tabItem.count > 0 && (
                <span className="px-1 min-w-[16px] h-4 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {tabItem.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Compact High-Density Room, Unified Search Actions & DM List */}
      <div
        key={sidebarFilter}
        onScroll={(e) => notifyScrolling(e.currentTarget)}
        className="clsend-enter flex-1 overflow-y-auto p-1.5 space-y-1"
      >
        {/* Unified Search Actions: Add Friend / DM Users */}
        {sidebarSearch.trim() && unifiedSearchUsers.length > 0 && (
            <div className="mb-1.5 p-1.5 rounded-xl bg-slate-900/85 border border-slate-800/90 space-y-1">
              {unifiedSearchUsers.map((peer) => {
                const isFriend = friendshipState.acceptedFriendUids.has(peer.uid);
                const isIncoming = friendshipState.incomingPendingUids.has(peer.uid);
                const isOutgoing = friendshipState.outgoingPendingUids.has(peer.uid);
                const liveMeta = memberMetaMap[peer.uid];
                const peerName = chatPrefs.dmNicknames[peer.uid] || liveMeta?.displayName || peer.displayName;
                const peerAvatar = liveMeta?.avatarUrl || peer.avatarUrl;
                const peerColor = liveMeta?.avatarColor || peer.avatarColor || '#10b981';

                return (
                  <div
                    key={peer.uid}
                    className="px-2 py-1.5 rounded-lg hover:bg-slate-800/70 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onStartDirectMessage(peer)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[11px] shrink-0 overflow-hidden border border-white/10"
                        style={{ backgroundColor: peerColor }}
                      >
                        {peerAvatar ? (
                          <img src={peerAvatar} alt={peerName} className="w-full h-full object-cover" />
                        ) : (
                          <span>{(peerName || 'U').charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{peerName}</p>
                        {peer.username && (
                          <p className="text-[10px] text-slate-400 font-mono truncate">@{peer.username.replace(/^@+/, '')}</p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {isFriend ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" />
                          {pick('Bạn bè', 'Friend', '好友')}
                        </span>
                      ) : isIncoming ? (
                        <button
                          type="button"
                          disabled={friendBusyUid === peer.uid}
                          onClick={async () => {
                            if (!currentUserUid) return;
                            onSetFriendBusyUid(peer.uid);
                            try {
                              await acceptFriendRequest(db, currentUserUid, peer.uid);
                            } finally {
                              onSetFriendBusyUid(null);
                            }
                          }}
                          className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          {pick('Chấp nhận', 'Accept', '同意')}
                        </button>
                      ) : isOutgoing ? (
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-medium">
                          {pick('Đã gửi', 'Sent', '已发送')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={friendBusyUid === peer.uid}
                          onClick={async () => {
                            if (!currentUserUid) return;
                            onSetFriendBusyUid(peer.uid);
                            try {
                              await sendFriendRequest(db, currentUserUid, peer.uid, friendshipState.byPeerUid[peer.uid]);
                            } finally {
                              onSetFriendBusyUid(null);
                            }
                          }}
                          className="px-2 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>{pick('Kết bạn', 'Add', '加好友')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
        )}

        {/* Incoming Friend Requests without existing DM room when viewing "Chờ" */}
        {sidebarFilter === 'waiting' && unlinkedIncomingRequests.length > 0 && (
          <div className="space-y-1 mb-1.5">
            {unlinkedIncomingRequests.map((req) => {
              const peerUid = req.requesterId;
              const peerMeta = memberMetaMap[peerUid];
              const peerDir = knownUsersDirectory.find((u) => u.uid === peerUid);
              const peerName = chatPrefs.dmNicknames[peerUid] || peerMeta?.displayName || peerDir?.displayName || pick('Người dùng', 'User', '用户');
              const peerAvatar = peerMeta?.avatarUrl || peerDir?.avatarUrl;
              const peerColor = peerMeta?.avatarColor || peerDir?.avatarColor || '#10b981';

              return (
                <div
                  key={req.id}
                  className="p-2 rounded-lg bg-slate-900/70 border border-amber-500/25 flex items-center gap-2.5"
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0 overflow-hidden"
                    style={{ backgroundColor: peerColor }}
                  >
                    {peerAvatar ? (
                      <img src={peerAvatar} alt={peerName} className="w-full h-full object-cover" />
                    ) : (
                      <span>{peerName.charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white truncate">{peerName}</p>
                    <p className="text-[10px] text-amber-300/90 truncate">{pick('Lời mời kết bạn', 'Friend request', '好友请求')}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => currentUserUid && acceptFriendRequest(db, currentUserUid, peerUid)}
                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {pick('Kết bạn', 'Accept', '同意')}
                    </button>
                    <button
                      type="button"
                      onClick={() => currentUserUid && declineOrCancelFriendship(db, currentUserUid, peerUid)}
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
                      title={pick('Bỏ qua', 'Ignore', '忽略')}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {visibleRooms.length === 0 && !(sidebarFilter === 'waiting' && unlinkedIncomingRequests.length > 0) ? (
          <div className="px-3 py-8 text-center text-xs text-slate-500 space-y-2">
            <p>
              {sidebarFilter === 'waiting'
                ? pick('Không có tin nhắn hay lời mời chờ nào.', 'No pending requests.', '暂无待确认消息或请求。')
                : sidebarFilter === 'direct'
                ? pick('Chưa có cuộc trò chuyện riêng nào.', 'No direct conversations yet.', '暂无私聊会话。')
                : pick('Không tìm thấy hội thoại phù hợp.', 'No matching conversations.', '未找到匹配的会话。')}
            </p>
            {sidebarFilter === 'direct' && (
              <button
                type="button"
                onClick={onOpenNewDmModal}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{pick('Bắt đầu nhắn tin', 'Start a chat', '发起私聊')}</span>
              </button>
            )}
          </div>
        ) : (
          visibleRooms.map((room) => {
            const isActive = room.id === activeRoomId;
            const isPinned = chatPrefs.pinnedRoomIds.includes(room.id);
            const isMuted = chatPrefs.mutedRoomIds.includes(room.id);
            const isHiddenRoom = chatPrefs.hiddenRoomIds.includes(room.id);
            const isOwner = room.ownerId === currentUserUid || room.createdBy === currentUserUid;
            const dmPeer = room.isDirect
              ? resolveDirectPeer(room, currentUserUid, memberMetaMap, memberNamesMap, chatPrefs.dmNicknames)
              : null;

            return (
              <button
                key={room.id}
                id={`room-item-${room.id}`}
                type="button"
                onClick={() => {
                  onSelectRoom(room.id);
                  onSwitchToChatTab();
                }}
                className={`clsend-card-interactive w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center gap-2.5 group cursor-pointer border ${
                  isActive
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-white'
                    : 'text-slate-300 hover:bg-slate-800/55 border-transparent'
                }`}
              >
                {/* Avatar thumbnail (circle for 1-1 DM, rounded-lg for group room) */}
                <div className="relative shrink-0">
                  <div
                    className={`w-9 h-9 ${room.isDirect ? 'rounded-full' : 'rounded-lg'} flex items-center justify-center text-white font-bold text-xs border border-white/10 overflow-hidden`}
                    style={{
                      backgroundColor: dmPeer
                        ? dmPeer.avatarColor || '#10b981'
                        : room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                        ? '#059669'
                        : room.avatarColor || '#10b981',
                    }}
                  >
                    {dmPeer ? (
                      dmPeer.avatarUrl ? (
                        <img src={dmPeer.avatarUrl} alt={dmPeer.displayName} className="w-full h-full object-cover" />
                      ) : (
                        <span>{(dmPeer.displayName || 'U').charAt(0).toUpperCase()}</span>
                      )
                    ) : room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
                      <img src={DEFAULT_ANNOUNCEMENT_ROOM_AVATAR} alt={getAnnouncementRoomTitle(currentLang)} className="w-full h-full object-cover" />
                    ) : room.avatar ? (
                      <img src={room.avatar} alt={room.name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{(room.name || 'P').charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  {dmPeer?.isOnline && (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-950"
                      title={pick('Đang hoạt động', 'Online', '在线')}
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 min-w-0">
                      {!room.isDirect && room.isPrivate !== false && room.id !== PUBLIC_ANNOUNCEMENT_ROOM_ID && (
                        <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                      )}
                      <span className="font-semibold text-[13px] truncate">
                        {dmPeer
                          ? dmPeer.displayName
                          : room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                          ? getAnnouncementRoomTitle(currentLang)
                          : room.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {isPinned && <Pin className="w-3 h-3 text-emerald-400" />}
                      {isMuted && <BellOff className="w-3 h-3 text-slate-500" />}
                      {!room.isDirect && (room.isPrivate === false || room.allowJoinByCode) && room.id !== 'public-relay-lounge' && (
                        <span className="text-[10px] font-mono tabular-nums text-amber-400/90">
                          {room.code}
                        </span>
                      )}
                    </div>
                  </div>

                  {dmPeer ? (
                    <p className="text-[11px] text-slate-400 truncate mt-0.5 flex items-center gap-1">
                      <span className={dmPeer.isOnline ? 'text-emerald-400' : 'text-slate-400'}>
                        {dmPeer.isOnline
                          ? pick('Đang hoạt động', 'Active now', '当前在线')
                          : pick('Tin nhắn riêng', 'Direct message', '私聊')}
                      </span>
                      {isHiddenRoom && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="text-slate-500">{pick('Đã ẩn', 'Hidden', '已隐藏')}</span>
                        </>
                      )}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-400 truncate mt-0.5 flex items-center gap-1">
                      <span className={room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? 'text-emerald-400' : isOwner ? 'text-amber-300/90' : 'text-slate-400'}>
                        {room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                          ? t('chat.public')
                          : isOwner
                          ? t('chat.owner')
                          : t('chat.member')}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="truncate">
                        {room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                          ? getAnnouncementRoomDesc(currentLang)
                          : (room.description || (room.isPrivate !== false ? pick('Phòng riêng tư', 'Private room', '私密房间') : pick('Phòng cộng đồng', 'Community room', '社区聊天室')))}
                      </span>
                    </p>
                  )}
                </div>
              </button>
            );
          })
        )}

        {hiddenAccessibleCount > 0 && (
          <button
            type="button"
            onClick={onToggleShowHiddenRooms}
            className="w-full mt-1 px-2.5 py-2 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-900/80 flex items-center justify-between gap-2 transition-colors cursor-pointer border border-dashed border-slate-800/80"
          >
            <span className="flex items-center gap-1.5">
              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {showHiddenRooms
                  ? pick('Thu gọn trò chuyện đã ẩn', 'Hide hidden conversations', '收起已隐藏会话')
                  : pick('{count} trò chuyện đã ẩn', '{count} hidden conversation(s)', '{count} 个已隐藏会话').replace(
                      '{count}',
                      String(hiddenAccessibleCount)
                    )}
              </span>
            </span>
            <span className="text-[10px] font-mono tabular-nums text-slate-500">
              {showHiddenRooms ? '−' : '+'}
            </span>
          </button>
        )}
      </div>

      {/* Compact Bottom Join-by-Code Bar ("Ghép phòng") */}
      <div className="px-2.5 py-2 border-t border-slate-800/80 bg-slate-950/60 shrink-0 space-y-1.5">
        {joinError && (
          <p className="text-[11px] text-rose-400 leading-tight px-0.5">{joinError}</p>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!joinCodeInput.trim() || isJoiningByCode) return;
            setIsJoiningByCode(true);
            try {
              const joined = await onJoinRoomByCode(joinCodeInput);
              if (joined) setJoinCodeInput('');
            } finally {
              setIsJoiningByCode(false);
            }
          }}
          className="flex items-center gap-1.5"
        >
          <div className="relative flex-1 min-w-0">
            <Key className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2 pointer-events-none" />
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => {
                setJoinCodeInput(e.target.value);
                if (joinError) onClearJoinError();
              }}
              placeholder={pick('Mã ghép phòng...', 'Room code...', '房间码...')}
              className="w-full pl-8 pr-2.5 py-1.5 bg-slate-900/90 border border-slate-800 rounded-lg text-xs font-mono text-white placeholder:font-sans placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={!joinCodeInput.trim() || isJoiningByCode}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isJoiningByCode ? '...' : pick('Ghép phòng', 'Join', '加入')}
          </button>
        </form>
      </div>
    </div>
  );
};
