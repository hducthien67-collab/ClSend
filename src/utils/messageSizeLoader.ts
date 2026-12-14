import { ChatAttachment, ChatMessage } from '../types';
import { isGifFile, isImageFile, isVideoFile } from './fileUpload';

// Default payload budget per message window / older-history batch (2 MB)
export const MESSAGE_LOAD_BYTE_BUDGET = 2 * 1024 * 1024;

export function estimateAttachmentBytes(att: Partial<ChatAttachment>): number {
  if (typeof att.size === 'number' && att.size > 0) {
    return att.size;
  }
  if (att.data && typeof att.data === 'string' && att.data.length > 0) {
    return Math.max(512, Math.ceil(att.data.length * 0.75));
  }
  const nameOrUrl = att.name || att.url || '';
  const mime = att.type || '';
  if (isGifFile(nameOrUrl, mime)) {
    return 950 * 1024;
  }
  if (isVideoFile({ name: nameOrUrl, type: mime })) {
    return 1500 * 1024;
  }
  if (isImageFile({ name: nameOrUrl, type: mime })) {
    return 350 * 1024;
  }
  return 4 * 1024;
}

export function estimateMessagePayloadBytes(msg: Partial<ChatMessage>): number {
  let bytes = Math.max(256, Math.ceil((msg.text || '').length * 1.5));

  if (msg.translations && typeof msg.translations === 'object') {
    for (const val of Object.values(msg.translations)) {
      if (typeof val === 'string') {
        bytes += Math.ceil(val.length * 1.2);
      }
    }
  }

  if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
    for (const att of msg.attachments) {
      bytes += estimateAttachmentBytes(att);
    }
  } else if (msg.fileSize || msg.fileData || msg.fileUrl || msg.fileName) {
    bytes += estimateAttachmentBytes({
      name: msg.fileName,
      size: msg.fileSize,
      type: msg.fileType,
      data: msg.fileData,
      url: msg.fileUrl,
    });
  }

  return bytes;
}

export interface ByteSliceResult {
  visible: ChatMessage[];
  hiddenOlderCount: number;
  loadedBytes: number;
  totalBytes: number;
}

/**
 * Slices a chronologically-sorted (oldest -> newest) message list from newest
 * backward so the active window stays within `budgetBytes`.
 */
export function sliceMessagesByByteBudget(
  sortedMsgsAsc: ChatMessage[],
  budgetBytes: number = MESSAGE_LOAD_BYTE_BUDGET,
  options?: {
    alwaysIncludeIds?: Set<string>;
    minMessages?: number;
    maxMessages?: number;
  }
): ByteSliceResult {
  const total = sortedMsgsAsc.length;
  if (total === 0) {
    return { visible: [], hiddenOlderCount: 0, loadedBytes: 0, totalBytes: 0 };
  }

  const minMessages = options?.minMessages ?? 3;
  const maxMessages = options?.maxMessages ?? 40;
  const alwaysIncludeIds = options?.alwaysIncludeIds;

  let totalBytes = 0;
  const msgSizes = new Array<number>(total);
  for (let i = 0; i < total; i++) {
    const s = estimateMessagePayloadBytes(sortedMsgsAsc[i]);
    msgSizes[i] = s;
    totalBytes += s;
  }

  let earliestForcedIndex = total;
  if (alwaysIncludeIds && alwaysIncludeIds.size > 0) {
    for (let i = 0; i < total; i++) {
      if (alwaysIncludeIds.has(sortedMsgsAsc[i].id) || sortedMsgsAsc[i].id.startsWith('temp-')) {
        earliestForcedIndex = i;
        break;
      }
    }
  }

  let cutIndex = total;
  let loadedBytes = 0;
  let count = 0;

  for (let i = total - 1; i >= 0; i--) {
    const size = msgSizes[i];
    const mustInclude = count < minMessages || i >= earliestForcedIndex;

    if (!mustInclude) {
      if (count >= maxMessages) break;
      if (loadedBytes + size > budgetBytes) break;
    }

    loadedBytes += size;
    count += 1;
    cutIndex = i;
  }

  return {
    visible: sortedMsgsAsc.slice(cutIndex),
    hiddenOlderCount: cutIndex,
    loadedBytes,
    totalBytes,
  };
}

/**
 * Computes the expanded byte allowance needed to reveal the next ~`batchBudgetBytes`
 * chunk of hidden older messages from the live buffer.
 */
export function computeExpandedLiveByteAllowance(
  sortedLiveMsgsAsc: ChatMessage[],
  hiddenOlderCount: number,
  currentLoadedBytes: number,
  batchBudgetBytes: number = MESSAGE_LOAD_BYTE_BUDGET
): number {
  if (hiddenOlderCount <= 0) return currentLoadedBytes + batchBudgetBytes;

  let addedBytes = 0;
  let addedCount = 0;
  const maxPerStep = 25;

  for (let i = hiddenOlderCount - 1; i >= 0; i--) {
    const msgSize = estimateMessagePayloadBytes(sortedLiveMsgsAsc[i]);
    if (addedCount > 0 && (addedBytes + msgSize > batchBudgetBytes || addedCount >= maxPerStep)) {
      break;
    }
    addedBytes += msgSize;
    addedCount += 1;
  }

  return currentLoadedBytes + Math.max(addedBytes, 1024) + 512;
}
