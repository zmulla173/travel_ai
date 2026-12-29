import {
  MemoryCategory,
  SupportedCurrency,
  SupportedLanguage,
} from '../types/account';

// Constants synchronized verbatim with firebase-blueprint.json and firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const SLUG_PATTERN = /^[a-z0-9\-]+$/;

export const LIMITS = {
  idMin: 1,
  idMax: 128,
  displayNameMin: 1,
  displayNameMax: 80,
  emailMax: 254,
  photoURLMax: 500,
  memoryKeyMin: 1,
  memoryKeyMax: 60,
  memoryValueMin: 1,
  memoryValueMax: 300,
  destinationSlugMin: 1,
  destinationSlugMax: 120,
  destinationNameMin: 1,
  destinationNameMax: 120,
  regionMin: 1,
  regionMax: 120,
} as const;

export const ALLOWED_LANGUAGES: readonly SupportedLanguage[] = [
  'en',
  'hi',
  'ta',
  'kn',
  'te',
  'bn',
  'mr',
];

export const ALLOWED_CURRENCIES: readonly SupportedCurrency[] = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'JPY',
];

export const ALLOWED_MEMORY_CATEGORIES: readonly MemoryCategory[] = [
  'interests',
  'stay',
  'transport',
  'pace',
  'dietary',
  'accessibility',
  'other',
];

export function isValidId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= LIMITS.idMin &&
    id.length <= LIMITS.idMax &&
    ID_PATTERN.test(id)
  );
}

export function isValidSlug(slug: string): boolean {
  return (
    typeof slug === 'string' &&
    slug.length >= LIMITS.destinationSlugMin &&
    slug.length <= LIMITS.destinationSlugMax &&
    SLUG_PATTERN.test(slug)
  );
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Please enter your email address.';
  if (trimmed.length > LIMITS.emailMax) return 'Email address is too long.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Please enter a password.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 128) return 'Password is too long.';
  return null;
}

export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < LIMITS.displayNameMin) return 'Display name cannot be empty.';
  if (trimmed.length > LIMITS.displayNameMax) {
    return `Display name must be ${LIMITS.displayNameMax} characters or fewer.`;
  }
  return null;
}

export function validateMemoryInput(key: string, value: string): string | null {
  const cleanKey = key.trim();
  const cleanVal = value.trim();
  if (cleanKey.length < LIMITS.memoryKeyMin || cleanKey.length > LIMITS.memoryKeyMax) {
    return `Label must be between ${LIMITS.memoryKeyMin} and ${LIMITS.memoryKeyMax} characters.`;
  }
  if (cleanVal.length < LIMITS.memoryValueMin || cleanVal.length > LIMITS.memoryValueMax) {
    return `Preference must be between ${LIMITS.memoryValueMin} and ${LIMITS.memoryValueMax} characters.`;
  }
  // Guard against accidental ID numbers per docs/06-AI-and-RAG.md §6
  if (/\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b/.test(cleanVal)) {
    return 'For your privacy, please do not save ID numbers (like Aadhaar or passport numbers) in travel memory.';
  }
  return null;
}

export function slugifyDestination(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.destinationSlugMax);
}

export const DEFAULT_DESTINATION_IMAGE_URL = '/images/destination-fallback.jpg';

const SAFE_HTTPS_URL_PATTERN = /^https:\/\/[a-zA-Z0-9\-._~:/?#@!$&()*+,;=%]+$/;
const SAFE_BUNDLED_ASSET_PATTERN =
  /^(\/src\/assets\/images|\/images|\/assets)\/[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp|avif)$/;

export function isSafeImageUrl(url: string): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > LIMITS.photoURLMax) return false;
  return SAFE_HTTPS_URL_PATTERN.test(trimmed) || SAFE_BUNDLED_ASSET_PATTERN.test(trimmed);
}

export function resolveSafeAssetUrl(url: string | undefined): string {
  const trimmed = (url || '').trim();
  if (trimmed.startsWith('/src/assets/images/')) {
    return `/images/${trimmed.slice('/src/assets/images/'.length)}`;
  }
  return trimmed;
}

export function sanitizeSafeImageUrl(
  url: string | undefined,
  fallback = DEFAULT_DESTINATION_IMAGE_URL,
): string {
  const trimmed = resolveSafeAssetUrl(url);
  if (trimmed && isSafeImageUrl(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeLiveImageUrl(
  url: string | undefined,
  fallback = DEFAULT_DESTINATION_IMAGE_URL,
): string {
  const trimmed = resolveSafeAssetUrl(url);
  if (
    trimmed &&
    trimmed.length <= 1400 &&
    (SAFE_HTTPS_URL_PATTERN.test(trimmed) || SAFE_BUNDLED_ASSET_PATTERN.test(trimmed))
  ) {
    return trimmed;
  }
  return fallback;
}

export function generateSafeId(prefix = 'item'): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${raw}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, LIMITS.idMax);
}
