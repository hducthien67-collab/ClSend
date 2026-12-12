import React from 'react';
import {
  X,
  Film,
  Send,
  FileText,
  Folder,
  AlignLeft,
  Clipboard,
  Cloud,
  HardDrive,
  ExternalLink,
} from 'lucide-react';
import { PresenceDevice, CloudDriveFile } from '../types';
import { SendFileItem } from '../SendView';
import { formatFileSize } from '../../utils/device';
import { ViewportModalPortal } from '../ViewportModalPortal';
import { CloudDrivePickerModal } from '../CloudDrivePickerModal';
import { VideoPreviewPlayer } from '../VideoPreviewPlayer';
import { RichChatInput } from '../RichChatInput';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { useAnimatedUnmount, useAnimatedValue } from '../AnimatedPresence';

interface SendModalsProps {
  isCloudPickerOpen: boolean;
  onCloseCloudPicker: () => void;
  onCloudFilesAdded: (files: CloudDriveFile[]) => void;
  selectedFiles: SendFileItem[];
  viewingImage: string | null;
  onCloseViewingImage: () => void;
  viewingVideo: SendFileItem | null;
  onCloseViewingVideo: () => void;
  showQuickChoiceModal: boolean;
  targetDeviceForQuickChoice: PresenceDevice | null;
  onCloseQuickChoice: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  folderInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenTextModal: (initialText?: string, autoTarget?: PresenceDevice) => void;
  onPasteAction: () => void;
  onOpenCloudPicker: () => void;
  isUrlModalOpen: boolean;
  onCloseUrlModal: () => void;
  urlModalValue: string;
  onChangeUrlModalValue: (val: string) => void;
  urlCustomName: string;
  onChangeUrlCustomName: (val: string) => void;
  onUrlAdded: () => void;
  isTextModalOpen: boolean;
  onCloseTextModal: () => void;
  modalTextValue: string;
  onChangeModalTextValue: (val: string) => void;
  onConfirmTextModal: () => void;
}

export const SendModals: React.FC<SendModalsProps> = ({
  isCloudPickerOpen,
  onCloseCloudPicker,
  onCloudFilesAdded,
  selectedFiles,
  viewingImage,
  onCloseViewingImage,
  viewingVideo,
  onCloseViewingVideo,
  showQuickChoiceModal,
  targetDeviceForQuickChoice,
  onCloseQuickChoice,
  fileInputRef,
  folderInputRef,
  onOpenTextModal,
  onPasteAction,
  onOpenCloudPicker,
  isUrlModalOpen,
  onCloseUrlModal,
  urlModalValue,
  onChangeUrlModalValue,
  urlCustomName,
  onChangeUrlCustomName,
  onUrlAdded,
  isTextModalOpen,
  onCloseTextModal,
  modalTextValue,
  onChangeModalTextValue,
  onConfirmTextModal,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  const imageAnim = useAnimatedValue(viewingImage, 175);
  const videoAnim = useAnimatedValue(viewingVideo, 175);
  const quickChoiceAnim = useAnimatedUnmount(Boolean(showQuickChoiceModal && targetDeviceForQuickChoice), 175);
  const urlModalAnim = useAnimatedUnmount(isUrlModalOpen, 175);
  const textModalAnim = useAnimatedUnmount(isTextModalOpen, 175);

  return (
    <>
      {/* Cloud Drive Picker Modal */}
      <CloudDrivePickerModal
        isOpen={isCloudPickerOpen}
        onClose={onCloseCloudPicker}
        onSelectFiles={onCloudFilesAdded}
        alreadySelectedUrls={selectedFiles.filter((f) => f.cloudUrl).map((f) => f.cloudUrl!)}
      />

      {/* Image Preview Modal */}
      {imageAnim.renderedValue && (
        <ViewportModalPortal onClose={onCloseViewingImage}>
          <div
            className={`fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-sm overscroll-none ${imageAnim.isClosing ? 'clsend-backdrop-exit' : 'clsend-backdrop-enter'}`}
            onClick={onCloseViewingImage}
          >
            <div
              className={`${imageAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'} relative max-w-2xl max-h-[85dvh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden p-2`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={onCloseViewingImage}
                className="absolute top-4 right-4 p-2 rounded-full bg-slate-950/80 text-white hover:bg-slate-800 z-10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <img
                src={imageAnim.renderedValue}
                alt={pick('Xem trước', 'Preview', '预览')}
                className="max-w-full max-h-[80dvh] rounded-xl object-contain mx-auto shadow-2xl"
              />
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {/* Video Preview Modal */}
      {videoAnim.renderedValue && (
        <ViewportModalPortal onClose={onCloseViewingVideo}>
          <div
            className={`fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 backdrop-blur-md overscroll-none ${videoAnim.isClosing ? 'clsend-backdrop-exit' : 'clsend-backdrop-enter'}`}
            onClick={onCloseViewingVideo}
          >
            <div
              className={`${videoAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'} relative max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-3 sm:p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <Film className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-white truncate max-w-[200px] sm:max-w-md" title={videoAnim.renderedValue.name}>
                      {videoAnim.renderedValue.name}
                    </h4>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {formatFileSize(videoAnim.renderedValue.size)} • {pick('Xem thử video trước khi gửi', 'Previewing before send', '发送前预览视频')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onCloseViewingVideo}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                  title={pick('Đóng', 'Close', '关闭')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Video Player */}
              <div className="p-2 sm:p-4 bg-black flex items-center justify-center">
                <VideoPreviewPlayer
                  file={videoAnim.renderedValue.file}
                  src={videoAnim.renderedValue.viewUrl || videoAnim.renderedValue.cloudUrl}
                  fallbackUrl={videoAnim.renderedValue.cloudUrl}
                  fileName={videoAnim.renderedValue.name}
                  fileSize={videoAnim.renderedValue.size}
                  autoPlay={true}
                />
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {/* Quick Choice Modal when clicking an online device without pre-selected content */}
      {quickChoiceAnim.shouldRender && targetDeviceForQuickChoice && (
        <ViewportModalPortal onClose={onCloseQuickChoice}>
          <div
            className={`fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-[2px] overscroll-none ${quickChoiceAnim.isClosing ? 'clsend-backdrop-exit' : 'clsend-backdrop-enter'}`}
            onClick={onCloseQuickChoice}
          >
            <div
              className={`${quickChoiceAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'} bg-slate-900 border border-slate-700/80 rounded-2xl p-4 sm:p-5 w-full max-w-sm shadow-2xl space-y-4 text-left`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <Send className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-white truncate">
                      {pick('Gửi tới {name}', 'Send to {name}', '发送到 {name}').replace('{name}', targetDeviceForQuickChoice.deviceName)}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {pick('Chọn loại nội dung muốn gửi:', 'Select content type to send:', '选择要发送的内容类型：')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseQuickChoice}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 4 Compact Cards */}
              <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                {/* 1. Tập tin */}
                <button
                  type="button"
                  onClick={() => {
                    onCloseQuickChoice();
                    fileInputRef.current?.click();
                  }}
                  className="clsend-card-interactive p-3 rounded-xl bg-slate-800/90 hover:bg-slate-750 border border-slate-700/80 hover:border-emerald-500/50 flex flex-col items-center justify-center gap-1.5 text-center group shadow-sm focus-visible:ring-2 focus-visible:ring-emerald-400 focus:outline-none cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-700/50 group-hover:bg-emerald-500/20 flex items-center justify-center text-slate-200 group-hover:text-emerald-400 transition-colors">
                    <FileText className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-200 group-hover:text-white">
                    {pick('Tập tin', 'File', '文件')}
                  </span>
                </button>

                {/* 2. Thư mục */}
                <button
                  type="button"
                  onClick={() => {
                    onCloseQuickChoice();
                    folderInputRef.current?.click();
                  }}
                  className="clsend-card-interactive p-3 rounded-xl bg-slate-800/90 hover:bg-slate-750 border border-slate-700/80 hover:border-amber-500/50 flex flex-col items-center justify-center gap-1.5 text-center group shadow-sm focus-visible:ring-2 focus-visible:ring-amber-400 focus:outline-none cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-700/50 group-hover:bg-amber-500/20 flex items-center justify-center text-slate-200 group-hover:text-amber-400 transition-colors">
                    <Folder className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-200 group-hover:text-white">
                    {pick('Thư mục', 'Folder', '文件夹')}
                  </span>
                </button>

                {/* 3. Văn bản */}
                <button
                  type="button"
                  onClick={() => {
                    const target = targetDeviceForQuickChoice;
                    onCloseQuickChoice();
                    onOpenTextModal('', target || undefined);
                  }}
                  className="clsend-card-interactive p-3 rounded-xl bg-slate-800/90 hover:bg-slate-750 border border-slate-700/80 hover:border-sky-500/50 flex flex-col items-center justify-center gap-1.5 text-center group shadow-sm focus-visible:ring-2 focus-visible:ring-sky-400 focus:outline-none cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-700/50 group-hover:bg-sky-500/20 flex items-center justify-center text-slate-200 group-hover:text-sky-400 transition-colors">
                    <AlignLeft className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-200 group-hover:text-white">
                    {pick('Văn bản', 'Text', '文本')}
                  </span>
                </button>

                {/* 4. Dán */}
                <button
                  type="button"
                  onClick={() => {
                    onCloseQuickChoice();
                    onPasteAction();
                  }}
                  className="clsend-card-interactive p-3 rounded-xl bg-slate-800/90 hover:bg-slate-750 border border-slate-700/80 hover:border-teal-500/50 flex flex-col items-center justify-center gap-1.5 text-center group shadow-sm focus-visible:ring-2 focus-visible:ring-teal-400 focus:outline-none cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-700/50 group-hover:bg-teal-500/20 flex items-center justify-center text-slate-200 group-hover:text-teal-400 transition-colors">
                    <Clipboard className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-slate-200 group-hover:text-white">
                    {pick('Dán', 'Paste', '粘贴')}
                  </span>
                </button>
              </div>
              <div className="pt-1.5 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    onCloseQuickChoice();
                    onOpenCloudPicker();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/30 text-xs font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Cloud className="w-3.5 h-3.5 text-sky-400" />
                  <span>{pick('Chọn từ Kho Cloud Drive', 'Select from Cloud Drive', '从云盘选择')}</span>
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {/* TeraBox & Cloud Link Input Modal */}
      {urlModalAnim.shouldRender && (
        <ViewportModalPortal onClose={onCloseUrlModal}>
          <div
            className={`fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-[2px] overscroll-none ${urlModalAnim.isClosing ? 'clsend-backdrop-exit' : 'clsend-backdrop-enter'}`}
            onClick={onCloseUrlModal}
          >
            <div
              className={`${urlModalAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'} bg-[#181e29] border border-slate-700/80 rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-sm sm:max-w-md shadow-2xl space-y-3.5 text-left my-auto`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-white tracking-wide">
                      {pick('Thêm tệp TeraBox / Cloud', 'Add TeraBox / Cloud File', '添加 TeraBox / 云端文件')}
                    </h3>
                    <span className="text-[10px] text-blue-300 font-medium">
                      {pick('Hỗ trợ kho miễn phí 1024 GB (1TB)', 'Supports 1024 GB (1TB) free storage', '支持 1024 GB (1TB) 免费存储')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseUrlModal}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800/80 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {pick(
                  'Dán đường dẫn chia sẻ từ TeraBox (hoặc Google Drive, Fshare, OneDrive) để gửi tệp siêu lớn mà không tốn dung lượng upload:',
                  'Paste a share link from TeraBox (or Google Drive, Fshare, OneDrive) to send huge files without using upload quota:',
                  '粘贴来自 TeraBox（或 Google Drive、Fshare、OneDrive）的分享链接，无需占用上传额度即可发送超大文件：'
                )}
              </p>

              {/* Input URL */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">
                  {pick('1. Đường dẫn liên kết (URL):', '1. Link URL:', '1. 链接地址 (URL)：')}
                </label>
                <div className="rounded-xl overflow-hidden bg-[#242b3b] border border-slate-700/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-400/20 transition-all p-2.5">
                  <input
                    type="url"
                    value={urlModalValue}
                    onChange={(e) => onChangeUrlModalValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onUrlAdded();
                      }
                    }}
                    placeholder={pick(
                      'https://terabox.com/s/1... hoặc https://1024tera.com/s/...',
                      'https://terabox.com/s/1... or https://1024tera.com/s/...',
                      'https://terabox.com/s/1... 或 https://1024tera.com/s/...'
                    )}
                    className="w-full bg-transparent text-white text-xs sm:text-sm focus:outline-none placeholder:text-slate-500 font-mono"
                    autoFocus
                  />
                </div>
              </div>

              {/* Input Custom Title */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">
                  {pick('2. Tên tệp hiển thị (Tùy chọn):', '2. Display File Name (Optional):', '2. 显示文件名（可选）：')}
                </label>
                <div className="rounded-xl overflow-hidden bg-[#242b3b] border border-slate-700/70 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-400/20 transition-all p-2.5">
                  <input
                    type="text"
                    value={urlCustomName}
                    onChange={(e) => onChangeUrlCustomName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onUrlAdded();
                      }
                    }}
                    placeholder={pick(
                      'Ví dụ: Video_Ky_Yeu_4K.zip, Tai_Lieu_Hoc_Tap.pdf',
                      'Example: Video_4K.zip, Study_Notes.pdf',
                      '例如：Video_4K.zip, Document.pdf'
                    )}
                    className="w-full bg-transparent text-white text-xs sm:text-sm focus:outline-none placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* Helper link to terabox.com */}
              <div className="pt-1 flex items-center justify-between text-[11px]">
                <a
                  href="https://www.terabox.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:text-blue-300 underline inline-flex items-center gap-1 font-medium"
                >
                  <span>
                    {pick(
                      'Chưa có link? Mở TeraBox để lấy link (1TB)',
                      'No link yet? Open TeraBox to get link (1TB)',
                      '还没有链接？打开 TeraBox 获取链接 (1TB)'
                    )}
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={onCloseUrlModal}
                  className="px-3.5 py-1.5 text-xs sm:text-sm font-medium text-slate-300 hover:text-white transition-colors cursor-pointer rounded-lg hover:bg-slate-800"
                >
                  {pick('Thoát', 'Exit', '退出')}
                </button>
                <button
                  type="button"
                  onClick={() => onUrlAdded()}
                  disabled={!urlModalValue.trim()}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:pointer-events-none active:scale-95 text-white text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <HardDrive className="w-4 h-4" />
                  <span>{pick('Xác nhận thêm tệp', 'Add TeraBox File', '确认添加文件')}</span>
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {/* Text Message Input Modal */}
      {textModalAnim.shouldRender && (
        <ViewportModalPortal onClose={onCloseTextModal}>
          <div
            className={`fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-[2px] overscroll-none ${textModalAnim.isClosing ? 'clsend-backdrop-exit' : 'clsend-backdrop-enter'}`}
            onClick={onCloseTextModal}
          >
            <div
              className={`${textModalAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'} bg-[#181e29] border border-slate-700/80 rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-sm sm:max-w-md shadow-2xl space-y-3.5 text-left my-auto`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-wide flex items-center gap-2">
                  <AlignLeft className="w-4 h-4 text-sky-400" />
                  <span>{pick('Nhập tin nhắn', 'Enter Message', '输入消息')}</span>
                </h3>
                <button
                  type="button"
                  onClick={onCloseTextModal}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800/80 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Input area */}
              <div className="rounded-xl overflow-hidden bg-[#242b3b] border border-slate-700/70 focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-400/20 transition-all">
                <RichChatInput
                  id="modal-message-input"
                  value={modalTextValue}
                  onChange={(md) => onChangeModalTextValue(md)}
                  onSend={onConfirmTextModal}
                  enterKeyMode="newline"
                  placeholder={pick('Nhập nội dung văn bản cần gửi...', 'Enter message text to send...', '输入要发送的文本内容...')}
                  className="bg-transparent border-0 min-h-[100px] max-h-[220px]"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onCloseTextModal}
                  className="px-3.5 py-1.5 text-xs sm:text-sm font-medium text-slate-300 hover:text-white transition-colors cursor-pointer rounded-lg hover:bg-slate-800"
                >
                  {pick('Thoát', 'Exit', '退出')}
                </button>
                <button
                  type="button"
                  onClick={onConfirmTextModal}
                  className="px-5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <span>{pick('Xác nhận', 'Confirm', '确认')}</span>
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}
    </>
  );
};
