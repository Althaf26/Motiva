import { route, ApiError } from '@/lib/api'
import { write } from '@/lib/db'
import { prisma } from '@/lib/prisma'
import { changeVehicleLifecycle, lifecycleInput, vehicleLifecycleHistory } from '@/lib/vehicle-lifecycle'

export const GET = route({}, ({ user, params }) => vehicleLifecycleHistory(prisma, user.userId, params.vehicleId))

export const POST = route({ body: lifecycleInput }, ({ req, user, params, body }) => {
  if (user.role !== 'rider') throw new ApiError(403, 'RIDER_REQUIRED', 'Akses pengendara diperlukan.')
  if (!req.headers.get('idempotency-key'))
    throw new ApiError(400, 'IDEMPOTENCY_REQUIRED', 'Gunakan kunci operasi yang sama saat mencoba lagi.')
  return write({ req, userId: user.userId, body }, tx => changeVehicleLifecycle(tx, user.userId, params.vehicleId, body))
})
