import { type GeoLocationResult, geocodePlace } from '../maps/geocodingProvider.ts';

export type RouteProfile = 'driving' | 'walking' | 'cycling';

export interface RoutePoint {
  lat: number;
  lon: number;
}

export interface RouteResult {
  profile: RouteProfile;
  origin: GeoLocationResult;
  destination: GeoLocationResult;
  distanceKm: number;
  durationMinutes: number;
  geometry: RoutePoint[];
  osmDirectionsUrl: string;
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  cached: boolean;
  notice: string;
}

export class RouteError extends Error {
  public readonly statusCode: number;
  public readonly osmDirectionsUrl?: string;

  constructor(message: string, statusCode: number, osmDirectionsUrl?: string) {
    super(message);
    this.name = 'RouteError';
    this.statusCode = statusCode;
    this.osmDirectionsUrl = osmDirectionsUrl;
  }
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MIN_OUTBOUND_INTERVAL_MS = 1100; // Respect OSRM public demo 1 req/sec policy
const MAX_GEOMETRY_POINTS = 250;

const OSRM_PROFILE_MAP: Record<RouteProfile, { path: string; osmEngine: string }> = {
  driving: { path: 'driving', osmEngine: 'fossgis_osrm_car' },
  walking: { path: 'foot', osmEngine: 'fossgis_osrm_foot' },
  cycling: { path: 'bike', osmEngine: 'fossgis_osrm_bike' },
};

const MAX_CACHE_ENTRIES = 500;
const routeCache = new Map<string, { data: RouteResult; expiresAt: number }>();
let lastOutboundCallMs = 0;

function setRouteCache(key: string, data: RouteResult, expiresAt: number): void {
  if (!routeCache.has(key) && routeCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = routeCache.keys().next().value;
    if (oldest !== undefined) routeCache.delete(oldest);
  }
  routeCache.set(key, { data, expiresAt });
}

function buildOsmDirectionsUrl(
  origin: GeoLocationResult,
  destination: GeoLocationResult,
  profile: RouteProfile,
): string {
  const engine = OSRM_PROFILE_MAP[profile].osmEngine;
  const routeParam = `${origin.latitude.toFixed(5)},${origin.longitude.toFixed(5)};${destination.latitude.toFixed(5)},${destination.longitude.toFixed(5)}`;
  return `https://www.openstreetmap.org/directions?engine=${engine}&route=${encodeURIComponent(routeParam)}`;
}

function downsampleCoordinates(coords: Array<[number, number]>): RoutePoint[] {
  if (coords.length <= MAX_GEOMETRY_POINTS) {
    return coords.map(([lon, lat]) => ({ lat, lon }));
  }
  const step = (coords.length - 1) / (MAX_GEOMETRY_POINTS - 1);
  const sampled: RoutePoint[] = [];
  for (let i = 0; i < MAX_GEOMETRY_POINTS; i++) {
    const idx = Math.round(i * step);
    const point = coords[Math.min(idx, coords.length - 1)];
    sampled.push({ lat: point[1], lon: point[0] });
  }
  return sampled;
}

function makeCoordCacheKey(
  origin: GeoLocationResult,
  destination: GeoLocationResult,
  profile: RouteProfile,
): string {
  return [
    profile,
    origin.latitude.toFixed(3),
    origin.longitude.toFixed(3),
    destination.latitude.toFixed(3),
    destination.longitude.toFixed(3),
  ].join('|');
}

async function waitForPoliteInterval(): Promise<void> {
  const elapsed = Date.now() - lastOutboundCallMs;
  if (elapsed < MIN_OUTBOUND_INTERVAL_MS) {
    await new Promise((resolve) => setTimeout(resolve, MIN_OUTBOUND_INTERVAL_MS - elapsed));
  }
  lastOutboundCallMs = Date.now();
}

/**
 * Fetches a real route from the OSRM public demo server using OpenStreetMap data.
 * Caches for 24h and enforces a polite 1.1s spacing between outbound calls.
 * Never invents travel distance or duration on failure.
 */
export async function getRouteBetweenPlaces(
  rawFrom: string,
  rawTo: string,
  profile: RouteProfile = 'driving',
): Promise<RouteResult> {
  const fromClean = rawFrom.trim().slice(0, 120);
  const toClean = rawTo.trim().slice(0, 120);

  if (!fromClean || !toClean) {
    throw new RouteError('Please enter both a starting point and a destination.', 400);
  }

  let origin: GeoLocationResult;
  let destination: GeoLocationResult;

  try {
    origin = await geocodePlace(fromClean);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Starting location could not be found.';
    throw new RouteError(msg, 404);
  }

  try {
    destination = await geocodePlace(toClean);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Destination location could not be found.';
    throw new RouteError(msg, 404);
  }

  const osmDirectionsUrl = buildOsmDirectionsUrl(origin, destination, profile);
  const cacheKey = makeCoordCacheKey(origin, destination, profile);
  const now = Date.now();
  const cachedEntry = routeCache.get(cacheKey);
  if (cachedEntry && now < cachedEntry.expiresAt) {
    return {
      ...cachedEntry.data,
      origin,
      destination,
      cached: true,
    };
  }

  // Handle identical / nearly identical coordinates honestly without calling OSRM
  const latDiff = Math.abs(origin.latitude - destination.latitude);
  const lonDiff = Math.abs(origin.longitude - destination.longitude);
  if (latDiff < 0.0005 && lonDiff < 0.0005) {
    const zeroResult: RouteResult = {
      profile,
      origin,
      destination,
      distanceKm: 0,
      durationMinutes: 0,
      geometry: [{ lat: origin.latitude, lon: origin.longitude }],
      osmDirectionsUrl,
      sourceName: 'OSRM · OpenStreetMap',
      sourceUrl: 'https://project-osrm.org/',
      fetchedAt: new Date().toISOString(),
      cached: false,
      notice: 'Starting point and destination resolve to the same area.',
    };
    return zeroResult;
  }

  await waitForPoliteInterval();

  const osrmProfile = OSRM_PROFILE_MAP[profile].path;
  const coordsParam = `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`;
  const osrmUrl = `https://router.project-osrm.org/route/v1/${osrmProfile}/${coordsParam}?overview=simplified&geometries=geojson`;

  let resp: Response;
  try {
    resp = await fetch(osrmUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TaverseAI-TravelPlanner/1.0 (light demo usage)',
      },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new RouteError(
      'The OSRM public routing server could not be reached right now. Try opening the route directly in OpenStreetMap.',
      502,
      osmDirectionsUrl,
    );
  }

  if (resp.status === 429) {
    throw new RouteError(
      'The OSRM public demo server is temporarily rate-limited. Please wait a few seconds or open the route in OpenStreetMap.',
      429,
      osmDirectionsUrl,
    );
  }

  if (!resp.ok) {
    throw new RouteError(
      `Routing service returned an error (HTTP ${resp.status}). You can still view directions on OpenStreetMap.`,
      502,
      osmDirectionsUrl,
    );
  }

  const payload = (await resp.json()) as {
    code?: string;
    message?: string;
    routes?: Array<{
      distance?: number;
      duration?: number;
      geometry?: {
        type?: string;
        coordinates?: Array<[number, number]>;
      };
    }>;
  };

  const firstRoute = payload.routes?.[0];
  if (
    payload.code !== 'Ok' ||
    !firstRoute ||
    typeof firstRoute.distance !== 'number' ||
    typeof firstRoute.duration !== 'number'
  ) {
    throw new RouteError(
      `No ${profile} route was found between ${origin.name} and ${destination.name}. Try another mode or view on OpenStreetMap.`,
      404,
      osmDirectionsUrl,
    );
  }

  const rawCoords = Array.isArray(firstRoute.geometry?.coordinates)
    ? firstRoute.geometry.coordinates
    : [];
  const geometry = downsampleCoordinates(rawCoords);

  const result: RouteResult = {
    profile,
    origin,
    destination,
    distanceKm: Math.round((firstRoute.distance / 1000) * 10) / 10,
    durationMinutes: Math.max(1, Math.round(firstRoute.duration / 60)),
    geometry,
    osmDirectionsUrl,
    sourceName: 'OSRM (Open Source Routing Machine) · OpenStreetMap',
    sourceUrl: 'https://project-osrm.org/',
    fetchedAt: new Date().toISOString(),
    cached: false,
    notice:
      'Estimated route time from the free OSRM public demo server without live traffic. Always verify road and transit conditions locally.',
  };

  setRouteCache(cacheKey, result, now + CACHE_TTL_MS);
  return result;
}
