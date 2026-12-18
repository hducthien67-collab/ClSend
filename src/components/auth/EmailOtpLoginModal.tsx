import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Mail,
  Send,
  KeyRound,
  ArrowRight,
  AlertCircle,
  Loader2,
  RefreshCw,
  Clock,
  CheckCircle2,
  Edit3,
  User,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, pickLang } from '../../context/LanguageContext';

interface EmailOtpLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  requiredUsername?: string;
}

type EmailLoginMode = 'supabase' | 'account';

export const EmailOtpLoginModal: React.FC<EmailOtpLoginModalProps> = ({
  isOpen,
  onClose,
  requiredUsername = '',
}) => {
  const {
    currentUser,
    sendSupabaseEmailMagicOrOtp,
    verifySupabaseEmailOtpCode,
    sendEmailLoginOtp,
    verifyEmailLoginOtp,
  } = useAuth();
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh?: T) => pickLang(currentLang, vi, en, zh);

  const cleanInitialProp = requiredUsername.trim();
  const propLooksLikeEmail = cleanInitialProp.includes('@');

  const [mode, setMode] = useState<EmailLoginMode>(() =>
    cleanInitialProp && !propLooksLikeEmail ? 'account' : 'supabase'
  );
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [emailInput, setEmailInput] = useState(() => (propLooksLikeEmail ? cleanInitialProp : ''));
  const [accountUsernameInput, setAccountUsernameInput] = useState(() =>
    !propLooksLikeEmail ? cleanInitialProp : ''
  );
  const [otpInput, setOtpInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  useEffect(() => {
    if (isOpen) {
      const clean = requiredUsername.trim();
      const isMail = clean.includes('@');
      setMode(clean && !isMail ? 'account' : 'supabase');
      setEmailInput(isMail ? clean : '');
      setAccountUsernameInput(!isMail ? clean : '');
      setStep('email');
      setOtpInput('');
      setErrorMsg(null);
      setInfoMsg(null);
      setIsSubmitting(false);
      setExpiresAt(0);
      setSecondsLeft(0);
      setResendCooldown(0);
    }
  }, [isOpen, requiredUsername]);

  // If the user clicks the Magic Link in another tab, Supabase syncs session automatically — close modal!
  useEffect(() => {
    if (isOpen && currentUser?.uid) {
      onClose();
    }
  }, [isOpen, currentUser?.uid, onClose]);

  useEffect(() => {
    if (!isOpen || step !== 'code' || !expiresAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, step, expiresAt]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  if (!isOpen || typeof document === 'undefined') return null;

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleSwitchMode = (target: EmailLoginMode) => {
    if (target === mode) return;
    setMode(target);
    setStep('email');
    setOtpInput('');
    setErrorMsg(null);
    setInfoMsg(null);
    setExpiresAt(0);
  };

  const handleSendEmail = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail) {
      setErrorMsg(
        pick('Vui lòng nhập địa chỉ email của bạn.', 'Please enter your email address.', '请输入您的邮箱地址。')
      );
      return;
    }

    if (mode === 'account' && !accountUsernameInput.trim()) {
      setErrorMsg(
        pick(
          'Vui lòng nhập tên tài khoản ClSend đã liên kết email.',
          'Please enter your ClSend username linked to this email.',
          '请输入绑定该邮箱的 ClSend 用户名。'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'supabase') {
        const res = await sendSupabaseEmailMagicOrOtp(trimmedEmail);
        setEmailInput(res.recipientEmail);
        setExpiresAt(Date.now() + 60 * 60 * 1000);
        setOtpInput('');
        setStep('code');
        setResendCooldown(30);
        setInfoMsg(
          pick(
            `Đã gửi Magic Link & Mã OTP đến ${res.recipientEmail}. Bạn có thể bấm thẳng vào link trong email HOẶC nhập mã OTP bên dưới để đăng nhập ngay.`,
            `Magic Link & OTP sent to ${res.recipientEmail}. Click the link in your email OR enter the OTP code below to sign in.`,
            `Magic Link 和验证码已发送至 ${res.recipientEmail}。您可以点击邮件中的链接或在下方输入验证码登录。`
          )
        );
      } else {
        const res = await sendEmailLoginOtp(trimmedEmail, accountUsernameInput.trim());
        setEmailInput(res.recipientEmail);
        setExpiresAt(res.expiresTimestamp);
        setOtpInput('');
        setStep('code');
        setResendCooldown(30);
        setInfoMsg(
          pick(
            `Đã gửi mã xác nhận đến ${res.recipientEmail}. Vui lòng kiểm tra hộp thư (kể cả mục Spam).`,
            `Verification code sent to ${res.recipientEmail}. Please check your inbox.`,
            `验证码已发送至 ${res.recipientEmail}，请查收收件箱。`
          )
        );
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick(
            'Không thể gửi email đăng nhập. Vui lòng kiểm tra lại địa chỉ email.',
            'Could not send login email. Please check your email address.',
            '无法发送登录邮件，请检查邮箱地址。'
          )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const rawCode = otpInput.trim();
    const cleanCode = mode === 'supabase' ? rawCode.replace(/\s+/g, '') : rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanCode || cleanCode.length < 4) {
      setErrorMsg(
        pick(
          'Vui lòng nhập đầy đủ mã OTP được gửi tới email.',
          'Please enter the full OTP code sent to your email.',
          '请输入发送至您邮箱的完整验证码。'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'supabase') {
        await verifySupabaseEmailOtpCode(emailInput.trim(), cleanCode);
      } else {
        await verifyEmailLoginOtp(emailInput.trim(), cleanCode, accountUsernameInput.trim());
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick('Mã xác nhận không đúng hoặc đã hết hạn.', 'Incorrect or expired code.', '验证码不正确或已过期。')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeEmail = () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setOtpInput('');
    setStep('email');
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 right-0 w-44 h-44 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-emerald-400 text-slate-950 flex items-center justify-center shadow-md shadow-sky-500/20">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base leading-tight">
                {pick('Đăng nhập bằng Email', 'Sign in with Email', '使用邮箱登录')}
              </h3>
              <p className="text-[11px] text-slate-400">
                {mode === 'supabase'
                  ? pick('Magic Link & Mã OTP qua hộp thư', 'Magic Link & Email OTP', 'Magic Link 与邮箱验证码')
                  : pick('Khôi phục nhanh bằng Email liên kết tài khoản', 'Linked email OTP recovery', '通过绑定邮箱验证码登录')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-4 space-y-3.5 relative z-10">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => handleSwitchMode('supabase')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'supabase'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{pick('Magic Link / OTP', 'Magic Link / OTP', '免密链接 / OTP')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('account')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'account'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{pick('Tài khoản liên kết', 'Linked Username', '已绑定账号')}</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {infoMsg && !errorMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-emerald-300 text-xs flex items-start gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span className="leading-relaxed">{infoMsg}</span>
            </div>
          )}

          {/* STEP 1: EMAIL INPUT + GỬI */}
          {step === 'email' && (
            <form onSubmit={handleSendEmail} className="space-y-3.5">
              {mode === 'account' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    {pick('Tên tài khoản ClSend', 'ClSend Username', 'ClSend 用户名')}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={accountUsernameInput}
                      onChange={(e) => {
                        setAccountUsernameInput(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder={pick('Nhập tên tài khoản ClSend', 'Enter ClSend username', '输入 ClSend 用户名')}
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  {mode === 'supabase'
                    ? pick('Địa chỉ Email của bạn', 'Your Email Address', '您的邮箱地址')
                    : pick('Email đã liên kết tài khoản', 'Linked Email Address', '已绑定的邮箱地址')}
                </label>
                <div className="relative">
                  <Mail
                    className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                      errorMsg ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  />
                  <input
                    type="email"
                    autoFocus
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="example@gmail.com"
                    className={`w-full pl-10 pr-3 py-2.5 rounded-xl text-xs sm:text-sm focus:outline-none transition-all ${
                      errorMsg
                        ? 'bg-rose-950/30 border border-rose-500 text-rose-200 placeholder-rose-300/50 focus:border-rose-400'
                        : 'bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:border-emerald-500'
                    }`}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                  {mode === 'supabase'
                    ? pick(
                        'Không cần nhớ mật khẩu! Hệ thống sẽ gửi đồng thời liên kết đăng nhập nhanh (Magic Link) và mã OTP vào hộp thư của bạn.',
                        'No password needed! We will send both a Magic Link and an OTP verification code to your inbox.',
                        '无需密码！系统将向您的邮箱同时发送 Magic Link 快捷链接与 OTP 验证码。'
                      )
                    : pick(
                        'Hệ thống chỉ gửi mã khi email khớp với tài khoản ClSend đã liên kết.',
                        'A code will only be sent if this email matches your linked ClSend username.',
                        '仅当邮箱与绑定的 ClSend 用户名匹配时才会发送验证码。'
                      )}
                </p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 text-white font-bold text-sm transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{pick('Đang gửi email...', 'Sending email...', '正在发送邮件...')}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>
                      {mode === 'supabase'
                        ? pick('Gửi Magic Link & Mã OTP', 'Send Magic Link & OTP', '发送 Magic Link 与验证码')
                        : pick('Gửi mã xác nhận', 'Send verification code', '发送验证码')}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 2: ENTER OTP CODE OR CLICK MAGIC LINK */}
          {step === 'code' && (
            <form onSubmit={handleVerifyCode} className="space-y-3.5 animate-in fade-in duration-150">
              <div className="p-2.5 px-3 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400 uppercase font-mono">
                    {pick('Đã gửi hộp thư tới', 'Sent to inbox', '已发送至邮箱')}
                  </div>
                  <div className="text-xs font-bold text-white truncate">{emailInput}</div>
                </div>
                <button
                  type="button"
                  onClick={handleChangeEmail}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 hover:text-sky-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{pick('Đổi email', 'Change email', '更换邮箱')}</span>
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-200">
                    {pick('Nhập mã OTP từ hộp thư', 'Enter OTP Code from Email', '输入邮箱中的验证码')}
                  </label>
                  {expiresAt > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold ${
                        secondsLeft <= 60 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {formatCountdown(secondsLeft)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <KeyRound
                      className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                        errorMsg ? 'text-rose-400' : 'text-slate-400'
                      }`}
                    />
                    <input
                      type="text"
                      autoFocus
                      maxLength={10}
                      value={otpInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOtpInput(
                          mode === 'supabase'
                            ? val.replace(/\s+/g, '').slice(0, 10)
                            : val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
                        );
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder={pick('Nhập mã OTP (6-8 ký tự)', 'Enter OTP code', '输入验证码')}
                      className={`w-full pl-9 pr-3 py-2.5 rounded-xl font-mono font-bold tracking-widest text-sm focus:outline-none transition-all ${
                        errorMsg
                          ? 'bg-rose-950/30 border border-rose-500 text-rose-200 placeholder-rose-300/50 focus:border-rose-400'
                          : 'bg-slate-950 border border-slate-700 text-emerald-300 placeholder-slate-500 focus:border-emerald-500'
                      }`}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || otpInput.trim().length < 4}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>{pick('Tiếp tục', 'Continue', '继续')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
                <button
                  type="button"
                  disabled={isSubmitting || resendCooldown > 0}
                  onClick={() => handleSendEmail()}
                  className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200 font-semibold disabled:opacity-45 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {resendCooldown > 0
                      ? pick(`Gửi lại (${resendCooldown}s)`, `Resend (${resendCooldown}s)`, `重发 (${resendCooldown}s)`)
                      : pick('Gửi lại Magic Link / OTP', 'Resend Email', '重新发送')}
                  </span>
                </button>
                <span>
                  {mode === 'supabase'
                    ? pick('Hoặc bấm Magic Link trong mail', 'Or click Magic Link in email', '或点击邮件中的链接')
                    : pick('Hiệu lực 10 phút', 'Valid for 10 mins', '10 分钟内有效')}
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
