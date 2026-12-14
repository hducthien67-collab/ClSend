import { extractRoomFilesFromMessages, extractRoomLinksFromMessages, resolveDirectPeer } from '../../utils/chatPreferences';

export type DetailsSubView =
  | 'overview'
  | 'media'
  | 'files'
  | 'links'
  | 'members'
  | 'reminders'
  | 'mutual_groups'
  | 'edit_group'
  | 'translate';

export const AUTO_DELETE_OPTIONS = [
  { seconds: 0, vi: 'Không bao giờ', en: 'Never', zh: '从不' },
  { seconds: 86400, vi: '24 giờ', en: '24 hours', zh: '24 小时' },
  { seconds: 604800, vi: '7 ngày', en: '7 days', zh: '7 天' },
  { seconds: 2592000, vi: '30 ngày', en: '30 days', zh: '30 天' },
] as const;

export interface CombinedMediaItem {
  kind: 'image' | 'video';
  id: string;
  url: string;
  backupSrc?: string;
  downloadUrl?: string;
  poster?: string | null;
  name: string;
  isGif?: boolean;
  size?: number;
  sender: string;
  senderAvatar?: string | null;
  time: string;
  timeMs: number;
}

export type ExtractedRoomFile = ReturnType<typeof extractRoomFilesFromMessages>[number];
export type ExtractedRoomLink = ReturnType<typeof extractRoomLinksFromMessages>[number];
export type ResolvedDmPeer = NonNullable<ReturnType<typeof resolveDirectPeer>>;

export const compressGroupAvatarImage = (file: File): Promise<string> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const raw = ev.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDim = 400;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
};
