import { after } from 'next/server';
import { route } from '@/lib/api';
import { assertAuthOrigin } from '@/lib/auth-credentials';
import { emailAuth, emailAuthInput, requestEmailLink } from '@/lib/auth-email';
import { deliverQueuedAuthMail } from '@/lib/auth-email-queue';

export const POST = route({ public: true, body: emailAuthInput, maxBytes: 4096 }, async ({ req, body }) => {
  assertAuthOrigin(req);
  if (body.action === 'register' || body.action === 'resend' || body.action === 'forgot') {
    const result = await requestEmailLink(req, body);
    const id = result.id;
    if (id) after(async () => {
      try { await deliverQueuedAuthMail(id); }
      catch { console.error('RIDER_AUTH_EMAIL_QUEUE'); }
    });
    return result.response;
  }
  return emailAuth(req, body);
});
