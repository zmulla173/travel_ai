import { User } from 'firebase/auth';
import {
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
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { LIMITS, isValidId, sanitizeText } from '../../lib/validation';
import {
  AdminRecord,
  InviteRole,
  PRIMARY_OWNER_EMAIL,
  RoleInvite,
  UserProfile,
} from '../../types/account';

const EMAIL_ID_RE = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

export function normalizeInviteEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, LIMITS.emailMax);
}

export function isValidInviteEmail(email: string): boolean {
  const clean = normalizeInviteEmail(email);
  return clean.length >= 5 && clean.length <= LIMITS.emailMax && EMAIL_ID_RE.test(clean);
}

export function isPrimaryOwnerUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      !user.isAnonymous &&
      user.emailVerified &&
      (user.email || '').trim().toLowerCase() === PRIMARY_OWNER_EMAIL,
  );
}

export function isPrimaryOwnerEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === PRIMARY_OWNER_EMAIL;
}

export async function listAdminRecords(): Promise<AdminRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(120)));
    return snap.docs.map((d) => ({
      ...(d.data() as AdminRecord),
      uid: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function listRoleInvitesAdmin(): Promise<RoleInvite[]> {
  try {
    const snap = await getDocs(query(collection(db, 'roleInvites'), limit(120)));
    return snap.docs
      .map((d) => ({
        ...(d.data() as RoleInvite),
        email: d.id,
      }))
      .sort((a, b) => {
        const statusRank: Record<string, number> = { pending: 0, accepted: 1, revoked: 2 };
        const rankDiff = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
        if (rankDiff !== 0) return rankDiff;
        return a.email.localeCompare(b.email);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'roleInvites');
  }
}

export async function createRoleInviteAdmin(
  ownerUser: User,
  input: {
    displayName: string;
    email: string;
    role: InviteRole;
  },
): Promise<RoleInvite> {
  if (!isPrimaryOwnerUser(ownerUser)) {
    throw new Error('Only the primary owner admin can issue role invites.');
  }
  const email = normalizeInviteEmail(input.email);
  if (!isValidInviteEmail(email)) {
    throw new Error('Enter a valid email address (for example, name@example.com).');
  }
  if (isPrimaryOwnerEmail(email)) {
    throw new Error('The primary owner account already has permanent admin access.');
  }
  const displayName = sanitizeText(input.displayName, LIMITS.displayNameMax);
  if (!displayName) {
    throw new Error('Enter a display name for the invited person.');
  }
  const role: InviteRole = input.role === 'admin' ? 'admin' : 'registered';
  const path = `roleInvites/${email}`;

  try {
    const ref = doc(db, 'roleInvites', email);
    const existingSnap = await getDoc(ref);

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as RoleInvite;
      if (existingData.status === 'accepted') {
        throw new Error(
          'This email has already accepted an invite. Update their role directly in the User Accounts list below.',
        );
      }
      await updateDoc(ref, {
        displayName,
        role,
        status: 'pending',
        invitedByUid: ownerUser.uid,
        invitedByEmail: ownerUser.email || PRIMARY_OWNER_EMAIL,
        acceptedByUid: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email,
        displayName,
        role,
        status: 'pending',
        invitedByUid: ownerUser.uid,
        invitedByEmail: ownerUser.email || PRIMARY_OWNER_EMAIL,
        acceptedByUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const updatedSnap = await getDoc(ref);
    return updatedSnap.data() as RoleInvite;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already accepted')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeRoleInviteAdmin(ownerUser: User, emailRaw: string): Promise<void> {
  if (!isPrimaryOwnerUser(ownerUser)) {
    throw new Error('Only the primary owner admin can revoke role invites.');
  }
  const email = normalizeInviteEmail(emailRaw);
  if (!isValidInviteEmail(email)) throw new Error('Invalid invite email.');
  const path = `roleInvites/${email}`;
  try {
    await updateDoc(doc(db, 'roleInvites', email), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenRoleInviteAdmin(ownerUser: User, emailRaw: string): Promise<void> {
  if (!isPrimaryOwnerUser(ownerUser)) {
    throw new Error('Only the primary owner admin can re-open role invites.');
  }
  const email = normalizeInviteEmail(emailRaw);
  if (!isValidInviteEmail(email)) throw new Error('Invalid invite email.');
  const path = `roleInvites/${email}`;
  try {
    await updateDoc(doc(db, 'roleInvites', email), {
      status: 'pending',
      invitedByUid: ownerUser.uid,
      invitedByEmail: ownerUser.email || PRIMARY_OWNER_EMAIL,
      acceptedByUid: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoleInviteAdmin(emailRaw: string): Promise<void> {
  const email = normalizeInviteEmail(emailRaw);
  if (!isValidInviteEmail(email)) throw new Error('Invalid invite email.');
  const path = `roleInvites/${email}`;
  try {
    await deleteDoc(doc(db, 'roleInvites', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function promoteUserToAdmin(ownerUser: User, target: UserProfile): Promise<void> {
  if (!isPrimaryOwnerUser(ownerUser)) {
    throw new Error('Only the primary owner admin can promote users to admin.');
  }
  if (!isValidId(target.uid)) throw new Error('Invalid user ID.');
  if (target.accountType !== 'registered' || !target.emailVerified) {
    throw new Error('Only verified registered accounts can be promoted to admin.');
  }
  if (isPrimaryOwnerEmail(target.email)) {
    throw new Error('The primary owner account is already an admin.');
  }

  const adminRef = doc(db, 'admins', target.uid);
  const userRef = doc(db, 'users', target.uid);

  try {
    const existingAdmin = await getDoc(adminRef);
    const batch = writeBatch(db);
    if (!existingAdmin.exists()) {
      batch.set(adminRef, {
        uid: target.uid,
        email: (target.email || '').trim().toLowerCase().slice(0, LIMITS.emailMax),
        displayName: sanitizeText(target.displayName || 'Admin', LIMITS.displayNameMax) || 'Admin',
        grantedByUid: ownerUser.uid,
        createdAt: serverTimestamp(),
      });
    }
    batch.update(userRef, {
      role: 'admin',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${target.uid}`);
  }
}

export async function demoteAdminUser(ownerUser: User, target: UserProfile): Promise<void> {
  if (!isPrimaryOwnerUser(ownerUser)) {
    throw new Error('Only the primary owner admin can remove admin access.');
  }
  if (!isValidId(target.uid)) throw new Error('Invalid user ID.');
  if (target.uid === ownerUser.uid || isPrimaryOwnerEmail(target.email)) {
    throw new Error('The primary owner admin cannot be demoted.');
  }

  const adminRef = doc(db, 'admins', target.uid);
  const userRef = doc(db, 'users', target.uid);

  try {
    const batch = writeBatch(db);
    batch.delete(adminRef);
    batch.update(userRef, {
      role: 'registered',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${target.uid}`);
  }
}

/**
 * Checks whether the newly signed-in verified user has a pending role invite
 * addressed to their exact lowercase Google email. If so, claims it atomically.
 * Safe and silent when no invite exists.
 */
export async function claimPendingRoleInviteIfAny(
  user: User,
): Promise<{ claimed: boolean; role?: InviteRole }> {
  if (user.isAnonymous || !user.emailVerified || !user.email) {
    return { claimed: false };
  }
  const email = normalizeInviteEmail(user.email);
  if (!isValidInviteEmail(email) || !isValidId(user.uid)) {
    return { claimed: false };
  }

  try {
    const inviteRef = doc(db, 'roleInvites', email);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) return { claimed: false };

    const invite = inviteSnap.data() as RoleInvite;
    if (invite.status !== 'pending') return { claimed: false };

    if (invite.role === 'admin') {
      const adminRef = doc(db, 'admins', user.uid);
      const userRef = doc(db, 'users', user.uid);
      const existingAdmin = await getDoc(adminRef);

      const batch = writeBatch(db);
      if (!existingAdmin.exists()) {
        batch.set(adminRef, {
          uid: user.uid,
          email,
          displayName:
            sanitizeText(user.displayName || invite.displayName || 'Admin', LIMITS.displayNameMax) ||
            'Admin',
          grantedByUid: isValidId(invite.invitedByUid) ? invite.invitedByUid : user.uid,
          inviteEmail: email,
          createdAt: serverTimestamp(),
        });
      }
      batch.update(userRef, {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
      batch.update(inviteRef, {
        status: 'accepted',
        acceptedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { claimed: true, role: 'admin' };
    }

    await updateDoc(inviteRef, {
      status: 'accepted',
      acceptedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    return { claimed: true, role: 'registered' };
  } catch (err) {
    // Non-blocking: invite claim failure must never prevent sign-in
    console.warn('[auth] Pending role invite check skipped:', err instanceof Error ? err.message : err);
    return { claimed: false };
  }
}
