import React from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Mail,
  Monitor,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { LoginSession } from '../types';
import {
  DesktopNotificationPermissionState,
  requestNotificationPermission,
  sendDesktopMessageNotification,
  setDesktopNotificationsEnabled,
} from '../../utils/desktopNotification';

interface SecuritySettingsTabProps {
  desktopNotifPermission: DesktopNotificationPermissionState;
  setDesktopNotifPermission: (p: DesktopNotificationPermissionState) => void;
  desktopNotifEnabled: boolean;
  setDesktopNotifEnabled: (v: boolean) => void;
  currentLinkedPhone: string;
  phoneInput: string;
  setPhoneInput: (v: string) => void;
  isLinkingPhone: boolean;
  phoneLinkError: string | null;
  phoneLinkSuccess: string | null;
  onLinkPhoneSubmit: (e: React.FormEvent) => void;
  isLinkedEmail: boolean;
  isEmailFullyVerified: boolean;
  isEditingLinkedEmail: boolean;
  setIsEditingLinkedEmail: (v: boolean) => void;
  linkEmailInput: string;
  setLinkEmailInput: (v: string) => void;
  linkEmailError: string | null;
  linkEmailSuccess: string | null;
  // Email OTP state & handlers
  otpCodeInput: string;
  setOtpCodeInput: (v: string) => void;
  isOtpSent: boolean;
  isSendingOtp: boolean;
  isVerifyingOtp: boolean;
  otpTimeLeftSeconds: number;
  isOtpExpired: boolean;
  otpServerNote: string | null;
  otpBackupCode: string | null;
  formatOtpCountdown: (sec: number) => string;
  onSendEmailOtp: () => void;
  onVerifyEmailOtp: (e: React.FormEvent) => void;
  onCancelEmailOtp: () => void;
  // Password & sessions
  isGoogleUser: boolean;
  canChangePassword?: boolean;
  currentPassword: string;
  setCurrentPassword: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  confirmNewPassword: string;
  setConfirmNewPassword: (v: string) => void;
  isUpdatingPassword: boolean;
  passwordError: string | null;
  passwordSuccess: string | null;
  onChangePasswordSubmit: (e: React.FormEvent) => void;
  sessions: LoginSession[];
  onRefreshSessions: () => void;
  onLogoutSession: (sessionId: string) => void;
  onDirectLogout: () => void;
  onOpenSwitchAccount?: () => void;
  onOpenQuickLogin?: () => void;
  formatSessionTime: (isoString?: string) => string;
  t: (key: string) => string;
  pick: (vi: string, en: string, zh: string) => string;
}

export const SecuritySettingsTab: React.FC<SecuritySettingsTabProps> = ({
  desktopNotifPermission,
  setDesktopNotifPermission,
  desktopNotifEnabled,
  setDesktopNotifEnabled,
  currentLinkedPhone,
  phoneInput,
  setPhoneInput,
  isLinkingPhone,
  phoneLinkError,
  phoneLinkSuccess,
  onLinkPhoneSubmit,
  isLinkedEmail,
  isEmailFullyVerified,
  isEditingLinkedEmail,
  setIsEditingLinkedEmail,
  linkEmailInput,
  setLinkEmailInput,
  linkEmailError,
  linkEmailSuccess,
  otpCodeInput,
  setOtpCodeInput,
  isOtpSent,
  isSendingOtp,
  isVerifyingOtp,
  otpTimeLeftSeconds,
  isOtpExpired,
  otpServerNote,
  otpBackupCode,
  formatOtpCountdown,
  onSendEmailOtp,
  onVerifyEmailOtp,
  onCancelEmailOtp,
  isGoogleUser,
  canChangePassword,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmNewPassword,
  setConfirmNewPassword,
  isUpdatingPassword,
  passwordError,
  passwordSuccess,
  onChangePasswordSubmit,
  sessions,
  onRefreshSessions,
  onLogoutSession,
  onDirectLogout,
  onOpenSwitchAccount,
  onOpenQuickLogin,
  formatSessionTime,
  t,
  pick,
}) => {
  const renderDeviceIconByType = (type: string, sizeClass = 'w-4 h-4') => {
    switch (type) {
      case 'mobile':
        return <Smartphone className={`${sizeClass} text-emerald-400`} />;
      case 'tablet':
        return <Tablet className={`${sizeClass} text-emerald-400`} />;
      case 'desktop':
        return <Monitor className={`${sizeClass} text-emerald-400`} />;
      case 'tv':
        return <Tv className={`${sizeClass} text-amber-400`} />;
      case 'laptop':
      default:
        return <Laptop className={`${sizeClass} text-emerald-400`} />;
    }
  };

  const showChangePassword = canChangePassword ?? !isGoogleUser;

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div>
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-400" />
          <span>{pick('Cài đặt Thông báo & Bảo mật tài khoản', 'Notifications & Account Security', '通知与账号安全设置')}</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          {pick(
            'Quản lý thông báo góc màn hình, SĐT, xác thực Email bằng mã OTP và phiên đăng nhập.',
            'Manage corner notifications, phone number, Email OTP verification and login sessions.',
            '管理桌面通知、手机号、邮箱 OTP 验证与登录会话。'
          )}
        </p>
      </div>

      {/* Thông báo nổi góc màn hình khi xem tab khác */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Thông báo nổi góc màn hình (khi xem tab khác)', 'Screen Corner Notifications (background tabs)', '桌面右下角弹窗通知（后台标签页）')}</span>
              </h3>
              {desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron' ? (
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                  {desktopNotifEnabled ? pick('Đã bật & Sẵn sàng', 'Enabled & Ready', '已开启就绪') : pick('Đang tạm tắt', 'Paused', '已暂停')}
                </span>
              ) : desktopNotifPermission === 'denied' ? (
                <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                  {pick('Trình duyệt đang chặn', 'Blocked by browser', '已被浏览器拦截')}
                </span>
              ) : desktopNotifPermission === 'unsupported' ? (
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 font-medium">
                  {pick('Không hỗ trợ', 'Unsupported', '不支持')}
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                  {pick('Chưa cấp quyền', 'Permission needed', '需要授权')}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {desktopNotifPermission === 'denied'
                ? pick(
                    'Bạn đã chặn thông báo trong trình duyệt. Hãy bấm biểu tượng ổ khóa / cài đặt cạnh thanh địa chỉ web để chuyển mục Thông báo sang Cho phép.',
                    'Notifications are blocked in browser settings. Click the lock/tune icon beside the address bar and set Notifications to Allow.',
                    '您已在浏览器中屏蔽通知。请点击地址栏左侧的锁/设置图标，将“通知”设为“允许”。'
                  )
                : pick(
                    'Hiển thị khung thông báo của Windows / macOS ở góc dưới màn hình khi có tin nhắn mới lúc bạn đang mở tab khác (giữ tab ClSend mở nền hoặc cài ứng dụng).',
                    'Shows native Windows / macOS corner alerts for new messages while you browse other tabs (keep ClSend open in background or install the app).',
                    '当您在其他标签页浏览时，通过系统右下角弹出新消息提醒（请保持 ClSend 后台开启或安装桌面应用）。'
                  )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && desktopNotifEnabled && (
              <button
                type="button"
                onClick={() => {
                  sendDesktopMessageNotification({
                    senderName: 'ClSend',
                    text: pick(
                      'Thông báo góc màn hình hoạt động bình thường! Tin nhắn mới sẽ hiện tại đây.',
                      'Corner notification works! Incoming messages will pop up right here.',
                      '桌面角标通知运行正常！新消息将会在这里弹出。'
                    ),
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {pick('Thử thông báo', 'Test alert', '测试通知')}
              </button>
            )}

            {desktopNotifPermission === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  const perm = await requestNotificationPermission();
                  setDesktopNotifPermission(perm);
                  if (perm === 'granted') {
                    setDesktopNotificationsEnabled(true);
                    setDesktopNotifEnabled(true);
                    sendDesktopMessageNotification({
                      senderName: 'ClSend',
                      text: pick(
                        'Đã bật thông báo nổi ở góc màn hình khi xem tab khác.',
                        'Screen corner notifications are now enabled.',
                        '桌面右下角通知已开启。'
                      ),
                    });
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {pick('Cấp quyền ngay', 'Allow notifications', '立即授权')}
              </button>
            )}

            {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && (
              <button
                type="button"
                role="switch"
                aria-checked={desktopNotifEnabled}
                onClick={() => {
                  const next = !desktopNotifEnabled;
                  setDesktopNotificationsEnabled(next);
                  setDesktopNotifEnabled(next);
                }}
                className="w-11 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer shrink-0 bg-slate-800 border border-slate-700"
                style={{ backgroundColor: desktopNotifEnabled ? '#10b981' : undefined }}
              >
                <span
                  className={`w-[18px] h-[18px] rounded-full bg-white shadow transition-transform ${
                    desktopNotifEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 1. Số điện thoại liên kết (Full-width kéo dài hết khung) */}
      <form onSubmit={onLinkPhoneSubmit} className="w-full bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-emerald-400" />
            <span>{pick('Số điện thoại liên kết', 'Linked Phone Number', '绑定手机号')}</span>
          </h3>
          {currentLinkedPhone ? (
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
              {pick('Đã lưu', 'Saved', '已绑定')}
            </span>
          ) : (
            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
              {pick('Chưa liên kết', 'Not linked', '未绑定')}
            </span>
          )}
        </div>
        {phoneLinkError && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px]">
            {phoneLinkError}
          </div>
        )}
        {phoneLinkSuccess && (
          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px]">
            {phoneLinkSuccess}
          </div>
        )}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="09xx xxx xxx / +84..."
            className="flex-1 min-w-0 w-full px-3.5 py-2 bg-slate-900 border border-slate-700 focus:border-emerald-500 outline-none rounded-lg text-xs text-white font-mono"
          />
          <button
            type="submit"
            disabled={isLinkingPhone}
            className="px-4 py-2 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/35 text-emerald-300 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isLinkingPhone ? '...' : pick('Lưu SĐT', 'Save Phone', '保存手机号')}
          </button>
        </div>
      </form>

      {/* 2. Email / Gmail liên kết & Xác thực OTP 6 số (Bắt buộc qua OTP, mở bảng nhỏ nhập mã) */}
      <div className="w-full bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-sky-400" />
            <span>{pick('Email / Gmail liên kết (Xác thực OTP)', 'Linked Email / Gmail (OTP Required)', '绑定邮箱 / Gmail（需 OTP 验证）')}</span>
          </h3>
          {isEmailFullyVerified ? (
            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
              <ShieldCheck className="w-3 h-3" />
              {t('settings.email_verified_badge')}
            </span>
          ) : isLinkedEmail ? (
            <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono">
              {t('settings.email_linked_badge')}
            </span>
          ) : (
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
              {t('settings.email_unverified_badge')}
            </span>
          )}
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          {t('settings.gmail_link_desc')}
        </p>

        {linkEmailError && !isOtpSent && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-300 text-[11px]">
            {linkEmailError}
          </div>
        )}
        {linkEmailSuccess && (
          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px]">
            {linkEmailSuccess}
          </div>
        )}

        {isEmailFullyVerified && !isEditingLinkedEmail ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg bg-slate-900/90 border border-emerald-500/25">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400">{t('settings.secure_email_label')}</div>
              <div className="text-xs font-mono font-bold text-emerald-300 truncate mt-0.5">{linkEmailInput}</div>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingLinkedEmail(true)}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold shrink-0 cursor-pointer"
            >
              {t('settings.change_email')}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSendEmailOtp();
            }}
            className="space-y-2.5"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                value={linkEmailInput}
                onChange={(e) => setLinkEmailInput(e.target.value)}
                placeholder={t('settings.input_gmail_placeholder')}
                className="flex-1 min-w-0 w-full px-3.5 py-2 bg-slate-900 border border-slate-700 focus:border-emerald-500 outline-none rounded-lg text-xs text-white font-mono"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {isSendingOtp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  <span>{isSendingOtp ? t('settings.sending_otp') : pick('Liên kết', 'Link', '绑定')}</span>
                </button>
                {isEditingLinkedEmail && (
                  <button
                    type="button"
                    onClick={() => setIsEditingLinkedEmail(false)}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    {t('settings.cancel_btn')}
                  </button>
                )}
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Bảng nhỏ xác thực mã OTP 6 chữ số */}
      {isOtpSent && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 md:backdrop-blur-sm animate-in fade-in duration-150"
          onClick={onCancelEmailOtp}
        >
          <form
            onSubmit={onVerifyEmailOtp}
            onClick={(e) => e.stopPropagation()}
            className="clsend-modal-enter w-full max-w-sm bg-slate-900 border border-slate-700/90 rounded-2xl shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white leading-tight">
                    {pick('Nhập mã xác thực OTP', 'Enter OTP Code', '输入 OTP 验证码')}
                  </h4>
                  <p className="text-[11px] text-slate-400 font-mono truncate max-w-[210px]">
                    {linkEmailInput.trim().toLowerCase()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancelEmailOtp}
                aria-label={t('settings.cancel_btn')}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11px] text-slate-300 leading-relaxed bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
              {otpServerNote ||
                t('settings.otp_sent_note').replace('{email}', linkEmailInput.trim().toLowerCase())}
            </div>

            {otpBackupCode && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-amber-200">
                  {pick('Mã OTP dự phòng:', 'Backup OTP:', '备用 OTP：')}
                </span>
                <span className="font-mono font-black text-sm tracking-widest text-emerald-300 bg-slate-950 px-2.5 py-0.5 rounded border border-emerald-500/30">
                  {otpBackupCode}
                </span>
              </div>
            )}

            {linkEmailError && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]">
                {linkEmailError}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-medium">{t('settings.enter_otp_label')}</span>
                <span className={`inline-flex items-center gap-1 font-mono font-bold ${isOtpExpired ? 'text-rose-400' : 'text-amber-300'}`}>
                  <Clock className="w-3 h-3" />
                  {isOtpExpired ? pick('Đã hết hạn', 'Expired', '已过期') : formatOtpCountdown(otpTimeLeftSeconds)}
                </span>
              </div>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                value={otpCodeInput}
                onChange={(e) => setOtpCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full py-2.5 px-3 bg-slate-950 border border-slate-700 focus:border-emerald-500 outline-none rounded-xl text-center text-lg text-white font-mono tracking-[0.38em] font-bold"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={isVerifyingOtp || isOtpExpired || otpCodeInput.trim().length !== 6}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {isVerifyingOtp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isVerifyingOtp ? t('settings.verifying_btn') : t('settings.verify_and_link_btn')}</span>
              </button>
              <button
                type="button"
                onClick={onSendEmailOtp}
                disabled={isSendingOtp}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isSendingOtp ? '...' : isOtpExpired ? t('settings.resend_new_otp_btn') : t('settings.resend_otp_btn')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Đổi mật khẩu */}
      {showChangePassword && (
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-white">{pick('Đổi Mật Khẩu', 'Change Password', '修改密码')}</h3>
          {passwordError && <div className="p-2 rounded bg-rose-500/10 text-rose-300 text-xs">{passwordError}</div>}
          {passwordSuccess && <div className="p-2 rounded bg-emerald-500/10 text-emerald-300 text-xs">{passwordSuccess}</div>}

          <form onSubmit={onChangePasswordSubmit} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={pick('Mật khẩu cũ', 'Current password', '当前密码')}
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={pick('Mật khẩu mới', 'New password', '新密码')}
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
              />
              <input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder={pick('Nhập lại mới', 'Confirm new', '确认新密码')}
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold"
              >
                {pick('Đổi mật khẩu', 'Update password', '更新密码')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Phiên đăng nhập */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white">
            {pick('Thiết bị đang đăng nhập ({n})', 'Signed-in Devices ({n})', '已登录设备 ({n})').replace('{n}', String(sessions.length))}
          </h3>
          <button type="button" onClick={onRefreshSessions} className="p-1 rounded bg-slate-900 text-slate-400 hover:text-white">
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
        <div className="space-y-1.5">
          {sessions.map((sess) => (
            <div key={sess.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {renderDeviceIconByType(sess.deviceType || 'laptop', 'w-4 h-4')}
                <div>
                  <div className="text-xs font-bold text-white">{sess.deviceName}</div>
                  <div className="text-[10px] text-slate-400">
                    {sess.location || pick('Việt Nam', 'Unknown Location', '未知位置')} • {formatSessionTime(sess.loginAt)}
                  </div>
                </div>
              </div>
              {sess.isCurrent ? (
                <span className="text-[10px] text-emerald-400 font-bold">{pick('Máy này', 'This device', '本机')}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onLogoutSession(sess.id)}
                  className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 text-[10px]"
                >
                  {t('nav.logout')}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Đổi tài khoản & Đăng nhập nhanh QR/OTP */}
      {(onOpenSwitchAccount || onOpenQuickLogin) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {onOpenSwitchAccount && (
            <div className="bg-slate-950/60 border border-amber-500/20 rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">{pick('Đổi tài khoản', 'Switch Account', '切换账号')}</div>
                <div className="text-[10px] text-slate-400 truncate">
                  {pick('Chuyển nhanh hoặc thêm tài khoản mới', 'Switch quickly or add another', '快速切换或添加账号')}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSwitchAccount}
                className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>{pick('Đổi', 'Switch', '切换')}</span>
              </button>
            </div>
          )}

          {onOpenQuickLogin && (
            <div className="bg-slate-950/60 border border-sky-500/20 rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">{pick('Đăng nhập nhanh', 'Quick Sign-In', '快速登录')}</div>
                <div className="text-[10px] text-slate-400 truncate">
                  {pick('Nhập mã hoặc quét QR để đăng nhập thiết bị mới', 'Enter code or scan QR for a new device', '输入代码或扫码以登录新设备')}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenQuickLogin}
                className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{pick('Nhập mã', 'Enter code', '输入代码')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Đăng xuất */}
      <div className="bg-slate-950/60 border border-rose-500/20 rounded-xl p-4 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-white">{pick('Đăng xuất tài khoản', 'Log Out Account', '退出账号登录')}</div>
          <div className="text-[10px] text-slate-400">
            {pick('Kết thúc phiên làm việc hiện tại trên thiết bị này', 'End the current session on this device', '结束此设备上的当前登录会话')}
          </div>
        </div>
        <button
          type="button"
          onClick={onDirectLogout}
          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t('nav.logout')}</span>
        </button>
      </div>
    </div>
  );
};
