import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  Crosshair,
  Image as ImageIcon,
  Monitor,
  MousePointer2,
  Palette,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Upload,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { LanguageCode, pickLang, useLanguage } from '../../context/LanguageContext';
import {
  FontStyleId,
  getFontPreviewItems,
  preloadAllFontStylesForLanguage,
} from '../../utils/languageFonts';
import { AVATAR_COLORS } from '../../utils/device';
import { ProfileMediaTarget } from '../../utils/profileMedia';
import {
  CURRENT_CURSOR_VERSION,
  CURSOR_PRESETS,
  CustomCursorHotspot,
  CustomCursorPresetId,
  CustomCursorVariant,
  DEFAULT_CURSOR_CONFIG,
  buildCursorVariantDataUrl,
  clampCursorOpacity,
  clampCursorSizePx,
  clampCursorStrokeWidth,
  processCustomCursorFile,
  resolveCursorConfig,
  sizeTagFromPx,
} from '../../utils/customCursor';

export type SettingsDropZone = 'avatar' | 'banner' | 'avatar-card' | 'banner-card' | 'cursor-drop' | null;
export type StudioSectionFilter = 'all' | 'profile' | 'appearance';

const FILL_PALETTE = [
  '#FFFFFF',
  '#F8FAFC',
  '#E2E8F0',
  '#10B981',
  '#34D399',
  '#38BDF8',
  '#818CF8',
  '#FBBF24',
  '#FB7185',
  '#1E293B',
];

const BORDER_PALETTE = [
  '#2D3136',
  '#0F172A',
  '#10B981',
  '#059669',
  '#0284C7',
  '#4F46E5',
  '#D97706',
  '#DC2626',
  '#9333EA',
  '#FFFFFF',
];

const QUICK_SIZES = [24, 28, 34, 40] as const;

export interface ProfileAppearanceStudioProps {
  currentLang: LanguageCode;
  onBack: () => void;
  onCloseAll?: () => void;
  onSave: () => Promise<void>;
  isSaving: boolean;
  savedSuccess: boolean;
  initialSection?: StudioSectionFilter;
  // Profile
  mediaError: string | null;
  editDisplayName: string;
  onChangeDisplayName: (val: string) => void;
  avatarColor: string;
  onChangeAvatarColor: (col: string) => void;
  customAvatarUrl?: string;
  onClearAvatarUrl: () => void;
  customBannerUrl?: string;
  onClearBannerUrl: () => void;
  customBadgeText: string;
  onChangeCustomBadgeText: (val: string) => void;
  customBio: string;
  onChangeCustomBio: (val: string) => void;
  displayName: string;
  displayUsername: string;
  activeDropZone: SettingsDropZone;
  setActiveDropZone: React.Dispatch<React.SetStateAction<SettingsDropZone>>;
  isDraggingOverSettings: boolean;
  setIsDraggingOverSettings: React.Dispatch<React.SetStateAction<boolean>>;
  isUploadingMedia: ProfileMediaTarget | null;
  avatarFileInputRef: React.RefObject<HTMLInputElement | null>;
  bannerFileInputRef: React.RefObject<HTMLInputElement | null>;
  onAvatarFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBannerFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onProfileMediaFile: (file: File, target: ProfileMediaTarget) => Promise<void>;
  // Display layout
  viewMode: 'auto' | 'mobile' | 'desktop';
  onChangeViewMode: (mode: 'auto' | 'mobile' | 'desktop') => void;
  pick?: (vi: string, en: string, zh: string) => string;
}

export const ProfileAppearanceStudio: React.FC<ProfileAppearanceStudioProps> = ({
  currentLang,
  onBack,
  onCloseAll,
  onSave,
  isSaving,
  savedSuccess,
  initialSection = 'all',
  mediaError,
  editDisplayName,
  onChangeDisplayName,
  avatarColor,
  onChangeAvatarColor,
  customAvatarUrl,
  onClearAvatarUrl,
  customBannerUrl,
  onClearBannerUrl,
  customBadgeText,
  onChangeCustomBadgeText,
  customBio,
  onChangeCustomBio,
  displayName,
  displayUsername,
  activeDropZone,
  setActiveDropZone,
  isDraggingOverSettings,
  setIsDraggingOverSettings,
  isUploadingMedia,
  avatarFileInputRef,
  bannerFileInputRef,
  onAvatarFileUpload,
  onBannerFileUpload,
  onProfileMediaFile,
  viewMode,
  onChangeViewMode,
  pick: pickProp,
}) => {
  const pick = pickProp || ((vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh));
  const { settings, updateSettings } = useAuth();
  const { fontStyle, setFontStyle } = useLanguage();
  const cursor = resolveCursorConfig(settings);
  const fontPreviewItems = getFontPreviewItems(currentLang);

  const [sectionFilter, setSectionFilter] = useState<StudioSectionFilter>(initialSection);
  const [cursorUploadError, setCursorUploadError] = useState<string | null>(null);
  const [isUploadingCursor, setIsUploadingCursor] = useState(false);
  const cursorFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSectionFilter(initialSection);
  }, [initialSection]);

  useEffect(() => {
    preloadAllFontStylesForLanguage(currentLang);
  }, [currentLang]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  const showProfile = sectionFilter === 'all' || sectionFilter === 'profile';
  const showAppearance = sectionFilter === 'all' || sectionFilter === 'appearance';

  const patchCursor = (patch: Record<string, unknown>) => {
    void updateSettings({
      customCursorVersion: CURRENT_CURSOR_VERSION,
      ...patch,
    });
  };

  const handleSelectPreset = (presetId: Exclude<CustomCursorPresetId, 'custom'>, fill: string, stroke: string) => {
    patchCursor({
      customCursorEnabled: true,
      customCursorPreset: presetId,
      customCursorFill: fill,
      customCursorStroke: stroke,
    });
  };

  const handleResetCursorDefaults = () => {
    setCursorUploadError(null);
    patchCursor({
      customCursorEnabled: DEFAULT_CURSOR_CONFIG.enabled,
      customCursorPreset: DEFAULT_CURSOR_CONFIG.preset,
      customCursorFill: DEFAULT_CURSOR_CONFIG.fill,
      customCursorStroke: DEFAULT_CURSOR_CONFIG.stroke,
      customCursorSize: DEFAULT_CURSOR_CONFIG.size,
      customCursorSizePx: DEFAULT_CURSOR_CONFIG.sizePx,
      customCursorStrokeWidth: DEFAULT_CURSOR_CONFIG.strokeWidth,
      customCursorShadow: DEFAULT_CURSOR_CONFIG.shadow,
      customCursorOpacity: DEFAULT_CURSOR_CONFIG.opacity,
      customCursorImageUrl: undefined,
      customCursorHotspot: DEFAULT_CURSOR_CONFIG.hotspot,
    });
  };

  const handleCustomCursorFile = async (file: File) => {
    setCursorUploadError(null);
    setIsUploadingCursor(true);
    try {
      const dataUrl = await processCustomCursorFile(file);
      patchCursor({
        customCursorEnabled: true,
        customCursorImageUrl: dataUrl,
      });
    } catch (err: any) {
      setCursorUploadError(
        err?.message ||
          pick(
            'Không thể tải tệp con trỏ này. Hãy thử PNG, SVG, WebP, GIF hoặc CUR.',
            'Could not load this cursor file. Try PNG, SVG, WebP, GIF or CUR.',
            '无法加载此指针文件，请尝试 PNG、SVG、WebP、GIF 或 CUR。'
          )
      );
    } finally {
      setIsUploadingCursor(false);
    }
  };

  const handleCursorInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleCustomCursorFile(file);
  };

  const renderCursorVariantTile = (variant: CustomCursorVariant, label: string, subtitle: string) => {
    const useUploaded = Boolean(cursor.customImageUrl);
    const previewPx = Math.min(44, Math.max(24, cursor.sizePx));
    const previewDataUrl = !useUploaded ? buildCursorVariantDataUrl(variant, cursor, previewPx) : '';

    return (
      <div
        key={variant}
        className="rounded-xl bg-slate-950/90 border border-slate-800/90 p-3 flex flex-col items-center justify-center gap-2 text-center"
      >
        <div
          className="w-full h-14 rounded-lg border border-slate-800/70 flex items-center justify-center"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.16) 1px, transparent 0)',
            backgroundSize: '10px 10px',
            backgroundColor: '#0c1220',
          }}
        >
          {useUploaded && cursor.customImageUrl ? (
            <img
              src={cursor.customImageUrl}
              alt={label}
              referrerPolicy="no-referrer"
              style={{
                width: `${previewPx}px`,
                height: `${previewPx}px`,
                opacity: cursor.opacity,
              }}
              className="object-contain"
            />
          ) : (
            <img
              src={previewDataUrl}
              alt={label}
              width={previewPx}
              height={previewPx}
              className="object-contain"
            />
          )}
        </div>
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-slate-100 leading-tight">{label}</div>
          <div className="text-[11px] text-slate-400 leading-tight">{subtitle}</div>
        </div>
      </div>
    );
  };

  const renderProfileCardPreview = () => (
    <section aria-label={pick('Xem trước hồ sơ', 'Profile preview', '资料预览')} className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <h3 className="font-semibold text-slate-200">
          {pick('Xem trước thẻ hồ sơ', 'Live Profile Card', '实时资料名片')}
        </h3>
        <span className="text-[11px] text-slate-400">
          {pick('Bấm hoặc kéo thả để đổi ảnh', 'Click or drop media to update', '点击或拖放以更换图片')}
        </span>
      </div>

      <div className="w-full bg-[#131823] text-slate-100 rounded-2xl border border-slate-800/90 overflow-hidden relative">
        {/* Tall Cover Banner (lengthened cleanly for Mobile & Desktop preview) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => bannerFileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              bannerFileInputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOverSettings(true);
            setActiveDropZone('banner');
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (activeDropZone !== 'banner') setActiveDropZone('banner');
          }}
          onDragLeave={(e) => {
            e.stopPropagation();
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setActiveDropZone((prev) => (prev === 'banner' ? null : prev));
            }
          }}
          onDrop={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOverSettings(false);
            setActiveDropZone(null);
            const droppedFile = e.dataTransfer?.files?.[0];
            if (droppedFile) {
              await onProfileMediaFile(droppedFile, 'banner');
            }
          }}
          title={pick('Bấm hoặc kéo thả ảnh / GIF để đổi Ảnh Bìa', 'Click or drop image / GIF to update Banner', '点击或拖放图片更换横幅')}
          className={`h-44 sm:h-48 w-full relative overflow-hidden cursor-pointer group z-10 transition-all ${
            activeDropZone === 'banner'
              ? 'ring-2 ring-inset ring-sky-400'
              : isDraggingOverSettings && activeDropZone !== 'avatar'
              ? 'ring-2 ring-inset ring-dashed ring-sky-400/60'
              : ''
          }`}
          style={{ background: 'linear-gradient(135deg, #065f46 0%, #0f766e 50%, #1e293b 100%)' }}
        >
          {customBannerUrl && (
            <img
              src={customBannerUrl}
              alt={pick('Ảnh bìa hồ sơ', 'Profile banner', '个人横幅')}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          )}

          {/* Measured contrast scrim at bottom of banner */}
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#131823] via-[#131823]/45 to-transparent pointer-events-none" />

          {customBadgeText && (
            <div className="absolute top-3 left-3 z-10 max-w-[75%] px-2.5 py-1 bg-slate-950/85 border border-white/10 rounded-lg text-[11px] text-amber-200 font-medium truncate pointer-events-none">
              {customBadgeText}
            </div>
          )}

          <div
            className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 transition-opacity pointer-events-none ${
              activeDropZone === 'banner'
                ? 'opacity-100 bg-sky-950/85 md:backdrop-blur-[2px]'
                : isDraggingOverSettings && activeDropZone !== 'avatar'
                ? 'opacity-90 bg-slate-950/55'
                : isUploadingMedia === 'banner'
                ? 'opacity-100 bg-slate-950/70'
                : 'opacity-0 group-hover:opacity-100 bg-black/45'
            }`}
          >
            {isUploadingMedia === 'banner' ? (
              <RefreshCw className="w-5 h-5 text-sky-300 animate-spin" />
            ) : (
              <Upload className="w-4 h-4 text-sky-300" />
            )}
            <span className="text-xs font-semibold text-white px-2 text-center">
              {isUploadingMedia === 'banner'
                ? pick('Đang xử lý ảnh bìa...', 'Processing banner...', '正在处理横幅...')
                : activeDropZone === 'banner'
                ? pick('Thả để đổi Ảnh Bìa', 'Drop to update Banner', '松开更换横幅')
                : pick('Đổi Ảnh Bìa (Kéo thả / Bấm)', 'Change Banner (Drop / Click)', '更换横幅（拖放 / 点击）')}
            </span>
          </div>
        </div>

        {/* Profile Info Area */}
        <div className="px-4 sm:px-5 pb-5 pt-12 relative bg-[#131823]">
          <div
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              avatarFileInputRef.current?.click();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                avatarFileInputRef.current?.click();
              }
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingOverSettings(true);
              setActiveDropZone('avatar');
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (activeDropZone !== 'avatar') setActiveDropZone('avatar');
            }}
            onDragLeave={(e) => {
              e.stopPropagation();
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setActiveDropZone((prev) => (prev === 'avatar' ? null : prev));
              }
            }}
            onDrop={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingOverSettings(false);
              setActiveDropZone(null);
              const droppedFile = e.dataTransfer?.files?.[0];
              if (droppedFile) {
                await onProfileMediaFile(droppedFile, 'avatar');
              }
            }}
            title={pick('Bấm hoặc kéo thả ảnh / GIF vào đây để đổi Avatar', 'Click or drop image / GIF here to update Avatar', '点击或拖放图片更换头像')}
            className={`absolute -top-10 left-4 sm:left-5 z-30 w-20 h-20 rounded-full cursor-pointer group transition-transform ${
              activeDropZone === 'avatar' ? 'scale-105' : 'hover:scale-[1.03]'
            }`}
          >
            <div
              className={`w-full h-full rounded-full flex items-center justify-center font-bold text-white text-2xl shadow-lg overflow-hidden relative transition-all ${
                activeDropZone === 'avatar'
                  ? 'ring-4 ring-emerald-400'
                  : isDraggingOverSettings
                  ? 'ring-4 ring-dashed ring-emerald-400/80'
                  : 'ring-4 ring-[#131823]'
              }`}
              style={{ backgroundColor: avatarColor }}
            >
              <span>{(editDisplayName || displayName || 'U')[0].toUpperCase()}</span>
              {customAvatarUrl && (
                <img
                  src={customAvatarUrl}
                  alt="Avatar"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover z-10"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              )}

              <div
                className={`absolute inset-0 z-20 flex flex-col items-center justify-center rounded-full transition-opacity pointer-events-none ${
                  activeDropZone === 'avatar'
                    ? 'opacity-100 bg-emerald-950/80'
                    : isUploadingMedia === 'avatar'
                    ? 'opacity-100 bg-slate-950/75'
                    : isDraggingOverSettings
                    ? 'opacity-85 bg-slate-950/60'
                    : 'opacity-0 group-hover:opacity-100 bg-black/55'
                }`}
              >
                {isUploadingMedia === 'avatar' ? (
                  <RefreshCw className="w-4 h-4 text-emerald-300 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4 text-emerald-300" />
                )}
                <span className="text-[10px] font-semibold text-white leading-tight mt-0.5 px-1 text-center">
                  {activeDropZone === 'avatar' ? pick('Thả ảnh', 'Drop', '松开') : 'Avatar'}
                </span>
              </div>
            </div>
          </div>

          <h4 className="text-base font-bold text-white truncate">{editDisplayName || displayName}</h4>
          <div className="text-xs text-slate-400 font-mono truncate">@{displayUsername}</div>
          <div className="my-3 h-px w-full bg-slate-800/80" />
          <p className="text-xs text-slate-300 leading-relaxed min-h-[2rem]">
            {customBio || pick('Chưa có tiểu sử cá nhân.', 'No bio added yet.', '暂无个人简介。')}
          </p>
        </div>
      </div>
    </section>
  );

  const renderCursorPreviewStage = () => (
    <section aria-label={pick('Xem trước con trỏ chuột', 'Cursor live preview', '指针实时预览')} className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <h3 className="font-semibold text-slate-200">
          {pick('2 Dạng Con Trỏ & Thử Trực Tiếp', '2 Custom Cursors & Live Stage', '两种自定义指针与测试区')}
        </h3>
        <span className="text-xs font-mono text-emerald-400 tabular-nums">
          {cursor.enabled ? `${cursor.sizePx}px · ${Math.round(cursor.opacity * 100)}%` : pick('Đã tắt', 'Off', '已关闭')}
        </span>
      </div>

      <div className="rounded-2xl bg-[#131823] border border-slate-800/90 p-4 space-y-4">
        <div className="grid grid-cols-2 gap-2.5">
          {renderCursorVariantTile(
            'normal',
            'Normal',
            pick('Mặc định & khi rê vào nút', 'Default & button hover', '默认与悬停按钮')
          )}
          {renderCursorVariantTile(
            'click',
            'Click',
            pick('Chỉ hiện khi nhấn giữ chuột', 'Shown while pressing', '仅按下鼠标时显示')
          )}
        </div>

        <div className="h-px bg-slate-800/80" />

        <div className="space-y-2">
          <div className="text-[11px] text-slate-400">
            {pick('Rê chuột hoặc nhấn giữ vào 4 ô bên dưới để thử:', 'Hover or hold down on the 4 targets below to test:', '悬停或按住下方区域测试真实指针：')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="cursor-default min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 text-slate-900 text-xs font-semibold border border-slate-200 flex items-center justify-center text-center">
              {pick('Vùng Normal', 'Normal Area', 'Normal 区域')}
            </div>
            <button
              type="button"
              className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-bold text-xs transition-[background-color,transform] duration-150 cursor-pointer"
            >
              {pick('Nút (Giữ để Click)', 'Button (Hold Click)', '按钮（按住测试）')}
            </button>
            <input
              type="text"
              readOnly
              value={pick('Ô Text', 'Text Input', 'Text 输入框')}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 outline-none"
            />
            <button
              type="button"
              disabled
              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-500 text-xs font-semibold cursor-not-allowed"
            >
              {pick('Không thể nhấn', 'Unavailable', '不可点击')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );

  return (
    <div
      id="profile-appearance-fullscreen-frame"
      data-modal-drop-boundary="true"
      className="fixed inset-0 z-50 w-screen h-[100dvh] bg-[#080c14] text-slate-100 flex flex-col overflow-hidden animate-in fade-in duration-150"
      onDragEnter={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOverSettings(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDragLeave={(e) => {
        e.stopPropagation();
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingOverSettings(false);
          setActiveDropZone(null);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOverSettings(false);
        setActiveDropZone(null);
      }}
    >
      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={avatarFileInputRef}
        onChange={onAvatarFileUpload}
        accept="image/*,.gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.svg"
        className="hidden"
      />
      <input
        type="file"
        ref={bannerFileInputRef}
        onChange={onBannerFileUpload}
        accept="image/*,.gif,.png,.jpg,.jpeg,.webp,.avif,.bmp,.svg"
        className="hidden"
      />
      <input
        type="file"
        ref={cursorFileInputRef}
        onChange={handleCursorInputChange}
        accept=".png,.svg,.webp,.gif,.jpg,.jpeg,.ico,.cur,image/*"
        className="hidden"
      />

      {/* TOP BAR CONTRACT */}
      <header className="shrink-0 h-14 sm:h-16 px-3 sm:px-6 bg-[#0b101b]/98 md:bg-[#0b101b]/95 md:backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Back + Title */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            id="studio-back-to-settings-btn"
            type="button"
            onClick={onBack}
            className="min-h-[40px] sm:min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">{pick('Quay lại Cài đặt', 'Back to Settings', '返回设置')}</span>
            <span className="sm:hidden">{pick('Quay lại', 'Back', '返回')}</span>
          </button>
          <span className="hidden sm:inline-block h-4 w-px bg-slate-800 shrink-0" aria-hidden="true" />
          <h1 className="text-sm sm:text-base font-bold text-white truncate whitespace-nowrap">
            {pick('Hồ sơ & Giao diện', 'Profile & Appearance', '个人资料与外观')}
          </h1>
        </div>

        {/* Zone 2: Section Switcher */}
        <div
          role="tablist"
          aria-label={pick('Phân mục tùy chỉnh', 'Customization sections', '自定义分区')}
          className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800 shrink-0"
        >
          {(
            [
              { id: 'all', label: pick('Tất cả', 'All', '全部') },
              { id: 'profile', label: pick('Hồ sơ', 'Profile', '个人资料') },
              { id: 'appearance', label: pick('Con trỏ & Hiển thị', 'Cursor & Display', '指针与显示') },
            ] as const
          ).map((tab) => {
            const active = sectionFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSectionFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Zone 3: Save CTA + Optional Close */}
        <div className="flex items-center gap-2 shrink-0">
          {savedSuccess && (
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              <span>{pick('Đã lưu', 'Saved', '已保存')}</span>
            </span>
          )}
          <button
            id="studio-save-settings-btn"
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="min-h-[40px] sm:min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5 stroke-[3]" />}
            <span>{pick('Lưu thay đổi', 'Save Changes', '保存更改')}</span>
          </button>
          {onCloseAll && (
            <button
              type="button"
              onClick={onCloseAll}
              className="min-w-[40px] min-h-[40px] sm:min-w-[38px] sm:min-h-[38px] rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label={pick('Đóng cài đặt', 'Close settings', '关闭设置')}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Mobile Segmented Filter Bar */}
      <div className="md:hidden shrink-0 px-3 py-2 bg-[#0b101b] border-b border-slate-800/80 flex items-center gap-1.5">
        {(
          [
            { id: 'all', label: pick('Tất cả', 'All', '全部') },
            { id: 'profile', label: pick('Hồ sơ', 'Profile', '个人资料') },
            { id: 'appearance', label: pick('Font & Con trỏ', 'Font & Cursor', '字体与指针') },
          ] as const
        ).map((tab) => {
          const active = sectionFilter === tab.id;
          return (
            <button
              key={`mob_tab_${tab.id}`}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={`flex-1 min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden lg:grid lg:grid-cols-12">
        {/* LEFT: CONTROLS COLUMN */}
        <div
          className="lg:col-span-7 xl:col-span-8 lg:h-full lg:overflow-y-auto px-4 sm:px-8 lg:px-10 py-6 space-y-8"
          style={{ paddingBottom: 'max(28px, calc(env(safe-area-inset-bottom, 0px) + 24px))' }}
        >
          {/* Mobile Inline Preview */}
          <div className="lg:hidden space-y-5">
            {showProfile && renderProfileCardPreview()}
            {showAppearance && sectionFilter === 'appearance' && renderCursorPreviewStage()}
          </div>

          {mediaError && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{mediaError}</span>
            </div>
          )}

          {/* 01. PROFILE IDENTITY & MEDIA */}
          {showProfile && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-2 pb-3 border-b border-slate-800/80">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <UserCircle2 className="w-5 h-5 text-emerald-400" />
                    <span>{pick('01. Thông tin & Ảnh Hồ sơ', '01. Profile Identity & Media', '01. 个人资料与媒体')}</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    {pick(
                      'Tên hiển thị, ảnh đại diện (PNG, JPG, WebP, GIF), ảnh bìa dài và tiểu sử cá nhân.',
                      'Customize your display name, avatar, tall cover banner, and personal bio.',
                      '自定义您的显示名称、头像、个人横幅与简介。'
                    )}
                  </p>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">
                  PNG · JPG · WebP · GIF
                </span>
              </div>

              {/* Display Name & Avatar Fallback Color */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#101520] border border-slate-800/90 p-4 space-y-2">
                  <label className="block text-xs font-semibold text-slate-200">
                    {pick('Tên hiển thị', 'Display Name', '显示名称')}
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={editDisplayName}
                    onChange={(e) => onChangeDisplayName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>

                <div className="rounded-xl bg-[#101520] border border-slate-800/90 p-4 space-y-2.5">
                  <span className="block text-xs font-semibold text-slate-200">
                    {pick('Màu nền mặc định khi chưa có ảnh', 'Fallback Avatar Color', '默认头像背景色')}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                    {AVATAR_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => onChangeAvatarColor(col)}
                        className={`w-8 h-8 rounded-lg transition-transform cursor-pointer ${
                          avatarColor === col ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: col }}
                        aria-label={col}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Avatar & Banner Upload Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(true);
                    setActiveDropZone('avatar-card');
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (activeDropZone !== 'avatar-card') setActiveDropZone('avatar-card');
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setActiveDropZone((prev) => (prev === 'avatar-card' ? null : prev));
                    }
                  }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(false);
                    setActiveDropZone(null);
                    const droppedFile = e.dataTransfer?.files?.[0];
                    if (droppedFile) {
                      await onProfileMediaFile(droppedFile, 'avatar');
                    }
                  }}
                  className={`rounded-xl p-4 space-y-3 border transition-all ${
                    activeDropZone === 'avatar-card'
                      ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-400/40'
                      : isDraggingOverSettings
                      ? 'bg-[#101520] border-dashed border-emerald-500/50'
                      : 'bg-[#101520] border-slate-800/90'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{pick('Ảnh Đại Diện (Avatar)', 'Avatar Image', '头像图片')}</div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {activeDropZone === 'avatar-card'
                        ? pick('Thả ảnh / GIF vào đây để đổi Avatar', 'Drop image / GIF here', '松开以更换头像')
                        : pick('Kéo thả trực tiếp hoặc chọn file từ thiết bị', 'Drag & drop or choose file from device', '拖放或从设备选择')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => avatarFileInputRef.current?.click()}
                      disabled={isUploadingMedia === 'avatar'}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {isUploadingMedia === 'avatar' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                      <span>{isUploadingMedia === 'avatar' ? pick('Đang tải...', 'Uploading...', '上传中...') : pick('Tải ảnh lên', 'Upload Avatar', '上传头像')}</span>
                    </button>
                    {customAvatarUrl && (
                      <button
                        type="button"
                        onClick={onClearAvatarUrl}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {pick('Xóa ảnh', 'Remove', '移除')}
                      </button>
                    )}
                  </div>
                </div>

                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(true);
                    setActiveDropZone('banner-card');
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (activeDropZone !== 'banner-card') setActiveDropZone('banner-card');
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setActiveDropZone((prev) => (prev === 'banner-card' ? null : prev));
                    }
                  }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(false);
                    setActiveDropZone(null);
                    const droppedFile = e.dataTransfer?.files?.[0];
                    if (droppedFile) {
                      await onProfileMediaFile(droppedFile, 'banner');
                    }
                  }}
                  className={`rounded-xl p-4 space-y-3 border transition-all ${
                    activeDropZone === 'banner-card'
                      ? 'bg-sky-500/15 border-sky-400 ring-2 ring-sky-400/40'
                      : isDraggingOverSettings
                      ? 'bg-[#101520] border-dashed border-sky-500/50'
                      : 'bg-[#101520] border-slate-800/90'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{pick('Ảnh Bìa Hồ Sơ (Banner)', 'Profile Cover Banner', '个人横幅背景')}</div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {activeDropZone === 'banner-card'
                        ? pick('Thả ảnh / GIF vào đây để đổi Ảnh Bìa', 'Drop image / GIF here', '松开以更换横幅')
                        : pick('Hỗ trợ ảnh tĩnh và ảnh bìa GIF động', 'Supports static images & animated GIFs', '支持静态图片与动态 GIF')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => bannerFileInputRef.current?.click()}
                      disabled={isUploadingMedia === 'banner'}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {isUploadingMedia === 'banner' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                      <span>{isUploadingMedia === 'banner' ? pick('Đang tải...', 'Uploading...', '上传中...') : pick('Tải ảnh bìa', 'Upload Banner', '上传横幅')}</span>
                    </button>
                    {customBannerUrl && (
                      <button
                        type="button"
                        onClick={onClearBannerUrl}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {pick('Xóa ảnh bìa', 'Remove', '移除')}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Banner Tagline & Bio */}
              <div className="rounded-xl bg-[#101520] border border-slate-800/90 p-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    {pick('Dòng giới thiệu trên ảnh bìa', 'Banner Tagline', '横幅签名')}
                  </label>
                  <input
                    type="text"
                    value={customBadgeText}
                    onChange={(e) => onChangeCustomBadgeText(e.target.value)}
                    placeholder={pick('Ví dụ: Đang trực tuyến trên ClSend...', 'e.g. Sharing fast with ClSend...', '例如：在线使用 ClSend...')}
                    className="w-full min-h-[42px] px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                    {pick('Tiểu sử / Lời chào', 'Personal Bio', '个人简介')}
                  </label>
                  <textarea
                    rows={3}
                    value={customBio}
                    onChange={(e) => onChangeCustomBio(e.target.value)}
                    placeholder={pick('Giới thiệu ngắn gọn về bạn...', 'Write a short bio...', '写一段简短的个人简介...')}
                    className="w-full p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white resize-none outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>
              </div>
            </section>
          )}

          {showProfile && showAppearance && <div className="border-t border-slate-800/80" />}

          {/* 02. WEB CURSOR & DISPLAY LAYOUT */}
          {showAppearance && (
            <section className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Palette className="w-5 h-5 text-emerald-400" />
                    <span>{pick('02. Con trỏ chuột Web & Hiển thị', '02. Web Cursor & Display Layout', '02. 网页指针与界面显示')}</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    {pick(
                      'Tùy chỉnh con trỏ Normal & Click (bảng màu, thuộc tính, kéo thả ảnh); ô nhập text và mục bị khóa giữ con trỏ gốc của trình duyệt.',
                      'Customize Normal & Click cursors (palette, fine properties & upload); text inputs and disabled controls use default browser cursors.',
                      '自定义常规与点击指针；文本输入框与禁用项保留系统默认指针。'
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetCursorDefaults}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{pick('Mặc định ảnh mẫu', 'Reset Classic', '恢复默认')}</span>
                  </button>

                  <button
                    id="toggle-custom-cursor-btn"
                    type="button"
                    role="switch"
                    aria-checked={cursor.enabled}
                    onClick={() => patchCursor({ customCursorEnabled: !cursor.enabled })}
                    className="min-h-[44px] flex items-center gap-2 cursor-pointer"
                    aria-label={pick('Bật con trỏ tùy chỉnh', 'Enable custom cursor', '启用自定义指针')}
                  >
                    <span className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                      {cursor.enabled ? pick('Đang bật', 'On', '开启') : pick('Đã tắt', 'Off', '关闭')}
                    </span>
                    <span
                      className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                        cursor.enabled ? 'bg-emerald-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          cursor.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              </div>

              {sectionFilter === 'all' && (
                <div className="lg:hidden">{renderCursorPreviewStage()}</div>
              )}

              {/* Cursor Color Palette */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{pick('Bảng màu con trỏ (Normal & Click)', 'Cursor Color Palette (Normal & Click)', '指针调色板')}</span>
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {pick('Text & Unavailable dùng con trỏ gốc', 'Text & Unavailable use native cursor', 'Text 与 Unavailable 使用系统默认指针')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {CURSOR_PRESETS.map((preset) => {
                    const isSelected =
                      !cursor.customImageUrl &&
                      (cursor.preset === preset.id ||
                        (cursor.fill.toUpperCase() === preset.fill &&
                          cursor.stroke.toUpperCase() === preset.stroke));
                    const thumbDataUrl = buildCursorVariantDataUrl(
                      'normal',
                      { ...DEFAULT_CURSOR_CONFIG, fill: preset.fill, stroke: preset.stroke, shadow: false },
                      22
                    );
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id, preset.fill, preset.stroke)}
                        className={`p-3 rounded-xl border text-left transition-colors flex items-center gap-2.5 cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-400/70 text-white'
                            : 'bg-[#101520] border-slate-800/90 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                          <img src={thumbDataUrl} alt="" aria-hidden="true" width={22} height={22} className="object-contain" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">
                            {pick(preset.nameVi, preset.nameEn, preset.nameZh)}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                            {preset.id === 'original' ? pick('Mặc định', 'Default', '默认') : `${preset.fill} · ${preset.stroke}`}
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#101520] border border-slate-800/90 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-slate-200">
                          {pick('Màu nền bên trong', 'Inside Fill Color', '内部填充色')}
                        </span>
                        <span className="ml-2 text-[11px] font-mono text-slate-400">{cursor.fill}</span>
                      </div>
                      <input
                        type="color"
                        value={cursor.fill}
                        onChange={(e) =>
                          patchCursor({
                            customCursorEnabled: true,
                            customCursorPreset: 'custom',
                            customCursorFill: e.target.value.toUpperCase(),
                          })
                        }
                        className="w-8 h-8 rounded-lg bg-transparent border border-slate-700 cursor-pointer p-0.5"
                        title={pick('Chọn màu nền tùy ý', 'Pick custom fill color', '自选填充颜色')}
                      />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {FILL_PALETTE.map((hex) => (
                        <button
                          key={`fill_${hex}`}
                          type="button"
                          onClick={() =>
                            patchCursor({
                              customCursorEnabled: true,
                              customCursorPreset: 'custom',
                              customCursorFill: hex,
                            })
                          }
                          className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                            cursor.fill.toUpperCase() === hex
                              ? 'ring-2 ring-emerald-400 scale-110 border-white'
                              : 'border-slate-700 opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={hex}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#101520] border border-slate-800/90 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-slate-200">
                          {pick('Màu viền ngoài', 'Border Stroke Color', '外边框颜色')}
                        </span>
                        <span className="ml-2 text-[11px] font-mono text-slate-400">{cursor.stroke}</span>
                      </div>
                      <input
                        type="color"
                        value={cursor.stroke}
                        onChange={(e) =>
                          patchCursor({
                            customCursorEnabled: true,
                            customCursorPreset: 'custom',
                            customCursorStroke: e.target.value.toUpperCase(),
                          })
                        }
                        className="w-8 h-8 rounded-lg bg-transparent border border-slate-700 cursor-pointer p-0.5"
                        title={pick('Chọn màu viền tùy ý', 'Pick custom border color', '自选边框颜色')}
                      />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {BORDER_PALETTE.map((hex) => (
                        <button
                          key={`stroke_${hex}`}
                          type="button"
                          onClick={() =>
                            patchCursor({
                              customCursorEnabled: true,
                              customCursorPreset: 'custom',
                              customCursorStroke: hex,
                            })
                          }
                          className={`w-7 h-7 rounded-lg border transition-transform cursor-pointer ${
                            cursor.stroke.toUpperCase() === hex
                              ? 'ring-2 ring-emerald-400 scale-110 border-white'
                              : 'border-slate-700 opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={hex}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Cursor Properties */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{pick('Thuộc tính con trỏ chuột', 'Cursor Properties', '指针属性设置')}</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#101520] border border-slate-800/90 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-200">
                        {pick('Kích thước', 'Size', '尺寸大小')}
                      </span>
                      <span className="text-xs font-mono text-emerald-400 tabular-nums">
                        {cursor.sizePx}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={42}
                      step={1}
                      value={cursor.sizePx}
                      onChange={(e) => {
                        const px = clampCursorSizePx(Number(e.target.value));
                        patchCursor({
                          customCursorSizePx: px,
                          customCursorSize: sizeTagFromPx(px),
                        });
                      }}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                    <div className="grid grid-cols-4 gap-1.5">
                      {QUICK_SIZES.map((px) => {
                        const active = cursor.sizePx === px;
                        return (
                          <button
                            key={px}
                            type="button"
                            onClick={() =>
                              patchCursor({
                                customCursorSizePx: px,
                                customCursorSize: sizeTagFromPx(px),
                              })
                            }
                            className={`min-h-[34px] rounded-lg text-[11px] font-mono tabular-nums font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {px}px
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#101520] border border-slate-800/90 p-4 space-y-3.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          {pick('Độ dày viền', 'Border Thickness', '边框粗细')}
                        </span>
                        <span className="text-xs font-mono text-emerald-400 tabular-nums">
                          {cursor.strokeWidth.toFixed(1)}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.2}
                        max={3.4}
                        step={0.2}
                        value={cursor.strokeWidth}
                        onChange={(e) =>
                          patchCursor({
                            customCursorStrokeWidth: clampCursorStrokeWidth(Number(e.target.value)),
                          })
                        }
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          {pick('Độ rõ nét (Opacity)', 'Opacity', '不透明度')}
                        </span>
                        <span className="text-xs font-mono text-emerald-400 tabular-nums">
                          {Math.round(cursor.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={55}
                        max={100}
                        step={5}
                        value={Math.round(cursor.opacity * 100)}
                        onChange={(e) =>
                          patchCursor({
                            customCursorOpacity: clampCursorOpacity(Number(e.target.value) / 100),
                          })
                        }
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/80">
                      <span className="text-xs font-semibold text-slate-200">
                        {pick('Đổ bóng mềm', 'Soft Drop Shadow', '柔和阴影')}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={cursor.shadow}
                        onClick={() => patchCursor({ customCursorShadow: !cursor.shadow })}
                        className="min-h-[36px] flex items-center gap-2 cursor-pointer"
                      >
                        <span className="text-[11px] text-slate-400">
                          {cursor.shadow ? pick('Bật', 'On', '开') : pick('Tắt', 'Off', '关')}
                        </span>
                        <span
                          className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                            cursor.shadow ? 'bg-emerald-500' : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                              cursor.shadow ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Drop Favorite Cursor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <MousePointer2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{pick('Kéo thả con trỏ chuột yêu thích', 'Drop Your Favorite Custom Cursor', '拖放上传自定义指针')}</span>
                  </h3>
                  <span className="text-[11px] font-mono text-slate-400">
                    PNG · SVG · WebP · GIF · CUR
                  </span>
                </div>

                {cursorUploadError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{cursorUploadError}</span>
                  </div>
                )}

                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(true);
                    setActiveDropZone('cursor-drop');
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (activeDropZone !== 'cursor-drop') setActiveDropZone('cursor-drop');
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setActiveDropZone((prev) => (prev === 'cursor-drop' ? null : prev));
                    }
                  }}
                  onDrop={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingOverSettings(false);
                    setActiveDropZone(null);
                    const file = e.dataTransfer?.files?.[0];
                    if (file) {
                      await handleCustomCursorFile(file);
                    }
                  }}
                  className={`rounded-xl border p-4 transition-all ${
                    activeDropZone === 'cursor-drop'
                      ? 'bg-emerald-500/15 border-emerald-400 ring-2 ring-emerald-400/40'
                      : isDraggingOverSettings
                      ? 'bg-[#101520] border-dashed border-emerald-500/50'
                      : 'bg-[#101520] border-dashed border-slate-700'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0 overflow-hidden">
                        {isUploadingCursor ? (
                          <RefreshCw className="w-5 h-5 text-emerald-400 animate-spin" />
                        ) : cursor.customImageUrl ? (
                          <img
                            src={cursor.customImageUrl}
                            alt={pick('Trỏ chuột tùy chỉnh', 'Custom cursor', '自定义指针')}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 object-contain"
                          />
                        ) : (
                          <Upload className="w-5 h-5 text-emerald-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">
                          {activeDropZone === 'cursor-drop'
                            ? pick('Thả tệp con trỏ vào đây ngay!', 'Drop cursor file right here!', '松开即可应用自定义指针！')
                            : cursor.customImageUrl
                            ? pick('Đang sử dụng con trỏ chuột tùy chỉnh của bạn', 'Using your favorite custom cursor', '正在使用您的自定义指针')
                            : pick('Kéo thả ảnh con trỏ yêu thích vào đây', 'Drag & drop your favorite cursor image here', '将您喜欢的指针图片拖放到此处')}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {pick(
                            'Tự động chuẩn hóa kích thước & độ mờ, áp dụng làm Normal & Click trên toàn trang.',
                            'Automatically sized for web cursors and applied as Normal & Click states.',
                            '自动适配指针尺寸与透明度，并应用于网页操作。'
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => cursorFileInputRef.current?.click()}
                        disabled={isUploadingCursor}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{cursor.customImageUrl ? pick('Đổi trỏ khác', 'Replace', '更换文件') : pick('Chọn tệp', 'Browse File', '选择文件')}</span>
                      </button>

                      {cursor.customImageUrl && (
                        <button
                          type="button"
                          onClick={() => patchCursor({ customCursorImageUrl: undefined })}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{pick('Xóa trỏ này', 'Remove', '移除')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {cursor.customImageUrl && (
                    <div className="mt-3.5 pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                        <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{pick('Vị trí điểm nhấn (Hotspot):', 'Click Hotspot Position:', '点击定位点：')}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'top-left', label: pick('Góc trên-trái (Mũi tên)', 'Top-left tip', '左上角尖端') },
                            { id: 'center', label: pick('Chính giữa (Tâm)', 'Center', '正中心') },
                          ] as const
                        ).map((opt) => {
                          const active = cursor.hotspot === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => patchCursor({ customCursorHotspot: opt.id as CustomCursorHotspot })}
                              className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Font chữ giao diện (4 phong cách theo đúng ngôn ngữ đang chọn) */}
              <div className="space-y-3 pt-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Type className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{pick('Font chữ giao diện', 'Interface Font Style', '界面字体样式')}</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {pick(
                        'Tự động áp dụng bộ font đẹp chuẩn theo đúng ngôn ngữ đang chọn (hỗ trợ đầy đủ 33 ngôn ngữ).',
                        'Automatically applies curated native fonts matching your active language (33 languages supported).',
                        '根据当前所选语言自动匹配优化字体（支持全部 33 种语言）。'
                      )}
                    </p>
                  </div>
                  {fontStyle !== 'sans' && (
                    <button
                      type="button"
                      onClick={() => setFontStyle('sans')}
                      className="text-[11px] font-medium text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{pick('Mặc định', 'Reset', '默认')}</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {fontPreviewItems.map((item) => {
                    const active = fontStyle === item.id;
                    const labelMap: Record<FontStyleId, string> = {
                      sans: pick('Hiện đại', 'Modern', '现代默认'),
                      rounded: pick('Bo tròn', 'Rounded', '圆润友好'),
                      serif: pick('Có chân', 'Serif', '衬线正式'),
                      handwriting: pick('Viết tay', 'Handwritten', '手写艺术'),
                    };
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setFontStyle(item.id)}
                        aria-pressed={active}
                        className={`relative p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 cursor-pointer min-h-[92px] ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-400/75 text-white ring-1 ring-emerald-400/30'
                            : 'bg-[#101520] border-slate-800/90 text-slate-300 hover:border-slate-700 hover:bg-[#131a27]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span
                            className="text-2xl leading-none font-semibold text-white select-none"
                            style={{ fontFamily: item.fontFamily }}
                          >
                            {item.sample}
                          </span>
                          {active && (
                            <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <div className="mt-auto min-w-0">
                          <div className="text-xs font-semibold truncate">{labelMap[item.id]}</div>
                          <div
                            className="text-[10px] text-slate-400 truncate"
                            style={{ fontFamily: item.fontFamily }}
                            title={item.fontName}
                          >
                            {item.fontName}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Display Layout Mode */}
              <div className="space-y-3 pt-1">
                <div>
                  <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{pick('Chế độ giao diện hiển thị', 'Display Layout Mode', '界面显示模式')}</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {pick(
                      'Chuyển nhanh giữa giao diện Tự động, Máy tính hoặc Điện thoại mà vẫn giữ nguyên mục đang chỉnh.',
                      'Switch seamlessly between Automatic, Desktop, or Mobile layout without losing your current screen.',
                      '在自动、桌面端或移动端布局之间快速切换。'
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        id: 'auto',
                        label: pick('Tự động', 'Auto', '自动'),
                        desc: pick('Theo kích thước màn hình', 'Responsive auto', '自适应屏幕'),
                        icon: Sparkles,
                      },
                      {
                        id: 'desktop',
                        label: pick('Máy tính', 'Desktop', '桌面端'),
                        desc: pick('Bố cục rộng nhiều cột', 'Wide multi-column', '宽屏多列'),
                        icon: Monitor,
                      },
                      {
                        id: 'mobile',
                        label: pick('Điện thoại', 'Mobile', '移动端'),
                        desc: pick('Gọn 1 tay thao tác', 'Compact touch layout', '单手紧凑'),
                        icon: Smartphone,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = viewMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeViewMode(opt.id)}
                        className={`min-h-[58px] p-3.5 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-400/70 text-white'
                            : 'bg-[#101520] border-slate-800/90 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-950 text-slate-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{opt.label}</div>
                          <div className="text-[11px] text-slate-400 truncate">{opt.desc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* RIGHT: DESKTOP LIVE PREVIEW STAGE */}
        <aside className="hidden lg:flex lg:col-span-5 xl:col-span-4 h-full overflow-y-auto border-l border-slate-800/80 bg-[#070a12] px-6 py-6 flex-col gap-6">
          {showProfile && renderProfileCardPreview()}
          {showAppearance && renderCursorPreviewStage()}
        </aside>
      </div>
    </div>
  );
};
