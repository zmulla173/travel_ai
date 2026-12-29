import { geocodePlace } from '../maps/geocodingProvider.ts';

export interface WeatherForecastDay {
  date: string;
  weatherCode: number;
  conditionLabel: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationProbabilityMax: number | null;
}

export interface WeatherResult {
  locationName: string;
  adminRegion: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  current: {
    temperatureC: number;
    apparentTemperatureC: number;
    relativeHumidityPct: number;
    windSpeedKmh: number;
    weatherCode: number;
    conditionLabel: string;
    observedAt: string;
  };
  daily: WeatherForecastDay[];
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  cached: boolean;
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 500;
const weatherCache = new Map<string, { data: WeatherResult; expiresAt: number }>();

function setWeatherCache(key: string, data: WeatherResult, expiresAt: number): void {
  if (!weatherCache.has(key) && weatherCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = weatherCache.keys().next().value;
    if (oldest !== undefined) weatherCache.delete(oldest);
  }
  weatherCache.set(key, { data, expiresAt });
}

const WMO_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Light rain showers',
  81: 'Moderate rain showers',
  82: 'Heavy rain showers',
  85: 'Light snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Heavy thunderstorm with hail',
};

function describeWmoCode(code: number): string {
  return WMO_LABELS[code] || 'Variable conditions';
}

interface OpenMeteoForecastResponse {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    weather_code?: number;
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: Array<number | null>;
  };
}

function normalizeQuery(raw: string): string {
  // Prefer primary place name when passed values like "Udaipur, Rajasthan" or "Alleppey & Munnar"
  const primary = raw.split(',')[0].split('&')[0].trim();
  return primary.slice(0, 80);
}

/**
 * Fetches live current weather + 7-day forecast using Open-Meteo (free, no API key,
 * CC BY 4.0 for non-commercial use with attribution). Caches results for 30 minutes.
 * Never fabricates fallback weather data.
 */
export async function getWeatherForPlace(rawPlace: string): Promise<WeatherResult> {
  const searchName = normalizeQuery(rawPlace);
  if (!searchName) {
    throw new Error('Please provide a destination name for weather lookup.');
  }

  const cacheKey = searchName.toLowerCase();
  const now = Date.now();
  const hit = weatherCache.get(cacheKey);
  if (hit && now < hit.expiresAt) {
    return { ...hit.data, cached: true };
  }

  // Reuse shared geocoder (Open-Meteo + OSM Nominatim fallback) for states/regions like Himachal Pradesh
  const match = await geocodePlace(searchName);

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${match.latitude}&longitude=${match.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=auto&forecast_days=7`;

  const wxResp = await fetch(forecastUrl, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });

  if (!wxResp.ok) {
    throw new Error(`Weather forecast service returned HTTP ${wxResp.status}.`);
  }

  const wxPayload = (await wxResp.json()) as OpenMeteoForecastResponse;
  if (!wxPayload.current || !wxPayload.daily || !Array.isArray(wxPayload.daily.time)) {
    throw new Error('Weather provider returned an incomplete forecast.');
  }

  const currentCode = Number(wxPayload.current.weather_code ?? 0);
  const daily: WeatherForecastDay[] = wxPayload.daily.time.map((date, idx) => {
    const code = Number(wxPayload.daily?.weather_code?.[idx] ?? 0);
    const rainRaw = wxPayload.daily?.precipitation_probability_max?.[idx];
    return {
      date,
      weatherCode: code,
      conditionLabel: describeWmoCode(code),
      tempMaxC: Math.round(Number(wxPayload.daily?.temperature_2m_max?.[idx] ?? 0)),
      tempMinC: Math.round(Number(wxPayload.daily?.temperature_2m_min?.[idx] ?? 0)),
      precipitationProbabilityMax:
        typeof rainRaw === 'number' && Number.isFinite(rainRaw) ? Math.round(rainRaw) : null,
    };
  });

  const result: WeatherResult = {
    locationName: match.name || searchName,
    adminRegion: match.region || '',
    country: match.country || '',
    latitude: match.latitude,
    longitude: match.longitude,
    timezone: wxPayload.timezone || 'UTC',
    current: {
      temperatureC: Math.round(Number(wxPayload.current.temperature_2m ?? 0)),
      apparentTemperatureC: Math.round(Number(wxPayload.current.apparent_temperature ?? 0)),
      relativeHumidityPct: Math.round(Number(wxPayload.current.relative_humidity_2m ?? 0)),
      windSpeedKmh: Math.round(Number(wxPayload.current.wind_speed_10m ?? 0)),
      weatherCode: currentCode,
      conditionLabel: describeWmoCode(currentCode),
      observedAt: wxPayload.current.time || new Date().toISOString(),
    },
    daily,
    sourceName: 'Open-Meteo',
    sourceUrl: 'https://open-meteo.com/',
    fetchedAt: new Date().toISOString(),
    cached: false,
  };

  setWeatherCache(cacheKey, result, now + CACHE_TTL_MS);
  return result;
}
