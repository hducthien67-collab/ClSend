import {
  applyAllowlistedCors,
  isValidOAuthBridgeNonce,
  setOAuthBridgeEntry,
} from '../../../server/oauthBridgeStore.js';

export default async function handler(req: any, res: any) {
  applyAllowlistedCors(req, res, 'POST, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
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

    const { nonce, provider, access_token, refresh_token, code, error, error_description } = body || {};
    if (!isValidOAuthBridgeNonce(nonce)) {
      return res.status(400).json({ success: false, error: 'Invalid OAuth bridge nonce' });
    }
    if (!access_token && !code && !error && !error_description) {
      return res.status(400).json({ success: false, error: 'Empty OAuth bridge payload' });
    }

    setOAuthBridgeEntry(nonce, {
      provider: typeof provider === 'string' ? provider.slice(0, 64) : undefined,
      access_token: typeof access_token === 'string' ? access_token.slice(0, 4096) : undefined,
      refresh_token: typeof refresh_token === 'string' ? refresh_token.slice(0, 4096) : undefined,
      code: typeof code === 'string' ? code.slice(0, 2048) : undefined,
      error: typeof error === 'string' ? error.slice(0, 256) : undefined,
      error_description: typeof error_description === 'string' ? error_description.slice(0, 1024) : undefined,
    });

    return res.status(200).json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'OAuth bridge error' });
  }
}
