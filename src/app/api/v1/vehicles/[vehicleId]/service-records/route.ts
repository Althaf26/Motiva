import { route, ApiError } from '@/lib/api'
import { write } from '@/lib/db'
import { prisma } from '@/lib/prisma'
import { createService, serviceDto, serviceSchema } from '@/lib/service'

export const GET = route({}, async ({user, params}) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: {id: params.vehicleId, userId: user.userId},
    select: {serviceRecords: {
      orderBy: [{serviceDate:'desc'}, {writeOrder:'desc'}],
      include: {items: {orderBy: [{componentNameSnapshot:'asc'}, {id:'asc'}]}}
    }}
  })
  if (!vehicle) throw new ApiError(404, 'VEHICLE_NOT_FOUND', 'Motor tidak ditemukan.')
  return vehicle.serviceRecords.map(serviceDto)
})

export const POST = route({body: serviceSchema, status: 201}, async ({req, user, params, body}) =>
  write({req, userId: user.userId, body}, tx => createService(tx, user.userId, params.vehicleId, body))
)
