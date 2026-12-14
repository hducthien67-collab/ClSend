import React from 'react';
import {
  FileText,
  Ban,
  RefreshCw,
  Sparkles,
  Trash2,
  Search,
  MessageSquare,
  Users,
  Bot,
  AlertTriangle,
  Info,
  Lock,
  Globe,
  ChevronRight,
  ShieldCheck,
  VolumeX,
  Flag,
  Check,
} from 'lucide-react';
import { ChatRoom, UserSanction } from '../types';
import { isDevUser } from '../../utils/devModeration';
import {
  BatchAuditSummary,
  DEFAULT_GLOBAL_LOUNGE_AVATAR,
  ManagementTask,
  SeverityCounts,
  UserProviderCounts,
  checkSanctionActiveState,
  formatMessageTime,
  resolveUserLoginProvider,
} from './types';

interface RecordListPanelProps {
  activeTask: ManagementTask;
  roomsUsersSubTab: 'rooms' | 'users';
  onSetRoomsUsersSubTab: (tab: 'rooms' | 'users') => void;
  violatorsBannedSubTab: 'violators' | 'banned';
  onSetViolatorsBannedSubTab: (tab: 'violators' | 'banned') => void;
  violatorTarget: 'users' | 'rooms';
  onSetViolatorTarget: (target: 'users' | 'rooms') => void;
  violatorFilter: 'all' | 'light' | 'medium' | 'heavy' | 'critical';
  onSetViolatorFilter: (filter: 'all' | 'light' | 'medium' | 'heavy' | 'critical') => void;
  userProviderFilter: 'all' | 'google' | 'github' | 'facebook' | 'other';
  onSetUserProviderFilter: (filter: 'all' | 'google' | 'github' | 'facebook' | 'other') => void;
  searchQuery: string;
  onSetSearchQuery: (q: string) => void;
  filteredItems: any[];
  selectedItemId: string | null;
  onSelectItem: (id: string | null) => void;
  isCurrentDev: boolean;
  isBatchAuditing: boolean;
  batchAuditSummary: BatchAuditSummary | null;
  rooms: ChatRoom[];
  roomsWithViolations: any[];
  evaluatedUsersWithViolations: any[];
  userProviderCounts: UserProviderCounts;
  countUserSeverity: SeverityCounts;
  countRoomSeverity: SeverityCounts;
  sanctions: UserSanction[];
  worstViolatorUser: any | null;
  onOpenManualBanModal: (user?: any | null) => void;
  onStartOpenAiModeration: () => void;
  onPurgeTestRooms: () => void;
  onPurgeTestUsers: () => void;
  onDeleteRoom: (roomId: string) => void;
  onUnbanUser: (uid: string, email?: string) => void;
  onFetchViolationDetails: (targetId: string, targetType: 'users' | 'rooms') => void;
  onOpenDetailModal: () => void;
}

export const RecordListPanel: React.FC<RecordListPanelProps> = ({
  activeTask,
  roomsUsersSubTab,
  onSetRoomsUsersSubTab,
  violatorsBannedSubTab,
  onSetViolatorsBannedSubTab,
  violatorTarget,
  onSetViolatorTarget,
  violatorFilter,
  onSetViolatorFilter,
  userProviderFilter,
  onSetUserProviderFilter,
  searchQuery,
  onSetSearchQuery,
  filteredItems,
  selectedItemId,
  onSelectItem,
  isCurrentDev,
  isBatchAuditing,
  batchAuditSummary,
  rooms,
  roomsWithViolations,
  evaluatedUsersWithViolations,
  userProviderCounts,
  countUserSeverity,
  countRoomSeverity,
  sanctions,
  worstViolatorUser,
  onOpenManualBanModal,
  onStartOpenAiModeration,
  onPurgeTestRooms,
  onPurgeTestUsers,
  onDeleteRoom,
  onUnbanUser,
  onFetchViolationDetails,
  onOpenDetailModal,
}) => {
  return (
    <>
      {/* Header & Thanh tìm kiếm Khung Giữa */}
      <div className="flex flex-col gap-2.5 pb-3 border-b border-slate-800/60 mb-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <FileText className="w-4 h-4 shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold tracking-wide text-slate-100">
              {activeTask === 'rooms_users' && roomsUsersSubTab === 'rooms' && `Danh Sách Phòng Chat (${filteredItems.length})`}
              {activeTask === 'rooms_users' && roomsUsersSubTab === 'users' && `Danh Sách Người Dùng (${filteredItems.length})`}
              {activeTask === 'violators_banned' && violatorsBannedSubTab === 'violators' && `Vi Phạm & Kiểm Duyệt OpenAI (${filteredItems.length})`}
              {activeTask === 'violators_banned' && violatorsBannedSubTab === 'banned' && `Danh Sách Đang Bị Khóa (${filteredItems.length})`}
              {activeTask === 'reports' && `Danh Sách Tố Cáo & Khiếu Nại (${filteredItems.length})`}
            </h3>
          </div>

          {/* Ô tìm kiếm nhanh & nút tác vụ */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {activeTask === 'violators_banned' && isCurrentDev && (
              <button
                type="button"
                onClick={() => onOpenManualBanModal(null)}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 active:scale-95 whitespace-nowrap cursor-pointer"
                title="Tự chọn bất kỳ tài khoản nào để Ban hoặc Mở khóa ngay (chỉ DEV)"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Ban / Mở Khóa (DEV)</span>
              </button>
            )}

            {activeTask === 'violators_banned' && (
              <button
                type="button"
                onClick={onStartOpenAiModeration}
                disabled={isBatchAuditing}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 active:scale-95 whitespace-nowrap cursor-pointer"
                title="Bắt đầu kiểm duyệt tự động bằng OpenAI Moderation và phân loại vào các tab vi phạm"
              >
                {isBatchAuditing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{isBatchAuditing ? 'Đang kiểm duyệt...' : 'Kiểm Duyệt'}</span>
              </button>
            )}

            {activeTask === 'rooms_users' && roomsUsersSubTab === 'rooms' && rooms.some(r => r.id !== 'public-relay-lounge') && (
              <button
                type="button"
                onClick={onPurgeTestRooms}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm shrink-0 active:scale-95 whitespace-nowrap"
                title="Xóa tất cả phòng thử nghiệm / phòng không thật, chỉ giữ lại kênh ClSend Thông báo"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Dọn phòng test</span>
              </button>
            )}

            {activeTask === 'rooms_users' && roomsUsersSubTab === 'users' && (
              <button
                type="button"
                onClick={onPurgeTestUsers}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm shrink-0 active:scale-95 whitespace-nowrap"
                title="Dọn dẹp và xóa các tài khoản thử nghiệm / tài khoản không thật khỏi Firestore"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Dọn tài khoản test</span>
              </button>
            )}

            <div className="relative min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm kiếm nhanh..."
                value={searchQuery}
                onChange={(e) => onSetSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>
        </div>

        {/* Thanh chuyển nhanh Phòng Chat / Người Dùng ngay trong header danh sách */}
        {activeTask === 'rooms_users' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800">
                <button
                  type="button"
                  onClick={() => { onSetRoomsUsersSubTab('rooms'); onSelectItem(null); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    roomsUsersSubTab === 'rooms'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Phòng Chat ({roomsWithViolations.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => { onSetRoomsUsersSubTab('users'); onSelectItem(null); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    roomsUsersSubTab === 'users'
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Người Dùng ({evaluatedUsersWithViolations.length})</span>
                </button>
              </div>

              {roomsUsersSubTab === 'users' && (
                <div className="flex items-center gap-1 overflow-x-auto scrollbar-none p-1 rounded-xl bg-slate-900/90 border border-slate-800">
                  {[
                    {
                      key: 'all' as const,
                      label: 'Tất cả',
                      count: userProviderCounts.all,
                      activeClass: 'bg-sky-500/20 text-sky-300 border border-sky-500/40',
                    },
                    {
                      key: 'google' as const,
                      label: 'Google',
                      count: userProviderCounts.google,
                      activeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40',
                    },
                    {
                      key: 'github' as const,
                      label: 'GitHub',
                      count: userProviderCounts.github,
                      activeClass: 'bg-violet-500/20 text-violet-300 border border-violet-500/40',
                    },
                    {
                      key: 'facebook' as const,
                      label: 'Facebook',
                      count: userProviderCounts.facebook,
                      activeClass: 'bg-blue-500/20 text-blue-300 border border-blue-500/40',
                    },
                    {
                      key: 'other' as const,
                      label: 'Khác (TK/SĐT)',
                      count: userProviderCounts.other,
                      activeClass: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
                    },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        onSetUserProviderFilter(tab.key);
                        onSelectItem(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap tabular-nums cursor-pointer ${
                        userProviderFilter === tab.key
                          ? tab.activeClass
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Thanh phân loại mức độ vi phạm & chuyển Vi Phạm / Đã Khóa ngay trong danh sách */}
        {activeTask === 'violators_banned' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800">
              <button
                type="button"
                onClick={() => { onSetViolatorsBannedSubTab('violators'); onSelectItem(null); }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  violatorsBannedSubTab === 'violators'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Vi Phạm
              </button>
              <button
                type="button"
                onClick={() => { onSetViolatorsBannedSubTab('banned'); onSelectItem(null); }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  violatorsBannedSubTab === 'banned'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Đã Khóa ({(() => {
                  const seen = new Set<string>();
                  return sanctions.filter(s => {
                    const { activeBan, activeChatLock } = checkSanctionActiveState(s);
                    if (!activeBan && !activeChatLock) return false;
                    const key = s.uid || s.email?.toLowerCase();
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                  }).length;
                })()})
              </button>
            </div>

            {violatorsBannedSubTab === 'violators' && (
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none p-1 rounded-xl bg-slate-900/90 border border-slate-800">
                {[
                  { key: 'all' as const, label: 'Tất cả', count: violatorTarget === 'users' ? countUserSeverity.all : countRoomSeverity.all },
                  { key: 'light' as const, label: 'Nhẹ', count: violatorTarget === 'users' ? countUserSeverity.light : countRoomSeverity.light },
                  { key: 'medium' as const, label: 'Bình Thường', count: violatorTarget === 'users' ? countUserSeverity.medium : countRoomSeverity.medium },
                  { key: 'heavy' as const, label: 'Nặng', count: violatorTarget === 'users' ? countUserSeverity.heavy : countRoomSeverity.heavy },
                  { key: 'critical' as const, label: 'Hết Cứu', count: violatorTarget === 'users' ? countUserSeverity.critical : countRoomSeverity.critical },
                ].map(sevTab => (
                  <button
                    key={sevTab.key}
                    type="button"
                    onClick={() => { onSetViolatorFilter(sevTab.key); onSelectItem(null); }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap tabular-nums ${
                      violatorFilter === sevTab.key
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {sevTab.label} ({sevTab.count})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTask === 'violators_banned' && batchAuditSummary && (
          <div className="px-3 py-2 rounded-xl bg-slate-900/80 border border-amber-500/30 text-xs text-slate-300 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Kết quả <strong>{batchAuditSummary.source}</strong> lúc {batchAuditSummary.timestamp}: quét{' '}
                <span className="font-mono tabular-nums text-slate-100">{batchAuditSummary.totalScanned}</span> đối tượng · phát hiện{' '}
                <span className="font-mono tabular-nums text-amber-300 font-bold">{batchAuditSummary.flaggedCount}</span> vi phạm.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Banner cảnh báo người dùng vi phạm nghiêm trọng nhất */}
      {activeTask === 'violators_banned' && violatorsBannedSubTab === 'violators' && worstViolatorUser && (
        <div className="mb-3 p-3 rounded-2xl bg-gradient-to-r from-red-950/50 via-rose-950/40 to-slate-900 border border-red-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/50 flex items-center justify-center text-red-400 shrink-0">
              <AlertTriangle className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="text-xs font-bold text-red-300 flex items-center gap-2">
                <span>⚠️ Người Vi Phạm Nghiêm Trọng Cần Xử Lý:</span>
                <span className="text-white underline">{worstViolatorUser.displayName}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                {worstViolatorUser.violationReason || 'Có hành vi vi phạm điều luật cộng đồng mức độ cao'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isCurrentDev && !isDevUser(worstViolatorUser.email) && (
              <button
                type="button"
                onClick={() => onOpenManualBanModal(worstViolatorUser)}
                className="px-3 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-bold text-xs shrink-0 flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Ban Ngay</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const targetId = worstViolatorUser.uid || worstViolatorUser.id;
                onSetViolatorTarget('users');
                onSelectItem(targetId);
                onFetchViolationDetails(targetId, 'users');
                onOpenDetailModal();
              }}
              className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shrink-0 flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <span>Xem Chi Tiết Vi Phạm &gt;</span>
            </button>
          </div>
        </div>
      )}

      {/* Danh sách cuộn của Khung Giữa */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-slate-800">
        {filteredItems.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-slate-800/80 rounded-2xl bg-slate-900/20">
            <Info className="w-8 h-8 text-slate-600 mb-2" />
            <p className="text-xs sm:text-sm text-slate-400">Không tìm thấy bản ghi nào phù hợp bộ lọc.</p>
          </div>
        ) : (
          filteredItems.map((item: any) => {
            const itemId = item.id || item.uid;
            const isSelected = selectedItemId === itemId;

            return (
              <div
                key={itemId}
                id={`record-item-${itemId}`}
                onClick={() => {
                  onSelectItem(itemId);
                  if (activeTask === 'violators_banned' && violatorsBannedSubTab === 'violators') {
                    onFetchViolationDetails(itemId, violatorTarget);
                    onOpenDetailModal();
                    return;
                  }
                  if (activeTask !== 'rooms_users') {
                    onOpenDetailModal();
                  }
                }}
                className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-slate-850 border-emerald-500/60 ring-1 ring-emerald-500/30 shadow-md'
                    : 'bg-slate-900/40 hover:bg-slate-900 border-slate-800/80 hover:border-slate-700'
                }`}
              >
                {/* TH1: HIỂN THỊ PHÒNG CHAT */}
                {activeTask === 'rooms_users' && roomsUsersSubTab === 'rooms' && (
                  <div className="flex items-center justify-between w-full min-w-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-sm relative border border-white/10 overflow-hidden"
                        style={{ backgroundColor: item.avatarColor || '#10b981' }}
                      >
                        {item.avatar ? (
                          <img src={item.avatar} alt={item.name} className="w-full h-full object-cover" />
                        ) : item.id === 'public-relay-lounge' ? (
                          <img src={DEFAULT_GLOBAL_LOUNGE_AVATAR} alt="ClSend Thông báo" className="w-full h-full object-cover" />
                        ) : (
                          <span>{(item.name || 'P').charAt(0).toUpperCase()}</span>
                        )}
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center border border-slate-900 ${
                            item.isPrivate ? 'bg-purple-600 text-white' : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {item.isPrivate ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs sm:text-sm text-slate-100 truncate">
                            {item.name}
                          </span>
                          <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border ${
                            item.isPrivate ? 'bg-purple-500/15 text-purple-400 border-purple-500/30' : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          }`}>
                            {item.isPrivate ? 'Private' : 'Public'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                          Mã: <strong className="text-emerald-400 font-bold">#{item.code}</strong> • Tạo bởi: {item.createdByName || 'Người dùng'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.id === 'public-relay-lounge' ? (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">
                          🏛️ Mặc định
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRoom(item.id);
                          }}
                          className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors"
                          title="Xóa vĩnh viễn phòng này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <span className="text-[11px] text-emerald-400 font-medium hidden sm:inline hover:underline">
                        Nhấp để vào chat &gt;
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </div>
                  </div>
                )}

                {/* TH2: HIỂN THỊ NGƯỜI DÙNG */}
                {activeTask === 'rooms_users' && roomsUsersSubTab === 'users' && (() => {
                  const loginProv = resolveUserLoginProvider(item);
                  const provMeta =
                    loginProv === 'facebook'
                      ? { label: 'Facebook', cls: 'bg-blue-500/15 text-blue-300 border-blue-500/30' }
                      : loginProv === 'github'
                      ? { label: 'GitHub', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/30' }
                      : loginProv === 'google'
                      ? { label: 'Google', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' }
                      : loginProv === 'phone'
                      ? { label: 'SĐT OTP', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' }
                      : loginProv === 'guest'
                      ? { label: 'Khách', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' }
                      : { label: 'Tài khoản', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
                  return (
                    <div className="flex items-center justify-between w-full min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-inner relative border border-white/10 overflow-hidden"
                          style={{ backgroundColor: item.avatarColor || '#10b981' }}
                        >
                          <span>{item.displayName?.charAt(0).toUpperCase() || 'U'}</span>
                          {(item.customAvatarUrl || item.avatarUrl || item.photoURL) && (
                            <img
                              src={item.customAvatarUrl || item.avatarUrl || item.photoURL}
                              alt={item.displayName}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-full object-cover absolute inset-0 z-10"
                            />
                          )}
                          {item.onlineCheck?.isOnline && (
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 absolute -bottom-0.5 -right-0.5 z-20 animate-pulse" />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs sm:text-sm text-slate-100 truncate">
                              {item.displayName}
                            </span>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${provMeta.cls}`}>
                              {provMeta.label}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono hidden sm:inline-block">
                              ({item.deviceName || 'Thiết bị'})
                            </span>
                            {item.email && (
                              <span className="text-[10px] text-slate-500 font-mono hidden md:inline-block">
                                {item.email}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${item.onlineCheck?.color}`}>
                              {item.onlineCheck?.badgeText}
                            </span>
                            <span className="text-[10px] text-slate-500 truncate hidden md:inline-block">
                              • {item.onlineCheck?.detailText}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-sky-400 font-medium hidden sm:inline hover:underline">
                          Quản lý & Kỷ luật &gt;
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      </div>
                    </div>
                  );
                })()}

                {/* TH3: HIỂN THỊ CÁC VI PHẠM */}
                {activeTask === 'violators_banned' && violatorsBannedSubTab === 'violators' && (
                  <div className="flex items-center justify-between w-full min-w-0">
                    {violatorTarget === 'users' ? (
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 border border-amber-500/40 relative shadow-inner overflow-hidden"
                          style={{ backgroundColor: item.avatarColor || '#f59e0b' }}
                        >
                          {(item.customAvatarUrl || item.avatarUrl || item.photoURL) ? (
                            <img src={item.customAvatarUrl || item.avatarUrl || item.photoURL} alt={item.displayName} className="w-full h-full object-cover" />
                          ) : (
                            item.displayName?.charAt(0).toUpperCase() || 'V'
                          )}
                          {item.isWorstViolator && (
                            <span className="w-3.5 h-3.5 rounded-full bg-red-600 ring-2 ring-slate-900 absolute -bottom-0.5 -right-0.5 flex items-center justify-center text-[9px] text-white font-bold animate-pulse">
                              !
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs sm:text-sm text-slate-100 truncate">
                              {item.displayName}
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                              Lần vi phạm: {item.violationCount || 1}
                            </span>

                            {item.violationSeverity === 'light' && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                🟢 Mức độ: Nhẹ
                              </span>
                            )}
                            {item.violationSeverity === 'medium' && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                🟡 Mức độ: Bình Thường
                              </span>
                            )}
                            {item.violationSeverity === 'heavy' && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                🟠 Mức độ: Nặng
                              </span>
                            )}
                            {item.violationSeverity === 'critical' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600/30 text-red-200 border border-red-500 animate-pulse">
                                🔴 Hết Cứu (Tái phạm nghiêm trọng)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-amber-400 font-mono truncate mt-0.5">
                            Lý do: {item.violationReason || 'Có hành vi vi phạm quy chuẩn cộng đồng'}
                          </div>
                          {item.email && (
                            <div className="text-[10px] text-slate-500 font-mono truncate">
                              {item.email} {item.deviceName && `• ${item.deviceName}`}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-sm relative border border-white/10 overflow-hidden"
                          style={{ backgroundColor: item.avatarColor || '#10b981' }}
                        >
                          {item.avatar ? (
                            <img src={item.avatar} alt={item.name} className="w-full h-full object-cover" />
                          ) : item.id === 'public-relay-lounge' ? (
                            <img src={DEFAULT_GLOBAL_LOUNGE_AVATAR} alt="ClSend Thông báo" className="w-full h-full object-cover" />
                          ) : (
                            <span>{(item.name || 'P').charAt(0).toUpperCase()}</span>
                          )}
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center border border-slate-900 ${
                              item.isPrivate ? 'bg-purple-600 text-white' : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {item.isPrivate ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs sm:text-sm text-slate-100 truncate">
                              {item.name}
                            </span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                              #{item.code}
                            </span>

                            {item.violationSeverity === 'light' && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                🟢 Nhẹ (1 cảnh cáo)
                              </span>
                            )}
                            {item.violationSeverity === 'medium' && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                🟡 Bình Thường (2 vi phạm)
                              </span>
                            )}
                            {item.violationSeverity === 'heavy' && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                🟠 Nặng (Tạm khóa)
                              </span>
                            )}
                            {item.violationSeverity === 'critical' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600/30 text-red-200 border border-red-500 animate-pulse">
                                🔴 Hết Cứu (Khóa vĩnh viễn)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-amber-400 font-mono mt-0.5 truncate">
                            {item.violationReason || 'Phòng chat có tin nhắn vi phạm hoặc bị người dùng tố cáo'}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono truncate">
                            Tạo bởi: {item.createdByName || 'Người dùng'} {item.isPrivate ? '• Phòng Riêng' : '• Phòng Công Khai'}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                      {violatorTarget === 'users' && isCurrentDev && !isDevUser(item.email) && (
                        <div className="flex items-center gap-1.5">
                          {item.isActiveSanction && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUnbanUser(item.uid || item.id, item.email);
                              }}
                              className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              title="Mở khóa tài khoản này ngay"
                            >
                              <ShieldCheck className="w-3 h-3" />
                              <span className="hidden md:inline">Mở Khóa</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenManualBanModal(item);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 border border-rose-500/40 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Ban / Khóa tài khoản này ngay (DEV)"
                          >
                            <Ban className="w-3 h-3" />
                            <span className="hidden md:inline">Ban</span>
                          </button>
                        </div>
                      )}
                      <span className="text-[11px] text-amber-400 font-medium hidden sm:inline hover:underline">
                        Xem chi tiết &gt;
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </div>
                  </div>
                )}

                {/* TH4: HIỂN THỊ NGƯỜI DÙNG ĐÃ BỊ BANNED */}
                {activeTask === 'violators_banned' && violatorsBannedSubTab === 'banned' && (
                  <div className="flex items-center justify-between w-full min-w-0 gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 ${
                        item.isBanned
                          ? 'bg-rose-500/20 border-rose-500/40 text-rose-400'
                          : 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      }`}>
                        {item.isBanned ? <Ban className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-xs sm:text-sm text-rose-300 truncate">
                            {item.displayName || 'Người dùng'}
                          </span>
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                            item.lastSanctionType === 'ban_perm'
                              ? 'bg-red-600/25 text-red-300 border-red-500/50'
                              : item.isBanned
                              ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          }`}>
                            {item.lastSanctionType === 'ban_perm'
                              ? 'CẤM VĨNH VIỄN'
                              : item.isBanned
                              ? 'TẠM KHÓA TK'
                              : 'KHÓA CHAT'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {item.email || 'Không có email'} • {item.reason || 'Vi phạm nội quy'}
                          {(item.banExpiresAt || item.chatLockExpiresAt) && (
                            <span> • Hết hạn: {new Date((item.banExpiresAt || item.chatLockExpiresAt)!).toLocaleString('vi-VN')}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    {isCurrentDev && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUnbanUser(item.uid, item.email);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 text-xs font-semibold shrink-0 transition-all active:scale-95 flex items-center gap-1 shadow-sm cursor-pointer"
                        title="Mở khóa / Gỡ lệnh cấm ngay lập tức"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Mở Khóa</span>
                      </button>
                    )}
                  </div>
                )}

                {/* TH6: HIỂN THỊ BÁO CÁO TỐ CÁO */}
                {activeTask === 'reports' && (
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      item.status === 'pending'
                        ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        : item.status === 'resolved'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}>
                      <Flag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs sm:text-sm text-slate-100 truncate">
                          Bị tố cáo: {item.senderName}
                        </span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border shrink-0 ${
                          item.status === 'pending'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            : item.status === 'resolved'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}>
                          {item.status === 'pending' ? '⏳ Chờ xử lý' : item.status === 'resolved' ? '✅ Đã xử lý' : '✖️ Bỏ qua'}
                        </span>
                      </div>
                      <div className="text-[11px] text-amber-300/90 truncate mt-0.5 font-medium">
                        Lý do: {item.reason}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        Phòng: {item.roomName} • Người báo: {item.reportedByName} • {formatMessageTime(item.createdAt, item.timestamp)}
                      </div>
                    </div>
                  </div>
                )}

                <div className="shrink-0 text-slate-500 text-xs">
                  {isSelected ? <Check className="w-4 h-4 text-emerald-400" /> : '→'}
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
};
