import { applyAllowlistedCors } from '../../server/oauthBridgeStore.js';

function decodeHeaderValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean) return true;
  if (
    clean === '::1' ||
    clean === 'localhost' ||
    clean.startsWith('127.') ||
    clean.startsWith('10.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('169.254.') ||
    clean.startsWith('0.') ||
    clean.startsWith('fe80:') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd')
  ) {
    return true;
  }
  const v4 = clean.replace(/^::ffff:/, '');
  const m172 = v4.match(/^172\.(\d{1,3})\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function isValidIpFormat(ip: string): boolean {
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
    return ip.split('.').every((part) => {
      const n = Number(part);
      return Number.isInteger(n) && n >= 0 && n <= 255;
    });
  }
  return /^[0-9a-fA-F:]+$/.test(ip) && ip.includes(':');
}

export default async function handler(req: any, res: any) {
  applyAllowlistedCors(req, res, 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  const fallback = {
    success: true,
    location: 'Việt Nam (Hà Nội / TP.HCM)',
    city: 'Việt Nam',
    country: 'Việt Nam',
    latitude: 12.68,
    longitude: 108.0383,
  };

  try {
    // 1. Prefer instant zero-latency Vercel edge geo headers when available
    const vercelCity = decodeHeaderValue(req.headers?.['x-vercel-ip-city']);
    const vercelRegion = decodeHeaderValue(req.headers?.['x-vercel-ip-country-region']);
    const vercelCountryCode = decodeHeaderValue(req.headers?.['x-vercel-ip-country']);
    const vercelLat = Number(req.headers?.['x-vercel-ip-latitude']);
    const vercelLng = Number(req.headers?.['x-vercel-ip-longitude']);

    if (vercelCity || vercelCountryCode) {
      const country = vercelCountryCode === 'VN' ? 'Việt Nam' : (vercelCountryCode || 'Việt Nam');
      const locationString =
        vercelCity && vercelRegion && vercelCity !== vercelRegion
          ? `${vercelCity}, ${vercelRegion}, ${country}`
          : vercelCity
          ? `${vercelCity}, ${country}`
          : country;
      return res.status(200).json({
        success: true,
        location: locationString,
        city: vercelCity || country,
        region: vercelRegion,
        country,
        latitude: Number.isFinite(vercelLat) ? vercelLat : 12.68,
        longitude: Number.isFinite(vercelLng) ? vercelLng : 108.0383,
      });
    }

    // 2. Fallback to ipwho.is only for validated public client IP addresses
    const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    const rawIp = forwarded || String(req.headers?.['x-real-ip'] || '').trim() || String(req.socket?.remoteAddress || '').trim();
    const normalizedIp = rawIp.startsWith('::ffff:') ? rawIp.slice(7) : rawIp;

    if (normalizedIp && isValidIpFormat(normalizedIp) && !isPrivateOrReservedIp(normalizedIp)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort('timeout'), 3000);
      try {
        const response = await fetch(`https://ipwho.is/${encodeURIComponent(normalizedIp)}`, {
          signal: controller.signal,
        });
        if (response.ok) {
          const data: any = await response.json();
          if (data?.success) {
            const city = String(data.city || '').trim();
            const region = String(data.region || '').trim();
            const country = String(data.country || 'Việt Nam').trim();
            const locationString =
              city && region && city !== region
                ? `${city}, ${region}, ${country}`
                : city
                ? `${city}, ${country}`
                : country;
            return res.status(200).json({
              success: true,
              location: locationString,
              city,
              region,
              country,
              latitude: typeof data.latitude === 'number' ? data.latitude : 12.68,
              longitude: typeof data.longitude === 'number' ? data.longitude : 108.0383,
            });
          }
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    return res.status(200).json(fallback);
  } catch {
    return res.status(200).json(fallback);
  }
}
