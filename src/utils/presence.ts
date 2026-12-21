export const PRESENCE_TTL_MS = 30_000;
export const PRESENCE_HEARTBEAT_MS = 12_000;

export function getPresenceTimestampMs(data: {
  lastSeenServer?: { toMillis?: () => number; seconds?: number } | null;
  lastSeenMs?: number | null;
  lastSeen?: string | number | Date | null;
} | null | undefined): number {
  if (!data) return 0;
  const fromServer =
    data.lastSeenServer?.toMillis?.() ||
    (data.lastSeenServer?.seconds ? data.lastSeenServer.seconds * 1000 : 0);
  if (fromServer && !Number.isNaN(fromServer)) return fromServer;
  if (typeof data.lastSeenMs === 'number' && !Number.isNaN(data.lastSeenMs) && data.lastSeenMs > 0) {
    return data.lastSeenMs;
  }
  if (data.lastSeen) {
    const parsed = new Date(data.lastSeen).getTime();
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export function isPresenceOnline(
  data: {
    status?: string | null;
    lastSeenServer?: { toMillis?: () => number; seconds?: number } | null;
    lastSeenMs?: number | null;
    lastSeen?: string | number | Date | null;
  } | null | undefined,
  nowMs: number = Date.now(),
  ttlMs: number = PRESENCE_TTL_MS
): boolean {
  if (!data || data.status === 'offline') return false;
  const peerTime = getPresenceTimestampMs(data);
  return peerTime > 0 && Math.abs(nowMs - peerTime) <= ttlMs;
}

export function isPeerCurrentlyOnline(
  isOnlineFlag: boolean | undefined,
  lastSeenMs: number | undefined,
  nowMs: number = Date.now(),
  ttlMs: number = PRESENCE_TTL_MS
): boolean {
  if (!isOnlineFlag) return false;
  if (typeof lastSeenMs === 'number' && lastSeenMs > 0) {
    return Math.abs(nowMs - lastSeenMs) <= ttlMs;
  }
  return false;
}

export function parseLastSeenMs(lastSeenMs?: number, lastSeen?: string): number {
  if (typeof lastSeenMs === 'number' && !Number.isNaN(lastSeenMs) && lastSeenMs > 0) {
    return lastSeenMs;
  }
  if (lastSeen) {
    const parsed = new Date(lastSeen).getTime();
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export function formatOfflineDuration(
  lastSeenMsOrValue: number | string | undefined,
  lang: string = 'vi',
  nowMs: number = Date.now()
): string {
  const seenMs =
    typeof lastSeenMsOrValue === 'number'
      ? lastSeenMsOrValue
      : lastSeenMsOrValue
      ? new Date(lastSeenMsOrValue).getTime()
      : 0;

  if (!seenMs || Number.isNaN(seenMs) || seenMs <= 0) {
    if (lang === 'en') return 'Offline';
    if (lang === 'zh') return '离线';
    return 'Ngoại tuyến';
  }

  const diffSec = Math.max(0, Math.floor((nowMs - seenMs) / 1000));
  if (diffSec < 60) {
    if (lang === 'en') return 'Offline just now';
    if (lang === 'zh') return '刚刚离线';
    return 'Vừa ngoại tuyến';
  }

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    if (lang === 'en') return `Offline ${diffMin}m ago`;
    if (lang === 'zh') return `${diffMin} 分钟前离线`;
    return `Ngoại tuyến ${diffMin} phút trước`;
  }

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    if (lang === 'en') return `Offline ${diffHours}h ago`;
    if (lang === 'zh') return `${diffHours} 小时前离线`;
    return `Ngoại tuyến ${diffHours} giờ trước`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (lang === 'en') return `Offline ${diffDays}d ago`;
  if (lang === 'zh') return `${diffDays} 天前离线`;
  return `Ngoại tuyến ${diffDays} ngày trước`;
}
