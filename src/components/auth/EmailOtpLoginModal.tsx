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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, pickLang } from '../../context/LanguageContext';

interface EmailOtpLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  requiredUsername: string;
}

export const EmailOtpLoginModal: React.FC<EmailOtpLoginModalProps> = ({ isOpen, onClose, requiredUsername }) => {
  const { sendEmailLoginOtp, verifyEmailLoginOtp } = useAuth();
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh?: T) => pickLang(currentLang, vi, en, zh);

  const [step, setStep] = useState<'email' | 'code'>('email');
  const [emailInput, setEmailInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) {
      setStep('email');
      setOtpInput('');
      setErrorMsg(null);
      setInfoMsg(null);
      setIsSubmitting(false);
      setExpiresAt(0);
      setSecondsLeft(0);
      setResendCooldown(0);
    }
  }, [isOpen]);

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

  const handleSendEmail = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmed = emailInput.trim();
    if (!trimmed) {
      setErrorMsg(
        pick('Vui lòng nhập địa chỉ email của bạn.', 'Please enter your email address.', '请输入您的邮箱地址。')
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await sendEmailLoginOtp(trimmed, requiredUsername);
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
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick(
            'Không thể gửi mã xác nhận. Vui lòng kiểm tra lại email đã liên kết.',
            'Could not send verification code. Please check your linked email.',
            '无法发送验证码，请检查已绑定的邮箱。'
          )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanCode = otpInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanCode || cleanCode.length < 4) {
      setErrorMsg(
        pick(
          'Vui lòng nhập đầy đủ mã xác nhận được gửi tới email.',
          'Please enter the full verification code sent to your email.',
          '请输入发送至您邮箱的完整验证码。'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await verifyEmailLoginOtp(emailInput.trim(), cleanCode, requiredUsername);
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
                {pick('Đăng nhập bằng Email', 'Sign in with Email', '使用邮箱验证码登录')}
              </h3>
              <p className="text-[11px] text-slate-400">
                {step === 'email'
                  ? pick('Nhập email đã liên kết với tài khoản của bạn', 'Enter the email linked to your account', '输入已绑定您账号的邮箱')
                  : pick('Nhập mã xác nhận vừa gửi về hộp thư của bạn', 'Enter the verification code sent to your inbox', '输入已发送到您邮箱的验证码')}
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
          {/* Target Username Banner */}
          <div className="px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{pick('Tài khoản:', 'Account:', '账号：')}</span>
            </span>
            <span className="font-bold text-emerald-300 truncate">{requiredUsername}</span>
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
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                  {pick('Email đã liên kết tài khoản', 'Linked Email Address', '已绑定的邮箱地址')}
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
                  {pick(
                    `Hệ thống chỉ gửi mã khi email khớp với tài khoản "${requiredUsername}" (không cần nhập mật khẩu).`,
                    `A code will only be sent if this email matches account "${requiredUsername}" (no password needed).`,
                    `仅当邮箱与账号 "${requiredUsername}" 匹配时才会发送验证码（无需密码）。`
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
                    <span>{pick('Đang kiểm tra & gửi mã...', 'Checking & sending...', '正在验证并发送...')}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>{pick('Gửi', 'Send', '发送')}</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 2: ENTER CODE + TIẾP TỤC + ĐỔI EMAIL */}
          {step === 'code' && (
            <form onSubmit={handleVerifyCode} className="space-y-3.5 animate-in fade-in duration-150">
              {/* Target email banner + Đổi email button */}
              <div className="p-2.5 px-3 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400 uppercase font-mono">
                    {pick('Đang gửi mã tới', 'Code sent to', '验证码已发送至')}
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
                    {pick('Mã xác nhận đăng nhập', 'Login Verification Code', '登录验证码')}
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
                      maxLength={8}
                      value={otpInput}
                      onChange={(e) => {
                        setOtpInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder={pick('Nhập mã', 'Enter code', '输入验证码')}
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
                      ? pick(`Gửi lại mã (${resendCooldown}s)`, `Resend (${resendCooldown}s)`, `重发 (${resendCooldown}s)`)
                      : pick('Gửi lại mã mới', 'Resend new code', '重新发送验证码')}
                  </span>
                </button>
                <span>{pick('Hiệu lực 10 phút', 'Valid for 10 mins', '10 分钟内有效')}</span>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
