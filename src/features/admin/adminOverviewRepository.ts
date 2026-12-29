import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { UserProfile } from '../../types/account';

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  action: string;
  createdAt?: unknown;
}

export interface AdminOverviewCounts {
  destinationsTotal: number;
  destinationsPublished: number;
  destinationsDraft: number;
  destinationsFeatured: number;
  knowledgeTotal: number;
  knowledgeApproved: number;
  knowledgeDraft: number;
  knowledgeArchived: number;
  usersTotal: number;
  usersRegistered: number;
  usersGuest: number;
  auditLogsTotal: number;
}

export interface MonitoringErrorRecord {
  id: string;
  timestamp: string;
  source: 'client' | 'server';
  route: string;
  name: string;
  message: string;
}

export interface AdminRuntimeStatus {
  ai: {
    model: string;
    keyConfigured: boolean;
    globalUsed: number;
    globalLimit: number;
    resetsAt: string;
  };
  knowledgeCache: {
    docCount: number;
    chunkCount: number;
    cacheActive: boolean;
    lastLoadedAt: string | null;
    expiresAt: string | null;
  };
  serverUptimeSeconds: number;
  recentErrors?: MonitoringErrorRecord[];
  providers: Array<{
    name: string;
    role: string;
    tier: string;
  }>;
}

export async function fetchAdminCounts(): Promise<AdminOverviewCounts> {
  try {
    const destCol = collection(db, 'destinations');
    const kbCol = collection(db, 'knowledgeDocs');
    const usersCol = collection(db, 'users');
    const logsCol = collection(db, 'auditLogs');

    const [
      destTotalSnap,
      destPubSnap,
      destFeatSnap,
      kbTotalSnap,
      kbApprovedSnap,
      kbDraftSnap,
      kbArchivedSnap,
      usersTotalSnap,
      usersRegSnap,
      usersGuestSnap,
      logsTotalSnap,
    ] = await Promise.all([
      getCountFromServer(destCol),
      getCountFromServer(query(destCol, where('published', '==', true))),
      getCountFromServer(query(destCol, where('featured', '==', true))),
      getCountFromServer(kbCol),
      getCountFromServer(query(kbCol, where('status', '==', 'approved'))),
      getCountFromServer(query(kbCol, where('status', '==', 'draft'))),
      getCountFromServer(query(kbCol, where('status', '==', 'archived'))),
      getCountFromServer(usersCol),
      getCountFromServer(query(usersCol, where('accountType', '==', 'registered'))),
      getCountFromServer(query(usersCol, where('accountType', '==', 'guest'))),
      getCountFromServer(logsCol),
    ]);

    const destinationsTotal = destTotalSnap.data().count;
    const destinationsPublished = destPubSnap.data().count;

    return {
      destinationsTotal,
      destinationsPublished,
      destinationsDraft: Math.max(0, destinationsTotal - destinationsPublished),
      destinationsFeatured: destFeatSnap.data().count,
      knowledgeTotal: kbTotalSnap.data().count,
      knowledgeApproved: kbApprovedSnap.data().count,
      knowledgeDraft: kbDraftSnap.data().count,
      knowledgeArchived: kbArchivedSnap.data().count,
      usersTotal: usersTotalSnap.data().count,
      usersRegistered: usersRegSnap.data().count,
      usersGuest: usersGuestSnap.data().count,
      auditLogsTotal: logsTotalSnap.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin-overview-counts');
  }
}

export async function listRecentAuditLogsAdmin(): Promise<AuditLogEntry[]> {
  try {
    const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as AuditLogEntry), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function listAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAdminRuntimeStatus(): Promise<AdminRuntimeStatus> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Sign in with a verified admin account first.');
  }
  const resp = await fetch('/api/admin/status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await resp.json()) as AdminRuntimeStatus & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to load server runtime status.');
  }
  return data;
}
