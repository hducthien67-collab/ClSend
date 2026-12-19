import React, { useState } from 'react';
import {
  ChevronLeft,
  Crown,
  Check,
  Copy,
  ShieldCheck,
  Ban,
  Trash2,
  Laptop,
  MessageSquare,
  KeyRound,
  Mail,
  BadgeCheck,
  Phone,
  Calendar,
  Clock,
  MapPin,
  HardDrive,
  Link2,
  Monitor,
  Smartphone,
  Tablet,
  Tv,
  Paperclip,
} from 'lucide-react';
import {
  ChatMessage,
  ChatRoom,
  CloudDriveFile,
  LoginSession,
  UserSanction,
} from '../types';
import { formatFileSize } from '../../utils/device';
import { isDevUser } from '../../utils/devModeration';
import { resolveApiUrl } from '../../utils/apiOrigin';
import { unwrapSecureBase64Message } from '../../utils/base64Security';
import {
  UserAccountMetaSummary,
  UserInspectorDevice,
  formatMessageTime,
} from './types';

interface UserInspectorPanelProps {
  selectedUser: any;
  userDetailsTab: 'info' | 'messages';
  onSetUserDetailsTab: (tab: 'info' | 'messages') => void;
  userDevicesList: UserInspectorDevice[];
  userMessages: ChatMessage[];
  userSessions: LoginSession[];
  userCloudFiles: CloudDriveFile[];
  userAccountMeta: UserAccountMetaSummary | null;
  rooms: ChatRoom[];
  sanctions: UserSanction[];
  isCurrentDev: boolean;
  onBack: () => void;
  onUnbanUser: (uid: string, email?: string) => void;
  onOpenManualBanModal: (user: any) => void;
  onDeleteUser: (uid: string, displayName: string, email?: string) => void;
}

export const UserInspectorPanel: React.FC<UserInspectorPanelProps> = ({
  selectedUser,
  userDetailsTab,
  onSetUserDetailsTab,
  userDevicesList,
  userMessages,
  userSessions,
  userCloudFiles,
  userAccountMeta,
  rooms,
  sanctions,
  isCurrentDev,
  onBack,
  onUnbanUser,
  onOpenManualBanModal,
  onDeleteUser,
}) => {
  const [copiedUid, setCopiedUid] = useState(false);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header người dùng */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-2.5 border-b border-slate-800/80 shrink-0 gap-2.5 bg-slate-900/40 p-2.5 rounded-2xl mb-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold border border-slate-700/80 transition-all active:scale-95 shrink-0 shadow-sm"
            title="Quay lại danh sách người dùng"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-sky-400" />
            <span>Danh Sách Người Dùng</span>
          </button>

          <div className="h-4 w-px bg-slate-800 shrink-0" />

          <div className="min-w-0 flex items-center gap-2.5 flex-1">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-sm relative border border-white/10 overflow-hidden"
              style={{ backgroundColor: selectedUser.avatarColor || '#0284c7' }}
            >
              <span>{selectedUser.displayName?.charAt(0).toUpperCase() || 'U'}</span>
              {(selectedUser.customAvatarUrl || selectedUser.avatarUrl || selectedUser.photoURL) && (
                <img
                  src={selectedUser.customAvatarUrl || selectedUser.avatarUrl || selectedUser.photoURL}
                  alt={selectedUser.displayName}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover absolute inset-0 z-10"
                />
              )}
              {selectedUser.onlineCheck?.isOnline && (
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 absolute -bottom-0.5 -right-0.5 z-20 animate-pulse" />
              )}
            </div>

            <div className="truncate min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-xs sm:text-sm text-slate-100 truncate">
                  {selectedUser.displayName}
                </span>
                {isDevUser(selectedUser.email) && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold flex items-center gap-1">
                    <Crown className="w-3 h-3 text-amber-400 fill-amber-400" />
                    <span>DEV Quản Trị</span>
                  </span>
                )}
                <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border shrink-0 ${selectedUser.onlineCheck?.color}`}>
                  {selectedUser.onlineCheck?.badgeText || 'Offline'}
                </span>
                {selectedUser.violationSeverity === 'light' && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    🟢 Vi phạm: Nhẹ
                  </span>
                )}
                {selectedUser.violationSeverity === 'medium' && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    🟡 Vi phạm: Bình Thường
                  </span>
                )}
                {selectedUser.violationSeverity === 'heavy' && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                    🟠 Vi phạm: Nặng
                  </span>
                )}
                {selectedUser.violationSeverity === 'critical' && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600/30 text-red-200 border border-red-500 animate-pulse">
                    🔴 Hết Cứu
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono mt-0.5 flex-wrap">
                <span className="text-slate-300">{selectedUser.email || 'Khách vãng lai'}</span>
                <span className="text-slate-600">•</span>
                <div className="flex items-center gap-1 bg-slate-950/60 px-2 py-0.5 rounded border border-slate-800">
                  <span className="text-slate-500 text-[10px]">UID:</span>
                  <span className="text-sky-300 text-[10px] font-mono truncate max-w-[140px] sm:max-w-[200px]">
                    {selectedUser.uid || selectedUser.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(selectedUser.uid || selectedUser.id);
                      setCopiedUid(true);
                      setTimeout(() => setCopiedUid(false), 2000);
                    }}
                    className="text-slate-400 hover:text-white ml-0.5"
                    title="Sao chép UUID người dùng"
                  >
                    {copiedUid ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Nút hành động nhanh */}
        <div className="flex items-center gap-1.5 shrink-0 self-end lg:self-center flex-wrap">
          {isCurrentDev && !isDevUser(selectedUser.email) && (
            <>
              {selectedUser.isActiveSanction && (
                <button
                  type="button"
                  onClick={() => onUnbanUser(selectedUser.uid || selectedUser.id, selectedUser.email)}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
                  title="Mở khóa / Gỡ cấm tài khoản này ngay lập tức"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Mở Khóa</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenManualBanModal(selectedUser)}
                className="px-2.5 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 text-amber-300 border border-amber-500/40 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
                title="Ban / Khóa tài khoản thủ công (DEV)"
              >
                <Ban className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Ban / Khóa</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteUser(selectedUser.uid || selectedUser.id, selectedUser.displayName, selectedUser.email)}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm active:scale-95"
                title="Xóa tài khoản này khỏi Firestore"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span className="hidden sm:inline">Xóa tài khoản</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Thanh 2 Tab Người Dùng: Thiết Bị & Hồ Sơ, Nhật Ký Tin Nhắn */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/70 border border-slate-800/80 mb-3 overflow-x-auto scrollbar-none shrink-0">
        <button
          type="button"
          onClick={() => onSetUserDetailsTab('info')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
            userDetailsTab === 'info'
              ? 'bg-slate-800 text-sky-400 border border-sky-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <Laptop className="w-3.5 h-3.5" />
          <span>Thiết Bị & Hồ Sơ</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700/60 text-slate-300 font-mono">
            {userDevicesList.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSetUserDetailsTab('messages')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
            userDetailsTab === 'messages'
              ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30 shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Nhật Ký Tin Nhắn</span>
          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700/60 text-slate-300 font-mono">
            {userMessages.length}
          </span>
        </button>
      </div>

      {/* TAB 1: THÔNG TIN VÀ THIẾT BỊ ĐĂNG NHẬP */}
      {userDetailsTab === 'info' && (() => {
        const uData = selectedUser;
        const effectiveUsername = uData.username || userAccountMeta?.username || uData.email?.split('@')[0] || uData.displayName || 'user';
        const effectiveDob = uData.dob || userAccountMeta?.dob;
        const effectiveGender = uData.gender || userAccountMeta?.gender;
        const effectivePhone = uData.phone || uData.linkedPhone || uData.phoneNumber || userAccountMeta?.phone || userAccountMeta?.linkedPhone;
        const effectiveEmail = uData.linkedEmail || uData.email || userAccountMeta?.linkedEmail;
        const isEmailVerified = Boolean(uData.isEmailVerified || userAccountMeta?.isEmailVerified);
        const isPhoneVerified = Boolean(uData.isPhoneVerified);
        const effectiveLinkedUids: string[] = Array.from(new Set([
          ...(Array.isArray(uData.linkedUids) ? uData.linkedUids : []),
          ...(Array.isArray(userAccountMeta?.linkedUids) ? userAccountMeta.linkedUids : []),
          ...(uData.googleUid ? [uData.googleUid] : []),
          ...(uData.facebookUid ? [uData.facebookUid] : []),
          ...(uData.githubUid ? [uData.githubUid] : []),
          ...(uData.discordUid ? [uData.discordUid] : []),
          ...(uData.twitchUid ? [uData.twitchUid] : []),
          ...(uData.gitlabUid ? [uData.gitlabUid] : []),
          ...(uData.figmaUid ? [uData.figmaUid] : []),
          ...(uData.bitbucketUid ? [uData.bitbucketUid] : []),
        ].filter(Boolean)));
        const providerLabelMap: Record<string, string> = {
          google: 'Google OAuth',
          facebook: 'Facebook OAuth',
          github: 'GitHub OAuth',
          discord: 'Discord OAuth',
          twitch: 'Twitch OAuth',
          gitlab: 'GitLab OAuth',
          figma: 'Figma OAuth',
          bitbucket: 'Bitbucket OAuth',
          email: 'Email & Mật khẩu',
          phone: 'Số điện thoại (OTP SMS)',
          account: 'Tài khoản ClSend',
          sync: 'Đồng bộ QR / PIN',
          guest: 'Chế độ Khách (Ẩn danh)',
        };
        const effectiveProvider = uData.authProvider
          ? (providerLabelMap[uData.authProvider] || uData.authProvider)
          : (uData.uid?.startsWith('guest_')
            ? 'Chế độ Khách (Ẩn danh)'
            : uData.googleUid
            ? 'Google OAuth'
            : uData.facebookUid
            ? 'Facebook OAuth'
            : uData.githubUid
            ? 'GitHub OAuth'
            : uData.discordUid
            ? 'Discord OAuth'
            : uData.twitchUid
            ? 'Twitch OAuth'
            : uData.gitlabUid
            ? 'GitLab OAuth'
            : uData.figmaUid
            ? 'Figma OAuth'
            : uData.bitbucketUid
            ? 'Bitbucket OAuth'
            : 'Tài khoản hệ thống');
        const latestSession = userSessions[0];
        const effectiveBrowser = uData.lastBrowser || latestSession?.browser;
        const effectiveLocation = uData.lastLocation || latestSession?.location;
        const currentRoomObj = uData.currentRoomId ? rooms.find(r => r.id === uData.currentRoomId) : null;
        const joinedRooms = rooms.filter(r =>
          r.ownerId === uData.uid ||
          r.createdBy === uData.uid ||
          (Array.isArray(r.members) && r.members.some(m => m.uid === uData.uid))
        );
        const userSanction = sanctions.find(s =>
          s.uid === uData.uid ||
          (effectiveEmail && s.email?.toLowerCase() === effectiveEmail.toLowerCase()) ||
          (effectivePhone && s.phone === effectivePhone)
        );
        const cloudTotalBytes = userCloudFiles.reduce((acc, f) => acc + (Number(f.size) || 0), 0);

        return (
          <div className="flex-1 overflow-y-auto space-y-4 p-2 sm:p-3 min-h-0 scrollbar-thin scrollbar-thumb-slate-800">
            {/* Nhóm 1: Thẻ tóm tắt thông tin hồ sơ & định danh đầy đủ */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium">Họ Tên / Tên Hiển Thị</div>
                <div className="text-sm font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                  <span>{uData.displayName || 'Người dùng'}</span>
                  {uData.customBadgeText && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                      {uData.customBadgeText}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium">Tên Tài Khoản (Username)</div>
                <div className="text-sm font-semibold text-slate-200 font-mono truncate">
                  {effectiveUsername}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-sky-400" />
                  <span>Phương Thức Đăng Nhập</span>
                </div>
                <div className="text-xs font-semibold text-sky-300">
                  {effectiveProvider}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <Mail className="w-3 h-3 text-emerald-400" />
                  <span>Gmail / Email Liên Kết</span>
                </div>
                <div className="text-xs sm:text-sm font-semibold text-slate-200 truncate font-mono flex items-center gap-1.5">
                  <span className="truncate">{effectiveEmail || <span className="text-slate-500 italic">Chưa liên kết</span>}</span>
                  {isEmailVerified && (
                    <span title="Email đã xác thực" className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-sans border border-emerald-500/30 shrink-0">
                      <BadgeCheck className="w-3 h-3" />
                      <span>Đã xác thực</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <Phone className="w-3 h-3 text-emerald-400" />
                  <span>Số Điện Thoại (SĐT)</span>
                </div>
                <div className="text-xs sm:text-sm font-mono text-slate-200 flex items-center gap-1.5 flex-wrap">
                  <span>{effectivePhone || <span className="text-slate-500 italic font-sans">Chưa cập nhật SĐT</span>}</span>
                  {effectivePhone && isPhoneVerified && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-sans border border-emerald-500/30">
                      <BadgeCheck className="w-3 h-3" />
                      <span>OTP Verified</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-amber-400" />
                  <span>Ngày Sinh & Giới Tính</span>
                </div>
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-2 flex-wrap">
                  <span>{effectiveDob || <span className="text-slate-500 italic">Chưa nhập ngày sinh</span>}</span>
                  <span className="text-slate-600">•</span>
                  <span className="text-slate-300">{effectiveGender || 'Chưa chọn'}</span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium">Ngày Tạo Tài Khoản</div>
                <div className="text-xs font-mono text-emerald-400 font-semibold">
                  {(uData.createdAt || userAccountMeta?.createdAt)
                    ? new Date(uData.createdAt || userAccountMeta?.createdAt!).toLocaleString('vi-VN')
                    : 'Phiên hiện tại'}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>Hoạt Động Gần Nhất & Điều Khoản</span>
                </div>
                <div className="text-xs text-slate-200 space-y-0.5">
                  <div className="font-mono text-slate-300">
                    {uData.lastSeen ? new Date(uData.lastSeen).toLocaleString('vi-VN') : 'Chưa ghi nhận'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Điều khoản: {uData.acceptedRules ? <span className="text-emerald-400 font-semibold">Đã chấp thuận</span> : <span className="text-slate-500">Chưa ghi nhận cờ</span>}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-cyan-400" />
                  <span>Trình Duyệt & Khu Vực Gần Nhất</span>
                </div>
                <div className="text-xs text-slate-200 space-y-0.5">
                  <div className="truncate font-medium">{effectiveBrowser || 'Chưa ghi nhận trình duyệt'}</div>
                  <div className="text-[11px] text-slate-400 truncate">{effectiveLocation || 'Không rõ khu vực'}</div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium">Tổng Tin Nhắn & Phòng Tham Gia</div>
                <div className="text-xs font-bold text-emerald-400 font-mono">
                  {userMessages.length} tin nhắn • {joinedRooms.length} phòng
                </div>
                {currentRoomObj && (
                  <div className="text-[10px] text-sky-300 truncate">
                    Đang ở phòng: #{currentRoomObj.name} ({currentRoomObj.code})
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <HardDrive className="w-3 h-3 text-purple-400" />
                  <span>Kho Cloud Drive Cá Nhân</span>
                </div>
                <div className="text-xs font-bold text-purple-300 font-mono">
                  {userCloudFiles.length} tệp • {formatFileSize(cloudTotalBytes)}
                </div>
                {userCloudFiles.length > 0 && (
                  <div className="text-[10px] text-slate-400 truncate">
                    Gần nhất: {userCloudFiles[0].name}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-1.5">
                <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-rose-400" />
                  <span>Hồ Sơ Kỷ Luật & Liên Kết UID</span>
                </div>
                <div className="text-xs text-slate-200 space-y-0.5">
                  {userSanction?.isBanned ? (
                    <div className="text-rose-400 font-bold">⛔ Đang BANNED ({userSanction.lastSanctionType})</div>
                  ) : userSanction?.isChatLocked ? (
                    <div className="text-amber-400 font-bold">🔇 Đang khóa chat ({userSanction.violationCount} lần)</div>
                  ) : userSanction?.violationCount ? (
                    <div className="text-amber-300">⚠️ {userSanction.violationCount} lần cảnh cáo trước đó</div>
                  ) : (
                    <div className="text-emerald-400 font-semibold">✅ Sạch — Chưa có tiền án</div>
                  )}
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Link2 className="w-3 h-3" />
                    <span>UID liên kết: {effectiveLinkedUids.length}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bio cá nhân & danh sách tệp Cloud gần nhất (nếu có) */}
            {(uData.customBio || effectiveLinkedUids.length > 0 || userCloudFiles.length > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {(uData.customBio || effectiveLinkedUids.length > 0) && (
                  <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
                    {uData.customBio && (
                      <div>
                        <div className="text-[11px] text-slate-400 font-medium mb-1">Giới thiệu (Bio cá nhân)</div>
                        <div className="text-xs text-slate-200 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800/80 whitespace-pre-wrap">
                          {uData.customBio}
                        </div>
                      </div>
                    )}
                    {effectiveLinkedUids.length > 0 && (
                      <div>
                        <div className="text-[11px] text-slate-400 font-medium mb-1">Các UID đồng bộ liên kết ({effectiveLinkedUids.length})</div>
                        <div className="flex flex-wrap gap-1.5">
                          {effectiveLinkedUids.map((lUid) => (
                            <span key={lUid} className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-sky-300">
                              {lUid}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {userCloudFiles.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-[11px] text-purple-300 font-bold flex items-center gap-1.5">
                        <HardDrive className="w-3.5 h-3.5" />
                        <span>Tệp Cloud Drive gần đây ({userCloudFiles.length})</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">{formatFileSize(cloudTotalBytes)}</span>
                    </div>
                    <div className="space-y-1.5 max-h-32 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
                      {userCloudFiles.slice(0, 6).map((cf) => (
                        <div key={cf.id} className="flex items-center justify-between gap-2 text-[11px] bg-slate-950/70 px-2.5 py-1.5 rounded-lg border border-slate-800/80">
                          <span className="text-slate-200 truncate">{cf.name}</span>
                          <span className="text-slate-400 font-mono shrink-0">{formatFileSize(cf.size || 0)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Bảng danh sách phiên đăng nhập hoạt động (sessions) */}
            {userSessions.length > 0 && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <Monitor className="w-4 h-4" />
                    <h4 className="text-xs sm:text-sm font-bold">Phiên Đăng Nhập Đang Lưu ({userSessions.length})</h4>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">sessions collection</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {userSessions.map((sess) => (
                    <div key={sess.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-200 truncate">{sess.deviceName}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 font-mono">{sess.deviceType}</span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">{sess.browser || 'Trình duyệt'} • {sess.location || 'Không rõ vị trí'}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        Đăng nhập: {sess.loginAt ? new Date(sess.loginAt).toLocaleString('vi-VN') : '-'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bảng danh sách thiết bị đã đăng nhập của người dùng */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sky-400">
                  <Laptop className="w-4 h-4" />
                  <h4 className="text-xs sm:text-sm font-bold">Danh Sách Thiết Bị Đã Đăng Nhập ({userDevicesList.length})</h4>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">Real-time Device Sync</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {userDevicesList.map((dev) => (
                  <div
                    key={dev.id}
                    className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between gap-3 hover:border-sky-500/40 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                        {dev.type === 'mobile' ? <Smartphone className="w-4 h-4" /> : dev.type === 'tablet' ? <Tablet className="w-4 h-4" /> : dev.type === 'tv' ? <Tv className="w-4 h-4" /> : <Laptop className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-200 truncate flex items-center gap-1.5">
                          <span>{dev.name}</span>
                          {dev.isCurrent && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 font-mono">
                              Đang dùng
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono truncate mt-0.5">
                          Hoạt động: {dev.lastSeen ? formatMessageTime(dev.lastSeen) : 'Vừa xong'} {dev.ip ? `• IP: ${dev.ip}` : ''}
                        </div>
                      </div>
                    </div>

                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border shrink-0 ${
                      dev.status === 'online'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}>
                      {dev.status === 'online' ? '🟢 Online' : '⚪ Offline'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 2: NHẬT KÝ TOÀN BỘ TIN NHẮN CỦA NGƯỜI DÙNG */}
      {userDetailsTab === 'messages' && (
        <div className="flex-1 overflow-y-auto space-y-2.5 p-2 sm:p-3 min-h-0 scrollbar-thin scrollbar-thumb-slate-800">
          {userMessages.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs border border-dashed border-slate-800 rounded-2xl">
              Người dùng này chưa gửi tin nhắn nào trên toàn bộ hệ thống.
            </div>
          ) : (
            userMessages.map((msg) => {
              const isMsgWarned = msg.hasWarning || (msg as any).isWarned;
              const isMsgDeleted = msg.deletedBySender || msg.isDeletedBySender || (msg as any).isDeleted;

              return (
                <div
                  key={msg.id}
                  className={`p-3 rounded-2xl border transition-all ${
                    isMsgWarned
                      ? 'bg-rose-950/20 border-rose-500/40 text-rose-200'
                      : isMsgDeleted
                      ? 'bg-amber-950/15 border-amber-500/30 text-amber-200'
                      : 'bg-slate-900/70 border-slate-800 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono mb-1.5 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-400 font-bold">Phòng: #{msg.roomId}</span>
                      <span>•</span>
                      <span>{formatMessageTime(msg.createdAt, msg.timestamp)}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isMsgDeleted && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          Client đã xóa
                        </span>
                      )}
                      {isMsgWarned && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          Đã cảnh cáo
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-xs sm:text-sm text-slate-100 whitespace-pre-wrap leading-relaxed select-text">
                    {unwrapSecureBase64Message(msg.text || msg.rawText || '') || (msg.fileUrl ? '📁 Đính kèm tập tin/hình ảnh' : 'Tin nhắn trống')}
                  </div>

                  {msg.fileUrl && (
                    <div className="mt-2">
                      {msg.fileType?.startsWith('image/') || msg.fileName?.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                        <img src={resolveApiUrl(msg.fileUrl)} alt={msg.fileName || 'Ảnh đính kèm'} className="max-h-40 rounded-xl border border-slate-800 object-cover" />
                      ) : (
                        <a href={resolveApiUrl(msg.fileUrl)} target="_blank" rel="noreferrer" className="text-xs text-sky-400 hover:underline flex items-center gap-1">
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>{msg.fileName || 'Xem tệp đính kèm'}</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
