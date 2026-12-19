export interface ClientNetworkFingerprint {
  ipHash: string;
  subnetHash: string;
  isPrivateLan: boolean;
}

let cachedFingerprint: ClientNetworkFingerprint | null = null;
let inflightPromise: Promise<ClientNetworkFingerprint> | null = null;
let lastFailureAt = 0;
const FAILURE_COOLDOWN_MS = 30_000;
const FINGERPRINT_TIMEOUT_MS = 5000;

export async function getClientNetworkFingerprint(forceRefresh = false): Promise<ClientNetworkFingerprint> {
  if (cachedFingerprint && !forceRefresh) {
    return cachedFingerprint;
  }
  if (inflightPromise && !forceRefresh) {
    return inflightPromise;
  }
  if (!forceRefresh && lastFailureAt > 0 && Date.now() - lastFailureAt < FAILURE_COOLDOWN_MS) {
    return cachedFingerprint || { ipHash: '', subnetHash: '', isPrivateLan: false };
  }

  inflightPromise = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), FINGERPRINT_TIMEOUT_MS);
    try {
      const res = await fetch('/api/network-fingerprint', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (res.ok) {
        const data = await res.json();
        cachedFingerprint = {
          ipHash: typeof data?.ipHash === 'string' ? data.ipHash : '',
          subnetHash: typeof data?.subnetHash === 'string' ? data.subnetHash : '',
          isPrivateLan: Boolean(data?.isPrivateLan),
        };
        lastFailureAt = 0;
        return cachedFingerprint;
      }
      lastFailureAt = Date.now();
    } catch {
      lastFailureAt = Date.now();
    } finally {
      clearTimeout(timeout);
      inflightPromise = null;
    }
    return cachedFingerprint || { ipHash: '', subnetHash: '', isPrivateLan: false };
  })();

  return inflightPromise;
}

export function getCachedClientNetworkFingerprint(): ClientNetworkFingerprint {
  return cachedFingerprint || { ipHash: '', subnetHash: '', isPrivateLan: false };
}

export function setCachedClientNetworkFingerprint(fp: Partial<ClientNetworkFingerprint>) {
  if (!fp) return;
  const next: ClientNetworkFingerprint = {
    ipHash: typeof fp.ipHash === 'string' ? fp.ipHash : (cachedFingerprint?.ipHash || ''),
    subnetHash: typeof fp.subnetHash === 'string' ? fp.subnetHash : (cachedFingerprint?.subnetHash || ''),
    isPrivateLan: typeof fp.isPrivateLan === 'boolean' ? fp.isPrivateLan : Boolean(cachedFingerprint?.isPrivateLan),
  };
  if (next.ipHash || next.subnetHash) {
    cachedFingerprint = next;
  }
}

export function isSameNetworkAsClient(peer?: { ipHash?: string; subnetHash?: string } | null): {
  sameNetwork: boolean;
  exactSameIp: boolean;
  sameSubnet: boolean;
} {
  const mine = getCachedClientNetworkFingerprint();
  if (!peer) return { sameNetwork: false, exactSameIp: false, sameSubnet: false };
  const exactSameIp = Boolean(mine.ipHash && peer.ipHash && mine.ipHash === peer.ipHash);
  const sameSubnet = Boolean(mine.subnetHash && peer.subnetHash && mine.subnetHash === peer.subnetHash);
  return {
    sameNetwork: exactSameIp || sameSubnet,
    exactSameIp,
    sameSubnet,
  };
}
