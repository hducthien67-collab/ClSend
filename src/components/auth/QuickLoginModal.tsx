import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  QrCode,
  Copy,
  Check,
  RefreshCw,
  Loader2,
  Clock,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import {
  createDesktopSyncSession,
  formatSyncCode,
  AuthSyncPayload,
  QuickCodeRotatedEvent,
} from '../../utils/authSync';

interface QuickLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickLoginModal: React.FC<QuickLoginModalProps> = ({ isOpen, onClose }) => {
  const { loginWithSyncPayload, settings } = useAuth();
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh?: T) => pickLang(currentLang, vi, en, zh);

  const [syncCode, setSyncCode] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rotationNotice, setRotationNotice] = useState<string | null>(null);
  const [approvedDevice, setApprovedDevice] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const cleanupRef = useRef<(() => void) | null>(null);
  const rotateFnRef = useRef<(() => Promise<QuickCodeRotatedEvent>) | null>(null);

  const stopSession = () => {
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    rotateFnRef.current = null;
  };

  const startSession = async () => {
    stopSession();
    setErrorMsg(null);
    setRotationNotice(null);
    setApprovedDevice(null);
    setIsLoading(true);

    try {
      const deviceLabel =
        settings.deviceName ||
        (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)
          ? pick('Thiết bị di động', 'Mobile Browser', '手机设备')
          : pick('Trình duyệt Web ClSend', 'ClSend Web Browser', 'ClSend 网页端'));

      const session = await createDesktopSyncSession(
        deviceLabel,
        async (payload: AuthSyncPayload) => {
          const authDevice =
            payload.authorizedDeviceName || pick('thiết bị đã đăng nhập', 'signed-in device', '已登录设备');
          setApprovedDevice(authDevice);
          try {
            await loginWithSyncPayload(payload);
            onClose();
          } catch (err: any) {
            setApprovedDevice(null);
            setErrorMsg(
              err?.message ||
                pick('Không thể hoàn tất đăng nhập nhanh.', 'Could not finish quick sign-in.', '无法完成快速登录。')
            );
          }
        },
        () => {
          // ignore transient snapshot errors
        },
        (rotated: QuickCodeRotatedEvent) => {
          setSyncCode(rotated.code);
          setQrDataUrl(rotated.qrDataUrl);
          setExpiresAt(rotated.expiresAt);
          if (rotated.reason === 'wrong_attempt') {
            setRotationNotice(
              pick(
                'Phát hiện nhập sai từ thiết bị khác — mã mới đã được tự động tạo lại để chống dò mã.',
                'Wrong code entered on another device — a brand new code was generated for your security.',
                '检测到另一台设备输入错误 — 已自动更换新代码以防止猜测。'
              )
            );
          }
        }
      );

      setSyncCode(session.code);
      setQrDataUrl(session.qrDataUrl);
      setExpiresAt(session.expiresAt);
      cleanupRef.current = session.cancel;
      rotateFnRef.current = session.rotateCode;
    } catch {
      setErrorMsg(
        pick(
          'Không thể tạo mã đăng nhập nhanh lúc này. Vui lòng thử lại.',
          'Unable to create Quick Sign-In session right now. Please try again.',
          '暂时无法生成快速登录会话，请重试。'
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      startSession();
    } else {
      stopSession();
    }
    return () => stopSession();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !expiresAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, expiresAt]);

  if (!isOpen || typeof document === 'undefined') return null;

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleManualRotate = async () => {
    if (!rotateFnRef.current) {
      startSession();
      return;
    }
    setIsRotating(true);
    setRotationNotice(null);
    setErrorMsg(null);
    try {
      const next = await rotateFnRef.current();
      setSyncCode(next.code);
      setQrDataUrl(next.qrDataUrl);
      setExpiresAt(next.expiresAt);
    } catch {
      startSession();
    } finally {
      setIsRotating(false);
    }
  };

  const handleCopyCode = () => {
    if (!syncCode) return;
    navigator.clipboard.writeText(syncCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm max-h-[92dvh] flex flex-col bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl relative overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 right-0 w-44 h-44 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 shrink-0 relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center shadow-md shadow-emerald-500/20">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm sm:text-base leading-tight">
                {pick('Đăng nhập nhanh', 'Quick Sign-In', '快速登录')}
              </h3>
              <p className="text-[11px] text-slate-400">
                {pick('Quét mã QR hoặc nhập mã trên máy đã đăng nhập', 'Scan QR or enter code on a signed-in device', '扫码或在已登录设备输入代码')}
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

        <div className="overflow-y-auto pt-4 space-y-3 relative z-10">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {rotationNotice && (
            <div className="p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/40 text-amber-200 text-[11px] flex items-start gap-2 animate-in fade-in">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span className="leading-relaxed">{rotationNotice}</span>
            </div>
          )}

          {approvedDevice ? (
            <div className="py-8 px-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 flex flex-col items-center text-center space-y-2.5">
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="text-sm font-bold text-white">
                {pick('Đã cấp quyền đăng nhập!', 'Sign-In Approved!', '已批准登录！')}
              </div>
              <p className="text-xs text-slate-300">
                {pick(
                  'Đang đồng bộ tài khoản từ {device}...',
                  'Syncing account from {device}...',
                  '正在从 {device} 同步账号...'
                ).replace('{device}', approvedDevice)}
              </p>
            </div>
          ) : (
            <>
              {/* FRAME 1 (UPPER): QR CODE TO SCAN */}
              <div className="p-4 rounded-2xl bg-slate-950/90 border border-emerald-500/30 flex flex-col items-center text-center space-y-2.5 shadow-inner">
                <div className="w-full flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    {pick('Quét mã QR bằng điện thoại', 'Scan QR with phone', '使用手机扫描二维码')}
                  </span>
                  {expiresAt > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 font-mono font-bold ${
                        secondsLeft <= 30 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {formatCountdown(secondsLeft)}
                    </span>
                  )}
                </div>

                {isLoading ? (
                  <div className="w-44 h-44 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                    <span>{pick('Đang tạo mã QR...', 'Generating QR...', '正在生成二维码...')}</span>
                  </div>
                ) : qrDataUrl ? (
                  <div className="relative p-2.5 rounded-2xl bg-white shadow-xl border border-emerald-400/40">
                    <img
                      src={qrDataUrl}
                      alt={pick('Mã QR đăng nhập nhanh', 'Quick Sign-In QR', '快速登录二维码')}
                      className={`w-44 h-44 rounded-lg object-contain transition-opacity ${
                        secondsLeft === 0 && expiresAt > 0 ? 'opacity-25 blur-[2px]' : 'opacity-100'
                      }`}
                    />
                    {secondsLeft === 0 && expiresAt > 0 && (
                      <button
                        type="button"
                        onClick={startSession}
                        className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-950/70 rounded-2xl text-white font-bold text-xs cursor-pointer"
                      >
                        <RefreshCw className="w-5 h-5 text-emerald-400" />
                        <span>{pick('Hết hạn • Nhấn làm mới', 'Expired • Tap to refresh', '已过期 • 点击刷新')}</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>

              {/* FRAME 2 (LOWER COMPACT): RANDOM ALPHANUMERIC LOGIN CODE */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 shadow-inner">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {pick('Mã đăng nhập trên thiết bị khác', 'Code for another device', '用于另一台设备的登录码')}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      disabled={!syncCode || isLoading}
                      title={pick('Sao chép mã', 'Copy code', '复制代码')}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleManualRotate}
                      disabled={isLoading || isRotating}
                      title={pick('Đổi mã khác', 'New code', '更换代码')}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRotating ? 'animate-spin text-emerald-400' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="py-2 px-3 rounded-xl bg-slate-900/90 border border-slate-700/80 text-center">
                  <span className="text-2xl sm:text-3xl font-black font-mono tracking-[0.28em] text-emerald-300 select-all">
                    {formatSyncCode(syncCode) || '--- ---'}
                  </span>
                </div>

                <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400 pt-0.5">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  <span className="text-center">
                    {pick(
                      'Mở "Đăng nhập nhanh" trên máy đã đăng nhập và nhập mã trên.',
                      'Open "Quick Sign-In" on a signed-in device and enter this code.',
                      '在已登录设备上打开“快速登录”并输入此代码。'
                    )}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
