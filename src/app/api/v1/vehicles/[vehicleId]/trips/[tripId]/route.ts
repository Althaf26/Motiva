import { route, ApiError } from '@/lib/api'
import { lockVehicle, write } from '@/lib/db'
import { prisma } from '@/lib/prisma'

export const GET = route({}, async ({user, params}) => {
  const trip = await prisma.trip.findFirst({
    where: {id: params.tripId, vehicleId: params.vehicleId, vehicle: {userId: user.userId}}
  })
  if (!trip) throw new ApiError(404, 'TRIP_NOT_FOUND', 'Perjalanan tidak ditemukan.')
  return trip
})

export const DELETE = route({}, async ({req, user, params}) => {
  const {userId} = user
  const {vehicleId, tripId} = params
  return write({req, userId, body:{}}, async tx => {
    await lockVehicle(tx, userId, vehicleId)
    const {count} = await tx.trip.deleteMany({where: {id: tripId, vehicleId, vehicle: {userId}}})
    if (!count) throw new ApiError(404, 'TRIP_NOT_FOUND', 'Perjalanan tidak ditemukan.')
    return {id: tripId}
  })
})
