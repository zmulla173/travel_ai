import {
  formatPhotoCredit,
  isSafeHttpsPhotoUrl,
  type PhotoSearchResult,
  searchDestinationPhotos,
  stripHtml,
} from './photoSearchProvider.ts';

export interface VibePhotoCreditItem {
  key: string;
  imageUrl: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourcePage: string;
  creditText: string;
  provider: 'wikimedia';
}

export interface VibePhotosResponse {
  fetchedAt: string;
  cached: boolean;
  photos: Record<string, VibePhotoCreditItem | null>;
}

interface VibeQuerySpec {
  key: string;
  wikiTitle: string;
  query: string;
  fallbackQuery: string;
}

export const VIBE_PHOTO_QUERIES: readonly VibeQuerySpec[] = [
  {
    key: 'heritage',
    wikiTitle: 'Hampi',
    query: 'Hampi Vittala Temple stone chariot Karnataka',
    fallbackQuery: 'Mysore Palace Karnataka',
  },
  {
    key: 'temples',
    wikiTitle: 'Chennakeshava Temple, Belur',
    query: 'Chennakeshava Temple Belur Karnataka',
    fallbackQuery: 'Hoysaleswara Temple Halebidu',
  },
  {
    key: 'hills',
    wikiTitle: 'Kodagu district',
    query: 'Tadiandamol Valley Western Ghats Coorg',
    fallbackQuery: 'Chikmagalur hills Karnataka',
  },
  {
    key: 'waterfalls',
    wikiTitle: 'Jog Falls',
    query: 'Jog Falls Karnataka waterfall',
    fallbackQuery: 'Abbey Falls Coorg Karnataka',
  },
  {
    key: 'beaches',
    wikiTitle: 'Gokarna, Karnataka',
    query: 'Om Beach Gokarna Karnataka',
    fallbackQuery: 'Malpe Beach Udupi Karnataka',
  },
  {
    key: 'wildlife',
    wikiTitle: 'Nagarhole National Park',
    query: 'Nagarhole National Park wildlife Karnataka',
    fallbackQuery: 'Bandipur tiger Karnataka',
  },
  {
    key: 'coffee',
    wikiTitle: 'Coffee production in India',
    query: 'coffee plantation Coorg Karnataka',
    fallbackQuery: 'coffee estate Chikmagalur',
  },
  {
    key: 'food',
    wikiTitle: 'Masala dosa',
    query: 'Mysore masala dosa south indian food',
    fallbackQuery: 'Udupi south indian thali',
  },
  {
    key: 'trekking',
    wikiTitle: 'Kudremukh National Park',
    query: 'Kudremukh trek peak Karnataka',
    fallbackQuery: 'Sakleshpur Western Ghats Karnataka',
  },
  {
    key: 'wellness',
    wikiTitle: 'Kabini River',
    query: 'Kabini River calm sunset Karnataka',
    fallbackQuery: 'Badami Agastya Lake morning',
  },
];

const USER_AGENT = 'TaverseAI/1.0 (https://taverse.ai; Karnataka travel guide)';
const REQUEST_TIMEOUT_MS = 8000;
const CACHE_TTL_FULL_MS = 6 * 60 * 60 * 1000; // 6 hours when all vibes resolved
const CACHE_TTL_PARTIAL_MS = 5 * 60 * 1000; // 5 minutes when any vibe missed

let cachedPayload: VibePhotosResponse | null = null;
let cacheExpiresAt = 0;
let inFlightPromise: Promise<VibePhotosResponse> | null = null;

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
  extmetadata?: CommonsMetaExt;
}

interface CommonsBatchResponse {
  query?: {
    normalized?: Array<{ from?: string; to?: string }>;
    pages?: Record<string, { title?: string; imageinfo?: CommonsInfoEntry[] }>;
  };
}

/**
 * Fetches canonical Wikimedia Commons photos + full CC attribution in 2 fast batched
 * SQL-backed API calls (avoids CirrusSearch "too busy" throttling on Wikimedia Commons).
 */
async function fetchViaPageImagesBatch(): Promise<Record<string, VibePhotoCreditItem>> {
  const resolved: Record<string, VibePhotoCreditItem> = {};
  const titlesParam = VIBE_PHOTO_QUERIES.map((s) => s.wikiTitle).join('|');
  const wpUrl =
    `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titlesParam)}` +
    `&prop=pageimages&piprop=name|thumbnail&pithumbsize=1000&format=json`;
  const wpData = (await fetchJsonWithTimeout(wpUrl)) as WikiBatchResponse;

  const fileByVibeKey = new Map<string, string>();
  const thumbByVibeKey = new Map<string, string>();
  const pagesByTitle = new Map<string, WikiPageImageEntry>();
  for (const page of Object.values(wpData.query?.pages || {})) {
    if (page.title) pagesByTitle.set(page.title.toLowerCase(), page);
  }

  for (const spec of VIBE_PHOTO_QUERIES) {
    const entry = pagesByTitle.get(spec.wikiTitle.toLowerCase());
    if (entry?.pageimage) {
      fileByVibeKey.set(spec.key, entry.pageimage);
      if (isSafeHttpsPhotoUrl(entry.thumbnail?.source)) {
        thumbByVibeKey.set(spec.key, entry.thumbnail.source.trim());
      }
    }
  }

  const fileNames = Array.from(new Set(fileByVibeKey.values()));
  if (fileNames.length === 0) return resolved;

  const fileTitlesParam = fileNames.map((n) => `File:${n}`).join('|');
  const commonsUrl =
    `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileTitlesParam)}` +
    `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1000&format=json`;
  const commonsData = (await fetchJsonWithTimeout(commonsUrl)) as CommonsBatchResponse;

  const infoByFileKey = new Map<string, { title: string; info: CommonsInfoEntry }>();
  for (const page of Object.values(commonsData.query?.pages || {})) {
    const info = page.imageinfo?.[0];
    if (!page.title || !info) continue;
    const normalized = page.title.replace(/^File:/i, '').replace(/ /g, '_').toLowerCase();
    infoByFileKey.set(normalized, { title: page.title, info });
  }

  for (const [key, fileName] of fileByVibeKey.entries()) {
    const lookupKey = fileName.replace(/ /g, '_').toLowerCase();
    const hit = infoByFileKey.get(lookupKey);
    const info = hit?.info;
    const imageUrl = isSafeHttpsPhotoUrl(info?.thumburl)
      ? info.thumburl.trim()
      : thumbByVibeKey.get(key) || (isSafeHttpsPhotoUrl(info?.url) ? info.url.trim() : '');
    if (!imageUrl) continue;

    const meta = info?.extmetadata || {};
    const author = stripHtml(meta.Artist?.value, 160) || 'Wikimedia Commons contributor';
    const license =
      stripHtml(meta.LicenseShortName?.value, 120) ||
      stripHtml(meta.UsageTerms?.value, 120) ||
      'Wikimedia Commons License';
    const licenseUrl = isSafeHttpsPhotoUrl(meta.LicenseUrl?.value)
      ? meta.LicenseUrl.value.trim()
      : '';
    const sourcePage = isSafeHttpsPhotoUrl(info?.descriptionurl)
      ? info.descriptionurl.trim()
      : `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileName)}`;
    const cleanTitle =
      stripHtml(meta.ObjectName?.value, 120) ||
      fileName.replace(/\.[a-zA-Z0-9]+$/, '').replace(/_/g, ' ').slice(0, 120);

    resolved[key] = {
      key,
      imageUrl,
      title: cleanTitle,
      author,
      license,
      licenseUrl,
      sourcePage,
      creditText: formatPhotoCredit(author, license, 'wikimedia'),
      provider: 'wikimedia',
    };
  }

  return resolved;
}

function toCreditItem(key: string, photo: PhotoSearchResult): VibePhotoCreditItem {
  return {
    key,
    imageUrl: photo.thumbUrl || photo.imageUrl,
    title: photo.title,
    author: photo.author,
    license: photo.license,
    licenseUrl: photo.licenseUrl,
    sourcePage: photo.sourcePage,
    creditText: photo.creditText,
    provider: 'wikimedia',
  };
}

export async function getVibeQuizPhotos(forceRefresh = false): Promise<VibePhotosResponse> {
  const now = Date.now();
  if (!forceRefresh && cachedPayload && now < cacheExpiresAt) {
    return { ...cachedPayload, cached: true };
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    let batched: Record<string, VibePhotoCreditItem> = {};
    try {
      batched = await fetchViaPageImagesBatch();
    } catch {
      batched = {};
    }

    const photos: Record<string, VibePhotoCreditItem | null> = {};
    for (const spec of VIBE_PHOTO_QUERIES) {
      if (batched[spec.key]) {
        photos[spec.key] = batched[spec.key];
        continue;
      }
      // Fallback to search only for any vibe missing from the batched lookup
      try {
        const searchRes = await searchDestinationPhotos(spec.query, 'wikimedia', 4);
        const pick = searchRes.results[0];
        photos[spec.key] = pick
          ? toCreditItem(spec.key, pick)
          : cachedPayload?.photos[spec.key] ?? null;
      } catch {
        photos[spec.key] = cachedPayload?.photos[spec.key] ?? null;
      }
    }

    const allResolved = VIBE_PHOTO_QUERIES.every((spec) => Boolean(photos[spec.key]));
    const payload: VibePhotosResponse = {
      fetchedAt: new Date().toISOString(),
      cached: false,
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
