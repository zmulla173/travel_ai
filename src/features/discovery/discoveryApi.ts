import {
  AttributedPhoto,
  CountriesListResponse,
  CountryDiscoveryProfile,
  PlaceDiscoveryProfile,
  PlacePhotoSearchResponse,
} from '../../types/discovery';

interface ClientCacheEntry<T> {
  data: T;
  expiresAt: number;
}

const CLIENT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const countriesCache = new Map<string, ClientCacheEntry<CountriesListResponse>>();
const countryProfileCache = new Map<string, ClientCacheEntry<CountryDiscoveryProfile>>();
const placeProfileCache = new Map<string, ClientCacheEntry<PlaceDiscoveryProfile>>();
const photosCache = new Map<string, ClientCacheEntry<PlacePhotoSearchResponse>>();
const trackedUnsplashDownloads = new Set<string>();

function getCached<T>(map: Map<string, ClientCacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.data;
}

function setCached<T>(map: Map<string, ClientCacheEntry<T>>, key: string, data: T): void {
  if (!map.has(key) && map.size >= 80) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, { data, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
}

export function trackUnsplashPhotosOnce(photos: AttributedPhoto[]): void {
  for (const photo of photos) {
    if (
      photo.provider === 'unsplash' &&
      photo.downloadLocation &&
      !trackedUnsplashDownloads.has(photo.downloadLocation)
    ) {
      trackedUnsplashDownloads.add(photo.downloadLocation);
      void fetch('/api/discover/photos/unsplash-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ downloadLocation: photo.downloadLocation }),
      }).catch(() => undefined);
    }
  }
}

export async function fetchCountriesList(
  query = '',
  continent = '',
  signal?: AbortSignal,
): Promise<CountriesListResponse> {
  const key = `${continent.toLowerCase()}|${query.trim().toLowerCase()}`;
  const hit = getCached(countriesCache, key);
  if (hit) return hit;

  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (continent.trim() && continent !== 'all') params.set('continent', continent.trim());

  const resp = await fetch(`/api/discover/countries?${params.toString()}`, { signal });
  const payload = (await resp.json().catch(() => ({}))) as CountriesListResponse & { error?: string };
  if (!resp.ok) {
    throw new Error(payload.error || 'Unable to load countries right now.');
  }
  setCached(countriesCache, key, payload);
  return payload;
}

export async function fetchCountryProfile(
  countryNameOrCode: string,
  signal?: AbortSignal,
): Promise<CountryDiscoveryProfile> {
  const clean = countryNameOrCode.trim();
  const key = clean.toLowerCase();
  const hit = getCached(countryProfileCache, key);
  if (hit) {
    trackUnsplashPhotosOnce(hit.photos);
    return hit;
  }

  const resp = await fetch(`/api/discover/country?q=${encodeURIComponent(clean)}`, { signal });
  const payload = (await resp.json().catch(() => ({}))) as CountryDiscoveryProfile & { error?: string };
  if (!resp.ok) {
    throw new Error(payload.error || 'Unable to load country details right now.');
  }
  setCached(countryProfileCache, key, payload);
  trackUnsplashPhotosOnce(payload.photos || []);
  return payload;
}

export async function fetchPlaceDiscovery(
  placeQuery: string,
  signal?: AbortSignal,
): Promise<PlaceDiscoveryProfile> {
  const clean = placeQuery.trim();
  const key = clean.toLowerCase();
  const hit = getCached(placeProfileCache, key);
  if (hit) {
    trackUnsplashPhotosOnce(hit.photos);
    return hit;
  }

  const resp = await fetch(`/api/discover/place?q=${encodeURIComponent(clean)}`, { signal });
  const payload = (await resp.json().catch(() => ({}))) as PlaceDiscoveryProfile & { error?: string };
  if (!resp.ok) {
    throw new Error(payload.error || 'Unable to discover this place right now.');
  }
  setCached(placeProfileCache, key, payload);
  trackUnsplashPhotosOnce(payload.photos || []);
  return payload;
}

export async function fetchPlacePhotos(
  placeQuery: string,
  options?: { category?: string; limit?: number; provider?: string; signal?: AbortSignal },
): Promise<PlacePhotoSearchResponse> {
  const clean = placeQuery.trim();
  const key = `${clean.toLowerCase()}|${options?.category || ''}|${options?.provider || 'auto'}|${options?.limit || 8}`;
  const hit = getCached(photosCache, key);
  if (hit) {
    trackUnsplashPhotosOnce(hit.results);
    return hit;
  }

  const params = new URLSearchParams({ q: clean });
  if (options?.category) params.set('category', options.category);
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.provider) params.set('provider', options.provider);

  const resp = await fetch(`/api/discover/photos?${params.toString()}`, { signal: options?.signal });
  const payload = (await resp.json().catch(() => ({}))) as PlacePhotoSearchResponse & { error?: string };
  if (!resp.ok) {
    throw new Error(payload.error || 'Unable to load destination photos right now.');
  }
  setCached(photosCache, key, payload);
  trackUnsplashPhotosOnce(payload.results || []);
  return payload;
}
