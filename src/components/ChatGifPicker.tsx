import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  Search,
  Trash2,
  Loader2,
  Link as LinkIcon,
  ImagePlus,
  Send,
  AlertCircle,
} from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import {
  UserGifItem,
  subscribeUserGifs,
  uploadGifToLibrary,
  addGifUrlToLibrary,
  removeGifFromLibrary,
} from '../utils/gifLibrary';
import { resolveApiUrl } from '../utils/apiOrigin';
import { resolveMediaFallbackUrl } from '../utils/fileDownload';

interface ChatGifPickerProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  isPublicRoom?: boolean;
  onSendGif: (gif: UserGifItem) => Promise<void> | void;
  variant?: 'popover' | 'sheet';
}

export const ChatGifPicker: React.FC<ChatGifPickerProps> = ({
  isOpen,
  onClose,
  userId,
  isPublicRoom = true,
  onSendGif,
  variant = 'popover',
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [gifs, setGifs] = useState<UserGifItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [gifUrlInput, setGifUrlInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !userId) return;
    const unsub = subscribeUserGifs(userId, setGifs);
    return () => unsub();
  }, [isOpen, userId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleOutside = (e: MouseEvent) => {
      if (variant !== 'popover') return;
      const target = e.target as Element | null;
      if (target?.closest?.('#attach-gif-btn')) return;
      if (panelRef.current && !panelRef.current.contains(target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [isOpen, variant, onClose]);

  if (!isOpen) return null;

  const handleUploadFiles = async (files: FileList | File[] | null) => {
    if (!files || !userId) return;
    const arr = Array.from(files);
    if (arr.length === 0) return;

    setErrorMsg(null);
    setIsUploading(true);
    setUploadPct(10);

    try {
      for (const file of arr.slice(0, 5)) {
        await uploadGifToLibrary({
          file,
          uid: userId,
          checkPublicModeration: isPublicRoom,
          onProgress: (pct) => setUploadPct(pct),
        });
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          pick('Không thể tải ảnh GIF lên.', 'Failed to upload GIF.', '无法上传 GIF。')
      );
    } finally {
      setIsUploading(false);
      setUploadPct(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gifUrlInput.trim() || !userId) return;
    setErrorMsg(null);
    setIsUploading(true);
    try {
      await addGifUrlToLibrary({
        url: gifUrlInput.trim(),
        uid: userId,
      });
      setGifUrlInput('');
      setShowUrlInput(false);
    } catch (err: any) {
      setErrorMsg(err?.message || pick('Liên kết GIF không hợp lệ.', 'Invalid GIF URL.', '无效的 GIF 链接。'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleTriggerSend = async (gif: UserGifItem) => {
    if (sendingId) return;
    setSendingId(gif.id);
    try {
      await onSendGif(gif);
      onClose();
    } finally {
      setSendingId(null);
    }
  };

  const filtered = gifs.filter((g) => {
    if (!searchQuery.trim()) return true;
    return g.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
  });

  const panelContent = (
    <div
      ref={panelRef}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          handleUploadFiles(e.dataTransfer.files);
        }
      }}
      className={`bg-slate-900 border shadow-2xl flex flex-col overflow-hidden ${
        isDragging ? 'border-emerald-400 ring-2 ring-emerald-500/30' : 'border-slate-700/90'
      } ${
        variant === 'sheet'
          ? 'w-full max-h-[75vh] rounded-t-3xl'
          : 'w-[340px] sm:w-[390px] max-w-[calc(100vw-24px)] h-[420px] rounded-2xl'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/gif,.gif"
        onChange={(e) => handleUploadFiles(e.target.files)}
        className="hidden"
      />

      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-800 bg-slate-950/75 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-mono text-[11px] font-bold">
            GIF
          </span>
          <h4 className="text-xs sm:text-sm font-bold text-white truncate">
            {pick('Kho GIF của bạn', 'Your GIF Shelf', '我的 GIF 库')}
          </h4>
          <span className="text-[11px] text-slate-400 font-mono">({gifs.length})</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowUrlInput((v) => !v)}
            title={pick('Thêm GIF bằng liên kết', 'Add GIF from URL', '通过链接添加 GIF')}
            className={`min-h-[34px] px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
              showUrlInput
                ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            {isUploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{isUploading ? `${uploadPct}%` : pick('Tải GIF lên', 'Upload GIF', '上传 GIF')}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[34px] min-h-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label={pick('Đóng', 'Close', '关闭')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search & Optional URL input */}
      <div className="p-2.5 border-b border-slate-800/80 bg-slate-950/35 space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={pick('Tìm GIF đã lưu...', 'Search saved GIFs...', '搜索已保存的 GIF...')}
            className="w-full h-8 pl-8 pr-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {showUrlInput && (
          <form onSubmit={handleAddUrl} className="flex items-center gap-1.5">
            <input
              type="url"
              value={gifUrlInput}
              onChange={(e) => setGifUrlInput(e.target.value)}
              placeholder="https://.../funny.gif"
              className="flex-1 h-8 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              disabled={!gifUrlInput.trim() || isUploading}
              className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {pick('Lưu', 'Save', '保存')}
            </button>
          </form>
        )}

        {errorMsg && (
          <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-200 text-[11px] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="truncate">{errorMsg}</span>
          </div>
        )}
      </div>

      {/* GIF Grid */}
      <div className="flex-1 overflow-y-auto p-2.5 min-h-[200px]">
        {filtered.length === 0 ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="h-full min-h-[190px] rounded-xl border border-dashed border-slate-700/80 hover:border-emerald-500/50 bg-slate-950/40 flex flex-col items-center justify-center p-5 text-center gap-2.5 cursor-pointer transition-colors"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
              <ImagePlus className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-200">
                {gifs.length === 0
                  ? pick('Chưa có ảnh GIF nào được lưu', 'No GIFs uploaded yet', '暂无保存的 GIF')
                  : pick('Không tìm thấy GIF phù hợp', 'No matching GIFs', '未找到匹配的 GIF')}
              </p>
              <p className="text-[11px] text-slate-400 max-w-[240px]">
                {pick(
                  'Bấm "Tải GIF lên" hoặc kéo thả tệp .gif vào đây để lưu và nhấn gửi ngay!',
                  'Click "Upload GIF" or drop .gif files here, then tap any GIF to send!',
                  '点击“上传 GIF”或拖放 .gif 文件到此，点击即可秒发！'
                )}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {filtered.map((gif) => {
              const src = resolveApiUrl(gif.url || gif.data || '');
              const isSending = sendingId === gif.id;
              return (
                <div
                  key={gif.id}
                  onClick={() => handleTriggerSend(gif)}
                  title={pick('Nhấn để gửi GIF ngay', 'Tap to send GIF', '点击立即发送 GIF')}
                  className="group relative aspect-square rounded-xl overflow-hidden bg-slate-950 border border-slate-800 hover:border-emerald-400/70 cursor-pointer transition-all"
                >
                  <img
                    src={src}
                    alt={gif.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.dataset.fbTried) return;
                      img.dataset.fbTried = '1';
                      void resolveMediaFallbackUrl(img.currentSrc || img.src, gif.id).then((fb) => {
                        if (fb?.url) img.src = fb.url;
                      });
                    }}
                  />

                  <span className="absolute top-1.5 left-1.5 px-1 py-0.5 rounded bg-black/70 text-[9px] font-bold text-emerald-300 border border-emerald-500/30 pointer-events-none">
                    GIF
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeGifFromLibrary(userId, gif.id);
                    }}
                    title={pick('Xóa khỏi kho GIF', 'Remove from GIF shelf', '从 GIF 库移除')}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/75 hover:bg-rose-600 text-slate-200 hover:text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between gap-1 pointer-events-none">
                    <span className="text-[10px] text-white font-medium truncate">
                      {gif.name.replace(/\.gif$/i, '')}
                    </span>
                    <span className="w-5 h-5 rounded-md bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      {isSending ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Send className="w-3 h-3" />
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Hint */}
      <div className="px-3 py-1.5 border-t border-slate-800/80 bg-slate-950/60 text-[10px] text-slate-400 flex items-center justify-between shrink-0">
        <span>{pick('Nhấn vào ảnh GIF bất kỳ để gửi ngay', 'Tap any GIF to send immediately', '点击任意 GIF 立即发送')}</span>
        <span className="font-mono text-emerald-400">.GIF</span>
      </div>
    </div>
  );

  if (variant === 'sheet') {
    return (
      <div
        className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-[1px] flex items-end justify-center animate-in fade-in duration-150"
        onClick={onClose}
      >
        {panelContent}
      </div>
    );
  }

  return panelContent;
};
