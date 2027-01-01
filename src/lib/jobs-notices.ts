import { Prisma } from '@prisma/client'
import { maintenance, today } from './health'
import { threshold } from './jobs-policy'
import type { Tx } from './prisma'

export const reminderVehicle = {
  include: { user: { select: {
    notificationChannels: true, email: true, phoneWa: true,
    pushSubscriptions: { take: 1, select: { id: true } },
  } } },
} satisfies Prisma.VehicleDefaultArgs

const reminderPart = { include: { vehicle: reminderVehicle } } satisfies Prisma.VehicleComponentDefaultArgs
type Part = Prisma.VehicleComponentGetPayload<typeof reminderPart>

export function dueNotices(parts: Part[], date: string, now: Date) {
  const data: Prisma.NotificationLogCreateManyInput[] = []
  for (const part of parts) {
    const vehicle = part.vehicle
    if (vehicle.archivedAt) continue
    const thresholdType = threshold(maintenance(vehicle, part, date))
    if (!thresholdType) continue
    for (const channel of vehicle.user.notificationChannels) {
      const destination = channel === 'web_push' ? vehicle.user.pushSubscriptions.length :
        channel === 'email' ? vehicle.user.email : vehicle.user.phoneWa
      if (destination) data.push({
        userId: vehicle.userId, vehicleId: vehicle.id, vehicleComponentId: part.id,
        lastServiceRefDate: part.lastServiceDate, channel, thresholdType, createdAt: now, nextTryAt: now,
      })
    }
  }
  return data
}

export async function queueVehicleReminders(tx: Tx, vehicleId: string, now: Date) {
  const parts = await tx.vehicleComponent.findMany({ where: { vehicleId, isActive: true }, ...reminderPart })
  const due = dueNotices(parts, today(now), now)
  for (const row of due) {
    // Reuse the original cycle and preserve delivery evidence, including partial push successes.
    await tx.notificationLog.updateMany({
      where: { vehicleComponentId: row.vehicleComponentId, channel: row.channel,
        thresholdType: row.thresholdType, lastServiceRefDate: row.lastServiceRefDate,
        OR: [{ state: 'queued' }, { state: 'sending' },
          { state: 'skipped', lastError: 'STALE_OR_DISABLED' }] },
      data: { state: 'queued', claimToken: null, nextTryAt: now, lastError: null },
    })
  }
  if (due.length) await tx.notificationLog.createMany({ data: due, skipDuplicates: true })
}
