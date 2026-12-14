import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import { useAuth } from '../context/AuthContext';
import { useLanguage, pickLang } from '../context/LanguageContext';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Laptop,
  Camera,
  CameraOff,
  ImageUp,
  QrCode,
} from 'lucide-react';
import {
  verifySyncCode,
  authorizeSyncCode,
  parseQuickLoginTarget,
  normalizeQuickCode,
} from '../utils/authSync';

interface DesktopSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string;
  initialSessionId?: string;
}

export const DesktopSyncModal: React.FC<DesktopSyncModalProps> = ({
  isOpen,
  onClose,
  initialCode = '',
  initialSessionId = '',
}) => {
  const { currentUser, userProfile, settings } = useAuth();
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh?: T) => pickLang(currentLang, vi, en, zh);

  const [syncCode, setSyncCode] = useState(normalizeQuickCode(initialCode));
  const [sessionIdHint, setSessionIdHint] = useState<string>(initialSessionId || '');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasInputError, setHasInputError] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [targetDeviceInfo, setTargetDeviceInfo] = useState<string | null>(null);

  // Camera & QR image scanner states
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    if (initialCode || initialSessionId) {
      const parsed = parseQuickLoginTarget(initialCode);
      if (parsed.code) setSyncCode(parsed.code);
      if (initialSessionId || parsed.sessionId) {
        setSessionIdHint(initialSessionId || parsed.sessionId || '');
      }
      setHasInputError(false);
      setErrorMsg(null);
    }
  }, [initialCode, initialSessionId]);

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg(null);
      setHasInputError(false);
      setSuccessMsg(null);
      setIsLoading(false);
      setTargetDeviceInfo(null);
      setCameraError(null);
      stopCamera();
    }
  }, [isOpen]);

  // Subtle passive check when 6+ chars entered (or from QR)
  useEffect(() => {
    const clean = normalizeQuickCode(syncCode);
    if (clean.length >= 6 && clean.length <= 8 && !successMsg && !isLoading && !hasInputError) {
      verifySyncCode(clean, sessionIdHint || undefined)
        .then((res) => {
          if (res.valid && res.data) {
            setTargetDeviceInfo(
              res.data.desktopDeviceName || pick('Thiết bị ClSend mới', 'New ClSend Device', '新 ClSend 设备')
            );
          } else {
            setTargetDeviceInfo(null);
          }
        })
        .catch(() => {
          setTargetDeviceInfo(null);
        });
    } else {
      setTargetDeviceInfo(null);
    }
  }, [syncCode, sessionIdHint, successMsg, isLoading, hasInputError]);

  const startCameraScanner = async () => {
    setCameraError(null);
    setErrorMsg(null);
    setHasInputError(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        pick(
          'Trình duyệt này không hỗ trợ mở camera trực tiếp. Bạn có thể chọn ảnh mã QR hoặc nhập mã vào ô ở trên.',
          'Camera is not supported here. Upload a QR screenshot or type the code above.',
          '当前浏览器不支持相机。您可以上传二维码图片或在上方输入代码。'
        )
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const scanFrame = () => {
        const video = videoRef.current;
        if (!streamRef.current || !video) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA && ctx && video.videoWidth > 0) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });
          if (decoded?.data) {
            const parsed = parseQuickLoginTarget(decoded.data);
            if (parsed.code) {
              setSyncCode(parsed.code);
              if (parsed.sessionId) setSessionIdHint(parsed.sessionId);
              setHasInputError(false);
              setErrorMsg(null);
              stopCamera();
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      stopCamera();
      setCameraError(
        pick(
          'Không thể truy cập camera. Bạn vẫn có thể chọn ảnh mã QR hoặc nhập mã thủ công.',
          'Unable to access camera. You can upload a QR screenshot or type the code.',
          '无法访问相机，您可以上传二维码图片或手动输入代码。'
        )
      );
    }
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCameraError(null);
    setErrorMsg(null);
    setHasInputError(false);

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imgData.data, imgData.width, imgData.height);
          const parsed = decoded?.data ? parseQuickLoginTarget(decoded.data) : { code: '' };
          if (parsed.code) {
            setSyncCode(parsed.code);
            if (parsed.sessionId) setSessionIdHint(parsed.sessionId);
            stopCamera();
          } else {
            setErrorMsg(
              pick(
                'Không nhận diện được mã QR ClSend hợp lệ trong ảnh này.',
                'No valid ClSend QR code detected in this image.',
                '未在此图片中识别到有效的 ClSend 二维码。'
              )
            );
          }
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setErrorMsg(pick('Không thể đọc tệp ảnh này.', 'Unable to read this image file.', '无法读取此图片文件。'));
    };
    img.src = objectUrl;
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const accountDisplayName =
    userProfile?.displayName ||
    currentUser?.displayName ||
    userProfile?.username ||
    pick('của bạn', 'your account', '您的账号');

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setHasInputError(false);
    setSuccessMsg(null);

    if (!currentUser || !userProfile) {
      setHasInputError(true);
      setErrorMsg(
        pick('Bạn chưa đăng nhập tài khoản trên thiết bị này.', 'You are not signed in on this device.', '您尚未在此设备登录账号。')
      );
      return;
    }

    const clean = normalizeQuickCode(syncCode);
    setIsLoading(true);
    try {
      const res = await authorizeSyncCode(clean, currentUser, userProfile, settings, sessionIdHint || undefined);
      if (res.success) {
        setHasInputError(false);
        setSuccessMsg(res.message);
        setTimeout(() => {
          onClose();
        }, 2000);
      } else {
        setHasInputError(true);
        setSessionIdHint('');
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      setHasInputError(true);
      setErrorMsg(
        err?.message ||
          pick('Không thể xác nhận mã lúc này. Vui lòng thử lại.', 'Could not verify code right now. Please try again.', '暂时无法验证代码，请重试。')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const modalUi = (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] flex flex-col bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 right-0 w-44 h-44 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header Title */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-800/80 shrink-0 relative z-10">
          <h3 className="font-bold text-white text-base sm:text-lg leading-tight">
            {pick('Đăng nhập trên thiết bị khác', 'Sign in on another device', '在其他设备上登录')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto pt-4 space-y-4 relative z-10 pr-0.5">
          {successMsg ? (
            <div className="py-7 flex flex-col items-center text-center space-y-3 animate-in zoom-in-95 duration-300">
              <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-white">
                {pick('Đăng nhập thành công!', 'Sign-In Approved!', '授权登录成功！')}
              </h4>
              <p className="text-xs text-slate-300 max-w-xs leading-relaxed">{successMsg}</p>
            </div>
          ) : (
            <>
              {/* Exact Roblox-style Instructions */}
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {pick(
                    `Để đăng nhập vào tài khoản ${accountDisplayName} trên một thiết bị mới:`,
                    `To sign in to account ${accountDisplayName} on a new device:`,
                    `要在新设备上登录账号 ${accountDisplayName}：`
                  )}
                </p>

                <ol className="space-y-1.5 pl-1 text-xs text-slate-300 leading-relaxed">
                  <li>1. {pick('Trên thiết bị mới của bạn, hãy mở trang đăng nhập', 'Open the login page on your new device', '在新设备上打开登录页面')}</li>
                  <li>2. {pick('Chọn Đăng nhập nhanh để nhận mã', 'Select Quick Sign-In to get your code', '选择快速登录以获取登录码')}</li>
                  <li>3. {pick('Nhập mã đó vào ô bên dưới', 'Enter that code in the box below', '在下方输入框中填写该代码')}</li>
                </ol>
              </div>

              {/* Code Input + Tiếp tục Button Side-by-Side */}
              <form onSubmit={handleContinue} className="space-y-3">
                <div className="flex items-stretch gap-2">
                  <input
                    type="text"
                    autoFocus
                    maxLength={8}
                    value={syncCode}
                    onChange={(e) => {
                      setSyncCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
                      if (hasInputError) setHasInputError(false);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder={pick('Nhập mã (VD: 7K9M2P)', 'Enter code (e.g. 7K9M2P)', '输入代码 (如 7K9M2P)')}
                    className={`flex-1 min-w-0 px-3.5 py-2.5 rounded-xl font-mono font-bold tracking-widest text-sm sm:text-base focus:outline-none transition-all ${
                      hasInputError
                        ? 'bg-rose-950/35 border-2 border-rose-500 text-rose-200 placeholder-rose-300/60 ring-2 ring-rose-500/20'
                        : 'bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:border-emerald-500'
                    }`}
                  />

                  <button
                    type="submit"
                    disabled={isLoading || syncCode.trim().length === 0}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs sm:text-sm transition-all shadow-lg flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <span>{pick('Tiếp tục', 'Continue', '继续')}</span>
                    )}
                  </button>
                </div>

                {targetDeviceInfo && !hasInputError && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
                    <Laptop className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>
                      {pick('Thiết bị mới:', 'New device:', '新设备：')} <strong>{targetDeviceInfo}</strong>
                    </span>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/45 text-rose-300 text-xs flex items-start gap-2 animate-in fade-in">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span className="leading-relaxed font-medium">{errorMsg}</span>
                  </div>
                )}
              </form>

              {/* Optional Compact QR Scan Section */}
              <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1.5 font-medium">
                    <QrCode className="w-3.5 h-3.5 text-slate-400" />
                    {pick('Hoặc quét nhanh mã QR:', 'Or scan QR code:', '或直接扫描二维码：')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={isCameraActive ? stopCamera : startCameraScanner}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      isCameraActive
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-emerald-300'
                    }`}
                  >
                    {isCameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                    <span>{isCameraActive ? pick('Tắt camera', 'Stop camera', '关闭相机') : pick('Quét Camera', 'Scan Camera', '相机扫码')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="py-2 px-2.5 rounded-xl text-xs font-semibold bg-slate-950 hover:bg-slate-800 border border-slate-800 text-sky-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <ImageUp className="w-3.5 h-3.5" />
                    <span>{pick('Chọn ảnh QR', 'Upload QR', '上传二维码')}</span>
                  </button>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleQrImageUpload}
                    className="hidden"
                  />
                </div>

                {isCameraActive && (
                  <div className="relative rounded-2xl overflow-hidden border border-emerald-500/40 bg-black aspect-video">
                    <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                    <div className="absolute inset-0 pointer-events-none border-2 border-emerald-400/50 rounded-2xl" />
                    <div className="absolute bottom-2 inset-x-0 text-center text-[11px] font-semibold text-white bg-black/55 py-1">
                      {pick('Đưa mã QR trên thiết bị mới vào khung hình...', 'Point camera at QR code...', '将新设备上的二维码对准画面...')}
                    </div>
                  </div>
                )}

                {cameraError && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed">
                    {cameraError}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalUi, document.body);
};
