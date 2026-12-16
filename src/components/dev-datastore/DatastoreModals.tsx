import React, { useEffect, useState } from 'react';
import {
  PanelRight,
  X,
  SlidersHorizontal,
  Trash2,
  Ban,
  CheckCircle2,
  Clock,
  RefreshCw,
  MessageSquare,
  Monitor,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Code2,
  Image as ImageIcon,
  Download,
  Search,
  ChevronRight,
} from 'lucide-react';
import { doc, setDoc } from '../../supabase/firestoreCompat';
import { db } from '../../supabase/config';
import { ContentReport } from '../types';
import { SanctionTierKey, isDevUser } from '../../utils/devModeration';
import { DataStorageAvatarsModal } from '../DataStorageAvatars';
import {
  DEFAULT_GLOBAL_LOUNGE_AVATAR,
  ManagementTask,
  ViolationIncident,
  checkSanctionActiveState,
  formatMessageTime,
  resolveUserLoginProvider,
} from './types';

interface DatastoreModalsProps {
  activeTask: ManagementTask;
  violatorsBannedSubTab: 'violators' | 'banned';
  violatorTarget: 'users' | 'rooms';
  showDetailModal: boolean;
  onCloseDetailModal: () => void;
  selectedItemData: any;
  violationIncidentsMap: Record<string, ViolationIncident[]>;
  isLoadingViolationDetails: boolean;
  isCurrentDev: boolean;
  currentUserUid?: string;
  isApplyingManualBan: boolean;
  onDeleteReportedMessage: (roomId: string, messageId: string, reportId: string) => void;
  onBanUserFromReport: (targetUid: string, targetName: string, durationDays: number | 'perm', reason: string, reportId?: string) => void;
  onResolveReport: (reportId: string) => void;
  onDismissReport: (reportId: string) => void;
  onUnbanUser: (targetUid: string, targetEmail?: string) => void;
  onExecuteManualBan: (targetUser: any, tier: SanctionTierKey, customReasonText: string, closeManualModal?: boolean) => void;
  onClearTestViolations: (targetId: string, targetType: 'users' | 'rooms', targetEmail?: string, targetName?: string) => void;
  onShowDevToast: (text: string, type?: 'info' | 'success' | 'error') => void;
  onNavigateToInspector: (isRoomTarget: boolean) => void;
  previewImage: string | null;
  onClosePreviewImage: () => void;
  showStorageAvatarsModal: boolean;
  onCloseStorageAvatarsModal: () => void;
  devToast: { text: string; type: 'info' | 'success' | 'error' } | null;
  onCloseDevToast: () => void;
  confirmDialog: {
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
  } | null;
  isConfirmRunning: boolean;
  onCloseConfirmDialog: () => void;
  onRunConfirmDialog: () => Promise<void>;
  showManualBanModal: boolean;
  onCloseManualBanModal: () => void;
  manualBanTargetUser: any | null;
  onSetManualBanTargetUser: (u: any | null) => void;
  evaluatedUsersWithViolations: any[];
}

export const DatastoreModals: React.FC<DatastoreModalsProps> = ({
  activeTask,
  violatorsBannedSubTab,
  violatorTarget,
  showDetailModal,
  onCloseDetailModal,
  selectedItemData,
  violationIncidentsMap,
  isLoadingViolationDetails,
  isCurrentDev,
  currentUserUid,
  isApplyingManualBan,
  onDeleteReportedMessage,
  onBanUserFromReport,
  onResolveReport,
  onDismissReport,
  onUnbanUser,
  onExecuteManualBan,
  onClearTestViolations,
  onShowDevToast,
  onNavigateToInspector,
  previewImage,
  onClosePreviewImage,
  showStorageAvatarsModal,
  onCloseStorageAvatarsModal,
  devToast,
  onCloseDevToast,
  confirmDialog,
  isConfirmRunning,
  onCloseConfirmDialog,
  onRunConfirmDialog,
  showManualBanModal,
  onCloseManualBanModal,
  manualBanTargetUser,
  onSetManualBanTargetUser,
  evaluatedUsersWithViolations,
}) => {
  const [detailManualTier, setDetailManualTier] = useState<SanctionTierKey>('ban_3d');
  const [detailManualReason, setDetailManualReason] = useState('');
  const [manualBanSearch, setManualBanSearch] = useState('');
  const [manualBanTier, setManualBanTier] = useState<SanctionTierKey>('ban_3d');
  const [manualBanReason, setManualBanReason] = useState('');

  useEffect(() => {
    if (showManualBanModal) {
      setManualBanSearch('');
      setManualBanTier('ban_3d');
      setManualBanReason('');
    }
  }, [showManualBanModal]);

  useEffect(() => {
    if (showDetailModal) {
      setDetailManualReason('');
    }
  }, [showDetailModal]);

  return (
    <>
      {/* MODAL CHI TIẾT & TÁC VỤ KỶ LUẬT */}
      {showDetailModal && selectedItemData && activeTask !== 'rooms_users' && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={onCloseDetailModal}
        >
          <div
            className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-3xl overflow-hidden flex flex-col shadow-2xl max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <PanelRight className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  Chi Tiết & Tác Vụ Kỷ Luật
                </h3>
              </div>
              <button
                type="button"
                onClick={onCloseDetailModal}
                className="p-1.5 rounded-lg bg-slate-850 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                title="Đóng cửa sổ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {(() => {
                const item = selectedItemData as any;

                if (activeTask === 'reports') {
                  const rep = item as ContentReport;
                  return (
                    <div className="space-y-4">
                      <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono text-slate-400 uppercase">Trạng thái đơn:</span>
                          <span className={`text-xs font-mono px-2.5 py-1 rounded-full border font-semibold ${
                            rep.status === 'pending'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                              : rep.status === 'resolved'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}>
                            {rep.status === 'pending' ? '⏳ Chờ DEV xử lý' : rep.status === 'resolved' ? '✅ Đã giải quyết' : '✖️ Đã bỏ qua'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-xs">
                          <div>
                            <span className="text-slate-400">Người bị tố cáo:</span>{' '}
                            <strong className="text-rose-300">{rep.senderName}</strong>
                          </div>
                          <div>
                            <span className="text-slate-400">Thiết bị:</span>{' '}
                            <span className="font-mono text-slate-300">{rep.senderDevice || 'Không rõ'}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Người gửi tố cáo:</span>{' '}
                            <span className="font-medium text-emerald-300">{rep.reportedByName}</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Phòng chat:</span>{' '}
                            <span className="font-mono text-slate-200">{rep.roomName}</span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-800/80 space-y-1">
                          <div className="text-[11px] text-amber-400 font-mono uppercase">Lý do & Mô tả vi phạm:</div>
                          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 font-medium">
                            {rep.reason}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-800/80 space-y-1">
                          <div className="text-[11px] text-rose-400 font-mono uppercase flex items-center justify-between">
                            <span>Nội dung tin nhắn gốc (Bằng chứng thô không che):</span>
                            <span className="text-[10px] text-slate-500">raw text</span>
                          </div>
                          <div className="p-3 rounded-xl bg-slate-950 border border-rose-500/30 text-xs font-mono text-rose-200 whitespace-pre-wrap break-words">
                            {rep.messageRawText || rep.messageText || '[Không có nội dung văn bản]'}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2">
                        <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider flex items-center gap-1.5 font-bold">
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Hành động kỷ luật & Xử lý:</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onDeleteReportedMessage(rep.roomId, rep.messageId, rep.id);
                            onCloseDetailModal();
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 text-xs font-semibold transition-all flex items-center justify-center gap-2 active:scale-95"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          <span>Xóa Tin Nhắn Vi Phạm Khỏi Phòng</span>
                        </button>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onBanUserFromReport(rep.senderId, rep.senderName, 3, rep.reason, rep.id);
                              onCloseDetailModal();
                            }}
                            className="py-2.5 px-3 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/40 text-xs font-semibold transition-all flex items-center justify-center gap-1 active:scale-95"
                          >
                            <Ban className="w-3.5 h-3.5 text-amber-400" />
                            <span>Ban 3 Ngày</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onBanUserFromReport(rep.senderId, rep.senderName, 'perm', rep.reason, rep.id);
                              onCloseDetailModal();
                            }}
                            className="py-2.5 px-3 rounded-xl bg-rose-700/30 hover:bg-rose-700/40 text-rose-300 border border-rose-600/50 text-xs font-semibold transition-all flex items-center justify-center gap-1 active:scale-95"
                          >
                            <Ban className="w-3.5 h-3.5 text-rose-400" />
                            <span>Ban Vĩnh Viễn</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              onResolveReport(rep.id);
                              onCloseDetailModal();
                            }}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Đã Xử Lý Xong</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onDismissReport(rep.id);
                              onCloseDetailModal();
                            }}
                            className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-medium transition-all"
                          >
                            Bỏ qua
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (activeTask === 'violators_banned' && violatorsBannedSubTab === 'violators') {
                  const targetId = item.id || item.uid;
                  const isRoomTarget = violatorTarget === 'rooms';
                  const incidents = violationIncidentsMap[targetId] || [];
                  const targetAvatar = isRoomTarget
                    ? (item.avatar || (item.id === 'public-relay-lounge' ? DEFAULT_GLOBAL_LOUNGE_AVATAR : ''))
                    : (item.customAvatarUrl || item.avatarUrl || item.photoURL);

                  return (
                    <div className="space-y-4">
                      {/* Header thông tin đối tượng vi phạm */}
                      <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-12 h-12 ${isRoomTarget ? 'rounded-2xl' : 'rounded-full'} flex items-center justify-center font-bold text-sm text-white shrink-0 border border-white/15 overflow-hidden shadow-md`}
                            style={{ backgroundColor: item.avatarColor || '#f59e0b' }}
                          >
                            {targetAvatar ? (
                              <img src={targetAvatar} alt={item.displayName || item.name} className="w-full h-full object-cover" />
                            ) : (
                              <span>{(item.displayName || item.name || 'V').charAt(0).toUpperCase()}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-base text-slate-100 truncate">
                                {item.displayName || item.name}
                              </h4>
                              {isRoomTarget && item.code && (
                                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-300 border border-slate-700">
                                  #{item.code}
                                </span>
                              )}
                              {item.violationSeverity === 'light' && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                  Mức độ: Nhẹ
                                </span>
                              )}
                              {item.violationSeverity === 'medium' && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                  Mức độ: Bình Thường
                                </span>
                              )}
                              {item.violationSeverity === 'heavy' && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                  Mức độ: Nặng
                                </span>
                              )}
                              {item.violationSeverity === 'critical' && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-600/30 text-red-200 border border-red-500">
                                  Mức độ: Hết Cứu
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 font-mono mt-0.5 truncate">
                              {isRoomTarget
                                ? `${item.isPrivate ? 'Phòng Riêng tư' : 'Phòng Công khai'} • Tạo bởi: ${item.createdByName || 'Hệ thống'}`
                                : `${item.email || 'Chưa có email'} ${item.deviceName ? `• Thiết bị: ${item.deviceName}` : ''}`}
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                          ID: <span className="text-emerald-400">{targetId}</span>
                        </div>
                      </div>

                      {item.violationReason && (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                          <span className="font-bold text-amber-400">Tổng hợp lý do: </span>
                          {item.violationReason}
                        </div>
                      )}

                      {/* Danh sách chi tiết: Ở phòng chat nào, thời điểm nào, trên thiết bị nào */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Chi Tiết Vi Phạm Theo Phòng, Thời Điểm & Thiết Bị ({incidents.length})</span>
                          </span>
                          {isLoadingViolationDetails && (
                            <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5">
                              <RefreshCw className="w-3 h-3 animate-spin text-emerald-400" />
                              Đang quét bằng chứng...
                            </span>
                          )}
                        </div>

                        {isLoadingViolationDetails && incidents.length === 0 ? (
                          <div className="p-6 rounded-2xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400">
                            Đang truy xuất lịch sử phòng chat, thời điểm và thiết bị gửi tin...
                          </div>
                        ) : incidents.length === 0 ? (
                          <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 space-y-1">
                            <p className="font-semibold text-emerald-300">
                              Không phát hiện tin nhắn ngôn từ vi phạm nào trong các phòng chat.
                            </p>
                            <p className="text-slate-400">
                              Nếu đối tượng vẫn hiển thị do khóa chat thử nghiệm (test) hoặc báo cáo cũ, bạn có thể nhấn nút "Xóa Lịch Sử / Gỡ Vi Phạm Test" bên dưới.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800">
                            {incidents.map((inc) => (
                              <div key={inc.id} className="p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    <span className="text-slate-400 shrink-0">Phòng:</span>
                                    <span className="font-semibold text-slate-100 truncate">
                                      {inc.roomName}{inc.roomCode ? ` (#${inc.roomCode})` : ''}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                    <span className="text-slate-400 shrink-0">Lúc:</span>
                                    <span className="font-mono text-amber-200 truncate tabular-nums">
                                      {formatMessageTime(inc.createdAt, inc.timestamp) || 'Không rõ'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Monitor className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                    <span className="text-slate-400 shrink-0">Thiết bị:</span>
                                    <span className="font-mono text-sky-300 truncate">
                                      {inc.senderDevice || 'Không rõ thiết bị'}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400 border-t border-slate-800/80 pt-1.5">
                                  <span>
                                    {isRoomTarget && inc.senderName ? `Người gửi: ${inc.senderName} • ` : ''}
                                    Nguồn:{' '}
                                    <strong className="text-slate-200">
                                      {inc.source === 'openai_moderation'
                                        ? 'OpenAI Moderation'
                                        : inc.source === 'word_filter'
                                        ? 'Bộ lọc từ ngữ'
                                        : inc.source === 'user_report'
                                        ? 'Tố cáo người dùng'
                                        : 'Lệnh kỷ luật'}
                                    </strong>
                                  </span>
                                  <span className="text-amber-300 truncate max-w-[60%]">{inc.reason}</span>
                                </div>

                                <div className="p-2.5 rounded-xl bg-slate-900 border border-rose-500/25 text-xs font-mono text-rose-200 whitespace-pre-wrap break-words">
                                  "{inc.content}"
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Khối Ban / Mở Khóa Thủ Công trực tiếp bởi DEV */}
                      {!isRoomTarget && isCurrentDev && !isDevUser(item.email) && (
                        <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-rose-500/35 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                              <Ban className="w-4 h-4 text-rose-400" />
                              <span>Ban / Mở Khóa Thủ Công (Chỉ DEV)</span>
                            </div>
                            {item.isActiveSanction && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUnbanUser(targetId, item.email);
                                  onCloseDetailModal();
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Mở Khóa Tài Khoản Ngay (Unban)</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select
                              value={detailManualTier}
                              onChange={(e) => setDetailManualTier(e.target.value as SanctionTierKey)}
                              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-rose-500"
                            >
                              <option value="lock_15m">Khóa chat 15 phút</option>
                              <option value="lock_1h">Khóa chat 1 giờ</option>
                              <option value="ban_1d">Tạm ban 1 ngày</option>
                              <option value="ban_3d">Tạm ban 3 ngày</option>
                              <option value="ban_7d">Tạm ban 7 ngày</option>
                              <option value="ban_14d">Tạm ban 14 ngày</option>
                              <option value="ban_6m">Tạm ban 6 tháng</option>
                              <option value="level_perm">Cấm vĩnh viễn</option>
                            </select>
                            <input
                              type="text"
                              value={detailManualReason}
                              onChange={(e) => setDetailManualReason(e.target.value)}
                              placeholder="Lý do ban / ghi chú nhắc nhở (tùy chọn)..."
                              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-rose-500"
                            />
                          </div>

                          <button
                            type="button"
                            disabled={isApplyingManualBan}
                            onClick={() => onExecuteManualBan(item, detailManualTier, detailManualReason)}
                            className="w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{isApplyingManualBan ? 'Đang thực thi...' : 'Áp Dụng Lệnh Ban / Khóa Ngay'}</span>
                          </button>
                        </div>
                      )}

                      {/* Nhóm nút xử lý trực tiếp tại modal */}
                      <div className="pt-2 flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          onClick={() => onClearTestViolations(targetId, violatorTarget, item.email, item.displayName || item.name)}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-semibold transition-all flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Xóa Lịch Sử / Gỡ Vi Phạm Test</span>
                        </button>

                        {!isRoomTarget && (
                          <button
                            type="button"
                            onClick={async () => {
                              const targetUid = item.uid || item.id;
                              const targetEmail = item.email || '';
                              if (targetUid) {
                                try {
                                  const notifId = `warn-${Date.now()}`;
                                  await setDoc(doc(db, 'user_notifications', notifId), {
                                    id: notifId,
                                    targetUid,
                                    targetEmail,
                                    title: '⚠️ CẢNH CÁO TỪ BAN QUẢN TRỊ DEV',
                                    message: 'Tài khoản của bạn đã có hành vi vi phạm tiêu chuẩn cộng đồng. Vui lòng chấm dứt ngay các hành vi vi phạm để tránh bị khóa tài khoản.',
                                    reason: item.violationReason || 'Vi phạm nội quy hệ thống',
                                    createdAt: new Date().toISOString(),
                                    timestamp: Date.now(),
                                    level: 'warn',
                                    read: false,
                                  });
                                  onShowDevToast(`✅ Đã gửi thông báo cảnh cáo chính thức tới tài khoản [${item.displayName || item.name || 'người dùng'}]!`, 'success');
                                } catch (err) {
                                  console.error('Error sending warning notification:', err);
                                  onShowDevToast('Không thể gửi thông báo cảnh cáo lúc này.', 'error');
                                }
                              }
                              onCloseDetailModal();
                            }}
                            className="flex-1 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Gửi Cảnh Cáo Vi Phạm</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            onCloseDetailModal();
                            onNavigateToInspector(isRoomTarget);
                          }}
                          className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{isRoomTarget ? 'Mở Phòng Chat' : 'Mở Hồ Sơ'}</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono uppercase text-slate-400">ID Bản Ghi:</span>
                        <span className="text-xs font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 truncate max-w-[260px]">
                          {item.id || item.uid}
                        </span>
                      </div>

                      <div className="font-bold text-base text-slate-100">
                        {item.name || item.displayName || item.title}
                      </div>

                      {item.onlineCheck && (
                        <div className="pt-2 border-t border-slate-800/80 space-y-1">
                          <div className="text-[11px] text-slate-400 uppercase font-mono">Trạng thái Online thực tế:</div>
                          <div className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${item.onlineCheck.color}`}>
                            <span className="font-semibold">{item.onlineCheck.badgeText}</span>
                            <span className="text-xs font-mono">{item.onlineCheck.detailText}</span>
                          </div>
                        </div>
                      )}

                      {item.violationReason && (
                        <div className="pt-2 border-t border-slate-800/80 space-y-1">
                          <div className="text-[11px] text-amber-400 uppercase font-mono">Bằng chứng vi phạm:</div>
                          <div className="text-xs text-amber-200/90 bg-amber-500/10 p-3 rounded-xl border border-amber-500/30">
                            {item.violationReason}
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
                          <Code2 className="w-3.5 h-3.5 text-slate-400" />
                          <span>Dữ liệu JSON thuộc tính:</span>
                        </span>
                      </div>
                      <pre className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300/90 overflow-x-auto max-h-56 scrollbar-thin scrollbar-thumb-slate-800">
                        {JSON.stringify(item, null, 2)}
                      </pre>
                    </div>

                    <div className="pt-2 flex flex-col gap-2">
                      {activeTask === 'violators_banned' && violatorsBannedSubTab === 'banned' && isCurrentDev && (
                        <button
                          type="button"
                          onClick={() => {
                            onUnbanUser(item.uid, item.email);
                            onCloseDetailModal();
                          }}
                          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mở Khóa Tài Khoản Này (Unban)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={onCloseDetailModal}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-all"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL LIGHTBOX XEM ẢNH FULL-SIZE */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={onClosePreviewImage}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-700/80 rounded-2xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950/80 border-b border-slate-800">
              <span className="text-xs font-mono text-emerald-400 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Xem ảnh chi tiết (DataStore Image Preview)</span>
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={previewImage}
                  download="cloudsend-image.png"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                  title="Tải ảnh về máy"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={onClosePreviewImage}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                  title="Đóng xem ảnh"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 flex items-center justify-center bg-black/50 overflow-auto max-h-[80vh]">
              <img src={previewImage} alt="Ảnh phóng to" className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-lg" />
            </div>
          </div>
        </div>
      )}

      {/* Modal Kho 4 Avatar Kênh Lưu Trữ DataStorage */}
      <DataStorageAvatarsModal
        isOpen={showStorageAvatarsModal}
        onClose={onCloseStorageAvatarsModal}
      />

      {/* In-App Dev Toast Banner */}
      {devToast && (
        <div className="fixed bottom-4 right-4 z-[90] max-w-md animate-in fade-in slide-in-from-bottom-2">
          <div className={`px-4 py-3 rounded-2xl border shadow-2xl flex items-start gap-2.5 text-xs font-semibold backdrop-blur-md ${
            devToast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : devToast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
              : 'bg-slate-900/95 border-slate-700 text-slate-200'
          }`}>
            <span className="flex-1 leading-relaxed">{devToast.text}</span>
            <button type="button" onClick={onCloseDevToast} className="text-slate-400 hover:text-white shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* In-App Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${confirmDialog.danger ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'}`}>
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-white">{confirmDialog.title}</h4>
                <p className="text-xs text-slate-300 mt-1 whitespace-pre-line leading-relaxed">{confirmDialog.message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={isConfirmRunning}
                onClick={onCloseConfirmDialog}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isConfirmRunning}
                onClick={onRunConfirmDialog}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold shadow-md transition-all disabled:opacity-50 ${confirmDialog.danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'}`}
              >
                {isConfirmRunning ? 'Đang xử lý...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BAN / MỞ KHÓA THỦ CÔNG (CHỈ DÀNH CHO DEV) */}
      {isCurrentDev && showManualBanModal && (
        <div
          className="fixed inset-0 z-[85] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
          onClick={onCloseManualBanModal}
        >
          <div
            className="w-full max-w-2xl bg-slate-900 border border-rose-500/40 rounded-3xl overflow-hidden flex flex-col shadow-2xl max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  Ban / Mở Khóa Tài Khoản Thủ Công (DEV)
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Không cần AI
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseManualBanModal}
                className="p-1.5 rounded-lg bg-slate-850 hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Chọn / Tìm kiếm tài khoản */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-300">
                    1. Chọn tài khoản người dùng
                  </label>
                  {manualBanTargetUser && (
                    <button
                      type="button"
                      onClick={() => onSetManualBanTargetUser(null)}
                      className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                    >
                      Đổi người dùng khác
                    </button>
                  )}
                </div>

                {!manualBanTargetUser ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={manualBanSearch}
                        onChange={(e) => setManualBanSearch(e.target.value)}
                        placeholder="Tìm theo tên, @username, email, SĐT hoặc UID..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-rose-500/60"
                      />
                    </div>

                    <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin scrollbar-thumb-slate-800">
                      {evaluatedUsersWithViolations
                        .filter((u: any) => {
                          if (isDevUser(u.email) || (currentUserUid && u.uid === currentUserUid)) return false;
                          if (!manualBanSearch.trim()) return true;
                          const q = manualBanSearch.toLowerCase();
                          return (
                            (u.displayName || '').toLowerCase().includes(q) ||
                            (u.username || '').toLowerCase().includes(q) ||
                            (u.email || '').toLowerCase().includes(q) ||
                            (u.phone || '').toLowerCase().includes(q) ||
                            (u.uid || '').toLowerCase().includes(q)
                          );
                        })
                        .map((u: any) => {
                          const avatarSrc = u.customAvatarUrl || u.avatarUrl || u.photoURL;
                          const provider = resolveUserLoginProvider(u);
                          return (
                            <div
                              key={u.uid}
                              onClick={() => onSetManualBanTargetUser(u)}
                              className="p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800 hover:border-rose-500/40 cursor-pointer flex items-center justify-between gap-3 transition-all"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 relative overflow-hidden"
                                  style={{ backgroundColor: u.avatarColor || '#0284c7' }}
                                >
                                  <span>{(u.displayName || 'U').charAt(0).toUpperCase()}</span>
                                  {avatarSrc && (
                                    <img
                                      src={avatarSrc}
                                      alt={u.displayName}
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                      }}
                                      className="w-full h-full object-cover absolute inset-0"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs font-bold text-slate-100 truncate">{u.displayName}</span>
                                    <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                      {provider}
                                    </span>
                                    {u.isActiveSanction && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                        {u.sanction?.isBanned ? 'Đang bị Ban' : 'Khóa chat'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400 truncate">
                                    {u.email || u.phone || u.uid}
                                  </div>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ) : (
                  (() => {
                    const freshTarget =
                      evaluatedUsersWithViolations.find((u: any) => u.uid === (manualBanTargetUser.uid || manualBanTargetUser.id)) ||
                      manualBanTargetUser;
                    const targetSanction = freshTarget.sanction;
                    const { activeBan, activeChatLock } = checkSanctionActiveState(targetSanction);
                    const hasSanction = activeBan || activeChatLock;

                    return (
                      <div className="space-y-4">
                        <div className="p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                              <span>{freshTarget.displayName}</span>
                              {hasSanction ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold">
                                  {activeBan ? '⛔ Đang BANNED' : '🔇 Đang Khóa Chat'}
                                </span>
                              ) : (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                                  ✅ Đang hoạt động
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                              {freshTarget.email || freshTarget.phone || freshTarget.uid}
                            </div>
                            {hasSanction && targetSanction?.reason && (
                              <div className="text-[11px] text-rose-300 mt-1">
                                Lý do hiện tại: {targetSanction.reason}
                              </div>
                            )}
                          </div>

                          {hasSanction && (
                            <button
                              type="button"
                              onClick={() => {
                                onUnbanUser(freshTarget.uid || freshTarget.id, freshTarget.email);
                                onCloseManualBanModal();
                                onSetManualBanTargetUser(null);
                              }}
                              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              <span>Mở Khóa Tài Khoản Ngay</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-slate-300 block">
                            2. Chọn hình thức Ban / Khóa chat
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              { key: 'lock_15m' as SanctionTierKey, label: 'Khóa chat 15p' },
                              { key: 'lock_1h' as SanctionTierKey, label: 'Khóa chat 1h' },
                              { key: 'ban_1d' as SanctionTierKey, label: 'Ban 1 ngày' },
                              { key: 'ban_3d' as SanctionTierKey, label: 'Ban 3 ngày' },
                              { key: 'ban_7d' as SanctionTierKey, label: 'Ban 7 ngày' },
                              { key: 'ban_14d' as SanctionTierKey, label: 'Ban 14 ngày' },
                              { key: 'ban_6m' as SanctionTierKey, label: 'Ban 6 tháng' },
                              { key: 'level_perm' as SanctionTierKey, label: 'Cấm vĩnh viễn' },
                            ].map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => setManualBanTier(opt.key)}
                                className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                  manualBanTier === opt.key
                                    ? opt.key === 'level_perm'
                                      ? 'bg-red-600 text-white border-red-400 shadow-sm'
                                      : 'bg-rose-600/30 text-rose-200 border-rose-500 shadow-sm'
                                    : 'bg-slate-950/70 text-slate-300 border-slate-800 hover:border-slate-700'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-slate-300 block">
                            3. Lý do ban / nhắc nhở gửi đến người dùng (tùy chọn)
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              'Spam / Gây rối phòng chat',
                              'Ngôn từ thô tục / Xúc phạm người khác',
                              'Mạo danh / Lừa đảo',
                              'Phát tán nội dung không phù hợp',
                            ].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setManualBanReason(preset)}
                                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 border border-slate-700 cursor-pointer"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <textarea
                            rows={2}
                            value={manualBanReason}
                            onChange={(e) => setManualBanReason(e.target.value)}
                            placeholder="Nhập lý do cụ thể (nếu bỏ trống sẽ dùng thông điệp mặc định theo cấp độ)..."
                            className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-rose-500/60"
                          />
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCloseManualBanModal}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
              {manualBanTargetUser && (
                <button
                  type="button"
                  disabled={isApplyingManualBan}
                  onClick={() => onExecuteManualBan(manualBanTargetUser, manualBanTier, manualBanReason, true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{isApplyingManualBan ? 'Đang xử lý...' : 'Ban / Khóa Tài Khoản Ngay'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
