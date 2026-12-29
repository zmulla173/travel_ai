export type RouteProfile = 'driving' | 'walking' | 'cycling';

export interface RoutePoint {
  lat: number;
  lon: number;
}

export interface RouteLocation {
  name: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
}

export interface RouteResult {
  profile: RouteProfile;
  origin: RouteLocation;
  destination: RouteLocation;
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

export const ROUTE_PROFILE_OPTIONS: Array<{ key: RouteProfile; label: string }> = [
  { key: 'driving', label: 'Driving' },
  { key: 'walking', label: 'Walking' },
  { key: 'cycling', label: 'Cycling' },
];
