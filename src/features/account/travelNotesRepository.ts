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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { generateSafeId, isValidId, sanitizeText } from '../../lib/validation';
import { TravelChecklistItem, TravelNote, TravelNoteCategory } from '../../types/travelNote';

const MAX_TITLE = 120;
const MAX_TRIP_LABEL = 100;
const MAX_NOTES = 4000;
const MAX_CHECKLIST = 30;
const MAX_CHECKLIST_TEXT = 160;

function cleanChecklist(items: TravelChecklistItem[]): TravelChecklistItem[] {
  return items
    .slice(0, MAX_CHECKLIST)
    .map((item) => ({
      id: isValidId(item.id) ? item.id : generateSafeId('chk'),
      text: sanitizeText(item.text, MAX_CHECKLIST_TEXT),
      done: Boolean(item.done),
    }))
    .filter((item) => item.text.length > 0);
}

export async function listTravelNotes(uid: string): Promise<TravelNote[]> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = `users/${uid}/documents`;
  try {
    const q = query(
      collection(db, 'users', uid, 'documents'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as TravelNote), id: d.id }))
      .sort((a, b) => a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTravelNote(
  uid: string,
  input: {
    title: string;
    category: TravelNoteCategory;
    tripLabel: string;
    notes: string;
    checklist: TravelChecklistItem[];
  },
): Promise<TravelNote> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const title = sanitizeText(input.title, MAX_TITLE);
  if (!title) throw new Error('Please enter a title for your travel note.');

  const id = generateSafeId('note');
  const path = `users/${uid}/documents/${id}`;
  const payload = {
    id,
    ownerId: uid,
    title,
    category: input.category,
    tripLabel: sanitizeText(input.tripLabel, MAX_TRIP_LABEL),
    notes: input.notes.trim().slice(0, MAX_NOTES),
    checklist: cleanChecklist(input.checklist),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'users', uid, 'documents', id);
    await setDoc(ref, payload);
    const snap = await getDoc(ref);
    return snap.data() as TravelNote;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTravelNote(
  uid: string,
  noteId: string,
  input: {
    title: string;
    category: TravelNoteCategory;
    tripLabel: string;
    notes: string;
    checklist: TravelChecklistItem[];
  },
): Promise<void> {
  if (!isValidId(uid) || !isValidId(noteId)) throw new Error('Invalid ID.');
  const title = sanitizeText(input.title, MAX_TITLE);
  if (!title) throw new Error('Please enter a title for your travel note.');

  const path = `users/${uid}/documents/${noteId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'documents', noteId), {
      title,
      category: input.category,
      tripLabel: sanitizeText(input.tripLabel, MAX_TRIP_LABEL),
      notes: input.notes.trim().slice(0, MAX_NOTES),
      checklist: cleanChecklist(input.checklist),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTravelNote(uid: string, noteId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(noteId)) throw new Error('Invalid ID.');
  const path = `users/${uid}/documents/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'documents', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
