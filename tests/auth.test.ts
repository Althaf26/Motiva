import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { accessIdentity, allowDevOtp, assertAuthOrigin, digest, signAccess } from "@/lib/auth-credentials";
import { googleProfile, preferencesInput, pushInput, requestOtpInput, verifyOtpInput } from "@/lib/auth-input";

const request = (url: string, headers: Record<string, string> = {}) => ({
  url, headers: new Headers(headers),
});

// Node runs each test file in its own process. Do not depend on real secrets.
const env: NodeJS.Dict<string> = process.env;
env.JWT_SECRET = randomBytes(32).toString("base64url");
env.APP_URL = "http://localhost:3000";
env.NODE_ENV = "test";
env.OTP_DEV_MODE = "true";

test("OTP destinations canonicalize before cooldown and account lookup", () => {
  for (const value of ["0812 1234-5678", "6281212345678", "+62 812 1234 5678"]) {
    assert.equal(requestOtpInput.parse({ channel: "whatsapp", destination: value }).destination, "+6281212345678");
  }
  assert.equal(requestOtpInput.parse({ channel: "email", destination: " User@Example.org " }).destination, "user@example.org");
  assert.equal(requestOtpInput.safeParse({ channel: "whatsapp", destination: "itu" }).success, false);
  assert.equal(requestOtpInput.safeParse({ channel: "email", destination: "u@ex.org", role: "super_admin" }).success, false);
  assert.ok(verifyOtpInput.safeParse({ challengeId: randomUUID(), code: "001234" }).success);
  assert.equal(verifyOtpInput.safeParse({ challengeId: randomUUID(), code: 123456 }).success, false);
});

test("development OTP requires explicit opt-in, local requests and nonproduction", () => {
  const local = request("http://localhost:3000/api/v1/auth/otp/request", { host: "localhost:3000" });
  assert.ok(allowDevOtp(local));
  assert.equal(allowDevOtp(request("https://motiva.example")), false);
  assert.equal(allowDevOtp(request(local.url, { "x-forwarded-for": "192.0.2.5" })), false);
  assert.equal(allowDevOtp(request(local.url, { host: "motiva.example" })), false);
  try {
    env.NODE_ENV = "production";
    assert.equal(allowDevOtp(local), false);
    env.NODE_ENV = "test";
    env.OTP_DEV_MODE = "false";
    assert.equal(allowDevOtp(local), false);
  } finally {
    env.NODE_ENV = "test";
    env.OTP_DEV_MODE = "true";
  }
});

test("cookie endpoints reject mismatched origins and cross-site requests", () => {
  const url = "http://localhost:3000/api/v1/auth/refresh";
  assert.doesNotThrow(() => assertAuthOrigin(request(url, { origin: "http://localhost:3000" })));
  assert.throws(() => assertAuthOrigin(request(url, { origin: "https://other.example" })));
  assert.throws(() => assertAuthOrigin(request(url, { "sec-fetch-site": "cross-site" })));
});

test("access credentials identify the session and user and require a valid signature", async () => {
  const sub = randomUUID(), sid = randomUUID();
  const token = await signAccess(sub, sid);
  assert.deepEqual(await accessIdentity("Bearer " + token), { sub, sid });
  await assert.rejects(accessIdentity(null));
  await assert.rejects(accessIdentity("Basic " + token));
  const [head, payload] = token.split(".");
  await assert.rejects(accessIdentity("Bearer " + head + "." + payload + ".bogussignature"));
  assert.notEqual(digest("refresh", "same"), digest("otp", "same"));
});

test("notification endpoints are restricted to known push providers and bound to validated keys", () => {
  const keys = {
    p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  };
  const endpoint = "https://fcm.googleapis.com/fcm/send/example";
  assert.ok(pushInput.safeParse({ endpoint, keys, expirationTime: null }).success);
  for (const value of ["invalid", "http://fcm.googleapis.com/a", "https://localhost/a", "https://fcm.googleapis.com.evil.invalid/a", "https://user@fcm.googleapis.com/a", "https://fcm.googleapis.com:8080/a"]) {
    assert.equal(pushInput.safeParse({ endpoint: value, keys }).success, false);
  }
  assert.equal(pushInput.safeParse({ endpoint, keys: { ...keys, auth: "x" } }).success, false);
  assert.deepEqual(preferencesInput.parse({ notificationChannels: ["email", "email"] }), { notificationChannels: ["email"] });
  assert.equal(preferencesInput.safeParse({ notificationChannels: ["sms"] }).success, false);
});

test("Google profile must include verified mailbox and subject", () => {
  const payload = { email: "user@example.org", sub: "123456", email_verified: true };
  assert.ok(googleProfile.safeParse(payload).success);
  assert.equal(googleProfile.safeParse({ ...payload, email_verified: false }).success, false);
  assert.equal(googleProfile.safeParse({ ...payload, sub: "" }).success, false);
});
