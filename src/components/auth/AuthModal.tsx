import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { CloudSendLogo } from '../CloudSendLogo';
import { SilkFabricBackground } from '../SilkFabricBackground';
import { SmoothTypewriter } from '../SmoothTypewriter';
import { CompactWheelDatePicker } from '../CompactWheelDatePicker';
import { 
  Sparkles, 
  Lock, 
  User, 
  AlertCircle, 
  LogIn, 
  UserPlus, 
  Info, 
  Loader2, 
  Calendar, 
  ArrowLeft, 
  Eye, 
  EyeOff,
  Monitor,
  ExternalLink,
  QrCode,
  KeyRound,
  Mail,
  ShieldCheck,
  Bug
} from 'lucide-react';
import { QuickLoginModal } from './QuickLoginModal';
import { EmailOtpLoginModal } from './EmailOtpLoginModal';
import { OAuthProvidersGrid } from './OAuthProvidersGrid';
import { OAUTH_PROVIDER_LABELS, type SupportedOAuthProvider } from '../../supabase/authCompat';
import { getPageSegments, replacePageRoute } from '../../utils/urlRoute';

type AccountSubMode = 'login' | 'register';
type RegisterMethod = 'account' | 'email';
type GenderOption = 'Nam' | 'Nữ' | 'Không Muốn Trả Lời';

interface AuthModalProps {
  onBackToLanding?: () => void;
  onOpenRules?: () => void;
  onOpenBugsPage?: () => void;
}

function detectInitialAuthSubMode(): AccountSubMode {
  if (typeof window === 'undefined') return 'login';
  const params = new URLSearchParams(window.location.search);
  const seg0 = getPageSegments()[0] || '';
  const tab = params.get('tab');
  if (seg0 === 'register' || tab === 'register' || window.location.hash === '#register') {
    return 'register';
  }
  return 'login';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onBackToLanding,
  onOpenRules,
  onOpenBugsPage,
}) => {
  const {
    loginWithOAuthProvider,
    pendingCredentialLink,
    confirmPendingCredentialLink,
    clearPendingCredentialLink,
    loginWithAccount,
    registerWithAccount,
    registerWithSupabaseEmail,
    verifySupabaseEmailOtpCode,
    loginAsGuest,
    settings,
  } = useAuth();
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);

  const isDesktopApp = typeof window !== 'undefined' && Boolean((window as any).electronAPI?.isElectron);

  const [accountSubMode, setAccountSubMode] = useState<AccountSubMode>(() => detectInitialAuthSubMode());
  const [registerMethod, setRegisterMethod] = useState<RegisterMethod>('account');
  const [pendingEmailConfirmAddress, setPendingEmailConfirmAddress] = useState<string | null>(null);
  const [registerEmailOtp, setRegisterEmailOtp] = useState('');
  const [authDirection, setAuthDirection] = useState<'right' | 'left'>('right');
  const [isQuickLoginModalOpen, setIsQuickLoginModalOpen] = useState(false);
  const [isEmailOtpModalOpen, setIsEmailOtpModalOpen] = useState(false);

  const switchAuthSubMode = (target: AccountSubMode) => {
    if (target === accountSubMode) return;
    setAuthDirection(target === 'register' ? 'right' : 'left');
    resetFormErrors();
    setPendingEmailConfirmAddress(null);
    setRegisterEmailOtp('');
    setAccountSubMode(target);
    if (!isDesktopApp) replacePageRoute([target]);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncSubModeFromUrl = () => {
      const next = detectInitialAuthSubMode();
      setAccountSubMode((prev) => {
        if (prev !== next) {
          setAuthDirection(next === 'register' ? 'right' : 'left');
        }
        return next;
      });
    };
    window.addEventListener('popstate', syncSubModeFromUrl);
    return () => window.removeEventListener('popstate', syncSubModeFromUrl);
  }, []);

  // Form states
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<GenderOption | null>(null);
  const [deviceName] = useState(settings.deviceName || '');

  // UI helpers
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [activeSocialLoading, setActiveSocialLoading] = useState<SupportedOAuthProvider | null>(null);
  const [showBrowserSyncBtn, setShowBrowserSyncBtn] = useState(false);

  // Date Picker Wheel Modal
  const [showWheelDatePicker, setShowWheelDatePicker] = useState(false);
  const [usernameRequiredHighlight, setUsernameRequiredHighlight] = useState(false);
  const usernameInputRef = useRef<HTMLInputElement | null>(null);

  const resetFormErrors = () => {
    setErrorMsg(null);
    setInfoNotice(null);
    setUsernameRequiredHighlight(false);
    setShowBrowserSyncBtn(false);
    setShowWheelDatePicker(false);
    clearPendingCredentialLink();
  };

  const handleConfirmCredentialLink = async (existingProvider: SupportedOAuthProvider) => {
    setErrorMsg(null);
    setInfoNotice(null);
    setIsLoading(true);
    setActiveSocialLoading(existingProvider);
    try {
      await confirmPendingCredentialLink(existingProvider);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        setInfoNotice(
          pick(
            'Bạn đã đóng cửa sổ xác nhận liên kết. Hãy bấm lại nút bên dưới để gộp tài khoản.',
            'You closed the link confirmation window. Click below again to link your accounts.',
            '您关闭了账号关联窗口，请再次点击下方按钮完成关联。'
          )
        );
      } else {
        setErrorMsg(
          err?.message ||
            pick(
              'Không thể liên kết tài khoản lúc này. Vui lòng thử lại.',
              'Unable to link accounts right now. Please try again.',
              '暂时无法关联账号，请重试。'
            )
        );
      }
    } finally {
      setIsLoading(false);
      setActiveSocialLoading(null);
    }
  };

  // Sync session cleanup removed — now handled cleanly by QuickLoginTabView

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormErrors();

    if (!username.trim()) {
      setErrorMsg(pick('Vui lòng nhập tên tài khoản.', 'Please enter your username.', '请输入用户名。'));
      return;
    }

    if (!password) {
      setErrorMsg(pick('Vui lòng nhập mật khẩu tài khoản.', 'Please enter your account password.', '请输入账号密码。'));
      return;
    }

    setIsLoading(true);
    try {
      await loginWithAccount(username.trim(), password);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setErrorMsg(pick('Tên tài khoản hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.', 'Incorrect username or password. Please check again.', '用户名或密码不正确，请检查后重试。'));
      } else {
        setErrorMsg(err?.message || pick('Đã xảy ra lỗi khi đăng nhập. Vui lòng thử lại.', 'An error occurred while signing in. Please try again.', '登录时发生错误，请重试。'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormErrors();

    if (registerMethod === 'email') {
      const cleanMail = email.trim().toLowerCase();
      if (!cleanMail) {
        setErrorMsg(pick('Vui lòng nhập địa chỉ Email.', 'Please enter your email address.', '请输入邮箱地址。'));
        return;
      }
      if (!password || password.length < 6) {
        setErrorMsg(pick('Mật khẩu phải có tối thiểu 6 ký tự.', 'Password must be at least 6 characters.', '密码至少需要 6 个字符。'));
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(pick('Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.', 'Confirm password does not match. Please check again.', '两次输入的密码不一致，请检查。'));
        return;
      }

      setIsLoading(true);
      try {
        const res = await registerWithSupabaseEmail(
          cleanMail,
          password,
          username.trim() || undefined,
          deviceName ? deviceName.trim() : undefined
        );
        if (res.needsEmailConfirmation) {
          setPendingEmailConfirmAddress(res.email);
          setRegisterEmailOtp('');
          setInfoNotice(
            pick(
              `Đã gửi liên kết xác nhận & mã OTP tới ${res.email}. Bạn có thể bấm link trong email hoặc nhập mã OTP bên dưới để hoàn tất đăng ký.`,
              `Verification link & OTP sent to ${res.email}. Click the link in your inbox or enter the OTP below to finish.`,
              `已向 ${res.email} 发送确认链接和验证码。请点击邮件中的链接或在下方输入验证码完成注册。`
            )
          );
        }
      } catch (err: any) {
        const code = err?.code || '';
        if (code === 'auth/email-already-in-use') {
          setErrorMsg(pick('Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng Magic Link / OTP.', 'This email is already registered. Please sign in or use Magic Link / OTP.', '此邮箱已注册，请直接登录或使用 Magic Link / 验证码。'));
        } else {
          setErrorMsg(err?.message || pick('Không thể đăng ký bằng Email lúc này.', 'Could not sign up with email right now.', '暂时无法使用邮箱注册。'));
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setErrorMsg(pick('Vui lòng nhập tên tài khoản.', 'Please enter your username.', '请输入用户名。'));
      return;
    }

    if (cleanUsername.length < 3) {
      setErrorMsg(pick('Tên tài khoản phải có ít nhất 3 ký tự.', 'Username must be at least 3 characters.', '用户名至少需要 3 个字符。'));
      return;
    }

    if (!password) {
      setErrorMsg(pick('Vui lòng nhập mật khẩu tài khoản.', 'Please enter your account password.', '请输入账号密码。'));
      return;
    }

    if (password.length < 6) {
      setErrorMsg(pick('Mật khẩu tài khoản phải có tối thiểu 6 ký tự.', 'Password must be at least 6 characters.', '账号密码至少需要 6 个字符。'));
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg(pick('Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.', 'Confirm password does not match. Please check again.', '两次输入的密码不一致，请检查。'));
      return;
    }

    setIsLoading(true);
    try {
      await registerWithAccount({
        username: cleanUsername,
        pass: password,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        dob: dob ? dob.trim() : undefined,
        gender: gender || 'Không Muốn Trả Lời',
        deviceName: deviceName ? deviceName.trim() : undefined
      });
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/email-already-in-use') {
        setErrorMsg(pick('Tên tài khoản này đã có người đăng ký. Vui lòng chọn tên khác hoặc chuyển sang Đăng nhập.', 'This username is already taken. Please choose another name or switch to Sign In.', '该用户名已被注册，请选择其他名称或切换到登录。'));
      } else {
        setErrorMsg(err?.message || pick('Đã xảy ra lỗi khi tạo tài khoản. Vui lòng thử lại.', 'An error occurred while creating your account. Please try again.', '创建账号时发生错误，请重试。'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEmailConfirmAddress) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      await verifySupabaseEmailOtpCode(pendingEmailConfirmAddress, registerEmailOtp);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick('Mã xác nhận không đúng hoặc đã hết hạn.', 'Incorrect or expired verification code.', '验证码不正确或已过期。')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    resetFormErrors();
    setIsLoading(true);
    try {
      await loginAsGuest(username.trim() || deviceName.trim() || undefined, deviceName.trim() || undefined);
    } catch (err: any) {
      setErrorMsg(
        pick('Không thể tạo phiên sử dụng nhanh: {err}', 'Could not create quick session: {err}', '无法创建快速会话：{err}').replace(
          '{err}',
          err?.message || pick('Vui lòng thử lại', 'Please try again', '请重试')
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleDesktopBrowserSync = async () => {
    if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) {
      setIsGoogleLoading(true);
      try {
        const port = await (window as any).electronAPI.getDesktopPort();
        if (port) {
          (window as any).electronAPI.openGoogleLogin(port);
          setInfoNotice(pick(
            'Đã mở trình duyệt hệ thống. Hãy đăng nhập Google trên tab vừa mở, ứng dụng ClSend máy tính sẽ tự động nhận diện và cập nhật tài khoản.',
            'System browser opened. Please sign in with Google in the newly opened tab; ClSend Desktop will automatically detect and update your account.',
            '已打开系统浏览器。请在新打开的标签页中登录 Google，ClSend 桌面端将自动识别并同步账号。'
          ));
        } else {
          setErrorMsg(pick(
            'Không tìm thấy cổng cục bộ của ứng dụng desktop. Bạn có thể đăng nhập tức thì bằng Tên tài khoản & Mật khẩu bên dưới.',
            'Desktop local port not found. You can sign in immediately using Username & Password below.',
            '未找到桌面应用本地端口。您可以直接在下方使用用户名和密码登录。'
          ));
        }
      } catch (err: any) {
        setErrorMsg(
          pick('Không thể mở liên kết trình duyệt: {err}', 'Could not open browser link: {err}', '无法打开浏览器链接：{err}').replace(
            '{err}',
            err?.message || pick('Vui lòng thử lại', 'Please try again', '请重试')
          )
        );
      } finally {
        setIsGoogleLoading(false);
      }
    }
  };

  const handleSocialLogin = async (provider: SupportedOAuthProvider) => {
    resetFormErrors();
    setIsLoading(true);
    setIsGoogleLoading(provider === 'google');
    setActiveSocialLoading(provider);

    const providerLabel = OAUTH_PROVIDER_LABELS[provider] || provider;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        reject(new Error('POPUP_TIMEOUT'));
      }, 45000);
    });

    try {
      await Promise.race([loginWithOAuthProvider(provider), timeoutPromise]);
    } catch (err: any) {
      const code = err?.code || '';
      const msg = String(err?.message || '');
      const lowerMsg = msg.toLowerCase();
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setInfoNotice(pick(
          `Bạn đã đóng cửa sổ đăng nhập ${providerLabel}. Bạn có thể nhấn lại hoặc chọn phương thức khác.`,
          `You closed the ${providerLabel} sign-in window. You can try again or choose another method.`,
          `您已关闭 ${providerLabel} 登录窗口。可以重试或选择其他登录方式。`
        ));
      } else if (provider === 'figma' && (code === 'auth/access-denied' || lowerMsg.includes('access_denied') || lowerMsg.includes('unverified') || lowerMsg.includes('testing') || lowerMsg.includes('not authorized'))) {
        setInfoNotice(pick(
          'Figma hiện đang chờ duyệt Public để mở cho toàn bộ người dùng bên ngoài. Hiện tại chỉ các tài khoản tester đã được cấp quyền mới đăng nhập được — vui lòng chọn Google, GitHub, Discord hoặc Email trong thời gian chờ.',
          'Figma OAuth is pending Public review for external users. Only approved tester accounts can sign in right now — please use another provider or Email meanwhile.',
          'Figma 登录正在等待公开审核。目前仅受邀测试账号可登录，请暂时改用其他方式或邮箱登录。'
        ));
      } else if (code === 'auth/account-exists-with-different-credential') {
        const conflictMail = err?.customData?.email ? ` (${err.customData.email})` : '';
        setErrorMsg(pick(
          `Email${conflictMail} của tài khoản ${providerLabel} này trùng với tài khoản khác đã đăng ký trước đó trên hệ thống. Bấm nút bên dưới để gộp 2 phương thức vào chung 1 tài khoản ClSend!`,
          `The email${conflictMail} on this ${providerLabel} account is already used by another sign-in method. Click below to sign in with your existing method and link ${providerLabel} automatically.`,
          `该 ${providerLabel} 账号的邮箱${conflictMail}已通过其他方式注册。点击下方按钮登录原账号即可自动关联 ${providerLabel}。`
        ));
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(pick(
          `Phương thức ${providerLabel} chưa được kích hoạt trong Supabase Dashboard (Authentication → Providers). Quản trị viên cần bật nhà cung cấp này trước khi sử dụng.`,
          `${providerLabel} sign-in is not yet enabled in Supabase Dashboard (Authentication → Providers). Please enable this provider first.`,
          `Supabase 控制台中尚未启用 ${providerLabel} 登录（Authentication → Providers），请先开启该登录方式。`
        ));
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(pick(
          `Tên miền hiện tại chưa được cấp phép trong Supabase Dashboard → Authentication → URL Configuration.`,
          `This domain is not authorized yet in Supabase Dashboard → Authentication → URL Configuration.`,
          `当前域名尚未添加到 Supabase Dashboard → Authentication → URL Configuration。`
        ));
      } else if (code === 'auth/popup-blocked') {
        if (isDesktopApp && provider === 'google') {
          setShowBrowserSyncBtn(true);
        }
        setErrorMsg(pick(
          'Trình duyệt đã chặn cửa sổ popup đăng nhập. Vui lòng cho phép popup hoặc đăng nhập bằng Email / Tên tài khoản.',
          'Browser blocked the sign-in popup. Please allow popups or sign in using Email / Username.',
          '浏览器拦截了登录弹窗。请允许弹窗或使用邮箱/用户名登录。'
        ));
      } else if (code === 'auth/disallowed-useragent' || msg.includes('disallowed_useragent')) {
        if (isDesktopApp && provider === 'google') {
          setShowBrowserSyncBtn(true);
        }
        setInfoNotice(pick(
          `Chính sách ${providerLabel} yêu cầu xác thực qua trình duyệt hệ thống. Bạn có thể đăng nhập bằng Email hoặc Tên tài khoản & Mật khẩu.`,
          `${providerLabel} requires a standard system browser. You can sign in using Email or Username & Password.`,
          `${providerLabel} 需要标准浏览器环境。您可以改用邮箱或用户名密码登录。`
        ));
      } else if (msg === 'POPUP_TIMEOUT') {
        if (isDesktopApp && provider === 'google') setShowBrowserSyncBtn(true);
        setInfoNotice(pick(
          `Cửa sổ đăng nhập ${providerLabel} đang phản hồi chậm. Bạn có thể thử lại hoặc dùng Email / Tài khoản.`,
          `${providerLabel} sign-in window is responding slowly. Try again or use Email / Username.`,
          `${providerLabel} 登录窗口响应较慢。请重试或改用邮箱/账号登录。`
        ));
      } else {
        if (isDesktopApp && provider === 'google') setShowBrowserSyncBtn(true);
        setErrorMsg(
          pick(`Đăng nhập ${providerLabel}: {err}`, `${providerLabel} Sign In: {err}`, `${providerLabel} 登录：{err}`).replace(
            '{err}',
            err?.message || pick('Vui lòng thử lại hoặc chọn phương thức khác', 'Please try again or choose another method', '请重试或选择其他方式')
          )
        );
      }
    } finally {
      if (timerId) clearTimeout(timerId);
      setIsLoading(false);
      setIsGoogleLoading(false);
      setActiveSocialLoading(null);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 bg-[#070b13] text-slate-100 relative z-0 overflow-x-hidden overflow-y-auto font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
      {/* Living Silk Wave Ribbons & Floating Luminescent Starlight Background */}
      <SilkFabricBackground className="fixed inset-0 pointer-events-none -z-10" intensity="normal" showParticles={true} showGrid={true} />

      {/* Decorative top soft glow (zero-blur radial gradient) */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-1/2 -translate-x-1/2 w-[720px] h-[300px] pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at top, rgba(16, 185, 129, 0.14) 0%, rgba(20, 184, 166, 0.05) 45%, transparent 72%)' }}
      />

      {/* Main Container */}
      <div className="w-full max-w-md my-auto relative z-10 py-1 sm:py-4 shrink-0">
        
        {/* Top Bar: Back to Landing + subtle session hint */}
        {onBackToLanding && (
          <div style={{ '--stagger-index': 0 } as React.CSSProperties} className="clsend-pop-in w-full flex items-center justify-between gap-2 mb-4">
            <button
              type="button"
              onClick={onBackToLanding}
              className="clsend-chip-interactive inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 hover:border-emerald-500/40 text-xs font-semibold shadow-md cursor-pointer group"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-emerald-400 group-hover:-translate-x-0.5 transition-transform" />
              <span>{pick('Quay lại trang giới thiệu', 'Back to landing page', '返回介绍页面')}</span>
            </button>
            <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">{pick('Chưa đăng nhập', 'Not signed in', '未登录')}</span>
          </div>
        )}

        {/* Header with App Logo & Title */}
        <div className="text-center mb-4 sm:mb-5 flex flex-col items-center">
          <div style={{ '--stagger-index': 1 } as React.CSSProperties} className="clsend-btn-pop relative group mb-2.5">
            <div
              aria-hidden="true"
              className="absolute -inset-3 rounded-3xl opacity-75 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
              style={{ background: 'radial-gradient(circle, rgba(16, 185, 129, 0.28) 0%, rgba(20, 184, 166, 0.08) 55%, transparent 75%)' }}
            />
            <div className="relative inline-flex items-center justify-center shadow-2xl rounded-2xl bg-slate-900 border border-emerald-500/35 p-1.5 transform group-hover:scale-105 group-hover:-rotate-2 transition-transform duration-200">
              <CloudSendLogo className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl" size={64} />
            </div>
          </div>

          <h1 style={{ '--stagger-index': 2 } as React.CSSProperties} className="clsend-pop-in text-2xl sm:text-3xl font-black tracking-tight text-white">
            ClSend
          </h1>
          
          {/* Smooth Typewriter tagline */}
          <div className="mt-1.5 min-h-[22px] flex items-center justify-center">
            <SmoothTypewriter
              texts={[
                pick("Quét mã QR hoặc nhập mã từ máy đã đăng nhập", "Scan QR or enter a code from a signed-in device", "扫码或输入已登录设备的登录码"),
                pick("Đồng bộ ghi chú, tệp tin và kho Cloud 24/7", "Sync notes, files, and Cloud Drive 24/7", "全天候同步笔记、文件与云端网盘"),
                pick("Bảo mật đa nền tảng cho Điện thoại & Máy tính", "Cross-platform security for Mobile & Desktop", "支持手机与电脑的多平台安全传输")
              ]}
              typingSpeed={40}
              deletingSpeed={20}
              pauseDuration={2600}
              className="text-slate-300 text-xs sm:text-sm text-center leading-relaxed font-normal"
              cursorClassName="text-emerald-400"
            />
          </div>

          {/* Desktop App Recognition Badge */}
          {isDesktopApp && (
            <div className="mt-2.5 flex items-center justify-center animate-in fade-in">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-semibold shadow-inner">
                <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Ứng dụng ClSend Desktop (Hoạt động độc lập)', 'ClSend Desktop App (Standalone)', 'ClSend 桌面应用（独立运行）')}</span>
              </div>
            </div>
          )}
        </div>

        {/* ============================================================ */}
        {/* MAIN ACCOUNT SIGN-IN / REGISTER CARD                         */}
        {/* ============================================================ */}
        <div className="clsend-modal-enter w-full bg-[#0d1424]/98 border border-slate-800/90 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-4 overflow-hidden">

          {/* Error Message Alert */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs space-y-2.5 animate-in fade-in">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <div className="flex-1 leading-relaxed">{errorMsg}</div>
              </div>
              {pendingCredentialLink && (
                <div className="pl-6 flex flex-wrap gap-2">
                  {pendingCredentialLink.providerLabel !== 'Google' && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleConfirmCredentialLink('google')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-[11px] font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50"
                    >
                      {activeSocialLoading === 'google' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                      <span>
                        {pick(
                          `Đăng nhập Google & Gộp ${pendingCredentialLink.providerLabel}`,
                          `Sign in Google & Link ${pendingCredentialLink.providerLabel}`,
                          `登录 Google 并关联 ${pendingCredentialLink.providerLabel}`
                        )}
                      </span>
                    </button>
                  )}
                  {pendingCredentialLink.providerLabel !== 'GitHub' && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => handleConfirmCredentialLink('github')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-50"
                    >
                      {activeSocialLoading === 'github' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <LogIn className="w-3.5 h-3.5 text-slate-300" />
                      )}
                      <span>
                        {pick(
                          `Gộp qua GitHub`,
                          `Link via GitHub`,
                          `通过 GitHub 关联`
                        )}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Friendly Info Alert */}
          {infoNotice && (
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs flex items-start gap-2.5 animate-in fade-in">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
              <div className="flex-1 leading-relaxed">{infoNotice}</div>
            </div>
          )}

          <div className="space-y-4">
              
              {/* Switcher: Đăng Nhập vs Đăng Ký (Animated Sliding Pill) */}
              <div style={{ '--stagger-index': 1 } as React.CSSProperties} className="clsend-field-enter flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
                <div
                  key={`auth-header-${accountSubMode}`}
                  className={`text-xs font-bold text-white flex items-center gap-1.5 min-w-0 truncate ${
                    authDirection === 'right' ? 'clsend-auth-slide-right' : 'clsend-auth-slide-left'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">{accountSubMode === 'login' ? pick('Đăng Nhập Tài Khoản', 'Sign In to Account', '登录账号') : pick('Tạo Tài Khoản Mới', 'Create New Account', '创建新账号')}</span>
                </div>
                <div className="relative grid grid-cols-2 bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0 min-w-[172px]">
                  <div
                    aria-hidden="true"
                    className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-emerald-500 shadow-sm shadow-emerald-500/30 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none"
                    style={{
                      transform: accountSubMode === 'register' ? 'translate3d(100%, 0, 0)' : 'translate3d(0, 0, 0)'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => switchAuthSubMode('login')}
                    className={`relative z-10 min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap text-center ${
                      accountSubMode === 'login'
                        ? 'text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {pick('Đăng Nhập', 'Sign In', '登录')}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAuthSubMode('register')}
                    className={`relative z-10 min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer whitespace-nowrap text-center ${
                      accountSubMode === 'register'
                        ? 'text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {pick('Đăng Ký', 'Sign Up', '注册')}
                  </button>
                </div>
              </div>

              {/* Form Đăng Nhập */}
              {accountSubMode === 'login' && (
                <form
                  key="auth-login-form"
                  onSubmit={handleLoginSubmit}
                  className={`space-y-3.5 ${authDirection === 'left' ? 'clsend-auth-slide-left' : 'clsend-auth-slide-right'}`}
                >
                  <div style={{ '--stagger-index': 2 } as React.CSSProperties} className="clsend-field-enter">
                    <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                      {pick('Tên tài khoản, Email hoặc SĐT', 'Username, Email or Phone', '用户名、邮箱或手机号')}
                    </label>
                    <div className="relative">
                      <User className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${usernameRequiredHighlight ? 'text-rose-400' : 'text-slate-400'}`} />
                      <input
                        ref={usernameInputRef}
                        id="input-login-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          if (usernameRequiredHighlight) setUsernameRequiredHighlight(false);
                        }}
                        placeholder={pick('Nhập tên tài khoản, email hoặc SĐT', 'Enter username, email or phone', '输入用户名、邮箱或手机号')}
                        className={`smooth-input min-h-[44px] w-full pl-10 pr-3 py-2.5 rounded-xl text-sm focus:outline-none transition-all ${
                          usernameRequiredHighlight
                            ? 'bg-rose-950/25 border border-rose-500 text-rose-100 placeholder-rose-300/60 focus:border-rose-400'
                            : 'bg-slate-950/80 border border-slate-700/80 text-white placeholder-slate-500 focus:border-emerald-500'
                        }`}
                      />
                    </div>
                  </div>

                  <div style={{ '--stagger-index': 3 } as React.CSSProperties} className="clsend-field-enter">
                    <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                      {pick('Mật khẩu', 'Password', '密码')}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="input-login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={pick('Nhập mật khẩu', 'Enter password', '输入密码')}
                        className="smooth-input min-h-[44px] w-full pl-10 pr-10 py-2.5 bg-slate-950/80 border border-slate-700/80 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-all"
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-2 rounded-lg transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    id="submit-login-btn"
                    type="submit"
                    disabled={isLoading}
                    style={{ '--stagger-index': 4 } as React.CSSProperties}
                    className="clsend-btn-pop clsend-chip-interactive w-full min-h-[46px] mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                        <span>{pick('Đang xác thực...', 'Authenticating...', '正在验证...')}</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4 stroke-[2.25]" />
                        <span>{pick('Đăng Nhập', 'Sign In', '登录')}</span>
                      </>
                    )}
                  </button>

                  {/* 2 Quick Options below Sign In: Đăng nhập nhanh & Đăng nhập bằng Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                    <button
                      id="btn-open-quick-login"
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        resetFormErrors();
                        setIsQuickLoginModalOpen(true);
                      }}
                      style={{ '--stagger-index': 5 } as React.CSSProperties}
                      className="clsend-btn-pop clsend-chip-interactive min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-700/80 hover:border-emerald-500/45 text-emerald-300 hover:text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <QrCode className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{pick('Đăng nhập nhanh', 'Quick Sign-In', '快速登录')}</span>
                    </button>

                    <button
                      id="btn-open-email-otp-login"
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        resetFormErrors();
                        setIsEmailOtpModalOpen(true);
                      }}
                      style={{ '--stagger-index': 6 } as React.CSSProperties}
                      className="clsend-btn-pop clsend-chip-interactive min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-950/90 hover:bg-slate-800 border border-slate-700/80 hover:border-sky-500/45 text-sky-300 hover:text-sky-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>{pick('Email (Link / OTP)', 'Email (Link / OTP)', '邮箱免密 / 验证码')}</span>
                    </button>
                  </div>

                  {/* Quick multi-provider strip (All 9 OAuth providers) */}
                  <div className="pt-2 space-y-2.5">
                    <div style={{ '--stagger-index': 6 } as React.CSSProperties} className="clsend-field-enter flex items-center gap-2.5">
                      <div className="flex-1 border-t border-slate-800" />
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider font-mono whitespace-nowrap">
                        {pick('Hoặc đăng nhập bằng', 'Or continue with', '或通过以下方式登录')}
                      </span>
                      <div className="flex-1 border-t border-slate-800" />
                    </div>
                    <OAuthProvidersGrid
                      onSelect={handleSocialLogin}
                      activeLoading={activeSocialLoading}
                      disabled={isLoading}
                      figmaPendingTooltip={pick(
                        'Figma (Đang chờ duyệt Public cho người dùng bên ngoài)',
                        'Figma (Pending Public approval for external users)',
                        'Figma（正在等待公开审核）'
                      )}
                    />

                    {/* Bar button: Đăng nhập bằng tài khoản khách */}
                    <button
                      id="quick-guest-btn"
                      type="button"
                      onClick={handleGuestLogin}
                      disabled={isLoading}
                      style={{ '--stagger-index': 10 } as React.CSSProperties}
                      className="clsend-btn-pop clsend-chip-interactive w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-950/90 hover:bg-slate-800 text-slate-200 hover:text-emerald-300 font-semibold text-xs border border-slate-800 hover:border-emerald-500/40 disabled:opacity-50 shadow-sm group cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 group-hover:rotate-12 transition-transform" />
                      <span>{pick('Đăng nhập bằng tài khoản khách', 'Sign in with Guest account', '使用访客账号登录')}</span>
                    </button>

                    {/* Tùy chọn đồng bộ Google qua trình duyệt khi cần thiết trên Desktop */}
                    {showBrowserSyncBtn && isDesktopApp && (
                      <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-200 text-xs space-y-2 animate-in fade-in">
                        <div className="flex items-start gap-2">
                          <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
                          <div className="font-semibold text-white">{pick('Đồng bộ Google qua trình duyệt máy tính', 'Sync Google via Desktop Browser', '通过桌面浏览器同步 Google')}</div>
                        </div>
                        <p className="text-slate-300 leading-relaxed text-[11px]">
                          {pick(
                            'Bạn có thể đăng nhập Google qua trình duyệt Chrome/Edge hệ thống để ủy quyền an toàn cho ứng dụng máy tính này:',
                            'You can sign in to Google via your system Chrome/Edge browser to securely authorize this desktop app:',
                            '您可以通过系统 Chrome/Edge 浏览器登录 Google，以安全授权此桌面应用：'
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={handleDesktopBrowserSync}
                          disabled={isGoogleLoading}
                          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs shadow-md transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{isGoogleLoading ? pick('Đang mở trình duyệt...', 'Opening browser...', '正在打开浏览器...') : pick('Mở trình duyệt để đồng bộ tài khoản Google', 'Open browser to sync Google account', '打开浏览器以同步 Google 账号')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </form>
              )}

              {/* Form Đăng Ký */}
              {accountSubMode === 'register' && (
                <div
                  key="auth-register-form"
                  className={`space-y-3 ${authDirection === 'right' ? 'clsend-auth-slide-right' : 'clsend-auth-slide-left'}`}
                >
                  {/* Register Method Toggle: Tài khoản ClSend vs Email + Mật khẩu */}
                  {!pendingEmailConfirmAddress && (
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          resetFormErrors();
                          setRegisterMethod('account');
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          registerMethod === 'account'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{pick('Tài khoản ClSend', 'Username', '用户名注册')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resetFormErrors();
                          setRegisterMethod('email');
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          registerMethod === 'email'
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            : 'text-slate-400 hover:text-white border border-transparent'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{pick('Email + Mật khẩu', 'Email + Password', '邮箱 + 密码')}</span>
                      </button>
                    </div>
                  )}

                  {pendingEmailConfirmAddress ? (
                    <form onSubmit={handleVerifySignupOtp} className="space-y-3">
                      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                        <div className="text-[11px] text-slate-400">
                          {pick('Xác nhận đăng ký Email:', 'Confirm Email Sign-Up:', '确认注册邮箱：')}
                        </div>
                        <div className="text-xs font-bold text-white truncate">{pendingEmailConfirmAddress}</div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-200 mb-1">
                          {pick('Mã OTP trong email (hoặc bấm link trong hộp thư)', 'Email OTP code (or click link in inbox)', '邮箱验证码（或点击邮件链接）')}
                        </label>
                        <input
                          type="text"
                          value={registerEmailOtp}
                          onChange={(e) => setRegisterEmailOtp(e.target.value.replace(/\s+/g, '').slice(0, 10))}
                          placeholder={pick('Nhập mã OTP 6-8 ký tự', 'Enter 6-8 digit OTP', '输入 6-8 位验证码')}
                          className="smooth-input min-h-[44px] w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm font-mono tracking-widest text-emerald-300 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingEmailConfirmAddress(null);
                            setRegisterEmailOtp('');
                            resetFormErrors();
                          }}
                          className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                        >
                          {pick('Quay lại', 'Back', '返回')}
                        </button>
                        <button
                          type="submit"
                          disabled={isLoading || registerEmailOtp.trim().length < 4}
                          className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                        >
                          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                          <span>{pick('Xác nhận & Đăng nhập', 'Verify & Sign In', '验证并登录')}</span>
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleRegisterSubmit} className="space-y-3">
                      {registerMethod === 'email' ? (
                        <>
                          <div>
                            <label className="block text-xs font-semibold text-slate-200 mb-1">
                              {pick('Địa chỉ Email', 'Email Address', '电子邮箱')}
                            </label>
                            <div className="relative">
                              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="example@gmail.com"
                                className="smooth-input min-h-[44px] w-full pl-9 pr-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-200 mb-1">
                              {pick('Tên hiển thị (Tùy chọn)', 'Display Name (Optional)', '显示名称（可选）')}
                            </label>
                            <div className="relative">
                              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder={pick('Tên bạn muốn hiển thị', 'Your display name', '您想显示的名称')}
                                className="smooth-input min-h-[44px] w-full pl-9 pr-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Mật khẩu', 'Password', '密码')}
                              </label>
                              <input
                                type={showPassword ? 'text' : 'password'}
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder={pick('Tối thiểu 6 ký tự', 'At least 6 characters', '至少 6 个字符')}
                                className="smooth-input min-h-[44px] w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Xác nhận mật khẩu', 'Confirm password', '确认密码')}
                              </label>
                              <input
                                type={showConfirmPassword ? 'text' : 'password'}
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder={pick('Nhập lại mật khẩu', 'Re-enter password', '再次输入密码')}
                                className="smooth-input min-h-[44px] w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ '--stagger-index': 1 } as React.CSSProperties} className="clsend-field-enter">
                            <label className="block text-xs font-semibold text-slate-200 mb-1">
                              {pick('Tên tài khoản mới', 'New username', '新用户名')}
                            </label>
                            <div className="relative">
                              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                              <input
                                id="reg-input-username"
                                type="text"
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                placeholder={pick('Tối thiểu 3 ký tự', 'At least 3 characters', '至少 3 个字符')}
                                className="smooth-input min-h-[44px] w-full pl-9 pr-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div style={{ '--stagger-index': 2 } as React.CSSProperties} className="clsend-field-enter">
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Mật khẩu', 'Password', '密码')}
                              </label>
                              <input
                                type={showPassword ? 'text' : 'password'}
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder={pick('Tối thiểu 6 ký tự', 'At least 6 characters', '至少 6 个字符')}
                                className="smooth-input min-h-[44px] w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div style={{ '--stagger-index': 3 } as React.CSSProperties} className="clsend-field-enter">
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Xác nhận mật khẩu', 'Confirm password', '确认密码')}
                              </label>
                              <input
                                type={showConfirmPassword ? 'text' : 'password'}
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder={pick('Nhập lại mật khẩu', 'Re-enter password', '再次输入密码')}
                                className="smooth-input min-h-[44px] w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          {/* Email & Số điện thoại liên kết (Tùy chọn) */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div style={{ '--stagger-index': 4 } as React.CSSProperties} className="clsend-field-enter">
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Email (Tùy chọn)', 'Email (Optional)', '邮箱（可选）')}
                              </label>
                              <input
                                id="reg-input-email"
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="example@gmail.com"
                                className="smooth-input min-h-[44px] w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div style={{ '--stagger-index': 5 } as React.CSSProperties} className="clsend-field-enter">
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Số điện thoại (Tùy chọn)', 'Phone Number (Optional)', '手机号（可选）')}
                              </label>
                              <input
                                id="reg-input-phone"
                                type="tel"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="09xx xxx xxx"
                                className="smooth-input min-h-[44px] w-full px-3 py-2 bg-slate-950/80 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          {/* Ngày sinh & Giới tính */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div style={{ '--stagger-index': 6 } as React.CSSProperties} className="clsend-field-enter">
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Ngày sinh (Tùy chọn)', 'Date of Birth (Optional)', '出生日期（可选）')}
                              </label>
                              <button
                                type="button"
                                onClick={() => setShowWheelDatePicker(true)}
                                className="clsend-chip-interactive min-h-[44px] w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs sm:text-sm text-left text-slate-300 hover:text-white flex items-center justify-between cursor-pointer"
                              >
                                <span>{dob || pick('Chọn ngày sinh', 'Select date of birth', '选择出生日期')}</span>
                                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              </button>
                            </div>

                            <div style={{ '--stagger-index': 7 } as React.CSSProperties} className="clsend-field-enter">
                              <label className="block text-xs font-semibold text-slate-200 mb-1">
                                {pick('Giới tính (Tùy chọn)', 'Gender (Optional)', '性别（可选）')}
                              </label>
                              <div className="grid grid-cols-3 gap-1">
                                {(['Nam', 'Nữ', 'Không Muốn Trả Lời'] as GenderOption[]).map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setGender(opt)}
                                    className={`clsend-chip-interactive min-h-[44px] py-1.5 px-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                      gender === opt
                                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    {opt === 'Nam'
                                      ? pick('Nam', 'Male', '男')
                                      : opt === 'Nữ'
                                      ? pick('Nữ', 'Female', '女')
                                      : pick('Khác', 'Other', '其他')}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </>
                      )}

                      <button
                        id="submit-register-btn"
                        type="submit"
                        disabled={isLoading}
                        style={{ '--stagger-index': 8 } as React.CSSProperties}
                        className="clsend-btn-pop clsend-chip-interactive w-full min-h-[46px] mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                            <span>{pick('Đang tạo tài khoản...', 'Creating account...', '正在创建账号...')}</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-4 h-4 stroke-[2.25]" />
                            <span>
                              {registerMethod === 'email'
                                ? pick('Đăng Ký Bằng Email', 'Sign Up with Email', '使用邮箱注册')
                                : pick('Đăng Ký Tài Khoản', 'Create Account', '注册账号')}
                            </span>
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
        </div>

        {/* Footer info & quick links */}
        <div style={{ '--stagger-index': 9 } as React.CSSProperties} className="clsend-pop-in mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500 text-center">
          <span>{pick('ClSend Relay · E2EE · Đa nền tảng', 'ClSend Relay · E2EE · Cross-Platform', 'ClSend Relay · E2EE · 多平台')}</span>
          {onOpenRules && (
            <>
              <span className="text-slate-700">·</span>
              <button
                type="button"
                onClick={onOpenRules}
                className="inline-flex items-center gap-1 text-emerald-400/90 hover:text-emerald-300 font-medium cursor-pointer"
              >
                <ShieldCheck className="w-3 h-3" />
                <span>{pick('Nội quy & Bảo mật', 'Rules & Privacy', '规则与隐私')}</span>
              </button>
            </>
          )}
          {onOpenBugsPage && (
            <>
              <span className="text-slate-700">·</span>
              <button
                type="button"
                onClick={onOpenBugsPage}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-300 font-medium cursor-pointer"
              >
                <Bug className="w-3 h-3" />
                <span>{pick('Báo lỗi & DEV', 'Bugs & DEV', '缺陷反馈')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Quick Sign-In QR + Code Frame Modal */}
      <QuickLoginModal
        isOpen={isQuickLoginModalOpen}
        onClose={() => setIsQuickLoginModalOpen(false)}
      />

      {/* Email OTP Sign-In Modal */}
      <EmailOtpLoginModal
        isOpen={isEmailOtpModalOpen}
        onClose={() => setIsEmailOtpModalOpen(false)}
        requiredUsername={username.trim()}
      />

      {/* Date Picker Wheel Modal */}
      {showWheelDatePicker && (
        <CompactWheelDatePicker
          value={dob}
          onClose={() => setShowWheelDatePicker(false)}
          onSave={(selected: string) => {
            setDob(selected);
            setShowWheelDatePicker(false);
          }}
        />
      )}
    </div>
  );
};
