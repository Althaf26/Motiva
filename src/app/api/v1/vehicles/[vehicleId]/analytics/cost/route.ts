import { z } from 'zod'
import { route, ApiError } from '@/lib/api'
import { prisma } from '@/lib/prisma'
import { today } from '@/lib/health'
import { yearSchema, annualCost, yearBounds } from '@/lib/reports'

const query = z.object({year: yearSchema.optional()}).strict()

export const GET = route({query, pro:true}, async ({user, params, query}) => {
  const year = query.year ?? Number(today().slice(0,4))
  const bounds = yearBounds(year)
  const vehicle = await prisma.vehicle.findFirst({
    where: {id: params.vehicleId, userId: user.userId},
    select: {
      serviceRecords: {where: {serviceDate: bounds.serviceDate}, select:{serviceDate:true, totalCost:true}},
      odometerLogs: {where: {loggedAt: bounds.loggedAt}, select:{loggedAt:true, deltaKm:true}}
    }
  })
  if (!vehicle) throw new ApiError(404, 'VEHICLE_NOT_FOUND', 'Motor tidak ditemukan.')
  return annualCost(year, vehicle.serviceRecords, vehicle.odometerLogs)
})
