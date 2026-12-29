import { User } from 'firebase/auth';
import {
  DocumentData,
  Query,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  LIMITS,
  generateSafeId,
  isSafeImageUrl,
  isValidId,
  isValidSlug,
  sanitizeText,
  slugifyDestination,
  validateDisplayName,
  validateMemoryInput,
} from '../../lib/validation';
import {
  MemoryCategory,
  SupportedCurrency,
  SupportedLanguage,
  UserFavorite,
  UserMemory,
  UserNotification,
  UserProfile,
} from '../../types/account';

const DEFAULT_LANGUAGE: SupportedLanguage = 'en';
const DEFAULT_CURRENCY: SupportedCurrency = 'INR';

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile | null> {
  if (!isValidId(user.uid)) throw new Error('Invalid user ID.');
  const path = `users/${user.uid}`;

  // Do not attempt Firestore writes for unverified email/password accounts (rules strictly deny)
  if (!user.isAnonymous && !user.emailVerified) {
    return null;
  }

  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const fallbackName = user.isAnonymous ? 'Guest Traveller' : (user.email?.split('@')[0] || 'Traveller');
    const cleanName = sanitizeText(user.displayName || fallbackName, LIMITS.displayNameMax) || 'Traveller';

    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName: cleanName,
      email: user.isAnonymous ? '' : (user.email || '').slice(0, LIMITS.emailMax),
      role: user.isAnonymous ? 'guest' : 'registered',
      accountType: user.isAnonymous ? 'guest' : 'registered',
      language: DEFAULT_LANGUAGE,
      currency: DEFAULT_CURRENCY,
      memoryEnabled: !user.isAnonymous,
      emailVerified: user.isAnonymous ? false : true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (user.photoURL && isSafeImageUrl(user.photoURL)) {
      payload.photoURL = user.photoURL.trim().slice(0, LIMITS.photoURLMax);
    }

    await setDoc(ref, payload);
    const created = await getDoc(ref);
    return created.exists() ? (created.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: {
    displayName: string;
    language: SupportedLanguage;
    currency: SupportedCurrency;
    memoryEnabled: boolean;
  },
): Promise<void> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const nameError = validateDisplayName(updates.displayName);
  if (nameError) throw new Error(nameError);

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: sanitizeText(updates.displayName, LIMITS.displayNameMax),
      language: updates.language,
      currency: updates.currency,
      memoryEnabled: updates.memoryEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserLanguage(
  uid: string,
  language: SupportedLanguage,
): Promise<void> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      language,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function cleanSafeSlugList(items: string[], maxItems: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const s = (raw || '').trim().toLowerCase().slice(0, 120);
    if (!s || !isValidSlug(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

export async function updateUserActivity(
  uid: string,
  updates: {
    interests?: string[];
    interestsPrompted?: boolean;
    historyEnabled?: boolean;
    viewedPlaces?: string[];
    visitedPlaces?: string[];
  },
): Promise<void> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.interests !== undefined) {
    payload.interests = cleanSafeSlugList(updates.interests, 12);
  }
  if (updates.interestsPrompted !== undefined) {
    payload.interestsPrompted = Boolean(updates.interestsPrompted);
  }
  if (updates.historyEnabled !== undefined) {
    payload.historyEnabled = Boolean(updates.historyEnabled);
  }
  if (updates.viewedPlaces !== undefined) {
    payload.viewedPlaces = cleanSafeSlugList(updates.viewedPlaces, 30);
  }
  if (updates.visitedPlaces !== undefined) {
    payload.visitedPlaces = cleanSafeSlugList(updates.visitedPlaces, 50);
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (user.isAnonymous || !user.emailVerified) return false;
  if (user.email === 'zm301556@gmail.com') return true;
  if (!isValidId(user.uid)) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ---- Travel Memory (registered verified users only) ----
export async function listUserMemory(uid: string): Promise<UserMemory[]> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = `users/${uid}/memory`;
  try {
    const q = query(
      collection(db, 'users', uid, 'memory'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserMemory);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addUserMemory(
  uid: string,
  input: { category: MemoryCategory; key: string; value: string },
): Promise<UserMemory> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const validationError = validateMemoryInput(input.key, input.value);
  if (validationError) throw new Error(validationError);

  const id = generateSafeId('mem');
  const path = `users/${uid}/memory/${id}`;
  const payload = {
    id,
    ownerId: uid,
    category: input.category,
    key: sanitizeText(input.key, LIMITS.memoryKeyMax),
    value: sanitizeText(input.value, LIMITS.memoryValueMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'users', uid, 'memory', id);
    await setDoc(ref, payload);
    const snap = await getDoc(ref);
    return snap.data() as UserMemory;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserMemory(uid: string, memoryId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(memoryId)) throw new Error('Invalid ID.');
  const path = `users/${uid}/memory/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memory', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Favorites (registered verified users only) ----
export async function listUserFavorites(uid: string): Promise<UserFavorite[]> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = `users/${uid}/favorites`;
  try {
    const q = query(
      collection(db, 'users', uid, 'favorites'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserFavorite);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserFavorite(
  uid: string,
  destination: { name: string; region: string },
): Promise<UserFavorite> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const slug = slugifyDestination(destination.name);
  if (!isValidSlug(slug)) throw new Error('Invalid destination identifier.');

  const path = `users/${uid}/favorites/${slug}`;
  const payload = {
    id: slug,
    ownerId: uid,
    destinationSlug: slug,
    destinationName: sanitizeText(destination.name, LIMITS.destinationNameMax),
    region: sanitizeText(destination.region, LIMITS.regionMax),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'users', uid, 'favorites', slug);
    await setDoc(ref, payload);
    const snap = await getDoc(ref);
    return snap.data() as UserFavorite;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeUserFavorite(uid: string, favoriteId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(favoriteId)) throw new Error('Invalid ID.');
  const path = `users/${uid}/favorites/${favoriteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'favorites', favoriteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Notifications (registered verified users only) ----
export async function listUserNotifications(uid: string): Promise<UserNotification[]> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = `users/${uid}/notifications`;
  try {
    const q = query(
      collection(db, 'users', uid, 'notifications'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserNotification);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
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

async function deleteQueryInBatches(buildQuery: () => Query<DocumentData>): Promise<void> {
  for (let pass = 0; pass < 50; pass += 1) {
    const snap = await getDocs(buildQuery());
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
  }
}

// ---- Account Deletion (removes all user-owned data, subcollections, chats, trips, shares, groups, and profile) ----
export async function deleteUserFirestoreData(
  uid: string,
  options?: { isRegistered?: boolean },
): Promise<void> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const subcollections = ['memory', 'favorites', 'notifications', 'documents'] as const;

  try {
    if (options?.isRegistered) {
      for (const sub of subcollections) {
        await deleteQueryInBatches(() =>
          query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(100)),
        );
      }

      // Delete owned chat sessions and their messages subcollections
      for (let pass = 0; pass < 50; pass += 1) {
        const chatsSnap = await getDocs(
          query(collection(db, 'chats'), where('ownerId', '==', uid), limit(30)),
        );
        if (chatsSnap.empty) break;
        for (const chatDoc of chatsSnap.docs) {
          await deleteQueryInBatches(() =>
            query(
              collection(db, 'chats', chatDoc.id, 'messages'),
              where('ownerId', '==', uid),
              limit(100),
            ),
          );
          await deleteDoc(chatDoc.ref);
        }
      }

      // Delete owned trips, their versions subcollections, and active share snapshots
      for (let pass = 0; pass < 50; pass += 1) {
        const tripsSnap = await getDocs(
          query(collection(db, 'trips'), where('ownerId', '==', uid), limit(30)),
        );
        if (tripsSnap.empty) break;
        for (const tripDoc of tripsSnap.docs) {
          const tripData = tripDoc.data() as { shareToken?: unknown };
          if (
            typeof tripData.shareToken === 'string' &&
            tripData.shareToken.length >= 24 &&
            tripData.shareToken.length <= 128 &&
            /^[a-zA-Z0-9_\-]+$/.test(tripData.shareToken)
          ) {
            await deleteDoc(doc(db, 'shares', tripData.shareToken)).catch(() => undefined);
          }
          await deleteQueryInBatches(() =>
            query(
              collection(db, 'trips', tripDoc.id, 'versions'),
              where('ownerId', '==', uid),
              limit(50),
            ),
          );
          await deleteDoc(tripDoc.ref);
        }
      }

      // Delete owned groups and their expenses subcollections (list requires memberUids array-contains)
      const groupsSnap = await getDocs(
        query(collection(db, 'groups'), where('memberUids', 'array-contains', uid), limit(50)),
      );
      for (const groupDoc of groupsSnap.docs) {
        const data = groupDoc.data() as { ownerId?: unknown };
        if (data.ownerId === uid) {
          await deleteQueryInBatches(() =>
            query(collection(db, 'groups', groupDoc.id, 'expenses'), limit(100)),
          );
          await deleteDoc(groupDoc.ref);
        }
      }
    }

    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
