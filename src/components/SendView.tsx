import React, { useState, useEffect, useRef, startTransition } from 'react';
import { yieldToMain } from '../utils/scheduler';
import { useAuth, getClientDeviceId } from '../context/AuthContext';
import { sanitizeSocialAvatarUrl } from '../utils/authHelper';
import { trackAchievementActivity } from '../utils/achievements';
import { db, handleFirestoreError, OperationType } from '../supabase/config';
import { isFirestoreQuotaCooldownActive, markFirestoreWriteError } from '../utils/firestoreQuota';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  serverTimestamp,
  query,
  where,
  deleteDoc,
  doc,
  setDoc,
  getDocs,
  getDocsFromServer
} from '../supabase/firestoreCompat';
import { PresenceDevice, DeviceType } from './types';
import { PRESENCE_TTL_MS } from '../utils/presence';
import { 
  Send, 
  FileText, 
  Image as ImageIcon, 
  UploadCloud, 
  Laptop, 
  Smartphone, 
  Monitor, 
  Tablet, 
  Tv,
  Globe, 
  Search, 
  Check, 
  AlertCircle,
  Copy,
  Radio,
  FileUp,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Ban,
  Unlock,
  Trash2,
  Eye,
  X,
  Clock,
  CheckCircle2,
  Camera,
  Plus,
  Files,
  Cloud,
  Link as LinkIcon,
  ExternalLink,
  Folder,
  Clipboard,
  AlignLeft,
  Edit3,
  HardDrive,
  Film,
  Play,
  Zap,
  Wifi,
  Phone,
  Video
} from 'lucide-react';
import { useCall } from '../context/CallContext';
import { formatFileSize } from '../utils/device';
import { playSendSound, playDeleteSound } from '../utils/sound';
import { censorProfanity } from '../utils/moderation';
import { extractUrls, hasUrls, renderClickableText } from '../utils/textFormat';
import { 
  uploadFileToServer, 
  tryMaterializeReadableFileSnapshot,
  generateImageThumbnail, 
  generateVideoThumbnail,
  compressImageForDirectTransfer,
  isImageFile,
  isVideoFile,
  fileToBase64,
  createClientFallbackFileInfo,
  MAX_FILE_SIZE, 
  MAX_FILE_SIZE_LABEL 
} from '../utils/fileUpload';
import { downloadFileSafely } from '../utils/fileDownload';
import { inspectFileSecurity } from '../utils/fileSecurity';
import { ViewportModalPortal } from './ViewportModalPortal';
import {
  usePeerSafety,
  isDeviceVerified,
  isDeviceGuest,
  checkOutgoingRateLimit,
  recordOutgoingTransfer,
} from '../utils/peerSafety';
import { FileDocIcon, getDocumentTypeInfo } from './FileDocIcon';
import { CloudDrivePickerModal } from './CloudDrivePickerModal';
import { VideoPreviewPlayer } from './VideoPreviewPlayer';
import { SmoothSpaceTextarea } from './SmoothSpaceTextarea';
import { CloudDriveFile } from './types';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { clsendWebRtcClient, PeerWarmState } from '../utils/webrtcP2P';
import { getClientNetworkFingerprint, isSameNetworkAsClient } from '../utils/networkContext';
import {
  probeLocalLanAgent,
  fetchDiscoveredLanAgentPeers,
  pullStagedFilesFromLanAgent,
  sendFileDirectToLanAgentPeer,
  LanAgentHealth,
  LanDiscoveredPeer,
} from '../utils/lanAgentClient';
import { SendModals } from './send/SendModals';

export interface SendFileItem {
  id: string;
  name: string;
  size: number;
  type: string;
  file?: File;
  cloudUrl?: string;
  viewUrl?: string;
  thumbnail?: string;
  isFromCloud?: boolean;
  isUrlLink?: boolean;
  isTeraBox?: boolean;
}

interface SendViewProps {
  isActive?: boolean;
}

const SendViewComponent: React.FC<SendViewProps> = ({ isActive = true }) => {
  const { currentUser, userProfile, settings, updatePresence } = useAuth();
  const { startCall, callStatus } = useCall();
  const { t, currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);
  const activeAvatarUrl = sanitizeSocialAvatarUrl(
    settings.customAvatarUrl || userProfile?.customAvatarUrl || currentUser?.photoURL
  );
  const [onlineDevices, setOnlineDevices] = useState<PresenceDevice[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [peerFilter, setPeerFilter] = useState<'all' | 'verified' | 'blocked'>('all');
  const [routeMode, setRouteMode] = useState<'auto' | 'lan_only' | 'p2p_only'>(() => {
    try {
      const saved = localStorage.getItem('clsend_transfer_route_mode');
      if (saved === 'lan_only' || saved === 'p2p_only' || saved === 'auto') return saved;
    } catch {}
    return 'auto';
  });
  const handleChangeRouteMode = (nextMode: 'auto' | 'lan_only' | 'p2p_only') => {
    setRouteMode(nextMode);
    try {
      localStorage.setItem('clsend_transfer_route_mode', nextMode);
    } catch {}
  };
  const [lanAgentHealth, setLanAgentHealth] = useState<LanAgentHealth | null>(null);
  const [lanPeers, setLanPeers] = useState<LanDiscoveredPeer[]>([]);
  const [lanSignaledCount, setLanSignaledCount] = useState(0);
  const [isPullingAgentFiles, setIsPullingAgentFiles] = useState(false);
  const [p2pWarmTick, setP2pWarmTick] = useState(0);
  const [networkReady, setNetworkReady] = useState(false);
  const [copiedMyCode, setCopiedMyCode] = useState(false);
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [isRescanning, setIsRescanning] = useState(false);
  const { blockedPeers, blockedSet, blockPeer, unblockPeer } = usePeerSafety();

  // File state (supports multiple local & Cloud Drive files seamlessly on both phone and PC)
  const [selectedFiles, setSelectedFiles] = useState<SendFileItem[]>([]);
  const [fileThumbnails, setFileThumbnails] = useState<{ [fileName: string]: string }>({});
  const [isCloudPickerOpen, setIsCloudPickerOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const sendRootRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const pendingAutoSendTargetRef = useRef<PresenceDevice | null>(null);

  // Quick choice modal when clicking a device without content
  const [showQuickChoiceModal, setShowQuickChoiceModal] = useState(false);
  const [targetDeviceForQuickChoice, setTargetDeviceForQuickChoice] = useState<PresenceDevice | null>(null);

  // Text message modal state (Nhập tin nhắn popup matching Image 1)
  const [isTextModalOpen, setIsTextModalOpen] = useState(false);
  const [modalTextValue, setModalTextValue] = useState('');
  // URL / TeraBox input modal state
  const [isUrlModalOpen, setIsUrlModalOpen] = useState(false);
  const [urlModalValue, setUrlModalValue] = useState('');
  const [urlCustomName, setUrlCustomName] = useState('');

  const handleUrlAdded = (urlToUse?: string, customTitle?: string) => {
    const finalUrl = (urlToUse !== undefined ? urlToUse : urlModalValue).trim();
    if (!finalUrl) return;
    let validUrl = finalUrl;
    if (!validUrl.startsWith('http://') && !validUrl.startsWith('https://')) {
      validUrl = 'https://' + validUrl;
    }
    try {
      const urlObj = new URL(validUrl);
      const isTeraBox = /terabox|1024tera|mirrobox|nephobox|teraboxapp/i.test(urlObj.hostname);
      const pathname = urlObj.pathname;
      const segments = pathname.split('/').filter(Boolean);
      const rawName = segments[segments.length - 1] || urlObj.hostname;
      const decodedName = decodeURIComponent(rawName);
      
      let fileName = (customTitle !== undefined ? customTitle : urlCustomName).trim();
      if (!fileName) {
        if (isTeraBox) {
          fileName = `TeraBox_File_${rawName.substring(0, 12)}`;
        } else {
          fileName = decodedName.includes('.') ? decodedName : `${urlObj.hostname}_link`;
        }
      }

      const isImage = /\.(jpg|jpeg|png|gif|webp|svg|bmp)(\?.*)?$/i.test(validUrl);

      const newItem: SendFileItem = {
        id: `url_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name: fileName,
        size: 0,
        type: isTeraBox ? 'application/x-terabox' : (isImage ? 'image/jpeg' : 'text/uri-list'),
        cloudUrl: validUrl,
        viewUrl: validUrl,
        thumbnail: isImage ? validUrl : undefined,
        isFromCloud: false,
        isUrlLink: true,
        isTeraBox: isTeraBox
      };
      setSelectedFiles(prev => [...prev, newItem]);
      setUrlModalValue('');
      setUrlCustomName('');
      setIsUrlModalOpen(false);
      setShowQuickChoiceModal(false);
      setStatusMessage(pick(
        '🔗 Đã thêm tệp {source}: {name}',
        '🔗 Added {source} file: {name}',
        '🔗 已添加 {source} 文件：{name}'
      ).replace('{source}', isTeraBox ? 'TeraBox 1TB' : pick('Cloud', 'Cloud', '云端')).replace('{name}', fileName));
      setTimeout(() => setStatusMessage(null), 3500);
    } catch {
      setStatusMessage(pick('⚠️ URL không hợp lệ. Vui lòng kiểm tra lại định dạng https://...', '⚠️ Invalid URL. Please check the format https://...', '⚠️ URL 无效，请检查格式 https://...'));
      setTimeout(() => setStatusMessage(null), 3500);
    }
  };

  // Text state
  const [textContent, setTextContent] = useState('');

  // Sending feedback
  const [sendingTargetId, setSendingTargetId] = useState<string | null>(null);
  const [transferStatus, setTransferStatus] = useState<{ [peerId: string]: 'idle' | 'sending' | 'success' | 'error' }>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Sent history and modal
  const [sentTransfers, setSentTransfers] = useState<any[]>([]);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const [viewingVideo, setViewingVideo] = useState<SendFileItem | null>(null);

  // Subscribe to WebRTC warm status changes & probe network/LAN Agent when active
  useEffect(() => {
    const unsubStatus = clsendWebRtcClient.onStatusChange(() => {
      setP2pWarmTick((n) => n + 1);
    });
    return () => unsubStatus();
  }, []);

  useEffect(() => {
    if (!isActive) return;
    let cancelled = false;
    const refreshLanPresence = () => {
      probeLocalLanAgent().then((health) => {
        if (cancelled) return;
        setLanAgentHealth(health);
        if (health) {
          fetchDiscoveredLanAgentPeers().then((peers) => {
            if (!cancelled) setLanPeers(peers);
          });
        }
      });
      clsendWebRtcClient.discoverSameNetworkPeers().then((wsLanPeers) => {
        if (!cancelled) setLanSignaledCount(wsLanPeers.length);
      });
    };

    getClientNetworkFingerprint().then(() => {
      if (!cancelled) setNetworkReady(true);
    });
    refreshLanPresence();
    const timer = window.setInterval(refreshLanPresence, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isActive]);

  // Auto-warm top 2 same-network peers so click-to-send starts immediately at LAN speed
  useEffect(() => {
    if (!isActive || !currentUser || onlineDevices.length === 0) return;
    const sameNetPeers = onlineDevices
      .filter((d) => !blockedSet.has(d.uid) && d.uid !== 'u_clsend_official' && isSameNetworkAsClient(d).sameNetwork)
      .slice(0, 2);
    sameNetPeers.forEach((d) => {
      clsendWebRtcClient.warmPeerConnection(d.uid, d.deviceId);
    });
  }, [isActive, currentUser?.uid, onlineDevices, networkReady]);

  // Listen for PWA Web Share Target / LAN Agent / Electron Quick-Send payloads
  useEffect(() => {
    const handleShareTarget = async (e: Event) => {
      const detail = (e as CustomEvent<{ files?: File[]; text?: string; source?: string }>).detail || {};
      if (detail.files && detail.files.length > 0) {
        await handleFilesAdded(detail.files);
        setMode('file');
      }
      if (detail.text && detail.text.trim()) {
        setTextContent(detail.text.trim());
        if (!detail.files || detail.files.length === 0) setMode('text');
      }
      if ((detail.files && detail.files.length > 0) || (detail.text && detail.text.trim())) {
        setStatusMessage(
          pick(
            '⚡ Đã nạp nhanh nội dung từ chia sẻ bên ngoài. Chọn thiết bị để gửi ngay!',
            '⚡ Loaded shared content. Select a device below to send!',
            '⚡ 已加载外部分享内容，选择下方设备即可立即发送！'
          )
        );
        setTimeout(() => setStatusMessage(null), 4000);
      }
    };

    const handleElectronQuickSend = async (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string; hasImage?: boolean; imageDataUrl?: string }>).detail || {};
      if (detail.imageDataUrl) {
        try {
          const res = await fetch(detail.imageDataUrl);
          const blob = await res.blob();
          const clipFile = new File([blob], `clipboard_${Date.now()}.png`, { type: blob.type || 'image/png' });
          await handleFilesAdded([clipFile]);
          setMode('file');
        } catch {}
      }
      if (detail.text && detail.text.trim()) {
        setTextContent(detail.text.trim());
        if (!detail.imageDataUrl) setMode('text');
      }
      setStatusMessage(
        pick(
          '⚡ Đã nhận Clipboard từ phím tắt toàn hệ thống! Chọn thiết bị để gửi.',
          '⚡ Loaded Clipboard from global shortcut! Select a device to send.',
          '⚡ 已从全局快捷键读取剪贴板！请选择设备发送。'
        )
      );
      setTimeout(() => setStatusMessage(null), 4000);
    };

    window.addEventListener('clsend:share-target-received', handleShareTarget);
    window.addEventListener('clsend:electron-quick-send', handleElectronQuickSend);
    return () => {
      window.removeEventListener('clsend:share-target-received', handleShareTarget);
      window.removeEventListener('clsend:electron-quick-send', handleElectronQuickSend);
    };
  }, [currentLang]);

  // Lock body & container scroll when modals are open to prevent background scrolling
  useEffect(() => {
    if (isTextModalOpen || showQuickChoiceModal || isCloudPickerOpen || viewingImage || viewingVideo || isUrlModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.body.classList.add('modal-open');

      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.classList.remove('modal-open');
      };
    }
  }, [isTextModalOpen, showQuickChoiceModal, isCloudPickerOpen, viewingImage, viewingVideo, isUrlModalOpen]);

  // Cached raw presence docs ref for periodic 5s freshness ticker
  const latestPresenceDocsRef = useRef<any[]>([]);

  // Core processing function: deduplicates devices by deviceId and purges stale/offline records
  const processPresenceDocs = (
    docs: any[],
    currentDevId: string,
    currentUid: string
  ) => {
    const now = Date.now();
    let myServerTime = 0;
    for (const docSnap of docs) {
      const d = docSnap.data({ serverTimestamps: 'estimate' });
      if (d.deviceId === currentDevId) {
        myServerTime = d.lastSeenServer?.toMillis?.() || 
          (d.lastSeenServer?.seconds ? d.lastSeenServer.seconds * 1000 : 0) || 
          d.lastSeenMs || 0;
      }
    }
    const referenceTime = myServerTime > 0 ? myServerTime : now;

    // Map by physical device ID (or uid if deviceId missing) to deduplicate devices
    const deviceMap = new Map<string, PresenceDevice & { id: string; peerTime: number }>();
    const toPurgeDocIds: string[] = [];

    for (const docSnap of docs) {
      const raw = docSnap.data({ serverTimestamps: 'estimate' });
      const data = { id: docSnap.id, ...raw } as PresenceDevice & { id: string };

      // Ignore this exact same browser instance
      if (data.deviceId && data.deviceId === currentDevId) continue;
      if (!data.deviceId && data.uid === currentUid) continue;

      // Skip explicitly offline
      if (data.status === 'offline') {
        toPurgeDocIds.push(docSnap.id);
        continue;
      }

      const peerTime = data.lastSeenServer?.toMillis?.() || 
        (data.lastSeenServer?.seconds ? data.lastSeenServer.seconds * 1000 : 0) || 
        data.lastSeenMs || 
        (data.lastSeen ? new Date(data.lastSeen).getTime() : 0);

      // If timestamp is 0, NaN, or completely missing -> stale legacy record -> purge
      if (!peerTime || isNaN(peerTime)) {
        toPurgeDocIds.push(docSnap.id);
        continue;
      }

      const diff = Math.abs(referenceTime - peerTime);

      // Thời gian sống của web/thiết bị là 30 giây (30.000ms)
      // Sau 30 giây nếu client không có heartbeat phản hồi thì thiết bị chuyển sang ngủ / offline
      const PRESENCE_LIFETIME_MS = PRESENCE_TTL_MS;
      if (diff > PRESENCE_LIFETIME_MS) {
        toPurgeDocIds.push(docSnap.id);
        continue;
      }

      // Valid online device: deduplicate by deviceId or uid
      const key = data.deviceId || data.uid;
      const existing = deviceMap.get(key);
      if (!existing || peerTime > existing.peerTime) {
        if (existing) {
          toPurgeDocIds.push(existing.id);
        }
        deviceMap.set(key, { ...data, peerTime });
      } else {
        toPurgeDocIds.push(docSnap.id);
      }
    }

    // Expired/duplicate doc IDs are collected in toPurgeDocIds for optional manual rescan cleanup only.
    // Never call deleteDoc inside onSnapshot or background intervals to prevent write storms.

    const liveDevices: PresenceDevice[] = [];
    deviceMap.forEach((data) => {
      if (data.uid === currentUid) {
        liveDevices.push({
          ...data,
          displayName: `${data.displayName} ${pick('(Thiết bị khác của bạn)', '(Your other device)', '(您的另一台设备)')}`
        });
      } else {
        liveDevices.push(data);
      }
    });

    return { liveDevices, toPurgeDocIds };
  };

  // Real-time listener for online presence across Internet
  useEffect(() => {
    if (!currentUser) return;

    const currentDevId = getClientDeviceId();
    const presenceRef = collection(db, 'presence');

    const unsubscribe = onSnapshot(presenceRef, (snapshot) => {
      latestPresenceDocsRef.current = snapshot.docs;
      const { liveDevices } = processPresenceDocs(snapshot.docs, currentDevId, currentUser.uid);

      setOnlineDevices((prev) => {
        if (prev.length === liveDevices.length) {
          const isIdentical = prev.every((p, i) => 
            p.uid === liveDevices[i]?.uid &&
            p.deviceId === liveDevices[i]?.deviceId &&
            p.displayName === liveDevices[i]?.displayName &&
            p.deviceName === liveDevices[i]?.deviceName &&
            p.deviceType === liveDevices[i]?.deviceType &&
            p.avatarColor === liveDevices[i]?.avatarColor &&
            p.customAvatarUrl === liveDevices[i]?.customAvatarUrl &&
            p.connectCode === liveDevices[i]?.connectCode &&
            p.status === liveDevices[i]?.status
          );
          if (isIdentical) return prev;
        }
        return liveDevices;
      });
    }, (error) => {
      console.warn('Presence listener notice:', error);
    });

    // Background freshness ticker: runs at 15s cadence (TTL is 180s) to avoid unnecessary docSnap scans
    const tickerInterval = setInterval(() => {
      if (latestPresenceDocsRef.current.length > 0) {
        const { liveDevices } = processPresenceDocs(latestPresenceDocsRef.current, currentDevId, currentUser.uid);
        setOnlineDevices((prev) => {
          if (prev.length === liveDevices.length) {
            const isIdentical = prev.every((p, i) => 
              p.uid === liveDevices[i]?.uid &&
              p.deviceId === liveDevices[i]?.deviceId &&
              p.displayName === liveDevices[i]?.displayName &&
              p.deviceName === liveDevices[i]?.deviceName &&
              p.deviceType === liveDevices[i]?.deviceType &&
              p.avatarColor === liveDevices[i]?.avatarColor &&
              p.customAvatarUrl === liveDevices[i]?.customAvatarUrl &&
              p.connectCode === liveDevices[i]?.connectCode &&
              p.status === liveDevices[i]?.status
            );
            if (isIdentical) return prev;
          }
          return liveDevices;
        });
      }
    }, 30000);

    return () => {
      unsubscribe();
      clearInterval(tickerInterval);
    };
  }, [currentUser]);

  // Real-time listener for transfers sent by this user
  useEffect(() => {
    if (!currentUser) return;

    const q = query(
      collection(db, 'transfers'),
      where('senderId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items: any[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...docSnap.data() });
      });
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setSentTransfers(items.slice(0, 10));
    }, (err) => {
      console.warn('Sent transfers listener notice:', err);
    });

    return () => unsubscribe();
  }, [currentUser]);

  // Global paste handler: allows Ctrl+V anywhere on the Send view
  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      // If user is typing inside an input/textarea element, let the element handle it natively
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.clipboardData) {
        // 1. Check for files / images first
        if (e.clipboardData.files && e.clipboardData.files.length > 0) {
          e.preventDefault();
          handleFilesAdded(e.clipboardData.files);
          setMode('file');
          setStatusMessage(pick(
            '📋 Đã nhận {count} tệp từ phím tắt Ctrl+V.',
            '📋 Received {count} file(s) from Ctrl+V.',
            '📋 已通过 Ctrl+V 接收 {count} 个文件。'
          ).replace('{count}', String(e.clipboardData.files.length)));
          setTimeout(() => setStatusMessage(null), 3500);
          return;
        }

        // 2. Check for text
        const text = e.clipboardData.getData('text');
        if (text && text.trim()) {
          e.preventDefault();
          setTextContent(text);
          setMode('text');
          setStatusMessage(pick(
            '📋 Đã nhận văn bản từ phím tắt Ctrl+V.',
            '📋 Received text from Ctrl+V.',
            '📋 已通过 Ctrl+V 接收文本内容。'
          ));
          setTimeout(() => setStatusMessage(null), 3500);
        }
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [currentLang]);

  // Reset drag highlight immediately whenever Send tab becomes inactive
  useEffect(() => {
    if (!isActive) {
      setIsDragOver(false);
    }
  }, [isActive]);

  const hasDroppablePayload = (dt: DataTransfer | null | undefined) => {
    if (!dt) return false;
    if (dt.files && dt.files.length > 0) return true;
    const types = Array.from(dt.types || []);
    return types.includes('Files') || types.includes('text/uri-list');
  };

  const hasBlockingModalOverlay = () =>
    Boolean(
      isCloudPickerOpen ||
        isTextModalOpen ||
        isUrlModalOpen ||
        showQuickChoiceModal ||
        document.querySelector(
          '#settings-modal-card, #mobile-settings-frame, [role="dialog"], [aria-modal="true"], [data-modal-drop-boundary="true"]'
        )
    );

  // Scoped drag & drop handler: strictly active ONLY inside the Send tab workspace when visible and unobstructed
  useEffect(() => {
    if (!isActive) return;
    const rootEl = sendRootRef.current;
    if (!rootEl) return;

    const handleRootDragOver = (e: DragEvent) => {
      if (hasBlockingModalOverlay()) return;
      if (!hasDroppablePayload(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      setIsDragOver(true);
    };

    const handleRootDragLeave = (e: DragEvent) => {
      const nextTarget = e.relatedTarget as Node | null;
      if (nextTarget && rootEl.contains(nextTarget)) return;
      setIsDragOver(false);
    };

    const handleRootDrop = (e: DragEvent) => {
      if (hasBlockingModalOverlay()) {
        setIsDragOver(false);
        return;
      }
      if (!hasDroppablePayload(e.dataTransfer)) {
        setIsDragOver(false);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        handleFilesAdded(e.dataTransfer.files);
        setMode('file');
        setStatusMessage(
          pick(
            '📂 Đã nhận {count} tệp kéo thả vào vùng gửi.',
            '📂 Received {count} dropped file(s) in send area.',
            '📂 已接收拖放到发送区的 {count} 个文件。'
          ).replace('{count}', String(e.dataTransfer.files.length))
        );
        setTimeout(() => setStatusMessage(null), 3500);
        return;
      }
      const droppedUrl =
        e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain');
      if (droppedUrl && droppedUrl.trim().startsWith('http')) {
        handleUrlAdded(droppedUrl.trim());
      }
    };

    const handleDragReset = () => setIsDragOver(false);

    rootEl.addEventListener('dragover', handleRootDragOver);
    rootEl.addEventListener('dragleave', handleRootDragLeave);
    rootEl.addEventListener('drop', handleRootDrop);
    window.addEventListener('dragend', handleDragReset);

    return () => {
      rootEl.removeEventListener('dragover', handleRootDragOver);
      rootEl.removeEventListener('dragleave', handleRootDragLeave);
      rootEl.removeEventListener('drop', handleRootDrop);
      window.removeEventListener('dragend', handleDragReset);
    };
  }, [isActive, currentLang, isCloudPickerOpen, isTextModalOpen, isUrlModalOpen, showQuickChoiceModal]);

  const handleFilesAddedRef = useRef<(fileList: FileList | File[]) => Promise<void>>(async () => {});

  useEffect(() => {
    const onDevInjectFiles = (e: Event) => {
      const files = (e as CustomEvent<{ files?: File[] }>)?.detail?.files;
      if (Array.isArray(files) && files.length > 0) {
        void handleFilesAddedRef.current(files);
      }
    };
    window.addEventListener('clsend-dev-inject-files', onDevInjectFiles);
    return () => window.removeEventListener('clsend-dev-inject-files', onDevInjectFiles);
  }, []);

  // Handle file addition (supports multiple files from local disk with strict security checks)
  const handleFilesAdded = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const validFiles: File[] = [];
    const blockedFiles: string[] = [];

    for (const f of incoming) {
      const sec = inspectFileSecurity(f);
      if (!sec.isSafe) {
        blockedFiles.push(f.name);
        continue;
      }
      if (f.size > MAX_FILE_SIZE) {
        setStatusMessage(pick(
          'Tệp "{name}" ({size}) vượt quá giới hạn tối đa {limit}.',
          'File "{name}" ({size}) exceeds maximum limit of {limit}.',
          '文件 “{name}” ({size}) 超过了最大限制 {limit}。'
        ).replace('{name}', f.name).replace('{size}', formatFileSize(f.size)).replace('{limit}', MAX_FILE_SIZE_LABEL));
      } else {
        validFiles.push(f);
      }
    }

    if (blockedFiles.length > 0) {
      setStatusMessage(pick(
        '🚫 Đã từ chối {count} tệp [{names}] vì chứa định dạng nguy hiểm.',
        '🚫 Rejected {count} file(s) [{names}] due to unsafe file format.',
        '🚫 因包含不安全格式，已拒绝 {count} 个文件 [{names}]。'
      ).replace('{count}', String(blockedFiles.length)).replace('{names}', blockedFiles.slice(0, 2).join(', ')));
    }

    if (validFiles.length === 0) return;

    // Best-effort snapshot (<= 85MB) so queued files survive OS changes, while never blocking FormData fallback
    const prepared = await Promise.all(
      validFiles.map(async (vf) => await tryMaterializeReadableFileSnapshot(vf))
    );
    const readableFiles = prepared.map((p) => p.file);

    if (blockedFiles.length === 0) {
      setStatusMessage(null);
    }

    const newItems: SendFileItem[] = readableFiles.map((file) => ({
      id: `local_${file.name}_${file.size}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: file.name,
      size: file.size,
      type: file.type || 'application/octet-stream',
      file: file,
      isFromCloud: false
    }));

    setSelectedFiles(prev => {
      const existingKeys = new Set(prev.map(p => `${p.name}_${p.size}`));
      const nonDuplicates = newItems.filter(f => !existingKeys.has(`${f.name}_${f.size}`));
      return [...prev, ...nonDuplicates];
    });

    // Generate thumbnails asynchronously in the background so auto-send starts at t=0ms
    void (async () => {
      for (const item of prepared) {
        if (!item.readable) continue;
        const file = item.file;
        if (isImageFile(file)) {
          try {
            const thumb = await generateImageThumbnail(file, 480, 0.75);
            if (thumb) {
              setFileThumbnails(prev => ({ ...prev, [file.name]: thumb }));
            }
          } catch {}
        } else if (isVideoFile(file)) {
          try {
            const thumb = await generateVideoThumbnail(file);
            if (thumb) {
              setFileThumbnails(prev => ({ ...prev, [file.name]: thumb }));
            }
          } catch {}
        }
      }
    })();

    // Tự động gửi ngay lập tức tới thiết bị đã chọn nếu được kích hoạt qua 1-click
    if (pendingAutoSendTargetRef.current) {
      const autoTarget = pendingAutoSendTargetRef.current;
      pendingAutoSendTargetRef.current = null;
      setTimeout(() => {
        sendToPeer(autoTarget, newItems);
      }, 30);
    }
  };
  handleFilesAddedRef.current = handleFilesAdded;

  // Handle files selected from Cloud Drive
  const handleCloudFilesAdded = (chosen: CloudDriveFile[]) => {
    if (!chosen.length) return;

    const newItems: SendFileItem[] = chosen.map((cf) => ({
      id: `cloud_${cf.id}`,
      name: cf.name,
      size: cf.size,
      type: cf.type,
      cloudUrl: cf.url,
      viewUrl: cf.viewUrl,
      thumbnail: cf.thumbnail,
      isFromCloud: true
    }));

    setSelectedFiles(prev => {
      const existingKeys = new Set(prev.map(p => `${p.name}_${p.size}`));
      const nonDuplicates = newItems.filter(f => !existingKeys.has(`${f.name}_${f.size}`));
      return [...prev, ...nonDuplicates];
    });

    const newThumbs: { [fileName: string]: string } = {};
    for (const cf of chosen) {
      if (cf.thumbnail) {
        newThumbs[cf.name] = cf.thumbnail;
      } else if ((isImageFile(cf) || isVideoFile(cf)) && (cf.viewUrl || cf.url)) {
        newThumbs[cf.name] = cf.viewUrl || cf.url;
      }
    }
    setFileThumbnails(prev => ({ ...prev, ...newThumbs }));
    setStatusMessage(pick(
      'Đã thêm {count} tệp từ Kho Cloud vào danh sách gửi.',
      'Added {count} file(s) from Cloud Drive to send list.',
      '已从云盘添加 {count} 个文件到发送列表。'
    ).replace('{count}', String(newItems.length)));
  };

  const handleRemoveFile = (index: number) => {
    playDeleteSound();
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleClearAllFiles = () => {
    playDeleteSound();
    setSelectedFiles([]);
    setFileThumbnails({});
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!isActive || hasBlockingModalOverlay()) return;
    if (!hasDroppablePayload(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!isActive || hasBlockingModalOverlay()) {
      setIsDragOver(false);
      return;
    }
    if (!hasDroppablePayload(e.dataTransfer)) {
      setIsDragOver(false);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesAdded(e.dataTransfer.files);
      return;
    }
    // Support dragging and dropping links (including TeraBox, Google Drive, direct links)
    const droppedUrl = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (droppedUrl && droppedUrl.trim().startsWith('http')) {
      handleUrlAdded(droppedUrl.trim());
    }
  };

  // Handle Paste from Clipboard (Images, Files, TeraBox Links or Text)
  const handlePasteAction = async () => {
    // Check if Clipboard API is supported
    if (!navigator.clipboard) {
      setStatusMessage(pick(
        'ℹ️ Trình duyệt chưa hỗ trợ đọc trực tiếp. Bạn hãy nhấn phím Ctrl + V để dán ngay.',
        'ℹ️ Browser does not support direct clipboard reading. Press Ctrl + V to paste.',
        'ℹ️ 浏览器不支持直接读取剪贴板，请按 Ctrl + V 粘贴。'
      ));
      setTimeout(() => setStatusMessage(null), 4500);
      return;
    }

    try {
      // 1. Try reading rich media (images / files)
      if (navigator.clipboard.read) {
        try {
          const items = await navigator.clipboard.read();
          const files: File[] = [];
          for (const item of items) {
            for (const type of item.types) {
              if (type.startsWith('image/') || type.startsWith('application/')) {
                const blob = await item.getType(type);
                const ext = type.split('/')[1]?.split('+')[0] || 'png';
                const file = new File([blob], `clipboard_${Date.now()}.${ext}`, { type });
                files.push(file);
              }
            }
          }
          if (files.length > 0) {
            handleFilesAdded(files);
            setMode('file');
            setStatusMessage(pick(
              '📋 Đã dán thành công {count} ảnh/tệp từ bộ nhớ tạm!',
              '📋 Successfully pasted {count} image(s)/file(s) from clipboard!',
              '📋 已成功从剪贴板粘贴 {count} 个图片/文件！'
            ).replace('{count}', String(files.length)));
            setTimeout(() => setStatusMessage(null), 3500);
            return;
          }
        } catch (mediaErr: any) {
          console.log('Clipboard rich media read notice:', mediaErr?.message);
        }
      }

      // 2. Try reading plain text / TeraBox link / URLs
      if (navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          const cleanText = text.trim();
          // Detect if pasted text is a TeraBox link or any cloud file link
          const isUrl = /^https?:\/\//i.test(cleanText);
          const isTeraBox = /terabox|1024tera|mirrobox|nephobox|teraboxapp/i.test(cleanText);

          if (isUrl && (isTeraBox || cleanText.includes('/s/'))) {
            handleUrlAdded(cleanText);
            return;
          }

          setTextContent(text);
          setMode('text');
          setStatusMessage(pick(
            '📋 Đã dán thành công nội dung văn bản từ bộ nhớ tạm!',
            '📋 Successfully pasted text content from clipboard!',
            '📋 已成功从剪贴板粘贴文本内容！'
          ));
          setTimeout(() => setStatusMessage(null), 3500);
          return;
        }
      }

      setStatusMessage(pick(
        '⚠️ Bộ nhớ tạm hiện đang trống. Hãy sao chép nội dung rồi nhấn Dán hoặc Ctrl+V.',
        '⚠️ Clipboard is currently empty. Copy some content then click Paste or press Ctrl+V.',
        '⚠️ 剪贴板当前为空，请先复制内容后再点击粘贴或按 Ctrl+V。'
      ));
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      console.warn('Clipboard read permission error:', err);
      // Detailed explanation for why the browser prevented reading
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError' || String(err?.message || '').toLowerCase().includes('denied') || String(err?.message || '').toLowerCase().includes('permission');
      if (isDenied) {
        setStatusMessage(pick(
          '🔒 Trình duyệt đã chặn quyền đọc bộ nhớ tạm. Hãy chọn "Cho phép" (Allow) trên thanh địa chỉ, hoặc bấm Ctrl+V để dán trực tiếp.',
          '🔒 Browser has blocked clipboard access. Please select "Allow" in the address bar, or press Ctrl+V to paste directly.',
          '🔒 浏览器拦截了剪贴板权限。请在地址栏选择“允许”，或直接按 Ctrl+V 粘贴。'
        ));
      } else {
        setStatusMessage(pick(
          '💡 Nhấn phím Ctrl + V (hoặc Cmd + V) trên bàn phím để dán nội dung ngay lập tức.',
          '💡 Press Ctrl + V (or Cmd + V) on your keyboard to paste content immediately.',
          '💡 按键盘上的 Ctrl + V（或 Cmd + V）即可立即粘贴内容。'
        ));
      }
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  // Text Modal Handlers (Nhập tin nhắn modal matching Image 1)
  const handleOpenTextModal = (initialText?: string, targetDevice?: PresenceDevice) => {
    setModalTextValue(initialText !== undefined ? initialText : textContent);
    if (targetDevice) {
      setTargetDeviceForQuickChoice(targetDevice);
    }
    setIsTextModalOpen(true);
  };

  const handleConfirmTextModal = () => {
    const clean = modalTextValue.trim();
    setTextContent(modalTextValue);
    setIsTextModalOpen(false);

    if (targetDeviceForQuickChoice && clean) {
      sendDirectTextToPeer(targetDeviceForQuickChoice, modalTextValue);
      setTargetDeviceForQuickChoice(null);
    } else if (clean) {
      setStatusMessage(pick(
        '✓ Đã chuẩn bị tin nhắn văn bản. Chọn thiết bị bên dưới để gửi!',
        '✓ Text message ready. Select a device below to send!',
        '✓ 文本消息已就绪，请在下方选择设备发送！'
      ));
      setTimeout(() => setStatusMessage(null), 3500);
    }
  };

  // Direct send text to a target peer (WebRTC P2P / LAN first, optional relay fallback)
  const sendDirectTextToPeer = async (target: PresenceDevice, textToSend: string) => {
    if (!currentUser || !textToSend.trim()) return;
    if (blockedSet.has(target.uid)) {
      setStatusMessage(pick('Thiết bị này đang nằm trong danh sách chặn.', 'This device is blocked.', '此设备已被屏蔽。'));
      return;
    }
    const rateCheck = checkOutgoingRateLimit(target.uid);
    if (!rateCheck.allowed) {
      setStatusMessage(
        pick(
          'Bạn đang gửi quá nhanh. Vui lòng đợi {sec}s để tránh spam.',
          'Sending too fast. Please wait {sec}s.',
          '发送过于频繁，请等待 {sec} 秒。'
        ).replace('{sec}', String(rateCheck.waitSeconds))
      );
      return;
    }
    recordOutgoingTransfer(target.uid);

    setSendingTargetId(target.uid);
    setTransferStatus(prev => ({ ...prev, [target.uid]: 'sending' }));
    setStatusMessage(null);
    await yieldToMain();

    try {
      const cleanText = censorProfanity(textToSend.trim()).cleanText;
      const senderDisplay = userProfile?.displayName || currentUser.displayName || pick('Người dùng', 'User', '用户');

      // Strategy 1: Direct WebRTC P2P / LAN DataChannel (0% qua máy chủ), fallback automatically to Online Cloud
      const p2pTextRes = await clsendWebRtcClient.sendTextToPeer({
        text: cleanText,
        targetUid: target.uid,
        targetDeviceId: target.deviceId,
        senderUid: currentUser.uid,
        senderName: senderDisplay,
        senderDevice: settings.deviceName,
      });

      if (p2pTextRes.ok) {
        trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
        if (settings.soundEnabled) {
          playSendSound();
        }
        const routeLabel = p2pTextRes.connectionType === 'lan' ? 'LAN P2P ⚡' : 'P2P Trực tiếp ⚡';
        setTransferStatus(prev => ({ ...prev, [target.uid]: 'success' }));
        setStatusMessage(
          pick(
            `${routeLabel} Đã bắn văn bản tới {device} trong {ms}ms (0% qua máy chủ)!`,
            `${routeLabel} Sent text directly to {device} in {ms}ms (0% server)!`,
            `${routeLabel} 已在 {ms}ms 内直传文本至 {device}！`
          )
            .replace('{device}', target.deviceName)
            .replace('{ms}', String(p2pTextRes.latencyMs ?? 1))
        );
        setTimeout(() => setStatusMessage(null), 3500);
        return;
      }

      if (routeMode !== 'auto') {
        setTransferStatus(prev => ({ ...prev, [target.uid]: 'error' }));
        setStatusMessage(
          routeMode === 'lan_only'
            ? pick(
                'Chế độ Chỉ cục bộ (LAN): Không kết nối được trực tiếp tới thiết bị này trên mạng LAN. Hãy kiểm tra cùng Wi-Fi hoặc chuyển sang Tự động.',
                'Local LAN mode: Could not connect directly over LAN. Check same Wi-Fi or switch to Auto.',
                '仅局域网模式：无法通过局域网直连此设备，请检查同一 Wi-Fi 或切换至自动模式。'
              )
            : pick(
                'Chế độ Chỉ P2P: Không thiết lập được kênh P2P trực tiếp. Đã chặn gửi qua Cloud Relay.',
                'P2P Only mode: Direct P2P channel unavailable. Cloud Relay fallback blocked.',
                '仅 P2P 模式：无法建立 P2P 直连，已阻止通过云端中继发送。'
              )
        );
        return;
      }

      const payload: any = {
        senderId: currentUser.uid,
        senderName: senderDisplay,
        senderDevice: settings.deviceName,
        receiverId: target.uid,
        receiverName: target.displayName || target.deviceName,
        status: 'pending',
        transferMode: 'cloud_relay',
        createdAt: new Date().toISOString(),
        textContent: cleanText
      };
      await addDoc(collection(db, 'transfers'), payload);
      trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});

      if (settings.soundEnabled) {
        playSendSound();
      }

      setTransferStatus(prev => ({ ...prev, [target.uid]: 'success' }));
      setStatusMessage(pick(
        'Đã gửi tin nhắn thành công đến {device}!',
        'Message sent successfully to {device}!',
        '已成功向 {device} 发送消息！'
      ).replace('{device}', target.deviceName));
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err: any) {
      console.error('Send text error:', err);
      setTransferStatus(prev => ({ ...prev, [target.uid]: 'error' }));
      setStatusMessage(pick(
        'Lỗi khi gửi tin nhắn. Vui lòng thử lại.',
        'Error sending message. Please try again.',
        '发送消息失败，请重试。'
      ));
      setTimeout(() => setStatusMessage(null), 4000);
    } finally {
      setSendingTargetId(null);
      setTimeout(() => {
        setTransferStatus(prev => ({ ...prev, [target.uid]: 'idle' }));
      }, 3000);
    }
  };

  // Check if content is ready or open direct file picker for instant 1-click send
  const handleDeviceClick = (target: PresenceDevice) => {
    const hasFiles = selectedFiles.length > 0;
    const hasText = textContent.trim().length > 0;

    if (!hasFiles && !hasText) {
      pendingAutoSendTargetRef.current = target;
      setStatusMessage(pick(
        '📁 Hãy chọn tệp để gửi trực tiếp tới {device}...',
        '📁 Select file to send directly to {device}...',
        '📁 请选择要直接发送到 {device} 的文件...'
      ).replace('{device}', target.deviceName));
      fileInputRef.current?.click();
      return;
    }

    sendToPeer(target);
  };

  // Perform send to target device (files, text, or both)
  const sendToPeer = async (target: PresenceDevice, overrideFiles?: SendFileItem[]) => {
    if (!currentUser) return;
    if (blockedSet.has(target.uid)) {
      setStatusMessage(pick('Thiết bị này đang nằm trong danh sách chặn.', 'This device is blocked.', '此设备已被屏蔽。'));
      return;
    }
    const targetFiles = (overrideFiles && overrideFiles.length > 0) ? overrideFiles : selectedFiles;
    const hasFiles = targetFiles.length > 0;
    const hasText = textContent.trim().length > 0;

    if (!hasFiles && !hasText) {
      setStatusMessage(pick(
        'Vui lòng chọn tệp tin hoặc nhập văn bản cần gửi.',
        'Please select files or enter text to send.',
        '请选择文件或输入要发送的文本。'
      ));
      return;
    }

    const rateCheck = checkOutgoingRateLimit(target.uid);
    if (!rateCheck.allowed) {
      setStatusMessage(
        pick(
          'Bạn đang gửi quá nhanh. Vui lòng đợi {sec}s để tránh spam.',
          'Sending too fast. Please wait {sec}s.',
          '发送过于频繁，请等待 {sec} 秒。'
        ).replace('{sec}', String(rateCheck.waitSeconds))
      );
      return;
    }
    recordOutgoingTransfer(target.uid);

    setSendingTargetId(target.uid);
    setTransferStatus(prev => ({ ...prev, [target.uid]: 'sending' }));
    setStatusMessage(null);
    await yieldToMain();

    try {
      if (hasFiles) {
        const totalFiles = targetFiles.length;
        const filePercents = new Array<number>(totalFiles).fill(0);
        const senderDisplay = userProfile?.displayName || currentUser.displayName || pick('Người dùng', 'User', '用户');

        const refreshBatchProgress = (statusLine: string) => {
          const totalPct = filePercents.reduce((s, n) => s + n, 0) / Math.max(1, totalFiles);
          setUploadProgress(Math.min(99, Math.max(2, Math.round(totalPct))));
          setUploadProgressText(statusLine);
        };

        refreshBatchProgress(
          pick(
            'Đang kết nối truyền tải {total} tệp...',
            'Connecting transfer for {total} file(s)...',
            '正在建立 {total} 个文件的传输连接...'
          ).replace('{total}', String(totalFiles))
        );

        const localEntries: Array<{ origIdx: number; item: SendFileItem; file: File }> = [];
        targetFiles.forEach((item, origIdx) => {
          if (!(item.isFromCloud || item.isUrlLink) && item.file) {
            localEntries.push({ origIdx, item, file: item.file });
          }
        });

        const p2pSucceededIndices = new Set<number>();
        const p2pAuditPromises: Promise<unknown>[] = [];
        const formatSpeed = (bps?: number) => {
          if (!bps || bps <= 0) return '';
          if (bps >= 1024 * 1024) return ` · ${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
          if (bps >= 1024) return ` · ${Math.round(bps / 1024)} KB/s`;
          return ` · ${Math.round(bps)} B/s`;
        };

        // Strategy 1: Single-connection Batch WebRTC P2P DataChannels (LocalSend-speed direct LAN/Direct transfer!)
        if (localEntries.length > 0) {
          const batchOutcome = await clsendWebRtcClient
            .sendFilesBatchToPeer({
              files: localEntries.map((e) => e.file),
              targetUid: target.uid,
              targetDeviceId: target.deviceId,
              senderUid: currentUser.uid,
              senderName: senderDisplay,
              senderDevice: settings.deviceName,
              onFileProgress: (localIdx, pct, speedBps) => {
                const entry = localEntries[localIdx];
                if (!entry) return;
                filePercents[entry.origIdx] = pct;
                refreshBatchProgress(
                  `⚡ LAN/P2P ${entry.origIdx + 1}/${totalFiles}: "${entry.item.name}" (${pct}%)${formatSpeed(speedBps)}...`
                );
              },
              onFileComplete: (localIdx, ok, _reason, connType) => {
                if (!ok) return;
                const entry = localEntries[localIdx];
                if (!entry) return;
                p2pSucceededIndices.add(entry.origIdx);
                filePercents[entry.origIdx] = 100;
                const cachedThumb = fileThumbnails[entry.item.name] || entry.item.thumbnail || '';
                const p2pAuditPromise = (async () => {
                  const safeP2PThumb =
                    cachedThumb && cachedThumb.length < 400000
                      ? cachedThumb
                      : isImageFile(entry.file) && entry.file.size <= 8 * 1024 * 1024
                      ? await Promise.race([
                          generateImageThumbnail(entry.file, 360, 0.72).catch(() => ''),
                          new Promise<string>((r) => setTimeout(() => r(''), 250)),
                        ])
                      : '';
                  await addDoc(collection(db, 'transfers'), {
                    senderId: currentUser.uid,
                    senderName: senderDisplay,
                    senderDevice: settings.deviceName,
                    receiverId: target.uid,
                    receiverName: target.displayName || target.deviceName,
                    status: 'completed',
                    transferMode: 'p2p_webrtc',
                    connectionType: connType || 'unknown',
                    createdAt: new Date().toISOString(),
                    fileName: entry.item.name,
                    fileSize: entry.item.size,
                    fileType: entry.item.type || (isImageFile(entry.item) ? 'image/jpeg' : 'application/octet-stream'),
                    fileUrl: '',
                    fileData: safeP2PThumb && safeP2PThumb.length < 400000 ? safeP2PThumb : '',
                    isTeraBox: false,
                    isUrlLink: false,
                  });
                  trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
                  trackAchievementActivity(currentUser.uid, 'file').catch(() => {});
                })();
                p2pAuditPromises.push(p2pAuditPromise);
              },
            })
            .catch(() => ({ connected: false, results: [] }));

          if (!batchOutcome.connected) {
            for (const e of localEntries) {
              filePercents[e.origIdx] = 0;
            }
          }
        }

        // Strategy 1.5: Direct LAN Agent HTTP push when same device name is discovered on LAN
        const matchingLanAgentPeer = lanPeers.find(
          (lp) => lp.deviceName && target.deviceName && lp.deviceName.toLowerCase() === target.deviceName.toLowerCase()
        );
        if (matchingLanAgentPeer) {
          for (const entry of localEntries) {
            if (p2pSucceededIndices.has(entry.origIdx)) continue;
            const pushed = await sendFileDirectToLanAgentPeer({
              ip: matchingLanAgentPeer.ip,
              port: matchingLanAgentPeer.port,
              file: entry.file,
              senderName: senderDisplay,
              onProgress: (pct) => {
                filePercents[entry.origIdx] = pct;
                refreshBatchProgress(`⚡ LAN HTTP ${entry.origIdx + 1}/${totalFiles}: "${entry.item.name}" (${pct}%)...`);
              },
            });
            if (pushed) {
              p2pSucceededIndices.add(entry.origIdx);
              filePercents[entry.origIdx] = 100;
              trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
              trackAchievementActivity(currentUser.uid, 'file').catch(() => {});
            }
          }
        }

        // Strategy 2: Parallel Cloud Relay & Cloud/URL items (blocked in lan_only / p2p_only modes)
        const remainingIndices = targetFiles
          .map((_, idx) => idx)
          .filter((idx) => !p2pSucceededIndices.has(idx));

        if (remainingIndices.length > 0 && routeMode !== 'auto') {
          setTransferStatus(prev => ({ ...prev, [target.uid]: 'error' }));
          setUploadProgress(null);
          setUploadProgressText(null);
          setStatusMessage(
            routeMode === 'lan_only'
              ? pick(
                  'Chế độ Chỉ cục bộ (LAN): Không kết nối được trực tiếp tới thiết bị cùng Wi-Fi/LAN và không tự đẩy lên Cloud. Chuyển về Tự động để gửi qua Internet.',
                  'Local LAN mode: Direct Wi-Fi/LAN transfer unavailable and Cloud Relay is disabled. Switch to Auto for online transfer.',
                  '仅局域网模式：局域网直传未连接且已禁用云端中继。请切回自动模式以在线发送。'
                )
              : pick(
                  'Chế độ Chỉ P2P: Kết nối P2P trực tiếp không thành công và đã tắt Cloud Relay.',
                  'P2P Only mode: Direct P2P failed and Cloud Relay fallback is disabled.',
                  '仅 P2P 模式：P2P 直传失败且已禁用云端中继。'
                )
          );
          return;
        }

        if (remainingIndices.length > 0) {
          let cursor = 0;
          const isMobileClient = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
          const UPLOAD_CONCURRENCY = Math.min(isMobileClient ? 2 : 3, remainingIndices.length);

          const processCloudIndex = async (i: number) => {
            const item = targetFiles[i];
            const currentNumber = i + 1;
            let fileUrl = '';
            let serverThumbnail = fileThumbnails[item.name] || item.thumbnail || '';

            if ((item.isFromCloud || item.isUrlLink) && item.cloudUrl) {
              fileUrl = item.cloudUrl;
              filePercents[i] = 100;
              refreshBatchProgress(
                pick(
                  'Đã chuẩn bị tệp {source} {current}/{total}: "{name}"...',
                  'Prepared {source} file {current}/{total}: "{name}"...',
                  '已准备好 {source} 文件 {current}/{total}：“{name}”...'
                )
                  .replace('{source}', item.isTeraBox ? 'TeraBox' : pick('Cloud', 'cloud', '云端'))
                  .replace('{current}', String(currentNumber))
                  .replace('{total}', String(totalFiles))
                  .replace('{name}', item.name)
              );
            } else if (item.file) {
              try {
                const uploaded = await uploadFileToServer(
                  item.file,
                  (pct) => {
                    filePercents[i] = pct;
                    refreshBatchProgress(
                      pick(
                        'Đang gửi tệp {current}/{total}: "{name}" ({pct}%)...',
                        'Sending file {current}/{total}: "{name}" ({pct}%)...',
                        '正在发送文件 {current}/{total}：“{name}” ({pct}%)...'
                      )
                        .replace('{current}', String(currentNumber))
                        .replace('{total}', String(totalFiles))
                        .replace('{name}', item.name)
                        .replace('{pct}', String(pct))
                    );
                  },
                  { userId: currentUser.uid, isTemporary: true }
                );
                fileUrl = uploaded.url;
                if (uploaded.thumbnail) {
                  serverThumbnail = uploaded.thumbnail;
                }
              } catch (uploadErr: any) {
                if (uploadErr?.isPolicyError) {
                  setStatusMessage(uploadErr.message);
                  throw uploadErr;
                }
                console.warn(`Server upload notice for ${item.name}, using resilient direct fallback:`, uploadErr);
                const fallback = await createClientFallbackFileInfo(item.file);
                fileUrl = fallback.url || '';
                serverThumbnail = fallback.thumbnail || (isImageFile(item.file) ? fallback.url : '');
              }
            }

            const safeUrl = (fileUrl && fileUrl.length < 700000) ? fileUrl : '';
            const safeData = (serverThumbnail && serverThumbnail.length < 700000) ? serverThumbnail : '';

            if (!safeUrl || !safeUrl.trim()) {
              console.error(`Không thể gửi tệp "${item.name}" do lỗi kết nối lưu trữ.`);
              setStatusMessage(
                pick(
                  'Không thể gửi tệp "{name}" do không thể kết nối lưu trữ lên máy chủ. Vui lòng thử lại.',
                  'Unable to send "{name}" due to storage upload failure. Please try again.',
                  '由于存储上传失败，无法发送 “{name}”，请重试。'
                ).replace('{name}', item.name)
              );
              return;
            }

            filePercents[i] = 100;
            const shouldSetB2Ttl =
              !item.isUrlLink &&
              !item.isTeraBox &&
              !safeUrl.includes('/api/telegram/') &&
              (safeUrl.includes('/api/storage/') || safeUrl.includes('/api/files/'));
            const payload: any = {
              senderId: currentUser.uid,
              senderName: senderDisplay,
              senderDevice: settings.deviceName,
              receiverId: target.uid,
              receiverName: target.displayName || target.deviceName,
              status: 'pending',
              transferMode: 'cloud_relay',
              ...(shouldSetB2Ttl ? { expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() } : {}),
              createdAt: new Date().toISOString(),
              fileName: item.name,
              fileSize: item.size,
              fileType: item.type || (isImageFile(item) ? 'image/jpeg' : 'application/octet-stream'),
              fileUrl: safeUrl,
              fileData: safeData,
              isTeraBox: item.isTeraBox || false,
              isUrlLink: item.isUrlLink || false,
            };

            await addDoc(collection(db, 'transfers'), payload);
            trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
            trackAchievementActivity(currentUser.uid, 'file').catch(() => {});
          };

          const workers = Array.from({ length: UPLOAD_CONCURRENCY }, async () => {
            while (cursor < remainingIndices.length) {
              const idx = remainingIndices[cursor++];
              await processCloudIndex(idx);
            }
          });
          await Promise.all(workers);
        }

        if (p2pAuditPromises.length > 0) {
          await Promise.allSettled(p2pAuditPromises);
        }

        setUploadProgress(100);
        setUploadProgressText(
          pick(
            'Hoàn tất gửi {total} tệp!',
            'Completed sending {total} file(s)!',
            '已完成发送 {total} 个文件！'
          ).replace('{total}', String(totalFiles))
        );
      }

      if (hasText) {
        const cleanText = censorProfanity(textContent.trim()).cleanText;
        const senderDisplay = userProfile?.displayName || currentUser.displayName || pick('Người dùng', 'User', '用户');
        const p2pTextRes = await clsendWebRtcClient.sendTextToPeer({
          text: cleanText,
          targetUid: target.uid,
          targetDeviceId: target.deviceId,
          senderUid: currentUser.uid,
          senderName: senderDisplay,
          senderDevice: settings.deviceName,
        });

        if (p2pTextRes.ok) {
          trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
        } else if (routeMode !== 'auto') {
          setStatusMessage(
            routeMode === 'lan_only'
              ? pick('Chế độ Chỉ LAN: Không thể gửi văn bản vì chưa kết nối trực tiếp cùng mạng.', 'Local LAN mode: Direct text delivery unavailable.', '仅局域网模式：局域网直传文本不可用。')
              : pick('Chế độ Chỉ P2P: Không thể gửi văn bản vì chưa có kênh P2P trực tiếp.', 'P2P Only mode: Direct text delivery unavailable.', '仅 P2P 模式：P2P 直传文本不可用。')
          );
          return;
        } else {
          const payload: any = {
            senderId: currentUser.uid,
            senderName: senderDisplay,
            senderDevice: settings.deviceName,
            receiverId: target.uid,
            receiverName: target.displayName || target.deviceName,
            status: 'pending',
            transferMode: 'cloud_relay',
            createdAt: new Date().toISOString(),
            textContent: cleanText
          };
          await addDoc(collection(db, 'transfers'), payload);
          trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
        }
      }

      if (settings.soundEnabled) {
        playSendSound();
      }

      setTransferStatus(prev => ({ ...prev, [target.uid]: 'success' }));
      const msgDesc = hasFiles && hasText
        ? pick(
            'Đã chuyển thành công {count} tệp & tin nhắn đến {device}!',
            'Transferred {count} file(s) & message to {device} successfully!',
            '已成功向 {device} 传输 {count} 个文件及消息！'
          ).replace('{count}', String(targetFiles.length)).replace('{device}', target.deviceName)
        : hasFiles
        ? pick(
            'Đã chuyển thành công {count} tệp đến {device}!',
            'Transferred {count} file(s) to {device} successfully!',
            '已成功向 {device} 传输 {count} 个文件！'
          ).replace('{count}', String(targetFiles.length)).replace('{device}', target.deviceName)
        : pick(
            'Đã gửi tin nhắn thành công đến {device}!',
            'Message sent to {device} successfully!',
            '已成功向 {device} 发送消息！'
          ).replace('{device}', target.deviceName);
      setStatusMessage(msgDesc);

      // Clear/Reset selection when sent successfully
      setSelectedFiles([]);
      setTextContent('');
      setFileThumbnails({});
      setUploadProgress(null);
      setUploadProgressText(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (imageInputRef.current) imageInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';

      setTimeout(() => {
        setTransferStatus(prev => ({ ...prev, [target.uid]: 'idle' }));
        setSendingTargetId(null);
      }, 3000);
    } catch (error: any) {
      console.error('Send error:', error);
      setTransferStatus(prev => ({ ...prev, [target.uid]: 'error' }));
      setStatusMessage(error?.message || pick(
        'Lỗi khi tải hoặc gửi dữ liệu. Vui lòng thử lại.',
        'Error uploading or sending data. Please try again.',
        '上传或发送数据时出错，请重试。'
      ));
      setSendingTargetId(null);
    }
  };

  const handleDeleteSentItem = async (transferId: string) => {
    playDeleteSound();
    try {
      await deleteDoc(doc(db, 'transfers', transferId));
    } catch (e) {
      console.warn('Failed to delete sent transfer record:', e);
    }
  };

  // Manual Re-scan & Cache Purge:
  // Immediately emits fresh heartbeat, bypasses cache to fetch fresh records directly from server,
  // cleans up dead/stale offline devices, and updates the online list!
  const handleRescan = async () => {
    if (!currentUser || isRescanning) return;
    setIsRescanning(true);

    try {
      // 1. Immediately emit heartbeat for our device
      if (updatePresence) {
        await updatePresence(currentUser.uid, undefined, { force: true });
      }

      // 2. Fetch fresh presence records directly from Firestore Server (bypass client cache)
      const presenceRef = collection(db, 'presence');
      let snap;
      try {
        snap = await getDocsFromServer(presenceRef);
      } catch {
        snap = await getDocs(presenceRef);
      }

      latestPresenceDocsRef.current = snap.docs;
      const currentDevId = getClientDeviceId();
      const { liveDevices, toPurgeDocIds } = processPresenceDocs(snap.docs, currentDevId, currentUser.uid);

      // Await bounded purging of dead records from server on explicit manual rescan only
      if (toPurgeDocIds.length > 0 && !isFirestoreQuotaCooldownActive()) {
        await Promise.all(
          toPurgeDocIds.slice(0, 20).map((id) =>
            deleteDoc(doc(db, 'presence', id)).catch((err) => {
              markFirestoreWriteError(err);
            })
          )
        );
      }

      setOnlineDevices(liveDevices);
      setStatusMessage(
        liveDevices.length > 0
          ? toPurgeDocIds.length > 0
            ? pick(
                'Đã cập nhật: Phát hiện {count} thiết bị đang trực tuyến (đã dọn {cleaned} thiết bị cũ).',
                'Updated: Detected {count} device(s) online (cleaned {cleaned} offline devices).',
                '已更新：检测到 {count} 台设备在线（已清理 {cleaned} 台离线设备）。'
              ).replace('{count}', String(liveDevices.length)).replace('{cleaned}', String(toPurgeDocIds.length))
            : pick(
                'Đã cập nhật: Phát hiện {count} thiết bị đang trực tuyến.',
                'Updated: Detected {count} device(s) online.',
                '已更新：检测到 {count} 台设备在线。'
              ).replace('{count}', String(liveDevices.length))
          : toPurgeDocIds.length > 0
            ? pick(
                'Đã cập nhật: Hiện không có thiết bị nào khác trực tuyến (đã dọn dẹp {cleaned} thiết bị cũ đã tắt).',
                'Updated: No other devices currently online (cleaned {cleaned} offline devices).',
                '已更新：当前没有其他在线设备（已清理 {cleaned} 台离线设备）。'
              ).replace('{cleaned}', String(toPurgeDocIds.length))
            : pick(
                'Đã cập nhật: Hiện không có thiết bị nào khác trực tuyến.',
                'Updated: No other devices currently online.',
                '已更新：当前没有其他在线设备。'
              )
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } catch (err) {
      console.warn('Rescan error:', err);
    } finally {
      setTimeout(() => setIsRescanning(false), 500);
    }
  };

  const renderDeviceIcon = (type: DeviceType) => {
    switch (type) {
      case 'mobile': return <Smartphone className="w-5 h-5" />;
      case 'tablet': return <Tablet className="w-5 h-5" />;
      case 'desktop': return <Monitor className="w-5 h-5" />;
      case 'tv': return <Tv className="w-5 h-5 text-emerald-400" />;
      default: return <Laptop className="w-5 h-5" />;
    }
  };

  const myDeviceId = getClientDeviceId();
  const myConnectCode = myDeviceId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();

  const [isSearchingCode, setIsSearchingCode] = useState(false);

  const CLSEND_DEMO_DEVICE: PresenceDevice = {
    deviceId: 'official_clsend_relay_node',
    uid: 'u_clsend_official',
    connectCode: 'CLSEND',
    displayName: 'CloudSend Official Hub',
    deviceName: 'CloudSend Relay Node',
    deviceType: 'desktop',
    avatarColor: '#10B981',
    status: 'online',
    lastSeen: new Date().toISOString(),
    lastSeenMs: Date.now(),
  };

  // Directly connect to any peer across internet by their 6-digit Connect Code
  const handleDirectCodeConnect = async (codeToSearch?: string) => {
    const rawCode = (codeToSearch || searchQuery).trim().toUpperCase().replace('#', '');
    if (!rawCode || isSearchingCode) return;

    // Check if searching for CLSend / clsend / Clsend or related
    if (rawCode.includes('CLSEND') || rawCode.includes('CLS') || rawCode === 'CL' || rawCode.includes('CLSEND') || rawCode.includes('CLSEND')) {
      setOnlineDevices((prev) => {
        if (prev.some(d => d.connectCode === 'CLSEND')) return prev;
        return [CLSEND_DEMO_DEVICE, ...prev];
      });
      setStatusMessage(pick(
        'Đã kết nối thành công với "CloudSend Official Relay" (Mã #CLSEND)! Nhấn nút "Gửi đến thiết bị này" bên dưới để chuyển tệp.',
        'Connected successfully to "CloudSend Official Relay" (Code #CLSEND)! Click "Send to this device" below to transfer.',
        '已成功连接 “CloudSend Official Relay”（代码 #CLSEND）！点击下方“发送到此设备”即可传输。'
      ));
      setTimeout(() => setStatusMessage(null), 6000);
      setIsSearchingCode(false);
      return;
    }

    setIsSearchingCode(true);

    try {
      const q = query(collection(db, 'presence'), where('connectCode', '==', rawCode));
      let snap;
      try {
        snap = await getDocsFromServer(q);
      } catch {
        snap = await getDocs(q);
      }

      if (snap.empty) {
        setStatusMessage(pick(
          'Không tìm thấy thiết bị nào với mã #{code}. Vui lòng kiểm tra lại mã trên máy người nhận.',
          "No device found with code #{code}. Please check code on receiver's screen.",
          '未找到代码为 #{code} 的设备，请核对接收方屏幕上的代码。'
        ).replace('{code}', rawCode));
        setTimeout(() => setStatusMessage(null), 5000);
      } else {
        const foundDoc = snap.docs[0];
        const data = { id: foundDoc.id, ...foundDoc.data({ serverTimestamps: 'estimate' }) } as unknown as PresenceDevice;
        if (data.deviceId === getClientDeviceId()) {
          setStatusMessage(pick(
            'Đây là mã ghép của chính thiết bị hiện tại của bạn!',
            'This is the pair code of your own current device!',
            '这是您当前设备自身的配对代码！'
          ));
          setTimeout(() => setStatusMessage(null), 4000);
        } else {
          setOnlineDevices((prev) => {
            if (prev.some(d => d.uid === data.uid || (d.deviceId && d.deviceId === data.deviceId))) {
              return prev;
            }
            return [data, ...prev];
          });
          setStatusMessage(pick(
            'Đã kết nối thành công với "{device}" ({name})! Nhấn nút "Gửi đến thiết bị này" bên dưới để chuyển tệp.',
            'Connected successfully to "{device}" ({name})! Click "Send to this device" below to transfer.',
            '已成功连接到 “{device}” ({name})！点击下方“发送到此设备”即可传输。'
          ).replace('{device}', data.deviceName).replace('{name}', data.displayName));
          setTimeout(() => setStatusMessage(null), 6000);
        }
      }
    } catch (e) {
      console.warn('Direct code connect error:', e);
    } finally {
      setIsSearchingCode(false);
    }
  };

  const visibleOnlineDevices = onlineDevices.filter((d) => !blockedSet.has(d.uid));
  const verifiedOnlineCount = visibleOnlineDevices.filter((d) => isDeviceVerified(d)).length;

  const isPeerOnLan = (device: PresenceDevice) => {
    if (isSameNetworkAsClient(device).sameNetwork) return true;
    if (clsendWebRtcClient.getPeerLinkState(device.uid, device.deviceId) === 'ready_lan') return true;
    return lanPeers.some(
      (lp) => lp.deviceName && device.deviceName && lp.deviceName.toLowerCase() === device.deviceName.toLowerCase()
    );
  };

  const filteredDevices = (() => {
    const q = searchQuery.toLowerCase().trim();
    const verifiedScoped = peerFilter === 'verified'
      ? visibleOnlineDevices.filter((d) => isDeviceVerified(d))
      : visibleOnlineDevices;

    const sourceList = routeMode === 'lan_only'
      ? verifiedScoped.filter((d) => isPeerOnLan(d))
      : verifiedScoped;

    const baseFiltered = sourceList.filter(d => 
      d.deviceName.toLowerCase().includes(q) ||
      d.displayName.toLowerCase().includes(q) ||
      (d.connectCode && d.connectCode.toLowerCase().includes(q))
    );

    const sortedBase = [...baseFiltered].sort((a, b) => {
      const aLan = isPeerOnLan(a) ? 1 : 0;
      const bLan = isPeerOnLan(b) ? 1 : 0;
      return bLan - aLan;
    });

    const wantsClsend = q.includes('clsend') || q.includes('cl') || q.includes('cloudsend');
    if (peerFilter !== 'blocked' && routeMode !== 'lan_only' && wantsClsend && !sortedBase.some(d => d.connectCode === 'CLSEND')) {
      return [CLSEND_DEMO_DEVICE, ...sortedBase];
    }
    return sortedBase;
  })();

  const handleCopyMyCode = () => {
    if (!myConnectCode) return;
    navigator.clipboard?.writeText(myConnectCode).catch(() => {});
    setCopiedMyCode(true);
    setTimeout(() => setCopiedMyCode(false), 1800);
  };

  return (
    <div
      ref={sendRootRef}
      className="w-full max-w-6xl 2xl:max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5"
    >
      {/* Compact Device Bar */}
      <div className="clsend-enter bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 overflow-hidden relative"
            style={{ backgroundColor: settings.avatarColor || '#10B981' }}
          >
            {renderDeviceIcon(settings.deviceType)}
            {activeAvatarUrl && (
              <img 
                src={activeAvatarUrl} 
                alt={userProfile?.displayName || currentUser?.displayName || 'Avatar'} 
                width={40}
                height={40}
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover z-10" 
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-bold text-white truncate">
                {settings.deviceName}
              </span>
              <button
                type="button"
                onClick={handleCopyMyCode}
                title={pick('Sao chép mã ghép', 'Copy pair code', '复制配对码')}
                className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer shrink-0"
              >
                <span>#{myConnectCode}</span>
                {copiedMyCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3 opacity-70" />}
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
              <span className="truncate">{userProfile?.displayName || currentUser?.displayName || currentUser?.email?.split('@')[0]}</span>
              <span aria-hidden="true">·</span>
              <span className={currentUser?.uid.startsWith('guest_') ? 'text-slate-400' : 'text-emerald-400'}>
                {currentUser?.uid.startsWith('guest_')
                  ? pick('Khách', 'Guest', '访客')
                  : pick('Đã xác minh', 'Verified', '已验证')}
              </span>
            </div>
          </div>
        </div>

        {/* Route Mode & LAN Turbo Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {Math.max(lanSignaledCount, lanPeers.length) > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 tabular-nums">
              <Zap className="w-3.5 h-3.5" />
              <span>
                {pick('{n} cùng mạng LAN', '{n} on LAN', '{n} 同局域网').replace(
                  '{n}',
                  String(Math.max(lanSignaledCount, lanPeers.length))
                )}
              </span>
            </span>
          )}
          {lanAgentHealth && (
            <span className="inline-flex items-center gap-1.5 text-cyan-300 text-[11px] font-semibold">
              <Wifi className="w-3.5 h-3.5 text-cyan-400" />
              <span>LAN Agent</span>
            </span>
          )}
          <div
            role="group"
            aria-label={pick('Chế độ đường truyền', 'Transfer route mode', '传输路径模式')}
            className="inline-flex items-center gap-0.5 p-1 bg-slate-950/90 border border-slate-800 rounded-xl"
          >
            <button
              type="button"
              onClick={() => handleChangeRouteMode('auto')}
              title={pick('Ưu tiên truyền trực tiếp LAN/P2P, tự động chuyển Online nếu khác mạng', 'Prefer LAN/P2P, fallback to Online Cloud when needed', '优先局域网/P2P直传，跨网自动切换在线')}
              className={`clsend-nav-item px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                routeMode === 'auto' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {pick('Tự động (LAN + Online)', 'Auto (LAN + Online)', '自动 (局域网 + 在线)')}
            </button>
            <button
              type="button"
              onClick={() => handleChangeRouteMode('lan_only')}
              title={pick('Chỉ hiện thiết bị cùng mạng Wi-Fi / LAN và truyền trực tiếp tốc độ tối đa', 'Show same-LAN Wi-Fi devices only for direct high-speed transfer', '仅显示同一 Wi-Fi/局域网设备，高速直传')}
              className={`clsend-nav-item px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                routeMode === 'lan_only' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-cyan-300'
              }`}
            >
              <Wifi className="w-3 h-3" />
              <span>{pick('Chỉ cục bộ (LAN)', 'LAN Only', '仅局域网')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleChangeRouteMode('p2p_only')}
              title={pick('Chỉ truyền trực tiếp ngang hàng P2P, không đẩy tệp qua Cloud Relay', 'Direct P2P only, disable Cloud Relay fallback', '仅 P2P 直传，不经云端中继')}
              className={`clsend-nav-item px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                routeMode === 'p2p_only' ? 'bg-amber-400 text-slate-950 font-bold' : 'text-slate-400 hover:text-amber-300'
              }`}
            >
              <Zap className="w-3 h-3" />
              <span>{pick('Chỉ P2P', 'P2P Only', '仅 P2P')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Content Picker Card */}
      <div style={{ '--stagger-index': 1 } as React.CSSProperties} className="clsend-enter-stagger bg-slate-900 border border-slate-800 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <UploadCloud className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{pick('Nội dung gửi', 'Send content', '发送内容')}</span>
          </h2>

          <div className="flex items-center gap-2">
            {lanAgentHealth && lanAgentHealth.stagedCount > 0 && (
              <button
                type="button"
                disabled={isPullingAgentFiles}
                onClick={async () => {
                  setIsPullingAgentFiles(true);
                  try {
                    const staged = await pullStagedFilesFromLanAgent();
                    if (staged.length > 0) {
                      await handleFilesAdded(staged);
                      setMode('file');
                      setStatusMessage(
                        pick(
                          `⚡ Đã nạp ${staged.length} tệp từ menu chuột phải Windows!`,
                          `⚡ Pulled ${staged.length} file(s) from Windows SendTo!`,
                          `⚡ 已导入 ${staged.length} 个右键发送的文件！`
                        )
                      );
                      setTimeout(() => setStatusMessage(null), 3500);
                    }
                    const refreshed = await probeLocalLanAgent(700, true);
                    setLanAgentHealth(refreshed);
                  } finally {
                    setIsPullingAgentFiles(false);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap cursor-pointer min-h-[36px]"
              >
                <Zap className="w-3.5 h-3.5 text-cyan-400" />
                <span>{pick(`Lấy ${lanAgentHealth.stagedCount} tệp SendTo`, `Pull ${lanAgentHealth.stagedCount} staged`, `导入 ${lanAgentHealth.stagedCount} 个暂存文件`)}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCloudPickerOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-sky-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap cursor-pointer min-h-[36px]"
            >
              <Cloud className="w-3.5 h-3.5 text-sky-400" />
              <span>{t('nav.drive')}</span>
            </button>
          </div>
        </div>

        {/* Unified Content Dropzone / Queue */}
        <div>
          {/* General file input - multiple allowed for any file types */}
          <input
            type="file"
            multiple
            ref={fileInputRef}
            onChange={async (e) => {
              const inputEl = e.currentTarget;
              const picked = inputEl.files ? Array.from(inputEl.files) : [];
              if (picked.length > 0) await handleFilesAdded(picked);
              inputEl.value = '';
            }}
            className="hidden"
          />
          {/* Dedicated image & video picker input - multiple allowed */}
          <input
            type="file"
            multiple
            accept="image/*,video/*,.heic,.heif,.dng,.raw"
            ref={imageInputRef}
            onChange={async (e) => {
              const inputEl = e.currentTarget;
              const picked = inputEl.files ? Array.from(inputEl.files) : [];
              if (picked.length > 0) await handleFilesAdded(picked);
              inputEl.value = '';
            }}
            className="hidden"
          />
          {/* Folder input for full directories */}
          <input
            type="file"
            multiple
            ref={folderInputRef}
            {...({ webkitdirectory: "", directory: "" } as any)}
            onChange={async (e) => {
              const inputEl = e.currentTarget;
              const picked = inputEl.files ? Array.from(inputEl.files) : [];
              if (picked.length > 0) await handleFilesAdded(picked);
              inputEl.value = '';
            }}
            className="hidden"
          />
          {/* Direct Camera input for mobile phones */}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            ref={cameraInputRef}
            onChange={async (e) => {
              const inputEl = e.currentTarget;
              const picked = inputEl.files ? Array.from(inputEl.files) : [];
              if (picked.length > 0) await handleFilesAdded(picked);
              inputEl.value = '';
            }}
            className="hidden"
          />
          
          <div
            id="file-dropzone"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => selectedFiles.length === 0 && !textContent.trim() && fileInputRef.current?.click()}
            className={`border border-dashed rounded-xl p-3 sm:p-3.5 transition-all ${
              isDragOver
                ? 'border-emerald-400 bg-emerald-500/10 scale-[1.005]'
                : (selectedFiles.length > 0 || textContent.trim().length > 0)
                ? 'border-emerald-500/50 bg-emerald-500/5 cursor-default'
                : 'border-slate-700/70 hover:border-emerald-500/40 bg-slate-950/40 hover:bg-slate-950/60 cursor-pointer'
            }`}
          >
            {(selectedFiles.length > 0 || textContent.trim().length > 0) ? (
              <div className="space-y-2.5">
                {/* Header info bar */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                      <Files className="w-3.5 h-3.5" />
                    </div>
                    <div className="text-left">
                      <span className="text-xs sm:text-sm font-bold text-white block">
                        {pick('Đã chọn ', 'Selected ', '已选择 ')}
                        {selectedFiles.length > 0 ? `${selectedFiles.length} ${pick('tệp tin', 'file(s)', '个文件')}` : ''}
                        {selectedFiles.length > 0 && textContent.trim() ? ' & ' : ''}
                        {textContent.trim() ? pick('1 tin nhắn văn bản', '1 text message', '1 条文本消息') : ''}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {selectedFiles.length > 0 && `${pick('Tổng', 'Total', '总计')}: ${formatFileSize(selectedFiles.reduce((acc, f) => acc + f.size, 0))} • `}{pick('Sẵn sàng gửi', 'Ready to send', '准备发送')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center flex-wrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenTextModal(textContent);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all shadow-sm"
                    >
                      <AlignLeft className="w-3 h-3 text-emerald-400" />
                      <span>{textContent.trim() ? pick('Sửa văn bản', 'Edit text', '编辑文本') : pick('Thêm văn bản', 'Add text', '添加文本')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all shadow-sm"
                    >
                      <Plus className="w-3 h-3 text-emerald-400" />
                      <span>{pick('Thêm tệp', 'Add file', '添加文件')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClearAllFiles();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition-all shadow-sm"
                    >
                      <Trash2 className="w-3 h-3 text-rose-400" />
                      <span>{pick('Xóa hết', 'Clear all', '全部清除')}</span>
                    </button>
                  </div>
                </div>

                {/* Text Message Card if text is entered */}
                {textContent.trim().length > 0 && (
                  <div className="p-2.5 sm:p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-left hover:border-slate-700 transition-all space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
                          <AlignLeft className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white block">{pick('Tin nhắn văn bản', 'Text message', '文本消息')}</span>
                          <span className="text-[10px] text-slate-400 block">
                            {textContent.split(/\s+/).filter(Boolean).length} {pick('từ', 'words', '词')} • {textContent.length} {pick('ký tự', 'chars', '字符')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          title={pick('Chỉnh sửa tin nhắn này', 'Edit this message', '编辑此消息')}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenTextModal(textContent);
                          }}
                          className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Edit3 className="w-3 h-3 text-sky-400" />
                          <span>{pick('Sửa', 'Edit', '编辑')}</span>
                        </button>
                        <button
                          type="button"
                          title={pick('Xóa tin nhắn này', 'Delete this message', '删除此消息')}
                          onClick={(e) => {
                            e.stopPropagation();
                            setTextContent('');
                          }}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800/80 text-xs text-slate-200 whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-h-24 overflow-y-auto scrollbar-thin font-mono leading-relaxed">
                      {textContent}
                    </div>

                    {/* Detected links preview */}
                    {extractUrls(textContent).length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                          <Globe className="w-3 h-3" /> Link:
                        </span>
                        {extractUrls(textContent).map((url, idx) => (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200 underline font-semibold max-w-[200px] truncate"
                          >
                            <span>{url}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Files List / Cards */}
                {selectedFiles.length > 0 && (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 scrollbar-thin">
                    {selectedFiles.map((file, idx) => {
                      const isImg = isImageFile(file);
                      const isVid = isVideoFile(file);
                      const thumb = fileThumbnails[file.name];

                      return (
                        <div
                          key={`${file.name}_${file.size}_${idx}`}
                          style={{ '--stagger-index': idx } as React.CSSProperties}
                          className="clsend-enter-stagger flex items-center justify-between gap-2.5 p-2 rounded-xl bg-slate-900/90 border border-slate-800 text-left hover:border-slate-700 transition-all"
                        >
                          <div
                            onClick={(e) => {
                              if (!isImg && !isVid) return;
                              e.stopPropagation();
                              if (isImg) {
                                const imgTarget = thumb || file.viewUrl || file.cloudUrl || '';
                                if (imgTarget) setViewingImage(imgTarget);
                              } else if (isVid) {
                                setViewingVideo(file);
                              }
                            }}
                            className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                              (isImg && (thumb || file.viewUrl || file.cloudUrl)) || isVid ? 'cursor-pointer' : ''
                            }`}
                          >
                            {isImg ? (
                              <div
                                className="relative group w-10 h-10 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 shrink-0"
                              >
                                {thumb ? (
                                  <img src={thumb} alt={file.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center bg-slate-800 text-emerald-400">
                                    <ImageIcon className="w-4 h-4" />
                                  </div>
                                )}
                                {thumb && (
                                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                    <Eye className="w-3 h-3 text-white" />
                                  </div>
                                )}
                              </div>
                            ) : isVid ? (
                              <div
                                className="relative group w-10 h-10 rounded-lg overflow-hidden border border-emerald-500/50 bg-black shrink-0 shadow-xs flex items-center justify-center active:scale-95 transition-transform"
                                title={pick('Bấm để xem video', 'Click to preview video', '点击预览视频')}
                              >
                                {thumb ? (
                                  <img src={thumb} alt={file.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center bg-slate-950 text-emerald-400">
                                    <Film className="w-5 h-5" />
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-black/40 group-hover:bg-emerald-950/60 flex items-center justify-center transition-all">
                                  <div className="w-5 h-5 rounded-full bg-emerald-500/90 text-slate-950 flex items-center justify-center shadow-md">
                                    <Play className="w-2.5 h-2.5 fill-slate-950 ml-0.5" />
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <FileDocIcon fileName={file.name} mimeType={file.type} size="sm" />
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-white block truncate max-w-[180px] sm:max-w-md">
                                  {file.name}
                                </span>
                                {file.isTeraBox ? (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/40 font-bold inline-flex items-center gap-1 shrink-0">
                                    <HardDrive className="w-2.5 h-2.5 text-blue-400" /> TeraBox 1TB
                                  </span>
                                ) : file.isFromCloud ? (
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 font-semibold inline-flex items-center gap-0.5 shrink-0">
                                    <Cloud className="w-2.5 h-2.5" /> Cloud
                                  </span>
                                ) : file.isUrlLink ? (
                                  <span className="text-[9px] px-1 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold inline-flex items-center gap-0.5 shrink-0">
                                    <LinkIcon className="w-2.5 h-2.5" /> Link
                                  </span>
                                ) : null}
                              </div>
                              <span className="text-[10px] text-slate-400 block">
                                {file.isTeraBox ? pick('Liên kết tệp đám mây TeraBox', 'TeraBox Cloud File Link', 'TeraBox 云盘文件链接') : file.isUrlLink ? pick('Liên kết trực tiếp', 'Direct Link', '直链') : `${formatFileSize(file.size)} • ${getDocumentTypeInfo(file.name, file.type, currentLang).label}`}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            title={pick('Xóa tệp này', 'Remove this file', '移除此文件')}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveFile(idx);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs text-emerald-400 font-medium text-center pt-0.5">
                  {pick('Chọn thiết bị bên dưới để gửi', 'Select a device below to send', '在下方选择设备即可发送')}
                </p>
              </div>
            ) : (
              /* Clean 4-tile quick picker with minimal labels */
              <div className="py-1 space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    id="pick-file-btn"
                    type="button"
                    style={{ '--stagger-index': 0 } as React.CSSProperties}
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="clsend-btn-pop clsend-card-interactive min-h-[68px] p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 flex items-center justify-center gap-2.5 cursor-pointer select-none group focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:outline-none"
                  >
                    <FileText className="w-5 h-5 text-emerald-400 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                    <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {t('send.file')}
                    </span>
                  </button>

                  <button
                    id="pick-folder-btn"
                    type="button"
                    style={{ '--stagger-index': 1 } as React.CSSProperties}
                    onClick={(e) => {
                      e.stopPropagation();
                      folderInputRef.current?.click();
                    }}
                    className="clsend-btn-pop clsend-card-interactive min-h-[68px] p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/50 flex items-center justify-center gap-2.5 cursor-pointer select-none group focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none"
                  >
                    <Folder className="w-5 h-5 text-amber-400 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                    <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {t('send.folder')}
                    </span>
                  </button>

                  <button
                    id="pick-text-btn"
                    type="button"
                    style={{ '--stagger-index': 2 } as React.CSSProperties}
                    onClick={(e) => {
                      e.stopPropagation();
                      startTransition(() => {
                        handleOpenTextModal();
                      });
                    }}
                    className="clsend-btn-pop clsend-card-interactive min-h-[68px] p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-sky-500/50 flex items-center justify-center gap-2.5 cursor-pointer select-none group focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none"
                  >
                    <AlignLeft className="w-5 h-5 text-sky-400 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                    <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {t('send.text')}
                    </span>
                  </button>

                  <button
                    id="pick-paste-btn"
                    type="button"
                    style={{ '--stagger-index': 3 } as React.CSSProperties}
                    onClick={(e) => {
                      e.stopPropagation();
                      startTransition(() => {
                        handlePasteAction();
                      });
                    }}
                    className="clsend-btn-pop clsend-card-interactive min-h-[68px] p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-teal-500/50 flex items-center justify-center gap-2.5 cursor-pointer select-none group focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:outline-none"
                  >
                    <Clipboard className="w-5 h-5 text-teal-400 shrink-0 transition-transform duration-150 group-hover:scale-110" />
                    <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {t('send.paste')}
                    </span>
                  </button>
                </div>

                <div className="hidden sm:flex items-center justify-between text-[11px] text-slate-500 px-1">
                  <span>{pick('Kéo thả tệp hoặc nhấn Ctrl+V', 'Drop files or press Ctrl+V', '拖放文件或按 Ctrl+V')}</span>
                  <span>{pick('Hỗ trợ gửi mọi định dạng tệp (.apk, .exe, .zip, media...)', 'Supports all file formats (.apk, .exe, .zip, media...)', '支持发送所有文件格式（.apk、.exe、.zip、媒体等）')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Upload Progress Bar */}
          {uploadProgress !== null && (
            <div className="mt-3 p-3 bg-slate-950/80 border border-emerald-500/40 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-emerald-400 font-semibold flex items-center gap-1.5 truncate">
                  <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{uploadProgressText || pick('Đang tải tệp...', 'Uploading...', '正在上传...')}</span>
                </span>
                <span className="text-white font-mono tabular-nums font-bold shrink-0">{uploadProgress}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-emerald-500 transition-all duration-200 rounded-full"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Status notice */}
        {statusMessage && (
          <div className={`mt-3 px-3 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
            statusMessage.includes('🚫') || statusMessage.includes('⚠️') || statusMessage.includes('chặn')
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}>
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Target Devices Section */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <h2 className="text-base font-bold text-white flex items-center gap-2 whitespace-nowrap">
              <Globe className="w-4 h-4 text-teal-400 shrink-0" />
              <span>{pick('Thiết bị', 'Devices', '设备')}</span>
              <span className="text-xs font-mono tabular-nums text-slate-400 font-medium">
                {visibleOnlineDevices.length}
              </span>
            </h2>

            {/* Segmented Filter: All / Verified / Blocked */}
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setPeerFilter('all')}
                className={`clsend-nav-item px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  peerFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {pick('Tất cả', 'All', '全部')}
              </button>
              <button
                type="button"
                onClick={() => setPeerFilter('verified')}
                className={`clsend-nav-item px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                  peerFilter === 'verified' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{pick('Xác minh', 'Verified', '已验证')}</span>
                <span className="tabular-nums opacity-75">{verifiedOnlineCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setPeerFilter('blocked')}
                className={`clsend-nav-item px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                  peerFilter === 'blocked' ? 'bg-rose-500/20 text-rose-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{pick('Đã chặn', 'Blocked', '已屏蔽')}</span>
                {blockedPeers.length > 0 && <span className="tabular-nums opacity-75">{blockedPeers.length}</span>}
              </button>
            </div>
          </div>

          {/* Search bar & Refresh */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <button
              type="button"
              style={{ '--stagger-index': 4 } as React.CSSProperties}
              onClick={handleRescan}
              disabled={isRescanning}
              title={t('send.rescan')}
              className="clsend-btn-pop clsend-chip-interactive px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-emerald-400 text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRescanning ? 'animate-spin text-emerald-400' : ''}`} />
              <span className="hidden sm:inline">{t('send.rescan')}</span>
            </button>
            <div style={{ '--stagger-index': 5 } as React.CSSProperties} className="clsend-field-enter relative flex-1 md:w-64 flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery.trim().length >= 4) {
                      e.preventDefault();
                      handleDirectCodeConnect();
                    }
                  }}
                  placeholder={pick('Tên hoặc mã #...', 'Name or #code...', '名称或配对码...')}
                  className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
              {searchQuery.trim().length >= 4 && (
                <button
                  type="button"
                  onClick={() => handleDirectCodeConnect()}
                  disabled={isSearchingCode}
                  className="clsend-btn-pop clsend-chip-interactive px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSearchingCode ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
                  <span>{pick('Kết nối', 'Connect', '连接')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Blocked Peers Management Tab */}
        <div key={peerFilter} className="clsend-enter">
        {peerFilter === 'blocked' ? (
          blockedPeers.length === 0 ? (
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="text-sm font-semibold text-white">{pick('Chưa chặn thiết bị nào', 'No blocked devices', '暂无已屏蔽设备')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {blockedPeers.map((bp) => (
                <div
                  key={bp.uid}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{bp.deviceName || bp.name}</p>
                    <p className="text-xs text-slate-400 truncate">{bp.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      unblockPeer(bp.uid);
                      setStatusMessage(pick('Đã bỏ chặn "{name}".', 'Unblocked "{name}".', '已取消屏蔽 “{name}”。').replace('{name}', bp.deviceName || bp.name));
                      setTimeout(() => setStatusMessage(null), 2500);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-500/20 text-slate-200 hover:text-emerald-300 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{pick('Bỏ chặn', 'Unblock', '取消屏蔽')}</span>
                  </button>
                </div>
              ))}
            </div>
          )
        ) : filteredDevices.length === 0 ? (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center space-y-2.5">
            {routeMode === 'lan_only' ? (
              <>
                <Wifi className="w-8 h-8 text-cyan-400 mx-auto" />
                <h3 className="text-sm font-semibold text-white">
                  {pick('Chưa thấy thiết bị cùng mạng Wi-Fi / LAN', 'No devices detected on same Wi-Fi / LAN', '未检测到同一 Wi-Fi/局域网设备')}
                </h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {pick(
                    'Đảm bảo cả hai máy đang dùng chung mạng Wi-Fi / LAN, hoặc chuyển sang chế độ Tự động để truyền qua Online.',
                    'Make sure both devices share the same Wi-Fi / LAN, or switch to Auto to send over Online.',
                    '请确保两台设备连接到同一 Wi-Fi/局域网，或切换回自动模式进行在线传输。'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => handleChangeRouteMode('auto')}
                  className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{pick('Chuyển sang Tự động (LAN + Online)', 'Switch to Auto (LAN + Online)', '切换到自动模式')}</span>
                </button>
              </>
            ) : (
              <>
                <Radio className="w-8 h-8 text-slate-500 mx-auto" />
                <h3 className="text-sm font-semibold text-white">
                  {peerFilter === 'verified'
                    ? pick('Chưa thấy thiết bị đã xác minh', 'No verified devices online', '暂无已验证设备在线')
                    : pick('Đang dò thiết bị...', 'Scanning devices...', '正在搜索设备...')}
                </h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {pick('Mở ClSend trên máy khác hoặc nhập mã 6 ký tự ở ô tìm kiếm.', 'Open ClSend on another device or enter a 6-digit code.', '在其他设备上打开 ClSend 或输入 6 位配对码。')}
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredDevices.map((device, deviceIdx) => {
              const status = transferStatus[device.uid] || 'idle';
              const isSendingToThis = sendingTargetId === device.uid;
              const verified = isDeviceVerified(device);
              const guest = isDeviceGuest(device);
              const sameNetInfo = isSameNetworkAsClient(device);
              const warmState: PeerWarmState =
                p2pWarmTick >= 0 ? clsendWebRtcClient.getPeerLinkState(device.uid, device.deviceId) : 'idle';

              return (
                <div
                  key={device.uid}
                  id={`peer-card-${device.uid}`}
                  style={{ '--stagger-index': deviceIdx } as React.CSSProperties}
                  className={`clsend-enter-stagger clsend-card-interactive bg-slate-900 border ${
                    sameNetInfo.sameNetwork ? 'border-emerald-500/40' : 'border-slate-800'
                  } hover:border-emerald-500/60 rounded-2xl p-4 flex flex-col justify-between gap-3.5 group`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0 overflow-hidden relative"
                        style={{ backgroundColor: device.avatarColor || '#10B981' }}
                      >
                        {renderDeviceIcon(device.deviceType)}
                        {sanitizeSocialAvatarUrl(device.customAvatarUrl) && (
                          <img 
                            src={sanitizeSocialAvatarUrl(device.customAvatarUrl)} 
                            alt={device.displayName || 'Device'} 
                            width={44}
                            height={44}
                            loading="lazy"
                            decoding="async"
                            className="absolute inset-0 w-full h-full object-cover z-10" 
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <h4 className="text-sm font-bold text-white truncate">
                            {device.deviceName}
                          </h4>
                          {verified ? (
                            <span
                              title={pick('Tài khoản đã xác minh', 'Verified account', '已验证账号')}
                              className="text-emerald-400 shrink-0 inline-flex items-center"
                            >
                              <ShieldCheck className="w-4 h-4" />
                            </span>
                          ) : (
                            <span
                              title={pick('Tài khoản khách chưa xác minh', 'Unverified guest', '未验证访客')}
                              className="text-amber-400/80 shrink-0 inline-flex items-center"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                            </span>
                          )}
                          {(warmState === 'ready_lan' || sameNetInfo.sameNetwork) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                              <Zap className="w-2.5 h-2.5 text-emerald-400" />
                              {warmState === 'ready_lan'
                                ? pick('LAN Sẵn sàng', 'LAN Ready', 'LAN 就绪')
                                : pick('Cùng mạng LAN', 'Same LAN', '同一局域网')}
                            </span>
                          )}
                          {warmState === 'ready_p2p' && !sameNetInfo.sameNetwork && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                              <Zap className="w-2.5 h-2.5 text-sky-400" />
                              {pick('P2P Sẵn sàng', 'P2P Ready', 'P2P 就绪')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate mt-0.5">
                          <span className="truncate">{device.displayName}</span>
                          {device.connectCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-slate-300">#{device.connectCode}</span>
                            </>
                          )}
                          {guest && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-400/90 shrink-0">{pick('Khách', 'Guest', '访客')}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {device.uid !== 'u_clsend_official' && (
                      <button
                        type="button"
                        onClick={() => {
                          blockPeer({
                            uid: device.uid,
                            name: device.displayName,
                            deviceName: device.deviceName,
                          });
                          setStatusMessage(
                            pick(
                              'Đã chặn "{name}". Bạn có thể bỏ chặn ở mục Đã chặn.',
                              'Blocked "{name}". Unblock anytime in Blocked tab.',
                              '已屏蔽 “{name}”，可随时在已屏蔽列表中解除。'
                            ).replace('{name}', device.deviceName)
                          );
                          setTimeout(() => setStatusMessage(null), 3500);
                        }}
                        title={pick('Chặn thiết bị này', 'Block this device', '屏蔽此设备')}
                        className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Primary Send & Call Actions */}
                  <div className="flex items-center gap-2">
                    <button
                      id={`send-to-${device.uid}`}
                      type="button"
                      disabled={isSendingToThis}
                      onClick={() => handleDeviceClick(device)}
                      className={`flex-1 min-h-[40px] py-2 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 select-none transition-colors cursor-pointer whitespace-nowrap ${
                        status === 'success'
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : status === 'error'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-[0.99]'
                      }`}
                    >
                      {status === 'sending' ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>{pick('Đang gửi...', 'Sending...', '发送中...')}</span>
                        </>
                      ) : status === 'success' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{pick('Đã gửi', 'Sent', '已发送')}</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>{pick('Gửi', 'Send', '发送')}</span>
                        </>
                      )}
                    </button>

                    {device.uid !== 'u_clsend_official' && device.uid !== currentUser?.uid && (
                      <>
                        <button
                          type="button"
                          disabled={callStatus !== 'idle'}
                          onClick={(e) => {
                            e.stopPropagation();
                            void startCall({
                              targetUid: device.uid,
                              targetDeviceId: device.deviceId,
                              displayName: device.displayName || device.deviceName,
                              avatarUrl: sanitizeSocialAvatarUrl(device.customAvatarUrl) || null,
                              avatarColor: device.avatarColor,
                              deviceName: device.deviceName,
                              callType: 'audio',
                            });
                          }}
                          title={pick('Gọi thoại tới thiết bị này', 'Voice call this device', '语音呼叫此设备')}
                          className="clsend-chip-interactive w-10 h-[40px] rounded-xl bg-slate-800 hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-500/50 text-emerald-400 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={callStatus !== 'idle'}
                          onClick={(e) => {
                            e.stopPropagation();
                            void startCall({
                              targetUid: device.uid,
                              targetDeviceId: device.deviceId,
                              displayName: device.displayName || device.deviceName,
                              avatarUrl: sanitizeSocialAvatarUrl(device.customAvatarUrl) || null,
                              avatarColor: device.avatarColor,
                              deviceName: device.deviceName,
                              callType: 'video',
                            });
                          }}
                          title={pick('Gọi video tới thiết bị này', 'Video call this device', '视频呼叫此设备')}
                          className="clsend-chip-interactive w-10 h-[40px] rounded-xl bg-slate-800 hover:bg-sky-500/20 border border-slate-700 hover:border-sky-500/50 text-sky-400 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          <Video className="w-4 h-4" />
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

      {/* Sent History (Compact rows) */}
      {sentTransfers.length > 0 && (
        <div className="space-y-3 pt-4 border-t border-slate-800/60">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-400" />
              <span>{pick('Đã gửi gần đây', 'Recent sent', '最近发送')}</span>
              <span className="text-xs font-mono tabular-nums text-slate-400 font-normal">{sentTransfers.length}</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {sentTransfers.map((item) => {
              const isImage = item.fileType?.startsWith('image/') && !!item.fileData;

              return (
                <div
                  key={item.id}
                  className="clsend-card-interactive bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isImage ? (
                      <div 
                        onClick={() => setViewingImage(item.fileData)}
                        className="relative group cursor-pointer w-10 h-10 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 shrink-0"
                      >
                        <img src={item.fileData} alt={item.fileName} className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
                        {item.fileName ? <FileText className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-teal-400" />}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">
                        {item.fileName ? (
                          <span>{item.fileName}</span>
                        ) : item.textContent ? (
                          renderClickableText(item.textContent, true, 'text-emerald-300 underline font-semibold hover:text-white inline-flex items-center gap-1')
                        ) : (
                          pick('Tệp tin', 'File', '文件')
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate mt-0.5 tabular-nums">
                        <span className="truncate text-slate-300">{item.receiverName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <span aria-hidden="true">·</span>
                        <span className={
                          item.status === 'completed'
                            ? 'text-emerald-400'
                            : item.status === 'declined'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                        }>
                          {item.status === 'completed'
                            ? pick('Đã nhận', 'Received', '已接收')
                            : item.status === 'declined'
                            ? pick('Từ chối', 'Declined', '已拒绝')
                            : pick('Chờ', 'Pending', '等待')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    title={pick('Xóa', 'Delete', '删除')}
                    onClick={() => handleDeleteSentItem(item.id)}
                    className="p-2 rounded-lg text-slate-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <footer className="mt-4 pt-3 border-t border-slate-800/60 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
        <a href="/privacy.html" className="hover:text-emerald-400 transition-colors">
          {pick('Chính sách bảo mật (Privacy Policy)', 'Privacy Policy', '隐私政策')}
        </a>
        <span aria-hidden="true">•</span>
        <a href="/?page=rules" className="hover:text-emerald-400 transition-colors">
          {pick('Điều khoản dịch vụ', 'Terms of Service', '服务条款')}
        </a>
        <span aria-hidden="true">•</span>
        <a href="/?page=landing" className="hover:text-emerald-400 transition-colors">
          {pick('Giới thiệu ClSend', 'About ClSend', '关于 ClSend')}
        </a>
      </footer>

      <SendModals
        isCloudPickerOpen={isCloudPickerOpen}
        onCloseCloudPicker={() => setIsCloudPickerOpen(false)}
        onCloudFilesAdded={handleCloudFilesAdded}
        selectedFiles={selectedFiles}
        viewingImage={viewingImage}
        onCloseViewingImage={() => setViewingImage(null)}
        viewingVideo={viewingVideo}
        onCloseViewingVideo={() => setViewingVideo(null)}
        showQuickChoiceModal={showQuickChoiceModal}
        targetDeviceForQuickChoice={targetDeviceForQuickChoice}
        onCloseQuickChoice={() => {
          setShowQuickChoiceModal(false);
          setTargetDeviceForQuickChoice(null);
        }}
        fileInputRef={fileInputRef}
        folderInputRef={folderInputRef}
        onOpenTextModal={handleOpenTextModal}
        onPasteAction={handlePasteAction}
        onOpenCloudPicker={() => setIsCloudPickerOpen(true)}
        isUrlModalOpen={isUrlModalOpen}
        onCloseUrlModal={() => setIsUrlModalOpen(false)}
        urlModalValue={urlModalValue}
        onChangeUrlModalValue={setUrlModalValue}
        urlCustomName={urlCustomName}
        onChangeUrlCustomName={setUrlCustomName}
        onUrlAdded={handleUrlAdded}
        isTextModalOpen={isTextModalOpen}
        onCloseTextModal={() => {
          setIsTextModalOpen(false);
          setTargetDeviceForQuickChoice(null);
        }}
        modalTextValue={modalTextValue}
        onChangeModalTextValue={setModalTextValue}
        onConfirmTextModal={handleConfirmTextModal}
      />
    </div>
  );
};

export const SendView = React.memo(SendViewComponent);
