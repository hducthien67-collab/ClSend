import React from 'react';
import { pickLang } from '../context/LanguageContext';
import { AchievementStats } from '../types';

export type BadgeDifficulty = 'exclusive' | 'common' | 'rare' | 'epic' | 'legendary';

export type BadgeStatKey =
  | 'devRole'
  | 'webAdminRole'
  | 'verifiedAccount'
  | 'messagesSent'
  | 'gifsSent'
  | 'cloudUploads'
  | 'p2pTransfers'
  | 'nightActions'
  | 'roomsJoinedOrCreated'
  | 'filesTransferred'
  | 'unlockedCount';

export interface BadgeTierMeta {
  id: BadgeDifficulty;
  order: number;
  labelVi: string;
  labelEn: string;
  labelZh: string;
  textColor: string;
  borderColor: string;
  surfaceTint: string;
  accentHex: string;
}

export const BADGE_DIFFICULTY_META: Record<BadgeDifficulty, BadgeTierMeta> = {
  exclusive: {
    id: 'exclusive',
    order: 1,
    labelVi: 'Độc Quyền',
    labelEn: 'Exclusive',
    labelZh: '专属',
    textColor: 'text-amber-300',
    borderColor: 'border-amber-400/45',
    surfaceTint: 'bg-amber-500/10',
    accentHex: '#fbbf24',
  },
  common: {
    id: 'common',
    order: 2,
    labelVi: 'Cơ Bản · Dễ',
    labelEn: 'Common · Easy',
    labelZh: '基础 · 简单',
    textColor: 'text-emerald-300',
    borderColor: 'border-emerald-400/40',
    surfaceTint: 'bg-emerald-500/10',
    accentHex: '#34d399',
  },
  rare: {
    id: 'rare',
    order: 3,
    labelVi: 'Hiếm · Trung Bình',
    labelEn: 'Rare · Medium',
    labelZh: '稀有 · 中等',
    textColor: 'text-sky-300',
    borderColor: 'border-sky-400/40',
    surfaceTint: 'bg-sky-500/10',
    accentHex: '#38bdf8',
  },
  epic: {
    id: 'epic',
    order: 4,
    labelVi: 'Sử Thi · Khó',
    labelEn: 'Epic · Hard',
    labelZh: '史诗 · 困难',
    textColor: 'text-violet-300',
    borderColor: 'border-violet-400/45',
    surfaceTint: 'bg-violet-500/10',
    accentHex: '#a78bfa',
  },
  legendary: {
    id: 'legendary',
    order: 5,
    labelVi: 'Huyền Thoại · Cực Khó',
    labelEn: 'Legendary · Extreme',
    labelZh: '传说 · 极难',
    textColor: 'text-yellow-200',
    borderColor: 'border-yellow-400/55',
    surfaceTint: 'bg-yellow-500/15',
    accentHex: '#fde047',
  },
};

export interface ProfileBadgeDef {
  id: string;
  order: number;
  difficulty: BadgeDifficulty;
  isDevOnly?: boolean;
  isWebAdminOnly?: boolean;
  statKey: BadgeStatKey;
  targetCount: number;
  nameVi: string;
  nameEn: string;
  nameZh: string;
  descVi: string;
  descEn: string;
  descZh: string;
  missionVi: string;
  missionEn: string;
  missionZh: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  accentHex: string;
  renderIcon: (className?: string) => React.ReactNode;
}

export const PROFILE_BADGES: ProfileBadgeDef[] = [
  {
    id: 'dev_architect',
    order: 1,
    difficulty: 'exclusive',
    isDevOnly: true,
    statKey: 'devRole',
    targetCount: 1,
    nameVi: 'DEV Chính Chủ',
    nameEn: 'Official DEV',
    nameZh: '官方开发者',
    descVi: 'Huy hiệu độc quyền tối cao dành cho Nhà Phát Triển sáng lập CLSend.',
    descEn: 'Supreme exclusive crest reserved strictly for the CLSend Developer.',
    descZh: '专为 CLSend 创始人兼开发者保留的最高独家徽章。',
    missionVi: 'Đăng nhập bằng tài khoản DEV chính chủ.',
    missionEn: 'Sign in with the verified Owner/DEV account.',
    missionZh: '使用官方开发者账号登录。',
    pillBg: 'bg-amber-500/15',
    pillBorder: 'border-amber-400/50',
    pillText: 'text-amber-300',
    accentHex: '#fbbf24',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M3.5 17.5L2.5 7.5L7.8 11.5L12 4.5L16.2 11.5L21.5 7.5L20.5 17.5H3.5Z"
          fill="#fbbf24"
          stroke="#fef3c7"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <rect x="4" y="19" width="16" height="2.2" rx="1.1" fill="#34d399" />
        <circle cx="12" cy="12.5" r="1.5" fill="#0f172a" />
      </svg>
    ),
  },
  {
    id: 'web_admin',
    order: 2,
    difficulty: 'exclusive',
    isWebAdminOnly: true,
    statKey: 'webAdminRole',
    targetCount: 1,
    nameVi: 'Admin Web',
    nameEn: 'Web Admin',
    nameZh: '网站管理员',
    descVi: 'Huy hiệu Quản Trị Viên Web do Owner bổ nhiệm, hỗ trợ giữ trật tự phòng chat công cộng (quyền hạn dưới DEV).',
    descEn: 'Web Administrator crest granted by Owner to moderate public chat spaces (scoped below DEV).',
    descZh: '由站长授予的网站管理员徽章，协助维护公共聊天秩序（权限低于 DEV）。',
    missionVi: 'Được Owner / DEV cấp quyền Admin Web trên hồ sơ.',
    missionEn: 'Be promoted to Web Admin directly by the Owner / DEV.',
    missionZh: '由站长 / 开发者在资料中授予网站管理员权限。',
    pillBg: 'bg-emerald-500/15',
    pillBorder: 'border-emerald-400/55',
    pillText: 'text-emerald-200',
    accentHex: '#34d399',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.8L19.6 6V11.8C19.6 16.5 16.3 20.3 12 21.7C7.7 20.3 4.4 16.5 4.4 11.8V6L12 2.8Z"
          fill="#059669"
          stroke="#a7f3d0"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M12 7L13.5 10.1L16.9 10.6L14.4 13L15 16.4L12 14.8L9 16.4L9.6 13L7.1 10.6L10.5 10.1L12 7Z"
          fill="#fde047"
          stroke="#fef9c3"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'zero_trust',
    order: 3,
    difficulty: 'common',
    statKey: 'verifiedAccount',
    targetCount: 1,
    nameVi: 'Khiên Bảo Mật',
    nameEn: 'Zero-Trust Shield',
    nameZh: '安全护盾',
    descVi: 'Bảo vệ tài khoản đa lớp, kết nối an toàn và chia sẻ tin cậy.',
    descEn: 'Account verified and protected for trusted cross-device sharing.',
    descZh: '已完成账号安全验证，开启可信跨设备传输。',
    missionVi: 'Liên kết & xác thực Email hoặc Số điện thoại trong Cài đặt.',
    missionEn: 'Link or verify an Email or Phone number in Settings.',
    missionZh: '在设置中绑定或验证邮箱或手机号。',
    pillBg: 'bg-teal-500/15',
    pillBorder: 'border-teal-400/45',
    pillText: 'text-teal-300',
    accentHex: '#2dd4bf',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 3L19.5 6.2V11.8C19.5 16.4 16.3 20.1 12 21.5C7.7 20.1 4.5 16.4 4.5 11.8V6.2L12 3Z"
          fill="#0d9488"
          stroke="#99f6e4"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M9.2 12.2L11.2 14.2L15.2 10" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'community_star',
    order: 4,
    difficulty: 'common',
    statKey: 'messagesSent',
    targetCount: 10,
    nameVi: 'Ngôi Sao Cộng Đồng',
    nameEn: 'Community Star',
    nameZh: '社区之星',
    descVi: 'Thành viên thân thiện, tích cực giao lưu kết nối trong phòng chat.',
    descEn: 'Active communicator lighting up conversations in chat rooms.',
    descZh: '积极活跃在聊天室交流互动的社区之星。',
    missionVi: 'Gửi đủ 10 tin nhắn trong các phòng chat.',
    missionEn: 'Send 10 chat messages in any room.',
    missionZh: '在任意聊天室发送 10 条消息。',
    pillBg: 'bg-yellow-500/15',
    pillBorder: 'border-yellow-400/45',
    pillText: 'text-yellow-300',
    accentHex: '#facc15',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 3.2L14.6 8.5L20.4 9.3L16.2 13.4L17.2 19.2L12 16.4L6.8 19.2L7.8 13.4L3.6 9.3L9.4 8.5L12 3.2Z"
          fill="#eab308"
          stroke="#fef08a"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'gif_artist',
    order: 5,
    difficulty: 'rare',
    statKey: 'gifsSent',
    targetCount: 5,
    nameVi: 'Nghệ Sĩ GIF',
    nameEn: 'Media Creator',
    nameZh: '动图达人',
    descVi: 'Khuấy động không khí phòng chat bằng những khoảnh khắc GIF sống động.',
    descEn: 'Brings chat rooms to life with expressive animated GIF drops.',
    descZh: '用生动有趣的 GIF 动图点亮聊天室气氛。',
    missionVi: 'Gửi đủ 5 ảnh GIF trong phòng chat bằng nút GIF.',
    missionEn: 'Send 5 animated GIFs in chat rooms.',
    missionZh: '在聊天室发送 5 次 GIF 动图。',
    pillBg: 'bg-pink-500/15',
    pillBorder: 'border-pink-400/45',
    pillText: 'text-pink-300',
    accentHex: '#f472b6',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="3.5" fill="#db2777" stroke="#fbcfe8" strokeWidth="1.4" />
        <path d="M10 9.2L15.6 12L10 14.8V9.2Z" fill="#ffffff" />
        <circle cx="6.5" cy="8.5" r="1" fill="#fbcfe8" />
      </svg>
    ),
  },
  {
    id: 'cloud_guardian',
    order: 6,
    difficulty: 'rare',
    statKey: 'cloudUploads',
    targetCount: 5,
    nameVi: 'Hộ Vệ Đám Mây',
    nameEn: 'Cloud Guardian',
    nameZh: '云盘守护者',
    descVi: 'Lưu trữ và đồng bộ dữ liệu bền vững trên Kho Cloud cá nhân.',
    descEn: 'Keeper of persistent media and files in Cloud Drive.',
    descZh: '将重要文件与媒体持久保存在云盘中的守护者。',
    missionVi: 'Tải lên thành công 5 tệp vào tab Kho Cloud.',
    missionEn: 'Upload 5 files to your Cloud Drive.',
    missionZh: '成功上传 5 个文件到云盘。',
    pillBg: 'bg-sky-500/15',
    pillBorder: 'border-sky-400/45',
    pillText: 'text-sky-300',
    accentHex: '#38bdf8',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M6.8 18.5H17.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.4 9.1 4.2 4.2 0 0 0 6.8 18.5Z"
          fill="#0284c7"
          stroke="#7dd3fc"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M12 11.2L14.5 12.4V14.4C14.5 15.8 13.4 16.9 12 17.3C10.6 16.9 9.5 15.8 9.5 14.4V12.4L12 11.2Z" fill="#e0f2fe" />
      </svg>
    ),
  },
  {
    id: 'p2p_pioneer',
    order: 7,
    difficulty: 'rare',
    statKey: 'p2pTransfers',
    targetCount: 3,
    nameVi: 'Tiên Phong P2P',
    nameEn: 'P2P Pioneer',
    nameZh: 'P2P 先锋',
    descVi: 'Truyền tải dữ liệu trực tiếp giữa các thiết bị với độ trễ cực thấp.',
    descEn: 'High-speed direct device-to-device sender across the relay.',
    descZh: '跨设备点对点高速直传先锋。',
    missionVi: 'Hoàn tất 3 lần gửi tệp/tin nhắn trực tiếp ở tab Gửi.',
    missionEn: 'Complete 3 direct peer transfers in the Send tab.',
    missionZh: '在发送页完成 3 次点对点传输。',
    pillBg: 'bg-emerald-500/15',
    pillBorder: 'border-emerald-400/45',
    pillText: 'text-emerald-300',
    accentHex: '#10b981',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <circle cx="12" cy="12" r="2.6" fill="#34d399" />
        <path d="M7.5 16.5a6.4 6.4 0 0 1 0-9" stroke="#34d399" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M16.5 7.5a6.4 6.4 0 0 1 0 9" stroke="#34d399" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M4.5 19.5a10.6 10.6 0 0 1 0-15" stroke="#6ee7b7" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
        <path d="M19.5 4.5a10.6 10.6 0 0 1 0 15" stroke="#6ee7b7" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
      </svg>
    ),
  },
  {
    id: 'night_owl',
    order: 8,
    difficulty: 'epic',
    statKey: 'nightActions',
    targetCount: 8,
    nameVi: 'Cú Đêm Online',
    nameEn: 'Night Owl',
    nameZh: '夜猫子在线',
    descVi: 'Chiến binh thức khuya giữ nhịp hoạt động cho cộng đồng CLSend.',
    descEn: 'Dedicated late-night regular keeping the network buzzing after dark.',
    descZh: '深夜依然坚守在网络中活跃交流的夜猫子。',
    missionVi: 'Gửi 8 tin nhắn hoặc tệp vào khung giờ đêm (22:00 – 05:00).',
    missionEn: 'Send 8 messages or files during late hours (22:00 – 05:00).',
    missionZh: '在深夜时段（22:00 – 05:00）发送 8 条消息或文件。',
    pillBg: 'bg-indigo-500/15',
    pillBorder: 'border-indigo-400/45',
    pillText: 'text-indigo-300',
    accentHex: '#818cf8',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M19.5 14.5A8 8 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
          fill="#818cf8"
          stroke="#c7d2fe"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M17.5 5.2L18.1 6.7L19.6 7.3L18.1 7.9L17.5 9.4L16.9 7.9L15.4 7.3L16.9 6.7L17.5 5.2Z" fill="#fde68a" />
      </svg>
    ),
  },
  {
    id: 'net_architect',
    order: 9,
    difficulty: 'epic',
    statKey: 'roomsJoinedOrCreated',
    targetCount: 3,
    nameVi: 'Kiến Trúc Mạng',
    nameEn: 'Net Architect',
    nameZh: '网络架构师',
    descVi: 'Thiết lập và kết nối đa phòng chat riêng tư bảo mật qua mã ID.',
    descEn: 'Master builder of private rooms and multi-channel relays.',
    descZh: '精通创建与连接多私密房间的网络架构师。',
    missionVi: 'Tạo hoặc tham gia đủ 3 phòng chat bằng mã ID.',
    missionEn: 'Create or join 3 private chat rooms via room code.',
    missionZh: '通过房间码创建或加入 3 个私密聊天室。',
    pillBg: 'bg-cyan-500/15',
    pillBorder: 'border-cyan-400/45',
    pillText: 'text-cyan-300',
    accentHex: '#22d3ee',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <polygon
          points="12,3 19.8,7.5 19.8,16.5 12,21 4.2,16.5 4.2,7.5"
          fill="#0891b2"
          stroke="#a5f3fc"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M9 10L11.2 12L9 14" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="12.5" y1="14.2" x2="15.5" y2="14.2" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'hyper_speed',
    order: 10,
    difficulty: 'epic',
    statKey: 'filesTransferred',
    targetCount: 20,
    nameVi: 'Tia Chớp Tốc Độ',
    nameEn: 'Hyper Transfer',
    nameZh: '极速闪电',
    descVi: 'Chuyên gia trung chuyển tệp số lượng lớn trên mọi luồng truyền tải.',
    descEn: 'Power sender who moved massive waves of files across CLSend.',
    descZh: '在各通道高频传输海量文件的极速达人。',
    missionVi: 'Truyền hoặc tải lên tổng cộng 20 tệp tin (P2P + Cloud + Chat).',
    missionEn: 'Send or upload 20 total files across P2P, Cloud & Chat.',
    missionZh: '累计在 P2P、云盘和聊天中传输或上传 20 个文件。',
    pillBg: 'bg-orange-500/15',
    pillBorder: 'border-orange-400/45',
    pillText: 'text-orange-300',
    accentHex: '#fb923c',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M13.2 2.5L4.8 13.3H11.5L10.3 21.5L19.2 10.4H12.4L13.2 2.5Z"
          fill="#fb923c"
          stroke="#fed7aa"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'clsend_legend',
    order: 11,
    difficulty: 'legendary',
    statKey: 'unlockedCount',
    targetCount: 6,
    nameVi: 'Huyền Thoại CLSend',
    nameEn: 'CLSend Legend',
    nameZh: 'CLSend 传奇',
    descVi: 'Biểu tượng kim cương tối thượng vinh danh những nhà chinh phục toàn diện.',
    descEn: 'Prestigious diamond crest honoring masters who conquered CLSend.',
    descZh: '致敬全面征服 CLSend 各项挑战的传奇钻石徽章。',
    missionVi: 'Mở khóa thành công ít nhất 6 huy hiệu thành tựu khác.',
    missionEn: 'Unlock at least 6 other achievement badges.',
    missionZh: '成功解锁至少 6 枚其他成就徽章。',
    pillBg: 'bg-violet-500/15',
    pillBorder: 'border-violet-400/50',
    pillText: 'text-violet-200',
    accentHex: '#a78bfa',
    renderIcon: (className = 'w-3.5 h-3.5') => (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M7.5 4.5H16.5L21 9.8L12 20.5L3 9.8L7.5 4.5Z"
          fill="#7c3aed"
          stroke="#ddd6fe"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M3.5 9.8H20.5" stroke="#ddd6fe" strokeWidth="1.3" />
        <path d="M12 4.5L9.5 9.8L12 20.5L14.5 9.8L12 4.5Z" fill="#a78bfa" opacity="0.65" />
      </svg>
    ),
  },
];

export function getBadgeById(badgeId?: string | null): ProfileBadgeDef | null {
  if (!badgeId) return null;
  return PROFILE_BADGES.find((b) => b.id === badgeId) || null;
}

export function getBadgeLabel(badge: ProfileBadgeDef, lang: string): string {
  return pickLang(lang, badge.nameVi, badge.nameEn, badge.nameZh);
}

export function getBadgeDescription(badge: ProfileBadgeDef, lang: string): string {
  return pickLang(lang, badge.descVi, badge.descEn, badge.descZh);
}

export function getBadgeMission(badge: ProfileBadgeDef, lang: string): string {
  return pickLang(lang, badge.missionVi, badge.missionEn, badge.missionZh);
}

export function getBadgeTierLabel(difficulty: BadgeDifficulty, lang: string): string {
  const meta = BADGE_DIFFICULTY_META[difficulty];
  return pickLang(lang, meta.labelVi, meta.labelEn, meta.labelZh);
}

export interface BadgeEvaluationContext {
  isDev?: boolean;
  isWebAdmin?: boolean;
  isVerified?: boolean;
  unlockedBadgeIds?: string[];
  stats?: AchievementStats | null;
}

export function getBadgeProgress(
  badge: ProfileBadgeDef,
  ctx: BadgeEvaluationContext
): { current: number; target: number; unlocked: boolean; percent: number } {
  const explicitUnlocked = Array.isArray(ctx.unlockedBadgeIds) && ctx.unlockedBadgeIds.includes(badge.id);
  const stats = ctx.stats || {};

  if (badge.isDevOnly) {
    const unlocked = Boolean(ctx.isDev);
    return { current: unlocked ? 1 : 0, target: 1, unlocked, percent: unlocked ? 100 : 0 };
  }

  if (badge.isWebAdminOnly) {
    const unlocked = Boolean(ctx.isWebAdmin || ctx.isDev || explicitUnlocked);
    return { current: unlocked ? 1 : 0, target: 1, unlocked, percent: unlocked ? 100 : 0 };
  }

  let current = 0;
  switch (badge.statKey) {
    case 'verifiedAccount':
      current = ctx.isVerified || explicitUnlocked ? 1 : 0;
      break;
    case 'messagesSent':
      current = Number(stats.messagesSent || 0);
      break;
    case 'gifsSent':
      current = Number(stats.gifsSent || 0);
      break;
    case 'cloudUploads':
      current = Number(stats.cloudUploads || 0);
      break;
    case 'p2pTransfers':
      current = Number(stats.p2pTransfers || 0);
      break;
    case 'nightActions':
      current = Number(stats.nightActions || 0);
      break;
    case 'roomsJoinedOrCreated':
      current = Number(stats.roomsJoinedOrCreated || 0);
      break;
    case 'filesTransferred':
      current = Number(stats.filesTransferred || 0);
      break;
    case 'unlockedCount': {
      const otherBadgesCount = (ctx.unlockedBadgeIds || []).filter((id) => id !== 'clsend_legend').length;
      current = otherBadgesCount;
      break;
    }
    default:
      current = 0;
  }

  const unlocked = explicitUnlocked || current >= badge.targetCount;
  const clampedCurrent = unlocked ? Math.max(current, badge.targetCount) : Math.min(current, badge.targetCount);
  const percent = badge.targetCount > 0 ? Math.min(100, Math.round((clampedCurrent / badge.targetCount) * 100)) : 0;
  return { current: clampedCurrent, target: badge.targetCount, unlocked, percent };
}

export function canEquipBadge(
  badgeId: string | null | undefined,
  isDevOrCtx: boolean | BadgeEvaluationContext
): boolean {
  if (!badgeId) return true;
  const badge = getBadgeById(badgeId);
  if (!badge) return false;

  const ctx: BadgeEvaluationContext =
    typeof isDevOrCtx === 'boolean' ? { isDev: isDevOrCtx } : isDevOrCtx;

  if (badge.isDevOnly) return Boolean(ctx.isDev);
  if (badge.isWebAdminOnly) {
    return Boolean(ctx.isDev || ctx.isWebAdmin || ctx.unlockedBadgeIds?.includes('web_admin'));
  }

  // If unlockedBadgeIds or stats is explicitly provided, enforce mission completion!
  if (ctx.unlockedBadgeIds !== undefined || ctx.stats !== undefined || ctx.isVerified !== undefined) {
    return getBadgeProgress(badge, ctx).unlocked;
  }

  return true;
}

export function resolveEffectiveBadge(params: {
  equippedBadgeId?: string | null;
  isDev?: boolean;
  isWebAdmin?: boolean;
}): ProfileBadgeDef | null {
  const { equippedBadgeId, isDev, isWebAdmin } = params;
  if (!equippedBadgeId) return null;
  const badge = getBadgeById(equippedBadgeId);
  if (!badge) return null;
  if (badge.isDevOnly && !isDev) return null;
  if (badge.isWebAdminOnly && !isWebAdmin && !isDev) return null;
  return badge;
}

interface UserBadgeTagProps {
  badgeId?: string | null;
  isDev?: boolean;
  isWebAdmin?: boolean;
  lang: string;
  compact?: boolean;
  className?: string;
}

export const UserBadgeTag: React.FC<UserBadgeTagProps> = React.memo(({
  badgeId,
  isDev = false,
  isWebAdmin = false,
  lang,
  compact = false,
  className = '',
}) => {
  const badge = resolveEffectiveBadge({ equippedBadgeId: badgeId, isDev, isWebAdmin });
  if (!badge) return null;

  const label = getBadgeLabel(badge, lang);

  return (
    <span
      title={label}
      className={`inline-flex items-center gap-1 rounded-md border font-semibold whitespace-nowrap shrink-0 ${badge.pillBg} ${badge.pillBorder} ${badge.pillText} ${
        compact ? 'px-1.5 py-0.5 text-[9.5px] leading-none' : 'px-2 py-0.5 text-[10.5px] leading-tight'
      } ${className}`}
    >
      <span
        className={`${compact ? 'badge-sheen-static w-3.5 h-3.5' : 'badge-sheen-frame w-4 h-4'} rounded-[4px] inline-flex items-center justify-center shrink-0`}
      >
        {badge.renderIcon(compact ? 'w-3 h-3 shrink-0 relative z-[1]' : 'w-3.5 h-3.5 shrink-0 relative z-[1]')}
      </span>
      <span>{label}</span>
    </span>
  );
});
