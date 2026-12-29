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
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { generateSafeId, isValidId, sanitizeText } from '../../lib/validation';
import {
  ChatLanguage,
  ChatMessage,
  ChatRole,
  ChatSession,
  MessageFeedback,
} from '../../types/chat';

export const CHAT_LIMITS = {
  titleMax: 120,
  contentMax: 12000,
} as const;

export async function listChatSessions(uid: string): Promise<ChatSession[]> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const path = 'chats';
  try {
    const q = query(
      collection(db, 'chats'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChatSession);
  } catch (error) {
    // Fallback without orderBy if composite index has not been created yet
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('index')) {
      try {
        const fallbackQ = query(
          collection(db, 'chats'),
          where('ownerId', '==', uid),
          limit(30),
        );
        const snap = await getDocs(fallbackQ);
        return snap.docs.map((d) => d.data() as ChatSession);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createChatSession(
  uid: string,
  title: string,
  language: ChatLanguage,
): Promise<ChatSession> {
  if (!isValidId(uid)) throw new Error('Invalid user ID.');
  const id = generateSafeId('chat');
  const path = `chats/${id}`;
  const cleanTitle = sanitizeText(title || 'New travel plan', CHAT_LIMITS.titleMax) || 'New travel plan';

  try {
    await setDoc(doc(db, 'chats', id), {
      id,
      ownerId: uid,
      title: cleanTitle,
      language,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: uid,
      title: cleanTitle,
      language,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChatSession(
  chatId: string,
  updates: { title: string; language: ChatLanguage },
): Promise<void> {
  if (!isValidId(chatId)) throw new Error('Invalid chat ID.');
  const path = `chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      title: sanitizeText(updates.title || 'Travel plan', CHAT_LIMITS.titleMax),
      language: updates.language,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listChatMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  if (!isValidId(uid) || !isValidId(chatId)) throw new Error('Invalid ID.');
  const path = `chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    const msgs = snap.docs.map((d) => d.data() as ChatMessage);
    msgs.sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return aSec - bSec;
    });
    return msgs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatMessage(
  uid: string,
  chatId: string,
  input: { role: ChatRole; content: string; language: ChatLanguage },
): Promise<ChatMessage> {
  if (!isValidId(uid) || !isValidId(chatId)) throw new Error('Invalid ID.');
  const id = generateSafeId('msg');
  const path = `chats/${chatId}/messages/${id}`;
  const cleanContent = sanitizeText(input.content, CHAT_LIMITS.contentMax);
  if (!cleanContent) throw new Error('Message content cannot be empty.');

  try {
    await setDoc(doc(db, 'chats', chatId, 'messages', id), {
      id,
      ownerId: uid,
      chatId,
      role: input.role,
      content: cleanContent,
      language: input.language,
      feedback: 'none',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      ownerId: uid,
      chatId,
      role: input.role,
      content: cleanContent,
      language: input.language,
      feedback: 'none',
      createdAt: { seconds: Math.floor(Date.now() / 1000) },
      updatedAt: { seconds: Math.floor(Date.now() / 1000) },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMessageFeedback(
  chatId: string,
  messageId: string,
  feedback: MessageFeedback,
): Promise<void> {
  if (!isValidId(chatId) || !isValidId(messageId)) throw new Error('Invalid ID.');
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      feedback,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatSession(uid: string, chatId: string): Promise<void> {
  if (!isValidId(uid) || !isValidId(chatId)) throw new Error('Invalid ID.');
  try {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}`);
  }
}
