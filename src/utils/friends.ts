import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  type Firestore,
} from '../supabase/firestoreCompat';
import type { ChatRoom } from '../types';

export type FriendshipStatus = 'pending' | 'accepted' | 'declined';

export interface FriendshipRecord {
  id: string;
  userIds: [string, string];
  requesterId: string;
  recipientId: string;
  status: FriendshipStatus;
  createdAt: string;
  updatedAt: string;
  acceptedAt?: string;
}

export interface FriendshipSnapshotState {
  friendships: FriendshipRecord[];
  acceptedFriendUids: Set<string>;
  incomingPending: FriendshipRecord[];
  incomingPendingUids: Set<string>;
  outgoingPendingUids: Set<string>;
  byPeerUid: Record<string, FriendshipRecord>;
}

export const VIBRANT_ROOM_COLORS = [
  '#10b981', // emerald
  '#06b6d4', // cyan
  '#0ea5e9', // sky
  '#3b82f6', // blue
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#f43f5e', // rose
  '#f59e0b', // amber
  '#14b8a6', // teal
];

export function pickRandomVibrantRoomColor(excludeColor?: string): string {
  const pool = excludeColor
    ? VIBRANT_ROOM_COLORS.filter((c) => c !== excludeColor)
    : VIBRANT_ROOM_COLORS;
  const list = pool.length > 0 ? pool : VIBRANT_ROOM_COLORS;
  return list[Math.floor(Math.random() * list.length)];
}

export function getFriendshipDocId(uidA: string, uidB: string): string {
  const pair = [uidA.trim(), uidB.trim()].sort();
  return `${pair[0]}__${pair[1]}`;
}

export function getOtherPeerUid(
  userIds: string[] | undefined,
  currentUid: string | undefined
): string {
  if (!currentUid || !Array.isArray(userIds)) return '';
  return userIds.find((id) => id && id !== currentUid) || '';
}

export function subscribeUserFriendships(
  db: Firestore,
  currentUid: string | undefined,
  onUpdate: (state: FriendshipSnapshotState) => void
): () => void {
  if (!currentUid) {
    onUpdate({
      friendships: [],
      acceptedFriendUids: new Set(),
      incomingPending: [],
      incomingPendingUids: new Set(),
      outgoingPendingUids: new Set(),
      byPeerUid: {},
    });
    return () => {};
  }

  const q = query(
    collection(db, 'friendships'),
    where('userIds', 'array-contains', currentUid)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const friendships: FriendshipRecord[] = [];
      const acceptedFriendUids = new Set<string>();
      const incomingPending: FriendshipRecord[] = [];
      const incomingPendingUids = new Set<string>();
      const outgoingPendingUids = new Set<string>();
      const byPeerUid: Record<string, FriendshipRecord> = {};

      snapshot.forEach((docSnap) => {
        const raw = docSnap.data() as Partial<FriendshipRecord>;
        const userIds = Array.isArray(raw.userIds) ? raw.userIds : [];
        const peerUid = getOtherPeerUid(userIds, currentUid);
        if (!peerUid) return;

        const record: FriendshipRecord = {
          id: docSnap.id,
          userIds: [userIds[0], userIds[1]] as [string, string],
          requesterId: raw.requesterId || '',
          recipientId: raw.recipientId || '',
          status: (raw.status as FriendshipStatus) || 'pending',
          createdAt: raw.createdAt || '',
          updatedAt: raw.updatedAt || '',
          ...(raw.acceptedAt ? { acceptedAt: raw.acceptedAt } : {}),
        };

        friendships.push(record);
        byPeerUid[peerUid] = record;

        if (record.status === 'accepted') {
          acceptedFriendUids.add(peerUid);
        } else if (record.status === 'pending') {
          if (record.recipientId === currentUid) {
            incomingPending.push(record);
            incomingPendingUids.add(peerUid);
          } else if (record.requesterId === currentUid) {
            outgoingPendingUids.add(peerUid);
          }
        }
      });

      incomingPending.sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0).getTime() -
          new Date(a.updatedAt || a.createdAt || 0).getTime()
      );

      onUpdate({
        friendships,
        acceptedFriendUids,
        incomingPending,
        incomingPendingUids,
        outgoingPendingUids,
        byPeerUid,
      });
    },
    (err) => {
      console.warn('Friendships listener notice:', err);
    }
  );
}

export async function sendFriendRequest(
  db: Firestore,
  currentUid: string,
  targetUid: string,
  existingRecord?: FriendshipRecord | null
): Promise<'accepted' | 'pending'> {
  if (!currentUid || !targetUid || currentUid === targetUid) {
    return 'pending';
  }
  const pairId = getFriendshipDocId(currentUid, targetUid);
  const nowIso = new Date().toISOString();

  // If the other user already sent us a pending request, accept immediately!
  if (
    existingRecord &&
    existingRecord.status === 'pending' &&
    existingRecord.requesterId === targetUid &&
    existingRecord.recipientId === currentUid
  ) {
    await setDoc(
      doc(db, 'friendships', pairId),
      {
        id: pairId,
        userIds: [currentUid, targetUid].sort(),
        status: 'accepted',
        acceptedAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    return 'accepted';
  }

  if (existingRecord?.status === 'accepted') {
    return 'accepted';
  }

  await setDoc(
    doc(db, 'friendships', pairId),
    {
      id: pairId,
      userIds: [currentUid, targetUid].sort(),
      requesterId: currentUid,
      recipientId: targetUid,
      status: 'pending',
      createdAt: existingRecord?.createdAt || nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
  return 'pending';
}

export async function acceptFriendRequest(
  db: Firestore,
  currentUid: string,
  peerUid: string
): Promise<void> {
  if (!currentUid || !peerUid || currentUid === peerUid) return;
  const pairId = getFriendshipDocId(currentUid, peerUid);
  const nowIso = new Date().toISOString();
  await setDoc(
    doc(db, 'friendships', pairId),
    {
      id: pairId,
      userIds: [currentUid, peerUid].sort(),
      status: 'accepted',
      acceptedAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
}

export async function declineOrCancelFriendship(
  db: Firestore,
  currentUid: string,
  peerUid: string
): Promise<void> {
  if (!currentUid || !peerUid || currentUid === peerUid) return;
  const pairId = getFriendshipDocId(currentUid, peerUid);
  const nowIso = new Date().toISOString();
  await setDoc(
    doc(db, 'friendships', pairId),
    {
      id: pairId,
      userIds: [currentUid, peerUid].sort(),
      status: 'declined',
      updatedAt: nowIso,
    },
    { merge: true }
  );
}

export function getDirectRoomPeerUid(
  room: ChatRoom | undefined,
  currentUserUid: string | undefined
): string {
  if (!room?.isDirect || !currentUserUid) return '';
  const participant = (room.dmParticipantIds || []).find((uid) => uid && uid !== currentUserUid);
  if (participant) return participant;
  const member = (room.members || []).find((m) => m.uid && m.uid !== currentUserUid);
  return member?.uid || '';
}

/**
 * Determines whether a 1-on-1 DM room belongs in the "Chờ" (Message Request / Waiting) queue.
 * - While users are NOT friends:
 *   - If the other user initiated the DM or sent the message (or sent an incoming friend request),
 *     the DM goes into "Chờ" and hides heavy message bubbles until accepted ("Kết bạn").
 */
export function isWaitingDirectRoom(params: {
  room: ChatRoom | undefined;
  currentUserUid: string | undefined;
  acceptedFriendUids: Set<string>;
  byPeerUid?: Record<string, FriendshipRecord>;
}): boolean {
  const { room, currentUserUid, acceptedFriendUids, byPeerUid } = params;
  if (!room?.isDirect || !currentUserUid) return false;
  const peerUid = getDirectRoomPeerUid(room, currentUserUid);
  if (!peerUid || acceptedFriendUids.has(peerUid)) return false;

  const friendship = byPeerUid?.[peerUid];
  if (friendship?.status === 'pending' && friendship.recipientId === currentUserUid) {
    return true;
  }

  // Incoming DM created by the other person OR where the other person sent the latest message
  const createdByOther = Boolean(room.createdBy && room.createdBy !== currentUserUid);
  const lastMsgFromOther = Boolean(room.lastMessageSenderId && room.lastMessageSenderId !== currentUserUid);
  return createdByOther || lastMsgFromOther;
}
