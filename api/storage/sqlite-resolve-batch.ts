interface CachedTgEntry {
  directUrl: string;
  expiresAt: number;
}

const tgCache = new Map<string, CachedTgEntry>();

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
      if (tgCache.size > 400) tgCache.clear();
      tgCache.set(cacheKey, entry);
      return entry;
    }
  } catch {
    // Graceful skip on transient Telegram errors
  }
  return null;
}

const ALLOWED_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+\.)?(clsend\.vercel\.app|ais-[a-z0-9-]+\.[a-z0-9-]+\.run\.app)$/i;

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

export default async function handler(req: any, res: any) {
  applySafeCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    const items = Array.isArray(body?.items) ? body.items.slice(0, 60) : [];
    const resolved: Record<string, {
      storageType: 'b2_s3' | 'telegram' | 'local_disk';
      directUrl?: string;
      expiresAt?: number;
    }> = {};

    // Batch-resolve Telegram items in parallel; B2/local items are handled by the Express backend when present
    const tgItems = items.filter(
      (item: any) => item && item.id && item.fileId && item.botToken && item.storageType === 'telegram'
    ).slice(0, 12);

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
  } catch (err: any) {
    console.warn('sqlite-resolve-batch Vercel route error:', err?.message || err);
    return res.status(200).json({ success: true, resolved: {} });
  }
}
