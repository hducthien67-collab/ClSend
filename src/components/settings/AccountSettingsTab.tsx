import React from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  Copy,
  Globe,
  HardDrive,
  Laptop,
  Languages,
  Monitor,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Tablet,
  Trash2,
  Tv,
  Unlock,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LanguageCode, LanguageInfo } from '../../context/LanguageContext';
import { StorageEstimateInfo } from '../../utils/pwaStorageCleaner';
import { playReceiveSound } from '../../utils/sound';
import { MessageTranslationPreview } from '../MessageTranslationPreview';

interface BlockedPeerItem {
  uid: string;
  name: string;
  deviceName?: string;
}

interface AccountSettingsTabProps {
  deviceName: string;
  onChangeDeviceName: (val: string) => void;
  onRandomizeDeviceName: () => void;
  deviceType: string;
  deviceInfo: { label: string; description: string };
  pairingCode: string;
  copiedPairingCode: boolean;
  onCopyPairingCode: () => void;
  autoAccept: boolean;
  onChangeAutoAccept: (checked: boolean) => void;
  soundEnabled: boolean;
  onChangeSoundEnabled: (checked: boolean) => void;
  guardMode: 'standard' | 'verified_only';
  onChangeGuardMode: (mode: 'standard' | 'verified_only') => void;
  blockedPeers: BlockedPeerItem[];
  onUnblockPeer: (uid: string) => void;
  storageInfo: StorageEstimateInfo | null;
  storageCleanSuccess: string | null;
  isCleaningStorage: boolean;
  onCleanStorage: () => void;
  currentLang: LanguageCode;
  setLanguage: (code: LanguageCode) => void;
  messageLang: LanguageCode;
  hasCustomMessageLang: boolean;
  setMessageLang: (code: LanguageCode | null) => void;
  languages: LanguageInfo[];
  activeMessageLangObj: LanguageInfo;
  isMessageLangExpanded: boolean;
  onToggleMessageLangExpanded: () => void;
  t: (key: string) => string;
  pick: (vi: string, en: string, zh: string) => string;
}

export const AccountSettingsTab: React.FC<AccountSettingsTabProps> = ({
  deviceName,
  onChangeDeviceName,
  onRandomizeDeviceName,
  deviceType,
  deviceInfo,
  pairingCode,
  copiedPairingCode,
  onCopyPairingCode,
  autoAccept,
  onChangeAutoAccept,
  soundEnabled,
  onChangeSoundEnabled,
  guardMode,
  onChangeGuardMode,
  blockedPeers,
  onUnblockPeer,
  storageInfo,
  storageCleanSuccess,
  isCleaningStorage,
  onCleanStorage,
  currentLang,
  setLanguage,
  messageLang,
  hasCustomMessageLang,
  setMessageLang,
  languages,
  activeMessageLangObj,
  isMessageLangExpanded,
  onToggleMessageLangExpanded,
  t,
  pick,
}) => {
  const renderCurrentDeviceIcon = (sizeClass = 'w-4 h-4') => {
    switch (deviceType) {
      case 'mobile':
        return <Smartphone className={`${sizeClass} text-emerald-400`} />;
      case 'tablet':
        return <Tablet className={`${sizeClass} text-emerald-400`} />;
      case 'desktop':
        return <Monitor className={`${sizeClass} text-emerald-400`} />;
      case 'tv':
        return <Tv className={`${sizeClass} text-emerald-400`} />;
      case 'laptop':
      default:
        return <Laptop className={`${sizeClass} text-emerald-400`} />;
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div>
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <User className="w-4 h-4 text-emerald-400" />
          <span>{pick('Cài đặt Tài khoản & Thiết bị', 'Account & Device Settings', '账号与设备设置')}</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          {pick(
            'Quản lý tên thiết bị, mã ghép nối và tùy chọn truyền tệp.',
            'Manage device name, pairing code and transfer preferences.',
            '管理设备名称、配对码与传输偏好设置。'
          )}
        </p>
      </div>

      {/* Tên Thiết Bị */}
      <div style={{ '--stagger-index': 0 } as React.CSSProperties} className="clsend-enter-stagger bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-white">{t('settings.device_name_label')}</label>
          <button
            type="button"
            onClick={onRandomizeDeviceName}
            className="clsend-chip-interactive text-[11px] text-slate-400 hover:text-emerald-400 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>{pick('Tên ngẫu nhiên', 'Random name', '随机名称')}</span>
          </button>
        </div>
        <input
          type="text"
          value={deviceName}
          onChange={(e) => onChangeDeviceName(e.target.value)}
          className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
        />
      </div>

      {/* Phần cứng & Ghép nối */}
      <div style={{ '--stagger-index': 1 } as React.CSSProperties} className="clsend-enter-stagger grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            {renderCurrentDeviceIcon('w-4 h-4')}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">{deviceInfo.label}</div>
            <div className="text-[10px] text-slate-400 truncate">{deviceInfo.description}</div>
          </div>
        </div>

        <div className="bg-slate-950/60 border border-emerald-500/30 rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] text-slate-400 font-medium">{pick('Mã Ghép Nối PIN', 'Pairing PIN Code', '配对 PIN 码')}</div>
            <div className="text-xs font-mono font-black text-emerald-400 tracking-wider mt-0.5">#{pairingCode}</div>
          </div>
          <button
            type="button"
            onClick={onCopyPairingCode}
            className="clsend-chip-interactive px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {copiedPairingCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPairingCode ? pick('Đã chép', 'Copied', '已复制') : pick('Chép', 'Copy', '复制')}</span>
          </button>
        </div>
      </div>

      {/* Tùy chọn hoạt động */}
      <div style={{ '--stagger-index': 2 } as React.CSSProperties} className="clsend-enter-stagger bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3.5">
        <label className="flex items-center justify-between cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-white">{t('settings.auto_accept_title')}</div>
            <div className="text-[10px] text-slate-400">{t('settings.auto_accept_desc')}</div>
          </div>
          <input
            type="checkbox"
            checked={autoAccept}
            onChange={(e) => onChangeAutoAccept(e.target.checked)}
            className="w-4 h-4 rounded text-emerald-500 bg-slate-950 border-slate-700 cursor-pointer"
          />
        </label>

        <div className="flex items-center justify-between pt-3 border-t border-slate-800">
          <div>
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
              <span>{t('settings.sound_title')}</span>
            </div>
            <div className="text-[10px] text-slate-400">{t('settings.sound_desc')}</div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => playReceiveSound(true)}
              className="px-3 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              {pick('Thử chuông', 'Test sound', '试听')}
            </button>
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => {
                onChangeSoundEnabled(e.target.checked);
                if (e.target.checked) playReceiveSound(true);
              }}
              className="w-4 h-4 rounded text-emerald-500 bg-slate-950 border-slate-700 cursor-pointer"
            />
          </div>
        </div>

        {/* Khiên: Chỉ nhận từ nick xác minh */}
        <div className="pt-3 border-t border-slate-800 space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                  guardMode === 'verified_only'
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {guardMode === 'verified_only' ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <ShieldAlert className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  {pick('Khiên: Chỉ nick xác minh', 'Shield: Verified accounts only', '防护：仅接收已验证账号')}
                </div>
                <div className="text-[10px] text-slate-400">
                  {pick(
                    'Chặn tệp và yêu cầu gửi từ tài khoản Khách ẩn danh',
                    'Block transfers from anonymous Guest accounts',
                    '屏蔽匿名访客账号的传输请求'
                  )}
                </div>
              </div>
            </div>
            <input
              id="settings-verified-shield-toggle"
              type="checkbox"
              checked={guardMode === 'verified_only'}
              onChange={(e) => onChangeGuardMode(e.target.checked ? 'verified_only' : 'standard')}
              className="w-4 h-4 rounded text-emerald-500 bg-slate-950 border-slate-700 cursor-pointer shrink-0"
            />
          </label>

          {blockedPeers.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-rose-300 flex items-center gap-1.5">
                  <Ban className="w-3.5 h-3.5" />
                  {pick('Đã chặn ({count} thiết bị)', 'Blocked ({count} devices)', '已屏蔽 ({count} 台设备)').replace(
                    '{count}',
                    String(blockedPeers.length)
                  )}
                </span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {blockedPeers.map((bp) => (
                  <div
                    key={bp.uid}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800"
                  >
                    <span className="text-[11px] text-slate-200 truncate">
                      {bp.deviceName || bp.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUnblockPeer(bp.uid)}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>{pick('Bỏ chặn', 'Unblock', '解除屏蔽')}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bộ nhớ đệm PWA */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-400 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">
              {pick('Bộ nhớ đệm PWA', 'PWA Cache Storage', 'PWA 缓存空间')} (
              {storageInfo ? `${storageInfo.usageMb} MB` : pick('Đang đo...', 'Calculating...', '正在检测...')})
            </div>
            <div className="text-[10px] text-slate-400">
              {storageCleanSuccess ||
                pick(
                  'Dọn dẹp tệp đệm tạm để giải phóng dung lượng máy',
                  'Clean temporary caches to free up device storage',
                  '清理临时缓存以释放设备存储空间'
                )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCleanStorage}
          disabled={isCleaningStorage}
          className="clsend-chip-interactive px-3 py-1.5 rounded-lg bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{pick('Dọn dẹp', 'Clean', '清理')}</span>
        </button>
      </div>

      {/* Ngôn ngữ giao diện / Language */}
      <div style={{ '--stagger-index': 3 } as React.CSSProperties} className="clsend-enter-stagger bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold text-white">{t('settings.language')}</span>
          </div>
          <span className="text-[10px] text-slate-400">{t('settings.language_desc')}</span>
        </div>
        <div translate="no" className="notranslate grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
          {languages.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => setLanguage(lang.code)}
              className={`clsend-chip-interactive px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                currentLang === lang.code
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-sm'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <span>{lang.flag}</span>
              <span className="truncate">{lang.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Nút Ngôn ngữ tin nhắn + Xem trước bản dịch động */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl overflow-hidden">
        <button
          id="settings-message-language-btn"
          type="button"
          onClick={onToggleMessageLangExpanded}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-slate-900/60 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-400 flex items-center justify-center shrink-0">
              <Languages className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                <span>{pick('Ngôn ngữ tin nhắn', 'Message language', '消息翻译语言')}</span>
                <span className="text-[11px] font-semibold text-emerald-300">
                  {activeMessageLangObj.flag} {activeMessageLangObj.name}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 truncate mt-0.5">
                {hasCustomMessageLang
                  ? pick(
                      'Nhấn để tùy chỉnh ngôn ngữ dịch tin nhắn & xem trước trực tiếp',
                      'Click to customize message translation language & view live preview',
                      '点击自定义消息翻译语言并查看实时预览'
                    )
                  : pick(
                      'Đang đồng bộ theo ngôn ngữ giao diện · Nhấn để tùy chỉnh riêng & xem trước',
                      'Synced with UI language · Click to customize & preview',
                      '与界面语言同步 · 点击自定义并预览'
                    )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[10px] font-semibold text-sky-300">
              {isMessageLangExpanded
                ? pick('Thu gọn', 'Collapse', '收起')
                : pick('Tùy chỉnh', 'Customize', '自定义')}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                isMessageLangExpanded ? 'rotate-180 text-emerald-400' : ''
              }`}
            />
          </div>
        </button>

        {isMessageLangExpanded && (
          <div className="px-4 pb-4 pt-1 border-t border-slate-800/80 space-y-3 animate-in fade-in duration-150">
            <MessageTranslationPreview targetLang={messageLang} uiLang={currentLang} />

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold text-slate-300">
                {pick('Chọn ngôn ngữ hiển thị khi dịch tin nhắn:', 'Select target language for translated messages:', '选择消息翻译显示语言：')}
              </span>
              <button
                type="button"
                onClick={() => setMessageLang(null)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer shrink-0 ${
                  !hasCustomMessageLang
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white hover:border-slate-600'
                }`}
              >
                {pick('Theo ngôn ngữ giao diện', 'Match UI language', '跟随界面语言')}
              </button>
            </div>

            <div translate="no" className="notranslate grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {languages.map((lang) => {
                const isSelected = messageLang === lang.code;
                return (
                  <button
                    key={`msg_lang_${lang.code}`}
                    type="button"
                    onClick={() => setMessageLang(lang.code)}
                    className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span>{lang.flag}</span>
                    <span className="truncate">{lang.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
