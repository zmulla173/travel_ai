import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { generateShareToken } from '../../lib/budget';
import { ItineraryVersion, ShareSnapshot, Trip, TripDay } from '../../types/trip';

const MAX_RETAINED_VERSIONS = 20;
const SHARE_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function clampStr(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

function sanitizeDaysForStore(days: TripDay[]): TripDay[] {
  return days.slice(0, 14).map((d, idx) => ({
    dayNumber: Number.isInteger(d.dayNumber) && d.dayNumber >= 1 ? d.dayNumber : idx + 1,
    title: clampStr(d.title, 120) || `Day ${idx + 1}`,
    summary: clampStr(d.summary, 400),
    activities: (Array.isArray(d.activities) ? d.activities : []).slice(0, 12).map((a) => ({
      id: clampStr(a.id, 64) || `act-${idx + 1}`,
      slot: a.slot,
      title: clampStr(a.title, 120) || 'Activity',
      place: clampStr(a.place, 120) || 'Local area',
      durationMinutes: Math.max(0, Math.min(1440, Math.round(Number(a.durationMinutes) || 0))),
      distanceKm: Math.max(0, Math.min(5000, Math.round((Number(a.distanceKm) || 0) * 10) / 10)),
      estimatedCost: Math.max(0, Math.min(50000000, Math.round(Number(a.estimatedCost) || 0))),
      category: a.category,
      costType: a.costType === 'verified' ? 'verified' : 'estimated',
      source: clampStr(a.source, 160),
      tips: clampStr(a.tips, 300),
    })),
  }));
}

function buildTripDocPayload(trip: Trip, includeCreatedAt: boolean) {
  const safeDays = sanitizeDaysForStore(trip.days);
  const base = {
    id: trip.id,
    ownerId: trip.ownerId,
    title: clampStr(trip.title, 120) || `${trip.destination} Trip`,
    summary: clampStr(trip.summary, 500),
    destination: clampStr(trip.destination, 120) || 'Destination',
    origin: clampStr(trip.origin, 120),
    startDate: clampStr(trip.startDate, 32),
    durationDays: Math.max(1, Math.min(14, Math.round(trip.durationDays) || safeDays.length || 1)),
    travellers: Math.max(1, Math.min(20, Math.round(trip.travellers) || 1)),
    budgetAmount: Math.max(0, Math.min(100000000, Math.round(Number(trip.budgetAmount) || 0))),
    baseCurrency: trip.baseCurrency,
    displayCurrency: trip.displayCurrency,
    language: trip.language,
    interests: clampStr(trip.interests, 240),
    transport: clampStr(trip.transport, 80),
    stayStyle: clampStr(trip.stayStyle, 80),
    pace: clampStr(trip.pace, 60),
    specialNeeds: clampStr(trip.specialNeeds, 240),
    assumptions: (trip.assumptions || []).slice(0, 8).map((a) => clampStr(a, 240)).filter(Boolean),
    days: safeDays,
    shareToken: clampStr(trip.shareToken, 128),
    versionCount: Math.max(0, Math.min(10000, Math.round(trip.versionCount) || 0)),
    updatedAt: serverTimestamp(),
  };
  return includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

export async function listUserTrips(uid: string): Promise<Trip[]> {
  try {
    const q = query(
      collection(db, 'trips'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Trip);
  } catch (error) {
    // Fallback without composite index requirement if index is not yet created
    try {
      const fallbackQ = query(
        collection(db, 'trips'),
        where('ownerId', '==', uid),
        limit(25),
      );
      const snap = await getDocs(fallbackQ);
      return snap.docs.map((d) => d.data() as Trip);
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'trips');
      throw error;
    }
  }
}

export async function createTrip(trip: Trip): Promise<void> {
  const path = `trips/${trip.id}`;
  try {
    await setDoc(doc(db, 'trips', trip.id), buildTripDocPayload(trip, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTrip(trip: Trip): Promise<void> {
  const path = `trips/${trip.id}`;
  try {
    await updateDoc(doc(db, 'trips', trip.id), buildTripDocPayload(trip, false));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTrip(tripId: string, ownerId?: string, shareToken?: string): Promise<void> {
  const path = `trips/${tripId}`;
  try {
    if (shareToken && shareToken.length >= 24 && shareToken.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(shareToken)) {
      await deleteDoc(doc(db, 'shares', shareToken)).catch(() => undefined);
    }
    if (ownerId) {
      for (let i = 0; i < 20; i += 1) {
        const verSnap = await getDocs(
          query(collection(db, 'trips', tripId, 'versions'), where('ownerId', '==', ownerId), limit(50)),
        );
        if (verSnap.empty) break;
        const batch = writeBatch(db);
        verSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'trips', tripId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listTripVersions(uid: string, tripId: string): Promise<ItineraryVersion[]> {
  const path = `trips/${tripId}/versions`;
  try {
    const q = query(
      collection(db, 'trips', tripId, 'versions'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as ItineraryVersion);
    return items.sort((a, b) => b.versionNumber - a.versionNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function saveTripVersion(
  trip: Trip,
  versionNumber: number,
  note: string,
): Promise<ItineraryVersion> {
  const versionId = `v${versionNumber}-${Date.now().toString(36)}`;
  const path = `trips/${trip.id}/versions/${versionId}`;
  const payload = {
    id: versionId,
    ownerId: trip.ownerId,
    tripId: trip.id,
    versionNumber: Math.max(1, Math.min(10000, Math.round(versionNumber))),
    note: clampStr(note, 160) || `Version ${versionNumber}`,
    title: clampStr(trip.title, 120) || `${trip.destination} Trip`,
    summary: clampStr(trip.summary, 500),
    days: sanitizeDaysForStore(trip.days),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'trips', trip.id, 'versions', versionId), payload);
    // Keep only the latest 20 versions
    const existing = await listTripVersions(trip.ownerId, trip.id);
    if (existing.length > MAX_RETAINED_VERSIONS) {
      const toPrune = existing.slice(MAX_RETAINED_VERSIONS);
      await Promise.all(
        toPrune.map((ver) => deleteDoc(doc(db, 'trips', trip.id, 'versions', ver.id))),
      );
    }
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function createShareSnapshot(trip: Trip): Promise<ShareSnapshot> {
  const token = generateShareToken();
  const expiresAtDate = new Date(Date.now() + SHARE_DURATION_MS);
  const path = `shares/${token}`;

  // Intentionally omit owner email and private notes from public share snapshot
  const payload = {
    token,
    ownerId: trip.ownerId,
    tripId: trip.id,
    title: clampStr(trip.title, 120) || `${trip.destination} Trip`,
    summary: clampStr(trip.summary, 500),
    destination: clampStr(trip.destination, 120) || 'Destination',
    origin: clampStr(trip.origin, 120),
    startDate: clampStr(trip.startDate, 32),
    durationDays: Math.max(1, Math.min(14, Math.round(trip.durationDays) || 1)),
    travellers: Math.max(1, Math.min(20, Math.round(trip.travellers) || 1)),
    budgetAmount: Math.max(0, Math.min(100000000, Math.round(Number(trip.budgetAmount) || 0))),
    baseCurrency: trip.baseCurrency,
    assumptions: (trip.assumptions || []).slice(0, 8).map((a) => clampStr(a, 240)).filter(Boolean),
    days: sanitizeDaysForStore(trip.days),
    revoked: false,
    expiresAt: Timestamp.fromDate(expiresAtDate),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'shares', token), payload);
    await updateDoc(doc(db, 'trips', trip.id), {
      shareToken: token,
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function revokeShareSnapshot(token: string): Promise<void> {
  const path = `shares/${token}`;
  try {
    await updateDoc(doc(db, 'shares', token), {
      revoked: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getShareSnapshot(token: string): Promise<ShareSnapshot | null> {
  const clean = token.trim();
  if (clean.length < 24 || clean.length > 128 || !/^[a-zA-Z0-9_\-]+$/.test(clean)) {
    return null;
  }
  const snap = await getDoc(doc(db, 'shares', clean));
  if (!snap.exists()) return null;
  return snap.data() as ShareSnapshot;
}
