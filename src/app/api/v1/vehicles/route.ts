import { odometerView } from '@/lib/odometer-state'
import { z } from 'zod'
import { route } from '@/lib/api'
import { prisma } from '@/lib/prisma'
import { write } from '@/lib/db'
import { vehicleSchema,addVehicle } from '@/lib/garage'
import { maintenance, needsAttention, today } from '@/lib/health'

const vehicleQuery = z.object({
  attention:z.enum(['true','false']).optional(), status:z.enum(['active','archived','all']).default('active'),
})

export const GET = route({query:vehicleQuery}, async ({user,query}) => {
  const where = {userId:user.userId, archivedAt:query.status === 'all' ? undefined :
    query.status === 'active' ? null : {not:null}}
  const orderBy = [{isPrimary:'desc'},{createdAt:'asc'},{id:'asc'}] as const
  if(query.attention !== 'true')return (await prisma.vehicle.findMany({where,orderBy:[...orderBy]})).map(odometerView)
  const vehicles = await prisma.vehicle.findMany({
    where,orderBy:[...orderBy],
    include:{components:{
      where:{isActive:true},
      orderBy:[{customName:'asc'},{id:'asc'}],
      select:{
        id:true, customName:true, lastServiceOdo:true, lastServiceDate:true,
        baseKmConfirmed:true,baseDateConfirmed:true,hasReplacement:true,kmInterval:true,dayInterval:true
      }
    }}
  })
  const asOf = today()
  return vehicles.map(({components,...v})=>({
    ...odometerView(v),
    attention:v.archivedAt ? [] : components.flatMap(c=>{
      const m=maintenance(v,c,asOf)
      if(!needsAttention(m.status))return []
      return [{id:c.id,customName:c.customName,maintenance:m}]
    })
  }))
})

export const POST=route({body:vehicleSchema,status:201},({req,user,body})=>write({req,userId:user.userId,body},tx=>addVehicle(tx,user.userId,body)))
