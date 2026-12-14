import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  UserPlus,
  LogIn,
  ArrowLeft,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  Users,
  Sparkles,
  QrCode,
  KeyRound,
  User,
  Lock,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { SavedAccountEntry } from '../../utils/savedAccounts';
import { showGlobalToast } from '../../utils/toast';
import { AuthProviderType } from '../../types';

interface AccountSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenQuickLoginApprover?: () => void;
}

type ModalMode = 'list' | 'add_choice' | 'login' | 'register';

export const AccountSwitcherModal: React.FC<AccountSwitcherModalProps> = ({
  isOpen,
  onClose,
  onOpenQuickLoginApprover,
}) => {
  const {
    currentUser,
    savedAccounts,
    switchToSavedAccount,
    removeSavedAccount,
    loginWithAccount,
    registerWithAccount,
    loginWithGoogle,
    loginWithFacebook,
    loginWithGithub,
    loginAsGuest,
    pendingCredentialLink,
    confirmPendingCredentialLink,
    clearPendingCredentialLink,
    settings,
  } = useAuth();
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [mode, setMode] = useState<ModalMode>('list');
  const [switchingUid, setSwitchingUid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Login / Register form states
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeSocialLoading, setActiveSocialLoading] = useState<'google' | 'facebook' | 'github' | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode('list');
      setErrorMsg(null);
      setSwitchingUid(null);
      setIsSubmitting(false);
      setActiveSocialLoading(null);
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      setEmail('');
      setPhone('');
      setShowPassword(false);
      clearPendingCredentialLink();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  // Keep active account at the top, followed by recently used saved accounts
  const sortedAccounts = useMemo(() => {
    const activeUid = currentUser?.uid;
    return [...savedAccounts].sort((a, b) => {
      if (a.uid === activeUid && b.uid !== activeUid) return -1;
      if (b.uid === activeUid && a.uid !== activeUid) return 1;
      return new Date(b.lastUsedAt || 0).getTime() - new Date(a.lastUsedAt || 0).getTime();
    });
  }, [savedAccounts, currentUser?.uid]);

  if (!isOpen || typeof document === 'undefined') return null;

  const getProviderLabel = (provider?: AuthProviderType): string => {
    switch (provider) {
      case 'google':
        return 'Google';
      case 'facebook':
        return 'Facebook';
      case 'github':
        return 'GitHub';
      case 'guest':
        return pick('Khách', 'Guest', '访客');
      case 'sync':
        return pick('Đồng bộ nhanh', 'Quick Sync', '快速同步');
      default:
        return 'ClSend';
    }
  };

  const getAccountSubtitle = (acc: SavedAccountEntry): string => {
    if (acc.username && acc.username !== acc.displayName) {
      return `@${acc.username}`;
    }
    if (acc.linkedEmail) return acc.linkedEmail;
    if (acc.email && !acc.email.includes('@cloudsend.local')) return acc.email;
    if (acc.linkedPhone || acc.phone) return acc.linkedPhone || acc.phone || '';
    return getProviderLabel(acc.authProvider);
  };

  const handleSelectSavedAccount = async (acc: SavedAccountEntry) => {
    if (acc.uid === currentUser?.uid) {
      onClose();
      return;
    }
    setErrorMsg(null);
    setSwitchingUid(acc.uid);
    try {
      await switchToSavedAccount(acc.uid);
      showGlobalToast(
        pick('Đã chuyển sang tài khoản {name}', 'Switched to {name}', '已切换到账号 {name}').replace(
          '{name}',
          acc.displayName
        ),
        'success'
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick('Không thể chuyển sang tài khoản này. Vui lòng thử lại.', 'Could not switch to this account.', '无法切换到此账号。')
      );
    } finally {
      setSwitchingUid(null);
    }
  };

  const handleRemoveSaved = (e: React.MouseEvent, acc: SavedAccountEntry) => {
    e.stopPropagation();
    if (acc.uid === currentUser?.uid) return;
    removeSavedAccount(acc.uid);
    showGlobalToast(
      pick('Đã gỡ {name} khỏi danh sách chuyển nhanh', 'Removed {name} from quick switch list', '已从快速切换列表移除 {name}').replace(
        '{name}',
        acc.displayName
      ),
      'info'
    );
  };

  const handleLoginExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!username.trim()) {
      setErrorMsg(pick('Vui lòng nhập tên tài khoản, Email hoặc SĐT.', 'Please enter username, email or phone.', '请输入用户名、邮箱或手机号。'));
      return;
    }
    if (!password) {
      setErrorMsg(pick('Vui lòng nhập mật khẩu.', 'Please enter password.', '请输入密码。'));
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithAccount(username.trim(), password);
      showGlobalToast(pick('Đã thêm và chuyển sang tài khoản mới!', 'Signed in and switched account!', '已登录并切换账号！'), 'success');
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick('Tên tài khoản hoặc mật khẩu không chính xác.', 'Incorrect username or password.', '用户名或密码不正确。')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateNewAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanUsername = username.trim();
    if (cleanUsername.length < 3) {
      setErrorMsg(pick('Tên tài khoản phải có ít nhất 3 ký tự.', 'Username must be at least 3 characters.', '用户名至少需要 3 个字符。'));
      return;
    }
    if (password.length < 6) {
      setErrorMsg(pick('Mật khẩu phải có tối thiểu 6 ký tự.', 'Password must be at least 6 characters.', '密码至少需要 6 个字符。'));
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(pick('Mật khẩu xác nhận không khớp.', 'Confirm password does not match.', '两次输入的密码不一致。'));
      return;
    }

    setIsSubmitting(true);
    try {
      await registerWithAccount({
        username: cleanUsername,
        pass: password,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        deviceName: settings.deviceName,
      });
      showGlobalToast(pick('Tạo tài khoản mới thành công!', 'New account created!', '新账号创建成功！'), 'success');
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick('Không thể tạo tài khoản mới lúc này.', 'Could not create new account right now.', '暂时无法创建新账号。')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSocialSwitch = async (provider: 'google' | 'facebook' | 'github') => {
    setErrorMsg(null);
    clearPendingCredentialLink();
    setIsSubmitting(true);
    setActiveSocialLoading(provider);
    try {
      if (provider === 'google') await loginWithGoogle();
      else if (provider === 'facebook') await loginWithFacebook();
      else await loginWithGithub();
      showGlobalToast(pick('Đã đăng nhập và lưu vào danh sách đổi nhanh!', 'Signed in and added to quick switcher!', '已登录并加入快速切换列表！'), 'success');
      onClose();
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user' && err?.code !== 'auth/cancelled-popup-request') {
        setErrorMsg(
          err?.message ||
            pick('Không thể đăng nhập bằng phương thức này.', 'Could not sign in with this provider.', '无法通过此方式登录。')
        );
      }
    } finally {
      setIsSubmitting(false);
      setActiveSocialLoading(null);
    }
  };

  const handleGuestSwitch = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await loginAsGuest(undefined, settings.deviceName);
      showGlobalToast(pick('Đã chuyển sang phiên Khách', 'Switched to Guest session', '已切换至访客会话'), 'success');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || pick('Không thể tạo tài khoản khách.', 'Could not create guest session.', '无法创建访客会话。'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmLink = async (existingProvider: 'google' | 'facebook' | 'github') => {
    setErrorMsg(null);
    setIsSubmitting(true);
    setActiveSocialLoading(existingProvider);
    try {
      await confirmPendingCredentialLink(existingProvider);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || pick('Không thể liên kết tài khoản.', 'Unable to link accounts.', '无法关联账号。'));
    } finally {
      setIsSubmitting(false);
      setActiveSocialLoading(null);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] flex flex-col bg-slate-900 border border-slate-700/90 rounded-3xl shadow-2xl overflow-hidden text-slate-100 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle top accent glow */}
        <div className="absolute -top-12 right-0 w-44 h-44 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0 relative z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode !== 'list' ? (
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'add_choice' ? 'list' : 'add_choice');
                  setErrorMsg(null);
                  clearPendingCredentialLink();
                }}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
                title={pick('Quay lại', 'Back', '返回')}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                {mode === 'list'
                  ? pick('Đổi tài khoản', 'Switch Account', '切换账号')
                  : mode === 'add_choice'
                  ? pick('Thêm tài khoản', 'Add Account', '添加账号')
                  : mode === 'register'
                  ? pick('Tạo tài khoản mới', 'Create New Account', '创建新账号')
                  : pick('Đăng nhập tài khoản hiện có', 'Sign In to Existing Account', '登录已有账号')}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {mode === 'list'
                  ? pick('Thêm hoặc chuyển nhanh tài khoản không cần đăng xuất', 'Switch or add accounts without signing out', '无需退出即可添加或快速切换账号')
                  : mode === 'add_choice'
                  ? pick('Chọn cách thêm tài khoản vào trình chuyển nhanh', 'Choose how to add an account', '选择添加账号的方式')
                  : mode === 'register'
                  ? pick('Tài khoản hiện tại vẫn được giữ trong danh sách', 'Your current account stays saved in the list', '当前账号仍会保留在列表中')
                  : pick('Thêm tài khoản vào trình chuyển nhanh', 'Add another account to your quick switcher', '将另一个账号添加到快速切换器')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label={pick('Đóng', 'Close', '关闭')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 relative z-10">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs space-y-2 animate-in fade-in">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
              {pendingCredentialLink && (
                <div className="pl-6 flex flex-wrap gap-2">
                  {pendingCredentialLink.providerLabel !== 'Google' && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleConfirmLink('google')}
                      className="px-2.5 py-1 rounded-lg bg-white text-slate-900 text-[11px] font-bold cursor-pointer"
                    >
                      {pick(`Gộp với Google`, `Link with Google`, `与 Google 关联`)}
                    </button>
                  )}
                  {pendingCredentialLink.providerLabel !== 'GitHub' && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleConfirmLink('github')}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-white border border-slate-600 text-[11px] font-semibold cursor-pointer"
                    >
                      {pick(`Gộp với GitHub`, `Link with GitHub`, `与 GitHub 关联`)}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MAIN MODE: SINGLE "THÊM TÀI KHOẢN" BUTTON + SAVED ACCOUNTS LIST BELOW */}
          {mode === 'list' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('add_choice');
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-950/50 border border-emerald-400/30 transition-all active:scale-[0.99] cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>{pick('Thêm tài khoản', 'Add Account', '添加账号')}</span>
              </button>

              {/* Saved Accounts List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {pick('Các tài khoản đã thêm ({n})', 'Saved Accounts ({n})', '已添加的账号 ({n})').replace(
                      '{n}',
                      String(sortedAccounts.length)
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {pick('Nhấn để chuyển nhanh', 'Tap to switch', '点击快速切换')}
                  </span>
                </div>

                {sortedAccounts.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400">
                    {pick('Chưa có tài khoản nào được lưu trên trình duyệt này.', 'No saved accounts on this browser yet.', '此浏览器暂无保存的账号。')}
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                    {sortedAccounts.map((acc) => {
                      const isActive = acc.uid === currentUser?.uid;
                      const isBusy = switchingUid === acc.uid;
                      return (
                        <div
                          key={acc.uid}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleSelectSavedAccount(acc)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectSavedAccount(acc);
                            }
                          }}
                          className={`w-full p-2.5 rounded-2xl border flex items-center justify-between gap-2.5 transition-all cursor-pointer group ${
                            isActive
                              ? 'bg-emerald-500/12 border-emerald-500/45 shadow-sm'
                              : 'bg-slate-950/70 hover:bg-slate-800/90 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0 overflow-hidden border border-white/10"
                              style={{ backgroundColor: acc.avatarColor || '#10B981' }}
                            >
                              {acc.photoURL ? (
                                <img src={acc.photoURL} alt={acc.displayName} className="w-full h-full object-cover" />
                              ) : (
                                (acc.displayName || 'U').charAt(0).toUpperCase()
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-bold text-white truncate">{acc.displayName}</span>
                                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                                  {getProviderLabel(acc.authProvider)}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                {getAccountSubtitle(acc)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                            ) : isActive ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                                <Check className="w-3 h-3 stroke-[2.5]" />
                                {pick('Đang dùng', 'Active', '当前')}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => handleRemoveSaved(e, acc)}
                                title={pick('Gỡ khỏi danh sách', 'Remove from list', '从列表移除')}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Shortcut to approve Quick Sign-In */}
              {onOpenQuickLoginApprover && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenQuickLoginApprover();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-sky-300 hover:text-sky-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 text-sky-400" />
                  <span>{pick('Đăng nhập nhanh', 'Quick Sign-In', '快速登录')}</span>
                </button>
              )}
            </>
          )}

          {/* ADD ACCOUNT CHOICE MODE */}
          {mode === 'add_choice' && (
            <div className="space-y-3 animate-in fade-in duration-150">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('login');
                }}
                className="w-full p-3.5 rounded-2xl bg-slate-950/85 hover:bg-slate-800/90 border border-slate-800 hover:border-sky-500/45 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                    <LogIn className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white">
                      {pick('Đăng nhập bằng tài khoản hiện có', 'Sign in with existing account', '使用已有账号登录')}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {pick('Nhập tên tài khoản, Email hoặc SĐT đã đăng ký', 'Use your existing username, email or phone', '使用已有用户名、邮箱或手机号')}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('register');
                }}
                className="w-full p-3.5 rounded-2xl bg-slate-950/85 hover:bg-slate-800/90 border border-slate-800 hover:border-emerald-500/45 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white">
                      {pick('Tạo tài khoản mới', 'Create new account', '创建新账号')}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {pick('Đăng ký tài khoản ClSend mới hoàn toàn', 'Register a brand new ClSend account', '注册全新 ClSend 账号')}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white shrink-0" />
              </button>

              <div className="flex items-center gap-2 pt-1">
                <div className="flex-1 border-t border-slate-800" />
                <span className="text-[10px] text-slate-500 uppercase font-mono">
                  {pick('Hoặc thêm nhanh bằng', 'Or quick add with', '或快速添加')}
                </span>
                <div className="flex-1 border-t border-slate-800" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSocialSwitch('google')}
                  className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {activeSocialLoading === 'google' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <span>Google</span>}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSocialSwitch('facebook')}
                  className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-[#1877F2]/15 border border-slate-800 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {activeSocialLoading === 'facebook' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1877F2]" /> : <span>Facebook</span>}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSocialSwitch('github')}
                  className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {activeSocialLoading === 'github' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-white" /> : <span>GitHub</span>}
                </button>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleGuestSwitch}
                className="w-full py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Dùng tài khoản Khách', 'Guest account', '访客账号')}</span>
              </button>
            </div>
          )}

          {/* LOGIN EXISTING ACCOUNT MODE */}
          {mode === 'login' && (
            <div className="space-y-3.5 animate-in fade-in duration-150">
              <form onSubmit={handleLoginExisting} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    {pick('Tên tài khoản, Email hoặc SĐT', 'Username, Email or Phone', '用户名、邮箱或手机号')}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={pick('Nhập tên tài khoản, email hoặc SĐT', 'Enter username, email or phone', '输入用户名、邮箱或手机号')}
                      className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    {pick('Mật khẩu', 'Password', '密码')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={pick('Nhập mật khẩu', 'Enter password', '输入密码')}
                      className="w-full pl-9 pr-9 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting && !activeSocialLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>{pick('Đăng nhập & Lưu vào danh sách', 'Sign In & Save Account', '登录并保存账号')}</span>
                </button>
              </form>

              <div className="flex items-center gap-2">
                <div className="flex-1 border-t border-slate-800" />
                <span className="text-[10px] text-slate-500 uppercase font-mono">
                  {pick('Hoặc', 'Or', '或')}
                </span>
                <div className="flex-1 border-t border-slate-800" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSocialSwitch('google')}
                  className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {activeSocialLoading === 'google' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" /> : <span>Google</span>}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSocialSwitch('facebook')}
                  className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-[#1877F2]/15 border border-slate-800 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {activeSocialLoading === 'facebook' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1877F2]" /> : <span>Facebook</span>}
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSocialSwitch('github')}
                  className="py-2 px-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  {activeSocialLoading === 'github' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-white" /> : <span>GitHub</span>}
                </button>
              </div>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleGuestSwitch}
                className="w-full py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Dùng tài khoản Khách', 'Guest account', '访客账号')}</span>
              </button>
            </div>
          )}

          {/* CREATE NEW ACCOUNT MODE */}
          {mode === 'register' && (
            <form onSubmit={handleCreateNewAccount} className="space-y-3 animate-in fade-in duration-150">
              <div>
                <label className="block text-xs font-semibold text-slate-200 mb-1">
                  {pick('Tên tài khoản mới', 'New username', '新用户名')}
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={pick('Tối thiểu 3 ký tự', 'At least 3 characters', '至少 3 个字符')}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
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
                    placeholder={pick('Tối thiểu 6 ký tự', 'Min 6 chars', '至少 6 位')}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    {pick('Xác nhận mật khẩu', 'Confirm password', '确认密码')}
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={pick('Nhập lại mật khẩu', 'Re-enter', '再次输入')}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    {pick('Email (Tùy chọn)', 'Email (Optional)', '邮箱（可选）')}
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    {pick('SĐT (Tùy chọn)', 'Phone (Optional)', '手机号（可选）')}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09xx xxx xxx"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>{pick('Tạo tài khoản & Chuyển sang ngay', 'Create Account & Switch Now', '创建并立即切换')}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
