import { createHmac, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export const bodyLimit = 16_384;
const oneDay = 86_400;
const signatureTtl = 300;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const email = /^[^\s,;<>@"\\]+@[^\s,;<>@"\\]+\.[a-zA-Z]{2,}$/;
const whatsapp = /^\+[1-9]\d{7,14}$/;
const safeText = (value, max) => typeof value === "string" && value.length <= max &&
  value.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(value);
const hmac = (secret, data) => createHmac("sha256", secret).update(data).digest("hex");

function same(left, right) {
  const a = Buffer.from(left || "");
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function settings(env) {
  const otpSecret = env.OTP_WEBHOOK_SECRET;
  const reminderSecret = env.NOTIFICATION_WEBHOOK_SECRET;
  const secret = value => typeof value === "string" && /^[!-~]{32,512}$/.test(value);
  if (!secret(otpSecret) || !secret(reminderSecret) || otpSecret === reminderSecret) {
    throw new Error("Set distinct webhook secrets of at least 32 printable characters.");
  }
  const config = { otpSecret, reminderSecret };
  if (env.RESEND_API_KEY || env.RESEND_FROM) {
    if (!safeText(env.RESEND_API_KEY, 512) || !safeText(env.RESEND_FROM, 255)) {
      throw new Error("Incomplete Resend credentials.");
    }
    config.mail = { key: env.RESEND_API_KEY, from: env.RESEND_FROM };
  }
  if (env.WA_ACCESS_TOKEN || env.WA_PHONE_NUMBER_ID) {
    const { WA_ACCESS_TOKEN: token, WA_PHONE_NUMBER_ID: phone, WA_GRAPH_VERSION: version,
      WA_OTP_TEMPLATE: otp, WA_REMINDER_TEMPLATE: reminder, WA_TEMPLATE_LANGUAGE: lang } = env;
    if (!safeText(token, 4096) || !/^\d{5,32}$/.test(phone || "") ||
        !/^v\d{1,3}\.\d{1,2}$/.test(version || "") || !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(lang || "") ||
        ![otp, reminder].every(value => /^[a-z0-9_]{1,128}$/.test(value || "")) || otp === reminder) {
      throw new Error("Incomplete WhatsApp settings.");
    }
    config.wa = { token, phone, version, otp, reminder, lang };
  }
  if (!config.wa && !config.mail) throw new Error("Configure a delivery provider.");
  const keys = [otpSecret, reminderSecret, config.mail?.key, config.wa?.token].filter(Boolean);
  if (new Set(keys).size !== keys.length) throw new Error("Use distinct credentials.");
  return config;
}

function validInput(value, otp) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const names = otp ? ["channel", "destination", "code", "expiresIn"] : ["id", "title", "body", "channel", "to"];
  if (Object.keys(value).length !== names.length || !names.every(name => Object.hasOwn(value, name))) return false;
  const recipient = otp ? value.destination : value.to;
  if (!safeText(recipient, 255)) return false;
  if (value.channel === "email" ? !email.test(recipient) :
      (value.channel !== "whatsapp" || !whatsapp.test(recipient))) return false;
  if (otp) return typeof value.code === "string" && /^\d{6}$/.test(value.code) && value.expiresIn === 300;
  return typeof value.id === "string" && uuid.test(value.id) &&
    safeText(value.title, 120) && safeText(value.body, 800);
}

function providerRequest(config, message, otp) {
  const to = otp ? message.destination : message.to;
  if (message.channel === "email") {
    if (!config.mail) return null;
    const { key, from } = config.mail;
    const subject = otp ? "Kode masuk Motiva" : "Motiva · " + message.title;
    const text = otp ? "Kode masuk Motiva Anda " + message.code +
      ". Kode berlaku selama 5 menit. Jangan bagikan kode ini kepada siapa pun." : message.body;
    return {
      url: "https://api.resend.com/emails",
      headers: {
        Authorization: "Bearer " + key,
        ...(!otp && { "Idempotency-Key": "motiva-reminder/" + message.id }),
      },
      payload: { from, to: [to], subject, text },
    };
  }
  if (!config.wa) return null;
  const { token, phone, version, otp: loginTemplate, reminder, lang } = config.wa;
  const text = value => ({ type: "text", text: value.trim().replace(/\s+/g, " ") });
  const components = otp ? [
    { type: "body", parameters: [text(message.code)] },
    { type: "button", sub_type: "url", index: "0", parameters: [text(message.code)] },
  ] : [{ type: "body", parameters: [text(message.title), text(message.body)] }];
  return {
    url: "https://graph.facebook.com/" + version + "/" + phone + "/messages",
    headers: { Authorization: "Bearer " + token },
    payload: {
      messaging_product: "whatsapp", recipient_type: "individual", to: to.slice(1), type: "template",
      template: { name: otp ? loginTemplate : reminder, language: { code: lang }, components },
    },
  };
}

async function send(request, channel, fetcher) {
  try {
    const response = await fetcher(request.url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(6000),
      headers: { ...request.headers, "Content-Type": "application/json" },
      body: JSON.stringify(request.payload),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if ([408, 409, 425, 429].includes(response.status) || response.status >= 500) return 503;
      return 422;
    }
    const result = await response.json();
    const receipt = channel === "email" ? result?.id : result?.messages?.[0]?.id;
    return typeof receipt === "string" && receipt.length > 0 ? 202 : 502;
  } catch {
    // Never include outbound credentials, recipient or provider errors in responses or logs.
    return 502;
  }
}

export function createBridge({ config, database, fetcher = fetch, clock = () => Math.floor(Date.now() / 1000) }) {
  const db = new DatabaseSync(database);
  db.exec(`
    PRAGMA busy_timeout = 500;
    CREATE TABLE IF NOT EXISTS receipts (
      id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_receipts_expires ON receipts(expires);
  `);
  const prune = db.prepare("DELETE FROM receipts WHERE expires <= ?");
  const insert = db.prepare("INSERT INTO receipts (id,fingerprint,expires) VALUES (?,?,?) ON CONFLICT DO NOTHING");
  const read = db.prepare("SELECT fingerprint, accepted FROM receipts WHERE id = ?");
  const done = db.prepare("UPDATE receipts SET accepted = 1, expires = ? WHERE id = ? AND fingerprint = ?");
  const release = db.prepare("DELETE FROM receipts WHERE id = ? AND fingerprint = ? AND accepted = 0");

  // Returns a deliberately minimal HTTP status only. No provider payloads leave the bridge.
  async function dispatch(path, headers, raw) {
    const otp = path === "/otp";
    if (!otp && path !== "/reminders") return 404;
    if (raw.byteLength > bodyLimit) return 413;
    if (!/^application\/json(?:\s*;|$)/i.test(headers.get("content-type") || "")) return 415;
    const now = clock();
    if (otp) {
      if (!same(headers.get("authorization"), "Bearer " + config.otpSecret)) return 401;
    } else {
      const timestamp = headers.get("x-motiva-timestamp");
      if (!/^\d{10}$/.test(timestamp || "") || Math.abs(now - Number(timestamp)) > signatureTtl) return 401;
      const mac = createHmac("sha256", config.reminderSecret).update(timestamp + ".").update(raw).digest("hex");
      if (!same(headers.get("x-motiva-signature"), "sha256=" + mac)) return 401;
    }
    let message;
    try {
      message = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
    } catch {
      return 400;
    }
    if (!validInput(message, otp)) return 422;
    if (!otp && message.id !== headers.get("idempotency-key")) return 409;
    const request = providerRequest(config, message, otp);
    if (!request) return 422;
    if (otp) return send(request, message.channel, fetcher);

    // Lock only the notification ID. Never persist any message or recipient data.
    const fingerprint = hmac(config.reminderSecret, raw);
    const id = message.id;
    prune.run(now);
    if (!insert.run(id, fingerprint, now + 30).changes) {
      const previous = read.get(id);
      if (!previous) return 503;
      if (previous.fingerprint !== fingerprint) return 409;
      return previous.accepted ? 200 : 425;
    }
    const status = await send(request, message.channel, fetcher);
    if (status === 202) done.run(clock() + 7 * oneDay, id, fingerprint);
    else release.run(id, fingerprint);
    return status;
  }
  return { dispatch, close: () => db.close() };
}
