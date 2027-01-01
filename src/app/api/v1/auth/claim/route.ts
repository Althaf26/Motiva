import { after } from 'next/server';
import { ok, route } from '@/lib/api';
import { assertAuthOrigin } from '@/lib/auth-credentials';
import { deliverQueuedAuthMail } from '@/lib/auth-email-queue';
import { identityInput, riderIdentity } from '@/lib/rider-identity';

export const POST = route({ public: true, body: identityInput, maxBytes: 12_000 }, async ({ req, body }) => {
  assertAuthOrigin(req);
  const result = await riderIdentity(req, body);
  if (body.action !== 'mail') return result;
  const id = 'mailId' in result ? result.mailId : undefined;
  if (id) after(async () => {
    try { await deliverQueuedAuthMail(id); }
    catch { console.error('RIDER_CLAIM_EMAIL_QUEUE'); }
  });
  return ok({ accepted: true, retryAfterSeconds: 60 }, 202);
});
