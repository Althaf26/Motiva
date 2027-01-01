import { createHmac, randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError } from "@/lib/errors";

const issuer = "motiva";
const audience = "motiva-api";
export const accessSeconds = 15 * 60;
export const sessionSeconds = 30 * 86400;
export const otpSeconds = 5 * 60;
const accessClaims = z.object({ sub: z.string().uuid(), sid: z.string().uuid() });

export function unauthorized() {
  return new ApiError(401, "UNAUTHORIZED", "Sesi tidak valid atau sudah berakhir. Silakan masuk lagi.");
}

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value || Buffer.byteLength(value) < 32) {
    throw new ApiError(503, "AUTH_CONFIG", "Kunci autentikasi belum dikonfigurasi.");
  }
  return Buffer.from(value);
}

// Key separation keeps a short, low-entropy OTP untestable with a database dump alone.
export function authKey(purpose: string) {
  return createHmac("sha256", secret()).update("motiva/v1/" + purpose).digest();
}
export function digest(purpose: "refresh" | "otp" | "rate" | "email-challenge" | "email-browser" | "email-credential" | "claim-browser" | "claim-proof" | "claim-otp", value: string) {
  return createHmac("sha256", authKey(purpose)).update(value).digest("hex");
}

export function signAccess(userId: string, sessionId: string) {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
    .setIssuer(issuer).setAudience(audience).setJti(randomUUID())
    .setSubject(userId).setIssuedAt().setExpirationTime(accessSeconds + "s")
    .sign(authKey("access"));
}

export async function accessIdentity(authorization: string | null) {
  const bearer = authorization?.match(/^Bearer ([\w.-]{1,4096})$/i);
  if (!bearer) throw unauthorized();
  const signingKey = authKey("access");
  try {
    const { payload } = await jwtVerify(bearer[1], signingKey, {
      algorithms: ["HS256"], issuer, audience, typ: "at+jwt",
      requiredClaims: ["exp", "iat", "sub", "sid", "jti"], maxTokenAge: accessSeconds,
    });
    return accessClaims.parse(payload);
  } catch {
    throw unauthorized();
  }
}

function loopback(url: string) {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

type OriginRequest = Pick<NextRequest, "headers" | "url">;
export function allowDevOtp(req: OriginRequest) {
  const host = req.headers.get("host");
  return process.env.OTP_DEV_MODE === "true" &&
    (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") &&
    loopback(req.url) && (!host || loopback("http://" + host)) &&
    (!process.env.APP_URL || loopback(process.env.APP_URL)) &&
    !["forwarded", "x-forwarded-for", "x-real-ip"].some(header => {
      const value = req.headers.get(header);
      return value !== null && !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(value);
    });
}

export function assertAuthOrigin(req: OriginRequest) {
  const origin = req.headers.get("origin");
  const target = process.env.APP_URL ?? req.url;
  if ((origin && origin !== new URL(target).origin) ||
      req.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "UNTRUSTED_ORIGIN", "Permintaan masuk harus berasal dari aplikasi Motiva.");
  }
}
