export interface WeatherForecastDay {
  date: string;
  weatherCode: number;
  conditionLabel: string;
  tempMaxC: number;
  tempMinC: number;
  precipitationProbabilityMax: number | null;
}

export interface WeatherPayload {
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
