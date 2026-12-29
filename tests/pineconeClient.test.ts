/**
 * Unit tests for Stage B Pinecone client helpers (no network or secrets required).
 * Run with: npx tsx tests/pineconeClient.test.ts
 */

import {
  buildRecordFromFirestoreFields,
  getDocumentNamespace,
  getPineconeConfigState,
  isValidPineconeDocId,
  isValidPineconeDocType,
  makeVectorId,
  normalizePineconeHost,
} from '../server/providers/pinecone/pineconeClient.ts';

function assert(name: string, cond: boolean, detail?: string) {
  if (!cond) {
    throw new Error(`FAIL: ${name}${detail ? ` (${detail})` : ''}`);
  }
  console.log(`PASS: ${name}`);
}

// Host validation (SSRF hardening)
assert('Valid pinecone.io host accepted', normalizePineconeHost('taverse-abc123.svc.aped-1234.pinecone.io').valid === true);
assert('Valid https pinecone.io host normalized', normalizePineconeHost('https://taverse-abc123.svc.aped-1234.pinecone.io/').origin === 'https://taverse-abc123.svc.aped-1234.pinecone.io');
assert('HTTP non-TLS host rejected', normalizePineconeHost('http://taverse.svc.pinecone.io').valid === false);
assert('Localhost rejected', normalizePineconeHost('https://localhost:3000').valid === false);
assert('Metadata IP rejected', normalizePineconeHost('https://169.254.169.254').valid === false);
assert('Non-pinecone domain rejected', normalizePineconeHost('https://evil.example.com').valid === false);
assert('Host with credentials rejected', normalizePineconeHost('https://user:pass@taverse.svc.pinecone.io').valid === false);
assert('Placeholder host rejected', normalizePineconeHost('MY_PINECONE_INDEX_HOST').valid === false);

// Doc ID & type validation
assert('Valid destination docType', isValidPineconeDocType('destination') === true);
assert('Valid faq docType', isValidPineconeDocType('faq') === true);
assert('Invalid docType rejected', isValidPineconeDocType('users') === false);
assert('Valid docId accepted', isValidPineconeDocId('hampi-karnataka') === true);
assert('Traversal docId rejected', isValidPineconeDocId('../secret') === false);
assert('Vector ID format deterministic', makeVectorId('destination', 'hampi') === 'destination:hampi');

// Blank-preserving, approved-only record builder
const draftDest = buildRecordFromFirestoreFields('destination', 'hampi', {
  slug: { stringValue: 'hampi' },
  name: { stringValue: 'Hampi' },
  published: { booleanValue: false },
  status: { stringValue: 'draft' },
});
assert('Draft destination excluded from Pinecone record builder', draftDest === null);

const approvedDest = buildRecordFromFirestoreFields('destination', 'hampi', {
  slug: { stringValue: 'hampi' },
  name: { stringValue: 'Hampi' },
  district: { stringValue: 'Vijayanagara' },
  category: { stringValue: 'Heritage' },
  interestTags: { arrayValue: { values: [{ stringValue: 'history' }, { stringValue: 'temples' }] } },
  overview: { stringValue: '' },
  costs: { stringValue: '' },
  published: { booleanValue: true },
  status: { stringValue: 'approved' },
});
assert('Approved destination built cleanly', approvedDest !== null);
assert('Approved destination uses deterministic id', approvedDest?.id === 'destination:hampi');
assert('Approved destination omits blank fields', !approvedDest?.text.includes('Overview:') && !approvedDest?.text.includes('Costs:'));
assert('Approved destination preserves non-blank metadata', approvedDest?.metadata.district === 'Vijayanagara' && Array.isArray(approvedDest?.metadata.interestTags));

const draftFaq = buildRecordFromFirestoreFields('faq', 'faq-01', {
  id: { stringValue: 'faq-01' },
  category: { stringValue: 'Website' },
  question: { stringValue: 'Is it free?' },
  answer: { stringValue: 'Yes.' },
  status: { stringValue: 'draft' },
});
assert('Draft FAQ excluded from Pinecone record builder', draftFaq === null);

const approvedFaq = buildRecordFromFirestoreFields('faq', 'faq-22', {
  id: { stringValue: 'faq-22' },
  category: { stringValue: 'Travel' },
  question: { stringValue: 'Emergency number in India?' },
  answer: { stringValue: 'Call 112.' },
  status: { stringValue: 'approved' },
});
assert('Approved FAQ built cleanly', approvedFaq?.id === 'faq:faq-22' && approvedFaq.text.includes('112'));

// Unconfigured check when env vars aren't set
const origKey = process.env.PINECONE_API_KEY;
const origHost = process.env.PINECONE_INDEX_HOST;
delete process.env.PINECONE_API_KEY;
delete process.env.PINECONE_INDEX_HOST;
const state = getPineconeConfigState();
assert('Reports unconfigured when env vars missing', state.configured === false && state.dimensions === 768 && state.embeddingModel === 'gemini-embedding-2');
if (origKey !== undefined) process.env.PINECONE_API_KEY = origKey;
if (origHost !== undefined) process.env.PINECONE_INDEX_HOST = origHost;
assert('Documents API maps empty namespace to __default__', getDocumentNamespace('') === '__default__');
assert('Documents API preserves non-empty namespace', getDocumentNamespace('karnataka-travel') === 'karnataka-travel');

console.log('\nAll Stage B Pinecone client assertions passed.');
