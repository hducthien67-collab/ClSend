import React, { useState } from 'react';
import type { Firestore } from '../../../supabase/firestoreCompat';
import {
  BellOff,
  Crown,
  EyeOff,
  Key,
  MessageCircle,
  MessagesSquare,
  Pin,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ChatRoom } from '../../../types';
import { useLanguage, pickLang } from '../../../context/LanguageContext';
import {
  PUBLIC_ANNOUNCEMENT_ROOM_ID,
  DEFAULT_ANNOUNCEMENT_ROOM_AVATAR,
  getAnnouncementRoomTitle,
  getAnnouncementRoomDesc,
} from '../../../utils/announcements';
import {
  ChatUserPreferences,
  DirectPeerInput,
  resolveDirectPeer,
} from '../../../utils/chatPreferences';
import {
  acceptFriendRequest,
  declineOrCancelFriendship,
  sendFriendRequest,
  type FriendshipRecord,
  type FriendshipSnapshotState,
} from '../../../utils/friends';
import { isDevUser } from '../../../utils/devModeration';
import { CreateRoomInviteModal } from '../../CreateRoomInviteModal';
import { MobileMemberMetaEntry } from './MobileChatMessageFeed';

interface MobileRoomsListViewProps {
  db: Firestore;
  currentUser: any;
  userProfile: any;
  settings: any;
  activeRoomId: string;
  roomSearchQuery: string;
  onChangeRoomSearchQuery: (val: string) => void;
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
  memberMetaMap: Record<string, MobileMemberMetaEntry>;
  memberNamesMap: Record<string, string>;
  showCreateModal: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onJoinRoomByCode: (code: string) => Promise<boolean> | void;
  onStartDirectMessage: (peer: Omit<DirectPeerInput, 'uid' | 'displayName'> & { uid?: string; displayName?: string }) => Promise<void>;
  onSelectRoomAndOpenFeed: (roomId: string) => void;
  onOpenNewDmModal: () => void;
}

export const MobileRoomsListView: React.FC<MobileRoomsListViewProps> = ({
  db,
  currentUser,
  userProfile,
  settings,
  activeRoomId,
  roomSearchQuery,
  onChangeRoomSearchQuery,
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
  showCreateModal,
  onOpenCreateModal,
  onCloseCreateModal,
  onJoinRoomByCode,
  onStartDirectMessage,
  onSelectRoomAndOpenFeed,
  onOpenNewDmModal,
}) => {
  const { t, currentLang } = useLanguage();
  const pick = <T = string,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [isJoiningByCode, setIsJoiningByCode] = useState(false);

  return (
    <div className="flex flex-col h-full w-full bg-[#0b0f19] overflow-hidden">
      {/* Top Header of Room List - Compact single horizontal row */}
      <div className="px-3 py-2 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between shrink-0 shadow-sm z-10">
        <div className="flex items-center gap-1.5 min-w-0 pr-1">
          <MessagesSquare className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-xs sm:text-sm font-bold text-white tracking-tight truncate whitespace-nowrap">
            {pick('Phòng Chat Trực Tuyến', 'Online Chat Rooms', '在线聊天室')}
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenNewDmModal}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-400 border border-slate-700 active:scale-95 transition-colors cursor-pointer"
            title={pick('Nhắn tin riêng với người dùng', 'New direct message', '新建私聊')}
          >
            <MessageCircle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm active:scale-95 transition-colors"
            title={pick('Tạo phòng mới', 'Create Room', '创建房间')}
          >
            <Plus className="w-3 h-3" />
            <span>{pick('Tạo phòng', 'Create Room', '创建房间')}</span>
          </button>
        </div>
      </div>

      {/* Unified Search Bar (Add Friend + Search Chats) + Filter Tabs */}
      <div className="px-3 py-2 bg-slate-900/40 border-b border-slate-800/80 space-y-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
          <input
            type="text"
            value={roomSearchQuery}
            onChange={(e) => onChangeRoomSearchQuery(e.target.value)}
            placeholder={pick('Tìm bạn bè, hội thoại...', 'Search friends or chats...', '搜索好友或会话...')}
            className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
          {roomSearchQuery && (
            <button
              type="button"
              onClick={() => onChangeRoomSearchQuery('')}
              className="absolute right-2 top-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-950/80 border border-slate-800/80 text-[10px] font-semibold">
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
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{tabItem.label}</span>
              {tabItem.count > 0 && (
                <span className="px-1 min-w-[14px] h-3.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
                  {tabItem.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Rooms Scroll List & Unified Search Results */}
      <div key={sidebarFilter} className="clsend-enter flex-1 overflow-y-auto no-scrollbar p-2 space-y-1.5">
        {roomSearchQuery.trim() && unifiedSearchUsers.length > 0 && (
            <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5 mb-2">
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
                    className="px-2 py-1.5 rounded-lg bg-slate-950/60 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onStartDirectMessage(peer)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[11px] shrink-0 overflow-hidden"
                        style={{ backgroundColor: peerColor }}
                      >
                        {peerAvatar ? (
                          <img src={peerAvatar} alt={peerName} className="w-full h-full object-cover" />
                        ) : (
                          <span>{(peerName || 'U').charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-white truncate">{peerName}</p>
                        {peer.username && (
                          <p className="text-[9.5px] text-slate-400 font-mono truncate">@{peer.username.replace(/^@+/, '')}</p>
                        )}
                      </div>
                    </button>

                    <div className="shrink-0">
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
                            if (!currentUser?.uid) return;
                            onSetFriendBusyUid(peer.uid);
                            try {
                              await acceptFriendRequest(db, currentUser.uid, peer.uid);
                            } finally {
                              onSetFriendBusyUid(null);
                            }
                          }}
                          className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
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
                            if (!currentUser?.uid) return;
                            onSetFriendBusyUid(peer.uid);
                            try {
                              await sendFriendRequest(db, currentUser.uid, peer.uid, friendshipState.byPeerUid[peer.uid]);
                            } finally {
                              onSetFriendBusyUid(null);
                            }
                          }}
                          className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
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

        {sidebarFilter === 'waiting' && unlinkedIncomingRequests.length > 0 && (
          <div className="space-y-1.5 mb-2">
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
                  className="p-2 rounded-xl bg-slate-900/75 border border-amber-500/25 flex items-center gap-2.5"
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
                      onClick={() => currentUser?.uid && acceptFriendRequest(db, currentUser.uid, peerUid)}
                      className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {pick('Kết bạn', 'Accept', '同意')}
                    </button>
                    <button
                      type="button"
                      onClick={() => currentUser?.uid && declineOrCancelFriendship(db, currentUser.uid, peerUid)}
                      className="p-1 rounded-lg bg-slate-800 text-slate-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {visibleRooms.length === 0 && !(sidebarFilter === 'waiting' && unlinkedIncomingRequests.length > 0) ? (
          <div className="py-10 text-center space-y-2 text-xs text-slate-500">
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
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{pick('Nhắn tin mới', 'New Chat', '发起私聊')}</span>
              </button>
            )}
          </div>
        ) : (
          visibleRooms.map((room) => {
            const isSelected = room.id === activeRoomId;
            const isPinned = chatPrefs.pinnedRoomIds.includes(room.id);
            const isMuted = chatPrefs.mutedRoomIds.includes(room.id);
            const isOwner = currentUser && (room.ownerId === currentUser.uid || room.createdBy === currentUser.uid);
            const dmPeer = room.isDirect
              ? resolveDirectPeer(room, currentUser?.uid, memberMetaMap, memberNamesMap, chatPrefs.dmNicknames)
              : null;

            return (
              <div
                key={room.id}
                onClick={() => onSelectRoomAndOpenFeed(room.id)}
                className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center gap-2.5 active:scale-[0.99] ${
                  isSelected
                    ? 'bg-emerald-950/40 border-emerald-500/60 shadow-md ring-1 ring-emerald-500/30'
                    : 'bg-slate-900/70 hover:bg-slate-900 border-slate-800/70'
                }`}
              >
                {/* Avatar */}
                <div className="relative shrink-0">
                  <div
                    className={`w-9 h-9 ${room.isDirect ? 'rounded-full' : 'rounded-lg'} flex items-center justify-center text-white font-bold text-xs shadow-sm border border-white/10 overflow-hidden`}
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
                    ) : room.avatar ? (
                      <img src={room.avatar} alt="Room" className="w-full h-full object-cover" />
                    ) : room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
                      <img src={DEFAULT_ANNOUNCEMENT_ROOM_AVATAR} alt="ClSend Announcements" className="w-full h-full object-cover" />
                    ) : (
                      <span>{(room.name || 'R').charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  {dmPeer?.isOnline && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-900" />
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <h3 className="text-xs font-bold text-white truncate">
                      {dmPeer
                        ? dmPeer.displayName
                        : room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                        ? getAnnouncementRoomTitle(currentLang)
                        : room.name}
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      {isPinned && <Pin className="w-3 h-3 text-emerald-400" />}
                      {isMuted && <BellOff className="w-3 h-3 text-slate-500" />}
                      {!room.isDirect && (
                        <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">
                          {room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                            ? pick('Thông báo', 'Official', '官方公告')
                            : room.isPrivate !== false
                            ? pick('Riêng tư', 'Private', '私密')
                            : pick('Công cộng', 'Public', '公开')}
                        </span>
                      )}
                    </div>
                  </div>

                  {dmPeer ? (
                    <p className="text-[10.5px] text-slate-400 truncate leading-tight">
                      {dmPeer.isOnline
                        ? pick('Đang hoạt động · Tin nhắn riêng', 'Active now · Direct message', '当前在线 · 私聊')
                        : pick('Tin nhắn riêng 1-1', '1-on-1 Direct message', '一对一私聊')}
                    </p>
                  ) : (
                    <>
                      <p className="text-[10.5px] text-slate-400 truncate leading-tight">
                        {room.id === PUBLIC_ANNOUNCEMENT_ROOM_ID
                          ? getAnnouncementRoomDesc(currentLang)
                          : (room.description || pick('Phòng chat kết nối trực tuyến', 'Online chat room', '在线互动聊天室'))}
                      </p>
                      <div className="flex items-center gap-2 text-[9.5px] text-slate-500 tabular-nums">
                        <span className="flex items-center gap-0.5 whitespace-nowrap">
                          <Users className="w-2.5 h-2.5" />
                          {pick('{count} thành viên', '{count} members', '{count} 位成员').replace('{count}', String(room.members?.length || room.membersCount || 1))}
                        </span>
                        {room.code && (room.isPrivate === false || room.allowJoinByCode) && (
                          <>
                            <span>·</span>
                            <span className="font-mono text-emerald-400/90 font-medium whitespace-nowrap">
                              ID: {room.code}
                            </span>
                          </>
                        )}
                        {isOwner && (
                          <>
                            <span>·</span>
                            <span className="text-amber-400 flex items-center gap-0.5 font-semibold whitespace-nowrap">
                              <Crown className="w-2.5 h-2.5" /> {t('chat.owner')}
                            </span>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}

        {hiddenAccessibleCount > 0 && (
          <button
            type="button"
            onClick={onToggleShowHiddenRooms}
            className="w-full px-3 py-2 rounded-xl text-[11px] font-medium text-slate-400 hover:text-slate-200 bg-slate-900/50 border border-dashed border-slate-800 flex items-center justify-between cursor-pointer"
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
            <span className="font-mono tabular-nums">{showHiddenRooms ? '−' : '+'}</span>
          </button>
        )}
      </div>

      {/* Compact Bottom Join-by-Code Bar ("Ghép phòng") */}
      <div className="px-3 py-2 border-t border-slate-800/80 bg-slate-950/75 shrink-0 space-y-1">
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
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-white placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={!joinCodeInput.trim() || isJoiningByCode}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold shrink-0 cursor-pointer whitespace-nowrap"
          >
            {isJoiningByCode ? '...' : pick('Ghép phòng', 'Join', '加入')}
          </button>
        </form>
      </div>

      {/* 2-Step Create Room & Invite Friends/Users Modal */}
      <CreateRoomInviteModal
        isOpen={showCreateModal}
        onClose={onCloseCreateModal}
        db={db}
        currentUser={currentUser}
        userProfile={userProfile}
        settings={settings}
        isCurrentUserDev={isDevUser(currentUser?.email)}
        knownUsersDirectory={knownUsersDirectory}
        acceptedFriendUids={friendshipState.acceptedFriendUids}
        dmNicknames={chatPrefs.dmNicknames}
        memberMetaMap={memberMetaMap}
        onRoomReady={onSelectRoomAndOpenFeed}
      />
    </div>
  );
};
