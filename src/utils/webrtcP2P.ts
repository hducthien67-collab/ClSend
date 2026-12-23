import { collection, addDoc, query, where, onSnapshot, deleteDoc } from '../supabase/firestoreCompat';
import { db, supabase } from '../supabase/config';
import { storeFileBlobLocally } from './idbStorage';
import { allowIncomingFromPeer } from './peerSafety';
import { inspectFileSecurity } from './fileSecurity';
import { getCachedClientNetworkFingerprint, setCachedClientNetworkFingerprint } from './networkContext';
import { getRuntimeApiOrigin, isPackagedDesktopOrigin } from './apiOrigin';

export type P2PConnectionRoute = 'lan' | 'direct' | 'relay' | 'unknown';
export type PeerWarmState = 'idle' | 'warming' | 'ready_lan' | 'ready_p2p';

export interface P2PReceivedFile {
  id: string;
  senderUid: string;
  senderDeviceId: string;
  senderName: string;
  senderDevice: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  blob: Blob;
  blobUrl: string;
  receivedAt: string;
  connectionType?: P2PConnectionRoute;
}

export interface P2PReceivedText {
  id: string;
  senderUid: string;
  senderDeviceId: string;
  senderName: string;
  senderDevice: string;
  textContent: string;
  receivedAt: string;
  connectionType?: P2PConnectionRoute;
}

export interface LanSignaledPeer {
  uid: string;
  deviceId: string;
  displayName: string;
  deviceName: string;
  sameIp: boolean;
  sameSubnet: boolean;
  sameNetwork: boolean;
}

type P2PReceiveListener = (item: P2PReceivedFile) => void;
type P2PTextReceiveListener = (item: P2PReceivedText) => void;
type P2PStatusListener = () => void;

const READ_BLOCK_SIZE_MOBILE = 4 * 1024 * 1024;
const READ_BLOCK_SIZE_DESKTOP = 8 * 1024 * 1024;
const HIGH_WATER_MARK = 8 * 1024 * 1024; // 8 MB SCTP pipeline buffer keeps WAN/P2P wire saturated
const LOW_WATER_MARK = 2 * 1024 * 1024;
const LAN_HIGH_WATER_MARK = 16 * 1024 * 1024; // 16 MB deeper SCTP buffer maximizes local Wi-Fi/Ethernet throughput
const LAN_LOW_WATER_MARK = 4 * 1024 * 1024;
const PROGRESS_THROTTLE_MS = 90;
const WARM_IDLE_TIMEOUT_MS = 90000;
const OPFS_FLUSH_BATCH_BYTES = 4 * 1024 * 1024; // Batch OPFS writes into 4 MB Blobs to eliminate per-packet disk IPC stalls

function isMobileClient(): boolean {
  return typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
}

function getReadBlockSize(): number {
  return isMobileClient() ? READ_BLOCK_SIZE_MOBILE : READ_BLOCK_SIZE_DESKTOP;
}

function getMaxP2PThresholdBytes(): number {
  const hasOpfs =
    typeof navigator !== 'undefined' &&
    Boolean((navigator.storage as any)?.getDirectory);
  if (isMobileClient()) {
    return hasOpfs ? 1024 * 1024 * 1024 : 300 * 1024 * 1024;
  }
  return hasOpfs ? 3000 * 1024 * 1024 : 750 * 1024 * 1024;
}

function getNegotiatedChunkSize(pc: RTCPeerConnection): number {
  const maxMsg = pc.sctp?.maxMessageSize;
  if (typeof maxMsg === 'number' && maxMsg > 0) {
    if (maxMsg >= 262144) return 240 * 1024;
    if (maxMsg >= 131072) return 120 * 1024;
    if (maxMsg >= 65536) return 64 * 1024;
    return Math.max(16384, Math.floor(maxMsg * 0.9));
  }
  return 64 * 1024;
}

export function getIceServersConfig(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const turnUrl = (import.meta as any).env?.VITE_TURN_URL;
  const turnUser = (import.meta as any).env?.VITE_TURN_USERNAME;
  const turnCred = (import.meta as any).env?.VITE_TURN_CREDENTIAL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      ...(turnUser ? { username: turnUser } : {}),
      ...(turnCred ? { credential: turnCred } : {}),
    });
  }
  return servers;
}

function getIceServers(): RTCIceServer[] {
  return getIceServersConfig();
}

async function detectConnectionRoute(pc: RTCPeerConnection): Promise<P2PConnectionRoute> {
  try {
    const stats = await pc.getStats();
    let selectedPair: any = null;
    const localCandidates = new Map<string, any>();
    stats.forEach((report: any) => {
      if (report.type === 'local-candidate') {
        localCandidates.set(report.id, report);
      }
      if (report.type === 'candidate-pair' && (report.selected || report.nominated) && report.state === 'succeeded') {
        selectedPair = report;
      }
    });
    if (selectedPair?.localCandidateId) {
      const local = localCandidates.get(selectedPair.localCandidateId);
      const cType = String(local?.candidateType || '').toLowerCase();
      if (cType === 'host') return 'lan';
      if (cType === 'srflx' || cType === 'prflx') return 'direct';
      if (cType === 'relay') return 'relay';
    }
  } catch {}
  return 'unknown';
}

interface IncomingPeerSession {
  pc: RTCPeerConnection;
  senderUid: string;
  senderDeviceId: string;
  activeChannels: number;
  idleCloseTimer: any;
  pendingIce: RTCIceCandidateInit[];
  remoteDescSet: boolean;
  route: P2PConnectionRoute;
}

interface WarmPeerSession {
  key: string;
  sessionId: string;
  targetUid: string;
  targetDeviceId?: string;
  pc: RTCPeerConnection;
  controlDc: RTCDataChannel;
  route: P2PConnectionRoute;
  state: PeerWarmState;
  idleTimer: any;
  textAckResolvers: Map<string, (ok: boolean) => void>;
  connectPromise: Promise<WarmPeerSession | null> | null;
}

class WebRtcP2PClient {
  private ws: WebSocket | null = null;
  private uid = '';
  private deviceId = '';
  private displayName = '';
  private deviceName = '';
  private reconnectTimer: any = null;
  private reconnectDelayMs = 1500;
  private intentionalClose = false;
  private wsConnectedOnce = false;

  private fsUnsubscribe: (() => void) | null = null;
  private fsFallbackTimer: any = null;
  private keepFirestoreForCall = false;
  private processedSignalIds = new Set<string>();
  private processedRealtimeSigIds = new Set<string>();
  private rtInboxChannel: any = null;
  private rtInboxUid = '';
  private rtReconnectTimer: any = null;
  private rtReconnectDelayMs = 1500;
  private rtOutboundChannels = new Map<string, { channel: any; timer: any }>();
  private probeResolvers = new Map<string, (res: { online: boolean; sameNetwork: boolean }) => void>();
  private lifecycleListenersAttached = false;

  private checkResolvers = new Map<string, (res: { online: boolean; sameNetwork: boolean }) => void>();
  private lanListResolvers = new Map<string, (peers: LanSignaledPeer[]) => void>();
  private lastLanPeers: LanSignaledPeer[] = [];
  private incomingSessions = new Map<string, IncomingPeerSession>();
  private warmSessions = new Map<string, WarmPeerSession>();
  private outgoingHandlers = new Map<string, (msg: any) => void>();
  private receiveListeners = new Set<P2PReceiveListener>();
  private textReceiveListeners = new Set<P2PTextReceiveListener>();
  private statusListeners = new Set<P2PStatusListener>();
  private callSignalListeners = new Set<(msg: any) => void>();
  private recentReceived: P2PReceivedFile[] = [];
  private recentTexts: P2PReceivedText[] = [];

  private getPeerKey(targetUid: string, targetDeviceId?: string): string {
    return `${targetUid}:${targetDeviceId || '*'}`;
  }

  private emitStatusChange() {
    this.statusListeners.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
  }

  onStatusChange(cb: P2PStatusListener): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  isSignalingSocketOpen(): boolean {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  getDiagnosticsSnapshot(): {
    wsState: 'open' | 'connecting' | 'closed' | 'none';
    realtimeInboxState: string;
    firestoreFallbackActive: boolean;
    warmPeerCount: number;
    connectedPeerCount: number;
    lanPeerCount: number;
    recentReceivedCount: number;
  } {
    let wsState: 'open' | 'connecting' | 'closed' | 'none' = 'none';
    if (this.ws) {
      if (this.ws.readyState === WebSocket.OPEN) wsState = 'open';
      else if (this.ws.readyState === WebSocket.CONNECTING) wsState = 'connecting';
      else wsState = 'closed';
    }
    const rtState = this.rtInboxChannel?.state ? String(this.rtInboxChannel.state) : 'none';
    let connectedPeerCount = 0;
    this.warmSessions.forEach((s) => {
      if (s.state === 'ready_lan' || s.state === 'ready_p2p' || s.pc?.connectionState === 'connected') {
        connectedPeerCount += 1;
      }
    });
    return {
      wsState,
      realtimeInboxState: rtState,
      firestoreFallbackActive: Boolean(this.fsUnsubscribe),
      warmPeerCount: this.warmSessions.size,
      connectedPeerCount,
      lanPeerCount: this.lastLanPeers.length,
      recentReceivedCount: this.recentReceived.length,
    };
  }

  onCallSignal(cb: (msg: any) => void): () => void {
    this.callSignalListeners.add(cb);
    return () => this.callSignalListeners.delete(cb);
  }

  setCallFirestoreFallback(active: boolean) {
    this.keepFirestoreForCall = active;
    if (active) {
      this.enableFirestoreSignaling();
    } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.disableFirestoreSignaling();
    }
  }

  sendCallSignal(payload: Record<string, unknown>, forceFirestoreFallback = false): boolean {
    if (!forceFirestoreFallback && this.ws && this.ws.readyState === WebSocket.OPEN) {
      return this.sendRaw(payload, false);
    }
    if (forceFirestoreFallback && payload.toUid && this.uid) {
      this.keepFirestoreForCall = true;
      this.enableFirestoreSignaling();
      const serialized = JSON.parse(
        JSON.stringify({
          ...payload,
          fromUid: this.uid,
          fromDeviceId: this.deviceId,
          createdAtMs: Date.now(),
        })
      );
      void addDoc(collection(db, 'p2p_signals'), serialized).catch(() => {});
      return true;
    }
    return this.sendRaw(payload, true);
  }

  getPeerLinkState(targetUid: string, targetDeviceId?: string): PeerWarmState {
    const exact = this.warmSessions.get(this.getPeerKey(targetUid, targetDeviceId));
    if (exact && exact.pc.connectionState !== 'failed' && exact.pc.connectionState !== 'closed') {
      return exact.state;
    }
    const wildcard = this.warmSessions.get(this.getPeerKey(targetUid));
    if (wildcard && wildcard.pc.connectionState !== 'failed' && wildcard.pc.connectionState !== 'closed') {
      return wildcard.state;
    }
    return 'idle';
  }

  private attachLifecycleListeners() {
    if (this.lifecycleListenersAttached || typeof window === 'undefined') return;
    this.lifecycleListenersAttached = true;
    const wakeupSignaling = () => {
      if (this.intentionalClose || !this.uid) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      this.ensureRealtimeBroadcastInbox();
      if (!this.ws || (this.ws.readyState !== WebSocket.OPEN && this.ws.readyState !== WebSocket.CONNECTING)) {
        this.reconnectDelayMs = 800;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.openSocket();
      }
    };
    window.addEventListener('online', wakeupSignaling);
    window.addEventListener('focus', wakeupSignaling);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', wakeupSignaling);
    }
  }

  private scheduleRealtimeReconnect() {
    if (this.intentionalClose || !this.uid || !supabase) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.rtReconnectTimer) return;
    const delay = this.rtReconnectDelayMs;
    this.rtReconnectDelayMs = Math.min(this.rtReconnectDelayMs * 1.7, 20000);
    this.rtReconnectTimer = setTimeout(() => {
      this.rtReconnectTimer = null;
      if (this.intentionalClose || !this.uid) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      this.ensureRealtimeBroadcastInbox();
    }, delay);
  }

  private ensureRealtimeBroadcastInbox() {
    if (!supabase || !this.uid || this.intentionalClose) return;
    const existingState = this.rtInboxChannel?.state ? String(this.rtInboxChannel.state) : '';
    const isAlive = existingState === 'joined' || existingState === 'joining';
    if (this.rtInboxChannel && this.rtInboxUid === this.uid && isAlive) return;
    this.teardownRealtimeBroadcast();
    try {
      const ch = supabase.channel(`clsend:p2p:${this.uid}`, {
        config: { broadcast: { self: false, ack: false } },
      });
      ch.on('broadcast', { event: 'sig' }, ({ payload }: { payload: any }) => {
        if (!payload || typeof payload !== 'object') return;
        if (payload.toDeviceId && this.deviceId && payload.toDeviceId !== this.deviceId) {
          return;
        }
        this.handleMessage(payload);
      });
      this.rtInboxChannel = ch;
      this.rtInboxUid = this.uid;
      ch.subscribe((status: string) => {
        if (this.rtInboxChannel !== ch) return;
        if (status === 'SUBSCRIBED') {
          this.rtReconnectDelayMs = 1500;
          this.emitStatusChange();
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.emitStatusChange();
          this.scheduleRealtimeReconnect();
        }
      });
    } catch {
      this.scheduleRealtimeReconnect();
    }
  }

  private teardownRealtimeBroadcast() {
    if (this.rtReconnectTimer) {
      clearTimeout(this.rtReconnectTimer);
      this.rtReconnectTimer = null;
    }
    if (this.rtInboxChannel && supabase) {
      try {
        void supabase.removeChannel(this.rtInboxChannel);
      } catch {}
    }
    this.rtInboxChannel = null;
    this.rtInboxUid = '';
    for (const entry of this.rtOutboundChannels.values()) {
      if (entry.timer) clearTimeout(entry.timer);
      if (supabase) {
        try {
          void supabase.removeChannel(entry.channel);
        } catch {}
      }
    }
    this.rtOutboundChannels.clear();
  }

  private sendSupabaseBroadcast(targetUid: string, serialized: Record<string, unknown>): boolean {
    if (!supabase || !targetUid) return false;
    try {
      let entry = this.rtOutboundChannels.get(targetUid);
      if (!entry) {
        const ch = supabase.channel(`clsend:p2p:${targetUid}`, {
          config: { broadcast: { self: false, ack: false } },
        });
        ch.subscribe();
        entry = {
          channel: ch,
          timer: setTimeout(() => {
            const cur = this.rtOutboundChannels.get(targetUid);
            if (cur && cur.channel === ch) {
              this.rtOutboundChannels.delete(targetUid);
              try {
                void supabase?.removeChannel(ch);
              } catch {}
            }
          }, 90000),
        };
        this.rtOutboundChannels.set(targetUid, entry);
      } else {
        clearTimeout(entry.timer);
        entry.timer = setTimeout(() => {
          const cur = this.rtOutboundChannels.get(targetUid);
          if (cur && cur.channel === entry!.channel) {
            this.rtOutboundChannels.delete(targetUid);
            try {
              void supabase?.removeChannel(entry!.channel);
            } catch {}
          }
        }, 90000);
      }
      void entry.channel.send({
        type: 'broadcast',
        event: 'sig',
        payload: serialized,
      });
      return true;
    } catch {
      return false;
    }
  }

  connect(uid: string, deviceId: string, displayName: string, deviceName: string) {
    if (typeof window === 'undefined' || !uid || !deviceId) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) &&
      this.uid === uid &&
      this.deviceId === deviceId
    ) {
      this.ensureRealtimeBroadcastInbox();
      return;
    }

    this.uid = uid;
    this.deviceId = deviceId;
    this.displayName = displayName;
    this.deviceName = deviceName;
    this.intentionalClose = false;

    this.attachLifecycleListeners();
    this.ensureRealtimeBroadcastInbox();
    this.openSocket();

    // If WebSocket isn't open within 1.5s (e.g. serverless deployment without WS), enable DB signaling fallback
    if (this.fsFallbackTimer) clearTimeout(this.fsFallbackTimer);
    this.fsFallbackTimer = setTimeout(() => {
      if (!this.intentionalClose && (!this.ws || this.ws.readyState !== WebSocket.OPEN)) {
        this.enableFirestoreSignaling();
      }
    }, 1500);
  }

  disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.fsFallbackTimer) {
      clearTimeout(this.fsFallbackTimer);
      this.fsFallbackTimer = null;
    }
    for (const sess of this.warmSessions.values()) {
      if (sess.idleTimer) clearTimeout(sess.idleTimer);
      try {
        sess.pc.close();
      } catch {}
    }
    this.warmSessions.clear();
    this.disableFirestoreSignaling();
    this.teardownRealtimeBroadcast();
    try {
      this.ws?.close();
    } catch {}
    this.ws = null;
    this.emitStatusChange();
  }

  onFileReceived(cb: P2PReceiveListener): () => void {
    this.receiveListeners.add(cb);
    return () => this.receiveListeners.delete(cb);
  }

  onTextReceived(cb: P2PTextReceiveListener): () => void {
    this.textReceiveListeners.add(cb);
    return () => this.textReceiveListeners.delete(cb);
  }

  getRecentReceivedFiles(): P2PReceivedFile[] {
    return [...this.recentReceived];
  }

  getRecentReceivedTexts(): P2PReceivedText[] {
    return [...this.recentTexts];
  }

  private recordReceivedFile(item: P2PReceivedFile) {
    this.recentReceived = [item, ...this.recentReceived.filter((x) => x.id !== item.id)].slice(0, 30);
    this.receiveListeners.forEach((cb) => {
      try {
        cb(item);
      } catch {}
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('clsend:p2p-received', { detail: item }));
    }
  }

  private recordReceivedText(item: P2PReceivedText) {
    this.recentTexts = [item, ...this.recentTexts.filter((x) => x.id !== item.id)].slice(0, 30);
    this.textReceiveListeners.forEach((cb) => {
      try {
        cb(item);
      } catch {}
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('clsend:p2p-text-received', { detail: item }));
    }
  }

  private enableFirestoreSignaling() {
    if (this.fsUnsubscribe || !this.uid || this.intentionalClose) return;
    try {
      const q = query(collection(db, 'p2p_signals'), where('toUid', '==', this.uid));
      this.fsUnsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const now = Date.now();
          snapshot.docChanges().forEach((change) => {
            if (change.type !== 'added') return;
            const docId = change.doc.id;
            if (this.processedSignalIds.has(docId)) return;
            this.processedSignalIds.add(docId);
            if (this.processedSignalIds.size > 400) {
              const first = this.processedSignalIds.values().next().value;
              if (first) this.processedSignalIds.delete(first);
            }

            const data: any = change.doc.data();
            if (data?.toDeviceId && this.deviceId && data.toDeviceId !== this.deviceId) {
              return;
            }
            if (typeof data?.createdAtMs === 'number' && now - data.createdAtMs > 45000) {
              deleteDoc(change.doc.ref).catch(() => {});
              return;
            }
            deleteDoc(change.doc.ref).catch(() => {});
            this.handleMessage(data);
          });
        },
        () => {}
      );
    } catch {}
  }

  private disableFirestoreSignaling() {
    if (this.fsUnsubscribe) {
      try {
        this.fsUnsubscribe();
      } catch {}
      this.fsUnsubscribe = null;
    }
  }

  private openSocket() {
    if (typeof window === 'undefined' || this.intentionalClose || !this.uid) return;
    let wsUrl = String((import.meta as any).env?.VITE_SIGNALING_WS_URL || '').trim();
    if (!wsUrl && isPackagedDesktopOrigin()) {
      try {
        const apiOrigin = getRuntimeApiOrigin();
        const parsed = new URL(apiOrigin);
        const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${wsProto}//${parsed.host}/ws/signaling`;
      } catch {}
    }
    if (!wsUrl) {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${protocol}//${window.location.host}/ws/signaling`;
    }

    // Vercel serverless deployments do not support persistent WebSocket upgrades on /ws/signaling.
    try {
      const parsedWs = new URL(wsUrl);
      if (parsedWs.hostname.endsWith('.vercel.app')) {
        this.enableFirestoreSignaling();
        return;
      }
    } catch {}

    try {
      const sock = new WebSocket(wsUrl);
      this.ws = sock;

      sock.onopen = () => {
        this.wsConnectedOnce = true;
        this.reconnectDelayMs = 1500;
        if (!this.keepFirestoreForCall) {
          this.disableFirestoreSignaling();
        }
        this.sendRaw({
          type: 'peer:register',
          uid: this.uid,
          deviceId: this.deviceId,
          displayName: this.displayName,
          deviceName: this.deviceName,
        });
      };

      sock.onmessage = (ev) => {
        let msg: any;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;
        this.handleMessage(msg);
      };

      sock.onclose = () => {
        if (this.ws === sock) this.ws = null;
        if (!this.intentionalClose && this.uid) {
          if (!this.wsConnectedOnce) {
            this.enableFirestoreSignaling();
          }
          this.scheduleReconnect();
        }
      };

      sock.onerror = () => {};
    } catch {
      this.enableFirestoreSignaling();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.intentionalClose) return;
    const delay = this.reconnectDelayMs;
    this.reconnectDelayMs = Math.min(20000, Math.round(this.reconnectDelayMs * 1.6));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private sendRaw(payload: Record<string, unknown>, allowFirestoreFallback = false): boolean {
    const targetUid = typeof payload.toUid === 'string' ? payload.toUid : '';
    const sigId =
      typeof payload._sigId === 'string' && payload._sigId
        ? payload._sigId
        : `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const enrichedPayload = targetUid ? { ...payload, _sigId: sigId } : payload;

    let sentWs = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(enrichedPayload));
        sentWs = true;
      } catch {}
    }

    // Also broadcast over Supabase Realtime whenever targeting a specific peer (instant cross-origin Vercel <-> Express <-> .exe!)
    let sentBroadcast = false;
    if (targetUid && this.uid && (allowFirestoreFallback || String(payload.type || '').startsWith('p2p:') || String(payload.type || '').startsWith('call:') || String(payload.type || '').startsWith('peer:probe'))) {
      const serialized = JSON.parse(
        JSON.stringify({
          ...enrichedPayload,
          fromUid: this.uid,
          fromDeviceId: this.deviceId,
          createdAtMs: Date.now(),
        })
      );
      sentBroadcast = this.sendSupabaseBroadcast(targetUid, serialized);
      if (!sentWs && allowFirestoreFallback && String(payload.type || '') !== 'peer:probe' && String(payload.type || '') !== 'peer:probe_ack') {
        this.enableFirestoreSignaling();
        void addDoc(collection(db, 'p2p_signals'), serialized).catch(() => {});
      }
      return sentWs || sentBroadcast || allowFirestoreFallback;
    }

    if (allowFirestoreFallback && targetUid && this.uid) {
      this.enableFirestoreSignaling();
      const serialized = JSON.parse(
        JSON.stringify({
          ...enrichedPayload,
          fromUid: this.uid,
          fromDeviceId: this.deviceId,
          createdAtMs: Date.now(),
        })
      );
      void addDoc(collection(db, 'p2p_signals'), serialized).catch(() => {});
      return true;
    }

    return sentWs;
  }

  private handleMessage(msg: any) {
    const sigId = typeof msg._sigId === 'string' ? msg._sigId : '';
    if (sigId) {
      if (this.processedRealtimeSigIds.has(sigId)) return;
      this.processedRealtimeSigIds.add(sigId);
      if (this.processedRealtimeSigIds.size > 500) {
        const first = this.processedRealtimeSigIds.values().next().value;
        if (first) this.processedRealtimeSigIds.delete(first);
      }
    }

    const type = String(msg.type || '');
    if (type === 'peer:registered') {
      if (msg.network) {
        setCachedClientNetworkFingerprint(msg.network);
        this.emitStatusChange();
      }
      return;
    }
    if (type === 'peer:ping') {
      this.sendRaw({ type: 'peer:ping' });
      return;
    }
    if (type === 'peer:probe' && msg.fromUid && msg.probeId) {
      const myNet = getCachedClientNetworkFingerprint();
      this.sendRaw(
        {
          type: 'peer:probe_ack',
          probeId: msg.probeId,
          toUid: msg.fromUid,
          toDeviceId: msg.fromDeviceId,
          ipHash: myNet?.ipHash || '',
          subnetHash: myNet?.subnetHash || '',
        },
        true
      );
      return;
    }
    if (type === 'peer:probe_ack' && msg.probeId) {
      const resolver = this.probeResolvers.get(String(msg.probeId));
      if (resolver) {
        this.probeResolvers.delete(String(msg.probeId));
        const myNet = getCachedClientNetworkFingerprint();
        const sameIp = Boolean(myNet?.ipHash && msg.ipHash && myNet.ipHash === msg.ipHash);
        const sameSubnet = Boolean(myNet?.subnetHash && msg.subnetHash && myNet.subnetHash === msg.subnetHash);
        resolver({ online: true, sameNetwork: sameIp || sameSubnet });
      }
      return;
    }
    if (type === 'peer:check_result' && msg.requestId) {
      const resolver = this.checkResolvers.get(String(msg.requestId));
      if (resolver) {
        this.checkResolvers.delete(String(msg.requestId));
        resolver({
          online: Boolean(msg.online),
          sameNetwork: Boolean(msg.sameNetwork),
        });
      }
      return;
    }
    if (type === 'peer:lan_list_result' && msg.requestId) {
      const resolver = this.lanListResolvers.get(String(msg.requestId));
      const peers: LanSignaledPeer[] = Array.isArray(msg.peers) ? msg.peers : [];
      this.lastLanPeers = peers;
      if (resolver) {
        this.lanListResolvers.delete(String(msg.requestId));
        resolver(peers);
      }
      return;
    }

    if (type.startsWith('call:')) {
      this.callSignalListeners.forEach((cb) => {
        try {
          cb(msg);
        } catch {}
      });
      return;
    }

    const sid = String(msg.transferSessionId || '');
    if (sid && this.outgoingHandlers.has(sid)) {
      this.outgoingHandlers.get(sid)!(msg);
      return;
    }

    if (type === 'p2p:offer' && sid && msg.sdp) {
      void this.handleIncomingOffer(msg);
    } else if (type === 'p2p:ice' && sid && msg.candidate) {
      const sess = this.incomingSessions.get(sid);
      if (sess) {
        if (!sess.remoteDescSet) {
          sess.pendingIce.push(msg.candidate);
        } else {
          void sess.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        }
      }
    } else if (type === 'p2p:cancel' && sid) {
      const sess = this.incomingSessions.get(sid);
      if (sess) {
        if (sess.idleCloseTimer) clearTimeout(sess.idleCloseTimer);
        try {
          sess.pc.close();
        } catch {}
        this.incomingSessions.delete(sid);
      }
    }
  }

  private async handleIncomingOffer(msg: any) {
    const sid = String(msg.transferSessionId);
    const senderUid = String(msg.fromUid || '');
    const senderDeviceId = String(msg.fromDeviceId || '');

    if (!allowIncomingFromPeer(senderUid)) {
      this.sendRaw(
        {
          type: 'p2p:cancel',
          transferSessionId: sid,
          toUid: senderUid,
          toDeviceId: senderDeviceId,
          reason: 'blocked_or_rate_limited',
        },
        true
      );
      return;
    }

    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    const session: IncomingPeerSession = {
      pc,
      senderUid,
      senderDeviceId,
      activeChannels: 0,
      idleCloseTimer: null,
      pendingIce: [],
      remoteDescSet: false,
      route: 'unknown',
    };
    this.incomingSessions.set(sid, session);

    const scheduleIdleCleanup = (delayMs = 15000) => {
      if (session.idleCloseTimer) clearTimeout(session.idleCloseTimer);
      session.idleCloseTimer = setTimeout(() => {
        if (session.activeChannels <= 0) {
          try {
            pc.close();
          } catch {}
          this.incomingSessions.delete(sid);
        }
      }, delayMs);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        void detectConnectionRoute(pc).then((r) => {
          session.route = r;
        });
      }
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (session.idleCloseTimer) clearTimeout(session.idleCloseTimer);
        this.incomingSessions.delete(sid);
      }
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendRaw(
          {
            type: 'p2p:ice',
            transferSessionId: sid,
            toUid: senderUid,
            toDeviceId: senderDeviceId,
            candidate: ev.candidate,
          },
          true
        );
      }
    };

    pc.ondatachannel = (ev) => {
      const dc = ev.channel;
      dc.binaryType = 'arraybuffer';
      session.activeChannels += 1;
      if (session.idleCloseTimer) {
        clearTimeout(session.idleCloseTimer);
        session.idleCloseTimer = null;
      }

      // Per-channel state so multiple files/channels on 1 RTCPeerConnection never collide
      let meta: any = null;
      let chunks: ArrayBuffer[] = [];
      let opfsPendingChunks: ArrayBuffer[] = [];
      let opfsPendingBytes = 0;
      let opfsFileHandle: any = null;
      let opfsWritable: any = null;
      let opfsName = '';
      let receivedBytes = 0;
      let pendingWriteChain: Promise<void> = Promise.resolve();
      let channelDone = false;

      const flushOpfsBatch = async () => {
        if (!opfsWritable || opfsPendingChunks.length === 0) return;
        const batch = opfsPendingChunks;
        opfsPendingChunks = [];
        opfsPendingBytes = 0;
        try {
          await opfsWritable.write(new Blob(batch));
        } catch {
          for (const ab of batch) chunks.push(ab);
        }
      };

      const closeOpfsWritable = async () => {
        if (opfsWritable) {
          await flushOpfsBatch();
          try {
            await opfsWritable.close();
          } catch {}
          opfsWritable = null;
        }
      };

      const cleanupOpfsEntry = async (name: string) => {
        if (!name) return;
        try {
          const root = await (navigator.storage as any).getDirectory();
          await root.removeEntry(name);
        } catch {}
      };

      const finalizeFile = async (fileIdSuffix: string, expectedSize?: number) => {
        if (!meta) return;
        const mime = meta.fileType || 'application/octet-stream';
        let blob: Blob;
        if (opfsFileHandle && opfsWritable) {
          await closeOpfsWritable();
          try {
            const diskFile: File = await opfsFileHandle.getFile();
            blob = diskFile.slice(0, diskFile.size, mime);
            setTimeout(() => {
              void cleanupOpfsEntry(opfsName);
            }, 15 * 60 * 1000);
          } catch {
            blob = new Blob(chunks, { type: mime });
          }
          opfsFileHandle = null;
        } else {
          blob = new Blob(chunks, { type: mime });
        }
        chunks = [];
        opfsPendingChunks = [];
        opfsPendingBytes = 0;
        const fileSize = Number(expectedSize || meta.fileSize || blob.size);
        const fileId = fileIdSuffix ? `${sid}_${fileIdSuffix}` : sid;
        const blobUrl = URL.createObjectURL(blob);
        const route = session.route === 'unknown' ? await detectConnectionRoute(pc) : session.route;
        session.route = route;

        const receivedItem: P2PReceivedFile = {
          id: fileId,
          senderUid,
          senderDeviceId,
          senderName: String(meta.senderName || 'Peer'),
          senderDevice: String(meta.senderDevice || 'WebRTC'),
          fileName: String(meta.fileName || 'clsend-p2p-file'),
          fileSize,
          fileType: mime,
          blob,
          blobUrl,
          receivedAt: new Date().toISOString(),
          connectionType: route,
        };

        try {
          dc.send(
            JSON.stringify({
              kind: 'ack',
              transferSessionId: sid,
              fileIndex: meta.fileIndex ?? 0,
              bytes: blob.size,
              route,
            })
          );
        } catch {}

        if (blob.size <= 25 * 1024 * 1024) {
          storeFileBlobLocally(fileId, blob).catch(() => {});
        }

        this.recordReceivedFile(receivedItem);
        meta = null;
        receivedBytes = 0;
      };

      dc.onmessage = (msgEv) => {
        if (typeof msgEv.data === 'string') {
          let ctrl: any = null;
          try {
            ctrl = JSON.parse(msgEv.data);
          } catch {
            return;
          }
          if (!ctrl) return;

          if (ctrl.kind === 'ping') {
            try {
              dc.send(JSON.stringify({ kind: 'pong', ts: Date.now() }));
            } catch {}
            return;
          }

          if (ctrl.kind === 'text') {
            const cleanText = String(ctrl.text || '').trim();
            if (!cleanText) return;
            const textId = String(ctrl.messageId || `p2p_txt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
            void detectConnectionRoute(pc).then((route) => {
              session.route = route;
              const textItem: P2PReceivedText = {
                id: textId,
                senderUid,
                senderDeviceId,
                senderName: String(ctrl.senderName || 'Peer'),
                senderDevice: String(ctrl.senderDevice || 'WebRTC'),
                textContent: cleanText,
                receivedAt: String(ctrl.createdAt || new Date().toISOString()),
                connectionType: route,
              };
              try {
                dc.send(
                  JSON.stringify({
                    kind: 'text_ack',
                    messageId: textId,
                    route,
                  })
                );
              } catch {}
              this.recordReceivedText(textItem);
            });
            return;
          }

          if (ctrl.kind === 'meta') {
            const sec = inspectFileSecurity({
              name: String(ctrl.fileName || ''),
              size: Number(ctrl.fileSize || 0),
              type: String(ctrl.fileType || ''),
            });
            if (!sec.isSafe) {
              try {
                dc.close();
              } catch {}
              return;
            }
            meta = { ...ctrl, fileName: sec.sanitizedName };
            chunks = [];
            opfsPendingChunks = [];
            opfsPendingBytes = 0;
            opfsFileHandle = null;
            opfsWritable = null;
            opfsName = '';
            receivedBytes = 0;

            // Stream large files (>100MB) directly to browser OPFS storage instead of RAM
            const fSize = Number(ctrl.fileSize || 0);
            if (fSize > 100 * 1024 * 1024 && typeof navigator !== 'undefined' && (navigator.storage as any)?.getDirectory) {
              pendingWriteChain = pendingWriteChain.then(async () => {
                try {
                  const root = await (navigator.storage as any).getDirectory();
                  opfsName = `clsend_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.bin`;
                  opfsFileHandle = await root.getFileHandle(opfsName, { create: true });
                  opfsWritable = await opfsFileHandle.createWritable();
                } catch {
                  opfsFileHandle = null;
                  opfsWritable = null;
                  opfsName = '';
                }
              });
            }
          } else if (ctrl.kind === 'eof') {
            pendingWriteChain = pendingWriteChain.then(async () => {
              const idxSuffix = ctrl.fileIndex !== undefined ? String(ctrl.fileIndex) : '';
              await finalizeFile(idxSuffix, Number(ctrl.fileSize || meta?.fileSize || receivedBytes));
            });
          } else if (ctrl.kind === 'session_done') {
            channelDone = true;
            setTimeout(() => {
              try {
                dc.close();
              } catch {}
            }, 150);
          }
          return;
        }

        if (msgEv.data instanceof ArrayBuffer) {
          const buf = msgEv.data;
          pendingWriteChain = pendingWriteChain.then(async () => {
            if (opfsWritable) {
              opfsPendingChunks.push(buf);
              opfsPendingBytes += buf.byteLength;
              if (opfsPendingBytes >= OPFS_FLUSH_BATCH_BYTES) {
                await flushOpfsBatch();
              }
            } else {
              chunks.push(buf);
            }
            receivedBytes += buf.byteLength;
          });
        } else if (msgEv.data instanceof Blob) {
          pendingWriteChain = pendingWriteChain.then(async () => {
            const ab = await msgEv.data.arrayBuffer();
            if (opfsWritable) {
              opfsPendingChunks.push(ab);
              opfsPendingBytes += ab.byteLength;
              if (opfsPendingBytes >= OPFS_FLUSH_BATCH_BYTES) {
                await flushOpfsBatch();
              }
            } else {
              chunks.push(ab);
            }
            receivedBytes += ab.byteLength;
          });
        }
      };

      dc.onclose = () => {
        void closeOpfsWritable();
        session.activeChannels = Math.max(0, session.activeChannels - 1);
        if (session.activeChannels <= 0) {
          scheduleIdleCleanup(channelDone ? 600 : 12000);
        }
      };

      dc.onerror = () => {
        void closeOpfsWritable();
        session.activeChannels = Math.max(0, session.activeChannels - 1);
        if (session.activeChannels <= 0) {
          scheduleIdleCleanup(600);
        }
      };
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      session.remoteDescSet = true;
      for (const c of session.pendingIce) {
        void pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
      }
      session.pendingIce = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.sendRaw(
        {
          type: 'p2p:answer',
          transferSessionId: sid,
          toUid: senderUid,
          toDeviceId: senderDeviceId,
          sdp: pc.localDescription,
        },
        true
      );
    } catch {
      this.incomingSessions.delete(sid);
      try {
        pc.close();
      } catch {}
    }
  }

  private async probePeerViaBroadcast(
    targetUid: string,
    targetDeviceId?: string,
    timeoutMs = 700
  ): Promise<{ online: boolean; sameNetwork: boolean }> {
    if (!supabase || !this.uid || !targetUid) {
      return { online: Boolean(this.uid && targetUid), sameNetwork: false };
    }
    this.ensureRealtimeBroadcastInbox();
    const probeId = `prb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return await new Promise<{ online: boolean; sameNetwork: boolean }>((resolve) => {
      const timer = setTimeout(() => {
        this.probeResolvers.delete(probeId);
        resolve({ online: false, sameNetwork: false });
      }, timeoutMs);
      this.probeResolvers.set(probeId, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
      this.sendRaw(
        {
          type: 'peer:probe',
          probeId,
          toUid: targetUid,
          toDeviceId: targetDeviceId,
        },
        true
      );
    });
  }

  async checkPeerOnlineInfo(
    targetUid: string,
    targetDeviceId?: string,
    timeoutMs = 550
  ): Promise<{ online: boolean; sameNetwork: boolean }> {
    if (!this.intentionalClose && this.uid && (!this.ws || this.ws.readyState === WebSocket.CLOSED)) {
      this.openSocket();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 650);
        const sock = this.ws!;
        const onOpen = () => {
          clearTimeout(timer);
          sock.removeEventListener('open', onOpen);
          setTimeout(resolve, 60);
        };
        sock.addEventListener('open', onOpen);
      });
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const reqId = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const wsResult = await new Promise<{ online: boolean; sameNetwork: boolean }>((resolve) => {
        const timer = setTimeout(() => {
          this.checkResolvers.delete(reqId);
          resolve({ online: false, sameNetwork: false });
        }, timeoutMs);
        this.checkResolvers.set(reqId, (res) => {
          clearTimeout(timer);
          resolve(res);
        });
        const ok = this.sendRaw({
          type: 'peer:check',
          requestId: reqId,
          targetUid,
          targetDeviceId,
        });
        if (!ok) {
          clearTimeout(timer);
          this.checkResolvers.delete(reqId);
          resolve({ online: false, sameNetwork: false });
        }
      });
      if (wsResult.online) {
        return wsResult;
      }
      // Receiver may be on Vercel / packaged .exe (without Express WS) while sender is on Express WS: probe via Supabase Broadcast!
      const broadcastRes = await this.probePeerViaBroadcast(targetUid, targetDeviceId, 650);
      return broadcastRes;
    }

    if (supabase) {
      const broadcastRes = await this.probePeerViaBroadcast(targetUid, targetDeviceId, 750);
      if (broadcastRes.online) return broadcastRes;
    }

    return {
      online: Boolean(this.uid && targetUid),
      sameNetwork: false,
    };
  }

  async checkPeerOnline(targetUid: string, targetDeviceId?: string, timeoutMs = 450): Promise<boolean> {
    const info = await this.checkPeerOnlineInfo(targetUid, targetDeviceId, timeoutMs);
    return info.online;
  }

  getSameLanPeerCount(): number {
    return this.lastLanPeers.length;
  }

  async discoverSameNetworkPeers(timeoutMs = 700): Promise<LanSignaledPeer[]> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return [];
    }
    const reqId = `lan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return await new Promise<LanSignaledPeer[]>((resolve) => {
      const timer = setTimeout(() => {
        this.lanListResolvers.delete(reqId);
        resolve(this.lastLanPeers);
      }, timeoutMs);
      this.lanListResolvers.set(reqId, (peers) => {
        clearTimeout(timer);
        resolve(peers);
      });
      const ok = this.sendRaw({
        type: 'peer:list_lan',
        requestId: reqId,
      });
      if (!ok) {
        clearTimeout(timer);
        this.lanListResolvers.delete(reqId);
        resolve([]);
      }
    });
  }

  private bumpWarmIdleTimer(sess: WarmPeerSession) {
    if (sess.idleTimer) clearTimeout(sess.idleTimer);
    sess.idleTimer = setTimeout(() => {
      if (this.warmSessions.get(sess.key) === sess) {
        this.warmSessions.delete(sess.key);
        this.outgoingHandlers.delete(sess.sessionId);
        try {
          sess.pc.close();
        } catch {}
        this.emitStatusChange();
      }
    }, WARM_IDLE_TIMEOUT_MS);
  }

  /**
   * Establishes (or reuses) a pre-warmed persistent WebRTC connection to a peer
   * so text drops and file transfers start with zero ICE/DTLS handshake delay.
   */
  async warmPeerConnection(targetUid: string, targetDeviceId?: string): Promise<WarmPeerSession | null> {
    if (typeof RTCPeerConnection === 'undefined' || !this.uid || !targetUid) return null;
    const key = this.getPeerKey(targetUid, targetDeviceId);
    const existing = this.warmSessions.get(key);
    if (existing) {
      if (
        existing.controlDc.readyState === 'open' &&
        existing.pc.connectionState !== 'failed' &&
        existing.pc.connectionState !== 'closed'
      ) {
        this.bumpWarmIdleTimer(existing);
        return existing;
      }
      if (existing.connectPromise) {
        return existing.connectPromise;
      }
      if (existing.idleTimer) clearTimeout(existing.idleTimer);
      this.outgoingHandlers.delete(existing.sessionId);
      try {
        existing.pc.close();
      } catch {}
      this.warmSessions.delete(key);
    }

    const online = await this.checkPeerOnline(targetUid, targetDeviceId, 500);
    if (!online) return null;

    const usingWs = Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
    const sessionId = `warm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    const controlDc = pc.createDataChannel('clsend-ctrl', { ordered: true });
    controlDc.binaryType = 'arraybuffer';

    const warmSess: WarmPeerSession = {
      key,
      sessionId,
      targetUid,
      targetDeviceId,
      pc,
      controlDc,
      route: 'unknown',
      state: 'warming',
      idleTimer: null,
      textAckResolvers: new Map(),
      connectPromise: null,
    };
    this.warmSessions.set(key, warmSess);
    this.emitStatusChange();

    const connectPromise = new Promise<WarmPeerSession | null>((resolve) => {
      let settled = false;
      let answerReceived = false;
      const pendingIce: RTCIceCandidateInit[] = [];
      let remoteDescSet = false;

      const teardown = () => {
        if (warmSess.idleTimer) clearTimeout(warmSess.idleTimer);
        this.outgoingHandlers.delete(sessionId);
        if (this.warmSessions.get(key) === warmSess) {
          this.warmSessions.delete(key);
        }
        for (const ackCb of warmSess.textAckResolvers.values()) {
          ackCb(false);
        }
        warmSess.textAckResolvers.clear();
        try {
          pc.close();
        } catch {}
        this.emitStatusChange();
      };

      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(noAnswerTimer);
        clearTimeout(iceTimer);
        warmSess.connectPromise = null;
        if (!ok) {
          teardown();
          resolve(null);
        } else {
          this.bumpWarmIdleTimer(warmSess);
          resolve(warmSess);
        }
      };

      const noAnswerTimer = setTimeout(() => {
        if (!answerReceived) {
          this.sendRaw({ type: 'p2p:cancel', transferSessionId: sessionId, toUid: targetUid, toDeviceId: targetDeviceId }, true);
          finish(false);
        }
      }, usingWs ? 2600 : 4800);

      const iceTimer = setTimeout(() => {
        finish(false);
      }, usingWs ? 6000 : 8500);

      controlDc.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const ctrl = JSON.parse(ev.data);
          if (ctrl.kind === 'text_ack' && ctrl.messageId) {
            const cb = warmSess.textAckResolvers.get(String(ctrl.messageId));
            if (cb) {
              warmSess.textAckResolvers.delete(String(ctrl.messageId));
              cb(true);
            }
          }
        } catch {}
      };

      controlDc.onopen = async () => {
        const route = await detectConnectionRoute(pc);
        warmSess.route = route;
        warmSess.state = route === 'lan' ? 'ready_lan' : 'ready_p2p';
        this.emitStatusChange();
        finish(true);
      };

      controlDc.onclose = () => {
        teardown();
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (!settled) finish(false);
          else teardown();
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.sendRaw(
            {
              type: 'p2p:ice',
              transferSessionId: sessionId,
              toUid: targetUid,
              toDeviceId: targetDeviceId,
              candidate: ev.candidate,
            },
            !usingWs
          );
        }
      };

      this.outgoingHandlers.set(sessionId, (msg) => {
        const type = String(msg.type || '');
        if (type === 'p2p:answer' && msg.sdp) {
          answerReceived = true;
          clearTimeout(noAnswerTimer);
          void pc
            .setRemoteDescription(new RTCSessionDescription(msg.sdp))
            .then(() => {
              remoteDescSet = true;
              for (const c of pendingIce) {
                void pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
              }
              pendingIce.length = 0;
            })
            .catch(() => finish(false));
        } else if (type === 'p2p:ice' && msg.candidate) {
          if (!remoteDescSet) pendingIce.push(msg.candidate);
          else void pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        } else if (type === 'p2p:peer_offline' || type === 'p2p:decline') {
          finish(false);
        }
      });

      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          const sent = this.sendRaw(
            {
              type: 'p2p:offer',
              transferSessionId: sessionId,
              toUid: targetUid,
              toDeviceId: targetDeviceId,
              sdp: pc.localDescription,
            },
            true
          );
          if (!sent) finish(false);
        })
        .catch(() => finish(false));
    });

    warmSess.connectPromise = connectPromise;
    return connectPromise;
  }

  /**
   * Sends text / links directly over WebRTC P2P DataChannel (< 5ms when pre-warmed).
   */
  async sendTextToPeer(params: {
    text: string;
    targetUid: string;
    targetDeviceId?: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
  }): Promise<{ ok: boolean; latencyMs?: number; connectionType: P2PConnectionRoute; reason?: string }> {
    const startMs = performance.now();
    const sess = await this.warmPeerConnection(params.targetUid, params.targetDeviceId);
    if (!sess || sess.controlDc.readyState !== 'open') {
      return { ok: false, connectionType: 'unknown', reason: 'p2p_unavailable' };
    }

    const messageId = `p2p_txt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.bumpWarmIdleTimer(sess);

    return await new Promise((resolve) => {
      const ackTimer = setTimeout(() => {
        sess.textAckResolvers.delete(messageId);
        resolve({ ok: false, connectionType: sess.route, reason: 'ack_timeout' });
      }, 2800);

      sess.textAckResolvers.set(messageId, (ok) => {
        clearTimeout(ackTimer);
        resolve({
          ok,
          latencyMs: Math.max(1, Math.round(performance.now() - startMs)),
          connectionType: sess.route,
          ...(ok ? {} : { reason: 'channel_closed' }),
        });
      });

      try {
        sess.controlDc.send(
          JSON.stringify({
            kind: 'text',
            messageId,
            text: params.text,
            senderUid: params.senderUid,
            senderName: params.senderName,
            senderDevice: params.senderDevice,
            createdAt: new Date().toISOString(),
          })
        );
      } catch {
        clearTimeout(ackTimer);
        sess.textAckResolvers.delete(messageId);
        resolve({ ok: false, connectionType: sess.route, reason: 'send_failed' });
      }
    });
  }

  private async pumpFileOverChannel(params: {
    pc: RTCPeerConnection;
    dc: RTCDataChannel;
    file: File;
    fileIndex: number;
    transferSessionId: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
    isLan?: boolean;
    isAborted: () => boolean;
    onProgress?: (pct: number, speedBytesPerSec?: number) => void;
  }): Promise<{ ok: boolean; reason?: string }> {
    const {
      pc,
      dc,
      file,
      fileIndex,
      transferSessionId,
      senderUid,
      senderName,
      senderDevice,
      isLan = false,
      isAborted,
      onProgress,
    } = params;

    const highWaterMark = isLan ? LAN_HIGH_WATER_MARK : HIGH_WATER_MARK;
    const lowWaterMark = isLan ? LAN_LOW_WATER_MARK : LOW_WATER_MARK;

    dc.binaryType = 'arraybuffer';
    dc.bufferedAmountLowThreshold = lowWaterMark;

    const sendChunkSize = getNegotiatedChunkSize(pc);
    let lastProgressAt = 0;
    let lastSpeedBytes = 0;
    let lastSpeedAt = performance.now();
    let smoothedSpeedBps = 0;

    const emitProgress = (pct: number, sentBytes = 0, force = false) => {
      if (!onProgress) return;
      const now = performance.now();
      if (force || now - lastProgressAt >= PROGRESS_THROTTLE_MS) {
        const dtSec = (now - lastSpeedAt) / 1000;
        if (dtSec >= 0.16 && sentBytes > lastSpeedBytes) {
          const instantBps = (sentBytes - lastSpeedBytes) / dtSec;
          smoothedSpeedBps =
            smoothedSpeedBps > 0
              ? Math.round(smoothedSpeedBps * 0.6 + instantBps * 0.4)
              : Math.round(instantBps);
          lastSpeedBytes = sentBytes;
          lastSpeedAt = now;
        }
        lastProgressAt = now;
        onProgress(pct, smoothedSpeedBps > 0 ? smoothedSpeedBps : undefined);
      }
    };

    const waitBufferDrain = () =>
      new Promise<void>((resolve) => {
        if (dc.bufferedAmount <= lowWaterMark || dc.readyState !== 'open') {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          dc.removeEventListener('bufferedamountlow', finish);
          clearInterval(poll);
          resolve();
        };
        dc.addEventListener('bufferedamountlow', finish);
        const poll = setInterval(() => {
          if (dc.bufferedAmount <= lowWaterMark || dc.readyState !== 'open' || isAborted()) {
            finish();
          }
        }, 8);
      });

    return await new Promise<{ ok: boolean; reason?: string }>((resolve) => {
      let ackTimer: any = null;
      let channelSettled = false;

      const finish = (res: { ok: boolean; reason?: string }) => {
        if (channelSettled) return;
        channelSettled = true;
        if (ackTimer) clearTimeout(ackTimer);
        dc.onmessage = null;
        resolve(res);
      };

      dc.onmessage = (ev) => {
        if (typeof ev.data !== 'string') return;
        try {
          const ctrl = JSON.parse(ev.data);
          if (ctrl.kind === 'ack') {
            emitProgress(100, file.size, true);
            finish({ ok: true });
          }
        } catch {}
      };

      dc.onerror = () => finish({ ok: false, reason: 'dc_error' });
      dc.onclose = () => {
        if (!channelSettled) finish({ ok: false, reason: 'channel_closed' });
      };

      const startPump = async () => {
        emitProgress(5, 0, true);
        try {
          dc.send(
            JSON.stringify({
              kind: 'meta',
              transferSessionId,
              fileIndex,
              fileName: file.name,
              fileSize: file.size,
              fileType: file.type || 'application/octet-stream',
              senderUid,
              senderName,
              senderDevice,
            })
          );

          const blockReadSize = getReadBlockSize();
          const readBlock = (startOffset: number): Promise<Uint8Array<ArrayBuffer>> | null => {
            if (startOffset >= file.size) return null;
            const endOffset = Math.min(file.size, startOffset + blockReadSize);
            return file
              .slice(startOffset, endOffset)
              .arrayBuffer()
              .then((ab) => new Uint8Array(ab));
          };

          let offset = 0;
          let nextReadPromise = readBlock(0);
          let sliceStartPerf = performance.now();

          while (nextReadPromise && !isAborted() && !channelSettled) {
            const block = await nextReadPromise;
            const blockEnd = offset + block.byteLength;
            nextReadPromise = readBlock(blockEnd);

            let pos = 0;
            while (pos < block.byteLength && !isAborted() && !channelSettled) {
              if (dc.readyState !== 'open') {
                finish({ ok: false, reason: 'channel_closed' });
                return;
              }
              if (dc.bufferedAmount > highWaterMark) {
                await waitBufferDrain();
                sliceStartPerf = performance.now();
              } else if (performance.now() - sliceStartPerf >= 20) {
                await new Promise((r) => setTimeout(r, 0));
                sliceStartPerf = performance.now();
              }
              const chunkEnd = Math.min(block.byteLength, pos + sendChunkSize);
              dc.send(block.subarray(pos, chunkEnd));
              pos = chunkEnd;
              const sentBytes = offset + pos;
              const pct = Math.min(98, 5 + Math.round((sentBytes / Math.max(1, file.size)) * 93));
              emitProgress(pct, sentBytes);
            }

            offset = blockEnd;
          }

          if (isAborted() || channelSettled) return;

          dc.send(
            JSON.stringify({
              kind: 'eof',
              transferSessionId,
              fileIndex,
              fileSize: file.size,
            })
          );
          emitProgress(99, file.size, true);

          const dynamicAckTimeoutMs = Math.max(
            25000,
            Math.min(180000, 20000 + Math.ceil(file.size / (1024 * 1024)) * 250)
          );
          ackTimer = setTimeout(() => {
            finish({ ok: false, reason: 'ack_timeout' });
          }, dynamicAckTimeoutMs);
        } catch {
          finish({ ok: false, reason: 'send_stream_error' });
        }
      };

      if (dc.readyState === 'open') {
        void startPump();
      } else {
        dc.onopen = () => void startPump();
      }
    });
  }

  /**
   * Sends a batch of files over a pre-warmed or single WebRTC peer connection
   * with up to 4 parallel DataChannels on LAN (2 on WAN) for LocalSend-grade multi-file speed.
   */
  async sendFilesBatchToPeer(params: {
    files: File[];
    targetUid: string;
    targetDeviceId?: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
    onFileProgress?: (index: number, pct: number, speedBytesPerSec?: number) => void;
    onFileComplete?: (index: number, ok: boolean, reason?: string, connectionType?: P2PConnectionRoute) => void;
  }): Promise<{
    connected: boolean;
    results: Array<{ ok: boolean; reason?: string }>;
    transferSessionId?: string;
    connectionType?: P2PConnectionRoute;
  }> {
    const {
      files,
      targetUid,
      targetDeviceId,
      senderUid,
      senderName,
      senderDevice,
      onFileProgress,
      onFileComplete,
    } = params;

    const results: Array<{ ok: boolean; reason?: string }> = files.map(() => ({ ok: false, reason: 'not_started' }));
    if (files.length === 0) return { connected: false, results };

    if (typeof RTCPeerConnection === 'undefined') {
      return {
        connected: false,
        results: files.map(() => ({ ok: false, reason: 'webrtc_unsupported' })),
      };
    }

    const maxBytes = getMaxP2PThresholdBytes();
    const eligibleIndices = files
      .map((f, idx) => (f.size <= maxBytes ? idx : -1))
      .filter((idx) => idx >= 0);

    if (eligibleIndices.length === 0) {
      return {
        connected: false,
        results: files.map(() => ({ ok: false, reason: 'exceeds_in_memory_p2p_threshold' })),
      };
    }

    // Reuse an already-warm peer connection immediately (zero ICE/DTLS latency!)
    const warmSess = await this.warmPeerConnection(targetUid, targetDeviceId);
    if (warmSess && warmSess.pc.connectionState !== 'failed' && warmSess.pc.connectionState !== 'closed') {
      this.bumpWarmIdleTimer(warmSess);
      const batchId = `p2p_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      files.forEach((f, idx) => {
        if (f.size > maxBytes) {
          results[idx] = { ok: false, reason: 'exceeds_in_memory_p2p_threshold' };
        }
      });

      let cursor = 0;
      const isLanRoute = warmSess.route === 'lan';
      const CHANNEL_CONCURRENCY = isLanRoute
        ? Math.min(4, eligibleIndices.length)
        : eligibleIndices.length > 1
        ? 2
        : 1;

      const runWarmWorker = async () => {
        while (cursor < eligibleIndices.length) {
          const fileIdx = eligibleIndices[cursor++];
          const file = files[fileIdx];
          const dc = warmSess.pc.createDataChannel(`clsend-f-${batchId}-${fileIdx}`, { ordered: true });
          const res = await this.pumpFileOverChannel({
            pc: warmSess.pc,
            dc,
            file,
            fileIndex: fileIdx,
            transferSessionId: batchId,
            senderUid,
            senderName,
            senderDevice,
            isLan: isLanRoute,
            isAborted: () => warmSess.pc.connectionState === 'failed' || warmSess.pc.connectionState === 'closed',
            onProgress: (pct, speedBps) => onFileProgress?.(fileIdx, pct, speedBps),
          });
          results[fileIdx] = res;
          onFileComplete?.(fileIdx, res.ok, res.reason, warmSess.route);
          try {
            dc.close();
          } catch {}
        }
      };

      await Promise.all(Array.from({ length: CHANNEL_CONCURRENCY }, () => runWarmWorker()));
      this.bumpWarmIdleTimer(warmSess);
      return {
        connected: true,
        results,
        transferSessionId: batchId,
        connectionType: warmSess.route,
      };
    }

    return {
      connected: false,
      results: files.map((_, idx) =>
        files[idx].size > maxBytes
          ? { ok: false, reason: 'exceeds_in_memory_p2p_threshold' }
          : { ok: false, reason: 'peer_offline' }
      ),
    };
  }

  async sendFileToPeer(params: {
    file: File;
    targetUid: string;
    targetDeviceId?: string;
    senderUid: string;
    senderName: string;
    senderDevice: string;
    onProgress?: (pct: number) => void;
  }): Promise<{ ok: boolean; reason?: string; transferSessionId?: string }> {
    const batch = await this.sendFilesBatchToPeer({
      files: [params.file],
      targetUid: params.targetUid,
      targetDeviceId: params.targetDeviceId,
      senderUid: params.senderUid,
      senderName: params.senderName,
      senderDevice: params.senderDevice,
      onFileProgress: (_idx, pct) => params.onProgress?.(pct),
    });
    const first = batch.results[0] || { ok: false, reason: 'unknown' };
    return {
      ok: first.ok,
      reason: first.reason,
      transferSessionId: batch.transferSessionId,
    };
  }
}

export const clsendWebRtcClient = new WebRtcP2PClient();
