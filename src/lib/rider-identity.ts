import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import type { RiderIdentityClaim } from '@prisma/client';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, ApiError } from '@/lib/api';
import { activeCookieAccount, startSession } from '@/lib/auth';
import { allowDevOtp, digest } from '@/lib/auth-credentials';
import { hashPassword, matchesPassword, riderPassword } from '@/lib/auth-email';
import { emailTransport, queuedMail } from '@/lib/auth-email-queue';
import { verifyGoogleCredential } from '@/lib/auth-google';
import { emailInput, whatsappInput } from '@/lib/auth-input';
import { deliverOtp } from '@/lib/auth-login';
import { throttle } from '@/lib/auth-rate';
import { claimExpiry, googleMailboxIsAuthoritative } from '@/lib/identity-policy';
import { prisma, type Tx } from '@/lib/prisma';

const cookie = 'motiva_claim_browser';
const random = () => randomBytes(32).toString('base64url');
const token = z.string().regex(/^[\w-]{43}$/);
const id = z.string().uuid();
const claimInput = { id };
export const identityInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), mode: z.enum(['email', 'phone', 'google', 'google-password']) }).strict(),
  z.object({ action: z.literal('status'), ...claimInput }).strict(),
  z.object({ action: z.literal('google'), ...claimInput, idToken: z.string().min(16).max(8192) }).strict(),
  z.object({ action: z.literal('phone-request'), ...claimInput, phone: whatsappInput }).strict(),
  z.object({ action: z.literal('phone-verify'), ...claimInput, code: z.string().regex(/^\d{6}$/) }).strict(),
  z.object({ action: z.literal('owner-password'), ...claimInput, email: emailInput, password: riderPassword }).strict(),
  z.object({ action: z.literal('mail'), ...claimInput, kind: z.enum(['owner', 'email']), email: emailInput }).strict(),
  z.object({ action: z.literal('inspect-link'), token }).strict(),
  z.object({ action: z.literal('verify-link'), token, password: riderPassword.optional() }).strict(),
  z.object({ action: z.literal('commit'), ...claimInput, intent: z.enum(['password', 'link', 'create']),
    password: riderPassword.optional() }).strict(),
]);
type Input = z.infer<typeof identityInput>;
type For<A> = Extract<Input, { action: A }>;
type Commit = For<'commit'>;
const invalid = () => new ApiError(410, 'CLAIM_EXPIRED', 'Percobaan klaim sudah tidak berlaku. Mulai ulang dari Motiva.');
const wrongBrowser = () => new ApiError(403, 'CLAIM_BROWSER', 'Buka tautan di browser yang memulai klaim.');
const conflict = () => new ApiError(409, 'CLAIM_CONFLICT', 'Klaim belum bisa diselesaikan. Gunakan metode masuk sebelumnya atau Bantuan masuk.');
const missingProof = () => new ApiError(422, 'CLAIM_PROOF_REQUIRED', 'Selesaikan verifikasi sebelum mengonfirmasi.');
const randomDigest = (raw: string) => digest('claim-proof', raw);
const proofTag = (stored: string) => digest('email-credential', stored);

function browserHash(req: NextRequest) {
  const value = req.cookies.get(cookie)?.value;
  return value && token.safeParse(value).success ? digest('claim-browser', value) : undefined;
}
async function locked(tx: Tx, claimId: string) {
  await tx.$queryRaw`SELECT id FROM rider_identity_claims WHERE id = ${claimId}::uuid FOR UPDATE`;
  const claim = await tx.riderIdentityClaim.findUnique({ where: { id: claimId } });
  if (!claim || claim.expiresAt <= new Date()) throw invalid();
  return claim;
}
function expectBrowser(req: NextRequest, claim: RiderIdentityClaim) {
  if (browserHash(req) !== claim.browserHash) throw wrongBrowser();
}
function view(claim: RiderIdentityClaim) {
  return {
    id: claim.id, mode: claim.mode, expiresAt: claim.expiresAt,
    status: claim.completedAt ? 'done' : 'pending',
    google: !!claim.googleSub, googleMailboxVerified: claim.googleVerified,
    owner: !!claim.ownerChannel, emailVerified: !!claim.emailProof,
  };
}
async function start(req: NextRequest, mode: For<'start'>['mode']) {
  const old = req.cookies.get(cookie)?.value;
  const browser = old && token.safeParse(old).success ? old : random();
  const now = new Date();
  const nonce = mode.startsWith('google') ? random() : undefined;
  if (nonce && !process.env.GOOGLE_CLIENT_ID) {
    throw new ApiError(503, 'GOOGLE_CONFIG', 'Login Google belum dikonfigurasi.');
  }
  const claim = await prisma.riderIdentityClaim.create({ data: {
    id: randomUUID(), mode, browserHash: digest('claim-browser', browser),
    expiresAt: claimExpiry(now, 'claim'),
    ...(nonce && { nonceHash: randomDigest(nonce), nonceEndsAt: claimExpiry(now, 'google') }),
  } });
  const response = ok({ ...view(claim), ...(nonce && { nonce, clientId: process.env.GOOGLE_CLIENT_ID }) });
  response.cookies.set(cookie, browser, {
    path: '/api/v1/auth/claim', httpOnly: true, sameSite: 'lax', maxAge: 1800,
    secure: process.env.NODE_ENV === 'production' || req.nextUrl.protocol === 'https:' ||
      process.env.APP_URL?.startsWith('https:') === true,
  });
  return response;
}
async function google(req: NextRequest, input: For<'google'>) {
  const profile = await verifyGoogleCredential(input.idToken, true);
  return prisma.$transaction(async tx => {
    const claim = await locked(tx, input.id);
    expectBrowser(req, claim);
    if (claim.completedAt) return view(claim);
    if (!claim.nonceHash || !claim.nonceEndsAt || claim.nonceEndsAt <= new Date() ||
        !profile.nonce || randomDigest(profile.nonce) !== claim.nonceHash) throw invalid();
    const account = await tx.user.findUnique({ where: { googleSub: profile.sub } });
    if (claim.mode === 'google-password' && (!account || account.passwordHash)) throw conflict();
    if (claim.mode === 'google' && account) {
      await tx.riderIdentityClaim.update({
        where: { id: claim.id }, data: { nonceHash: null, completedAt: new Date(), targetId: account.id },
      });
      return startSession(tx, account.id, account.riderOnboarding);
    }
    return view(await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: {
      nonceHash: null, nonceEndsAt: null, googleSub: profile.sub, googleEmail: profile.email,
      googleVerified: googleMailboxIsAuthoritative(profile),
      ...(account && { targetId: account.id, ownerChannel: 'google', ownerValue: profile.sub }),
    } }));
  });
}
async function requestMail(req: NextRequest, input: For<'mail'>) {
  const config = emailTransport();
  if (!config) throw new ApiError(503, 'EMAIL_AUTH_UNAVAILABLE', 'Pengiriman email belum tersedia.');
  const purpose = input.kind === 'owner' ? 'claim_owner' : 'claim_email';
  try {
    await throttle('rider-email/cooldown/' + purpose + '/' + input.email, 1, 60);
    await throttle('rider-email/hour/' + purpose + '/' + input.email, 3, 3600);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 429) throw error;
    return {};
  }
  const mailId = await prisma.$transaction(async tx => {
    const claim = await locked(tx, input.id);
    expectBrowser(req, claim);
    if (claim.completedAt) return;
    let userId: string | undefined;
    if (purpose === 'claim_owner') {
      if (claim.ownerChannel || (claim.mode !== 'email' && (claim.mode !== 'google' || !claim.googleSub))) return;
      const owner = await tx.user.findUnique({ where: { email: input.email } });
      if (!owner || owner.passwordHash || owner.googleSub || (claim.targetId && claim.targetId !== owner.id)) return;
      userId = owner.id;
      if (claim.mode === 'email' && !claim.targetId) {
        await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: {
          targetId: owner.id, ownerValue: input.email,
        } });
      }
    } else {
      if (claim.mode === 'phone' && (claim.ownerChannel !== 'phone' || !claim.targetId)) return;
      if (claim.mode === 'google' && (!claim.googleSub || input.email !== claim.googleEmail)) return;
      if (claim.mode === 'google-password') {
        if (!claim.targetId || claim.ownerChannel !== 'google') return;
        const owner = await tx.user.findUnique({ where: { id: claim.targetId } });
        if (!owner || input.email !== (owner.email ?? claim.googleEmail)) return;
      }
      if (!['google', 'google-password', 'phone'].includes(claim.mode)) return;
      await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: { emailProof: null } });
    }
    await tx.riderEmailChallenge.deleteMany({ where: { claimId: claim.id, purpose, consumedAt: null } });
    const id = randomUUID();
    const raw = random();
    const now = new Date();
    await tx.riderEmailChallenge.create({ data: {
      id, claimId: claim.id, purpose, email: input.email, userId,
      tokenHash: digest('email-challenge', raw), expiresAt: claimExpiry(now, 'email', claim.expiresAt),
      mail: { create: queuedMail(id, raw, config, now) },
    } });
    return id;
  });
  return { mailId };
}

async function requestPhone(req: NextRequest, input: For<'phone-request'>) {
  await throttle('resend/whatsapp/' + input.phone, 1, 60);
  await throttle('target/whatsapp/' + input.phone, 5, 900);
  const dev = allowDevOtp(req);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const otpHash = digest('claim-otp', input.id + '/' + (dev ? 'local/' : 'live/') + code);
  const queued = await prisma.$transaction(async tx => {
    const claim = await locked(tx, input.id);
    expectBrowser(req, claim);
    if (claim.completedAt || claim.ownerChannel ||
      (claim.mode !== 'phone' && (claim.mode !== 'google' || !claim.googleSub))) return false;
    const user = await tx.user.findUnique({ where: { phoneWa: input.phone } });
    if (!user || (claim.mode === 'phone' && (user.email || user.passwordHash || user.googleSub))) return false;
    await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: {
      otpPhone: input.phone, otpTargetId: user.id, otpHash, otpAttempts: 0, otpEndsAt: claimExpiry(new Date(), 'otp', claim.expiresAt),
    } });
    return true;
  });
  if (!queued) return { accepted: true };
  const mock = dev && process.env.RIDER_CLAIM_OTP_MOCK_URL;
  const fixture = mock && URL.canParse(mock) ? new URL(mock) : undefined;
  if (dev && !fixture) return { accepted: true, devCode: code };
  if (fixture && (fixture.protocol !== 'http:' || fixture.hostname !== '127.0.0.1')) throw invalid();
  try {
    await deliverOtp({ channel: 'whatsapp', destination: input.phone }, code, fixture);
  } catch (error) {
    await prisma.riderIdentityClaim.updateMany({ where: { id: input.id, otpHash }, data: { otpHash: null } });
    throw error;
  }
  return { accepted: true };
}
async function verifyPhone(req: NextRequest, input: For<'phone-verify'>) {
  const hash = digest('claim-otp', input.id + '/' + (allowDevOtp(req) ? 'local/' : 'live/') + input.code);
  const result = await prisma.$transaction(async tx => {
    const claim = await locked(tx, input.id);
    expectBrowser(req, claim);
    if (claim.completedAt || claim.ownerChannel) return view(claim);
    if (!claim.otpPhone || !claim.otpHash || !claim.otpEndsAt || claim.otpEndsAt <= new Date() || claim.otpAttempts >= 5) return;
    if (hash !== claim.otpHash) {
      await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: { otpAttempts: { increment: 1 } } });
      return;
    }
    const user = await tx.user.findUnique({ where: { phoneWa: claim.otpPhone } });
    if (!user || user.id !== claim.otpTargetId || (claim.mode === 'phone' && (user.email || user.passwordHash || user.googleSub))) return;
    return view(await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: {
      targetId: user.id, ownerChannel: 'phone', ownerValue: claim.otpPhone, otpHash: null, otpPhone: null, otpTargetId: null,
    } }));
  });
  if (!result) throw new ApiError(401, 'INVALID_OTP', 'Kode salah atau sudah kedaluwarsa.');
  return result;
}
async function provePassword(req: NextRequest, input: For<'owner-password'>) {
  await throttle('rider-email/login/address/' + input.email, 8, 900);
  const account = await prisma.user.findUnique({ where: { email: input.email } });
  if (!(await matchesPassword(input.password, account?.passwordHash)) || !account?.emailVerifiedAt || !account.passwordHash) {
    throw new ApiError(401, 'LOGIN_INVALID', 'Email atau kata sandi tidak sesuai.');
  }
  return prisma.$transaction(async tx => {
    const claim = await locked(tx, input.id);
    expectBrowser(req, claim);
    if (claim.completedAt || claim.ownerChannel) return view(claim);
    if (claim.mode !== 'google' || !claim.googleSub) throw missingProof();
    return view(await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: {
      targetId: account.id, ownerChannel: 'password', ownerValue: input.email, ownerTag: proofTag(account.passwordHash!),
    } }));
  });
}

async function emailLink(req: NextRequest, input: For<'inspect-link' | 'verify-link'>) {
  const tokenHash = digest('email-challenge', input.token);
  const passwordHash = input.action === 'verify-link' && input.password !== undefined
    ? await hashPassword(input.password) : undefined;
  return prisma.$transaction(async tx => {
    const link = await tx.riderEmailChallenge.findUnique({ where: { tokenHash } });
    if (!link?.claimId || link.expiresAt <= new Date() || !['claim_owner', 'claim_email'].includes(link.purpose)) throw invalid();
    const claim = await locked(tx, link.claimId);
    const single = claim.mode === 'email' && link.purpose === 'claim_owner';
    if (!single) expectBrowser(req, claim);
    const fresh = await tx.riderEmailChallenge.findUnique({ where: { tokenHash } });
    if (!fresh || fresh.expiresAt <= new Date()) throw invalid();
    if (claim.completedAt || fresh.consumedAt) return { ...view(claim), linkDone: true, single };
    if (input.action === 'inspect-link') return { ...view(claim), single };
    const owner = link.purpose === 'claim_owner' && link.userId
      ? await tx.user.findUnique({ where: { id: link.userId } }) : null;
    if (link.purpose === 'claim_owner' && (!owner || owner.email !== link.email || owner.passwordHash ||
        owner.googleSub || (claim.targetId && claim.targetId !== owner.id))) throw conflict();
    if (single) {
      if (!passwordHash || !owner) throw missingProof();
      const changed = await tx.user.updateMany({
        where: { id: owner.id, email: link.email, passwordHash: null, googleSub: null },
        data: { passwordHash, emailVerifiedAt: new Date() },
      });
      if (!changed.count) throw conflict();
    }
    const next = await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: {
      ...(owner && { targetId: owner.id, ownerChannel: 'email', ownerValue: link.email }),
      ...(link.purpose === 'claim_email' && { emailProof: link.email }),
      ...(single && { completedAt: new Date() }),
    } });
    await tx.riderEmailChallenge.update({ where: { id: link.id }, data: { consumedAt: new Date() } });
    await tx.riderAuthMail.deleteMany({ where: { id: link.id } });
    return { ...view(next), linkDone: true, single };
  });
}

async function commit(req: NextRequest, input: Commit) {
  const passwordHash = input.intent === 'password' && input.password ? await hashPassword(input.password) : undefined;
  return prisma.$transaction(async tx => {
    const claim = await locked(tx, input.id);
    expectBrowser(req, claim);
    if (claim.completedAt) return view(claim);
    const now = new Date();
    if (input.intent === 'create') {
      if (claim.mode !== 'google' || !claim.googleSub || !claim.googleEmail || claim.targetId ||
        (!claim.googleVerified && claim.emailProof !== claim.googleEmail)) throw missingProof();
      const id = randomUUID();
      const created = await tx.user.createMany({ skipDuplicates: true, data: [{
        id, name: 'Pengendara', googleSub: claim.googleSub, email: claim.googleEmail,
        emailVerifiedAt: now, riderOnboarding: 'welcome',
      }] });
      if (!created.count) throw conflict();
      await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: { completedAt: now, targetId: id } });
      if (!(await activeCookieAccount(req, tx))) return startSession(tx, id, 'welcome');
      return { ...view(claim), status: 'done' };
    }
    if (!claim.targetId || !claim.ownerChannel) throw missingProof();
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${claim.targetId}::uuid FOR UPDATE`;
    const owner = await tx.user.findUnique({ where: { id: claim.targetId } });
    if (!owner ||
        (claim.ownerChannel === 'google' && owner.googleSub !== claim.ownerValue) ||
        (claim.ownerChannel === 'phone' && owner.phoneWa !== claim.ownerValue) ||
        (['email', 'password'].includes(claim.ownerChannel) && owner.email !== claim.ownerValue) ||
        (claim.ownerChannel === 'email' && (owner.passwordHash || owner.googleSub)) ||
        (claim.ownerChannel === 'password' && (!owner.passwordHash || proofTag(owner.passwordHash) !== claim.ownerTag))) throw conflict();
    if (input.intent === 'link') {
      if (claim.mode !== 'google' || !claim.googleSub || !claim.googleEmail) throw missingProof();
      const existing = await tx.user.findFirst({ where: {
        id: { not: owner.id }, OR: [{ email: claim.googleEmail }, { googleSub: claim.googleSub }],
      } });
      if (existing || (owner.googleSub && owner.googleSub !== claim.googleSub)) throw conflict();
      await tx.user.update({ where: { id: owner.id }, data: { googleSub: claim.googleSub } });
    } else {
      if (!passwordHash || !claim.emailProof || !['phone', 'google-password'].includes(claim.mode)) throw missingProof();
      if (owner.passwordHash || (owner.email && owner.email !== claim.emailProof) ||
          (claim.mode === 'phone' && (owner.email || owner.googleSub))) throw conflict();
      const existing = await tx.user.findUnique({ where: { email: claim.emailProof } });
      if (existing && existing.id !== owner.id) throw conflict();
      await tx.user.update({ where: { id: owner.id }, data: {
        email: claim.emailProof, emailVerifiedAt: now, passwordHash,
      } });
    }
    return view(await tx.riderIdentityClaim.update({ where: { id: claim.id }, data: { completedAt: now } }));
  });
}

export async function riderIdentity(req: NextRequest, input: Input) {
  const sending = input.action === 'mail' || input.action === 'phone-request';
  await throttle('rider-claim/' + (sending ? 'send' : 'check') + '/all', sending ? 45 : 120, 60);
  const ip = req.headers.get('x-real-ip');
  if (process.env.TRUST_PROXY_IP === 'true' && ip && isIP(ip)) {
    await throttle('rider-claim/' + (sending ? 'send' : 'check') + '/ip/' + ip, sending ? 10 : 25, 60);
  }
  switch (input.action) {
    case 'start': return start(req, input.mode);
    case 'google': return google(req, input);
    case 'phone-request': return requestPhone(req, input);
    case 'phone-verify': return verifyPhone(req, input);
    case 'owner-password': return provePassword(req, input);
    case 'mail': return requestMail(req, input);
    case 'inspect-link':
    case 'verify-link': return emailLink(req, input);
    case 'commit': return commit(req, input);
    case 'status': {
      const claim = await prisma.riderIdentityClaim.findUnique({ where: { id: input.id } });
      if (!claim || claim.expiresAt <= new Date()) throw invalid();
      expectBrowser(req, claim);
      return view(claim);
    }
  }
}
