import { route } from '@/lib/api'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
export const GET=route({query:z.object({limit:z.coerce.number().int().min(1).max(2000).default(500),cursor:z.string().uuid().optional()}).strict()},async({user,params,query})=>{
  const v=await prisma.vehicle.findFirstOrThrow({where:{id:params.vehicleId,userId:user.userId},select:{
    odometerLogs:{orderBy:[{loggedAt:'desc'},{id:'desc'}],take:query.limit,
      ...(query.cursor?{cursor:{id:query.cursor},skip:1}:{})}
  }})
  return v.odometerLogs
})
