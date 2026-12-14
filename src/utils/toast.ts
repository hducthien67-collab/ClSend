import {
  isChatMessageNotificationEnabled,
  isFileTransferNotificationEnabled,
  isWebAlertNotificationEnabled,
} from './notificationPrefs';
import { playShieldAlertSound } from './sound';

type ToastListener = (text: string, type?: 'success' | 'error' | 'info') => void;
let listener: ToastListener | null = null;

export interface ToastDispatchOptions {
  category?: 'transfer' | 'chat' | 'alert' | 'system';
  force?: boolean;
}

export function registerToastListener(cb: ToastListener) {
  listener = cb;
  return () => {
    if (listener === cb) listener = null;
  };
}

export function showGlobalToast(
  text: string,
  type: 'success' | 'error' | 'info' = 'success',
  options?: ToastDispatchOptions
) {
  if (!options?.force) {
    const category = options?.category;
    if (category === 'transfer' && !isFileTransferNotificationEnabled()) {
      return;
    }
    if (category === 'chat' && !isChatMessageNotificationEnabled()) {
      return;
    }
    if ((type === 'error' || category === 'alert') && !isWebAlertNotificationEnabled()) {
      return;
    }
  }
  if (type === 'error') {
    playShieldAlertSound();
  }
  if (listener) {
    listener(text, type);
  }
}
