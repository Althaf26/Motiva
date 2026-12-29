import { createHmac } from "node:crypto";
import type { NotificationChannel, PushSubscription } from "@prisma/client";
import webpush from "web-push";
import { pushInput } from "@/lib/auth-input";

type Reminder = { id: string; title: string; body: string; url?: string };
type Target = { channel: "email" | "whatsapp"; to: string }
  | { channel: "web_push"; subscription: Pick<PushSubscription, "endpoint" | "auth" | "p256dh"> };
export type DeliveryResult = "accepted" | "gone" | "retry" | "rejected";
export type Deliver = (notice: Reminder, target: Target) => Promise<DeliveryResult>;

export function enabledChannels(env: Readonly<Record<string, string | undefined>> = process.env): NotificationChannel[] {
  if (env.NOTIFICATION_DELIVERY_ENABLED !== "true") return [];
  const channels: NotificationChannel[] = [];
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT) {
    channels.push("web_push");
  }
  const url = env.NOTIFICATION_WEBHOOK_URL;
  if (url && URL.canParse(url) && new URL(url).protocol === "https:" &&
      (env.NOTIFICATION_WEBHOOK_SECRET?.length ?? 0) >= 32) {
    channels.push("email", "whatsapp");
  }
  return channels;
}

export function signReminder(body: string, timestamp: string, secret: string) {
  return "sha256=" + createHmac("sha256", secret).update(timestamp + "." + body).digest("hex");
}

export function classifyResponse(status: number, push: boolean): DeliveryResult {
  if (status >= 200 && status < 300) return "accepted";
  if (push && (status === 404 || status === 410)) return "gone";
  if ([408, 425, 429].includes(status) || status >= 500) return "retry";
  return "rejected";
}

// Only provider acceptance is observable here. Never persist or print raw
// provider errors: those can contain signed endpoints and recipient details.
export const deliver: Deliver = async (notice, target) => {
  if (!enabledChannels().includes(target.channel)) return "retry";
  if (target.channel === "web_push") {
    const { endpoint, p256dh, auth } = target.subscription;
    const subscription = pushInput.safeParse({ endpoint, keys: { p256dh, auth } });
    if (!subscription.success) return "rejected";
    try {
      const payload = JSON.stringify({
        title: notice.title, body: notice.body, tag: "motiva-" + notice.id, url: notice.url ?? "/",
      });
      const result = await webpush.sendNotification(subscription.data, payload, {
        vapidDetails: {
          subject: process.env.VAPID_SUBJECT!,
          publicKey: process.env.VAPID_PUBLIC_KEY!,
          privateKey: process.env.VAPID_PRIVATE_KEY!,
        },
        topic: notice.id.replaceAll("-", ""),
        TTL: 3600,
        timeout: 8_000,
      });
      return classifyResponse(result.statusCode, true);
    } catch (error) {
      const status = (error as { statusCode?: number })?.statusCode;
      return status ? classifyResponse(status, true) : "retry";
    }
  }
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({ ...notice, channel: target.channel, to: target.to });
  try {
    const response = await fetch(process.env.NOTIFICATION_WEBHOOK_URL!, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": notice.id,
        "X-Motiva-Timestamp": timestamp,
        "X-Motiva-Signature": signReminder(body, timestamp, process.env.NOTIFICATION_WEBHOOK_SECRET!),
      },
      body,
    });
    await response.body?.cancel().catch(() => undefined);
    return classifyResponse(response.status, false);
  } catch {
    return "retry";
  }
};
