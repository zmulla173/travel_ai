import { SupportedCurrency } from './account';
import { ChatLanguage } from './chat';

export type ActivitySlot = 'morning' | 'afternoon' | 'evening' | 'food' | 'transport';
export type CostType = 'estimated' | 'verified';

export type BudgetCategory =
  | 'stay'
  | 'food'
  | 'localTransport'
  | 'intercityTransport'
  | 'activities'
  | 'attractions'
  | 'shopping'
  | 'other';

export interface TripActivity {
  id: string;
  slot: ActivitySlot;
  title: string;
  place: string;
  durationMinutes: number;
  distanceKm: number;
  estimatedCost: number;
  category: BudgetCategory;
  costType: CostType;
  source: string;
  tips: string;
}

export interface TripDay {
  dayNumber: number;
  title: string;
  summary: string;
  activities: TripActivity[];
}

export interface TripInput {
  origin?: string;
  destination: string;
  startDate?: string;
  durationDays: number;
  travellers: number;
  budgetAmount?: number;
  currency: SupportedCurrency;
  interests?: string;
  transport?: string;
  stayStyle?: string;
  pace?: string;
  specialNeeds?: string;
  language: ChatLanguage;
}

export interface Trip {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  destination: string;
  origin: string;
  startDate: string;
  durationDays: number;
  travellers: number;
  budgetAmount: number;
  baseCurrency: SupportedCurrency;
  displayCurrency: SupportedCurrency;
  language: ChatLanguage;
  interests: string;
  transport: string;
  stayStyle: string;
  pace: string;
  specialNeeds: string;
  assumptions: string[];
  days: TripDay[];
  shareToken: string;
  versionCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ItineraryVersion {
  id: string;
  ownerId: string;
  tripId: string;
  versionNumber: number;
  note: string;
  title: string;
  summary: string;
  days: TripDay[];
  createdAt?: unknown;
}

export interface ShareSnapshot {
  token: string;
  ownerId: string;
  tripId: string;
  title: string;
  summary: string;
  destination: string;
  origin: string;
  startDate: string;
  durationDays: number;
  travellers: number;
  budgetAmount: number;
  baseCurrency: SupportedCurrency;
  assumptions: string[];
  days: TripDay[];
  revoked: boolean;
  expiresAt: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExchangeRatesPayload {
  base: SupportedCurrency;
  rates: Record<SupportedCurrency, number>;
  source: string;
  date: string;
  fetchedAt: string;
  cached: boolean;
}

export interface TripProposal {
  summary: string;
  days: TripDay[];
}

export interface TripUsageSnapshot {
  tier: 'guest' | 'registered';
  used: number;
  limit: number;
  remaining: number;
  itinerariesUsed: number;
  itinerariesLimit: number;
  itinerariesRemaining: number;
  globalUsed: number;
  globalLimit: number;
  resetsAt: string;
  model?: string;
}

export const BUDGET_CATEGORIES: { key: BudgetCategory; label: string }[] = [
  { key: 'stay', label: 'Stay' },
  { key: 'food', label: 'Food & Dining' },
  { key: 'localTransport', label: 'Local Transport' },
  { key: 'intercityTransport', label: 'Intercity Travel' },
  { key: 'activities', label: 'Activities' },
  { key: 'attractions', label: 'Attractions & Entry' },
  { key: 'shopping', label: 'Shopping' },
  { key: 'other', label: 'Other' },
];

export const ACTIVITY_SLOTS: { key: ActivitySlot; label: string }[] = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
  { key: 'food', label: 'Food' },
  { key: 'transport', label: 'Transport' },
];

export const CURRENCY_OPTIONS: { code: SupportedCurrency; symbol: string; label: string }[] = [
  { code: 'INR', symbol: '₹', label: 'INR — Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'USD — US Dollar' },
  { code: 'EUR', symbol: '€', label: 'EUR — Euro' },
  { code: 'GBP', symbol: '£', label: 'GBP — British Pound' },
  { code: 'JPY', symbol: '¥', label: 'JPY — Japanese Yen' },
];
