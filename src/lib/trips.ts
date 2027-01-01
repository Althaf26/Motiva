import { requireOdometer } from './odometer-state'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { ApiError } from '@/lib/errors'
import { lockVehicle } from '@/lib/db'
import { wearFor } from '@/lib/health'

const lineString = z.object({
  type: z.literal('LineString'),
  coordinates: z.array(z.tuple([
    z.number().finite().min(-180).max(180),
    z.number().finite().min(-90).max(90)
  ])).min(2).max(10_000)
}).strict()

const instant = z.string().datetime({offset: true})
  .refine(v => Number.isFinite(Date.parse(v)) && v.slice(0,4) !== '0000', 'Waktu perjalanan tidak valid.')

export const tripSchema = z.object({
  title: z.string().trim().max(120).refine(s => !s.includes('\0'), 'Teks tidak valid.').optional(),
  distanceKm: z.number().min(0.01).max(999_999.99).refine(n => Math.round(n*100)/100===n, 'Gunakan paling banyak dua angka desimal.'),
  durationSec: z.number().int().positive().max(2_147_483_647),
  topSpeedKmh: z.number().min(0).max(9999.9).optional().nullable(),
  routeGeojson: lineString.optional().nullable(),
  startedAt: instant.optional(),
  endedAt: instant.optional()
}).strict().superRefine((d, ctx) => {
  const {startedAt, endedAt} = tripTimes(d)
  if (!(startedAt < endedAt) || +endedAt - +startedAt < d.durationSec * 1000 - 999 ||
      startedAt.getUTCFullYear() < 1) {
    ctx.addIssue({code: 'custom', path: ['durationSec'], message: 'Durasi tidak sesuai dengan waktu mulai dan selesai.'})
  }
  if (+endedAt > Date.now() + 60_000) {
    ctx.addIssue({code:'custom', path:['endedAt'], message:'Waktu selesai perjalanan melewati waktu sekarang.'})
  }
  if (d.distanceKm * 3600 / d.durationSec > 9999.9) {
    ctx.addIssue({code:'custom', path:['distanceKm'], message:'Periksa kembali jarak dan durasi perjalanan.'})
  }
})

export function tripTimes(input: {durationSec: number; startedAt?: string; endedAt?: string}, now = Date.now()) {
  const ms = input.durationSec * 1000
  const end = input.endedAt ? Date.parse(input.endedAt) :
    input.startedAt ? Date.parse(input.startedAt) + ms : now
  return {
    startedAt: new Date(input.startedAt ? Date.parse(input.startedAt) : end - ms),
    endedAt: new Date(end)
  }
}

// Coordinates go to the authenticated detail endpoint only. The response stored
// for idempotency and the trip history omit this potentially sensitive geometry.
export const tripSummary = {
  id: true, vehicleId: true, title: true, distanceKm: true, durationSec: true,
  startedAt: true, endedAt: true, avgSpeedKmh: true, topSpeedKmh: true,
  wearSnapshotJson: true, createdAt: true
} satisfies Prisma.TripSelect

export async function createTrip(
  tx: Prisma.TransactionClient, userId: string, vehicleId: string, data: z.infer<typeof tripSchema>
) {
  const vehicle = await lockVehicle(tx, userId, vehicleId)
  requireOdometer(vehicle)
  const distanceKm = new Prisma.Decimal(data.distanceKm)
  const odometerValue = vehicle.currentOdometer.plus(distanceKm)
  if (odometerValue.gt('999999999.99')) {
    throw new ApiError(422, 'ODOMETER_OVERFLOW', 'Jarak melebihi kapasitas odometer.')
  }
  const components = await tx.vehicleComponent.findMany({
    where: {vehicleId, vehicle: {userId}, isActive: true},
    orderBy: [{customName: 'asc'}, {id: 'asc'}]
  })
  const result = await tx.trip.create({
    data: {
      vehicle: {connect: {id: vehicleId, userId}}, title: data.title || null,
      distanceKm, durationSec: data.durationSec, ...tripTimes(data),
      routeGeojson: data.routeGeojson ?? Prisma.DbNull,
      topSpeedKmh: data.topSpeedKmh ?? null,
      avgSpeedKmh: distanceKm.mul(3600).div(data.durationSec).toDecimalPlaces(1),
      wearSnapshotJson: wearFor(components, data.distanceKm).map(item => ({...item}))
    },
    select: tripSummary
  })
  await tx.vehicle.update({
    where: {id: vehicleId, userId},
    data: {
      currentOdometer: {increment: distanceKm},
      odometerLogs: {create: {source:'trip', deltaKm: distanceKm, odometerValue}}
    }
  })
  return result
}
