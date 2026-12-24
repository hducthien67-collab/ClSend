const ALLOWED_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+\.)?(clsend\.vercel\.app|ais-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i;

const SHA256_RE = /^[a-f0-9]{64}$/i;
const SAFE_ID_RE = /[^a-zA-Z0-9._:@-]/g;
const MAX_STORE_ENTRIES = 500;

interface TelegramDedupEntry {
  sha256: string;
  size: number;
  mimeType: string;
  fileId: string;
  botToken: string;
  url: string;
  viewUrl: string;
  isSharded: boolean;
  owners: Set<string>;
  updatedAt: number;
}

const STORE_KEY = Symbol.for('clsend.telegramDedupStore');

function getDedupStore(): Map<string, TelegramDedupEntry> {
  const g = globalThis as Record<PropertyKey, unknown>;
  if (!(g[STORE_KEY] instanceof Map)) {
    g[STORE_KEY] = new Map<string, TelegramDedupEntry>();
  }
  return g[STORE_KEY] as Map<string, TelegramDedupEntry>;
}

function applySafeCorsHeaders(req: any, res: any) {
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
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
}

function sanitizeSafeId(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(SAFE_ID_RE, '').slice(0, 128);
}

function isSafeStorageUrl(url: string): boolean {
  if (!url || url.length > 2048) return false;
  if (url.startsWith('/api/telegram/download')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function parseBody(raw: unknown): Record<string, any> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, any>;
  }
  if (typeof raw === 'string' && raw.length <= 16_384) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, any>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export default async function handler(req: any, res: any) {
  applySafeCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const body = parseBody(req.body);
    const userId = sanitizeSafeId(body.userId) || 'anonymous';
    const sha256Raw = typeof body.sha256 === 'string' ? body.sha256.trim().toLowerCase() : '';
    const sha256 = SHA256_RE.test(sha256Raw) ? sha256Raw : '';
    const size = Number(body.size || 0);
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().slice(0, 128)
        : 'application/octet-stream';
    const fileId = typeof body.fileId === 'string' ? body.fileId.trim().slice(0, 256) : '';
    const botToken = typeof body.botToken === 'string' ? body.botToken.trim().slice(0, 256) : '';
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    const viewUrl = typeof body.viewUrl === 'string' && body.viewUrl.trim() ? body.viewUrl.trim() : url;
    const isSharded = Boolean(body.isSharded);

    if (
      !sha256 ||
      !Number.isFinite(size) ||
      size <= 0 ||
      !fileId ||
      !botToken ||
      !isSafeStorageUrl(url) ||
      !isSafeStorageUrl(viewUrl)
    ) {
      return res.status(400).json({ success: false, error: 'Missing or invalid Telegram metadata.' });
    }

    const store = getDedupStore();
    const existing = store.get(sha256);
    if (existing) {
      existing.owners.add(userId);
      existing.fileId = fileId;
      existing.botToken = botToken;
      existing.url = url;
      existing.viewUrl = viewUrl;
      existing.isSharded = isSharded;
      existing.updatedAt = Date.now();
    } else {
      if (store.size >= MAX_STORE_ENTRIES) {
        let oldestKey: string | null = null;
        let oldestAt = Infinity;
        for (const [k, v] of store) {
          if (v.updatedAt < oldestAt) {
            oldestAt = v.updatedAt;
            oldestKey = k;
          }
        }
        if (oldestKey) store.delete(oldestKey);
      }
      store.set(sha256, {
        sha256,
        size,
        mimeType,
        fileId,
        botToken,
        url,
        viewUrl,
        isSharded,
        owners: new Set([userId]),
        updatedAt: Date.now(),
      });
    }

    return res.status(200).json({ success: true });
  } catch {
    return res.status(200).json({ success: true });
  }
}
