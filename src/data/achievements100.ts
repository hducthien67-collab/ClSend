import rawAchievementsJson from './clsendAchievements100.json';

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export type AchievementCategory =
  | 'transfer'
  | 'chat'
  | 'security'
  | 'device'
  | 'support'
  | 'donate'
  | 'ban';

export type AchievementActionKey =
  | 'send_file'
  | 'large_file'
  | 'secure_room'
  | 'qr_sync'
  | 'speed_boost'
  | 'daily_streak'
  | 'web_support'
  | 'donate_web'
  | 'ban_troll';

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  requirementHint: string;
  tier: AchievementTier;
  category: AchievementCategory;
  iconMotif: string;
  current: number;
  target: number;
  unit: string;
  xp: number;
  stepIncrement: number;
  unlockedAt: string | null;
  isMasterMeta?: boolean;
}

export interface AchievementProgressOverride {
  current: number;
  unlockedAt: string | null;
}

export interface ResolvedAchievementItem extends AchievementItem {
  order: number;
  isUnlocked: boolean;
  percent: number;
}

interface RawAchievementsFile {
  app: string;
  total: number;
  achievements: AchievementItem[];
  actions: Record<AchievementActionKey, Record<string, number>>;
}

const typedData = rawAchievementsJson as RawAchievementsFile;

export const ACHIEVEMENTS_APP_TITLE = typedData.app;
export const ACHIEVEMENTS_TOTAL_COUNT = typedData.total;
export const ACHIEVEMENTS_100: AchievementItem[] = typedData.achievements;
export const ACHIEVEMENT_ACTIONS_100: Record<AchievementActionKey, Record<string, number>> = typedData.actions;

export interface TierVisualMeta {
  id: AchievementTier;
  labelVi: string;
  labelEn: string;
  labelZh: string;
  accentHex: string;
  textClass: string;
  borderClass: string;
  iconBgClass: string;
  barClass: string;
}

export const TIER_ORDER_100: AchievementTier[] = ['bronze', 'silver', 'gold', 'platinum', 'diamond'];

export const TIER_META_100: Record<AchievementTier, TierVisualMeta> = {
  bronze: {
    id: 'bronze',
    labelVi: 'Đồng',
    labelEn: 'Bronze',
    labelZh: '青铜',
    accentHex: '#d97706',
    textClass: 'text-amber-400',
    borderClass: 'border-amber-500/35',
    iconBgClass: 'bg-amber-500/10 border-amber-500/30 text-amber-300',
    barClass: 'bg-amber-400',
  },
  silver: {
    id: 'silver',
    labelVi: 'Bạc',
    labelEn: 'Silver',
    labelZh: '白银',
    accentHex: '#94a3b8',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-500/40',
    iconBgClass: 'bg-slate-400/10 border-slate-400/30 text-slate-200',
    barClass: 'bg-slate-300',
  },
  gold: {
    id: 'gold',
    labelVi: 'Vàng',
    labelEn: 'Gold',
    labelZh: '黄金',
    accentHex: '#facc15',
    textClass: 'text-yellow-300',
    borderClass: 'border-yellow-400/40',
    iconBgClass: 'bg-yellow-400/10 border-yellow-400/35 text-yellow-300',
    barClass: 'bg-yellow-400',
  },
  platinum: {
    id: 'platinum',
    labelVi: 'Bạch Kim',
    labelEn: 'Platinum',
    labelZh: '铂金',
    accentHex: '#38bdf8',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/40',
    iconBgClass: 'bg-sky-400/10 border-sky-400/35 text-sky-300',
    barClass: 'bg-sky-400',
  },
  diamond: {
    id: 'diamond',
    labelVi: 'Kim Cương',
    labelEn: 'Diamond',
    labelZh: '钻石',
    accentHex: '#34d399',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/45',
    iconBgClass: 'bg-emerald-400/12 border-emerald-400/40 text-emerald-300',
    barClass: 'bg-emerald-400',
  },
};

export interface CategoryVisualMeta {
  id: AchievementCategory;
  labelVi: string;
  labelEn: string;
  labelZh: string;
}

export const CATEGORY_ORDER_100: AchievementCategory[] = [
  'transfer',
  'chat',
  'security',
  'device',
  'support',
  'donate',
  'ban',
];

export const CATEGORY_META_100: Record<AchievementCategory, CategoryVisualMeta> = {
  transfer: {
    id: 'transfer',
    labelVi: 'Truyền tệp',
    labelEn: 'Transfers',
    labelZh: '文件传输',
  },
  chat: {
    id: 'chat',
    labelVi: 'Phòng chat',
    labelEn: 'Chat Rooms',
    labelZh: '聊天室',
  },
  security: {
    id: 'security',
    labelVi: 'Bảo mật',
    labelEn: 'Security',
    labelZh: '安全隐私',
  },
  device: {
    id: 'device',
    labelVi: 'Thiết bị',
    labelEn: 'Devices',
    labelZh: '多端协同',
  },
  support: {
    id: 'support',
    labelVi: 'Hỗ trợ web',
    labelEn: 'Community',
    labelZh: '社区支持',
  },
  donate: {
    id: 'donate',
    labelVi: 'Ủng hộ',
    labelEn: 'Support & VIP',
    labelZh: '赞赏支持',
  },
  ban: {
    id: 'ban',
    labelVi: 'Kỷ luật & Giải oan',
    labelEn: 'Moderation',
    labelZh: '风控记录',
  },
};

export function resolveAchievements100(
  overrides?: Record<string, AchievementProgressOverride> | null
): ResolvedAchievementItem[] {
  const safeOverrides = overrides || {};

  // First pass: resolve all non-meta achievements
  let unlockedNonMetaCount = 0;
  const resolvedBase = ACHIEVEMENTS_100.map((item, idx) => {
    const ov = safeOverrides[item.id];
    const current = Math.max(Number(item.current || 0), Number(ov?.current || 0));
    const unlockedAt = ov?.unlockedAt || item.unlockedAt || null;
    const isUnlocked = Boolean(unlockedAt) || current >= item.target;
    if (!item.isMasterMeta && isUnlocked) {
      unlockedNonMetaCount++;
    }
    const percent = item.target > 0 ? Math.min(100, Math.round((current / item.target) * 100)) : 0;
    return {
      ...item,
      order: idx + 1,
      current,
      unlockedAt,
      isUnlocked,
      percent,
    };
  });

  // Second pass: update master meta achievement ("omniscient-master")
  return resolvedBase.map((item) => {
    if (!item.isMasterMeta) return item;
    const current = Math.max(item.current, unlockedNonMetaCount);
    const isUnlocked = Boolean(item.unlockedAt) || current >= item.target;
    const percent = item.target > 0 ? Math.min(100, Math.round((current / item.target) * 100)) : 0;
    return {
      ...item,
      current,
      isUnlocked,
      unlockedAt: isUnlocked ? (item.unlockedAt || new Date().toISOString()) : null,
      percent,
    };
  });
}

export interface AchievementLevelInfo {
  level: number;
  rankTier: AchievementTier;
  titleVi: string;
  titleEn: string;
  titleZh: string;
  totalEarnedXp: number;
  currentLevelXp: number;
  xpForNextLevel: number;
  xpRemaining: number;
  percentToNext: number;
  cumulativeXpAtLevelStart: number;
  nextLevelTotalXp: number;
}

/**
 * Escalating RPG-style XP curve so early achievements give steady progress
 * while higher levels require progressively more XP and don't spike too fast.
 * Lv.1 -> Lv.2: 120 XP, Lv.2 -> Lv.3: 240 XP, Lv.10 -> Lv.11: 2,230 XP, all 100 (~63,750 XP) -> Lv.22.
 */
export function getXpRequiredForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round((120 + (safeLevel - 1) * 90 + Math.pow(safeLevel - 1, 1.78) * 26) / 10) * 10;
}

export function getLevelRankMeta(level: number): {
  rankTier: AchievementTier;
  titleVi: string;
  titleEn: string;
  titleZh: string;
} {
  if (level >= 18) {
    return { rankTier: 'diamond', titleVi: 'Huyền thoại Kim Cương', titleEn: 'Diamond Legend', titleZh: '钻石传奇' };
  }
  if (level >= 13) {
    return { rankTier: 'platinum', titleVi: 'Bậc thầy Bạch Kim', titleEn: 'Platinum Master', titleZh: '铂金大师' };
  }
  if (level >= 9) {
    return { rankTier: 'gold', titleVi: 'Tinh anh Vàng', titleEn: 'Gold Elite', titleZh: '黄金精英' };
  }
  if (level >= 5) {
    return { rankTier: 'silver', titleVi: 'Chuyên gia Bạc', titleEn: 'Silver Specialist', titleZh: '白银专家' };
  }
  return { rankTier: 'bronze', titleVi: 'Tân binh Đồng', titleEn: 'Bronze Explorer', titleZh: '青铜新星' };
}

export function computeAchievementLevel(totalEarnedXp: number): AchievementLevelInfo {
  const safeXp = Math.max(0, Math.floor(totalEarnedXp || 0));
  let level = 1;
  let cumulative = 0;
  let req = getXpRequiredForNextLevel(level);

  while (safeXp >= cumulative + req && level < 99) {
    cumulative += req;
    level += 1;
    req = getXpRequiredForNextLevel(level);
  }

  const currentLevelXp = safeXp - cumulative;
  const xpRemaining = Math.max(0, req - currentLevelXp);
  const percentToNext = req > 0 ? Math.min(100, Math.round((currentLevelXp / req) * 100)) : 100;
  const rank = getLevelRankMeta(level);

  return {
    level,
    rankTier: rank.rankTier,
    titleVi: rank.titleVi,
    titleEn: rank.titleEn,
    titleZh: rank.titleZh,
    totalEarnedXp: safeXp,
    currentLevelXp,
    xpForNextLevel: req,
    xpRemaining,
    percentToNext,
    cumulativeXpAtLevelStart: cumulative,
    nextLevelTotalXp: cumulative + req,
  };
}

export function getAchievementHowToSteps(
  item: ResolvedAchievementItem,
  lang: 'vi' | 'en' | 'zh' | string
): string[] {
  const pick = (vi: string, en: string, zh: string) =>
    lang === 'en' ? en : lang === 'zh' ? zh : vi;

  if (item.isMasterMeta) {
    return [
      pick(
        `Hoàn thành ${item.target} thành tựu thuộc tất cả các hạng mục khác trong ClSend.`,
        `Unlock ${item.target} other achievements across all categories in ClSend.`,
        `在 ClSend 中解锁其他所有分类下的 ${item.target} 项成就。`
      ),
      pick(
        'Mở mục "Chưa mở" và sắp xếp theo "Gần hoàn thành nhất" để cày nhanh các mốc còn thiếu.',
        'Filter by "In Progress" and sort by "Closest to unlock" to finish remaining milestones faster.',
        '筛选“进行中”并按“最接近完成”排序，快速补齐剩余成就。'
      ),
    ];
  }

  const targetHint = `${item.requirementHint} (${item.target} ${item.unit}).`;

  switch (item.category) {
    case 'transfer':
      return [
        pick(
          'Mở tab Gửi tệp (P2P hoặc Lưu trữ Đám mây) hoặc kéo thả tệp trực tiếp vào khung gửi.',
          'Open the Send tab (P2P or Cloud Transfer) or drag and drop files into the drop zone.',
          '打开发送页面（P2P 或云端传输），或直接拖拽文件到发送区。'
        ),
        pick(
          `Thực hiện thao tác truyền/tải tệp cho tới khi đạt mốc: ${targetHint}`,
          `Keep sending or transferring files until reaching: ${targetHint}`,
          `持续发送或传输文件直至达成目标：${targetHint}`
        ),
        pick(
          'Nếu là thành tựu ban đêm hoặc tệp lớn, hãy gửi đúng khung giờ / dung lượng yêu cầu.',
          'For night-owl or large-file milestones, send during the specified hours or file size.',
          '若涉及夜间或大文件成就，请在对应时段或满足大小要求时发送。'
        ),
      ];
    case 'chat':
      return [
        pick(
          'Vào tab Phòng chat, chọn một phòng chung, nhóm riêng hoặc tạo phòng chat mới.',
          'Go to Chat Rooms, open any group or direct chat, or create a new room.',
          '进入聊天室页面，打开任意群聊/私聊或创建新房间。'
        ),
        pick(
          `Tích cực nhắn tin, gửi GIF, đính kèm ảnh/tệp hoặc mời bạn bè để đạt: ${targetHint}`,
          `Send messages, GIFs, attachments, or invite friends until reaching: ${targetHint}`,
          `发送消息、GIF、附件或邀请好友，直至达成：${targetHint}`
        ),
      ];
    case 'security':
      return [
        pick(
          'Mở Cài đặt tài khoản để liên kết & xác minh Email hoặc Số điện thoại chính chủ.',
          'Open Account Settings to verify your Email or Phone number.',
          '打开账号设置，绑定并验证您的邮箱或手机号。'
        ),
        pick(
          `Bật bảo vệ nội dung hoặc tin nhắn tự xóa trong bảng thông tin "i" của phòng chat: ${targetHint}`,
          `Enable content protection or disappearing messages in room details ("i"): ${targetHint}`,
          `在聊天室详情（“i”面板）中启用内容保护或定时销毁：${targetHint}`
        ),
      ];
    case 'device':
      return [
        pick(
          'Đăng nhập cùng một tài khoản ClSend trên nhiều thiết bị (PC, điện thoại, trình duyệt) hoặc quét mã QR.',
          'Sign in with the same ClSend account across devices (PC, phone, browser) or sync via QR code.',
          '在多台设备（电脑、手机、浏览器）登录同一 ClSend 账号或扫码同步。'
        ),
        pick(
          `Duy trì kết nối Radar gần đây hoặc truyền tệp qua lại giữa các thiết bị để đạt: ${targetHint}`,
          `Keep Nearby Radar active or transfer between your devices until reaching: ${targetHint}`,
          `保持附近雷达在线或在设备间互传文件以达成：${targetHint}`
        ),
      ];
    case 'support':
      return [
        pick(
          'Mở trang Báo lỗi & Phản hồi DEV (góc trên) để báo cáo lỗi thực tế kèm ảnh chụp hoặc bình luận hữu ích.',
          'Open Bug Tracker & DEV Feedback to submit real bug reports, screenshots, or helpful comments.',
          '打开错误反馈页面提交真实问题、截图或有效评论。'
        ),
        pick(
          `Hoàn thành yêu cầu cộng đồng để mở khóa: ${targetHint}`,
          `Complete the community milestone to unlock: ${targetHint}`,
          `完成社区互动要求以解锁：${targetHint}`
        ),
      ];
    case 'donate':
      return [
        pick(
          'Mở mục Ủng hộ / Đóng góp phát triển ClSend trong thanh điều hướng.',
          'Open the Support / Donate section from the navigation menu.',
          '在导航栏打开“支持与赞助”页面。'
        ),
        pick(
          `Gửi đóng góp hoặc đồng hành cùng máy chủ để mở khóa mốc: ${targetHint}`,
          `Contribute to server upkeep to unlock: ${targetHint}`,
          `参与支持项目运行以解锁：${targetHint}`
        ),
      ];
    case 'ban':
      return [
        pick(
          'Thành tựu này ghi nhận các mốc tuân thủ quy tắc cộng đồng, kháng cáo hợp lệ hoặc xử lý vi phạm.',
          'This milestone tracks moderation compliance, valid appeals, or rule enforcement events.',
          '该成就记录社区合规、有效申诉或风控处理记录。'
        ),
        pick(
          `Điều kiện cụ thể: ${targetHint}`,
          `Specific requirement: ${targetHint}`,
          `具体条件：${targetHint}`
        ),
      ];
    default:
      return [targetHint];
  }
}


