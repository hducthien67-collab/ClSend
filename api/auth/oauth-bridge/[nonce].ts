import {
  applyAllowlistedCors,
  consumeOAuthBridgeEntry,
  isValidOAuthBridgeNonce,
} from '../../../server/oauthBridgeStore.js';

function extractNonce(req: any): string {
  const queryNonce = req.query?.nonce;
  if (typeof queryNonce === 'string' && queryNonce.trim()) {
    return queryNonce.trim();
  }
  if (Array.isArray(queryNonce) && typeof queryNonce[0] === 'string') {
    return queryNonce[0].trim();
  }
  const rawUrl = String(req.url || '').split('?')[0];
  const parts = rawUrl.split('/').filter(Boolean);
  const last = parts.length > 0 ? parts[parts.length - 1] : '';
  try {
    return decodeURIComponent(last).trim();
  } catch {
    return last.trim();
  }
}

export default async function handler(req: any, res: any) {
  applyAllowlistedCors(req, res, 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ ready: false, error: 'Method Not Allowed' });
  }

  const nonce = extractNonce(req);
  if (!isValidOAuthBridgeNonce(nonce)) {
    return res.status(400).json({ ready: false, error: 'Invalid OAuth bridge nonce' });
  }

  const payload = consumeOAuthBridgeEntry(nonce);
  if (!payload) {
    return res.status(200).json({ ready: false });
  }

  return res.status(200).json({ ready: true, ...payload });
}
