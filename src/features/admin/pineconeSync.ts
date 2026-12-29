import { auth } from '../../lib/firebase';

export type SyncDocType = 'destination' | 'faq' | 'knowledge';

export interface PineconeStatusResponse {
  configured: boolean;
  keySet: boolean;
  hostSet: boolean;
  hostValid: boolean;
  namespace: string;
  embeddingModel: string;
  dimensions: number;
  reason?: string;
  indexStats: {
    totalVectorCount: number;
    dimension?: number;
    namespaceVectorCount?: number;
  } | null;
  lastSyncedAt: string | null;
  lastSyncSummary: {
    totalApproved: number;
    upserted: number;
    deleted: number;
    failed: number;
    errors: string[];
  } | null;
  statsError?: string;
}

export interface PineconeSyncResponse {
  configured: boolean;
  totalApproved: number;
  upserted: number;
  deleted: number;
  failed: number;
  errors: string[];
  syncedAt: string;
}

export interface PineconeSearchTestHit {
  id: string;
  score: number;
  docType: string;
  docId: string;
  title: string;
  category: string;
  district: string;
  sourceName: string;
}

async function getAdminBearerToken(): Promise<string | null> {
  try {
    return (await auth.currentUser?.getIdToken()) || null;
  } catch {
    return null;
  }
}

/**
 * Non-blocking helper called by admin views after approve/edit/unapprove/delete.
 * Never fails a Firestore save if Pinecone is not configured yet.
 */
export async function syncPineconeRecord(
  docType: SyncDocType,
  docId: string,
  action: 'upsert' | 'delete',
): Promise<{ synced: boolean; configured: boolean; message?: string }> {
  try {
    const token = await getAdminBearerToken();
    if (!token) return { synced: false, configured: false, message: 'Missing admin session.' };

    const endpoint = action === 'delete' ? '/api/pinecone/delete' : '/api/pinecone/upsert';
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ docType, docId }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      synced?: boolean;
      configured?: boolean;
      error?: string;
      message?: string;
    };
    if (!resp.ok) {
      return {
        synced: false,
        configured: Boolean(data.configured),
        message: data.error || data.message || 'Search index sync failed.',
      };
    }
    return {
      synced: Boolean(data.synced),
      configured: Boolean(data.configured),
      message: data.message,
    };
  } catch {
    return { synced: false, configured: false, message: 'Could not reach search sync server.' };
  }
}

export async function fetchPineconeStatus(): Promise<PineconeStatusResponse> {
  const token = await getAdminBearerToken();
  if (!token) throw new Error('Sign in with a verified admin account first.');
  const resp = await fetch('/api/pinecone/status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await resp.json().catch(() => ({}))) as PineconeStatusResponse & { error?: string };
  if (!resp.ok) throw new Error(data.error || 'Unable to load Pinecone status.');
  return data;
}

export async function triggerPineconeResync(): Promise<PineconeSyncResponse> {
  const token = await getAdminBearerToken();
  if (!token) throw new Error('Sign in with a verified admin account first.');
  const resp = await fetch('/api/pinecone/sync', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await resp.json().catch(() => ({}))) as PineconeSyncResponse & { error?: string };
  if (!resp.ok) throw new Error(data.error || 'Pinecone re-sync failed.');
  return data;
}

export async function testPineconeSearch(
  query: string,
  topK = 5,
): Promise<{ configured: boolean; hits: PineconeSearchTestHit[]; error?: string }> {
  const token = await getAdminBearerToken();
  if (!token) throw new Error('Sign in with a verified admin account first.');
  const resp = await fetch(
    `/api/pinecone/search?q=${encodeURIComponent(query)}&topK=${encodeURIComponent(String(topK))}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const data = (await resp.json().catch(() => ({}))) as {
    configured?: boolean;
    hits?: PineconeSearchTestHit[];
    error?: string;
  };
  if (!resp.ok) throw new Error(data.error || 'Pinecone test search failed.');
  return { configured: Boolean(data.configured), hits: data.hits || [] };
}
