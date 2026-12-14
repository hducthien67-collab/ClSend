import React, { useMemo, useState } from 'react';
import { ChatRoom, RoomMember } from '../types';
import { Users, Search, Crown, MessageCircle, ChevronRight, UserPlus, UserCheck, Check, X } from 'lucide-react';
import { isDevUser } from '../../utils/devModeration';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { DirectPeerInput } from '../../utils/chatPreferences';

interface RoomMembersViewProps {
  room: ChatRoom;
  membersList: RoomMember[];
  subSearchQuery: string;
  onSetSubSearchQuery: (q: string) => void;
  currentUserUid: string;
  currentUserEmail?: string;
  memberMetaMap?: Record<string, any>;
  memberNamesMap?: Record<string, string>;
  knownUsersDirectory?: DirectPeerInput[];
  acceptedFriendUids?: Set<string>;
  dmNicknames?: Record<string, string>;
  canInviteMembers?: boolean;
  onAddMembers?: (uids: string[]) => Promise<void>;
  onOpenUserProfile?: (user: any) => void;
  onStartDirectMessage?: (peer: DirectPeerInput) => void;
}

export const RoomMembersView: React.FC<RoomMembersViewProps> = ({
  room,
  membersList,
  subSearchQuery,
  onSetSubSearchQuery,
  currentUserUid,
  currentUserEmail,
  memberMetaMap,
  memberNamesMap,
  knownUsersDirectory = [],
  acceptedFriendUids,
  dmNicknames = {},
  canInviteMembers = false,
  onAddMembers,
  onOpenUserProfile,
  onStartDirectMessage,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  const [isAddingMembers, setIsAddingMembers] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [selectedInviteUids, setSelectedInviteUids] = useState<string[]>([]);
  const [isSubmittingInvite, setIsSubmittingInvite] = useState(false);

  const memberUidSet = useMemo(() => new Set(membersList.map((m) => m.uid)), [membersList]);

  const invitableUsers = useMemo(() => {
    const q = inviteQuery.trim().toLowerCase();
    const qClean = q.replace(/^@+/, '');

    return knownUsersDirectory
      .filter((u) => u.uid && u.uid !== currentUserUid && !memberUidSet.has(u.uid))
      .filter((u) => {
        if (!q) return true;
        const nickname = (dmNicknames[u.uid] || '').toLowerCase();
        const liveName = (memberMetaMap?.[u.uid]?.displayName || u.displayName || '').toLowerCase();
        const username = (u.username || '').toLowerCase().replace(/^@+/, '');
        const email = (u.email || '').toLowerCase();
        const uid = u.uid.toLowerCase();
        return (
          liveName.includes(q) ||
          nickname.includes(q) ||
          (qClean && username.includes(qClean)) ||
          email.includes(q) ||
          uid.includes(q)
        );
      })
      .sort((a, b) => {
        const friendA = acceptedFriendUids?.has(a.uid) ? 1 : 0;
        const friendB = acceptedFriendUids?.has(b.uid) ? 1 : 0;
        if (friendA !== friendB) return friendB - friendA;
        const onlineA = memberMetaMap?.[a.uid]?.isOnline ? 1 : 0;
        const onlineB = memberMetaMap?.[b.uid]?.isOnline ? 1 : 0;
        if (onlineA !== onlineB) return onlineB - onlineA;
        return (a.displayName || '').localeCompare(b.displayName || '');
      });
  }, [knownUsersDirectory, currentUserUid, memberUidSet, inviteQuery, dmNicknames, memberMetaMap, acceptedFriendUids]);

  const toggleInviteUid = (uid: string) => {
    setSelectedInviteUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleConfirmInvite = async () => {
    if (!onAddMembers || selectedInviteUids.length === 0 || isSubmittingInvite) return;
    setIsSubmittingInvite(true);
    try {
      await onAddMembers(selectedInviteUids);
      setSelectedInviteUids([]);
      setInviteQuery('');
      setIsAddingMembers(false);
    } finally {
      setIsSubmittingInvite(false);
    }
  };

  return (
    <div className="p-3.5 space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={subSearchQuery}
            onChange={(e) => onSetSubSearchQuery(e.target.value)}
            placeholder={pick('Tìm thành viên...', 'Search members...', '搜索成员...')}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
        {canInviteMembers && onAddMembers && (
          <button
            type="button"
            onClick={() => setIsAddingMembers((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
              isAddingMembers
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
            }`}
          >
            {isAddingMembers ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>{isAddingMembers ? pick('Đóng', 'Close', '关闭') : pick('Thêm', 'Add', '添加')}</span>
          </button>
        )}
      </div>

      {isAddingMembers && canInviteMembers && onAddMembers && (
        <div className="p-2.5 rounded-xl bg-slate-900/90 border border-emerald-500/30 space-y-2">
          <p className="text-[11px] text-slate-300 font-medium">
            {pick(
              'Thêm cả bạn bè hoặc người dùng chưa kết bạn vào phòng:',
              'Add friends or non-friends into this room:',
              '添加好友或尚未加好友的用户到房间：'
            )}
          </p>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              value={inviteQuery}
              onChange={(e) => setInviteQuery(e.target.value)}
              placeholder={pick('Tìm tên, @username hoặc ID...', 'Search name, @username or ID...', '搜索名称、@用户名或 ID...')}
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
            {invitableUsers.length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-4">
                {pick('Không còn người dùng phù hợp để thêm.', 'No matching users to add.', '没有可添加的匹配用户。')}
              </p>
            ) : (
              invitableUsers.map((peer) => {
                const isSelected = selectedInviteUids.includes(peer.uid);
                const isFriend = acceptedFriendUids?.has(peer.uid);
                const meta = memberMetaMap?.[peer.uid];
                const peerName = dmNicknames[peer.uid] || meta?.displayName || peer.displayName || peer.uid.slice(0, 6);
                const peerAvatar = meta?.avatarUrl || peer.avatarUrl;
                const peerColor = meta?.avatarColor || peer.avatarColor || '#10b981';
                return (
                  <button
                    key={peer.uid}
                    type="button"
                    onClick={() => toggleInviteUid(peer.uid)}
                    className={`w-full px-2 py-1.5 rounded-lg border flex items-center gap-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-white'
                        : 'bg-slate-950/60 hover:bg-slate-800/70 border-slate-800/80 text-slate-200'
                    }`}
                  >
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center text-white font-bold text-[11px] shrink-0 overflow-hidden"
                      style={{ backgroundColor: peerColor }}
                    >
                      {peerAvatar ? (
                        <img src={peerAvatar} alt={peerName} className="w-full h-full object-cover" />
                      ) : (
                        <span>{peerName.charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{peerName}</span>
                        {isFriend && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-emerald-500/15 text-[9.5px] font-semibold text-emerald-300 shrink-0">
                            <UserCheck className="w-2.5 h-2.5" />
                            {pick('Bạn bè', 'Friend', '好友')}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 font-mono truncate">
                        {peer.username ? `@${peer.username.replace(/^@+/, '')} · ` : ''}
                        {peer.uid.slice(0, 10)}
                      </p>
                    </div>
                    <div
                      className={`w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-slate-900 border-slate-700 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
            <span className="text-[11px] text-slate-400 tabular-nums">
              {pick(`Đã chọn ${selectedInviteUids.length}`, `${selectedInviteUids.length} selected`, `已选 ${selectedInviteUids.length}`)}
            </span>
            <button
              type="button"
              disabled={selectedInviteUids.length === 0 || isSubmittingInvite}
              onClick={handleConfirmInvite}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {isSubmittingInvite
                ? pick('Đang thêm...', 'Adding...', '添加中...')
                : pick('Thêm vào phòng', 'Add to room', '添加到房间')}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-1">
        {membersList
          .filter((m) => {
            const q = subSearchQuery.trim().toLowerCase();
            if (!q) return true;
            const liveName = (memberNamesMap?.[m.uid] || m.displayName || '').toLowerCase();
            return liveName.includes(q) || (m.deviceName || '').toLowerCase().includes(q);
          })
          .map((m, idx) => {
            const isSelf = m.uid === currentUserUid;
            const meta = memberMetaMap?.[m.uid];
            const liveName = memberNamesMap?.[m.uid] || meta?.displayName || m.displayName;
            const liveAvatar = meta?.avatarUrl || (m as any).customAvatarUrl;
            const liveColor = meta?.avatarColor || m.avatarColor || '#3b82f6';
            const isOnline = isSelf || Boolean(meta?.isOnline);
            const isMemberDev =
              m.isDev ||
              meta?.isDev ||
              isDevUser(m.email) ||
              (isSelf && isDevUser(currentUserEmail));
            const isRoomOwner =
              m.role === 'owner' || m.uid === room.ownerId || m.uid === room.createdBy;

            return (
              <div
                key={m.uid || idx}
                className="p-2 rounded-lg hover:bg-slate-900/80 transition-colors flex items-center justify-between gap-2 group"
              >
                <div
                  className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                    !isSelf && onOpenUserProfile ? 'cursor-pointer' : ''
                  }`}
                  onClick={() => {
                    if (!isSelf && onOpenUserProfile) {
                      onOpenUserProfile({
                        uid: m.uid,
                        displayName: liveName,
                        email: m.email || meta?.email,
                        avatarUrl: liveAvatar,
                        avatarColor: liveColor,
                        isOnline,
                        deviceName: m.deviceName || meta?.deviceName,
                        deviceType: meta?.deviceType,
                        bannerUrl: meta?.bannerUrl,
                        customBio: meta?.customBio,
                        customBadgeText: meta?.customBadgeText,
                        equippedBadgeId: meta?.equippedBadgeId,
                        createdAt: meta?.createdAt,
                        isDev: isMemberDev,
                        isWebAdmin: Boolean(m.isWebAdmin || meta?.isWebAdmin),
                      });
                    }
                  }}
                >
                  <div className="relative shrink-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs overflow-hidden border border-white/10"
                      style={{ backgroundColor: liveColor }}
                    >
                      {liveAvatar ? (
                        <img
                          src={liveAvatar}
                          alt={liveName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : isMemberDev ? (
                        <Crown className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                      ) : (
                        <span>{(liveName || 'U').charAt(0).toUpperCase()}</span>
                      )}
                    </div>
                    {isOnline && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-950" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-white truncate">
                        {liveName}
                      </span>
                      {isSelf && (
                        <span className="text-[10px] text-slate-400 shrink-0">
                          ({pick('Bạn', 'You', '你')})
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-400 truncate">
                      {isMemberDev
                        ? 'DEV'
                        : isRoomOwner
                        ? pick('Trưởng phòng', 'Owner', '房主')
                        : m.deviceName || pick('Thành viên', 'Member', '成员')}
                    </p>
                  </div>
                </div>

                {!isSelf && onStartDirectMessage && m.uid && (
                  <button
                    type="button"
                    onClick={() =>
                      onStartDirectMessage({
                        uid: m.uid,
                        displayName: liveName,
                        email: m.email || meta?.email,
                        avatarUrl: liveAvatar,
                        avatarColor: liveColor,
                        deviceName: m.deviceName || meta?.deviceName,
                        isDev: isMemberDev,
                        isWebAdmin: Boolean(m.isWebAdmin || meta?.isWebAdmin),
                      })
                    }
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                    title={pick('Nhắn tin riêng', 'Send direct message', '发送私信')}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
};

interface RoomMutualGroupsViewProps {
  mutualGroups: ChatRoom[];
  variant: 'docked' | 'modal';
  onSelectRoom?: (roomId: string) => void;
  onClose: () => void;
}

export const RoomMutualGroupsView: React.FC<RoomMutualGroupsViewProps> = ({
  mutualGroups,
  variant,
  onSelectRoom,
  onClose,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  return (
    <div className="p-3.5 space-y-2">
      {mutualGroups.length === 0 ? (
        <div className="py-12 text-center text-slate-500 space-y-1.5">
          <Users className="w-8 h-8 mx-auto text-slate-700" />
          <p className="text-xs font-medium text-slate-400">
            {pick('Chưa có nhóm chung nào.', 'No mutual groups yet.', '暂无共同群聊。')}
          </p>
        </div>
      ) : (
        mutualGroups.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              onSelectRoom?.(g.id);
              if (variant === 'modal') onClose();
            }}
            className="w-full p-2.5 rounded-lg hover:bg-slate-900/80 transition-colors flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-xs shrink-0 border border-white/10 overflow-hidden"
              style={{ backgroundColor: g.avatarColor || '#10b981' }}
            >
              {g.avatar ? (
                <img src={g.avatar} alt={g.name} className="w-full h-full object-cover" />
              ) : (
                <span>{(g.name || 'G').charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{g.name}</p>
              <p className="text-[11px] text-slate-400 truncate tabular-nums">
                {g.members?.length || g.membersCount || 1}{' '}
                {pick('thành viên', 'members', '位成员')}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
          </button>
        ))
      )}
    </div>
  );
};
