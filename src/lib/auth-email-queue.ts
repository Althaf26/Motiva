import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { authKey } from '@/lib/auth-credentials';
import { deliveryWindow, sendAuthEmail } from '@/lib/auth-email-delivery';
import { prisma } from '@/lib/prisma';

export function emailTransport() {
  const url = process.env.RIDER_RESEND_MOCK_URL;
  const app = process.env.APP_URL;
  const key = process.env.RESEND_API_KEY;
  const sender = process.env.RESEND_FROM;
  if (!app || !URL.canParse(app)) return null;
  const origin = new URL(app).origin;
  if (url && process.env.OTP_DEV_MODE === 'true' && process.env.NODE_ENV !== 'production' &&
      URL.canParse(url) && [new URL(url), new URL(app)].every(value =>
        value.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(value.hostname))) {
    return { url, key: 'local-fixture', sender: 'Motiva <motiva@example.test>', origin };
  }
  if (key && sender && new URL(app).protocol === 'https:') {
    return { url: 'https://api.resend.com/emails', key, sender, origin };
  }
  return null;
}

export function queuedMail(id: string, token: string, config: NonNullable<ReturnType<typeof emailTransport>>, now: Date) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', authKey('email-outbox'), nonce);
  cipher.setAAD(Buffer.from(id));
  const ciphertext = Buffer.concat([cipher.update(token), cipher.final()]);
  return {
    envelope: Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString('base64url'),
    sender: config.sender, origin: config.origin,
    nextAt: now, deadline: new Date(+now + deliveryWindow),
  };
}

function readToken(id: string, envelope: string) {
  const bytes = Buffer.from(envelope, 'base64url');
  const decrypt = createDecipheriv('aes-256-gcm', authKey('email-outbox'), bytes.subarray(0, 12));
  decrypt.setAAD(Buffer.from(id));
  decrypt.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decrypt.update(bytes.subarray(28)), decrypt.final()]).toString();
}

async function processMail(id: string) {
  const config = emailTransport();
  if (!config) return;
  const now = new Date();
  const entry = await prisma.riderAuthMail.findUnique({ where: { id }, include: { challenge: true } });
  if (!entry || entry.nextAt > now) return;
  if (entry.attempts >= 3 || entry.deadline <= now || entry.challenge.expiresAt <= now ||
      entry.challenge.consumedAt || entry.origin !== config.origin) {
    await prisma.riderAuthMail.deleteMany({ where: { id, attempts: entry.attempts } });
    return;
  }
  const attempt = entry.attempts + 1;
  const claimed = await prisma.riderAuthMail.updateMany({
    where: { id, attempts: entry.attempts, nextAt: { lte: now } },
    data: { attempts: attempt, nextAt: new Date(+now + 10_000) },
  });
  if (!claimed.count) return;
  const reset = entry.challenge.purpose === 'reset';
  const claim = !!entry.challenge.claimId;
  const page = claim ? 'klaim' : reset ? 'reset-password' : 'verifikasi';
  const title = claim ? 'Konfirmasi klaim akun Motiva' : reset ? 'Pulihkan kata sandi Motiva' : 'Verifikasi email Motiva';
  const token = readToken(id, entry.envelope);
  const link = entry.origin + '/rider-preview/' + page + '#token=' + token;
  const result = await sendAuthEmail({
    id, url: config.url, key: config.key,
    body: JSON.stringify({
      from: entry.sender, to: [entry.challenge.email],
      subject: title,
      text: (claim ? 'Periksa permintaan klaim atau pengaitan akun' : reset ? 'Atur kata sandi baru' : 'Konfirmasi email Anda') + ': ' + link +
        '\nJika Anda tidak meminta tautan ini, abaikan email ini.',
    }),
  }, attempt);
  if (result.delay !== undefined && Date.now() + result.delay < +entry.deadline) {
    await prisma.riderAuthMail.updateMany({
      where: { id, attempts: attempt }, data: { nextAt: new Date(Date.now() + result.delay) },
    });
    return result.delay;
  }
  await prisma.riderAuthMail.deleteMany({ where: { id, attempts: attempt } });
}

export async function deliverQueuedAuthMail(id: string) {
  for (;;) {
    const delay = await processMail(id);
    if (delay === undefined) return;
    await sleep(delay);
  }
}

export async function flushAuthMail() {
  const now = new Date();
  await prisma.riderAuthMail.deleteMany({ where: { deadline: { lte: now } } });
  if (!emailTransport()) return;
  const due = await prisma.riderAuthMail.findMany({
    where: { nextAt: { lte: now } }, select: { id: true }, take: 25, orderBy: { nextAt: 'asc' },
  });
  await Promise.all(due.map(({ id }) => processMail(id)));
}
