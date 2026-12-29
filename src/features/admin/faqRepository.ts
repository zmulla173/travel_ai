import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';

export interface FAQ {
  id: string;
  category: string;
  question: string;
  answer: string;
  status: 'draft' | 'approved' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

function clampStr(value: string | undefined, max: number): string {
  return (value || '').trim().slice(0, max);
}

export async function listAllFaqsAdmin(): Promise<FAQ[]> {
  try {
    const q = query(collection(db, 'faqs'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as FAQ;
        return {
          id: data.id || d.id,
          category: data.category || 'Website',
          question: data.question || '',
          answer: data.answer || '',
          status: data.status || 'draft',
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'faqs');
    throw error;
  }
}

export async function saveFaqAdmin(faq: FAQ, isNew: boolean): Promise<string> {
  const id = clampStr(faq.id, 128);
  if (!id) throw new Error('FAQ ID is required.');
  const path = `faqs/${id}`;
  const base = {
    id,
    category: clampStr(faq.category, 60) || 'Website',
    question: clampStr(faq.question, 300) || '',
    answer: clampStr(faq.answer, 1500) || '',
    status: faq.status || 'draft',
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'faqs', id), { ...base, createdAt: serverTimestamp() });
    } else {
      await updateDoc(doc(db, 'faqs', id), base);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteFaqAdmin(id: string): Promise<void> {
  const path = `faqs/${id}`;
  try {
    await deleteDoc(doc(db, 'faqs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
