import { getNetworkFingerprintFromRequest } from '../server/networkFingerprint.js';
import { applyAllowlistedCors } from '../server/oauthBridgeStore.js';

export default async function handler(req: any, res: any) {
  applyAllowlistedCors(req, res, 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  try {
    const fp = getNetworkFingerprintFromRequest(req);
    return res.status(200).json({
      success: true,
      ipHash: fp.ipHash,
      subnetHash: fp.subnetHash,
      isPrivateLan: fp.isPrivateLan,
    });
  } catch {
    return res.status(200).json({
      success: true,
      ipHash: '',
      subnetHash: '',
      isPrivateLan: false,
    });
  }
}
