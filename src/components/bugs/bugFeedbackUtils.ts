import {
  BugReportCategory,
  BugReportSeverity,
  BugReportStatus,
} from '../../types';
import { detectDeviceType } from '../../utils/device';

export const APP_VERSION_TAG = 'v2.5.5';

export const STATUS_META: Record<
  BugReportStatus,
  {
    vi: string;
    en: string;
    zh: string;
    textClass: string;
    dotClass: string;
    borderClass: string;
    bgClass: string;
  }
> = {
  open: {
    vi: 'Chờ xử lý',
    en: 'Open',
    zh: '待处理',
    textClass: 'text-amber-300',
    dotClass: 'bg-amber-400',
    borderClass: 'border-amber-500/35',
    bgClass: 'bg-amber-500/10',
  },
  investigating: {
    vi: 'Đang kiểm tra',
    en: 'Investigating',
    zh: '排查中',
    textClass: 'text-sky-300',
    dotClass: 'bg-sky-400',
    borderClass: 'border-sky-500/35',
    bgClass: 'bg-sky-500/10',
  },
  in_progress: {
    vi: 'Đang sửa',
    en: 'In Progress',
    zh: '修复中',
    textClass: 'text-indigo-300',
    dotClass: 'bg-indigo-400',
    borderClass: 'border-indigo-500/35',
    bgClass: 'bg-indigo-500/10',
  },
  resolved: {
    vi: 'Đã sửa',
    en: 'Resolved',
    zh: '已修复',
    textClass: 'text-emerald-300',
    dotClass: 'bg-emerald-400',
    borderClass: 'border-emerald-500/35',
    bgClass: 'bg-emerald-500/10',
  },
  wontfix: {
    vi: 'Không thể tái hiện',
    en: "Can't Reproduce",
    zh: '无法复现',
    textClass: 'text-slate-400',
    dotClass: 'bg-slate-500',
    borderClass: 'border-slate-700',
    bgClass: 'bg-slate-800/60',
  },
};

export const SEVERITY_META: Record<
  BugReportSeverity,
  { vi: string; en: string; zh: string; textClass: string }
> = {
  critical: { vi: 'Nghiêm trọng', en: 'Critical', zh: '严重', textClass: 'text-rose-400' },
  high: { vi: 'Cao', en: 'High', zh: '高', textClass: 'text-orange-400' },
  medium: { vi: 'Trung bình', en: 'Medium', zh: '中', textClass: 'text-amber-300' },
  low: { vi: 'Thấp', en: 'Low', zh: '低', textClass: 'text-slate-400' },
};

export const CATEGORY_META: Record<
  BugReportCategory,
  { vi: string; en: string; zh: string }
> = {
  transfer: { vi: 'Truyền tệp P2P/Relay', en: 'File Transfer', zh: '文件传输' },
  chat: { vi: 'Phòng Chat', en: 'Chat Room', zh: '聊天室' },
  drive: { vi: 'Cloud Drive', en: 'Cloud Drive', zh: '云盘' },
  ui: { vi: 'Giao diện & Cuộn', en: 'UI & Scrolling', zh: '界面与滚动' },
  notification: { vi: 'Thông báo', en: 'Notifications', zh: '通知' },
  performance: { vi: 'Hiệu năng', en: 'Performance', zh: '性能' },
  other: { vi: 'Khác', en: 'Other', zh: '其他' },
};

export function getShortReporterName(fullName?: string): string {
  const clean = (fullName || '').replace(/\s*\(DEV\)\s*$/i, '').trim();
  if (!clean) return 'User';
  const parts = clean.split(/\s+/);
  if (parts.length >= 3) {
    return parts.slice(-2).join(' ');
  }
  return clean;
}

export function getAvatarInitial(name?: string): string {
  const short = getShortReporterName(name);
  return (short[0] || 'U').toUpperCase();
}

export function detectClientEnvironment(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  let browser = 'Browser';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';
  else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';

  let os = 'Web';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  const deviceInfo = detectDeviceType();
  const typeLabel =
    deviceInfo === 'mobile'
      ? 'Mobile'
      : deviceInfo === 'tablet'
      ? 'Tablet'
      : deviceInfo === 'tv'
      ? 'Smart TV'
      : deviceInfo === 'laptop'
      ? 'Laptop'
      : 'Desktop';

  return `${browser} · ${os} · ${typeLabel}`;
}

export async function compressBugScreenshot(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/webp', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
