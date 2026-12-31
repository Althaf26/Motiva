import { randomBytes } from "node:crypto";
import type { Prisma, SubscriptionTier, UserRole } from "@prisma/client";
import type { NextRequest } from "next/server";
import { ok } from "@/lib/api";
import { prisma, type Tx } from "@/lib/prisma";
import {
  accessIdentity, accessSeconds, digest, sessionSeconds, signAccess, unauthorized,
} from "@/lib/auth-credentials";

export type AuthUser = {
  userId: string;
  sessionId: string;
  role: UserRole;
  subscriptionTier: SubscriptionTier;
  subscriptionExpiresAt: Date | null;
};

export const publicProfile = {
  id: true, name: true, email: true, phoneWa: true, avatarUrl: true, role: true,
  subscriptionTier: true, subscriptionExpiresAt: true, notificationChannels: true,
} satisfies Prisma.UserSelect;

export async function authenticate(req: NextRequest): Promise<AuthUser> {
  const { sub, sid } = await accessIdentity(req.headers.get("authorization"));
  const session = await prisma.authSession.findFirst({
    where: { id: sid, userId: sub, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { user: { select: {
      role: true, subscriptionTier: true, subscriptionExpiresAt: true,
    } } },
  });
  if (!session) throw unauthorized();
  return { userId: sub, sessionId: sid, ...session.user };
}

const cookieName = "motiva_refresh";
function cookieOptions(maxAge: number) {
  return {
    httpOnly: true, sameSite: "strict" as const, path: "/api/v1/auth", maxAge,
    secure: process.env.NODE_ENV === "production" || process.env.APP_URL?.startsWith("https:") === true,
  };
}

function newRefresh() {
  const token = randomBytes(32).toString("base64url");
  return { token, refreshHash: digest("refresh", token) };
}
function refreshDigest(req: NextRequest) {
  const token = req.cookies.get(cookieName)?.value;
  return token && /^[\w-]{43}$/.test(token) ? digest("refresh", token) : null;
}

type Session = Prisma.AuthSessionGetPayload<{ include: { user: { select: typeof publicProfile } } }>;
async function sessionResponse(session: Session, token: string, onboarding?: string | null) {
  const accessToken = await signAccess(session.userId, session.id);
  const remaining = Math.floor((session.expiresAt.getTime() - Date.now()) / 1000);
  if (remaining < 1) throw unauthorized();
  const res = ok({ accessToken, expiresIn: Math.min(accessSeconds, remaining), user: session.user, ...(onboarding !== undefined && { onboarding }) });
  res.cookies.set(cookieName, token, cookieOptions(remaining));
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

/** Call inside the same transaction that verifies a code and creates the user. */
export async function startSession(tx: Tx, userId: string, onboarding?: string | null) {
  const { token, refreshHash } = newRefresh();
  const session = await tx.authSession.create({
    data: { userId, refreshHash, expiresAt: new Date(Date.now() + sessionSeconds * 1000) },
    include: { user: { select: publicProfile } },
  });
  return sessionResponse(session, token, onboarding);
}

export async function activeCookieAccount(req: NextRequest, tx: Tx) {
  const refreshHash = refreshDigest(req);
  if (!refreshHash) return undefined;
  const current = await tx.authSession.findFirst({
    where: { refreshHash, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { userId: true },
  });
  return current?.userId;
}

export async function rotateSession(req: NextRequest) {
  const previous = refreshDigest(req);
  if (!previous) throw unauthorized();
  const { token, refreshHash } = newRefresh();
  return prisma.$transaction(async tx => {
    // Compare-and-swap. Concurrent submissions of a cookie can only succeed once.
    const update = await tx.authSession.updateMany({
      where: { refreshHash: previous, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { refreshHash },
    });
    if (!update.count) throw unauthorized();
    const session = await tx.authSession.findUniqueOrThrow({
      where: { refreshHash }, include: { user: { select: publicProfile } },
    });
    return sessionResponse(session, token);
  });
}

export async function logout(req: NextRequest) {
  const refreshHash = refreshDigest(req);
  if (refreshHash) {
    await prisma.authSession.updateMany({
      where: { refreshHash, revokedAt: null }, data: { revokedAt: new Date() },
    });
  } else if (req.headers.has("authorization")) {
    const { sub, sid } = await accessIdentity(req.headers.get("authorization"));
    await prisma.authSession.updateMany({
      where: { id: sid, userId: sub, revokedAt: null }, data: { revokedAt: new Date() },
    });
  }
  const res = ok({ loggedOut: true });
  res.cookies.set(cookieName, "", cookieOptions(0));
  return res;
}

export async function revokeOriginSession(req: NextRequest) {
  const { sub, sid } = await accessIdentity(req.headers.get("authorization"));
  const now = new Date();
  await prisma.$transaction(async tx => {
    const owner = { id: sid, userId: sub };
    const updated = await tx.authSession.updateMany({
      where: { ...owner, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now },
    });
    if (updated.count) return;
    const inactive = await tx.authSession.findFirst({
      where: { ...owner, OR: [{ revokedAt: { not: null } }, { expiresAt: { lte: now } }] },
      select: { id: true },
    });
    if (!inactive) throw unauthorized();
  });
  return ok({ loggedOut: true });
}
