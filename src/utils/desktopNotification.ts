/**
 * ClSend Desktop Notification Utility
 * 
 * Supports both:
 * 1. Native Electron IPC notifications (when running inside Electron .exe)
 * 2. Web / PWA Desktop OS notifications (using browser Notification API)
 */

import { pickActiveLang } from '../context/LanguageContext';
import {
  isChatMessageNotificationEnabled,
  isFileTransferNotificationEnabled,
} from './notificationPrefs';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: Record<string, unknown>;
    ClSendPlatform?: {
      isTauri: boolean;
      environment: 'tauri' | 'web';
      ensureLocalStorage: () => Promise<unknown>;
      saveMessage: (msg: Record<string, unknown>) => Promise<unknown>;
      getMessages: () => Promise<unknown[]>;
      saveVideo: (fileName: string, blobOrBytes: Blob | Uint8Array | ArrayBuffer) => Promise<unknown>;
      notify: (title: string, body: string) => Promise<unknown>;
    };
    electronAPI?: {
      isElectron?: boolean;
      sendNotification?: (title: string, body: string) => void;
      focusWindow?: () => void;
      minimize?: () => void;
      maximize?: () => void;
      close?: () => void;
    };
  }
}

/**
 * Checks if running inside native Tauri v2 desktop wrapper
 */
export function isTauriApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

/**
 * Checks if running inside native Electron IPC bridge (/electron/preload.cjs)
 */
function hasElectronBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
}

/**
 * Checks if running inside native Electron / Nativefier desktop app wrapper
 */
export function isElectronApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (hasElectronBridge()) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return /\bElectron\/\d+/i.test(ua);
}

/**
 * Checks if running in standalone PWA mode on desktop/mobile
 */
export function isPwaStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
}

/**
 * Checks if running inside any installed desktop/standalone app (Electron, Nativefier, Tauri, or PWA)
 */
export function isDesktopOrStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return isElectronApp() || isTauriApp() || isPwaStandalone() || params.get('desktop') === '1';
}

const DESKTOP_NOTIFY_ENABLED_KEY = 'clsend_desktop_notify_enabled';
const NOTIFY_BANNER_DISMISSED_KEY = 'clsend_notify_banner_dismissed';
export const DESKTOP_NOTIFY_CHANGE_EVENT = 'clsend-desktop-notify-changed';

const notifiedDesktopMessageIds = new Set<string>();

export function hasNotifiedDesktopMessage(messageId?: string): boolean {
  if (!messageId) return false;
  return notifiedDesktopMessageIds.has(messageId);
}

export function markNotifiedDesktopMessage(messageId?: string): void {
  if (!messageId) return;
  notifiedDesktopMessageIds.add(messageId);
  if (notifiedDesktopMessageIds.size > 400) {
    const first = notifiedDesktopMessageIds.values().next().value;
    if (first) notifiedDesktopMessageIds.delete(first);
  }
}

export function isDesktopNotificationsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(DESKTOP_NOTIFY_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setDesktopNotificationsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DESKTOP_NOTIFY_ENABLED_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent(DESKTOP_NOTIFY_CHANGE_EVENT, { detail: { enabled } }));
  } catch {
    // ignore storage errors
  }
}

export function isNotificationBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(NOTIFY_BANNER_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function dismissNotificationBanner(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(NOTIFY_BANNER_DISMISSED_KEY, 'true');
    window.dispatchEvent(new CustomEvent(DESKTOP_NOTIFY_CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export type DesktopNotificationPermissionState = NotificationPermission | 'unsupported' | 'electron';

export function getDesktopNotificationPermission(): DesktopNotificationPermissionState {
  if (typeof window === 'undefined') return 'unsupported';
  if ((isElectronApp() && hasElectronBridge()) || isTauriApp()) return 'electron';
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/**
 * Requests desktop notification permission from user
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined') return 'denied';

  // If in custom Electron IPC or Tauri native wrapper, permission is granted natively
  if (hasElectronBridge() || isTauriApp()) {
    setDesktopNotificationsEnabled(true);
    return 'granted';
  }

  if (!('Notification' in window)) {
    return 'denied';
  }

  if (Notification.permission === 'granted') {
    setDesktopNotificationsEnabled(true);
    window.dispatchEvent(new CustomEvent(DESKTOP_NOTIFY_CHANGE_EVENT));
    return 'granted';
  }

  if (Notification.permission !== 'denied') {
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        setDesktopNotificationsEnabled(true);
      }
      window.dispatchEvent(new CustomEvent(DESKTOP_NOTIFY_CHANGE_EVENT));
      return result;
    } catch {
      return 'denied';
    }
  }

  return Notification.permission;
}

async function showWebOrSwNotification(
  title: string,
  body: string,
  tag: string,
  onClick?: () => void
) {
  const icon = '/pwa-192x192.png';
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    icon,
    badge: '/pwa-192x192.png',
    tag,
    renotify: true,
    silent: false,
    vibrate: [160, 70, 160],
    data: { url: typeof window !== 'undefined' ? window.location.href : '/' },
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active) {
        await reg.showNotification(title, options);
        return;
      }
    } catch {
      // Fallback to Notification constructor below
    }
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus error
      }
      if (onClick) {
        onClick();
      }
      notification.close();
    };
  } catch {
    // Final fallback if Notification constructor is blocked on mobile browser
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ])
        .then((reg) => {
          if (reg && 'showNotification' in reg) {
            return reg.showNotification(title, options);
          }
        })
        .catch((swErr) => console.warn('ServiceWorker notification fallback error:', swErr));
    }
  }
}

/**
 * Dispatches a native desktop notification for incoming chat messages
 */
export function sendDesktopMessageNotification({
  senderName,
  text,
  roomName,
  roomId,
  messageId,
  isDirect,
  category = 'chat',
  force = false,
  onClick,
}: {
  senderName: string;
  text: string;
  roomName?: string;
  roomId?: string;
  messageId?: string;
  isDirect?: boolean;
  category?: 'chat' | 'transfer';
  force?: boolean;
  onClick?: () => void;
}) {
  if (typeof window === 'undefined') return;
  if (!isDesktopNotificationsEnabled()) return;
  if (!force) {
    if (category === 'transfer' && !isFileTransferNotificationEnabled()) return;
    if (category === 'chat' && !isChatMessageNotificationEnabled()) return;
  }

  if (messageId) {
    if (hasNotifiedDesktopMessage(messageId)) return;
    markNotifiedDesktopMessage(messageId);
  }

  const cleanSender = (senderName || pickActiveLang('Người dùng', 'User', '用户')).trim();
  const title =
    roomName && !isDirect
      ? `${cleanSender} • ${roomName}`
      : pickActiveLang(
          'Tin nhắn mới từ {sender}',
          'New message from {sender}',
          '来自 {sender} 的新消息'
        ).replace('{sender}', cleanSender);

  const trimmedText = (text || '').trim();
  const body =
    trimmedText.length > 180
      ? `${trimmedText.slice(0, 177)}...`
      : trimmedText || pickActiveLang('Đã gửi một tin nhắn mới cho bạn', 'Sent you a new message', '给你发送了一条新消息');

  // 1. Tauri Native OS Notification
  if (isTauriApp() && window.ClSendPlatform?.notify) {
    void window.ClSendPlatform.notify(title, body);
    return;
  }

  // 2. Electron Native Notification
  if (isElectronApp() && window.electronAPI?.sendNotification) {
    try {
      window.electronAPI.sendNotification(title, body);
    } catch (err) {
      console.warn('Electron notification error:', err);
    }
    return;
  }

  // 3. Browser / PWA OS Notification
  if ('Notification' in window && Notification.permission === 'granted') {
    const tag = `clsend-msg-${roomId || 'chat'}-${messageId || Date.now()}`;
    showWebOrSwNotification(title, body, tag, onClick);
  }
}

/**
 * Dispatches a native desktop notification for incoming file transfers
 */
export function sendDesktopFileNotification({
  fileName,
  fileSize,
  senderName,
  force = false,
  onClick,
}: {
  fileName: string;
  fileSize?: string;
  senderName?: string;
  force?: boolean;
  onClick?: () => void;
}) {
  if (typeof window === 'undefined') return;
  if (!isDesktopNotificationsEnabled()) return;
  if (!force && !isFileTransferNotificationEnabled()) return;

  const sender = senderName
    ? pickActiveLang('từ {sender}', 'from {sender}', '来自 {sender}').replace('{sender}', senderName)
    : '';
  const size = fileSize ? ` (${fileSize})` : '';
  const title = pickActiveLang('ClSend - Nhận tệp mới', 'ClSend - New File Received', 'ClSend - 收到新文件');
  const body = (sender
    ? pickActiveLang(
        'Tệp "{name}"{size} sẵn sàng tải về {sender}',
        'File "{name}"{size} is ready to download {sender}',
        '文件 "{name}"{size} 已可下载 ({sender})'
      )
        .replace('{name}', fileName)
        .replace('{size}', size)
        .replace('{sender}', sender)
    : pickActiveLang(
        'Tệp "{name}"{size} sẵn sàng tải về',
        'File "{name}"{size} is ready to download',
        '文件 "{name}"{size} 已可下载'
      )
        .replace('{name}', fileName)
        .replace('{size}', size)
  ).trim();

  if (isTauriApp() && window.ClSendPlatform?.notify) {
    void window.ClSendPlatform.notify(title, body);
    return;
  }

  if (isElectronApp() && window.electronAPI?.sendNotification) {
    try {
      window.electronAPI.sendNotification(title, body);
    } catch (err) {
      console.warn('Electron notification error:', err);
    }
    return;
  }

  if ('Notification' in window && Notification.permission === 'granted') {
    showWebOrSwNotification(title, body, `clsend-file-${Date.now()}`, onClick);
  }
}
