/**
 * Phase 2 Firestore Security Rules & Payload Contract Test Runner
 *
 * Tests all "Dirty Dozen" attack payloads against the same validation and
 * authorization invariants enforced in firestore.rules and src/lib/validation.ts.
 *
 * Run locally with: npx tsx tests/firestore.rules.test.ts
 *
 * Note: For full Firebase Rules Emulator testing, install
 * @firebase/rules-unit-testing and run against the local Firestore emulator
 * with firestore.rules loaded.
 */

interface MockAuth {
  uid: string;
  email: string;
  email_verified: boolean;
  sign_in_provider: 'google.com' | 'password' | 'anonymous';
}

const VALID_ID = /^[a-zA-Z0-9_\-]+$/;
const VALID_SLUG = /^[a-z0-9\-]+$/;
const VALID_LANGUAGES = ['en', 'hi', 'ta', 'kn', 'te', 'bn', 'mr'];
const VALID_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'JPY'];
const ADMIN_EMAIL = 'zm301556@gmail.com';
const NOW = 1798469000000;

function isAdmin(auth: MockAuth | null): boolean {
  return Boolean(auth && auth.email === ADMIN_EMAIL && auth.email_verified === true);
}

function isVerifiedUser(auth: MockAuth | null): boolean {
  return Boolean(auth && auth.sign_in_provider !== 'anonymous' && auth.email_verified === true);
}

function isGuestUser(auth: MockAuth | null): boolean {
  return Boolean(auth && auth.sign_in_provider === 'anonymous');
}

function canCreateUser(auth: MockAuth | null, userId: string, data: Record<string, unknown>): boolean {
  if (!auth || !VALID_ID.test(userId) || userId.length > 128 || auth.uid !== userId) return false;
  const required = [
    'uid', 'displayName', 'email', 'role', 'accountType',
    'language', 'currency', 'memoryEnabled', 'emailVerified', 'createdAt', 'updatedAt',
  ];
  const allowed = [...required, 'photoURL'];
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.includes(k))) return false;
  if (data.uid !== auth.uid) return false;
  if (typeof data.displayName !== 'string' || data.displayName.length < 1 || data.displayName.length > 80) return false;
  if (typeof data.email !== 'string' || data.email.length > 254) return false;
  if (!VALID_LANGUAGES.includes(String(data.language))) return false;
  if (!VALID_CURRENCIES.includes(String(data.currency))) return false;
  if (typeof data.memoryEnabled !== 'boolean' || typeof data.emailVerified !== 'boolean') return false;
  if (data.createdAt !== NOW || data.updatedAt !== NOW) return false;

  if (isGuestUser(auth)) {
    return data.role === 'guest' && data.accountType === 'guest' && data.email === '' && data.emailVerified === false;
  }
  if (isVerifiedUser(auth)) {
    return data.role === 'registered' && data.accountType === 'registered' && data.emailVerified === true && data.email === auth.email;
  }
  return false;
}

function canUpdateUser(
  auth: MockAuth | null,
  userId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): boolean {
  if (!auth || !VALID_ID.test(userId)) return false;
  if (incoming.uid !== existing.uid || incoming.createdAt !== existing.createdAt || incoming.updatedAt !== NOW) return false;
  if (typeof incoming.displayName !== 'string' || incoming.displayName.length < 1 || incoming.displayName.length > 80) return false;
  if (!VALID_CURRENCIES.includes(String(incoming.currency))) return false;
  if (!VALID_LANGUAGES.includes(String(incoming.language))) return false;
  const changedKeys = Object.keys(incoming).filter((k) => incoming[k] !== existing[k]);
  if (auth.uid === userId && (isGuestUser(auth) || isVerifiedUser(auth))) {
    const allowedChanges = ['displayName', 'photoURL', 'language', 'currency', 'memoryEnabled', 'updatedAt'];
    if (incoming.role !== existing.role || incoming.accountType !== existing.accountType) return false;
    return changedKeys.every((k) => allowedChanges.includes(k));
  }
  if (isAdmin(auth)) {
    const allowedChanges = ['displayName', 'photoURL', 'language', 'currency', 'memoryEnabled', 'role', 'updatedAt'];
    return changedKeys.every((k) => allowedChanges.includes(k));
  }
  return false;
}

function canGetUser(auth: MockAuth | null, userId: string): boolean {
  return Boolean(auth && VALID_ID.test(userId) && (auth.uid === userId || isAdmin(auth)));
}

function canListUsers(auth: MockAuth | null): boolean {
  return isAdmin(auth);
}

function canCreateMemory(
  auth: MockAuth | null,
  userId: string,
  memoryId: string,
  data: Record<string, unknown>,
  parentRole: string | null,
): boolean {
  if (!isVerifiedUser(auth) || !VALID_ID.test(userId) || !VALID_ID.test(memoryId)) return false;
  if (auth?.uid !== userId || parentRole === null || parentRole === 'guest') return false;
  if (data.ownerId !== userId || data.id !== memoryId) return false;
  if (typeof data.value !== 'string' || data.value.length < 1 || data.value.length > 300) return false;
  return true;
}

function canReadAuditLogs(auth: MockAuth | null): boolean {
  return isAdmin(auth);
}

function assert(name: string, actual: boolean, expected: boolean) {
  if (actual !== expected) {
    throw new Error(`FAIL: ${name} (expected ${expected}, got ${actual})`);
  }
  console.log(`PASS: ${name}`);
}

const userA: MockAuth = { uid: 'userA', email: 'a@example.com', email_verified: true, sign_in_provider: 'google.com' };
const userB: MockAuth = { uid: 'userB', email: 'b@example.com', email_verified: true, sign_in_provider: 'google.com' };
const guest1: MockAuth = { uid: 'guest1', email: '', email_verified: false, sign_in_provider: 'anonymous' };
const spoofedAdmin: MockAuth = { uid: 'spoof', email: ADMIN_EMAIL, email_verified: false, sign_in_provider: 'password' };
const realAdmin: MockAuth = { uid: 'admin1', email: ADMIN_EMAIL, email_verified: true, sign_in_provider: 'google.com' };

const baseUserA = {
  uid: 'userA',
  displayName: 'Ananya',
  email: 'a@example.com',
  role: 'registered',
  accountType: 'registered',
  language: 'en',
  currency: 'INR',
  memoryEnabled: true,
  emailVerified: true,
  createdAt: NOW,
  updatedAt: NOW,
};

// Sanity allow tests
assert('Valid registered user signup allowed', canCreateUser(userA, 'userA', baseUserA), true);
assert('Owner can read own profile', canGetUser(userA, 'userA'), true);
assert('Admin can read audit logs', canReadAuditLogs(realAdmin), true);
assert('Guest can create guest profile', canCreateUser(guest1, 'guest1', {
  ...baseUserA, uid: 'guest1', email: '', role: 'guest', accountType: 'guest', emailVerified: false,
}), true);

// Dirty Dozen (all must deny -> false)
assert('1. Privilege escalation on signup denied', canCreateUser(userA, 'userA', { ...baseUserA, role: 'admin' }), false);
assert('2. Role mutation on update denied', canUpdateUser(userA, 'userA', baseUserA, { ...baseUserA, role: 'admin' }), false);
assert('3. Shadow field injection on create denied', canCreateUser(userA, 'userA', { ...baseUserA, isVerified: true }), false);
assert('4. Shadow field injection on update denied', canUpdateUser(userA, 'userA', baseUserA, { ...baseUserA, displayName: 'New', plan: 'enterprise' }), false);
assert('5. Cross-user read (PII leak) denied', canGetUser(userB, 'userA'), false);
assert('6. Cross-user memory write denied', canCreateMemory(userB, 'userA', 'm1', { id: 'm1', ownerId: 'userA', value: 'beaches' }, 'registered'), false);
assert('7. Blanket user list scraping denied', canListUsers(userA), false);
assert('8. Guest accessing memory subcollection denied', canCreateMemory(guest1, 'guest1', 'm1', { id: 'm1', ownerId: 'guest1', value: 'hills' }, 'guest'), false);
assert('9. Email spoofing admin bypass denied', canReadAuditLogs(spoofedAdmin), false);
assert('10a. ID poisoning denied', canCreateMemory(userA, 'userA', 'bad/id$'.repeat(30), { id: 'bad', ownerId: 'userA', value: 'hills' }, 'registered'), false);
assert('10b. Value length exhaustion denied', canCreateMemory(userA, 'userA', 'm1', { id: 'm1', ownerId: 'userA', value: 'x'.repeat(2000) }, 'registered'), false);
assert('11. Temporal forgery denied', canCreateUser(userA, 'userA', { ...baseUserA, createdAt: NOW - 5000 }), false);
assert('12a. Type poisoning displayName denied', canUpdateUser(userA, 'userA', baseUserA, { ...baseUserA, displayName: 12345 }), false);
assert('12b. Invalid currency enum denied', canUpdateUser(userA, 'userA', baseUserA, { ...baseUserA, currency: 'BTC' }), false);

// Extra slug check used in favorites
assert('Favorite slug rejects uppercase/spaces', VALID_SLUG.test('Udaipur Lake'), false);
assert('Favorite slug accepts kebab-case', VALID_SLUG.test('udaipur-rajasthan'), true);

// Phase 3 chat & message isolation checks
function canAccessChat(auth: MockAuth | null, chatOwnerId: string): boolean {
  return Boolean(isVerifiedUser(auth) && auth?.uid === chatOwnerId);
}

function canUpdateMessageFields(changedKeys: string[]): boolean {
  return changedKeys.every((k) => k === 'feedback' || k === 'updatedAt');
}

assert('Verified owner can read own chat', canAccessChat(userA, 'userA'), true);
assert('Other verified user cannot read foreign chat', canAccessChat(userB, 'userA'), false);
assert('Guest cannot persist or read saved chat', canAccessChat(guest1, 'guest1'), false);
assert('Message update allows feedback + updatedAt', canUpdateMessageFields(['feedback', 'updatedAt']), true);
assert('Message update blocks content mutation', canUpdateMessageFields(['content', 'updatedAt']), false);

// Phase 4 trip, version & share link security checks
function isValidShareToken(token: string): boolean {
  return token.length >= 24 && token.length <= 128 && VALID_ID.test(token);
}

function canReadShare(
  auth: MockAuth | null,
  token: string,
  share: { ownerId: string; revoked: boolean; expiresAt: number },
  now: number,
): boolean {
  if (!isValidShareToken(token)) return false;
  if (!share.revoked && share.expiresAt > now) return true;
  if (isVerifiedUser(auth) && auth?.uid === share.ownerId) return true;
  return isAdmin(auth);
}

function canUpdateShareFields(changedKeys: string[]): boolean {
  return changedKeys.every((k) => k === 'revoked' || k === 'updatedAt');
}

const VALID_TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';
assert('Verified owner can read own trip', canAccessChat(userA, 'userA'), true);
assert('Other verified user cannot read foreign trip', canAccessChat(userB, 'userA'), false);
assert('Guest cannot persist trip', canAccessChat(guest1, 'guest1'), false);
assert('Short predictable share token rejected', canReadShare(null, 'short-token', { ownerId: 'userA', revoked: false, expiresAt: NOW + 10000 }, NOW), false);
assert('Valid active unrevoked share link readable anonymously', canReadShare(null, VALID_TOKEN, { ownerId: 'userA', revoked: false, expiresAt: NOW + 10000 }, NOW), true);
assert('Expired share link denied anonymously', canReadShare(null, VALID_TOKEN, { ownerId: 'userA', revoked: false, expiresAt: NOW - 1000 }, NOW), false);
assert('Revoked share link denied anonymously', canReadShare(null, VALID_TOKEN, { ownerId: 'userA', revoked: true, expiresAt: NOW + 10000 }, NOW), false);
assert('Owner can still read own revoked share link', canReadShare(userA, VALID_TOKEN, { ownerId: 'userA', revoked: true, expiresAt: NOW + 10000 }, NOW), true);
assert('Foreign user cannot read revoked share link', canReadShare(userB, VALID_TOKEN, { ownerId: 'userA', revoked: true, expiresAt: NOW + 10000 }, NOW), false);
assert('Share update allows revoked + updatedAt only', canUpdateShareFields(['revoked', 'updatedAt']), true);
assert('Share update blocks mutating days/snapshot', canUpdateShareFields(['revoked', 'days', 'updatedAt']), false);

// Phase 5 destination access control checks
function canReadDestination(auth: MockAuth | null, published: boolean): boolean {
  return published === true || isAdmin(auth);
}

function canWriteDestination(auth: MockAuth | null, slug: string): boolean {
  return isAdmin(auth) && VALID_SLUG.test(slug);
}

assert('Guest can read published destination', canReadDestination(null, true), true);
assert('Guest cannot read unpublished draft destination', canReadDestination(null, false), false);
assert('Normal verified user cannot read unpublished draft destination', canReadDestination(userA, false), false);
assert('Verified admin can read unpublished draft destination', canReadDestination(realAdmin, false), true);
assert('Normal verified user cannot write destination', canWriteDestination(userA, 'udaipur-rajasthan'), false);
assert('Spoofed unverified admin cannot write destination', canWriteDestination(spoofedAdmin, 'udaipur-rajasthan'), false);
assert('Guest cannot write destination', canWriteDestination(guest1, 'udaipur-rajasthan'), false);
assert('Verified admin can write valid destination slug', canWriteDestination(realAdmin, 'udaipur-rajasthan'), true);
assert('Admin rejected for invalid uppercase destination slug', canWriteDestination(realAdmin, 'Udaipur Bad'), false);

// Phase 7 knowledge base access control checks
function canReadKnowledgeDoc(auth: MockAuth | null, status: string): boolean {
  return status === 'approved' || isAdmin(auth);
}

function canWriteKnowledgeDoc(
  auth: MockAuth | null,
  docId: string,
  status: string,
  sourceUrl: string,
  contentLength: number,
): boolean {
  if (!isAdmin(auth) || !VALID_SLUG.test(docId)) return false;
  if (!['draft', 'approved', 'archived'].includes(status)) return false;
  if (sourceUrl !== '' && !sourceUrl.startsWith('https://')) return false;
  if (contentLength < 1 || contentLength > 15000) return false;
  return true;
}

assert('Public/RAG can read approved knowledge doc', canReadKnowledgeDoc(null, 'approved'), true);
assert('Public/RAG cannot read draft knowledge doc', canReadKnowledgeDoc(null, 'draft'), false);
assert('Public/RAG cannot read archived knowledge doc', canReadKnowledgeDoc(null, 'archived'), false);
assert('Normal verified user cannot read draft knowledge doc', canReadKnowledgeDoc(userA, 'draft'), false);
assert('Verified admin can read draft knowledge doc', canReadKnowledgeDoc(realAdmin, 'draft'), true);
assert('Normal verified user cannot write knowledge doc', canWriteKnowledgeDoc(userA, 'india-seasons', 'approved', 'https://example.com', 200), false);
assert('Spoofed admin cannot write knowledge doc', canWriteKnowledgeDoc(spoofedAdmin, 'india-seasons', 'approved', '', 200), false);
assert('Verified admin can save valid approved knowledge doc', canWriteKnowledgeDoc(realAdmin, 'india-seasons', 'approved', 'https://example.com/guide', 500), true);
assert('Knowledge doc rejects javascript: sourceUrl', canWriteKnowledgeDoc(realAdmin, 'india-seasons', 'approved', 'javascript:alert(1)', 200), false);
assert('Knowledge doc rejects oversized content', canWriteKnowledgeDoc(realAdmin, 'india-seasons', 'approved', '', 20000), false);

// Phase 8 personal travel notes access control checks (strictly owner-only)
function canAccessTravelNote(auth: MockAuth | null, ownerId: string, docId: string): boolean {
  return Boolean(isVerifiedUser(auth) && VALID_ID.test(ownerId) && VALID_ID.test(docId) && auth?.uid === ownerId);
}

function isValidTravelNotePayload(category: string, notesLength: number, checklistLength: number): boolean {
  if (!['packing', 'booking', 'contacts', 'checklist', 'other'].includes(category)) return false;
  if (notesLength > 4000) return false;
  if (checklistLength > 30) return false;
  return true;
}

assert('Verified owner can read/write own travel note', canAccessTravelNote(userA, 'userA', 'note-1'), true);
assert('Other verified user cannot read foreign travel note', canAccessTravelNote(userB, 'userA', 'note-1'), false);
assert('Admin cannot read another user private travel note', canAccessTravelNote(realAdmin, 'userA', 'note-1'), false);
assert('Guest cannot persist private travel note', canAccessTravelNote(guest1, 'guest1', 'note-1'), false);
assert('Valid packing checklist note accepted', isValidTravelNotePayload('packing', 200, 10), true);
assert('Oversized travel notes (>4000 chars) rejected', isValidTravelNotePayload('packing', 4500, 2), false);
assert('Oversized checklist (>30 items) rejected', isValidTravelNotePayload('checklist', 50, 35), false);

// Phase 8 groups & expense splitting security checks
function canAccessGroup(auth: MockAuth | null, memberUids: string[]): boolean {
  return Boolean(isVerifiedUser(auth) && auth?.uid && memberUids.includes(auth.uid));
}

function isValidExpenseAmount(amount: number, splitsCount: number): boolean {
  return Number.isFinite(amount) && amount > 0 && amount <= 100000000 && splitsCount >= 1 && splitsCount <= 15;
}

assert('Verified member can access group and expenses', canAccessGroup(userA, ['userA']), true);
assert('Non-member verified user cannot access foreign group', canAccessGroup(userB, ['userA']), false);
assert('Guest cannot create or access saved group', canAccessGroup(guest1, ['guest1']), false);
assert('Admin not in memberUids cannot read private group', canAccessGroup(realAdmin, ['userA']), false);
assert('Valid positive expense accepted', isValidExpenseAmount(2450.5, 3), true);
assert('Zero or negative expense rejected', isValidExpenseAmount(0, 2), false);
assert('Expense with >15 splits rejected', isValidExpenseAmount(1000, 16), false);

// Phase 9 safe image URL & destination enum checks
function isSafeImageUrl(url: string): boolean {
  if (typeof url !== 'string' || url.length === 0 || url.length > 500) return false;
  return (
    /^https:\/\/[a-zA-Z0-9\-._~:/?#@!$&()*+,;=%]+$/.test(url) ||
    /^\/src\/assets\/images\/[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp|avif)$/.test(url)
  );
}

assert('Safe https image URL accepted', isSafeImageUrl('https://images.unsplash.com/photo-1.jpg'), true);
assert('Safe bundled asset image path accepted', isSafeImageUrl('/src/assets/images/destination_rajasthan_1798469170279.jpg'), true);
assert('javascript: URI imageUrl rejected', isSafeImageUrl('javascript:alert(1)'), false);
assert('http:// non-TLS imageUrl rejected', isSafeImageUrl('http://example.com/pic.jpg'), false);
// Phase 10 FAQs collection security checks
function canReadFaq(auth: MockAuth | null, status: 'draft' | 'approved' | 'archived'): boolean {
  return status === 'approved' || isAdmin(auth);
}

function canWriteFaq(auth: MockAuth | null, faqId: string, data: { id: string; category: string; question: string; answer: string; status: string }): boolean {
  if (!isAdmin(auth)) return false;
  if (!VALID_ID.test(faqId) || faqId.length > 128 || data.id !== faqId) return false;
  if (data.category.length < 1 || data.category.length > 60) return false;
  if (data.question.length < 1 || data.question.length > 300) return false;
  if (data.answer.length < 1 || data.answer.length > 1500) return false;
  if (!['draft', 'approved', 'archived'].includes(data.status)) return false;
  return true;
}

assert('Public/RAG can read approved FAQ', canReadFaq(null, 'approved'), true);
assert('Public/RAG cannot read draft FAQ', canReadFaq(null, 'draft'), false);
assert('Public/RAG cannot read archived FAQ', canReadFaq(null, 'archived'), false);
assert('Normal user cannot read draft FAQ', canReadFaq(userA, 'draft'), false);
assert('Verified admin can read draft FAQ', canReadFaq(realAdmin, 'draft'), true);
assert('Normal user cannot write FAQ', canWriteFaq(userA, 'faq-01', { id: 'faq-01', category: 'Website', question: 'Q', answer: 'A', status: 'draft' }), false);
assert('Spoofed admin cannot write FAQ', canWriteFaq(spoofedAdmin, 'faq-01', { id: 'faq-01', category: 'Website', question: 'Q', answer: 'A', status: 'draft' }), false);
assert('Verified admin can save valid FAQ', canWriteFaq(realAdmin, 'faq-01', { id: 'faq-01', category: 'Website', question: 'Is Taverse AI free?', answer: 'Yes, it is free.', status: 'approved' }), true);
assert('Invalid FAQ ID with spaces rejected', canWriteFaq(realAdmin, 'faq 01', { id: 'faq 01', category: 'Website', question: 'Q', answer: 'A', status: 'draft' }), false);
assert('Oversized FAQ question (>300 chars) rejected', canWriteFaq(realAdmin, 'faq-01', { id: 'faq-01', category: 'Website', question: 'a'.repeat(301), answer: 'A', status: 'draft' }), false);
assert('Oversized FAQ answer (>1500 chars) rejected', canWriteFaq(realAdmin, 'faq-01', { id: 'faq-01', category: 'Website', question: 'Q', answer: 'a'.repeat(1501), status: 'draft' }), false);

// Stage A blank-safe Destination schema & owner/admin chat delete checks
function isValidStageADestination(data: {
  imageUrl: string;
  budgetLevel: string;
  idealDays: number;
  estimatedDailyCostInr: number;
  status?: string;
}): boolean {
  if (data.imageUrl !== '' && !isSafeImageUrl(data.imageUrl)) return false;
  if (!['', 'budget', 'midrange', 'luxury'].includes(data.budgetLevel)) return false;
  if (!Number.isInteger(data.idealDays) || data.idealDays < 0 || data.idealDays > 30) return false;
  if (!Number.isInteger(data.estimatedDailyCostInr) || data.estimatedDailyCostInr < 0) return false;
  if (data.status !== undefined && !['draft', 'approved', 'archived'].includes(data.status)) return false;
  return true;
}

function canDeleteChat(auth: MockAuth | null, chatOwnerId: string): boolean {
  return Boolean((isVerifiedUser(auth) && auth?.uid === chatOwnerId) || isAdmin(auth));
}

assert('Stage A blank-field draft destination accepted', isValidStageADestination({ imageUrl: '', budgetLevel: '', idealDays: 0, estimatedDailyCostInr: 0, status: 'draft' }), true);
assert('Stage A approved destination with safe image accepted', isValidStageADestination({ imageUrl: 'https://upload.wikimedia.org/example.jpg', budgetLevel: 'midrange', idealDays: 3, estimatedDailyCostInr: 2500, status: 'approved' }), true);
assert('Stage A invalid destination status rejected', isValidStageADestination({ imageUrl: '', budgetLevel: '', idealDays: 0, estimatedDailyCostInr: 0, status: 'published' }), false);
assert('Stage A invalid destination budgetLevel rejected', isValidStageADestination({ imageUrl: '', budgetLevel: 'ultra', idealDays: 0, estimatedDailyCostInr: 0, status: 'draft' }), false);
assert('Stage A negative idealDays rejected', isValidStageADestination({ imageUrl: '', budgetLevel: '', idealDays: -1, estimatedDailyCostInr: 0, status: 'draft' }), false);
assert('Owner can delete own chat', canDeleteChat(userA, 'userA'), true);
assert('Admin can delete user chat', canDeleteChat(realAdmin, 'userA'), true);
assert('Foreign user cannot delete another user chat', canDeleteChat(userB, 'userA'), false);
assert('Guest cannot delete saved chat', canDeleteChat(guest1, 'guest1'), false);

// Stage D structured photo attribution checks
function isValidStageDPhotoAttribution(data: {
  imageAuthor?: string;
  imageLicense?: string;
  imageLicenseUrl?: string;
  imageSourcePage?: string;
  imageProvider?: string;
}): boolean {
  const httpsRe = /^https:\/\/[a-zA-Z0-9\-._~:/?#@!$&()*+,;=%]+$/;
  if (data.imageAuthor !== undefined && (typeof data.imageAuthor !== 'string' || data.imageAuthor.length > 160)) return false;
  if (data.imageLicense !== undefined && (typeof data.imageLicense !== 'string' || data.imageLicense.length > 120)) return false;
  if (data.imageLicenseUrl !== undefined && data.imageLicenseUrl !== '' && (data.imageLicenseUrl.length > 500 || !httpsRe.test(data.imageLicenseUrl))) return false;
  if (data.imageSourcePage !== undefined && data.imageSourcePage !== '' && (data.imageSourcePage.length > 500 || !httpsRe.test(data.imageSourcePage))) return false;
  if (data.imageProvider !== undefined && !['', 'wikimedia', 'pixabay', 'unsplash', 'manual'].includes(data.imageProvider)) return false;
  return true;
}

assert('Stage D empty photo attribution accepted', isValidStageDPhotoAttribution({ imageAuthor: '', imageLicense: '', imageLicenseUrl: '', imageSourcePage: '', imageProvider: '' }), true);
assert('Stage D Wikimedia attribution accepted', isValidStageDPhotoAttribution({ imageAuthor: 'Ravi Kumar', imageLicense: 'CC BY-SA 4.0', imageLicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', imageSourcePage: 'https://commons.wikimedia.org/wiki/File:Hampi.jpg', imageProvider: 'wikimedia' }), true);
assert('Stage D Pixabay attribution accepted', isValidStageDPhotoAttribution({ imageAuthor: 'karthik', imageLicense: 'Pixabay Content License', imageLicenseUrl: 'https://pixabay.com/service/license-summary/', imageSourcePage: 'https://pixabay.com/photos/hampi-123/', imageProvider: 'pixabay' }), true);
assert('Stage D javascript: source page rejected', isValidStageDPhotoAttribution({ imageSourcePage: 'javascript:alert(1)' }), false);
assert('Stage D removed pexels provider rejected', isValidStageDPhotoAttribution({ imageProvider: 'pexels' }), false);
assert('Stage D unknown photo provider rejected', isValidStageDPhotoAttribution({ imageProvider: 'ai-generated' }), false);

// Stage E user activity history & interests rule checks
function canUpdateUserStageE(
  auth: MockAuth | null,
  userId: string,
  changedKeys: string[],
  data: { interests?: string[]; historyEnabled?: boolean; viewedPlaces?: string[]; visitedPlaces?: string[] },
): boolean {
  if (!auth || auth.uid !== userId || (!isGuestUser(auth) && !isVerifiedUser(auth))) return false;
  const allowed = ['displayName', 'photoURL', 'language', 'currency', 'memoryEnabled', 'interests', 'historyEnabled', 'viewedPlaces', 'visitedPlaces', 'updatedAt'];
  if (!changedKeys.every((k) => allowed.includes(k))) return false;
  if (data.interests !== undefined && (!Array.isArray(data.interests) || data.interests.length > 12)) return false;
  if (data.historyEnabled !== undefined && typeof data.historyEnabled !== 'boolean') return false;
  if (data.viewedPlaces !== undefined && (!Array.isArray(data.viewedPlaces) || data.viewedPlaces.length > 30)) return false;
  if (data.visitedPlaces !== undefined && (!Array.isArray(data.visitedPlaces) || data.visitedPlaces.length > 50)) return false;
  return true;
}

assert('Stage E owner can save interests and history toggle', canUpdateUserStageE(userA, 'userA', ['interests', 'historyEnabled', 'updatedAt'], { interests: ['heritage', 'coffee'], historyEnabled: true }), true);
assert('Stage E oversized interests (>12) rejected', canUpdateUserStageE(userA, 'userA', ['interests', 'updatedAt'], { interests: Array.from({ length: 13 }, (_, i) => `i${i}`) }), false);
assert('Stage E oversized viewedPlaces (>30) rejected', canUpdateUserStageE(userA, 'userA', ['viewedPlaces', 'updatedAt'], { viewedPlaces: Array.from({ length: 31 }, (_, i) => `p-${i}`) }), false);
assert('Stage E cross-user activity update denied', canUpdateUserStageE(userB, 'userA', ['visitedPlaces', 'updatedAt'], { visitedPlaces: ['hampi'] }), false);
assert('Stage E role escalation alongside interests denied', canUpdateUserStageE(userA, 'userA', ['interests', 'role', 'updatedAt'], { interests: ['heritage'] }), false);

// One-time quiz flag + Starter Tier role invites & admin delegation checks
function canSaveInterestsPrompted(
  auth: MockAuth | null,
  userId: string,
  val: unknown,
): boolean {
  if (!auth || auth.uid !== userId || (!isGuestUser(auth) && !isVerifiedUser(auth))) return false;
  return typeof val === 'boolean';
}

function canClaimInvite(
  auth: MockAuth | null,
  inviteEmail: string,
  existingInvite: { status: string; role: 'admin' | 'registered'; displayName: string },
  incomingInvite: { status: string; acceptedByUid: string; role: 'admin' | 'registered'; displayName: string },
): boolean {
  if (!isVerifiedUser(auth) || !auth) return false;
  if (auth.email.toLowerCase() !== inviteEmail) return false;
  if (existingInvite.status !== 'pending') return false;
  if (incomingInvite.status !== 'accepted') return false;
  if (incomingInvite.acceptedByUid !== auth.uid) return false;
  if (incomingInvite.role !== existingInvite.role) return false;
  if (incomingInvite.displayName !== existingInvite.displayName) return false;
  return true;
}

function canCreateAdminRecord(
  auth: MockAuth | null,
  adminId: string,
  pendingAdminInviteForEmail: boolean,
): boolean {
  if (!auth || !VALID_ID.test(adminId)) return false;
  if (isAdmin(auth)) return true; // primary owner admin
  return Boolean(isVerifiedUser(auth) && auth.uid === adminId && pendingAdminInviteForEmail);
}

function canDeleteAdminRecord(
  auth: MockAuth | null,
  adminId: string,
  isSecondaryAdmin: boolean,
): boolean {
  if (!auth || !VALID_ID.test(adminId)) return false;
  // Secondary admins cannot demote anyone (including the primary owner)
  if (isSecondaryAdmin && !isAdmin(auth)) return false;
  if (!isAdmin(auth)) return false;
  return adminId !== auth.uid;
}

assert('One-time interestsPrompted boolean save allowed for owner', canSaveInterestsPrompted(userA, 'userA', true), true);
assert('One-time interestsPrompted non-boolean rejected', canSaveInterestsPrompted(userA, 'userA', 'yes'), false);
assert('One-time interestsPrompted cross-user write denied', canSaveInterestsPrompted(userB, 'userA', true), false);
assert('Verified invitee can claim own pending admin invite', canClaimInvite(userA, 'a@example.com', { status: 'pending', role: 'admin', displayName: 'Ananya' }, { status: 'accepted', acceptedByUid: 'userA', role: 'admin', displayName: 'Ananya' }), true);
assert('Wrong email cannot claim someone else invite', canClaimInvite(userB, 'a@example.com', { status: 'pending', role: 'admin', displayName: 'Ananya' }, { status: 'accepted', acceptedByUid: 'userB', role: 'admin', displayName: 'Ananya' }), false);
assert('Invitee cannot escalate registered invite to admin on claim', canClaimInvite(userA, 'a@example.com', { status: 'pending', role: 'registered', displayName: 'Ananya' }, { status: 'accepted', acceptedByUid: 'userA', role: 'admin', displayName: 'Ananya' }), false);
assert('Revoked invite cannot be claimed', canClaimInvite(userA, 'a@example.com', { status: 'revoked', role: 'admin', displayName: 'Ananya' }, { status: 'accepted', acceptedByUid: 'userA', role: 'admin', displayName: 'Ananya' }), false);
assert('Verified user with pending admin invite can create own /admins record', canCreateAdminRecord(userA, 'userA', true), true);
assert('Verified user without invite cannot create own /admins record', canCreateAdminRecord(userA, 'userA', false), false);
assert('Spoofed unverified user cannot create /admins record', canCreateAdminRecord(spoofedAdmin, 'spoof', true), false);
assert('Primary owner can promote another verified user', canCreateAdminRecord(realAdmin, 'userA', false), true);
assert('Primary owner can demote secondary admin', canDeleteAdminRecord(realAdmin, 'userA', false), true);
assert('Primary owner cannot demote self', canDeleteAdminRecord(realAdmin, 'admin1', false), false);
assert('Secondary admin cannot demote primary owner', canDeleteAdminRecord(userB, 'admin1', true), false);

console.log('\nAll Phase 2–10 + Stage A + Stage D + Stage E + Role Invite security contract assertions passed.');
