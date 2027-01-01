import assert from 'node:assert/strict';
import test from 'node:test';
import { claimExpiry, googleMailboxIsAuthoritative } from '../src/lib/identity-policy';

test('Google email verification requires mailbox proof for third-party addresses', () => {
  assert.equal(googleMailboxIsAuthoritative({ email: 'rider@gmail.com' }), true);
  assert.equal(googleMailboxIsAuthoritative({ email: 'rider@example.test', hd: 'example.test' }), true);
  assert.equal(googleMailboxIsAuthoritative({ email: 'rider@example.test' }), false);
});

test('reissue never extends claim; Google and OTP have shorter lifetimes', () => {
  const start = new Date('2026-12-31T12:00:00Z');
  const claim = claimExpiry(start, 'claim');
  assert.equal(claim.toISOString(), '2026-12-31T12:30:00.000Z');
  assert.equal(claimExpiry(start, 'google').toISOString(), '2026-12-31T12:05:00.000Z');
  assert.equal(claimExpiry(start, 'otp').toISOString(), '2026-12-31T12:05:00.000Z');
  assert.equal(claimExpiry(new Date('2026-12-31T12:29:00Z'), 'email', claim).toISOString(), claim.toISOString());
});
