import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as requestCode } from "@/app/api/v1/auth/otp/request/route";
import { POST as verifyCode } from "@/app/api/v1/auth/otp/verify/route";
import { POST as refresh } from "@/app/api/v1/auth/refresh/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { POST as revoke } from "@/app/api/v1/auth/session/revoke/route";
import { GET as profile } from "@/app/api/v1/me/route";
import { PATCH as preferences } from "@/app/api/v1/me/preferences/route";
import { POST as subscribe, DELETE as unsubscribe } from "@/app/api/v1/me/push-subscriptions/route";
import { digest } from "@/lib/auth-credentials";
import { prisma } from "@/lib/prisma";

const origin = "http://localhost:3000";
type Credentials = { accessToken?: string; cookie?: string };

async function call(handler: typeof requestCode, path: string, body?: unknown, auth: Credentials = {}) {
  const headers = new Headers({ "content-type": "application/json", origin, host: "localhost:3000" });
  if (auth.accessToken) headers.set("authorization", "Bearer " + auth.accessToken);
  if (auth.cookie) headers.set("cookie", auth.cookie);
  const method = handler === profile ? "GET" : handler === preferences ? "PATCH"
    : handler === unsubscribe ? "DELETE" : "POST";
  const request = new NextRequest(origin + "/api/v1/" + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(request, { params: Promise.resolve({}) });
  const payload = await res.json();
  const cookieHeader = res.headers.get("set-cookie") || "";
  return {
    status: res.status, data: payload.data, errorCode: payload.error?.code,
    cookieHeader, cookie: cookieHeader.split(";")[0],
  };
}

test("OTP and refresh are single-use, profile is scoped, and logout immediately revokes access", async t => {
  assert.equal(process.env.NODE_ENV, "test");
  assert.equal(process.env.OTP_DEV_MODE, "true");
  assert.equal(process.env.APP_URL, origin);
  delete process.env.OTP_WEBHOOK_URL;
  delete process.env.OTP_WEBHOOK_SECRET;
  const issuedTo: string[] = [];
  t.after(async () => {
    try {
      await prisma.otpChallenge.deleteMany({ where: { destination: { in: issuedTo } } });
      await prisma.user.deleteMany({ where: { email: { in: issuedTo } } });
      const keys = issuedTo.flatMap(email => ["resend", "target"].map(
        prefix => digest("rate", prefix + "/email/" + email),
      ));
      await prisma.authRateLimit.deleteMany({ where: { key: { in: keys } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  async function issue() {
    const destination = "motiva-" + randomUUID() + "@example.invalid";
    issuedTo.push(destination);
    const body = { channel: "email", destination };
    const res = await call(requestCode, "auth/otp/request", body);
    assert.equal(res.status, 200, res.errorCode);
    assert.match(res.data.devCode, /^\d{6}$/);
    return { body, verify: { challengeId: res.data.challengeId, code: res.data.devCode } };
  }

  const first = await issue();
  assert.equal((await call(requestCode, "auth/otp/request", first.body)).status, 429);
  const logins = await Promise.all([1, 2].map(() =>
    call(verifyCode, "auth/otp/verify", { ...first.verify, name: "Test Motiva" })));
  assert.deepEqual(logins.map(r => r.status).sort(), [200, 401]);
  const login = logins.find(r => r.status === 200)!;
  assert.match(login.cookieHeader, /HttpOnly/i);
  assert.match(login.cookieHeader, /SameSite=Strict/i);
  assert.match(login.cookieHeader, /Path=\/api\/v1\/auth/i);
  const rider = { accessToken: login.data.accessToken };
  assert.equal((await call(profile, "me")).status, 401);
  const me = await call(profile, "me", undefined, rider);
  assert.equal(me.status, 200);
  assert.equal(me.data.email, first.body.destination);
  assert.equal(me.data.name, "Test Motiva");
  assert.equal(me.data.role, "rider");
  assert.deepEqual(me.data.vehicles, []);
  assert.equal("passwordHash" in me.data || "authSessions" in me.data || "googleSub" in me.data, false);

  assert.equal((await call(preferences, "me/preferences", { notificationChannels: ["whatsapp"] }, rider)).status, 422);
  const prefs = await call(preferences, "me/preferences", { notificationChannels: ["email"] }, rider);
  assert.deepEqual(prefs.data.notificationChannels, ["email"]);
  const endpoint = "https://fcm.googleapis.com/fcm/send/test-" + randomUUID();
  const keys = {
    auth: randomBytes(16).toString("base64url"),
    p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString("base64url"),
  };
  const subscription = await call(subscribe, "me/push-subscriptions", { endpoint, keys }, rider);
  assert.equal(subscription.status, 201);
  const retry = await call(subscribe, "me/push-subscriptions", { endpoint, keys }, rider);
  assert.equal(retry.data.id, subscription.data.id);

  const second = await issue();
  const other = await call(verifyCode, "auth/otp/verify", second.verify);
  const stranger = { accessToken: other.data.accessToken };
  assert.equal((await call(subscribe, "me/push-subscriptions", { endpoint, keys }, stranger)).status, 409);
  await call(unsubscribe, "me/push-subscriptions", { endpoint }, stranger);
  assert.equal((await call(profile, "me", undefined, rider)).data.pushSubscriptionCount, 1);
  await call(unsubscribe, "me/push-subscriptions", { endpoint }, rider);
  assert.equal((await call(profile, "me", undefined, rider)).data.pushSubscriptionCount, 0);

  const rotations = await Promise.all([1, 2].map(() => call(refresh, "auth/refresh", {}, login)));
  assert.deepEqual(rotations.map(r => r.status).sort(), [200, 401]);
  const rotated = rotations.find(r => r.status === 200)!;
  assert.notEqual(rotated.cookie, login.cookie);
  const newAccess = { accessToken: rotated.data.accessToken };
  assert.equal((await call(profile, "me", undefined, newAccess)).status, 200);
  assert.equal((await call(revoke, "auth/session/revoke", {}, rotated)).status, 401);
  const replacement = await call(refresh, "auth/refresh", {}, other);
  assert.equal(replacement.status, 200);
  for (const response of await Promise.all([1, 2].map(() => call(revoke, "auth/session/revoke", {}, {
    accessToken: rider.accessToken, cookie: replacement.cookie,
  })))) {
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, { loggedOut: true });
    assert.equal(response.cookieHeader, "");
  }
  assert.equal((await call(refresh, "auth/refresh", {}, replacement)).status, 200);
  assert.equal((await call(logout, "auth/logout", {}, rotated)).status, 200);
  assert.equal((await call(refresh, "auth/refresh", {}, rotated)).status, 401);
  assert.equal((await call(profile, "me", undefined, rider)).status, 401);
  assert.equal((await call(profile, "me", undefined, newAccess)).status, 401);
  assert.equal((await call(profile, "me", undefined, stranger)).status, 200);
  assert.equal((await call(logout, "auth/logout", {}, stranger)).status, 200);
  assert.equal((await call(profile, "me", undefined, stranger)).status, 401);

  const third = await issue();
  const badCode = third.verify.code === "000000" ? "123456" : "000000";
  for (let n = 0; n < 5; n++) {
    assert.equal((await call(verifyCode, "auth/otp/verify", { ...third.verify, code: badCode })).status, 401);
  }
  assert.equal((await call(verifyCode, "auth/otp/verify", third.verify)).status, 401);
  const fourth = await issue();
  await prisma.otpChallenge.update({
    where: { id: fourth.verify.challengeId }, data: { expiresAt: new Date(0) },
  });
  assert.equal((await call(verifyCode, "auth/otp/verify", fourth.verify)).status, 401);

  // Exercise the real delivery branch against an in-process stub only.
  const original = globalThis.fetch;
  const secret = randomBytes(32).toString("base64url");
  const address = "gateway-" + randomUUID() + "@example.invalid";
  const rejected = "failure-" + randomUUID() + "@example.invalid";
  issuedTo.push(address, rejected);
  let code = "";
  try {
    process.env.OTP_DEV_MODE = "false";
    process.env.OTP_WEBHOOK_URL = "https://gateway.invalid/send";
    process.env.OTP_WEBHOOK_SECRET = secret;
    globalThis.fetch = async (url, init) => {
      assert.equal(url, process.env.OTP_WEBHOOK_URL);
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + secret);
      const message = JSON.parse(String(init?.body));
      if (message.destination === rejected) return new Response("", { status: 503 });
      assert.equal(message.destination, address);
      assert.equal(message.channel, "email");
      code = message.code;
      return new Response("", { status: 202 });
    };
    const delivered = await call(requestCode, "auth/otp/request", { channel: "email", destination: address });
    assert.equal(delivered.status, 200);
    assert.equal("devCode" in delivered.data, false);
    assert.match(code, /^\d{6}$/);
    const accepted = await call(verifyCode, "auth/otp/verify", { challengeId: delivered.data.challengeId, code });
    assert.equal(accepted.status, 200);
    const failed = await call(requestCode, "auth/otp/request", { channel: "email", destination: rejected });
    assert.equal(failed.status, 502);
    assert.equal(await prisma.otpChallenge.count({ where: { destination: rejected } }), 0);
  } finally {
    globalThis.fetch = original;
    process.env.OTP_DEV_MODE = "true";
    delete process.env.OTP_WEBHOOK_URL;
    delete process.env.OTP_WEBHOOK_SECRET;
  }
});
