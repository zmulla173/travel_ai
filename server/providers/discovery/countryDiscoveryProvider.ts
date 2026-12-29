import { DiscoveryTtlCache } from './discoveryCache.ts';
import {
  searchPlacePhotos,
  stripHtml,
  type PhotoSearchResult,
} from '../photos/photoSearchProvider.ts';

export interface CountrySummaryItem {
  code: string;
  cca3?: string;
  name: string;
  officialName?: string;
  flagUrl: string;
  capital: string;
  population: number | null;
  continent: string;
  subregion?: string;
  languages: string[];
  currencies: string[];
  sourceName: string;
}

export interface DiscoverySourceAttribution {
  name: string;
  url: string;
  license: string;
}

export interface CountryDiscoveryProfile {
  code: string;
  name: string;
  officialName: string;
  flagUrl: string;
  capital: string;
  population: number | null;
  officialLanguages: string[];
  currencies: string[];
  continent: string;
  region: string;
  coordinates?: { latitude: number; longitude: number };
  areaKm2?: number | null;
  overview: string;
  history: string;
  cultureAndTraditions: string;
  famousFoods: string[];
  foodNotes: string;
  bestTimeToVisit: string;
  interestingFacts: string[];
  photos: PhotoSearchResult[];
  attributions: DiscoverySourceAttribution[];
  fetchedAt: string;
  cached: boolean;
}

const WIKIMEDIA_UA = 'TaverseAI/1.0 (https://taverse.app; travel discovery)';
const LIST_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PROFILE_CACHE_TTL_MS = 10 * 60 * 60 * 1000; // 10 hours (< 24h Pixabay rule)
const TIMEOUT_MS = 4500;

const countryListCache = new DiscoveryTtlCache<CountrySummaryItem[]>(4);
const countryProfileCache = new DiscoveryTtlCache<CountryDiscoveryProfile>(160);

function isConfiguredKey(val: string | undefined, prefix: string): boolean {
  const trimmed = (val || '').trim();
  return Boolean(trimmed && !trimmed.startsWith(prefix));
}

function cleanWikiWikitext(raw: string, maxLen = 900): string {
  if (!raw) return '';
  const withoutTags = stripHtml(raw, raw.length);
  const cleaned = withoutTags
    .replace(/\[edit\]/gi, '')
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const lastDot = cut.lastIndexOf('.');
  return lastDot > maxLen * 0.5 ? cut.slice(0, lastDot + 1) : `${cut.trim()}…`;
}

async function fetchJsonSafe<T>(url: string, headers: Record<string, string> = {}): Promise<T | null> {
  try {
    const resp = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': WIKIMEDIA_UA,
        ...headers,
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

interface RestCountryV5Raw {
  cca2?: string;
  cca3?: string;
  name?: { common?: string; official?: string };
  flags?: { svg?: string; png?: string };
  capital?: string[];
  population?: number;
  region?: string;
  subregion?: string;
  continents?: string[];
  languages?: Record<string, string>;
  currencies?: Record<string, { name?: string; symbol?: string }>;
  area?: number;
  latlng?: number[];
}

async function fetchCountriesFromRestCountriesV5(): Promise<CountrySummaryItem[] | null> {
  const apiKey = (process.env.RESTCOUNTRIES_API_KEY || '').trim();
  if (!isConfiguredKey(apiKey, 'MY_RESTCOUNTRIES')) return null;

  const url =
    'https://api.restcountries.com/countries/v5/all?fields=name,cca2,cca3,capital,region,subregion,continents,population,flags,currencies,languages';
  const payload = await fetchJsonSafe<RestCountryV5Raw[]>(url, {
    Authorization: `Bearer ${apiKey}`,
    'x-api-key': apiKey,
  });

  if (!Array.isArray(payload) || payload.length === 0) return null;

  return payload
    .map((item): CountrySummaryItem | null => {
      const name = (item.name?.common || '').trim();
      const code = (item.cca2 || '').trim().toUpperCase();
      if (!name || !code) return null;
      const currencies = Object.entries(item.currencies || {}).map(([cCode, info]) => {
        const label = info?.name ? `${info.name} (${cCode})` : cCode;
        return info?.symbol ? `${label} · ${info.symbol}` : label;
      });
      const languages = Object.values(item.languages || {}).filter(Boolean);
      const flagUrl =
        item.flags?.svg?.startsWith('https://')
          ? item.flags.svg
          : item.flags?.png?.startsWith('https://')
            ? item.flags.png
            : `https://flagcdn.com/${code.toLowerCase()}.svg`;

      return {
        code,
        cca3: item.cca3?.toUpperCase(),
        name,
        officialName: item.name?.official || name,
        flagUrl,
        capital: Array.isArray(item.capital) && item.capital[0] ? item.capital[0] : 'Not listed',
        population: typeof item.population === 'number' ? item.population : null,
        continent: (item.continents?.[0] || item.region || 'Other').trim(),
        subregion: (item.subregion || item.region || '').trim(),
        languages,
        currencies,
        sourceName: 'REST Countries v5',
      };
    })
    .filter((x): x is CountrySummaryItem => Boolean(x))
    .sort((a, b) => a.name.localeCompare(b.name));
}

interface WikidataSparqlResponse {
  results?: {
    bindings?: Array<Record<string, { value?: string }>>;
  };
}

async function fetchCountriesFromWikidata(): Promise<CountrySummaryItem[] | null> {
  // Query sovereign states from Wikidata (CC0) with capital, population, continent, language & currency
  const sparql = `
SELECT ?code (SAMPLE(?cca3) AS ?iso3) (SAMPLE(?label) AS ?countryName)
  (SAMPLE(?capitalLabel) AS ?capital)
  (MAX(?pop) AS ?population)
  (SAMPLE(?continentLabel) AS ?continent)
  (GROUP_CONCAT(DISTINCT ?langLabel; separator=", ") AS ?languages)
  (GROUP_CONCAT(DISTINCT ?currLabel; separator=", ") AS ?currencies)
  (SAMPLE(?flag) AS ?flagUrl)
WHERE {
  ?country wdt:P31 wd:Q3624078;
           wdt:P297 ?code.
  OPTIONAL { ?country wdt:P298 ?cca3. }
  OPTIONAL { ?country wdt:P36 ?cap. ?cap rdfs:label ?capitalLabel. FILTER(LANG(?capitalLabel) = "en") }
  OPTIONAL { ?country wdt:P1082 ?pop. }
  OPTIONAL { ?country wdt:P30 ?cont. ?cont rdfs:label ?continentLabel. FILTER(LANG(?continentLabel) = "en") }
  OPTIONAL { ?country wdt:P37 ?lang. ?lang rdfs:label ?langLabel. FILTER(LANG(?langLabel) = "en") }
  OPTIONAL { ?country wdt:P38 ?curr. ?curr rdfs:label ?currLabel. FILTER(LANG(?currLabel) = "en") }
  OPTIONAL { ?country wdt:P41 ?flag. }
  ?country rdfs:label ?label.
  FILTER(LANG(?label) = "en")
}
GROUP BY ?code
ORDER BY ?countryName
`.trim();

  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
  const payload = await fetchJsonSafe<WikidataSparqlResponse>(url, {
    Accept: 'application/sparql-results+json',
  });

  const bindings = payload?.results?.bindings;
  if (!Array.isArray(bindings) || bindings.length === 0) return null;

  return bindings
    .map((row): CountrySummaryItem | null => {
      const code = (row.code?.value || '').trim().toUpperCase();
      const name = (row.countryName?.value || '').trim();
      if (!code || !name) return null;

      const popRaw = Number(row.population?.value);
      const rawFlag = (row.flagUrl?.value || '').trim().replace(/^http:\/\//i, 'https://');
      const flagUrl = rawFlag.startsWith('https://')
        ? rawFlag
        : `https://flagcdn.com/${code.toLowerCase()}.svg`;

      return {
        code,
        cca3: row.iso3?.value?.trim().toUpperCase(),
        name,
        officialName: name,
        flagUrl,
        capital: (row.capital?.value || '').trim() || 'Not listed',
        population: Number.isFinite(popRaw) && popRaw > 0 ? Math.round(popRaw) : null,
        continent: (row.continent?.value || '').trim() || 'World',
        languages: (row.languages?.value || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6),
        currencies: (row.currencies?.value || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4),
        sourceName: 'Wikidata (CC0)',
      };
    })
    .filter((x): x is CountrySummaryItem => Boolean(x))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function listCountries(
  rawQuery = '',
  rawContinent = '',
): Promise<{
  countries: CountrySummaryItem[];
  continents: string[];
  sourceName: string;
  cached: boolean;
}> {
  let all = countryListCache.get('all');
  let cached = Boolean(all);

  if (!all) {
    const restResult = await fetchCountriesFromRestCountriesV5();
    all = restResult || (await fetchCountriesFromWikidata()) || [];
    cached = false;
    if (all.length > 0) {
      countryListCache.set('all', all, LIST_CACHE_TTL_MS);
    }
  }

  const continents = Array.from(
    new Set(all.map((c) => c.continent).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));

  const q = rawQuery.trim().toLowerCase();
  const cont = rawContinent.trim().toLowerCase();

  const filtered = all.filter((c) => {
    if (cont && cont !== 'all' && c.continent.toLowerCase() !== cont) {
      return false;
    }
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase() === q ||
      c.capital.toLowerCase().includes(q) ||
      c.continent.toLowerCase().includes(q)
    );
  });

  return {
    countries: filtered,
    continents,
    sourceName: all[0]?.sourceName || 'Wikidata / Wikimedia',
    cached,
  };
}

interface MediaWikiSection {
  index?: string;
  line?: string;
}

interface MediaWikiParseResponse {
  parse?: {
    title?: string;
    pageid?: number;
    text?: { '*'?: string };
    sections?: MediaWikiSection[];
  };
}

interface WikipediaSummaryResponse {
  title?: string;
  description?: string;
  extract?: string;
  coordinates?: { lat?: number; lon?: number };
  content_urls?: { desktop?: { page?: string } };
}

async function fetchMediaWikiSectionText(
  host: 'en.wikivoyage.org' | 'en.wikipedia.org',
  pageTitle: string,
  sectionIndex: string,
  maxLen = 850,
): Promise<string> {
  const url =
    `https://${host}/w/api.php?action=parse&page=${encodeURIComponent(pageTitle)}` +
    `&prop=text&section=${encodeURIComponent(sectionIndex)}&disableeditsection=1&format=json`;
  const data = await fetchJsonSafe<MediaWikiParseResponse>(url);
  const html = data?.parse?.text?.['*'] || '';
  return cleanWikiWikitext(html, maxLen);
}

function findMatchingSection(
  sections: MediaWikiSection[] | undefined,
  patterns: RegExp[],
): MediaWikiSection | undefined {
  if (!Array.isArray(sections)) return undefined;
  for (const pat of patterns) {
    const found = sections.find((s) => s.line && pat.test(stripHtml(s.line, 80)));
    if (found?.index) return found;
  }
  return undefined;
}

function extractFoodDishesFromProse(text: string): string[] {
  if (!text) return [];
  // Pull capitalized dish phrases or comma-separated food mentions cleanly without inventing anything
  const sentences = text.split(/(?<=[.!?])\s+/).slice(0, 5);
  const highlights: string[] = [];
  for (const sentence of sentences) {
    const clean = sentence.trim();
    if (clean.length >= 20 && clean.length <= 180) {
      highlights.push(clean);
    }
  }
  return highlights.slice(0, 4);
}

async function fetchCountryDetailFromRestCountriesV5(codeOrName: string): Promise<Partial<CountryDiscoveryProfile> | null> {
  const apiKey = (process.env.RESTCOUNTRIES_API_KEY || '').trim();
  if (!isConfiguredKey(apiKey, 'MY_RESTCOUNTRIES')) return null;
  const isIso2 = /^[A-Za-z]{2}$/.test(codeOrName.trim());
  const endpoint = isIso2
    ? `https://api.restcountries.com/countries/v5/alpha/${encodeURIComponent(codeOrName.trim())}`
    : `https://api.restcountries.com/countries/v5/name/${encodeURIComponent(codeOrName.trim())}`;
  const raw = await fetchJsonSafe<RestCountryV5Raw | RestCountryV5Raw[]>(endpoint, {
    Authorization: `Bearer ${apiKey}`,
    'x-api-key': apiKey,
  });
  const item = Array.isArray(raw) ? raw[0] : raw;
  if (!item?.name?.common) return null;

  const currencies = Object.entries(item.currencies || {}).map(([cCode, info]) => {
    const label = info?.name ? `${info.name} (${cCode})` : cCode;
    return info?.symbol ? `${label} · ${info.symbol}` : label;
  });
  const code = (item.cca2 || '').toUpperCase();
  return {
    code,
    name: item.name.common,
    officialName: item.name.official || item.name.common,
    flagUrl:
      item.flags?.svg?.startsWith('https://')
        ? item.flags.svg
        : item.flags?.png?.startsWith('https://')
          ? item.flags.png
          : `https://flagcdn.com/${code.toLowerCase()}.svg`,
    capital: item.capital?.[0] || 'Not listed',
    population: typeof item.population === 'number' ? item.population : null,
    officialLanguages: Object.values(item.languages || {}).filter(Boolean),
    currencies,
    continent: item.continents?.[0] || item.region || 'World',
    region: item.subregion || item.region || '',
    areaKm2: typeof item.area === 'number' ? item.area : null,
    coordinates:
      Array.isArray(item.latlng) && item.latlng.length === 2
        ? { latitude: item.latlng[0], longitude: item.latlng[1] }
        : undefined,
  };
}

export async function getCountryDiscoveryProfile(rawQuery: string): Promise<CountryDiscoveryProfile> {
  const cleanQuery = rawQuery.trim().slice(0, 100);
  if (!cleanQuery) {
    throw new Error('Please provide a country name or code.');
  }

  const cacheKey = cleanQuery.toLowerCase();
  const cached = countryProfileCache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  // Resolve base metadata from list cache + optional REST Countries v5
  const { countries } = await listCountries(cleanQuery);
  const exactMatch =
    countries.find(
      (c) =>
        c.name.toLowerCase() === cacheKey ||
        c.code.toLowerCase() === cacheKey ||
        c.cca3?.toLowerCase() === cacheKey,
    ) || countries[0];

  const v5Detail = await fetchCountryDetailFromRestCountriesV5(exactMatch?.code || cleanQuery);
  const countryName = v5Detail?.name || exactMatch?.name || cleanQuery;
  const code = (v5Detail?.code || exactMatch?.code || '').toUpperCase();

  // Fetch Wikipedia summary + Wikipedia sections + Wikivoyage sections + live Photos in parallel
  const [wpSummary, wpSectionsResp, wvSectionsResp, photosResp] = await Promise.all([
    fetchJsonSafe<WikipediaSummaryResponse>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(countryName)}`,
    ),
    fetchJsonSafe<MediaWikiParseResponse>(
      `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(countryName)}&prop=sections&redirects=1&format=json`,
    ),
    fetchJsonSafe<MediaWikiParseResponse>(
      `https://en.wikivoyage.org/w/api.php?action=parse&page=${encodeURIComponent(countryName)}&prop=sections&redirects=1&format=json`,
    ),
    searchPlacePhotos(countryName, { categoryHint: 'landmark travel', limit: 8 }),
  ]);

  const wpTitle = wpSectionsResp?.parse?.title || wpSummary?.title || countryName;
  const wvTitle = wvSectionsResp?.parse?.title || countryName;
  const wpSections = wpSectionsResp?.parse?.sections;
  const wvSections = wvSectionsResp?.parse?.sections;

  const wpHistorySec = findMatchingSection(wpSections, [/^history$/i, /history/i]);
  const wpCultureSec = findMatchingSection(wpSections, [/^culture$/i, /culture/i]);
  const wpCuisineSec = findMatchingSection(wpSections, [/cuisine|food/i]);
  const wpGeoClimateSec = findMatchingSection(wpSections, [/climate|geography/i]);

  const wvUnderstandSec = findMatchingSection(wvSections, [/^understand$/i, /^history$/i]);
  const wvRespectSec = findMatchingSection(wvSections, [/^respect$/i, /culture|people/i]);
  const wvEatSec = findMatchingSection(wvSections, [/^eat$/i, /food|cuisine/i]);
  const wvClimateSec = findMatchingSection(wvSections, [/climate|when to visit|seasons/i]);

  const [
    wpHistoryText,
    wpCultureText,
    wpCuisineText,
    wpClimateText,
    wvUnderstandText,
    wvRespectText,
    wvEatText,
    wvClimateText,
  ] = await Promise.all([
    wpHistorySec?.index ? fetchMediaWikiSectionText('en.wikipedia.org', wpTitle, wpHistorySec.index, 750) : Promise.resolve(''),
    wpCultureSec?.index ? fetchMediaWikiSectionText('en.wikipedia.org', wpTitle, wpCultureSec.index, 700) : Promise.resolve(''),
    wpCuisineSec?.index ? fetchMediaWikiSectionText('en.wikipedia.org', wpTitle, wpCuisineSec.index, 650) : Promise.resolve(''),
    wpGeoClimateSec?.index ? fetchMediaWikiSectionText('en.wikipedia.org', wpTitle, wpGeoClimateSec.index, 550) : Promise.resolve(''),
    wvUnderstandSec?.index ? fetchMediaWikiSectionText('en.wikivoyage.org', wvTitle, wvUnderstandSec.index, 700) : Promise.resolve(''),
    wvRespectSec?.index ? fetchMediaWikiSectionText('en.wikivoyage.org', wvTitle, wvRespectSec.index, 650) : Promise.resolve(''),
    wvEatSec?.index ? fetchMediaWikiSectionText('en.wikivoyage.org', wvTitle, wvEatSec.index, 700) : Promise.resolve(''),
    wvClimateSec?.index ? fetchMediaWikiSectionText('en.wikivoyage.org', wvTitle, wvClimateSec.index, 550) : Promise.resolve(''),
  ]);

  const overview =
    cleanWikiWikitext(wpSummary?.extract || '', 700) ||
    wvUnderstandText ||
    'Verified country overview is currently limited from upstream open data.';
  const history = wpHistoryText || wvUnderstandText || '';
  const cultureAndTraditions =
    [wvRespectText, wpCultureText].filter(Boolean).join(' ').slice(0, 900) || '';
  const foodNotes = wvEatText || wpCuisineText || '';
  const famousFoods = extractFoodDishesFromProse(foodNotes);
  const bestTimeToVisit = wvClimateText || wpClimateText || '';

  const population = v5Detail?.population ?? exactMatch?.population ?? null;
  const capital = v5Detail?.capital || exactMatch?.capital || 'Not listed';
  const officialLanguages =
    (v5Detail?.officialLanguages?.length ? v5Detail.officialLanguages : exactMatch?.languages) || [];
  const currencies =
    (v5Detail?.currencies?.length ? v5Detail.currencies : exactMatch?.currencies) || [];
  const continent = v5Detail?.continent || exactMatch?.continent || 'World';
  const region = v5Detail?.region || exactMatch?.subregion || continent;

  const interestingFacts: string[] = [];
  if (wpSummary?.description) {
    interestingFacts.push(`${countryName} is described in Wikipedia as: ${wpSummary.description}.`);
  }
  if (capital && capital !== 'Not listed') {
    interestingFacts.push(`Capital city: ${capital}.`);
  }
  if (population) {
    interestingFacts.push(`Population: ${population.toLocaleString('en-US')} (open demographic record).`);
  }
  if (officialLanguages.length > 0) {
    interestingFacts.push(`Recognized languages: ${officialLanguages.join(', ')}.`);
  }
  if (currencies.length > 0) {
    interestingFacts.push(`Currency used: ${currencies.join(', ')}.`);
  }
  if (v5Detail?.areaKm2) {
    interestingFacts.push(`Land area: ${Math.round(v5Detail.areaKm2).toLocaleString('en-US')} km².`);
  }

  const attributions: DiscoverySourceAttribution[] = [
    {
      name: `Wikipedia (${wpTitle})`,
      url:
        wpSummary?.content_urls?.desktop?.page ||
        `https://en.wikipedia.org/wiki/${encodeURIComponent(wpTitle.replace(/ /g, '_'))}`,
      license: 'CC BY-SA 4.0',
    },
    {
      name: `Wikivoyage (${wvTitle})`,
      url: `https://en.wikivoyage.org/wiki/${encodeURIComponent(wvTitle.replace(/ /g, '_'))}`,
      license: 'CC BY-SA 4.0',
    },
  ];
  if (v5Detail) {
    attributions.unshift({
      name: 'REST Countries v5',
      url: 'https://restcountries.com/',
      license: 'MPL-2.0',
    });
  } else {
    attributions.unshift({
      name: 'Wikidata',
      url: 'https://www.wikidata.org/',
      license: 'CC0 1.0',
    });
  }

  const coordinates =
    v5Detail?.coordinates ||
    (wpSummary?.coordinates?.lat !== undefined && wpSummary?.coordinates?.lon !== undefined
      ? { latitude: wpSummary.coordinates.lat, longitude: wpSummary.coordinates.lon }
      : undefined);

  const profile: CountryDiscoveryProfile = {
    code: code || countryName.slice(0, 2).toUpperCase(),
    name: countryName,
    officialName: v5Detail?.officialName || exactMatch?.officialName || countryName,
    flagUrl:
      v5Detail?.flagUrl ||
      exactMatch?.flagUrl ||
      (code ? `https://flagcdn.com/${code.toLowerCase()}.svg` : ''),
    capital,
    population,
    officialLanguages,
    currencies,
    continent,
    region,
    coordinates,
    areaKm2: v5Detail?.areaKm2 ?? null,
    overview,
    history,
    cultureAndTraditions,
    famousFoods,
    foodNotes,
    bestTimeToVisit,
    interestingFacts,
    photos: photosResp.results,
    attributions,
    fetchedAt: new Date().toISOString(),
    cached: false,
  };

  countryProfileCache.set(cacheKey, profile, PROFILE_CACHE_TTL_MS);
  if (code) {
    countryProfileCache.set(code.toLowerCase(), profile, PROFILE_CACHE_TTL_MS);
  }
  return profile;
}
