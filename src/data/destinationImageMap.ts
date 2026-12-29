import { Destination, DestinationImageProvider } from '../types/destination';
import { sanitizeLiveImageUrl } from '../lib/validation';
import { trackUnsplashPhotosOnce } from '../features/discovery/discoveryApi';

export interface KarnatakaImageMapEntry {
  /** Canonical destination key matching destinations_597ca0e9.csv */
  key: string;
  /** Exact display name from karnataka_places_photo_gallery_31a946cb.html */
  name: string;
  /** Alternate names/slugs matched against Firestore and editorial seeds */
  aliases: string[];
  /**
   * Priority 1: Local exact destination photograph path under /public/images/.
   * Currently undefined for all 20 Karnataka destinations because no local
   * Karnataka photograph files exist in /public/images/, /src/assets/images/,
   * or /public/assets/aistudio/. Add verified local file paths here to override
   * external API images immediately.
   */
  localImageUrl?: string;
}

export interface ApiDestinationPhotoItem {
  key: string;
  name: string;
  imageUrl: string;
  thumbUrl: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourcePage: string;
  creditText: string;
  provider: DestinationImageProvider | 'local';
  sourceTier: 'local' | 'api';
  downloadLocation?: string;
  width?: number;
  height?: number;
}

export interface ResolvedDestinationMedia {
  imageUrl: string;
  fallbackUrls: string[];
  source: 'local' | 'curated' | 'api' | 'fallback';
  credit: {
    imageUrl: string;
    imageCredits?: string;
    imageAuthor?: string;
    imageLicense?: string;
    imageLicenseUrl?: string;
    imageSourcePage?: string;
    imageProvider?: DestinationImageProvider;
  };
}

/**
 * Centralized destination-to-image mapping for all 20 Karnataka destinations
 * listed in public/assets/aistudio/karnataka_places_photo_gallery_31a946cb.html.
 */
export const KARNATAKA_DESTINATION_IMAGE_MAP: readonly KarnatakaImageMapEntry[] = [
  { key: 'hampi', name: 'Hampi', aliases: ['hampi', 'hampi-karnataka'] },
  { key: 'mysuru', name: 'Mysuru', aliases: ['mysuru', 'mysore', 'mysuru-karnataka'] },
  { key: 'bengaluru', name: 'Bengaluru', aliases: ['bengaluru', 'bangalore', 'bengaluru-karnataka'] },
  {
    key: 'coorg',
    name: 'Coorg (Madikeri)',
    aliases: [
      'coorg',
      'coorg-karnataka',
      'coorg-madikeri',
      'coorg-madikeri-karnataka',
      'coorg (madikeri)',
      'coorg (kodagu)',
      'madikeri',
      'kodagu',
    ],
  },
  {
    key: 'chikkamagaluru',
    name: 'Chikkamagaluru',
    aliases: ['chikkamagaluru', 'chikmagalur', 'chikkamagaluru-karnataka'],
  },
  { key: 'gokarna', name: 'Gokarna', aliases: ['gokarna', 'gokarna-karnataka'] },
  { key: 'udupi', name: 'Udupi', aliases: ['udupi', 'udupi-karnataka'] },
  { key: 'mangaluru', name: 'Mangaluru', aliases: ['mangaluru', 'mangalore', 'mangaluru-karnataka'] },
  {
    key: 'murudeshwar',
    name: 'Murudeshwar',
    aliases: ['murudeshwar', 'murdeshwar', 'murudeshwar-karnataka'],
  },
  {
    key: 'badami-aihole-pattadakal',
    name: 'Badami, Aihole and Pattadakal',
    aliases: [
      'badami-aihole-pattadakal',
      'badami-aihole-pattadakal-karnataka',
      'badami, aihole and pattadakal',
      'badami aihole and pattadakal',
      'badami',
    ],
  },
  { key: 'vijayapura', name: 'Vijayapura', aliases: ['vijayapura', 'bijapur', 'vijayapura-karnataka'] },
  {
    key: 'belur-halebidu',
    name: 'Belur and Halebidu',
    aliases: [
      'belur-halebidu',
      'belur-halebidu-karnataka',
      'belur and halebidu',
      'belur',
      'halebidu',
    ],
  },
  {
    key: 'shravanabelagola',
    name: 'Shravanabelagola',
    aliases: ['shravanabelagola', 'shravanabelagola-karnataka'],
  },
  { key: 'dandeli', name: 'Dandeli', aliases: ['dandeli', 'dandeli-karnataka'] },
  { key: 'jog-falls', name: 'Jog Falls', aliases: ['jog-falls', 'jog-falls-karnataka', 'jog falls'] },
  { key: 'kabini', name: 'Kabini', aliases: ['kabini', 'kabini-karnataka'] },
  { key: 'bandipur', name: 'Bandipur', aliases: ['bandipur', 'bandipur-karnataka'] },
  { key: 'sakleshpur', name: 'Sakleshpur', aliases: ['sakleshpur', 'sakleshpur-karnataka'] },
  { key: 'karwar', name: 'Karwar', aliases: ['karwar', 'karwar-karnataka'] },
  { key: 'chitradurga', name: 'Chitradurga', aliases: ['chitradurga', 'chitradurga-karnataka'] },
];

const ENTRY_BY_ALIAS = new Map<string, KarnatakaImageMapEntry>();
for (const entry of KARNATAKA_DESTINATION_IMAGE_MAP) {
  ENTRY_BY_ALIAS.set(entry.key.toLowerCase(), entry);
  ENTRY_BY_ALIAS.set(entry.name.toLowerCase(), entry);
  for (const alias of entry.aliases) {
    ENTRY_BY_ALIAS.set(alias.toLowerCase(), entry);
  }
}

const BLOCKED_HOST_PATTERN = /^https?:\/\/(?:www\.)?(?:loremflickr\.com|placehold\.co|via\.placeholder\.com)\b/i;
const GENERIC_ASSET_PATTERN = /(hero_travel_banner|destination-fallback)/i;

export function isBlockedPlaceholderImageUrl(url: string | undefined): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return true;
  return BLOCKED_HOST_PATTERN.test(trimmed);
}

export function isLocalAssetUrl(url: string | undefined): boolean {
  const trimmed = (url || '').trim();
  return (
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('/assets/')
  );
}

export function findKarnatakaImageEntry(
  dest: Pick<Destination, 'slug' | 'name'>,
): KarnatakaImageMapEntry | undefined {
  const slugKey = (dest.slug || '').trim().toLowerCase();
  if (slugKey && ENTRY_BY_ALIAS.has(slugKey)) return ENTRY_BY_ALIAS.get(slugKey);

  const nameKey = (dest.name || '').trim().toLowerCase();
  if (nameKey && ENTRY_BY_ALIAS.has(nameKey)) return ENTRY_BY_ALIAS.get(nameKey);

  const normalizedName = nameKey.replace(/[,()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (normalizedName && ENTRY_BY_ALIAS.has(normalizedName)) {
    return ENTRY_BY_ALIAS.get(normalizedName);
  }

  // Fallback check on slug prefix stripped of "-karnataka"
  const strippedSlug = slugKey.replace(/-karnataka$/, '');
  if (strippedSlug && ENTRY_BY_ALIAS.has(strippedSlug)) return ENTRY_BY_ALIAS.get(strippedSlug);

  return undefined;
}

const CLIENT_STORAGE_KEY = 'taverse-karnataka-dest-photos-v1';
const CLIENT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CachedPhotoPayload {
  expiresAt: number;
  photos: Record<string, ApiDestinationPhotoItem | null>;
}

let memoryCache: CachedPhotoPayload | null = null;
let inFlightFetch: Promise<Record<string, ApiDestinationPhotoItem | null>> | null = null;

function readSessionCache(): Record<string, ApiDestinationPhotoItem | null> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(CLIENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPhotoPayload>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || !parsed.photos) return null;
    if (Date.now() >= parsed.expiresAt) {
      window.sessionStorage.removeItem(CLIENT_STORAGE_KEY);
      return null;
    }
    return parsed.photos;
  } catch {
    return null;
  }
}

function writeSessionCache(photos: Record<string, ApiDestinationPhotoItem | null>): void {
  const payload: CachedPhotoPayload = {
    expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
    photos,
  };
  memoryCache = payload;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(CLIENT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function readCachedKarnatakaDestinationPhotos(): Record<string, ApiDestinationPhotoItem | null> {
  if (memoryCache && Date.now() < memoryCache.expiresAt) {
    return memoryCache.photos;
  }
  const fromSession = readSessionCache();
  if (fromSession) {
    memoryCache = { expiresAt: Date.now() + CLIENT_CACHE_TTL_MS, photos: fromSession };
    return fromSession;
  }
  return {};
}

/**
 * Fetches verified photos for all 20 Karnataka destinations in a single cached request.
 * Reuses memory cache, sessionStorage cache, and deduplicates concurrent callers.
 */
export async function fetchKarnatakaDestinationPhotos(): Promise<
  Record<string, ApiDestinationPhotoItem | null>
> {
  if (memoryCache && Date.now() < memoryCache.expiresAt) {
    return memoryCache.photos;
  }
  const fromSession = readSessionCache();
  if (fromSession) {
    memoryCache = { expiresAt: Date.now() + CLIENT_CACHE_TTL_MS, photos: fromSession };
    return fromSession;
  }
  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async () => {
    try {
      const resp = await fetch('/api/explore/destination-photos');
      if (!resp.ok) {
        return {};
      }
      const data = (await resp.json()) as {
        photos?: Record<string, ApiDestinationPhotoItem | null>;
      };
      const photos = data.photos || {};
      const resolvedCount = Object.values(photos).filter(Boolean).length;
      if (resolvedCount > 0) {
        writeSessionCache(photos);
      }
      // Track Unsplash downloads per Unsplash API guidelines when applicable
      const unsplashItems = Object.values(photos)
        .filter((item): item is ApiDestinationPhotoItem =>
          Boolean(item && item.provider === 'unsplash' && item.downloadLocation),
        )
        .map((item) => ({
          id: item.key,
          provider: 'unsplash' as const,
          imageUrl: item.imageUrl,
          thumbUrl: item.thumbUrl,
          title: item.title,
          author: item.author,
          license: item.license,
          licenseUrl: item.licenseUrl,
          sourcePage: item.sourcePage,
          creditText: item.creditText,
          width: item.width || 0,
          height: item.height || 0,
          downloadLocation: item.downloadLocation,
        }));
      if (unsplashItems.length > 0) {
        trackUnsplashPhotosOnce(unsplashItems);
      }
      return photos;
    } catch {
      return {};
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

function toSafeCuratedUrl(url: string | undefined): string {
  if (!url || isBlockedPlaceholderImageUrl(url)) return '';
  if (isLocalAssetUrl(url) && GENERIC_ASSET_PATTERN.test(url)) return '';
  return sanitizeLiveImageUrl(url, '');
}

/**
 * Resolves the best accurate image for a destination following strict priority:
 * 1. Exact local photograph (from centralized mapping OR local non-generic imageUrl)
 * 2. Curated non-blocked HTTPS imageUrl already stored on the destination (e.g. admin-selected)
 * 3. Backend-resolved API photo (Unsplash -> Wikimedia/Wikipedia verified landmark -> Pixabay)
 * 4. Empty URL so DestinationImage renders the clean branded fallback
 */
export function resolveDestinationImage(
  dest: Destination,
  apiPhotoMap: Record<string, ApiDestinationPhotoItem | null> = {},
): ResolvedDestinationMedia {
  const entry = findKarnatakaImageEntry(dest);
  const apiPhoto = entry ? apiPhotoMap[entry.key] ?? null : null;

  const fallbackPool: string[] = [];
  const pushUnique = (candidate: string) => {
    if (candidate && !fallbackPool.includes(candidate)) {
      fallbackPool.push(candidate);
    }
  };

  // Priority 1a: Centralized exact local photograph
  const mappedLocal = entry?.localImageUrl ? sanitizeLiveImageUrl(entry.localImageUrl, '') : '';
  // Priority 1b: Local non-generic asset stored directly on the destination record
  const recordLocal =
    dest.imageUrl && isLocalAssetUrl(dest.imageUrl) && !GENERIC_ASSET_PATTERN.test(dest.imageUrl)
      ? sanitizeLiveImageUrl(dest.imageUrl, '')
      : '';
  const localExtraFiles = (dest.imageFiles || [])
    .filter((u) => isLocalAssetUrl(u) && !GENERIC_ASSET_PATTERN.test(u))
    .map((u) => sanitizeLiveImageUrl(u, ''))
    .filter(Boolean);

  // Priority 2: Valid non-blocked curated HTTPS photo on the destination record (Firestore / admin)
  const recordHttps =
    dest.imageUrl && !isLocalAssetUrl(dest.imageUrl) ? toSafeCuratedUrl(dest.imageUrl) : '';
  const extraHttpsFiles = (dest.imageFiles || [])
    .filter((u) => !isLocalAssetUrl(u))
    .map((u) => toSafeCuratedUrl(u))
    .filter(Boolean);

  // Priority 3: Backend API photo matched accurately by destination key
  const apiUrl = apiPhoto?.imageUrl ? sanitizeLiveImageUrl(apiPhoto.imageUrl, '') : '';
  const apiThumb = apiPhoto?.thumbUrl ? sanitizeLiveImageUrl(apiPhoto.thumbUrl, '') : '';

  if (mappedLocal || recordLocal) {
    const primary = mappedLocal || recordLocal;
    for (const u of [recordLocal, ...localExtraFiles, recordHttps, apiUrl, apiThumb, ...extraHttpsFiles]) {
      if (u !== primary) pushUnique(u);
    }
    return {
      imageUrl: primary,
      fallbackUrls: fallbackPool,
      source: 'local',
      credit: {
        imageUrl: primary,
        imageCredits: dest.imageCredits,
        imageAuthor: dest.imageAuthor,
        imageLicense: dest.imageLicense,
        imageLicenseUrl: dest.imageLicenseUrl,
        imageSourcePage: dest.imageSourcePage,
        imageProvider: dest.imageProvider,
      },
    };
  }

  if (recordHttps) {
    for (const u of [...extraHttpsFiles, apiUrl, apiThumb]) {
      if (u !== recordHttps) pushUnique(u);
    }
    return {
      imageUrl: recordHttps,
      fallbackUrls: fallbackPool,
      source: 'curated',
      credit: {
        imageUrl: recordHttps,
        imageCredits: dest.imageCredits,
        imageAuthor: dest.imageAuthor,
        imageLicense: dest.imageLicense,
        imageLicenseUrl: dest.imageLicenseUrl,
        imageSourcePage: dest.imageSourcePage,
        imageProvider: dest.imageProvider,
      },
    };
  }

  if (apiUrl && apiPhoto) {
    for (const u of [apiThumb, ...extraHttpsFiles]) {
      if (u !== apiUrl) pushUnique(u);
    }
    const provider: DestinationImageProvider =
      apiPhoto.provider === 'wikimedia' ||
      apiPhoto.provider === 'unsplash' ||
      apiPhoto.provider === 'pixabay'
        ? apiPhoto.provider
        : '';
    return {
      imageUrl: apiUrl,
      fallbackUrls: fallbackPool,
      source: apiPhoto.sourceTier === 'local' ? 'local' : 'api',
      credit: {
        imageUrl: apiUrl,
        imageCredits: apiPhoto.creditText,
        imageAuthor: apiPhoto.author,
        imageLicense: apiPhoto.license,
        imageLicenseUrl: apiPhoto.licenseUrl,
        imageSourcePage: apiPhoto.sourcePage,
        imageProvider: provider,
      },
    };
  }

  // Fallback check: non-blocked extra files if any
  const firstExtra = [...localExtraFiles, ...extraHttpsFiles][0] || '';
  if (firstExtra) {
    for (const u of [...localExtraFiles, ...extraHttpsFiles]) {
      if (u !== firstExtra) pushUnique(u);
    }
    return {
      imageUrl: firstExtra,
      fallbackUrls: fallbackPool,
      source: 'curated',
      credit: {
        imageUrl: firstExtra,
        imageCredits: dest.imageCredits,
        imageAuthor: dest.imageAuthor,
        imageLicense: dest.imageLicense,
        imageLicenseUrl: dest.imageLicenseUrl,
        imageSourcePage: dest.imageSourcePage,
        imageProvider: dest.imageProvider,
      },
    };
  }

  return {
    imageUrl: '',
    fallbackUrls: [],
    source: 'fallback',
    credit: { imageUrl: '' },
  };
}
