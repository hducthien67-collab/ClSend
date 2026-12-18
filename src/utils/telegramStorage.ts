/**
 * Telegram Cloud Storage Utility
 * Master Storage Engine for CloudSend Web App
 * Powered by @clsend_storage_bot, Sub-facility Cluster (Bot 02-05) & Audio Bots Cluster & Channel @ClsendStorage
 * Full Support for Audio Streaming (sendAudio), Video Streaming (sendVideo), Documents (sendDocument), Photos, and General Files.
 */

import { pickActiveLang } from '../context/LanguageContext';
import { getDevTransferTweaks } from './localDevMode';
import { resolveApiUrl } from './apiOrigin';
import { getCachedResolvedUrlSqlite, setCachedResolvedUrlSqlite } from './sqliteFileEngine';

export interface TelegramStorageConfig {
  enabled: boolean;
  botToken: string;
  chatId: string; // Private channel or group chat ID (e.g. -100xxxxxxxxxx or @channel_name)
}

/**
 * =========================================================================
 * MASTER TELEGRAM CONFIG (CẤU HÌNH TRỰC TIẾP TRONG CODE CHO TOÀN BỘ WEB)
 * =========================================================================
 */
export const BACKUP_MAIN_CHAT_ID = '-1003955291371';

export const MASTER_TELEGRAM_CONFIG: TelegramStorageConfig = {
  enabled: true,
  botToken: '8981117370:AAFyTRr8_7TJXRmwpvvzXvWLiOVFWQst9A0',
  chatId: BACKUP_MAIN_CHAT_ID
};

const STORAGE_KEY = 'cloudsend_telegram_config';

export function getTelegramConfig(): TelegramStorageConfig {
  // Always use Master Config if configured in code
  if (MASTER_TELEGRAM_CONFIG.botToken && MASTER_TELEGRAM_CONFIG.chatId) {
    return MASTER_TELEGRAM_CONFIG;
  }

  // Fallback to local storage if user customized in settings
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.botToken && parsed.chatId) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to parse telegram storage config:', err);
  }

  return MASTER_TELEGRAM_CONFIG;
}

export function saveTelegramConfig(config: TelegramStorageConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch (err) {
    console.warn('Failed to save telegram storage config:', err);
  }
}

/**
 * CẤU HÌNH 4 CƠ SỞ DỮ LIỆU TỆP RIÊNG BIỆT (CHANNELS)
 * Phân chia luồng lưu trữ theo từng loại tệp: Âm Thanh, Video, Hình Ảnh, Tài Liệu
 */
export interface FacilityChannelsConfig {
  audio: string;    // Cơ Sở 1: Âm Thanh
  video: string;    // Cơ Sở 2: Video & Phim Ảnh
  image: string;    // Cơ Sở 3: Hình Ảnh
  document: string; // Cơ Sở 4: Tài Liệu & Nén
  default: string;  // Kênh tổng dự phòng
}

export const LEGACY_CHANNEL_TO_NUMERIC_ID: Record<string, string> = {
  '@clsendstorage': '-1003955291371',
  '@clssimages': '-1004453845322',
  '@clssvideo': '-1004378262312',
  '@clssvideo2': '-1003866081906',
  '@clssvideo3': '-1004453314703',
  '@clssvideo4': '-1004295158769',
  '@clssvideo5': '-1004457632952',
  '@clsssound': '-1004308567118',
};

function normalizeChannelId(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  return LEGACY_CHANNEL_TO_NUMERIC_ID[val.toLowerCase()] || val;
}

export const DEFAULT_FACILITY_CHANNELS: FacilityChannelsConfig = {
  audio: '-1004308567118',
  video: '-1004378262312',
  image: '-1004453845322',
  document: '-1003955291371',
  default: '-1003955291371'
};

const FACILITY_CHANNELS_KEY = 'cloudsend_facility_channels';

export function getFacilityChannels(): FacilityChannelsConfig {
  try {
    const raw = localStorage.getItem(FACILITY_CHANNELS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        audio: normalizeChannelId(parsed.audio) || DEFAULT_FACILITY_CHANNELS.audio,
        video: normalizeChannelId(parsed.video) || DEFAULT_FACILITY_CHANNELS.video,
        image: normalizeChannelId(parsed.image) || DEFAULT_FACILITY_CHANNELS.image,
        document: normalizeChannelId(parsed.document) || DEFAULT_FACILITY_CHANNELS.document,
        default: normalizeChannelId(parsed.default) || DEFAULT_FACILITY_CHANNELS.default,
      };
    }
  } catch (err) {
    console.warn('Failed to parse facility channels:', err);
  }
  return DEFAULT_FACILITY_CHANNELS;
}

export function saveFacilityChannels(channels: Partial<FacilityChannelsConfig>): void {
  try {
    const current = getFacilityChannels();
    const updated = { ...current, ...channels };
    localStorage.setItem(FACILITY_CHANNELS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('Failed to save facility channels:', err);
  }
}

export type BotSupportedTypes = 'all' | 'video' | 'audio' | 'document' | 'image';

export interface StorageBotInfo {
  id: string;
  name: string;
  username?: string;
  botToken: string;
  chatId: string;
  enabled: boolean;
  facility: 'main' | 'sub';
  supportedTypes?: BotSupportedTypes;
  description?: string;
}

// Backward-compatible type aliases
export type DocumentBotInfo = StorageBotInfo;
export type VideoBotInfo = StorageBotInfo;
export type AudioBotInfo = StorageBotInfo;

/**
 * MASTER BOTS CLUSTER (20 Bot cho 4 Cơ Sở Dữ Liệu Tệp - 20 Private Channels độc lập)
 * - File (1..5), Images (1..5), Video (1..5), Sound (1..5)
 */
export const MASTER_BOTS_CLUSTER: StorageBotInfo[] = [
  // --- 1. CƠ SỞ TỆP & TÀI LIỆU (5 Private Channels: File 1..5) ---
  {
    id: 'master-bot-01',
    name: 'Cơ Sở Tệp - Bot 01',
    username: 'clsend_storage_bot',
    botToken: '8981117370:AAFyTRr8_7TJXRmwpvvzXvWLiOVFWQst9A0',
    chatId: '-1003955291371',
    enabled: true,
    facility: 'main',
    supportedTypes: 'document',
    description: 'Cơ Sở Tệp & Tài Liệu - Bot 01 (Channel 1)'
  },
  {
    id: 'bot-02',
    name: 'Cơ Sở Tệp - Bot 02',
    username: 'CLsendStorage02Bot',
    botToken: '8865945373:AAFJ-kh5_uFlQ7PPA-2AJ5E39kJvuxorGKI',
    chatId: '-1004318217588',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'document',
    description: 'Cơ Sở Tệp & Tài Liệu - Bot 02 (Channel 2)'
  },
  {
    id: 'bot-03',
    name: 'Cơ Sở Tệp - Bot 03',
    username: 'CLsendStorage03Bot',
    botToken: '8916004893:AAHcdnUb-uMo8j8wf-6vWbghn_ONR5P9i6I',
    chatId: '-1004433005312',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'document',
    description: 'Cơ Sở Tệp & Tài Liệu - Bot 03 (Channel 3)'
  },
  {
    id: 'bot-04',
    name: 'Cơ Sở Tệp - Bot 04',
    username: 'CLsendStorage04Bot',
    botToken: '8861167534:AAFv_I1hBtex4YhZlo6_ZqvMOM6VKKpo-cg',
    chatId: '-1004416464699',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'document',
    description: 'Cơ Sở Tệp & Tài Liệu - Bot 04 (Channel 4)'
  },
  {
    id: 'bot-05',
    name: 'Cơ Sở Tệp - Bot 05',
    username: 'CLsendStorage05Bot',
    botToken: '8979371401:AAGtMkSqJrUEcf1s7acpOS9TD2K5CSIqQyQ',
    chatId: '-1003857988503',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'document',
    description: 'Cơ Sở Tệp & Tài Liệu - Bot 05 (Channel 5)'
  },

  // --- 2. CƠ SỞ HÌNH ẢNH (5 Private Channels: Images 1..5) ---
  {
    id: 'bot-06',
    name: 'Cơ Sở Hình Ảnh - Bot 01',
    username: 'CLSendStorageImages01Bot',
    botToken: '8604013559:AAFFGF319kHmtDE-WHujtyYzA3O5O-y6npk',
    chatId: '-1004453845322',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'image',
    description: 'Cơ Sở Hình Ảnh - Bot 01 (Channel 1)'
  },
  {
    id: 'bot-07',
    name: 'Cơ Sở Hình Ảnh - Bot 02',
    username: 'CLSendStorageImages02Bot',
    botToken: '8814406635:AAH-RLh5zysbOIS0eRxo0SwowODTpKrvJOo',
    chatId: '-1004375339093',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'image',
    description: 'Cơ Sở Hình Ảnh - Bot 02 (Channel 2)'
  },
  {
    id: 'bot-08',
    name: 'Cơ Sở Hình Ảnh - Bot 03',
    username: 'CLSendStorageImages03Bot',
    botToken: '8325319018:AAEgCy6oQKCBObJ4K1psiX5oJjpI8L4gxK4',
    chatId: '-1004323811259',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'image',
    description: 'Cơ Sở Hình Ảnh - Bot 03 (Channel 3)'
  },
  {
    id: 'bot-09',
    name: 'Cơ Sở Hình Ảnh - Bot 04',
    username: 'CLSendStorageImages04Bot',
    botToken: '8916441240:AAHK7okMFenaan5PuIpMQ9L0UoG75nECd5Y',
    chatId: '-1004358031279',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'image',
    description: 'Cơ Sở Hình Ảnh - Bot 04 (Channel 4)'
  },
  {
    id: 'bot-10',
    name: 'Cơ Sở Hình Ảnh - Bot 05',
    username: 'CLSendStorageImages05Bot',
    botToken: '8960716268:AAHSr3vYPcUaWok_L69S4qNx3T7FPFXCUmg',
    chatId: '-1003946965006',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'image',
    description: 'Cơ Sở Hình Ảnh - Bot 05 (Channel 5)'
  },

  // --- 3. CƠ SỞ VIDEO (5 Private Channels: -1004378262312, -1003866081906, -1004453314703, -1004295158769, -1004457632952) ---
  {
    id: 'bot-11',
    name: 'Cơ Sở Video - Bot 01',
    username: 'CLSendStorageVideo01Bot',
    botToken: '8723278230:AAFNgOwsETRD0V2AZWjOxB804qYnDgSTVCA',
    chatId: '-1004378262312',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'video',
    description: 'Cơ Sở Video - Bot 01 (Channel 1)'
  },
  {
    id: 'bot-12',
    name: 'Cơ Sở Video - Bot 02',
    username: 'CLSendStorageVideo02Bot',
    botToken: '8865581783:AAES5O8dQ0wnKG-24lUNzoSlo3M_MWh3anY',
    chatId: '-1003866081906',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'video',
    description: 'Cơ Sở Video - Bot 02 (Channel 2)'
  },
  {
    id: 'bot-13',
    name: 'Cơ Sở Video - Bot 03',
    username: 'CLSendStorageVideo03Bot',
    botToken: '8824325576:AAGev7fxc4hS6orcqbOw03naP-0Tmk7BBeo',
    chatId: '-1004453314703',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'video',
    description: 'Cơ Sở Video - Bot 03 (Channel 3)'
  },
  {
    id: 'bot-14',
    name: 'Cơ Sở Video - Bot 04',
    username: 'CLSendStorageVideo04Bot',
    botToken: '8965972564:AAHrxAgdKJdxupywAlI87zxvGqkuhb1BaVQ',
    chatId: '-1004295158769',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'video',
    description: 'Cơ Sở Video - Bot 04 (Channel 4)'
  },
  {
    id: 'bot-15',
    name: 'Cơ Sở Video - Bot 05',
    username: 'CLSendStorageVideo05Bot',
    botToken: '8775626995:AAGmiBqh7fsSeBhx3qyb3RA4U0sghXaKOfk',
    chatId: '-1004457632952',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'video',
    description: 'Cơ Sở Video - Bot 05 (Channel 5)'
  },

  // --- 4. CƠ SỞ ÂM THANH (5 Private Channels: Sound 1..5) ---
  {
    id: 'bot-16',
    name: 'Cơ Sở Âm Thanh - Bot 01',
    username: 'CLSendStorageSound01Bot',
    botToken: '8684241811:AAH2cautwZ4RUCjfev1n8HJXX_HJVy-MrBs',
    chatId: '-1004308567118',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'audio',
    description: 'Cơ Sở Âm Thanh - Bot 01 (Channel 1)'
  },
  {
    id: 'bot-17',
    name: 'Cơ Sở Âm Thanh - Bot 02',
    username: 'CLSendStorageSound02Bot',
    botToken: '8860706681:AAGuyXe9wVdfdfRPW5QeU8CRUJWPX_WaM4Q',
    chatId: '-1004409476938',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'audio',
    description: 'Cơ Sở Âm Thanh - Bot 02 (Channel 2)'
  },
  {
    id: 'bot-18',
    name: 'Cơ Sở Âm Thanh - Bot 03',
    username: 'CLSendStorageSound03Bot',
    botToken: '8783207618:AAGwR1MT3v2uadtwWrsU1JCk_6MgRAGH_A0',
    chatId: '-1004498990712',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'audio',
    description: 'Cơ Sở Âm Thanh - Bot 03 (Channel 3)'
  },
  {
    id: 'bot-19',
    name: 'Cơ Sở Âm Thanh - Bot 04',
    username: 'CLSendStorageSound04Bot',
    botToken: '8603369577:AAHEXYTeTztwomVH91zRM0pyxCPQR1QidSQ',
    chatId: '-1003510826720',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'audio',
    description: 'Cơ Sở Âm Thanh - Bot 04 (Channel 4)'
  },
  {
    id: 'bot-20',
    name: 'Cơ Sở Âm Thanh - Bot 05',
    username: 'CLSendStorageSound05Bot',
    botToken: '8993081888:AAEYHdNDFKEBeMDzAbm9NztKSi9BPBUcvVE',
    chatId: '-1004455264441',
    enabled: true,
    facility: 'sub',
    supportedTypes: 'audio',
    description: 'Cơ Sở Âm Thanh - Bot 05 (Channel 5)'
  }
];

export interface ModerationBotInfo {
  id: string;
  name: string;
  botToken: string;
  chatId: string;
  enabled: boolean;
  moderationType: 'spam' | 'nsfw' | 'all';
  description?: string;
}

/**
 * MODERATION BOTS CLUSTER (Không có UI - Cấu hình trực tiếp trong code)
 */
export const MODERATION_BOTS_CLUSTER: ModerationBotInfo[] = [];

/**
 * Parses raw text or JSON file content to extract Telegram Bots and tokens
 */
export function parseBotsFromFileContent(rawText: string, defaultType: BotSupportedTypes = 'audio'): StorageBotInfo[] {
  const bots: StorageBotInfo[] = [];
  const trimmed = rawText.trim();
  if (!trimmed) return bots;

  // 1. Try parsing as JSON first
  try {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : parsed.bots || parsed.data;
    if (Array.isArray(list)) {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const token = (item.botToken || item.token || item.apiKey || '').trim();
        if (token) {
          bots.push({
            id: item.id || `bot-import-${Date.now()}-${i + 1}`,
            name: item.name || `Bot Âm Thanh ${(i + 1).toString().padStart(2, '0')}`,
            username: item.username || '',
            botToken: token,
            chatId: item.chatId || item.chat_id || '@ClsendStorage',
            enabled: item.enabled ?? true,
            facility: 'sub',
            supportedTypes: item.supportedTypes || defaultType,
            description: item.description || `Bot ${defaultType} nhập từ tệp cấu hình`
          });
        }
      }
      if (bots.length > 0) return bots;
    }
  } catch {
    // Not valid JSON, proceed to line-by-line and regex parsing
  }

  // 2. Regex matching standard Telegram Bot Tokens: (\d{8,11}:[a-zA-Z0-9_-]{35})
  const tokenRegex = /\b(\d{8,11}:[a-zA-Z0-9_-]{35})\b/g;
  const lines = trimmed.split('\n');
  let tokenCount = 1;

  for (const line of lines) {
    const lineTrimmed = line.trim();
    if (!lineTrimmed) continue;

    const matches = lineTrimmed.match(tokenRegex);
    if (matches && matches.length > 0) {
      for (const token of matches) {
        let name = `Bot Âm Thanh ${tokenCount.toString().padStart(2, '0')}`;
        let chatId = '@ClsendStorage';

        // Check if line contains a custom name before separator
        if (lineTrimmed.includes('|') || lineTrimmed.includes(' - ') || lineTrimmed.includes('=')) {
          const parts = lineTrimmed.split(/[|\-=]/);
          const candidateName = parts[0]?.trim();
          if (candidateName && candidateName.length > 2 && !tokenRegex.test(candidateName)) {
            name = candidateName;
          }
        }

        // Check if line contains a chat id (@channel or -100xxx)
        const chatMatch = lineTrimmed.match(/(@[a-zA-Z0-9_]{4,}|-100\d{9,13})/);
        if (chatMatch) {
          chatId = chatMatch[1];
        }

        bots.push({
          id: `bot-import-${Date.now()}-${tokenCount}`,
          name,
          botToken: token.trim(),
          chatId,
          enabled: true,
          facility: 'sub',
          supportedTypes: defaultType,
          description: `Bot Âm Thanh trích xuất từ tệp`
        });
        tokenCount++;
      }
    }
  }

  return bots;
}

// Document bots alias for backward compatibility
export const MASTER_DOCUMENT_BOTS: DocumentBotInfo[] = MASTER_BOTS_CLUSTER.filter(b => b.facility === 'sub');

// Video bots cluster
export const MASTER_VIDEO_BOTS: VideoBotInfo[] = MASTER_BOTS_CLUSTER;

const ALL_BOTS_KEY = 'cloudsend_storage_bots_cluster';
const DOC_BOTS_KEY = 'cloudsend_document_bots';
const VIDEO_BOTS_KEY = 'cloudsend_video_bots';
const AUDIO_BOTS_KEY = 'cloudsend_audio_bots';

let videoBotRoundRobinIndex = 0;
let docBotRoundRobinIndex = 0;
let audioBotRoundRobinIndex = 0;
let imageBotRoundRobinIndex = 0;
let generalBotRoundRobinIndex = 0;

/**
 * Retrieve all bots in the cluster, merging stored custom bots with code master bots
 */
export function getAllBotsConfig(): StorageBotInfo[] {
  try {
    const raw = localStorage.getItem(ALL_BOTS_KEY) || localStorage.getItem(DOC_BOTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const merged: StorageBotInfo[] = [...parsed];
        for (const master of MASTER_BOTS_CLUSTER) {
          const idx = merged.findIndex(b => b.id === master.id || (b.username && b.username === master.username));
          if (idx === -1) {
            merged.push(master);
          } else {
            // Built-in master bots stay strictly bound 1-to-1 to their dedicated facility & private channel
            const isCustomBot = merged[idx].id.startsWith('custom-bot') || merged[idx].id.startsWith('bot-import');
            if (!isCustomBot) {
              merged[idx].name = master.name;
              merged[idx].username = master.username;
              if (master.botToken) {
                merged[idx].botToken = master.botToken;
              }
              merged[idx].chatId = master.chatId;
              merged[idx].facility = master.facility;
              merged[idx].supportedTypes = master.supportedTypes;
              merged[idx].description = master.description;
            } else {
              if (master.botToken && (!merged[idx].botToken || merged[idx].botToken.trim() === '')) {
                merged[idx].botToken = master.botToken;
              }
              const normalizedExistingChat = normalizeChannelId(merged[idx].chatId);
              if (normalizedExistingChat) {
                merged[idx].chatId = normalizedExistingChat;
              } else if (!merged[idx].chatId) {
                merged[idx].chatId = master.chatId;
              }
              if (!merged[idx].supportedTypes) {
                merged[idx].supportedTypes = master.supportedTypes || 'document';
              }
            }
          }
        }
        return merged;
      }
    }
  } catch (err) {
    console.warn('Failed to parse all bots config:', err);
  }
  return MASTER_BOTS_CLUSTER;
}

export function saveAllBotsConfig(bots: StorageBotInfo[]): void {
  try {
    localStorage.setItem(ALL_BOTS_KEY, JSON.stringify(bots));
    localStorage.setItem(DOC_BOTS_KEY, JSON.stringify(bots));
    localStorage.setItem(VIDEO_BOTS_KEY, JSON.stringify(bots));
    localStorage.setItem(AUDIO_BOTS_KEY, JSON.stringify(bots));
  } catch (err) {
    console.warn('Failed to save bots cluster config:', err);
  }
}

export function getDocumentBotsConfig(): DocumentBotInfo[] {
  const all = getAllBotsConfig();
  return all.filter(b => !b.supportedTypes || b.supportedTypes === 'all' || b.supportedTypes === 'document');
}

export function saveDocumentBotsConfig(bots: DocumentBotInfo[]): void {
  saveAllBotsConfig(bots);
}

export function getVideoBotsConfig(): VideoBotInfo[] {
  const all = getAllBotsConfig();
  return all.filter(b => !b.supportedTypes || b.supportedTypes === 'all' || b.supportedTypes === 'video');
}

export function saveVideoBotsConfig(bots: VideoBotInfo[]): void {
  saveAllBotsConfig(bots);
}

export function getAudioBotsConfig(): AudioBotInfo[] {
  const all = getAllBotsConfig();
  return all.filter(b => !b.supportedTypes || b.supportedTypes === 'all' || b.supportedTypes === 'audio');
}

export function saveAudioBotsConfig(bots: AudioBotInfo[]): void {
  saveAllBotsConfig(bots);
}

/**
 * Checks if a file is an audio/sound file based on extension or mime
 */
export function isAudioFile(fileName: string, mimeType?: string): boolean {
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  const audioExts = [
    'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'wma', 'opus', 
    'amr', 'm4r', 'aiff', 'alac', 'mid', 'midi', 'caf', 'ac3'
  ];
  if (audioExts.includes(ext)) return true;
  if (mimeType && (mimeType.toLowerCase().startsWith('audio/') || mimeType.includes('application/ogg'))) {
    return true;
  }
  return false;
}

/**
 * Checks if a file is a video based on extension or mime
 */
export function isVideoFile(fileName: string, mimeType?: string): boolean {
  const clean = (fileName || '').split('?')[0].split('#')[0];
  const ext = clean.split('.').pop()?.toLowerCase() || '';
  const videoExts = [
    'mp4', 'm4v', 'mov', 'qt', 'webm', 'mkv', 'avi', 'flv', 'f4v', 'wmv', '3gp', '3g2',
    'ts', 'mts', 'm2ts', 'm2t', 'ogv', 'mpeg', 'mpg', 'mpe', 'mpv', 'm2v', 'vob',
    'divx', 'xvid', 'asf', 'rm', 'rmvb', 'dat', 'dv', 'mxf'
  ];
  if (videoExts.includes(ext)) return true;
  if (mimeType && mimeType.toLowerCase().startsWith('video/')) return true;
  return false;
}

/**
 * Checks if a file is a document based on extension or mime
 */
export function isDocumentFile(fileName: string, mimeType?: string): boolean {
  const clean = (fileName || '').split('?')[0].split('#')[0];
  const ext = clean.split('.').pop()?.toLowerCase() || '';
  const docExts = [
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'tsv', 'ppt', 'pptx', 'pps', 'ppsx', 'potx', 'pptm',
    'txt', 'rtf', 'odt', 'ods', 'odp', 'key', 'pages', 'epub', 'md', 'json', 'xml'
  ];
  if (docExts.includes(ext)) return true;
  if (mimeType && (
    mimeType.includes('pdf') ||
    mimeType.includes('document') ||
    mimeType.includes('sheet') ||
    mimeType.includes('presentation') ||
    mimeType.includes('powerpoint') ||
    mimeType.includes('text/')
  )) return true;
  return false;
}

/**
 * Checks if a file is an image based on extension or mime
 */
export function isImageFile(fileName: string, mimeType?: string): boolean {
  const clean = (fileName || '').split('?')[0].split('#')[0];
  const ext = clean.split('.').pop()?.toLowerCase() || '';
  const imgExts = [
    'jpg', 'jpeg', 'jpe', 'jfif', 'pjpeg', 'pjp', 'png', 'apng', 'gif', 'webp',
    'svg', 'svgz', 'bmp', 'dib', 'ico', 'cur', 'tiff', 'tif', 'heic', 'heif',
    'avif', 'psd', 'ai', 'raw', 'cr2', 'cr3', 'nef', 'nrw', 'dng', 'arw',
    'orf', 'rw2', 'raf', 'pef', 'srw', 'x3f', 'tga', 'xcf', 'pcx', 'exr', 'hdr'
  ];
  if (imgExts.includes(ext)) return true;
  if (mimeType && mimeType.toLowerCase().startsWith('image/')) return true;
  return false;
}

/**
 * Selects the optimal bot config based on file type:
 * - Audio: loads from audio-capable bots cluster via round-robin
 * - Videos: loads from video-capable bots cluster via round-robin
 * - Documents: loads from document bots cluster via round-robin
 * - Other files: uses general storage bot
 */
export function getBotForFile(fileName: string, mimeType?: string): TelegramStorageConfig {
  const isAud = isAudioFile(fileName, mimeType);
  const isVid = isVideoFile(fileName, mimeType);
  const isDoc = isDocumentFile(fileName, mimeType);
  const isImg = isImageFile(fileName, mimeType);

  if (isAud) {
    const audioBots = getAudioBotsConfig().filter(b => b.enabled && b.botToken && b.chatId);
    if (audioBots.length > 0) {
      const bot = audioBots[audioBotRoundRobinIndex % audioBots.length];
      audioBotRoundRobinIndex++;
      return {
        enabled: true,
        botToken: bot.botToken,
        chatId: bot.chatId
      };
    }
  }

  if (isVid) {
    const videoBots = getVideoBotsConfig().filter(b => b.enabled && b.botToken && b.chatId);
    if (videoBots.length > 0) {
      const bot = videoBots[videoBotRoundRobinIndex % videoBots.length];
      videoBotRoundRobinIndex++;
      return {
        enabled: true,
        botToken: bot.botToken,
        chatId: bot.chatId
      };
    }
  }

  if (isImg) {
    const imgBots = getAllBotsConfig().filter(b => b.enabled && b.botToken && b.chatId && b.supportedTypes === 'image');
    if (imgBots.length > 0) {
      const bot = imgBots[imageBotRoundRobinIndex % imgBots.length];
      imageBotRoundRobinIndex++;
      return {
        enabled: true,
        botToken: bot.botToken,
        chatId: bot.chatId
      };
    }
  }

  // All documents, archives (.zip/.rar/.7z), installers, code, and general files strictly use the Document/File facility
  const docBots = getDocumentBotsConfig().filter(b => b.enabled && b.botToken && b.chatId);
  if (docBots.length > 0) {
    const bot = docBots[docBotRoundRobinIndex % docBots.length];
    docBotRoundRobinIndex++;
    return {
      enabled: true,
      botToken: bot.botToken,
      chatId: bot.chatId
    };
  }

  return getTelegramConfig();
}

/**
 * Test connectivity with Telegram Bot API
 */
export async function testTelegramBot(botToken: string): Promise<{ ok: boolean; username?: string; name?: string; error?: string }> {
  try {
    if (!botToken || !botToken.trim()) {
      return { ok: false, error: pickActiveLang('Chưa nhập Token Bot', 'Bot Token is missing', '未输入 Bot Token') };
    }
    const res = await fetch(`https://api.telegram.org/bot${botToken.trim()}/getMe`);
    const data = await res.json();
    if (data.ok && data.result) {
      return {
        ok: true,
        username: data.result.username,
        name: data.result.first_name
      };
    }
    return { ok: false, error: data.description || pickActiveLang('Token không hợp lệ', 'Invalid token', 'Token 无效') };
  } catch (err: any) {
    return { ok: false, error: err.message || pickActiveLang('Không thể kết nối đến máy chủ Telegram', 'Unable to connect to Telegram server', '无法连接到 Telegram 服务器') };
  }
}

/**
 * Converts a direct Telegram CDN file URL into our secure, high-speed, CORS-free streaming proxy URL
 */
export function buildTelegramDownloadUrl(fileId: string, botToken: string, fileName: string, inline: boolean = true): string {
  if (!fileId || !botToken) return '';
  return `/api/telegram/download?fileId=${encodeURIComponent(fileId)}&botToken=${encodeURIComponent(botToken)}&name=${encodeURIComponent(fileName)}${inline ? '&inline=true' : ''}`;
}

export interface TelegramManifestShard {
  index: number;
  start: number;
  end: number;
  size: number;
  fileId: string;
  botToken: string;
  botId?: string;
  chatId: string;
}

export interface TelegramManifestV2 {
  version: 2;
  schema: 'clsend_tg_manifest_v2';
  name: string;
  size: number;
  type: string;
  chunkSize: number;
  totalParts: number;
  shards: TelegramManifestShard[];
  createdAt: string;
}

export const TELEGRAM_SAFE_CHUNK_SIZE = 18 * 1024 * 1024; // 18MB shards cut part count & round-trips while staying strictly under 20MB Bot getFile ceiling & 32MB relay limits

// Track per-bot and per-channel flood cooldowns so 429 Too Many Requests immediately shifts traffic to another channel/bot instead of failing mid-upload
const botChatCooldownUntil = new Map<string, number>();

function getPairCooldownRemainingMs(token: string, chatId: string): number {
  const now = Date.now();
  const botChatUntil = botChatCooldownUntil.get(`${token}:${chatId}`) || 0;
  const chatUntil = botChatCooldownUntil.get(`chat:${chatId}`) || 0;
  return Math.max(0, Math.max(botChatUntil, chatUntil) - now);
}

function recordFloodCooldown(token: string, chatId: string, retryAfterSec: number): void {
  const waitMs = Math.min(45000, Math.max(1500, (retryAfterSec + 0.8) * 1000));
  const until = Date.now() + waitMs;
  const botChatKey = `${token}:${chatId}`;
  botChatCooldownUntil.set(botChatKey, Math.max(botChatCooldownUntil.get(botChatKey) || 0, until));
  // Channel flood limits (20 msgs/min) block bots posting to that specific channel, so trigger failover to sibling channels in the same facility
  if (retryAfterSec >= 3) {
    const chatKey = `chat:${chatId}`;
    botChatCooldownUntil.set(chatKey, Math.max(botChatCooldownUntil.get(chatKey) || 0, Date.now() + Math.min(20000, waitMs)));
  }
}

// Remember only if a verified JSON relay on this origin actually succeeded after direct browser->Telegram was blocked
let preferTelegramRelay = false;

export function isGifFile(fileName: string, mimeType?: string): boolean {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.gif') || /\.gif([?#&]|$)/i.test(lower)) return true;
  if (mimeType && mimeType.toLowerCase() === 'image/gif') return true;
  return false;
}

export interface TelegramUploadResult {
  fileId: string;
  botToken?: string;
  downloadUrl: string;
  viewUrl: string;
  rawTelegramUrl: string;
  fileSize: number;
  fileName: string;
  isAudio?: boolean;
  isVideo?: boolean;
  isImage?: boolean;
  isGif?: boolean;
  isSharded?: boolean;
  totalParts?: number;
  mimeType?: string;
}

function buildTelegramCandidateBots(
  fileName: string,
  mimeType: string,
  customConfig?: TelegramStorageConfig,
  allowCrossFacility = false
): StorageBotInfo[] {
  if (customConfig && customConfig.botToken) {
    return [
      {
        id: 'custom-bot',
        name: 'Custom Telegram Bot',
        botToken: customConfig.botToken.trim(),
        chatId: normalizeChannelId(customConfig.chatId) || BACKUP_MAIN_CHAT_ID,
        enabled: true,
        facility: 'main',
        supportedTypes: 'all'
      }
    ];
  }

  const allBots = getAllBotsConfig().filter(b => b.enabled && b.botToken && b.chatId);
  const facilityChannels = getFacilityChannels();
  const isAud = isAudioFile(fileName, mimeType);
  const isVid = isVideoFile(fileName, mimeType);
  const isImg = isImageFile(fileName, mimeType);

  let targetType: 'audio' | 'video' | 'image' | 'document' = 'document';
  let targetFacilityChatId = facilityChannels.document || facilityChannels.default || BACKUP_MAIN_CHAT_ID;
  if (isAud) {
    targetType = 'audio';
    targetFacilityChatId = facilityChannels.audio || targetFacilityChatId;
  } else if (isVid) {
    targetType = 'video';
    targetFacilityChatId = facilityChannels.video || targetFacilityChatId;
  } else if (isImg) {
    targetType = 'image';
    targetFacilityChatId = facilityChannels.image || targetFacilityChatId;
  }

  const list: StorageBotInfo[] = [];
  const pushBot = (b: StorageBotInfo, overrideChat?: string) => {
    if (!b.botToken?.trim()) return;
    if (list.some(x => x.botToken.trim() === b.botToken.trim())) return;
    const normalizedBotChat = normalizeChannelId(b.chatId);
    list.push({
      ...b,
      botToken: b.botToken.trim(),
      chatId: overrideChat || normalizedBotChat || targetFacilityChatId
    });
  };

  // Prioritize bots belonging to this file's facility first
  const facilityBots = allBots.filter(b => b.supportedTypes === targetType);
  const scopedBots = facilityBots.length > 0
    ? facilityBots
    : allBots.filter(b => !b.supportedTypes || b.supportedTypes === 'all');

  if (scopedBots.length > 0) {
    let startIdx = 0;
    if (targetType === 'audio') {
      startIdx = audioBotRoundRobinIndex % scopedBots.length;
      audioBotRoundRobinIndex++;
    } else if (targetType === 'video') {
      startIdx = videoBotRoundRobinIndex % scopedBots.length;
      videoBotRoundRobinIndex++;
    } else if (targetType === 'image') {
      startIdx = imageBotRoundRobinIndex % scopedBots.length;
      imageBotRoundRobinIndex++;
    } else {
      startIdx = docBotRoundRobinIndex % scopedBots.length;
      docBotRoundRobinIndex++;
    }
    for (let i = 0; i < scopedBots.length; i++) {
      pushBot(scopedBots[(startIdx + i) % scopedBots.length]);
    }
  }

  // For multi-shard binary uploads (> 18MB), stripe across all 20 facility channels/bots to avoid 20 msg/min single-channel throttling
  if (allowCrossFacility && allBots.length > list.length) {
    const extraBots = allBots.filter(b => b.supportedTypes !== targetType);
    const offset = extraBots.length > 0 ? (docBotRoundRobinIndex % extraBots.length) : 0;
    for (let i = 0; i < extraBots.length; i++) {
      pushBot(extraBots[(offset + i) % extraBots.length]);
    }
  }

  // Only fall back to master default config if the facility has zero configured bots
  if (list.length === 0) {
    const mainConfig = getTelegramConfig();
    if (mainConfig.botToken && mainConfig.chatId) {
      pushBot({
        id: 'master-fallback',
        name: 'Master Storage Bot',
        botToken: mainConfig.botToken,
        chatId: mainConfig.chatId,
        enabled: true,
        facility: 'main',
        supportedTypes: 'document'
      }, mainConfig.chatId);
    }
  }

  return list;
}

function sendXhrPostForm(
  postUrl: string,
  formData: FormData,
  totalBytesHint: number,
  timeoutMs = 90000,
  onBytesProgress?: (loaded: number, total: number) => void
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', postUrl, true);
    xhr.timeout = timeoutMs;

    if (xhr.upload && onBytesProgress) {
      xhr.upload.onprogress = (ev) => {
        const total = ev.lengthComputable && ev.total > 0 ? ev.total : totalBytesHint;
        if (total > 0) {
          onBytesProgress(Math.min(total, ev.loaded), total);
        }
      };
    }

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        resolve(parsed);
      } catch {
        const body = String(xhr.responseText || '');
        const isHtmlResponse = /^\s*</.test(body);
        resolve({ ok: false, error: `HTTP ${xhr.status}`, isHtmlResponse });
      }
    };
    xhr.onerror = () => reject(Object.assign(new Error('NETWORK_ERROR'), { isNetwork: true }));
    xhr.ontimeout = () => reject(Object.assign(new Error('TIMEOUT_ERROR'), { isAbort: true }));
    xhr.onabort = () => reject(Object.assign(new Error('ABORTED'), { isAbort: true }));
    xhr.send(formData);
  });
}

async function uploadFormToTelegramEndpoint(
  token: string,
  endpoint: string,
  fieldName: string,
  targetChat: string,
  blob: Blob,
  fileName: string,
  caption: string,
  mode: 'document' | 'video' | 'audio',
  onBytesProgress?: (loaded: number, total: number) => void
): Promise<any> {
  const sendViaRelay = async () => {
    const relayForm = new FormData();
    relayForm.append('botToken', token);
    relayForm.append('chatId', targetChat);
    relayForm.append('endpoint', endpoint);
    relayForm.append('caption', caption);
    relayForm.append('file', blob, fileName);
    return await sendXhrPostForm(resolveApiUrl('/api/telegram/upload-chunk'), relayForm, blob.size, 90000, onBytesProgress);
  };

  if (preferTelegramRelay) {
    try {
      const relayRes = await sendViaRelay();
      if (!relayRes?.isHtmlResponse && relayRes?.error !== 'HTTP 404' && relayRes?.error !== 'HTTP 405') {
        return relayRes;
      }
    } catch {}
    // Relay unavailable on this host (e.g. Vercel static catch-all HTML) -> reset and use direct Telegram API
    preferTelegramRelay = false;
  }

  const buildDirectForm = () => {
    const form = new FormData();
    form.append('chat_id', targetChat);
    form.append(fieldName, blob, fileName);
    form.append('caption', caption);
    if (mode === 'video') {
      form.append('supports_streaming', 'true');
    } else if (mode === 'audio') {
      form.append('title', fileName.replace(/\.[^/.]+$/, ''));
    }
    return form;
  };

  const startedAt = Date.now();
  try {
    return await sendXhrPostForm(
      `https://api.telegram.org/bot${token}/${endpoint}`,
      buildDirectForm(),
      blob.size,
      90000,
      onBytesProgress
    );
  } catch (err: any) {
    // Transient network glitch -> retry direct Telegram once before testing Express relay fallback
    if (!err?.isAbort) {
      await new Promise((r) => setTimeout(r, 350));
      try {
        onBytesProgress?.(0, blob.size);
        return await sendXhrPostForm(
          `https://api.telegram.org/bot${token}/${endpoint}`,
          buildDirectForm(),
          blob.size,
          90000,
          onBytesProgress
        );
      } catch {}
    }

    onBytesProgress?.(0, blob.size);
    try {
      const relayRes = await sendViaRelay();
      if (relayRes?.isHtmlResponse || relayRes?.error === 'HTTP 404' || relayRes?.error === 'HTTP 405') {
        throw err;
      }
      if (!err?.isAbort && Date.now() - startedAt < 8000 && (relayRes?.ok || relayRes?.error_code)) {
        preferTelegramRelay = true;
      }
      return relayRes;
    } catch {
      throw err;
    }
  }
}

async function sendSingleBlobToTelegram(
  blob: Blob,
  fileName: string,
  caption: string,
  candidates: StorageBotInfo[],
  preferredStartIdx: number,
  mode: 'document' | 'video' | 'audio',
  onBytesProgress?: (loaded: number, total: number) => void
): Promise<{ fileId: string; botToken: string; botId?: string; chatId: string }> {
  let lastError: any = null;
  const totalBots = candidates.length;

  // Each bot sends strictly to its OWN dedicated channel (no cross-channel dumping into another facility's channel)
  const rawTargets: Array<{ bot: StorageBotInfo; token: string; chatId: string }> = [];
  for (let offset = 0; offset < totalBots; offset++) {
    const bot = candidates[(preferredStartIdx + offset) % candidates.length];
    const token = bot.botToken.trim();
    const primaryChat = normalizeChannelId(bot.chatId);
    if (!primaryChat) continue;
    rawTargets.push({ bot, token, chatId: primaryChat });
  }

  // Up to 2 full rounds across targets: Pass 1 skips cooled-down pairs; Pass 2 sleeps shortest flood cooldown if all were rate-limited
  for (let round = 0; round < 2; round++) {
    // Sort targets by cooldown remaining so ready targets execute immediately first
    const orderedTargets = [...rawTargets].sort(
      (a, b) => getPairCooldownRemainingMs(a.token, a.chatId) - getPairCooldownRemainingMs(b.token, b.chatId)
    );

    if (round === 1 && orderedTargets.length > 0) {
      const shortestWaitMs = getPairCooldownRemainingMs(orderedTargets[0].token, orderedTargets[0].chatId);
      if (shortestWaitMs > 0) {
        await new Promise(r => setTimeout(r, Math.min(45000, shortestWaitMs)));
      }
    }

    for (const target of orderedTargets) {
      const { bot, token, chatId } = target;
      const cooldownMs = getPairCooldownRemainingMs(token, chatId);
      if (cooldownMs > 1200) {
        if (round === 0) continue; // Let non-rate-limited bots/channels handle immediately in round 0
        await new Promise(r => setTimeout(r, Math.min(45000, cooldownMs)));
      }

      let currentMode = mode;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const endpoint =
            currentMode === 'audio' ? 'sendAudio'
            : currentMode === 'video' ? 'sendVideo'
            : 'sendDocument';
          const fieldName = currentMode === 'audio' ? 'audio' : currentMode === 'video' ? 'video' : 'document';

          onBytesProgress?.(0, blob.size);
          const data = await uploadFormToTelegramEndpoint(
            token,
            endpoint,
            fieldName,
            chatId,
            blob,
            fileName,
            caption,
            currentMode,
            onBytesProgress
          );

          if (data?.ok && data?.result) {
            const obj =
              data.result.document ||
              data.result.video ||
              data.result.audio ||
              data.result.voice ||
              data.result.animation ||
              data.result.photo?.[data.result.photo.length - 1];
            if (obj?.file_id) {
              return { fileId: obj.file_id, botToken: token, botId: bot.id, chatId };
            }
          }
          if (!data?.ok && data?.fileId) {
            return { fileId: data.fileId, botToken: token, botId: bot.id, chatId };
          }

          const errCode = Number(data?.error_code || 0);
          // Invalid token (401/404) -> skip straight to next bot
          if (errCode === 401 || errCode === 404) {
            lastError = new Error(data?.description || `Invalid bot token (${errCode})`);
            break;
          }

          const retryAfter = Number(data?.parameters?.retry_after || 0);
          if (errCode === 429 || retryAfter > 0) {
            const waitSec = retryAfter > 0 ? retryAfter : 4;
            recordFloodCooldown(token, chatId, waitSec);
            lastError = new Error(data?.description || `Telegram rate limit (${waitSec}s)`);
            // If wait is very brief (<= 3s), wait right here once; otherwise fail over immediately to next bot/channel
            if (waitSec <= 3 && attempt === 0) {
              await new Promise(r => setTimeout(r, (waitSec + 0.4) * 1000));
              continue;
            }
            break;
          }

          const errDesc = String(data?.description || data?.error || `Telegram error (${endpoint})`);
          lastError = new Error(errDesc);
          // Skip straight to next bot/channel on permission or missing-chat errors
          if (
            errCode === 403 ||
            /chat not found|not enough rights|need administrator|kicked|not a member|forbidden/i.test(errDesc)
          ) {
            break;
          }
          // If sendVideo / sendAudio failed due to media encoding, retry sendDocument on same chat once
          if (currentMode !== 'document') {
            currentMode = 'document';
            continue;
          }
          break;
        } catch (err: any) {
          lastError = err;
          if (attempt === 0) {
            await new Promise(r => setTimeout(r, 350));
            continue;
          }
          break;
        }
      }
    }
  }

  throw lastError || new Error(pickActiveLang('Tất cả Telegram Bot đều bận hoặc không thể tải dữ liệu.', 'All Telegram bots are busy or unable to upload.', '所有 Telegram 机器人都忙或无法上传数据。'));
}

/**
 * Uploads a file (Audio, Video, GIF, Document, Image, or General file) to Telegram.
 * Uses Multi-Bot Striped Data Sharding (14MB chunks <= Telegram 20MB getFile limit) for large files,
 * preserves exact GIF animation via sendDocument, registers manifest with backend for zero-hop Range 206 streaming,
 * and falls back seamlessly across the 20-Bot cluster.
 */
export async function uploadToTelegram(
  file: File,
  customConfig?: TelegramStorageConfig,
  onProgress?: (percent: number) => void
): Promise<TelegramUploadResult> {
  const isAud = isAudioFile(file.name, file.type);
  const isVid = isVideoFile(file.name, file.type);
  const isGif = isGifFile(file.name, file.type);
  const isImg = isImageFile(file.name, file.type);
  const isDoc = isDocumentFile(file.name, file.type);
  const effectiveMime = file.type || (isGif ? 'image/gif' : isVid ? 'video/mp4' : 'application/octet-stream');

  const CHUNK_SIZE = TELEGRAM_SAFE_CHUNK_SIZE;
  const isShardedUpload = file.size > CHUNK_SIZE;
  const candidates = buildTelegramCandidateBots(file.name, effectiveMime, customConfig, isShardedUpload);
  if (candidates.length === 0) {
    throw new Error(pickActiveLang('Chưa cấu hình Telegram Bot Token hoặc Chat ID.', 'Telegram Bot Token or Chat ID is not configured.', '尚未配置 Telegram Bot Token 或 Chat ID。'));
  }

  if (onProgress) onProgress(5);

  // Use 18MB Sharding strictly below Telegram Bot getFile 20MB ceiling!
  if (isShardedUpload) {
    const totalParts = Math.ceil(file.size / CHUNK_SIZE);
    const shards: TelegramManifestShard[] = new Array(totalParts);
    const partLoadedBytes = new Array<number>(totalParts).fill(0);
    let nextPartIndex = 0;

    let lastProgressEmit = 0;
    const emitSmoothByteProgress = () => {
      if (!onProgress) return;
      const now = performance.now();
      if (now - lastProgressEmit < 80) return;
      lastProgressEmit = now;
      const totalLoaded = partLoadedBytes.reduce((sum, b) => sum + b, 0);
      const pct = Math.min(94, Math.max(6, 7 + Math.round((totalLoaded / Math.max(1, file.size)) * 87)));
      onProgress(pct);
    };

    const isMobileDevice = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const devUpConcurrency = getDevTransferTweaks().uploadConcurrency;
    // Up to 10 parallel streams on desktop when striped across 20 bots/channels (or Dev Mode override)
    const CONCURRENCY =
      devUpConcurrency > 0
        ? Math.min(devUpConcurrency, totalParts)
        : !isMobileDevice && candidates.length >= 12
        ? Math.min(10, totalParts)
        : !isMobileDevice && candidates.length >= 5
        ? Math.min(7, totalParts)
        : isMobileDevice && candidates.length >= 12
        ? Math.min(6, totalParts)
        : isVid || candidates.length >= 5
        ? Math.min(5, totalParts)
        : candidates.length >= 4
        ? Math.min(4, totalParts)
        : Math.min(3, totalParts);
    const runWorker = async (workerIdx: number) => {
      if (workerIdx > 0) {
        await new Promise(r => setTimeout(r, workerIdx * 20));
      }
      while (nextPartIndex < totalParts) {
        const partIndex = nextPartIndex++;
        const start = partIndex * CHUNK_SIZE;
        const end = Math.min(file.size, start + CHUNK_SIZE);
        const chunkBlob = file.slice(start, end, 'application/octet-stream');
        const chunkName = `${file.name}.shard${String(partIndex + 1).padStart(3, '0')}_of_${String(totalParts).padStart(3, '0')}`;
        const chunkSizeMb = (chunkBlob.size / (1024 * 1024)).toFixed(2);
        const caption = `📦 ClSend Shard [${partIndex + 1}/${totalParts}] (${chunkSizeMb} MB): ${file.name}`;

        const uploadedShard = await sendSingleBlobToTelegram(
          chunkBlob,
          chunkName,
          caption,
          candidates,
          partIndex % candidates.length,
          'document',
          (loaded) => {
            partLoadedBytes[partIndex] = Math.min(chunkBlob.size, loaded);
            emitSmoothByteProgress();
          }
        );

        shards[partIndex] = {
          index: partIndex,
          start,
          end,
          size: chunkBlob.size,
          fileId: uploadedShard.fileId,
          botToken: uploadedShard.botToken,
          botId: uploadedShard.botId,
          chatId: uploadedShard.chatId
        };

        partLoadedBytes[partIndex] = chunkBlob.size;
        emitSmoothByteProgress();
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, (_, idx) => runWorker(idx)));

    const manifest: TelegramManifestV2 = {
      version: 2,
      schema: 'clsend_tg_manifest_v2',
      name: file.name,
      size: file.size,
      type: effectiveMime,
      chunkSize: CHUNK_SIZE,
      totalParts,
      shards,
      createdAt: new Date().toISOString()
    };

    const manifestJson = JSON.stringify(manifest);
    const manifestBlob = new Blob([manifestJson], { type: 'application/json' });
    const manifestBot = candidates[0];
    const manifestUpload = await sendSingleBlobToTelegram(
      manifestBlob,
      `${file.name}.clsend_manifest.json`,
      `📋 ClSend Manifest v2 (${totalParts} shards • ${(file.size / (1024 * 1024)).toFixed(1)} MB): ${file.name}`,
      [manifestBot, ...candidates.slice(1)],
      0,
      'document'
    );

    const fileId = manifestUpload.fileId;
    const manifestToken = manifestUpload.botToken;

    void setCachedResolvedUrlSqlite({
      cacheKey: `tg:${manifestToken}:${fileId}`,
      storageType: 'telegram',
      resolvedUrl: '',
      fileSize: file.size,
      isManifest: true,
      manifest,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });

    // Pre-register manifest with backend cache (race with 1.2s timeout so slow cache calls never stall transfer finish)
    try {
      await Promise.race([
        fetch(resolveApiUrl('/api/telegram/register-manifest'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileId, botToken: manifestToken, manifest }),
          keepalive: true,
        }),
        new Promise((r) => setTimeout(r, 1200)),
      ]);
    } catch {}

    const baseProxy = `/api/telegram/download?fileId=${encodeURIComponent(fileId)}&botToken=${encodeURIComponent(manifestToken)}&name=${encodeURIComponent(file.name)}`;
    const downloadProxyUrl = baseProxy;
    const viewProxyUrl = `${baseProxy}&inline=true`;

    if (onProgress) onProgress(100);

    return {
      fileId,
      botToken: manifestToken,
      downloadUrl: downloadProxyUrl,
      viewUrl: viewProxyUrl,
      rawTelegramUrl: '',
      fileSize: file.size,
      fileName: file.name,
      isAudio: isAud,
      isVideo: isVid,
      isImage: isImg,
      isGif,
      isSharded: true,
      totalParts,
      mimeType: effectiveMime
    };
  }

  // Single-file upload (<= 14MB): wrap GIF as raw binary document so Telegram does NOT convert it into an H.264 MP4 animation!
  const preferredMode: 'document' | 'video' | 'audio' =
    isGif ? 'document' : isAud ? 'audio' : isVid ? 'video' : 'document';

  const icon = isAud ? '🎵' : isVid ? '🎬' : isGif ? '🎞️' : isImg ? '🖼️' : isDoc ? '📄' : '📁';
  const caption = `${icon} ClSend Storage: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`;

  if (onProgress) onProgress(10);

  const uploadBlob: Blob = isGif
    ? new Blob([file], { type: 'application/octet-stream' })
    : file;
  const uploadFileName = isGif ? `${file.name}.clsend_raw` : file.name;

  const singleUpload = await sendSingleBlobToTelegram(
    uploadBlob,
    uploadFileName,
    caption,
    candidates,
    0,
    preferredMode,
    (loaded, total) => {
      if (onProgress && total > 0) {
        onProgress(Math.min(94, 10 + Math.round((loaded / total) * 84)));
      }
    }
  );

  if (onProgress) onProgress(94);

  // Server proxy auto-resolves & caches file_path using fileId+botToken, so skip blocking post-upload getFile latency
  const baseProxy = `/api/telegram/download?fileId=${encodeURIComponent(singleUpload.fileId)}&botToken=${encodeURIComponent(singleUpload.botToken)}&name=${encodeURIComponent(file.name)}`;
  const downloadProxyUrl = baseProxy;
  const viewProxyUrl = `${baseProxy}&inline=true`;
  const rawTelegramUrl = '';

  if (onProgress) onProgress(100);

  return {
    fileId: singleUpload.fileId,
    botToken: singleUpload.botToken,
    downloadUrl: downloadProxyUrl,
    viewUrl: viewProxyUrl,
    rawTelegramUrl,
    fileSize: file.size,
    fileName: file.name,
    isAudio: isAud,
    isVideo: isVid,
    isImage: isImg,
    isGif,
    isSharded: false,
    totalParts: 1,
    mimeType: effectiveMime
  };
}

/**
 * Tiện ích cập nhật nhanh hàng loạt Token cho 20 Bot thuộc 4 Cơ Sở Dữ Liệu Tệp
 * Hỗ trợ truyền mảng token theo thứ tự hoặc đối tượng { 'bot-06': 'token...' }
 */
export function updateBotsTokens(tokens: { [idOrIndex: string]: string } | string[]): void {
  const all = getAllBotsConfig();
  if (Array.isArray(tokens)) {
    tokens.forEach((tok, index) => {
      if (all[index] && tok && tok.trim()) {
        all[index].botToken = tok.trim();
        all[index].enabled = true;
      }
    });
  } else {
    Object.entries(tokens).forEach(([key, tok]) => {
      if (!tok || !tok.trim()) return;
      const bot = all.find(b => b.id === key || b.name.toLowerCase().includes(key.toLowerCase()));
      if (bot) {
        bot.botToken = tok.trim();
        bot.enabled = true;
      }
    });
  }
  saveAllBotsConfig(all);
}

const directTelegramUrlCache = new Map<string, { directUrl: string; filePath: string; fileSize?: number; isLikelyManifest: boolean; expiresAt: number }>();

/**
 * Extracts Telegram fileId and botToken from a `/api/telegram/download?...` proxy URL (relative or absolute).
 */
export function extractTelegramParamsFromUrl(rawUrl: string): { fileId: string; botToken: string } | null {
  if (!rawUrl || !rawUrl.includes('/api/telegram/download')) return null;
  try {
    const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const u = new URL(rawUrl, baseOrigin);
    if (!u.pathname.includes('/api/telegram/download')) return null;

    const fileId = (u.searchParams.get('fileId') || u.searchParams.get('file_id') || '').trim();
    if (!fileId) return null;

    let botToken = (u.searchParams.get('botToken') || u.searchParams.get('token') || '').trim();
    const botId = (u.searchParams.get('botId') || '').trim();
    if (!botToken && botId) {
      const matched = getAllBotsConfig().find((b) => b.id === botId) || MASTER_BOTS_CLUSTER.find((b) => b.id === botId);
      if (matched?.botToken) botToken = matched.botToken.trim();
    }
    if (!botToken) {
      botToken = getTelegramConfig().botToken.trim();
    }
    if (!botToken) return null;

    return { fileId, botToken };
  } catch {
    return null;
  }
}

/**
 * Resolves a Telegram fileId + botToken directly via Bot API `getFile` to a temporary CDN URL
 * (`https://api.telegram.org/file/bot<token>/<file_path>`) for fallback rendering/downloading
 * when the app origin's `/api/telegram/download` proxy is blocked (e.g. preview gateway HTTP 403).
 */
export async function resolveDirectTelegramFileUrl(
  fileId: string,
  botToken: string
): Promise<{ directUrl: string; filePath: string; fileSize?: number; isLikelyManifest: boolean } | null> {
  const cleanFileId = (fileId || '').trim();
  const cleanToken = (botToken || '').trim();
  if (!cleanFileId || !cleanToken) return null;

  const cacheKey = `${cleanToken}:${cleanFileId}`;
  const cached = directTelegramUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const sqlCached = await getCachedResolvedUrlSqlite(`tg:${cacheKey}`);
  if (sqlCached && sqlCached.resolvedUrl && sqlCached.expiresAt > Date.now()) {
    const entry = {
      directUrl: sqlCached.resolvedUrl,
      filePath: sqlCached.filePath || '',
      fileSize: sqlCached.fileSize,
      isLikelyManifest: Boolean(sqlCached.isManifest || /\.(json|manifest)(\?|$)/i.test(sqlCached.filePath || '')),
      expiresAt: sqlCached.expiresAt,
    };
    directTelegramUrlCache.set(cacheKey, entry);
    return entry;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(cleanToken)}/getFile?file_id=${encodeURIComponent(cleanFileId)}`,
      {
        method: 'GET',
        signal: controller?.signal
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const filePath = String(data?.result?.file_path || '').trim();
    if (!data?.ok || !filePath) return null;

    const fileSize = typeof data?.result?.file_size === 'number' ? data.result.file_size : undefined;
    const isLikelyManifest = /\.(json|manifest)(\?|$)/i.test(filePath);
    const encodedPath = filePath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const expiresAt = Date.now() + 25 * 60 * 1000;
    const entry = {
      directUrl: `https://api.telegram.org/file/bot${cleanToken}/${encodedPath}`,
      filePath,
      fileSize,
      isLikelyManifest,
      expiresAt
    };
    directTelegramUrlCache.set(cacheKey, entry);
    void setCachedResolvedUrlSqlite({
      cacheKey: `tg:${cacheKey}`,
      storageType: 'telegram',
      resolvedUrl: entry.directUrl,
      filePath: entry.filePath,
      fileSize: entry.fileSize,
      isManifest: entry.isLikelyManifest,
      expiresAt,
    });
    return entry;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

