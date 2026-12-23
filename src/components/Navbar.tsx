import React from 'react';
import { useAuth } from '../context/AuthContext';
import { CloudSendLogo } from './CloudSendLogo';
import { 
  Send, 
  Download, 
  MessagesSquare, 
  Cloud,
  Settings, 
  Laptop, 
  Smartphone, 
  Monitor, 
  Tablet, 
  Globe, 
  Radio,
  ExternalLink,
  Database,
  Tv,
  Scale,
  Palette,
  Sparkles,
  Users,
  LogOut,
  Check,
  ChevronLeft,
  Bug,
  QrCode
} from 'lucide-react';
import { AccountSwitcherModal } from './auth/AccountSwitcherModal';
import { isDevUser } from '../utils/devModeration';
import { useLogoDevUnlock } from '../utils/localDevMode';
import { useLanguage, LanguageCode, pickLang } from '../context/LanguageContext';
import { openSafeExternalTab } from '../utils/fileDownload';
import { useAnimatedUnmount } from './AnimatedPresence';

interface NavbarProps {
  activeTab: 'send' | 'receive' | 'chat' | 'drive';
  setActiveTab: (tab: 'send' | 'receive' | 'chat' | 'drive') => void;
  onOpenSettings: () => void;
  onOpenRules?: () => void;
  onOpenBugsPage?: () => void;
  onOpenDevConsole?: () => void;
  onOpenDevPage?: () => void;
  onToggleViewMode?: () => void;
  incomingCount?: number;
  unreadMessagesCount?: number;
  onResetUnreadChat?: () => void;
  onOpenDesignStudio?: () => void;
  onOpenQuickLogin?: () => void;
}

const NavbarComponent: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenSettings,
  onOpenRules,
  onOpenBugsPage,
  onOpenDevConsole,
  onOpenDevPage,
  onToggleViewMode,
  incomingCount = 0,
  unreadMessagesCount = 0,
  onResetUnreadChat,
  onOpenDesignStudio,
  onOpenQuickLogin,
}) => {
  const { currentUser, settings, userProfile, logout } = useAuth();
  const { currentLang, setLanguage, t, languages } = useLanguage();
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = React.useState(false);
  const [isLangSubMenuOpen, setIsLangSubMenuOpen] = React.useState(false);
  const [isAccountSwitcherOpen, setIsAccountSwitcherOpen] = React.useState(false);
  const avatarMenuAnim = useAnimatedUnmount(isAvatarMenuOpen, 150);
  const langSubMenuAnim = useAnimatedUnmount(isLangSubMenuOpen, 145);
  const langHoverCloseTimerRef = React.useRef<number | null>(null);
  const langOpenedViaHoverRef = React.useRef(false);
  const isDev = isDevUser(currentUser?.email);
  const handleLogoTap = useLogoDevUnlock(isDev);

  const navContainerRef = React.useRef<HTMLElement | null>(null);
  const tabButtonRefs = React.useRef<Record<'send' | 'receive' | 'chat' | 'drive', HTMLButtonElement | null>>({
    send: null,
    receive: null,
    chat: null,
    drive: null,
  });
  const [navPill, setNavPill] = React.useState<{ x: number; width: number; ready: boolean }>({
    x: 0,
    width: 0,
    ready: false,
  });

  const updateNavPill = React.useCallback(() => {
    const btn = tabButtonRefs.current[activeTab];
    const container = navContainerRef.current;
    if (!btn || !container || btn.offsetWidth <= 0) return;
    setNavPill({
      x: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [activeTab]);

  React.useLayoutEffect(() => {
    updateNavPill();
  }, [updateNavPill, currentLang, incomingCount, unreadMessagesCount]);

  React.useEffect(() => {
    const container = navContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => updateNavPill());
    ro.observe(container);
    return () => ro.disconnect();
  }, [updateNavPill]);

  const clearLangHoverTimer = React.useCallback(() => {
    if (langHoverCloseTimerRef.current !== null) {
      window.clearTimeout(langHoverCloseTimerRef.current);
      langHoverCloseTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => clearLangHoverTimer();
  }, [clearLangHoverTimer]);

  React.useEffect(() => {
    if (!isAvatarMenuOpen) {
      clearLangHoverTimer();
      langOpenedViaHoverRef.current = false;
      setIsLangSubMenuOpen(false);
    }
  }, [isAvatarMenuOpen, clearLangHoverTimer]);

  const handleLangMouseEnter = () => {
    clearLangHoverTimer();
    if (!isLangSubMenuOpen) {
      langOpenedViaHoverRef.current = true;
      setIsLangSubMenuOpen(true);
    }
  };

  const handleLangMouseLeave = () => {
    clearLangHoverTimer();
    langHoverCloseTimerRef.current = window.setTimeout(() => {
      if (langOpenedViaHoverRef.current) {
        langOpenedViaHoverRef.current = false;
        setIsLangSubMenuOpen(false);
      }
    }, 170);
  };

  const handleSelectLanguage = (langCode: LanguageCode) => {
    clearLangHoverTimer();
    langOpenedViaHoverRef.current = false;
    setLanguage(langCode);
    setIsLangSubMenuOpen(false);
    setIsAvatarMenuOpen(false);
  };

  const activeAvatarUrl = settings.customAvatarUrl || userProfile?.customAvatarUrl || currentUser?.photoURL;

  const getDeviceIcon = () => {
    switch (settings.deviceType) {
      case 'mobile': return <Smartphone className="w-4 h-4" />;
      case 'tablet': return <Tablet className="w-4 h-4" />;
      case 'desktop': return <Monitor className="w-4 h-4" />;
      case 'tv': return <Tv className="w-4 h-4 text-emerald-400 animate-pulse" />;
      default: return <Laptop className="w-4 h-4" />;
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-slate-900 border-b border-slate-800 shadow-md">
      <div className="w-full px-2.5 sm:px-4 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* === GÓC BÊN TRÁI: Logo + Tên + Cụm Tab chuyển đổi === */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          {/* Logo and Brand */}
          <div
            className="flex items-center gap-2 sm:gap-2.5 cursor-pointer shrink-0 select-none"
            onClick={() => {
              setActiveTab('send');
              handleLogoTap();
            }}
          >
            <div className="relative group">
              <CloudSendLogo className="w-8 h-8 sm:w-9 sm:h-9 shadow-lg shadow-emerald-500/10 rounded-xl transition-transform group-hover:scale-105" size={36} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-bold text-white text-sm sm:text-base tracking-tight m-0 p-0 inline-block leading-none">ClSend</h1>
                <span className="hidden sm:inline-flex items-center gap-1 text-[9px] font-mono font-medium px-1.5 py-0.2 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Radio className="w-2 h-2 animate-pulse" />
                  Relay
                </span>
              </div>
              <p className="text-[10px] text-slate-400 truncate hidden xl:block">
                {t('nav.subtitle')}
              </p>
            </div>
          </div>

          {/* Navigation Tabs (Gửi / Nhận / Phòng Chat / Kho Cloud) with sliding pill indicator */}
          <nav
            ref={navContainerRef}
            className="hidden md:flex relative items-center p-1 bg-slate-950/70 border border-slate-800 rounded-xl shrink-0"
          >
            {navPill.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-0 rounded-lg bg-emerald-700 shadow-sm shadow-emerald-700/30 transition-[transform,width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none"
                style={{
                  width: `${navPill.width}px`,
                  transform: `translate3d(${navPill.x}px, 0, 0)`,
                }}
              />
            )}

            <button
              ref={(el) => { tabButtonRefs.current.send = el; }}
              id="nav-send-tab"
              type="button"
              onClick={() => setActiveTab('send')}
              className={`group clsend-nav-item relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                activeTab === 'send'
                  ? (navPill.ready ? 'text-white' : 'bg-emerald-700 text-white shadow-sm shadow-emerald-700/25')
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Send className={`w-3.5 h-3.5 transition-transform duration-150 ${activeTab === 'send' ? 'scale-105' : 'group-hover:-translate-y-0.5'}`} />
              <span>{t('nav.send')}</span>
            </button>

            <button
              ref={(el) => { tabButtonRefs.current.receive = el; }}
              id="nav-receive-tab"
              type="button"
              onClick={() => setActiveTab('receive')}
              className={`group clsend-nav-item relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                activeTab === 'receive'
                  ? (navPill.ready ? 'text-white' : 'bg-emerald-700 text-white shadow-sm shadow-emerald-700/25')
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Download className={`w-3.5 h-3.5 transition-transform duration-150 ${activeTab === 'receive' ? 'scale-105' : 'group-hover:translate-y-0.5'}`} />
              <span>{t('nav.receive')}</span>
              {incomingCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 font-bold text-[10px] flex items-center justify-center animate-in zoom-in-90 duration-150 tabular-nums">
                  {incomingCount}
                </span>
              )}
            </button>

            <button
              ref={(el) => { tabButtonRefs.current.chat = el; }}
              id="nav-chat-tab"
              type="button"
              onClick={() => {
                setActiveTab('chat');
                onResetUnreadChat?.();
              }}
              className={`group clsend-nav-item relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                activeTab === 'chat'
                  ? (navPill.ready ? 'text-white' : 'bg-emerald-700 text-white shadow-sm shadow-emerald-700/25')
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <div className="relative">
                <MessagesSquare className={`w-3.5 h-3.5 transition-transform duration-150 ${activeTab === 'chat' ? 'scale-105' : 'group-hover:scale-105'}`} />
                {unreadMessagesCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-slate-950" />
                )}
              </div>
              <span>{t('nav.chat')}</span>
              {unreadMessagesCount > 0 && (
                <span className="px-1.5 py-0.2 min-w-[17px] h-[17px] rounded-full bg-emerald-500 text-slate-950 font-black text-[10px] flex items-center justify-center animate-in zoom-in-90 duration-150 shadow-md border border-emerald-300/40 tabular-nums">
                  {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                </span>
              )}
            </button>

            <button
              ref={(el) => { tabButtonRefs.current.drive = el; }}
              id="nav-drive-tab"
              type="button"
              onClick={() => setActiveTab('drive')}
              className={`group clsend-nav-item relative z-10 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                activeTab === 'drive'
                  ? (navPill.ready ? 'text-white' : 'bg-emerald-700 text-white shadow-sm shadow-emerald-700/25')
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Cloud className={`w-3.5 h-3.5 transition-transform duration-150 ${activeTab === 'drive' ? 'scale-105' : 'group-hover:scale-105'}`} />
              <span>{t('nav.drive')}</span>
            </button>
          </nav>
        </div>

        {/* === GÓC BÊN PHẢI: Thiết bị + Cài đặt + Avatar === */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* TV Mode Quick Status Pill */}
          {(settings.deviceType === 'tv' || settings.tvModeEnabled) && (
            <button
              id="navbar-tv-mode-badge"
              type="button"
              onMouseEnter={() => void import('./SettingsModal')}
              onFocus={() => void import('./SettingsModal')}
              onClick={onOpenSettings}
              title={pickLang(
                currentLang,
                "Chế độ Smart TV đang bật. Nhấn để mở Cài đặt & chỉnh DPI",
                "Smart TV mode is enabled. Click to open Settings & adjust DPI",
                "智能电视模式已开启。点击打开设置并调整 DPI"
              )}
              className="clsend-chip-interactive flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors shadow-sm cursor-pointer"
            >
              <Tv className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">Smart TV</span>
            </button>
          )}

          {/* Current device preview badge */}
          <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs text-slate-300">
            <span className="text-emerald-400">{getDeviceIcon()}</span>
            <span className="font-medium text-white max-w-[120px] truncate">
              {settings.deviceName}
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          </div>

          {/* DATASTORE Direct Button (CHỈ HIỂN THỊ CHO TÀI KHOẢN DEV CHÍNH CHỦ) */}
          {isDev && (
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 bg-emerald-500/15 hover:bg-emerald-500/20 border border-emerald-500/40 rounded-xl p-0.5 shadow-lg shadow-emerald-500/10 transition-colors">
                <button
                  id="open-datastore-btn"
                  type="button"
                  onClick={() => {
                    if (onOpenDevPage) {
                      onOpenDevPage();
                    } else {
                      window.location.href = '/?page=datastore';
                    }
                  }}
                  title={pickLang(currentLang, "Mở TRANG WEB DATASTORE (Dành riêng cho DEV)", "Open DATASTORE WEB PAGE (DEV Only)", "打开 DATASTORE 网页（仅限 DEV）")}
                  aria-label={pickLang(currentLang, "Mở trang Datastore", "Open Datastore", "打开 Datastore")}
                  className="min-h-[28px] min-w-[28px] px-2.5 py-1.5 rounded-lg text-emerald-300 hover:text-white text-xs font-bold transition-colors flex items-center justify-center gap-1"
                >
                  <Database className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">DATASTORE</span>
                </button>
                <button
                  id="open-datastore-tab-btn"
                  type="button"
                  onClick={() => {
                    openSafeExternalTab('/?page=datastore');
                  }}
                  title={pickLang(currentLang, "Mở trang web Datastore trong TAB MỚI riêng biệt", "Open Datastore web page in a NEW TAB", "在新标签页打开 Datastore 网页")}
                  aria-label={pickLang(currentLang, "Mở Datastore trong tab mới", "Open Datastore in a new tab", "在新标签页打开 Datastore")}
                  className="min-h-[28px] min-w-[28px] p-1.5 rounded-lg hover:bg-emerald-500/30 text-emerald-300 hover:text-white border-l border-emerald-500/30 transition-colors flex items-center justify-center"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                </button>
              </div>


            </div>
          )}

                    {/* Design Studio / Khung Thiết Kế Button */}
          {onOpenDesignStudio && (
            <button
              id="open-design-studio-btn"
              type="button"
              onClick={onOpenDesignStudio}
              title={pickLang(
                currentLang,
                "Khung Thiết Kế - Tùy chỉnh avatar, khung viền, nhãn dán & giao diện",
                "Design Studio - Customize avatar, frames, stickers & theme",
                "设计工作室 - 自定义头像、边框、贴纸与主题"
              )}
              className="clsend-chip-interactive flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600/30 to-purple-600/30 hover:from-indigo-600/50 hover:to-purple-600/50 text-indigo-200 hover:text-white border border-indigo-500/40 hover:border-indigo-400 text-xs font-semibold transition-colors shadow-sm group cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5 text-indigo-400 group-hover:rotate-12 transition-transform" />
              <span className="hidden sm:inline">{pickLang(currentLang, "Khung Thiết Kế", "Design Studio", "设计工作室")}</span>
              <Sparkles className="w-3 h-3 text-amber-400" />
            </button>
          )}

          {/* Bug Tracker & Dev Feedback Button */}
          {onOpenBugsPage && (
            <button
              id="open-bugs-navbar-btn"
              type="button"
              onClick={onOpenBugsPage}
              title={pickLang(
                currentLang,
                "Trung tâm Báo lỗi & Phản hồi từ DEV",
                "Bug Tracker & DEV Feedback Center",
                "缺陷反馈与开发者回应中心"
              )}
              className="clsend-chip-interactive flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-750 text-slate-300 hover:text-emerald-300 border border-slate-700/80 hover:border-emerald-500/40 text-xs font-semibold transition-colors shadow-sm group cursor-pointer whitespace-nowrap"
            >
              <Bug className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-105 transition-transform" />
              <span className="hidden lg:inline">{pickLang(currentLang, "Báo lỗi", "Bugs", "反馈")}</span>
            </button>
          )}

          {/* Rules / Nội quy Button */}
          {onOpenRules && (
            <button
              id="open-rules-navbar-btn"
              type="button"
              onClick={onOpenRules}
              title={pickLang(
                currentLang,
                "Bảng Nội Quy & Điều Khoản Sử Dụng (Căn cứ xử lý vi phạm)",
                "Terms of Use & Community Guidelines (Basis for violation handling)",
                "使用条款与社区规范（违规处理依据）"
              )}
              className="clsend-chip-interactive flex items-center gap-1 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-750 text-slate-300 hover:text-amber-400 border border-slate-700/80 hover:border-amber-500/40 text-xs font-semibold transition-colors shadow-sm group cursor-pointer whitespace-nowrap"
            >
              <Scale className="w-3.5 h-3.5 text-amber-400 group-hover:scale-105 transition-transform" />
              <span className="hidden md:inline">{t('nav.rules')}</span>
            </button>
          )}

          {/* User Avatar with Dropdown Menu Popup */}
          <div className="relative">
            <div
              role="button"
              tabIndex={0}
              onMouseEnter={() => void import('./SettingsModal')}
              onClick={() => setIsAvatarMenuOpen(!isAvatarMenuOpen)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsAvatarMenuOpen(!isAvatarMenuOpen); } }}
              title={pickLang(currentLang, "{name} - Nhấn để mở menu", "{name} - Click to open menu", "{name} - 点击打开菜单").replace(
                '{name}',
                userProfile?.displayName || currentUser?.displayName || pickLang(currentLang, 'Tài khoản', 'Account', '账号')
              )}
              className="clsend-chip-interactive w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold cursor-pointer ring-2 ring-emerald-500/40 hover:ring-emerald-400 shadow-md overflow-hidden relative"
              style={{ backgroundColor: settings.avatarColor }}
            >
              <span>
                {(userProfile?.displayName || currentUser?.displayName || currentUser?.email || 'U')[0].toUpperCase()}
              </span>
              {activeAvatarUrl && (
                <img 
                  src={activeAvatarUrl} 
                  alt={userProfile?.displayName || currentUser?.displayName || 'Avatar'} 
                  width={36}
                  height={36}
                  className="absolute inset-0 w-full h-full object-cover z-10" 
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              )}
            </div>

            {/* Popup Dropdown Menu at bottom-left of avatar */}
            {avatarMenuAnim.shouldRender && (
              <>
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={() => {
                    setIsAvatarMenuOpen(false);
                    setIsLangSubMenuOpen(false);
                  }} 
                />
                
                <div className={`${avatarMenuAnim.isClosing ? 'clsend-dropdown-exit' : 'clsend-dropdown-enter'} absolute ltr:right-0 rtl:left-0 top-full mt-2 w-60 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl z-50 p-2 space-y-1`}>
                  <div className="px-3 py-2 border-b border-slate-800 mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-white truncate">
                        {userProfile?.displayName || currentUser?.displayName || currentUser?.email?.split('@')[0] || pickLang(currentLang, 'Tài khoản', 'Account', '账号')}
                      </p>
                      {currentUser?.authProvider && (
                        <span className="shrink-0 text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {currentUser.authProvider === 'account' ? 'ClSend' : currentUser.authProvider}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 truncate mt-0.5">
                      {currentUser?.email || t('nav.connected')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onMouseEnter={() => void import('./SettingsModal')}
                    onFocus={() => void import('./SettingsModal')}
                    onClick={() => {
                      setIsAvatarMenuOpen(false);
                      setIsLangSubMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="clsend-chip-interactive w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-emerald-400" />
                    <span>{t('nav.settings')}</span>
                  </button>

                  {onOpenBugsPage && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAvatarMenuOpen(false);
                        setIsLangSubMenuOpen(false);
                        onOpenBugsPage();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Bug className="w-4 h-4 text-emerald-400" />
                      <span>{pickLang(currentLang, "Báo lỗi & Phản hồi DEV", "Bug Tracker & DEV", "缺陷反馈中心")}</span>
                    </button>
                  )}

                  {onOpenRules && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAvatarMenuOpen(false);
                        setIsLangSubMenuOpen(false);
                        onOpenRules();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Scale className="w-4 h-4 text-teal-400" />
                      <span>{t('nav.terms_rules')}</span>
                    </button>
                  )}

                  {/* Nút Ngôn ngữ: hỗ trợ cả lia chuột (hover) vào nút/bảng lẫn nhấn chuột (click) */}
                  <div
                    className="relative"
                    onMouseEnter={handleLangMouseEnter}
                    onMouseLeave={handleLangMouseLeave}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearLangHoverTimer();
                        if (isLangSubMenuOpen) {
                          if (langOpenedViaHoverRef.current) {
                            // Nếu vừa mở bằng hover rồi người dùng nhấn vào nút -> ghim mở bình thường
                            langOpenedViaHoverRef.current = false;
                            setIsLangSubMenuOpen(true);
                          } else {
                            setIsLangSubMenuOpen(false);
                          }
                        } else {
                          langOpenedViaHoverRef.current = false;
                          setIsLangSubMenuOpen(true);
                        }
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        isLangSubMenuOpen
                          ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                          : 'text-slate-200 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Globe className="w-4 h-4 text-sky-400" />
                        <span>{t('nav.language')}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <span>{languages.find(l => l.code === currentLang)?.flag || '🌐'}</span>
                        <ChevronLeft className={`w-3.5 h-3.5 transition-transform duration-200 ${isLangSubMenuOpen ? 'ltr:rotate-180 rtl:rotate-0' : 'rtl:rotate-180'}`} />
                      </div>
                    </button>

                    {/* Bảng nhỏ bên cạnh chứa ngôn ngữ trên thế giới (pr-2 / pl-2 đóng vai trò cầu nối hover không có khoảng trống chết) */}
                    {langSubMenuAnim.shouldRender && (
                      <div
                        translate="no"
                        onMouseEnter={handleLangMouseEnter}
                        onClick={(e) => e.stopPropagation()}
                        className="notranslate absolute ltr:right-full ltr:pr-2 rtl:left-full rtl:pl-2 top-0 z-50"
                      >
                        <div className={`${langSubMenuAnim.isClosing ? 'clsend-dropdown-exit' : 'clsend-dropdown-enter'} w-56 rounded-2xl bg-slate-900/98 backdrop-blur-xl border border-slate-700 shadow-2xl p-2 space-y-1`}>
                          <div className="px-2.5 py-1 text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 flex items-center justify-between mb-1">
                            <span className="flex items-center gap-1">
                              <Globe className="w-3 h-3 text-sky-400" />
                              {t('nav.world_languages')}
                            </span>
                            <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 tabular-nums">
                              {languages.length}
                            </span>
                          </div>

                          <div className="max-h-64 overflow-y-auto scrollbar-thin space-y-0.5 pr-0.5">
                            {languages.map((lang) => {
                              const isSelected = currentLang === lang.code;
                              return (
                                <button
                                  key={lang.code}
                                  type="button"
                                  onClick={() => handleSelectLanguage(lang.code)}
                                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/40 shadow-sm'
                                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80 font-medium'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="text-base leading-none">{lang.flag}</span>
                                    <span className="truncate">{lang.name}</span>
                                  </div>
                                  {isSelected && (
                                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 stroke-[2.5]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {onOpenQuickLogin && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAvatarMenuOpen(false);
                        setIsLangSubMenuOpen(false);
                        onOpenQuickLogin();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer text-left"
                    >
                      <QrCode className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="truncate">{pickLang(currentLang, 'Đăng nhập nhanh', 'Quick Sign-In', '快速登录')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsAvatarMenuOpen(false);
                      setIsLangSubMenuOpen(false);
                      setIsAccountSwitcherOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-amber-400" />
                    <span>{t('nav.switch_account')}</span>
                  </button>

                  <div className="border-t border-slate-800 my-1 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        setIsAvatarMenuOpen(false);
                        await logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors"
                    >
                      <LogOut className="w-4 h-4 text-rose-400" />
                      <span>{t('nav.logout')}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar - LocalSend native style */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900 border-t border-slate-800 px-3 py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="flex items-center justify-around gap-1 max-w-md mx-auto">
          <button
            id="mobile-nav-send"
            type="button"
            onClick={() => setActiveTab('send')}
            className={`clsend-nav-item flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-colors duration-150 ${
              activeTab === 'send'
                ? 'text-emerald-400 font-semibold bg-emerald-500/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Send className="w-5 h-5 mb-0.5" />
            <span className="text-[11px]">{t('nav.send')}</span>
          </button>

          <button
            id="mobile-nav-receive"
            type="button"
            onClick={() => setActiveTab('receive')}
            className={`clsend-nav-item flex-1 relative flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-colors duration-150 ${
              activeTab === 'receive'
                ? 'text-emerald-400 font-semibold bg-emerald-500/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <Download className="w-5 h-5 mb-0.5" />
              {incomingCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-slate-950 font-bold text-[9px] flex items-center justify-center animate-in zoom-in-90 duration-150 tabular-nums">
                  {incomingCount}
                </span>
              )}
            </div>
            <span className="text-[11px]">{t('nav.receive')}</span>
          </button>

          <button
            id="mobile-nav-chat"
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`clsend-nav-item flex-1 relative flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-colors duration-150 ${
              activeTab === 'chat'
                ? 'text-emerald-400 font-semibold bg-emerald-500/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <MessagesSquare className="w-5 h-5 mb-0.5" />
              {unreadMessagesCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-teal-400 ring-2 ring-slate-900" />
              )}
            </div>
            <span className="text-[11px]">{t('nav.chat')}</span>
          </button>

          <button
            id="mobile-nav-drive"
            type="button"
            onClick={() => setActiveTab('drive')}
            className={`clsend-nav-item flex-1 relative flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-colors duration-150 ${
              activeTab === 'drive'
                ? 'text-emerald-400 font-semibold bg-emerald-500/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cloud className="w-5 h-5 mb-0.5" />
            <span className="text-[11px]">{t('nav.drive')}</span>
          </button>

          <button
            id="mobile-nav-settings"
            type="button"
            onClick={onOpenSettings}
            className="clsend-nav-item flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-xl text-slate-400 hover:text-slate-200 transition-colors duration-150"
          >
            <Settings className="w-5 h-5 mb-0.5" />
            <span className="text-[11px]">{t('nav.settings')}</span>
          </button>
        </div>
      </div>


      <AccountSwitcherModal
        isOpen={isAccountSwitcherOpen}
        onClose={() => setIsAccountSwitcherOpen(false)}
        onOpenQuickLoginApprover={onOpenQuickLogin}
      />
    </header>
  );
};

export const Navbar = React.memo(NavbarComponent);
