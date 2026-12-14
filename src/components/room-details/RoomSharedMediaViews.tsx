import React, { useState } from 'react';
import {
  Image as ImageIcon,
  Film,
  Play,
  Search,
  FileText,
  Download,
  Link2,
  Check,
  Copy,
} from 'lucide-react';
import { ChatMediaImage } from '../ChatMediaImage';
import { FileDocIcon } from '../FileDocIcon';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { downloadFileSafely } from '../../utils/fileDownload';
import { resolveApiUrl } from '../../utils/apiOrigin';
import { formatFileSize } from '../../utils/fileUpload';
import { CombinedMediaItem, ExtractedRoomFile, ExtractedRoomLink } from './types';

interface RoomMediaGalleryViewProps {
  mediaFilter: 'all' | 'image' | 'video';
  onSetMediaFilter: (filter: 'all' | 'image' | 'video') => void;
  combinedMediaPreview: CombinedMediaItem[];
  imagesCount: number;
  videosCount: number;
  onOpenMediaItemInViewer: (item: CombinedMediaItem) => void;
}

export const RoomMediaGalleryView: React.FC<RoomMediaGalleryViewProps> = ({
  mediaFilter,
  onSetMediaFilter,
  combinedMediaPreview,
  imagesCount,
  videosCount,
  onOpenMediaItemInViewer,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  const filtered = combinedMediaPreview.filter((item) =>
    mediaFilter === 'all' ? true : item.kind === mediaFilter
  );

  return (
    <div className="p-3.5 space-y-3">
      <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
        {(
          [
            { id: 'all', label: `${pick('Tất cả', 'All', '全部')} (${combinedMediaPreview.length})` },
            { id: 'image', label: `${pick('Ảnh', 'Photos', '图片')} (${imagesCount})` },
            { id: 'video', label: `Video (${videosCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSetMediaFilter(tab.id)}
            className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
              mediaFilter === tab.id
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-slate-500 space-y-1.5">
          <ImageIcon className="w-8 h-8 mx-auto text-slate-700" />
          <p className="text-xs font-medium text-slate-400">
            {pick('Chưa có ảnh hoặc video nào.', 'No photos or videos yet.', '暂无图片或视频。')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => onOpenMediaItemInViewer(item)}
              className="relative group rounded-lg overflow-hidden bg-slate-900 border border-slate-800 aspect-square cursor-pointer"
              title={item.name}
            >
              {item.kind === 'image' ? (
                <ChatMediaImage
                  src={item.url}
                  backupSrc={item.backupSrc}
                  alt={item.name}
                  isGif={item.isGif}
                  minHeightClass="h-full min-h-0"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                  onDownload={(e) => {
                    e.stopPropagation();
                    downloadFileSafely(item.downloadUrl || item.url, item.name);
                  }}
                />
              ) : (
                <>
                  {item.poster ? (
                    <img
                      src={resolveApiUrl(item.poster)}
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-400">
                      <Film className="w-5 h-5 text-emerald-400/70" />
                    </div>
                  )}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                    <div className="w-7 h-7 rounded-full bg-black/65 border border-white/35 flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 fill-white text-white translate-x-0.5" />
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface RoomFilesViewProps {
  subSearchQuery: string;
  onSetSubSearchQuery: (q: string) => void;
  allFiles: ExtractedRoomFile[];
  formatShortDate: (iso?: string, fallbackMs?: number) => string;
}

export const RoomFilesView: React.FC<RoomFilesViewProps> = ({
  subSearchQuery,
  onSetSubSearchQuery,
  allFiles,
  formatShortDate,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  const q = subSearchQuery.trim().toLowerCase();
  const filtered = allFiles.filter(
    (f) => !q || f.name.toLowerCase().includes(q) || f.sender.toLowerCase().includes(q)
  );

  return (
    <div className="p-3.5 space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
        <input
          type="text"
          value={subSearchQuery}
          onChange={(e) => onSetSubSearchQuery(e.target.value)}
          placeholder={pick('Tìm kiếm tệp...', 'Search files...', '搜索文件...')}
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-slate-500 space-y-1.5">
          <FileText className="w-8 h-8 mx-auto text-slate-700" />
          <p className="text-xs font-medium text-slate-400">
            {pick('Không tìm thấy tệp nào.', 'No files found.', '未找到文件。')}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-900/80 border border-transparent hover:border-slate-800 transition-colors"
            >
              <div className="shrink-0">
                <FileDocIcon fileName={file.name} mimeType={file.type} size="sm" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-100 truncate">{file.name}</p>
                <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                  {file.size ? formatFileSize(file.size) : '—'} · {file.sender} ·{' '}
                  {formatShortDate(file.time, file.timeMs)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadFileSafely(file.downloadUrl || file.url, file.name)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                title={pick('Tải xuống', 'Download', '下载')}
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface RoomLinksViewProps {
  subSearchQuery: string;
  onSetSubSearchQuery: (q: string) => void;
  allLinks: ExtractedRoomLink[];
  formatDayMonth: (iso?: string, fallbackMs?: number) => string;
}

export const RoomLinksView: React.FC<RoomLinksViewProps> = ({
  subSearchQuery,
  onSetSubSearchQuery,
  allLinks,
  formatDayMonth,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  const q = subSearchQuery.trim().toLowerCase();
  const filtered = allLinks.filter(
    (l) => !q || l.url.toLowerCase().includes(q) || l.domain.toLowerCase().includes(q)
  );

  return (
    <div className="p-3.5 space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
        <input
          type="text"
          value={subSearchQuery}
          onChange={(e) => onSetSubSearchQuery(e.target.value)}
          placeholder={pick('Tìm kiếm liên kết...', 'Search links...', '搜索链接...')}
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-slate-500 space-y-1.5">
          <Link2 className="w-8 h-8 mx-auto text-slate-700" />
          <p className="text-xs font-medium text-slate-400">
            {pick('Chưa có liên kết nào.', 'No links found.', '未找到链接。')}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.map((lnk) => (
            <div
              key={lnk.id}
              className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-900/80 border border-transparent hover:border-slate-800 transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700/70 flex items-center justify-center shrink-0 text-slate-300">
                <Link2 className="w-4 h-4" />
              </div>
              <a
                href={lnk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 group"
              >
                <p className="text-xs font-semibold text-slate-100 truncate group-hover:text-emerald-300">
                  {lnk.title}
                </p>
                <p className="text-[11px] text-sky-400 truncate mt-0.5 tabular-nums">
                  {lnk.domain} · {formatDayMonth(lnk.time, lnk.timeMs)}
                </p>
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(lnk.url);
                  setCopiedLinkId(lnk.id);
                  setTimeout(() => setCopiedLinkId(null), 1500);
                }}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                title={pick('Sao chép liên kết', 'Copy URL', '复制链接')}
              >
                {copiedLinkId === lnk.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
