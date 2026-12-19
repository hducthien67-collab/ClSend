const AGENT_BASE_URL = 'http://127.0.0.1:53317';

export interface LanAgentHealth {
  ok: boolean;
  service: string;
  version: string;
  deviceName: string;
  lanIps: string[];
  port: number;
  saveDir: string;
  stagedCount: number;
  receivedCount: number;
}

export interface LanDiscoveredPeer {
  agentId: string;
  deviceName: string;
  ip: string;
  port: number;
  lastSeenMs: number;
}

const AGENT_OFFLINE_BACKOFF_MS = 60_000;
let lastProbeFailureAt = 0;

export async function probeLocalLanAgent(timeoutMs = 700, force = false): Promise<LanAgentHealth | null> {
  if (typeof window === 'undefined') return null;
  if (!force && lastProbeFailureAt > 0 && Date.now() - lastProbeFailureAt < AGENT_OFFLINE_BACKOFF_MS) {
    return null;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
  try {
    const res = await fetch(`${AGENT_BASE_URL}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      lastProbeFailureAt = Date.now();
      return null;
    }
    const data = await res.json();
    if (data?.ok) {
      lastProbeFailureAt = 0;
      return data as LanAgentHealth;
    }
    lastProbeFailureAt = Date.now();
    return null;
  } catch {
    lastProbeFailureAt = Date.now();
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDiscoveredLanAgentPeers(timeoutMs = 800): Promise<LanDiscoveredPeer[]> {
  if (typeof window === 'undefined') return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort('timeout'), timeoutMs);
  try {
    const res = await fetch(`${AGENT_BASE_URL}/lan-peers`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.peers) ? data.peers : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function pullStagedFilesFromLanAgent(): Promise<File[]> {
  if (typeof window === 'undefined') return [];
  try {
    const listRes = await fetch(`${AGENT_BASE_URL}/staged`, { cache: 'no-store' });
    if (!listRes.ok) return [];
    const listData = await listRes.json();
    const items: Array<{ id: string; name: string; size: number }> = Array.isArray(listData?.files)
      ? listData.files
      : [];
    if (items.length === 0) return [];

    const pulled: File[] = [];
    for (const item of items) {
      try {
        const fileRes = await fetch(`${AGENT_BASE_URL}/staged-file/${encodeURIComponent(item.id)}`);
        if (!fileRes.ok) continue;
        const blob = await fileRes.blob();
        pulled.push(new File([blob], item.name, { type: blob.type || 'application/octet-stream' }));
      } catch {}
    }
    return pulled;
  } catch {
    return [];
  }
}

export async function sendFileDirectToLanAgentPeer(params: {
  ip: string;
  port?: number;
  file: File;
  senderName: string;
  onProgress?: (pct: number) => void;
}): Promise<boolean> {
  const port = params.port || 53317;
  // Validate IPv4 or localhost to prevent unsafe target URLs
  const cleanIp = String(params.ip || '').trim();
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(cleanIp) && cleanIp !== 'localhost') {
    return false;
  }

  return await new Promise<boolean>((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `http://${cleanIp}:${port}/lan-receive`, true);
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(params.file.name));
      xhr.setRequestHeader('X-Sender-Name', encodeURIComponent(params.senderName || 'ClSend User'));
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && params.onProgress) {
          params.onProgress(Math.min(99, Math.round((ev.loaded / Math.max(1, ev.total)) * 100)));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          params.onProgress?.(100);
          resolve(true);
        } else {
          resolve(false);
        }
      };
      xhr.onerror = () => resolve(false);
      xhr.ontimeout = () => resolve(false);
      xhr.send(params.file);
    } catch {
      resolve(false);
    }
  });
}
