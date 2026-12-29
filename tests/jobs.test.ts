import assert from "node:assert/strict";
import { test } from "node:test";
import { createHmac } from "node:crypto";
import webpush from "web-push";
import { estimateWindow, retryAfter, schedule, threshold } from "@/lib/jobs-policy";
import { classifyResponse, deliver, enabledChannels } from "@/lib/delivery";

test("WIB slots are date labels independent of server zone", () => {
  const before = schedule(new Date("2026-12-31T17:29:59.999Z"));
  assert.deepEqual(before.estimate, new Date("2026-12-31"));
  assert.deepEqual(before.cleanup, new Date("2026-12-31T17:25:00Z"));
  const after = schedule(new Date("2026-12-31T17:30:00.000Z"));
  assert.deepEqual(after.estimate, new Date("2027-01-01"));
  assert.equal(schedule(new Date("2027-01-01T00:59:59Z")).reminders, null);
  assert.deepEqual(schedule(new Date("2027-01-01T01:00:00Z")).reminders, new Date("2027-01-01"));
  assert.equal(schedule(new Date("2027-01-01T17:00:00Z")).reminders, null);
});

test("catch-up respects ISO weekdays, skipped days, disabled mode and a completed cursor", () => {
  const v = {
    autoEstimateEnabled: true,
    autoEstimateThrough: new Date("2026-12-18"),
    autoEstimateDays: [7, 1, 1],
  };
  const target = new Date("2026-12-22");
  const batch = estimateWindow(v, target);
  assert.deepEqual(batch.dates.map(d => d.toISOString()), [
    "2026-12-19T17:30:00.000Z", "2026-12-20T17:30:00.000Z",
  ]);
  assert.deepEqual(batch.through, target);
  assert.deepEqual(estimateWindow({ ...v, autoEstimateThrough: batch.through }, target).dates, []);
  assert.deepEqual(estimateWindow({ ...v, autoEstimateEnabled: false }, target).dates, []);
  assert.deepEqual(estimateWindow(v, new Date("2026-01-15")).through, v.autoEstimateThrough);
});

test("catch-up is bounded, resumes without gaps, and covers leap day", () => {
  const v = {
    autoEstimateEnabled: true,
    autoEstimateThrough: new Date("2023-12-31"),
    autoEstimateDays: [1, 2, 3, 4, 5, 6, 7],
  };
  const target = new Date("2025-01-02");
  const first = estimateWindow(v, target);
  assert.equal(first.dates.length, 366);
  const second = estimateWindow({ ...v, autoEstimateThrough: first.through }, target);
  assert.equal(second.dates.length, 2);
  assert.equal(+second.dates[0] - +first.dates.at(-1)!, 86_400_000);
});

test("reminders choose the current threshold only", () => {
  assert.equal(threshold({status:"scheduled", effectiveLifePct:31}), null);
  assert.equal(threshold({status:"unknown", effectiveLifePct:null}), null);
  assert.equal(threshold({status:"soon", effectiveLifePct:30}), "warning_30");
  assert.equal(threshold({status:"soon", effectiveLifePct:10}), "critical_10");
  assert.equal(threshold({status:"due", effectiveLifePct:0}), "overdue");
  assert.equal(threshold({status:"overdue", effectiveLifePct:0}), "overdue");
});

test("transient delivery retries with a bounded backoff, exhausted delivery stops", () => {
  const now = new Date(0);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(n => +retryAfter(n, now)! / 60_000), [1, 2, 4, 8, 16, 32, 60]);
  assert.equal(retryAfter(8, now), null);
  assert.equal(classifyResponse(410, true), "gone");
  assert.equal(classifyResponse(404, false), "rejected");
  assert.equal(classifyResponse(429, true), "retry");
  assert.equal(classifyResponse(503, false), "retry");
  assert.equal(classifyResponse(202, false), "accepted");
});

test("notification transports require opt-in and complete channel settings", () => {
  const env = {
    VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "key", VAPID_SUBJECT: "mailto:ops@example.org",
    NOTIFICATION_WEBHOOK_URL: "http://example.org", NOTIFICATION_WEBHOOK_SECRET: "s".repeat(32),
  };
  assert.deepEqual(enabledChannels(env), []);
  const active = { ...env, NOTIFICATION_DELIVERY_ENABLED: "true" };
  assert.deepEqual(enabledChannels(active), ["web_push"]);
  assert.deepEqual(enabledChannels({ ...active, NOTIFICATION_WEBHOOK_URL: "https://example.org" }),
    ["web_push", "email", "whatsapp"]);
});

test("signed HTTPS uses stable idempotency keys, push rechecks endpoints, no network", async t => {
  const initial = process.env;
  t.after(() => { process.env = initial; });
  const secret = "test-notification-adapter-secret-key";
  process.env = {
    ...initial, NOTIFICATION_DELIVERY_ENABLED: "true",
    VAPID_PUBLIC_KEY: "test", VAPID_PRIVATE_KEY: "test", VAPID_SUBJECT: "mailto:a@example.org",
    NOTIFICATION_WEBHOOK_URL: "https://example.invalid/mail", NOTIFICATION_WEBHOOK_SECRET: secret,
  };
  const notice = { id: "329fd66f-aad7-40a5-b1fb-d0526bbb82d3", title: "Jadwal", body: "Servis" };
  let request: RequestInit | undefined;
  t.mock.method(globalThis, "fetch", async (_url: unknown, options: RequestInit) => {
    request = options;
    return new Response(null, { status: 202 });
  });
  const push = t.mock.method(webpush, "sendNotification", async () => {
    throw { statusCode: 410 };
  });
  const target = { channel: "email" as const, to: "rider@example.org" };
  assert.equal(await deliver(notice, target), "accepted");
  assert.equal(request?.redirect, "error");
  const headers = new Headers(request?.headers);
  const ts = headers.get("X-Motiva-Timestamp");
  assert.equal(headers.get("Idempotency-Key"), notice.id);
  assert.deepEqual(JSON.parse(String(request?.body)), { ...notice, ...target });
  const signature = createHmac("sha256", secret).update(ts + "." + request!.body).digest("hex");
  assert.equal(headers.get("X-Motiva-Signature"), "sha256=" + signature);
  const subscription = {
    endpoint: "https://example.invalid/push",
    auth: Buffer.alloc(16).toString("base64url"), p256dh: Buffer.alloc(65, 4).toString("base64url"),
  };
  assert.equal(await deliver(notice, { channel: "web_push", subscription }), "rejected");
  assert.equal(push.mock.callCount(), 0);
  subscription.endpoint = "https://fcm.googleapis.com/fake";
  assert.equal(await deliver(notice, { channel: "web_push", subscription }), "gone");
  assert.equal(push.mock.callCount(), 1);
});
