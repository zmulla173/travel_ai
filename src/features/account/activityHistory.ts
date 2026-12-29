/**
 * Stage E Guest Session-Only Activity History Helper
 *
 * Guests keep interests, viewed places, visited places, and history toggle
 * strictly in sessionStorage (no Firestore writes, no GPS, resets with session).
 */

export interface GuestActivityState {
  interests: string[];
  historyEnabled: boolean;
  viewedPlaces: string[];
  visitedPlaces: string[];
}

const STORAGE_KEY = 'taverse_guest_activity_v1';
const QUIZ_PROMPTED_KEY = 'taverse_interests_prompted_v1';
const MAX_INTERESTS = 12;
const MAX_VIEWED = 30;
const MAX_VISITED = 50;

const SLUG_RE = /^[a-z0-9\-]+$/;

function cleanList(items: unknown, max: number): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const s = item.trim().toLowerCase().slice(0, 120);
    if (!s || !SLUG_RE.test(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

export function getDefaultGuestActivity(): GuestActivityState {
  return {
    interests: [],
    historyEnabled: true,
    viewedPlaces: [],
    visitedPlaces: [],
  };
}

export function readGuestActivity(): GuestActivityState {
  if (typeof window === 'undefined') return getDefaultGuestActivity();
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultGuestActivity();
    const parsed = JSON.parse(raw) as Partial<GuestActivityState>;
    return {
      interests: cleanList(parsed.interests, MAX_INTERESTS),
      historyEnabled: parsed.historyEnabled !== false,
      viewedPlaces: cleanList(parsed.viewedPlaces, MAX_VIEWED),
      visitedPlaces: cleanList(parsed.visitedPlaces, MAX_VISITED),
    };
  } catch {
    return getDefaultGuestActivity();
  }
}

export function writeGuestActivity(next: GuestActivityState): GuestActivityState {
  const safe: GuestActivityState = {
    interests: cleanList(next.interests, MAX_INTERESTS),
    historyEnabled: next.historyEnabled !== false,
    viewedPlaces: cleanList(next.viewedPlaces, MAX_VIEWED),
    visitedPlaces: cleanList(next.visitedPlaces, MAX_VISITED),
  };
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }
  return safe;
}

/**
 * Lightweight one-time quiz flag stored in localStorage so guests are asked
 * their travel vibes only once per browser (history remains sessionStorage-only).
 */
export function readGuestInterestsPrompted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(QUIZ_PROMPTED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeGuestInterestsPrompted(prompted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (prompted) {
      window.localStorage.setItem(QUIZ_PROMPTED_KEY, 'true');
    } else {
      window.localStorage.removeItem(QUIZ_PROMPTED_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function addViewedSlugToList(existing: string[], slug: string): string[] {
  const clean = slug.trim().toLowerCase().slice(0, 120);
  if (!clean || !SLUG_RE.test(clean)) return existing;
  return [clean, ...existing.filter((s) => s !== clean)].slice(0, MAX_VIEWED);
}

export function toggleSlugInList(existing: string[], slug: string, max = MAX_VISITED): string[] {
  const clean = slug.trim().toLowerCase().slice(0, 120);
  if (!clean || !SLUG_RE.test(clean)) return existing;
  if (existing.includes(clean)) {
    return existing.filter((s) => s !== clean);
  }
  return [clean, ...existing].slice(0, max);
}
