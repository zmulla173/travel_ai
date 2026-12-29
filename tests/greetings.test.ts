import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGreetingReply, detectPureGreeting } from '../server/providers/rag/greetings.ts';
import { scrubServerLog } from '../server/monitoring/errorStore.ts';

test('detectPureGreeting matches salam, greetings, and thanks cleanly', () => {
  assert.equal(detectPureGreeting('assalamu alaikum'), 'salam');
  assert.equal(detectPureGreeting('Assalamu Alaikum!'), 'salam');
  assert.equal(detectPureGreeting('salam'), 'salam');
  assert.equal(detectPureGreeting('hi'), 'greeting');
  assert.equal(detectPureGreeting('Namaste 🙏'), 'greeting');
  assert.equal(detectPureGreeting('नमस्ते'), 'greeting');
  assert.equal(detectPureGreeting('dhanyawad'), 'thanks');
});

test('detectPureGreeting does not swallow travel questions that start with a greeting', () => {
  assert.equal(detectPureGreeting('assalamu alaikum tell me about mysuru'), null);
  assert.equal(detectPureGreeting('hi plan 2 days in coorg'), null);
});

test('buildGreetingReply returns warm replies across supported scripts', () => {
  const enSalam = buildGreetingReply('salam', 'en');
  assert.match(enSalam, /Wa alaikum assalam/i);

  const hiGreeting = buildGreetingReply('greeting', 'hi');
  assert.match(hiGreeting, /नमस्ते/);

  const knSalam = buildGreetingReply('salam', 'kn');
  assert.match(knSalam, /ವಾಲೈಕುಂ/);
});

test('scrubServerLog redacts API keys and bearer tokens from server errors', () => {
  const cleaned = scrubServerLog(
    new Error('Request failed key=AIzaSyDummySecretValue1234567890 pcsk_secret12345 Bearer eyJabc.def.ghi'),
  );
  assert.equal(cleaned.includes('AIzaSyDummySecretValue'), false);
  assert.equal(cleaned.includes('pcsk_secret12345'), false);
  assert.equal(cleaned.includes('eyJabc.def.ghi'), false);
});
