import assert from 'node:assert/strict';
import {
  getRecentMonitoringErrors,
  recordMonitoringError,
  scrubMonitoringText,
} from '../server/monitoring/errorStore';

const scrubbed = scrubMonitoringText(
  'Auth failed for user@example.com with Bearer secretToken123 on /api/test?token=abc#frag',
);
assert.ok(!scrubbed.includes('user@example.com'), 'Email should be scrubbed');
assert.ok(!scrubbed.includes('secretToken123'), 'Bearer token should be scrubbed');
assert.ok(!scrubbed.includes('token=abc'), 'Query string should be scrubbed');
assert.ok(!scrubbed.includes('#frag'), 'Hash fragment should be scrubbed');

for (let i = 0; i < 60; i += 1) {
  recordMonitoringError({
    source: 'client',
    route: `/explore?filter=${i}`,
    name: 'TestError',
    message: `Failure #${i} for tester@domain.org`,
  });
}

const stored = getRecentMonitoringErrors(50);
assert.equal(stored.length, 50, 'Ring buffer must stay bounded at 50 entries');
assert.equal(stored[0].route, '/explore', 'Route path query string must be stripped');
assert.ok(!stored[0].message.includes('tester@domain.org'), 'Stored message must strip email');

console.log('errorStore assertions passed.');
