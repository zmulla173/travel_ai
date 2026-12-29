export type UserRole = 'guest' | 'registered' | 'admin';
export type AccountType = 'guest' | 'registered';
export type SupportedLanguage = 'en' | 'hi' | 'ta' | 'kn' | 'te' | 'bn' | 'mr';
export type SupportedCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';
export type MemoryCategory =
  | 'interests'
  | 'stay'
  | 'transport'
  | 'pace'
  | 'dietary'
  | 'accessibility'
  | 'other';
export type NotificationType = 'info' | 'advisory' | 'trip';

export const PRIMARY_OWNER_EMAIL = 'zm301556@gmail.com';

export type InviteRole = 'admin' | 'registered';
export type InviteStatus = 'pending' | 'accepted' | 'revoked';

export interface RoleInvite {
  email: string;
  displayName: string;
  role: InviteRole;
  status: InviteStatus;
  invitedByUid: string;
  invitedByEmail: string;
  acceptedByUid: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface AdminRecord {
  uid: string;
  email?: string;
  displayName?: string;
  grantedByUid?: string;
  inviteEmail?: string;
  createdAt: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  accountType: AccountType;
  language: SupportedLanguage;
  currency: SupportedCurrency;
  memoryEnabled: boolean;
  interests?: string[];
  interestsPrompted?: boolean;
  historyEnabled?: boolean;
  viewedPlaces?: string[];
  visitedPlaces?: string[];
  emailVerified: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TravelInterestOption {
  key: string;
  label: string;
  subtitle: string;
  gradient: string;
  keywords: string[];
}

export const TRAVEL_INTEREST_OPTIONS: TravelInterestOption[] = [
  {
    key: 'heritage',
    label: 'Heritage & Forts',
    subtitle: 'Ruins, palaces, history',
    gradient: 'from-amber-800 via-orange-700 to-stone-800',
    keywords: ['heritage', 'history', 'palace', 'fort', 'ruins', 'architecture', 'unesco'],
  },
  {
    key: 'temples',
    label: 'Temples & Culture',
    subtitle: 'Sacred art & rituals',
    gradient: 'from-rose-800 via-amber-700 to-stone-900',
    keywords: ['temple', 'temples', 'spiritual', 'culture', 'pilgrim', 'shrine'],
  },
  {
    key: 'hills',
    label: 'Hills & Peaks',
    subtitle: 'Cool views & ridges',
    gradient: 'from-emerald-800 via-teal-700 to-slate-800',
    keywords: ['hill', 'hills', 'mountain', 'peak', 'mist', 'ghats', 'station'],
  },
  {
    key: 'waterfalls',
    label: 'Waterfalls & Nature',
    subtitle: 'Cascades & valleys',
    gradient: 'from-cyan-800 via-emerald-700 to-slate-900',
    keywords: ['waterfall', 'waterfalls', 'nature', 'river', 'lake', 'valley', 'scenic'],
  },
  {
    key: 'beaches',
    label: 'Beaches & Coast',
    subtitle: 'Arabian Sea sunsets',
    gradient: 'from-sky-700 via-cyan-600 to-amber-700',
    keywords: ['beach', 'beaches', 'coast', 'coastal', 'sea', 'island', 'sunset'],
  },
  {
    key: 'wildlife',
    label: 'Wildlife & Forests',
    subtitle: 'Safaris & reserves',
    gradient: 'from-green-900 via-emerald-800 to-stone-900',
    keywords: ['wildlife', 'forest', 'safari', 'national park', 'tiger', 'bird', 'elephant'],
  },
  {
    key: 'coffee',
    label: 'Coffee & Estates',
    subtitle: 'Plantations & stays',
    gradient: 'from-stone-800 via-amber-900 to-emerald-900',
    keywords: ['coffee', 'estate', 'plantation', 'spice', 'homestay', 'coorg', 'chikmagalur'],
  },
  {
    key: 'food',
    label: 'Food & Flavours',
    subtitle: 'Local dishes & cafes',
    gradient: 'from-orange-700 via-amber-600 to-red-900',
    keywords: ['food', 'cuisine', 'culinary', 'dosa', 'meals', 'cafe', 'street food'],
  },
  {
    key: 'trekking',
    label: 'Trekking & Trails',
    subtitle: 'Day hikes & viewpoints',
    gradient: 'from-slate-800 via-emerald-800 to-stone-800',
    keywords: ['trek', 'trekking', 'hike', 'trail', 'adventure', 'camp', 'climb'],
  },
  {
    key: 'wellness',
    label: 'Calm & Wellness',
    subtitle: 'Slow travel & yoga',
    gradient: 'from-indigo-900 via-slate-700 to-teal-800',
    keywords: ['calm', 'slow', 'wellness', 'yoga', 'meditation', 'retreat', 'relax'],
  },
];

export interface UserMemory {
  id: string;
  ownerId: string;
  category: MemoryCategory;
  key: string;
  value: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserFavorite {
  id: string;
  ownerId: string;
  destinationSlug: string;
  destinationName: string;
  region: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface UserNotification {
  id: string;
  ownerId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export const LANGUAGE_OPTIONS: { code: SupportedLanguage; label: string; nativeLabel: string }[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी' },
];

export const CURRENCY_OPTIONS: { code: SupportedCurrency; label: string; symbol: string }[] = [
  { code: 'INR', label: 'Indian Rupee', symbol: '₹' },
  { code: 'USD', label: 'US Dollar', symbol: '$' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
  { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
];

export const MEMORY_CATEGORY_OPTIONS: { code: MemoryCategory; label: string }[] = [
  { code: 'interests', label: 'Interests' },
  { code: 'stay', label: 'Stay Style' },
  { code: 'transport', label: 'Transport' },
  { code: 'pace', label: 'Travel Pace' },
  { code: 'dietary', label: 'Dietary' },
  { code: 'accessibility', label: 'Accessibility' },
  { code: 'other', label: 'Other' },
];
