import { route } from '@/lib/api'
import { prisma } from '@/lib/prisma'
import { dashboard, today } from '@/lib/health'

export const GET = route({}, async ({params,user}) => {
  const where = {id:params.vehicleId,userId:user.userId}
  const [snapshot,readings] = await prisma.$transaction([
    prisma.vehicle.findFirstOrThrow({
      where,
      include: {
        components: {include: {template:true}},
        odometerLogs: {
          orderBy: [{loggedAt:'desc'},{id:'desc'}], take:1,
          select: {source:true,loggedAt:true,odometerValue:true}
        },
        serviceRecords: {
          orderBy: [{serviceDate:'desc'},{writeOrder:'desc'}], take:3,
          select: {
            id:true,serviceDate:true,odometerAtService:true,createdAt:true,
            items: {orderBy:{id:'asc'},take:1,select:{action:true,componentNameSnapshot:true}}
          }
        },
        trips: {
          orderBy: [{endedAt:'desc'},{id:'desc'}], take:3,
          select: {id:true,title:true,distanceKm:true,endedAt:true}
        }
      }
    }),
    prisma.odometerLog.findMany({
      where:{vehicleId:params.vehicleId,vehicle:where,source:{in:['manual','ocr','auto_estimate','restore']}},
      orderBy:[{loggedAt:'desc'},{id:'desc'}],take:3,
      select:{id:true,source:true,loggedAt:true,odometerValue:true}
    })
  ], {isolationLevel:'RepeatableRead'})
  const {components,odometerLogs,serviceRecords,trips,...vehicle}=snapshot
  const odometer = odometerLogs[0] ?? null
  const services = serviceRecords.map(r => ({
    type:'service', id:r.id, date:r.serviceDate.toISOString().slice(0,10),
    at:r.createdAt, odometer:r.odometerAtService, item:r.items[0] ?? null
  }))
  // Mileage written by a trip or a service belongs to that activity.
  const activities = [
    ...services,
    ...trips.map(t => ({
      type:'trip',id:t.id,date:today(t.endedAt),at:t.endedAt,title:t.title,distanceKm:t.distanceKm
    })),
    ...readings.map(r=>({
      type:'odometer',id:r.id,date:today(r.loggedAt),at:r.loggedAt,
      odometer:r.odometerValue,source:r.source
    }))
  ].sort((a,b)=>b.date.localeCompare(a.date) || +b.at - +a.at || a.id.localeCompare(b.id)).slice(0,3)
  return {...dashboard(vehicle,components),odometer,activities,lastService:services[0] ?? null}
})
