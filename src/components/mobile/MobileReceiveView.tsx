import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../supabase/config';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
} from '../../supabase/firestoreCompat';
import { DirectTransfer } from '../../types';
import { P2PReceivedFile, P2PReceivedText, clsendWebRtcClient } from '../../utils/webrtcP2P';
import {
  Download,
  Copy,
  CheckCheck,
  Eye,
  Trash2,
  X,
  Inbox,
  FileCheck,
  Ban,
  ShieldAlert,
  ExternalLink,
  Check,
  FileText,
  Link as LinkIcon,
  Zap,
  Cloud,
  Play,
} from 'lucide-react';
import { downloadFileSafely, resolveMediaFallbackUrl } from '../../utils/fileDownload';
import { resolveApiUrl } from '../../utils/apiOrigin';
import { formatFileSize } from '../../utils/device';
import { FileDocIcon } from '../FileDocIcon';
import { TextFilePreview, isTextPreviewableFile } from '../TextFilePreview';
import { PresentationFilePreview, isPresentationPreviewableFile } from '../PresentationFilePreview';
import { WordFilePreview, isWordPreviewableFile } from '../WordFilePreview';
import { SpreadsheetFilePreview, isSpreadsheetPreviewableFile } from '../SpreadsheetFilePreview';
import { PdfFilePreview, isPdfPreviewableFile } from '../PdfFilePreview';
import { AudioPreviewPlayer } from '../AudioPreviewPlayer';
import { deriveMediaPosterUrl } from '../CloudMediaThumb';
import { useAnimatedUnmount } from '../AnimatedPresence';
import { isImageFile, isVideoFile, isAudioFile } from '../../utils/fileUpload';
import { extractUrls, renderClickableText } from '../../utils/textFormat';
import { useLanguage, pickLang, getLocaleTag } from '../../context/LanguageContext';
import { openMediaInLargeViewer } from '../../utils/mediaViewerSession';
import { inspectFileSecurity } from '../../utils/fileSecurity';
import { usePeerSafety } from '../../utils/peerSafety';
import { playDeleteSound } from '../../utils/sound';

type MobileReceiveFilter = 'all' | 'files' | 'text';

export const MobileReceiveView: React.FC = () => {
  const { currentUser, userProfile, settings, updateSettings } = useAuth();
  const activeAvatarUrl = settings.customAvatarUrl || userProfile?.customAvatarUrl || currentUser?.photoURL;
  const activeAvatarInitial = (
    userProfile?.displayName ||
    currentUser?.displayName ||
    currentUser?.email ||
    settings.deviceName ||
    'U'
  )
    .charAt(0)
    .toUpperCase();
  const { t, currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const { blockedSet, guardMode, blockPeer } = usePeerSafety();
  const [transfers, setTransfers] = useState<DirectTransfer[]>([]);
  const [p2pTransfers, setP2pTransfers] = useState<DirectTransfer[]>([]);
  const [filter, setFilter] = useState<MobileReceiveFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewTextFile, setPreviewTextFile] = useState<{
    kind?: 'text' | 'presentation' | 'word' | 'spreadsheet' | 'pdf' | 'audio';
    url: string;
    fileId?: string;
    name: string;
    size?: number;
    mimeType?: string;
  } | null>(null);
  const imgPreviewAnim = useAnimatedUnmount(Boolean(previewImage), 180);
  const lastPreviewImgRef = useRef<string | null>(null);
  if (previewImage) lastPreviewImgRef.current = previewImage;
  const displayPreviewImg = previewImage || lastPreviewImgRef.current;

  const docPreviewAnim = useAnimatedUnmount(Boolean(previewTextFile), 180);
  const lastPreviewDocRef = useRef<typeof previewTextFile>(null);
  if (previewTextFile) lastPreviewDocRef.current = previewTextFile;
  const displayPreviewDoc = previewTextFile || lastPreviewDocRef.current;

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const mergedTransfers = useMemo(() => {
    const p2pKeys = new Set(
      p2pTransfers.map((p) => `${p.senderId || ''}|${p.fileName || ''}|${p.fileSize || 0}`)
    );
    const filteredCloud = transfers.filter((item) => {
      if (item.transferMode === 'p2p_webrtc' && !item.fileUrl && !item.fileData) {
        const k = `${item.senderId || ''}|${item.fileName || ''}|${item.fileSize || 0}`;
        if (p2pKeys.has(k)) return false;
      }
      return true;
    });
    const combined = [...p2pTransfers, ...filteredCloud].filter((item) => {
      if (item.senderId && blockedSet.has(item.senderId)) return false;
      if (guardMode === 'verified_only' && item.senderId?.startsWith('guest_')) return false;
      return true;
    });
    combined.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return combined;
  }, [p2pTransfers, transfers, blockedSet, guardMode]);

  const filteredTransfers = useMemo(() => {
    if (filter === 'files') {
      return mergedTransfers.filter((item) => Boolean(item.fileName || item.fileUrl || item.fileData));
    }
    if (filter === 'text') {
      return mergedTransfers.filter((item) => Boolean(item.textContent));
    }
    return mergedTransfers;
  }, [mergedTransfers, filter]);

  const counts = useMemo(
    () => ({
      all: mergedTransfers.length,
      files: mergedTransfers.filter((item) => Boolean(item.fileName || item.fileUrl || item.fileData)).length,
      text: mergedTransfers.filter((item) => Boolean(item.textContent)).length,
    }),
    [mergedTransfers]
  );

  // Real-time listener for transfers directed to this user/device
  useEffect(() => {
    if (!currentUser) return;

    const transfersRef = collection(db, 'transfers');
    const q = query(transfersRef, where('receiverId', '==', currentUser.uid));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: DirectTransfer[] = [];
        snapshot.docs.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() } as DirectTransfer);
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setTransfers(list);
      },
      (err) => {
        console.warn('MobileReceiveView transfers listener notice:', err);
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (typeof window === 'undefined' || !currentUser) return;
    const mapP2PToTransfer = (detail: P2PReceivedFile): DirectTransfer => ({
      id: detail.id,
      senderId: detail.senderUid,
      senderName: detail.senderName,
      senderDevice: detail.senderDevice,
      receiverId: currentUser.uid,
      receiverName: settings.deviceName,
      fileName: detail.fileName,
      fileSize: detail.fileSize,
      fileType: detail.fileType,
      fileUrl: detail.blobUrl,
      transferMode: 'p2p_webrtc',
      connectionType: detail.connectionType,
      status: 'completed',
      createdAt: detail.receivedAt,
    });

    const mapP2PTextToTransfer = (detail: P2PReceivedText): DirectTransfer => ({
      id: detail.id,
      senderId: detail.senderUid,
      senderName: detail.senderName,
      senderDevice: detail.senderDevice,
      receiverId: currentUser.uid,
      receiverName: settings.deviceName,
      textContent: detail.textContent,
      transferMode: 'p2p_webrtc',
      connectionType: detail.connectionType,
      status: 'completed',
      createdAt: detail.receivedAt,
    });

    const recentFiles = clsendWebRtcClient.getRecentReceivedFiles().filter((d) => Boolean(d.blobUrl)).map(mapP2PToTransfer);
    const recentTexts = clsendWebRtcClient.getRecentReceivedTexts().filter((d) => Boolean(d.textContent)).map(mapP2PTextToTransfer);
    const recent = [...recentFiles, ...recentTexts];
    if (recent.length > 0) {
      setP2pTransfers((prev) => {
        const existingIds = new Set(prev.map((x) => x.id));
        const added = recent.filter((d) => !existingIds.has(d.id));
        return added.length > 0 ? [...added, ...prev].slice(0, 40) : prev;
      });
    }

    const onP2PReceived = (ev: Event) => {
      const detail = (ev as CustomEvent<P2PReceivedFile>).detail;
      if (!detail || !detail.blobUrl) return;
      const item = mapP2PToTransfer(detail);
      setP2pTransfers((prev) => [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 40));
    };

    const onP2PTextReceived = (ev: Event) => {
      const detail = (ev as CustomEvent<P2PReceivedText>).detail;
      if (!detail || !detail.textContent) return;
      const item = mapP2PTextToTransfer(detail);
      setP2pTransfers((prev) => [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 40));
    };

    window.addEventListener('clsend:p2p-received', onP2PReceived as EventListener);
    window.addEventListener('clsend:p2p-text-received', onP2PTextReceived as EventListener);
    return () => {
      window.removeEventListener('clsend:p2p-received', onP2PReceived as EventListener);
      window.removeEventListener('clsend:p2p-text-received', onP2PTextReceived as EventListener);
    };
  }, [currentUser?.uid, settings.deviceName]);

  const handleDownload = (transfer: DirectTransfer) => {
    if (transfer.fileName) {
      const safety = inspectFileSecurity({ name: transfer.fileName, type: transfer.fileType });
      if (!safety.isSafe) {
        showToast(safety.error || pick('Tệp nguy hiểm đã bị chặn.', 'Dangerous file blocked.', '危险文件已被拦截。'));
        return;
      }
    }

    const source = transfer.fileUrl || transfer.fileData;
    if (!source || !transfer.fileName) return;

    const isTeraBox = Boolean(
      transfer.isTeraBox || /terabox|1024tera|mirrobox|nephobox|teraboxapp/i.test(source)
    );
    if (isTeraBox) {
      window.open(source, '_blank', 'noopener,noreferrer');
      showToast(pick('Đang mở tệp trong TeraBox...', 'Opening file in TeraBox...', '正在 TeraBox 中打开文件...'));
      return;
    }

    if (!transfer.id.startsWith('p2p_')) {
      void updateDoc(doc(db, 'transfers', transfer.id), { status: 'completed' }).catch(() => {});
    }

    void downloadFileSafely(source, transfer.fileName, undefined, [transfer.id], {
      mimeType: transfer.fileType,
      isUrlLink: Boolean(transfer.isUrlLink || transfer.fileType === 'text/uri-list'),
      fallbackDataUrl: transfer.fileData,
    });
  };

  const handleAccept = async (id: string) => {
    try {
      await updateDoc(doc(db, 'transfers', id), { status: 'completed' });
      showToast(pick('Đã nhận mục này', 'Item accepted', '已接受'));
    } catch {
      showToast(pick('Không thể cập nhật trạng thái', 'Unable to update status', '无法更新状态'));
    }
  };

  const handleBlockSender = (item: DirectTransfer) => {
    if (!item.senderId || item.senderId === 'u_clsend_official') return;
    blockPeer({
      uid: item.senderId,
      name: item.senderName,
      deviceName: item.senderDevice,
      reason: 'spam_or_unwanted',
    });
    showToast(
      pick('Đã chặn "{name}".', 'Blocked "{name}".', '已屏蔽 “{name}”。').replace(
        '{name}',
        item.senderDevice || item.senderName || 'Guest'
      )
    );
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast(pick('Đã sao chép văn bản!', 'Copied text!', '已复制文本！'));
    setTimeout(() => setCopiedId(null), 2500);

    try {
      if (!id.startsWith('p2p_')) {
        updateDoc(doc(db, 'transfers', id), { status: 'completed' }).catch(() => {});
      }
    } catch {}
  };

  const handleDeleteTransfer = async (id: string) => {
    playDeleteSound();
    if (id.startsWith('p2p_')) {
      setP2pTransfers((prev) => prev.filter((item) => item.id !== id));
      showToast(pick('Đã xóa khỏi danh sách', 'Removed item', '已从列表中删除'));
      return;
    }
    try {
      await deleteDoc(doc(db, 'transfers', id));
      showToast(pick('Đã xóa khỏi danh sách', 'Removed item', '已从列表中删除'));
    } catch {
      showToast(pick('Không thể xóa mục', 'Unable to delete item', '无法删除此项'));
    }
  };

  const handleClearAll = async () => {
    playDeleteSound();
    try {
      const promises = transfers.map((item) => deleteDoc(doc(db, 'transfers', item.id)));
      await Promise.all(promises);
      setP2pTransfers([]);
      showToast(pick('Đã xóa toàn bộ lịch sử nhận', 'Cleared all receive history', '已清空接收记录'));
    } catch {
      showToast(pick('Không thể xóa lịch sử', 'Unable to clear history', '无法清空记录'));
    }
  };

  return (
    <div className="w-full max-w-md mx-auto flex-1 flex flex-col px-3 py-3 space-y-3 overscroll-contain no-scrollbar">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 left-3.5 right-3.5 z-50 p-3 rounded-2xl bg-emerald-950/95 border border-emerald-500/50 text-emerald-200 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <FileCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="flex-1 truncate">{toastMessage}</span>
        </div>
      )}

      {/* Clean Mobile Header Card */}
      <div className="clsend-enter p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800/90 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 ring-1 ring-emerald-500/35 overflow-hidden relative"
              style={{ backgroundColor: settings.avatarColor }}
            >
              <span>{activeAvatarInitial}</span>
              {activeAvatarUrl && (
                <img
                  src={activeAvatarUrl}
                  alt={userProfile?.displayName || currentUser?.displayName || 'Avatar'}
                  className="absolute inset-0 w-full h-full object-cover z-10"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white flex items-center gap-2 truncate">
                <span className="truncate">{t('receive.history_title')}</span>
                <span className="font-mono text-xs text-emerald-400 tabular-nums shrink-0">{counts.all}</span>
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {settings.deviceName} · {t('receive.ready')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mergedTransfers.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-950 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border border-slate-800 flex items-center justify-center transition-colors"
                title={t('receive.clear_all')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Clean 3-way Segmented Filter */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950/90 border border-slate-800/80">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`clsend-nav-item min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
              filter === 'all' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            {pick('Tất cả', 'All', '全部')} <span className="font-mono tabular-nums opacity-75">{counts.all}</span>
          </button>
          <button
            type="button"
            onClick={() => setFilter('files')}
            className={`clsend-nav-item min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
              filter === 'files' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            {pick('Tệp', 'Files', '文件')} <span className="font-mono tabular-nums opacity-75">{counts.files}</span>
          </button>
          <button
            type="button"
            onClick={() => setFilter('text')}
            className={`clsend-nav-item min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
              filter === 'text' ? 'bg-teal-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            {pick('Văn bản', 'Text', '文本')} <span className="font-mono tabular-nums opacity-75">{counts.text}</span>
          </button>
        </div>
      </div>

      {/* Transfers List */}
      <div key={filter} className="clsend-enter flex-1 flex flex-col">
      {filteredTransfers.length === 0 ? (
        <div className="flex-1 min-h-[220px] rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-slate-800/80 flex items-center justify-center text-slate-400">
            <Inbox className="w-5 h-5" />
          </div>
          <p className="text-xs font-bold text-slate-200">{t('receive.empty_title')}</p>
          <p className="text-[11px] text-slate-400 max-w-[240px]">{t('receive.empty_sub')}</p>
        </div>
      ) : (
        <div className="space-y-2.5 pb-2">
          {filteredTransfers.map((item, itemIdx) => {
            const hasFile = Boolean(item.fileName || item.fileUrl || item.fileData);
            const isTextOnly = Boolean(item.textContent) && !hasFile;
            const isPending = item.status === 'pending';
            const isUnsafeFile = item.fileName
              ? !inspectFileSecurity({ name: item.fileName, type: item.fileType }).isSafe
              : false;
            const isGuestSender = Boolean(item.senderId?.startsWith('guest_'));
            const senderLabel = item.senderDevice || item.senderName || pick('Thiết bị', 'Device', '设备');
            const timeStr = new Date(item.createdAt).toLocaleTimeString(getLocaleTag(currentLang), {
              hour: '2-digit',
              minute: '2-digit',
            });
            const firstUrl = item.textContent ? extractUrls(item.textContent)[0] : undefined;

            const viewUrl = item.fileUrl
              ? item.fileUrl.replace('/api/files/download/', '/api/files/view/').replace('/api/storage/download/', '/api/storage/view/')
              : '';
            const mediaSrc = resolveApiUrl(viewUrl || item.fileUrl || item.fileData || '');
            const posterUrl = deriveMediaPosterUrl(viewUrl || item.fileUrl);
            const isTeraBox = Boolean(
              item.isTeraBox || /terabox|1024tera|mirrobox|nephobox|teraboxapp/i.test(item.fileUrl || '')
            );
            const isImg = Boolean(
              isImageFile({ name: item.fileName, type: item.fileType, url: item.fileUrl }) ||
                item.fileData?.startsWith('data:image')
            );
            const isVid = !isImg && isVideoFile({ name: item.fileName, type: item.fileType, url: item.fileUrl });
            const isUrlLink = Boolean(
              (item.isUrlLink || item.fileType === 'text/uri-list') && !isTeraBox && !isImg && !isVid
            );
            const isAudio = !isImg && !isVid && !isUrlLink && Boolean(item.fileUrl || item.fileData || item.id) && isAudioFile({ name: item.fileName, type: item.fileType, url: item.fileUrl });
            const isPdfDoc = !isImg && !isVid && !isUrlLink && !isAudio && Boolean(item.fileUrl || item.fileData || item.id) && isPdfPreviewableFile(item.fileName, item.fileType);
            const isPptDoc = !isImg && !isVid && !isUrlLink && !isAudio && !isPdfDoc && Boolean(item.fileUrl || item.fileData || item.id) && isPresentationPreviewableFile(item.fileName, item.fileType);
            const isWordDoc = !isImg && !isVid && !isUrlLink && !isAudio && !isPdfDoc && !isPptDoc && Boolean(item.fileUrl || item.fileData || item.id) && isWordPreviewableFile(item.fileName, item.fileType);
            const isSheetDoc = !isImg && !isVid && !isUrlLink && !isAudio && !isPdfDoc && !isPptDoc && !isWordDoc && Boolean(item.fileUrl || item.fileData || item.id) && isSpreadsheetPreviewableFile(item.fileName, item.fileType);
            const isTextDoc = !isImg && !isVid && !isAudio && !isPdfDoc && !isPptDoc && !isWordDoc && !isSheetDoc && Boolean(item.fileUrl || item.fileData || item.id) && (isUrlLink || isTextPreviewableFile(item.fileName, item.fileType));
            const mobileDocKind: 'audio' | 'pdf' | 'presentation' | 'word' | 'spreadsheet' | 'text' =
              isAudio ? 'audio' : isPdfDoc ? 'pdf' : isPptDoc ? 'presentation' : isWordDoc ? 'word' : isSheetDoc ? 'spreadsheet' : 'text';

            const openReceivedMedia = () => {
              const effectiveMediaSrc = mediaSrc || item.fileData || '';
              if (!effectiveMediaSrc || (!isImg && !isVid)) return;
              openMediaInLargeViewer({
                source: 'cloud',
                activeItem: {
                  id: item.id,
                  name: item.fileName || (isVid ? t('player.video_label') : t('player.image_label')),
                  title: item.fileName || (isVid ? t('player.video_label') : t('player.image_label')),
                  src: effectiveMediaSrc,
                  thumbnail: item.fileData?.startsWith('data:image') ? item.fileData : null,
                  size: item.fileSize,
                  type: isVid ? 'video' : 'image',
                  mimeType: item.fileType,
                  senderName: item.senderName,
                  createdAt: item.createdAt,
                },
              });
            };

            return (
              <div
                key={item.id}
                style={{ '--stagger-index': itemIdx } as React.CSSProperties}
                className={`clsend-enter-stagger clsend-card-interactive scroll-card-item p-3.5 rounded-2xl border space-y-2.5 ${
                  isUnsafeFile
                    ? 'bg-rose-950/25 border-rose-500/40'
                    : isPending
                    ? 'bg-amber-500/5 border-amber-500/40'
                    : 'bg-slate-900/85 border-slate-800/90'
                }`}
              >
                {isTextOnly ? (
                  <>
                    {/* Simplified Mobile Text Card */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 text-xs text-slate-400">
                        <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-400 flex items-center justify-center shrink-0">
                          {firstUrl ? <LinkIcon className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                        </span>
                        <span className="font-semibold text-white truncate">{senderLabel}</span>
                        {item.transferMode === 'p2p_webrtc' ? (
                          <span className="text-emerald-400 inline-flex items-center gap-0.5 font-semibold shrink-0">
                            <Zap className="w-3 h-3" /> {item.connectionType === 'lan' ? 'LAN' : 'P2P'}
                          </span>
                        ) : item.transferMode === 'cloud_relay' ? (
                          <span className="text-sky-400 inline-flex items-center gap-0.5 font-medium shrink-0">
                            <Cloud className="w-3 h-3" /> Cloud
                          </span>
                        ) : null}
                        {isGuestSender && <span className="text-amber-400 shrink-0">· {pick('Khách', 'Guest')}</span>}
                        <span className="tabular-nums shrink-0">· {timeStr}</span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {item.senderId && item.senderId !== 'u_clsend_official' && (
                          <button
                            type="button"
                            onClick={() => handleBlockSender(item)}
                            className="p-2 text-slate-500 hover:text-rose-400 rounded-lg"
                            title={pick('Chặn người gửi', 'Block sender', '屏蔽发送者')}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteTransfer(item.id)}
                          className="p-2 text-slate-500 hover:text-rose-400 rounded-lg"
                          title={pick('Xóa', 'Delete', '删除')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-sm text-slate-100 break-words whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto select-text">
                      {renderClickableText(item.textContent || '')}
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      {firstUrl && (
                        <a
                          href={firstUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3 rounded-xl bg-slate-800 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{pick('Mở link', 'Open', '打开')}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyText(item.textContent || '', item.id)}
                        className={`min-h-[38px] px-3.5 rounded-xl font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all ${
                          copiedId === item.id
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-white'
                        }`}
                      >
                        {copiedId === item.id ? (
                          <>
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>{t('receive.copied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{pick('Sao chép', 'Copy', '复制')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Simplified Mobile File Card */}
                    <div className="flex items-center gap-3">
                      {isImg && (item.fileData?.startsWith('data:image') || mediaSrc || posterUrl) ? (
                        <img
                          src={item.fileData?.startsWith('data:image') ? item.fileData : mediaSrc || posterUrl}
                          alt={item.fileName}
                          onClick={openReceivedMedia}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0 cursor-pointer"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (posterUrl && img.dataset.posterTried !== '1' && img.currentSrc !== posterUrl) {
                              img.dataset.posterTried = '1';
                              img.src = posterUrl;
                              return;
                            }
                            if (img.dataset.fbTried) return;
                            img.dataset.fbTried = '1';
                            void resolveMediaFallbackUrl(img.currentSrc || img.src, item.id).then((fb) => {
                              if (fb?.url) img.src = fb.url;
                            });
                          }}
                        />
                      ) : isVid ? (
                        <button
                          type="button"
                          onClick={openReceivedMedia}
                          className="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-950 border border-emerald-500/35 shrink-0 cursor-pointer flex items-center justify-center"
                          title={pick('Phát video', 'Play video', '播放视频')}
                        >
                          {item.fileData?.startsWith('data:image') || posterUrl ? (
                            <img
                              src={item.fileData?.startsWith('data:image') ? item.fileData : posterUrl}
                              alt={item.fileName || 'Video'}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : mediaSrc ? (
                            <video
                              src={mediaSrc.includes('#') ? mediaSrc : `${mediaSrc}#t=0.1`}
                              muted
                              playsInline
                              preload="metadata"
                              onLoadedMetadata={(e) => {
                                const el = e.currentTarget;
                                try {
                                  const dur = Number.isFinite(el.duration) ? el.duration : 0;
                                  el.currentTime = dur > 0.25 ? 0.1 : 0;
                                } catch {}
                              }}
                              className="w-full h-full object-cover pointer-events-none"
                            />
                          ) : null}
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <Play className="w-4 h-4 text-emerald-400 fill-current" />
                          </span>
                        </button>
                      ) : (
                        <div
                          onClick={() => {
                            if ((isAudio || isPdfDoc || isPptDoc || isWordDoc || isSheetDoc || isTextDoc) && !isUnsafeFile) {
                              setPreviewTextFile({
                                kind: mobileDocKind,
                                url: mediaSrc,
                                fileId: item.id,
                                name: item.fileName || 'document',
                                size: item.fileSize,
                                mimeType: item.fileType,
                              });
                            }
                          }}
                          className={`w-12 h-12 rounded-xl bg-slate-800/90 border border-slate-700/80 flex items-center justify-center shrink-0 ${
                            isAudio || isPdfDoc || isPptDoc || isWordDoc || isSheetDoc || isTextDoc ? 'cursor-pointer' : ''
                          }`}
                        >
                          <FileDocIcon fileName={item.fileName} mimeType={item.fileType} size="sm" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs sm:text-sm font-semibold text-white truncate" title={item.fileName}>
                          {item.fileName || pick('Tệp nhận được', 'Received file', '收到的文件')}
                        </h4>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5 tabular-nums flex items-center gap-1">
                          <span>
                            {item.fileSize ? `${formatFileSize(item.fileSize)} · ` : ''}
                            {senderLabel} · {timeStr}
                          </span>
                          {item.transferMode === 'p2p_webrtc' ? (
                            <span className="text-emerald-400 font-semibold inline-flex items-center gap-0.5 shrink-0">
                              · <Zap className="w-3 h-3" /> {item.connectionType === 'lan' ? 'LAN' : 'P2P'}
                            </span>
                          ) : item.transferMode === 'cloud_relay' ? (
                            <span className="text-sky-400 font-medium inline-flex items-center gap-0.5 shrink-0">
                              · <Cloud className="w-3 h-3" /> Cloud
                            </span>
                          ) : null}
                        </p>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {item.senderId && item.senderId !== 'u_clsend_official' && (
                          <button
                            type="button"
                            onClick={() => handleBlockSender(item)}
                            className="p-2 text-slate-500 hover:text-rose-400 rounded-lg"
                            title={pick('Chặn người gửi', 'Block sender', '屏蔽发送者')}
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteTransfer(item.id)}
                          className="p-2 text-slate-500 hover:text-rose-400 rounded-lg"
                          title={pick('Xóa', 'Delete', '删除')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isUnsafeFile ? (
                        <span className="flex-1 py-2 px-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 font-semibold text-xs flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <span>{pick('Đã chặn tệp nguy hiểm', 'Dangerous file blocked', '危险文件已拦截')}</span>
                        </span>
                      ) : isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleAccept(item.id)}
                            className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                          >
                            <Check className="w-4 h-4" />
                            <span>{t('receive.accept')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTransfer(item.id)}
                            className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 text-slate-300 font-semibold text-xs flex items-center justify-center gap-1 active:scale-95 transition-all"
                          >
                            <X className="w-4 h-4" />
                            <span>{t('receive.reject')}</span>
                          </button>
                        </>
                      ) : (
                        <>
                          {(isVid || isImg || isAudio || isPdfDoc || isPptDoc || isWordDoc || isSheetDoc || isTextDoc) && (mediaSrc || item.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isVid || isImg) openReceivedMedia();
                                else {
                                  setPreviewTextFile({
                                    kind: mobileDocKind,
                                    url: mediaSrc,
                                    fileId: item.id,
                                    name: item.fileName || 'document',
                                    size: item.fileSize,
                                    mimeType: item.fileType,
                                  });
                                }
                              }}
                              className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{pick('Xem', 'View', '查看')}</span>
                            </button>
                          )}

                          {isUrlLink && item.fileUrl ? (
                            <>
                              <a
                                href={item.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>{pick('Mở link', 'Open link', '打开链接')}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyText(item.fileUrl || '', item.id)}
                                className={`min-h-[40px] px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all ${
                                  copiedId === item.id
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                }`}
                              >
                                {copiedId === item.id ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedId === item.id ? t('receive.copied') : pick('Chép', 'Copy', '复制')}</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDownload(item)}
                              className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{t('receive.download')}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      </div>

      {/* Fullscreen Image Preview */}
      {imgPreviewAnim.shouldRender && displayPreviewImg && (
        <div
          onClick={() => setPreviewImage(null)}
          className={`fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4 ${
            imgPreviewAnim.isClosing ? 'clsend-backdrop-exit pointer-events-none' : 'clsend-backdrop-enter'
          }`}
        >
          <img
            src={displayPreviewImg}
            alt="Preview"
            className={`max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl ${
              imgPreviewAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'
            }`}
          />
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 px-3 py-2 rounded-full bg-slate-800/80 text-white text-xs font-bold"
          >
            {pick('Đóng', 'Close', '关闭')} ✕
          </button>
        </div>
      )}

      {/* Fullscreen Document & Presentation Preview */}
      {docPreviewAnim.shouldRender && displayPreviewDoc && (
        <div
          onClick={() => setPreviewTextFile(null)}
          className={`fixed inset-0 z-50 bg-slate-950/96 flex flex-col p-1.5 sm:p-3 ${
            docPreviewAnim.isClosing ? 'clsend-backdrop-exit pointer-events-none' : 'clsend-backdrop-enter'
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${
              displayPreviewDoc.kind === 'audio' ? 'max-w-lg max-h-[88dvh]' : 'max-w-[98vw] xl:max-w-[1440px] h-[94dvh] max-h-[94dvh]'
            } mx-auto my-auto bg-slate-900 border border-slate-700/80 rounded-2xl p-2.5 sm:p-4 flex flex-col gap-2.5 shadow-2xl overflow-hidden ${
              docPreviewAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileDocIcon fileName={displayPreviewDoc.name} mimeType={displayPreviewDoc.mimeType} size="sm" />
                <span className="text-xs sm:text-sm font-bold text-white truncate">{displayPreviewDoc.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTextFile(null)}
                className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white shrink-0"
                title={pick('Đóng', 'Close', '关闭')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className={`flex-1 min-h-0 flex ${displayPreviewDoc.kind === 'audio' ? 'items-center justify-center overflow-auto' : 'flex-col overflow-hidden'}`}>
            {displayPreviewDoc.kind === 'audio' ? (
              <AudioPreviewPlayer
                src={displayPreviewDoc.url}
                fileId={displayPreviewDoc.fileId}
                fileName={displayPreviewDoc.name}
              />
            ) : displayPreviewDoc.kind === 'pdf' ? (
              <PdfFilePreview
                src={displayPreviewDoc.url}
                fileId={displayPreviewDoc.fileId}
                fileName={displayPreviewDoc.name}
                fileSize={displayPreviewDoc.size}
                mimeType={displayPreviewDoc.mimeType}
                onDownload={() => downloadFileSafely(displayPreviewDoc.url, displayPreviewDoc.name, undefined, displayPreviewDoc.fileId ? [displayPreviewDoc.fileId] : undefined)}
              />
            ) : displayPreviewDoc.kind === 'presentation' ? (
              <PresentationFilePreview
                src={displayPreviewDoc.url}
                fileId={displayPreviewDoc.fileId}
                fileName={displayPreviewDoc.name}
                fileSize={displayPreviewDoc.size}
                mimeType={displayPreviewDoc.mimeType}
                onDownload={() =>
                  downloadFileSafely(
                    displayPreviewDoc.url,
                    displayPreviewDoc.name,
                    undefined,
                    displayPreviewDoc.fileId ? [displayPreviewDoc.fileId] : undefined,
                    { mimeType: displayPreviewDoc.mimeType }
                  )
                }
              />
            ) : displayPreviewDoc.kind === 'word' ? (
              <WordFilePreview
                src={displayPreviewDoc.url}
                fileId={displayPreviewDoc.fileId}
                fileName={displayPreviewDoc.name}
                fileSize={displayPreviewDoc.size}
                mimeType={displayPreviewDoc.mimeType}
                onDownload={() =>
                  downloadFileSafely(
                    displayPreviewDoc.url,
                    displayPreviewDoc.name,
                    undefined,
                    displayPreviewDoc.fileId ? [displayPreviewDoc.fileId] : undefined,
                    { mimeType: displayPreviewDoc.mimeType }
                  )
                }
              />
            ) : displayPreviewDoc.kind === 'spreadsheet' ? (
              <SpreadsheetFilePreview
                src={displayPreviewDoc.url}
                fileId={displayPreviewDoc.fileId}
                fileName={displayPreviewDoc.name}
                fileSize={displayPreviewDoc.size}
                mimeType={displayPreviewDoc.mimeType}
                onDownload={() =>
                  downloadFileSafely(
                    displayPreviewDoc.url,
                    displayPreviewDoc.name,
                    undefined,
                    displayPreviewDoc.fileId ? [displayPreviewDoc.fileId] : undefined,
                    { mimeType: displayPreviewDoc.mimeType }
                  )
                }
              />
            ) : (
              <TextFilePreview
                src={displayPreviewDoc.url}
                fileId={displayPreviewDoc.fileId}
                fileName={displayPreviewDoc.name}
                fileSize={displayPreviewDoc.size}
                mimeType={displayPreviewDoc.mimeType}
                onDownload={() =>
                  downloadFileSafely(
                    displayPreviewDoc.url,
                    displayPreviewDoc.name,
                    undefined,
                    displayPreviewDoc.fileId ? [displayPreviewDoc.fileId] : undefined,
                    { mimeType: displayPreviewDoc.mimeType }
                  )
                }
              />
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
