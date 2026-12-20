import React, { useEffect, useState } from 'react';
import {
  Globe,
  Check,
  ArrowRight,
  Smartphone,
  Monitor,
  ShieldCheck,
  Bug,
  Download,
} from 'lucide-react';
import { CloudSendLogo } from './CloudSendLogo';
import { SilkFabricBackground } from './SilkFabricBackground';
import { useLanguage, pickLang } from '../context/LanguageContext';

interface LandingPageProps {
  onEnterApp: () => void;
  onOpenDownload: (initialTab?: 'mobile' | 'pc') => void;
  onOpenRules?: () => void;
  onOpenBugsPage?: () => void;
  isLoggedIn?: boolean;
  deferredPrompt?: any;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterApp,
  onOpenDownload,
  onOpenRules,
  onOpenBugsPage,
  isLoggedIn = false,
  deferredPrompt,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh?: T) => pickLang(currentLang, vi, en, zh);

  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const uaMobile = /mobile|iphone|ipod|android/i.test(navigator.userAgent.toLowerCase());
    const narrow = window.matchMedia('(max-width: 840px)').matches;
    return uaMobile || narrow;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(max-width: 840px)');
    const checkViewport = () => {
      const uaMobile = /mobile|iphone|ipod|android/i.test(navigator.userAgent.toLowerCase());
      setIsCompactViewport(uaMobile || media.matches);
    };
    checkViewport();
    media.addEventListener('change', checkViewport);
    window.addEventListener('resize', checkViewport);
    return () => {
      media.removeEventListener('change', checkViewport);
      window.removeEventListener('resize', checkViewport);
    };
  }, []);

  const isMobile = isCompactViewport;
  const [previewMode, setPreviewMode] = useState<'relay' | 'cloud' | 'chat'>('relay');

  // 1-Click Mobile Install Handler: triggers deferredPrompt directly if available
  const handleMobileDownloadClick = async () => {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          return;
        }
      } catch (err) {
        console.warn('Direct mobile install prompt failed:', err);
      }
    }
    onOpenDownload('mobile');
  };

  return (
    <div className="min-h-[100dvh] bg-[#070b13] text-slate-100 flex flex-col font-sans selection:bg-emerald-500/30 selection:text-emerald-200 relative overflow-x-hidden">
      {/* Living Silk Wave Background */}
      <SilkFabricBackground
        className="fixed inset-0 pointer-events-none -z-10"
        intensity="subtle"
        showParticles={true}
        showGrid={false}
      />

      {/* Top Ambient Green Glow (zero-blur radial gradient) */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-1/2 -translate-x-1/2 w-[680px] h-[280px] pointer-events-none -z-10"
        style={{ background: 'radial-gradient(ellipse at top, rgba(16, 185, 129, 0.13) 0%, rgba(20, 184, 166, 0.04) 48%, transparent 72%)' }}
      />

      {/* Clean 3-Zone Header */}
      <header className="w-full bg-[#090d16]/96 border-b border-slate-800/80 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Brand Zone (wordmark only) */}
          <button
            type="button"
            onClick={onEnterApp}
            style={{ '--stagger-index': 0 } as React.CSSProperties}
            className="clsend-pop-in flex items-center gap-2.5 cursor-pointer group shrink-0 text-left"
          >
            <CloudSendLogo
              size={34}
              className="w-8 h-8 sm:w-9 sm:h-9 shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform duration-200"
            />
            <span className="text-lg sm:text-xl font-black tracking-tight bg-gradient-to-r from-emerald-400 via-teal-300 to-white bg-clip-text text-transparent">
              ClSend
            </span>
          </button>

          {/* Desktop / Tablet Nav Links */}
          <nav style={{ '--stagger-index': 1 } as React.CSSProperties} className="clsend-pop-in hidden md:flex items-center gap-5 text-xs lg:text-sm font-semibold">
            {onOpenBugsPage && (
              <a
                href="/?page=bugs"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenBugsPage();
                }}
                className="text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Bug className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Báo lỗi & DEV', 'Bugs & DEV', '缺陷反馈')}</span>
              </a>
            )}

            {onOpenRules && (
              <a
                href="/?page=rules"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenRules();
                }}
                className="text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Bảo mật & Nội quy', 'Privacy & Rules', '隐私与规则')}</span>
              </a>
            )}
          </nav>

          {/* Primary Action Zone */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDownload(isMobile ? 'mobile' : 'pc')}
              style={{ '--stagger-index': 1 } as React.CSSProperties}
              className="clsend-btn-pop clsend-chip-interactive hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#101827] hover:bg-[#162033] text-emerald-300 hover:text-emerald-200 border border-slate-700/80 hover:border-emerald-500/40 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isMobile ? pick('Cài PWA', 'Install PWA', '安装 PWA') : pick('Cài PWA', 'Install PWA', '安装 PWA')}</span>
            </button>

            <button
              type="button"
              onClick={onEnterApp}
              style={{ '--stagger-index': 2 } as React.CSSProperties}
              className="clsend-btn-pop clsend-chip-interactive inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-emerald-500/20"
            >
              <span>{isLoggedIn ? pick('Vào Ứng Dụng', 'Open App', '进入应用') : pick('Đăng Nhập', 'Sign In', '登录')}</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Mobile Quick Utility Strip (always reachable on <768px screens) */}
        <div className="md:hidden border-t border-slate-800/70 bg-[#080c15]/95 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          {onOpenBugsPage && (
            <a
              href="/?page=bugs"
              onClick={(e) => {
                e.preventDefault();
                onOpenBugsPage();
              }}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-emerald-300 hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
            >
              <Bug className="w-3.5 h-3.5 text-emerald-400" />
              <span>{pick('Báo lỗi & DEV', 'Bugs & DEV', '缺陷反馈')}</span>
            </a>
          )}

          {onOpenRules && (
            <a
              href="/?page=rules"
              onClick={(e) => {
                e.preventDefault();
                onOpenRules();
              }}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-emerald-300 hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{pick('Bảo mật & Nội quy', 'Privacy & Rules', '隐私与规则')}</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => onOpenDownload(isMobile ? 'mobile' : 'pc')}
            className="sm:hidden inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
            <span>{pick('Cài PWA', 'Install PWA', '安装 PWA')}</span>
          </button>
        </div>
      </header>

      {/* Main Hero Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-12 flex items-center justify-center relative z-10">
        <div className="clsend-enter w-full bg-[#0d1320]/98 rounded-2xl sm:rounded-3xl shadow-2xl shadow-black/70 border border-slate-800/90 hover:border-emerald-500/35 p-5 sm:p-9 lg:p-12 relative overflow-hidden transition-colors duration-200">
          <div
            aria-hidden="true"
            className="absolute -top-28 -left-28 w-72 h-72 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(16, 185, 129, 0.14) 0%, transparent 70%)' }}
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-28 -right-28 w-72 h-72 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(20, 184, 166, 0.12) 0%, transparent 70%)' }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center relative z-10">
            {/* Left Column */}
            <div className="lg:col-span-6 xl:col-span-7 flex flex-col justify-center text-left min-w-0">
              <p style={{ '--stagger-index': 1 } as React.CSSProperties} className="clsend-enter-stagger text-[11px] font-mono uppercase tracking-[0.14em] text-emerald-400 font-semibold mb-2">
                {isMobile
                  ? pick('ClSend Mobile · Web & PWA', 'ClSend Mobile · Web & PWA', 'ClSend 移动版 · Web & PWA')
                  : pick('ClSend Relay · Web & Desktop PWA', 'ClSend Relay · Web & Desktop PWA', 'ClSend 中继 · Web 与桌面 PWA')}
              </p>

              <h1 style={{ '--stagger-index': 2 } as React.CSSProperties} className="clsend-enter-stagger text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-white leading-[1.2] tracking-tight mb-3 [text-wrap:balance]">
                {isMobile
                  ? pick(
                      'Truyền tệp & Chat đa thiết bị ngay trên trình duyệt',
                      'Transfer files & chat across devices right in your browser',
                      '直接在浏览器中进行跨设备文件传输与聊天'
                    )
                  : pick(
                      'Chia sẻ tệp tin & Chat thời gian thực đa nền tảng',
                      'Cross-platform file sharing & real-time chat without limits',
                      '跨平台极速文件传输与实时加密聊天'
                    )}
              </h1>

              <p style={{ '--stagger-index': 3 } as React.CSSProperties} className="clsend-enter-stagger text-xs sm:text-sm lg:text-base font-medium text-slate-300 leading-relaxed mb-5 sm:mb-7">
                {isMobile
                  ? pick(
                      'Dùng trực tiếp trên trình duyệt hoặc ghim thành ứng dụng Web (PWA) trên Android & iPhone chỉ với 1 chạm.',
                      'Use directly in your browser or install as a Web App (PWA) on Android & iPhone in one tap.',
                      '直接在浏览器中使用，或一键将网页应用 (PWA) 添加到 Android 与 iPhone 主屏幕。'
                    )
                  : pick(
                      'Chạy mượt mà trên trình duyệt hoặc cài đặt dạng Web App (PWA) cho Windows, macOS, Android & iOS.',
                      'Run smoothly in any browser or install as a lightweight Web App (PWA) on Windows, macOS, Android & iOS.',
                      '直接在浏览器中流畅运行，或作为轻量 Web 应用 (PWA) 安装到 Windows、macOS、Android 与 iOS。'
                    )}
              </p>

              {/* Feature Checklist */}
              <ul className="space-y-3 mb-6 sm:mb-8 text-slate-200 text-xs sm:text-sm font-medium">
                <li style={{ '--stagger-index': 4 } as React.CSSProperties} className="clsend-enter-stagger flex items-start gap-2.5">
                  <span className="w-5 h-5 mt-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  </span>
                  <span className="leading-relaxed">
                    {pick(
                      'Truyền tệp, ảnh, video qua P2P & Cloud Relay (tối đa 10 GB/tệp) + Kho Cloud Drive 10 GB',
                      'Send files, photos & videos via P2P & Cloud Relay (up to 10 GB/file) + 10 GB Cloud Drive',
                      '通过 P2P 与云中继传输文件及音视频（单文件最高 10 GB）+ 10 GB 个人云盘'
                    )}
                  </span>
                </li>

                <li style={{ '--stagger-index': 5 } as React.CSSProperties} className="clsend-enter-stagger flex items-start gap-2.5">
                  <span className="w-5 h-5 mt-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  </span>
                  <span className="leading-relaxed">
                    {pick(
                      'Đăng nhập nhanh & đồng bộ tức thì giữa Điện thoại và Máy tính qua mã QR hoặc mã 6 ký tự',
                      'Quick sign-in & instant sync between Phone and Computer via QR code or 6-character code',
                      '通过二维码或 6 位验证码在手机与电脑间快速登录与实时同步'
                    )}
                  </span>
                </li>

                <li style={{ '--stagger-index': 6 } as React.CSSProperties} className="clsend-enter-stagger flex items-start gap-2.5">
                  <span className="w-5 h-5 mt-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  </span>
                  <span className="leading-relaxed">
                    {pick(
                      'Phòng chat trực tuyến thời gian thực, hỗ trợ đa ngôn ngữ & kiểm duyệt an toàn minh bạch',
                      'Real-time multi-language chat rooms with transparent safety moderation & community rules',
                      '支持多语言实时聊天室与透明安全审核机制'
                    )}
                  </span>
                </li>
              </ul>

              {/* Action Buttons */}
              {isMobile ? (
                <div className="space-y-3">
                  <button
                    id="landing-use-web-btn"
                    type="button"
                    onClick={onEnterApp}
                    style={{ '--stagger-index': 6 } as React.CSSProperties}
                    className="clsend-btn-pop clsend-chip-interactive w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 cursor-pointer"
                  >
                    <Globe className="w-4 h-4 stroke-[2.2] shrink-0" />
                    <span>{isLoggedIn ? pick('Vào ứng dụng', 'Open App', '进入应用') : pick('Dùng ngay bản web', 'Use Web Version', '使用网页版')}</span>
                  </button>

                  {/* Separate Download Options: Mobile vs Computer */}
                  <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    <button
                      id="mobile-direct-install-cta-btn"
                      type="button"
                      onClick={handleMobileDownloadClick}
                      style={{ '--stagger-index': 7 } as React.CSSProperties}
                      className="clsend-btn-pop clsend-chip-interactive min-h-[58px] flex flex-col items-start justify-center gap-0.5 px-3.5 py-2.5 rounded-xl bg-[#101c22] hover:bg-[#13262e] border border-emerald-500/45 text-left cursor-pointer transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold text-xs">
                        <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{pick('Tải cho Điện thoại', 'For Mobile', '手机版下载')}</span>
                      </span>
                      <span className="text-[10.5px] text-slate-400 pl-5 leading-tight">
                        {pick('Android · iOS (1 chạm)', 'Android · iOS PWA', 'Android · iOS 一键')}
                      </span>
                    </button>

                    <button
                      id="landing-mobile-download-pc-btn"
                      type="button"
                      onClick={() => onOpenDownload('pc')}
                      style={{ '--stagger-index': 8 } as React.CSSProperties}
                      className="clsend-btn-pop clsend-chip-interactive min-h-[58px] flex flex-col items-start justify-center gap-0.5 px-3.5 py-2.5 rounded-xl bg-[#0e1523] hover:bg-[#152036] border border-slate-700/90 hover:border-emerald-500/40 text-left cursor-pointer transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5 text-slate-100 font-bold text-xs">
                        <Monitor className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{pick('Tải cho Máy tính', 'For Computer', '电脑版下载')}</span>
                      </span>
                      <span className="text-[10.5px] text-slate-400 pl-5 leading-tight">
                        {pick('Windows · macOS PWA', 'Windows · macOS PWA', 'Windows · macOS 桌面')}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-wrap">
                  <button
                    id="landing-use-web-btn"
                    type="button"
                    onClick={onEnterApp}
                    style={{ '--stagger-index': 6 } as React.CSSProperties}
                    className="clsend-btn-pop clsend-chip-interactive min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 cursor-pointer"
                  >
                    <Globe className="w-4 h-4 stroke-[2.2]" />
                    <span>{isLoggedIn ? pick('Vào ứng dụng', 'Open App', '进入应用') : pick('Dùng ngay bản web', 'Launch Web App', '立即使用网页版')}</span>
                  </button>

                  <button
                    id="landing-download-pc-btn"
                    type="button"
                    onClick={() => onOpenDownload('pc')}
                    style={{ '--stagger-index': 7 } as React.CSSProperties}
                    className="clsend-btn-pop clsend-chip-interactive min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#11192a] hover:bg-[#172136] text-emerald-300 hover:text-white font-bold text-sm border border-emerald-500/30 cursor-pointer"
                  >
                    <Monitor className="w-4 h-4 text-emerald-400" />
                    <span>{pick('Cài PWA cho PC', 'Desktop PWA Guide', '电脑端 PWA 安装')}</span>
                  </button>

                  <button
                    id="landing-download-mobile-btn"
                    type="button"
                    onClick={() => onOpenDownload('mobile')}
                    style={{ '--stagger-index': 8 } as React.CSSProperties}
                    className="clsend-btn-pop clsend-chip-interactive min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-700 hover:border-emerald-500/60 hover:bg-emerald-500/10 text-slate-200 hover:text-emerald-300 font-bold text-sm cursor-pointer bg-[#0a101b]"
                  >
                    <Smartphone className="w-4 h-4 text-emerald-400" />
                    <span>{pick('Mở trên điện thoại (QR)', 'Open on Phone (QR)', '手机端扫码使用')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right Column: Interactive Laptop & Smartphone Preview Mockup (overflow-safe down to 320px) */}
            <div style={{ '--stagger-index': 4 } as React.CSSProperties} className="clsend-pop-in lg:col-span-6 xl:col-span-5 flex items-center justify-center relative mt-2 lg:mt-0 select-none overflow-hidden px-1">
              <div className="relative w-full max-w-[380px] aspect-[4/3] flex items-center justify-center mx-auto">
                {/* Laptop Frame */}
                <div className="clsend-card-interactive w-[86%] max-w-[340px] flex flex-col items-center">
                  <div className="w-full bg-slate-900 rounded-t-xl p-1.5 sm:p-2 border border-slate-700 hover:border-emerald-500/40 transition-colors shadow-2xl relative">
                    <div className="w-full aspect-[16/10] bg-slate-950 rounded-lg overflow-hidden border border-slate-800 flex flex-col text-[8px] sm:text-[9px] text-slate-300 font-sans">
                      <div className="h-4 sm:h-5 bg-slate-900 border-b border-slate-800 px-2 flex items-center justify-between">
                        <span className="font-bold text-white text-[7.5px]">ClSend Web & PWA</span>
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold text-[6.5px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          {pick('Trực tuyến', 'Online', '在线')}
                        </span>
                      </div>

                      <div className="flex-1 grid grid-cols-12 min-h-0">
                        <div className="col-span-4 bg-slate-900/80 border-r border-slate-800/80 p-1 space-y-1">
                          <button
                            type="button"
                            onClick={() => setPreviewMode('relay')}
                            className={`w-full text-left px-1 py-0.5 rounded font-semibold truncate transition-colors cursor-pointer ${
                              previewMode === 'relay'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                            }`}
                          >
                            {pick('Nhóm Relay P2P', 'P2P Relay', 'P2P 中继')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewMode('cloud')}
                            className={`w-full text-left px-1 py-0.5 rounded font-semibold truncate transition-colors cursor-pointer ${
                              previewMode === 'cloud'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                            }`}
                          >
                            {pick('Kho Cloud (SQLite)', 'Cloud Drive (SQLite)', '云盘 (SQLite)')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewMode('chat')}
                            className={`w-full text-left px-1 py-0.5 rounded font-semibold truncate transition-colors cursor-pointer ${
                              previewMode === 'chat'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                            }`}
                          >
                            {pick('Phòng Chat Live', 'Live Chat', '实时聊天')}
                          </button>
                        </div>

                        <div className="col-span-8 bg-slate-950 p-1.5 flex flex-col justify-between overflow-hidden">
                          {previewMode === 'relay' && (
                            <div key="preview-relay" className="space-y-1 clsend-auth-slide-right">
                              <div className="bg-slate-900 rounded p-1 text-[7px] max-w-[90%] border border-slate-800">
                                <p className="text-emerald-400 font-bold mb-0.5">{pick('Tệp tin hoàn tất', 'Transfer Complete', '文件传输完成')}</p>
                                <p className="text-slate-300 truncate">project_docs_2026.pdf (14.2 MB)</p>
                              </div>
                              <div className="bg-emerald-500/20 text-emerald-200 rounded p-1 text-[7px] max-w-[80%] ml-auto border border-emerald-500/30 text-right">
                                {pick('Đã nhận tệp siêu tốc qua P2P!', 'Received fast via P2P!', '已通过 P2P 极速接收！')}
                              </div>
                            </div>
                          )}

                          {previewMode === 'cloud' && (
                            <div key="preview-cloud" className="space-y-1 clsend-auth-slide-right">
                              <div className="bg-slate-900 rounded p-1 text-[7px] border border-emerald-500/30 flex items-center justify-between gap-1">
                                <span className="text-emerald-300 font-bold truncate">Telegram + Backblaze B2</span>
                                <span className="text-[6px] px-1 rounded bg-emerald-500/20 text-emerald-300">SQLite</span>
                              </div>
                              <div className="bg-slate-900/90 rounded p-1 text-[6.5px] border border-slate-800 flex items-center justify-between">
                                <span className="text-slate-200 truncate">demo_4k_cut.mp4</span>
                                <span className="text-teal-400 font-semibold shrink-0">{pick('Sẵn sàng', 'Cached', '已缓存')}</span>
                              </div>
                            </div>
                          )}

                          {previewMode === 'chat' && (
                            <div key="preview-chat" className="space-y-1 clsend-auth-slide-right">
                              <div className="bg-slate-900 rounded p-1 text-[7px] max-w-[88%] border border-slate-800">
                                <p className="text-sky-400 font-bold mb-0.5">ClSend Room #204</p>
                                <p className="text-slate-300 truncate">{pick('Đồng bộ tức thì qua WebSocket', 'Instant sync via WebSocket', 'WebSocket 实时同步')}</p>
                              </div>
                              <div className="bg-emerald-500/20 text-emerald-200 rounded p-1 text-[7px] max-w-[72%] ml-auto border border-emerald-500/30 text-right">
                                {pick('Tin nhắn mã hóa E2EE ✓', 'E2EE encrypted ✓', '端到端加密 ✓')}
                              </div>
                            </div>
                          )}

                          <div className="h-3 bg-slate-900 rounded border border-slate-800 px-1 flex items-center text-slate-500 text-[6.5px] truncate">
                            {previewMode === 'cloud'
                              ? pick('Tìm kiếm tức thì qua SQLite...', 'Instant SQLite search...', 'SQLite 极速搜索...')
                              : pick('Nhập tin nhắn hoặc thả tệp...', 'Type message or drop file...', '输入消息或拖放文件...')}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="w-[104%] h-2.5 sm:h-3 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 rounded-b-lg border-t border-slate-700 shadow-xl relative flex justify-center">
                    <div className="w-12 sm:w-16 h-1 bg-slate-600 rounded-b" />
                  </div>
                </div>

                {/* Smartphone Frame */}
                <div className="clsend-card-interactive absolute left-0 sm:-left-1 bottom-1 w-[74px] sm:w-[90px] aspect-[9/18] bg-slate-900 rounded-[14px] sm:rounded-[18px] p-1 border-[1.5px] border-slate-700 hover:border-emerald-500/50 transition-colors shadow-2xl flex flex-col">
                  <div className="w-4 h-1 bg-black rounded-full mx-auto mb-1 shrink-0" />
                  <div className="flex-1 bg-slate-950 rounded-[10px] overflow-hidden flex flex-col text-[6px] text-slate-300">
                    <div className="h-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-1 flex items-center justify-between shrink-0 font-bold">
                      <span>ClSend</span>
                      <span className="text-[5px] opacity-90">{previewMode === 'cloud' ? 'SQLite' : 'P2P'}</span>
                    </div>
                    <div key={`phone-${previewMode}`} className="p-1 space-y-1 flex-1 clsend-auth-slide-right">
                      <div className="bg-slate-900 rounded p-0.5 border border-slate-800 text-[5.5px]">
                        <p className="text-emerald-400 font-semibold truncate">
                          {previewMode === 'cloud'
                            ? pick('Kho Cloud 2-lớp', 'Dual Cloud Index', '双层云盘索引')
                            : previewMode === 'chat'
                            ? pick('Chat đa thiết bị', 'Multi-Device Chat', '多端聊天')
                            : pick('Thiết bị đã kết nối', 'Device connected', '设备已连接')}
                        </p>
                        <p className="text-slate-400 truncate">
                          {previewMode === 'cloud' ? 'TG + B2 Ready' : previewMode === 'chat' ? '2 online' : 'MacBook Pro'}
                        </p>
                      </div>
                      <div className="bg-emerald-500/20 text-emerald-300 rounded p-0.5 text-[5px] truncate">
                        {previewMode === 'cloud'
                          ? pick('Xem video siêu nhanh', 'Fast preview', '极速预览')
                          : pick('Sẵn sàng gửi tệp', 'Ready to send', '准备发送文件')}
                      </div>
                    </div>
                    <div className="h-2.5 bg-slate-900 border-t border-slate-800 flex items-center justify-around text-[5px] text-slate-400 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewMode('relay')}
                        className={`cursor-pointer transition-colors ${previewMode === 'relay' ? 'text-emerald-400 font-bold' : 'hover:text-white'}`}
                      >
                        {pick('Gửi', 'Send', '发送')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode('cloud')}
                        className={`cursor-pointer transition-colors ${previewMode === 'cloud' ? 'text-emerald-400 font-bold' : 'hover:text-white'}`}
                      >
                        {pick('Kho', 'Cloud', '云盘')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode('chat')}
                        className={`cursor-pointer transition-colors ${previewMode === 'chat' ? 'text-emerald-400 font-bold' : 'hover:text-white'}`}
                      >
                        {pick('Chat', 'Chat', '聊天')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Responsive Wrapped Footer */}
      <footer style={{ '--stagger-index': 7 } as React.CSSProperties} className="clsend-pop-in w-full py-5 px-4 text-center text-xs text-slate-500 border-t border-slate-900/80 bg-[#060910]/85">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-2 leading-relaxed">
          <span>
            {pickLang(
              currentLang,
              '© 2012 - 2026 Một sản phẩm của ClSend',
              '© 2012 - 2026 A product of ClSend',
              '© 2012 - 2026 ClSend 出品'
            )}
          </span>
          <span className="text-slate-700 hidden sm:inline">·</span>
          {onOpenRules ? (
            <a
              href="/?page=rules"
              onClick={(e) => {
                e.preventDefault();
                onOpenRules();
              }}
              className="text-emerald-400 hover:underline cursor-pointer font-medium py-1"
            >
              {pickLang(currentLang, 'Chính sách Bảo mật & Điều khoản', 'Privacy Policy & Terms', '隐私政策与条款')}
            </a>
          ) : (
            <a href="/?page=rules" className="text-emerald-400 hover:underline font-medium py-1">
              {pickLang(currentLang, 'Chính sách Bảo mật & Điều khoản', 'Privacy Policy & Terms', '隐私政策与条款')}
            </a>
          )}
          <span className="text-slate-700">·</span>
          <a
            href="/?page=bugs"
            onClick={
              onOpenBugsPage
                ? (e) => {
                    e.preventDefault();
                    onOpenBugsPage();
                  }
                : undefined
            }
            className="text-slate-300 hover:text-emerald-400 hover:underline cursor-pointer font-medium py-1"
          >
            {pickLang(currentLang, 'Báo lỗi & Phản hồi DEV', 'Bug Tracker & DEV Feedback', '缺陷反馈与开发者回应')}
          </a>
          <span className="text-slate-700">·</span>
          <a href="/privacy.html" className="text-slate-400 hover:text-emerald-400 hover:underline font-medium py-1">
            Privacy Policy (HTML)
          </a>
        </div>
      </footer>
    </div>
  );
};
