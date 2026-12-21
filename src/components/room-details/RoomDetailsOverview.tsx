import React, { useState } from 'react';
import { ChatRoom, RoomMember } from '../types';
import {
  Users,
  Edit3,
  Camera,
  AlertTriangle,
  Check,
  Copy,
  Zap,
  Shield,
  ShieldAlert,
  Film,
  Play,
  Megaphone,
  Bell,
  BellOff,
  Pin,
  UserPlus,
  Clock,
  ChevronDown,
  ChevronRight,
  Link2,
  ExternalLink,
  User as UserIcon,
  Languages,
  EyeOff,
  Trash2,
  LogOut,
  X,
  Key,
} from 'lucide-react';
import { ChatMediaImage } from '../ChatMediaImage';
import { FileDocIcon } from '../FileDocIcon';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { downloadFileSafely } from '../../utils/fileDownload';
import { resolveApiUrl } from '../../utils/apiOrigin';
import { formatFileSize } from '../../utils/fileUpload';
import { DEFAULT_ANNOUNCEMENT_ROOM_AVATAR } from '../../utils/announcements';
import { formatOfflineDuration, isPeerCurrentlyOnline, parseLastSeenMs } from '../../utils/presence';
import {
  AUTO_DELETE_OPTIONS,
  CombinedMediaItem,
  DetailsSubView,
  ExtractedRoomFile,
  ExtractedRoomLink,
  ResolvedDmPeer,
} from './types';

interface RoomDetailsOverviewProps {
  room: ChatRoom;
  isDirect: boolean;
  isOfficial: boolean;
  isOwner: boolean;
  isDev: boolean;
  canEditRoom: boolean;
  canControlSecurity: boolean;
  dmPeer: ResolvedDmPeer | null;
  displayTitle: string;
  customAvatar: string;
  selectedColor: string;
  currentUserName: string;
  membersList: RoomMember[];
  mutualGroupsCount: number;
  combinedMediaPreview: CombinedMediaItem[];
  allFiles: ExtractedRoomFile[];
  allLinks: ExtractedRoomLink[];
  isMuted: boolean;
  isPinned: boolean;
  isHidden: boolean;
  activeRemindersCount: number;
  copiedCode: boolean;
  isUpdatingSecurity: boolean;
  isRoomTranslationEnabled: boolean;
  activeRoomTranslationLangObj: { flag: string; name: string };
  dmNicknames: Record<string, string>;
  formatShortDate: (iso?: string, fallbackMs?: number) => string;
  formatDayMonth: (iso?: string, fallbackMs?: number) => string;
  onSetSubView: (view: DetailsSubView) => void;
  onSetMediaFilter: (filter: 'all' | 'image' | 'video') => void;
  onSetSubSearchQuery: (q: string) => void;
  onSetTranslateSearchQuery: (q: string) => void;
  onOpenUserProfile?: (user: any) => void;
  onOpenZoomImage: (img: { url: string; name?: string }) => void;
  onSetDmNickname: (uid: string, nickname: string) => void;
  onCopyCode: () => void;
  onToggleMuteRoom: (roomId: string) => void;
  onTogglePinRoom: (roomId: string) => void;
  onSetRoomHidden: (roomId: string, hidden: boolean) => void;
  onOpenCreateGroupWithPeer: (suggestedName: string) => void;
  onOpenResetServerModal: () => void;
  onOpenMediaItemInViewer: (item: CombinedMediaItem) => void;
  onUpdateAutoDelete: (seconds: number) => void;
  onToggleBlockShare: () => void;
  onToggleAllowJoinByCode: () => void;
  onOpenReportModal?: () => void;
  onOpenClearConfirm: () => void;
  onOpenDissolveModal: () => void;
  onOpenLeaveConfirm: () => void;
}

export const RoomDetailsOverview: React.FC<RoomDetailsOverviewProps> = ({
  room,
  isDirect,
  isOfficial,
  isOwner,
  isDev,
  canEditRoom,
  canControlSecurity,
  dmPeer,
  displayTitle,
  customAvatar,
  selectedColor,
  currentUserName,
  membersList,
  mutualGroupsCount,
  combinedMediaPreview,
  allFiles,
  allLinks,
  isMuted,
  isPinned,
  isHidden,
  activeRemindersCount,
  copiedCode,
  isUpdatingSecurity,
  isRoomTranslationEnabled,
  activeRoomTranslationLangObj,
  dmNicknames,
  formatShortDate,
  formatDayMonth,
  onSetSubView,
  onSetMediaFilter,
  onSetSubSearchQuery,
  onSetTranslateSearchQuery,
  onOpenUserProfile,
  onOpenZoomImage,
  onSetDmNickname,
  onCopyCode,
  onToggleMuteRoom,
  onTogglePinRoom,
  onSetRoomHidden,
  onOpenCreateGroupWithPeer,
  onOpenResetServerModal,
  onOpenMediaItemInViewer,
  onUpdateAutoDelete,
  onToggleBlockShare,
  onToggleAllowJoinByCode,
  onOpenReportModal,
  onOpenClearConfirm,
  onOpenDissolveModal,
  onOpenLeaveConfirm,
}) => {
  const { t, currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  const [secMediaOpen, setSecMediaOpen] = useState(true);
  const [secFileOpen, setSecFileOpen] = useState(true);
  const [secLinkOpen, setSecLinkOpen] = useState(true);
  const [secSecurityOpen, setSecSecurityOpen] = useState(true);
  const [isEditingNickname, setIsEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');

  const showRoomJoinCode =
    !isDirect && !isOfficial && (room.isPrivate === false || Boolean(room.allowJoinByCode));

  const currentAutoDeleteSeconds = Number(room.autoDeleteSeconds || 0);
  const currentAutoDeleteLabel =
    AUTO_DELETE_OPTIONS.find((o) => o.seconds === currentAutoDeleteSeconds) ||
    AUTO_DELETE_OPTIONS[0];

  return (
    <div>
      {/* 1. Centered Hero & Quick Action Buttons (Zalo Desktop Layout) */}
      <div className="px-4 pt-5 pb-4 border-b border-slate-800/80 flex flex-col items-center text-center">
        {/* Avatar */}
        <div className="relative mb-2.5">
          <div
            className={`w-14 h-14 ${
              isDirect ? 'rounded-full' : 'rounded-2xl'
            } flex items-center justify-center text-white font-bold text-lg shadow-md border border-white/10 overflow-hidden relative group ${
              canEditRoom || customAvatar || dmPeer?.avatarUrl ? 'cursor-pointer' : 'cursor-default'
            }`}
            style={{
              backgroundColor: isOfficial
                ? '#059669'
                : isDirect
                ? dmPeer?.avatarColor || '#10b981'
                : selectedColor,
            }}
            onClick={() => {
              if (isDirect && dmPeer) {
                onOpenUserProfile?.({
                  uid: dmPeer.uid,
                  displayName: dmPeer.originalName || dmPeer.displayName,
                  email: dmPeer.email,
                  avatarUrl: dmPeer.avatarUrl,
                  avatarColor: dmPeer.avatarColor,
                  isOnline: dmPeer.isOnline,
                  deviceName: dmPeer.deviceName,
                  deviceType: dmPeer.deviceType,
                  bannerUrl: dmPeer.bannerUrl,
                  customBio: dmPeer.customBio,
                  customBadgeText: dmPeer.customBadgeText,
                  equippedBadgeId: dmPeer.equippedBadgeId,
                  createdAt: dmPeer.createdAt,
                  isDev: dmPeer.isDev,
                  isWebAdmin: dmPeer.isWebAdmin,
                });
              } else if (canEditRoom) {
                onSetSubView('edit_group');
              } else if (customAvatar) {
                onOpenZoomImage({ url: customAvatar, name: displayTitle });
              }
            }}
          >
            {isDirect ? (
              dmPeer?.avatarUrl ? (
                <img
                  src={dmPeer.avatarUrl}
                  alt={displayTitle}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span>{displayTitle.charAt(0).toUpperCase()}</span>
              )
            ) : isOfficial ? (
              <img
                src={DEFAULT_ANNOUNCEMENT_ROOM_AVATAR}
                alt={displayTitle}
                className="w-full h-full object-cover"
              />
            ) : customAvatar ? (
              <img src={customAvatar} alt={displayTitle} className="w-full h-full object-cover" />
            ) : (
              <span>{displayTitle.charAt(0).toUpperCase()}</span>
            )}

            {canEditRoom && (
              <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                <Camera className="w-4 h-4 text-white" />
              </div>
            )}
          </div>

          {isDirect && dmPeer && (
            <span
              className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full ring-2 ring-slate-950 ${
                dmPeer.isOnline ? 'bg-emerald-500' : 'bg-slate-500'
              }`}
            />
          )}
        </div>

        {/* Name + inline Edit button */}
        {isDirect && isEditingNickname ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (dmPeer?.uid) onSetDmNickname(dmPeer.uid, nicknameDraft);
              setIsEditingNickname(false);
            }}
            className="flex items-center gap-1.5 w-full max-w-[240px] mb-1"
          >
            <input
              type="text"
              autoFocus
              value={nicknameDraft}
              onChange={(e) => setNicknameDraft(e.target.value)}
              placeholder={dmPeer?.originalName || pick('Tên gợi nhớ...', 'Nickname...', '备注名称...')}
              className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-slate-900 border border-emerald-500/60 text-xs text-white focus:outline-none"
            />
            <button
              type="submit"
              className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shrink-0"
              title={pick('Lưu tên gợi nhớ', 'Save nickname', '保存备注')}
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsEditingNickname(false)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-center gap-1.5 max-w-full">
            <h4 className="text-[15px] font-bold text-white truncate max-w-[230px]">
              {displayTitle}
            </h4>
            {isDirect && dmPeer?.uid && (
              <button
                type="button"
                onClick={() => {
                  setNicknameDraft(dmNicknames[dmPeer.uid] || dmPeer.originalName || '');
                  setIsEditingNickname(true);
                }}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                title={pick('Đặt tên gợi nhớ', 'Set nickname', '设置备注名')}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
            {canEditRoom && (
              <button
                type="button"
                onClick={() => onSetSubView('edit_group')}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                title={pick('Chỉnh sửa thông tin nhóm', 'Edit group info', '编辑群信息')}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Quiet unboxed 1-line metadata */}
        <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 flex-wrap">
          {isDirect && dmPeer ? (
            (() => {
              const peerLastSeenMs = parseLastSeenMs(dmPeer.lastSeenMs, dmPeer.lastSeen);
              const peerOnlineNow = isPeerCurrentlyOnline(dmPeer.isOnline, peerLastSeenMs);
              return (
                <>
                  <span className={peerOnlineNow ? 'text-emerald-400' : 'text-slate-400'}>
                    {peerOnlineNow
                      ? pick('Đang hoạt động', 'Online', '当前在线')
                      : formatOfflineDuration(peerLastSeenMs, currentLang)}
                  </span>
                  {peerOnlineNow && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{pick('Tin nhắn riêng', 'Direct Message', '私聊')}</span>
                    </>
                  )}
                </>
              );
            })()
          ) : isOfficial ? (
            <>
              <Megaphone className="w-3 h-3 text-emerald-400" />
              <span>{pick('Kênh thông báo chính thức', 'Official Announcements', '官方公告频道')}</span>
            </>
          ) : (
            <>
              {showRoomJoinCode ? (
                <button
                  type="button"
                  onClick={onCopyCode}
                  className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  title={pick('Sao chép mã phòng', 'Copy room ID', '复制房间代码')}
                >
                  <span>ID: {room.code}</span>
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3 text-slate-500" />}
                </button>
              ) : (
                <span className="text-slate-400">
                  {pick('Phòng riêng tư', 'Private room', '私密房间')}
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {membersList.length} {pick('thành viên', membersList.length > 1 ? 'members' : 'member', '位成员')}
              </span>
            </>
          )}
        </div>

        {/* 3 Quick Action Buttons (Zalo Desktop Style) */}
        <div className="mt-4 grid grid-cols-3 gap-2 w-full max-w-[270px]">
          <button
            type="button"
            onClick={() => onToggleMuteRoom(room.id)}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                isMuted
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : 'bg-slate-800/80 border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white'
              }`}
            >
              {isMuted ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            </div>
            <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
              {isMuted
                ? pick('Bật thông báo', 'Unmute', '开启通知')
                : pick('Tắt thông báo', 'Mute', '消息免打扰')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTogglePinRoom(room.id)}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                isPinned
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : 'bg-slate-800/80 border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white'
              }`}
            >
              <Pin className="w-4 h-4" />
            </div>
            <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
              {isPinned
                ? pick('Bỏ ghim', 'Unpin', '取消置顶')
                : pick('Ghim hội thoại', 'Pin chat', '置顶会话')}
            </span>
          </button>

          {isDirect ? (
            <button
              type="button"
              onClick={() =>
                onOpenCreateGroupWithPeer(
                  pick(
                    `Nhóm ${currentUserName} & ${dmPeer?.displayName || ''}`.trim(),
                    `${currentUserName} & ${dmPeer?.displayName || ''} Group`,
                    `${currentUserName} 与 ${dmPeer?.displayName || ''} 的群`
                  )
                )
              }
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-800/80 border border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                <UserPlus className="w-4 h-4" />
              </div>
              <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                {pick('Tạo nhóm trò chuyện', 'Create group', '发起群聊')}
              </span>
            </button>
          ) : canEditRoom ? (
            <button
              type="button"
              onClick={() => onSetSubView('edit_group')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-800/80 border border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                <Edit3 className="w-4 h-4" />
              </div>
              <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                {pick('Quản lý nhóm', 'Manage group', '管理群聊')}
              </span>
            </button>
          ) : showRoomJoinCode ? (
            <button
              type="button"
              onClick={onCopyCode}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                  copiedCode
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-slate-800/80 border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white'
                }`}
              >
                {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </div>
              <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                {copiedCode
                  ? pick('Đã chép ID', 'Copied ID', '已复制 ID')
                  : pick('Sao chép ID', 'Copy ID', '复制 ID')}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSetSubView('members')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-800/80 border border-slate-700/70 text-slate-300 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                <Users className="w-4 h-4" />
              </div>
              <span className="text-[11px] leading-tight text-slate-300 group-hover:text-white">
                {pick('Thành viên', 'Members', '成员')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Quick Utility Rows */}
      <div className="py-1 border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => onSetSubView('reminders')}
          className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-[13px] font-medium text-slate-200 truncate">
              {pick('Danh sách nhắc hẹn', 'Reminders', '提醒列表')}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {activeRemindersCount > 0 && (
              <span className="text-xs font-mono tabular-nums text-emerald-400">
                {activeRemindersCount}
              </span>
            )}
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </div>
        </button>

        <button
          id="room-info-translate-btn"
          type="button"
          onClick={() => {
            onSetTranslateSearchQuery('');
            onSetSubView('translate');
          }}
          className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Languages className={`w-4 h-4 shrink-0 ${isRoomTranslationEnabled ? 'text-sky-400' : 'text-slate-400'}`} />
            <span className="text-[13px] font-medium text-slate-200 truncate">
              {pick('Dịch tin nhắn', 'Translate messages', '消息翻译')}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-[11px] font-medium ${isRoomTranslationEnabled ? 'text-emerald-400' : 'text-slate-500'}`}>
              {isRoomTranslationEnabled
                ? `${activeRoomTranslationLangObj.flag} ${activeRoomTranslationLangObj.name}`
                : pick('Tắt', 'Off', '关闭')}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </div>
        </button>

        {isDirect && dmPeer ? (
          <>
            <button
              type="button"
              onClick={() => onSetSubView('mutual_groups')}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Users className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-[13px] font-medium text-slate-200 truncate tabular-nums">
                  {pick(
                    '{count} nhóm chung',
                    '{count} mutual group(s)',
                    '{count} 个共同群聊'
                  ).replace('{count}', String(mutualGroupsCount))}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            </button>

            {onOpenUserProfile && (
              <button
                type="button"
                onClick={() =>
                  onOpenUserProfile({
                    uid: dmPeer.uid,
                    displayName: dmPeer.originalName || dmPeer.displayName,
                    email: dmPeer.email,
                    avatarUrl: dmPeer.avatarUrl,
                    avatarColor: dmPeer.avatarColor,
                    isOnline: dmPeer.isOnline,
                    deviceName: dmPeer.deviceName,
                    deviceType: dmPeer.deviceType,
                    bannerUrl: dmPeer.bannerUrl,
                    customBio: dmPeer.customBio,
                    customBadgeText: dmPeer.customBadgeText,
                    equippedBadgeId: dmPeer.equippedBadgeId,
                    createdAt: dmPeer.createdAt,
                    isDev: dmPeer.isDev,
                    isWebAdmin: dmPeer.isWebAdmin,
                  })
                }
                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserIcon className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-[13px] font-medium text-slate-200 truncate">
                    {pick('Xem hồ sơ thành viên', 'View user profile', '查看成员资料')}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onSetSubView('members')}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Users className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-[13px] font-medium text-slate-200 truncate tabular-nums">
                  {pick(
                    'Thành viên ({count})',
                    'Members ({count})',
                    '群成员 ({count})'
                  ).replace('{count}', String(membersList.length))}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            </button>

            {isOfficial && isDev && (
              <button
                type="button"
                onClick={onOpenResetServerModal}
                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-amber-500/10 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-[13px] font-medium text-amber-300 truncate">
                    {pick('Reset Máy Chủ (DEV)', 'Reset Server (DEV)', '重置服务器 (DEV)')}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-amber-400/70 shrink-0" />
              </button>
            )}
          </>
        )}
      </div>

      {/* 3. Ảnh / Video Section */}
      <div className="border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => setSecMediaOpen((p) => !p)}
          className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
        >
          <span className="text-[13px] font-bold text-white flex items-center gap-2">
            <span>{pick('Ảnh/Video', 'Photos/Videos', '图片/视频')}</span>
            <span className="text-[11px] font-mono tabular-nums font-normal text-slate-400">
              {combinedMediaPreview.length}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              secMediaOpen ? '' : '-rotate-90'
            }`}
          />
        </button>

        {secMediaOpen && (
          <div className="px-4 pb-3.5 space-y-2.5">
            {combinedMediaPreview.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {pick(
                  'Chưa có ảnh hoặc video được chia sẻ.',
                  'No photos or videos shared yet.',
                  '暂无分享的图片或视频。'
                )}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-1.5">
                  {combinedMediaPreview.slice(0, 8).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenMediaItemInViewer(item)}
                      className="relative aspect-square rounded-lg overflow-hidden bg-slate-900 border border-slate-800 group cursor-pointer"
                      title={item.name}
                    >
                      {item.kind === 'image' ? (
                        <ChatMediaImage
                          src={item.url}
                          backupSrc={item.backupSrc}
                          alt={item.name}
                          isGif={item.isGif}
                          minHeightClass="h-full min-h-0"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                        />
                      ) : (
                        <>
                          {item.poster ? (
                            <img
                              src={resolveApiUrl(item.poster)}
                              alt={item.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-500">
                              <Film className="w-4 h-4 text-emerald-400/70" />
                            </div>
                          )}
                          <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                            <div className="w-6 h-6 rounded-full bg-black/65 border border-white/30 flex items-center justify-center">
                              <Play className="w-3 h-3 fill-white text-white translate-x-0.5" />
                            </div>
                          </div>
                        </>
                      )}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSetMediaFilter('all');
                    onSetSubView('media');
                  }}
                  className="w-full py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {pick('Xem tất cả', 'View all', '查看全部')}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 4. File Section */}
      <div className="border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => setSecFileOpen((p) => !p)}
          className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
        >
          <span className="text-[13px] font-bold text-white flex items-center gap-2">
            <span>{pick('File', 'Files', '文件')}</span>
            <span className="text-[11px] font-mono tabular-nums font-normal text-slate-400">
              {allFiles.length}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              secFileOpen ? '' : '-rotate-90'
            }`}
          />
        </button>

        {secFileOpen && (
          <div className="px-4 pb-3.5 space-y-2.5">
            {allFiles.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {pick('Chưa có tệp nào được chia sẻ.', 'No files shared yet.', '暂无共享文件。')}
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  {allFiles.slice(0, 3).map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => downloadFileSafely(file.downloadUrl || file.url, file.name)}
                      className="w-full flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-lg hover:bg-slate-900/80 transition-colors text-left group cursor-pointer"
                      title={file.name}
                    >
                      <div className="shrink-0">
                        <FileDocIcon fileName={file.name} mimeType={file.type} size="sm" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-100 truncate group-hover:text-emerald-300 transition-colors">
                          {file.name}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          <span className="flex items-center gap-1">
                            <span>{file.size ? formatFileSize(file.size) : '—'}</span>
                            <Check className="w-3 h-3 text-emerald-400" />
                          </span>
                          <span className="shrink-0">{formatShortDate(file.time, file.timeMs)}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSetSubSearchQuery('');
                    onSetSubView('files');
                  }}
                  className="w-full py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {pick('Xem tất cả', 'View all', '查看全部')}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 5. Link Section */}
      <div className="border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => setSecLinkOpen((p) => !p)}
          className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
        >
          <span className="text-[13px] font-bold text-white flex items-center gap-2">
            <span>{pick('Link', 'Links', '链接')}</span>
            <span className="text-[11px] font-mono tabular-nums font-normal text-slate-400">
              {allLinks.length}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              secLinkOpen ? '' : '-rotate-90'
            }`}
          />
        </button>

        {secLinkOpen && (
          <div className="px-4 pb-3.5 space-y-2.5">
            {allLinks.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {pick('Chưa có liên kết nào được chia sẻ.', 'No links shared yet.', '暂无共享链接。')}
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  {allLinks.slice(0, 3).map((lnk) => (
                    <a
                      key={lnk.id}
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-lg hover:bg-slate-900/80 transition-colors group"
                      title={lnk.url}
                    >
                      <div className="w-9 h-9 rounded-lg bg-slate-800/90 border border-slate-700/70 flex items-center justify-center shrink-0 text-slate-300 group-hover:text-emerald-400">
                        <Link2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-100 truncate group-hover:text-white">
                          {lnk.title}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] mt-0.5 tabular-nums">
                          <span className="text-sky-400 truncate">{lnk.domain}</span>
                          <span className="text-slate-500 shrink-0">{formatDayMonth(lnk.time, lnk.timeMs)}</span>
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500 opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
                    </a>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSetSubSearchQuery('');
                    onSetSubView('links');
                  }}
                  className="w-full py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  {pick('Xem tất cả', 'View all', '查看全部')}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* 6. Thiết lập bảo mật */}
      <div className="border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => setSecSecurityOpen((p) => !p)}
          className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-900/50 transition-colors cursor-pointer"
        >
          <span className="text-[13px] font-bold text-white">
            {pick('Thiết lập bảo mật', 'Privacy & Security', '隐私与安全设置')}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              secSecurityOpen ? '' : '-rotate-90'
            }`}
          />
        </button>

        {secSecurityOpen && (
          <div className="px-4 pb-3 space-y-1">
            <div className="py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-slate-200 truncate">
                    {pick('Tin nhắn tự xóa', 'Disappearing messages', '定时自动删除消息')}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {pick(
                      currentAutoDeleteLabel.vi,
                      currentAutoDeleteLabel.en,
                      currentAutoDeleteLabel.zh
                    )}
                  </p>
                </div>
              </div>
              {canControlSecurity && !isOfficial && (
                <select
                  disabled={isUpdatingSecurity}
                  value={currentAutoDeleteSeconds}
                  onChange={(e) => onUpdateAutoDelete(Number(e.target.value))}
                  className="px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer shrink-0"
                >
                  {AUTO_DELETE_OPTIONS.map((opt) => (
                    <option key={opt.seconds} value={opt.seconds}>
                      {pick(opt.vi, opt.en, opt.zh)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-slate-200 truncate">
                    {pick('Chặn chia sẻ', 'Protect content', '禁止外部转发')}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {room.blockExternalShare
                      ? pick('Đang bật bảo vệ nội dung', 'Content protection active', '已开启内容保护')
                      : pick('Bảo vệ nội dung trò chuyện', 'Protect conversation content', '保护聊天内容')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!canControlSecurity || isOfficial || isUpdatingSecurity}
                onClick={onToggleBlockShare}
                role="switch"
                aria-checked={Boolean(room.blockExternalShare)}
                className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 ${
                  !canControlSecurity || isOfficial ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                } ${room.blockExternalShare ? 'bg-emerald-500' : 'bg-slate-700'}`}
                title={pick('Bật/Tắt bảo vệ nội dung', 'Toggle content protection', '开启/关闭内容保护')}
              >
                <div
                  className={`w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                    room.blockExternalShare ? 'translate-x-4.5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <EyeOff className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="text-[13px] font-medium text-slate-200 truncate">
                  {pick('Ẩn trò chuyện', 'Hide conversation', '隐藏会话')}
                </span>
              </div>
              <button
                type="button"
                disabled={isOfficial}
                onClick={() => onSetRoomHidden(room.id, !isHidden)}
                role="switch"
                aria-checked={isHidden}
                className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 ${
                  isOfficial ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                } ${isHidden ? 'bg-emerald-500' : 'bg-slate-700'}`}
                title={
                  isOfficial
                    ? pick('Kênh thông báo mặc định không thể ẩn', 'Official channel cannot be hidden', '官方频道不可隐藏')
                    : pick('Ẩn hoặc hiện lại trong danh sách', 'Hide or unhide from main list', '从主列表中隐藏或取消隐藏')
                }
              >
                <div
                  className={`w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                    isHidden ? 'translate-x-4.5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {!isDirect && !isOfficial && (
              <div className="py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Key className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-slate-200 truncate">
                      {pick('Ghép phòng bằng mã', 'Join by code', '通过房间码加入')}
                    </p>
                    {room.allowJoinByCode || room.isPrivate === false ? (
                      <button
                        type="button"
                        onClick={onCopyCode}
                        className="mt-0.5 inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700/80 text-[11px] font-mono text-amber-300 hover:border-emerald-500/50 transition-colors cursor-pointer"
                        title={pick('Sao chép mã ghép phòng', 'Copy join code', '复制加入码')}
                      >
                        <span>{room.code}</span>
                        {copiedCode ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 text-slate-400" />
                        )}
                      </button>
                    ) : (
                      <p className="text-[11px] text-slate-400 truncate">
                        {pick('Đang ẩn mã · Chỉ thêm trực tiếp', 'Code hidden · Invite only', '已隐藏房间码 · 仅限邀请')}
                      </p>
                    )}
                  </div>
                </div>
                {room.isPrivate !== false && (
                  <button
                    type="button"
                    disabled={!canEditRoom || isUpdatingSecurity}
                    onClick={onToggleAllowJoinByCode}
                    role="switch"
                    aria-checked={Boolean(room.allowJoinByCode)}
                    className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 ${
                      !canEditRoom ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                    } ${room.allowJoinByCode ? 'bg-emerald-500' : 'bg-slate-700'}`}
                    title={pick('Bật/Tắt ghép phòng bằng mã', 'Toggle join by room code', '开启/关闭房间码加入')}
                  >
                    <div
                      className={`w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
                        room.allowJoinByCode ? 'translate-x-4.5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 7. Bottom Safety & Destructive Actions */}
      <div className="py-1.5 pb-6">
        {!isOfficial && onOpenReportModal && (
          <button
            type="button"
            onClick={onOpenReportModal}
            className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-slate-900/70 transition-colors cursor-pointer text-left text-slate-300 hover:text-white"
          >
            <AlertTriangle className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-[13px] font-medium">
              {pick('Báo xấu', 'Report', '举报')}
            </span>
          </button>
        )}

        {!isOfficial && (
          <button
            type="button"
            onClick={onOpenClearConfirm}
            className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-rose-500/10 transition-colors cursor-pointer text-left text-rose-400"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span className="text-[13px] font-medium">
              {pick('Xóa lịch sử trò chuyện', 'Clear chat history', '清空聊天记录')}
            </span>
          </button>
        )}

        {!isOfficial && !isDirect && (
          isOwner || isDev ? (
            <button
              type="button"
              onClick={onOpenDissolveModal}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-rose-500/10 transition-colors cursor-pointer text-left text-rose-400"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="text-[13px] font-medium">
                {pick('Giải tán & Xóa nhóm', 'Dissolve & Delete Group', '解散并删除群组')}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLeaveConfirm}
              className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-rose-500/10 transition-colors cursor-pointer text-left text-rose-400"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="text-[13px] font-medium">
                {pick('Rời khỏi nhóm', 'Leave Group', '退出群组')}
              </span>
            </button>
          )
        )}

        {isOfficial && (
          <div className="px-4 py-2.5 text-xs text-slate-400 flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{t('chat.system_room_desc')}</span>
          </div>
        )}
      </div>
    </div>
  );
};
