import { randomUUID } from "node:crypto";
import { Prisma, type NotificationChannel } from "@prisma/client";
import { type Deliver } from "@/lib/delivery";
import { maintenance } from "@/lib/health";
import { prisma } from "@/lib/prisma";
import { MAX_ATTEMPTS, retryAfter, schedule, threshold } from "@/lib/jobs-policy";

const LEASE_MS = 120_000;

// Do not hold a database transaction open across a provider call. An expired
// sending lease is automatically eligible again if the previous worker died.
async function claim(now: Date, channels: NotificationChannel[]) {
  return prisma.$transaction(async tx => {
    const [row] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM notification_logs
      WHERE state IN ('queued', 'sending') AND next_try_at <= ${now}
        AND channel::text IN (${Prisma.join(channels)})
      ORDER BY next_try_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`;
    if (!row) return null;
    return tx.notificationLog.update({
      where: { id: row.id },
      data: {
        state: "sending", claimToken: randomUUID(),
        nextTryAt: new Date(+now + LEASE_MS), attempts: { increment: 1 },
      },
      include: {
        vehicle: true, vehicleComponent: true,
        user: { select: { email: true, phoneWa: true, notificationChannels: true } },
      },
    });
  });
}

type Claimed = NonNullable<Awaited<ReturnType<typeof claim>>>;
async function processNotice(job: Claimed, clock: () => Date, send: Deliver) {
  const { id, claimToken, channel, user, vehicle: v, vehicleComponent: c } = job;
  const where = { id, claimToken, state: "sending" as const };
  const save = (data: Prisma.NotificationLogUpdateManyMutationInput) =>
    prisma.notificationLog.updateMany({ where, data }).then(result => result.count > 0);
  const finish = (state: "skipped" | "failed" | "sent", lastError: string | null) =>
    save({ state, lastError, claimToken: null, sentAt: state === "sent" ? clock() : null });
  const retry = () => {
    const nextTryAt = retryAfter(job.attempts, clock());
    return nextTryAt
      ? save({ state: "queued", nextTryAt, claimToken: null, lastError: "RETRY" })
      : finish("failed", "RETRIES_EXHAUSTED");
  };

  // Re-read live relations at each claim, rather than storing private addresses
  // or stale vehicle data in the outbox. Only notify for the exact current cycle.
  const day = schedule(clock()).reminders;
  if (!day || !c.isActive || v.userId !== job.userId || c.vehicleId !== v.id ||
      +job.lastServiceRefDate !== +c.lastServiceDate || !user.notificationChannels.includes(channel) ||
      threshold(maintenance(v, c, day.toISOString().slice(0, 10))) !== job.thresholdType) {
    return finish("skipped", "STALE_OR_DISABLED");
  }
  if (job.attempts > MAX_ATTEMPTS) return finish("failed", "RETRIES_EXHAUSTED");
  const title = {
    warning_30: "Jadwalkan pemeriksaan", critical_10: "Perlu perhatian", overdue: "Servis jatuh tempo",
  }[job.thresholdType];
  const notice = { id, title, body: `${v.nickname} · ${c.customName}. Periksa jadwal servis di Motiva.` };
  if (channel !== "web_push") {
    const to = channel === "email" ? user.email : user.phoneWa;
    if (!to) return finish("skipped", "NO_RECIPIENT");
    const result = await send(notice, { channel, to });
    if (result === "retry") return retry();
    return result === "accepted" ? finish("sent", null) : finish("failed", "REJECTED");
  }

  const devices = await prisma.pushSubscription.findMany({
    where: { userId: job.userId, id: { notIn: job.deliveredTo } },
    select: { id: true, endpoint: true, auth: true, p256dh: true },
  });
  let accepted = job.deliveredTo.length > 0;
  let transient = false;
  let rejected = false;
  for (const device of devices) {
    // Renew before each delivery. A previous owner cannot finish a reclaimed job.
    if (!await save({ nextTryAt: new Date(+clock() + LEASE_MS) })) return false;
    const result = await send({ ...notice, url: `/#reminder/${v.id}/${c.id}` }, { channel, subscription: device });
    if (result === "accepted") {
      if (!await save({ deliveredTo: { push: device.id } })) return false;
      accepted = true;
    } else if (result === "gone") {
      await prisma.pushSubscription.deleteMany({ where: { userId: job.userId, ...device } });
    } else if (result === "retry") {
      transient = true;
    } else {
      rejected = true;
    }
  }
  if (transient) return retry();
  if (accepted) return finish("sent", rejected ? "PARTIAL_REJECTION" : null);
  return rejected ? finish("failed", "REJECTED") : finish("skipped", "NO_SUBSCRIPTION");
}

export async function flushReminders(now: Date, channels: NotificationChannel[], send: Deliver) {
  if (!channels.length) return 0;
  const start = Date.now();
  const clock = () => new Date(+now + Date.now() - start);
  let processed = 0;
  // Bound each pass so a slow provider cannot monopolise the scheduler.
  while (processed < 100 && Date.now() - start < 20_000 && schedule(clock()).reminders) {
    const job = await claim(clock(), channels);
    if (!job) break;
    await processNotice(job, clock, send);
    processed++;
  }
  return processed;
}
