import { requireOdometer } from './odometer-state'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { ApiError } from '@/lib/errors'
import { lockVehicle } from '@/lib/db'
import { today } from '@/lib/health'

const rupiah = z.number().int().nonnegative().safe()
const item = z.object({
  vehicleComponentId: z.string().uuid().toLowerCase(),
  action: z.enum(['replace', 'inspect', 'clean', 'adjust']),
  partBrand: z.string().trim().max(100).refine(s => !s.includes('\0'), 'Teks tidak valid.').optional(),
  itemCost: rupiah.optional()
}).strict()

export const serviceSchema = z.object({
  serviceDate: z.string().date().refine(
    day => day >= '0001-01-01' && day <= today(),
    'Tanggal servis tidak boleh melewati hari ini (WIB).'
  ),
  odometerAtService: z.number().min(0).max(999_999_999.99).refine(n => Math.round(n*100)/100===n, 'Gunakan paling banyak dua angka desimal.'),
  totalCost: rupiah,
  workshopNameSnapshot: z.string().trim().max(150).refine(s => !s.includes('\0'), 'Teks tidak valid.').optional(),
  notes: z.string().trim().max(4000).refine(s => !s.includes('\0'), 'Teks tidak valid.').optional(),
  items: z.array(item).min(1).max(200)
}).strict().superRefine((data, ctx) => {
  const seen = new Set<string>()
  data.items.forEach((i, index) => {
    const key = i.vehicleComponentId
    if (seen.has(key)) ctx.addIssue({
      code: z.ZodIssueCode.custom, path: ['items', index], message: 'Komponen sudah dipilih untuk servis ini.'
    })
    seen.add(key)
  })
})

type ServiceInput = z.infer<typeof serviceSchema>
type Tx = Prisma.TransactionClient
type ServiceRow = Prisma.ServiceRecordGetPayload<{include: {items: true}}>

function amount(value: bigint) {
  const n = Number(value)
  if (!Number.isSafeInteger(n)) throw new ApiError(500, 'UNSAFE_NUMBER', 'Nominal di luar batas presisi bilangan.')
  return n
}

export function serviceDto(record: ServiceRow) {
  const { writeOrder: _order, serviceDate, odometerAtService, totalCost, items, ...rest } = record
  return {
    ...rest, serviceDate: serviceDate.toISOString().slice(0, 10),
    odometerAtService: Number(odometerAtService), totalCost: amount(totalCost),
    items: items.map(i => ({...i, itemCost: amount(i.itemCost)}))
  }
}

/**
 * Called from write() for rider records and approved QR handovers. The workshop
 * identity comes from the authorized session, never from the rider's input.
 */
export async function createService(
  tx: Tx, userId: string, vehicleId: string, data: ServiceInput,
  workshop?: {id: string; name: string}
) {
  const vehicle = await lockVehicle(tx, userId, vehicleId)
  requireOdometer(vehicle)
  const ids = [...new Set(data.items.map(i => i.vehicleComponentId))]
  const components = await tx.vehicleComponent.findMany({
    where: { id: { in: ids }, vehicleId, vehicle: { userId }, isActive: true },
    select: { id: true, customName: true }
  })
  const names = new Map(components.map(c => [c.id, c.customName]))
  if (!ids.every(id => names.has(id))) {
    throw new ApiError(422, 'INVALID_COMPONENT', 'Pilih komponen aktif milik motor ini.')
  }

  const serviceDate = new Date(data.serviceDate + 'T00:00:00Z')
  const odometerAtService = new Prisma.Decimal(data.odometerAtService)
  const record = await tx.serviceRecord.create({
    data: {
      vehicle: {connect: {id: vehicleId, userId}},
      ...(workshop && {workshop: {connect: {id: workshop.id}}}),
      workshopNameSnapshot: workshop?.name || data.workshopNameSnapshot || null,
      isVerifiedPartner: Boolean(workshop),
      serviceDate, odometerAtService, totalCost: BigInt(data.totalCost), notes: data.notes || null,
      items: {
        create: data.items.map(i => ({
          vehicleComponentId: i.vehicleComponentId,
          componentNameSnapshot: names.get(i.vehicleComponentId)!,
          action: i.action, partBrand: i.partBrand || null, itemCost: BigInt(i.itemCost ?? 0)
        }))
      }
    },
    include: {items: true}
  })

  const replacements = data.items.filter(i => i.action === 'replace').map(i => i.vehicleComponentId)
  if (replacements.length) {
    await tx.vehicleComponent.updateMany({
      where: {
        vehicleId, vehicle: {userId}, id: {in: replacements}, isActive: true,
        lastServiceDate: {lte: serviceDate}, lastServiceOdo: {lte: odometerAtService}
      },
      data: {hasReplacement: true, lastServiceDate: serviceDate, lastServiceOdo: odometerAtService}
    })
  }

  const deltaKm = odometerAtService.minus(vehicle.currentOdometer)
  if (deltaKm.gt(0)) {
    await tx.vehicle.update({
      where: {id: vehicleId, userId},
      data: {
        currentOdometer: {increment: deltaKm}, isOdometerEstimated: false,
        autoEstimateThrough: new Date(today()),
        odometerLogs: {create: {
          odometerValue: odometerAtService, deltaKm, source: workshop ? 'workshop' : 'service'
        }}
      }
    })
  } else if (deltaKm.isZero() && data.serviceDate === today() && vehicle.isOdometerEstimated) {
    await tx.vehicle.update({
      where: {id: vehicleId, userId},
      data: {
        isOdometerEstimated: false, autoEstimateThrough: new Date(today()),
        odometerLogs: {create: {odometerValue: odometerAtService, deltaKm: 0, source: workshop ? 'workshop' : 'service'}}
      }
    })
  }
  return serviceDto(record)
}

type Replacement = {serviceDate: Date; odometerAtService: Prisma.Decimal}

/** Compare the two coordinates as a pair. Never combine a date and an odometer from different records. */
export function replayReplacements(base: Replacement, writes: Replacement[]) {
  return writes.reduce((current, next) =>
    next.serviceDate >= current.serviceDate && next.odometerAtService.gte(current.odometerAtService)
      ? next : current, base)
}

export async function deleteService(tx: Tx, userId: string, vehicleId: string, recordId: string) {
  await lockVehicle(tx, userId, vehicleId)
  const where = {id: recordId, vehicleId, vehicle: {userId}}
  const record = await tx.serviceRecord.findFirst({
    where,
    select: {items: {where: {action: 'replace'}, select: {vehicleComponentId: true}}}
  })
  if (!record) throw new ApiError(404, 'SERVICE_NOT_FOUND', 'Catatan servis tidak ditemukan.')
  await tx.serviceRecord.delete({where})
  const ids = record.items.flatMap(i => i.vehicleComponentId ? [i.vehicleComponentId] : [])
  if (ids.length) {
    const affected = await tx.vehicleComponent.findMany({
      where: {id: {in: ids}, vehicleId, vehicle: {userId}},
      select: {
        id: true, baseServiceOdo: true, baseServiceDate: true,
        serviceItems: {
          where: {action: 'replace', serviceRecord: {vehicleId, vehicle: {userId}}},
          orderBy: {serviceRecord: {writeOrder: 'asc'}},
          select: {serviceRecord: {select: {serviceDate: true, odometerAtService: true}}}
        }
      }
    })
    for (const c of affected) {
      const base = {serviceDate: c.baseServiceDate, odometerAtService: c.baseServiceOdo}
      const latest = replayReplacements(
        base,
        c.serviceItems.map(i => i.serviceRecord)
      )
      await tx.vehicleComponent.update({
        where: {id: c.id, vehicleId, vehicle: {userId}},
        data: {hasReplacement: latest !== base, lastServiceOdo: latest.odometerAtService, lastServiceDate: latest.serviceDate}
      })
    }
  }
  // A recorded reading remains evidence of mileage, even when the invoice was removed.
  return {id: recordId}
}
