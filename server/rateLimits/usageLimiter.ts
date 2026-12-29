export type AuthTier = 'guest' | 'registered';

export interface UsageSnapshot {
  tier: AuthTier;
  used: number;
  limit: number;
  remaining: number;
  itinerariesUsed: number;
  itinerariesLimit: number;
  itinerariesRemaining: number;
  globalUsed: number;
  globalLimit: number;
  resetsAt: string;
}

const GUEST_DAILY_MESSAGES = 10;
const REGISTERED_DAILY_MESSAGES = 50;
const GUEST_DAILY_ITINERARIES = 2;
const REGISTERED_DAILY_ITINERARIES = 10;
const GLOBAL_DAILY_LIMIT = Math.max(
  1,
  Number.parseInt(process.env.GLOBAL_DAILY_AI_LIMIT || '500', 10) || 500,
);

const MAX_TRACKED_KEYS = 5000;
const PUBLIC_API_WINDOW_MS = 60 * 1000;
const PUBLIC_API_MAX_PER_WINDOW = 60;

let currentDayKey = getUtcDayKey();
let globalCount = 0;
const messageCounts = new Map<string, number>();
const itineraryCounts = new Map<string, number>();
const publicApiWindows = new Map<string, { count: number; resetAt: number }>();

function setBounded<V>(map: Map<string, V>, key: string, value: V): void {
  if (!map.has(key) && map.size >= MAX_TRACKED_KEYS) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

export function tryConsumePublicApiQuota(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = ip.slice(0, 64) || 'unknown';
  const entry = publicApiWindows.get(key);
  if (!entry || now >= entry.resetAt) {
    setBounded(publicApiWindows, key, { count: 1, resetAt: now + PUBLIC_API_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= PUBLIC_API_MAX_PER_WINDOW) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNextUtcReset(): string {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  return next.toISOString();
}

function resetIfNewDay(): void {
  const today = getUtcDayKey();
  if (today !== currentDayKey) {
    currentDayKey = today;
    globalCount = 0;
    messageCounts.clear();
    itineraryCounts.clear();
  }
}

export function getLimitForTier(tier: AuthTier): number {
  return tier === 'registered' ? REGISTERED_DAILY_MESSAGES : GUEST_DAILY_MESSAGES;
}

export function getItineraryLimitForTier(tier: AuthTier): number {
  return tier === 'registered' ? REGISTERED_DAILY_ITINERARIES : GUEST_DAILY_ITINERARIES;
}

export function getUsageSnapshot(key: string, tier: AuthTier): UsageSnapshot {
  resetIfNewDay();
  const used = messageCounts.get(key) || 0;
  const limit = getLimitForTier(tier);
  const itinerariesUsed = itineraryCounts.get(key) || 0;
  const itinerariesLimit = getItineraryLimitForTier(tier);
  return {
    tier,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    itinerariesUsed,
    itinerariesLimit,
    itinerariesRemaining: Math.max(0, itinerariesLimit - itinerariesUsed),
    globalUsed: globalCount,
    globalLimit: GLOBAL_DAILY_LIMIT,
    resetsAt: getNextUtcReset(),
  };
}

export function tryConsumeMessageQuota(
  key: string,
  tier: AuthTier,
): { allowed: boolean; reason?: string; snapshot: UsageSnapshot } {
  resetIfNewDay();
  const limit = getLimitForTier(tier);
  const used = messageCounts.get(key) || 0;

  if (globalCount >= GLOBAL_DAILY_LIMIT) {
    return {
      allowed: false,
      reason: 'Taverse AI has reached its daily global AI cap to protect running costs. Please try again tomorrow.',
      snapshot: getUsageSnapshot(key, tier),
    };
  }

  if (used >= limit) {
    const upgradeHint =
      tier === 'guest'
        ? ' Sign in with a verified account for up to 50 messages per day.'
        : '';
    return {
      allowed: false,
      reason: `You have reached your daily limit of ${limit} AI messages.${upgradeHint}`,
      snapshot: getUsageSnapshot(key, tier),
    };
  }

  setBounded(messageCounts, key, used + 1);
  globalCount += 1;
  return { allowed: true, snapshot: getUsageSnapshot(key, tier) };
}

export function refundMessageQuota(key: string): void {
  resetIfNewDay();
  const used = messageCounts.get(key) || 0;
  if (used > 0) setBounded(messageCounts, key, used - 1);
  if (globalCount > 0) globalCount -= 1;
}

export function tryConsumeItineraryQuota(
  key: string,
  tier: AuthTier,
): { allowed: boolean; reason?: string; snapshot: UsageSnapshot } {
  resetIfNewDay();
  const limit = getItineraryLimitForTier(tier);
  const used = itineraryCounts.get(key) || 0;

  if (globalCount >= GLOBAL_DAILY_LIMIT) {
    return {
      allowed: false,
      reason: 'Taverse AI has reached its daily global AI cap. Please try again tomorrow.',
      snapshot: getUsageSnapshot(key, tier),
    };
  }

  if (used >= limit) {
    const upgradeHint =
      tier === 'guest'
        ? ' Sign in with a verified account for up to 10 itineraries per day.'
        : '';
    return {
      allowed: false,
      reason: `You have reached your daily limit of ${limit} generated itineraries.${upgradeHint}`,
      snapshot: getUsageSnapshot(key, tier),
    };
  }

  setBounded(itineraryCounts, key, used + 1);
  globalCount += 1;
  return { allowed: true, snapshot: getUsageSnapshot(key, tier) };
}

export function refundItineraryQuota(key: string): void {
  resetIfNewDay();
  const used = itineraryCounts.get(key) || 0;
  if (used > 0) setBounded(itineraryCounts, key, used - 1);
  if (globalCount > 0) globalCount -= 1;
}

// ---- Stage G: Per-user Gemini Token Usage Tracking (in-memory, bounded) ----
export type TokenUsageRoute = 'chat' | 'itinerary_generate' | 'itinerary_day' | 'itinerary_change';

export interface RouteTokenBreakdown {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface UserTokenUsageRow {
  key: string;
  tier: AuthTier;
  uid: string | null;
  email: string | null;
  label: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  avgTokensPerRequest: number;
  lastModel: string;
  lastRoute: TokenUsageRoute;
  lastActiveAt: string;
  byRoute: Partial<Record<TokenUsageRoute, RouteTokenBreakdown>>;
}

export interface TokenUsageSummaryResponse {
  trackingStartedAt: string;
  sourceNote: string;
  totals: {
    totalRequests: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    activeUsers: number;
    avgTokensPerUser: number;
    avgTokensPerRequest: number;
  };
  users: UserTokenUsageRow[];
  selectedUser: UserTokenUsageRow | null;
}

const tokenTrackingStartedAt = new Date().toISOString();
const userTokenMap = new Map<string, Omit<UserTokenUsageRow, 'avgTokensPerRequest'>>();

function safeInt(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

export function recordTokenUsage(params: {
  key: string;
  tier: AuthTier;
  uid: string | null;
  email: string | null;
  model: string;
  route: TokenUsageRoute;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}): void {
  const inputTokens = safeInt(params.inputTokens);
  const outputTokens = safeInt(params.outputTokens);
  const totalTokens = Math.max(safeInt(params.totalTokens), inputTokens + outputTokens);
  if (totalTokens === 0 && inputTokens === 0 && outputTokens === 0) return;

  const existing = userTokenMap.get(params.key);
  const nowIso = new Date().toISOString();
  const label =
    params.tier === 'registered'
      ? params.email || (params.uid ? `User ${params.uid.slice(0, 8)}` : 'Registered User')
      : `Guest (${params.key.replace(/^guest:/, '')})`;

  if (!existing) {
    const entry: Omit<UserTokenUsageRow, 'avgTokensPerRequest'> = {
      key: params.key,
      tier: params.tier,
      uid: params.uid,
      email: params.email,
      label,
      requests: 1,
      inputTokens,
      outputTokens,
      totalTokens,
      lastModel: params.model,
      lastRoute: params.route,
      lastActiveAt: nowIso,
      byRoute: {
        [params.route]: { requests: 1, inputTokens, outputTokens, totalTokens },
      },
    };
    setBounded(userTokenMap, params.key, entry);
    return;
  }

  existing.requests += 1;
  existing.inputTokens += inputTokens;
  existing.outputTokens += outputTokens;
  existing.totalTokens += totalTokens;
  existing.lastModel = params.model;
  existing.lastRoute = params.route;
  existing.lastActiveAt = nowIso;
  if (params.email && !existing.email) {
    existing.email = params.email;
    existing.label = params.email;
  }

  const routeEntry = existing.byRoute[params.route];
  if (routeEntry) {
    routeEntry.requests += 1;
    routeEntry.inputTokens += inputTokens;
    routeEntry.outputTokens += outputTokens;
    routeEntry.totalTokens += totalTokens;
  } else {
    existing.byRoute[params.route] = { requests: 1, inputTokens, outputTokens, totalTokens };
  }
}

export function getTokenUsageSummary(selectedUserKey?: string): TokenUsageSummaryResponse {
  let totalRequests = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalTokens = 0;

  const users: UserTokenUsageRow[] = [];
  for (const entry of userTokenMap.values()) {
    totalRequests += entry.requests;
    totalInputTokens += entry.inputTokens;
    totalOutputTokens += entry.outputTokens;
    totalTokens += entry.totalTokens;
    users.push({
      ...entry,
      avgTokensPerRequest:
        entry.requests > 0 ? Math.round(entry.totalTokens / entry.requests) : 0,
    });
  }

  users.sort((a, b) => b.totalTokens - a.totalTokens || b.requests - a.requests);
  const activeUsers = users.length;
  const selectedUser = selectedUserKey
    ? users.find((u) => u.key === selectedUserKey) || null
    : null;

  return {
    trackingStartedAt: tokenTrackingStartedAt,
    sourceNote:
      'Verified token counts reported directly by Gemini API responses (in-memory since last server start). Dollar costs are not billed inside this app.',
    totals: {
      totalRequests,
      totalInputTokens,
      totalOutputTokens,
      totalTokens,
      activeUsers,
      avgTokensPerUser: activeUsers > 0 ? Math.round(totalTokens / activeUsers) : 0,
      avgTokensPerRequest: totalRequests > 0 ? Math.round(totalTokens / totalRequests) : 0,
    },
    users,
    selectedUser,
  };
}

