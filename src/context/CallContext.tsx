import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import { useAuth, getClientDeviceId } from './AuthContext';
import { useLanguage, pickLang } from './LanguageContext';
import { clsendWebRtcClient, getIceServersConfig, P2PConnectionRoute } from '../utils/webrtcP2P';
import { allowIncomingFromPeer } from '../utils/peerSafety';
import {
  playCallConnectedSound,
  playCallEndedSound,
  startIncomingRingtone,
  startOutgoingDialTone,
  stopIncomingRingtone,
  stopOutgoingDialTone,
} from '../utils/sound';
import { showGlobalToast } from '../utils/toast';
import { sendDesktopMessageNotification } from '../utils/desktopNotification';
import { wrapSecureBase64Message } from '../utils/base64Security';
import { cleanFirestoreObject } from '../utils/firestoreClean';
import { PUBLIC_ANNOUNCEMENT_ROOM_ID } from '../utils/announcements';
import { CallAudioProcessor, type VoiceEffectId } from '../utils/callAudioProcessor';

export type { VoiceEffectId };

export type CallType = 'audio' | 'video';
export type CallStatus = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'connected' | 'ended';
export type CallEndReason = 'ended' | 'declined' | 'busy' | 'offline' | 'missed' | 'cancelled' | 'error';

export interface CallPeerInfo {
  uid: string;
  deviceId?: string;
  displayName: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  deviceName?: string;
}

export interface CallRoomContext {
  roomId?: string;
  roomName?: string;
  isDirect?: boolean;
}

export interface StartCallInput {
  targetUid: string;
  targetDeviceId?: string;
  displayName: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  deviceName?: string;
  callType: CallType;
  roomContext?: CallRoomContext;
}

interface CallContextValue {
  callId: string | null;
  callStatus: CallStatus;
  callType: CallType;
  endReason: CallEndReason | null;
  peer: CallPeerInfo | null;
  roomContext: CallRoomContext | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  localStreamRevision: number;
  remoteStreamRevision: number;
  isInitiator: boolean;
  isPeerRinging: boolean;
  isMicMuted: boolean;
  isCamOff: boolean;
  remoteMicMuted: boolean;
  remoteCamOff: boolean;
  isScreenSharing: boolean;
  remoteScreenSharing: boolean;
  facingMode: 'user' | 'environment';
  isMinimized: boolean;
  connectionRoute: P2PConnectionRoute;
  durationSec: number;
  mediaWarning: string | null;
  audioPlaybackBlocked: boolean;
  aiNoiseSuppression: boolean;
  aiNoiseReady: boolean;
  voiceEffect: VoiceEffectId;
  startCall: (input: StartCallInput) => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  declineIncomingCall: () => void;
  hangupCall: () => void;
  toggleMic: () => void;
  toggleAiNoiseSuppression: () => Promise<void>;
  setVoiceEffect: (effect: VoiceEffectId) => void;
  toggleCamera: () => Promise<void>;
  switchCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  setMinimized: (minimized: boolean) => void;
  unlockRemoteAudio: () => void;
}

const CallContext = createContext<CallContextValue | undefined>(undefined);

const RING_TIMEOUT_MS = 45000;

function formatCallDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, settings } = useAuth();
  const { currentLang } = useLanguage();
  const pick = useCallback(
    (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh),
    [currentLang]
  );

  const [callId, setCallId] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [callType, setCallType] = useState<CallType>('audio');
  const [endReason, setEndReason] = useState<CallEndReason | null>(null);
  const [peer, setPeer] = useState<CallPeerInfo | null>(null);
  const [roomContext, setRoomContext] = useState<CallRoomContext | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStreamRevision, setLocalStreamRevision] = useState(0);
  const [remoteStreamRevision, setRemoteStreamRevision] = useState(0);
  const [isInitiator, setIsInitiator] = useState(false);
  const [isPeerRinging, setIsPeerRinging] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [remoteMicMuted, setRemoteMicMuted] = useState(false);
  const [remoteCamOff, setRemoteCamOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenSharing, setRemoteScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isMinimized, setIsMinimized] = useState(false);
  const [connectionRoute, setConnectionRoute] = useState<P2PConnectionRoute>('unknown');
  const [durationSec, setDurationSec] = useState(0);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [aiNoiseSuppression, setAiNoiseSuppression] = useState(true);
  const [aiNoiseReady, setAiNoiseReady] = useState(false);
  const [voiceEffect, setVoiceEffectState] = useState<VoiceEffectId>('normal');

  // Mutable refs for race-free WebRTC signaling callbacks
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const audioProcessorRef = useRef<CallAudioProcessor | null>(null);
  const rawAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const displayAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const cameraTrackBeforeScreenRef = useRef<MediaStreamTrack | null>(null);
  const wasCamOffBeforeScreenRef = useRef<boolean>(false);
  const callIdRef = useRef<string | null>(null);
  const callStatusRef = useRef<CallStatus>('idle');
  const callTypeRef = useRef<CallType>('audio');
  const peerRef = useRef<CallPeerInfo | null>(null);
  const roomContextRef = useRef<CallRoomContext | null>(null);
  const isInitiatorRef = useRef<boolean>(false);
  const useFirestoreFallbackRef = useRef<boolean>(false);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteDescSetRef = useRef<boolean>(false);
  const makingOfferRef = useRef<boolean>(false);
  const pendingRenegotiateRef = useRef<boolean>(false);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disconnectRecoveryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectedAtMsRef = useRef<number | null>(null);
  const loggedCallIdsRef = useRef<Set<string>>(new Set());
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const isMicMutedRef = useRef(false);
  const isCamOffRef = useRef(false);
  const isScreenSharingRef = useRef(false);
  const aiNoiseEnabledRef = useRef(true);
  const voiceEffectRef = useRef<VoiceEffectId>('normal');

  callIdRef.current = callId;
  callStatusRef.current = callStatus;
  callTypeRef.current = callType;
  peerRef.current = peer;
  roomContextRef.current = roomContext;
  isInitiatorRef.current = isInitiator;
  isMicMutedRef.current = isMicMuted;
  isCamOffRef.current = isCamOff;
  isScreenSharingRef.current = isScreenSharing;
  aiNoiseEnabledRef.current = aiNoiseSuppression;
  voiceEffectRef.current = voiceEffect;

  const myDisplayName =
    userProfile?.displayName || currentUser?.displayName || settings?.deviceName || 'ClSend User';
  const myAvatarUrl = userProfile?.customAvatarUrl || settings?.customAvatarUrl || currentUser?.photoURL || null;
  const myAvatarColor = userProfile?.avatarColor || '#10B981';
  const myDeviceName = settings?.deviceName || 'Web';

  const sendSignal = useCallback((payload: Record<string, unknown>, forceFirestore?: boolean) => {
    const useFs = forceFirestore !== undefined ? forceFirestore : useFirestoreFallbackRef.current;
    return clsendWebRtcClient.sendCallSignal(payload, useFs);
  }, []);

  const applyVideoSenderEncoding = useCallback(async (sender: RTCRtpSender, isScreen: boolean) => {
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = isScreen ? 3_500_000 : 1_500_000;
      (params as any).degradationPreference = isScreen ? 'maintain-resolution' : 'balanced';
      await sender.setParameters(params);
    } catch {}
  }, []);

  const stopAllMediaTracks = useCallback(() => {
    if (screenTrackRef.current) {
      try {
        screenTrackRef.current.onended = null;
        screenTrackRef.current.stop();
      } catch {}
      screenTrackRef.current = null;
    }
    if (displayAudioTrackRef.current) {
      try {
        displayAudioTrackRef.current.onended = null;
        displayAudioTrackRef.current.stop();
      } catch {}
      displayAudioTrackRef.current = null;
    }
    if (cameraTrackBeforeScreenRef.current) {
      try {
        cameraTrackBeforeScreenRef.current.stop();
      } catch {}
      cameraTrackBeforeScreenRef.current = null;
    }
    wasCamOffBeforeScreenRef.current = false;
    if (audioProcessorRef.current) {
      try {
        audioProcessorRef.current.destroy();
      } catch {}
      audioProcessorRef.current = null;
    }
    setAiNoiseReady(false);
    if (rawAudioTrackRef.current) {
      try {
        rawAudioTrackRef.current.stop();
      } catch {}
      rawAudioTrackRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      remoteStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setLocalStreamRevision((n) => n + 1);
    setRemoteStreamRevision((n) => n + 1);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
  }, []);

  const logCallSummaryToRoom = useCallback(
    async (
      cid: string,
      reason: CallEndReason,
      type: CallType,
      connectedSince: number | null,
      roomCtx: CallRoomContext | null,
      initiator: boolean
    ) => {
      if (!initiator || !currentUser?.uid) return;
      const roomId = roomCtx?.roomId;
      if (!roomId || roomId === PUBLIC_ANNOUNCEMENT_ROOM_ID) return;
      if (loggedCallIdsRef.current.has(cid)) return;
      loggedCallIdsRef.current.add(cid);

      const elapsedSec = connectedSince ? Math.max(1, Math.round((Date.now() - connectedSince) / 1000)) : 0;
      const prefix = type === 'video' ? '📹' : '📞';
      let summaryText = '';
      if (elapsedSec > 0) {
        const label =
          type === 'video'
            ? pick('Cuộc gọi video', 'Video call', '视频通话')
            : pick('Cuộc gọi thoại', 'Voice call', '语音通话');
        summaryText = `${prefix} ${label} • ${formatCallDuration(elapsedSec)}`;
      } else if (reason === 'declined') {
        summaryText = `${prefix} ${pick('Cuộc gọi bị từ chối', 'Call declined', '通话已拒绝')}`;
      } else if (reason === 'busy') {
        summaryText = `${prefix} ${pick('Người nhận đang bận', 'Recipient is busy', '对方忙线中')}`;
      } else if (reason === 'offline') {
        summaryText = `${prefix} ${pick('Cuộc gọi nhỡ (ngoại tuyến)', 'Missed call (offline)', '未接通话（离线）')}`;
      } else {
        summaryText = `${prefix} ${pick('Cuộc gọi nhỡ', 'Missed call', '未接通话')}`;
      }

      const nowIso = new Date().toISOString();
      try {
        const payload = cleanFirestoreObject({
          roomId,
          senderId: currentUser.uid,
          senderName: myDisplayName,
          senderDevice: myDeviceName,
          senderAvatar: myAvatarUrl || undefined,
          text: wrapSecureBase64Message(summaryText),
          createdAt: nowIso,
          timestamp: Date.now(),
          serverTimestamp: serverTimestamp(),
          isCallEvent: true,
          callType: type,
          callDurationSec: elapsedSec,
          callEndReason: reason,
        });
        await addDoc(collection(db, 'rooms', roomId, 'messages'), payload);
        if (roomCtx.isDirect) {
          updateDoc(doc(db, 'rooms', roomId), {
            lastMessageSenderId: currentUser.uid,
            lastMessageAt: nowIso,
          }).catch(() => {});
        }
      } catch {
        // Non-blocking audit log
      }
    },
    [currentUser?.uid, myAvatarUrl, myDeviceName, myDisplayName, pick]
  );

  const cleanupPeerConnection = useCallback(() => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (disconnectRecoveryTimerRef.current) {
      clearTimeout(disconnectRecoveryTimerRef.current);
      disconnectRecoveryTimerRef.current = null;
    }
    stopIncomingRingtone();
    stopOutgoingDialTone();
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    pendingIceRef.current = [];
    remoteDescSetRef.current = false;
    makingOfferRef.current = false;
    pendingRenegotiateRef.current = false;
  }, []);

  const finalizeCall = useCallback(
    (reason: CallEndReason, playSound = true) => {
      const activeCid = callIdRef.current;
      const activeType = callTypeRef.current;
      const connectedAt = connectedAtMsRef.current;
      const activeRoomCtx = roomContextRef.current;
      const wasInitiator = isInitiatorRef.current;

      cleanupPeerConnection();
      stopAllMediaTracks();
      clsendWebRtcClient.setCallFirestoreFallback(false);

      if (playSound && callStatusRef.current !== 'idle' && callStatusRef.current !== 'ended') {
        playCallEndedSound();
      }

      if (activeCid) {
        void logCallSummaryToRoom(activeCid, reason, activeType, connectedAt, activeRoomCtx, wasInitiator);
      }

      connectedAtMsRef.current = null;
      setEndReason(reason);
      setCallStatus('ended');
      setIsMinimized(false);
      setIsScreenSharing(false);
      setRemoteScreenSharing(false);
      setAudioPlaybackBlocked(false);

      if (endResetTimeoutRef.current) {
        clearTimeout(endResetTimeoutRef.current);
      }
      endResetTimeoutRef.current = setTimeout(() => {
        setCallId(null);
        setCallStatus('idle');
        setEndReason(null);
        setPeer(null);
        setRoomContext(null);
        setIsInitiator(false);
        setIsPeerRinging(false);
        setIsMicMuted(false);
        setIsCamOff(false);
        setRemoteMicMuted(false);
        setRemoteCamOff(false);
        setRemoteScreenSharing(false);
        setConnectionRoute('unknown');
        setDurationSec(0);
        setMediaWarning(null);
        setAudioPlaybackBlocked(false);
        useFirestoreFallbackRef.current = false;
      }, 1500);
    },
    [cleanupPeerConnection, logCallSummaryToRoom, stopAllMediaTracks]
  );

  const unlockRemoteAudio = useCallback(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    audioEl.muted = false;
    audioEl
      .play()
      .then(() => setAudioPlaybackBlocked(false))
      .catch(() => {});
  }, []);

  // Sync remote audio tracks continuously into the persistent hidden <audio> element
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    if (!remoteStream) {
      audioEl.srcObject = null;
      setAudioPlaybackBlocked(false);
      return;
    }
    const audioTracks = remoteStream.getAudioTracks();
    if (audioTracks.length > 0) {
      audioEl.srcObject = new MediaStream(audioTracks);
      audioEl.muted = false;
      audioEl
        .play()
        .then(() => setAudioPlaybackBlocked(false))
        .catch(() => setAudioPlaybackBlocked(true));
    } else {
      audioEl.srcObject = null;
      setAudioPlaybackBlocked(false);
    }
  }, [remoteStream, remoteStreamRevision]);

  // Live call duration timer
  useEffect(() => {
    if (callStatus !== 'connected') {
      if (callStatus === 'idle') setDurationSec(0);
      return;
    }
    if (!connectedAtMsRef.current) {
      connectedAtMsRef.current = Date.now();
    }
    setDurationSec(0);
    const interval = setInterval(() => {
      if (connectedAtMsRef.current) {
        setDurationSec(Math.max(0, Math.floor((Date.now() - connectedAtMsRef.current) / 1000)));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [callStatus]);

  const acquireLocalMedia = useCallback(
    async (wantVideo: boolean, facing: 'user' | 'environment'): Promise<{ stream: MediaStream; actualHasVideo: boolean; actualHasAudio: boolean }> => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setMediaWarning(
          pick(
            'Trình duyệt hoặc kết nối không bảo mật không hỗ trợ camera/micro.',
            'Camera/microphone requires a secure browser context (HTTPS).',
            '当前浏览器环境不支持访问麦克风/摄像头（需 HTTPS）。'
          )
        );
        return { stream: new MediaStream(), actualHasVideo: false, actualHasAudio: false };
      }

      if (wantVideo) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: !aiNoiseEnabledRef.current,
              autoGainControl: true,
            },
            video: {
              facingMode: facing,
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
          setMediaWarning(null);
          return {
            stream,
            actualHasVideo: stream.getVideoTracks().length > 0,
            actualHasAudio: stream.getAudioTracks().length > 0,
          };
        } catch {
          // Fall back to audio-only if camera fails or permission denied
        }
      }

      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: !aiNoiseEnabledRef.current,
            autoGainControl: true,
          },
          video: false,
        });
        if (wantVideo) {
          setMediaWarning(
            pick(
              'Không truy cập được camera — đang gọi bằng micro.',
              'Camera unavailable — continuing with microphone only.',
              '无法访问摄像头，已切换为语音通话。'
            )
          );
        } else {
          setMediaWarning(null);
        }
        return {
          stream: audioStream,
          actualHasVideo: false,
          actualHasAudio: audioStream.getAudioTracks().length > 0,
        };
      } catch {
        setMediaWarning(
          pick(
            'Không truy cập được micro/camera — bạn đang ở chế độ chỉ nghe/xem.',
            'Microphone/camera unavailable — joined in listen-only mode.',
            '无法访问麦克风/摄像头 — 已进入仅收听/观看模式。'
          )
        );
        return { stream: new MediaStream(), actualHasVideo: false, actualHasAudio: false };
      }
    },
    [pick]
  );

  const attachAudioProcessorToLocalStream = useCallback(async (cid: string, rawStream: MediaStream) => {
    const rawAudio = rawStream.getAudioTracks()[0] || null;
    if (!rawAudio) return;

    rawAudioTrackRef.current = rawAudio;
    if (audioProcessorRef.current) {
      try {
        audioProcessorRef.current.destroy();
      } catch {}
      audioProcessorRef.current = null;
    }

    const processor = await CallAudioProcessor.create(rawAudio, {
      aiNoiseSuppression: aiNoiseEnabledRef.current,
      voiceEffect: voiceEffectRef.current,
    });

    if (!processor) return;

    // Discard cleanly if user hung up or started a different call while WASM was initializing
    if (callIdRef.current !== cid || rawAudio.readyState !== 'live') {
      processor.destroy();
      return;
    }

    audioProcessorRef.current = processor;
    setAiNoiseReady(processor.isAiActive);

    const processedTrack = processor.processedTrack;
    if (!processedTrack) return;

    processedTrack.enabled = !isMicMutedRef.current;
    rawAudio.enabled = !isMicMutedRef.current;

    const currentLocal = localStreamRef.current;
    if (currentLocal) {
      currentLocal.getAudioTracks().forEach((oldTrack) => {
        if (oldTrack !== processedTrack) {
          currentLocal.removeTrack(oldTrack);
        }
      });
      currentLocal.addTrack(processedTrack);
      setLocalStreamRevision((n) => n + 1);
    }

    const pc = pcRef.current;
    if (pc && pc.signalingState !== 'closed') {
      const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (audioSender) {
        try {
          await audioSender.replaceTrack(processedTrack);
        } catch {}
      }
    }
  }, []);

  const inspectRoute = useCallback(async (pc: RTCPeerConnection) => {
    try {
      const stats = await pc.getStats();
      let selectedPair: any = null;
      const localCands = new Map<string, any>();
      stats.forEach((rep: any) => {
        if (rep.type === 'local-candidate') localCands.set(rep.id, rep);
        if (rep.type === 'candidate-pair' && (rep.selected || rep.nominated) && rep.state === 'succeeded') {
          selectedPair = rep;
        }
      });
      if (selectedPair?.localCandidateId) {
        const cType = String(localCands.get(selectedPair.localCandidateId)?.candidateType || '').toLowerCase();
        if (cType === 'host') setConnectionRoute('lan');
        else if (cType === 'srflx' || cType === 'prflx') setConnectionRoute('direct');
        else if (cType === 'relay') setConnectionRoute('relay');
      }
    } catch {}
  }, []);

  const createPeerConnection = useCallback(
    (cid: string, targetPeer: CallPeerInfo) => {
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {}
      }
      const pc = new RTCPeerConnection({ iceServers: getIceServersConfig() });
      pcRef.current = pc;
      remoteDescSetRef.current = false;
      pendingIceRef.current = [];

      const rStream = new MediaStream();
      remoteStreamRef.current = rStream;
      setRemoteStream(rStream);
      setRemoteStreamRevision((n) => n + 1);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          const sender = pc.addTrack(track, localStreamRef.current!);
          if (track.kind === 'video') {
            void applyVideoSenderEncoding(sender, isScreenSharingRef.current);
          }
        });
      }

      pc.ontrack = (ev) => {
        const target = remoteStreamRef.current || new MediaStream();
        const attachTrack = (t: MediaStreamTrack) => {
          if (t.kind === 'video') {
            // Keep only the latest incoming video track so a new screen share replaces an older camera/dead track
            target.getVideoTracks().forEach((existing) => {
              if (existing.id !== t.id) {
                target.removeTrack(existing);
              }
            });
            setRemoteCamOff(false);
            callTypeRef.current = 'video';
            setCallType('video');
          }
          if (!target.getTracks().some((existing) => existing.id === t.id)) {
            target.addTrack(t);
          }
          t.onended = () => {
            target.removeTrack(t);
            setRemoteStreamRevision((n) => n + 1);
          };
          t.onmute = () => {
            setRemoteStreamRevision((n) => n + 1);
          };
          t.onunmute = () => {
            if (t.kind === 'video') {
              setRemoteCamOff(false);
            }
            setRemoteStreamRevision((n) => n + 1);
          };
        };

        if (ev.streams && ev.streams[0]) {
          ev.streams[0].getTracks().forEach(attachTrack);
        }
        // Always ensure ev.track itself is attached even if stream omits it or differs
        if (ev.track) {
          attachTrack(ev.track);
        }
        remoteStreamRef.current = target;
        setRemoteStream(target);
        setRemoteStreamRevision((n) => n + 1);
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && callIdRef.current === cid) {
          sendSignal({
            type: 'call:ice',
            callId: cid,
            toUid: targetPeer.uid,
            toDeviceId: targetPeer.deviceId,
            candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate,
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (callIdRef.current !== cid) return;
        const st = pc.connectionState;
        if (st === 'connected') {
          if (disconnectRecoveryTimerRef.current) {
            clearTimeout(disconnectRecoveryTimerRef.current);
            disconnectRecoveryTimerRef.current = null;
          }
          if (callStatusRef.current !== 'connected') {
            connectedAtMsRef.current = Date.now();
            setCallStatus('connected');
            playCallConnectedSound();
          }
          void inspectRoute(pc);
        } else if (st === 'disconnected') {
          if (!disconnectRecoveryTimerRef.current && isInitiatorRef.current) {
            disconnectRecoveryTimerRef.current = setTimeout(async () => {
              disconnectRecoveryTimerRef.current = null;
              if (callIdRef.current !== cid || pcRef.current !== pc) return;
              if (pc.connectionState === 'disconnected' && pc.signalingState === 'stable') {
                try {
                  pc.restartIce();
                  const offer = await pc.createOffer({ iceRestart: true });
                  if (pc.signalingState === 'stable' && callIdRef.current === cid) {
                    await pc.setLocalDescription(offer);
                    sendSignal({
                      type: 'call:offer',
                      callId: cid,
                      toUid: targetPeer.uid,
                      toDeviceId: targetPeer.deviceId,
                      sdp: pc.localDescription,
                      callType: callTypeRef.current,
                    });
                  }
                } catch {}
              }
            }, 2500);
          }
        } else if (st === 'failed') {
          finalizeCall('error');
        }
      };

      return pc;
    },
    [applyVideoSenderEncoding, finalizeCall, inspectRoute, sendSignal]
  );

  const findVideoTransceiver = (pc: RTCPeerConnection): RTCRtpTransceiver | null => {
    try {
      const list = pc.getTransceivers ? pc.getTransceivers() : [];
      return (
        list.find((t) => t.sender?.track?.kind === 'video' || t.receiver?.track?.kind === 'video') ||
        null
      );
    } catch {
      return null;
    }
  };

  const sendOfferOnPc = useCallback(
    async (pc: RTCPeerConnection, cid: string, targetPeer: CallPeerInfo) => {
      if (callIdRef.current !== cid || pcRef.current !== pc) return;
      if (makingOfferRef.current) {
        pendingRenegotiateRef.current = true;
        return;
      }
      makingOfferRef.current = true;
      try {
        // Wait briefly if a remote offer/answer exchange is settling
        if (pc.signalingState !== 'stable') {
          await new Promise<void>((resolve) => {
            const timeout = setTimeout(resolve, 1600);
            const onSig = () => {
              if (pc.signalingState === 'stable') {
                clearTimeout(timeout);
                pc.removeEventListener('signalingstatechange', onSig);
                resolve();
              }
            };
            pc.addEventListener('signalingstatechange', onSig);
          });
        }
        if (callIdRef.current !== cid || pcRef.current !== pc) return;
        if (pc.signalingState !== 'stable') {
          pendingRenegotiateRef.current = true;
          return;
        }
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        if (callIdRef.current !== cid || pcRef.current !== pc || pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        sendSignal({
          type: 'call:offer',
          callId: cid,
          toUid: targetPeer.uid,
          toDeviceId: targetPeer.deviceId,
          sdp: pc.localDescription,
          callType: callTypeRef.current,
        });
      } catch {
        // Only terminate if no media connection exists yet
        if (callStatusRef.current === 'connecting') {
          finalizeCall('error');
        }
      } finally {
        makingOfferRef.current = false;
        if (
          pendingRenegotiateRef.current &&
          callIdRef.current === cid &&
          pcRef.current === pc &&
          pc.signalingState === 'stable'
        ) {
          pendingRenegotiateRef.current = false;
          void sendOfferOnPc(pc, cid, targetPeer);
        }
      }
    },
    [finalizeCall, sendSignal]
  );

  const startCall = useCallback(
    async (input: StartCallInput) => {
      if (!currentUser?.uid) return;
      if (!input.targetUid || input.targetUid === currentUser.uid || input.targetUid === 'u_clsend_official') {
        showGlobalToast(
          pick('Không thể gọi tới tài khoản này.', 'Cannot call this account.', '无法呼叫此账号。'),
          'info'
        );
        return;
      }
      if (callStatusRef.current !== 'idle') {
        showGlobalToast(
          pick('Bạn đang trong một cuộc gọi khác.', 'You are already in another call.', '您正在另一通通话中。'),
          'info'
        );
        return;
      }
      if (typeof RTCPeerConnection === 'undefined') {
        showGlobalToast(
          pick('Trình duyệt không hỗ trợ gọi WebRTC.', 'WebRTC calling is not supported in this browser.', '当前浏览器不支持 WebRTC 通话。'),
          'error'
        );
        return;
      }

      if (endResetTimeoutRef.current) {
        clearTimeout(endResetTimeoutRef.current);
        endResetTimeoutRef.current = null;
      }

      const cid = `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const targetPeer: CallPeerInfo = {
        uid: input.targetUid,
        deviceId: input.targetDeviceId,
        displayName: input.displayName || pick('Người dùng', 'User', '用户'),
        avatarUrl: input.avatarUrl || null,
        avatarColor: input.avatarColor || '#10B981',
        deviceName: input.deviceName,
      };

      const wantVideo = input.callType === 'video';
      const initialFacing: 'user' | 'environment' = 'user';
      setFacingMode(initialFacing);
      setCallId(cid);
      setCallType(input.callType);
      setPeer(targetPeer);
      setRoomContext(input.roomContext || null);
      setIsInitiator(true);
      setIsPeerRinging(false);
      setEndReason(null);
      setRemoteMicMuted(false);
      setRemoteCamOff(!wantVideo);
      setIsScreenSharing(false);
      setRemoteScreenSharing(false);
      setIsMinimized(false);
      setConnectionRoute('unknown');
      setDurationSec(0);
      connectedAtMsRef.current = null;
      const needsFs = !clsendWebRtcClient.isSignalingSocketOpen();
      useFirestoreFallbackRef.current = needsFs;
      clsendWebRtcClient.setCallFirestoreFallback(needsFs);
      setAudioPlaybackBlocked(false);
      setCallStatus('outgoing');

      const { stream, actualHasVideo, actualHasAudio } = await acquireLocalMedia(wantVideo, initialFacing);
      if (callIdRef.current !== cid) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        return;
      }

      localStreamRef.current = stream;
      setLocalStream(stream);
      setLocalStreamRevision((n) => n + 1);
      setIsMicMuted(!actualHasAudio);
      setIsCamOff(!actualHasVideo);
      if (actualHasAudio) {
        void attachAudioProcessorToLocalStream(cid, stream);
      }

      const sent = sendSignal({
        type: 'call:invite',
        callId: cid,
        toUid: targetPeer.uid,
        toDeviceId: targetPeer.deviceId,
        callType: input.callType,
        callerName: myDisplayName,
        callerAvatar: myAvatarUrl || undefined,
        callerAvatarColor: myAvatarColor,
        callerDeviceName: myDeviceName,
        roomId: input.roomContext?.roomId,
        roomName: input.roomContext?.roomName,
        isDirect: input.roomContext?.isDirect,
      });

      if (!sent) {
        finalizeCall('offline');
        return;
      }

      startOutgoingDialTone();

      if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = setTimeout(() => {
        if (callIdRef.current === cid && callStatusRef.current === 'outgoing') {
          sendSignal({
            type: 'call:hangup',
            callId: cid,
            toUid: targetPeer.uid,
            toDeviceId: targetPeer.deviceId,
            reason: 'missed',
          });
          finalizeCall('missed');
        }
      }, RING_TIMEOUT_MS);
    },
    [
      acquireLocalMedia,
      currentUser?.uid,
      finalizeCall,
      myAvatarColor,
      myAvatarUrl,
      myDeviceName,
      myDisplayName,
      attachAudioProcessorToLocalStream,
      pick,
      sendSignal,
    ]
  );

  const acceptIncomingCall = useCallback(async () => {
    const cid = callIdRef.current;
    const targetPeer = peerRef.current;
    if (!cid || !targetPeer || callStatusRef.current !== 'incoming') return;

    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    stopIncomingRingtone();
    setCallStatus('connecting');
    setIsMinimized(false);

    const wantVideo = callTypeRef.current === 'video';
    const { stream, actualHasVideo, actualHasAudio } = await acquireLocalMedia(wantVideo, facingMode);
    if (callIdRef.current !== cid) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      return;
    }

    localStreamRef.current = stream;
    setLocalStream(stream);
    setLocalStreamRevision((n) => n + 1);
    setIsMicMuted(!actualHasAudio);
    setIsCamOff(!actualHasVideo);
    if (actualHasAudio) {
      void attachAudioProcessorToLocalStream(cid, stream);
    }

    createPeerConnection(cid, targetPeer);

    sendSignal({
      type: 'call:accept',
      callId: cid,
      toUid: targetPeer.uid,
      toDeviceId: targetPeer.deviceId,
    });

    sendSignal({
      type: 'call:media_state',
      callId: cid,
      toUid: targetPeer.uid,
      toDeviceId: targetPeer.deviceId,
      micMuted: !actualHasAudio,
      camOff: !actualHasVideo,
      screenSharing: false,
    });
  }, [acquireLocalMedia, createPeerConnection, facingMode, sendSignal]);

  const declineIncomingCall = useCallback(() => {
    const cid = callIdRef.current;
    const targetPeer = peerRef.current;
    if (!cid || !targetPeer || callStatusRef.current !== 'incoming') return;

    sendSignal({
      type: 'call:decline',
      callId: cid,
      toUid: targetPeer.uid,
      toDeviceId: targetPeer.deviceId,
      reason: 'declined',
    });
    finalizeCall('declined', false);
  }, [finalizeCall, sendSignal]);

  const hangupCall = useCallback(() => {
    const cid = callIdRef.current;
    const targetPeer = peerRef.current;
    const status = callStatusRef.current;
    if (!cid || status === 'idle' || status === 'ended') return;

    const reason: CallEndReason = status === 'outgoing' ? 'cancelled' : 'ended';
    if (targetPeer) {
      sendSignal({
        type: 'call:hangup',
        callId: cid,
        toUid: targetPeer.uid,
        toDeviceId: targetPeer.deviceId,
        reason,
      });
    }
    finalizeCall(reason);
  }, [finalizeCall, sendSignal]);

  const toggleAiNoiseSuppression = useCallback(async () => {
    const next = !aiNoiseEnabledRef.current;
    aiNoiseEnabledRef.current = next;
    setAiNoiseSuppression(next);

    const processor = audioProcessorRef.current;
    if (processor) {
      const active = await processor.setAiNoiseSuppression(next);
      setAiNoiseReady(active);
      return;
    }

    const rawAudio = rawAudioTrackRef.current || localStreamRef.current?.getAudioTracks()[0] || null;
    if (rawAudio) {
      await rawAudio
        .applyConstraints({
          echoCancellation: true,
          autoGainControl: true,
          noiseSuppression: !next,
        })
        .catch(() => {});
    }
  }, []);

  const setVoiceEffect = useCallback((effect: VoiceEffectId) => {
    voiceEffectRef.current = effect;
    setVoiceEffectState(effect);
    if (audioProcessorRef.current) {
      audioProcessorRef.current.setVoiceEffect(effect);
    }
  }, []);

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0 && !rawAudioTrackRef.current) {
      showGlobalToast(
        pick('Không tìm thấy micro trên thiết bị.', 'No microphone found on this device.', '未检测到麦克风设备。'),
        'info'
      );
      return;
    }
    const nextMuted = !isMicMutedRef.current;
    audioTracks.forEach((t) => {
      t.enabled = !nextMuted;
    });
    if (rawAudioTrackRef.current) {
      rawAudioTrackRef.current.enabled = !nextMuted;
    }
    setIsMicMuted(nextMuted);

    const cid = callIdRef.current;
    const targetPeer = peerRef.current;
    if (cid && targetPeer) {
      sendSignal({
        type: 'call:media_state',
        callId: cid,
        toUid: targetPeer.uid,
        toDeviceId: targetPeer.deviceId,
        micMuted: nextMuted,
        camOff: isCamOffRef.current,
        screenSharing: isScreenSharingRef.current,
      });
    }
  }, [pick, sendSignal]);

  const toggleCamera = useCallback(async () => {
    const cid = callIdRef.current;
    const targetPeer = peerRef.current;
    const stream = localStreamRef.current;
    if (!stream) return;

    if (isScreenSharingRef.current) {
      showGlobalToast(
        pick('Hãy tắt chia sẻ màn hình trước khi đổi camera.', 'Stop screen sharing before toggling camera.', '请先停止屏幕共享再切换摄像头。'),
        'info'
      );
      return;
    }

    const existingVideoTracks = stream.getVideoTracks();
    if (existingVideoTracks.length > 0) {
      const nextCamOff = !isCamOffRef.current;
      existingVideoTracks.forEach((t) => {
        t.enabled = !nextCamOff;
      });
      setIsCamOff(nextCamOff);
      if (cid && targetPeer) {
        sendSignal({
          type: 'call:media_state',
          callId: cid,
          toUid: targetPeer.uid,
          toDeviceId: targetPeer.deviceId,
          micMuted: isMicMutedRef.current,
          camOff: nextCamOff,
          screenSharing: false,
        });
      }
      return;
    }

    // Upgrade voice call -> video call dynamically
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      const newVideoTrack = camStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      stream.addTrack(newVideoTrack);
      setLocalStreamRevision((n) => n + 1);
      setIsCamOff(false);
      setCallType('video');
      callTypeRef.current = 'video';

      const pc = pcRef.current;
      if (pc && targetPeer && cid) {
        const videoTransceiver = findVideoTransceiver(pc);
        if (videoTransceiver) {
          const needsDirectionUpgrade =
            videoTransceiver.direction !== 'sendrecv' && videoTransceiver.direction !== 'sendonly';
          const needsRenegotiation =
            needsDirectionUpgrade ||
            (videoTransceiver.currentDirection !== 'sendrecv' &&
              videoTransceiver.currentDirection !== 'sendonly');
          try {
            if (needsDirectionUpgrade) {
              videoTransceiver.direction = 'sendrecv';
            }
          } catch {}
          await videoTransceiver.sender.replaceTrack(newVideoTrack);
          void applyVideoSenderEncoding(videoTransceiver.sender, false);
          if (needsRenegotiation) {
            await sendOfferOnPc(pc, cid, targetPeer);
          }
        } else {
          const addedSender = pc.addTrack(newVideoTrack, stream);
          void applyVideoSenderEncoding(addedSender, false);
          await sendOfferOnPc(pc, cid, targetPeer);
        }
        sendSignal({
          type: 'call:media_state',
          callId: cid,
          toUid: targetPeer.uid,
          toDeviceId: targetPeer.deviceId,
          micMuted: isMicMutedRef.current,
          camOff: false,
          screenSharing: false,
          callType: 'video',
        });
      }
    } catch {
      showGlobalToast(
        pick('Không thể bật camera — kiểm tra quyền camera trên thiết bị.', 'Could not start camera — check camera permission.', '无法开启摄像头，请检查权限设置。'),
        'error'
      );
    }
  }, [facingMode, pick, sendOfferOnPc, sendSignal]);

  const switchCamera = useCallback(async () => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream || isScreenSharingRef.current) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;

    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    try {
      const nextCam = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const newTrack = nextCam.getVideoTracks()[0];
      if (!newTrack) return;

      const oldTracks = stream.getVideoTracks();
      oldTracks.forEach((t) => {
        stream.removeTrack(t);
        try {
          t.stop();
        } catch {}
      });
      newTrack.enabled = !isCamOffRef.current;
      stream.addTrack(newTrack);
      setFacingMode(nextFacing);
      setLocalStreamRevision((n) => n + 1);

      if (pc) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video' || !s.track);
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
      }
    } catch {
      showGlobalToast(
        pick('Thiết bị không có camera phụ để chuyển.', 'No secondary camera available to switch.', '设备没有可切换的其他摄像头。'),
        'info'
      );
    }
  }, [facingMode, pick]);

  const stopScreenShareInternal = useCallback(async () => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    const cid = callIdRef.current;
    const targetPeer = peerRef.current;

    const sTrack = screenTrackRef.current;
    if (sTrack) {
      sTrack.onended = null;
      if (stream) stream.removeTrack(sTrack);
      try {
        sTrack.stop();
      } catch {}
      screenTrackRef.current = null;
    }

    const dAudioTrack = displayAudioTrackRef.current;
    if (dAudioTrack) {
      dAudioTrack.onended = null;
      if (pc) {
        const audioSender = pc.getSenders().find((s) => s.track === dAudioTrack);
        if (audioSender) {
          await audioSender.replaceTrack(null).catch(() => {});
        }
      }
      try {
        dAudioTrack.stop();
      } catch {}
      displayAudioTrackRef.current = null;
    }

    const restoredTrack = cameraTrackBeforeScreenRef.current;
    cameraTrackBeforeScreenRef.current = null;
    const prevCamOff = wasCamOffBeforeScreenRef.current;
    wasCamOffBeforeScreenRef.current = false;

    const hasRestoredCamera = Boolean(restoredTrack && restoredTrack.readyState === 'live' && stream);

    if (hasRestoredCamera && restoredTrack && stream) {
      restoredTrack.enabled = !prevCamOff;
      stream.addTrack(restoredTrack);
      setIsCamOff(prevCamOff);
      isCamOffRef.current = prevCamOff;
      if (pc) {
        const vTransceiver = findVideoTransceiver(pc);
        const sender = vTransceiver?.sender || pc.getSenders().find((s) => s.track?.kind === 'video' || s.track === sTrack);
        if (sender) {
          await sender.replaceTrack(restoredTrack).catch(() => {});
          void applyVideoSenderEncoding(sender, false);
        }
      }
    } else {
      setIsCamOff(true);
      isCamOffRef.current = true;
      if (pc) {
        const vTransceiver = findVideoTransceiver(pc);
        const sender = vTransceiver?.sender || (sTrack ? pc.getSenders().find((s) => s.track === sTrack) : null);
        if (sender) {
          await sender.replaceTrack(null).catch(() => {});
          void applyVideoSenderEncoding(sender, false);
        }
      }
    }

    setIsScreenSharing(false);
    isScreenSharingRef.current = false;
    setLocalStreamRevision((n) => n + 1);

    if (cid && targetPeer) {
      sendSignal({
        type: 'call:media_state',
        callId: cid,
        toUid: targetPeer.uid,
        toDeviceId: targetPeer.deviceId,
        micMuted: isMicMutedRef.current,
        camOff: !hasRestoredCamera || prevCamOff,
        screenSharing: false,
      });
    }
  }, [applyVideoSenderEncoding, sendSignal]);

  const toggleScreenShare = useCallback(async () => {
    if (isScreenSharingRef.current) {
      await stopScreenShareInternal();
      return;
    }

    if (typeof navigator === 'undefined' || !(navigator.mediaDevices as any)?.getDisplayMedia) {
      showGlobalToast(
        pick('Trình duyệt hiện tại không hỗ trợ chia sẻ màn hình.', 'Screen sharing is not supported in this browser.', '当前浏览器不支持屏幕共享。'),
        'info'
      );
      return;
    }

    const cid = callIdRef.current;
    const targetPeer = peerRef.current;
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream || !pc || !cid || !targetPeer) return;

    try {
      const videoConstraints: MediaTrackConstraints & { cursor?: string } = {
        width: { ideal: 1920, max: 3840 },
        height: { ideal: 1080, max: 2160 },
        frameRate: { ideal: 30, max: 60 },
        cursor: 'always',
      };

      let displayStream: MediaStream;
      try {
        displayStream = await (navigator.mediaDevices as any).getDisplayMedia({
          video: videoConstraints,
          audio: true,
        });
      } catch {
        displayStream = await (navigator.mediaDevices as any).getDisplayMedia({
          video: videoConstraints,
          audio: false,
        });
      }

      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      if ('contentHint' in screenTrack) {
        try {
          screenTrack.contentHint = 'detail';
        } catch {}
      }

      wasCamOffBeforeScreenRef.current = isCamOffRef.current;
      const prevCamTrack = stream.getVideoTracks().find((t) => t.readyState === 'live') || null;
      cameraTrackBeforeScreenRef.current = prevCamTrack;
      stream.getVideoTracks().forEach((t) => stream.removeTrack(t));

      screenTrackRef.current = screenTrack;
      screenTrack.onended = () => {
        void stopScreenShareInternal();
      };

      const displayAudioTrack = displayStream.getAudioTracks()[0] || null;
      let addedNewTrack = false;
      if (displayAudioTrack) {
        displayAudioTrackRef.current = displayAudioTrack;
        displayAudioTrack.onended = () => {
          if (displayAudioTrackRef.current === displayAudioTrack) {
            displayAudioTrackRef.current = null;
          }
        };
        pc.addTrack(displayAudioTrack, stream);
        addedNewTrack = true;
      }

      stream.addTrack(screenTrack);
      setIsScreenSharing(true);
      isScreenSharingRef.current = true;
      setIsCamOff(false);
      isCamOffRef.current = false;
      setCallType('video');
      callTypeRef.current = 'video';
      setLocalStreamRevision((n) => n + 1);

      const videoTransceiver = findVideoTransceiver(pc);
      if (videoTransceiver) {
        // Ensure recvonly/inactive video transceivers (created on audio calls with offerToReceiveVideo) actually send!
        const needsDirectionUpgrade =
          videoTransceiver.direction !== 'sendrecv' && videoTransceiver.direction !== 'sendonly';
        const needsRenegotiation =
          addedNewTrack ||
          needsDirectionUpgrade ||
          (videoTransceiver.currentDirection !== 'sendrecv' &&
            videoTransceiver.currentDirection !== 'sendonly');
        try {
          if (needsDirectionUpgrade) {
            videoTransceiver.direction = 'sendrecv';
          }
        } catch {}
        await videoTransceiver.sender.replaceTrack(screenTrack);
        await applyVideoSenderEncoding(videoTransceiver.sender, true);
        if (needsRenegotiation) {
          await sendOfferOnPc(pc, cid, targetPeer);
        }
      } else {
        const newSender = pc.addTrack(screenTrack, stream);
        await applyVideoSenderEncoding(newSender, true);
        await sendOfferOnPc(pc, cid, targetPeer);
      }

      sendSignal({
        type: 'call:media_state',
        callId: cid,
        toUid: targetPeer.uid,
        toDeviceId: targetPeer.deviceId,
        micMuted: isMicMutedRef.current,
        camOff: false,
        screenSharing: true,
        callType: 'video',
      });
    } catch {
      // User dismissed screen picker
    }
  }, [applyVideoSenderEncoding, pick, sendOfferOnPc, sendSignal, stopScreenShareInternal]);

  // Listen to WebSocket + Firestore call:* signals
  useEffect(() => {
    if (!currentUser?.uid) return;
    const myDevId = getClientDeviceId();

    const unsub = clsendWebRtcClient.onCallSignal(async (msg) => {
      const type = String(msg.type || '');
      const msgCallId = String(msg.callId || '');
      const fromUid = String(msg.fromUid || '');
      const fromDeviceId = String(msg.fromDeviceId || '');

      if (type === 'call:invite') {
        if (!msgCallId || !fromUid || fromUid === currentUser.uid) return;
        if (msg.toDeviceId && msg.toDeviceId !== myDevId) return;

        if (!allowIncomingFromPeer(fromUid)) {
          clsendWebRtcClient.sendCallSignal(
            {
              type: 'call:decline',
              callId: msgCallId,
              toUid: fromUid,
              toDeviceId: fromDeviceId,
              reason: 'declined',
            },
            !clsendWebRtcClient.isSignalingSocketOpen()
          );
          return;
        }

        if (callStatusRef.current !== 'idle') {
          clsendWebRtcClient.sendCallSignal(
            {
              type: 'call:decline',
              callId: msgCallId,
              toUid: fromUid,
              toDeviceId: fromDeviceId,
              reason: 'busy',
            },
            !clsendWebRtcClient.isSignalingSocketOpen()
          );
          return;
        }

        if (endResetTimeoutRef.current) {
          clearTimeout(endResetTimeoutRef.current);
          endResetTimeoutRef.current = null;
        }

        const incomingType: CallType = msg.callType === 'video' ? 'video' : 'audio';
        const callerPeer: CallPeerInfo = {
          uid: fromUid,
          deviceId: fromDeviceId || undefined,
          displayName: String(msg.callerName || pick('Người dùng', 'User', '用户')),
          avatarUrl: msg.callerAvatar ? String(msg.callerAvatar) : null,
          avatarColor: String(msg.callerAvatarColor || '#10B981'),
          deviceName: msg.callerDeviceName ? String(msg.callerDeviceName) : undefined,
        };

        useFirestoreFallbackRef.current = !clsendWebRtcClient.isSignalingSocketOpen();
        clsendWebRtcClient.setCallFirestoreFallback(useFirestoreFallbackRef.current);
        setCallId(msgCallId);
        setCallType(incomingType);
        setPeer(callerPeer);
        setRoomContext(
          msg.roomId
            ? { roomId: String(msg.roomId), roomName: msg.roomName ? String(msg.roomName) : undefined, isDirect: Boolean(msg.isDirect) }
            : null
        );
        setIsInitiator(false);
        setIsPeerRinging(false);
        setEndReason(null);
        setRemoteMicMuted(false);
        setRemoteCamOff(incomingType !== 'video');
        setIsScreenSharing(false);
        setRemoteScreenSharing(false);
        setIsMinimized(false);
        setConnectionRoute('unknown');
        setDurationSec(0);
        connectedAtMsRef.current = null;
        setCallStatus('incoming');

        startIncomingRingtone();
        sendSignal({
          type: 'call:ringing',
          callId: msgCallId,
          toUid: fromUid,
          toDeviceId: fromDeviceId,
        });

        if (typeof document !== 'undefined' && document.hidden) {
          sendDesktopMessageNotification({
            senderName: callerPeer.displayName,
            text:
              incomingType === 'video'
                ? pick('Đang gọi video cho bạn trên ClSend...', 'Incoming video call on ClSend...', 'ClSend 来电：视频通话...')
                : pick('Đang gọi thoại cho bạn trên ClSend...', 'Incoming voice call on ClSend...', 'ClSend 来电：语音通话...'),
            category: 'chat',
          });
        }

        if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = setTimeout(() => {
          if (callIdRef.current === msgCallId && callStatusRef.current === 'incoming') {
            finalizeCall('missed', false);
          }
        }, RING_TIMEOUT_MS + 3000);
        return;
      }

      if (type === 'call:answered_elsewhere') {
        if (callIdRef.current === msgCallId && callStatusRef.current === 'incoming' && msg.acceptedDeviceId !== myDevId) {
          finalizeCall('ended', false);
        }
        return;
      }

      if (type === 'call:peer_offline') {
        if (callIdRef.current === msgCallId && callStatusRef.current === 'outgoing') {
          // If WebSocket says peer is offline, try mirroring the invite once over Firestore signaling
          if (!useFirestoreFallbackRef.current) {
            useFirestoreFallbackRef.current = true;
            clsendWebRtcClient.setCallFirestoreFallback(true);
            const targetPeer = peerRef.current;
            if (targetPeer) {
              clsendWebRtcClient.sendCallSignal(
                {
                  type: 'call:invite',
                  callId: msgCallId,
                  toUid: targetPeer.uid,
                  toDeviceId: targetPeer.deviceId,
                  callType: callTypeRef.current,
                  callerName: myDisplayName,
                  callerAvatar: myAvatarUrl || undefined,
                  callerAvatarColor: myAvatarColor,
                  callerDeviceName: myDeviceName,
                  roomId: roomContextRef.current?.roomId,
                  roomName: roomContextRef.current?.roomName,
                  isDirect: roomContextRef.current?.isDirect,
                },
                true
              );
              return;
            }
          }
          finalizeCall('offline');
        }
        return;
      }

      if (!msgCallId || callIdRef.current !== msgCallId) return;

      if (type === 'call:ringing') {
        if (callStatusRef.current === 'outgoing') {
          setIsPeerRinging(true);
        }
        return;
      }

      if (type === 'call:accept') {
        if (callStatusRef.current !== 'outgoing') return;
        if (ringTimeoutRef.current) {
          clearTimeout(ringTimeoutRef.current);
          ringTimeoutRef.current = null;
        }
        stopOutgoingDialTone();
        setCallStatus('connecting');

        const boundPeer: CallPeerInfo = {
          ...(peerRef.current || { uid: fromUid, displayName: 'Peer' }),
          deviceId: fromDeviceId || peerRef.current?.deviceId,
        };
        setPeer(boundPeer);
        peerRef.current = boundPeer;

        // Tell any other signed-in devices of the callee to stop ringing
        if (fromDeviceId) {
          sendSignal({
            type: 'call:answered_elsewhere',
            callId: msgCallId,
            toUid: boundPeer.uid,
            acceptedDeviceId: fromDeviceId,
          });
        }

        const pc = createPeerConnection(msgCallId, boundPeer);
        await sendOfferOnPc(pc, msgCallId, boundPeer);
        sendSignal({
          type: 'call:media_state',
          callId: msgCallId,
          toUid: boundPeer.uid,
          toDeviceId: boundPeer.deviceId,
          micMuted: isMicMutedRef.current,
          camOff: isCamOffRef.current,
          screenSharing: isScreenSharingRef.current,
        });
        return;
      }

      if (type === 'call:decline') {
        const reason: CallEndReason = msg.reason === 'busy' ? 'busy' : 'declined';
        finalizeCall(reason);
        return;
      }

      if (type === 'call:hangup') {
        const reason: CallEndReason =
          msg.reason === 'missed'
            ? 'missed'
            : msg.reason === 'cancelled'
            ? 'cancelled'
            : 'ended';
        finalizeCall(reason);
        return;
      }

      if (type === 'call:media_state') {
        if (typeof msg.micMuted === 'boolean') setRemoteMicMuted(msg.micMuted);
        if (typeof msg.camOff === 'boolean') setRemoteCamOff(msg.camOff);
        if (typeof msg.screenSharing === 'boolean') {
          setRemoteScreenSharing(msg.screenSharing);
          if (msg.screenSharing) {
            setRemoteCamOff(false);
            callTypeRef.current = 'video';
            setCallType('video');
          }
        }
        if (msg.callType === 'video' && callTypeRef.current === 'audio') {
          callTypeRef.current = 'video';
          setCallType('video');
        }
        return;
      }

      if (type === 'call:offer' && msg.sdp) {
        const targetPeer = peerRef.current;
        if (!targetPeer) return;
        const pc = pcRef.current || createPeerConnection(msgCallId, targetPeer);
        try {
          if (msg.callType === 'video' && callTypeRef.current === 'audio') {
            callTypeRef.current = 'video';
            setCallType('video');
          }
          const polite = !isInitiatorRef.current;
          const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
          if (offerCollision) {
            if (!polite) {
              // Impolite peer lets its own in-flight offer complete first, then re-offers
              pendingRenegotiateRef.current = true;
              return;
            }
            // Polite peer rolls back local offer so incoming media/screen-share offer succeeds
            if (pc.signalingState !== 'stable') {
              pendingRenegotiateRef.current = true;
              await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit).catch(() => {});
            }
          }
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          remoteDescSetRef.current = true;
          for (const c of pendingIceRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          pendingIceRef.current = [];

          // Keep local video/screen-share track actively sending when answering a remote offer
          const activeLocalVideo =
            screenTrackRef.current ||
            (!isCamOffRef.current
              ? localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null
              : null);
          if (activeLocalVideo && activeLocalVideo.readyState === 'live') {
            const vTransceiver = findVideoTransceiver(pc);
            if (vTransceiver) {
              try {
                if (vTransceiver.direction !== 'sendrecv' && vTransceiver.direction !== 'sendonly') {
                  vTransceiver.direction = 'sendrecv';
                }
              } catch {}
              if (vTransceiver.sender.track !== activeLocalVideo) {
                await vTransceiver.sender.replaceTrack(activeLocalVideo).catch(() => {});
              }
            }
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal({
            type: 'call:answer',
            callId: msgCallId,
            toUid: targetPeer.uid,
            toDeviceId: fromDeviceId || targetPeer.deviceId,
            sdp: pc.localDescription,
          });

          if (pendingRenegotiateRef.current && callIdRef.current === msgCallId && pcRef.current === pc && pc.signalingState === 'stable') {
            pendingRenegotiateRef.current = false;
            void sendOfferOnPc(pc, msgCallId, targetPeer);
          }
        } catch {
          if (callStatusRef.current === 'connecting') {
            finalizeCall('error');
          }
        }
        return;
      }

      if (type === 'call:answer' && msg.sdp) {
        const pc = pcRef.current;
        const targetPeer = peerRef.current;
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          remoteDescSetRef.current = true;
          for (const c of pendingIceRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          pendingIceRef.current = [];

          if (
            pendingRenegotiateRef.current &&
            targetPeer &&
            callIdRef.current === msgCallId &&
            pcRef.current === pc &&
            pc.signalingState === 'stable'
          ) {
            pendingRenegotiateRef.current = false;
            void sendOfferOnPc(pc, msgCallId, targetPeer);
          }
        } catch {
          finalizeCall('error');
        }
        return;
      }

      if (type === 'call:ice' && msg.candidate) {
        const pc = pcRef.current;
        if (!pc || !remoteDescSetRef.current) {
          pendingIceRef.current.push(msg.candidate);
        } else {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        }
      }
    });

    return () => {
      unsub();
    };
  }, [
    createPeerConnection,
    currentUser?.uid,
    finalizeCall,
    myAvatarColor,
    myAvatarUrl,
    myDeviceName,
    myDisplayName,
    pick,
    sendOfferOnPc,
    sendSignal,
  ]);

  // Cleanly hang up if user closes tab/browser mid-call or signs out
  useEffect(() => {
    const handleUnload = () => {
      const cid = callIdRef.current;
      const targetPeer = peerRef.current;
      if (cid && targetPeer && callStatusRef.current !== 'idle' && callStatusRef.current !== 'ended') {
        sendSignal({
          type: 'call:hangup',
          callId: cid,
          toUid: targetPeer.uid,
          toDeviceId: targetPeer.deviceId,
          reason: 'ended',
        });
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => window.removeEventListener('beforeunload', handleUnload);
  }, [sendSignal]);

  useEffect(() => {
    if (!currentUser?.uid && callStatusRef.current !== 'idle') {
      finalizeCall('ended', false);
    }
  }, [currentUser?.uid, finalizeCall]);

  useEffect(() => {
    return () => {
      if (endResetTimeoutRef.current) clearTimeout(endResetTimeoutRef.current);
      cleanupPeerConnection();
      stopAllMediaTracks();
    };
  }, [cleanupPeerConnection, stopAllMediaTracks]);

  const value: CallContextValue = {
    callId,
    callStatus,
    callType,
    endReason,
    peer,
    roomContext,
    localStream,
    remoteStream,
    localStreamRevision,
    remoteStreamRevision,
    isInitiator,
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
    aiNoiseReady,
    voiceEffect,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    hangupCall,
    toggleMic,
    toggleAiNoiseSuppression,
    setVoiceEffect,
    toggleCamera,
    switchCamera,
    toggleScreenShare,
    setMinimized: setIsMinimized,
    unlockRemoteAudio,
  };

  return (
    <CallContext.Provider value={value}>
      {children}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
    </CallContext.Provider>
  );
};

export function useCall(): CallContextValue {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error('useCall must be used inside a CallProvider');
  }
  return ctx;
}
