import assert from 'node:assert/strict';
import test from 'node:test';
import { sendAuthEmail } from '../src/lib/auth-email-delivery';

test('Resend timeout and rate limit retry the same delivery with bounded backoff', async () => {
  const requests: Array<[string, string]> = [];
  const message = {
    id: 'delivery-1', body: '{"to":["rider@example.test"]}', url: 'https://api.resend.com/emails', key: 'fixture',
  };
  const transport: typeof fetch = async (_url, options) => {
    requests.push([new Headers(options?.headers).get('idempotency-key') ?? '', String(options?.body)]);
    if (requests.length === 1) throw new Error('timeout');
    if (requests.length === 2) return new Response(null, { status: 429, headers: { 'Retry-After': '45' } });
    return new Response(null, { status: 200 });
  };
  assert.deepEqual(await sendAuthEmail(message, 1, transport), { sent: false, delay: 5000 });
  assert.deepEqual(await sendAuthEmail(message, 2, transport), { sent: false, delay: 45000 });
  assert.deepEqual(await sendAuthEmail(message, 3, transport), { sent: true });
  assert.deepEqual(requests, Array(3).fill(['delivery-1', '{"to":["rider@example.test"]}']));
});

test('Resend permanent failure and third transient failure end the delivery', async () => {
  const message = { id: 'delivery-2', body: '{}', url: 'https://api.resend.com/emails', key: 'fixture' };
  assert.deepEqual(await sendAuthEmail(message, 1, async () => new Response(null, { status: 400 })), { sent: false });
  assert.deepEqual(await sendAuthEmail(message, 3, async () => new Response(null, { status: 503 })), {
    sent: false, delay: undefined,
  });
});
