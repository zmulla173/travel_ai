export type PhotoProvider = 'wikimedia' | 'pixabay' | 'unsplash';

export interface AttributedPhoto {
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
}

export interface DiscoverySourceAttribution {
  name: string;
  url: string;
  license: string;
}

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

export interface CountriesListResponse {
  countries: CountrySummaryItem[];
  continents: string[];
  sourceName: string;
  cached: boolean;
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
  photos: AttributedPhoto[];
  attributions: DiscoverySourceAttribution[];
  fetchedAt: string;
  cached: boolean;
}

export type AttractionCategoryKind = 'famous' | 'historical' | 'natural' | 'stay';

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
  photo?: AttributedPhoto;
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
  photos: AttributedPhoto[];
  attributions: DiscoverySourceAttribution[];
  fetchedAt: string;
  cached: boolean;
}

export interface PlacePhotoSearchResponse {
  query: string;
  providerRequested: string;
  providersUsed: PhotoProvider[];
  providersAvailable: {
    wikimedia: true;
    pixabay: boolean;
    unsplash: boolean;
  };
  results: AttributedPhoto[];
  notice?: string;
}
