import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneIncoming,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Zap,
  AlertCircle,
  Maximize,
  Minimize,
  Volume2,
  AudioWaveform,
} from 'lucide-react';
import { useCall } from '../context/CallContext';
import { useLanguage, pickLang } from '../context/LanguageContext';

function formatTimer(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = sec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CallOverlayModal: React.FC = () => {
  const {
    callStatus,
    callType,
    endReason,
    peer,
    localStream,
    remoteStream,
    localStreamRevision,
    remoteStreamRevision,
    isPeerRinging,
    isMicMuted,
    isCamOff,
    remoteMicMuted,
    remoteCamOff,
    isScreenSharing,
    remoteScreenSharing,
    facingMode,
    isMinimized,
    connectionRoute,
    durationSec,
    mediaWarning,
    audioPlaybackBlocked,
    aiNoiseSuppression,
    voiceEffect,
    acceptIncomingCall,
    declineIncomingCall,
    hangupCall,
    toggleMic,
    toggleAiNoiseSuppression,
    setVoiceEffect,
    toggleCamera,
    switchCamera,
    toggleScreenShare,
    setMinimized,
    unlockRemoteAudio,
  } = useCall();

  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const stageRef = useRef<HTMLDivElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStageShareRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const miniVideoRef = useRef<HTMLVideoElement>(null);
  const voiceRingRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const canScreenShare = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return Boolean((navigator.mediaDevices as any)?.getDisplayMedia);
  }, []);

  const hasLocalVideoTrack = useMemo(() => {
    void localStreamRevision;
    return Boolean(localStream && localStream.getVideoTracks().some((t) => t.readyState === 'live'));
  }, [localStream, localStreamRevision]);

  const [preferLocalStage, setPreferLocalStage] = useState(false);

  const activeRemoteVideoTrack = useMemo(() => {
    void remoteStreamRevision;
    if (!remoteStream) return null;
    const liveTracks = remoteStream.getVideoTracks().filter((t) => t.readyState === 'live');
    if (liveTracks.length === 0) return null;
    const unmuted = liveTracks.filter((t) => !t.muted);
    const pool = unmuted.length > 0 ? unmuted : liveTracks;
    return pool[pool.length - 1] || null;
  }, [remoteStream, remoteStreamRevision]);

  const hasRemoteVideoTrack = Boolean(activeRemoteVideoTrack);

  // Reset manual swap whenever either side starts or stops sharing screen
  useEffect(() => {
    setPreferLocalStage(false);
  }, [remoteScreenSharing, isScreenSharing, callStatus]);

  // Pause heavy background animations whenever expanded full-tab call overlay is active
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isExpandedActive = callStatus !== 'idle' && !isMinimized;
    if (isExpandedActive) {
      document.body.classList.add('modal-open');
    } else {
      document.body.classList.remove('modal-open');
    }
    return () => {
      document.body.classList.remove('modal-open');
    };
  }, [callStatus, isMinimized]);

  // Attach local video preview (both PiP & full-stage self screen-share preview)
  useEffect(() => {
    const localVideoTracks = localStream ? localStream.getVideoTracks().filter((t) => t.readyState === 'live') : [];
    const activeLocalTrack = localVideoTracks[localVideoTracks.length - 1] || null;
    const vidStream =
      activeLocalTrack && !isCamOff
        ? new MediaStream([activeLocalTrack])
        : null;

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = vidStream;
      if (vidStream) localVideoRef.current.play().catch(() => {});
    }
    if (localStageShareRef.current) {
      localStageShareRef.current.srcObject = vidStream && isScreenSharing ? vidStream : null;
      if (vidStream && isScreenSharing) localStageShareRef.current.play().catch(() => {});
    }
  }, [localStream, localStreamRevision, hasLocalVideoTrack, isCamOff, isScreenSharing, isMinimized, callStatus, preferLocalStage]);

  // Attach remote video to main stage & minimized thumbnail
  useEffect(() => {
    const remoteVidStream =
      activeRemoteVideoTrack && !remoteCamOff
        ? new MediaStream([activeRemoteVideoTrack])
        : null;

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteVidStream;
      if (remoteVidStream) remoteVideoRef.current.play().catch(() => {});
    }
    if (miniVideoRef.current) {
      miniVideoRef.current.srcObject = remoteVidStream;
      if (remoteVidStream) miniVideoRef.current.play().catch(() => {});
    }
  }, [activeRemoteVideoTrack, remoteStreamRevision, remoteCamOff, isMinimized, callStatus, preferLocalStage]);

  // Lightweight AudioContext level visualizer for voice calls (DOM ref only, zero React re-renders)
  useEffect(() => {
    if (callStatus !== 'connected' || !remoteStream || !voiceRingRef.current || isMinimized) {
      return;
    }
    const audioTracks = remoteStream.getAudioTracks();
    if (audioTracks.length === 0) return;

    let ctx: AudioContext | null = null;
    let rafId = 0;
    let cancelled = false;

    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(new MediaStream(audioTracks));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (cancelled) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / Math.max(1, data.length);
        const norm = Math.min(1, avg / 95);
        if (voiceRingRef.current) {
          const scale = 1 + norm * 0.24;
          voiceRingRef.current.style.transform = `scale(${scale.toFixed(3)})`;
          voiceRingRef.current.style.opacity = `${(0.25 + norm * 0.6).toFixed(2)}`;
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {}

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (ctx) {
        ctx.close().catch(() => {});
      }
    };
  }, [callStatus, remoteStream, remoteStreamRevision, isMinimized]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {}
  };

  if (callStatus === 'idle' || !peer) return null;

  const initialChar = (peer.displayName || 'U').trim().charAt(0).toUpperCase();
  const isVideoMode = callType === 'video' || hasRemoteVideoTrack || remoteScreenSharing || (hasLocalVideoTrack && !isCamOff);
  const canSwapStages = Boolean(isScreenSharing && hasLocalVideoTrack && hasRemoteVideoTrack && !remoteCamOff);
  const showRemoteVideoStage = Boolean(
    isVideoMode &&
    hasRemoteVideoTrack &&
    !remoteCamOff &&
    !(canSwapStages && preferLocalStage)
  );
  const showLocalShareMainStage = Boolean(
    isScreenSharing &&
    hasLocalVideoTrack &&
    !showRemoteVideoStage &&
    (!remoteScreenSharing || preferLocalStage || !hasRemoteVideoTrack)
  );

  const getStatusText = () => {
    if (callStatus === 'outgoing') {
      return isPeerRinging
        ? pick('Đang đổ chuông...', 'Ringing...', '正在响铃...')
        : pick('Đang gọi...', 'Calling...', '正在呼叫...');
    }
    if (callStatus === 'connecting') {
      return pick('Đang kết nối P2P...', 'Connecting P2P...', '正在建立 P2P 连接...');
    }
    if (callStatus === 'connected') {
      return formatTimer(durationSec);
    }
    if (callStatus === 'ended') {
      if (endReason === 'declined') return pick('Cuộc gọi bị từ chối', 'Call declined', '对方已拒绝');
      if (endReason === 'busy') return pick('Người nhận đang bận', 'Recipient is busy', '对方忙线中');
      if (endReason === 'offline') return pick('Thiết bị đang ngoại tuyến', 'Device is offline', '设备当前离线');
      if (endReason === 'missed') return pick('Không có phản hồi', 'No answer', '无人接听');
      if (endReason === 'cancelled') return pick('Đã hủy cuộc gọi', 'Call cancelled', '已取消通话');
      if (endReason === 'error') return pick('Mất kết nối cuộc gọi', 'Connection lost', '通话连接断开');
      return pick('Đã kết thúc cuộc gọi', 'Call ended', '通话已结束');
    }
    return '';
  };

  const renderAvatar = (sizeClass: string, textClass = 'text-2xl') => (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center font-bold text-white shadow-xl border border-white/15 overflow-hidden relative shrink-0`}
      style={{ backgroundColor: peer.avatarColor || '#10B981' }}
    >
      <span className={textClass}>{initialChar}</span>
      {peer.avatarUrl && (
        <img
          src={peer.avatarUrl}
          alt={peer.displayName}
          className="absolute inset-0 w-full h-full object-cover"
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />
      )}
    </div>
  );

  // 1. Incoming Call Card
  if (callStatus === 'incoming') {
    return createPortal(
      <div className="fixed inset-0 z-[9995] bg-slate-950/80 flex items-center justify-center p-4">
        <div className="clsend-modal-enter w-full max-w-sm rounded-3xl bg-[#0c1322] border border-emerald-500/30 shadow-2xl p-6 text-center space-y-6 relative overflow-hidden">
          <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
            {callType === 'video' ? <Video className="w-4 h-4" /> : <PhoneIncoming className="w-4 h-4" />}
            <span>
              {callType === 'video'
                ? pick('Cuộc gọi video đến', 'Incoming Video Call', '视频来电')
                : pick('Cuộc gọi thoại đến', 'Incoming Voice Call', '语音来电')}
            </span>
          </div>

          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            <span className="absolute inset-0 rounded-full border-2 border-emerald-400/50 animate-ping" />
            {renderAvatar('w-24 h-24', 'text-3xl')}
          </div>

          <div className="space-y-1">
            <h3 className="text-xl font-extrabold text-white truncate px-2">{peer.displayName}</h3>
            {peer.deviceName && (
              <p className="text-xs text-slate-400 truncate">{peer.deviceName}</p>
            )}
          </div>

          <div className="flex items-center justify-center gap-6 pt-2">
            <button
              type="button"
              onClick={declineIncomingCall}
              className="clsend-btn-pop clsend-chip-interactive flex flex-col items-center gap-1.5 group cursor-pointer"
              style={{ '--stagger-index': 0 } as React.CSSProperties}
            >
              <div className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-600/30">
                <PhoneOff className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-slate-300">
                {pick('Từ chối', 'Decline', '拒绝')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void acceptIncomingCall()}
              className="clsend-btn-pop clsend-chip-interactive flex flex-col items-center gap-1.5 group cursor-pointer"
              style={{ '--stagger-index': 1 } as React.CSSProperties}
            >
              <div className="w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center shadow-lg shadow-emerald-500/35">
                {callType === 'video' ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
              </div>
              <span className="text-xs font-semibold text-emerald-300">
                {pick('Nghe máy', 'Accept', '接听')}
              </span>
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // 2. Minimized Floating Pill (allows multitasking across tabs while on a call)
  if (isMinimized && callStatus !== 'ended') {
    return createPortal(
      <div className="clsend-pop-in fixed top-14 right-3 sm:top-4 sm:right-4 z-[9995] bg-[#0b1220] border border-emerald-500/40 rounded-2xl shadow-2xl p-2.5 flex items-center gap-3 max-w-[300px]">
        <div
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1"
          title={pick('Mở lại màn hình cuộc gọi', 'Expand call', '展开通话界面')}
        >
          {hasRemoteVideoTrack && !remoteCamOff ? (
            <div className="w-11 h-11 rounded-xl overflow-hidden bg-black border border-white/10 shrink-0">
              <video ref={miniVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            </div>
          ) : (
            renderAvatar('w-10 h-10', 'text-sm')
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{peer.displayName}</p>
            <p className="text-[11px] font-mono tabular-nums text-emerald-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{getStatusText()}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {audioPlaybackBlocked && (
            <button
              type="button"
              onClick={unlockRemoteAudio}
              title={pick('Bật loa cuộc gọi', 'Unmute call audio', '开启通话声音')}
              className="w-8 h-8 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 flex items-center justify-center cursor-pointer animate-pulse"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleMic}
            title={isMicMuted ? pick('Bật micro', 'Unmute', '取消静音') : pick('Tắt micro', 'Mute', '静音')}
            className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
              isMicMuted ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            {isMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            title={pick('Mở rộng', 'Expand', '全屏展开')}
            className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={hangupCall}
            title={pick('Kết thúc', 'End call', '挂断')}
            className="w-8 h-8 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>,
      document.body
    );
  }

  // 3. Full-Tab Active Call Frame (Outgoing / Connecting / Connected / Ended)
  return createPortal(
    <div className="fixed inset-0 z-[9995] bg-[#060a14] flex flex-col">
      <div
        ref={stageRef}
        className="clsend-modal-enter w-full h-full bg-[#090f1c] flex flex-col overflow-hidden relative"
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3 bg-slate-950/85 border-b border-slate-800/80 flex items-center justify-between gap-3 shrink-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            {renderAvatar('w-9 h-9', 'text-sm')}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-white truncate">{peer.displayName}</h3>
                {connectionRoute !== 'unknown' && callStatus === 'connected' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold shrink-0">
                    <Zap className="w-2.5 h-2.5" />
                    {connectionRoute === 'lan'
                      ? 'LAN P2P'
                      : connectionRoute === 'direct'
                      ? 'P2P Direct'
                      : 'Relay'}
                  </span>
                )}
                {remoteScreenSharing && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/35 text-[10px] font-bold shrink-0">
                    <MonitorUp className="w-2.5 h-2.5" />
                    {pick('Đang chia sẻ màn hình', 'Sharing screen', '正在共享屏幕')}
                  </span>
                )}
                {remoteMicMuted && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-semibold shrink-0"
                    title={pick('Đối phương đang tắt micro', 'Peer muted mic', '对方已静音')}
                  >
                    <MicOff className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <p className="text-xs font-mono tabular-nums text-emerald-400">
                {getStatusText()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {callStatus !== 'ended' && (
              <button
                type="button"
                onClick={() => setMinimized(true)}
                title={pick('Thu nhỏ để vừa gọi vừa nhắn tin', 'Minimize call', '最小化悬浮窗')}
                className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              title={isFullscreen ? pick('Thoát toàn màn hình', 'Exit fullscreen', '退出全屏') : pick('Toàn màn hình', 'Fullscreen', '全屏')}
              className="hidden sm:flex w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white items-center justify-center cursor-pointer transition-colors"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Warning banner if mic/camera fallback or audio autoplay block occurred */}
        {audioPlaybackBlocked && callStatus !== 'ended' && (
          <button
            type="button"
            onClick={unlockRemoteAudio}
            className="px-4 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 border-b border-emerald-500/35 flex items-center justify-center gap-2 text-xs font-bold text-emerald-300 shrink-0 z-20 cursor-pointer transition-colors"
          >
            <Volume2 className="w-4 h-4 shrink-0 animate-pulse" />
            <span>
              {pick(
                'Trình duyệt đang chặn âm thanh tự động — Chạm vào đây để bật loa cuộc gọi',
                'Browser blocked autoplay audio — Tap here to unmute call speaker',
                '浏览器已拦截自动播放 — 点击此处开启通话声音'
              )}
            </span>
          </button>
        )}
        {mediaWarning && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-center gap-2 text-xs text-amber-300 shrink-0 z-20">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{mediaWarning}</span>
          </div>
        )}

        {/* Active local screen sharing status banner */}
        {isScreenSharing && callStatus !== 'ended' && (
          <div className="px-4 py-2 bg-sky-500/15 border-b border-sky-400/30 flex items-center justify-between gap-3 text-xs text-sky-200 shrink-0 z-20">
            <div className="flex items-center gap-2 min-w-0">
              <MonitorUp className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="font-semibold truncate">
                {pick(
                  'Bạn đang chia sẻ màn hình với độ nét cao',
                  'You are sharing your screen in high clarity',
                  '您正在高清共享屏幕'
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              className="px-3 py-1 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-[11px] shrink-0 cursor-pointer transition-colors"
            >
              {pick('Dừng chia sẻ', 'Stop sharing', '停止共享')}
            </button>
          </div>
        )}

        {/* Main Media Stage */}
        <div className="flex-1 min-h-0 relative bg-[#060a14] flex items-center justify-center overflow-hidden">
          {showRemoteVideoStage ? (
            <div className="w-full h-full relative bg-black flex items-center justify-center">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain bg-black"
              />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none z-10">
                <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-white/10 flex items-center gap-2 min-w-0">
                  {renderAvatar('w-6 h-6', 'text-[10px]')}
                  <span className="text-xs font-semibold text-white truncate">
                    {remoteScreenSharing
                      ? pick(`Đang xem màn hình của ${peer.displayName}`, `Viewing ${peer.displayName}'s screen`, `正在观看 ${peer.displayName} 的屏幕`)
                      : peer.displayName}
                  </span>
                </div>
                {canSwapStages && (
                  <button
                    type="button"
                    onClick={() => setPreferLocalStage(true)}
                    className="pointer-events-auto px-3 py-1.5 rounded-xl bg-sky-600/90 hover:bg-sky-500 text-white text-[11px] font-bold border border-sky-300/30 cursor-pointer shrink-0 transition-colors"
                  >
                    {pick('Xem màn hình của tôi', 'View my screen', '查看我的屏幕')}
                  </button>
                )}
              </div>
            </div>
          ) : showLocalShareMainStage ? (
            <div className="w-full h-full relative bg-black flex items-center justify-center">
              <video
                ref={localStageShareRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain bg-black"
              />
              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none z-10">
                <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 border border-white/10 flex items-center gap-2 min-w-0">
                  {renderAvatar('w-6 h-6', 'text-[10px]')}
                  <span className="text-xs font-semibold text-white truncate">
                    {pick(`Bạn đang chia sẻ màn hình • ${peer.displayName} đang xem`, `Sharing your screen • ${peer.displayName} is viewing`, `正在共享您的屏幕 • ${peer.displayName} 正在观看`)}
                  </span>
                </div>
                {canSwapStages && (
                  <button
                    type="button"
                    onClick={() => setPreferLocalStage(false)}
                    className="pointer-events-auto px-3 py-1.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-[11px] font-bold border border-emerald-300/30 cursor-pointer shrink-0 transition-colors"
                  >
                    {pick(`Xem màn hình của ${peer.displayName}`, `View ${peer.displayName}'s screen`, `查看 ${peer.displayName} 的屏幕`)}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-6 text-center space-y-5 relative z-10">
              <div className="relative flex items-center justify-center">
                <div
                  ref={voiceRingRef}
                  className="absolute -inset-4 rounded-full bg-emerald-500/20 border border-emerald-400/35 pointer-events-none transition-transform duration-75"
                  style={{ opacity: callStatus === 'connected' ? 0.35 : 0 }}
                />
                {callStatus === 'outgoing' && (
                  <span className="absolute -inset-3 rounded-full border-2 border-emerald-400/40 animate-ping pointer-events-none" />
                )}
                {renderAvatar('w-28 h-28 sm:w-32 sm:h-32', 'text-4xl')}
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">{peer.displayName}</h2>
                <p className="text-sm text-emerald-400 font-mono tabular-nums">{getStatusText()}</p>
                {remoteScreenSharing && !hasRemoteVideoTrack && (
                  <p className="text-xs text-sky-300 font-semibold flex items-center justify-center gap-1.5">
                    <MonitorUp className="w-3.5 h-3.5 animate-pulse" />
                    <span>{pick(`Đang nhận màn hình chia sẻ từ ${peer.displayName}...`, `Receiving shared screen from ${peer.displayName}...`, `正在接收 ${peer.displayName} 的共享屏幕...`)}</span>
                  </p>
                )}
                {callStatus === 'connected' && remoteCamOff && !remoteScreenSharing && callType === 'video' && (
                  <p className="text-xs text-slate-400">
                    {pick('Camera của đối phương đang tắt', 'Remote camera is off', '对方摄像头已关闭')}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Remote video PiP when user swapped to view their own shared screen */}
          {canSwapStages && preferLocalStage && callStatus !== 'ended' && (
            <button
              type="button"
              onClick={() => setPreferLocalStage(false)}
              title={pick(`Chuyển sang xem màn hình của ${peer.displayName}`, `Switch to ${peer.displayName}'s screen`, `切换到 ${peer.displayName} 的屏幕`)}
              className="absolute bottom-4 right-4 rounded-2xl overflow-hidden border border-sky-400/50 bg-black shadow-2xl z-20 w-36 sm:w-56 aspect-video cursor-pointer"
            >
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain bg-black"
              />
              <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[10px] font-bold text-sky-300 truncate max-w-[90%]">
                {peer.displayName}
              </span>
            </button>
          )}

          {/* Local Camera / Screen Share PiP Preview (when main stage isn't already showing our local screen share) */}
          {hasLocalVideoTrack && !isCamOff && !showLocalShareMainStage && callStatus !== 'ended' && (
            <div
              onClick={canSwapStages ? () => setPreferLocalStage(true) : undefined}
              title={canSwapStages ? pick('Nhấn để xem lớn màn hình của bạn', 'Click to view your screen', '点击放大我的屏幕') : undefined}
              className={`absolute bottom-4 right-4 rounded-2xl overflow-hidden border border-white/20 bg-black shadow-2xl z-20 ${
                canSwapStages ? 'cursor-pointer hover:border-sky-400/70' : ''
              } ${
                isScreenSharing ? 'w-36 sm:w-56 aspect-video' : 'w-28 sm:w-44 aspect-[3/4] sm:aspect-video'
              }`}
            >
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full ${
                  isScreenSharing
                    ? 'object-contain bg-black'
                    : `object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`
                }`}
              />
              {isScreenSharing && (
                <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-sky-600/90 text-[10px] font-bold text-white">
                  {pick('Màn hình của bạn', 'Your screen', '我的屏幕')}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Bottom Control Dock */}
        {callStatus !== 'ended' && (
          <div className="px-4 py-3 sm:py-4 bg-slate-950/90 border-t border-slate-800/80 flex flex-col items-center gap-2.5 shrink-0 z-20 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <div className="flex flex-wrap items-center justify-center gap-2 max-w-full">
              <button
                type="button"
                role="switch"
                aria-checked={aiNoiseSuppression}
                onClick={() => void toggleAiNoiseSuppression()}
                title={pick(
                  'Lọc tiếng ồn AI (RNNoise) — giảm tiếng quạt, tạp âm nền',
                  'AI Noise Suppression (RNNoise) — reduces fan and background noise',
                  'AI 降噪 (RNNoise) — 降低风扇与环境噪音'
                )}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer transition-colors ${
                  aiNoiseSuppression
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                <AudioWaveform className="w-3.5 h-3.5 shrink-0" />
                <span>{pick('Lọc ồn AI', 'AI Noise Filter', 'AI 降噪')}</span>
                <span
                  aria-hidden="true"
                  className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${
                    aiNoiseSuppression ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                </span>
              </button>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-700 bg-slate-900 text-[11px] text-slate-300">
                <span className="text-slate-400 whitespace-nowrap">
                  {pick('Hiệu ứng giọng nói:', 'Voice effect:', '变声效果：')}
                </span>
                <select
                  value={voiceEffect}
                  onChange={(e) => setVoiceEffect(e.target.value as 'normal' | 'radio' | 'warm' | 'muffled')}
                  aria-label={pick('Hiệu ứng giọng nói', 'Voice effect', '变声效果')}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer pr-1"
                >
                  <option value="normal" className="bg-slate-900 text-white">
                    {pick('Bình thường', 'Normal', '正常')}
                  </option>
                  <option value="radio" className="bg-slate-900 text-white">
                    {pick('Bộ đàm / Radio', 'Radio / Walkie-talkie', '对讲机')}
                  </option>
                  <option value="warm" className="bg-slate-900 text-white">
                    {pick('Trầm ấm', 'Warm Bass', '低沉温暖')}
                  </option>
                  <option value="muffled" className="bg-slate-900 text-white">
                    {pick('Giọng nghẹt', 'Muffled', '闷声')}
                  </option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={toggleMic}
              title={isMicMuted ? pick('Bật micro', 'Unmute mic', '开启麦克风') : pick('Tắt micro', 'Mute mic', '静音')}
              className={`clsend-chip-interactive w-12 h-12 rounded-2xl flex items-center justify-center border cursor-pointer transition-colors ${
                isMicMuted
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                  : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-white'
              }`}
            >
              {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => void toggleCamera()}
              title={
                isCamOff || !hasLocalVideoTrack
                  ? pick('Bật camera', 'Turn camera on', '开启摄像头')
                  : pick('Tắt camera', 'Turn camera off', '关闭摄像头')
              }
              className={`clsend-chip-interactive w-12 h-12 rounded-2xl flex items-center justify-center border cursor-pointer transition-colors ${
                isCamOff || !hasLocalVideoTrack
                  ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                  : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
              }`}
            >
              {isCamOff || !hasLocalVideoTrack ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            {hasLocalVideoTrack && !isCamOff && !isScreenSharing && (
              <button
                type="button"
                onClick={() => void switchCamera()}
                title={pick('Đổi camera trước/sau', 'Switch camera', '切换前后摄像头')}
                className="clsend-chip-interactive w-12 h-12 rounded-2xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            )}

            {canScreenShare && (callStatus === 'connected' || callStatus === 'connecting') && (
              <button
                type="button"
                onClick={() => void toggleScreenShare()}
                title={isScreenSharing ? pick('Dừng chia sẻ màn hình', 'Stop screen share', '停止屏幕共享') : pick('Chia sẻ màn hình', 'Share screen', '共享屏幕')}
                className={`clsend-chip-interactive w-12 h-12 rounded-2xl flex items-center justify-center border cursor-pointer transition-colors ${
                  isScreenSharing
                    ? 'bg-sky-500/25 border-sky-400/60 text-sky-300'
                    : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-white'
                }`}
              >
                <MonitorUp className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={hangupCall}
              title={pick('Kết thúc cuộc gọi', 'End call', '挂断通话')}
              className="clsend-chip-interactive h-12 px-6 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30 cursor-pointer"
            >
              <PhoneOff className="w-5 h-5" />
              <span className="hidden sm:inline">{pick('Kết thúc', 'End', '挂断')}</span>
            </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
