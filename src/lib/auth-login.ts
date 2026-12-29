import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import { ApiError } from "@/lib/errors";
import { startSession } from "@/lib/auth";
import { allowDevOtp, digest, otpSeconds } from "@/lib/auth-credentials";
import { googleProfile, type requestOtpInput, type verifyOtpInput } from "@/lib/auth-input";
import { prisma } from "@/lib/prisma";

type RequestOtp = z.infer<typeof requestOtpInput>;
type VerifyOtp = z.infer<typeof verifyOtpInput>;

// Postgres serializes conflicts for each bucket across all application instances.
// The WHERE clause prevents rejected attempts from extending a lock indefinitely.
async function throttle(name: string, max: number, seconds: number) {
  const key = digest("rate", name);
  const touched = await prisma.$executeRaw`
    INSERT INTO auth_rate_limits ("key", "count", expires_at)
    VALUES (${key}, 1, NOW() + ${seconds} * INTERVAL '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN auth_rate_limits.expires_at <= NOW()
                  THEN 1 ELSE auth_rate_limits."count" + 1 END,
      expires_at = CASE WHEN auth_rate_limits.expires_at <= NOW()
                     THEN EXCLUDED.expires_at ELSE auth_rate_limits.expires_at END
    WHERE auth_rate_limits.expires_at <= NOW() OR auth_rate_limits."count" < ${max}`;
  if (!touched) {
    throw new ApiError(429, "AUTH_RATE_LIMIT", "Terlalu banyak permintaan. Coba lagi nanti.");
  }
}

async function clientThrottle(req: NextRequest, action: "send" | "verify" | "google") {
  const send = action === "send";
  await throttle(action + "/all", send ? 120 : 600, 60);
  const ip = req.headers.get("x-real-ip");
  if (process.env.TRUST_PROXY_IP === "true" && ip && isIP(ip)) {
    await throttle(action + "/ip/" + ip, send ? 10 : 30, 60);
  }
}

async function deliverOtp(address: RequestOtp, code: string) {
  const url = process.env.OTP_WEBHOOK_URL;
  const secret = process.env.OTP_WEBHOOK_SECRET;
  if (!url || !secret || !URL.canParse(url) || new URL(url).protocol !== "https:") {
    throw new ApiError(503, "OTP_CONFIG", "Layanan pengiriman OTP belum dikonfigurasi.");
  }
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
      body: JSON.stringify({ ...address, code, expiresIn: otpSeconds }),
      redirect: "error", signal: AbortSignal.timeout(8000), cache: "no-store",
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error();
  } catch {
    throw new ApiError(502, "OTP_DELIVERY_FAILED", "Kode belum terkirim. Coba lagi nanti.");
  }
}

function otpDigest(id: string, code: string, dev: boolean) {
  return digest("otp", (dev ? "local/" : "live/") + id + "/" + code);
}

export async function requestOtp(req: NextRequest, address: RequestOtp) {
  await clientThrottle(req, "send");
  const target = address.channel + "/" + address.destination;
  await throttle("resend/" + target, 1, 60);
  await throttle("target/" + target, 5, 900);

  const dev = allowDevOtp(req);
  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const challenge = {
    id, codeHash: otpDigest(id, code, dev),
    expiresAt: new Date(Date.now() + otpSeconds * 1000),
  };
  await prisma.otpChallenge.upsert({
    where: { channel_destination: address },
    update: { ...challenge, attempts: 0, createdAt: new Date() },
    create: { ...address, ...challenge },
  });
  if (!dev) {
    try {
      await deliverOtp(address, code);
    } catch (error) {
      await prisma.otpChallenge.deleteMany({ where: { id } });
      throw error;
    }
  }
  return { challengeId: id, expiresIn: otpSeconds, ...(dev ? { devCode: code } : {}) };
}

export async function verifyOtp(req: NextRequest, input: VerifyOtp) {
  await clientThrottle(req, "verify");
  const id = input.challengeId;
  const submitted = otpDigest(id, input.code, allowDevOtp(req));
  const response = await prisma.$transaction(async tx => {
    // Reserve the attempt first. Invalid guesses return null, allowing the
    // transaction to commit the increment. A successful code is deleted once.
    const result = await tx.otpChallenge.updateMany({
      where: { id, attempts: { lt: 5 }, expiresAt: { gt: new Date() } },
      data: { attempts: { increment: 1 } },
    });
    if (!result.count) return null;
    const entry = await tx.otpChallenge.findUniqueOrThrow({ where: { id } });
    if (!timingSafeEqual(Buffer.from(submitted), Buffer.from(entry.codeHash))) return null;
    await tx.otpChallenge.delete({ where: { id } });

    const identity = entry.channel === "email"
      ? { email: entry.destination }
      : { phoneWa: entry.destination };
    const user = await tx.user.upsert({
      where: identity,
      update: {},
      create: { ...identity, name: input.name ?? "Pengendara" },
      select: { id: true },
    });
    return startSession(tx, user.id);
  });
  if (!response) throw new ApiError(401, "INVALID_OTP", "Kode salah atau sudah kedaluwarsa.");
  return response;
}

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), {
  timeoutDuration: 5000, cooldownDuration: 30_000,
});

export async function googleLogin(req: NextRequest, idToken: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new ApiError(503, "GOOGLE_CONFIG", "Login Google belum dikonfigurasi.");
  await clientThrottle(req, "google");
  let profile: z.infer<typeof googleProfile>;
  try {
    const { payload } = await jwtVerify(idToken, googleKeys, {
      algorithms: ["RS256"], issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId, requiredClaims: ["sub", "iat", "exp", "email", "email_verified"],
    });
    profile = googleProfile.parse(payload);
    if (profile.azp && profile.azp !== clientId) throw new Error();
  } catch {
    throw new ApiError(401, "INVALID_GOOGLE_TOKEN", "Identitas Google tidak dapat diverifikasi.");
  }
  return prisma.$transaction(async tx => {
    const { sub, email, name } = profile;
    const googleUser = await tx.user.findUnique({ where: { googleSub: sub }, select: { id: true } });
    if (googleUser) return startSession(tx, googleUser.id);

    // A verified third-party mailbox may have changed owners. Link by address
    // only when Google also hosts the mailbox, otherwise require email OTP.
    if (!email.endsWith("@gmail.com") && !profile.hd) {
      throw new ApiError(403, "EMAIL_OTP_REQUIRED", "Gunakan OTP email untuk alamat ini.");
    }
    const account = await tx.user.findUnique({ where: { email }, select: { id: true, googleSub: true } });
    if (account) {
      const linked = await tx.user.updateMany({
        where: { id: account.id, googleSub: null }, data: { googleSub: sub },
      });
      if (!linked.count) throw new ApiError(409, "GOOGLE_CONFLICT", "Akun Google tidak cocok.");
      return startSession(tx, account.id);
    }
    const user = await tx.user.create({
      data: { googleSub: sub, email, name: name || "Pengendara" }, select: { id: true },
    });
    return startSession(tx, user.id);
  });
}
