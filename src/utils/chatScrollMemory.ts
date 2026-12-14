import { ChatMessage } from '../types';

export interface RoomScrollSnapshot {
  mode: 'bottom' | 'anchored';
  anchorMessageId: string | null;
  anchorOffsetTop: number;
  scrollTop: number;
  distanceFromBottom: number;
  updatedAt: number;
}

export interface RoomMemoryEntry extends RoomScrollSnapshot {
  olderMessages?: ChatMessage[];
  hasMoreOlder?: boolean;
  olderCursorDoc?: any;
  hasLoadedOlder?: boolean;
}

const STORAGE_PREFIX = 'clsend_scroll_mem_v1_';
const MAX_MEMORY_ENTRIES = 36;
const memoryStore = new Map<string, RoomMemoryEntry>();

function makeKey(scope: 'desktop' | 'mobile', roomId: string): string {
  return `${scope}:${roomId}`;
}

export function getRoomScrollMemory(scope: 'desktop' | 'mobile', roomId: string): RoomMemoryEntry | null {
  if (!roomId) return null;
  const key = makeKey(scope, roomId);
  const mem = memoryStore.get(key);
  if (mem) {
    // Refresh LRU position
    memoryStore.delete(key);
    memoryStore.set(key, mem);
    return mem;
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomScrollSnapshot;
    if (parsed && (parsed.mode === 'bottom' || parsed.mode === 'anchored')) {
      const entry: RoomMemoryEntry = { ...parsed };
      memoryStore.set(key, entry);
      return entry;
    }
  } catch {}
  return null;
}

export function setRoomScrollMemory(
  scope: 'desktop' | 'mobile',
  roomId: string,
  update: Partial<RoomMemoryEntry> & { mode: 'bottom' | 'anchored' }
): void {
  if (!roomId) return;
  const key = makeKey(scope, roomId);
  const prev = memoryStore.get(key);
  const next: RoomMemoryEntry = {
    anchorMessageId: update.anchorMessageId ?? prev?.anchorMessageId ?? null,
    anchorOffsetTop: update.anchorOffsetTop ?? prev?.anchorOffsetTop ?? 0,
    scrollTop: update.scrollTop ?? prev?.scrollTop ?? 0,
    distanceFromBottom: update.distanceFromBottom ?? prev?.distanceFromBottom ?? 0,
    updatedAt: update.updatedAt ?? Date.now(),
    olderMessages: update.olderMessages !== undefined ? update.olderMessages : prev?.olderMessages,
    hasMoreOlder: update.hasMoreOlder !== undefined ? update.hasMoreOlder : prev?.hasMoreOlder,
    olderCursorDoc: update.olderCursorDoc !== undefined ? update.olderCursorDoc : prev?.olderCursorDoc,
    hasLoadedOlder: update.hasLoadedOlder !== undefined ? update.hasLoadedOlder : prev?.hasLoadedOlder,
    mode: update.mode,
  };

  if (memoryStore.has(key)) {
    memoryStore.delete(key);
  } else if (memoryStore.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryStore.keys().next().value;
    if (oldest) memoryStore.delete(oldest);
  }
  memoryStore.set(key, next);

  if (typeof window === 'undefined') return;
  try {
    const persisted: RoomScrollSnapshot = {
      mode: next.mode,
      anchorMessageId: next.anchorMessageId,
      anchorOffsetTop: next.anchorOffsetTop,
      scrollTop: next.scrollTop,
      distanceFromBottom: next.distanceFromBottom,
      updatedAt: next.updatedAt,
    };
    sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(persisted));
  } catch {}
}

/**
 * Captures the exact visible message anchor inside a scroll container.
 * Uses getBoundingClientRect() relative to container top so image heights & dynamic layouts stay pixel-accurate.
 */
export function captureContainerScrollSnapshot(el: HTMLElement | null): RoomScrollSnapshot {
  const now = Date.now();
  if (!el || el.clientHeight === 0) {
    return {
      mode: 'bottom',
      anchorMessageId: null,
      anchorOffsetTop: 0,
      scrollTop: 0,
      distanceFromBottom: 0,
      updatedAt: now,
    };
  }

  const distanceFromBottom = Math.max(0, el.scrollHeight - el.scrollTop - el.clientHeight);
  // If user is at or very close to the bottom, lock to 'bottom' so room opens at newest messages
  if (distanceFromBottom <= 80 || el.scrollHeight <= el.clientHeight + 20) {
    return {
      mode: 'bottom',
      anchorMessageId: null,
      anchorOffsetTop: 0,
      scrollTop: el.scrollTop,
      distanceFromBottom,
      updatedAt: now,
    };
  }

  const containerRect = el.getBoundingClientRect();
  const msgNodes = el.querySelectorAll<HTMLElement>('[data-msg-id]');
  let anchorMessageId: string | null = null;
  let anchorOffsetTop = 0;

  for (let i = 0; i < msgNodes.length; i++) {
    const node = msgNodes[i];
    const rect = node.getBoundingClientRect();
    const relTop = rect.top - containerRect.top;
    const relBottom = rect.bottom - containerRect.top;
    if (relBottom > 8) {
      anchorMessageId = node.getAttribute('data-msg-id');
      anchorOffsetTop = Math.round(relTop);
      break;
    }
  }

  return {
    mode: 'anchored',
    anchorMessageId,
    anchorOffsetTop,
    scrollTop: Math.round(el.scrollTop),
    distanceFromBottom: Math.round(distanceFromBottom),
    updatedAt: now,
  };
}

/**
 * Applies a saved scroll snapshot to a scroll container.
 * Returns true if anchored message was found or bottom snap succeeded.
 */
export function applyContainerScrollSnapshot(el: HTMLElement | null, snap: RoomScrollSnapshot | null): boolean {
  if (!el || el.clientHeight === 0 || el.scrollHeight === 0) return false;

  if (!snap || snap.mode === 'bottom') {
    el.scrollTop = el.scrollHeight;
    return true;
  }

  if (snap.anchorMessageId) {
    const msgNodes = el.querySelectorAll<HTMLElement>('[data-msg-id]');
    for (let i = 0; i < msgNodes.length; i++) {
      const node = msgNodes[i];
      if (node.getAttribute('data-msg-id') === snap.anchorMessageId) {
        const containerRect = el.getBoundingClientRect();
        const nodeRect = node.getBoundingClientRect();
        const currentRelTop = nodeRect.top - containerRect.top;
        const delta = currentRelTop - snap.anchorOffsetTop;
        el.scrollTop = Math.max(0, el.scrollTop + delta);
        return true;
      }
    }
  }

  // Fallback only if distanceFromBottom still fits comfortably inside currently loaded scrollHeight;
  // otherwise snap to bottom rather than clamping to scrollTop = 0 (oldest message).
  const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
  if (snap.distanceFromBottom > 0 && maxScrollTop > snap.distanceFromBottom + 40) {
    el.scrollTop = maxScrollTop - snap.distanceFromBottom;
    return true;
  }
  el.scrollTop = el.scrollHeight;
  return true;
}
