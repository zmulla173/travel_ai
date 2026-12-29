import { DiscoveryTtlCache } from '../discovery/discoveryCache.ts';

export type PhotoProvider = 'wikimedia' | 'pixabay' | 'unsplash';
export type PhotoSearchMode = 'auto' | PhotoProvider;

export interface PhotoSearchResult {
  id: string;
  provider: PhotoProvider;
  imageUrl: string;
  thumbUrl: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourcePage: string;
  creditText: string;
  width: number;
  height: number;
  downloadLocation?: string;
  ephemeralUrl?: boolean;
  verifiedMatch?: boolean;
}

export interface PhotoProviderAvailability {
  wikimedia: true;
  pixabay: boolean;
  unsplash: boolean;
}

export interface PhotoSearchResponse {
  query: string;
  providerRequested: PhotoSearchMode;
  providersUsed: PhotoProvider[];
  providersAvailable: PhotoProviderAvailability;
  results: PhotoSearchResult[];
  notice?: string;
}

const SAFE_HTTPS_URL_PATTERN = /^https:\/\/[a-zA-Z0-9\-._~:/?#@!$&()*+,;=%]+$/;
const MAX_URL_LENGTH = 500;
const MAX_LIVE_URL_LENGTH = 1400;
const REQUEST_TIMEOUT_MS = 3500;
const WIKIMEDIA_USER_AGENT = 'TaverseAI/1.0 (https://taverse.app; travel discovery)';
const ALLOWED_WIKIMEDIA_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const NON_PHOTO_TITLE_PATTERN =
  /\b(map|locator|logo|icon|flag|coat of arms|seal|diagram|chart|graph|signature|stamp|poster|banner|emblem|sketch|plan|layout|route|census|svg)\b/i;

// Keep Pixabay cached strictly under 24h per API terms; Wikimedia/Unsplash safe for 10h too.
const PHOTO_CACHE_TTL_MS = 10 * 60 * 60 * 1000;
const photoQueryCache = new DiscoveryTtlCache<PhotoSearchResponse>(300);

function isConfiguredSecret(value: string | undefined, placeholderPrefix: string): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith(placeholderPrefix)) return false;
  return true;
}

export function getPhotoProvidersAvailability(): PhotoProviderAvailability {
  return {
    wikimedia: true,
    pixabay: isConfiguredSecret(process.env.PIXABAY_API_KEY, 'MY_PIXABAY'),
    unsplash: isConfiguredSecret(process.env.UNSPLASH_ACCESS_KEY, 'MY_UNSPLASH'),
  };
}

export function isSafeHttpsPhotoUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;
  return SAFE_HTTPS_URL_PATTERN.test(trimmed);
}

export function isSafeLiveHttpsPhotoUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_LIVE_URL_LENGTH) return false;
  return SAFE_HTTPS_URL_PATTERN.test(trimmed);
}

export function stripHtml(raw: unknown, maxLen = 160): string {
  if (typeof raw !== 'string') return '';
  const withoutTags = raw.replace(/<[^>]*>/g, ' ');
  const decoded = withoutTags
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
  return decoded.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function formatPhotoCredit(
  author: string,
  license: string,
  provider: PhotoProvider,
): string {
  const providerLabel =
    provider === 'wikimedia'
      ? 'Wikimedia Commons'
      : provider === 'pixabay'
        ? 'Pixabay'
        : 'Unsplash';
  const parts: string[] = [];
  if (author) parts.push(`Photo by ${author}`);
  if (license) parts.push(license);
  parts.push(`via ${providerLabel}`);
  return parts.join(' · ').slice(0, 500);
}

async function fetchJsonWithTimeout(url: string, init: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const resp = await fetch(url, { ...init, signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

interface WikimediaExtMeta {
  Artist?: { value?: string };
  LicenseShortName?: { value?: string };
  LicenseUrl?: { value?: string };
  UsageTerms?: { value?: string };
  ObjectName?: { value?: string };
}

interface WikimediaImageInfo {
  url?: string;
  thumburl?: string;
  descriptionurl?: string;
  mime?: string;
  width?: number;
  height?: number;
  thumbwidth?: number;
  thumbheight?: number;
  extmetadata?: WikimediaExtMeta;
}

interface WikimediaPage {
  pageid?: number;
  title?: string;
  index?: number;
  pageimage?: string;
  imageinfo?: WikimediaImageInfo[];
}

interface WikimediaResponse {
  error?: { code?: string; info?: string };
  query?: { pages?: Record<string, WikimediaPage> };
}

function mapWikimediaPagesToResults(
  pages: WikimediaPage[],
  fallbackQuery: string,
  limit: number,
): PhotoSearchResult[] {
  const results: PhotoSearchResult[] = [];
  for (const page of pages) {
    if (results.length >= limit) break;
    const info = page.imageinfo?.[0];
    if (!info) continue;
    if (!info.mime || !ALLOWED_WIKIMEDIA_MIME.has(info.mime)) continue;
    const rawTitle = (page.title || '').replace(/^File:/i, '').replace(/\.[a-zA-Z0-9]+$/, '');
    if (NON_PHOTO_TITLE_PATTERN.test(rawTitle)) continue;

    const width = Number(info.thumbwidth || info.width || 0);
    const height = Number(info.thumbheight || info.height || 0);
    if ((info.width || 0) < 400) continue;

    const candidateUrl = isSafeLiveHttpsPhotoUrl(info.thumburl)
      ? info.thumburl.trim()
      : isSafeLiveHttpsPhotoUrl(info.url)
        ? info.url.trim()
        : '';
    if (!candidateUrl) continue;

    const rawFile = (page.title || '').replace(/^File:/i, '');
    const fallbackSourcePage = rawFile
      ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(rawFile)}`
      : '';
    const sourcePage = isSafeLiveHttpsPhotoUrl(info.descriptionurl)
      ? info.descriptionurl.trim()
      : isSafeLiveHttpsPhotoUrl(fallbackSourcePage)
        ? fallbackSourcePage
        : '';
    const meta = info.extmetadata || {};
    const author = stripHtml(meta.Artist?.value, 160) || 'Wikimedia Commons contributor';
    const license =
      stripHtml(meta.LicenseShortName?.value, 120) ||
      stripHtml(meta.UsageTerms?.value, 120) ||
      'Wikimedia Commons License';
    const licenseUrl = isSafeLiveHttpsPhotoUrl(meta.LicenseUrl?.value)
      ? meta.LicenseUrl.value.trim()
      : '';
    const cleanTitle =
      stripHtml(meta.ObjectName?.value, 120) || rawTitle.replace(/_/g, ' ').slice(0, 120);

    results.push({
      id: `wikimedia-${page.pageid ?? results.length}`,
      provider: 'wikimedia',
      imageUrl: candidateUrl,
      thumbUrl: candidateUrl,
      title: cleanTitle || fallbackQuery,
      author,
      license,
      licenseUrl,
      sourcePage,
      creditText: formatPhotoCredit(author, license, 'wikimedia'),
      width,
      height,
    });
  }
  return results;
}

async function fetchWikipediaArticlePhotos(
  query: string,
  limit: number,
): Promise<PhotoSearchResult[]> {
  const openSearchUrl =
    `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}` +
    `&limit=8&namespace=0&format=json`;
  const openSearchData = (await fetchJsonWithTimeout(openSearchUrl, {
    headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' },
  })) as unknown[];

  const titles = Array.isArray(openSearchData?.[1])
    ? (openSearchData[1] as unknown[]).filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];
  if (titles.length === 0) return [];

  const wpParams = new URLSearchParams({
    action: 'query',
    titles: titles.slice(0, 8).join('|'),
    prop: 'pageimages',
    piprop: 'name',
    redirects: '1',
    format: 'json',
  });
  const wpData = (await fetchJsonWithTimeout(
    `https://en.wikipedia.org/w/api.php?${wpParams.toString()}`,
    { headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' } },
  )) as {
    query?: {
      pages?: Record<
        string,
        {
          pageimage?: string;
        }
      >;
    };
  };

  const collectedFiles: string[] = [];
  for (const page of Object.values(wpData.query?.pages || {})) {
    if (page.pageimage && !NON_PHOTO_TITLE_PATTERN.test(page.pageimage)) {
      collectedFiles.push(
        page.pageimage.startsWith('File:') ? page.pageimage : `File:${page.pageimage}`,
      );
    }
  }

  const uniqueFiles = Array.from(new Set(collectedFiles)).slice(0, Math.max(limit * 2, 10));
  if (uniqueFiles.length === 0) return [];

  const commonsParams = new URLSearchParams({
    action: 'query',
    titles: uniqueFiles.join('|'),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '600',
    format: 'json',
  });
  const commonsData = (await fetchJsonWithTimeout(
    `https://commons.wikimedia.org/w/api.php?${commonsParams.toString()}`,
    { headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' } },
  )) as WikimediaResponse;

  if (commonsData.error) return [];
  const pages = Object.values(commonsData.query?.pages || {});
  return mapWikimediaPagesToResults(pages, query, limit).map((item) => ({
    ...item,
    verifiedMatch: true,
  }));
}

async function searchWikimediaCommons(
  query: string,
  limit: number,
): Promise<PhotoSearchResult[]> {
  const searchLimit = Math.min(25, Math.max(limit * 2, 12));
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: String(searchLimit),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '600',
    format: 'json',
  });

  const [articlePhotos, commonsResp] = await Promise.all([
    fetchWikipediaArticlePhotos(query, Math.min(limit, 6)).catch(() => []),
    fetchJsonWithTimeout(
      `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
      {
        headers: {
          'User-Agent': WIKIMEDIA_USER_AGENT,
          Accept: 'application/json',
        },
      },
    )
      .then((res) => res as WikimediaResponse)
      .catch(() => null),
  ]);

  const commonsPages = commonsResp?.error
    ? []
    : Object.values(commonsResp?.query?.pages || {}).sort(
        (a, b) => (a.index ?? 999) - (b.index ?? 999),
      );
  const commonsResults = mapWikimediaPagesToResults(commonsPages, query, limit);

  const merged: PhotoSearchResult[] = [];
  const seen = new Set<string>();
  for (const item of [...articlePhotos, ...commonsResults]) {
    if (!seen.has(item.imageUrl) && merged.length < limit) {
      seen.add(item.imageUrl);
      merged.push(item);
    }
  }
  return merged;
}

interface UnsplashPhoto {
  id?: string;
  alt_description?: string | null;
  description?: string | null;
  width?: number;
  height?: number;
  urls?: { regular?: string; small?: string };
  links?: { html?: string; download_location?: string };
  user?: { name?: string };
}

interface UnsplashResponse {
  results?: UnsplashPhoto[];
}

async function searchUnsplash(query: string, limit: number): Promise<PhotoSearchResult[]> {
  const key = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
  if (!isConfiguredSecret(key, 'MY_UNSPLASH')) return [];

  const params = new URLSearchParams({
    query,
    per_page: String(Math.min(20, Math.max(1, limit))),
    orientation: 'landscape',
    content_filter: 'high',
  });
  const data = (await fetchJsonWithTimeout(
    `https://api.unsplash.com/search/photos?${params.toString()}`,
    {
      headers: {
        Authorization: `Client-ID ${key}`,
        'Accept-Version': 'v1',
        Accept: 'application/json',
      },
    },
  )) as UnsplashResponse;

  const results: PhotoSearchResult[] = [];
  for (const photo of data.results || []) {
    const imageUrl = isSafeLiveHttpsPhotoUrl(photo.urls?.regular)
      ? photo.urls.regular.trim()
      : isSafeLiveHttpsPhotoUrl(photo.urls?.small)
        ? photo.urls.small.trim()
        : '';
    if (!imageUrl) continue;
    const thumbUrl = isSafeLiveHttpsPhotoUrl(photo.urls?.small)
      ? photo.urls.small.trim()
      : imageUrl;
    const author = stripHtml(photo.user?.name, 160) || 'Unsplash photographer';
    const rawHtml = photo.links?.html || '';
    const refUrl = rawHtml
      ? `${rawHtml}${rawHtml.includes('?') ? '&' : '?'}utm_source=taverse_ai&utm_medium=referral`
      : '';
    const sourcePage = isSafeLiveHttpsPhotoUrl(refUrl)
      ? refUrl
      : isSafeLiveHttpsPhotoUrl(rawHtml)
        ? rawHtml
        : '';
    const downloadLocation =
      typeof photo.links?.download_location === 'string' &&
      photo.links.download_location.startsWith('https://api.unsplash.com/') &&
      isSafeLiveHttpsPhotoUrl(photo.links.download_location)
        ? photo.links.download_location.trim()
        : undefined;
    const license = 'Unsplash License';
    const licenseUrl = 'https://unsplash.com/license';

    results.push({
      id: `unsplash-${photo.id || results.length}`,
      provider: 'unsplash',
      imageUrl,
      thumbUrl,
      title: stripHtml(photo.alt_description || photo.description || query, 120),
      author,
      license,
      licenseUrl,
      sourcePage,
      creditText: formatPhotoCredit(author, license, 'unsplash'),
      width: Number(photo.width || 0),
      height: Number(photo.height || 0),
      downloadLocation,
    });
  }
  return results;
}

export async function trackUnsplashDownload(downloadLocation: string): Promise<boolean> {
  const key = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
  if (!isConfiguredSecret(key, 'MY_UNSPLASH')) return false;
  const trimmed = downloadLocation.trim();
  if (
    !trimmed.startsWith('https://api.unsplash.com/photos/') ||
    !isSafeLiveHttpsPhotoUrl(trimmed)
  ) {
    return false;
  }
  try {
    const resp = await fetch(trimmed, {
      headers: {
        Authorization: `Client-ID ${key}`,
        'Accept-Version': 'v1',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

interface PixabayHit {
  id?: number;
  pageURL?: string;
  tags?: string;
  webformatURL?: string;
  largeImageURL?: string;
  imageWidth?: number;
  imageHeight?: number;
  webformatWidth?: number;
  webformatHeight?: number;
  user?: string;
}

interface PixabayResponse {
  hits?: PixabayHit[];
}

async function searchPixabay(query: string, limit: number): Promise<PhotoSearchResult[]> {
  const key = (process.env.PIXABAY_API_KEY || '').trim();
  if (!isConfiguredSecret(key, 'MY_PIXABAY')) return [];

  // Pixabay requires per_page in [3, 200]
  const perPage = Math.max(3, Math.min(20, limit));
  const params = new URLSearchParams({
    key,
    q: query,
    image_type: 'photo',
    orientation: 'horizontal',
    safesearch: 'true',
    per_page: String(perPage),
  });
  const data = (await fetchJsonWithTimeout(
    `https://pixabay.com/api/?${params.toString()}`,
    {
      headers: {
        Accept: 'application/json',
      },
    },
  )) as PixabayResponse;

  const results: PhotoSearchResult[] = [];
  for (const hit of data.hits || []) {
    if (results.length >= limit) break;
    const imageUrl = isSafeLiveHttpsPhotoUrl(hit.largeImageURL)
      ? hit.largeImageURL.trim()
      : isSafeLiveHttpsPhotoUrl(hit.webformatURL)
        ? hit.webformatURL.trim()
        : '';
    if (!imageUrl) continue;
    const thumbUrl = isSafeLiveHttpsPhotoUrl(hit.webformatURL)
      ? hit.webformatURL.trim()
      : imageUrl;
    const author = stripHtml(hit.user, 160) || 'Pixabay contributor';
    const sourcePage = isSafeLiveHttpsPhotoUrl(hit.pageURL) ? hit.pageURL.trim() : '';
    const license = 'Pixabay Content License';
    const licenseUrl = 'https://pixabay.com/service/license-summary/';
    const cleanTitle = stripHtml(hit.tags || query, 120) || query;

    results.push({
      id: `pixabay-${hit.id ?? results.length}`,
      provider: 'pixabay',
      imageUrl,
      thumbUrl,
      title: cleanTitle,
      author,
      license,
      licenseUrl,
      sourcePage,
      creditText: formatPhotoCredit(author, license, 'pixabay'),
      width: Number(hit.imageWidth || hit.webformatWidth || 0),
      height: Number(hit.imageHeight || hit.webformatHeight || 0),
      ephemeralUrl: true,
    });
  }
  return results;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const OFF_TOPIC_TRAVEL_PHOTO_PATTERN =
  /\b(rebellion|surrender|warfare|casualties|treaty|battle|artillery|regiment|timeline)\b/i;

function scoreRelevance(item: PhotoSearchResult, placeTokens: string[]): number {
  const hay = `${item.title} ${item.sourcePage.replace(/_/g, ' ')}`.toLowerCase();
  if (OFF_TOPIC_TRAVEL_PHOTO_PATTERN.test(hay)) return -10;
  let score = 0;
  for (const token of placeTokens) {
    if (token.length < 3) continue;
    const wordRegex = new RegExp(`\\b${escapeRegExp(token)}\\b`, 'i');
    if (wordRegex.test(hay)) {
      score += 4;
    }
  }
  if (item.id.startsWith('wikimedia-') && item.width >= 800 && item.width >= item.height) {
    score += 1;
  }
  return score;
}

function interleaveByProvider(
  groups: PhotoSearchResult[][],
  limit: number,
  placeTokens: string[],
): PhotoSearchResult[] {
  const hasSignificantTokens = placeTokens.some((t) => t.length >= 3);
  const sortedGroups = groups.map((g) =>
    [...g]
      .map((item) => ({ item, score: scoreRelevance(item, placeTokens) }))
      .filter(({ item, score }) => {
        if (score < 0) return false;
        // For Wikimedia CirrusSearch, require an exact word match or verified Wikipedia article pageimage
        if (item.provider === 'wikimedia' && hasSignificantTokens && score < 4 && !item.verifiedMatch) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.score - a.score)
      .map(({ item }) => item),
  );
  const seenUrls = new Set<string>();
  const combined: PhotoSearchResult[] = [];
  let round = 0;
  while (combined.length < limit) {
    let addedInRound = false;
    for (const grp of sortedGroups) {
      if (round < grp.length && combined.length < limit) {
        const candidate = grp[round];
        if (!seenUrls.has(candidate.imageUrl)) {
          seenUrls.add(candidate.imageUrl);
          combined.push(candidate);
        }
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }
  return combined;
}

export async function searchDestinationPhotos(
  rawQuery: string,
  mode: PhotoSearchMode = 'auto',
  rawLimit = 9,
): Promise<PhotoSearchResponse> {
  const query = rawQuery.trim().slice(0, 120);
  const limit = Math.max(1, Math.min(18, Math.round(rawLimit) || 9));
  const providersAvailable = getPhotoProvidersAvailability();

  const cacheKey = `${mode}:${limit}:${query.toLowerCase()}`;
  const cached = photoQueryCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const providersUsed: PhotoProvider[] = [];
  const notices: string[] = [];
  let results: PhotoSearchResult[] = [];

  if (mode === 'pixabay' && !providersAvailable.pixabay) {
    return {
      query,
      providerRequested: mode,
      providersUsed: [],
      providersAvailable,
      results: [],
      notice:
        'Optional Pixabay key is not set (PIXABAY_API_KEY in Settings → Secrets). Wikimedia Commons works with no API key.',
    };
  }

  if (mode === 'unsplash' && !providersAvailable.unsplash) {
    return {
      query,
      providerRequested: mode,
      providersUsed: [],
      providersAvailable,
      results: [],
      notice:
        'Optional Unsplash key is not set (UNSPLASH_ACCESS_KEY in Settings → Secrets). Wikimedia Commons works with no API key.',
    };
  }

  const tryProvider = async (provider: PhotoProvider, needed: number): Promise<PhotoSearchResult[]> => {
    if (needed <= 0) return [];
    try {
      const items =
        provider === 'wikimedia'
          ? await searchWikimediaCommons(query, needed)
          : provider === 'pixabay'
            ? await searchPixabay(query, needed)
            : await searchUnsplash(query, needed);
      providersUsed.push(provider);
      return items;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Request failed';
      notices.push(`${provider} search error: ${msg}`);
      return [];
    }
  };

  if (mode === 'auto') {
    const placeTokens = query
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((w) => w.length >= 3);
    // Query Wikimedia Commons (always free) and configured optional providers in parallel for diverse, relevant results
    const perProvider = Math.max(4, Math.ceil(limit / 2));
    const [wikiItems, pixItems, unsplashItems] = await Promise.all([
      tryProvider('wikimedia', limit),
      providersAvailable.pixabay ? tryProvider('pixabay', perProvider) : Promise.resolve([]),
      providersAvailable.unsplash ? tryProvider('unsplash', perProvider) : Promise.resolve([]),
    ]);
    results = interleaveByProvider([wikiItems, unsplashItems, pixItems], limit, placeTokens);
  } else {
    results = (await tryProvider(mode, limit)).slice(0, limit);
  }

  const response: PhotoSearchResponse = {
    query,
    providerRequested: mode,
    providersUsed,
    providersAvailable,
    results: results.slice(0, limit),
    notice: notices.length > 0 ? notices.join(' · ') : undefined,
  };

  if (response.results.length > 0) {
    photoQueryCache.set(cacheKey, response, PHOTO_CACHE_TTL_MS);
  }

  return response;
}

/**
 * Public discovery helper tailored for destination/country/attraction photography.
 * Appends optional subject context (e.g. beach, temple, landmark) when appropriate
 * and filters to results relevant to the requested place.
 */
export async function searchPlacePhotos(
  rawPlace: string,
  options?: {
    categoryHint?: string;
    limit?: number;
    mode?: PhotoSearchMode;
  },
): Promise<PhotoSearchResponse> {
  const place = rawPlace.trim().slice(0, 100);
  const hint = (options?.categoryHint || '').trim().slice(0, 40);
  const limit = Math.max(1, Math.min(12, options?.limit ?? 8));
  const mode = options?.mode ?? 'auto';

  // Fetch exact place photos first (so Wikipedia article photos for e.g. Goa or India lead the gallery)
  const exact = await searchDestinationPhotos(place, mode, limit);
  if (!hint || exact.results.length >= limit) {
    return exact;
  }

  const fullQuery = !place.toLowerCase().includes(hint.toLowerCase()) ? `${place} ${hint}` : place;
  const hinted = await searchDestinationPhotos(fullQuery, mode, limit);
  const seen = new Set(exact.results.map((r) => r.imageUrl));
  const merged = [...exact.results];
  for (const item of hinted.results) {
    if (!seen.has(item.imageUrl) && merged.length < limit) {
      seen.add(item.imageUrl);
      merged.push(item);
    }
  }

  return {
    ...exact,
    results: merged,
    providersUsed: Array.from(new Set([...exact.providersUsed, ...hinted.providersUsed])),
  };
}
