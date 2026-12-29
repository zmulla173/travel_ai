export type DestinationCategory =
  | 'heritage'
  | 'nature'
  | 'mountains'
  | 'beaches'
  | 'spiritual'
  | 'food'
  | 'wellness'
  | 'international';

export type BudgetLevel = 'budget' | 'midrange' | 'luxury';
export type DestinationStatus = 'draft' | 'approved' | 'archived';
export type DestinationImageProvider = 'wikimedia' | 'pixabay' | 'unsplash' | 'manual' | '';

export interface DestinationAttraction {
  name: string;
  description: string;
  durationLabel: string;
  costLabel: string;
}

export interface DestinationFaq {
  question: string;
  answer: string;
}

export interface Destination {
  slug: string;
  name: string;
  country: string;
  stateOrRegion: string;
  district?: string;
  category?: string;
  interestTags?: string[];
  tagline: string;
  overview: string;
  imageUrl: string;
  imageFiles?: string[];
  imageCredits?: string;
  imageAuthor?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  imageSourcePage?: string;
  imageProvider?: DestinationImageProvider;
  categories: DestinationCategory[];
  bestTime?: string;
  bestMonths: string[];
  daysNeeded?: string;
  budgetLevel: BudgetLevel | '';
  estimatedDailyCostInr: number;
  idealDays: number;
  highlights: string[];
  attractions: DestinationAttraction[];
  foodItems?: string[];
  foodNotes: string;
  cultureNotes: string;
  transportNotes: string;
  nearbyPlaces?: string[];
  stayNotes: string;
  costs?: string;
  tips: string[];
  faqs: DestinationFaq[];
  source: string;
  reviewDate: string;
  status?: DestinationStatus;
  featured: boolean;
  editorsPick: boolean;
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DestinationRecommendation {
  destination: Destination;
  reason: string;
  score: number;
}

export const DESTINATION_CATEGORY_OPTIONS: { key: DestinationCategory; label: string }[] = [
  { key: 'heritage', label: 'Heritage & Palaces' },
  { key: 'nature', label: 'Backwaters & Nature' },
  { key: 'mountains', label: 'Mountains & Peaks' },
  { key: 'beaches', label: 'Beaches & Coast' },
  { key: 'spiritual', label: 'Spiritual' },
  { key: 'food', label: 'Culinary Trails' },
  { key: 'wellness', label: 'Wellness & Calm' },
  { key: 'international', label: 'International' },
];

export const BUDGET_LEVEL_OPTIONS: { key: BudgetLevel; label: string }[] = [
  { key: 'budget', label: 'Budget-Friendly' },
  { key: 'midrange', label: 'Mid-Range' },
  { key: 'luxury', label: 'Calm Luxury' },
];

export const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
