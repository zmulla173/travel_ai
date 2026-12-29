import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { generateSafeId, isValidId, sanitizeText } from '../../lib/validation';
import { NotificationType, UserNotification, UserProfile } from '../../types/account';

export const NOTIFICATION_LIMITS = {
  titleMax: 120,
  messageMax: 500,
} as const;

export function extractMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

function sortNewestFirst(items: UserNotification[]): UserNotification[] {
  return [...items].sort((a, b) => extractMillis(b.createdAt) - extractMillis(a.createdAt));
}

export async function listNotifications(uid: string): Promise<UserNotification[]> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = `users/${uid}/notifications`;
  try {
    const q = query(
      collection(db, 'users', uid, 'notifications'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ ...(d.data() as UserNotification), id: d.id }));
    return sortNewestFirst(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: UserNotification[]) => void,
  onError: (err: unknown) => void,
): Unsubscribe {
  if (!isValidId(uid)) {
    onError(new Error('Invalid user ID.'));
    return () => {};
  }
  const path = `users/${uid}/notifications`;
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    where('ownerId', '==', uid),
    limit(30),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as UserNotification), id: d.id }));
      onData(sortNewestFirst(list));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export async function markOneNotificationRead(uid: string, notificationId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(notificationId)) throw new Error('Invalid ID.');
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(
  uid: string,
  unreadIds: string[],
): Promise<void> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const validIds = unreadIds.filter((id) => isValidId(id)).slice(0, 50);
  if (validIds.length === 0) return;

  const path = `users/${uid}/notifications`;
  try {
    const batch = writeBatch(db);
    validIds.forEach((id) => {
      batch.update(doc(db, 'users', uid, 'notifications', id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserNotification(uid: string, notificationId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(notificationId)) throw new Error('Invalid ID.');
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Admin helpers ----

export async function listRegisteredUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => u.accountType === 'registered' && u.emailVerified === true)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendNotificationAdmin(input: {
  targetUid: string;
  title: string;
  message: string;
  type: NotificationType;
}): Promise<UserNotification> {
  if (!isValidId(input.targetUid)) throw new Error('Invalid target user ID.');
  const title = sanitizeText(input.title, NOTIFICATION_LIMITS.titleMax);
  const message = sanitizeText(input.message, NOTIFICATION_LIMITS.messageMax);
  if (!title) throw new Error('Notification title is required.');
  if (!message) throw new Error('Notification message is required.');

  const id = generateSafeId('notif');
  const path = `users/${input.targetUid}/notifications/${id}`;
  const payload = {
    id,
    ownerId: input.targetUid,
    title,
    message,
    type: input.type,
    read: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'users', input.targetUid, 'notifications', id);
    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.exists() ? (created.data() as UserNotification) : (payload as UserNotification);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function broadcastNotificationAdmin(input: {
  targetUids: string[];
  title: string;
  message: string;
  type: NotificationType;
}): Promise<number> {
  const title = sanitizeText(input.title, NOTIFICATION_LIMITS.titleMax);
  const message = sanitizeText(input.message, NOTIFICATION_LIMITS.messageMax);
  if (!title) throw new Error('Notification title is required.');
  if (!message) throw new Error('Notification message is required.');

  const uids = Array.from(new Set(input.targetUids.filter((id) => isValidId(id)))).slice(0, 50);
  if (uids.length === 0) throw new Error('No registered recipients selected.');

  const path = 'users/*/notifications';
  try {
    const batch = writeBatch(db);
    uids.forEach((uid) => {
      const id = generateSafeId('notif');
      batch.set(doc(db, 'users', uid, 'notifications', id), {
        id,
        ownerId: uid,
        title,
        message,
        type: input.type,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return uids.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
