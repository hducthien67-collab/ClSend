export type DeviceType = 'laptop' | 'desktop' | 'mobile' | 'tablet' | 'tv';

export interface UserDevice {
  uid: string;
  email: string;
  username?: string;
  dob?: string;
  gender?: 'Nam' | 'Nữ' | 'Không Muốn Trả Lời' | string;
  displayName: string;
  deviceName: string;
  deviceType: DeviceType;
  avatarColor: string;
  customAvatarUrl?: string;
  avatarUrl?: string | null;
  photoURL?: string | null;
  bannerUrl?: string;
  customBio?: string;
  customBadgeText?: string;
  equippedBadgeId?: string | null;
  customHexColor?: string;
  customDesignData?: string;
  createdAt: string;
  lastSeen?: string;
  status?: 'online' | 'busy' | 'away';
  currentRoomId?: string;
  isEmailVerified?: boolean;
  linkedEmail?: string;
  phone?: string;
  phoneNumber?: string;
  linkedPhone?: string;
  isPhoneVerified?: boolean;
  linkedUids?: string[];
  googleUid?: string;
  facebookUid?: string;
  githubUid?: string;
  discordUid?: string;
  spotifyUid?: string;
  twitchUid?: string;
  gitlabUid?: string;
  figmaUid?: string;
  bitbucketUid?: string;
  facebookName?: string;
  githubUsername?: string;
  authProvider?: AuthProviderType;
  lastBrowser?: string;
  lastLocation?: string;
  lastActive?: string;
  emailVerifiedAt?: string;
  acceptedRules?: boolean;
  hasSetName?: boolean;
  isWebAdmin?: boolean;
  webAdminGrantedBy?: string | null;
  webAdminGrantedAt?: string | null;
  unlockedBadgeIds?: string[];
  achievementStats?: AchievementStats;
  achievementUnlockedAt?: Record<string, string>;
  achievements100Progress?: Record<string, { current: number; unlockedAt: string | null }>;
}

export interface AchievementStats {
  messagesSent?: number;
  gifsSent?: number;
  cloudUploads?: number;
  p2pTransfers?: number;
  filesTransferred?: number;
  nightActions?: number;
  roomsJoinedOrCreated?: number;
  totalActions?: number;
  lastUpdatedAt?: string;
}

export interface EmailVerificationRecord {
  id: string;
  uid: string;
  email: string;
  code: string; // 6-digit code
  createdAt: string;
  expiresAt: string; // ISO string 15 minutes after creation
  expiresTimestamp: number; // ms timestamp
  isUsed: boolean;
  usedAt?: string;
}

export interface PresenceDevice {
  uid: string;
  deviceId?: string;
  connectCode?: string;
  displayName: string;
  deviceName: string;
  deviceType: DeviceType;
  avatarColor?: string;
  customAvatarUrl?: string;
  bannerUrl?: string;
  customBio?: string;
  customBadgeText?: string;
  equippedBadgeId?: string | null;
  status: string;
  lastSeen: string;
  lastSeenMs?: number;
  lastSeenServer?: any;
  currentRoomId?: string;
  isWebAdmin?: boolean;
  isVerified?: boolean;
  isGuest?: boolean;
  ipHash?: string;
  subnetHash?: string;
}

export interface RoomMember {
  uid: string;
  displayName: string;
  deviceName: string;
  avatarColor: string;
  customAvatarUrl?: string;
  bannerUrl?: string;
  customBio?: string;
  customBadgeText?: string;
  equippedBadgeId?: string | null;
  role: 'owner' | 'member';
  joinedAt: string;
  email?: string;
  isDev?: boolean;
  isWebAdmin?: boolean;
}

export interface ChatRoom {
  id: string;
  name: string;
  code: string;
  isPrivate?: boolean;
  allowJoinByCode?: boolean;
  isDirect?: boolean;
  dmParticipantIds?: string[];
  avatar?: string;
  avatarColor?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  description?: string;
  ownerId?: string;
  ownerName?: string;
  members?: RoomMember[];
  membersCount?: number;
  autoWeeklyReset?: boolean;
  autoDeleteSeconds?: number | null;
  blockExternalShare?: boolean;
  lastMessageSenderId?: string;
  lastMessageAt?: string;
}

export interface ChatAttachment {
  name: string;
  size: number;
  type: string;
  data: string; // base64 thumbnail or data
  url?: string; // direct download/stream URL for heavy files
  aiVerifiedSafe?: boolean; // client-side transient flag indicating AI image check passed
  clientId?: string; // client-side transient id for live upload tracking
  uploadProgress?: number; // client-side transient upload percentage 0-100
  isUploading?: boolean; // client-side transient flag while upload is in flight
  uploadError?: string; // client-side transient upload error message
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderEmail?: string;
  senderDevice: string;
  senderAvatar?: string;
  senderAvatarColor?: string;
  senderBanner?: string;
  senderBio?: string;
  senderBadge?: string;
  senderBadgeId?: string | null;
  text: string;
  rawText?: string; // Original unmasked text preserved for Dev Cloud audit
  isDevMessage?: boolean;
  isWebAdminMessage?: boolean;
  hasProfanity?: boolean;
  detectedProfanity?: string[];
  fileData?: string;
  fileUrl?: string; // Direct server file URL
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  attachments?: ChatAttachment[];
  createdAt: string;
  timestamp?: number;
  serverTimestamp?: any;
  clientTempId?: string;
  isUploading?: boolean; // client-side transient flag while attached files are uploading
  uploadProgress?: number; // client-side transient overall progress 0-100
  isSelfDestruct?: boolean;
  selfDestructDuration?: number; // 0 for view-once, > 0 for seconds (e.g. 10, 30)
  viewedBy?: string[];
  destroyed?: boolean;
  deletedBySender?: boolean;
  isDeletedBySender?: boolean;
  deletedAt?: string;
  hasWarning?: boolean;
  isReported?: boolean;
  updateLevel?: 'major' | 'minor' | 'info';
  sourceLang?: string;
  translations?: Record<string, string>;
  isCallEvent?: boolean;
  callType?: 'audio' | 'video';
  callDurationSec?: number;
  callEndReason?: string;
}

export interface DirectTransfer {
  id: string;
  senderId: string;
  senderName: string;
  senderDevice: string;
  receiverId: string;
  receiverName: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  fileData?: string; // Base64 thumbnail or direct data
  fileUrl?: string; // Server download/streaming URL for heavy files
  textContent?: string;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  createdAt: string;
  isTeraBox?: boolean;
  isUrlLink?: boolean;
  transferMode?: 'p2p_webrtc' | 'cloud_relay';
  connectionType?: 'lan' | 'direct' | 'relay' | 'unknown';
  expiresAt?: string;
}

export interface CloudDriveFile {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  name: string;
  size: number;
  type: string;
  url: string;
  viewUrl?: string;
  thumbnail?: string;
  category?: 'image' | 'video' | 'audio' | 'document' | 'other';
  isFavorite?: boolean;
  createdAt: string;
  storageType?: 'telegram' | 'b2_s3' | 'local_disk' | 'legacy_telegram' | 'external_url';
  objectId?: string;
  sha256?: string;
  dedupSaved?: boolean;
  telegramFileId?: string;
  telegramBotToken?: string;
}

export type DpiScaleMode = 'auto' | 'compact' | 'standard' | 'large' | 'xlarge' | 'tv_125' | 'tv_150' | 'tv_175' | 'tv_200';

export interface AppSettings {
  deviceName: string;
  deviceType: DeviceType;
  avatarColor: string;
  autoAccept: boolean;
  soundEnabled: boolean;
  notifyFileTransfer?: boolean;
  notifyChatMessages?: boolean;
  notifyWebAlerts?: boolean;
  masterSoundVolume?: number;
  transferSoundVolume?: number;
  chatSoundVolume?: number;
  clickSoundVolume?: number;
  alertSoundVolume?: number;
  dpiScaleMode?: DpiScaleMode;
  tvModeEnabled?: boolean;
  tvDpiScale?: number; // Zoom multiplier: 1.0, 1.25, 1.4, 1.5, 1.75, 2.0
  viewMode?: 'auto' | 'mobile' | 'desktop'; // Preferred display layout mode
  themeStyle?: string;
  customBadgeText?: string;
  equippedBadgeId?: string | null;
  customBio?: string;
  cardStyle?: 'glass' | 'glow' | 'minimal' | 'solid';
  customHexColor?: string;
  customAvatarUrl?: string;
  bannerUrl?: string;
  customDesignData?: string;
  customCursorEnabled?: boolean;
  customCursorVersion?: number;
  customCursorPreset?:
    | 'original'
    | 'white-green'
    | 'green-white'
    | 'mint-dark'
    | 'white-dark'
    | 'sky-dark'
    | 'amber-dark'
    | 'custom';
  customCursorFill?: string;
  customCursorStroke?: string;
  customCursorSize?: 'sm' | 'md' | 'lg';
  customCursorSizePx?: number;
  customCursorStrokeWidth?: number;
  customCursorShadow?: boolean;
  customCursorOpacity?: number;
  customCursorImageUrl?: string;
  customCursorHotspot?: 'top-left' | 'center';
}

export type AuthProviderType =
  | 'account'
  | 'email'
  | 'google'
  | 'facebook'
  | 'phone'
  | 'github'
  | 'discord'
  | 'spotify'
  | 'twitch'
  | 'gitlab'
  | 'figma'
  | 'bitbucket'
  | 'guest'
  | 'sync';

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  authProvider?: AuthProviderType;
  linkedEmail?: string | null;
  phone?: string | null;
  linkedPhone?: string | null;
  linkedUids?: string[];
  googleUid?: string;
  facebookUid?: string;
  githubUid?: string;
  discordUid?: string;
  spotifyUid?: string;
  twitchUid?: string;
  gitlabUid?: string;
  figmaUid?: string;
  bitbucketUid?: string;
}

export interface LoginSession {
  id: string;
  uid: string;
  deviceName: string;
  deviceType: DeviceType;
  browser?: string;
  location: string;
  ipMasked?: string;
  loginAt: string;
  lastActive: string;
  isCurrent?: boolean;
}

export type SanctionLevel = 'warn' | 'chat_lock_15m' | 'chat_lock_1h' | 'ban_1d' | 'ban_3d' | 'ban_7d' | 'ban_6m' | 'ban_perm';

export interface UserSanction {
  uid: string;
  email: string;
  phone?: string;
  linkedEmails?: string[];
  linkedPhones?: string[];
  linkedUids?: string[];
  displayName: string;
  senderName?: string; // Tên người gửi / người vi phạm
  senderEmail?: string;
  actedBy?: string; // Người ban hành kỷ luật (DEV / Moderator / Hệ thống)
  violationCount: number;
  lastSanctionType: SanctionLevel;
  severityLevel?: 'light' | 'medium' | 'high' | 'critical' | 'permanent';
  reason: string;
  remindText?: string;
  ruleViolated?: string;
  offensiveItem?: string;
  offensiveItemTimestamp?: string;
  bannedAt?: string;
  banExpiresAt?: string | null; // null for permanent
  isBanned: boolean;
  isChatLocked?: boolean;
  chatLockExpiresAt?: string | null;
  history?: Array<{
    type: SanctionLevel;
    reason: string;
    remindText?: string;
    ruleViolated?: string;
    offensiveItem?: string;
    timestamp: string;
    actedBy: string;
    senderName?: string;
  }>;
}

export interface ContentReport {
  id: string;
  roomId: string;
  roomName?: string;
  messageId: string;
  messageText: string;
  messageRawText?: string;
  senderId: string;
  senderName: string;
  senderDevice?: string;
  reportedByUid: string;
  reportedByName: string;
  reason: string;
  category?: 'profanity_bypass' | 'nsfw_18' | 'harassment' | 'spam' | 'other';
  createdAt: string;
  timestamp?: number;
  status: 'pending' | 'resolved' | 'dismissed';
  resolution?: string;
  resolvedAt?: string;
}

export type BugReportStatus = 'open' | 'investigating' | 'in_progress' | 'resolved' | 'wontfix';
export type BugReportSeverity = 'critical' | 'high' | 'medium' | 'low';
export type BugReportCategory = 'transfer' | 'chat' | 'drive' | 'ui' | 'notification' | 'performance' | 'other';

export interface BugReportComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: 'user' | 'dev';
  text: string;
  createdAt: string;
}

export interface BugReport {
  id: string;
  code: string;
  title: string;
  description: string;
  stepsToReproduce?: string;
  category: BugReportCategory;
  severity: BugReportSeverity;
  status: BugReportStatus;
  reporterUid: string;
  reporterName: string;
  reporterAvatarUrl?: string;
  reporterAvatarColor?: string;
  reporterDevice?: string;
  environment?: string;
  appVersion?: string;
  errorLog?: string;
  screenshotUrl?: string;
  upvoterIds: string[];
  isPinned?: boolean;
  fixedVersion?: string;
  devResponse?: {
    text: string;
    responderName: string;
    updatedAt: string;
  } | null;
  comments: BugReportComment[];
  createdAt: string;
  updatedAt: string;
  isDemoSeed?: boolean;
}

