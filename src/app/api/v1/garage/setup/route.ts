import { ApiError, route } from '@/lib/api'
import { garageAction, garageQuery, garageRead, garageWrite } from '@/lib/garage-setup'

export const GET = route({ query: garageQuery }, ({ user, query }) => {
  if (user.role !== 'rider') throw new ApiError(403, 'RIDER_REQUIRED', 'Akses pengendara diperlukan.')
  return garageRead(user.userId, query.operationId)
})
export const POST = route({ body: garageAction }, ({ user, body }) => {
  if (user.role !== 'rider') throw new ApiError(403, 'RIDER_REQUIRED', 'Akses pengendara diperlukan.')
  return garageWrite(user.userId, body)
})
