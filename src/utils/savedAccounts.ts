import { AppUser, AuthProviderType, UserDevice } from '../types';
import { sanitizeSocialAvatarUrl } from './authHelper';

export interface SavedAccountEntry {
  uid: string;
  displayName: string;
  username?: string;
  email?: string | null;
  linkedEmail?: string | null;
  phone?: string | null;
  linkedPhone?: string | null;
  photoURL?: string | null;
  avatarColor?: string;
  authProvider?: AuthProviderType;
  deviceName?: string;
  linkedUids?: string[];
  googleUid?: string;
  facebookUid?: string;
  githubUid?: string;
  addedAt: string;
  lastUsedAt: string;
}

const STORAGE_KEY = 'cloudsend_saved_accounts_v1';
const MAX_SAVED_ACCOUNTS = 12;

export function readSavedAccounts(): SavedAccountEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedAccountEntry => Boolean(item && typeof item.uid === 'string' && item.uid.trim()))
      .map((item) => ({
        ...item,
        photoURL: sanitizeSocialAvatarUrl(item.photoURL) || null,
      }))
      .sort((a, b) => new Date(b.lastUsedAt || 0).getTime() - new Date(a.lastUsedAt || 0).getTime());
  } catch {
    return [];
  }
}

export function writeSavedAccounts(list: SavedAccountEntry[]): SavedAccountEntry[] {
  if (typeof window === 'undefined') return list;
  const dedupedMap = new Map<string, SavedAccountEntry>();
  for (const item of list) {
    if (!item?.uid) continue;
    const prev = dedupedMap.get(item.uid);
    if (!prev || new Date(item.lastUsedAt || 0).getTime() >= new Date(prev.lastUsedAt || 0).getTime()) {
      dedupedMap.set(item.uid, {
        ...item,
        photoURL: sanitizeSocialAvatarUrl(item.photoURL) || null,
      });
    }
  }
  const normalized = Array.from(dedupedMap.values())
    .sort((a, b) => new Date(b.lastUsedAt || 0).getTime() - new Date(a.lastUsedAt || 0).getTime())
    .slice(0, MAX_SAVED_ACCOUNTS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function upsertSavedAccountFromSession(
  user: AppUser,
  profile?: UserDevice | null
): SavedAccountEntry[] {
  if (!user?.uid) return readSavedAccounts();
  const existing = readSavedAccounts();
  const prev = existing.find((item) => item.uid === user.uid);
  const nowIso = new Date().toISOString();

  const resolvedPhoto =
    sanitizeSocialAvatarUrl(
      profile?.customAvatarUrl || profile?.avatarUrl || profile?.photoURL || user.photoURL
    ) ||
    prev?.photoURL ||
    null;

  const entry: SavedAccountEntry = {
    uid: user.uid,
    displayName:
      profile?.displayName?.trim() ||
      user.displayName?.trim() ||
      profile?.username ||
      user.email?.split('@')[0] ||
      'ClSend User',
    username: profile?.username || prev?.username,
    email: user.email || profile?.email || prev?.email || null,
    linkedEmail: profile?.linkedEmail || user.linkedEmail || prev?.linkedEmail || null,
    phone: profile?.phone || profile?.linkedPhone || user.phone || prev?.phone || null,
    linkedPhone: profile?.linkedPhone || user.linkedPhone || prev?.linkedPhone || null,
    photoURL: resolvedPhoto,
    avatarColor: profile?.avatarColor || prev?.avatarColor || '#10B981',
    authProvider: profile?.authProvider || user.authProvider || prev?.authProvider || 'account',
    deviceName: profile?.deviceName || prev?.deviceName,
    linkedUids: user.linkedUids || profile?.linkedUids || prev?.linkedUids,
    googleUid: user.googleUid || profile?.googleUid || prev?.googleUid,
    facebookUid: user.facebookUid || profile?.facebookUid || prev?.facebookUid,
    githubUid: user.githubUid || profile?.githubUid || prev?.githubUid,
    addedAt: prev?.addedAt || nowIso,
    lastUsedAt: nowIso,
  };

  const next = [entry, ...existing.filter((item) => item.uid !== user.uid)];
  return writeSavedAccounts(next);
}

export function removeSavedAccountByUid(uid: string): SavedAccountEntry[] {
  const existing = readSavedAccounts();
  const filtered = existing.filter((item) => item.uid !== uid);
  return writeSavedAccounts(filtered);
}
