export interface OAuthBridgePayload {
  provider?: string;
  access_token?: string;
  refresh_token?: string;
  code?: string;
  error?: string;
  error_description?: string;
}

interface OAuthBridgeEntry {
  payload: OAuthBridgePayload;
  expiresAt: number;
}

const MAX_BRIDGE_ENTRIES = 200;
const BRIDGE_TTL_MS = 3 * 60 * 1000;
const NONCE_RE = /^[a-zA-Z0-9_-]{12,96}$/;

const globalRef = globalThis as typeof globalThis & {
  __clsendOAuthBridgeStore?: Map<string, OAuthBridgeEntry>;
};

const store = (globalRef.__clsendOAuthBridgeStore ||= new Map<string, OAuthBridgeEntry>());

export function isValidOAuthBridgeNonce(raw: unknown): raw is string {
  return typeof raw === 'string' && NONCE_RE.test(raw.trim());
}

export function pruneOAuthBridgeStore(): void {
  const now = Date.now();
  for (const [k, v] of store.entries()) {
    if (v.expiresAt <= now) {
      store.delete(k);
    }
  }
  while (store.size > MAX_BRIDGE_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (!oldestKey) break;
    store.delete(oldestKey);
  }
}

export function setOAuthBridgeEntry(nonce: string, payload: OAuthBridgePayload): void {
  pruneOAuthBridgeStore();
  store.set(nonce.trim(), {
    payload,
    expiresAt: Date.now() + BRIDGE_TTL_MS,
  });
}

export function consumeOAuthBridgeEntry(nonce: string): OAuthBridgePayload | null {
  pruneOAuthBridgeStore();
  const key = nonce.trim();
  const entry = store.get(key);
  if (!entry) return null;
  store.delete(key);
  return entry.payload;
}

const ALLOWED_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+\.)?(clsend\.vercel\.app|ais-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i;

export function applyAllowlistedCors(req: any, res: any, allowedMethods: string): void {
  const origin = String(req.headers?.origin || '').trim();
  if (
    origin &&
    (ALLOWED_ORIGIN_RE.test(origin) ||
      origin.startsWith('http://localhost:') ||
      origin.startsWith('http://127.0.0.1:') ||
      origin === 'http://tauri.localhost' ||
      origin === 'https://tauri.localhost')
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', allowedMethods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
}
