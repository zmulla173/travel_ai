/**
 * Unit tests for Stage C grounded retrieval helpers.
 * Run with: npx tsx tests/groundedRetriever.test.ts
 */

import {
  getMinPineconeScore,
  isEmergencyQuery,
} from '../server/providers/rag/groundedRetriever.ts';

function assert(name: string, cond: boolean) {
  if (!cond) throw new Error(`FAIL: ${name}`);
  console.log(`PASS: ${name}`);
}

assert('Emergency query detects danger', isEmergencyQuery('I am in danger right now'));
assert('Emergency query detects urgent help', isEmergencyQuery('I need urgent help in Mysore'));
assert('Emergency query detects police', isEmergencyQuery('Call the police please'));
assert('Emergency query detects 112', isEmergencyQuery('What is 112?'));
assert('Emergency query ignores normal travel query', !isEmergencyQuery('Best time to visit Hampi?'));
assert('Emergency query ignores coffee query', !isEmergencyQuery('Where to try coffee in Chikmagalur?'));

const origScore = process.env.PINECONE_MIN_SCORE;
delete process.env.PINECONE_MIN_SCORE;
assert('Default min Pinecone score is 0.45', getMinPineconeScore() === 0.45);
process.env.PINECONE_MIN_SCORE = '0.6';
assert('Custom valid min Pinecone score accepted', getMinPineconeScore() === 0.6);
process.env.PINECONE_MIN_SCORE = '9.9';
assert('Out-of-range min Pinecone score falls back to default', getMinPineconeScore() === 0.45);
if (origScore !== undefined) process.env.PINECONE_MIN_SCORE = origScore;
else delete process.env.PINECONE_MIN_SCORE;

console.log('\nAll Stage C grounded retrieval assertions passed.');
