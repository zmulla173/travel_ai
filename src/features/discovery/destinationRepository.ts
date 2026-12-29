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
  where,
} from 'firebase/firestore';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  isSafeImageUrl,
  isValidSlug,
  slugifyDestination,
} from '../../lib/validation';
import {
  Destination,
  DestinationImageProvider,
  DestinationStatus,
} from '../../types/destination';
import { SEED_DESTINATIONS } from '../../data/seedDestinations';

function clampStr(value: string | undefined, max: number): string {
  return (value || '').trim().slice(0, max);
}

const SAFE_HTTPS_LINK_PATTERN = /^https:\/\/[a-zA-Z0-9\-._~:/?#@!$&()*+,;=%]+$/;

function sanitizeHttpsLink(value: string | undefined, max = 500): string {
  const trimmed = clampStr(value, max);
  return trimmed && SAFE_HTTPS_LINK_PATTERN.test(trimmed) ? trimmed : '';
}

function resolveImageProvider(value: unknown): DestinationImageProvider {
  if (value === 'wikimedia' || value === 'pixabay' || value === 'unsplash' || value === 'manual') {
    return value;
  }
  if (value === 'pexels') {
    return 'manual';
  }
  return '';
}

function cleanList(items: string[] | undefined, maxItems: number, maxLen: number): string[] {
  return (items || [])
    .map((s) => clampStr(s, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function resolveStatus(dest: Destination): DestinationStatus {
  if (dest.status === 'draft' || dest.status === 'approved' || dest.status === 'archived') {
    return dest.status;
  }
  return dest.published ? 'approved' : 'draft';
}

function buildDestinationPayload(dest: Destination, includeCreatedAt: boolean) {
  const safeSlug = isValidSlug(dest.slug) ? dest.slug : slugifyDestination(dest.name);
  const status = resolveStatus(dest);
  const rawImageUrl = clampStr(dest.imageUrl, 500);
  const safeImageUrl = rawImageUrl && isSafeImageUrl(rawImageUrl) ? rawImageUrl : '';
  const rawBudget = clampStr(dest.budgetLevel, 20);
  const budgetLevel =
    rawBudget === 'budget' || rawBudget === 'midrange' || rawBudget === 'luxury'
      ? rawBudget
      : '';

  const base = {
    slug: safeSlug,
    name: clampStr(dest.name, 120) || 'Untitled Destination',
    country: clampStr(dest.country, 80),
    stateOrRegion: clampStr(dest.stateOrRegion, 80),
    district: clampStr(dest.district, 80),
    category: clampStr(dest.category, 60),
    interestTags: cleanList(dest.interestTags, 20, 60),
    tagline: clampStr(dest.tagline, 200),
    overview: clampStr(dest.overview, 1600),
    imageUrl: safeImageUrl,
    imageFiles: cleanList(dest.imageFiles, 10, 240),
    imageCredits: clampStr(dest.imageCredits, 500),
    imageAuthor: clampStr(dest.imageAuthor, 160),
    imageLicense: clampStr(dest.imageLicense, 120),
    imageLicenseUrl: sanitizeHttpsLink(dest.imageLicenseUrl, 500),
    imageSourcePage: sanitizeHttpsLink(dest.imageSourcePage, 500),
    imageProvider: resolveImageProvider(dest.imageProvider),
    categories: (dest.categories || []).slice(0, 8),
    bestTime: clampStr(dest.bestTime, 120),
    bestMonths: (dest.bestMonths || []).slice(0, 12),
    daysNeeded: clampStr(dest.daysNeeded, 40),
    budgetLevel,
    estimatedDailyCostInr: Math.max(
      0,
      Math.min(5000000, Math.round(Number(dest.estimatedDailyCostInr) || 0)),
    ),
    idealDays: Math.max(0, Math.min(30, Math.round(Number(dest.idealDays) || 0))),
    highlights: cleanList(dest.highlights, 12, 160),
    attractions: (dest.attractions || [])
      .slice(0, 20)
      .filter((a) => clampStr(a.name, 120).length > 0)
      .map((a) => ({
        name: clampStr(a.name, 120),
        description: clampStr(a.description, 400),
        durationLabel: clampStr(a.durationLabel, 80),
        costLabel: clampStr(a.costLabel, 120),
      })),
    foodItems: cleanList(dest.foodItems, 20, 120),
    foodNotes: clampStr(dest.foodNotes, 800),
    cultureNotes: clampStr(dest.cultureNotes, 800),
    transportNotes: clampStr(dest.transportNotes, 800),
    nearbyPlaces: cleanList(dest.nearbyPlaces, 20, 120),
    stayNotes: clampStr(dest.stayNotes, 800),
    costs: clampStr(dest.costs, 400),
    tips: cleanList(dest.tips, 12, 240),
    faqs: (dest.faqs || []).slice(0, 10).map((f) => ({
      question: clampStr(f.question, 200),
      answer: clampStr(f.answer, 500),
    })),
    source: clampStr(dest.source, 200),
    reviewDate: clampStr(dest.reviewDate, 32),
    status,
    featured: Boolean(dest.featured),
    editorsPick: Boolean(dest.editorsPick),
    published: status === 'approved',
    updatedAt: serverTimestamp(),
  };
  return includeCreatedAt ? { ...base, createdAt: serverTimestamp() } : base;
}

export interface LoadPublishedResult {
  destinations: Destination[];
  source: 'firestore' | 'editorial_preview';
  error?: string;
}

function normalizeLoadedDestination(d: Destination): Destination {
  const rawImg = clampStr(d.imageUrl, 500);
  const status: DestinationStatus =
    d.status === 'draft' || d.status === 'approved' || d.status === 'archived'
      ? d.status
      : d.published
        ? 'approved'
        : 'draft';
  return {
    ...d,
    country: d.country ?? '',
    stateOrRegion: d.stateOrRegion ?? '',
    district: d.district ?? '',
    category: d.category ?? '',
    interestTags: Array.isArray(d.interestTags) ? d.interestTags : [],
    tagline: d.tagline ?? '',
    overview: d.overview ?? '',
    imageUrl: rawImg && isSafeImageUrl(rawImg) ? rawImg : '',
    imageFiles: Array.isArray(d.imageFiles) ? d.imageFiles : [],
    imageCredits: d.imageCredits ?? '',
    imageAuthor: d.imageAuthor ?? '',
    imageLicense: d.imageLicense ?? '',
    imageLicenseUrl: sanitizeHttpsLink(d.imageLicenseUrl, 500),
    imageSourcePage: sanitizeHttpsLink(d.imageSourcePage, 500),
    imageProvider: resolveImageProvider(d.imageProvider),
    categories: Array.isArray(d.categories) ? d.categories : [],
    bestTime: d.bestTime ?? '',
    bestMonths: Array.isArray(d.bestMonths) ? d.bestMonths : [],
    daysNeeded: d.daysNeeded ?? '',
    budgetLevel:
      d.budgetLevel === 'budget' || d.budgetLevel === 'midrange' || d.budgetLevel === 'luxury'
        ? d.budgetLevel
        : '',
    estimatedDailyCostInr: Math.max(0, Math.round(Number(d.estimatedDailyCostInr) || 0)),
    idealDays: Math.max(0, Math.round(Number(d.idealDays) || 0)),
    highlights: Array.isArray(d.highlights) ? d.highlights : [],
    attractions: Array.isArray(d.attractions) ? d.attractions : [],
    foodItems: Array.isArray(d.foodItems) ? d.foodItems : [],
    foodNotes: d.foodNotes ?? '',
    cultureNotes: d.cultureNotes ?? '',
    transportNotes: d.transportNotes ?? '',
    nearbyPlaces: Array.isArray(d.nearbyPlaces) ? d.nearbyPlaces : [],
    stayNotes: d.stayNotes ?? '',
    costs: d.costs ?? '',
    tips: Array.isArray(d.tips) ? d.tips : [],
    faqs: Array.isArray(d.faqs) ? d.faqs : [],
    source: d.source ?? '',
    reviewDate: d.reviewDate ?? '',
    status,
    published: status === 'approved',
  };
}

/**
 * Loads approved/published destinations from Firestore.
 * Automatically falls back to curated editorial destinations (including Karnataka photo gallery)
 * when Firestore is unpopulated or offline.
 */
export async function loadPublishedDestinations(): Promise<LoadPublishedResult> {
  try {
    const q = query(
      collection(db, 'destinations'),
      where('published', '==', true),
      limit(100),
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => normalizeLoadedDestination(d.data() as Destination))
      .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
    if (items.length > 0) {
      return { destinations: items, source: 'firestore' };
    }
    return { destinations: SEED_DESTINATIONS, source: 'editorial_preview' };
  } catch (err) {
    return {
      destinations: SEED_DESTINATIONS,
      source: 'editorial_preview',
      error: getFriendlyFirestoreMessage(err),
    };
  }
}

export async function listAllDestinationsAdmin(): Promise<Destination[]> {
  try {
    const q = query(collection(db, 'destinations'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => normalizeLoadedDestination(d.data() as Destination))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'destinations');
    throw error;
  }
}

export async function saveDestinationAdmin(dest: Destination, isNew: boolean): Promise<string> {
  const safeSlug = isValidSlug(dest.slug) ? dest.slug : slugifyDestination(dest.name);
  if (!isValidSlug(safeSlug)) {
    throw new Error('ID/Slug must use lowercase letters, numbers, and hyphens only.');
  }
  const trimmedImg = (dest.imageUrl || '').trim();
  if (trimmedImg && !isSafeImageUrl(trimmedImg)) {
    throw new Error('Image URL must use https:// or a bundled /src/assets/images/ path.');
  }
  const path = `destinations/${safeSlug}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'destinations', safeSlug), buildDestinationPayload({ ...dest, slug: safeSlug }, true));
    } else {
      await updateDoc(doc(db, 'destinations', safeSlug), buildDestinationPayload({ ...dest, slug: safeSlug }, false));
    }
    return safeSlug;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteDestinationAdmin(slug: string): Promise<void> {
  if (!isValidSlug(slug)) throw new Error('Invalid destination ID/slug.');
  const path = `destinations/${slug}`;
  try {
    await deleteDoc(doc(db, 'destinations', slug));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}
