const ALLOWED_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+\.)?(clsend\.vercel\.app|ais-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i;

const SHA256_RE = /^[a-f0-9]{64}$/i;
const SAFE_ID_RE = /[^a-zA-Z0-9._:@-]/g;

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

function sanitizeFilename(value: unknown): string {
  if (typeof value !== 'string') return 'file.bin';
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f\\/:"*?<>|]+/g, '_')
    .trim()
    .slice(0, 180);
  return cleaned || 'file.bin';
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
    const userId = sanitizeSafeId(body.userId);
    const sha256Raw = typeof body.sha256 === 'string' ? body.sha256.trim().toLowerCase() : '';
    const sha256 = SHA256_RE.test(sha256Raw) ? sha256Raw : '';
    const size = Number(body.size || 0);
    const fileName = sanitizeFilename(body.fileName);
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().slice(0, 128)
        : 'application/octet-stream';

    if (!userId || !sha256 || !Number.isFinite(size) || size <= 0) {
      return res.status(200).json({ success: true, matched: false });
    }

    const store = getDedupStore();
    const existing = store.get(sha256);
    if (
      existing &&
      existing.size === size &&
      existing.owners.has(userId) &&
      existing.fileId &&
      existing.botToken
    ) {
      existing.updatedAt = Date.now();
      const baseProxy = `/api/telegram/download?fileId=${encodeURIComponent(existing.fileId)}&botToken=${encodeURIComponent(existing.botToken)}&name=${encodeURIComponent(fileName)}`;
      return res.status(200).json({
        success: true,
        matched: true,
        file: {
          id: existing.fileId,
          name: fileName,
          originalName: fileName,
          size,
          type: mimeType,
          url: baseProxy,
          viewUrl: `${baseProxy}&inline=true`,
          storageType: 'telegram',
          telegramFileId: existing.fileId,
          telegramBotToken: existing.botToken,
          sha256,
          dedupSaved: true,
        },
      });
    }

    return res.status(200).json({ success: true, matched: false });
  } catch {
    return res.status(200).json({ success: true, matched: false });
  }
}
