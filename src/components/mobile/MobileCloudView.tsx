import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../supabase/config';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  setDoc, 
  deleteDoc, 
  doc, 
  updateDoc 
} from '../../supabase/firestoreCompat';
import { CloudDriveFile } from '../../types';
import { 
  Cloud, 
  Inbox,
  Upload, 
  Plus, 
  HardDrive, 
  Image as ImageIcon, 
  Video, 
  Music, 
  FileText, 
  Star, 
  Download, 
  Share2, 
  Trash2, 
  Eye, 
  Search, 
  MoreVertical, 
  X, 
  Loader2, 
  Check, 
  Camera, 
  FolderPlus,
  Play,
  Film,
  ExternalLink
} from 'lucide-react';
import { uploadFileToServer, isImageFile, isVideoFile, isAudioFile, generateImageThumbnail, generateVideoThumbnail, createClientFallbackFileInfo } from '../../utils/fileUpload';
import { VideoPreviewPlayer } from '../VideoPreviewPlayer';
import { AudioPreviewPlayer } from '../AudioPreviewPlayer';
import { downloadFileSafely, resolveMediaFallbackUrl } from '../../utils/fileDownload';
import { resolveApiUrl } from '../../utils/apiOrigin';
import { formatFileSize } from '../../utils/device';
import { FileDocIcon } from '../FileDocIcon';
import { TextFilePreview, isTextPreviewableFile } from '../TextFilePreview';
import { PresentationFilePreview, isPresentationPreviewableFile } from '../PresentationFilePreview';
import { WordFilePreview, isWordPreviewableFile } from '../WordFilePreview';
import { SpreadsheetFilePreview, isSpreadsheetPreviewableFile } from '../SpreadsheetFilePreview';
import { PdfFilePreview, isPdfPreviewableFile } from '../PdfFilePreview';
import { CloudMediaThumb } from '../CloudMediaThumb';
import { useAnimatedUnmount } from '../AnimatedPresence';
import { MobileBottomSheet } from './MobileBottomSheet';
import { trackAchievementActivity } from '../../utils/achievements';
import { openMediaInLargeViewer } from '../../utils/mediaViewerSession';
import { useLanguage, pickLang, getLocaleTag } from '../../context/LanguageContext';
import { getVideoWebWatchUrl, openVideoInWebTab } from '../../utils/videoWatch';
import { PersistentVideoPlayerModal } from '../PersistentVideoPlayerModal';
import { saveVideoToIndexedDB } from '../AllInOneVideoPlayer';
import { storeFileBlobLocally } from '../../utils/idbStorage';
import { subscribeUserCloudFiles } from '../../utils/cloudSync';
import { playDeleteSound } from '../../utils/sound';
import { prewarmSqliteEngine, recordFileOpenedSqlite } from '../../utils/sqliteFileEngine';

export const MobileCloudView: React.FC = () => {
  const { currentUser, userProfile, settings } = useAuth();
  const { t, currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const [files, setFiles] = useState<CloudDriveFile[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'image' | 'video' | 'audio' | 'document' | 'favorite'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFileAction, setSelectedFileAction] = useState<CloudDriveFile | null>(null);
  const [previewFile, setPreviewFile] = useState<CloudDriveFile | null>(null);
  const [isUploadSheetOpen, setIsUploadSheetOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [isPersistentVideoModalOpen, setIsPersistentVideoModalOpen] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const previewAnim = useAnimatedUnmount(Boolean(previewFile), 180);
  const activePreviewRef = useRef<CloudDriveFile | null>(null);
  if (previewFile) activePreviewRef.current = previewFile;
  const displayPreviewFile = previewFile || activePreviewRef.current;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const showToast = (txt: string) => {
    setToastText(txt);
    setTimeout(() => setToastText(null), 3000);
  };

  useEffect(() => {
    prewarmSqliteEngine();
  }, []);

  // Real-time listener for user's Cloud files (supports linked UIDs & email across Chrome profiles)
  useEffect(() => {
    if (!currentUser?.uid) {
      setFiles([]);
      return;
    }

    const unsubscribe = subscribeUserCloudFiles(
      currentUser,
      userProfile,
      (list) => setFiles(list),
      (err) => console.warn('Mobile cloud sync error:', err)
    );

    return () => unsubscribe();
  }, [currentUser?.uid, currentUser?.email, currentUser?.linkedEmail, (currentUser?.linkedUids || []).join(','), userProfile?.linkedEmail, (userProfile?.linkedUids || []).join(',')]);

  const MAX_CLOUD_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB
  const firestoreUsedBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  const usagePercent = Math.min(100, Math.round((firestoreUsedBytes / MAX_CLOUD_BYTES) * 100));

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !currentUser) return;

    setIsUploading(true);
    setUploadPercent(10);
    setIsUploadSheetOpen(false);

    let savedCount = 0;
    let failedCount = 0;
    let lastPolicyError = '';

    try {
      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];

        let fileUrl = '';
        let fileViewUrl = '';
        let thumb: string | null = null;
        let fileStorageType: CloudDriveFile['storageType'] | undefined;
        let fileObjectId: string | undefined;
        let fileTelegramFileId: string | undefined;
        let fileTelegramBotToken: string | undefined;
        let fileSha256: string | undefined;
        let fileDedupSaved: boolean | undefined;

        const thumbPromise: Promise<string | null> = isImageFile(file)
          ? generateImageThumbnail(file, 480, 0.75).catch(() => null)
          : isVideoFile(file)
          ? generateVideoThumbnail(file).catch(() => null)
          : Promise.resolve(null);

        try {
          const uploaded = await uploadFileToServer(
            file,
            (pct) => {
              setUploadPercent(Math.min(95, Math.round((i * 100 + pct) / fileList.length)));
            },
            { userId: currentUser.uid, isTemporary: false }
          );
          fileUrl = uploaded.url;
          fileViewUrl = uploaded.viewUrl || uploaded.url;
          fileStorageType = uploaded.storageType;
          fileObjectId = uploaded.objectId;
          fileTelegramFileId = uploaded.telegramFileId;
          fileTelegramBotToken = uploaded.telegramBotToken;
          fileSha256 = uploaded.sha256;
          fileDedupSaved = uploaded.dedupSaved;
          thumb = uploaded.thumbnail || await Promise.race([
            thumbPromise,
            new Promise<null>((res) => setTimeout(() => res(null), 800))
          ]);
        } catch (err: any) {
          if (err?.isPolicyError) {
            lastPolicyError = err.message || lastPolicyError;
            failedCount++;
            continue;
          }
          try {
            const fallback = await createClientFallbackFileInfo(file);
            fileUrl = fallback.url;
            fileViewUrl = fallback.viewUrl || fallback.url;
            thumb = fallback.thumbnail || await thumbPromise;
          } catch {
            fileUrl = '';
          }
        }

        // Safety check: Never save empty URL docs to Firestore
        if (!fileUrl || !fileUrl.trim()) {
          console.warn(`Không thể tải tệp "${file.name}" lên Cloud, bỏ qua lưu trữ rỗng`);
          failedCount++;
          continue;
        }

        const ext = file.name.split('.').pop()?.toLowerCase() || '';
        let category: 'image' | 'video' | 'audio' | 'document' | 'other' = 'other';
        if (isImageFile(file)) category = 'image';
        else if (isVideoFile(file)) category = 'video';
        else if (file.type.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'opus', 'wma'].includes(ext)) category = 'audio';
        else if (
          isPresentationPreviewableFile(file.name, file.type) ||
          isWordPreviewableFile(file.name, file.type) ||
          isSpreadsheetPreviewableFile(file.name, file.type) ||
          isTextPreviewableFile(file.name, file.type) ||
          ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pps', 'ppsx', 'odp', 'ods', 'odt', 'rtf', 'key', 'pages', 'txt', 'zip'].includes(ext)
        ) category = 'document';

        const safeUrl = (fileUrl && fileUrl.length < 700000) ? fileUrl : '';
        const safeViewUrl = (fileViewUrl && fileViewUrl.length < 700000) ? fileViewUrl : safeUrl;
        const safeThumb = (thumb && thumb.length < 700000) ? thumb : null;

        if (!safeUrl || !safeUrl.trim()) {
          console.warn(`Không thể tải tệp "${file.name}" lên Cloud do liên kết rỗng`);
          failedCount++;
          continue;
        }

        const docId = `cf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

        await setDoc(doc(db, 'cloud_files', docId), {
          id: docId,
          userId: currentUser.uid,
          userEmail: (currentUser.email || '').trim().toLowerCase(),
          userName: currentUser.displayName || settings?.deviceName || pick('Người dùng', 'User', '用户'),
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          url: safeUrl,
          viewUrl: safeViewUrl,
          thumbnail: safeThumb,
          category: category,
          isFavorite: false,
          ...(fileStorageType ? { storageType: fileStorageType } : {}),
          ...(fileObjectId ? { objectId: fileObjectId } : {}),
          ...(fileTelegramFileId ? { telegramFileId: fileTelegramFileId } : {}),
          ...(fileTelegramBotToken ? { telegramBotToken: fileTelegramBotToken } : {}),
          ...(fileSha256 ? { sha256: fileSha256 } : {}),
          ...(fileDedupSaved ? { dedupSaved: true } : {}),
          createdAt: new Date().toISOString()
        });

        // Tự động lưu video vào IndexedDB bền vững để mở xem ngay lập tức không cần tải lên lại
        if (category === 'video' || file.type.startsWith('video/')) {
          saveVideoToIndexedDB({
            id: docId,
            title: file.name,
            blob: file,
            size: formatFileSize(file.size)
          }).catch(() => {});
          storeFileBlobLocally(docId, file).catch(() => {});
          storeFileBlobLocally(file.name, file).catch(() => {});
        }
        savedCount++;
        trackAchievementActivity(currentUser.uid, 'cloud_upload').catch(() => {});
      }

      if (savedCount === 0) {
        showToast(lastPolicyError || pick('Không thể lưu tệp lên Cloud. Vui lòng kiểm tra kết nối và thử lại.', 'Could not save files to Cloud. Please check connection and try again.', '无法将文件保存到云盘，请检查网络连接后重试。'));
      } else if (failedCount > 0) {
        showToast(
          pick('Đã lưu {saved}/{total} tệp vào Kho Cloud.', 'Saved {saved}/{total} file(s) to Cloud Drive.', '已将 {saved}/{total} 个文件保存到云盘。')
            .replace('{saved}', String(savedCount))
            .replace('{total}', String(fileList.length))
        );
      } else {
        showToast(pick('Đã lưu {count} tệp vào Kho Cloud!', 'Saved {count} file(s) to Cloud Drive!', '已保存 {count} 个文件到云盘！').replace('{count}', String(savedCount)));
      }
    } catch (err) {
      console.error('Upload error:', err);
      showToast(pick('Lỗi khi tải tệp lên Cloud.', 'Error uploading files to Cloud.', '上传文件到云盘时出错。'));
    } finally {
      setIsUploading(false);
      setUploadPercent(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleToggleFavorite = async (file: CloudDriveFile) => {
    try {
      await updateDoc(doc(db, 'cloud_files', file.id), {
        isFavorite: !file.isFavorite
      });
      showToast(file.isFavorite ? pick('Đã bỏ yêu thích', 'Removed from favorites', '已取消收藏') : pick('Đã thêm vào yêu thích', 'Added to favorites', '已添加到收藏'));
    } catch {}
  };

  const handleDeleteFile = async (file: CloudDriveFile) => {
    playDeleteSound();
    try {
      await deleteDoc(doc(db, 'cloud_files', file.id));
      const objectId =
        file.objectId ||
        (file.url?.includes('/api/storage/') ? file.url.split('/').pop()?.split('?')[0] : '');
      if (objectId) {
        await fetch(`/api/storage/object/${encodeURIComponent(objectId)}`, { method: 'DELETE' }).catch(() => {});
      } else if (file.url?.includes('/api/files/')) {
        const serverFilename = file.url.split('/').pop()?.split('?')[0];
        if (serverFilename) {
          await fetch(`/api/files/${encodeURIComponent(serverFilename)}`, { method: 'DELETE' }).catch(() => {});
        }
      }
      setSelectedFileAction(null);
      showToast(pick('Đã xóa "{name}" khỏi Cloud', 'Removed "{name}" from Cloud', '已从云盘删除 "{name}"').replace('{name}', file.name));
    } catch {
      showToast(pick('Không thể xóa tệp', 'Unable to delete file', '无法删除文件'));
    }
  };

  // Nhấn vào thẻ video, hình ảnh hoặc bài trình chiếu/văn bản: mở xem ngay
  const handleMobileCardClick = (file: CloudDriveFile) => {
    void recordFileOpenedSqlite(file.id);
    const isImage = file.category === 'image' || isImageFile(file);
    const isVideo = !isImage && (file.category === 'video' || isVideoFile(file));
    const mediaSrc = file.viewUrl || file.url;

    if ((isVideo || isImage) && mediaSrc) {
      openMediaInLargeViewer({
        source: 'cloud',
        activeItem: {
          id: file.id,
          name: file.name,
          title: file.name,
          src: mediaSrc,
          thumbnail: file.thumbnail || null,
          size: file.size,
          type: isVideo ? 'video' : 'image',
          mimeType: file.type,
          createdAt: file.createdAt,
        },
      });
      return;
    }

    if (
      (isPdfPreviewableFile(file.name, file.type) ||
        isPresentationPreviewableFile(file.name, file.type) ||
        isWordPreviewableFile(file.name, file.type) ||
        isSpreadsheetPreviewableFile(file.name, file.type) ||
        isTextPreviewableFile(file.name, file.type) ||
        file.category === 'audio' ||
        isAudioFile(file)) &&
      (mediaSrc || file.id)
    ) {
      setPreviewFile(file);
      return;
    }

    setSelectedFileAction(file);
  };

  const filteredFiles = files.filter((f) => {
    const matchesSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (selectedCategory === 'all') return true;
    if (selectedCategory === 'favorite') return f.isFavorite;
    if (selectedCategory === 'image') return f.category === 'image' || isImageFile(f);
    if (selectedCategory === 'video') return !isImageFile(f) && (f.category === 'video' || isVideoFile(f));
    if (selectedCategory === 'document') {
      return (
        f.category === 'document' ||
        isPdfPreviewableFile(f.name, f.type) ||
        isPresentationPreviewableFile(f.name, f.type) ||
        isWordPreviewableFile(f.name, f.type) ||
        isSpreadsheetPreviewableFile(f.name, f.type) ||
        isTextPreviewableFile(f.name, f.type)
      );
    }
    if (selectedCategory === 'audio') return f.category === 'audio' || isAudioFile(f);
    return f.category === selectedCategory;
  });

  return (
    <div className="w-full max-w-md mx-auto flex-1 flex flex-col px-3 py-2.5 space-y-3 overscroll-contain relative pb-20 no-scrollbar">
      {/* Hidden Upload Inputs */}
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*,video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleUploadFiles(e.target.files)}
      />
      <input
        type="file"
        ref={fileInputRef}
        multiple
        className="hidden"
        onChange={(e) => handleUploadFiles(e.target.files)}
      />

      {/* Toast */}
      {toastText && (
        <div className="fixed top-16 left-3.5 right-3.5 z-50 p-3 rounded-2xl bg-emerald-950/95 border border-emerald-500/50 text-emerald-200 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="flex-1 truncate">{toastText}</span>
        </div>
      )}

      {/* Top Cloud Storage Header */}
      <div className="clsend-enter p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 shadow-sm space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <Inbox className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[11px] font-bold text-white truncate">{t('drive.mobile_header')}</h2>
              <p className="text-[9px] text-slate-400 truncate">{t('drive.mobile_sub')}</p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-[10px] font-mono font-bold tabular-nums text-white">
              {formatFileSize(firestoreUsedBytes)}
            </span>
            <span className="text-[10px] font-mono text-slate-400"> / 10 GB</span>
            <span
              className={`ml-1.5 text-[10px] font-mono font-bold tabular-nums ${
                usagePercent >= 90 ? 'text-rose-400' : usagePercent >= 75 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {usagePercent}%
            </span>
          </div>
        </div>
        <div className="w-full h-1.5 bg-slate-800/80 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              usagePercent >= 90
                ? 'bg-gradient-to-r from-rose-500 to-rose-400'
                : usagePercent >= 75
                ? 'bg-gradient-to-r from-amber-500 to-amber-400'
                : 'bg-gradient-to-r from-emerald-500 to-teal-400'
            }`}
            style={{ width: `${firestoreUsedBytes > 0 ? Math.max(1, usagePercent) : 0}%` }}
          />
        </div>
      </div>

      {/* Category Filter Pills (Horizontal Scroll) */}
      <div className="clsend-enter flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar text-xs">
        {[
          { id: 'all' as const, label: t('drive.filter_all'), count: files.length },
          { id: 'image' as const, label: t('drive.filter_image'), count: files.filter(f => f.category === 'image' || isImageFile(f)).length },
          { id: 'video' as const, label: t('drive.filter_video'), count: files.filter(f => !isImageFile(f) && (f.category === 'video' || isVideoFile(f))).length },
          {
            id: 'document' as const,
            label: t('drive.filter_doc'),
            count: files.filter(
              (f) =>
                f.category === 'document' ||
                isPdfPreviewableFile(f.name, f.type) ||
                isPresentationPreviewableFile(f.name, f.type) ||
                isWordPreviewableFile(f.name, f.type) ||
                isSpreadsheetPreviewableFile(f.name, f.type) ||
                isTextPreviewableFile(f.name, f.type)
            ).length,
          },
          { id: 'favorite' as const, label: t('drive.filter_fav'), count: files.filter(f => f.isFavorite).length },
        ].map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`clsend-nav-item px-2.5 py-1 rounded-lg font-medium text-[11px] whitespace-nowrap transition-all ${
              selectedCategory === cat.id
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            {cat.label} ({cat.count})
          </button>
        ))}
        <button
          type="button"
          onClick={() => setIsPersistentVideoModalOpen(true)}
          className="px-2.5 py-1 rounded-lg font-medium text-[11px] whitespace-nowrap bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 shrink-0 cursor-pointer"
          title={pick('Khung xem Video (F5 không mất)', 'Video Frame (Persists on reload)', '视频播放器（刷新不丢失）')}
        >
          <Film className="w-3 h-3 text-emerald-400" />
          <span>{pick('Khung Video', 'Video Frame', '视频框架')}</span>
        </button>
      </div>

      {/* Uploading progress banner */}
      {isUploading && (
        <div className="p-2.5 rounded-xl bg-slate-900 border border-emerald-500/40 space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-emerald-400 font-bold flex items-center gap-1 text-[11px]">
              <Loader2 className="w-3 h-3 animate-spin" />
              {pick('Đang lưu tệp lên Cloud...', 'Saving file to Cloud...', '正在保存文件到云盘...')}
            </span>
            <span className="font-mono text-white font-bold text-[11px]">{uploadPercent || 10}%</span>
          </div>
          <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${uploadPercent || 10}%` }} />
          </div>
        </div>
      )}

      {/* File Grid (2-columns) */}
      <div key={selectedCategory} className="clsend-enter flex-1 flex flex-col">
      {filteredFiles.length === 0 ? (
        <div className="flex-1 min-h-[160px] rounded-xl border border-dashed border-slate-800 bg-slate-900/30 flex flex-col items-center justify-center p-5 text-center space-y-1.5">
          <HardDrive className="w-7 h-7 text-slate-600" />
          <p className="text-[11px] font-bold text-slate-300">{pick('Chưa có tệp tin nào trong mục này', 'No files in this category yet', '此分类中暂无文件')}</p>
          <p className="text-[10px] text-slate-500">{pick('Bấm dấu (+) bên dưới để tải ảnh hoặc tệp lên Cloud.', 'Tap (+) below to upload photos or files to Cloud.', '点击下方 (+) 按钮上传图片或文件到云盘。')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {filteredFiles.map((file, fileIdx) => (
            <div
              key={file.id}
              onClick={() => handleMobileCardClick(file)}
              style={{ '--stagger-index': Math.min(fileIdx, 10) } as React.CSSProperties}
              className="scroll-card-item clsend-card-grid-item clsend-enter-stagger clsend-card-interactive p-2 rounded-xl bg-slate-900/95 border border-slate-800 hover:border-emerald-500/40 flex flex-col justify-between space-y-1.5 shadow-sm active:scale-98 transition-[border-color,transform] duration-150 cursor-pointer relative group"
            >
              {/* Thumbnail */}
              <div className="w-full h-20 rounded-lg bg-slate-950 flex items-center justify-center overflow-hidden border border-slate-800 relative">
                <CloudMediaThumb file={file} iconSize="sm" compact={true} showDocLabel={false} />
              </div>

              {/* Title & Info */}
              <div className="space-y-0.5">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="text-[11px] font-bold text-white truncate flex-1" title={file.name}>
                    {file.name}
                  </h4>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedFileAction(file);
                    }}
                    className="p-1 rounded text-slate-400 hover:text-white shrink-0"
                    title={pick('Tùy chọn tệp', 'File options', '文件选项')}
                  >
                    <MoreVertical className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[9px] text-slate-400">
                  <span>{formatFileSize(file.size)}</span>
                  {file.isFavorite && <Star className="w-2.5 h-2.5 text-yellow-400 fill-yellow-400" />}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Floating Action Button (FAB +) for Mobile Upload */}
      <button
        type="button"
        onClick={() => setIsUploadSheetOpen(true)}
        className="fixed right-4 bottom-20 z-40 w-13 h-13 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center shadow-xl shadow-emerald-500/25 active:scale-90 transition-all cursor-pointer"
        title={pick('Tải tệp lên Cloud', 'Upload to Cloud', '上传到云盘')}
      >
        <Plus className="w-7 h-7 stroke-[2.5]" />
      </button>

      {/* Upload Bottom Sheet */}
      <MobileBottomSheet
        isOpen={isUploadSheetOpen}
        onClose={() => setIsUploadSheetOpen(false)}
        title={pick('Tải Lên Kho Cloud', 'Upload to Cloud Drive', '上传到云盘')}
        subtitle={pick('Chọn nguồn tệp bạn muốn lưu trữ:', 'Choose a file source to store:', '选择要存储的文件来源：')}
        icon={<Upload className="w-5 h-5 text-emerald-400" />}
      >
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setIsUploadSheetOpen(false);
              cameraInputRef.current?.click();
            }}
            className="clsend-card-interactive p-3.5 rounded-2xl bg-slate-800 border border-slate-700 flex flex-col items-center justify-center gap-2 active:scale-95 transition-all text-center"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white">{pick('Chụp ảnh / Quay video', 'Take Photo / Video', '拍照 / 录像')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsUploadSheetOpen(false);
              fileInputRef.current?.click();
            }}
            className="clsend-card-interactive p-3.5 rounded-2xl bg-slate-800 border border-slate-700 flex flex-col items-center justify-center gap-2 active:scale-95 transition-all text-center"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center">
              <FolderPlus className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white">{pick('Chọn tệp từ máy', 'Choose from device', '从设备选择文件')}</span>
          </button>
        </div>
      </MobileBottomSheet>

      {/* File Action Bottom Sheet */}
      <MobileBottomSheet
        isOpen={Boolean(selectedFileAction)}
        onClose={() => setSelectedFileAction(null)}
        title={selectedFileAction?.name || pick('Chi tiết tệp', 'File details', '文件详情')}
        subtitle={selectedFileAction ? `${formatFileSize(selectedFileAction.size)} • ${new Date(selectedFileAction.createdAt).toLocaleDateString(getLocaleTag(currentLang))}` : ''}
        icon={<FileText className="w-5 h-5 text-emerald-400" />}
      >
        {selectedFileAction && (
          <div className="space-y-2 pt-1">
            {/* Download */}
            <button
              type="button"
              onClick={() => {
                if (!selectedFileAction.url || !selectedFileAction.url.trim()) {
                  showToast(pick('Tệp "{name}" không có dữ liệu do bị gián đoạn khi tải lên.', 'File "{name}" has no data because upload was interrupted.', '文件 "{name}" 因上传中断而没有数据。').replace('{name}', selectedFileAction.name));
                  setSelectedFileAction(null);
                  return;
                }
                downloadFileSafely(selectedFileAction.url, selectedFileAction.name, undefined, [selectedFileAction.id]);
                setSelectedFileAction(null);
              }}
              className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all"
            >
              <Download className="w-4 h-4" />
              <span>{pick('Tải về máy tính / điện thoại', 'Download to device', '下载到设备')}</span>
            </button>

            {/* Watch Video on Dedicated Web Tab */}
            {(selectedFileAction.category === 'video' || isVideoFile(selectedFileAction)) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedFileAction;
                    setSelectedFileAction(null);
                    setPreviewFile(target);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all cursor-pointer"
                >
                  <Film className="w-4 h-4 text-emerald-400" />
                  <span>{pick('Xem video trực tiếp (Khung xem All-in-One)', 'Watch video directly (All-in-One Player)', '直接观看视频（全能播放器）')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = selectedFileAction;
                    setSelectedFileAction(null);
                    openMediaInLargeViewer({
                      source: 'cloud',
                      activeItem: {
                        id: target.id,
                        name: target.name,
                        title: target.name,
                        src: target.viewUrl || target.url,
                        thumbnail: target.thumbnail || null,
                        size: target.size,
                        type: 'video',
                        mimeType: target.type,
                        createdAt: target.createdAt,
                      },
                    });
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>{pick('Xem trên Trang Riêng (0% Lag)', 'Watch on Dedicated Page (0% Lag)', '在独立页面观看（0% 延迟）')}</span>
                </button>
              </>
            )}

            {/* Preview if image */}
            {(selectedFileAction.thumbnail || selectedFileAction.category === 'image' || isImageFile(selectedFileAction)) && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedFileAction;
                  setSelectedFileAction(null);
                  openMediaInLargeViewer({
                    source: 'cloud',
                    activeItem: {
                      id: target.id,
                      name: target.name,
                      title: target.name,
                      src: target.viewUrl || target.url,
                      thumbnail: target.thumbnail || null,
                      size: target.size,
                      type: 'image',
                      mimeType: target.type,
                      createdAt: target.createdAt,
                    },
                  });
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all"
              >
                <Eye className="w-4 h-4 text-sky-400" />
                <span>{pick('Xem ảnh phóng to', 'View enlarged image', '查看大图')}</span>
              </button>
            )}

            {/* Preview if presentation (.ppt, .pptx, .odp) */}
            {isPresentationPreviewableFile(selectedFileAction.name, selectedFileAction.type) && (selectedFileAction.url || selectedFileAction.viewUrl || selectedFileAction.id) && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedFileAction;
                  setSelectedFileAction(null);
                  setPreviewFile(target);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-orange-300 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all cursor-pointer"
              >
                <Eye className="w-4 h-4 text-orange-400" />
                <span>{pick('Xem bài trình chiếu trực tiếp', 'View presentation slides', '直接查看演示文稿')}</span>
              </button>
            )}

            {/* Preview if Word document */}
            {isWordPreviewableFile(selectedFileAction.name, selectedFileAction.type) && (selectedFileAction.url || selectedFileAction.viewUrl || selectedFileAction.id) && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedFileAction;
                  setSelectedFileAction(null);
                  setPreviewFile(target);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all cursor-pointer"
              >
                <Eye className="w-4 h-4 text-sky-400" />
                <span>{pick('Xem tài liệu Word trực tiếp', 'View Word document', '直接查看 Word 文档')}</span>
              </button>
            )}

            {/* Preview if Excel / Spreadsheet */}
            {isSpreadsheetPreviewableFile(selectedFileAction.name, selectedFileAction.type) && (selectedFileAction.url || selectedFileAction.viewUrl || selectedFileAction.id) && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedFileAction;
                  setSelectedFileAction(null);
                  setPreviewFile(target);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all cursor-pointer"
              >
                <Eye className="w-4 h-4 text-emerald-400" />
                <span>{pick('Xem bảng tính Excel trực tiếp', 'View spreadsheet', '直接查看表格')}</span>
              </button>
            )}

            {/* Preview if PDF */}
            {isPdfPreviewableFile(selectedFileAction.name, selectedFileAction.type) && (selectedFileAction.url || selectedFileAction.viewUrl || selectedFileAction.id) && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedFileAction;
                  setSelectedFileAction(null);
                  setPreviewFile(target);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all cursor-pointer"
              >
                <Eye className="w-4 h-4 text-rose-400" />
                <span>{pick('Xem tài liệu PDF trực tiếp', 'View PDF document', '直接查看 PDF 文档')}</span>
              </button>
            )}

            {/* Preview if audio */}
            {(selectedFileAction.category === 'audio' || isAudioFile(selectedFileAction)) && (selectedFileAction.url || selectedFileAction.viewUrl || selectedFileAction.id) && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedFileAction;
                  setSelectedFileAction(null);
                  setPreviewFile(target);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-violet-300 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all cursor-pointer"
              >
                <Music className="w-4 h-4 text-violet-400" />
                <span>{pick('Nghe tệp âm thanh trực tiếp', 'Play audio directly', '直接播放音频')}</span>
              </button>
            )}

            {/* Preview if text document */}
            {!isPdfPreviewableFile(selectedFileAction.name, selectedFileAction.type) &&
              !isWordPreviewableFile(selectedFileAction.name, selectedFileAction.type) &&
              !isSpreadsheetPreviewableFile(selectedFileAction.name, selectedFileAction.type) &&
              !isPresentationPreviewableFile(selectedFileAction.name, selectedFileAction.type) &&
              isTextPreviewableFile(selectedFileAction.name, selectedFileAction.type) &&
              (selectedFileAction.url || selectedFileAction.viewUrl || selectedFileAction.id) && (
              <button
                type="button"
                onClick={() => {
                  const target = selectedFileAction;
                  setSelectedFileAction(null);
                  setPreviewFile(target);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all cursor-pointer"
              >
                <Eye className="w-4 h-4 text-emerald-400" />
                <span>{pick('Xem trực tiếp nội dung văn bản', 'View text content directly', '直接查看文本内容')}</span>
              </button>
            )}

            {/* Favorite */}
            <button
              type="button"
              onClick={() => {
                handleToggleFavorite(selectedFileAction);
                setSelectedFileAction(null);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 border border-slate-700 active:scale-98 transition-all"
            >
              <Star className={`w-4 h-4 ${selectedFileAction.isFavorite ? 'text-yellow-400 fill-yellow-400' : 'text-slate-400'}`} />
              <span>{selectedFileAction.isFavorite ? pick('Bỏ yêu thích', 'Remove favorite', '取消收藏') : pick('Đánh dấu yêu thích', 'Add to favorites', '添加到收藏')}</span>
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={() => handleDeleteFile(selectedFileAction)}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-semibold text-xs flex items-center justify-center gap-2 border border-rose-500/30 active:scale-98 transition-all"
            >
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span>{pick('Xóa tệp khỏi Cloud', 'Delete file from Cloud', '从云盘删除文件')}</span>
            </button>
          </div>
        )}
      </MobileBottomSheet>

      {/* Fullscreen Media, Presentation & Video Preview */}
      {previewAnim.shouldRender && displayPreviewFile && (() => {
        const pf = displayPreviewFile;
        const isImgPf = pf.category === 'image' || isImageFile(pf);
        const isVidPf = !isImgPf && (pf.category === 'video' || isVideoFile(pf));
        const isAudPf = !isImgPf && !isVidPf && (pf.category === 'audio' || isAudioFile(pf));
        const isPdfPf = !isImgPf && !isVidPf && !isAudPf && isPdfPreviewableFile(pf.name, pf.type);
        const isPptPf = !isImgPf && !isVidPf && !isAudPf && !isPdfPf && isPresentationPreviewableFile(pf.name, pf.type);
        const isWordPf = !isImgPf && !isVidPf && !isAudPf && !isPdfPf && !isPptPf && isWordPreviewableFile(pf.name, pf.type);
        const isSheetPf = !isImgPf && !isVidPf && !isAudPf && !isPdfPf && !isPptPf && !isWordPf && isSpreadsheetPreviewableFile(pf.name, pf.type);
        const isTxtPf = !isImgPf && !isVidPf && !isAudPf && !isPdfPf && !isPptPf && !isWordPf && !isSheetPf && isTextPreviewableFile(pf.name, pf.type);
        const isDocPf = isPdfPf || isPptPf || isWordPf || isSheetPf || isTxtPf;
        return (
        <div
          onClick={() => setPreviewFile(null)}
          className={`fixed inset-0 z-50 bg-black/95 flex flex-col ${
            previewAnim.isClosing ? 'clsend-backdrop-exit pointer-events-none' : 'clsend-backdrop-enter'
          }`}
        >
          {/* Header Bar */}
          <div
            className="w-full flex items-center justify-between px-3 py-2.5 sm:px-4 sm:py-3 border-b border-slate-800/80 bg-slate-950/90 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <FileDocIcon fileName={pf.name} mimeType={pf.type} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate max-w-[210px] sm:max-w-md">{pf.name}</p>
                <p className="text-[10px] text-slate-400">{formatFileSize(pf.size)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
                className="p-2 rounded-xl bg-slate-800/90 text-emerald-400 hover:text-white flex items-center gap-1 text-xs font-semibold border border-slate-700 shadow-md active:scale-95"
                title={pick('Tải về máy', 'Download', '下载')}
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">{pick('Tải về', 'Download', '下载')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="p-2 rounded-xl bg-slate-800/90 text-slate-300 hover:text-white border border-slate-700 shadow-md active:scale-95"
                title={pick('Đóng', 'Close', '关闭')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Media Content */}
          <div
            className={`w-full flex-1 min-h-0 flex ${
              isDocPf ? 'flex-col p-2 sm:p-4 overflow-hidden' : 'items-center justify-center p-2 sm:p-4 overflow-auto'
            } ${previewAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'}`}
            onClick={(e) => e.stopPropagation()}
          >
            {isVidPf ? (
              <VideoPreviewPlayer
                src={pf.viewUrl || pf.url}
                fallbackUrl={pf.url}
                fileId={pf.id}
                fileName={pf.name}
                fileSize={pf.size}
                onDownload={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
              />
            ) : isAudPf ? (
              <div className="w-full max-w-lg">
                <AudioPreviewPlayer
                  src={pf.viewUrl || pf.url}
                  fileId={pf.id}
                  fileName={pf.name}
                />
              </div>
            ) : isImgPf ? (
              <img
                src={resolveApiUrl(pf.viewUrl || pf.url || pf.thumbnail || '')}
                alt={pf.name}
                className="max-w-full max-h-[84dvh] object-contain rounded-2xl shadow-2xl"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fbTried) return;
                  img.dataset.fbTried = '1';
                  void resolveMediaFallbackUrl(img.currentSrc || img.src, pf.id, {
                    allowManifestAssembly: true,
                    maxManifestBytes: 80 * 1024 * 1024,
                  }).then((fb) => {
                    if (fb?.url) img.src = fb.url;
                  });
                }}
              />
            ) : isPdfPf && (pf.url || pf.viewUrl || pf.id) ? (
              <div className="w-full flex-1 min-h-0 flex flex-col">
                <PdfFilePreview
                  src={pf.viewUrl || pf.url}
                  fileId={pf.id}
                  fileName={pf.name}
                  fileSize={pf.size}
                  mimeType={pf.type}
                  onDownload={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
                />
              </div>
            ) : isPptPf && (pf.url || pf.viewUrl || pf.id) ? (
              <div className="w-full flex-1 min-h-0 flex flex-col">
                <PresentationFilePreview
                  src={pf.viewUrl || pf.url}
                  fileId={pf.id}
                  fileName={pf.name}
                  fileSize={pf.size}
                  mimeType={pf.type}
                  onDownload={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
                />
              </div>
            ) : isWordPf && (pf.url || pf.viewUrl || pf.id) ? (
              <div className="w-full flex-1 min-h-0 flex flex-col">
                <WordFilePreview
                  src={pf.viewUrl || pf.url}
                  fileId={pf.id}
                  fileName={pf.name}
                  fileSize={pf.size}
                  mimeType={pf.type}
                  onDownload={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
                />
              </div>
            ) : isSheetPf && (pf.url || pf.viewUrl || pf.id) ? (
              <div className="w-full flex-1 min-h-0 flex flex-col">
                <SpreadsheetFilePreview
                  src={pf.viewUrl || pf.url}
                  fileId={pf.id}
                  fileName={pf.name}
                  fileSize={pf.size}
                  mimeType={pf.type}
                  onDownload={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
                />
              </div>
            ) : isTxtPf && (pf.url || pf.viewUrl || pf.id) ? (
              <div className="w-full flex-1 min-h-0 flex flex-col">
                <TextFilePreview
                  src={pf.viewUrl || pf.url}
                  fileId={pf.id}
                  fileName={pf.name}
                  fileSize={pf.size}
                  mimeType={pf.type}
                  onDownload={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
                />
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center gap-3 text-center max-w-sm">
                <FileDocIcon fileName={pf.name} mimeType={pf.type} size="hero" />
                <p className="text-sm font-bold text-white truncate w-full">{pf.name}</p>
                <p className="text-xs text-slate-400">{formatFileSize(pf.size)}</p>
                <button
                  type="button"
                  onClick={() => downloadFileSafely(pf.url, pf.name, undefined, [pf.id])}
                  className="mt-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>{pick('Tải tệp về máy', 'Download file', '下载文件')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Khung Xem Video Trực Tiếp & IndexedDB Bền Vững trên Mobile */}
      {isPersistentVideoModalOpen && (
        <PersistentVideoPlayerModal
          onClose={() => setIsPersistentVideoModalOpen(false)}
        />
      )}
    </div>
  );
};
