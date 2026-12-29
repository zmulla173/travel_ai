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
const REQUEST_TIMEOUT_MS = 8000;
const WIKIMEDIA_USER_AGENT = 'TaverseAI/1.0 (https://taverse.ai; Karnataka travel guide)';
const ALLOWED_WIKIMEDIA_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const NON_PHOTO_TITLE_PATTERN =
  /\b(map|locator|logo|icon|flag|coat of arms|seal|diagram|chart|graph|signature|stamp|poster|banner|emblem|sketch|plan|layout|route|census)\b/i;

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

    const candidateUrl = isSafeHttpsPhotoUrl(info.thumburl)
      ? info.thumburl.trim()
      : isSafeHttpsPhotoUrl(info.url)
        ? info.url.trim()
        : '';
    if (!candidateUrl) continue;

    const rawFile = (page.title || '').replace(/^File:/i, '');
    const fallbackSourcePage = rawFile
      ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(rawFile)}`
      : '';
    const sourcePage = isSafeHttpsPhotoUrl(info.descriptionurl)
      ? info.descriptionurl.trim()
      : isSafeHttpsPhotoUrl(fallbackSourcePage)
        ? fallbackSourcePage
        : '';
    const meta = info.extmetadata || {};
    const author = stripHtml(meta.Artist?.value, 160) || 'Wikimedia Commons contributor';
    const license =
      stripHtml(meta.LicenseShortName?.value, 120) ||
      stripHtml(meta.UsageTerms?.value, 120) ||
      'Wikimedia Commons License';
    const licenseUrl = isSafeHttpsPhotoUrl(meta.LicenseUrl?.value)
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

async function searchWikimediaViaWikipediaFallback(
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
    titles: titles.join('|'),
    prop: 'pageimages',
    piprop: 'name',
    redirects: '1',
    format: 'json',
  });
  const wpData = (await fetchJsonWithTimeout(
    `https://en.wikipedia.org/w/api.php?${wpParams.toString()}`,
    { headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' } },
  )) as WikimediaResponse;

  const fileNames = Array.from(
    new Set(
      Object.values(wpData.query?.pages || {})
        .map((p) => p.pageimage)
        .filter((name): name is string => Boolean(name && !NON_PHOTO_TITLE_PATTERN.test(name))),
    ),
  );
  if (fileNames.length === 0) return [];

  const commonsParams = new URLSearchParams({
    action: 'query',
    titles: fileNames.map((f) => `File:${f}`).join('|'),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '1200',
    format: 'json',
  });
  const commonsData = (await fetchJsonWithTimeout(
    `https://commons.wikimedia.org/w/api.php?${commonsParams.toString()}`,
    { headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' } },
  )) as WikimediaResponse;

  if (commonsData.error) {
    throw new Error(commonsData.error.info || commonsData.error.code || 'Wikimedia Commons error');
  }

  const pages = Object.values(commonsData.query?.pages || {});
  return mapWikimediaPagesToResults(pages, query, limit);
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
    iiurlwidth: '1200',
    format: 'json',
  });

  try {
    const data = (await fetchJsonWithTimeout(
      `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
      {
        headers: {
          'User-Agent': WIKIMEDIA_USER_AGENT,
          Accept: 'application/json',
        },
      },
    )) as WikimediaResponse;

    if (data.error) {
      throw new Error(data.error.info || data.error.code || 'Wikimedia Commons error');
    }

    const pages = Object.values(data.query?.pages || {}).sort(
      (a, b) => (a.index ?? 999) - (b.index ?? 999),
    );
    const primaryResults = mapWikimediaPagesToResults(pages, query, limit);
    if (primaryResults.length > 0) {
      return primaryResults;
    }
  } catch (primaryErr) {
    const fallbackResults = await searchWikimediaViaWikipediaFallback(query, limit).catch(() => []);
    if (fallbackResults.length > 0) {
      return fallbackResults;
    }
    throw primaryErr;
  }

  return await searchWikimediaViaWikipediaFallback(query, limit).catch(() => []);
}

interface UnsplashPhoto {
  id?: string;
  alt_description?: string | null;
  description?: string | null;
  width?: number;
  height?: number;
  urls?: { regular?: string; small?: string };
  links?: { html?: string };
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
    const imageUrl = isSafeHttpsPhotoUrl(photo.urls?.regular)
      ? photo.urls.regular.trim()
      : isSafeHttpsPhotoUrl(photo.urls?.small)
        ? photo.urls.small.trim()
        : '';
    if (!imageUrl) continue;
    const thumbUrl = isSafeHttpsPhotoUrl(photo.urls?.small)
      ? photo.urls.small.trim()
      : imageUrl;
    const author = stripHtml(photo.user?.name, 160) || 'Unsplash photographer';
    const rawHtml = photo.links?.html || '';
    const refUrl = rawHtml
      ? `${rawHtml}${rawHtml.includes('?') ? '&' : '?'}utm_source=taverse_ai&utm_medium=referral`
      : '';
    const sourcePage = isSafeHttpsPhotoUrl(refUrl)
      ? refUrl
      : isSafeHttpsPhotoUrl(rawHtml)
        ? rawHtml
        : '';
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
    });
  }
  return results;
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
    const imageUrl = isSafeHttpsPhotoUrl(hit.largeImageURL)
      ? hit.largeImageURL.trim()
      : isSafeHttpsPhotoUrl(hit.webformatURL)
        ? hit.webformatURL.trim()
        : '';
    if (!imageUrl) continue;
    const thumbUrl = isSafeHttpsPhotoUrl(hit.webformatURL)
      ? hit.webformatURL.trim()
      : imageUrl;
    const author = stripHtml(hit.user, 160) || 'Pixabay contributor';
    const sourcePage = isSafeHttpsPhotoUrl(hit.pageURL) ? hit.pageURL.trim() : '';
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
    });
  }
  return results;
}

export async function searchDestinationPhotos(
  rawQuery: string,
  mode: PhotoSearchMode = 'auto',
  rawLimit = 9,
): Promise<PhotoSearchResponse> {
  const query = rawQuery.trim().slice(0, 120);
  const limit = Math.max(1, Math.min(18, Math.round(rawLimit) || 9));
  const providersAvailable = getPhotoProvidersAvailability();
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

  const tryProvider = async (provider: PhotoProvider, needed: number): Promise<void> => {
    if (needed <= 0) return;
    try {
      const items =
        provider === 'wikimedia'
          ? await searchWikimediaCommons(query, needed)
          : provider === 'pixabay'
            ? await searchPixabay(query, needed)
            : await searchUnsplash(query, needed);
      providersUsed.push(provider);
      results = [...results, ...items];
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Request failed';
      notices.push(`${provider} search error: ${msg}`);
    }
  };

  if (mode === 'auto') {
    // Always try Wikimedia Commons first (free, open licences, no API key required)
    await tryProvider('wikimedia', limit);
    if (results.length < 3 && providersAvailable.pixabay) {
      await tryProvider('pixabay', limit - results.length);
    }
    if (results.length < 3 && providersAvailable.unsplash) {
      await tryProvider('unsplash', limit - results.length);
    }
  } else {
    await tryProvider(mode, limit);
  }

  return {
    query,
    providerRequested: mode,
    providersUsed,
    providersAvailable,
    results: results.slice(0, limit),
    notice: notices.length > 0 ? notices.join(' · ') : undefined,
  };
}
