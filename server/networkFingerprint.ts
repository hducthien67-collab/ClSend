import crypto from 'crypto';
import type http from 'http';

// Per-process (or SIGNING_SECRET-backed) salt so raw client IP addresses are never exposed or stored.
const RUNTIME_SALT = process.env.SIGNING_SECRET || crypto.randomBytes(16).toString('hex');

export interface NetworkFingerprint {
  ipHash: string;
  subnetHash: string;
  isPrivateLan: boolean;
}

export function extractNormalizedClientIp(req: {
  headers?: http.IncomingHttpHeaders;
  socket?: { remoteAddress?: string };
}): string {
  const headers = req.headers || {};
  const candidates: Array<string | string[] | undefined> = [
    headers['cf-connecting-ip'],
    headers['x-real-ip'],
    headers['x-forwarded-for'],
    req.socket?.remoteAddress,
  ];

  let raw = '';
  for (const c of candidates) {
    if (!c) continue;
    const str = Array.isArray(c) ? c[0] : c;
    if (str && str.trim()) {
      raw = str.split(',')[0].trim();
      break;
    }
  }

  if (!raw) return '';

  // Normalize IPv4-mapped IPv6 (e.g. ::ffff:192.168.1.5)
  if (raw.startsWith('::ffff:')) {
    raw = raw.slice(7);
  }
  if (raw === '::1') {
    raw = '127.0.0.1';
  }
  // Strip port from IPv4:port if present
  const ipv4PortMatch = raw.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4PortMatch) {
    raw = ipv4PortMatch[1];
  }
  return raw;
}

function getSubnetPrefix(ip: string): string {
  if (!ip) return '';
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
    return ip;
  }
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean);
    return `${parts.slice(0, 4).join(':')}::/64`;
  }
  return ip;
}

function isPrivateIpAddress(ip: string): boolean {
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  const m = ip.match(/^172\.(\d{1,3})\./);
  if (m) {
    const second = Number(m[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
  return false;
}

export function getNetworkFingerprintFromRequest(req: {
  headers?: http.IncomingHttpHeaders;
  socket?: { remoteAddress?: string };
}): NetworkFingerprint {
  const ip = extractNormalizedClientIp(req);
  if (!ip) {
    return { ipHash: '', subnetHash: '', isPrivateLan: false };
  }
  const subnet = getSubnetPrefix(ip);
  const ipHash = crypto.createHash('sha256').update(`${RUNTIME_SALT}:ip:${ip}`).digest('hex').slice(0, 12);
  const subnetHash = crypto.createHash('sha256').update(`${RUNTIME_SALT}:sub:${subnet}`).digest('hex').slice(0, 12);
  return {
    ipHash,
    subnetHash,
    isPrivateLan: isPrivateIpAddress(ip),
  };
}
