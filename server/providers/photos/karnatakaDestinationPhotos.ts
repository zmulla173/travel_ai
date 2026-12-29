import {
  formatPhotoCredit,
  getPhotoProvidersAvailability,
  isSafeLiveHttpsPhotoUrl,
  searchDestinationPhotos,
  stripHtml,
  type PhotoProvider,
  type PhotoProviderAvailability,
  type PhotoSearchResult,
} from './photoSearchProvider.ts';

export interface KarnatakaDestinationPhotoSpec {
  /** Canonical slug matching destinations_597ca0e9.csv / seedDestinations.ts */
  key: string;
  /** Display name matching karnataka_places_photo_gallery_31a946cb.html */
  name: string;
  /** Alternate names/slugs seen in Firestore or editorial seeds */
  aliases: string[];
  /** Optional local asset path in /public/images/ (Priority 1 — highest) */
  localImageUrl?: string;
  /** Exact Wikipedia article title for verified landmark photo lookup */
  wikiTitle: string;
  /** Alternate Wikipedia title if the primary article lacks a good bitmap photo */
  wikiFallbackTitle?: string;
  /** Search query used for Unsplash / Pixabay / Wikimedia fallback search */
  searchQuery: string;
}

export interface ResolvedDestinationPhoto {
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
  provider: PhotoProvider | 'local';
  sourceTier: 'local' | 'api';
  downloadLocation?: string;
  width?: number;
  height?: number;
}

export interface KarnatakaDestinationPhotosResponse {
  fetchedAt: string;
  cached: boolean;
  providersAvailable: PhotoProviderAvailability;
  photos: Record<string, ResolvedDestinationPhoto | null>;
}

/**
 * Centralized server-side mapping for all 20 Karnataka destinations from
 * public/assets/aistudio/karnataka_places_photo_gallery_31a946cb.html.
 *
 * Priority order enforced by getKarnatakaDestinationPhotos():
 * 1. localImageUrl (if an exact local photograph exists in /public/images/)
 * 2. Configured external image APIs (Unsplash -> Pixabay -> Wikimedia Commons / Wikipedia verified landmark)
 * 3. null (caller renders clean branded fallback UI — never random loremflickr images)
 */
export const KARNATAKA_DESTINATION_PHOTO_SPECS: readonly KarnatakaDestinationPhotoSpec[] = [
  {
    key: 'hampi',
    name: 'Hampi',
    aliases: ['hampi', 'hampi-karnataka'],
    wikiTitle: 'Hampi',
    wikiFallbackTitle: 'Vittala Temple, Hampi',
    searchQuery: 'Hampi Vijayanagara temple ruins Karnataka',
  },
  {
    key: 'mysuru',
    name: 'Mysuru',
    aliases: ['mysuru', 'mysore', 'mysuru-karnataka'],
    wikiTitle: 'Mysore Palace',
    wikiFallbackTitle: 'Mysore',
    searchQuery: 'Mysore Palace Mysuru Karnataka',
  },
  {
    key: 'bengaluru',
    name: 'Bengaluru',
    aliases: ['bengaluru', 'bangalore', 'bengaluru-karnataka'],
    wikiTitle: 'Vidhana Soudha',
    wikiFallbackTitle: 'Bangalore',
    searchQuery: 'Vidhana Soudha Bengaluru Bangalore Karnataka',
  },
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
    wikiTitle: 'Madikeri',
    wikiFallbackTitle: 'Abbey Falls',
    searchQuery: 'Coorg Madikeri hills coffee estate Karnataka',
  },
  {
    key: 'chikkamagaluru',
    name: 'Chikkamagaluru',
    aliases: ['chikkamagaluru', 'chikmagalur', 'chikkamagaluru-karnataka'],
    wikiTitle: 'Mullayanagiri',
    wikiFallbackTitle: 'Chikmagalur',
    searchQuery: 'Mullayanagiri Chikkamagaluru hills Karnataka',
  },
  {
    key: 'gokarna',
    name: 'Gokarna',
    aliases: ['gokarna', 'gokarna-karnataka'],
    wikiTitle: 'Om Beach',
    wikiFallbackTitle: 'Gokarna, Karnataka',
    searchQuery: 'Om Beach Gokarna Karnataka coast',
  },
  {
    key: 'udupi',
    name: 'Udupi',
    aliases: ['udupi', 'udupi-karnataka'],
    wikiTitle: 'Udupi Sri Krishna Matha',
    wikiFallbackTitle: 'St. Mary\'s Islands',
    searchQuery: 'Udupi Sri Krishna Matha temple Karnataka',
  },
  {
    key: 'mangaluru',
    name: 'Mangaluru',
    aliases: ['mangaluru', 'mangalore', 'mangaluru-karnataka'],
    wikiTitle: 'Panambur Beach',
    wikiFallbackTitle: 'St. Aloysius Chapel, Mangalore',
    searchQuery: 'Mangaluru Mangalore coast beach Karnataka',
  },
  {
    key: 'murudeshwar',
    name: 'Murudeshwar',
    aliases: ['murudeshwar', 'murdeshwar', 'murudeshwar-karnataka'],
    wikiTitle: 'Murdeshwar',
    wikiFallbackTitle: 'Murudeshwar Temple',
    searchQuery: 'Murudeshwar Shiva statue temple sea Karnataka',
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
    wikiTitle: 'Badami cave temples',
    wikiFallbackTitle: 'Pattadakal',
    searchQuery: 'Badami cave temples Agastya Lake Karnataka',
  },
  {
    key: 'vijayapura',
    name: 'Vijayapura',
    aliases: ['vijayapura', 'bijapur', 'vijayapura-karnataka'],
    wikiTitle: 'Gol Gumbaz',
    wikiFallbackTitle: 'Ibrahim Rauza',
    searchQuery: 'Gol Gumbaz Vijayapura Bijapur Karnataka',
  },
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
    wikiTitle: 'Chennakeshava Temple, Belur',
    wikiFallbackTitle: 'Hoysaleswara Temple',
    searchQuery: 'Chennakeshava Temple Belur Hoysala Karnataka',
  },
  {
    key: 'shravanabelagola',
    name: 'Shravanabelagola',
    aliases: ['shravanabelagola', 'shravanabelagola-karnataka'],
    wikiTitle: 'Gommateshwara statue',
    wikiFallbackTitle: 'Shravanabelagola',
    searchQuery: 'Shravanabelagola Gommateshwara statue Karnataka',
  },
  {
    key: 'dandeli',
    name: 'Dandeli',
    aliases: ['dandeli', 'dandeli-karnataka'],
    wikiTitle: 'Kali River (Karnataka)',
    wikiFallbackTitle: 'Dandeli',
    searchQuery: 'Dandeli Kali River forest Karnataka',
  },
  {
    key: 'jog-falls',
    name: 'Jog Falls',
    aliases: ['jog-falls', 'jog-falls-karnataka', 'jog falls'],
    wikiTitle: 'Jog Falls',
    wikiFallbackTitle: 'Sharavati River',
    searchQuery: 'Jog Falls waterfall Sharavathi Karnataka',
  },
  {
    key: 'kabini',
    name: 'Kabini',
    aliases: ['kabini', 'kabini-karnataka'],
    wikiTitle: 'Kabini River',
    wikiFallbackTitle: 'Nagarhole National Park',
    searchQuery: 'Kabini River Nagarhole wildlife Karnataka',
  },
  {
    key: 'bandipur',
    name: 'Bandipur',
    aliases: ['bandipur', 'bandipur-karnataka'],
    wikiTitle: 'Bandipur National Park',
    wikiFallbackTitle: 'Himavad Gopalaswamy Betta',
    searchQuery: 'Bandipur National Park tiger reserve Karnataka',
  },
  {
    key: 'sakleshpur',
    name: 'Sakleshpur',
    aliases: ['sakleshpur', 'sakleshpur-karnataka'],
    wikiTitle: 'Manjarabad Fort',
    wikiFallbackTitle: 'Sakleshpur',
    searchQuery: 'Manjarabad Fort Sakleshpur Western Ghats Karnataka',
  },
  {
    key: 'karwar',
    name: 'Karwar',
    aliases: ['karwar', 'karwar-karnataka'],
    wikiTitle: 'Karwar',
    wikiFallbackTitle: 'Devbagh',
    searchQuery: 'Karwar beach coast Kali river Karnataka',
  },
  {
    key: 'chitradurga',
    name: 'Chitradurga',
    aliases: ['chitradurga', 'chitradurga-karnataka'],
    wikiTitle: 'Chitradurga Fort',
    wikiFallbackTitle: 'Chitradurga',
    searchQuery: 'Chitradurga Fort Karnataka hill fort',
  },
];

const USER_AGENT = 'TaverseAI/1.0 (https://taverse.ai; Karnataka destination gallery)';
const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_FULL_MS = 6 * 60 * 60 * 1000; // 6 hours when all 20 resolved
const CACHE_TTL_PARTIAL_MS = 5 * 60 * 1000; // 5 minutes when any missed

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const NON_PHOTO_FILE_PATTERN =
  /\b(map|locator|logo|icon|flag|coat_of_arms|coat of arms|seal|diagram|chart|graph|signature|stamp|poster|banner|emblem|sketch|plan|layout|route|census|svg)\b/i;

let cachedPayload: KarnatakaDestinationPhotosResponse | null = null;
let cacheExpiresAt = 0;
let inFlightPromise: Promise<KarnatakaDestinationPhotosResponse> | null = null;

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

interface WikiPageImageEntry {
  title?: string;
  pageimage?: string;
  thumbnail?: { source?: string; width?: number; height?: number };
}

interface WikiBatchResponse {
  query?: {
    normalized?: Array<{ from?: string; to?: string }>;
    redirects?: Array<{ from?: string; to?: string }>;
    pages?: Record<string, WikiPageImageEntry>;
  };
}

interface CommonsMetaExt {
  Artist?: { value?: string };
  LicenseShortName?: { value?: string };
  LicenseUrl?: { value?: string };
  UsageTerms?: { value?: string };
  ObjectName?: { value?: string };
}

interface CommonsInfoEntry {
  url?: string;
  thumburl?: string;
  descriptionurl?: string;
  mime?: string;
  width?: number;
  height?: number;
  thumbwidth?: number;
  thumbheight?: number;
  extmetadata?: CommonsMetaExt;
}

interface CommonsBatchResponse {
  query?: {
    pages?: Record<string, { title?: string; imageinfo?: CommonsInfoEntry[] }>;
  };
}

function isUsablePhotoFileName(fileName: string | undefined): fileName is string {
  if (!fileName) return false;
  if (/\.(svg|gif|pdf|tif|tiff)$/i.test(fileName)) return false;
  return !NON_PHOTO_FILE_PATTERN.test(fileName);
}

/**
 * Fetches verified Wikipedia/Wikimedia Commons photos for a batch of article titles
 * using 2 fast SQL-backed API calls (avoids search throttling and guarantees accuracy).
 */
async function fetchViaPageImagesBatch(
  specs: readonly KarnatakaDestinationPhotoSpec[],
  useFallbackTitle = false,
): Promise<Map<string, ResolvedDestinationPhoto>> {
  const resolved = new Map<string, ResolvedDestinationPhoto>();
  const targetSpecs = specs.filter((s) =>
    useFallbackTitle ? Boolean(s.wikiFallbackTitle) : Boolean(s.wikiTitle),
  );
  if (targetSpecs.length === 0) return resolved;

  const titleForSpec = (s: KarnatakaDestinationPhotoSpec) =>
    (useFallbackTitle ? s.wikiFallbackTitle : s.wikiTitle) || s.wikiTitle;

  const titlesParam = Array.from(new Set(targetSpecs.map(titleForSpec))).join('|');
  const wpUrl =
    `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titlesParam)}` +
    `&redirects=1&prop=pageimages&piprop=name|thumbnail&pithumbsize=960&format=json`;
  const wpData = (await fetchJsonWithTimeout(wpUrl)) as WikiBatchResponse;

  // Map normalized + redirected titles back to canonical final page title
  const canonicalAlias = new Map<string, string>();
  for (const n of wpData.query?.normalized || []) {
    if (n.from && n.to) canonicalAlias.set(n.from.toLowerCase(), n.to.toLowerCase());
  }
  for (const r of wpData.query?.redirects || []) {
    if (r.from && r.to) canonicalAlias.set(r.from.toLowerCase(), r.to.toLowerCase());
  }

  const resolvePageTitleKey = (raw: string): string => {
    let cur = raw.toLowerCase();
    for (let i = 0; i < 4; i++) {
      const next = canonicalAlias.get(cur);
      if (!next || next === cur) break;
      cur = next;
    }
    return cur;
  };

  const pagesByTitle = new Map<string, WikiPageImageEntry>();
  for (const page of Object.values(wpData.query?.pages || {})) {
    if (page.title) pagesByTitle.set(page.title.toLowerCase(), page);
  }

  const fileByKey = new Map<string, string>();
  const thumbByKey = new Map<string, { url: string; width: number; height: number }>();

  for (const spec of targetSpecs) {
    const requested = titleForSpec(spec);
    const entry = pagesByTitle.get(resolvePageTitleKey(requested));
    if (!entry || !isUsablePhotoFileName(entry.pageimage)) continue;
    fileByKey.set(spec.key, entry.pageimage);
    const thumbUrl = entry.thumbnail?.source;
    if (isSafeLiveHttpsPhotoUrl(thumbUrl)) {
      thumbByKey.set(spec.key, {
        url: thumbUrl.trim(),
        width: Number(entry.thumbnail?.width || 0),
        height: Number(entry.thumbnail?.height || 0),
      });
    }
  }

  const uniqueFiles = Array.from(new Set(fileByKey.values()));
  if (uniqueFiles.length === 0) return resolved;

  const fileTitlesParam = uniqueFiles.map((n) => `File:${n}`).join('|');
  const commonsUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileTitlesParam)}` +
    `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960&format=json`;
  const commonsData = (await fetchJsonWithTimeout(commonsUrl)) as CommonsBatchResponse;

  const infoByFileKey = new Map<string, CommonsInfoEntry>();
  for (const page of Object.values(commonsData.query?.pages || {})) {
    const info = page.imageinfo?.[0];
    if (!page.title || !info) continue;
    const normalized = page.title.replace(/^File:/i, '').replace(/ /g, '_').toLowerCase();
    infoByFileKey.set(normalized, info);
  }

  for (const spec of targetSpecs) {
    const fileName = fileByKey.get(spec.key);
    if (!fileName) continue;
    const info = infoByFileKey.get(fileName.replace(/ /g, '_').toLowerCase());
    if (info?.mime && !ALLOWED_MIME.has(info.mime)) continue;

    const thumbEntry = thumbByKey.get(spec.key);
    const imageUrl = isSafeLiveHttpsPhotoUrl(info?.thumburl)
      ? info.thumburl.trim()
      : thumbEntry?.url || (isSafeLiveHttpsPhotoUrl(info?.url) ? info.url.trim() : '');
    if (!imageUrl) continue;

    const width = Number(info?.thumbwidth || info?.width || thumbEntry?.width || 0);
    const height = Number(info?.thumbheight || info?.height || thumbEntry?.height || 0);
    if ((info?.width || width) > 0 && (info?.width || width) < 400) continue;

    const meta = info?.extmetadata || {};
    const author = stripHtml(meta.Artist?.value, 160) || 'Wikimedia Commons contributor';
    const license =
      stripHtml(meta.LicenseShortName?.value, 120) ||
      stripHtml(meta.UsageTerms?.value, 120) ||
      'Wikimedia Commons License';
    const licenseUrl = isSafeLiveHttpsPhotoUrl(meta.LicenseUrl?.value)
      ? meta.LicenseUrl.value.trim()
      : '';
    const sourcePage = isSafeLiveHttpsPhotoUrl(info?.descriptionurl)
      ? info.descriptionurl.trim()
      : `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileName)}`;
    const cleanTitle =
      stripHtml(meta.ObjectName?.value, 120) ||
      fileName.replace(/\.[a-zA-Z0-9]+$/, '').replace(/_/g, ' ').slice(0, 120);

    resolved.set(spec.key, {
      key: spec.key,
      name: spec.name,
      imageUrl,
      thumbUrl: thumbEntry?.url || imageUrl,
      title: cleanTitle,
      author,
      license,
      licenseUrl,
      sourcePage,
      creditText: formatPhotoCredit(author, license, 'wikimedia'),
      provider: 'wikimedia',
      sourceTier: 'api',
      width,
      height,
    });
  }

  return resolved;
}

function fromSearchResult(
  spec: KarnatakaDestinationPhotoSpec,
  photo: PhotoSearchResult,
): ResolvedDestinationPhoto {
  return {
    key: spec.key,
    name: spec.name,
    imageUrl: photo.imageUrl,
    thumbUrl: photo.thumbUrl || photo.imageUrl,
    title: photo.title,
    author: photo.author,
    license: photo.license,
    licenseUrl: photo.licenseUrl,
    sourcePage: photo.sourcePage,
    creditText: photo.creditText,
    provider: photo.provider,
    sourceTier: 'api',
    downloadLocation: photo.downloadLocation,
    width: photo.width,
    height: photo.height,
  };
}

export async function getKarnatakaDestinationPhotos(
  forceRefresh = false,
): Promise<KarnatakaDestinationPhotosResponse> {
  const now = Date.now();
  if (!forceRefresh && cachedPayload && now < cacheExpiresAt) {
    return { ...cachedPayload, cached: true };
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    const providersAvailable = getPhotoProvidersAvailability();
    const photos: Record<string, ResolvedDestinationPhoto | null> = {};
    const pendingForApi: KarnatakaDestinationPhotoSpec[] = [];

    // Priority 1: Local exact destination photograph configured in centralized mapping
    for (const spec of KARNATAKA_DESTINATION_PHOTO_SPECS) {
      if (spec.localImageUrl) {
        photos[spec.key] = {
          key: spec.key,
          name: spec.name,
          imageUrl: spec.localImageUrl,
          thumbUrl: spec.localImageUrl,
          title: spec.name,
          author: 'Taverse AI local asset',
          license: '',
          licenseUrl: '',
          sourcePage: '',
          creditText: 'Local asset',
          provider: 'local',
          sourceTier: 'local',
        };
      } else {
        pendingForApi.push(spec);
      }
    }

    // Priority 2a: If Unsplash API is configured, try Unsplash first for missing local photos
    if (providersAvailable.unsplash && pendingForApi.length > 0) {
      const stillPending: KarnatakaDestinationPhotoSpec[] = [];
      await Promise.all(
        pendingForApi.map(async (spec) => {
          try {
            const res = await searchDestinationPhotos(spec.searchQuery, 'unsplash', 3);
            const pick = res.results[0];
            if (pick) {
              photos[spec.key] = fromSearchResult(spec, pick);
              return;
            }
          } catch {
            // Fall through to next provider
          }
          stillPending.push(spec);
        }),
      );
      pendingForApi.length = 0;
      pendingForApi.push(...stillPending);
    }

    // Priority 2b: Verified Wikipedia / Wikimedia Commons landmark photos in 2 batched calls
    if (pendingForApi.length > 0) {
      const primaryBatch = await fetchViaPageImagesBatch(pendingForApi, false).catch(
        () => new Map<string, ResolvedDestinationPhoto>(),
      );
      for (const spec of pendingForApi) {
        const hit = primaryBatch.get(spec.key);
        if (hit) photos[spec.key] = hit;
      }

      const missingAfterPrimary = pendingForApi.filter((s) => !photos[s.key]);
      if (missingAfterPrimary.length > 0) {
        const fallbackBatch = await fetchViaPageImagesBatch(missingAfterPrimary, true).catch(
          () => new Map<string, ResolvedDestinationPhoto>(),
        );
        for (const spec of missingAfterPrimary) {
          const hit = fallbackBatch.get(spec.key);
          if (hit) photos[spec.key] = hit;
        }
      }

      // Priority 2c: Pixabay or Wikimedia search fallback for any remaining destination
      const missingAfterBatch = pendingForApi.filter((s) => !photos[s.key]);
      for (const spec of missingAfterBatch) {
        let resolved: ResolvedDestinationPhoto | null = null;
        if (providersAvailable.pixabay) {
          try {
            const pix = await searchDestinationPhotos(spec.searchQuery, 'pixabay', 3);
            if (pix.results[0]) resolved = fromSearchResult(spec, pix.results[0]);
          } catch {
            // Continue to Wikimedia search
          }
        }
        if (!resolved) {
          try {
            const wiki = await searchDestinationPhotos(spec.searchQuery, 'wikimedia', 4);
            if (wiki.results[0]) resolved = fromSearchResult(spec, wiki.results[0]);
          } catch {
            // Keep null -> branded fallback
          }
        }
        photos[spec.key] = resolved ?? cachedPayload?.photos[spec.key] ?? null;
      }
    }

    const allResolved = KARNATAKA_DESTINATION_PHOTO_SPECS.every((s) => Boolean(photos[s.key]));
    const payload: KarnatakaDestinationPhotosResponse = {
      fetchedAt: new Date().toISOString(),
      cached: false,
      providersAvailable,
      photos,
    };

    cachedPayload = payload;
    cacheExpiresAt = Date.now() + (allResolved ? CACHE_TTL_FULL_MS : CACHE_TTL_PARTIAL_MS);
    return payload;
  })();

  try {
    return await inFlightPromise;
  } finally {
    inFlightPromise = null;
  }
}
