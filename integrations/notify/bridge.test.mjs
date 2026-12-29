import { strict as assert } from "node:assert";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { bodyLimit, createBridge, settings } from "./bridge.mjs";

const env = {
  OTP_WEBHOOK_SECRET: randomBytes(32).toString("hex"),
  NOTIFICATION_WEBHOOK_SECRET: randomBytes(32).toString("hex"),
  RESEND_API_KEY: "fake-mail-key", RESEND_FROM: "Motiva <mock@example.invalid>",
  WA_ACCESS_TOKEN: "fake-wa-token", WA_PHONE_NUMBER_ID: "123456789",
  WA_GRAPH_VERSION: "v26.0", WA_OTP_TEMPLATE: "motiva_auth", WA_REMINDER_TEMPLATE: "motiva_reminder",
  WA_TEMPLATE_LANGUAGE: "id",
};
const config = settings(env);
const clock = () => 1800000000;
const ok = () => Response.json({ id: "mock-email-id", messages: [{ id: "mock-wa-id" }] });
const otp = { channel: "email", destination: "rider@example.invalid", code: "003456", expiresIn: 300 };
const notice = {
  id: randomUUID(), title: "Jadwalkan pemeriksaan",
  body: "Motor A · Oli mesin. Periksa jadwal servis di Motiva.",
  channel: "whatsapp", to: "+6281234567890",
};
function login(data = otp) {
  return ["/otp", new Headers({
    "Content-Type": "application/json", Authorization: "Bearer " + config.otpSecret,
  }), Buffer.from(JSON.stringify(data))];
}
function reminder(data = notice, time = clock()) {
  const raw = Buffer.from(JSON.stringify(data));
  const signature = createHmac("sha256", config.reminderSecret).update(time + ".").update(raw).digest("hex");
  return ["/reminders", new Headers({
    "Content-Type": "application/json", "X-Motiva-Timestamp": String(time),
    "X-Motiva-Signature": "sha256=" + signature, "Idempotency-Key": data.id,
  }), raw];
}
function setup(t, response = ok, database = ":memory:") {
  const calls = [];
  const bridge = createBridge({
    config, database, clock,
    fetcher: async (url, options) => {
      calls.push({ url, ...options, data: JSON.parse(options.body) });
      return response();
    },
  });
  if (t) t.after(bridge.close);
  return { ...bridge, calls };
}

test("refuses missing providers, reused secrets or invalid WA endpoint parameters", () => {
  assert.throws(() => settings({ ...env, WA_PHONE_NUMBER_ID: "../invalid" }));
  assert.throws(() => settings({ ...env, OTP_WEBHOOK_SECRET: config.reminderSecret }));
  assert.throws(() => settings({ ...env, WA_GRAPH_VERSION: "latest" }));
  assert.throws(() => settings({ OTP_WEBHOOK_SECRET: config.otpSecret, NOTIFICATION_WEBHOOK_SECRET: config.reminderSecret }));
});

test("credentials, signature over exact bytes, freshness and request schema are checked before dispatch", async t => {
  const { dispatch, calls } = setup(t);
  const auth = login();
  auth[1].set("Authorization", "Bearer " + config.reminderSecret);
  assert.equal(await dispatch(...auth), 401);
  const tampered = reminder();
  tampered[2] = Buffer.concat([tampered[2], Buffer.from(" ")]);
  assert.equal(await dispatch(...tampered), 401);
  assert.equal(await dispatch(...reminder(notice, clock() - 301)), 401);
  assert.equal(await dispatch(...reminder(notice, clock() + 301)), 401);
  const mismatch = reminder();
  mismatch[1].set("Idempotency-Key", randomUUID());
  assert.equal(await dispatch(...mismatch), 409);
  assert.equal(await dispatch(...login({ ...otp, code: 123456 })), 422);
  assert.equal(await dispatch(...login({ ...otp, destination: "a@example.invalid,evil@example.invalid" })), 422);
  assert.equal(await dispatch(...reminder({ ...notice, title: "bad\nheader" })), 422);
  assert.equal(await dispatch("/otp", login()[1], Buffer.alloc(bodyLimit + 1)), 413);
  assert.equal(await dispatch("/otp", login()[1], Buffer.from("{")), 400);
  assert.equal(calls.length, 0);
});

test("Resend receives plain text, fixed origin and separate reminder idempotency key", async t => {
  const { dispatch, calls } = setup(t);
  assert.equal(await dispatch(...login()), 202);
  assert.equal(await dispatch(...reminder({ ...notice, channel: "email", to: otp.destination })), 202);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].headers.Authorization, "Bearer " + env.RESEND_API_KEY);
  assert.equal(calls[0].redirect, "error");
  assert.deepEqual(calls[0].data.to, [otp.destination]);
  assert.match(calls[0].data.text, /003456/);
  assert.equal(calls[1].headers["Idempotency-Key"], "motiva-reminder/" + notice.id);
  assert.equal(calls[1].data.text, notice.body);
  assert.equal(calls[1].data.html, undefined);
});

test("WhatsApp sends copy-code authentication and a two-parameter utility template", async t => {
  const { dispatch, calls } = setup(t);
  assert.equal(await dispatch(...login({ ...otp, channel: "whatsapp", destination: notice.to })), 202);
  assert.equal(await dispatch(...reminder()), 202);
  const wa = calls[0];
  assert.equal(wa.url, "https://graph.facebook.com/v26.0/123456789/messages");
  assert.equal(wa.headers.Authorization, "Bearer " + env.WA_ACCESS_TOKEN);
  assert.equal(wa.data.to, notice.to.slice(1));
  assert.equal(wa.data.template.name, env.WA_OTP_TEMPLATE);
  assert.equal(wa.data.template.language.code, "id");
  assert.equal(wa.data.template.components[0].parameters[0].text, otp.code);
  assert.equal(wa.data.template.components[1].sub_type, "url");
  assert.equal(wa.data.template.components[1].parameters[0].text, otp.code);
  assert.equal(calls[1].data.template.name, env.WA_REMINDER_TEMPLATE);
  assert.deepEqual(calls[1].data.template.components[0].parameters.map(item => item.text), [notice.title, notice.body]);
});

test("transient failure releases reminder for retry, concurrent and completed duplicates do not send again", async t => {
  let n = 0;
  const { dispatch, calls } = setup(t, () => n++ === 0 ? new Response("", { status: 429 }) : ok());
  assert.equal(await dispatch(...reminder()), 503);
  const simultaneous = await Promise.all([dispatch(...reminder()), dispatch(...reminder())]);
  assert.deepEqual(simultaneous.sort(), [202, 425]);
  assert.equal(await dispatch(...reminder()), 200);
  assert.equal(await dispatch(...reminder({ ...notice, body: "Changed content" })), 409);
  assert.equal(calls.length, 2);
});

test("successful reminder survives restart with no second provider call", async () => {
  const dir = mkdtempSync(join(tmpdir(), "motiva-bridge-"));
  const file = join(dir, "test.sqlite");
  try {
    const first = setup(null, ok, file);
    try { assert.equal(await first.dispatch(...reminder()), 202); } finally { first.close(); }
    const second = setup(null, ok, file);
    try {
      assert.equal(await second.dispatch(...reminder()), 200);
      assert.equal(second.calls.length, 0);
    } finally { second.close(); }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("provider errors never expose provider data", async t => {
  assert.equal(await setup(t, () => { throw new Error("provider details"); }).dispatch(...login()), 502);
  assert.equal(await setup(t, () => new Response("", { status: 400 })).dispatch(...login()), 422);
  assert.equal(await setup(t, () => Response.json({})).dispatch(...login()), 502);
});
