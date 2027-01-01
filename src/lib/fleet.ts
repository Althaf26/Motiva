import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { health, maintenance, shift, today, type HealthStatus } from '@/lib/health'

const integer = (min: number, max: number) => z.string().regex(/^(0|[1-9]\d{0,2})$/)
  .transform(Number).pipe(z.number().int().min(min).max(max))

export const fleetQuery = z.object({
  days: integer(0, 365).default(7),
  limit: integer(1, 100).default(10)
}).strict()

// One owner-scoped relational read. Select only the fields used by health() and the response.
export const fleetSelect = {
  id: true, nickname: true, currentOdometer: true, dailyAvgKm: true, odometerKnown: true, estimateLocked: true,
  components: {
    where: {isActive: true},
    select: {
      id: true, customName: true, lastServiceOdo: true, lastServiceDate: true,
      kmInterval: true, dayInterval: true, baseKmConfirmed: true, baseDateConfirmed: true, hasReplacement: true
    }
  }
} satisfies Prisma.VehicleSelect

type FleetVehicle = Prisma.VehicleGetPayload<{select: typeof fleetSelect}>
type Priority = {
  vehicleId: string, vehicleComponentId: string, customName: string,
  healthStatus: HealthStatus, effectiveLifePct: number, estimatedDueDate: string
}
const counts = (): Record<HealthStatus, number> => ({red:0, yellow:0, green:0})
const byLife = (a: Priority,b: Priority) =>
  a.effectiveLifePct - b.effectiveLifePct || a.estimatedDueDate.localeCompare(b.estimatedDueDate)
  || a.vehicleComponentId.localeCompare(b.vehicleComponentId)
const byDate = (a: Priority,b: Priority) =>
  a.estimatedDueDate.localeCompare(b.estimatedDueDate) || byLife(a,b)

// Keep the two lists bounded as we count all active parts.
function includeTop(rows: Priority[], item: Priority, limit: number, compare: typeof byLife) {
  if (rows.length === limit && compare(item,rows[limit-1]) >= 0) return
  let low = 0, high = rows.length
  while (low < high) {
    const mid = (high + low) >>> 1
    if (compare(item,rows[mid]) < 0) high = mid
    else low = mid + 1
  }
  rows.splice(low,0,item)
  if (rows.length > limit) rows.pop()
}

export function fleetOverview(fleet: FleetVehicle[], query: z.infer<typeof fleetQuery>, asOf=today()) {
  const dueThrough = shift(asOf,query.days)
  const priorities: Priority[] = [], upcoming: Priority[] = []
  const total = {vehicleCount:fleet.length, componentCount:0, counts:counts(), dueCount:0}
  const vehicles = fleet.map(v => {
    const tally = counts()
    let worst: Priority | undefined
    let nextDueDate: string | null = null
    let dueCount = 0
    for (const part of v.components) {
      total.componentCount++
      const measured = health(v,part,asOf)
      const assessed = v.odometerKnown === false || v.estimateLocked ? maintenance(v,part,asOf,measured) : null
      const effectiveLifePct = assessed ? assessed.effectiveLifePct : measured.effectiveLifePct
      const estimatedDueDate = assessed ? assessed.projectedDate ?? assessed.calendarDueDate : measured.estimatedDueDate
      if (effectiveLifePct === null || estimatedDueDate === null) continue
      const healthStatus: HealthStatus = effectiveLifePct <= 10 ? 'red' : effectiveLifePct <= 30 ? 'yellow' : 'green'
      const entry = {
        vehicleId:v.id, vehicleComponentId:part.id, customName:part.customName,
        healthStatus, effectiveLifePct, estimatedDueDate
      }
      total.counts[healthStatus]++
      tally[healthStatus]++
      if (!worst || byLife(entry,worst)<0) worst=entry
      if (!nextDueDate || estimatedDueDate<nextDueDate) nextDueDate=estimatedDueDate
      includeTop(priorities,entry,query.limit,byLife)
      if (estimatedDueDate<=dueThrough) {
        dueCount++
        total.dueCount++
        includeTop(upcoming,entry,query.limit,byDate)
      }
    }
    return {
      id:v.id, nickname:v.nickname, componentCount:v.components.length, counts:tally,
      healthStatus:worst?.healthStatus ?? null, nextDueDate, dueCount
    }
  })
  return {asOf, dueThrough, ...total, vehicles, priorities, upcoming}
}
