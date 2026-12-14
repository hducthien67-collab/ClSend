import { useState, useEffect, useCallback } from 'react';
import { PresenceDevice } from '../types';

export interface BlockedPeerRecord {
  uid: string;
  name: string;
  deviceName?: string;
  blockedAt: string;
  reason?: string;
}

export type ReceiveGuardMode = 'standard' | 'verified_only';

const BLOCKED_PEERS_KEY = 'clsend_blocked_peers_v1';
const GUARD_MODE_KEY = 'clsend_receive_guard_mode_v1';
const SAFETY_SYNC_EVENT = 'clsend:peer-safety-changed';

// Rate limiting windows (in-memory per browser session)
const outgoingPerPeerLog = new Map<string, number[]>();
const outgoingGlobalLog: number[] = [];
const incomingPerPeerLog = new Map<string, number[]>();

const OUTGOING_PEER_LIMIT = 6; // max 6 sends to same peer per 30s
const OUTGOING_PEER_WINDOW_MS = 30_000;
const OUTGOING_GLOBAL_LIMIT = 14; // max 14 sends across all peers per 60s
const OUTGOING_GLOBAL_WINDOW_MS = 60_000;

const INCOMING_PEER_LIMIT = 8; // max 8 incoming transfers from same peer per 20s
const INCOMING_PEER_WINDOW_MS = 20_000;

export function getBlockedPeers(): BlockedPeerRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(BLOCKED_PEERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.uid === 'string');
  } catch {
    return [];
  }
}

export function isPeerBlocked(uid?: string | null): boolean {
  if (!uid) return false;
  return getBlockedPeers().some((b) => b.uid === uid);
}

function notifySafetyChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SAFETY_SYNC_EVENT));
  }
}

export function blockPeer(peer: { uid: string; name?: string; deviceName?: string; reason?: string }): BlockedPeerRecord[] {
  if (!peer.uid || typeof window === 'undefined') return getBlockedPeers();
  const current = getBlockedPeers();
  if (current.some((b) => b.uid === peer.uid)) return current;
  const next: BlockedPeerRecord[] = [
    {
      uid: peer.uid,
      name: peer.name || peer.deviceName || peer.uid,
      deviceName: peer.deviceName,
      blockedAt: new Date().toISOString(),
      reason: peer.reason,
    },
    ...current,
  ].slice(0, 200);
  localStorage.setItem(BLOCKED_PEERS_KEY, JSON.stringify(next));
  notifySafetyChanged();
  return next;
}

export function unblockPeer(uid: string): BlockedPeerRecord[] {
  if (typeof window === 'undefined') return [];
  const next = getBlockedPeers().filter((b) => b.uid !== uid);
  localStorage.setItem(BLOCKED_PEERS_KEY, JSON.stringify(next));
  notifySafetyChanged();
  return next;
}

export function getReceiveGuardMode(): ReceiveGuardMode {
  if (typeof window === 'undefined') return 'standard';
  const val = localStorage.getItem(GUARD_MODE_KEY);
  return val === 'verified_only' ? 'verified_only' : 'standard';
}

export function setReceiveGuardMode(mode: ReceiveGuardMode): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(GUARD_MODE_KEY, mode);
  notifySafetyChanged();
}

export function isDeviceGuest(deviceOrUid?: Pick<PresenceDevice, 'uid' | 'isGuest' | 'isVerified'> | string | null): boolean {
  if (!deviceOrUid) return true;
  if (typeof deviceOrUid === 'string') {
    return deviceOrUid.startsWith('guest_');
  }
  if (deviceOrUid.isVerified) return false;
  if (deviceOrUid.isGuest === true) return true;
  return String(deviceOrUid.uid || '').startsWith('guest_');
}

export function isDeviceVerified(device?: Pick<PresenceDevice, 'uid' | 'isGuest' | 'isVerified' | 'isWebAdmin'> | null): boolean {
  if (!device) return false;
  if (device.uid === 'u_clsend_official') return true;
  if (device.isWebAdmin || device.isVerified) return true;
  return !isDeviceGuest(device);
}

/**
 * Checks whether an outgoing transfer to `targetUid` is allowed by anti-spam throttle.
 * Does not mutate counters until `recordOutgoingTransfer` is called.
 */
export function checkOutgoingRateLimit(targetUid: string): { allowed: boolean; waitSeconds: number } {
  const now = Date.now();

  // Prune global
  while (outgoingGlobalLog.length > 0 && now - outgoingGlobalLog[0] > OUTGOING_GLOBAL_WINDOW_MS) {
    outgoingGlobalLog.shift();
  }
  if (outgoingGlobalLog.length >= OUTGOING_GLOBAL_LIMIT) {
    const waitMs = OUTGOING_GLOBAL_WINDOW_MS - (now - outgoingGlobalLog[0]);
    return { allowed: false, waitSeconds: Math.max(1, Math.ceil(waitMs / 1000)) };
  }

  const peerTimestamps = (outgoingPerPeerLog.get(targetUid) || []).filter(
    (ts) => now - ts <= OUTGOING_PEER_WINDOW_MS
  );
  outgoingPerPeerLog.set(targetUid, peerTimestamps);
  if (peerTimestamps.length >= OUTGOING_PEER_LIMIT) {
    const waitMs = OUTGOING_PEER_WINDOW_MS - (now - peerTimestamps[0]);
    return { allowed: false, waitSeconds: Math.max(1, Math.ceil(waitMs / 1000)) };
  }

  return { allowed: true, waitSeconds: 0 };
}

export function recordOutgoingTransfer(targetUid: string): void {
  const now = Date.now();
  outgoingGlobalLog.push(now);
  const peerTimestamps = (outgoingPerPeerLog.get(targetUid) || []).filter(
    (ts) => now - ts <= OUTGOING_PEER_WINDOW_MS
  );
  peerTimestamps.push(now);
  outgoingPerPeerLog.set(targetUid, peerTimestamps);
}

/**
 * Checks & records incoming P2P offer/transfer spam bursts from a sender.
 */
export function allowIncomingFromPeer(senderUid: string): boolean {
  if (!senderUid) return false;
  if (isPeerBlocked(senderUid)) return false;
  if (getReceiveGuardMode() === 'verified_only' && senderUid.startsWith('guest_')) {
    return false;
  }

  const now = Date.now();
  const stamps = (incomingPerPeerLog.get(senderUid) || []).filter(
    (ts) => now - ts <= INCOMING_PEER_WINDOW_MS
  );
  if (stamps.length >= INCOMING_PEER_LIMIT) {
    return false;
  }
  stamps.push(now);
  incomingPerPeerLog.set(senderUid, stamps);
  return true;
}

export function usePeerSafety() {
  const [blockedPeers, setBlockedPeers] = useState<BlockedPeerRecord[]>(() => getBlockedPeers());
  const [guardMode, setGuardModeState] = useState<ReceiveGuardMode>(() => getReceiveGuardMode());

  useEffect(() => {
    const sync = () => {
      setBlockedPeers(getBlockedPeers());
      setGuardModeState(getReceiveGuardMode());
    };
    window.addEventListener(SAFETY_SYNC_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SAFETY_SYNC_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const block = useCallback((peer: { uid: string; name?: string; deviceName?: string; reason?: string }) => {
    setBlockedPeers(blockPeer(peer));
  }, []);

  const unblock = useCallback((uid: string) => {
    setBlockedPeers(unblockPeer(uid));
  }, []);

  const setGuardMode = useCallback((mode: ReceiveGuardMode) => {
    setReceiveGuardMode(mode);
    setGuardModeState(mode);
  }, []);

  const blockedSet = new Set(blockedPeers.map((b) => b.uid));

  return {
    blockedPeers,
    blockedSet,
    guardMode,
    blockPeer: block,
    unblockPeer: unblock,
    setGuardMode,
    isBlocked: (uid?: string | null) => Boolean(uid && blockedSet.has(uid)),
  };
}
