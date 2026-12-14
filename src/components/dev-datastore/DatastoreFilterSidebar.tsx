import React, { useState } from 'react';
import {
  PanelLeft,
  ChevronDown,
  MessageSquare,
  Users,
  Layers,
  Globe,
  Lock,
  UserCheck,
  UserX,
  ShieldAlert,
  Ban,
  Bot,
  RefreshCw,
  Sparkles,
  Clock,
  VolumeX,
  Megaphone,
  Flag,
  CheckCircle2,
  X,
} from 'lucide-react';
import { ContentReport } from '../types';
import {
  BatchAuditSummary,
  BroadcastRecord,
  ManagementTask,
  SeverityCounts,
  UserProviderCounts,
} from './types';

interface DatastoreFilterSidebarProps {
  activeTask: ManagementTask;
  isCurrentDev: boolean;
  roomsUsersSubTab: 'rooms' | 'users';
  onSetRoomsUsersSubTab: (tab: 'rooms' | 'users') => void;
  roomFilter: 'all' | 'public' | 'private' | 'violating';
  onSetRoomFilter: (filter: 'all' | 'public' | 'private' | 'violating') => void;
  userFilter: 'all' | 'online' | 'offline' | 'violating';
  onSetUserFilter: (filter: 'all' | 'online' | 'offline' | 'violating') => void;
  userProviderFilter: 'all' | 'google' | 'github' | 'facebook' | 'other';
  onSetUserProviderFilter: (filter: 'all' | 'google' | 'github' | 'facebook' | 'other') => void;
  violatorsBannedSubTab: 'violators' | 'banned';
  onSetViolatorsBannedSubTab: (tab: 'violators' | 'banned') => void;
  violatorTarget: 'users' | 'rooms';
  onSetViolatorTarget: (target: 'users' | 'rooms') => void;
  violatorFilter: 'all' | 'light' | 'medium' | 'heavy' | 'critical';
  onSetViolatorFilter: (filter: 'all' | 'light' | 'medium' | 'heavy' | 'critical') => void;
  bannedFilter: 'all' | 'perm' | 'temp' | 'muted';
  onSetBannedFilter: (filter: 'all' | 'perm' | 'temp' | 'muted') => void;
  broadcastFilter: 'all' | 'emergency' | 'maintenance' | 'news';
  onSetBroadcastFilter: (filter: 'all' | 'emergency' | 'maintenance' | 'news') => void;
  reportFilter: 'all' | 'pending' | 'resolved' | 'dismissed';
  onSetReportFilter: (filter: 'all' | 'pending' | 'resolved' | 'dismissed') => void;
  onClearSelectedItem: () => void;
  totalRoomsCount: number;
  publicRoomsCount: number;
  privateRoomsCount: number;
  totalUsersCount: number;
  verifiedOnlineUsersCount: number;
  userProviderCounts: UserProviderCounts;
  countUserSeverity: SeverityCounts;
  countRoomSeverity: SeverityCounts;
  broadcasts: BroadcastRecord[];
  reports: ContentReport[];
  isBatchAuditing: boolean;
  batchAuditSummary: BatchAuditSummary | null;
  onStartOpenAiModeration: () => void;
  onOpenManualBanModal: () => void;
}

export const DatastoreFilterSidebar: React.FC<DatastoreFilterSidebarProps> = ({
  activeTask,
  isCurrentDev,
  roomsUsersSubTab,
  onSetRoomsUsersSubTab,
  roomFilter,
  onSetRoomFilter,
  userFilter,
  onSetUserFilter,
  userProviderFilter,
  onSetUserProviderFilter,
  violatorsBannedSubTab,
  onSetViolatorsBannedSubTab,
  violatorTarget,
  onSetViolatorTarget,
  violatorFilter,
  onSetViolatorFilter,
  bannedFilter,
  onSetBannedFilter,
  broadcastFilter,
  onSetBroadcastFilter,
  reportFilter,
  onSetReportFilter,
  onClearSelectedItem,
  totalRoomsCount,
  publicRoomsCount,
  privateRoomsCount,
  totalUsersCount,
  verifiedOnlineUsersCount,
  userProviderCounts,
  countUserSeverity,
  countRoomSeverity,
  broadcasts,
  reports,
  isBatchAuditing,
  batchAuditSummary,
  onStartOpenAiModeration,
  onOpenManualBanModal,
}) => {
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  return (
    <section
      id="datastore-frame-left"
      className="w-full md:w-72 lg:w-80 shrink-0 border-b md:border-b-0 md:border-r border-slate-800 bg-slate-950/60 p-3 sm:p-4 flex flex-col"
    >
      <div className="flex items-center justify-between pb-2 sm:pb-3 border-b border-slate-800/80 mb-2 sm:mb-3">
        <div className="flex items-center gap-2 text-slate-200">
          <PanelLeft className="w-4 h-4 text-emerald-400" />
          <h3 className="text-xs sm:text-sm font-bold tracking-wide">
            Bộ Lọc &amp; Phân Loại
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsMobileFilterOpen(!isMobileFilterOpen)}
            className="md:hidden flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 active:scale-95 transition-all cursor-pointer"
            title="Bấm để ẩn hoặc hiện danh sách bộ lọc trên điện thoại"
          >
            <span>{isMobileFilterOpen ? 'Thu gọn' : 'Bộ lọc'}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isMobileFilterOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      <div className={`${isMobileFilterOpen ? 'flex' : 'hidden md:flex'} flex-1 flex flex-col gap-2 max-h-56 md:max-h-none overflow-y-auto`}>
        {/* MỤC 1. PHÒNG CHAT & NGƯỜI DÙNG */}
        {activeTask === 'rooms_users' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onSetRoomsUsersSubTab('rooms');
                  onClearSelectedItem();
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  roomsUsersSubTab === 'rooms'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Phòng Chat</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetRoomsUsersSubTab('users');
                  onClearSelectedItem();
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  roomsUsersSubTab === 'users'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Người Dùng</span>
              </button>
            </div>

            {roomsUsersSubTab === 'rooms' ? (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-400 px-1 mb-1">
                  Chế độ phòng chat
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSetRoomFilter('all');
                    onClearSelectedItem();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all border ${
                    roomFilter === 'all'
                      ? 'bg-emerald-500/15 text-emerald-300 font-semibold border-emerald-500/40 shadow-sm'
                      : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Tất cả phòng</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {totalRoomsCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetRoomFilter('public');
                    onClearSelectedItem();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all border ${
                    roomFilter === 'public'
                      ? 'bg-emerald-500/15 text-emerald-300 font-semibold border-emerald-500/40 shadow-sm'
                      : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Phòng Public (Tự do)</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-emerald-300">
                    {publicRoomsCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetRoomFilter('private');
                    onClearSelectedItem();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all border ${
                    roomFilter === 'private'
                      ? 'bg-purple-500/15 text-purple-300 font-semibold border-purple-500/40 shadow-sm'
                      : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-purple-400 shrink-0" />
                    <span>Phòng Private (Mã PIN)</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-purple-300">
                    {privateRoomsCount}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-400 px-1 mb-1">
                  Trạng thái hoạt động
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSetUserFilter('all');
                    onClearSelectedItem();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all border ${
                    userFilter === 'all'
                      ? 'bg-sky-500/15 text-sky-300 border-sky-500/40 font-semibold'
                      : 'border-transparent hover:bg-slate-900/80 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Tất cả người dùng</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {totalUsersCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetUserFilter('online');
                    onClearSelectedItem();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all border ${
                    userFilter === 'online'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 font-semibold shadow-sm'
                      : 'border-transparent hover:bg-slate-900/80 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="text-left">
                      <div className="font-semibold text-emerald-400">Đang Online</div>
                      <div className="text-[10px] text-slate-400">Hoạt động trên hệ thống</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-emerald-400">
                    {verifiedOnlineUsersCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetUserFilter('offline');
                    onClearSelectedItem();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all border ${
                    userFilter === 'offline'
                      ? 'bg-slate-800 text-slate-200 border-slate-600 font-semibold'
                      : 'border-transparent hover:bg-slate-900/80 text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <UserX className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="text-left">
                      <div className="font-semibold text-slate-300">Đang Offline</div>
                      <div className="text-[10px] text-slate-500">Ngoại tuyến</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {totalUsersCount - verifiedOnlineUsersCount}
                  </span>
                </button>

                <div className="pt-2.5 mt-2.5 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-400 px-1 mb-1">
                    Phương thức đăng nhập
                  </div>
                  {[
                    { key: 'all' as const, label: 'Tất cả nguồn', count: userProviderCounts.all, activeClass: 'bg-slate-800 text-white border-slate-600' },
                    { key: 'google' as const, label: 'Google', count: userProviderCounts.google, activeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
                    { key: 'github' as const, label: 'GitHub', count: userProviderCounts.github, activeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/40' },
                    { key: 'facebook' as const, label: 'Facebook', count: userProviderCounts.facebook, activeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/40' },
                    { key: 'other' as const, label: 'TK / SĐT / Khách', count: userProviderCounts.other, activeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
                  ].map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => {
                        onSetUserProviderFilter(p.key);
                        onClearSelectedItem();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                        userProviderFilter === p.key
                          ? `${p.activeClass} font-semibold`
                          : 'border-transparent hover:bg-slate-900/80 text-slate-300'
                      }`}
                    >
                      <span>{p.label}</span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {p.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MỤC 2. KIỂM DUYỆT & VI PHẠM */}
        {activeTask === 'violators_banned' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onSetViolatorsBannedSubTab('violators');
                  onClearSelectedItem();
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  violatorsBannedSubTab === 'violators'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Vi Phạm</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetViolatorsBannedSubTab('banned');
                  onClearSelectedItem();
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  violatorsBannedSubTab === 'banned'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Ban className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>Đã Khóa</span>
              </button>
            </div>

            {violatorsBannedSubTab === 'violators' ? (
              <div className="space-y-3">
                {isCurrentDev && (
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-rose-500/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                        <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>Ban / Mở Khóa Thủ Công</span>
                      </div>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        DEV
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Tự chọn bất kỳ tài khoản nào để khóa chat, tạm ban hoặc gỡ khóa ngay mà không cần chờ AI kiểm duyệt.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenManualBanModal}
                      className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-sm active:scale-95 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Chọn Tài Khoản Ban / Mở Khóa</span>
                    </button>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-900/90 border border-amber-500/30 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                    <Bot className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>AI Kiểm Duyệt OpenAI</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Quét nội dung tin nhắn, báo cáo và phân loại tự động vào các tab mức độ vi phạm.
                  </p>
                  <button
                    type="button"
                    onClick={onStartOpenAiModeration}
                    disabled={isBatchAuditing}
                    className="w-full py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-sm active:scale-95 cursor-pointer"
                  >
                    {isBatchAuditing ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang kiểm duyệt...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Kiểm Duyệt</span>
                      </>
                    )}
                  </button>
                  {batchAuditSummary && (
                    <div className="text-[11px] font-mono tabular-nums text-emerald-300 pt-1 border-t border-slate-800">
                      Đã quét {batchAuditSummary.totalScanned} mục · {batchAuditSummary.flaggedCount} vi phạm ({batchAuditSummary.source})
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-400 px-1 mb-1.5">
                    Đối tượng phân loại
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        onSetViolatorTarget('users');
                        onClearSelectedItem();
                      }}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                        violatorTarget === 'users'
                          ? 'bg-slate-800 text-amber-300 border border-amber-500/30'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>Người Dùng</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetViolatorTarget('rooms');
                        onClearSelectedItem();
                      }}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                        violatorTarget === 'rooms'
                          ? 'bg-slate-800 text-amber-300 border border-amber-500/30'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Phòng Chat</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-slate-400 px-1 mb-1">
                    Phân loại mức độ vi phạm
                  </div>
                  {[
                    { key: 'all' as const, label: 'Tất cả vi phạm', count: violatorTarget === 'users' ? countUserSeverity.all : countRoomSeverity.all, textCls: 'text-slate-200', activeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
                    { key: 'light' as const, label: 'Nhẹ (Cảnh cáo)', count: violatorTarget === 'users' ? countUserSeverity.light : countRoomSeverity.light, textCls: 'text-emerald-300', activeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
                    { key: 'medium' as const, label: 'Bình Thường', count: violatorTarget === 'users' ? countUserSeverity.medium : countRoomSeverity.medium, textCls: 'text-amber-300', activeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
                    { key: 'heavy' as const, label: 'Nặng (Tạm khóa)', count: violatorTarget === 'users' ? countUserSeverity.heavy : countRoomSeverity.heavy, textCls: 'text-orange-300', activeCls: 'bg-orange-500/15 text-orange-300 border-orange-500/40' },
                    { key: 'critical' as const, label: 'Hết Cứu (Nghiêm trọng)', count: violatorTarget === 'users' ? countUserSeverity.critical : countRoomSeverity.critical, textCls: 'text-rose-300', activeCls: 'bg-rose-500/20 text-rose-300 border-rose-500/50' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        onSetViolatorFilter(tab.key);
                        onClearSelectedItem();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all border ${
                        violatorFilter === tab.key
                          ? `${tab.activeCls} font-semibold shadow-sm`
                          : 'border-transparent text-slate-300 hover:bg-slate-900/80'
                      }`}
                    >
                      <span className={violatorFilter === tab.key ? '' : tab.textCls}>{tab.label}</span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {tab.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {isCurrentDev && (
                  <div className="p-3 rounded-xl bg-slate-900/90 border border-rose-500/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                        <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>Ban / Mở Khóa Thủ Công</span>
                      </div>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        DEV
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenManualBanModal}
                      className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-sm active:scale-95 cursor-pointer"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Ban Tài Khoản Mới Ngay</span>
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-400 px-1 mb-1">
                    Lọc danh sách đang khóa
                  </div>
                  {[
                    { key: 'all' as const, label: 'Tất cả đang khóa', icon: Ban, cls: 'text-rose-400' },
                    { key: 'perm' as const, label: 'Cấm vĩnh viễn', icon: ShieldAlert, cls: 'text-red-400' },
                    { key: 'temp' as const, label: 'Tạm khóa tài khoản', icon: Clock, cls: 'text-amber-400' },
                    { key: 'muted' as const, label: 'Khóa chat / Cảnh cáo', icon: VolumeX, cls: 'text-slate-300' },
                  ].map((f) => {
                    const IconComp = f.icon;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          onSetBannedFilter(f.key);
                          onClearSelectedItem();
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-all border ${
                          bannedFilter === f.key
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/40 font-semibold'
                            : 'border-transparent text-slate-300 hover:bg-slate-900/80'
                        }`}
                      >
                        <IconComp className={`w-4 h-4 ${f.cls} shrink-0`} />
                        <span>{f.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MỤC 5. THÔNG BÁO TOÀN MÁY CHỦ */}
        {activeTask === 'broadcast' && (
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-indigo-400 px-1 uppercase tracking-wider flex items-center gap-1.5">
              <Megaphone className="w-3 h-3 text-indigo-400" />
              <span>Kênh thông báo máy chủ:</span>
            </div>

            <button
              type="button"
              onClick={() => onSetBroadcastFilter('all')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                broadcastFilter === 'all'
                  ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <span>📢 Tất cả thông báo</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400">
                {broadcasts.length || 2}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetBroadcastFilter('emergency')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                broadcastFilter === 'emergency'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <div className="text-left">
                <div className="font-semibold text-rose-300">Thông báo khẩn cấp</div>
                <div className="text-[10px] text-slate-400">Popup trực tiếp mọi thiết bị</div>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400">
                Khẩn
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetBroadcastFilter('maintenance')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                broadcastFilter === 'maintenance'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <div className="text-left">
                <div className="font-semibold text-amber-300">Bảo trì hệ thống</div>
                <div className="text-[10px] text-slate-400">Lịch nâng cấp máy chủ</div>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                Bảo trì
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetBroadcastFilter('news')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                broadcastFilter === 'news'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <div className="text-left">
                <div className="font-semibold text-emerald-300">Tính năng &amp; Tin mới</div>
                <div className="text-[10px] text-slate-400">Cập nhật ứng dụng</div>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                Tin tức
              </span>
            </button>
          </div>
        )}

        {/* MỤC 6. BÁO CÁO TỐ CÁO */}
        {activeTask === 'reports' && (
          <div className="space-y-2">
            <div className="text-[11px] font-medium text-slate-400 px-1 uppercase tracking-wider">
              Trạng thái đơn tố cáo:
            </div>

            <button
              type="button"
              onClick={() => onSetReportFilter('all')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                reportFilter === 'all'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2">
                <Flag className="w-3.5 h-3.5 text-rose-400" />
                <span>Tất cả tố cáo</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                {reports.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetReportFilter('pending')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                reportFilter === 'pending'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>⏳ Chờ xử lý</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                {reports.filter((r) => r.status === 'pending').length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetReportFilter('resolved')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                reportFilter === 'resolved'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>✅ Đã giải quyết</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                {reports.filter((r) => r.status === 'resolved').length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSetReportFilter('dismissed')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                reportFilter === 'dismissed'
                  ? 'bg-slate-800 text-white border-slate-600 font-semibold'
                  : 'bg-slate-900/60 hover:bg-slate-850 text-slate-300 border-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-2">
                <X className="w-3.5 h-3.5 text-slate-400" />
                <span>✖️ Đã bỏ qua</span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
                {reports.filter((r) => r.status === 'dismissed').length}
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
