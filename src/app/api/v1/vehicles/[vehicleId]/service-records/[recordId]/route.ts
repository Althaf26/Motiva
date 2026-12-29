import { route, ApiError } from '@/lib/api'
import { write } from '@/lib/db'
import { prisma } from '@/lib/prisma'
import { deleteService, serviceDto } from '@/lib/service'

export const GET = route({}, async ({user, params}) => {
  const record = await prisma.serviceRecord.findFirst({
    where: {id: params.recordId, vehicleId: params.vehicleId, vehicle: {userId: user.userId}},
    include: {items: {orderBy: [{componentNameSnapshot:'asc'}, {id:'asc'}]}}
  })
  if (!record) throw new ApiError(404, 'SERVICE_NOT_FOUND', 'Catatan servis tidak ditemukan.')
  return serviceDto(record)
})

export const DELETE = route({}, async ({req, user, params}) =>
  write({req, userId: user.userId, body: {}},
    tx => deleteService(tx, user.userId, params.vehicleId, params.recordId))
)
