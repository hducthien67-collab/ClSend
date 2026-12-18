import { verifySupabaseRequest } from '../../server/supabaseServer';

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
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, apikey, Content-Type');
}

export default async function handler(req: any, res: any) {
  applySafeCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  const { data: ctx, error } = await verifySupabaseRequest(req, ['user']);
  if (error || !ctx) {
    return res.status(error?.status || 401).json({
      success: false,
      authenticated: false,
      code: error?.code || 'UNAUTHORIZED',
      error: error?.message || 'Missing or invalid Supabase access token.',
    });
  }

  return res.status(200).json({
    success: true,
    authenticated: true,
    authMode: ctx.authMode,
    user: ctx.userClaims,
  });
}
