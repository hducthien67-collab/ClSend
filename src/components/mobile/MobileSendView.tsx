import React, { useState, useEffect, useRef } from 'react';
import { yieldToMain } from '../../utils/scheduler';
import { useAuth, getClientDeviceId } from '../../context/AuthContext';
import { db } from '../../supabase/config';
import { 
  collection, 
  query, 
  onSnapshot, 
  addDoc, 
  doc, 
  getDoc, 
  deleteDoc 
} from '../../supabase/firestoreCompat';
import { PresenceDevice, DirectTransfer } from '../../types';
import { PRESENCE_TTL_MS } from '../../utils/presence';
import { 
  Camera, 
  Image as ImageIcon, 
  FileText, 
  AlignLeft, 
  Clipboard, 
  Cloud, 
  Smartphone, 
  Laptop, 
  Monitor, 
  Tv, 
  Send, 
  Search, 
  Loader2, 
  CheckCircle2, 
  AlertCircle, 
  X, 
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  Ban,
  Unlock,
  RefreshCw,
  Share2,
  Zap,
  Phone,
  Video,
  Wifi,
  Globe
} from 'lucide-react';
import { useCall } from '../../context/CallContext';
import { MobileBottomSheet } from './MobileBottomSheet';
import { uploadFileToServer, ensureReadableFileSnapshot, isImageFile, isVideoFile, generateImageThumbnail, generateVideoThumbnail, createClientFallbackFileInfo } from '../../utils/fileUpload';
import { inspectFileSecurity } from '../../utils/fileSecurity';
import { trackAchievementActivity } from '../../utils/achievements';
import {
  usePeerSafety,
  isDeviceVerified,
  isDeviceGuest,
  checkOutgoingRateLimit,
  recordOutgoingTransfer,
} from '../../utils/peerSafety';
import { CloudDrivePickerModal } from '../CloudDrivePickerModal';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { clsendWebRtcClient, PeerWarmState } from '../../utils/webrtcP2P';
import { getClientNetworkFingerprint, isSameNetworkAsClient } from '../../utils/networkContext';

export const MobileSendView: React.FC = () => {
  const { currentUser, userProfile, settings } = useAuth();
  const { startCall, callStatus } = useCall();
  const { t, currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const { blockedPeers, blockedSet, blockPeer, unblockPeer } = usePeerSafety();
  const [onlineDevices, setOnlineDevices] = useState<PresenceDevice[]>([]);
  const [searchFilter, setSearchFilter] = useState('');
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
  const [networkReady, setNetworkReady] = useState(false);
  const [p2pWarmTick, setP2pWarmTick] = useState(0);
  const [selectedTargetDevice, setSelectedTargetDevice] = useState<PresenceDevice | null>(null);
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [isSelectDeviceSheetOpen, setIsSelectDeviceSheetOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[] | null>(null);
  const [isTextSheetOpen, setIsTextSheetOpen] = useState(false);
  const [textMessage, setTextMessage] = useState('');
  const [isCloudPickerOpen, setIsCloudPickerOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendProgress, setSendProgress] = useState<number | null>(null);
  const [sendSpeedText, setSendSpeedText] = useState<string>('');
  const [statusToast, setStatusToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [manualCode, setManualCode] = useState('');

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    getClientNetworkFingerprint().then(() => {
      if (!cancelled) setNetworkReady(true);
    });
    const unsubStatus = clsendWebRtcClient.onStatusChange(() => {
      setP2pWarmTick((n) => n + 1);
    });
    return () => {
      cancelled = true;
      unsubStatus();
    };
  }, []);

  useEffect(() => {
    const handleShareTarget = (e: Event) => {
      const detail = (e as CustomEvent<{ files?: File[]; text?: string }>).detail || {};
      if (detail.files && detail.files.length > 0) {
        setPendingFiles(detail.files);
        setIsSelectDeviceSheetOpen(true);
        showToast(
          pick(
            `⚡ Đã nhận ${detail.files.length} tệp chia sẻ. Chọn thiết bị để gửi ngay!`,
            `⚡ Received ${detail.files.length} shared file(s). Pick a device!`,
            `⚡ 已接收 ${detail.files.length} 个分享文件，请选择接收设备！`
          ),
          'info'
        );
      } else if (detail.text && detail.text.trim()) {
        setTextMessage(detail.text.trim());
        setIsSelectDeviceSheetOpen(true);
        showToast(
          pick('⚡ Đã nhận văn bản chia sẻ. Chọn thiết bị nhận!', '⚡ Received shared text. Pick a target device!', '⚡ 已接收分享文本，请选择设备！'),
          'info'
        );
      }
    };
    window.addEventListener('clsend:share-target-received', handleShareTarget);
    return () => window.removeEventListener('clsend:share-target-received', handleShareTarget);
  }, [currentLang]);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setStatusToast({ type, text });
    setTimeout(() => {
      setStatusToast(null);
    }, 3500);
  };

  // Real-time listener for online presence across the network
  useEffect(() => {
    if (!currentUser) return;
    const currentDevId = getClientDeviceId();
    const presenceRef = collection(db, 'presence');

    const unsubscribe = onSnapshot(presenceRef, (snapshot) => {
      const now = Date.now();
      const deviceMap = new Map<string, PresenceDevice & { id: string; peerTime: number }>();

      snapshot.docs.forEach((docSnap) => {
        const data = { id: docSnap.id, ...docSnap.data() } as PresenceDevice & { id: string };

        // Ignore self device
        if (data.deviceId && data.deviceId === currentDevId) return;
        if (!data.deviceId && data.uid === currentUser.uid) return;
        if (data.status === 'offline') return;

        const peerTime = data.lastSeenServer?.toMillis?.() || 
          (data.lastSeenServer?.seconds ? data.lastSeenServer.seconds * 1000 : 0) || 
          data.lastSeenMs || 0;

        // Thời gian sống của thiết bị là 30 giây (30.000ms)
        // Sau 30 giây nếu client không có phản hồi thì coi là ngủ / offline
        if (peerTime && Math.abs(now - peerTime) > PRESENCE_TTL_MS) return;

        const key = data.deviceId || data.uid;
        deviceMap.set(key, { ...data, peerTime });
      });

      const list: PresenceDevice[] = [];
      deviceMap.forEach((dev) => list.push(dev));
      setOnlineDevices(list);
    }, (err) => {
      console.warn('MobileSendView presence listener notice:', err);
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  // Auto-warm top 2 same-network peers for zero-delay LAN sends
  useEffect(() => {
    if (!currentUser || onlineDevices.length === 0) return;
    const sameNet = onlineDevices
      .filter((d) => !blockedSet.has(d.uid) && d.uid !== 'u_clsend_official' && isSameNetworkAsClient(d).sameNetwork)
      .slice(0, 2);
    sameNet.forEach((d) => {
      clsendWebRtcClient.warmPeerConnection(d.uid, d.deviceId);
    });
  }, [currentUser?.uid, onlineDevices, networkReady]);

  // Handle Send File to target device
  const handleSendFiles = async (files: FileList | File[] | null, targetDev?: PresenceDevice | null) => {
    const target = targetDev || selectedTargetDevice;
    if (!files || files.length === 0 || !target || !currentUser) {
      showToast(t('mobile_send.select_device_error'), 'error');
      return;
    }

    if (blockedSet.has(target.uid)) {
      showToast(pick('Thiết bị này đang bị chặn.', 'This device is blocked.', '此设备已被屏蔽。'), 'error');
      return;
    }

    const incoming = Array.from(files);
    const safeFiles: File[] = [];
    const blockedNames: string[] = [];
    for (const f of incoming) {
      const sec = inspectFileSecurity(f);
      if (!sec.isSafe) {
        blockedNames.push(f.name);
      } else {
        safeFiles.push(f);
      }
    }

    if (blockedNames.length > 0) {
      showToast(
        pick(
          '🚫 Đã chặn tệp nguy hiểm: {names}',
          '🚫 Blocked unsafe file(s): {names}',
          '🚫 已拦截危险文件：{names}'
        ).replace('{names}', blockedNames.slice(0, 2).join(', ')),
        'error'
      );
      if (safeFiles.length === 0) return;
    }

    const rate = checkOutgoingRateLimit(target.uid);
    if (!rate.allowed) {
      showToast(
        pick('Đợi {sec}s để tránh gửi trùng lặp/spam.', 'Wait {sec}s before sending again.', '请等待 {sec} 秒后重试。').replace('{sec}', String(rate.waitSeconds)),
        'error'
      );
      return;
    }
    recordOutgoingTransfer(target.uid);

    setIsSending(true);
    setSendProgress(10);
    setIsActionSheetOpen(false);

    try {
      const readableFiles = await Promise.all(safeFiles.map((sf) => ensureReadableFileSnapshot(sf)));
      const totalCount = readableFiles.length;
      const senderDisplay =
        userProfile?.displayName || currentUser.displayName || settings?.deviceName || t('mobile_send.device_mobile');
      const filePercents = new Array<number>(totalCount).fill(0);
      const updateOverallPct = () => {
        const avg = filePercents.reduce((s, n) => s + n, 0) / Math.max(1, totalCount);
        setSendProgress(Math.min(98, Math.max(5, Math.round(avg))));
      };

      const p2pSucceeded = new Set<number>();
      const p2pAudits: Promise<unknown>[] = [];
      const formatSpeed = (bps?: number) => {
        if (!bps || bps <= 0) return '';
        if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
        if (bps >= 1024) return `${Math.round(bps / 1024)} KB/s`;
        return `${Math.round(bps)} B/s`;
      };

      // Strategy 1: Single-connection Batch WebRTC P2P DataChannels
      const batchOutcome = await clsendWebRtcClient
        .sendFilesBatchToPeer({
          files: readableFiles,
          targetUid: target.uid,
          targetDeviceId: target.deviceId,
          senderUid: currentUser.uid,
          senderName: senderDisplay,
          senderDevice: settings?.deviceName || t('mobile_send.phone'),
          onFileProgress: (idx, pct, speedBps) => {
            filePercents[idx] = pct;
            if (speedBps) setSendSpeedText(formatSpeed(speedBps));
            updateOverallPct();
          },
          onFileComplete: (idx, ok, _reason, connType) => {
            if (!ok) return;
            p2pSucceeded.add(idx);
            filePercents[idx] = 100;
            updateOverallPct();
            const file = readableFiles[idx];
            p2pAudits.push(
              (async () => {
                const thumbP2P =
                  isImageFile(file) && file.size <= 8 * 1024 * 1024
                    ? await Promise.race([
                        generateImageThumbnail(file, 360, 0.72).catch(() => null),
                        new Promise<null>((r) => setTimeout(() => r(null), 250)),
                      ])
                    : null;
                await addDoc(collection(db, 'transfers'), {
                  senderId: currentUser.uid,
                  senderName: senderDisplay,
                  senderDevice: settings?.deviceName || t('mobile_send.phone'),
                  receiverId: target.uid,
                  receiverName: target.displayName || target.deviceName || t('mobile_send.receiver'),
                  fileName: file.name,
                  fileSize: file.size,
                  fileType: file.type || 'application/octet-stream',
                  fileUrl: '',
                  fileData: thumbP2P && thumbP2P.length < 400000 ? thumbP2P : null,
                  status: 'completed',
                  transferMode: 'p2p_webrtc',
                  connectionType: connType || 'unknown',
                  createdAt: new Date().toISOString(),
                });
              })()
            );
          },
        })
        .catch(() => ({ connected: false, results: [] }));

      if (!batchOutcome.connected) {
        filePercents.fill(0);
      }

      // Strategy 2: Parallel Cloud Relay Fallback (disabled in lan_only / p2p_only modes)
      const remainingIndices = readableFiles
        .map((_, idx) => idx)
        .filter((idx) => !p2pSucceeded.has(idx));

      if (remainingIndices.length > 0 && routeMode !== 'auto') {
        showToast(
          routeMode === 'lan_only'
            ? pick('Chế độ Chỉ LAN: Không kết nối được trực tiếp cùng Wi-Fi, đã tắt Cloud Relay.', 'LAN Only: Direct Wi-Fi unavailable & Cloud Relay disabled.', '仅局域网：直连未建立且已禁用云端中继。')
            : pick('Chế độ Chỉ P2P: Không tạo được kênh P2P trực tiếp, đã tắt Cloud Relay.', 'P2P Only: Direct P2P failed & Cloud Relay disabled.', '仅 P2P：P2P 直传失败且已禁用云端中继。'),
          'error'
        );
        return;
      }

      if (remainingIndices.length > 0) {
        let cursor = 0;
        const CONCURRENCY = Math.min(2, remainingIndices.length);

        const uploadOne = async (idx: number) => {
          const file = readableFiles[idx];
          let fileUrl = '';
          let thumbnail: string | null = null;
          const thumbPromise: Promise<string | null> = isImageFile(file)
            ? generateImageThumbnail(file, 480, 0.75).catch(() => null)
            : isVideoFile(file)
            ? generateVideoThumbnail(file).catch(() => null)
            : Promise.resolve(null);

          try {
            const uploaded = await uploadFileToServer(
              file,
              (pct) => {
                filePercents[idx] = pct;
                updateOverallPct();
              },
              { userId: currentUser.uid, isTemporary: true }
            );
            fileUrl = uploaded.url;
            thumbnail =
              uploaded.thumbnail ||
              (await Promise.race([thumbPromise, new Promise<null>((res) => setTimeout(() => res(null), 500))]));
          } catch (err: any) {
            if (err?.isPolicyError) {
              throw err;
            }
            const fallback = await createClientFallbackFileInfo(file);
            fileUrl = fallback.url;
            thumbnail = fallback.thumbnail || (await thumbPromise);
          }

          filePercents[idx] = 100;
          updateOverallPct();
          const safeUrl = fileUrl && fileUrl.length < 700000 ? fileUrl : '';
          const safeThumb = thumbnail && thumbnail.length < 700000 ? thumbnail : null;
          const shouldSetB2Ttl = !safeUrl.includes('/api/telegram/');

          await addDoc(collection(db, 'transfers'), {
            senderId: currentUser.uid,
            senderName: senderDisplay,
            senderDevice: settings?.deviceName || t('mobile_send.phone'),
            receiverId: target.uid,
            receiverName: target.displayName || target.deviceName || t('mobile_send.receiver'),
            fileName: file.name,
            fileSize: file.size,
            fileType: file.type || 'application/octet-stream',
            fileUrl: safeUrl,
            fileData: safeThumb,
            status: 'pending',
            transferMode: 'cloud_relay',
            ...(shouldSetB2Ttl ? { expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString() } : {}),
            createdAt: new Date().toISOString(),
          });
        };

        await Promise.all(
          Array.from({ length: CONCURRENCY }, async () => {
            while (cursor < remainingIndices.length) {
              const idx = remainingIndices[cursor++];
              await uploadOne(idx);
            }
          })
        );
      }

      if (p2pAudits.length > 0) {
        await Promise.allSettled(p2pAudits);
      }

      setSendProgress(100);
      showToast(t('mobile_send.send_files_success').replace('{count}', String(totalCount)).replace('{name}', target.displayName || target.deviceName || ''), 'success');
    } catch (err: any) {
      console.error('Send file error:', err);
      showToast(err.message || t('mobile_send.send_files_error'), 'error');
    } finally {
      setIsSending(false);
      setSendProgress(null);
      setSendSpeedText('');
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Handle Send Text to target device (P2P / LAN first, relay fallback)
  const handleSendText = async (overrideTarget?: PresenceDevice | null) => {
    const target = overrideTarget || selectedTargetDevice;
    if (!textMessage.trim() || !target || !currentUser) return;
    if (blockedSet.has(target.uid)) {
      showToast(pick('Thiết bị này đang bị chặn.', 'This device is blocked.', '此设备已被屏蔽。'), 'error');
      return;
    }
    const rate = checkOutgoingRateLimit(target.uid);
    if (!rate.allowed) {
      showToast(
        pick('Đợi {sec}s để tránh spam.', 'Wait {sec}s before sending again.', '请等待 {sec} 秒后重试。').replace('{sec}', String(rate.waitSeconds)),
        'error'
      );
      return;
    }
    recordOutgoingTransfer(target.uid);

    setIsSending(true);
    setIsTextSheetOpen(false);
    await yieldToMain();

    try {
      const cleanText = textMessage.trim();
      const senderDisplay =
        userProfile?.displayName || currentUser.displayName || settings?.deviceName || t('mobile_send.device_mobile');

      const p2pTextRes = await clsendWebRtcClient.sendTextToPeer({
        text: cleanText,
        targetUid: target.uid,
        targetDeviceId: target.deviceId,
        senderUid: currentUser.uid,
        senderName: senderDisplay,
        senderDevice: settings?.deviceName || t('mobile_send.phone'),
      });

      if (p2pTextRes.ok) {
        trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
        const label = p2pTextRes.connectionType === 'lan' ? 'LAN P2P ⚡' : 'P2P ⚡';
        showToast(`${label} ${t('mobile_send.send_text_success').replace('{name}', target.displayName || target.deviceName || '')}`, 'success');
        setTextMessage('');
        return;
      }

      if (routeMode !== 'auto') {
        showToast(
          routeMode === 'lan_only'
            ? pick('Chế độ Chỉ LAN: Không thể gửi văn bản vì chưa kết nối trực tiếp cùng Wi-Fi.', 'LAN Only: Direct LAN text delivery unavailable.', '仅局域网：无法通过局域网直传文本。')
            : pick('Chế độ Chỉ P2P: Không thể gửi văn bản vì không có kênh P2P trực tiếp.', 'P2P Only: Direct P2P text delivery unavailable.', '仅 P2P：无法通过 P2P 直传文本。'),
          'error'
        );
        return;
      }

      await addDoc(collection(db, 'transfers'), {
        senderId: currentUser.uid,
        senderName: senderDisplay,
        senderDevice: settings?.deviceName || t('mobile_send.phone'),
        receiverId: target.uid,
        receiverName: target.displayName || target.deviceName || t('mobile_send.receiver'),
        textContent: cleanText,
        transferMode: 'cloud_relay',
        status: 'pending',
        createdAt: new Date().toISOString()
      });

      trackAchievementActivity(currentUser.uid, 'p2p_transfer').catch(() => {});
      showToast(t('mobile_send.send_text_success').replace('{name}', target.displayName || target.deviceName || ''), 'success');
      setTextMessage('');
    } catch (err: any) {
      console.error('Send text error:', err);
      showToast(t('mobile_send.send_text_error'), 'error');
    } finally {
      setIsSending(false);
    }
  };

  // Handle Paste from Clipboard
  const handlePasteAndSend = async (targetDev?: PresenceDevice) => {
    const target = targetDev || selectedTargetDevice;
    if (!target) {
      showToast(t('mobile_send.select_device_error'), 'error');
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        showToast(t('mobile_send.clipboard_empty'), 'info');
        return;
      }

      setTextMessage(text);
      setSelectedTargetDevice(target);
      setIsTextSheetOpen(true);
      setIsActionSheetOpen(false);
    } catch (err) {
      showToast(t('mobile_send.clipboard_error'), 'error');
    }
  };

  // Device icon helper
  const getDeviceIcon = (type?: string) => {
    switch (type) {
      case 'mobile':
        return <Smartphone className="w-5 h-5 text-emerald-400" />;
      case 'tablet':
        return <Smartphone className="w-5 h-5 text-teal-400" />;
      case 'laptop':
        return <Laptop className="w-5 h-5 text-sky-400" />;
      case 'tv':
        return <Tv className="w-5 h-5 text-purple-400" />;
      default:
        return <Monitor className="w-5 h-5 text-blue-400" />;
    }
  };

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

  const visibleOnlineDevices = onlineDevices.filter((d) => !blockedSet.has(d.uid));

  const isPeerOnLan = (device: PresenceDevice) =>
    isSameNetworkAsClient(device).sameNetwork ||
    clsendWebRtcClient.getPeerLinkState(device.uid, device.deviceId) === 'ready_lan';

  const filteredDevices = (() => {
    const q = searchFilter.toLowerCase().trim();
    const verifiedScoped = peerFilter === 'verified'
      ? visibleOnlineDevices.filter((d) => isDeviceVerified(d))
      : visibleOnlineDevices;

    const source = routeMode === 'lan_only'
      ? verifiedScoped.filter((d) => isPeerOnLan(d))
      : verifiedScoped;

    const base = source.filter((d) => {
      const name = (d.displayName || d.deviceName || '').toLowerCase();
      return !q || name.includes(q) || d.connectCode?.toLowerCase().includes(q);
    });

    const sorted = [...base].sort((a, b) => {
      const aLan = isPeerOnLan(a) ? 1 : 0;
      const bLan = isPeerOnLan(b) ? 1 : 0;
      return bLan - aLan;
    });
    const wantsClsend = q.includes('clsend') || q.includes('cl') || q.includes('cloudsend');
    if (peerFilter !== 'blocked' && routeMode !== 'lan_only' && wantsClsend && !sorted.some(d => d.connectCode === 'CLSEND')) {
      return [CLSEND_DEMO_DEVICE, ...sorted];
    }
    return sorted;
  })();

  return (
    <div className="w-full max-w-md mx-auto flex-1 flex flex-col px-3 py-2.5 space-y-3 overscroll-contain no-scrollbar">
      {/* Hidden Mobile Native Inputs */}
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*,video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleSendFiles(e.target.files)}
      />
      <input
        type="file"
        ref={galleryInputRef}
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => handleSendFiles(e.target.files)}
      />
      <input
        type="file"
        ref={fileInputRef}
        multiple
        className="hidden"
        onChange={(e) => handleSendFiles(e.target.files)}
      />

      {/* Floating Status Toast */}
      {statusToast && (
        <div className={`fixed top-16 left-3.5 right-3.5 z-50 p-3 rounded-2xl shadow-2xl border flex items-center gap-2.5 animate-in slide-in-from-top-3 duration-200 ${
          statusToast.type === 'success'
            ? 'bg-emerald-950/96 border-emerald-500/40 text-emerald-200'
            : statusToast.type === 'error'
            ? 'bg-rose-950/96 border-rose-500/40 text-rose-200'
            : 'bg-slate-900/96 border-slate-700 text-slate-200'
        }`}>
          {statusToast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : statusToast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <Loader2 className="w-5 h-5 text-sky-400 animate-spin shrink-0" />
          )}
          <span className="text-xs font-semibold flex-1 truncate">{statusToast.text}</span>
          <button type="button" onClick={() => setStatusToast(null)} className="p-2 text-slate-400 min-w-[36px] min-h-[36px] flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Progress Bar when Sending */}
      {isSending && (
        <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-emerald-400 font-bold flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{pick('Đang gửi...', 'Sending...', '正在发送...')}</span>
              {sendSpeedText && (
                <span className="text-[11px] font-mono text-sky-300 tabular-nums">· {sendSpeedText}</span>
              )}
            </span>
            <span className="text-white font-mono tabular-nums font-bold">{sendProgress || 10}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-200 rounded-full"
              style={{ width: `${sendProgress || 10}%` }}
            />
          </div>
        </div>
      )}

      {/* Compact Quick Action Grid */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (onlineDevices.length === 0) {
              showToast(t('mobile_send.no_device_online'), 'info');
            }
            cameraInputRef.current?.click();
          }}
          style={{ '--stagger-index': 0 } as React.CSSProperties}
          className="clsend-btn-pop clsend-card-interactive min-h-[58px] p-2 rounded-xl bg-slate-900 border border-slate-800 active:border-emerald-500/50 flex flex-col items-center justify-center gap-1"
        >
          <Camera className="w-4 h-4 text-emerald-400" />
          <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">{t('send.camera')}</span>
        </button>

        <button
          type="button"
          onClick={() => galleryInputRef.current?.click()}
          style={{ '--stagger-index': 1 } as React.CSSProperties}
          className="clsend-btn-pop clsend-card-interactive min-h-[58px] p-2 rounded-xl bg-slate-900 border border-slate-800 active:border-sky-500/50 flex flex-col items-center justify-center gap-1"
        >
          <ImageIcon className="w-4 h-4 text-sky-400" />
          <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">{t('send.gallery')}</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={{ '--stagger-index': 2 } as React.CSSProperties}
          className="clsend-btn-pop clsend-card-interactive min-h-[58px] p-2 rounded-xl bg-slate-900 border border-slate-800 active:border-amber-500/50 flex flex-col items-center justify-center gap-1"
        >
          <FileText className="w-4 h-4 text-amber-400" />
          <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">{t('send.file')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (onlineDevices.length === 1 && !selectedTargetDevice) {
              setSelectedTargetDevice(onlineDevices[0]);
            }
            setIsTextSheetOpen(true);
          }}
          style={{ '--stagger-index': 3 } as React.CSSProperties}
          className="clsend-btn-pop clsend-card-interactive min-h-[58px] p-2 rounded-xl bg-slate-900 border border-slate-800 active:border-sky-500/50 flex flex-col items-center justify-center gap-1"
        >
          <AlignLeft className="w-4 h-4 text-sky-400" />
          <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">{t('send.text')}</span>
        </button>

        <button
          type="button"
          onClick={() => handlePasteAndSend()}
          style={{ '--stagger-index': 4 } as React.CSSProperties}
          className="clsend-btn-pop clsend-card-interactive min-h-[58px] p-2 rounded-xl bg-slate-900 border border-slate-800 active:border-teal-500/50 flex flex-col items-center justify-center gap-1"
        >
          <Clipboard className="w-4 h-4 text-teal-400" />
          <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">{t('send.paste')}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsCloudPickerOpen(true)}
          style={{ '--stagger-index': 5 } as React.CSSProperties}
          className="clsend-btn-pop clsend-card-interactive min-h-[58px] p-2 rounded-xl bg-slate-900 border border-slate-800 active:border-indigo-500/50 flex flex-col items-center justify-center gap-1"
        >
          <Cloud className="w-4 h-4 text-indigo-400" />
          <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">{t('send.cloud_pick')}</span>
        </button>
      </div>

      {/* Shield + Peer Filter & Route Toggle */}
      <div className="space-y-2 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setPeerFilter('all')}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap ${
                peerFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              {pick('Tất cả', 'All', '全部')} ({visibleOnlineDevices.length})
            </button>
            <button
              type="button"
              onClick={() => setPeerFilter('verified')}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap flex items-center gap-1 ${
                peerFilter === 'verified' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              <span>{pick('Xác minh', 'Verified', '已验证')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPeerFilter('blocked')}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap flex items-center gap-1 ${
                peerFilter === 'blocked' ? 'bg-rose-500/20 text-rose-300' : 'text-slate-400'
              }`}
            >
              <Ban className="w-3 h-3" />
              <span>{blockedPeers.length}</span>
            </button>
          </div>
        </div>

        {/* Route selector strip: Auto (LAN + Online) / LAN Only / P2P Only */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => handleChangeRouteMode('auto')}
            className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center justify-center gap-1 ${
              routeMode === 'auto' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400'
            }`}
          >
            <Globe className="w-3 h-3 shrink-0" />
            <span>{pick('Tự động', 'Auto', '自动')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleChangeRouteMode('lan_only')}
            className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center justify-center gap-1 ${
              routeMode === 'lan_only' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400'
            }`}
          >
            <Wifi className="w-3 h-3 shrink-0" />
            <span>{pick('Chỉ LAN', 'LAN Only', '仅局域网')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleChangeRouteMode('p2p_only')}
            className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap flex items-center justify-center gap-1 ${
              routeMode === 'p2p_only' ? 'bg-amber-400 text-slate-950 font-bold' : 'text-slate-400'
            }`}
          >
            <Zap className="w-3 h-3 shrink-0" />
            <span>{pick('Chỉ P2P', 'P2P Only', '仅 P2P')}</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={pick('Tìm tên thiết bị hoặc mã #...', 'Search device or #code...', '搜索设备名称或配对码...')}
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        {peerFilter === 'blocked' ? (
          blockedPeers.length === 0 ? (
            <div className="flex-1 min-h-[140px] rounded-2xl border border-slate-800 bg-slate-900/40 flex flex-col items-center justify-center p-6 text-center space-y-1.5">
              <ShieldCheck className="w-7 h-7 text-emerald-400" />
              <p className="text-xs font-semibold text-slate-300">{pick('Chưa chặn thiết bị nào', 'No blocked devices', '暂无已屏蔽设备')}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {blockedPeers.map((bp) => (
                <div
                  key={bp.uid}
                  className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{bp.deviceName || bp.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{bp.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      unblockPeer(bp.uid);
                      showToast(pick('Đã bỏ chặn', 'Unblocked', '已取消屏蔽'), 'success');
                    }}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 text-emerald-300 text-xs font-semibold flex items-center gap-1 shrink-0"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{pick('Bỏ chặn', 'Unblock', '取消屏蔽')}</span>
                  </button>
                </div>
              ))}
            </div>
          )
        ) : filteredDevices.length === 0 ? (
          <div className="flex-1 min-h-[150px] rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 flex flex-col items-center justify-center p-6 text-center space-y-2">
            {routeMode === 'lan_only' ? (
              <>
                <Wifi className="w-6 h-6 text-cyan-400" />
                <p className="text-xs font-semibold text-slate-200">{pick('Chưa thấy thiết bị cùng Wi-Fi / LAN', 'No same-LAN devices found', '未检测到同局域网设备')}</p>
                <button
                  type="button"
                  onClick={() => handleChangeRouteMode('auto')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-[11px]"
                >
                  {pick('Bật Tự động (LAN + Online)', 'Switch to Auto', '切换自动模式')}
                </button>
              </>
            ) : (
              <>
                <RefreshCw className="w-6 h-6 text-slate-500 animate-spin duration-3000" />
                <p className="text-xs font-semibold text-slate-300">{pick('Đang dò thiết bị...', 'Scanning devices...', '正在搜索设备...')}</p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredDevices.map((device, deviceIdx) => {
              const devName = device.deviceName || device.displayName || pick('Thiết bị', 'Device', '设备');
              const verified = isDeviceVerified(device);
              const guest = isDeviceGuest(device);
              const sameLan = isSameNetworkAsClient(device).sameNetwork;
              const warmState: PeerWarmState =
                p2pWarmTick >= 0 ? clsendWebRtcClient.getPeerLinkState(device.uid, device.deviceId) : 'idle';

              return (
                <div
                  key={device.deviceId || device.uid}
                  role="button"
                  tabIndex={0}
                  style={{ '--stagger-index': deviceIdx } as React.CSSProperties}
                  onClick={() => {
                    setSelectedTargetDevice(device);
                    setIsActionSheetOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTargetDevice(device);
                      setIsActionSheetOpen(true);
                    }
                  }}
                  className={`clsend-enter-stagger clsend-card-interactive min-h-[64px] p-3 rounded-2xl bg-slate-900 border ${
                    sameLan ? 'border-emerald-500/40' : 'border-slate-800'
                  } active:border-emerald-500/50 flex items-center justify-between gap-2.5 cursor-pointer`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-slate-800 flex items-center justify-center shrink-0">
                      {getDeviceIcon(device.deviceType)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-bold text-white truncate">{devName}</h3>
                        {verified ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                        )}
                        {(sameLan || warmState === 'ready_lan') && (
                          <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                            <Zap className="w-2.5 h-2.5" />
                            {warmState === 'ready_lan' ? 'LAN ⚡' : pick('Cùng LAN', 'Same LAN', '同局域网')}
                          </span>
                        )}
                        {warmState === 'ready_p2p' && !sameLan && (
                          <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">
                            P2P ⚡
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate tabular-nums">
                        {device.displayName}
                        {device.connectCode ? ` · #${device.connectCode}` : ''}
                        {guest ? ` · ${pick('Khách', 'Guest', '访客')}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {device.uid !== 'u_clsend_official' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          blockPeer({ uid: device.uid, name: device.displayName, deviceName: device.deviceName });
                          showToast(pick('Đã chặn thiết bị này', 'Blocked device', '已屏蔽此设备'), 'info');
                        }}
                        title={pick('Chặn', 'Block', '屏蔽')}
                        className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:text-rose-400 flex items-center justify-center"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-xs flex items-center gap-1 shrink-0 whitespace-nowrap"
                    >
                      <span>{t('mobile_send.send')}</span>
                      <Send className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Target Device Action Bottom Sheet */}
      <MobileBottomSheet
        isOpen={isActionSheetOpen}
        onClose={() => setIsActionSheetOpen(false)}
        title={selectedTargetDevice?.displayName || selectedTargetDevice?.deviceName || t('mobile_send.select_content')}
        subtitle={t('mobile_send.instruction_sheet')}
        icon={getDeviceIcon(selectedTargetDevice?.deviceType)}
      >
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setIsActionSheetOpen(false);
              cameraInputRef.current?.click();
            }}
            className="p-3.5 rounded-2xl bg-slate-800 border border-slate-700 flex flex-col items-center justify-center gap-2 active:scale-95 transition-all text-center"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white">{t('mobile_send.capture_photo_video')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsActionSheetOpen(false);
              galleryInputRef.current?.click();
            }}
            className="p-3.5 rounded-2xl bg-slate-800 border border-slate-700 flex flex-col items-center justify-center gap-2 active:scale-95 transition-all text-center"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center">
              <ImageIcon className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white">{t('mobile_send.photo_library')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsActionSheetOpen(false);
              fileInputRef.current?.click();
            }}
            className="p-3.5 rounded-2xl bg-slate-800 border border-slate-700 flex flex-col items-center justify-center gap-2 active:scale-95 transition-all text-center"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white">{t('mobile_send.file_upload')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsActionSheetOpen(false);
              setIsTextSheetOpen(true);
            }}
            className="p-3.5 rounded-2xl bg-slate-800 border border-slate-700 flex flex-col items-center justify-center gap-2 active:scale-95 transition-all text-center"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <AlignLeft className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-white">{t('mobile_send.text_message')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsActionSheetOpen(false);
            setIsCloudPickerOpen(true);
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-300 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-98"
        >
          <Cloud className="w-4 h-4 text-sky-400" />
          <span>{t('mobile_send.cloud_drive_picker')}</span>
        </button>

        {selectedTargetDevice && selectedTargetDevice.uid !== 'u_clsend_official' && selectedTargetDevice.uid !== currentUser?.uid && (
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={callStatus !== 'idle'}
              onClick={() => {
                const target = selectedTargetDevice;
                setIsActionSheetOpen(false);
                void startCall({
                  targetUid: target.uid,
                  targetDeviceId: target.deviceId,
                  displayName: target.displayName || target.deviceName,
                  avatarUrl: target.customAvatarUrl || null,
                  avatarColor: target.avatarColor,
                  deviceName: target.deviceName,
                  callType: 'audio',
                });
              }}
              className="py-2.5 px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-40"
            >
              <Phone className="w-4 h-4" />
              <span>{pick('Gọi thoại', 'Voice Call', '语音通话')}</span>
            </button>
            <button
              type="button"
              disabled={callStatus !== 'idle'}
              onClick={() => {
                const target = selectedTargetDevice;
                setIsActionSheetOpen(false);
                void startCall({
                  targetUid: target.uid,
                  targetDeviceId: target.deviceId,
                  displayName: target.displayName || target.deviceName,
                  avatarUrl: target.customAvatarUrl || null,
                  avatarColor: target.avatarColor,
                  deviceName: target.deviceName,
                  callType: 'video',
                });
              }}
              className="py-2.5 px-3 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-40"
            >
              <Video className="w-4 h-4" />
              <span>{pick('Gọi video', 'Video Call', '视频通话')}</span>
            </button>
          </div>
        )}
      </MobileBottomSheet>

      {/* Text Message Bottom Sheet */}
      <MobileBottomSheet
        isOpen={isTextSheetOpen}
        onClose={() => setIsTextSheetOpen(false)}
        title={t('mobile_send.text_message_title')}
        subtitle={selectedTargetDevice ? `${pickLang(currentLang, 'Tới:', 'To:', '发送至：')} ${selectedTargetDevice.displayName || selectedTargetDevice.deviceName}` : pickLang(currentLang, 'Nhập nội dung cần gửi:', 'Enter content to send:', '输入要发送的内容：')}
        icon={<AlignLeft className="w-5 h-5 text-sky-400" />}
      >
        <div className="space-y-3">
          <textarea
            value={textMessage}
            onChange={(e) => setTextMessage(e.target.value)}
            placeholder={pickLang(currentLang, 'Nhập nội dung văn bản, mật khẩu, link web cần chuyển qua điện thoại/máy tính...', 'Enter text, password, or web link to transfer to phone/computer...', '输入要发送到手机/电脑的文本、密码或网址...')}
            className="w-full h-32 p-3 bg-slate-900 border border-slate-700 rounded-2xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
            autoFocus
          />

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={async () => {
                try {
                  const clip = await navigator.clipboard.readText();
                  if (clip) setTextMessage(clip);
                } catch {}
              }}
              className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <Clipboard className="w-3.5 h-3.5" />
              <span>{pickLang(currentLang, 'Dán từ máy', 'Paste from device', '从设备粘贴')}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSendText()}
              disabled={!textMessage.trim()}
              className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md will-change-transform transform-gpu select-none transition-transform duration-75 ease-out active:scale-95 active:opacity-90 cursor-pointer"
              style={{ transform: 'translateZ(0)', contain: 'layout paint' }}
            >
              <span>{pickLang(currentLang, 'Gửi Ngay', 'Send Now', '立即发送')}</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </MobileBottomSheet>

      {/* Quick Target Selection Sheet for Share Target */}
      <MobileBottomSheet
        isOpen={isSelectDeviceSheetOpen}
        onClose={() => {
          setIsSelectDeviceSheetOpen(false);
          setPendingFiles(null);
        }}
        title={
          pendingFiles && pendingFiles.length > 0
            ? pick(`Chọn thiết bị nhận (${pendingFiles.length} tệp)`, `Pick receiver (${pendingFiles.length} file(s))`, `选择接收设备 (${pendingFiles.length} 个文件)`)
            : pick('Chọn thiết bị nhận văn bản', 'Pick receiver for shared text', '选择文本接收设备')
        }
        subtitle={pick('Chạm vào thiết bị để gửi trực tiếp ngay lập tức', 'Tap any device to send immediately', '点击设备立即直传')}
        icon={<Share2 className="w-5 h-5 text-emerald-400" />}
      >
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {filteredDevices.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              {pick('Chưa thấy thiết bị trực tuyến. Mở ClSend trên máy khác nhé!', 'No online devices found yet.', '暂未发现其他在线设备。')}
            </p>
          ) : (
            filteredDevices.map((dev) => (
              <button
                key={dev.deviceId || dev.uid}
                type="button"
                onClick={() => {
                  setSelectedTargetDevice(dev);
                  setIsSelectDeviceSheetOpen(false);
                  if (pendingFiles && pendingFiles.length > 0) {
                    const filesToSend = pendingFiles;
                    setPendingFiles(null);
                    void handleSendFiles(filesToSend, dev);
                  } else if (textMessage.trim()) {
                    void handleSendText(dev);
                  }
                }}
                className="w-full p-3 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center shrink-0">
                    {getDeviceIcon(dev.deviceType)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{dev.deviceName || dev.displayName}</p>
                    <p className="text-[11px] text-slate-400 truncate">{dev.displayName}</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>
            ))
          )}
        </div>
      </MobileBottomSheet>

      {/* Cloud Drive Picker Modal */}
      {isCloudPickerOpen && (
        <CloudDrivePickerModal
          isOpen={isCloudPickerOpen}
          onClose={() => setIsCloudPickerOpen(false)}
          onSelectFiles={async (selectedFiles) => {
            setIsCloudPickerOpen(false);
            if (selectedFiles.length === 0 || !selectedTargetDevice || !currentUser) return;
            
            setIsSending(true);
            try {
              for (const file of selectedFiles) {
                await addDoc(collection(db, 'transfers'), {
                  senderId: currentUser.uid,
                  senderName: userProfile?.displayName || currentUser.displayName || settings?.deviceName || pickLang(currentLang, 'Thiết bị di động', 'Mobile device', '移动设备'),
                  senderDevice: settings?.deviceName || pickLang(currentLang, 'Điện thoại', 'Phone', '手机'),
                  receiverId: selectedTargetDevice.uid,
                  receiverName: selectedTargetDevice.displayName || selectedTargetDevice.deviceName || pickLang(currentLang, 'Thiết bị nhận', 'Receiver device', '接收设备'),
                  fileName: file.name,
                  fileSize: file.size,
                  fileType: file.type || 'application/octet-stream',
                  fileUrl: file.url,
                  fileData: file.thumbnail || null,
                  status: 'pending',
                  createdAt: new Date().toISOString()
                });
              }
              showToast(pickLang(
                currentLang,
                'Đã gửi {count} tệp từ Cloud tới {device}!',
                'Sent {count} file(s) from Cloud to {device}!',
                '已从云盘向 {device} 发送 {count} 个文件！'
              ).replace('{count}', String(selectedFiles.length)).replace('{device}', selectedTargetDevice.displayName || selectedTargetDevice.deviceName || pickLang(currentLang, 'Thiết bị nhận', 'Receiver device', '接收设备')), 'success');
            } catch (err) {
              showToast(pickLang(currentLang, 'Lỗi khi gửi tệp từ Cloud.', 'Error sending files from Cloud.', '从云盘发送文件失败。'), 'error');
            } finally {
              setIsSending(false);
            }
          }}
        />
      )}
    </div>
  );
};
