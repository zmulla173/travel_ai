/**
 * Stage E, F, and G Unit Tests
 * Run locally with: npx tsx tests/stageEFG.test.ts
 */

import {
  addViewedSlugToList,
  toggleSlugInList,
} from '../src/features/account/activityHistory.ts';
import { computeRecommendations } from '../src/features/discovery/recommendations.ts';
import { Destination } from '../src/types/destination.ts';
import { extractTokenUsage } from '../server/providers/ai/geminiProvider.ts';
import {
  getTokenUsageSummary,
  recordTokenUsage,
} from '../server/rateLimits/usageLimiter.ts';

function assert(name: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`FAIL: ${name} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
  console.log(`PASS: ${name}`);
}

function makeDest(overrides: Partial<Destination> & { slug: string; name: string }): Destination {
  return {
    country: 'India',
    stateOrRegion: 'Karnataka',
    district: '',
    category: '',
    interestTags: [],
    tagline: '',
    overview: '',
    imageUrl: '',
    categories: [],
    bestTime: '',
    bestMonths: [],
    daysNeeded: '',
    budgetLevel: '',
    estimatedDailyCostInr: 0,
    idealDays: 0,
    highlights: [],
    attractions: [],
    foodItems: [],
    foodNotes: '',
    cultureNotes: '',
    transportNotes: '',
    nearbyPlaces: [],
    stayNotes: '',
    costs: '',
    tips: [],
    faqs: [],
    source: '',
    reviewDate: '',
    status: 'approved',
    featured: false,
    editorsPick: false,
    published: true,
    ...overrides,
  };
}

// ---- Stage E: Activity history helpers ----
assert('addViewedSlugToList prepends and deduplicates', addViewedSlugToList(['hampi', 'coorg'], 'coorg'), ['coorg', 'hampi']);
assert('addViewedSlugToList ignores invalid slugs', addViewedSlugToList(['hampi'], 'bad slug!'), ['hampi']);
assert('toggleSlugInList adds missing slug', toggleSlugInList(['hampi'], 'mysuru'), ['mysuru', 'hampi']);
assert('toggleSlugInList removes existing slug', toggleSlugInList(['mysuru', 'hampi'], 'hampi'), ['mysuru']);

// ---- Stage F: Recommendations ----
const sampleDests: Destination[] = [
  makeDest({
    slug: 'hampi',
    name: 'Hampi',
    district: 'Vijayanagara',
    category: 'Heritage',
    categories: ['heritage', 'spiritual'],
    interestTags: ['history', 'ruins', 'temples'],
    nearbyPlaces: ['Badami', 'Aihole'],
  }),
  makeDest({
    slug: 'badami',
    name: 'Badami',
    district: 'Bagalkot',
    category: 'Heritage',
    categories: ['heritage'],
    interestTags: ['history', 'caves', 'temples'],
    nearbyPlaces: ['Pattadakal', 'Hampi'],
  }),
  makeDest({
    slug: 'coorg',
    name: 'Coorg',
    district: 'Kodagu',
    category: 'Hills',
    categories: ['nature', 'mountains'],
    interestTags: ['coffee', 'nature', 'hills'],
  }),
  makeDest({
    slug: 'gokarna',
    name: 'Gokarna',
    district: 'Uttara Kannada',
    category: 'Beach',
    categories: ['beaches', 'spiritual'],
    interestTags: ['beach', 'sunset'],
  }),
];

const recInterests = computeRecommendations(sampleDests, [], [], false, {
  interests: ['coffee'],
  visitedSlugs: [],
  historyEnabled: true,
});
assert('Stage F ranks interest match first', recInterests[0]?.destination.slug, 'coorg');
assert('Stage F includes short why-this reason', recInterests[0]?.reason.includes('interest'), true);

const recExcluded = computeRecommendations(sampleDests, [], [], false, {
  interests: ['heritage'],
  visitedSlugs: ['hampi'],
  historyEnabled: true,
});
assert('Stage F excludes visited place hampi', recExcluded.some((r) => r.destination.slug === 'hampi'), false);
assert('Stage F promotes next heritage match badami', recExcluded[0]?.destination.slug, 'badami');

const recHistoryOn = computeRecommendations(sampleDests, [], [], false, {
  interests: [],
  viewedSlugs: ['hampi'],
  visitedSlugs: ['hampi'],
  historyEnabled: true,
});
assert('Stage F boosts nearby/similar viewed place when historyEnabled=true', recHistoryOn[0]?.destination.slug, 'badami');

const recHistoryOff = computeRecommendations(sampleDests, [], [], false, {
  interests: [],
  viewedSlugs: ['hampi'],
  visitedSlugs: [],
  historyEnabled: false,
});
assert('Stage F ignores viewed history when historyEnabled=false', recHistoryOff.some((r) => r.reason.includes('viewed')), false);

// ---- Stage G: Token usage extraction & tracking ----
assert(
  'extractTokenUsage reads Interactions API usage shape',
  extractTokenUsage({ usage: { total_input_tokens: 120, total_output_tokens: 80, total_tokens: 200 } }),
  { inputTokens: 120, outputTokens: 80, totalTokens: 200 },
);
assert(
  'extractTokenUsage sums input+output when total missing',
  extractTokenUsage({ usage: { total_input_tokens: 50, total_output_tokens: 30 } }),
  { inputTokens: 50, outputTokens: 30, totalTokens: 80 },
);
assert('extractTokenUsage returns null on empty object', extractTokenUsage({}), null);

recordTokenUsage({
  key: 'user:test-alice',
  tier: 'registered',
  uid: 'test-alice',
  email: 'alice@example.com',
  model: 'gemini-helium',
  route: 'chat',
  inputTokens: 100,
  outputTokens: 50,
  totalTokens: 150,
});
recordTokenUsage({
  key: 'user:test-alice',
  tier: 'registered',
  uid: 'test-alice',
  email: 'alice@example.com',
  model: 'gemini-helium',
  route: 'itinerary_generate',
  inputTokens: 300,
  outputTokens: 250,
  totalTokens: 550,
});
recordTokenUsage({
  key: 'user:test-bob',
  tier: 'registered',
  uid: 'test-bob',
  email: 'bob@example.com',
  model: 'gemini-helium',
  route: 'chat',
  inputTokens: 200,
  outputTokens: 100,
  totalTokens: 300,
});

const summary = getTokenUsageSummary('user:test-alice');
assert('Stage G total tokens sums all users', summary.totals.totalTokens, 1000);
assert('Stage G activeUsers counts distinct users', summary.totals.activeUsers, 2);
assert('Stage G avgTokensPerUser accurate', summary.totals.avgTokensPerUser, 500);
assert('Stage G avgTokensPerRequest accurate', summary.totals.avgTokensPerRequest, 333);
assert('Stage G selectedUser returns Alice with route breakdown', summary.selectedUser?.totalTokens, 700);
assert('Stage G Alice chat route breakdown accurate', summary.selectedUser?.byRoute.chat?.totalTokens, 150);
assert('Stage G Alice itinerary_generate breakdown accurate', summary.selectedUser?.byRoute.itinerary_generate?.totalTokens, 550);

console.log('\nAll Stage E, F, and G unit tests passed.');
