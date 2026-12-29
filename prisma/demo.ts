import { prisma } from '@/lib/prisma'
import { addVehicle } from '@/lib/garage'
import { shift,today,wearFor } from '@/lib/health'
import { partnerInput,registerPartner } from '@/lib/partner'
import { createService } from '@/lib/service'

async function demo(){
  if(process.env.NODE_ENV==='production'||process.env.OTP_DEV_MODE!=='true'||
    !['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname))
    throw Error('Gunakan database lokal pengembangan.')
  const date=(n:number)=>shift(today(),-n)
  await prisma.$transaction(async tx=>{
    const rider=await tx.user.upsert({where:{email:'raka@example.test'},update:{},
      create:{name:'Raka Pratama',email:'raka@example.test',subscriptionTier:'pro'}})
    const partner=await tx.user.upsert({where:{email:'mitra@example.test'},update:{},
      create:{name:'Bengkel Contoh',email:'mitra@example.test',role:'workshop_admin'}})
    await registerPartner(tx,partnerInput.parse({ownerEmail:partner.email,name:'Moto Prima · Contoh',slug:'moto-prima-demo',
      city:'Jakarta Selatan',address:'Lokasi simulasi Kemang',lat:-6.26,lng:106.81,
      operatingHours:{Senin:'08.00–17.00'},servicesOffered:['Servis rutin','CVT','Rem']}))
    if(await tx.vehicle.count({where:{userId:rider.id}}))return
    const v=await addVehicle(tx,rider.id,{brand:'Yamaha',model:'NMAX 155',year:2024,plateNumber:'B 4821 RKA',currentOdometer:12480,transmissionType:'matic_cvt'})
    await addVehicle(tx,rider.id,{brand:'Honda',model:'CBR150R',year:2023,plateNumber:'B 3097 MVA',currentOdometer:8620,transmissionType:'sport_manual',dailyAvgKm:15})
    const components=await tx.vehicleComponent.findMany({where:{vehicleId:v.id,vehicle:{userId:rider.id}},include:{template:true}})
    const delta=[25,42,27,47,19,32,14,31,28,17,20,32,21,17,21,32,18,22,26,17,36,19,27,15,20,32,21,14,11,23,30,21,34,15,24]
    const kmAgo=(n:number)=>12480-delta.slice(0,n).reduce((a,b)=>a+b,0)
    await tx.odometerLog.updateMany({where:{vehicleId:v.id,vehicle:{userId:rider.id}},data:{odometerValue:kmAgo(delta.length),loggedAt:new Date(date(delta.length)+'T03:00:00Z')}})
    for(const [i,km] of delta.entries()){
      const title=({1:'Senayan ke Kemang',3:'Keliling Jakarta',5:'Perjalanan ke kantor'} as Record<number,string>)[i]
      const loggedAt=new Date(date(i)+'T00:00:00+07:00')
      await tx.odometerLog.create({data:{vehicleId:v.id,odometerValue:kmAgo(i),deltaKm:km,loggedAt,source:title?'trip':'manual'}})
      if(title){
        const durationSec=(km*2+5)*60
        await tx.trip.create({data:{vehicleId:v.id,title,durationSec,distanceKm:km,endedAt:loggedAt,startedAt:new Date(+loggedAt-durationSec*1000),
          avgSpeedKmh:km*3600/durationSec,wearSnapshotJson:wearFor(components,km)}})
      }
    }
    const usage=[[1840,67],[8200,176],[4800,135],[11480,452],[10800,381],[4800,165],[6300,251],[6700,236],[2300,83],[3800,115],[1840,67],[12480-kmAgo(12),12]]
    for(const c of components){
      const idx=c.template!.displayOrder-1
      const [used,days]=usage[idx],odo=12480-used,when=new Date(date(days))
      await tx.vehicleComponent.update({where:{id:c.id,vehicleId:v.id,vehicle:{userId:rider.id}},data:{
        baseKmConfirmed:true,baseDateConfirmed:true,baseServiceOdo:odo,baseServiceDate:when,lastServiceOdo:odo,lastServiceDate:when}})
      const cost=({0:68000,11:125000,8:52000,9:315000} as Record<number,number>)[idx]
      if(cost)await createService(tx,rider.id,v.id,{serviceDate:date(days),odometerAtService:odo,totalCost:cost,
        workshopNameSnapshot:idx===0?'Servis mandiri':'Moto Prima · Contoh',items:[{vehicleComponentId:c.id,action:'replace'}]})
    }
  })
  console.log('Data pengembangan siap untuk raka@example.test dan mitra@example.test.')
}
demo().catch(e=>{console.error('Gagal menyiapkan demo.',e.code??e.name);process.exitCode=1}).finally(()=>prisma.$disconnect())
