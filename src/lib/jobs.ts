import { flushAuthMail } from "@/lib/auth-email-queue";
import type { NotificationChannel, Prisma } from "@prisma/client";
import { maintenance } from "@/lib/health";
import { prisma, type Tx } from "@/lib/prisma";
import { deliver, enabledChannels, type Deliver } from "@/lib/delivery";
import { estimateWindow, schedule, threshold } from "@/lib/jobs-policy";
import { flushReminders } from "@/lib/jobs-outbox";

type Batch = { count: number; done: boolean; cursor?: string };
type Task = (tx: Tx, slot: Date, cursor: string | null) => Promise<Batch>;

// A short transaction owns one page, including its progress marker. Competing
// workers may resume the next page but cannot commit the same page twice.
async function runDue(name: string, slot: Date, task: Task) {
  let count = 0;
  for (;;) {
    const step = await prisma.$transaction(async tx => {
      const [lock] = await tx.$queryRaw<{ acquired: boolean }[]>
        `SELECT pg_try_advisory_xact_lock(713029, 17) AS acquired`;
      if (!lock.acquired) return null;
      const state = await tx.workerState.findUnique({ where: { name } });
      if (state?.through && state.through >= slot) return { done: true, count: 0 };
      const cursor = state?.runFor?.getTime() === +slot ? state.cursor : null;
      const page = await task(tx, slot, cursor);
      const progress = page.done ? { through: slot, cursor: null, runFor: null }
        : { runFor: slot, cursor: page.cursor ?? null };
      await tx.workerState.upsert({ where: { name }, create: { name, ...progress }, update: progress });
      return page;
    }, { timeout: 30_000 });
    if (!step) return { count, busy: true };
    count += step.count;
    if (step.done) return { count, busy: false };
  }
}

const estimate: Task = async (tx, day) => {
  // Use the same vehicle row locks as all odometer-changing API operations.
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM vehicles
    WHERE auto_estimate_enabled AND odometer_known AND NOT estimate_locked AND auto_estimate_through < ${day.toISOString().slice(0, 10)}::date
    ORDER BY auto_estimate_through, id LIMIT 32 FOR UPDATE`;
  if (!rows.length) return { done: true, count: 0 };
  const vehicles = await tx.vehicle.findMany({ where: { id: { in: rows.map(row => row.id) } } });
  let count = 0;
  for (const vehicle of vehicles) {
    if (!vehicle.odometerKnown || vehicle.estimateLocked) continue;
    const { dates, through } = estimateWindow(vehicle, day);
    const logs: Prisma.OdometerLogCreateManyInput[] = [];
    let reading = vehicle.currentOdometer;
    for (const loggedAt of dates) {
      if (!vehicle.dailyAvgKm.gt(0)) break;
      const next = reading.plus(vehicle.dailyAvgKm);
      if (next.gt("999999999.99")) {
        // Never wrap, truncate or block estimates for other riders.
        console.warn("ESTIMATE_ODOMETER_LIMIT");
        break;
      }
      reading = next;
      logs.push({
        vehicleId: vehicle.id, source: "auto_estimate", loggedAt,
        deltaKm: vehicle.dailyAvgKm, odometerValue: reading,
      });
    }
    await tx.vehicle.update({
      where: { id: vehicle.id, userId: vehicle.userId },
      data: {
        autoEstimateThrough: through,
        ...(logs.length && { currentOdometer: reading, isOdometerEstimated: true }),
      },
    });
    if (logs.length) count += (await tx.odometerLog.createMany({ data: logs })).count;
  }
  return { done: false, count };
};

function enqueue(now: Date): Task {
  return async (tx, day, cursor) => {
    const rows = await tx.vehicleComponent.findMany({
      where: { isActive: true, ...(cursor && { id: { gt: cursor } }) },
      orderBy: { id: "asc" }, take: 200,
      include: { vehicle: { include: { user: { select: {
        notificationChannels: true, email: true, phoneWa: true,
        pushSubscriptions: { take: 1, select: { id: true } },
      } } } } },
    });
    const data: Prisma.NotificationLogCreateManyInput[] = [];
    const date = day.toISOString().slice(0, 10);
    for (const c of rows) {
      const v = c.vehicle;
      const thresholdType = threshold(maintenance(v, c, date));
      if (!thresholdType) continue;
      for (const channel of v.user.notificationChannels) {
        const destination = channel === "web_push" ? v.user.pushSubscriptions.length :
          channel === "email" ? v.user.email : v.user.phoneWa;
        if (!destination) continue;
        data.push({
          userId: v.userId, vehicleId: v.id, vehicleComponentId: c.id,
          lastServiceRefDate: c.lastServiceDate, channel, thresholdType,
          createdAt: now, nextTryAt: now,
        });
      }
    }
    const count = data.length ? (await tx.notificationLog.createMany({ data, skipDuplicates: true })).count : 0;
    return { count, done: rows.length < 200, cursor: rows.at(-1)?.id };
  };
}

function cleanup(now: Date): Task {
  return async tx => {
    const where = { expiresAt: { lte: now } };
    const expired = await tx.handoverSession.updateMany({
      where: { ...where, status: { in: ["pending", "connected"] } },
      data: { status: "expired" },
    });
    await tx.idempotencyKey.deleteMany({ where });
    await tx.garageDraft.deleteMany({ where });
    await tx.garageOperation.deleteMany({ where: { OR: [
      { receiptUntil: { lte: now } }, { receiptUntil: null, expiresAt: { lte: now } },
    ] } });
    await tx.otpChallenge.deleteMany({ where });
    await tx.riderEmailChallenge.deleteMany({ where });
    await tx.riderIdentityClaim.deleteMany({ where });
    await tx.authRateLimit.deleteMany({ where });
    await tx.authSession.deleteMany({ where });
    await tx.integrationQuota.deleteMany({ where });
    return { count: expired.count, done: true };
  };
}

type Transport = { channels: NotificationChannel[]; send: Deliver };
export async function runJobs(
  now = new Date(),
  transport: Transport = { channels: enabledChannels(), send: deliver },
) {
  await flushAuthMail();
  const slots = schedule(now);
  const expired = await runDue("cleanup", slots.cleanup, cleanup(now));
  const estimates = await runDue("estimate", slots.estimate, estimate);
  const queued = slots.reminders && !estimates.busy
    ? await runDue("reminders", slots.reminders, enqueue(now)) : { count: 0, busy: false };
  const deliveries = slots.reminders && !estimates.busy && transport.channels.length
    ? await flushReminders(now, transport.channels, transport.send) : 0;
  return {
    expiredSessions: expired.count, estimatedDays: estimates.count, remindersQueued: queued.count,
    deliveriesProcessed: deliveries, busy: expired.busy || estimates.busy || queued.busy,
  };
}
