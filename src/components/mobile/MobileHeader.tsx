import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { CloudSendLogo } from '../CloudSendLogo';
import { Settings, Copy, Check, Monitor, Smartphone, ShieldCheck, Sparkles, Crown } from 'lucide-react';
import { PresenceDevice } from '../../types';
import { isDevUser } from '../../utils/devModeration';
import { useLogoDevUnlock } from '../../utils/localDevMode';
import { sanitizeSocialAvatarUrl } from '../../utils/authHelper';
import { isDesktopOrStandaloneApp } from '../../utils/desktopNotification';

interface MobileHeaderProps {
  onOpenSettings: () => void;
  onToggleViewMode?: () => void;
  viewMode?: 'mobile' | 'desktop';
  onOpenDevPage?: () => void;
  onOpenInstall?: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  onOpenSettings,
  onOpenDevPage,
  onOpenInstall
}) => {
  const { currentUser, userProfile, settings } = useAuth();
  const { currentLang, t } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh?: T) => pickLang(currentLang, vi, en, zh);
  const [copiedCode, setCopiedCode] = useState(false);
  const isDev = isDevUser(currentUser?.email);
  const handleLogoTap = useLogoDevUnlock(isDev);

  const connectCode = userProfile?.uid
    ? userProfile.uid.substring(0, 6).toUpperCase()
    : currentUser?.uid?.substring(0, 6).toUpperCase() || '8888';

  const handleCopyCode = () => {
    navigator.clipboard.writeText(connectCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const displayName = userProfile?.displayName || currentUser?.displayName || settings?.deviceName || t('mobile_send.device_mobile');
  const avatarColor = userProfile?.avatarColor || settings?.avatarColor || 'emerald';
  const customAvatarUrl = sanitizeSocialAvatarUrl(
    userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser?.photoURL
  );

  const colorMap: Record<string, string> = {
    emerald: 'from-emerald-400 to-teal-500 text-emerald-950',
    blue: 'from-sky-400 to-blue-500 text-blue-950',
    purple: 'from-purple-400 to-indigo-500 text-purple-950',
    amber: 'from-amber-400 to-orange-500 text-amber-950',
    rose: 'from-rose-400 to-pink-500 text-rose-950',
    cyan: 'from-cyan-400 to-teal-500 text-cyan-950'
  };

  const gradientClass = colorMap[avatarColor] || colorMap.emerald;

  return (
    <header className="sticky top-0 z-40 w-full bg-[#0b0f19] border-b border-slate-800/80 px-2.5 sm:px-3.5 py-2 safe-top safe-left safe-right">
      <div className="max-w-lg mx-auto w-full flex items-center justify-between gap-1.5 sm:gap-2">
        {/* Brand & Live Online Indicator / DEV Badge */}
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <div
            onClick={handleLogoTap}
            className="flex items-center gap-1.5 min-h-[36px] cursor-pointer select-none active:scale-95 transition-transform"
          >
            <CloudSendLogo className="w-6 h-6 shrink-0" />
            <span className="font-black text-sm tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 bg-clip-text text-transparent">
              ClSend
            </span>
          </div>
          {isDev ? (
            <button
              type="button"
              onClick={onOpenDevPage || onOpenSettings}
              className="flex items-center gap-1 min-h-[30px] px-2 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/50 text-[10.5px] font-bold text-amber-300 shadow-sm active:scale-95 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={pick('Nhấn để mở Quản trị DEV DataStore trực tiếp trên điện thoại', 'Tap to open DEV DataStore console directly on mobile', '点击直接打开 DEV DataStore 管理后台')}
            >
              <Crown className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
              <span>DEV</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-semibold text-emerald-400 whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span>{t('mobile_send.device_type_mobile')}</span>
            </div>
          )}
        </div>

        {/* Right Controls: Install App, Connect Code Pill & Profile/Settings Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Install App 1-Touch Button (hidden when already running inside desktop/PWA wrapper) */}
          {onOpenInstall && !isDesktopOrStandaloneApp() && (
            <button
              type="button"
              onClick={onOpenInstall}
              className="flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 transition-colors active:scale-95 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              title={pick('Cài đặt ClSend về màn hình chính điện thoại (1-Chạm)', 'Install ClSend to your phone home screen (1-Tap)', '一键将 ClSend 安装到手机主屏幕')}
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{pick('Tải App', 'Get App', '下载应用')}</span>
            </button>
          )}

          {/* Connect Code Quick Pill */}
          <button
            type="button"
            onClick={handleCopyCode}
            className="flex items-center gap-1 min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700/80 text-[11px] text-slate-300 font-mono transition-colors active:scale-95 shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
            title={pick('Bấm để sao chép mã kết nối nhanh', 'Tap to copy quick connect code', '点击复制快速连接码')}
          >
            <span className="hidden min-[390px]:inline text-slate-400 font-sans text-[10px]">{pick('Mã:', 'Code:', '代码：')}</span>
            <span className="font-bold text-white tracking-wider">{connectCode}</span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </button>

          {/* User Profile / Settings Button */}
          <button
            type="button"
            onClick={onOpenSettings}
            className={`relative flex items-center justify-center w-9 h-9 rounded-full ${isDev ? 'border-2 border-amber-400 shadow-sm shadow-amber-500/20' : 'border border-slate-700'} overflow-hidden active:scale-95 transition-transform shrink-0 cursor-pointer`}
            title={isDev ? pick('Hồ sơ DEV chính chủ & Cài đặt', 'Verified DEV Profile & Settings', '认证 DEV 资料与设置') : pick('Mở Cài đặt & Hồ sơ', 'Open Settings & Profile', '打开设置与资料')}
          >
            <div className={`w-full h-full bg-gradient-to-tr ${isDev ? 'from-amber-400 to-emerald-600 text-slate-950 font-black' : gradientClass} flex items-center justify-center font-bold text-xs uppercase`}>
              {isDev ? <Crown className="w-4 h-4 fill-slate-950 text-slate-950" /> : displayName.charAt(0)}
            </div>
            {customAvatarUrl && (
              <img
                src={customAvatarUrl}
                alt={displayName}
                className="absolute inset-0 w-full h-full object-cover z-10"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            )}
            {isDev && (
              <div className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-amber-400 border border-slate-950 flex items-center justify-center">
                <Crown className="w-2 h-2 text-slate-950 fill-slate-950" />
              </div>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
