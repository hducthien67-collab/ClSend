import { DeviceType } from '../types';
import { UserSanction } from '../types';
import { DEFAULT_ANNOUNCEMENT_ROOM_AVATAR } from '../../utils/announcements';

export type ManagementTask = 'rooms_users' | 'violators_banned' | 'broadcast' | 'reports';

export interface ViolatorRecord {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  avatarColor: string;
  violationType: 'profanity' | 'spam' | 'severe' | 'file';
  violationReason: string;
  violationCount: number;
  detectedAt: string;
  evidenceText?: string;
  status: 'active_warning' | 'reviewed';
}

export interface BroadcastRecord {
  id: string;
  title: string;
  message: string;
  type: 'emergency' | 'maintenance' | 'news';
  senderName: string;
  createdAt: string;
  active: boolean;
}

export interface ViolationIncident {
  id: string;
  roomId: string;
  roomName: string;
  roomCode?: string;
  senderId?: string;
  senderName?: string;
  senderDevice?: string;
  createdAt?: string;
  timestamp?: number;
  content: string;
  reason: string;
  source: 'openai_moderation' | 'word_filter' | 'user_report' | 'sanction';
  severity: 'light' | 'medium' | 'heavy' | 'critical';
}

export interface RoomInspectorUser {
  uid: string;
  displayName: string;
  email: string;
  deviceName: string;
  avatarColor?: string;
  customAvatarUrl?: string;
  avatarUrl?: string;
  photoURL?: string;
  role: 'owner' | 'dev' | 'member';
  messageCount: number;
  lastActive?: string;
  onlineStatus?: { isOnline: boolean; badgeText: string; color: string };
}

export interface RoomInspectorImage {
  id: string;
  url: string;
  name: string;
  senderName: string;
  createdAt: string;
  size?: number;
  isDeleted?: boolean;
  isWarned?: boolean;
}

export interface UserInspectorDevice {
  id: string;
  name: string;
  type: DeviceType;
  status: 'online' | 'offline';
  lastSeen?: string;
  isCurrent?: boolean;
  ip?: string;
}

export interface BatchAuditSummary {
  totalScanned: number;
  flaggedCount: number;
  source: string;
  timestamp: string;
}

export interface SeverityCounts {
  all: number;
  light: number;
  medium: number;
  heavy: number;
  critical: number;
}

export interface UserProviderCounts {
  all: number;
  google: number;
  github: number;
  facebook: number;
  other: number;
}

export interface UserAccountMetaSummary {
  username?: string;
  dob?: string;
  gender?: string;
  linkedEmail?: string;
  phone?: string;
  linkedPhone?: string;
  linkedUids?: string[];
  isEmailVerified?: boolean;
  emailVerifiedAt?: string;
  createdAt?: string;
}

export const DEFAULT_GLOBAL_LOUNGE_AVATAR = DEFAULT_ANNOUNCEMENT_ROOM_AVATAR;

export const formatMessageTime = (createdAt?: string, timestamp?: number): string => {
  try {
    const d = timestamp ? new Date(timestamp) : createdAt ? new Date(createdAt) : new Date();
    if (isNaN(d.getTime())) return '';
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${hours}:${minutes}:${seconds} • ${day}/${month}/${year}`;
  } catch {
    return '';
  }
};

export const checkSanctionActiveState = (s?: UserSanction | null) => {
  if (!s) return { activeBan: false, activeChatLock: false };
  const now = Date.now();
  const activeBan = !!(s.isBanned && (!s.banExpiresAt || new Date(s.banExpiresAt).getTime() > now));
  const activeChatLock = !!(s.isChatLocked && (!s.chatLockExpiresAt || new Date(s.chatLockExpiresAt).getTime() > now));
  return { activeBan, activeChatLock };
};

export const evaluateOnlineStatus = (lastSeen?: string, status?: string) => {
  if (!lastSeen) {
    return {
      isOnline: false,
      badgeText: '⚪ Ngoại tuyến (Offline)',
      detailText: 'Chưa có tín hiệu hoạt động gần đây',
      color: 'text-slate-400 bg-slate-800/80 border-slate-700',
    };
  }

  const seenTime = new Date(lastSeen).getTime();
  const now = Date.now();
  const diffSeconds = Math.floor((now - seenTime) / 1000);

  if (diffSeconds <= 180 && status !== 'offline') {
    return {
      isOnline: true,
      badgeText: '🟢 Đang Online (Thời gian sống 3p)',
      detailText: diffSeconds < 60 ? `Tín hiệu sống (${diffSeconds}s trước)` : `Tín hiệu sống (${Math.floor(diffSeconds / 60)}p trước)`,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    };
  } else if (diffSeconds < 600) {
    const mins = Math.max(1, Math.floor(diffSeconds / 60));
    return {
      isOnline: false,
      badgeText: '🟡 Vừa hoạt động',
      detailText: `Cách đây ${mins} phút trước`,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    };
  } else {
    const hours = Math.floor(diffSeconds / 3600);
    return {
      isOnline: false,
      badgeText: '⚪ Ngoại tuyến (Offline)',
      detailText: hours > 0 ? `Đã thoát ${hours} giờ trước` : 'Không hoạt động',
      color: 'text-slate-400 bg-slate-800/60 border-slate-700/60',
    };
  }
};

export const resolveUserLoginProvider = (u: any): string => {
  const raw = u?.authProvider;
  if (
    raw === 'google' ||
    raw === 'github' ||
    raw === 'facebook' ||
    raw === 'discord' ||
    raw === 'spotify' ||
    raw === 'twitch' ||
    raw === 'gitlab' ||
    raw === 'figma' ||
    raw === 'bitbucket' ||
    raw === 'email' ||
    raw === 'phone' ||
    raw === 'account' ||
    raw === 'guest'
  ) {
    return raw;
  }
  if (u?.facebookUid) return 'facebook';
  if (u?.githubUid) return 'github';
  if (u?.googleUid) return 'google';
  if (u?.discordUid) return 'discord';
  if (u?.spotifyUid) return 'spotify';
  if (u?.twitchUid) return 'twitch';
  if (u?.gitlabUid) return 'gitlab';
  if (u?.figmaUid) return 'figma';
  if (u?.bitbucketUid) return 'bitbucket';
  const email = String(u?.email || '').toLowerCase();
  const uid = String(u?.uid || u?.id || '');
  if (u?.isGuest || uid.startsWith('guest_') || email.includes('@guest.cloudsend')) return 'guest';
  if (email.endsWith('@phone.cloudsend.local') || (!email && (u?.phone || u?.linkedPhone || u?.phoneNumber))) return 'phone';
  if (uid.startsWith('u_') || u?.username || email.endsWith('@cloudsend.local')) return 'account';
  if (email && !email.endsWith('.local')) return 'google';
  return 'account';
};

export const userMatchesProviderFilter = (
  u: any,
  filter: 'all' | 'google' | 'github' | 'facebook' | 'other'
): boolean => {
  if (filter === 'all') return true;
  const primary = resolveUserLoginProvider(u);
  if (filter === 'google') return primary === 'google' || Boolean(u?.googleUid);
  if (filter === 'github') return primary === 'github' || Boolean(u?.githubUid);
  if (filter === 'facebook') return primary === 'facebook' || Boolean(u?.facebookUid);
  return primary !== 'google' && primary !== 'github' && primary !== 'facebook';
};
