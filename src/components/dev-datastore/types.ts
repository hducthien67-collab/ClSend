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

export type UserProviderFilter =
  | 'all'
  | 'google'
  | 'facebook'
  | 'github'
  | 'discord'
  | 'twitch'
  | 'gitlab'
  | 'figma'
  | 'bitbucket'
  | 'other';

export interface UserProviderCounts {
  all: number;
  google: number;
  facebook: number;
  github: number;
  discord: number;
  twitch: number;
  gitlab: number;
  figma: number;
  bitbucket: number;
  other: number;
}

export const USER_PROVIDER_FILTER_OPTIONS: Array<{
  key: UserProviderFilter;
  label: string;
  sidebarLabel: string;
  activeClass: string;
  tabActiveClass: string;
}> = [
  {
    key: 'all',
    label: 'Tất cả',
    sidebarLabel: 'Tất cả nguồn',
    activeClass: 'bg-slate-800 text-white border-slate-600',
    tabActiveClass: 'bg-sky-500/20 text-sky-300 border border-sky-500/40',
  },
  {
    key: 'google',
    label: 'Google',
    sidebarLabel: 'Google',
    activeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    tabActiveClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    sidebarLabel: 'Facebook',
    activeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/40',
    tabActiveClass: 'bg-blue-500/20 text-blue-300 border border-blue-500/40',
  },
  {
    key: 'github',
    label: 'GitHub',
    sidebarLabel: 'GitHub',
    activeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
    tabActiveClass: 'bg-violet-500/20 text-violet-300 border border-violet-500/40',
  },
  {
    key: 'discord',
    label: 'Discord',
    sidebarLabel: 'Discord',
    activeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
    tabActiveClass: 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40',
  },
  {
    key: 'twitch',
    label: 'Twitch',
    sidebarLabel: 'Twitch',
    activeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    tabActiveClass: 'bg-purple-500/20 text-purple-300 border border-purple-500/40',
  },
  {
    key: 'gitlab',
    label: 'GitLab',
    sidebarLabel: 'GitLab',
    activeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    tabActiveClass: 'bg-orange-500/20 text-orange-300 border border-orange-500/40',
  },
  {
    key: 'figma',
    label: 'Figma',
    sidebarLabel: 'Figma',
    activeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/40',
    tabActiveClass: 'bg-pink-500/20 text-pink-300 border border-pink-500/40',
  },
  {
    key: 'bitbucket',
    label: 'Bitbucket',
    sidebarLabel: 'Bitbucket',
    activeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    tabActiveClass: 'bg-sky-500/20 text-sky-300 border border-sky-500/40',
  },
  {
    key: 'other',
    label: 'Khác (TK/SĐT)',
    sidebarLabel: 'TK / SĐT / Khách',
    activeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    tabActiveClass: 'bg-amber-500/20 text-amber-300 border border-amber-500/40',
  },
];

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
  const diffSeconds = Math.max(0, Math.floor((now - seenTime) / 1000));

  if (diffSeconds <= 30 && status !== 'offline') {
    return {
      isOnline: true,
      badgeText: '🟢 Đang Online (Thời gian sống 30s)',
      detailText: `Tín hiệu sống (${diffSeconds}s trước)`,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    };
  } else if (diffSeconds < 60) {
    return {
      isOnline: false,
      badgeText: '🟡 Vừa ngoại tuyến',
      detailText: `Ngưng phản hồi ${diffSeconds}s trước`,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    };
  } else if (diffSeconds < 3600) {
    const mins = Math.max(1, Math.floor(diffSeconds / 60));
    return {
      isOnline: false,
      badgeText: '🟡 Vừa hoạt động',
      detailText: `Ngoại tuyến ${mins} phút trước`,
      color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    };
  } else {
    const hours = Math.floor(diffSeconds / 3600);
    const days = Math.floor(hours / 24);
    return {
      isOnline: false,
      badgeText: '⚪ Ngoại tuyến (Offline)',
      detailText: days > 0 ? `Ngoại tuyến ${days} ngày trước` : `Ngoại tuyến ${hours} giờ trước`,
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

const SOCIAL_OAUTH_PROVIDER_KEYS = [
  'google',
  'facebook',
  'github',
  'discord',
  'twitch',
  'gitlab',
  'figma',
  'bitbucket',
] as const;

export const userMatchesProviderFilter = (
  u: any,
  filter: UserProviderFilter
): boolean => {
  if (filter === 'all') return true;
  const primary = resolveUserLoginProvider(u);
  if (filter === 'google') return primary === 'google' || Boolean(u?.googleUid);
  if (filter === 'facebook') return primary === 'facebook' || Boolean(u?.facebookUid);
  if (filter === 'github') return primary === 'github' || Boolean(u?.githubUid);
  if (filter === 'discord') return primary === 'discord' || Boolean(u?.discordUid);
  if (filter === 'twitch') return primary === 'twitch' || Boolean(u?.twitchUid);
  if (filter === 'gitlab') return primary === 'gitlab' || Boolean(u?.gitlabUid);
  if (filter === 'figma') return primary === 'figma' || Boolean(u?.figmaUid);
  if (filter === 'bitbucket') return primary === 'bitbucket' || Boolean(u?.bitbucketUid);
  return !(SOCIAL_OAUTH_PROVIDER_KEYS as readonly string[]).includes(primary)
    && !u?.googleUid
    && !u?.facebookUid
    && !u?.githubUid
    && !u?.discordUid
    && !u?.twitchUid
    && !u?.gitlabUid
    && !u?.figmaUid
    && !u?.bitbucketUid;
};
