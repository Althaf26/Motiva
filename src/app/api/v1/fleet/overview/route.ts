import { ApiError, route } from '@/lib/api'
import { fleetOverview, fleetQuery, fleetSelect } from '@/lib/fleet'
import { prisma } from '@/lib/prisma'

export const GET = route({pro:true, query:fleetQuery}, async ({user, query}) => {
  if (user.role !== 'rider') {
    throw new ApiError(403,'RIDER_REQUIRED','Ringkasan kendaraan hanya tersedia bagi pengendara.')
  }
  const fleet = await prisma.vehicle.findMany({
    where: {userId: user.userId, archivedAt:null},
    orderBy: [{nickname:'asc'}, {id:'asc'}],
    select: fleetSelect
  })
  return fleetOverview(fleet,query)
})
