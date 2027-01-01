import { z } from 'zod'
import { lockOwner, lockVehicle } from './db'
import { ApiError } from './errors'
import { today } from './health'
import { odometerView } from './odometer-state'
import type { Tx } from './prisma'
import { queueVehicleReminders } from './jobs-notices'

const revision = z.number().int().nonnegative()
const vehicleId = z.string().uuid()

export const lifecycleInput = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('archive'), revision, wasActive: z.boolean(),
    activeReplacementId: vehicleId.optional(), primaryReplacementId: vehicleId.optional(),
  }).strict(),
  z.object({
    action: z.literal('restore'), revision, odometerValue: z.number().min(0).max(999999999.99)
      .refine(value => Math.round(value * 100) / 100 === value),
  }).strict(),
])

export async function changeVehicleLifecycle(
  tx: Tx, userId: string, id: string, input: z.infer<typeof lifecycleInput>,
) {
  await lockOwner(tx, userId)
  const vehicle = await lockVehicle(tx, userId, id, true)
  if (vehicle.lifecycleRevision !== input.revision || !!vehicle.archivedAt !== (input.action === 'restore'))
    throw new ApiError(409, 'VEHICLE_CHANGED', 'Status atau data motor berubah. Muat ulang dan tinjau kembali.')
  const now = new Date()
  const date = new Date(today(now))
  if (input.action === 'archive') {
    const candidates = await tx.vehicle.findMany({
      where: { userId, archivedAt: null, id: { not: id } }, select: { id: true },
    })
    for (const [required, choice] of [
      [input.wasActive, input.activeReplacementId], [vehicle.isPrimary, input.primaryReplacementId],
    ] as const) {
      const needed = required && candidates.length > 0
      if ((needed && !candidates.some(candidate => candidate.id === choice)) || (!needed && choice))
        throw new ApiError(409, 'REPLACEMENT_REQUIRED', 'Pilih motor pengganti yang masih tersedia.')
    }
    const archived = await tx.vehicle.update({
      where: { id, userId }, data: { archivedAt: now, isPrimary: false },
    })
    if (input.primaryReplacementId) await tx.vehicle.update({
      where: { id: input.primaryReplacementId, userId }, data: { isPrimary: true },
    })
    await tx.handoverSession.updateMany({
      where: { vehicleId: id, riderUserId: userId, status: 'connected' }, data: { status: 'revoked' },
    })
    return odometerView(archived)
  }

  const value = input.odometerValue
  const [service, component, provenReading] = await Promise.all([
    tx.serviceRecord.findFirst({
      where: { vehicleId: id, odometerAtService: { gt: value } }, select: { id: true },
    }),
    tx.vehicleComponent.findFirst({
      where: { vehicleId: id, lastServiceOdo: { gt: value },
        OR: [{ baseKmConfirmed: true }, { hasReplacement: true }] }, select: { id: true },
    }),
    vehicle.isOdometerEstimated ? tx.odometerLog.findFirst({
      where: { vehicleId: id, source: { in: ['manual', 'ocr', 'restore', 'service', 'workshop'] } },
      orderBy: [{ loggedAt: 'desc' }, { id: 'desc' }], select: { odometerValue: true },
    }) : null,
  ])
  if (service || component || provenReading?.odometerValue.gt(value) || (vehicle.odometerKnown && !vehicle.isOdometerEstimated &&
    vehicle.currentOdometer.gt(value)))
    throw new ApiError(409, 'RESTORE_ODOMETER_CONFLICT',
      'Pembacaan lebih rendah dari riwayat yang sah. Periksa meter dan riwayat sebelum memulihkan.')
  const restored = await tx.vehicle.update({
    where: { id, userId },
    data: {
      archivedAt: null, restoredAt: now, currentOdometer: value, odometerKnown: true,
      isOdometerEstimated: false, estimateLocked: true, autoEstimateEnabled: false, autoEstimateThrough: date,
      odometerLogs: { create: { source: 'restore', odometerValue: value, deltaKm: 0 } },
    },
  })
  await queueVehicleReminders(tx, id, now)
  return odometerView(restored)
}

export async function vehicleLifecycleHistory(tx: Tx, userId: string, id: string) {
  const { notificationLogs, ...vehicle } = await tx.vehicle.findFirstOrThrow({
    where: { id, userId },
    include: { notificationLogs: {
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50,
      select: { id: true, channel: true, state: true, createdAt: true, sentAt: true,
        vehicleComponent: { select: { customName: true } } },
    } },
  })
  return { vehicle: odometerView(vehicle), notificationLogs }
}
