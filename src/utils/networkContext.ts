export interface ClientNetworkFingerprint {
  ipHash: string;
  subnetHash: string;
  isPrivateLan: boolean;
}

let cachedFingerprint: ClientNetworkFingerprint | null = null;
let inflightPromise: Promise<ClientNetworkFingerprint> | null = null;

export async function getClientNetworkFingerprint(forceRefresh = false): Promise<ClientNetworkFingerprint> {
  if (cachedFingerprint && !forceRefresh) {
    return cachedFingerprint;
  }
  if (inflightPromise && !forceRefresh) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1800);
      const res = await fetch('/api/network-fingerprint', {
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        cachedFingerprint = {
          ipHash: typeof data?.ipHash === 'string' ? data.ipHash : '',
          subnetHash: typeof data?.subnetHash === 'string' ? data.subnetHash : '',
          isPrivateLan: Boolean(data?.isPrivateLan),
        };
        return cachedFingerprint;
      }
    } catch {
      // Ignore network errors silently
    } finally {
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
