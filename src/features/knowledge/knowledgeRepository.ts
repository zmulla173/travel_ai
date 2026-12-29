import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { KnowledgeDoc } from '../../types/knowledge';
import { SEED_KNOWLEDGE_DOCS } from '../../data/seedKnowledgeDocs';

const KNOWLEDGE_COLLECTION = 'knowledgeDocs';

function clamp(str: string, max: number): string {
  return str.trim().slice(0, max);
}

function normalizeDocPayload(item: KnowledgeDoc) {
  const safeUrl =
    item.sourceUrl && item.sourceUrl.trim().startsWith('https://')
      ? clamp(item.sourceUrl, 500)
      : '';
  return {
    id: clamp(item.id, 120),
    title: clamp(item.title, 160),
    place: clamp(item.place || '', 120),
    topic: item.topic,
    language: item.language,
    content: clamp(item.content, 15000),
    sourceName: clamp(item.sourceName || 'Taverse Editorial Guide', 160),
    sourceUrl: safeUrl,
    reviewDate: clamp(item.reviewDate || new Date().toISOString().slice(0, 10), 32),
    status: item.status,
  };
}

export async function listAllKnowledgeDocsAdmin(): Promise<KnowledgeDoc[]> {
  const ref = collection(db, KNOWLEDGE_COLLECTION);
  const q = query(ref, orderBy('updatedAt', 'desc'), limit(100));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...(d.data() as KnowledgeDoc),
    id: d.id,
  }));
}

export async function saveKnowledgeDocAdmin(
  docData: KnowledgeDoc,
  isNew: boolean,
): Promise<KnowledgeDoc> {
  const clean = normalizeDocPayload(docData);
  const ref = doc(db, KNOWLEDGE_COLLECTION, clean.id);

  if (isNew) {
    await setDoc(ref, {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(
      ref,
      {
        ...clean,
        createdAt: docData.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false },
    );
  }

  return clean;
}

export async function deleteKnowledgeDocAdmin(docId: string): Promise<void> {
  const ref = doc(db, KNOWLEDGE_COLLECTION, docId);
  await deleteDoc(ref);
}

export async function seedStarterKnowledgeDocsAdmin(): Promise<number> {
  const existing = await listAllKnowledgeDocsAdmin();
  const existingIds = new Set(existing.map((d) => d.id));
  let added = 0;

  for (const seed of SEED_KNOWLEDGE_DOCS) {
    if (existingIds.has(seed.id)) continue;
    await saveKnowledgeDocAdmin(seed, true);
    added += 1;
  }

  return added;
}
