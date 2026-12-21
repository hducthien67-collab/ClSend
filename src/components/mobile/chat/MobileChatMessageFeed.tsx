import React, { useState, useMemo } from 'react';
import {
  Send,
  Image as ImageIcon,
  Paperclip,
  Trash2,
  Flag,
  Download,
  Loader2,
  Sparkles,
  MessagesSquare,
  Crown,
  Calendar,
  History,
  Copy,
  Check,
  Video,
  Megaphone,
  Rocket,
  UserCheck,
  Clock,
  Phone,
  PhoneMissed,
  Eye,
  X,
} from 'lucide-react';
import { ChatAttachment, ChatMessage, ChatRoom } from '../../../types';
import { useLanguage, pickLang } from '../../../context/LanguageContext';
import { useCall } from '../../../context/CallContext';
import { ChatInlineVideoPlayer } from '../../ChatInlineVideoPlayer';
import { ChatMediaImage } from '../../ChatMediaImage';
import { FileDocIcon } from '../../FileDocIcon';
import { TextFilePreview, isTextPreviewableFile } from '../../TextFilePreview';
import { PresentationFilePreview, isPresentationPreviewableFile } from '../../PresentationFilePreview';
import { WordFilePreview, isWordPreviewableFile } from '../../WordFilePreview';
import { SpreadsheetFilePreview, isSpreadsheetPreviewableFile } from '../../SpreadsheetFilePreview';
import { PdfFilePreview, isPdfPreviewableFile } from '../../PdfFilePreview';
import { AudioPreviewPlayer } from '../../AudioPreviewPlayer';
import { ViewportModalPortal } from '../../ViewportModalPortal';
import { AutoTranslatedAnnouncementText } from '../../AutoTranslatedAnnouncementText';
import { isGifFile, isAudioFile } from '../../../utils/fileUpload';
import { downloadFileSafely } from '../../../utils/fileDownload';
import { formatFileSize } from '../../../utils/device';
import { renderClickableText } from '../../../utils/textFormat';
import { unwrapSecureBase64Message } from '../../../utils/base64Security';
import { censorProfanity } from '../../../utils/moderation';
import { isDevUser, formatGroupDateHeader, getGroupDateKey } from '../../../utils/devModeration';
import { extractRoomMediaFromMessages, openMediaInLargeViewer } from '../../../utils/mediaViewerSession';
import { PUBLIC_ANNOUNCEMENT_ROOM_ID, getUpdateLevelLabel } from '../../../utils/announcements';
import { formatCachedMessageTime } from '../../../utils/scrollPerformance';
import { type FriendshipRecord } from '../../../utils/friends';

const mobileTextMessageCleanCache = new Map<string, string>();
function getCachedCleanMessageText(rawText: string, shouldCensor = true): string {
  if (!rawText) return '';
  const cacheKey = `${shouldCensor ? 'pub' : 'priv'}:${rawText}`;
  let cached = mobileTextMessageCleanCache.get(cacheKey);
  if (cached === undefined) {
    const unwrapped = unwrapSecureBase64Message(rawText);
    cached = shouldCensor ? censorProfanity(unwrapped).cleanText : unwrapped;
    if (mobileTextMessageCleanCache.size > 300) {
      const first = mobileTextMessageCleanCache.keys().next().value;
      if (first) mobileTextMessageCleanCache.delete(first);
    }
    mobileTextMessageCleanCache.set(cacheKey, cached);
  }
  return cached;
}

export type MobileMemberMetaEntry = {
  displayName: string;
  avatarUrl?: string;
  avatarColor?: string;
  isDev?: boolean;
  isWebAdmin?: boolean;
  isOnline?: boolean;
  lastSeen?: string;
  lastSeenMs?: number;
  equippedBadgeId?: string | null;
};

export function areMobileMetaEquivalent(a: MobileMemberMetaEntry | undefined, b: MobileMemberMetaEntry): boolean {
  if (!a) return false;
  return (
    a.displayName === b.displayName &&
    a.avatarUrl === b.avatarUrl &&
    a.avatarColor === b.avatarColor &&
    a.isDev === b.isDev &&
    a.isWebAdmin === b.isWebAdmin &&
    a.isOnline === b.isOnline &&
    a.lastSeen === b.lastSeen &&
    a.lastSeenMs === b.lastSeenMs &&
    a.equippedBadgeId === b.equippedBadgeId
  );
}

export function mergeMobileNamesMapIfChanged(prev: Record<string, string>, next: Record<string, string>): Record<string, string> {
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (prev[k] !== next[k]) {
      return { ...prev, ...next };
    }
  }
  return prev;
}

export function mergeMobileMetaMapIfChanged(
  prev: Record<string, MobileMemberMetaEntry>,
  next: Record<string, MobileMemberMetaEntry>
): Record<string, MobileMemberMetaEntry> {
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!areMobileMetaEquivalent(prev[k], next[k])) {
      return { ...prev, ...next };
    }
  }
  return prev;
}

interface MobileChatMessageFeedProps {
  visibleMessages: ChatMessage[];
  isLoadingOlder: boolean;
  hasMoreOlder: boolean;
  isInitialLoadingMessages: boolean;
  activeRoomId: string;
  activeRoom: ChatRoom;
  currentUserUid?: string;
  currentUserDisplayName?: string | null;
  currentUserEmail?: string | null;
  currentUserPhotoURL?: string | null;
  userProfileDisplayName?: string;
  userProfileAvatarUrl?: string;
  userProfileAvatarColor?: string;
  userProfileIsWebAdmin?: boolean;
  userProfileEquippedBadgeId?: string | null;
  settingsDeviceName?: string;
  settingsAvatarUrl?: string;
  settingsAvatarColor?: string;
  settingsEquippedBadgeId?: string | null;
  memberMetaMap: Record<string, MobileMemberMetaEntry>;
  memberNamesMap: Record<string, string>;
  roomMediaGalleryRef: React.RefObject<ReturnType<typeof extractRoomMediaFromMessages>>;
  currentLang: ReturnType<typeof useLanguage>['currentLang'];
  roomTranslationEnabled?: boolean;
  roomTranslationLang?: ReturnType<typeof useLanguage>['currentLang'];
  t: (key: string) => string;
  onLoadOlder: () => void;
  onDeleteMessage: (msgId: string) => void;
  onReportMessage: (msg: ChatMessage) => void;
  onOpenUserProfile: (profileUser: any) => void;
  dmFriendship?: FriendshipRecord | null;
  isDmFriend?: boolean;
}

interface MobileChatMessageItemProps {
  msg: ChatMessage;
  showDateHeader: boolean;
  activeRoomId: string;
  roomOwnerId?: string;
  roomCreatedBy?: string;
  currentUserUid?: string;
  currentUserPhotoURL?: string | null;
  selfDisplayName: string;
  userProfileAvatarUrl?: string;
  userProfileAvatarColor?: string;
  userProfileEquippedBadgeId?: string | null;
  settingsAvatarUrl?: string;
  settingsAvatarColor?: string;
  settingsEquippedBadgeId?: string | null;
  senderMeta?: MobileMemberMetaEntry;
  senderMappedName?: string;
  isCurrentUserDev: boolean;
  isCurrentWebAdmin: boolean;
  isPublicRoomFeed: boolean;
  blockExternalShare?: boolean;
  roomMediaGalleryRef: React.RefObject<ReturnType<typeof extractRoomMediaFromMessages>>;
  currentLang: ReturnType<typeof useLanguage>['currentLang'];
  roomTranslationEnabled?: boolean;
  roomTranslationLang?: ReturnType<typeof useLanguage>['currentLang'];
  onDeleteMessage: (msgId: string) => void;
  onReportMessage: (msg: ChatMessage) => void;
  onOpenUserProfile: (profileUser: any) => void;
  onPreviewTextFile?: (file: { url: string; fileId?: string; name: string; size?: number; mimeType?: string }) => void;
  roomName?: string;
  isDirectRoom?: boolean;
  dmPeerTarget?: { uid: string; displayName: string; avatarUrl?: string | null; avatarColor?: string } | null;
}

const MobileChatMessageItem = React.memo<MobileChatMessageItemProps>(({
  msg,
  showDateHeader,
  activeRoomId,
  roomOwnerId,
  roomCreatedBy,
  currentUserUid,
  currentUserPhotoURL,
  selfDisplayName,
  userProfileAvatarUrl,
  userProfileAvatarColor,
  userProfileEquippedBadgeId,
  settingsAvatarUrl,
  settingsAvatarColor,
  settingsEquippedBadgeId,
  senderMeta,
  senderMappedName,
  isCurrentUserDev,
  isCurrentWebAdmin,
  isPublicRoomFeed,
  blockExternalShare,
  roomMediaGalleryRef,
  currentLang,
  roomTranslationEnabled,
  roomTranslationLang,
  onDeleteMessage,
  onReportMessage,
  onOpenUserProfile,
  onPreviewTextFile,
  roomName,
  isDirectRoom,
  dmPeerTarget,
}) => {
  const { startCall, callStatus } = useCall();
  const [copied, setCopied] = useState(false);
  const pick = <T = string,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);

  const isMe = msg.senderId === currentUserUid;
  const isDevMsg = !!(msg.isDevMessage || isDevUser(msg.senderEmail) || (msg.senderName && msg.senderName.includes('DEV')));
  const senderLiveName = isMe
    ? selfDisplayName
    : (senderMappedName || senderMeta?.displayName || msg.senderName || pick('Người dùng', 'User', '用户'));

  const normalizedMedia = useMemo(() => {
    const rawAttachments: Array<Partial<ChatAttachment>> =
      Array.isArray(msg.attachments) && msg.attachments.length > 0
        ? msg.attachments
        : (msg.fileUrl || msg.fileData || msg.fileName)
        ? [{ name: msg.fileName, size: msg.fileSize, type: msg.fileType, data: msg.fileData, url: msg.fileUrl }]
        : [];

    return rawAttachments.map((att, attIdx) => {
      const attName = att.name || msg.fileName || 'file';
      const attType = att.type || msg.fileType || '';
      const attUrl = att.url || '';
      const attData = att.data || '';
      const attSize = att.size ?? msg.fileSize;
      const attIsGif = isGifFile(attName || attUrl, attType);
      const attIsVideo = Boolean(
        (attData && attData.startsWith('data:video')) ||
        (attType && attType.startsWith('video/')) ||
        (attName && attName.match(/\.(mp4|webm|mov|mkv|avi|m4v|3gp|flv|wmv|ts|ogv)$/i))
      );
      const attIsImage = !attIsVideo && Boolean(
        attIsGif ||
        (attData && attData.startsWith('data:image')) ||
        (attType && attType.startsWith('image/')) ||
        (attName && attName.match(/\.(jpg|jpeg|png|webp|gif|heic|heif|avif)$/i))
      );
      const rawFileViewUrl = attUrl
        ? (attUrl.includes('/api/telegram/download')
            ? (attUrl.includes('inline=true') ? attUrl : `${attUrl}${attUrl.includes('?') ? '&' : '?'}inline=true`)
            : attUrl.replace('/api/files/download/', '/api/files/view/'))
        : '';
      const imgSrc = attIsImage
        ? (attIsGif
            ? (rawFileViewUrl || attUrl || (attData?.startsWith('data:image/gif') || attData?.startsWith('blob:') ? attData : '') || attData || '')
            : (attData || rawFileViewUrl || attUrl || ''))
        : '';
      const videoPoster = attData && attData.startsWith('data:image/') ? attData : undefined;
      const videoSrc = attIsVideo
        ? (rawFileViewUrl ||
           (attUrl && !attUrl.startsWith('data:image/') ? attUrl : '') ||
           (attData && attData.startsWith('data:video/') ? attData : ''))
        : '';
      const mediaDownloadUrl = attUrl
        ? attUrl.replace('/api/files/view/', '/api/files/download/').replace(/[?&]inline=true/g, '')
        : (videoSrc || imgSrc || '');
      return {
        key: att.clientId || `${msg.id}_att_${attIdx}`,
        attIdx,
        name: attName,
        type: attType,
        size: attSize,
        isGif: attIsGif,
        isImage: attIsImage,
        isVideo: attIsVideo,
        rawFileViewUrl,
        imgSrc,
        videoPoster,
        videoSrc,
        mediaDownloadUrl,
        rawUrl: attUrl || attData || '',
        clientId: att.clientId,
        isUploading: Boolean(att.isUploading),
        uploadProgress: Math.max(0, Math.min(100, Math.round(att.uploadProgress ?? 0))),
      };
    });
  }, [msg.attachments, msg.fileUrl, msg.fileData, msg.fileName, msg.fileSize, msg.fileType, msg.id]);

  const isWebAdminMsg = !isDevMsg && Boolean(msg.isWebAdminMessage || senderMeta?.isWebAdmin);
  const canDelete =
    isMe ||
    roomOwnerId === currentUserUid ||
    roomCreatedBy === currentUserUid ||
    isCurrentUserDev ||
    (isCurrentWebAdmin && activeRoomId === 'public-relay-lounge' && !isDevMsg);

  const effectiveAvatarUrl = msg.senderAvatar || (isMe ? (userProfileAvatarUrl || settingsAvatarUrl || currentUserPhotoURL) : senderMeta?.avatarUrl);
  const effectiveAvatarColor = msg.senderAvatarColor || (isMe ? (userProfileAvatarColor || settingsAvatarColor || '#10b981') : (senderMeta?.avatarColor || '#10b981'));
  const initialChar = (senderLiveName.trim().charAt(0) || 'U').toUpperCase();
  const resolvedBadgeId = isMe
    ? (settingsEquippedBadgeId !== undefined
        ? settingsEquippedBadgeId
        : userProfileEquippedBadgeId ?? msg.senderBadgeId ?? null)
    : (senderMeta?.equippedBadgeId !== undefined
        ? senderMeta.equippedBadgeId
        : msg.senderBadgeId ?? null);

  const formattedTime = formatCachedMessageTime(msg.createdAt, currentLang);

  const openSenderProfile = () => {
    if (isMe || (currentUserUid && msg.senderId === currentUserUid)) return;
    onOpenUserProfile({
      uid: msg.senderId || msg.senderDevice,
      displayName: senderLiveName,
      email: msg.senderEmail || '',
      avatarUrl: effectiveAvatarUrl,
      avatarColor: effectiveAvatarColor,
      deviceName: msg.senderDevice,
      isDev: isDevMsg,
      isWebAdmin: isWebAdminMsg,
      isOnline: Boolean(senderMeta?.isOnline),
      equippedBadgeId: resolvedBadgeId,
      isMe: false,
    });
  };

  return (
    <>
      {showDateHeader && (
        <div className="flex items-center justify-center my-2 select-none">
          <div className="px-2.5 py-0.5 rounded-full bg-slate-800/95 border border-slate-700/80 text-[10px] font-semibold text-slate-300 shadow-sm flex items-center gap-1">
            <Calendar className="w-3 h-3 text-emerald-400" />
            <span>{formatGroupDateHeader(msg.createdAt)}</span>
          </div>
        </div>
      )}

      <div
        data-msg-id={msg.id}
        className={`chat-bubble-item flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[88%] ${isMe ? 'ml-auto' : 'mr-auto'}`}
      >
        {/* Minimalist Sender Header */}
        <div className={`flex items-center gap-1.5 mb-1 px-0.5 text-[10px] text-slate-400 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
          <div
            className={`relative shrink-0 select-none ${isMe ? '' : 'cursor-pointer'}`}
            onClick={openSenderProfile}
          >
            {effectiveAvatarUrl ? (
              <img
                src={effectiveAvatarUrl}
                alt={senderLiveName}
                loading="lazy"
                decoding="async"
                className="w-5 h-5 rounded-full object-cover ring-1 ring-slate-700/80"
              />
            ) : (
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center font-bold text-white text-[9px] ring-1 ring-white/10"
                style={{ backgroundColor: effectiveAvatarColor }}
              >
                {initialChar}
              </div>
            )}
            {isDevMsg ? (
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center ring-1 ring-slate-900">
                <Crown className="w-1.5 h-1.5 text-slate-950 fill-slate-950" />
              </span>
            ) : (isMe || senderMeta?.isOnline) ? (
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-slate-900" title={pick("Đang hoạt động", "Online", "在线")} />
            ) : null}
          </div>

          <span
            onClick={openSenderProfile}
            className={`font-semibold text-[11px] truncate max-w-[140px] ${
              isDevMsg
                ? 'text-amber-300'
                : isWebAdminMsg
                ? 'text-rose-200'
                : 'text-slate-200'
            } ${isMe ? '' : 'cursor-pointer'}`}
          >
            {senderLiveName}
          </span>

          {isDevMsg ? (
            <span className="text-[8px] font-mono font-bold px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
              DEV
            </span>
          ) : isWebAdminMsg ? (
            <span className="text-[8px] font-mono font-bold px-1 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
              Admin
            </span>
          ) : null}

          <span className="text-slate-500 font-mono text-[9px] shrink-0">
            {formattedTime}
          </span>

          <div className="flex items-center gap-0.5 shrink-0">
            {msg.text && !blockExternalShare && (
              <button
                type="button"
                onClick={() => {
                  const textToCopy = unwrapSecureBase64Message(msg.text || '');
                  if (textToCopy) {
                    navigator.clipboard.writeText(textToCopy);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }
                }}
                className="p-0.5 rounded text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
                title={pick("Sao chép nội dung tin nhắn", "Copy message text", "复制消息内容")}
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            )}
            {canDelete ? (
              <button
                type="button"
                onClick={() => onDeleteMessage(msg.id)}
                className="p-0.5 rounded text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                title={pick("Xóa tin nhắn", "Delete message", "删除消息")}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onReportMessage(msg)}
                className="p-0.5 rounded text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                title={pick("Báo cáo", "Report", "举报")}
              >
                <Flag className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Clean Message Bubble */}
        <div
          className={`px-3 py-2 rounded-2xl shadow-sm text-xs relative break-words space-y-1.5 ${
            activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && msg.updateLevel === 'major'
              ? 'bg-gradient-to-br from-emerald-950/95 via-slate-900 to-amber-950/60 border border-amber-400/70 text-white'
              : activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && msg.updateLevel === 'minor'
              ? 'bg-gradient-to-br from-sky-950/90 via-slate-900 to-emerald-950/50 border border-sky-400/60 text-white'
              : isDevMsg
              ? 'bg-slate-900/95 border border-amber-400/60 text-white'
              : isMe
              ? 'bg-emerald-600/90 text-white rounded-tr-sm'
              : 'bg-slate-800/95 border border-slate-700/60 text-slate-100 rounded-tl-sm'
          }`}
        >
          {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && (
            <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-white/10">
              <div className="flex items-center gap-1 text-[9px] font-extrabold tracking-wide">
                {msg.updateLevel === 'major' ? (
                  <>
                    <Rocket className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="text-amber-300">{getUpdateLevelLabel('major', currentLang)}</span>
                  </>
                ) : msg.updateLevel === 'minor' ? (
                  <>
                    <Sparkles className="w-3 h-3 text-sky-400 shrink-0" />
                    <span className="text-sky-300">{getUpdateLevelLabel('minor', currentLang)}</span>
                  </>
                ) : (
                  <>
                    <Megaphone className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="text-emerald-300">{getUpdateLevelLabel('info', currentLang)}</span>
                  </>
                )}
              </div>
            </div>
          )}

          {normalizedMedia.map((media, mediaIdx) => {
            if (media.isImage && (media.imgSrc || media.isUploading)) {
              const viewerImgUrl = media.rawFileViewUrl || media.imgSrc;
              return (
                <div
                  key={media.key}
                  onClick={() => {
                    if (media.isUploading || !viewerImgUrl) return;
                    openMediaInLargeViewer({
                      source: 'chat',
                      roomId: activeRoomId,
                      roomMedia: roomMediaGalleryRef.current?.unifiedMedia || [],
                      activeItem: {
                        id: `${msg.id}_i_${mediaIdx}`,
                        name: media.name || pick('Hình ảnh', 'Image', '图片'),
                        title: media.name || pick('Hình ảnh', 'Image', '图片'),
                        src: viewerImgUrl,
                        downloadUrl: media.mediaDownloadUrl || media.rawUrl,
                        thumbnail: media.imgSrc || null,
                        size: media.size,
                        type: 'image',
                        mimeType: media.isGif ? 'image/gif' : 'image/jpeg',
                        isGif: media.isGif,
                        senderName: senderLiveName,
                        senderAvatar: effectiveAvatarUrl || null,
                        createdAt: msg.createdAt,
                        roomId: activeRoomId,
                      },
                    });
                  }}
                  className={`rounded-xl overflow-hidden border border-black/20 relative ${media.isUploading ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  {media.imgSrc ? (
                    <ChatMediaImage
                      src={media.imgSrc}
                      backupSrc={media.rawUrl && media.rawUrl !== media.imgSrc ? media.rawUrl : undefined}
                      alt={media.name || 'Attached photo'}
                      isGif={media.isGif}
                      minHeightClass="min-h-[120px] min-w-[160px]"
                      className={`w-full max-h-64 object-cover ${media.isUploading ? 'opacity-70' : 'active:opacity-90'}`}
                      onDownload={(e) => {
                        e.stopPropagation();
                        if (!media.isUploading) {
                          downloadFileSafely(media.mediaDownloadUrl || media.rawUrl, media.name || 'image');
                        }
                      }}
                    />
                  ) : (
                    <div className="w-full min-h-[110px] min-w-[160px] flex flex-col items-center justify-center gap-1.5 p-3 bg-slate-900/90 text-slate-300">
                      <ImageIcon className="w-6 h-6 text-emerald-400" />
                      <span className="text-[10px] truncate max-w-[150px]">{media.name}</span>
                    </div>
                  )}
                  {media.isGif && (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-bold text-emerald-300 border border-emerald-500/40 pointer-events-none z-10">
                      GIF
                    </span>
                  )}
                  {media.isUploading && (
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-slate-950/85 backdrop-blur-sm border-t border-white/10 z-20 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-emerald-300">
                        <span className="flex items-center gap-1 truncate">
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                          <span className="truncate">{pick('Đang tải ảnh...', 'Uploading...', '正在上传...')}</span>
                        </span>
                        <span className="font-mono tabular-nums shrink-0">{media.uploadProgress}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full w-full bg-emerald-400 origin-left transition-transform duration-150 ease-out"
                          style={{ transform: `scaleX(${Math.max(0.03, media.uploadProgress / 100)})` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            }
            if (media.isVideo && (media.videoSrc || media.isUploading)) {
              if (media.isUploading || !media.videoSrc) {
                return (
                  <div
                    key={media.key}
                    className={`px-2.5 py-2 rounded-xl space-y-1.5 ${
                      isMe ? 'bg-emerald-700/60 border border-emerald-500/30' : 'bg-slate-900/90 border border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <Video className="w-4 h-4 text-emerald-300 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold truncate text-white">{media.name || 'Video'}</p>
                          <p className="text-[10px] text-white/75 font-mono tabular-nums">
                            {formatFileSize(media.size)} · {pick('Đang tải', 'Uploading', '上传中')} {media.uploadProgress}%
                          </p>
                        </div>
                      </div>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300 shrink-0" />
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/35 overflow-hidden">
                      <div
                        className="h-full w-full bg-emerald-300 origin-left transition-transform duration-150 ease-out"
                        style={{ transform: `scaleX(${Math.max(0.03, media.uploadProgress / 100)})` }}
                      />
                    </div>
                  </div>
                );
              }
              return (
                <div key={media.key}>
                  <ChatInlineVideoPlayer
                    src={media.videoSrc}
                    downloadUrl={media.mediaDownloadUrl}
                    poster={media.videoPoster}
                    fileName={media.name || 'Video'}
                    fileSize={media.size}
                    messageId={`${msg.id}_${mediaIdx}`}
                    compact={true}
                    onOpenFullPlayer={() => {
                      openMediaInLargeViewer({
                        source: 'chat',
                        roomId: activeRoomId,
                        roomMedia: roomMediaGalleryRef.current?.unifiedMedia || [],
                        activeItem: {
                          id: `${msg.id}_v_${mediaIdx}`,
                          name: media.name || 'Video',
                          title: media.name || 'Video',
                          src: media.videoSrc,
                          downloadUrl: media.mediaDownloadUrl,
                          thumbnail: media.videoPoster || null,
                          size: media.size,
                          type: 'video',
                          mimeType: 'video/mp4',
                          senderName: senderLiveName,
                          senderAvatar: effectiveAvatarUrl || null,
                          createdAt: msg.createdAt,
                          roomId: activeRoomId,
                        },
                      });
                    }}
                  />
                </div>
              );
            }
            if (media.name && !media.isImage && !media.isVideo) {
              return (
                <div
                  key={media.key}
                  className={`px-2.5 py-2 rounded-xl space-y-1.5 ${
                    isMe ? 'bg-emerald-700/60 border border-emerald-500/30' : 'bg-slate-900/90 border border-slate-700/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <Paperclip className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold truncate text-white">{media.name}</p>
                        <p className="text-[10px] text-white/75 font-mono tabular-nums">
                          {formatFileSize(media.size)}
                          {media.isUploading ? ` · ${pick('Đang tải', 'Uploading', '上传中')} ${media.uploadProgress}%` : ''}
                        </p>
                      </div>
                    </div>
                    {media.isUploading ? (
                      <span className="p-1.5 rounded-lg bg-black/25 text-emerald-300 shrink-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 shrink-0">
                        {(isAudioFile({ name: media.name, type: media.type }) ||
                          isPdfPreviewableFile(media.name, media.type) ||
                          isPresentationPreviewableFile(media.name, media.type) ||
                          isWordPreviewableFile(media.name, media.type) ||
                          isSpreadsheetPreviewableFile(media.name, media.type) ||
                          isTextPreviewableFile(media.name, media.type)) &&
                          (media.mediaDownloadUrl || media.rawUrl || media.clientId) &&
                          onPreviewTextFile && (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewTextFile({
                                url: media.mediaDownloadUrl || media.rawUrl,
                                fileId: media.clientId,
                                name: media.name || 'document.txt',
                                size: media.size,
                                mimeType: media.type,
                              })
                            }
                            className="p-1.5 rounded-lg bg-black/25 hover:bg-sky-600 text-white shrink-0 cursor-pointer"
                            title={pick('Xem trực tiếp tài liệu', 'Preview document', '直接预览文档')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => downloadFileSafely(media.mediaDownloadUrl || media.rawUrl, media.name || 'file')}
                          className="p-1.5 rounded-lg bg-black/25 hover:bg-emerald-600 text-white shrink-0 cursor-pointer"
                          title={pick("Tải tệp", "Download file", "下载文件")}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  {media.isUploading && (
                    <div className="h-1.5 w-full rounded-full bg-black/35 overflow-hidden">
                      <div
                        className="h-full w-full bg-emerald-300 origin-left transition-transform duration-150 ease-out"
                        style={{ transform: `scaleX(${Math.max(0.03, media.uploadProgress / 100)})` }}
                      />
                    </div>
                  )}
                </div>
              );
            }
            return null;
          })}

          {msg.text && msg.isCallEvent ? (() => {
            const cleanText = getCachedCleanMessageText(msg.text, false);
            const isMissedOrFailed =
              (typeof msg.callDurationSec === 'number' && msg.callDurationSec === 0) ||
              (msg.callEndReason && msg.callEndReason !== 'ended');
            const isVidCall = msg.callType === 'video' || cleanText.startsWith('📹');
            const displayLabel = cleanText.replace(/^(📞|📹)\s*/, '');
            const target = isDirectRoom
              ? dmPeerTarget
              : !isMe && msg.senderId && msg.senderId !== currentUserUid && msg.senderId !== 'u_clsend_official'
              ? {
                  uid: msg.senderId,
                  displayName: senderLiveName,
                  avatarUrl: effectiveAvatarUrl,
                  avatarColor: effectiveAvatarColor,
                }
              : null;

            return (
              <div className="flex items-center justify-between gap-2.5 py-0.5 min-w-[190px]">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${
                      isMissedOrFailed
                        ? 'bg-rose-500/20 border-rose-400/35 text-rose-200'
                        : isVidCall
                        ? 'bg-sky-500/20 border-sky-400/35 text-sky-200'
                        : 'bg-black/20 border-white/15 text-emerald-200'
                    }`}
                  >
                    {isMissedOrFailed ? (
                      <PhoneMissed className="w-3.5 h-3.5" />
                    ) : isVidCall ? (
                      <Video className="w-3.5 h-3.5" />
                    ) : (
                      <Phone className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold leading-snug truncate">{displayLabel}</p>
                    <p className="text-[9.5px] opacity-75">
                      {isVidCall
                        ? pick('Cuộc gọi video P2P', 'P2P Video Call', 'P2P 视频通话')
                        : pick('Cuộc gọi thoại P2P', 'P2P Voice Call', 'P2P 语音通话')}
                    </p>
                  </div>
                </div>
                {target && (
                  <button
                    type="button"
                    disabled={callStatus !== 'idle'}
                    onClick={() =>
                      void startCall({
                        targetUid: target.uid,
                        displayName: target.displayName,
                        avatarUrl: target.avatarUrl,
                        avatarColor: target.avatarColor,
                        callType: isVidCall ? 'video' : 'audio',
                        roomContext: {
                          roomId: activeRoomId,
                          roomName,
                          isDirect: Boolean(isDirectRoom),
                        },
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-black/25 hover:bg-black/40 disabled:opacity-40 text-[10.5px] font-bold text-white border border-white/15 shrink-0 cursor-pointer"
                  >
                    {pick('Gọi lại', 'Call back', '回拨')}
                  </button>
                )}
              </div>
            );
          })() : msg.text && (() => {
            const isAnnouncementTranslation = activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID || isDevMsg;
            const shouldTranslateMessage = Boolean(roomTranslationEnabled);
            const targetTranslateLang = roomTranslationLang || currentLang;

            return shouldTranslateMessage ? (
              <AutoTranslatedAnnouncementText
                roomId={activeRoomId}
                messageId={msg.id}
                rawText={msg.text}
                sourceLang={msg.sourceLang}
                translations={isAnnouncementTranslation ? msg.translations : undefined}
                currentLang={targetTranslateLang}
                uiLang={currentLang}
                isMe={isMe}
                isDevMessage={isDevMsg}
                compact
                allowFirestorePersist={isAnnouncementTranslation}
                blockExternalShare={blockExternalShare}
              />
            ) : (
              <div
                className={`whitespace-pre-wrap leading-relaxed chat-message-text ${
                  blockExternalShare
                    ? 'select-none'
                    : 'select-text cursor-text [user-select:text] selection:bg-emerald-500 selection:text-slate-950'
                }`}
                data-chat-message="true"
              >
                {renderClickableText(
                  getCachedCleanMessageText(msg.text, Boolean(isPublicRoomFeed))
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </>
  );
});

export const MobileChatMessageFeed = React.memo<MobileChatMessageFeedProps>(({
  visibleMessages,
  isLoadingOlder,
  hasMoreOlder,
  isInitialLoadingMessages,
  activeRoomId,
  activeRoom,
  currentUserUid,
  currentUserDisplayName,
  currentUserEmail,
  currentUserPhotoURL,
  userProfileDisplayName,
  userProfileAvatarUrl,
  userProfileAvatarColor,
  userProfileIsWebAdmin,
  userProfileEquippedBadgeId,
  settingsDeviceName,
  settingsAvatarUrl,
  settingsAvatarColor,
  settingsEquippedBadgeId,
  memberMetaMap,
  memberNamesMap,
  roomMediaGalleryRef,
  currentLang,
  roomTranslationEnabled,
  roomTranslationLang,
  t,
  onLoadOlder,
  onDeleteMessage,
  onReportMessage,
  onOpenUserProfile,
  dmFriendship,
  isDmFriend = false,
}) => {
  const [previewTextDoc, setPreviewTextDoc] = useState<{
    url: string;
    fileId?: string;
    name: string;
    size?: number;
    mimeType?: string;
  } | null>(null);
  const pick = <T = string,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);
  const isCurrentUserDev = isDevUser(currentUserEmail);
  const isCurrentWebAdmin = Boolean(userProfileIsWebAdmin && !isCurrentUserDev);
  const isPublicRoomFeed = Boolean(activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true));
  const selfDisplayName = memberNamesMap[currentUserUid || ''] || userProfileDisplayName || currentUserDisplayName || settingsDeviceName || pick('Bạn', 'You', '你');
  const dmPeerTarget = useMemo(() => {
    if (!activeRoom?.isDirect) return null;
    const otherId =
      activeRoom.dmParticipantIds?.find((id) => id && id !== currentUserUid) ||
      activeRoom.members?.find((m) => m.uid && m.uid !== currentUserUid)?.uid;
    if (!otherId) return null;
    const memberObj = activeRoom.members?.find((m) => m.uid === otherId);
    const meta = memberMetaMap[otherId];
    return {
      uid: otherId,
      displayName: meta?.displayName || memberNamesMap[otherId] || memberObj?.displayName || activeRoom.name || 'User',
      avatarUrl: meta?.avatarUrl || memberObj?.customAvatarUrl || null,
      avatarColor: meta?.avatarColor || memberObj?.avatarColor || activeRoom.avatarColor || '#10B981',
    };
  }, [activeRoom, currentUserUid, memberMetaMap, memberNamesMap]);

  const getMsgMs = (m: ChatMessage) => {
    if (typeof m.timestamp === 'number' && m.timestamp > 0) return m.timestamp;
    if (m.createdAt) {
      const parsed = new Date(m.createdAt).getTime();
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    return 0;
  };

  const isDirectDm = Boolean(activeRoom?.isDirect);
  const dmAcceptedAtMs =
    isDirectDm && dmFriendship?.status === 'accepted' && dmFriendship.acceptedAt
      ? new Date(dmFriendship.acceptedAt).getTime()
      : 0;
  const dmRoomCreatedMs = activeRoom?.createdAt ? new Date(activeRoom.createdAt).getTime() : 0;
  const hasPreAcceptMessages =
    dmAcceptedAtMs > 0 &&
    visibleMessages.some((m) => {
      const tMs = getMsgMs(m);
      return tMs > 0 && tMs <= dmAcceptedAtMs;
    });
  const showWaitingFriendDivider =
    isDirectDm &&
    (!isDmFriend ||
      hasPreAcceptMessages ||
      (dmAcceptedAtMs > 0 && (dmRoomCreatedMs === 0 || dmAcceptedAtMs >= dmRoomCreatedMs - 2000)));
  const showAcceptedFriendDivider = isDirectDm && isDmFriend;

  let acceptedDividerInsertIndex = 0;
  if (showAcceptedFriendDivider && visibleMessages.length > 0) {
    if (dmAcceptedAtMs > 0) {
      const idx = visibleMessages.findIndex((m) => getMsgMs(m) > dmAcceptedAtMs);
      acceptedDividerInsertIndex = idx === -1 ? visibleMessages.length : idx;
    } else {
      acceptedDividerInsertIndex = 0;
    }
  }

  const waitingFriendDividerEl = showWaitingFriendDivider ? (
    <div className="py-2 text-center text-[11px] text-amber-300/90 font-medium select-none border-b border-slate-800/60 mb-2 flex items-center justify-center gap-1.5">
      <Clock className="w-3 h-3 text-amber-400" />
      <span>{pick('Chờ kết bạn', 'Waiting for friend acceptance', '等待好友确认')}</span>
    </div>
  ) : null;

  const acceptedFriendDividerEl = showAcceptedFriendDivider ? (
    <div className="py-2 text-center text-[11px] text-emerald-400/90 font-medium select-none border-b border-slate-800/60 mb-2 flex items-center justify-center gap-1.5">
      <UserCheck className="w-3 h-3 text-emerald-400" />
      <span>{pick('Đã kết bạn', 'Connected as friends', '已成为好友')}</span>
    </div>
  ) : null;

  return (
    <>
      {/* Count-based message history status bar */}
      {isLoadingOlder ? (
        <div className="py-2 flex items-center justify-center text-xs text-slate-400 gap-2 select-none">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
          <span>
            {pick('Đang tải thêm 20 tin nhắn cũ...', 'Loading 20 older messages...', '正在加载更早的 20 条消息...')}
          </span>
        </div>
      ) : hasMoreOlder ? (
        <div className="py-1.5 flex items-center justify-center select-none">
          <button
            type="button"
            onClick={onLoadOlder}
            className="px-3 py-1 rounded-full bg-slate-800/80 hover:bg-slate-700/90 border border-slate-700/70 text-[10px] font-medium text-slate-300 hover:text-emerald-300 shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <History className="w-3 h-3 text-emerald-400" />
            <span>
              {pick('Tải thêm 20 tin nhắn cũ', 'Load 20 older messages', '加载更早的 20 条消息')}
            </span>
          </button>
        </div>
      ) : visibleMessages.length > 0 ? (
        <div className="py-2 text-center text-[10px] text-slate-500 font-medium select-none border-b border-slate-800/60 mb-2 flex items-center justify-center gap-1">
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>{t('chat.reached_beginning')}</span>
        </div>
      ) : null}

      {waitingFriendDividerEl}
      {showAcceptedFriendDivider && visibleMessages.length === 0 && acceptedFriendDividerEl}

      {/* Shimmer Skeleton on Uncached Room Initial Fetch */}
      {isInitialLoadingMessages && visibleMessages.length === 0 ? (
        <div className="py-3 space-y-3 animate-pulse">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className={`flex flex-col ${row % 2 === 1 ? 'items-end' : 'items-start'} gap-1`}>
              <div className="h-2.5 w-20 rounded bg-slate-800" />
              <div className={`h-8 rounded-xl bg-slate-800/70 ${row % 2 === 0 ? 'w-52' : 'w-40'}`} />
            </div>
          ))}
        </div>
      ) : visibleMessages.length === 0 ? (
        <div className="h-44 flex flex-col items-center justify-center text-center p-4 space-y-2 text-slate-500">
          <div className="w-10 h-10 rounded-xl bg-slate-800 text-emerald-400 flex items-center justify-center shadow-inner">
            {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
              <Megaphone className="w-5 h-5" />
            ) : (
              <MessagesSquare className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-300">
              {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                ? pick('Chưa có thông báo cập nhật nào', 'No update announcements yet', '暂无版本更新公告')
                : t('chat.empty')}
            </p>
            <p className="text-[10px] text-slate-500 max-w-xs mt-0.5">
              {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                ? pick('Các bản cập nhật lớn/nhỏ chính thức từ ClSend sẽ hiển thị tại đây.', 'Official major/minor ClSend updates will appear here.', 'ClSend 官方大小版本更新将在此显示。')
                : pick('Gửi tin nhắn hoặc đính kèm ảnh bên dưới để bắt đầu!', 'Send a message or attach a file below!', '在下方发送消息或附加文件即可开始！')}
            </p>
          </div>
        </div>
      ) : null}

      {/* Memoized Message Rows */}
      {visibleMessages.map((msg, index) => {
        const currentDateKey = getGroupDateKey(msg.createdAt);
        const prevDateKey = index > 0 ? getGroupDateKey(visibleMessages[index - 1].createdAt) : null;
        const showDateHeader = index === 0 || currentDateKey !== prevDateKey;
        const senderMeta = memberMetaMap[msg.senderId] || memberMetaMap[msg.senderDevice];
        const senderMappedName = memberNamesMap[msg.senderId] || memberNamesMap[msg.senderDevice];

        return (
          <React.Fragment key={msg.id || `m_${index}`}>
            {showAcceptedFriendDivider && acceptedDividerInsertIndex === index && acceptedFriendDividerEl}
            <MobileChatMessageItem
              msg={msg}
              showDateHeader={showDateHeader}
              activeRoomId={activeRoomId}
              roomOwnerId={activeRoom?.ownerId}
              roomCreatedBy={activeRoom?.createdBy}
              currentUserUid={currentUserUid}
              currentUserPhotoURL={currentUserPhotoURL}
              selfDisplayName={selfDisplayName}
              userProfileAvatarUrl={userProfileAvatarUrl}
              userProfileAvatarColor={userProfileAvatarColor}
              userProfileEquippedBadgeId={userProfileEquippedBadgeId}
              settingsAvatarUrl={settingsAvatarUrl}
              settingsAvatarColor={settingsAvatarColor}
              settingsEquippedBadgeId={settingsEquippedBadgeId}
              senderMeta={senderMeta}
              senderMappedName={senderMappedName}
              isCurrentUserDev={isCurrentUserDev}
              isCurrentWebAdmin={isCurrentWebAdmin}
              isPublicRoomFeed={isPublicRoomFeed}
              blockExternalShare={Boolean(activeRoom?.blockExternalShare)}
              roomMediaGalleryRef={roomMediaGalleryRef}
              currentLang={currentLang}
              roomTranslationEnabled={roomTranslationEnabled}
              roomTranslationLang={roomTranslationLang}
              onDeleteMessage={onDeleteMessage}
              onReportMessage={onReportMessage}
              onOpenUserProfile={onOpenUserProfile}
              onPreviewTextFile={setPreviewTextDoc}
              roomName={activeRoom?.name}
              isDirectRoom={Boolean(activeRoom?.isDirect)}
              dmPeerTarget={dmPeerTarget}
            />
          </React.Fragment>
        );
      })}
      {showAcceptedFriendDivider &&
        visibleMessages.length > 0 &&
        acceptedDividerInsertIndex >= visibleMessages.length &&
        acceptedFriendDividerEl}

      {previewTextDoc && (() => {
        const isAudioDoc = isAudioFile({ name: previewTextDoc.name, type: previewTextDoc.mimeType, url: previewTextDoc.url });
        return (
        <ViewportModalPortal onClose={() => setPreviewTextDoc(null)}>
          <div
            onClick={() => setPreviewTextDoc(null)}
            className="fixed inset-0 z-[95] bg-slate-950/95 flex items-center justify-center p-1.5 sm:p-3 overscroll-none animate-in fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full ${
                isAudioDoc
                  ? 'max-w-lg max-h-[88dvh]'
                  : 'max-w-[98vw] xl:max-w-[1440px] h-[94dvh] max-h-[94dvh]'
              } bg-slate-900 border border-slate-700/80 rounded-2xl overflow-hidden flex flex-col shadow-2xl`}
            >
              <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FileDocIcon fileName={previewTextDoc.name} mimeType={previewTextDoc.mimeType} size="sm" />
                  <span className="text-xs font-bold text-white truncate">{previewTextDoc.name}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadFileSafely(previewTextDoc.url, previewTextDoc.name)}
                    className="p-1.5 rounded-lg bg-emerald-600 text-white"
                    title={pick('Tải về', 'Download', '下载')}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTextDoc(null)}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300"
                    title={pick('Đóng', 'Close', '关闭')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className={`p-2 sm:p-3 flex-1 min-h-0 flex ${isAudioDoc ? 'items-center justify-center overflow-auto' : 'flex-col overflow-hidden'}`}>
                {isAudioDoc ? (
                  <AudioPreviewPlayer
                    src={previewTextDoc.url}
                    fileId={previewTextDoc.fileId}
                    fileName={previewTextDoc.name}
                  />
                ) : isPdfPreviewableFile(previewTextDoc.name, previewTextDoc.mimeType) ? (
                  <PdfFilePreview
                    src={previewTextDoc.url}
                    fileId={previewTextDoc.fileId}
                    fileName={previewTextDoc.name}
                    fileSize={previewTextDoc.size}
                    mimeType={previewTextDoc.mimeType}
                    onDownload={() => downloadFileSafely(previewTextDoc.url, previewTextDoc.name)}
                  />
                ) : isPresentationPreviewableFile(previewTextDoc.name, previewTextDoc.mimeType) ? (
                  <PresentationFilePreview
                    src={previewTextDoc.url}
                    fileId={previewTextDoc.fileId}
                    fileName={previewTextDoc.name}
                    fileSize={previewTextDoc.size}
                    mimeType={previewTextDoc.mimeType}
                    onDownload={() => downloadFileSafely(previewTextDoc.url, previewTextDoc.name)}
                  />
                ) : isWordPreviewableFile(previewTextDoc.name, previewTextDoc.mimeType) ? (
                  <WordFilePreview
                    src={previewTextDoc.url}
                    fileId={previewTextDoc.fileId}
                    fileName={previewTextDoc.name}
                    fileSize={previewTextDoc.size}
                    mimeType={previewTextDoc.mimeType}
                    onDownload={() => downloadFileSafely(previewTextDoc.url, previewTextDoc.name)}
                  />
                ) : isSpreadsheetPreviewableFile(previewTextDoc.name, previewTextDoc.mimeType) ? (
                  <SpreadsheetFilePreview
                    src={previewTextDoc.url}
                    fileId={previewTextDoc.fileId}
                    fileName={previewTextDoc.name}
                    fileSize={previewTextDoc.size}
                    mimeType={previewTextDoc.mimeType}
                    onDownload={() => downloadFileSafely(previewTextDoc.url, previewTextDoc.name)}
                  />
                ) : (
                  <TextFilePreview
                    src={previewTextDoc.url}
                    fileId={previewTextDoc.fileId}
                    fileName={previewTextDoc.name}
                    fileSize={previewTextDoc.size}
                    mimeType={previewTextDoc.mimeType}
                    onDownload={() => downloadFileSafely(previewTextDoc.url, previewTextDoc.name)}
                  />
                )}
              </div>
            </div>
          </div>
        </ViewportModalPortal>
        );
      })()}
    </>
  );
});
