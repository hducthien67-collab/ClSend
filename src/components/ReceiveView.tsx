import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { db } from '../supabase/config';
import { isFirestoreQuotaCooldownActive, markFirestoreWriteError } from '../utils/firestoreQuota';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch
} from '../supabase/firestoreCompat';
import { DirectTransfer, DeviceType } from './types';
import { P2PReceivedFile, P2PReceivedText, clsendWebRtcClient } from '../utils/webrtcP2P';
import { getPageSegments, getPrimaryPage, pushPageRoute } from '../utils/urlRoute';
import { 
  Download, 
  FileText, 
  Files,
  Check, 
  X, 
  Copy, 
  Clock, 
  Laptop, 
  Smartphone, 
  Monitor, 
  Tablet, 
  Radio, 
  Eye, 
  Trash2,
  CheckCircle2,
  Share2,
  Sparkles,
  Tv,
  Sliders,
  ExternalLink,
  Link as LinkIcon,
  Loader2,
  Cloud,
  Database,
  Save,
  HardDrive,
  Filter,
  Search,
  FileCheck,
  CheckCheck,
  Layers,
  Inbox,
  ArrowDownCircle,
  HelpCircle,
  AlertCircle,
  Film,
  Play,
  Ban,
  ShieldCheck,
  ShieldAlert,
  Zap
} from 'lucide-react';
import { formatFileSize } from '../utils/device';
import { playReceiveSound, playDeleteSound } from '../utils/sound';
import { isImageFile, isVideoFile, isAudioFile } from '../utils/fileUpload';
import { FileDocIcon, getDocumentTypeInfo } from './FileDocIcon';
import { extractUrls, hasUrls, renderClickableText } from '../utils/textFormat';
import { downloadFileSafely, openSafeExternalTab, resolveMediaFallbackUrl } from '../utils/fileDownload';
import { resolveApiUrl } from '../utils/apiOrigin';
import { showGlobalToast } from '../utils/toast';
import { VideoPreviewPlayer } from './VideoPreviewPlayer';
import { AudioPreviewPlayer } from './AudioPreviewPlayer';
import { TextFilePreview, isTextPreviewableFile } from './TextFilePreview';
import { PresentationFilePreview, isPresentationPreviewableFile } from './PresentationFilePreview';
import { WordFilePreview, isWordPreviewableFile } from './WordFilePreview';
import { SpreadsheetFilePreview, isSpreadsheetPreviewableFile } from './SpreadsheetFilePreview';
import { PdfFilePreview, isPdfPreviewableFile } from './PdfFilePreview';
import { deriveMediaPosterUrl } from './CloudMediaThumb';
import { useAnimatedUnmount } from './AnimatedPresence';
import { inspectFileSecurity } from '../utils/fileSecurity';
import { usePeerSafety } from '../utils/peerSafety';
import { ViewportModalPortal } from './ViewportModalPortal';

type ReceiveCategoryTab = 'all' | 'files' | 'text' | 'saved_cloud' | 'pending';

function getFileCategory(mimeType: string, fileName: string): 'image' | 'video' | 'audio' | 'document' | 'other' {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'heic', 'heif'].includes(ext)) return 'image';
  if (mimeType.startsWith('video/') || ['mp4', 'mkv', 'avi', 'mov', 'webm', 'm4v', '3gp'].includes(ext)) return 'video';
  if (mimeType.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(ext)) return 'audio';
  if (mimeType.includes('pdf') || mimeType.includes('word') || mimeType.includes('excel') || mimeType.includes('document') || ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'].includes(ext)) return 'document';
  return 'other';
}

const ReceiveViewComponent: React.FC = () => {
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
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);
  const { blockedSet, guardMode, blockPeer } = usePeerSafety();
  const [transfers, setTransfers] = useState<DirectTransfer[]>([]);
  const [p2pTransfers, setP2pTransfers] = useState<DirectTransfer[]>([]);
  const allTransfers = useMemo(() => {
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
    const merged = [...p2pTransfers, ...filteredCloud].filter((item) => {
      if (item.senderId && blockedSet.has(item.senderId)) return false;
      if (guardMode === 'verified_only' && item.senderId?.startsWith('guest_')) return false;
      return true;
    });
    merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return merged;
  }, [p2pTransfers, transfers, blockedSet, guardMode]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<{
    type: 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'presentation' | 'word' | 'spreadsheet';
    url: string;
    name?: string;
    fileId?: string;
    size?: number;
    mimeType?: string;
  } | null>(null);
  const previewAnim = useAnimatedUnmount(Boolean(previewMedia), 180);
  const activePreviewRef = useRef<typeof previewMedia>(null);
  const autoAcceptedIdsRef = useRef<Set<string>>(new Set());
  if (previewMedia) activePreviewRef.current = previewMedia;
  const displayPreviewMedia = previewMedia || activePreviewRef.current;
  const setPreviewImage = (url: string | null) => setPreviewMedia(url ? { type: 'image', url } : null);
  const previewImage = previewMedia?.type === 'image' ? previewMedia.url : null;
  const [downloadingIds, setDownloadingIds] = useState<Record<string, 'downloading' | 'done'>>({});
  const [savedCloudIds, setSavedCloudIds] = useState<Record<string, 'saving' | 'saved'>>({});
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [isSavingAllToCloud, setIsSavingAllToCloud] = useState(false);
  
  // Tab Management in ReceiveView
  const [activeTab, setActiveTab] = useState<ReceiveCategoryTab>(() => {
    const segs = getPageSegments();
    if (segs[0] === 'receive') {
      const sub = segs[1];
      if (sub === 'files' || sub === 'text' || sub === 'saved_cloud' || sub === 'pending') {
        return sub;
      }
    }
    return 'all';
  });
  const handleSelectReceiveTab = (tab: ReceiveCategoryTab) => {
    setActiveTab(tab);
    if (getPrimaryPage() === 'receive') {
      pushPageRoute(tab === 'all' ? ['receive'] : ['receive', tab]);
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  
  // Auto-save toggle state (persisted locally)
  const [autoSaveToCloud, setAutoSaveToCloud] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('cloudsend_auto_save_cloud') === 'true';
  });

  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);

  const toggleAutoSaveToCloud = (enabled: boolean) => {
    setAutoSaveToCloud(enabled);
    localStorage.setItem('cloudsend_auto_save_cloud', enabled ? 'true' : 'false');
    showToast(
      enabled 
        ? pick('⚡ Đã BẬT tính năng Tự động lưu mọi tệp nhận vào Kho Cloud!', '⚡ Auto-save all received files to Cloud Drive ENABLED!', '⚡ 已开启接收文件自动保存到云盘！')
        : pick('Đã tắt tính năng tự động lưu vào Kho Cloud.', 'Auto-save to Cloud Drive disabled.', '已关闭自动保存到云盘。'),
      'info'
    );
  };

  // Helper for Toast alerts - routed to topmost persistent global toast
  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    showGlobalToast(text, type);
  };

  // Lock background scroll when previewImage modal is open
  useEffect(() => {
    if (previewImage) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [previewImage]);

  // Listen to transfers directed to this user
  useEffect(() => {
    if (!currentUser) return;

    const transfersRef = collection(db, 'transfers');
    const q = query(
      transfersRef, 
      where('receiverId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items: DirectTransfer[] = [];
      let hasNewPending = false;

      snapshot.forEach((docSnap) => {
        const data = { id: docSnap.id, ...docSnap.data() } as DirectTransfer;
        items.push(data);
        const isSenderBlocked = Boolean(data.senderId && blockedSet.has(data.senderId));
        const isGuestFiltered = guardMode === 'verified_only' && Boolean(data.senderId?.startsWith('guest_'));
        const isUnsafeAttachment = data.fileName
          ? !inspectFileSecurity({ name: data.fileName, type: data.fileType }).isSafe
          : false;

        if (data.status === 'pending' && !isSenderBlocked && !isGuestFiltered) {
          hasNewPending = true;
          // Only auto-accept if safe file and sender is not filtered/blocked (deduped per transfer ID)
          if (
            settings.autoAccept &&
            !isUnsafeAttachment &&
            !autoAcceptedIdsRef.current.has(docSnap.id) &&
            !isFirestoreQuotaCooldownActive()
          ) {
            autoAcceptedIdsRef.current.add(docSnap.id);
            updateDoc(doc(db, 'transfers', docSnap.id), { status: 'completed' }).catch((err) => {
              if (!markFirestoreWriteError(err)) {
                console.error(err);
              }
            });
          }
        }
      });

      // Sort descending by createdAt
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      if (hasNewPending && settings.soundEnabled) {
        playReceiveSound();
      }

      setTransfers(items);
    }, (err) => {
      console.warn('Transfers listener notice:', err);
    });

    return () => unsubscribe();
  }, [currentUser, settings.autoAccept, settings.soundEnabled, blockedSet, guardMode]);

  // Listen to live WebRTC P2P received files & instant text so user gets them without touching the server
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

  // Handle Accept
  const handleAccept = async (id: string) => {
    try {
      await updateDoc(doc(db, 'transfers', id), { status: 'completed' });
      if (settings.soundEnabled) {
        playReceiveSound();
      }
      showToast(pick('Đã chấp nhận tệp gửi đến!', 'Accepted incoming file!', '已接收传入文件！'), 'success');
    } catch (err) {
      console.error('Accept transfer error:', err);
    }
  };

  // Handle Decline: Xóa ngay lập tức khỏi hệ thống khi người nhận từ chối
  const handleDecline = async (id: string) => {
    playDeleteSound();
    setTransfers(prev => prev.filter(t => t.id !== id));
    showToast(pick('Đã từ chối và xóa tệp gửi đến.', 'Declined and removed incoming file.', '已拒绝并移除传入文件。'), 'info');
    try {
      await deleteDoc(doc(db, 'transfers', id));
    } catch (err) {
      console.error('Decline transfer error:', err);
    }
  };

  // Handle Delete Single
  const handleDelete = async (id: string) => {
    playDeleteSound();
    setP2pTransfers(prev => prev.filter(t => t.id !== id));
    setTransfers(prev => prev.filter(t => t.id !== id));
    showToast(pick('Đã xóa mục khỏi lịch sử nhận.', 'Removed item from received history.', '已从接收记录中移除。'), 'info');
    if (id.startsWith('p2p_')) return;
    try {
      await deleteDoc(doc(db, 'transfers', id));
    } catch (err) {
      console.error('Delete transfer error:', err);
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
      pick(
        'Đã chặn "{name}". Mọi tệp từ thiết bị này sẽ bị ẩn và chặn.',
        'Blocked "{name}". Future files from this sender are blocked.',
        '已屏蔽 “{name}”。来自此设备的后续传输将被拦截。'
      ).replace('{name}', item.senderDevice || item.senderName || 'Guest'),
      'info'
    );
  };

  // Handle Clear All
  const handleClearAllTransfers = async () => {
    if (!currentUser || allTransfers.length === 0) return;
    playDeleteSound();
    setIsClearingAll(true);
    const cloudToDelete = [...transfers];
    setP2pTransfers([]);
    setTransfers([]);
    try {
      if (cloudToDelete.length > 0) {
        const batch = writeBatch(db);
        cloudToDelete.forEach((item) => {
          const docRef = doc(db, 'transfers', item.id);
          batch.delete(docRef);
        });
        await batch.commit();
      }
      setShowClearConfirm(false);
      showToast(pick('Đã xóa sạch toàn bộ lịch sử nhận tệp!', 'Cleared all received history!', '已清空全部接收记录！'), 'success');
    } catch (err: any) {
      showToast(pick('Không thể xóa: {err}', 'Unable to delete: {err}', '无法删除：{err}').replace('{err}', err?.message || pick('Thử lại sau', 'Try again later', '请稍后重试')), 'error');
    } finally {
      setIsClearingAll(false);
    }
  };

  // Handle Copy Text
  const handleCopyText = (id: string, text?: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast(pick('Đã sao chép nội dung vào bộ nhớ tạm!', 'Copied content to clipboard!', '已复制内容到剪贴板！'), 'success');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Handle Download File Safely
  const handleDownloadFile = async (item: DirectTransfer) => {
    if (item.fileName) {
      const safety = inspectFileSecurity({ name: item.fileName, type: item.fileType });
      if (!safety.isSafe) {
        showToast(
          safety.error || pick('Tệp chứa định dạng nguy hiểm và đã bị chặn tải xuống.', 'Dangerous file format blocked from download.', '危险文件格式已被禁止下载。'),
          'error'
        );
        return;
      }
    }

    let fileSource = item.fileUrl || item.fileData;
    let name = item.fileName || 'cloudsend-file';

    if (!fileSource && item.textContent) {
      const textBlob = new Blob([item.textContent], { type: 'text/plain;charset=utf-8' });
      fileSource = URL.createObjectURL(textBlob);
      name = `${pick('Van_ban_', 'Text_', '文本_')}${Date.now()}.txt`;
    }

    if (!fileSource) {
      showToast(pick('Không tìm thấy nguồn tệp tin để tải về.', 'Cannot find file source to download.', '未找到可下载的文件来源。'), 'error');
      return;
    }

    const isTeraBox = item.isTeraBox || /terabox|1024tera|mirrobox|nephobox|teraboxapp/i.test(fileSource || '');
    if (isTeraBox) {
      openSafeExternalTab(fileSource);
      showToast(pick('Đang mở tệp trong TeraBox...', 'Opening file in TeraBox...', '正在 TeraBox 中打开文件...'), 'success');
      return;
    }

    setDownloadingIds(prev => ({ ...prev, [item.id]: 'downloading' }));
    const success = await downloadFileSafely(fileSource, name, undefined, [item.id]);
    if (success) {
      setDownloadingIds(prev => ({ ...prev, [item.id]: 'done' }));
      showToast(pick('Đã tải xuống "{name}" thành công!', 'Downloaded "{name}" successfully!', '已成功下载 “{name}”！').replace('{name}', name), 'success');
      setTimeout(() => {
        setDownloadingIds(prev => {
          const next = { ...prev };
          delete next[item.id];
          return next;
        });
      }, 2500);
    } else {
      setDownloadingIds(prev => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  // Save single item to Cloud Drive
  const handleSaveToCloudDrive = async (item: DirectTransfer) => {
    if (!currentUser) {
      showToast(pick('Vui lòng đăng nhập để lưu tệp vào Kho Cloud.', 'Please log in to save files to Cloud Drive.', '请登录以将文件保存到云盘。'), 'error');
      return;
    }
    if (item.fileName) {
      const safety = inspectFileSecurity({ name: item.fileName, type: item.fileType });
      if (!safety.isSafe) {
        showToast(
          safety.error || pick('Không thể lưu tệp thực thi nguy hiểm vào Kho Cloud.', 'Cannot save dangerous file to Cloud Drive.', '无法将危险文件保存到云盘。'),
          'error'
        );
        return;
      }
    }

    setSavedCloudIds(prev => ({ ...prev, [item.id]: 'saving' }));

    try {
      const docId = `cf_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      const fileName = item.fileName || (item.textContent ? `${pick('Van_ban_', 'Text_', '文本_')}${Date.now()}.txt` : 'received_file.bin');
      const fileType = item.fileType || (item.textContent ? 'text/plain' : 'application/octet-stream');
      const category = getFileCategory(fileType, fileName);

      let fileUrl = item.fileUrl || item.fileData || '';
      let fileViewUrl = item.fileUrl
        ? item.fileUrl.replace('/api/files/download/', '/api/files/view/').replace('/api/storage/download/', '/api/storage/view/')
        : fileUrl;

      // For text snippets, create safe text data URL
      if (!item.fileUrl && !item.fileData && item.textContent) {
        fileUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(item.textContent)}`;
        fileViewUrl = fileUrl;
      }

      // Safety guard: ensure no gigantic strings are stored in Firestore properties
      const safeUrl = (fileUrl && fileUrl.length < 700000) ? fileUrl : '';
      const safeViewUrl = (fileViewUrl && fileViewUrl.length < 700000) ? fileViewUrl : safeUrl;
      const safeThumbnail = (item.fileData && item.fileData.length < 500000) ? item.fileData : null;

      await setDoc(doc(db, 'cloud_files', docId), {
        id: docId,
        userId: currentUser.uid,
        userEmail: currentUser.email || '',
        userName: currentUser.displayName || settings.deviceName || pick('Người dùng', 'User', '用户'),
        name: fileName,
        size: item.fileSize || (item.textContent ? item.textContent.length : 0),
        type: fileType,
        url: safeUrl,
        viewUrl: safeViewUrl,
        thumbnail: safeThumbnail,
        category: category,
        isFavorite: false,
        createdAt: new Date().toISOString()
      });

      setSavedCloudIds(prev => ({ ...prev, [item.id]: 'saved' }));
      showToast(pick('✨ Đã lưu "{name}" vào Kho Cloud thành công!', '✨ Saved "{name}" to Cloud Drive successfully!', '✨ 已成功将 “{name}” 保存到云盘！').replace('{name}', fileName), 'success');
    } catch (err: any) {
      console.error('Save to cloud error:', err);
      setSavedCloudIds(prev => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      showToast(pick('Lỗi khi lưu vào Cloud: {err}', 'Error saving to Cloud: {err}', '保存到云盘出错：{err}').replace('{err}', err.message || pick('Thử lại sau', 'Try again later', '请稍后重试')), 'error');
    }
  };

  // Save all items to Cloud Drive
  const handleSaveAllToCloudDrive = async () => {
    if (!currentUser) {
      showToast(pick('Vui lòng đăng nhập để lưu vào Kho Cloud.', 'Please log in to save files to Cloud Drive.', '请登录以将文件保存到云盘。'), 'error');
      return;
    }
    if (transfers.length === 0) return;

    setIsSavingAllToCloud(true);
    let successCount = 0;

    try {
      for (const item of transfers) {
        if (savedCloudIds[item.id] === 'saved') continue;
        const docId = `cf_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
        const fileName = item.fileName || (item.textContent ? `${pick('Van_ban_', 'Text_', '文本_')}${Date.now()}.txt` : 'received_file.bin');
        const fileType = item.fileType || (item.textContent ? 'text/plain' : 'application/octet-stream');
        const category = getFileCategory(fileType, fileName);

        let fileUrl = item.fileUrl || item.fileData || '';
        let fileViewUrl = item.fileUrl
          ? item.fileUrl.replace('/api/files/download/', '/api/files/view/').replace('/api/storage/download/', '/api/storage/view/')
          : fileUrl;

        if (!item.fileUrl && !item.fileData && item.textContent) {
          fileUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(item.textContent)}`;
          fileViewUrl = fileUrl;
        }

        const safeUrl = (fileUrl && fileUrl.length < 700000) ? fileUrl : '';
        const safeViewUrl = (fileViewUrl && fileViewUrl.length < 700000) ? fileViewUrl : safeUrl;
        const safeThumbnail = (item.fileData && item.fileData.length < 500000) ? item.fileData : null;

        await setDoc(doc(db, 'cloud_files', docId), {
          id: docId,
          userId: currentUser.uid,
          userEmail: currentUser.email || '',
          userName: currentUser.displayName || settings.deviceName || pick('Người dùng', 'User', '用户'),
          name: fileName,
          size: item.fileSize || (item.textContent ? item.textContent.length : 0),
          type: fileType,
          url: safeUrl,
          viewUrl: safeViewUrl,
          thumbnail: safeThumbnail,
          category: category,
          isFavorite: false,
          createdAt: new Date().toISOString()
        });

        setSavedCloudIds(prev => ({ ...prev, [item.id]: 'saved' }));
        successCount++;
      }

      showToast(pick('✨ Đã lưu tất cả {count} tệp/văn bản vào Kho Cloud thành công!', '✨ Saved all {count} files/notes to Cloud Drive successfully!', '✨ 已成功将全部 {count} 个文件/文本保存到云盘！').replace('{count}', String(successCount)), 'success');
    } catch (err: any) {
      showToast(pick('Lỗi khi lưu vào Kho Cloud: {err}', 'Error saving to Cloud: {err}', '保存到云盘出错：{err}').replace('{err}', err.message || pick('Thử lại sau', 'Try again later', '请稍后重试')), 'error');
    } finally {
      setIsSavingAllToCloud(false);
    }
  };

  // Export history to JSON backup file
  const handleExportHistory = () => {
    if (transfers.length === 0) {
      showToast(pick('Chưa có lịch sử nhận dữ liệu để xuất.', 'No transfer history to export.', '暂无可导出的接收记录。'), 'info');
      return;
    }

    const historyData = transfers.map((t, idx) => ({
      stt: idx + 1,
      id: t.id,
      fileName: t.fileName || pick('Đoạn văn bản', 'Text snippet', '文本片段'),
      fileSize: t.fileSize ? formatFileSize(t.fileSize) : 'N/A',
      fileType: t.fileType || 'text',
      senderName: t.senderName || pick('Người gửi ẩn danh', 'Anonymous Sender', '匿名发送者'),
      senderDevice: t.senderDevice || pick('Thiết bị', 'Device', '设备'),
      createdAt: t.createdAt,
      status: t.status,
      textContent: t.textContent || '',
      fileUrl: t.fileUrl || ''
    }));

    const blob = new Blob([JSON.stringify(historyData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cloudsend_history_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(pick('Đã sao lưu tệp lịch sử nhận (.json) thành công!', 'Backed up transfer history (.json) successfully!', '已成功备份接收记录（.json）！'), 'success');
  };

  // Filtered transfers by Tab and Search
  const filteredTransfers = useMemo(() => {
    return allTransfers.filter((item) => {
      // 1. Tab filter
      if (activeTab === 'files') {
        if (!item.fileName && !item.fileUrl && !item.fileData) return false;
      } else if (activeTab === 'text') {
        if (!item.textContent) return false;
      } else if (activeTab === 'saved_cloud') {
        if (savedCloudIds[item.id] !== 'saved') return false;
      } else if (activeTab === 'pending') {
        if (item.status !== 'pending') return false;
      }

      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = item.fileName?.toLowerCase().includes(q);
        const matchText = item.textContent?.toLowerCase().includes(q);
        const matchSender = item.senderName?.toLowerCase().includes(q) || item.senderDevice?.toLowerCase().includes(q);
        if (!matchName && !matchText && !matchSender) return false;
      }

      return true;
    });
  }, [allTransfers, activeTab, searchQuery, savedCloudIds]);

  // Tab badge counts
  const tabCounts = useMemo(() => {
    return {
      all: allTransfers.length,
      files: allTransfers.filter(t => !!(t.fileName || t.fileUrl || t.fileData)).length,
      text: allTransfers.filter(t => !!t.textContent).length,
      saved_cloud: Object.values(savedCloudIds).filter(v => v === 'saved').length,
      pending: allTransfers.filter(t => t.status === 'pending').length,
    };
  }, [allTransfers, savedCloudIds]);

  // Total transferred size calculation
  const totalReceivedBytes = useMemo(() => {
    return allTransfers.reduce((acc, t) => acc + (t.fileSize || 0), 0);
  }, [allTransfers]);

  const isTv = settings.deviceType === 'tv' || settings.tvModeEnabled;

  return (
    <div className="w-full max-w-6xl 2xl:max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-6 sm:space-y-8 animate-in fade-in duration-150">
      
      {/* Smart TV Leanback Banner */}
      {isTv && (
        <div className="bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-teal-500/15 border-2 border-amber-500/40 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/10">
                <Tv className="w-7 h-7 sm:w-8 sm:h-8 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold text-white tracking-wide">
                    {pick('Chế độ Smart TV (Truyền hình thông minh)', 'Smart TV Mode', '智能电视模式')}
                  </h3>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {pick('Đã tối ưu DPI', 'DPI Optimized', 'DPI 已优化')}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  {pick(
                    'Đã tự động tăng kích thước hiển thị chống mỏi mắt. Mở CloudSend trên Điện thoại/Máy tính và chọn "{device}" để gửi ảnh, video hoặc tệp lên TV này.',
                    'Optimized display sizing for TV screens. Open CloudSend on Phone/PC and select "{device}" to stream photos, videos or files to this TV.',
                    '已为电视屏幕优化显示尺寸。在手机/电脑上打开 CloudSend 并选择 “{device}” 即可发送照片、视频或文件到此电视。'
                  ).replace('{device}', settings.deviceName)}
                </p>
              </div>
            </div>

            {/* TV DPI Quick Zoom Selector */}
            <div className="flex items-center gap-1.5 bg-slate-950/80 p-1.5 rounded-xl border border-slate-800 self-start sm:self-auto shrink-0">
              <span className="text-[11px] font-semibold text-slate-400 px-2 flex items-center gap-1">
                <Sliders className="w-3 h-3 text-amber-400" />
                {pick('DPI TV:', 'TV DPI:', '电视 DPI：')}
              </span>
              {[
                { scale: 1.25, label: '125%' },
                { scale: 1.4, label: '140%' },
                { scale: 1.5, label: '150%' },
                { scale: 1.75, label: '175%' },
                { scale: 2.0, label: '200%' },
              ].map(({ scale, label }) => {
                const isSelected = Math.abs((settings.tvDpiScale || 1.4) - scale) < 0.05;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => updateSettings({ tvDpiScale: scale, tvModeEnabled: true })}
                    className={`clsend-chip-interactive px-2.5 py-1 rounded-lg text-xs font-bold ${
                      isSelected
                        ? 'bg-emerald-500 text-slate-950 shadow'
                        : 'text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="text-[11px] text-slate-400 border-t border-slate-800/80 pt-3 flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1">
              🎮 <strong>{pick('Điều khiển từ xa (Remote):', 'Remote Control:', '遥控器操作：')}</strong>{' '}
              {pick('Dùng phím Mũi tên [⬅️ ➡️] chuyển Tab, [OK] chọn nút, [Back] quay lại.', 'Use Arrow keys [⬅️ ➡️] to switch tabs, [OK] to select, [Back] to return.', '使用方向键 [⬅️ ➡️] 切换标签页，[OK] 确认选择，[返回] 返回。')}
            </span>
            <span className="flex items-center gap-1 text-emerald-400 font-semibold">
              {pick('⚡ Tự động nhận tệp (Auto Accept) đang bật cho TV.', '⚡ Auto-accept incoming files is enabled for TV.', '⚡ 已为电视开启自动接收传入文件。')}
            </span>
          </div>
        </div>
      )}

      {/* Ready to Receive Header & Quick Controls (Single-Elevation, Zero Nested Card Clutter) */}
      <div className="clsend-enter bg-slate-900/95 border border-slate-800/90 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-white text-lg font-bold shrink-0 ring-2 ring-emerald-500/35 shadow-md overflow-hidden relative"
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
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">
                  {settings.deviceName}
                </h2>
                <span className="text-xs font-medium text-emerald-400">
                  · {t('receive.ready')}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                {t('receive.ready_sub')}
              </p>
            </div>
          </div>

          {/* Compact Inline Toggles */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950/75 border border-slate-800">
              <span className="text-xs font-semibold text-slate-200">{t('receive.auto_accept')}</span>
              <button
                id="toggle-quick-save-btn"
                type="button"
                onClick={() => updateSettings({ autoAccept: !settings.autoAccept })}
                title={t('receive.auto_accept_sub')}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                  settings.autoAccept ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                    settings.autoAccept ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950/75 border border-slate-800">
              <span className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-sky-400" />
                {t('receive.auto_cloud')}
              </span>
              <button
                id="toggle-auto-cloud-btn"
                type="button"
                onClick={() => toggleAutoSaveToCloud(!autoSaveToCloud)}
                title={t('receive.auto_cloud_sub')}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                  autoSaveToCloud ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                    autoSaveToCloud ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Clean Hairline Summary Metrics (No nested boxes) */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-slate-800/80 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">{t('receive.stat_total')}</span>
            <span className="font-mono font-bold text-white tabular-nums">{allTransfers.length}</span>
          </div>
          <span className="hidden sm:inline text-slate-800">|</span>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">{t('receive.stat_size')}</span>
            <span className="font-mono font-bold text-emerald-400 tabular-nums">{formatFileSize(totalReceivedBytes)}</span>
          </div>
          <span className="hidden sm:inline text-slate-800">|</span>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">{t('receive.stat_saved')}</span>
            <span className="font-mono font-bold text-sky-300 tabular-nums">{tabCounts.saved_cloud}</span>
          </div>
          {tabCounts.pending > 0 && (
            <>
              <span className="hidden sm:inline text-slate-800">|</span>
              <div className="flex items-center gap-2">
                <span className="text-amber-300">{t('receive.stat_pending')}</span>
                <span className="font-mono font-bold text-amber-400 tabular-nums">{tabCounts.pending}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 shadow-lg animate-in fade-in slide-in-from-top-2 duration-200 ${
          toastMessage.type === 'success' 
            ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200' 
            : toastMessage.type === 'error'
            ? 'bg-rose-950/80 border-rose-500/40 text-rose-200'
            : 'bg-slate-900/90 border-slate-700 text-slate-200'
        }`}>
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toastMessage.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setToastMessage(null)} 
            className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Segmented Filter Bar & Search */}
      <div className="clsend-enter space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Segmented Category Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-900/90 border border-slate-800 rounded-xl overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => handleSelectReceiveTab('all')}
              className={`clsend-nav-item flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <span>{t('receive.tab_all')}</span>
              <span className="font-mono tabular-nums opacity-80">{tabCounts.all}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectReceiveTab('files')}
              className={`clsend-nav-item flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                activeTab === 'files'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Files className="w-3.5 h-3.5 shrink-0" />
              <span>{t('receive.tab_files')}</span>
              <span className="font-mono tabular-nums opacity-80">{tabCounts.files}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectReceiveTab('text')}
              className={`clsend-nav-item flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                activeTab === 'text'
                  ? 'bg-teal-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{t('receive.tab_text')}</span>
              <span className="font-mono tabular-nums opacity-80">{tabCounts.text}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectReceiveTab('saved_cloud')}
              className={`clsend-nav-item flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                activeTab === 'saved_cloud'
                  ? 'bg-sky-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-sky-300 hover:bg-slate-800/70'
              }`}
            >
              <Cloud className="w-3.5 h-3.5 shrink-0" />
              <span>{t('receive.tab_saved')}</span>
              <span className="font-mono tabular-nums opacity-80">{tabCounts.saved_cloud}</span>
            </button>

            {tabCounts.pending > 0 && (
              <button
                type="button"
                onClick={() => handleSelectReceiveTab('pending')}
                className={`clsend-nav-item flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                  activeTab === 'pending'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-amber-300 hover:bg-slate-800/70'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>{t('receive.tab_pending')}</span>
                <span className="font-mono tabular-nums">{tabCounts.pending}</span>
              </button>
            )}
          </div>

          {/* Search & Compact Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('receive.search_placeholder')}
                className="w-full pl-9 pr-7 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {transfers.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleSaveAllToCloudDrive}
                  disabled={isSavingAllToCloud}
                  className="clsend-chip-interactive px-3 py-2 rounded-xl bg-sky-600/90 hover:bg-sky-500 disabled:bg-sky-700/60 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                  title={t('receive.save_all')}
                >
                  {isSavingAllToCloud ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5" />
                  )}
                  <span>{isSavingAllToCloud ? `${t('receive.saved')}...` : t('receive.save_all')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportHistory}
                  className="clsend-chip-interactive p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 cursor-pointer"
                  title={pick('Sao lưu dữ liệu lịch sử (.json)', 'Backup history (.json)', '备份接收记录 (.json)')}
                >
                  <Database className="w-4 h-4 text-teal-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  className="clsend-chip-interactive p-2 rounded-xl bg-slate-900 hover:bg-rose-950 text-slate-400 hover:text-rose-300 border border-slate-800 hover:border-rose-500/40 cursor-pointer"
                  title={pick('Xóa tất cả lịch sử nhận', 'Clear all received history', '清空全部接收记录')}
                >
                  <Trash2 className="w-4 h-4 text-rose-400" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Confirmation dialog for Clear All */}
        {showClearConfirm && (
          <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/50 space-y-3 animate-in fade-in">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-200">
                <strong className="text-white block mb-0.5">{pick('Xác nhận xóa toàn bộ lịch sử nhận:', 'Confirm clearing all received history:', '确认清空全部接收记录：')}</strong>
                {pick(
                  'Hành động này sẽ xóa vĩnh viễn {count} mục nhận khỏi danh sách. Các tệp đã lưu vào Kho Cloud sẽ không bị ảnh hưởng.',
                  'This action will permanently remove {count} received item(s) from the list. Files already saved to Cloud Drive will not be affected.',
                  '此操作将从列表中永久删除 {count} 条接收记录，已保存到云盘的文件不受影响。'
                ).replace('{count}', String(transfers.length))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold border border-slate-700 cursor-pointer"
              >
                {pick('Hủy', 'Cancel', '取消')}
              </button>
              <button
                type="button"
                onClick={handleClearAllTransfers}
                disabled={isClearingAll}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer flex items-center gap-1.5"
              >
                {isClearingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{pick('Xác Nhận Xóa Hết', 'Confirm Clear All', '确认清空')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Transfer Item List (Clean & Simplified) */}
        <div key={activeTab} className="clsend-enter">
        {filteredTransfers.length === 0 ? (
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-10 sm:p-14 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-800/80 text-slate-400 mx-auto flex items-center justify-center">
              <Download className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-white">
                {t('receive.empty_title')}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {t('receive.empty_sub')}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredTransfers.map((item, itemIdx) => {
              const isPending = item.status === 'pending';
              const isDeclined = item.status === 'declined';
              const hasFile = !!(item.fileData || item.fileUrl);
              const isTextOnly = Boolean(item.textContent) && !hasFile && !item.fileName;
              const isImage = (item.fileType?.startsWith('image/') || isImageFile({ name: item.fileName, type: item.fileType, url: item.fileUrl })) && hasFile;
              const isVideo = !isImage && (item.fileType?.startsWith('video/') || isVideoFile({ name: item.fileName, type: item.fileType, url: item.fileUrl })) && hasFile;
              const isAudio = !isImage && !isVideo && hasFile && isAudioFile({ name: item.fileName, type: item.fileType, url: item.fileUrl });
              const isPdfDoc = !isImage && !isVideo && !isAudio && hasFile && isPdfPreviewableFile(item.fileName, item.fileType);
              const isPresentationDoc = !isImage && !isVideo && !isAudio && !isPdfDoc && hasFile && isPresentationPreviewableFile(item.fileName, item.fileType);
              const isWordDoc = !isImage && !isVideo && !isAudio && !isPdfDoc && !isPresentationDoc && hasFile && isWordPreviewableFile(item.fileName, item.fileType);
              const isSheetDoc = !isImage && !isVideo && !isAudio && !isPdfDoc && !isPresentationDoc && !isWordDoc && hasFile && isSpreadsheetPreviewableFile(item.fileName, item.fileType);
              const isTextDoc = !isImage && !isVideo && !isAudio && !isPdfDoc && !isPresentationDoc && !isWordDoc && !isSheetDoc && hasFile && isTextPreviewableFile(item.fileName, item.fileType);
              const viewUrl = item.fileUrl
                ? item.fileUrl.replace('/api/files/download/', '/api/files/view/').replace('/api/storage/download/', '/api/storage/view/')
                : '';
              const mediaSrc = resolveApiUrl(item.fileData || viewUrl || item.fileUrl || '');
              const posterUrl = deriveMediaPosterUrl(viewUrl || item.fileUrl);
              const imgThumbSrc = item.fileData?.startsWith('data:image') ? item.fileData : mediaSrc || posterUrl;
              const videoPosterSrc = item.fileData?.startsWith('data:image') ? item.fileData : posterUrl;
              const docPreviewType: 'audio' | 'pdf' | 'presentation' | 'word' | 'spreadsheet' | 'text' =
                isAudio ? 'audio' : isPdfDoc ? 'pdf' : isPresentationDoc ? 'presentation' : isWordDoc ? 'word' : isSheetDoc ? 'spreadsheet' : 'text';
              const isSavedInCloud = savedCloudIds[item.id] === 'saved';
              const isSavingInCloud = savedCloudIds[item.id] === 'saving';
              const fileSafety = item.fileName
                ? inspectFileSecurity({ name: item.fileName, type: item.fileType })
                : { isSafe: true, sanitizedName: '' };
              const isUnsafeFile = !fileSafety.isSafe;
              const isGuestSender = Boolean(item.senderId?.startsWith('guest_'));
              const isTeraBox = Boolean(item.isTeraBox || /terabox|1024tera|mirrobox|nephobox|teraboxapp/i.test(item.fileUrl || ''));
              const timeStr = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              const senderLabel = item.senderDevice || item.senderName || pick('Thiết bị', 'Device', '设备');
              const firstUrl = item.textContent ? extractUrls(item.textContent)[0] : undefined;

              return (
                <div
                  key={item.id}
                  id={`transfer-item-${item.id}`}
                  style={{ '--stagger-index': itemIdx } as React.CSSProperties}
                  className={`clsend-enter-stagger clsend-card-interactive scroll-card-item bg-slate-900/95 border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                    isUnsafeFile
                      ? 'border-rose-500/50 bg-rose-950/20'
                      : isPending
                      ? 'border-amber-500/45 bg-amber-500/5'
                      : 'border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {/* Left Visual: Media Thumbnail / File Icon / Text Icon */}
                    {isImage ? (
                      <button
                        type="button"
                        onClick={() => (mediaSrc || posterUrl) && setPreviewMedia({ type: 'image', url: mediaSrc || posterUrl, name: item.fileName })}
                        className="relative group/thumb w-12 h-12 rounded-xl overflow-hidden border border-slate-700 bg-slate-950 shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-500/70 transition-all"
                        title={pick('Xem ảnh', 'View image', '查看图片')}
                      >
                        <img
                          src={imgThumbSrc}
                          alt={item.fileName || pick('Ảnh', 'Image', '图片')}
                          className="w-full h-full object-cover"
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
                      </button>
                    ) : isVideo ? (
                      <button
                        type="button"
                        onClick={() => (mediaSrc || item.id) && setPreviewMedia({ type: 'video', url: mediaSrc, name: item.fileName, fileId: item.id, size: item.fileSize, mimeType: item.fileType })}
                        className="relative group/thumb w-12 h-12 rounded-xl overflow-hidden border border-emerald-500/35 bg-slate-950 shrink-0 cursor-pointer flex items-center justify-center hover:ring-2 hover:ring-emerald-400/70 transition-all"
                        title={pick('Phát video', 'Play video', '播放视频')}
                      >
                        {videoPosterSrc ? (
                          <img
                            src={videoPosterSrc}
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
                    ) : item.fileName ? (
                      (isAudio || isPdfDoc || isPresentationDoc || isWordDoc || isSheetDoc || isTextDoc) && (mediaSrc || item.id) && !isUnsafeFile ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewMedia({
                              type: docPreviewType,
                              url: mediaSrc,
                              name: item.fileName,
                              fileId: item.id,
                              size: item.fileSize,
                              mimeType: item.fileType,
                            })
                          }
                          className="shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-500/60 rounded-xl transition-all"
                          title={
                            isAudio
                              ? pick('Nghe âm thanh', 'Play audio', '播放音频')
                              : isPdfDoc
                              ? pick('Xem tài liệu PDF', 'View PDF document', '查看 PDF 文档')
                              : isPresentationDoc
                              ? pick('Xem bài trình chiếu trực tiếp', 'View presentation slides', '直接查看演示文稿')
                              : isWordDoc
                              ? pick('Xem tài liệu Word', 'View Word document', '查看 Word 文档')
                              : isSheetDoc
                              ? pick('Xem bảng tính Excel', 'View spreadsheet', '查看表格')
                              : pick('Xem trực tiếp văn bản', 'View text file directly', '直接查看文本文件')
                          }
                        >
                          <FileDocIcon fileName={item.fileName} mimeType={item.fileType} size="md" />
                        </button>
                      ) : (
                        <FileDocIcon fileName={item.fileName} mimeType={item.fileType} size="md" />
                      )
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-teal-500/12 border border-teal-500/25 text-teal-400 flex items-center justify-center shrink-0">
                        {firstUrl ? <LinkIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                      </div>
                    )}

                    {/* Middle Clean Content */}
                    <div className="min-w-0 flex-1">
                      {isTextOnly ? (
                        <>
                          {/* Simplified Text Header: Sender · Time · Status */}
                          <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                            <span className="font-semibold text-white">{senderLabel}</span>
                            {isGuestSender && <span className="text-amber-400 font-medium">· {pick('Khách', 'Guest', '访客')}</span>}
                            <span>·</span>
                            <span className="tabular-nums">{timeStr}</span>
                            {item.transferMode === 'p2p_webrtc' ? (
                              <span className="text-emerald-400 inline-flex items-center gap-1 font-semibold">
                                · <Zap className="w-3 h-3" /> {item.connectionType === 'lan' ? pick('Trực tiếp LAN', 'LAN Direct', '局域网直传') : pick('Trực tiếp P2P', 'P2P Direct', 'P2P 直传')}
                              </span>
                            ) : item.transferMode === 'cloud_relay' && !isSavedInCloud ? (
                              <span className="text-sky-400 inline-flex items-center gap-1 font-medium">
                                · <Cloud className="w-3 h-3" /> {pick('Online Cloud', 'Online Cloud', '云端中继')}
                              </span>
                            ) : null}
                            {isSavedInCloud && (
                              <span className="text-sky-400 inline-flex items-center gap-1 font-medium">
                                · <Cloud className="w-3 h-3" /> {pick('Đã lưu Cloud', 'Cloud', '已存云盘')}
                              </span>
                            )}
                            {isPending && <span className="text-amber-400 font-semibold">· {pick('Chờ duyệt', 'Pending', '待确认')}</span>}
                          </div>

                          {/* Clean Readable Text */}
                          <div
                            className="mt-1.5 text-sm text-slate-100 whitespace-pre-wrap break-words max-h-36 overflow-y-auto leading-relaxed copyable-text select-text cursor-text"
                            data-copyable="true"
                          >
                            {renderClickableText(item.textContent || '', false)}
                          </div>
                        </>
                      ) : (
                        <>
                          {/* Simplified File Title */}
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-semibold text-white truncate">
                              {item.fileName || pick('Tệp nhận được', 'Received file', '收到的文件')}
                            </span>
                            {isPending && (
                              <span className="text-[11px] font-semibold text-amber-400 shrink-0">
                                · {pick('Chờ duyệt', 'Pending', '待确认')}
                              </span>
                            )}
                            {isDeclined && (
                              <span className="text-[11px] font-semibold text-rose-400 shrink-0">
                                · {pick('Đã từ chối', 'Declined', '已拒绝')}
                              </span>
                            )}
                            {isUnsafeFile && (
                              <span className="text-[11px] font-semibold text-rose-400 shrink-0 inline-flex items-center gap-1">
                                <ShieldAlert className="w-3 h-3" /> {pick('Đã chặn', 'Blocked', '已拦截')}
                              </span>
                            )}
                          </div>

                          {/* Clean Typographic Metadata Line (Zero Pill Clutter) */}
                          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
                            {item.fileSize ? (
                              <>
                                <span className="font-mono text-slate-300 tabular-nums">{formatFileSize(item.fileSize)}</span>
                                <span>·</span>
                              </>
                            ) : null}
                            <span className="truncate max-w-[180px]">{senderLabel}</span>
                            <span>·</span>
                            <span className="tabular-nums">{timeStr}</span>
                            {item.transferMode === 'p2p_webrtc' ? (
                              <span className="text-emerald-400 inline-flex items-center gap-1 font-semibold">
                                · <Zap className="w-3 h-3" /> {item.connectionType === 'lan' ? pick('Trực tiếp LAN', 'LAN Direct', '局域网直传') : pick('Trực tiếp P2P', 'P2P Direct', 'P2P 直传')}
                              </span>
                            ) : item.transferMode === 'cloud_relay' ? (
                              <span className="text-sky-400 inline-flex items-center gap-1 font-medium">
                                · <Cloud className="w-3 h-3" /> {pick('Online Cloud', 'Online Cloud', '云端中继')}
                              </span>
                            ) : null}
                            {isGuestSender && <span className="text-amber-400">· {pick('Khách', 'Guest', '访客')}</span>}
                            {isTeraBox && <span className="text-sky-400 font-medium">· TeraBox</span>}
                            {isSavedInCloud && (
                              <span className="text-sky-400 inline-flex items-center gap-1">
                                · <Cloud className="w-3 h-3" /> {pick('Cloud', 'Cloud', '云盘')}
                              </span>
                            )}
                          </div>

                          {item.textContent && (
                            <div
                              className="mt-2 text-xs text-slate-300 whitespace-pre-wrap break-words max-h-24 overflow-y-auto select-text"
                              data-copyable="true"
                            >
                              {renderClickableText(item.textContent, false)}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Clean Streamlined Actions */}
                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0 flex-wrap">
                    {isPending ? (
                      <>
                        <button
                          id={`accept-transfer-${item.id}`}
                          type="button"
                          onClick={() => handleAccept(item.id)}
                          className="clsend-chip-interactive px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('receive.accept')}</span>
                        </button>
                        <button
                          id={`decline-transfer-${item.id}`}
                          type="button"
                          onClick={() => handleDecline(item.id)}
                          className="clsend-chip-interactive px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{t('receive.reject')}</span>
                        </button>
                      </>
                    ) : (
                      <>
                        {/* Text Primary Actions */}
                        {item.textContent && (
                          <>
                            {firstUrl && (
                              <a
                                href={firstUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="clsend-chip-interactive px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
                                title={firstUrl}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>{pick('Mở', 'Open', '打开')}</span>
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => handleCopyText(item.id, item.textContent)}
                              className={`clsend-chip-interactive px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                                copiedId === item.id
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                              }`}
                            >
                              {copiedId === item.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{t('receive.copied')}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{pick('Sao chép', 'Copy', '复制')}</span>
                                </>
                              )}
                            </button>
                          </>
                        )}

                        {/* File Primary Actions */}
                        {hasFile && !isUnsafeFile && (
                          <>
                            {(isImage || isVideo || isAudio || isPdfDoc || isPresentationDoc || isWordDoc || isSheetDoc || isTextDoc) && (mediaSrc || item.id) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewMedia({
                                    type: isVideo ? 'video' : isImage ? 'image' : docPreviewType,
                                    url: mediaSrc,
                                    name: item.fileName,
                                    fileId: item.id,
                                    size: item.fileSize,
                                    mimeType: item.fileType,
                                  })
                                }
                                className="p-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                                title={
                                  isVideo
                                    ? pick('Xem video', 'Watch video', '观看视频')
                                    : isAudio
                                    ? pick('Nghe âm thanh', 'Play audio', '播放音频')
                                    : isPdfDoc
                                    ? pick('Xem tài liệu PDF', 'View PDF document', '查看 PDF 文档')
                                    : isPresentationDoc
                                    ? pick('Xem bài trình chiếu', 'View presentation', '查看演示文稿')
                                    : isWordDoc
                                    ? pick('Xem tài liệu Word', 'View Word document', '查看 Word 文档')
                                    : isSheetDoc
                                    ? pick('Xem bảng tính Excel', 'View spreadsheet', '查看表格')
                                    : isTextDoc
                                    ? pick('Xem trực tiếp nội dung văn bản', 'View text content directly', '直接查看文本内容')
                                    : t('receive.preview')
                                }
                              >
                                {isVideo || isAudio ? <Play className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            )}

                            {isTeraBox ? (
                              <a
                                href={item.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                                title={pick('Mở trên TeraBox', 'Open on TeraBox', '在 TeraBox 打开')}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>TeraBox</span>
                              </a>
                            ) : (
                              <button
                                id={`download-file-${item.id}`}
                                type="button"
                                onClick={() => handleDownloadFile(item)}
                                disabled={downloadingIds[item.id] === 'downloading'}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-700/60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                {downloadingIds[item.id] === 'downloading' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : downloadingIds[item.id] === 'done' ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {downloadingIds[item.id] === 'done' ? t('receive.saved') : t('receive.download')}
                                </span>
                              </button>
                            )}
                          </>
                        )}

                        {/* Compact Cloud Save Icon Button */}
                        {!isUnsafeFile && (
                          <button
                            type="button"
                            onClick={() => handleSaveToCloudDrive(item)}
                            disabled={isSavingInCloud || isSavedInCloud}
                            title={isSavedInCloud ? t('receive.saved') : t('receive.save_cloud')}
                            className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                              isSavedInCloud
                                ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                                : 'bg-slate-800/80 hover:bg-slate-700 border-slate-800 text-slate-300 hover:text-sky-300'
                            }`}
                          >
                            {isSavingInCloud ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                            ) : isSavedInCloud ? (
                              <Check className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <Cloud className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}

                        {item.senderId && item.senderId !== 'u_clsend_official' && (
                          <button
                            type="button"
                            title={pick('Chặn người gửi này', 'Block this sender', '屏蔽此发送者')}
                            onClick={() => handleBlockSender(item)}
                            className="p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          title={pick('Xóa khỏi lịch sử', 'Remove from history', '从记录中移除')}
                          onClick={() => handleDelete(item.id)}
                          className="p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </div>
      </div>

      {/* Media & Document Preview Modal (Image, Video, Presentation, Text) */}
      {previewAnim.shouldRender && displayPreviewMedia && (() => {
        const isDocKind = ['pdf', 'presentation', 'word', 'spreadsheet', 'text'].includes(displayPreviewMedia.type);
        const isAudioKind = displayPreviewMedia.type === 'audio';
        return (
        <ViewportModalPortal onClose={() => setPreviewMedia(null)}>
          <div 
            className={`fixed inset-0 z-[90] flex items-center justify-center p-2 sm:p-4 bg-slate-950/94 overscroll-none ${
              previewAnim.isClosing ? 'clsend-backdrop-exit pointer-events-none' : 'clsend-backdrop-enter'
            }`}
            onClick={() => setPreviewMedia(null)}
          >
            <div 
              onClick={(e) => e.stopPropagation()}
              className={`relative w-full ${
                isDocKind
                  ? 'max-w-[96vw] xl:max-w-[1520px] h-[92dvh] max-h-[92dvh]'
                  : isAudioKind
                  ? 'max-w-xl max-h-[88dvh]'
                  : 'max-w-[94vw] xl:max-w-6xl max-h-[92dvh]'
              } bg-slate-900 border border-slate-700/80 rounded-2xl sm:rounded-3xl overflow-hidden p-3 sm:p-4 flex flex-col shadow-2xl ${
                previewAnim.isClosing ? 'clsend-modal-exit' : 'clsend-modal-enter'
              }`}
            >
              <div className="w-full flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-800 shrink-0">
                <span className="text-xs sm:text-sm font-semibold text-white truncate max-w-[85%]">
                  {displayPreviewMedia.name || (displayPreviewMedia.type === 'video' ? pick('Phát video', 'Play video', '播放视频') : pick('Xem trước hình ảnh', 'Image preview', '图片预览'))}
                </span>
                <button
                  onClick={() => setPreviewMedia(null)}
                  className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-750 transition-colors cursor-pointer"
                  title={pick('Đóng xem trước', 'Close preview', '关闭预览')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className={`w-full flex-1 min-h-0 flex ${isDocKind ? 'flex-col overflow-hidden' : 'items-center justify-center overflow-auto'}`}>
              {displayPreviewMedia.type === 'video' ? (
                <VideoPreviewPlayer
                  src={resolveApiUrl(displayPreviewMedia.url)}
                  fileId={displayPreviewMedia.fileId}
                  fileName={displayPreviewMedia.name || 'Video'}
                  fileSize={displayPreviewMedia.size}
                  onDownload={() => downloadFileSafely(displayPreviewMedia.url, displayPreviewMedia.name || 'video.mp4', undefined, displayPreviewMedia.fileId ? [displayPreviewMedia.fileId] : undefined)}
                />
              ) : displayPreviewMedia.type === 'audio' ? (
                <AudioPreviewPlayer
                  src={displayPreviewMedia.url}
                  fileId={displayPreviewMedia.fileId}
                  fileName={displayPreviewMedia.name || 'Audio'}
                />
              ) : displayPreviewMedia.type === 'pdf' ? (
                <PdfFilePreview
                  src={displayPreviewMedia.url}
                  fileId={displayPreviewMedia.fileId}
                  fileName={displayPreviewMedia.name || 'document.pdf'}
                  fileSize={displayPreviewMedia.size}
                  mimeType={displayPreviewMedia.mimeType}
                  onDownload={() => downloadFileSafely(displayPreviewMedia.url, displayPreviewMedia.name || 'document.pdf', undefined, displayPreviewMedia.fileId ? [displayPreviewMedia.fileId] : undefined)}
                />
              ) : displayPreviewMedia.type === 'presentation' ? (
                <PresentationFilePreview
                  src={displayPreviewMedia.url}
                  fileId={displayPreviewMedia.fileId}
                  fileName={displayPreviewMedia.name || 'presentation.pptx'}
                  fileSize={displayPreviewMedia.size}
                  mimeType={displayPreviewMedia.mimeType}
                  onDownload={() => downloadFileSafely(displayPreviewMedia.url, displayPreviewMedia.name || 'presentation.pptx', undefined, displayPreviewMedia.fileId ? [displayPreviewMedia.fileId] : undefined)}
                />
              ) : displayPreviewMedia.type === 'word' ? (
                <WordFilePreview
                  src={displayPreviewMedia.url}
                  fileId={displayPreviewMedia.fileId}
                  fileName={displayPreviewMedia.name || 'document.docx'}
                  fileSize={displayPreviewMedia.size}
                  mimeType={displayPreviewMedia.mimeType}
                  onDownload={() => downloadFileSafely(displayPreviewMedia.url, displayPreviewMedia.name || 'document.docx', undefined, displayPreviewMedia.fileId ? [displayPreviewMedia.fileId] : undefined)}
                />
              ) : displayPreviewMedia.type === 'spreadsheet' ? (
                <SpreadsheetFilePreview
                  src={displayPreviewMedia.url}
                  fileId={displayPreviewMedia.fileId}
                  fileName={displayPreviewMedia.name || 'spreadsheet.xlsx'}
                  fileSize={displayPreviewMedia.size}
                  mimeType={displayPreviewMedia.mimeType}
                  onDownload={() => downloadFileSafely(displayPreviewMedia.url, displayPreviewMedia.name || 'spreadsheet.xlsx', undefined, displayPreviewMedia.fileId ? [displayPreviewMedia.fileId] : undefined)}
                />
              ) : displayPreviewMedia.type === 'text' ? (
                <TextFilePreview
                  src={displayPreviewMedia.url}
                  fileId={displayPreviewMedia.fileId}
                  fileName={displayPreviewMedia.name || 'document.txt'}
                  fileSize={displayPreviewMedia.size}
                  mimeType={displayPreviewMedia.mimeType}
                  onDownload={() => downloadFileSafely(displayPreviewMedia.url, displayPreviewMedia.name || 'document.txt', undefined, displayPreviewMedia.fileId ? [displayPreviewMedia.fileId] : undefined)}
                />
              ) : (
                <img 
                  src={resolveApiUrl(displayPreviewMedia.url)} 
                  alt={pick('Xem trước', 'Preview', '预览')} 
                  className="max-w-full max-h-[82dvh] rounded-xl object-contain mx-auto shadow-lg" 
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fbTried) return;
                    img.dataset.fbTried = '1';
                    void resolveMediaFallbackUrl(img.currentSrc || img.src, undefined, {
                      allowManifestAssembly: true,
                      maxManifestBytes: 80 * 1024 * 1024
                    }).then((fb) => {
                      if (fb?.url) img.src = fb.url;
                    });
                  }}
                />
              )}
              </div>
            </div>
          </div>
        </ViewportModalPortal>
        );
      })()}
    </div>
  );
};

export const ReceiveView = React.memo(ReceiveViewComponent);
