import React, { useState, useMemo } from 'react';
import {
  MessagesSquare,
  Image as ImageIcon,
  Download,
  Copy,
  Check,
  Crown,
  AlertTriangle,
  Flame,
  Clock,
  Trash2,
  Flag,
  Calendar,
  Loader2,
  History,
  Film,
  Megaphone,
  Rocket,
  Sparkles,
  UserCheck,
  Phone,
  PhoneMissed,
  Video,
  Eye,
  X,
} from 'lucide-react';
import { ChatRoom, ChatMessage, ChatAttachment } from '../types';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { useCall } from '../../context/CallContext';
import { ChatInlineVideoPlayer } from '../ChatInlineVideoPlayer';
import { ChatMediaImage } from '../ChatMediaImage';
import { FileDocIcon } from '../FileDocIcon';
import { TextFilePreview, isTextPreviewableFile } from '../TextFilePreview';
import { PresentationFilePreview, isPresentationPreviewableFile } from '../PresentationFilePreview';
import { WordFilePreview, isWordPreviewableFile } from '../WordFilePreview';
import { SpreadsheetFilePreview, isSpreadsheetPreviewableFile } from '../SpreadsheetFilePreview';
import { PdfFilePreview, isPdfPreviewableFile } from '../PdfFilePreview';
import { AudioPreviewPlayer } from '../AudioPreviewPlayer';
import { ViewportModalPortal } from '../ViewportModalPortal';
import { AutoTranslatedAnnouncementText } from '../AutoTranslatedAnnouncementText';
import { formatFileSize } from '../../utils/device';
import { censorProfanity } from '../../utils/moderation';
import { downloadFileSafely } from '../../utils/fileDownload';
import { isDevUser, formatGroupDateHeader, getGroupDateKey } from '../../utils/devModeration';
import { renderClickableText } from '../../utils/textFormat';
import { unwrapSecureBase64Message } from '../../utils/base64Security';
import { isImageFile, isVideoFile, isAudioFile, isGifFile } from '../../utils/fileUpload';
import { extractRoomMediaFromMessages, openMediaInLargeViewer } from '../../utils/mediaViewerSession';
import { PUBLIC_ANNOUNCEMENT_ROOM_ID, getUpdateLevelLabel } from '../../utils/announcements';
import { formatCachedMessageTime } from '../../utils/scrollPerformance';
import { type FriendshipRecord } from '../../utils/friends';

// Global memory-efficient LRU cache to eliminate Base64 decoding and Profanity regex during scrolling
const textMessageCleanCache = new Map<string, string>();
function getCachedCleanMessageText(rawText: string, shouldCensor = true): string {
  if (!rawText) return '';
  const cacheKey = `${shouldCensor ? 'pub' : 'priv'}:${rawText}`;
  let cached = textMessageCleanCache.get(cacheKey);
  if (cached === undefined) {
    const unwrapped = unwrapSecureBase64Message(rawText);
    cached = shouldCensor ? censorProfanity(unwrapped).cleanText : unwrapped;
    if (textMessageCleanCache.size > 300) {
      const first = textMessageCleanCache.keys().next().value;
      if (first) textMessageCleanCache.delete(first);
    }
    textMessageCleanCache.set(cacheKey, cached);
  }
  return cached;
}

export type MemberMetaEntry = {
  displayName: string;
  avatarUrl?: string;
  avatarColor?: string;
  isDev?: boolean;
  isWebAdmin?: boolean;
  isOnline?: boolean;
  lastSeen?: string;
  lastSeenMs?: number;
  email?: string;
  deviceName?: string;
  deviceType?: string;
  bannerUrl?: string;
  customBio?: string;
  customBadgeText?: string;
  equippedBadgeId?: string | null;
  createdAt?: string;
};

export function areMemberMetaEntriesEquivalent(a: MemberMetaEntry | undefined, b: MemberMetaEntry): boolean {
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
    a.email === b.email &&
    a.deviceName === b.deviceName &&
    a.deviceType === b.deviceType &&
    a.bannerUrl === b.bannerUrl &&
    a.customBio === b.customBio &&
    a.customBadgeText === b.customBadgeText &&
    a.equippedBadgeId === b.equippedBadgeId &&
    a.createdAt === b.createdAt
  );
}

export function mergeNamesMapIfChanged(prev: Record<string, string>, next: Record<string, string>): Record<string, string> {
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (prev[k] !== next[k]) {
      return { ...prev, ...next };
    }
  }
  return prev;
}

export function mergeMetaMapIfChanged(
  prev: Record<string, MemberMetaEntry>,
  next: Record<string, MemberMetaEntry>
): Record<string, MemberMetaEntry> {
  const keys = Object.keys(next);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!areMemberMetaEntriesEquivalent(prev[k], next[k])) {
      return { ...prev, ...next };
    }
  }
  return prev;
}

export function getMsgTimeMs(msg: Partial<ChatMessage>): number {
  if (msg.serverTimestamp && typeof (msg.serverTimestamp as any).toMillis === 'function') {
    return (msg.serverTimestamp as any).toMillis();
  }
  if (msg.serverTimestamp && typeof (msg.serverTimestamp as any).seconds === 'number') {
    return (msg.serverTimestamp as any).seconds * 1000;
  }
  if (typeof msg.timestamp === 'number' && msg.timestamp > 0) {
    return msg.timestamp;
  }
  if (msg.createdAt) {
    const parsed = new Date(msg.createdAt).getTime();
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

interface ChatMessageFeedProps {
  visibleMessages: ChatMessage[];
  isLoadingOlder: boolean;
  hasMoreOlder: boolean;
  isInitialLoadingMessages: boolean;
  activeRoomId: string;
  activeRoom: ChatRoom | undefined;
  currentUserUid?: string;
  currentUserEmail?: string | null;
  currentUserPhotoURL?: string | null;
  userProfileDisplayName?: string;
  userProfileAvatarUrl?: string;
  userProfileAvatarColor?: string;
  userProfileIsWebAdmin?: boolean;
  userProfileEquippedBadgeId?: string | null;
  settingsAvatarUrl?: string;
  settingsAvatarColor?: string;
  settingsEquippedBadgeId?: string | null;
  memberMetaMap: Record<string, MemberMetaEntry>;
  memberNamesMap: Record<string, string>;
  roomMediaGalleryRef: React.RefObject<ReturnType<typeof extractRoomMediaFromMessages>>;
  currentLang: ReturnType<typeof useLanguage>['currentLang'];
  roomTranslationEnabled?: boolean;
  roomTranslationLang?: ReturnType<typeof useLanguage>['currentLang'];
  t: (key: string) => string;
  onLoadOlder: () => void;
  onDeleteMessage: (messageId: string) => void;
  onReportMessage: (msg: ChatMessage) => void;
  onOpenSelfDestruct: (msg: ChatMessage) => void;
  onOpenUserProfile: (anchor: any, profileUser: any) => void;
  dmFriendship?: FriendshipRecord | null;
  isDmFriend?: boolean;
}

interface ChatMessageItemProps {
  msg: ChatMessage;
  showDateHeader: boolean;
  activeRoomId: string;
  roomOwnerId?: string;
  roomCreatedBy?: string;
  currentUserUid?: string;
  currentUserPhotoURL?: string | null;
  selfDisplayName?: string;
  userProfileAvatarUrl?: string;
  userProfileAvatarColor?: string;
  userProfileEquippedBadgeId?: string | null;
  settingsAvatarUrl?: string;
  settingsAvatarColor?: string;
  settingsEquippedBadgeId?: string | null;
  senderMeta?: MemberMetaEntry;
  senderMappedName?: string;
  isCurrentUserDev: boolean;
  isCurrentWebAdmin: boolean;
  isPublicRoomFeed: boolean;
  blockExternalShare?: boolean;
  roomMediaGalleryRef: React.RefObject<ReturnType<typeof extractRoomMediaFromMessages>>;
  currentLang: ReturnType<typeof useLanguage>['currentLang'];
  roomTranslationEnabled?: boolean;
  roomTranslationLang?: ReturnType<typeof useLanguage>['currentLang'];
  onDeleteMessage: (messageId: string) => void;
  onReportMessage: (msg: ChatMessage) => void;
  onOpenSelfDestruct: (msg: ChatMessage) => void;
  onOpenUserProfile: (anchor: any, profileUser: any) => void;
  onPreviewTextFile?: (file: { url: string; fileId?: string; name: string; size?: number; mimeType?: string }) => void;
  roomName?: string;
  isDirectRoom?: boolean;
  dmPeerTarget?: { uid: string; displayName: string; avatarUrl?: string | null; avatarColor?: string } | null;
}

const ChatMessageItem = React.memo<ChatMessageItemProps>(({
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
  onOpenSelfDestruct,
  onOpenUserProfile,
  onPreviewTextFile,
  roomName,
  isDirectRoom,
  dmPeerTarget,
}) => {
  const { startCall, callStatus } = useCall();
  const [copied, setCopied] = useState(false);
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const isMe = msg.senderId === currentUserUid;
  const isDevMsg = !!(msg.isDevMessage || isDevUser(msg.senderEmail) || (msg.senderName && msg.senderName.includes('DEV')));
  const isWarned = !!(msg.hasProfanity || msg.hasWarning || msg.isReported);

  const { imageAttachments, videoAttachments, otherAttachments } = useMemo(() => {
    const all: ChatAttachment[] = [];
    if (msg.attachments && msg.attachments.length > 0) {
      all.push(...msg.attachments);
    } else if (msg.fileData || msg.fileUrl) {
      all.push({
        name: msg.fileName || 'file',
        size: msg.fileSize || 0,
        type: msg.fileType || 'application/octet-stream',
        data: msg.fileData || '',
        url: msg.fileUrl,
      });
    }
    return {
      imageAttachments: all.filter((a) => isImageFile(a)),
      videoAttachments: all.filter((a) => isVideoFile(a)),
      otherAttachments: all.filter((a) => !isImageFile(a) && !isVideoFile(a)),
    };
  }, [msg.attachments, msg.fileData, msg.fileUrl, msg.fileName, msg.fileSize, msg.fileType]);

  const isWebAdminMsg = !isDevMsg && Boolean(msg.isWebAdminMessage || senderMeta?.isWebAdmin);
  const canDeleteMsg =
    isMe ||
    roomOwnerId === currentUserUid ||
    roomCreatedBy === currentUserUid ||
    isCurrentUserDev ||
    (isCurrentWebAdmin && activeRoomId === 'public-relay-lounge' && !isDevMsg);

  const effectiveAvatarUrl =
    msg.senderAvatar ||
    (isMe ? (userProfileAvatarUrl || settingsAvatarUrl || currentUserPhotoURL) : senderMeta?.avatarUrl);
  const effectiveAvatarColor =
    msg.senderAvatarColor ||
    (isMe ? (userProfileAvatarColor || settingsAvatarColor || '#10b981') : (senderMeta?.avatarColor || '#10b981'));
  const senderDisplayName = isMe
    ? (selfDisplayName || pick('Bạn', 'You', '你'))
    : (senderMappedName || senderMeta?.displayName || msg.senderName || pick('Người dùng', 'User', '用户'));
  const initialChar = (senderDisplayName.trim().charAt(0) || 'U').toUpperCase();
  const resolvedBadgeId = isMe
    ? (settingsEquippedBadgeId !== undefined
        ? settingsEquippedBadgeId
        : userProfileEquippedBadgeId ?? msg.senderBadgeId ?? null)
    : (senderMeta?.equippedBadgeId !== undefined
        ? senderMeta.equippedBadgeId
        : msg.senderBadgeId ?? null);

  const formattedTime = formatCachedMessageTime(getMsgTimeMs(msg), currentLang);

  const openSenderProfile = (e: React.MouseEvent<HTMLElement>) => {
    if (isMe || (currentUserUid && msg.senderId === currentUserUid)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onOpenUserProfile(
      {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
        isRightHalf: false,
        isMe: false,
      },
      {
        uid: msg.senderId || msg.senderDevice,
        displayName: senderDisplayName,
        email: senderMeta?.email || msg.senderEmail || '',
        avatarUrl: effectiveAvatarUrl,
        avatarColor: effectiveAvatarColor,
        isDev: isDevMsg,
        isWebAdmin: isWebAdminMsg,
        isOnline: isMe || Boolean(senderMeta?.isOnline),
        deviceName: senderMeta?.deviceName || msg.senderDevice,
        deviceType: senderMeta?.deviceType,
        createdAt: senderMeta?.createdAt,
        bannerUrl: senderMeta?.bannerUrl,
        customBio: senderMeta?.customBio || (senderMeta as any)?.bio,
        customBadgeText: senderMeta?.customBadgeText,
        equippedBadgeId: resolvedBadgeId,
        isMe: false,
      }
    );
  };

  return (
    <>
      {showDateHeader && (
        <div className="flex items-center justify-center my-3 select-none">
          <div className="px-3.5 py-1 rounded-full bg-slate-800/95 border border-slate-700/80 text-[11px] font-semibold text-slate-300 shadow-sm flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-emerald-400" />
            <span>{formatGroupDateHeader(msg.createdAt)}</span>
          </div>
        </div>
      )}

      <div data-msg-id={msg.id} className={`chat-bubble-item flex flex-col ${isMe ? 'items-end' : 'items-start'} group`}>
        {/* Minimalist Sender Header */}
        <div className={`flex items-center gap-1.5 mb-1 px-0.5 text-[11px] text-slate-400 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
          <div
            className={`relative shrink-0 select-none ${isMe ? '' : 'cursor-pointer'}`}
            onClick={openSenderProfile}
            title={isMe ? undefined : pick("Xem hồ sơ cá nhân", "View user profile", "查看个人资料")}
          >
            {effectiveAvatarUrl ? (
              <img
                src={effectiveAvatarUrl}
                alt={senderDisplayName}
                loading="lazy"
                decoding="async"
                className="w-6 h-6 rounded-full object-cover ring-1 ring-slate-700/80"
              />
            ) : (
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-white text-[10px] ring-1 ring-white/10"
                style={{ backgroundColor: effectiveAvatarColor }}
              >
                {initialChar}
              </div>
            )}
            {isDevMsg ? (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-gradient-to-tr from-amber-500 to-amber-300 rounded-full flex items-center justify-center ring-1 ring-slate-900"
                title={pick("DEV Chính Chủ", "Official DEV", "官方 DEV")}
              >
                <Crown className="w-2 h-2 text-slate-950 fill-slate-950" />
              </span>
            ) : (isMe || senderMeta?.isOnline) ? (
              <span
                className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-slate-900"
                title={pick("Đang hoạt động", "Online", "在线")}
              />
            ) : null}
          </div>

          <span
            onClick={openSenderProfile}
            className={`font-semibold text-xs truncate max-w-[160px] ${
              isDevMsg
                ? 'text-amber-300'
                : isWebAdminMsg
                ? 'text-rose-200'
                : 'text-slate-200'
            } ${isMe ? '' : 'cursor-pointer hover:underline'}`}
          >
            {senderDisplayName}
          </span>

          {isDevMsg ? (
            <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0">
              DEV
            </span>
          ) : isWebAdminMsg ? (
            <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
              Admin
            </span>
          ) : null}

          <span className="text-[10px] text-slate-500 font-mono shrink-0">
            {formattedTime}
          </span>

          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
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
                className="p-1 rounded text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                title={pick("Sao chép nội dung tin nhắn", "Copy message text", "复制消息内容")}
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            )}
            {canDeleteMsg && (
              <button
                type="button"
                onClick={() => onDeleteMessage(msg.id)}
                className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                title={pick("Xóa tin nhắn", "Delete message", "删除消息")}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
            {!isMe && (
              <button
                type="button"
                onClick={() => onReportMessage(msg)}
                className="p-1 rounded text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 cursor-pointer"
                title={pick("Báo cáo vi phạm", "Report message", "举报消息")}
              >
                <Flag className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Clean Message Bubble */}
        <div
          className={`max-w-[88%] sm:max-w-xl lg:max-w-2xl rounded-2xl px-3.5 py-2 space-y-1.5 shadow-sm text-xs sm:text-[13px] ${
            isWarned
              ? 'border border-rose-500 bg-rose-950/30 text-white'
              : activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && msg.updateLevel === 'major'
              ? 'bg-gradient-to-br from-emerald-950/95 via-slate-900 to-amber-950/60 border border-amber-400/70 text-white'
              : activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && msg.updateLevel === 'minor'
              ? 'bg-gradient-to-br from-sky-950/90 via-slate-900 to-emerald-950/50 border border-sky-400/60 text-white'
              : isDevMsg
              ? 'bg-slate-900/95 border border-amber-400/60 text-white'
              : isMe
              ? 'bg-emerald-600/90 text-white rounded-tr-sm'
              : 'bg-slate-800/95 text-slate-100 rounded-tl-sm border border-slate-700/60'
          }`}
        >
          {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID && (
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide">
                {msg.updateLevel === 'major' ? (
                  <>
                    <Rocket className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="text-amber-300">
                      {getUpdateLevelLabel('major', currentLang)}
                    </span>
                  </>
                ) : msg.updateLevel === 'minor' ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="text-sky-300">
                      {getUpdateLevelLabel('minor', currentLang)}
                    </span>
                  </>
                ) : (
                  <>
                    <Megaphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-emerald-300">
                      {getUpdateLevelLabel('info', currentLang)}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
          {isWarned && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-rose-500/25 border border-rose-500/40 text-rose-200 text-[10px] font-semibold w-fit">
              <AlertTriangle className="w-3 h-3 text-rose-300" />
              <span>{pick('Nội dung bị cảnh cáo vi phạm', 'Flagged policy violation', '内容因违规被警告')}</span>
            </div>
          )}
          {msg.isSelfDestruct && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-orange-500/20 border border-orange-500/40 text-orange-200 text-[10px] font-semibold w-fit">
              <Flame className="w-3 h-3 text-orange-400" />
              <span>
                {msg.selfDestructDuration
                  ? pick('Ảnh tự hủy sau {sec}s', 'Self-destruct image in {sec}s', '{sec} 秒后自动销毁的图片').replace('{sec}', String(msg.selfDestructDuration))
                  : pick('Ảnh bảo mật (Xem 1 lần)', 'Protected image (View once)', '加密图片（仅限查看一次）')}
              </span>
            </div>
          )}

          {imageAttachments.length > 0 && (
            msg.isSelfDestruct ? (
              <div
                onClick={() => onOpenSelfDestruct(msg)}
                className="cursor-pointer group/destruct rounded-xl overflow-hidden bg-slate-950/80 border border-orange-500/40 p-3.5 flex flex-col items-center justify-center text-center space-y-2 hover:border-orange-500 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400">
                  <Flame className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-orange-200">
                    {msg.selfDestructDuration
                      ? pick('Ảnh tự hủy ({sec} giây)', 'Self-destruct image ({sec} seconds)', '自动销毁图片（{sec} 秒）').replace('{sec}', String(msg.selfDestructDuration))
                      : pick('Ảnh tự hủy (Xem 1 lần)', 'Self-destruct image (View once)', '阅后即焚图片（查看 1 次）')}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {pick('Nhấn để mở xem ({count} ảnh) • Tự động tiêu hủy sau khi xem', 'Tap to open ({count} photos) • Auto-destructs after viewing', '点击打开查看（{count} 张图片）• 查看后自动销毁').replace('{count}', String(imageAttachments.length))}
                  </p>
                </div>
              </div>
            ) : (
              <div className={`grid gap-1.5 ${
                imageAttachments.length === 1
                  ? 'grid-cols-1'
                  : imageAttachments.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-2 sm:grid-cols-3'
              }`}>
                {imageAttachments.map((img, idx) => {
                  const viewUrl = img.url
                    ? (img.url.includes('/api/telegram/download')
                        ? (img.url.includes('inline=true') ? img.url : `${img.url}${img.url.includes('?') ? '&' : '?'}inline=true`)
                        : img.url.replace('/api/files/download/', '/api/files/view/'))
                    : '';
                  const isGif = isGifFile(img.name || img.url || '', img.type);
                  const imgSrc = isGif
                    ? (viewUrl || img.url || (img.data?.startsWith('data:image/gif') || img.data?.startsWith('blob:') ? img.data : '') || img.data || '')
                    : (img.data || viewUrl || img.url || '');
                  const backupSrc = img.data && img.data !== imgSrc ? img.data : (viewUrl && viewUrl !== imgSrc ? viewUrl : undefined);
                  const zoomUrl = viewUrl || imgSrc;
                  const imgDownload = img.url || img.data;
                  const isAttUploading = Boolean(img.isUploading);
                  const attPct = Math.max(0, Math.min(100, Math.round(img.uploadProgress ?? 0)));
                  return (
                    <div
                      key={img.clientId || img.url || `${img.name}_${idx}`}
                      onClick={() => {
                        if (isAttUploading || !zoomUrl) return;
                        openMediaInLargeViewer({
                          source: 'chat',
                          roomId: activeRoomId,
                          roomMedia: roomMediaGalleryRef.current?.unifiedMedia || [],
                          activeItem: {
                            id: `${msg.id}_i_${idx}`,
                            name: img.name || pick('Ảnh', 'Image', '图片'),
                            title: img.name || pick('Ảnh', 'Image', '图片'),
                            src: zoomUrl,
                            downloadUrl: imgDownload,
                            thumbnail: (img.data && img.data.startsWith('data:image/') ? img.data : imgSrc) || null,
                            size: img.size,
                            type: 'image',
                            mimeType: isGif ? 'image/gif' : img.type || 'image/jpeg',
                            isGif,
                            senderName: senderDisplayName,
                            senderAvatar: effectiveAvatarUrl || null,
                            createdAt: msg.createdAt,
                            roomId: activeRoomId,
                          },
                        });
                      }}
                      className={`relative group/img rounded-xl overflow-hidden bg-black/40 border border-white/10 ${isAttUploading ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      {imgSrc ? (
                        <ChatMediaImage
                          src={imgSrc}
                          backupSrc={backupSrc}
                          alt={img.name}
                          isGif={isGif}
                          minHeightClass={imageAttachments.length === 1 ? 'min-h-[120px] min-w-[180px]' : 'h-32 sm:h-36'}
                          className={`w-full ${imageAttachments.length === 1 ? 'max-h-56 sm:max-h-64' : 'h-32 sm:h-36'} object-cover ${isAttUploading ? 'opacity-70' : 'cursor-pointer'}`}
                          onDownload={(e) => {
                            e.stopPropagation();
                            if (!isAttUploading && imgDownload) downloadFileSafely(imgDownload, img.name);
                          }}
                        />
                      ) : (
                        <div className="w-full min-h-[120px] min-w-[200px] flex flex-col items-center justify-center gap-2 p-4 bg-slate-900/90 text-slate-300">
                          <ImageIcon className="w-7 h-7 text-emerald-400" />
                          <span className="text-[11px] font-medium truncate max-w-[180px]">{img.name}</span>
                        </div>
                      )}
                      {isGif && (
                        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-bold text-emerald-300 border border-emerald-500/40 pointer-events-none z-10">
                          GIF
                        </span>
                      )}
                      {isAttUploading ? (
                        <div className="absolute inset-x-0 bottom-0 p-2 bg-slate-950/85 backdrop-blur-sm border-t border-white/10 z-20 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-emerald-300">
                            <span className="flex items-center gap-1 truncate">
                              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                              <span className="truncate">{pick('Đang tải ảnh...', 'Uploading...', '正在上传...')}</span>
                            </span>
                            <span className="font-mono tabular-nums shrink-0">{attPct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full w-full bg-emerald-400 origin-left transition-transform duration-150 ease-out"
                              style={{ transform: `scaleX(${Math.max(0.03, attPct / 100)})` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/65 hover:bg-emerald-600 text-white opacity-0 group-hover/img:opacity-100 transition-opacity cursor-pointer z-10 shadow"
                          title={pick("Tải ảnh về máy", "Download image", "下载图片")}
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadFileSafely(imgDownload, img.name);
                          }}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}

          {videoAttachments.length > 0 && (
            <div className="space-y-2 mt-1.5">
              {videoAttachments.map((vid, idx) => {
                const isVidUploading = Boolean(vid.isUploading);
                const vidPct = Math.max(0, Math.min(100, Math.round(vid.uploadProgress ?? 0)));
                const viewUrl = vid.url
                  ? (vid.url.includes('/api/telegram/download')
                      ? (vid.url.includes('inline=true') ? vid.url : `${vid.url}${vid.url.includes('?') ? '&' : '?'}inline=true`)
                      : vid.url.replace('/api/files/download/', '/api/files/view/'))
                  : '';
                const vidPoster = vid.data && vid.data.startsWith('data:image/') ? vid.data : undefined;
                const vidSrc =
                  viewUrl ||
                  (vid.url && !vid.url.startsWith('data:image/') ? vid.url : '') ||
                  (vid.data && vid.data.startsWith('data:video/') ? vid.data : '');
                const vidDownload = vid.url
                  ? vid.url.replace('/api/files/view/', '/api/files/download/').replace(/[?&]inline=true/g, '')
                  : vidSrc;
                if (isVidUploading || !vidSrc) {
                  return (
                    <div
                      key={vid.clientId || `${vid.name}_${idx}`}
                      className={`rounded-xl px-3 py-2.5 space-y-2 ${
                        isMe ? 'bg-emerald-700/60 border border-emerald-500/30' : 'bg-slate-900/90 border border-slate-700/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="min-w-0 flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-black/30 flex items-center justify-center shrink-0 text-emerald-300">
                            <Film className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate text-white">{vid.name || 'Video'}</p>
                            <p className="text-[10px] text-white/75 font-mono tabular-nums">
                              {formatFileSize(vid.size)} · {isVidUploading ? `${pick('Đang tải', 'Uploading', '上传中')} ${vidPct}%` : pick('Đang xử lý...', 'Processing...', '处理中...')}
                            </p>
                          </div>
                        </div>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-300 shrink-0" />
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-black/35 overflow-hidden">
                        <div
                          className="h-full w-full bg-emerald-300 origin-left transition-transform duration-150 ease-out"
                          style={{ transform: `scaleX(${Math.max(0.03, vidPct / 100)})` }}
                        />
                      </div>
                    </div>
                  );
                }
                const openVideoPlayer = () => {
                  if (!vidSrc) return;
                  openMediaInLargeViewer({
                    source: 'chat',
                    roomId: activeRoomId,
                    roomMedia: roomMediaGalleryRef.current?.unifiedMedia || [],
                    activeItem: {
                      id: `${msg.id}_v_${idx}`,
                      name: vid.name || 'Video',
                      title: vid.name || 'Video',
                      src: vidSrc,
                      downloadUrl: vidDownload,
                      thumbnail: vidPoster || null,
                      size: vid.size,
                      type: 'video',
                      mimeType: vid.type || 'video/mp4',
                      senderName: senderDisplayName,
                      senderAvatar: effectiveAvatarUrl || null,
                      createdAt: msg.createdAt,
                      roomId: activeRoomId,
                    },
                  });
                };
                return (
                  <ChatInlineVideoPlayer
                    key={vidSrc || `${vid.name}_${idx}`}
                    src={vidSrc}
                    downloadUrl={vidDownload}
                    poster={vidPoster}
                    fileName={vid.name || 'Video'}
                    fileSize={vid.size}
                    messageId={`${msg.id}_v_${idx}`}
                    onOpenFullPlayer={openVideoPlayer}
                  />
                );
              })}
            </div>
          )}

          {otherAttachments.length > 0 && (
            <div className="space-y-1.5">
              {otherAttachments.map((file, idx) => {
                const fileHref = file.url || file.data;
                const isFileUploading = Boolean(file.isUploading);
                const filePct = Math.max(0, Math.min(100, Math.round(file.uploadProgress ?? 0)));
                return (
                  <div
                    key={file.clientId || idx}
                    className={`rounded-xl px-2.5 py-2 space-y-1.5 ${
                      isMe ? 'bg-emerald-700/60 border border-emerald-500/30' : 'bg-slate-900/90 border border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="min-w-0 flex items-center gap-2">
                        <FileDocIcon fileName={file.name} mimeType={file.type} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate text-white">{file.name}</p>
                          <p className="text-[10px] text-white/75 font-mono tabular-nums">
                            {formatFileSize(file.size)}
                            {isFileUploading ? ` · ${pick('Đang tải', 'Uploading', '上传中')} ${filePct}%` : ''}
                          </p>
                        </div>
                      </div>
                      {isFileUploading ? (
                        <span className="p-1.5 rounded-lg bg-black/25 text-emerald-300 shrink-0">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        </span>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          {(isAudioFile(file) ||
                            isPdfPreviewableFile(file.name, file.type) ||
                            isPresentationPreviewableFile(file.name, file.type) ||
                            isWordPreviewableFile(file.name, file.type) ||
                            isSpreadsheetPreviewableFile(file.name, file.type) ||
                            isTextPreviewableFile(file.name, file.type)) &&
                            (fileHref || file.clientId) &&
                            onPreviewTextFile && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewTextFile({
                                  url: fileHref || '',
                                  fileId: file.clientId,
                                  name: file.name,
                                  size: file.size,
                                  mimeType: file.type,
                                })
                              }
                              className="p-1.5 rounded-lg bg-black/25 hover:bg-sky-600 text-white transition-colors shrink-0 cursor-pointer"
                              title={pick('Xem trực tiếp tài liệu', 'Preview document', '直接预览文档')}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadFileSafely(fileHref, file.name)}
                            className="p-1.5 rounded-lg bg-black/25 hover:bg-emerald-600 text-white transition-colors shrink-0 cursor-pointer"
                            title={pick("Tải tệp", "Download file", "下载文件")}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    {isFileUploading && (
                      <div className="h-1.5 w-full rounded-full bg-black/35 overflow-hidden">
                        <div
                          className="h-full w-full bg-emerald-300 origin-left transition-transform duration-150 ease-out"
                          style={{ transform: `scaleX(${Math.max(0.03, filePct / 100)})` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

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
                  displayName: senderDisplayName,
                  avatarUrl: effectiveAvatarUrl,
                  avatarColor: effectiveAvatarColor,
                }
              : null;

            return (
              <div className="flex items-center justify-between gap-3 py-0.5 min-w-[210px]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                      isMissedOrFailed
                        ? 'bg-rose-500/20 border-rose-400/35 text-rose-200'
                        : isVidCall
                        ? 'bg-sky-500/20 border-sky-400/35 text-sky-200'
                        : 'bg-black/20 border-white/15 text-emerald-200'
                    }`}
                  >
                    {isMissedOrFailed ? (
                      <PhoneMissed className="w-4 h-4" />
                    ) : isVidCall ? (
                      <Video className="w-4 h-4" />
                    ) : (
                      <Phone className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold leading-snug truncate">{displayLabel}</p>
                    <p className="text-[10px] opacity-75">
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
                    className="px-2.5 py-1 rounded-lg bg-black/25 hover:bg-black/40 disabled:opacity-40 text-[11px] font-bold text-white border border-white/15 shrink-0 cursor-pointer transition-colors"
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
                messageId={msg.id}
                roomId={activeRoomId}
                rawText={msg.text}
                sourceLang={msg.sourceLang}
                translations={isAnnouncementTranslation ? msg.translations : undefined}
                currentLang={targetTranslateLang}
                uiLang={currentLang}
                isMe={isMe}
                isDevMessage={isDevMsg}
                allowFirestorePersist={isAnnouncementTranslation}
                blockExternalShare={blockExternalShare}
              />
            ) : (
              <div
                className={`text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-full chat-message-text ${
                  blockExternalShare
                    ? 'select-none'
                    : 'select-text cursor-text [user-select:text] selection:bg-emerald-500 selection:text-slate-950'
                }`}
                data-chat-message="true"
              >
                {renderClickableText(
                  getCachedCleanMessageText(msg.text, Boolean(isPublicRoomFeed)),
                  isMe
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </>
  );
});

export const ChatMessageFeed = React.memo<ChatMessageFeedProps>(({
  visibleMessages,
  isLoadingOlder,
  hasMoreOlder,
  isInitialLoadingMessages,
  activeRoomId,
  activeRoom,
  currentUserUid,
  currentUserEmail,
  currentUserPhotoURL,
  userProfileDisplayName,
  userProfileAvatarUrl,
  userProfileAvatarColor,
  userProfileIsWebAdmin,
  userProfileEquippedBadgeId,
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
  onOpenSelfDestruct,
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
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const isCurrentUserDev = isDevUser(currentUserEmail);
  const isCurrentWebAdmin = Boolean(userProfileIsWebAdmin && !isCurrentUserDev);
  const isPublicRoomFeed = Boolean(activeRoomId === 'public-relay-lounge' || (activeRoom && activeRoom.isPrivate !== true));
  const selfDisplayName = memberNamesMap[currentUserUid || ''] || userProfileDisplayName;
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

  const isDirectDm = Boolean(activeRoom?.isDirect);
  const dmAcceptedAtMs =
    isDirectDm && dmFriendship?.status === 'accepted' && dmFriendship.acceptedAt
      ? new Date(dmFriendship.acceptedAt).getTime()
      : 0;
  const dmRoomCreatedMs = activeRoom?.createdAt ? new Date(activeRoom.createdAt).getTime() : 0;
  const hasPreAcceptMessages =
    dmAcceptedAtMs > 0 &&
    visibleMessages.some((m) => {
      const tMs = getMsgTimeMs(m);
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
      const idx = visibleMessages.findIndex((m) => getMsgTimeMs(m) > dmAcceptedAtMs);
      acceptedDividerInsertIndex = idx === -1 ? visibleMessages.length : idx;
    } else {
      acceptedDividerInsertIndex = 0;
    }
  }

  const waitingFriendDividerEl = showWaitingFriendDivider ? (
    <div className="py-2 text-center text-xs text-amber-300/90 font-medium select-none border-b border-slate-800/60 mb-2 flex items-center justify-center gap-1.5">
      <Clock className="w-3.5 h-3.5 text-amber-400" />
      <span>{pick('Chờ kết bạn', 'Waiting for friend acceptance', '等待好友确认')}</span>
    </div>
  ) : null;

  const acceptedFriendDividerEl = showAcceptedFriendDivider ? (
    <div className="py-2 text-center text-xs text-emerald-400/90 font-medium select-none border-b border-slate-800/60 mb-2 flex items-center justify-center gap-1.5">
      <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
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
            className="px-3 py-1 rounded-full bg-slate-800/80 hover:bg-slate-700/90 border border-slate-700/70 text-[11px] font-medium text-slate-300 hover:text-emerald-300 shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {pick('Tải thêm 20 tin nhắn cũ', 'Load 20 older messages', '加载更早的 20 条消息')}
            </span>
          </button>
        </div>
      ) : visibleMessages.length > 0 ? (
        <div className="py-2 text-center text-xs text-slate-500 font-medium select-none border-b border-slate-800/60 mb-2 flex items-center justify-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>{t('chat.reached_beginning')}</span>
        </div>
      ) : null}

      {waitingFriendDividerEl}
      {showAcceptedFriendDivider && visibleMessages.length === 0 && acceptedFriendDividerEl}

      {/* Shimmer Skeleton on Uncached Room Initial Fetch */}
      {isInitialLoadingMessages && visibleMessages.length === 0 ? (
        <div className="py-4 space-y-4 animate-pulse">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className={`flex flex-col ${row % 2 === 1 ? 'items-end' : 'items-start'} gap-1.5`}>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-slate-800" />
                <div className="h-3 w-24 rounded bg-slate-800" />
              </div>
              <div className={`h-10 rounded-2xl bg-slate-800/70 ${row % 2 === 0 ? 'w-64' : 'w-48'}`} />
            </div>
          ))}
        </div>
      ) : visibleMessages.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-800 text-emerald-400 flex items-center justify-center shadow-inner">
            {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID ? (
              <Megaphone className="w-6 h-6" />
            ) : (
              <MessagesSquare className="w-6 h-6" />
            )}
          </div>
          <div>
            <p className="text-sm sm:text-base font-semibold text-slate-200">
              {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                ? pickLang(currentLang, 'Chưa có thông báo cập nhật nào từ ClSend.', 'No ClSend update announcements yet.', '暂无 ClSend 更新公告。')
                : t('chat.empty')}
            </p>
            <p className="text-xs text-slate-400 max-w-sm mt-1">
              {activeRoomId === PUBLIC_ANNOUNCEMENT_ROOM_ID
                ? pickLang(
                    currentLang,
                    'Các bản cập nhật lớn & nhỏ mới nhất của ClSend sẽ hiển thị tại đây.',
                    'Latest major & minor updates from ClSend will appear here.',
                    'ClSend 最新重大及小版本更新公告将在此展示。'
                  )
                : pickLang(currentLang, 'Gửi tin nhắn hoặc đính kèm tệp tin bên dưới để bắt đầu!', 'Send a message or drop files below to start the conversation!', '在下方发送消息或拖放文件即可开始对话！')}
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
        const senderMappedName = memberNamesMap[msg.senderId];

        return (
          <React.Fragment key={msg.id || `msg_${index}`}>
            {showAcceptedFriendDivider && acceptedDividerInsertIndex === index && acceptedFriendDividerEl}
            <ChatMessageItem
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
              onOpenSelfDestruct={onOpenSelfDestruct}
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
            className="fixed inset-0 z-[95] bg-slate-950/92 flex items-center justify-center p-2 sm:p-4 overscroll-none animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full ${
                isAudioDoc
                  ? 'max-w-xl max-h-[88dvh]'
                  : 'max-w-[96vw] xl:max-w-[1520px] h-[92dvh] max-h-[92dvh]'
              } bg-[#0b1120] border border-slate-700/80 rounded-2xl sm:rounded-3xl overflow-hidden flex flex-col shadow-2xl`}
            >
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 bg-[#0f172a] shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileDocIcon fileName={previewTextDoc.name} mimeType={previewTextDoc.mimeType} size="sm" />
                  <span className="text-xs sm:text-sm font-bold text-white truncate">{previewTextDoc.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadFileSafely(previewTextDoc.url, previewTextDoc.name)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{pick('Tải về', 'Download', '下载')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTextDoc(null)}
                    className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    title={pick('Đóng', 'Close', '关闭')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className={`p-2.5 sm:p-4 flex-1 min-h-0 flex ${isAudioDoc ? 'items-center justify-center overflow-auto' : 'flex-col overflow-hidden'}`}>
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
