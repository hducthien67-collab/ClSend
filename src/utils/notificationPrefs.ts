export interface NotificationPreferences {
  fileTransfer: boolean;
  chatMessages: boolean;
  webAlerts: boolean;
}

function readInitialNotificationPrefs(): NotificationPreferences {
  const defaults: NotificationPreferences = {
    fileTransfer: true,
    chatMessages: true,
    webAlerts: true,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem('cloudsend_settings');
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      fileTransfer: parsed?.notifyFileTransfer !== false,
      chatMessages: parsed?.notifyChatMessages !== false,
      webAlerts: parsed?.notifyWebAlerts !== false,
    };
  } catch {
    return defaults;
  }
}

let currentNotificationPrefs: NotificationPreferences = readInitialNotificationPrefs();

export function setNotificationPreferences(prefs: Partial<NotificationPreferences>): void {
  currentNotificationPrefs = {
    ...currentNotificationPrefs,
    ...(typeof prefs.fileTransfer === 'boolean' ? { fileTransfer: prefs.fileTransfer } : {}),
    ...(typeof prefs.chatMessages === 'boolean' ? { chatMessages: prefs.chatMessages } : {}),
    ...(typeof prefs.webAlerts === 'boolean' ? { webAlerts: prefs.webAlerts } : {}),
  };
}

export function getNotificationPreferences(): NotificationPreferences {
  return { ...currentNotificationPrefs };
}

export function isFileTransferNotificationEnabled(): boolean {
  return currentNotificationPrefs.fileTransfer;
}

export function isChatMessageNotificationEnabled(): boolean {
  return currentNotificationPrefs.chatMessages;
}

export function isWebAlertNotificationEnabled(): boolean {
  return currentNotificationPrefs.webAlerts;
}
