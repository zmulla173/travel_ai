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
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { generateSafeId, isValidId, sanitizeText } from '../../lib/validation';
import { SupportedCurrency } from '../../types/account';
import { BudgetCategory } from '../../types/trip';
import {
  ExpenseSplit,
  ExpenseSplitType,
  GroupExpense,
  GroupMember,
  GroupSettlement,
  SettlementStatus,
  TripGroup,
} from '../../types/group';
import { buildSettlementId } from '../../lib/expenses';

function isPermissionDeniedError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (code === 'permission-denied') return true;
    const message = (error as { message?: unknown }).message;
    if (
      typeof message === 'string' &&
      (message.includes('permission-denied') ||
        message.includes('Missing or insufficient permissions'))
    ) {
      return true;
    }
  }
  return false;
}

function cleanMembers(members: GroupMember[]): GroupMember[] {
  return members
    .slice(0, 15)
    .map((m) => ({
      id: isValidId(m.id) ? m.id : generateSafeId('mem'),
      name: sanitizeText(m.name, 60),
    }))
    .filter((m) => m.name.length > 0);
}

export async function listUserGroups(uid: string): Promise<TripGroup[]> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = 'groups';
  try {
    const q = query(
      collection(db, 'groups'),
      where('memberUids', 'array-contains', uid),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as TripGroup), id: d.id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTripGroup(
  uid: string,
  input: {
    name: string;
    destination: string;
    currency: SupportedCurrency;
    members: GroupMember[];
  },
): Promise<TripGroup> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const name = sanitizeText(input.name, 100);
  if (!name) throw new Error('Please enter a group name.');
  const members = cleanMembers(input.members);
  if (members.length === 0) throw new Error('Add at least one traveller to the group.');

  const id = generateSafeId('grp');
  const path = `groups/${id}`;
  const payload = {
    id,
    ownerId: uid,
    memberUids: [uid],
    name,
    destination: sanitizeText(input.destination, 120),
    currency: input.currency,
    members,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'groups', id);
    await setDoc(ref, payload);
    const snap = await getDoc(ref);
    return snap.data() as TripGroup;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTripGroup(
  group: TripGroup,
  patch: {
    name: string;
    destination: string;
    currency: SupportedCurrency;
    members: GroupMember[];
  },
): Promise<void> {
  if (!isValidId(group.id)) throw new Error('Invalid group ID.');
  const name = sanitizeText(patch.name, 100);
  if (!name) throw new Error('Please enter a group name.');
  const members = cleanMembers(patch.members);
  if (members.length === 0) throw new Error('A group must have at least one traveller.');

  const path = `groups/${group.id}`;
  try {
    await updateDoc(doc(db, 'groups', group.id), {
      name,
      destination: sanitizeText(patch.destination, 120),
      currency: patch.currency,
      members,
      memberUids: group.memberUids,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTripGroup(groupId: string): Promise<void> {
  if (!isValidId(groupId)) throw new Error('Invalid group ID.');
  const path = `groups/${groupId}`;
  try {
    const expSnap = await getDocs(
      query(collection(db, 'groups', groupId, 'expenses'), limit(100)),
    );
    let setDocs: typeof expSnap.docs = [];
    try {
      const setSnap = await getDocs(
        query(collection(db, 'groups', groupId, 'settlements'), limit(100)),
      );
      setDocs = setSnap.docs;
    } catch (setErr) {
      // If live Firestore rules haven't published the settlements rule yet,
      // no settlement documents can exist for this group — continue deleting safely.
      if (!isPermissionDeniedError(setErr)) throw setErr;
    }
    if (!expSnap.empty || setDocs.length > 0) {
      const batch = writeBatch(db);
      expSnap.docs.forEach((d) => batch.delete(d.ref));
      setDocs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'groups', groupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listGroupExpenses(groupId: string): Promise<GroupExpense[]> {
  if (!isValidId(groupId)) throw new Error('Invalid group ID.');
  const path = `groups/${groupId}/expenses`;
  try {
    const q = query(collection(db, 'groups', groupId, 'expenses'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as GroupExpense), id: d.id }))
      .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addGroupExpense(
  ownerId: string,
  groupId: string,
  input: {
    title: string;
    category: BudgetCategory;
    amount: number;
    paidByMemberId: string;
    splitType: ExpenseSplitType;
    splits: ExpenseSplit[];
    note: string;
    expenseDate: string;
  },
): Promise<GroupExpense> {
  if (!isValidId(ownerId) || !isValidId(groupId)) throw new Error('Invalid ID.');
  const title = sanitizeText(input.title, 120);
  if (!title) throw new Error('Please enter an expense title.');
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Expense amount must be greater than zero.');
  }

  const id = generateSafeId('exp');
  const path = `groups/${groupId}/expenses/${id}`;
  const payload = {
    id,
    groupId,
    ownerId,
    title,
    category: input.category,
    amount: Math.round(input.amount * 100) / 100,
    paidByMemberId: input.paidByMemberId,
    splitType: input.splitType,
    splits: input.splits.slice(0, 15).map((s) => ({
      memberId: s.memberId,
      amount: Math.round(s.amount * 100) / 100,
    })),
    note: sanitizeText(input.note, 240),
    expenseDate: sanitizeText(input.expenseDate, 32) || new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'groups', groupId, 'expenses', id);
    await setDoc(ref, payload);
    const snap = await getDoc(ref);
    return snap.data() as GroupExpense;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteGroupExpense(groupId: string, expenseId: string): Promise<void> {
  if (!isValidId(groupId) || !isValidId(expenseId)) throw new Error('Invalid ID.');
  const path = `groups/${groupId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'groups', groupId, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listGroupSettlements(groupId: string): Promise<GroupSettlement[]> {
  if (!isValidId(groupId)) throw new Error('Invalid group ID.');
  const path = `groups/${groupId}/settlements`;
  try {
    const q = query(collection(db, 'groups', groupId, 'settlements'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as GroupSettlement), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listGroupSettlementsSafe(
  groupId: string,
): Promise<{ settlements: GroupSettlement[]; rulesPending: boolean }> {
  if (!isValidId(groupId)) throw new Error('Invalid group ID.');
  const path = `groups/${groupId}/settlements`;
  try {
    const q = query(collection(db, 'groups', groupId, 'settlements'), limit(100));
    const snap = await getDocs(q);
    return {
      settlements: snap.docs.map((d) => ({ ...(d.data() as GroupSettlement), id: d.id })),
      rulesPending: false,
    };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return { settlements: [], rulesPending: true };
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertGroupSettlement(
  ownerId: string,
  groupId: string,
  input: {
    fromMemberId: string;
    toMemberId: string;
    amount: number;
    status: SettlementStatus;
    note?: string;
    settledAt?: string;
  },
): Promise<GroupSettlement> {
  if (!isValidId(ownerId) || !isValidId(groupId)) throw new Error('Invalid ID.');
  if (!isValidId(input.fromMemberId) || !isValidId(input.toMemberId)) {
    throw new Error('Invalid member ID.');
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Settlement amount must be greater than zero.');
  }

  const id = buildSettlementId(input.fromMemberId, input.toMemberId);
  const path = `groups/${groupId}/settlements/${id}`;
  const roundedAmount = Math.round(input.amount * 100) / 100;
  const note = sanitizeText(input.note || '', 240);
  const settledAt =
    input.status === 'paid'
      ? sanitizeText(input.settledAt || new Date().toISOString(), 64)
      : '';

  try {
    const ref = doc(db, 'groups', groupId, 'settlements', id);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        amount: roundedAmount,
        status: input.status,
        note,
        settledAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        groupId,
        ownerId,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        amount: roundedAmount,
        status: input.status,
        note,
        settledAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const updated = await getDoc(ref);
    return { ...(updated.data() as GroupSettlement), id: updated.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteGroupSettlement(groupId: string, settlementId: string): Promise<void> {
  if (!isValidId(groupId) || !isValidId(settlementId)) throw new Error('Invalid ID.');
  const path = `groups/${groupId}/settlements/${settlementId}`;
  try {
    await deleteDoc(doc(db, 'groups', groupId, 'settlements', settlementId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
