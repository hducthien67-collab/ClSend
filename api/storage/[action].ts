const ALLOWED_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+\.)?(clsend\.vercel\.app|ais-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i;

const SHA256_RE = /^[a-f0-9]{64}$/i;
const SAFE_ID_RE = /[^a-zA-Z0-9._:@-]/g;
const MAX_DEDUP_ENTRIES = 500;
const MAX_TG_CACHE_ENTRIES = 400;

interface CachedTgEntry {
  directUrl: string;
  expiresAt: number;
}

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

const tgCache = new Map<string, CachedTgEntry>();
const dedupStore = new Map<string, TelegramDedupEntry>();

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

function extractAction(req: any): string {
  const queryAction = req.query?.action;
  if (typeof queryAction === 'string' && queryAction.trim()) {
    return queryAction.trim().toLowerCase();
  }
  if (Array.isArray(queryAction) && typeof queryAction[0] === 'string' && queryAction[0].trim()) {
    return queryAction[0].trim().toLowerCase();
  }
  const rawUrl = String(req.url || '').split('?')[0];
  const parts = rawUrl.split('/').filter(Boolean);
  const last = parts.length > 0 ? parts[parts.length - 1] : '';
  try {
    return decodeURIComponent(last).trim().toLowerCase();
  } catch {
    return last.trim().toLowerCase();
  }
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

function parseBody(raw: unknown, maxBytes = 65_536): Record<string, any> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, any>;
  }
  if (typeof raw === 'string' && raw.length <= maxBytes) {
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

async function resolveTelegramDirectUrl(fileId: string, botToken: string): Promise<CachedTgEntry | null> {
  if (!fileId || !botToken) return null;
  const cacheKey = `${botToken}:${fileId}`;
  const now = Date.now();
  const hit = tgCache.get(cacheKey);
  if (hit && hit.expiresAt > now) return hit;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    let res: Response;
    try {
      res = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getFile?file_id=${encodeURIComponent(fileId)}`,
        { signal: controller.signal }
      );
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return null;
    const data: any = await res.json();
    if (data?.ok && data?.result?.file_path) {
      const encodedPath = String(data.result.file_path)
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      const entry: CachedTgEntry = {
        directUrl: `https://api.telegram.org/file/bot${botToken}/${encodedPath}`,
        expiresAt: now + 40 * 60 * 1000,
      };
      if (tgCache.size >= MAX_TG_CACHE_ENTRIES) tgCache.clear();
      tgCache.set(cacheKey, entry);
      return entry;
    }
  } catch {
    // Graceful skip on transient Telegram errors
  }
  return null;
}

async function handleSqliteResolveBatch(body: Record<string, any>, res: any) {
  const items = Array.isArray(body.items) ? body.items.slice(0, 60) : [];
  const resolved: Record<
    string,
    {
      storageType: 'b2_s3' | 'telegram' | 'local_disk';
      directUrl?: string;
      expiresAt?: number;
    }
  > = {};

  const tgItems = items
    .filter((item: any) => item && item.id && item.fileId && item.botToken && item.storageType === 'telegram')
    .slice(0, 12);

  await Promise.all(
    tgItems.map(async (item: any) => {
      const hit = await resolveTelegramDirectUrl(String(item.fileId).trim(), String(item.botToken).trim());
      if (hit) {
        resolved[String(item.id)] = {
          storageType: 'telegram',
          directUrl: hit.directUrl,
          expiresAt: hit.expiresAt,
        };
      }
    })
  );

  return res.status(200).json({ success: true, resolved });
}

function handleCheckTelegramDedup(body: Record<string, any>, res: any) {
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

  const existing = dedupStore.get(sha256);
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
}

function handleRegisterTelegram(body: Record<string, any>, res: any) {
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

  const existing = dedupStore.get(sha256);
  if (existing) {
    existing.owners.add(userId);
    existing.fileId = fileId;
    existing.botToken = botToken;
    existing.url = url;
    existing.viewUrl = viewUrl;
    existing.isSharded = isSharded;
    existing.updatedAt = Date.now();
  } else {
    if (dedupStore.size >= MAX_DEDUP_ENTRIES) {
      let oldestKey: string | null = null;
      let oldestAt = Infinity;
      for (const [k, v] of dedupStore) {
        if (v.updatedAt < oldestAt) {
          oldestAt = v.updatedAt;
          oldestKey = k;
        }
      }
      if (oldestKey) dedupStore.delete(oldestKey);
    }
    dedupStore.set(sha256, {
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
}

export default async function handler(req: any, res: any) {
  applySafeCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const action = extractAction(req);
  if (
    action !== 'sqlite-resolve-batch' &&
    action !== 'check-telegram-dedup' &&
    action !== 'register-telegram'
  ) {
    return res.status(404).json({ success: false, error: 'Unknown storage action' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: `Use POST for /api/storage/${action}` });
  }

  try {
    const body = parseBody(req.body, action === 'sqlite-resolve-batch' ? 65_536 : 16_384);
    if (action === 'sqlite-resolve-batch') {
      return await handleSqliteResolveBatch(body, res);
    }
    if (action === 'check-telegram-dedup') {
      return handleCheckTelegramDedup(body, res);
    }
    return handleRegisterTelegram(body, res);
  } catch (err: any) {
    console.warn(`[api/storage/${action}] Vercel route error:`, err?.message || err);
    if (action === 'sqlite-resolve-batch') {
      return res.status(200).json({ success: true, resolved: {} });
    }
    if (action === 'check-telegram-dedup') {
      return res.status(200).json({ success: true, matched: false });
    }
    return res.status(200).json({ success: true });
  }
}
