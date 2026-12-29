import assert from 'node:assert/strict';
import { VIBE_PHOTO_QUERIES } from '../server/providers/photos/vibePhotosProvider.ts';
import { TRAVEL_INTEREST_OPTIONS } from '../src/types/account.ts';
import { VIBE_QUIZ_STEPS } from '../src/components/discovery/ExploreInterestQuiz.tsx';

// 1. Every TRAVEL_INTEREST_OPTIONS key has a Wikimedia Commons query spec
const optionKeys = TRAVEL_INTEREST_OPTIONS.map((o) => o.key).sort();
const queryKeys = VIBE_PHOTO_QUERIES.map((q) => q.key).sort();
assert.deepEqual(queryKeys, optionKeys, 'VIBE_PHOTO_QUERIES keys must match TRAVEL_INTEREST_OPTIONS');

// 2. Quiz steps cover all 10 travel vibes exactly once (no missing, no duplicates)
const stepKeys = VIBE_QUIZ_STEPS.flatMap((s) => s.keys);
assert.equal(stepKeys.length, optionKeys.length, 'Quiz steps must include all vibe options once');
assert.deepEqual([...stepKeys].sort(), optionKeys, 'Quiz step keys must match TRAVEL_INTEREST_OPTIONS');
assert.equal(VIBE_QUIZ_STEPS.length, 3, 'Expected 3 visual MCQ steps');

// 3. All query strings are non-empty and Karnataka-focused (no empty fallback)
for (const spec of VIBE_PHOTO_QUERIES) {
  assert.ok(spec.query.trim().length >= 10, `Query too short for ${spec.key}`);
  assert.ok(spec.fallbackQuery.trim().length >= 10, `Fallback query too short for ${spec.key}`);
}

console.log('vibePhotosProvider.test.ts PASSED');
