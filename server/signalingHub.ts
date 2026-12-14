import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { getNetworkFingerprintFromRequest } from './networkFingerprint.ts';

interface PeerSocketInfo {
  ws: WebSocket;
  uid: string;
  deviceId: string;
  displayName: string;
  deviceName: string;
  ipHash: string;
  subnetHash: string;
  isPrivateLan: boolean;
  lastSeenMs: number;
}

export function attachWebRtcSignalingHub(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });
  const peersByDevice = new Map<string, PeerSocketInfo>();

  const sendSafe = (ws: WebSocket, payload: Record<string, unknown>) => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {}
    }
  };

  const findTargetSockets = (targetUid?: string, targetDeviceId?: string): PeerSocketInfo[] => {
    if (targetDeviceId && peersByDevice.has(targetDeviceId)) {
      const p = peersByDevice.get(targetDeviceId)!;
      if (p.ws.readyState === WebSocket.OPEN) return [p];
    }
    if (!targetUid) return [];
    const matched: PeerSocketInfo[] = [];
    for (const p of peersByDevice.values()) {
      if (p.uid === targetUid && p.ws.readyState === WebSocket.OPEN) {
        matched.push(p);
      }
    }
    return matched;
  };

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws/signaling') {
        return; // Let other handlers (if any) ignore or handle
      }
      const netFp = getNetworkFingerprintFromRequest(request);
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, netFp);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, netFp?: { ipHash: string; subnetHash: string; isPrivateLan: boolean }) => {
    let boundDeviceId = '';
    let boundUid = '';
    const clientNet = netFp || { ipHash: '', subnetHash: '', isPrivateLan: false };

    ws.on('message', (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      const type = String(msg.type || '');

      if (type === 'peer:register') {
        const uid = String(msg.uid || '').trim().slice(0, 128);
        const deviceId = String(msg.deviceId || '').trim().slice(0, 128);
        if (!uid || !deviceId) return;

        boundUid = uid;
        boundDeviceId = deviceId;
        peersByDevice.set(deviceId, {
          ws,
          uid,
          deviceId,
          displayName: String(msg.displayName || '').slice(0, 100),
          deviceName: String(msg.deviceName || '').slice(0, 100),
          ipHash: clientNet.ipHash,
          subnetHash: clientNet.subnetHash,
          isPrivateLan: clientNet.isPrivateLan,
          lastSeenMs: Date.now(),
        });

        sendSafe(ws, {
          type: 'peer:registered',
          uid,
          deviceId,
          network: clientNet,
        });
        return;
      }

      if (type === 'peer:ping') {
        if (boundDeviceId && peersByDevice.has(boundDeviceId)) {
          peersByDevice.get(boundDeviceId)!.lastSeenMs = Date.now();
        }
        sendSafe(ws, { type: 'peer:pong', ts: Date.now() });
        return;
      }

      if (type === 'peer:check') {
        const targetUid = typeof msg.targetUid === 'string' ? msg.targetUid.trim() : '';
        const targetDeviceId = typeof msg.targetDeviceId === 'string' ? msg.targetDeviceId.trim() : '';
        const targets = findTargetSockets(targetUid, targetDeviceId);
        const sameIp = Boolean(
          clientNet.ipHash && targets.some((t) => t.ipHash && t.ipHash === clientNet.ipHash)
        );
        const sameSubnet = Boolean(
          clientNet.subnetHash && targets.some((t) => t.subnetHash && t.subnetHash === clientNet.subnetHash)
        );
        sendSafe(ws, {
          type: 'peer:check_result',
          requestId: msg.requestId,
          online: targets.length > 0,
          targetDeviceIds: targets.map((t) => t.deviceId),
          sameIp,
          sameSubnet,
          sameNetwork: sameIp || sameSubnet,
        });
        return;
      }

      if (type === 'peer:list_lan') {
        if (!boundUid || !boundDeviceId) {
          sendSafe(ws, {
            type: 'peer:lan_list_result',
            requestId: msg.requestId,
            peers: [],
            network: clientNet,
          });
          return;
        }
        const matchedPeers: Array<{
          uid: string;
          deviceId: string;
          displayName: string;
          deviceName: string;
          sameIp: boolean;
          sameSubnet: boolean;
          sameNetwork: boolean;
        }> = [];
        for (const p of peersByDevice.values()) {
          if (p.deviceId === boundDeviceId || p.ws.readyState !== WebSocket.OPEN) continue;
          const sameIp = Boolean(clientNet.ipHash && p.ipHash && p.ipHash === clientNet.ipHash);
          const sameSubnet = Boolean(clientNet.subnetHash && p.subnetHash && p.subnetHash === clientNet.subnetHash);
          if (sameIp || sameSubnet) {
            matchedPeers.push({
              uid: p.uid,
              deviceId: p.deviceId,
              displayName: p.displayName,
              deviceName: p.deviceName,
              sameIp,
              sameSubnet,
              sameNetwork: true,
            });
          }
        }
        sendSafe(ws, {
          type: 'peer:lan_list_result',
          requestId: msg.requestId,
          peers: matchedPeers,
          network: clientNet,
        });
        return;
      }

      // Authenticated signaling forwarding between peers
      if (!boundUid || !boundDeviceId) return;

      if (
        type === 'p2p:offer' ||
        type === 'p2p:answer' ||
        type === 'p2p:ice' ||
        type === 'p2p:ready' ||
        type === 'p2p:decline' ||
        type === 'p2p:cancel' ||
        type === 'call:invite' ||
        type === 'call:ringing' ||
        type === 'call:accept' ||
        type === 'call:decline' ||
        type === 'call:hangup' ||
        type === 'call:offer' ||
        type === 'call:answer' ||
        type === 'call:ice' ||
        type === 'call:media_state' ||
        type === 'call:answered_elsewhere'
      ) {
        const targetUid = typeof msg.toUid === 'string' ? msg.toUid.trim() : '';
        const targetDeviceId = typeof msg.toDeviceId === 'string' ? msg.toDeviceId.trim() : '';
        const targets = findTargetSockets(targetUid, targetDeviceId);

        if (targets.length === 0) {
          sendSafe(ws, {
            type: type.startsWith('call:') ? 'call:peer_offline' : 'p2p:peer_offline',
            transferSessionId: msg.transferSessionId,
            callId: msg.callId,
            toUid: targetUid,
          });
          return;
        }

        const forwardPayload = {
          ...msg,
          fromUid: boundUid,
          fromDeviceId: boundDeviceId,
        };
        for (const t of targets) {
          sendSafe(t.ws, forwardPayload);
        }
      }
    });

    ws.on('close', () => {
      if (boundDeviceId && peersByDevice.get(boundDeviceId)?.ws === ws) {
        peersByDevice.delete(boundDeviceId);
      }
    });

    ws.on('error', () => {
      if (boundDeviceId && peersByDevice.get(boundDeviceId)?.ws === ws) {
        peersByDevice.delete(boundDeviceId);
      }
    });
  });

  // Periodic stale peer sweep
  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const [devId, info] of peersByDevice.entries()) {
      if (info.ws.readyState !== WebSocket.OPEN || now - info.lastSeenMs > 90000) {
        peersByDevice.delete(devId);
        try {
          info.ws.terminate();
        } catch {}
      } else {
        sendSafe(info.ws, { type: 'peer:ping', ts: now });
      }
    }
  }, 25000);
  heartbeat.unref?.();
}
