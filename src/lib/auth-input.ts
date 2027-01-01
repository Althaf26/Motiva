import { z } from "zod";

export const emailInput = z.string().trim().email().max(255).toLowerCase();
export const whatsappInput = z.string().trim().max(30)
  .transform(value => value.replace(/[\s()-]/g, "").replace(/^0/, "+62").replace(/^62/, "+62"))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, "Nomor WhatsApp tidak valid."));

export const requestOtpInput = z.discriminatedUnion("channel", [
  z.object({ channel: z.literal("email"), destination: emailInput }).strict(),
  z.object({ channel: z.literal("whatsapp"), destination: whatsappInput }).strict(),
]);
export const verifyOtpInput = z.object({
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{6}$/),
  name: z.string().trim().min(1).max(120).optional(),
}).strict();

export const googleInput = z.object({ idToken: z.string().min(16).max(8192) }).strict();
export const googleProfile = z.object({
  sub: z.string().min(1).max(255),
  email: emailInput,
  email_verified: z.literal(true),
  hd: z.string().min(1).optional(),
  name: z.string().trim().max(120).optional(),
  azp: z.string().optional(),
  nonce: z.string().optional(),
});
export const preferencesInput = z.object({
  notificationChannels: z.array(z.enum(["web_push", "email", "whatsapp"])).max(3)
    .transform(list => [...new Set(list)]),
}).strict();

// A push endpoint will later be called by a server-side worker. Never accept
// arbitrary HTTPS origins; extend this list only for known push providers.
export const pushEndpoint = z.string().max(2048).url().refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      url.hash || url.pathname === "/") return false;
  return ["fcm.googleapis.com", "updates.push.services.mozilla.com",
    "push.services.mozilla.com", "web.push.apple.com"].includes(url.hostname)
    || url.hostname.endsWith(".push.apple.com")
    || url.hostname.endsWith(".notify.windows.com")
    || url.hostname.endsWith(".push.services.mozilla.com");
}, "Layanan push tidak didukung.");

function base64Key(size: number) {
  return z.string().max(128).regex(/^[\w-]+={0,2}$/).refine(value => {
    const bytes = Buffer.from(value, "base64url");
    return bytes.length === size && bytes.toString("base64url") === value.replace(/=+$/, "");
  }, "Kunci langganan push tidak valid.");
}
export const pushInput = z.object({
  endpoint: pushEndpoint,
  expirationTime: z.number().nonnegative().nullable().optional(),
  keys: z.object({
    p256dh: base64Key(65).refine(value => Buffer.from(value, "base64url")[0] === 4),
    auth: base64Key(16),
  }).strict(),
}).strict();
export const unsubscribeInput = pushInput.pick({ endpoint: true });
