import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { activeCookieAccount, startSession } from '@/lib/auth';
import { digest } from '@/lib/auth-credentials';
import { emailTransport, queuedMail } from '@/lib/auth-email-queue';
import { throttle } from '@/lib/auth-rate';
import { ok } from '@/lib/api';
import { ApiError } from '@/lib/errors';
import { prisma, type Tx } from '@/lib/prisma';

const email = z.string().trim().email('Masukkan alamat email yang valid.').max(255).toLowerCase();
export const riderPassword = z.string().refine(value => [...value].length >= 8, 'Gunakan minimal 8 karakter.').max(256);
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const proofCookie = 'motiva_email_pending';
const cookiePath = '/api/v1/auth/email';
const lifetime = { verify: 86_400_000, reset: 1_800_000 };
type Purpose = keyof typeof lifetime;

export const emailAuthInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('register'), email, password: riderPassword }).strict(),
  z.object({ action: z.literal('resend'), email }).strict(),
  z.object({ action: z.literal('forgot'), email }).strict(),
  z.object({ action: z.literal('login'), email, password: riderPassword }).strict(),
  z.object({ action: z.literal('inspect'), purpose: z.enum(['verify', 'reset']), token }).strict(),
  z.object({ action: z.literal('verify'), token, password: riderPassword.optional(), startSession: z.boolean().default(false) }).strict(),
  z.object({ action: z.literal('reset'), token, password: riderPassword }).strict(),
]);
type Input = z.infer<typeof emailAuthInput>;
type Submission = Extract<Input, { action: 'register' | 'resend' | 'forgot' }>;

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, result) => error ? reject(error) : resolve(result));
  });
}
export async function hashPassword(value: string) {
  const salt = randomBytes(16);
  return 'scrypt:' + salt.toString('hex') + ':' + (await derive(value, salt)).toString('hex');
}
export async function matchesPassword(value: string, stored?: string | null) {
  const parts = stored?.match(/^scrypt:([0-9a-f]{32}):([0-9a-f]{128})$/);
  const actual = await derive(value, parts ? Buffer.from(parts[1], 'hex') : Buffer.alloc(16));
  return !!parts && timingSafeEqual(actual, Buffer.from(parts[2], 'hex'));
}
function browserProof(req: NextRequest) {
  const proof = req.cookies.get(proofCookie)?.value;
  return proof && token.safeParse(proof).success ? proof : undefined;
}
function matchesBrowser(req: NextRequest, expected: string | null) {
  const proof = browserProof(req);
  return !!proof && digest('email-browser', proof) === expected;
}
async function protect(req: NextRequest, kind: 'send' | 'check' | 'login') {
  await throttle('rider-email/' + kind + '/all', kind === 'send' ? 45 : 120, 60);
  const ip = req.headers.get('x-real-ip');
  if (process.env.TRUST_PROXY_IP === 'true' && ip && isIP(ip)) {
    await throttle('rider-email/' + kind + '/ip/' + ip, kind === 'send' ? 10 : 25, 60);
  }
}
async function lock(tx: Tx, id: string) {
  // The lock orders requests originating in the same browser or for the same reset.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
}

export async function requestEmailLink(req: NextRequest, input: Submission) {
  await protect(req, 'send');
  const config = emailTransport();
  if (!config) throw new ApiError(503, 'EMAIL_AUTH_UNAVAILABLE', 'Pengiriman email belum tersedia. Coba lagi nanti.');
  const purpose: Purpose = input.action === 'forgot' ? 'reset' : 'verify';
  const issued = input.action === 'register' ? browserProof(req) ?? randomBytes(32).toString('base64url') : browserProof(req);
  const browserHash = purpose === 'verify' && issued ? digest('email-browser', issued) : null;
  const response = ok({ accepted: true, retryAfterSeconds: 60 }, 202);
  if (input.action === 'register' && issued) response.cookies.set(proofCookie, issued, {
    path: cookiePath, httpOnly: true, sameSite: 'lax', secure: config.origin.startsWith('https:'), maxAge: 86400,
  });
  try {
    await throttle('rider-email/cooldown/' + purpose + '/' + input.email, 1, 60);
    await throttle('rider-email/hour/' + purpose + '/' + input.email, 3, 3600);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 429) throw error;
    // The public response does not disclose whether an address is registered.
    return { response };
  }

  const pendingHash = input.action === 'register' ? await hashPassword(input.password) : null;
  const id = await prisma.$transaction(async tx => {
    if (browserHash) await lock(tx, 'email/browser/' + browserHash);
    if (purpose === 'reset') await lock(tx, 'email/reset/' + input.email);
    const now = new Date();
    const account = await tx.user.findUnique({
      where: { email: input.email }, select: { id: true, emailVerifiedAt: true, passwordHash: true },
    });
    const browserFilter = { purpose, browserHash, consumedAt: null };
    const previous = input.action === 'resend' && browserHash ? await tx.riderEmailChallenge.findFirst({
      where: { ...browserFilter, email: input.email }, orderBy: { expiresAt: 'desc' },
    }) : null;
    if (input.action === 'register' && browserHash) {
      await tx.riderEmailChallenge.deleteMany({ where: browserFilter });
    }
    if (purpose === 'verify' && (account || (!pendingHash && !previous?.pendingHash))) return;
    if (purpose === 'reset' && (!account?.emailVerifiedAt || !account.passwordHash)) return;
    if (purpose === 'reset') await tx.riderEmailChallenge.deleteMany({
      where: { purpose, email: input.email, consumedAt: null },
    });
    if (previous) await tx.riderEmailChallenge.deleteMany({ where: { id: previous.id, consumedAt: null } });

    const id = randomUUID();
    const raw = randomBytes(32).toString('base64url');
    await tx.riderEmailChallenge.create({ data: {
      id, purpose, email: input.email, browserHash,
      tokenHash: digest('email-challenge', raw), expiresAt: new Date(+now + lifetime[purpose]),
      pendingHash: pendingHash ?? previous?.pendingHash,
      userId: purpose === 'reset' ? account?.id : undefined,
      credentialTag: purpose === 'reset' && account?.passwordHash
        ? digest('email-credential', account.passwordHash) : undefined,
      mail: { create: queuedMail(id, raw, config, now) },
    } });
    return id;
  });
  return { response, id };
}

function unavailableLink() {
  return new ApiError(410, 'EMAIL_LINK_UNAVAILABLE', 'Tautan kedaluwarsa atau tidak berlaku. Minta tautan baru.');
}
function emailConflict() {
  return new ApiError(409, 'EMAIL_CONFLICT', 'Email ini sudah terkait dengan akun Motiva. Masuk dengan metode sebelumnya.');
}
async function inspect(req: NextRequest, input: Extract<Input, { action: 'inspect' }>) {
  const entry = await prisma.riderEmailChallenge.findUnique({
    where: { tokenHash: digest('email-challenge', input.token) },
  });
  if (!entry || entry.purpose !== input.purpose || entry.expiresAt <= new Date()) throw unavailableLink();
  if (entry.outcome === 'conflict') throw emailConflict();
  if (entry.outcome === 'done') return { status: 'done' };
  if (entry.consumedAt) throw unavailableLink();
  return { status: 'ready', needsPassword: input.purpose === 'reset' || !matchesBrowser(req, entry.browserHash) };
}

async function confirm(req: NextRequest, input: Extract<Input, { action: 'verify' | 'reset' }>) {
  const tokenHash = digest('email-challenge', input.token);
  const passwordHash = input.password === undefined ? undefined : await hashPassword(input.password);
  const result = await prisma.$transaction(async tx => {
    await lock(tx, 'email/challenge/' + tokenHash);
    const entry = await tx.riderEmailChallenge.findUnique({ where: { tokenHash } });
    const now = new Date();
    if (!entry || entry.purpose !== input.action || entry.expiresAt <= now) return 'unavailable';
    if (entry.outcome === 'conflict') return 'conflict';
    if (entry.outcome === 'done') return { status: 'done' };

    const pending = matchesBrowser(req, entry.browserHash) ? entry.pendingHash : null;
    const nextPassword = passwordHash ?? pending;
    if (!nextPassword) return 'password';
    const consumed = await tx.riderEmailChallenge.updateMany({
      where: { id: entry.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now, pendingHash: null, outcome: 'done' },
    });
    if (!consumed.count) return 'unavailable';
    await tx.riderAuthMail.deleteMany({ where: { id: entry.id } });

    if (input.action === 'verify') {
      const id = randomUUID();
      const inserted = await tx.user.createMany({ skipDuplicates: true, data: [{
        id, email: entry.email, emailVerifiedAt: now, name: 'Pengendara',
        passwordHash: nextPassword, riderOnboarding: 'welcome',
      }] });
      if (!inserted.count) {
        await tx.riderEmailChallenge.update({ where: { id: entry.id }, data: { outcome: 'conflict' } });
        return 'conflict';
      }
      if (input.startSession && !(await activeCookieAccount(req, tx))) {
        return startSession(tx, id, 'welcome');
      }
      return { status: 'done' };
    }

    if (!entry.userId) return 'unavailable';
    const account = await tx.user.findUnique({ where: { id: entry.userId } });
    if (!account?.emailVerifiedAt || account.email !== entry.email || !account.passwordHash ||
        digest('email-credential', account.passwordHash) !== entry.credentialTag) {
      await tx.riderEmailChallenge.update({ where: { id: entry.id }, data: { outcome: 'invalid' } });
      return 'unavailable';
    }
    const current = await activeCookieAccount(req, tx);
    const updated = await tx.user.updateMany({
      where: { id: account.id, email: entry.email, emailVerifiedAt: account.emailVerifiedAt, passwordHash: account.passwordHash },
      data: { passwordHash: nextPassword },
    });
    if (!updated.count) {
      await tx.riderEmailChallenge.update({ where: { id: entry.id }, data: { outcome: 'invalid' } });
      return 'unavailable';
    }
    await tx.authSession.updateMany({ where: { userId: account.id, revokedAt: null }, data: { revokedAt: now } });
    return { status: 'done', sessionRevoked: current === account.id };
  });
  if (result === 'unavailable') throw unavailableLink();
  if (result === 'conflict') throw emailConflict();
  if (result === 'password') throw new ApiError(422, 'PASSWORD_REQUIRED', 'Tetapkan kata sandi pada perangkat ini.');
  return result;
}

async function login(req: NextRequest, input: Extract<Input, { action: 'login' }>) {
  await protect(req, 'login');
  await throttle('rider-email/login/address/' + input.email, 8, 900);
  const account = await prisma.user.findUnique({ where: { email: input.email } });
  const incorrect = () => new ApiError(401, 'LOGIN_INVALID', 'Email atau kata sandi tidak sesuai.');
  if (!(await matchesPassword(input.password, account?.passwordHash)) || !account?.emailVerifiedAt) throw incorrect();
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${account.id}::uuid FOR UPDATE`;
    const current = await tx.user.findUnique({ where: { id: account.id } });
    if (!current || current.passwordHash !== account.passwordHash || !current.emailVerifiedAt ||
        current.email !== input.email) throw incorrect();
    return startSession(tx, current.id, current.riderOnboarding);
  });
}

export async function emailAuth(req: NextRequest, input: Exclude<Input, Submission>) {
  if (input.action === 'login') return login(req, input);
  await protect(req, 'check');
  if (input.action === 'inspect') return inspect(req, input);
  return confirm(req, input);
}
