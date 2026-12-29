/**
 * Stage D Photo Search Provider Unit Tests
 * Run locally with: npx tsx tests/photoSearchProvider.test.ts
 */

import {
  formatPhotoCredit,
  getPhotoProvidersAvailability,
  isSafeHttpsPhotoUrl,
  searchDestinationPhotos,
  stripHtml,
} from '../server/providers/photos/photoSearchProvider.ts';

function assert(name: string, actual: unknown, expected: unknown) {
  if (actual !== expected) {
    throw new Error(`FAIL: ${name} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
  console.log(`PASS: ${name}`);
}

async function run() {
  // HTML stripping for Wikimedia extmetadata
  assert(
    'stripHtml removes anchor tags and decodes entities',
    stripHtml('<a href="https://commons.wikimedia.org/wiki/User:Test">Ravi &amp; Co</a>'),
    'Ravi & Co',
  );
  assert('stripHtml handles non-string input safely', stripHtml(null), '');
  assert(
    'stripHtml clamps to max length',
    stripHtml('a'.repeat(300), 160).length,
    160,
  );

  // Safe HTTPS URL checks (matches firestore.rules 500-char limit)
  assert(
    'isSafeHttpsPhotoUrl accepts valid Wikimedia HTTPS URL',
    isSafeHttpsPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Hampi.jpg/1200px-Hampi.jpg'),
    true,
  );
  assert('isSafeHttpsPhotoUrl rejects http URL', isSafeHttpsPhotoUrl('http://example.com/a.jpg'), false);
  assert('isSafeHttpsPhotoUrl rejects javascript URL', isSafeHttpsPhotoUrl('javascript:alert(1)'), false);
  assert('isSafeHttpsPhotoUrl rejects data URL', isSafeHttpsPhotoUrl('data:image/png;base64,abc'), false);
  assert(
    'isSafeHttpsPhotoUrl rejects URL longer than 500 chars',
    isSafeHttpsPhotoUrl(`https://upload.wikimedia.org/${'a'.repeat(490)}.jpg`),
    false,
  );

  // Credit text formatting
  assert(
    'formatPhotoCredit includes author, licence, and provider',
    formatPhotoCredit('Jean-Pierre Dalbera', 'CC BY 2.0', 'wikimedia'),
    'Photo by Jean-Pierre Dalbera · CC BY 2.0 · via Wikimedia Commons',
  );
  assert(
    'formatPhotoCredit works with Unsplash',
    formatPhotoCredit('Asha Rao', 'Unsplash License', 'unsplash'),
    'Photo by Asha Rao · Unsplash License · via Unsplash',
  );
  assert(
    'formatPhotoCredit works with Pixabay',
    formatPhotoCredit('karthik_photos', 'Pixabay Content License', 'pixabay'),
    'Photo by karthik_photos · Pixabay Content License · via Pixabay',
  );

  // Unconfigured optional backups must be honest and Wikimedia Commons must work with zero keys
  const prevUnsplash = process.env.UNSPLASH_ACCESS_KEY;
  const prevPixabay = process.env.PIXABAY_API_KEY;
  process.env.UNSPLASH_ACCESS_KEY = 'MY_UNSPLASH_ACCESS_KEY';
  process.env.PIXABAY_API_KEY = 'MY_PIXABAY_API_KEY';

  const avail = getPhotoProvidersAvailability();
  assert('Wikimedia is always available without key', avail.wikimedia, true);
  assert('Pixabay placeholder treated as unconfigured', avail.pixabay, false);
  assert('Unsplash placeholder treated as unconfigured', avail.unsplash, false);
  assert('Pexels is completely removed from availability', 'pexels' in avail, false);

  const pixabayResp = await searchDestinationPhotos('Hampi', 'pixabay', 5);
  assert('Unconfigured Pixabay returns empty results', pixabayResp.results.length, 0);
  assert(
    'Unconfigured Pixabay returns honest notice',
    Boolean(pixabayResp.notice && pixabayResp.notice.includes('PIXABAY_API_KEY')),
    true,
  );

  const unsplashResp = await searchDestinationPhotos('Hampi', 'unsplash', 5);
  assert('Unconfigured Unsplash returns empty results', unsplashResp.results.length, 0);
  assert(
    'Unconfigured Unsplash returns honest notice',
    Boolean(unsplashResp.notice && unsplashResp.notice.includes('UNSPLASH_ACCESS_KEY')),
    true,
  );

  // Verify empty keys keep Wikimedia available and don't fail auto mode availability
  delete process.env.UNSPLASH_ACCESS_KEY;
  delete process.env.PIXABAY_API_KEY;
  const availNoKeys = getPhotoProvidersAvailability();
  assert('Wikimedia stays available when no optional photo key is set', availNoKeys.wikimedia, true);
  assert('Pixabay stays disabled when no key is set', availNoKeys.pixabay, false);
  assert('Unsplash stays disabled when no key is set', availNoKeys.unsplash, false);

  if (prevUnsplash === undefined) delete process.env.UNSPLASH_ACCESS_KEY;
  else process.env.UNSPLASH_ACCESS_KEY = prevUnsplash;
  if (prevPixabay === undefined) delete process.env.PIXABAY_API_KEY;
  else process.env.PIXABAY_API_KEY = prevPixabay;

  console.log('\nAll Stage D photoSearchProvider tests passed.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
