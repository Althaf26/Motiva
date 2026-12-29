import { route, ApiError } from '@/lib/api'
import { write } from '@/lib/db'
import { prisma } from '@/lib/prisma'
import { createTrip, tripSchema, tripSummary } from '@/lib/trips'

export const GET = route({}, async ({user, params}) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: {id: params.vehicleId, userId: user.userId},
    select: {trips: {orderBy: [{startedAt:'desc'}, {id:'asc'}], select: tripSummary}}
  })
  if (!vehicle) throw new ApiError(404, 'VEHICLE_NOT_FOUND', 'Motor tidak ditemukan.')
  return vehicle.trips
})

export const POST = route({body: tripSchema, status: 201}, async ({req, user, params, body}) =>
  write({req, userId: user.userId, body}, tx => createTrip(tx, user.userId, params.vehicleId, body))
)
