import { geocodePlace } from '../maps/geocodingProvider.ts';
import {
  formatPhotoCredit,
  isSafeLiveHttpsPhotoUrl,
  searchPlacePhotos,
  stripHtml,
  type PhotoSearchResult,
} from '../photos/photoSearchProvider.ts';
import { DiscoveryTtlCache } from './discoveryCache.ts';
import type { DiscoverySourceAttribution } from './countryDiscoveryProvider.ts';

export type AttractionCategoryKind =
  | 'famous'
  | 'historical'
  | 'natural'
  | 'stay';

export interface DiscoveredAttraction {
  id: string;
  name: string;
  category: AttractionCategoryKind;
  subcategory: string;
  shortDescription: string;
  whyFamous: string;
  locationLabel: string;
  distanceKm?: number;
  coordinates?: { latitude: number; longitude: number };
  photo?: PhotoSearchResult;
  sourceName: string;
  sourceUrl?: string;
}

export interface PlaceDiscoveryProfile {
  query: string;
  name: string;
  region: string;
  country: string;
  coordinates: { latitude: number; longitude: number };
  overview: string;
  whyFamous: string;
  geographicalDetails: string;
  usefulTravelInfo: {
    gettingThere: string;
    gettingAround: string;
    bestTimeNotes: string;
    foodNotes: string;
    stayOverview: string;
    safetyNotes: string;
  };
  famousAttractions: DiscoveredAttraction[];
  historicalPlaces: DiscoveredAttraction[];
  naturalAttractions: DiscoveredAttraction[];
  hotelsAndStays: DiscoveredAttraction[];
  photos: PhotoSearchResult[];
  attributions: DiscoverySourceAttribution[];
  fetchedAt: string;
  cached: boolean;
}

const WIKIMEDIA_UA = 'TaverseAI/1.0 (https://taverse.app; travel discovery)';
const PLACE_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const TIMEOUT_MS = 4500;
const placeCache = new DiscoveryTtlCache<PlaceDiscoveryProfile>(180);

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function cleanWikiText(raw: string, maxLen = 700): string {
  if (!raw) return '';
  const stripped = stripHtml(raw, raw.length)
    .replace(/\[edit\]/gi, '')
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length <= maxLen) return stripped;
  const sliced = stripped.slice(0, maxLen);
  const dot = sliced.lastIndexOf('.');
  return dot > maxLen * 0.5 ? sliced.slice(0, dot + 1) : `${sliced.trim()}…`;
}

async function fetchJsonSafe<T>(
  url: string,
  init: RequestInit = {},
): Promise<T | null> {
  try {
    const resp = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        'User-Agent': WIKIMEDIA_UA,
        ...(init.headers || {}),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

interface WikipediaSummaryResp {
  title?: string;
  description?: string;
  extract?: string;
  content_urls?: { desktop?: { page?: string } };
}

interface WikipediaGeoSearchResp {
  query?: {
    geosearch?: Array<{
      pageid?: number;
      title?: string;
      lat?: number;
      lon?: number;
      dist?: number;
    }>;
  };
}

interface WikipediaBatchPage {
  pageid?: number;
  title?: string;
  description?: string;
  extract?: string;
  pageimage?: string;
  thumbnail?: { source?: string; width?: number; height?: number };
  fullurl?: string;
}

interface WikipediaBatchResp {
  query?: {
    pages?: Record<string, WikipediaBatchPage>;
  };
}

interface CommonsImageInfoResp {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          descriptionurl?: string;
          width?: number;
          height?: number;
          thumbwidth?: number;
          thumbheight?: number;
          extmetadata?: {
            Artist?: { value?: string };
            LicenseShortName?: { value?: string };
            LicenseUrl?: { value?: string };
          };
        }>;
      }
    >;
  };
}

interface WikivoyageParseResp {
  parse?: {
    title?: string;
    sections?: Array<{ index?: string; line?: string }>;
    text?: { '*'?: string };
  };
}

interface OverpassElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

interface OverpassResp {
  elements?: OverpassElement[];
}

function classifyPlaceText(name: string, desc: string, tags?: Record<string, string>): {
  category: AttractionCategoryKind;
  subcategory: string;
} {
  const tourism = (tags?.tourism || '').toLowerCase();
  const historic = (tags?.historic || '').toLowerCase();
  const natural = (tags?.natural || '').toLowerCase();
  const waterway = (tags?.waterway || '').toLowerCase();
  const amenity = (tags?.amenity || '').toLowerCase();
  const leisure = (tags?.leisure || '').toLowerCase();

  if (['hotel', 'resort', 'guest_house', 'hostel', 'motel'].includes(tourism)) {
    return { category: 'stay', subcategory: tourism.replace(/_/g, ' ') || 'hotel' };
  }

  const combined = `${name} ${desc}`.toLowerCase();
  if (
    natural === 'beach' ||
    natural === 'peak' ||
    natural === 'waterfall' ||
    natural === 'cliff' ||
    natural === 'spring' ||
    natural === 'cave_entrance' ||
    waterway === 'waterfall' ||
    leisure === 'nature_reserve' ||
    /\b(beach|waterfall|falls|peak|mountain|hill|lake|river|national park|wildlife sanctuary|valley|glacier|canyon|bay|island)\b/i.test(
      combined,
    )
  ) {
    let sub = natural || waterway || leisure || 'natural site';
    if (/beach/i.test(combined)) sub = 'beach';
    else if (/waterfall|falls/i.test(combined)) sub = 'waterfall';
    else if (/mountain|peak|hill/i.test(combined)) sub = 'mountain & viewpoint';
    return { category: 'natural', subcategory: sub.replace(/_/g, ' ') };
  }

  if (
    historic ||
    amenity === 'place_of_worship' ||
    tags?.heritage ||
    /\b(temple|fort|palace|monument|cathedral|basilica|church|mosque|shrine|monastery|ruins|citadel|castle|heritage|memorial|tomb|pagoda)\b/i.test(
      combined,
    )
  ) {
    const sub =
      historic ||
      (amenity === 'place_of_worship' ? tags?.religion || 'temple / shrine' : 'historical monument');
    return { category: 'historical', subcategory: sub.replace(/_/g, ' ') };
  }

  return {
    category: 'famous',
    subcategory: (tourism || 'landmark').replace(/_/g, ' '),
  };
}

async function fetchWikivoyageSection(
  pageTitle: string,
  sectionIndex: string,
  maxLen = 700,
): Promise<string> {
  const url =
    `https://en.wikivoyage.org/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}` +
    `&prop=text&section=${encodeURIComponent(sectionIndex)}&disableeditsection=1&format=json`;
  const resp = await fetchJsonSafe<WikivoyageParseResp>(url);
  return cleanWikiText(resp?.parse?.text?.['*'] || '', maxLen);
}

async function fetchWikivoyageContext(placeName: string, regionName: string): Promise<{
  title: string;
  understand: string;
  see: string;
  eat: string;
  sleep: string;
  getIn: string;
  getAround: string;
  staySafe: string;
  climate: string;
} | null> {
  const candidates = Array.from(new Set([placeName, regionName].filter(Boolean)));
  for (const title of candidates) {
    const secResp = await fetchJsonSafe<WikivoyageParseResp>(
      `https://en.wikivoyage.org/w/api.php?action=parse&page=${encodeURIComponent(title)}&prop=sections&redirects=1&format=json`,
    );
    const sections = secResp?.parse?.sections;
    const resolvedTitle = secResp?.parse?.title || title;
    if (!sections || sections.length === 0) continue;

    const findSec = (pat: RegExp) =>
      sections.find((s) => s.line && pat.test(stripHtml(s.line, 80)))?.index;

    const idxUnderstand = findSec(/^understand$/i);
    const idxSee = findSec(/^see$/i);
    const idxEat = findSec(/^eat$/i);
    const idxSleep = findSec(/^sleep$/i);
    const idxGetIn = findSec(/^get in$/i);
    const idxGetAround = findSec(/^get around$/i);
    const idxSafe = findSec(/^stay safe$/i);
    const idxClimate = findSec(/climate|weather|when to visit/i);

    const [understand, see, eat, sleep, getIn, getAround, staySafe, climate] =
      await Promise.all([
        idxUnderstand ? fetchWikivoyageSection(resolvedTitle, idxUnderstand, 650) : Promise.resolve(''),
        idxSee ? fetchWikivoyageSection(resolvedTitle, idxSee, 650) : Promise.resolve(''),
        idxEat ? fetchWikivoyageSection(resolvedTitle, idxEat, 550) : Promise.resolve(''),
        idxSleep ? fetchWikivoyageSection(resolvedTitle, idxSleep, 550) : Promise.resolve(''),
        idxGetIn ? fetchWikivoyageSection(resolvedTitle, idxGetIn, 550) : Promise.resolve(''),
        idxGetAround ? fetchWikivoyageSection(resolvedTitle, idxGetAround, 450) : Promise.resolve(''),
        idxSafe ? fetchWikivoyageSection(resolvedTitle, idxSafe, 450) : Promise.resolve(''),
        idxClimate ? fetchWikivoyageSection(resolvedTitle, idxClimate, 450) : Promise.resolve(''),
      ]);

    return {
      title: resolvedTitle,
      understand,
      see,
      eat,
      sleep,
      getIn,
      getAround,
      staySafe,
      climate,
    };
  }
  return null;
}

async function fetchCommonsPhotoDetailsMap(
  fileNames: string[],
): Promise<Map<string, PhotoSearchResult>> {
  const map = new Map<string, PhotoSearchResult>();
  const unique = Array.from(new Set(fileNames.filter(Boolean))).slice(0, 20);
  if (unique.length === 0) return map;

  const params = new URLSearchParams({
    action: 'query',
    titles: unique.map((f) => `File:${f}`).join('|'),
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiurlwidth: '800',
    format: 'json',
  });
  const resp = await fetchJsonSafe<CommonsImageInfoResp>(
    `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
  );

  for (const page of Object.values(resp?.query?.pages || {})) {
    const fileTitle = (page.title || '').replace(/^File:/i, '');
    const info = page.imageinfo?.[0];
    const url = isSafeLiveHttpsPhotoUrl(info?.thumburl)
      ? info.thumburl.trim()
      : isSafeLiveHttpsPhotoUrl(info?.url)
        ? info.url.trim()
        : '';
    if (!fileTitle || !url) continue;
    const author = stripHtml(info?.extmetadata?.Artist?.value, 140) || 'Wikimedia Commons contributor';
    const license =
      stripHtml(info?.extmetadata?.LicenseShortName?.value, 100) || 'Wikimedia Commons License';
    const licenseUrl = isSafeLiveHttpsPhotoUrl(info?.extmetadata?.LicenseUrl?.value)
      ? info.extmetadata.LicenseUrl.value.trim()
      : '';
    const sourcePage = isSafeLiveHttpsPhotoUrl(info?.descriptionurl)
      ? info.descriptionurl.trim()
      : `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileTitle)}`;

    map.set(fileTitle, {
      id: `wp-file-${fileTitle}`,
      provider: 'wikimedia',
      imageUrl: url,
      thumbUrl: url,
      title: fileTitle.replace(/_/g, ' ').replace(/\.[a-zA-Z0-9]+$/, '').slice(0, 100),
      author,
      license,
      licenseUrl,
      sourcePage,
      creditText: formatPhotoCredit(author, license, 'wikimedia'),
      width: Number(info?.thumbwidth || info?.width || 800),
      height: Number(info?.thumbheight || info?.height || 600),
    });
  }
  return map;
}

async function fetchWikipediaAttractionsNear(
  lat: number,
  lon: number,
  cityName: string,
  countryName: string,
): Promise<DiscoveredAttraction[]> {
  // Wikipedia geosearch API caps gsradius at 10000 meters
  const geoUrl =
    `https://en.wikipedia.org/w/api.php?action=query&list=geosearch` +
    `&gscoord=${lat}|${lon}&gsradius=10000&gslimit=24&format=json`;
  const geoResp = await fetchJsonSafe<WikipediaGeoSearchResp>(geoUrl);
  const items = (geoResp?.query?.geosearch || []).filter(
    (g) => g.pageid && g.title && g.title.toLowerCase() !== cityName.toLowerCase(),
  );
  if (items.length === 0) return [];

  const pageIds = items
    .map((i) => i.pageid)
    .filter((id): id is number => typeof id === 'number')
    .slice(0, 20);
  const batchParams = new URLSearchParams({
    action: 'query',
    pageids: pageIds.join('|'),
    prop: 'extracts|pageimages|description|info',
    exintro: '1',
    explaintext: '1',
    exsentences: '2',
    piprop: 'thumbnail|name',
    pithumbsize: '800',
    inprop: 'url',
    format: 'json',
  });

  const batchResp = await fetchJsonSafe<WikipediaBatchResp>(
    `https://en.wikipedia.org/w/api.php?${batchParams.toString()}`,
  );
  const pages = batchResp?.query?.pages || {};
  const fileNames = Object.values(pages)
    .map((p) => p.pageimage)
    .filter((n): n is string => Boolean(n));
  const commonsMetaMap = await fetchCommonsPhotoDetailsMap(fileNames);

  const geoById = new Map(items.map((g) => [g.pageid, g]));
  const attractions: DiscoveredAttraction[] = [];

  for (const page of Object.values(pages)) {
    if (!page.title || !page.pageid) continue;
    const desc = cleanWikiText(page.description || '', 160);
    const extract = cleanWikiText(page.extract || '', 300);
    // Filter out non-travel administrative/historical-event/timeline Wikipedia articles
    if (
      /\b(railway station|electoral|constituency|municipality|school|college|hospital|timeline of|siege of|rebellion|incident|diocese of|battle of|treaty of|census|ward|taluk)\b/i.test(
        `${page.title} ${desc}`,
      )
    ) {
      continue;
    }

    const geo = geoById.get(page.pageid);
    const classified = classifyPlaceText(page.title, desc);
    let photo = page.pageimage ? commonsMetaMap.get(page.pageimage) : undefined;
    if (!photo && isSafeLiveHttpsPhotoUrl(page.thumbnail?.source)) {
      photo = {
        id: `wp-thumb-${page.pageid}`,
        provider: 'wikimedia',
        imageUrl: page.thumbnail.source,
        thumbUrl: page.thumbnail.source,
        title: page.title,
        author: 'Wikipedia / Wikimedia Commons',
        license: 'Wikimedia Commons License',
        licenseUrl: 'https://commons.wikimedia.org/',
        sourcePage:
          page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
        creditText: 'Wikimedia Commons via Wikipedia',
        width: page.thumbnail.width || 800,
        height: page.thumbnail.height || 600,
      };
    }

    attractions.push({
      id: `wp-${page.pageid}`,
      name: page.title,
      category: classified.category,
      subcategory: classified.subcategory,
      shortDescription: extract || desc || `Point of interest near ${cityName}.`,
      whyFamous: desc
        ? desc.charAt(0).toUpperCase() + desc.slice(1)
        : `Notable ${classified.subcategory} near ${cityName}`,
      locationLabel: [cityName, countryName].filter(Boolean).join(', '),
      distanceKm: typeof geo?.dist === 'number' ? Math.round((geo.dist / 1000) * 10) / 10 : undefined,
      coordinates:
        typeof geo?.lat === 'number' && typeof geo?.lon === 'number'
          ? { latitude: geo.lat, longitude: geo.lon }
          : undefined,
      photo,
      sourceName: 'Wikipedia',
      sourceUrl:
        page.fullurl ||
        `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    });
  }

  return attractions;
}

async function fetchOverpassAttractions(
  lat: number,
  lon: number,
  cityName: string,
  countryName: string,
): Promise<DiscoveredAttraction[]> {
  // Query named attractions, historical monuments/temples, natural spots (beaches/peaks/waterfalls), and hotels around (lat, lon)
  const radius = 32000;
  const query = `
[out:json][timeout:10];
(
  nwr["tourism"~"^(attraction|museum|viewpoint|gallery|theme_park|zoo)$"]["name"](around:${radius},${lat},${lon});
  nwr["historic"~"^(monument|memorial|fort|castle|ruins|archaeological_site|palace|temple)$"]["name"](around:${radius},${lat},${lon});
  nwr["natural"~"^(beach|peak|waterfall|cliff|spring)$"]["name"](around:${radius},${lat},${lon});
  nwr["waterway"="waterfall"]["name"](around:${radius},${lat},${lon});
  nwr["amenity"="place_of_worship"]["wikidata"]["name"](around:${radius},${lat},${lon});
  nwr["tourism"~"^(hotel|resort|guest_house)$"]["name"](around:12000,${lat},${lon});
);
out center 70;
`.trim();

  const resp = await fetchJsonSafe<OverpassResp>('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: query }).toString(),
  });

  const elements = resp?.elements || [];
  const results: DiscoveredAttraction[] = [];

  for (const el of elements) {
    const tags = el.tags || {};
    const name = (tags['name:en'] || tags.name || '').trim();
    if (!name || name.length < 3) continue;

    const elLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const elLon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    const classified = classifyPlaceText(name, tags.description || '', tags);
    const osmDesc = cleanWikiText(tags.description || '', 260);
    const suburb = tags['addr:suburb'] || tags['addr:city'] || cityName;

    const tagParts = [
      classified.subcategory,
      tags.heritage ? 'heritage site' : '',
      tags.religion ? `${tags.religion} heritage` : '',
      tags.stars ? `${tags.stars}-star` : '',
    ].filter(Boolean);

    results.push({
      id: `osm-${el.type || 'node'}-${el.id ?? results.length}`,
      name,
      category: classified.category,
      subcategory: classified.subcategory,
      shortDescription:
        osmDesc ||
        `Mapped ${tagParts.join(' · ')} located in ${suburb}${countryName ? `, ${countryName}` : ''}.`,
      whyFamous: tags.heritage
        ? `Recognized ${classified.subcategory} in OpenStreetMap`
        : `Popular local ${classified.subcategory}`,
      locationLabel: [suburb, countryName].filter(Boolean).join(', '),
      distanceKm:
        typeof elLat === 'number' && typeof elLon === 'number'
          ? haversineKm(lat, lon, elLat, elLon)
          : undefined,
      coordinates:
        typeof elLat === 'number' && typeof elLon === 'number'
          ? { latitude: elLat, longitude: elLon }
          : undefined,
      sourceName: 'OpenStreetMap',
      sourceUrl:
        el.type && el.id
          ? `https://www.openstreetmap.org/${el.type}/${el.id}`
          : 'https://www.openstreetmap.org/',
    });
  }

  return results;
}

function deduplicateAndSplit(items: DiscoveredAttraction[]): {
  famousAttractions: DiscoveredAttraction[];
  historicalPlaces: DiscoveredAttraction[];
  naturalAttractions: DiscoveredAttraction[];
  hotelsAndStays: DiscoveredAttraction[];
} {
  const seenNames = new Set<string>();
  const famousAttractions: DiscoveredAttraction[] = [];
  const historicalPlaces: DiscoveredAttraction[] = [];
  const naturalAttractions: DiscoveredAttraction[] = [];
  const hotelsAndStays: DiscoveredAttraction[] = [];

  // Prefer Wikipedia items (with descriptions/photos) over raw OSM items when merging
  const sorted = [...items].sort((a, b) => {
    const scoreA = (a.photo ? 4 : 0) + (a.sourceName === 'Wikipedia' ? 2 : 0);
    const scoreB = (b.photo ? 4 : 0) + (b.sourceName === 'Wikipedia' ? 2 : 0);
    return scoreB - scoreA;
  });

  for (const item of sorted) {
    const norm = item.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!norm || seenNames.has(norm)) continue;
    seenNames.add(norm);

    if (item.category === 'historical' && historicalPlaces.length < 8) {
      historicalPlaces.push(item);
    } else if (item.category === 'natural' && naturalAttractions.length < 8) {
      naturalAttractions.push(item);
    } else if (item.category === 'stay' && hotelsAndStays.length < 6) {
      hotelsAndStays.push(item);
    } else if (item.category === 'famous' && famousAttractions.length < 8) {
      famousAttractions.push(item);
    }
  }

  return { famousAttractions, historicalPlaces, naturalAttractions, hotelsAndStays };
}

async function enrichAndFilterAttractions(
  attractions: DiscoveredAttraction[],
  cityName: string,
): Promise<DiscoveredAttraction[]> {
  await Promise.allSettled(
    attractions.map(async (item) => {
      if (item.photo && item.photo.imageUrl) return;
      const hint = item.category === 'stay' ? 'hotel architecture' : item.subcategory;
      const resp = await searchPlacePhotos(`${item.name} ${cityName} ${hint}`, {
        categoryHint: hint,
        limit: 1,
      });
      if (resp.results[0]) {
        item.photo = resp.results[0];
      }
    }),
  );

  return attractions.filter((a) => a.photo && isSafeLiveHttpsPhotoUrl(a.photo.imageUrl));
}

async function resolveDiscoveryCoordinates(rawQuery: string): Promise<{
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
}> {
  const parts = rawQuery
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const primary = parts[0] || rawQuery.trim();
  const contextTokens = parts.slice(1).map((p) => p.toLowerCase());

  // When a country/region qualifier is provided (e.g. "Goa, India"), query Nominatim with full text first
  // or filter Open-Meteo top 8 candidates so exact country/region matches win.
  const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=3&q=${encodeURIComponent(
    rawQuery.trim(),
  )}`;
  const nomPayload = await fetchJsonSafe<
    Array<{
      display_name?: string;
      name?: string;
      lat?: string;
      lon?: string;
      address?: {
        city?: string;
        town?: string;
        state?: string;
        country?: string;
      };
    }>
  >(nomUrl);

  if (Array.isArray(nomPayload) && nomPayload.length > 0) {
    const scored = nomPayload
      .map((item) => {
        const hay = `${item.display_name || ''} ${item.address?.country || ''} ${item.address?.state || ''}`.toLowerCase();
        const matchBonus = contextTokens.reduce(
          (acc, tok) => (hay.includes(tok) ? acc + 5 : acc),
          0,
        );
        return { item, matchBonus };
      })
      .sort((a, b) => b.matchBonus - a.matchBonus);

    const best = scored[0]?.item;
    const lat = Number(best?.lat);
    const lon = Number(best?.lon);
    if (best && Number.isFinite(lat) && Number.isFinite(lon)) {
      return {
        name:
          best.name ||
          best.address?.city ||
          best.address?.town ||
          best.address?.state ||
          primary,
        region: best.address?.state || '',
        country: best.address?.country || parts.slice(1).join(', '),
        latitude: lat,
        longitude: lon,
      };
    }
  }

  // Fallback to existing Open-Meteo geocoder helper
  const geo = await geocodePlace(rawQuery);
  return {
    name: geo.name,
    region: geo.region,
    country: geo.country,
    latitude: geo.latitude,
    longitude: geo.longitude,
  };
}

export async function getPlaceDiscoveryProfile(rawQuery: string): Promise<PlaceDiscoveryProfile> {
  const cleanQuery = rawQuery.trim().slice(0, 120);
  if (!cleanQuery) {
    throw new Error('Please enter a city or destination to discover.');
  }

  const cacheKey = cleanQuery.toLowerCase();
  const cached = placeCache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const geo = await resolveDiscoveryCoordinates(cleanQuery);
  const placeName = geo.name;
  const fullContext = [placeName, geo.country].filter(Boolean).join(' ');

  const [wpSummary, wvContext, wpAttractions, osmAttractions, photosResp] = await Promise.all([
    fetchJsonSafe<WikipediaSummaryResp>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(placeName)}`,
    ),
    fetchWikivoyageContext(placeName, geo.region),
    fetchWikipediaAttractionsNear(geo.latitude, geo.longitude, placeName, geo.country),
    fetchOverpassAttractions(geo.latitude, geo.longitude, placeName, geo.country),
    searchPlacePhotos(fullContext, { limit: 8 }),
  ]);

  const split = deduplicateAndSplit([...wpAttractions, ...osmAttractions]);

  const [famousAttractions, historicalPlaces, naturalAttractions, hotelsAndStays] = await Promise.all([
    enrichAndFilterAttractions(split.famousAttractions, placeName),
    enrichAndFilterAttractions(split.historicalPlaces, placeName),
    enrichAndFilterAttractions(split.naturalAttractions, placeName),
    enrichAndFilterAttractions(split.hotelsAndStays, placeName),
  ]);

  const overview =
    cleanWikiText(wpSummary?.extract || '', 650) ||
    wvContext?.understand ||
    `${placeName} is located in ${[geo.region, geo.country].filter(Boolean).join(', ')}.`;

  const whyFamous =
    cleanWikiText(wpSummary?.description || '', 220) ||
    (wvContext?.see ? cleanWikiText(wvContext.see, 220) : '') ||
    `Destination in ${[geo.region, geo.country].filter(Boolean).join(', ')}`;

  const geographicalDetails = [
    geo.region ? `Region: ${geo.region}` : '',
    geo.country ? `Country: ${geo.country}` : '',
    `Coordinates: ${geo.latitude.toFixed(4)}°, ${geo.longitude.toFixed(4)}°`,
  ]
    .filter(Boolean)
    .join(' · ');

  const attributions: DiscoverySourceAttribution[] = [
    {
      name: `Wikipedia (${wpSummary?.title || placeName})`,
      url:
        wpSummary?.content_urls?.desktop?.page ||
        `https://en.wikipedia.org/wiki/${encodeURIComponent(placeName.replace(/ /g, '_'))}`,
      license: 'CC BY-SA 4.0',
    },
    {
      name: 'OpenStreetMap (Overpass API)',
      url: 'https://www.openstreetmap.org/copyright',
      license: 'ODbL',
    },
  ];
  if (wvContext) {
    attributions.push({
      name: `Wikivoyage (${wvContext.title})`,
      url: `https://en.wikivoyage.org/wiki/${encodeURIComponent(wvContext.title.replace(/ /g, '_'))}`,
      license: 'CC BY-SA 4.0',
    });
  }

  const profile: PlaceDiscoveryProfile = {
    query: cleanQuery,
    name: placeName,
    region: geo.region,
    country: geo.country,
    coordinates: { latitude: geo.latitude, longitude: geo.longitude },
    overview,
    whyFamous,
    geographicalDetails,
    usefulTravelInfo: {
      gettingThere: wvContext?.getIn || '',
      gettingAround: wvContext?.getAround || '',
      bestTimeNotes: wvContext?.climate || '',
      foodNotes: wvContext?.eat || '',
      stayOverview: wvContext?.sleep || '',
      safetyNotes: wvContext?.staySafe || '',
    },
    famousAttractions,
    historicalPlaces,
    naturalAttractions,
    hotelsAndStays,
    photos: photosResp.results,
    attributions,
    fetchedAt: new Date().toISOString(),
    cached: false,
  };

  placeCache.set(cacheKey, profile, PLACE_CACHE_TTL_MS);
  return profile;
}
