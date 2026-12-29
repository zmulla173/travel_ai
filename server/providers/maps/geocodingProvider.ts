export interface GeoLocationResult {
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  cached: boolean;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_CACHE_ENTRIES = 500;
const geoCache = new Map<string, { data: GeoLocationResult; expiresAt: number }>();

function setGeoCache(key: string, data: GeoLocationResult, expiresAt: number): void {
  if (!geoCache.has(key) && geoCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = geoCache.keys().next().value;
    if (oldest !== undefined) geoCache.delete(oldest);
  }
  geoCache.set(key, { data, expiresAt });
}

function normalizePlaceQuery(raw: string): string {
  return raw.split(',')[0].split('&')[0].trim().slice(0, 100);
}

/**
 * Resolves city/destination coordinates using Open-Meteo Geocoding (primary, free,
 * generous) with polite Nominatim fallback for specific places/landmarks.
 * Caches results for 24 hours. Never invents coordinates.
 */
export async function geocodePlace(rawQuery: string): Promise<GeoLocationResult> {
  const cleanFull = rawQuery.trim().slice(0, 120);
  if (!cleanFull) {
    throw new Error('Please provide a place name to locate on the map.');
  }

  const cacheKey = cleanFull.toLowerCase();
  const now = Date.now();
  const hit = geoCache.get(cacheKey);
  if (hit && now < hit.expiresAt) {
    return { ...hit.data, cached: true };
  }

  const primary = normalizePlaceQuery(cleanFull);

  // Primary: Open-Meteo Geocoding API
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      primary,
    )}&count=1&language=en&format=json`;
    const resp = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (resp.ok) {
      const payload = (await resp.json()) as {
        results?: Array<{
          name?: string;
          admin1?: string;
          country?: string;
          latitude?: number;
          longitude?: number;
        }>;
      };
      const match = payload.results?.[0];
      if (match && typeof match.latitude === 'number' && typeof match.longitude === 'number') {
        const result: GeoLocationResult = {
          name: match.name || primary,
          region: match.admin1 || '',
          country: match.country || '',
          latitude: match.latitude,
          longitude: match.longitude,
          sourceName: 'Open-Meteo Geocoding / OpenStreetMap',
          sourceUrl: 'https://www.openstreetmap.org/copyright',
          fetchedAt: new Date().toISOString(),
          cached: false,
        };
        setGeoCache(cacheKey, result, now + CACHE_TTL_MS);
        return result;
      }
    }
  } catch {
    // Fall through to Nominatim fallback
  }

  // Fallback: OpenStreetMap Nominatim (polite User-Agent required by usage policy)
  const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
    cleanFull,
  )}`;
  const nomResp = await fetch(nomUrl, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'TaverseAI-TravelPlanner/1.0 (contact: support@taverse.app)',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!nomResp.ok) {
    throw new Error(`Map location lookup failed (HTTP ${nomResp.status}).`);
  }

  const nomPayload = (await nomResp.json()) as Array<{
    display_name?: string;
    lat?: string;
    lon?: string;
  }>;
  const first = nomPayload[0];
  const lat = Number(first?.lat);
  const lon = Number(first?.lon);

  if (!first || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error(`Could not find coordinates for "${primary}".`);
  }

  const parts = (first.display_name || primary).split(',').map((s) => s.trim());
  const result: GeoLocationResult = {
    name: parts[0] || primary,
    region: parts[1] || '',
    country: parts[parts.length - 1] || '',
    latitude: lat,
    longitude: lon,
    sourceName: 'OpenStreetMap Nominatim',
    sourceUrl: 'https://www.openstreetmap.org/copyright',
    fetchedAt: new Date().toISOString(),
    cached: false,
  };

  setGeoCache(cacheKey, result, now + CACHE_TTL_MS);
  return result;
}
