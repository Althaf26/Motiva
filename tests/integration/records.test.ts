import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Prisma, type ServiceAction } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { createService, deleteService, serviceSchema } from '@/lib/service'
import { createTrip, tripSchema } from '@/lib/trips'
import { bookSelect, serviceBook } from '@/lib/reports'
import { today } from '@/lib/health'

// Each integration test owns a fresh transaction. A deliberate rollback discards
// even successful records. No global table cleanup and no reliance on seed data.
async function isolated(run: (tx: Prisma.TransactionClient, userId: string, vehicleId: string, componentId: string) => Promise<void>) {
  assert.equal(process.env.NODE_ENV, 'test')
  const rollback = new Error('ROLLBACK_FIXTURE')
  const userId = randomUUID()
  await assert.rejects(prisma.$transaction(async tx => {
    await tx.user.create({data: {id:userId, name:'Motiva test'}})
    const v = await tx.vehicle.create({
      data: {
        userId, nickname:'Motor uji', brand:'Contoh', model:'Satu', currentOdometer:100,
        components: {create: {
          customName:'Oli', zoneKey:'engine', kmInterval:2000, dayInterval:100,
          baseServiceOdo: 90, baseServiceDate: new Date('2020-01-01'),
          lastServiceOdo: 90, lastServiceDate: new Date('2020-01-01')
        }}
      },
      include: {components:true}
    })
    await run(tx,userId,v.id,v.components[0].id)
    throw rollback
  }), (err: unknown) => err===rollback)
  assert.equal(await prisma.user.count({where: {id:userId}}), 0)
}

test.after(async () => { await prisma.$disconnect() })

test('records use owner-scoped parts, monotone replacement and deterministic restoration on delete', async () => {
  await isolated(async (tx,userId,vehicleId,componentId) => {
    const where = {vehicleId,vehicle:{userId}}
    const body = (serviceDate: string, odometerAtService: number, action:ServiceAction='replace') =>
      serviceSchema.parse({serviceDate,odometerAtService,totalCost:50_000,items:[
        {action, vehicleComponentId:componentId, itemCost:45_000, partBrand:'Uji'}
      ]})
    const check = async (date:string, odo:number) => {
      const c=await tx.vehicleComponent.findFirstOrThrow({where:{id:componentId,...where}})
      assert.equal(c.lastServiceDate.toISOString().slice(0,10),date)
      assert.equal(Number(c.lastServiceOdo),odo)
    }
    const foreign = await tx.vehicle.create({data:{
      userId, nickname:'Motor kedua', brand:'Contoh', model:'Dua'
    }})
    const a = body('2020-05-01',120.5)
    await assert.rejects(createService(tx,userId,foreign.id,a),{code:'INVALID_COMPONENT'})
    await assert.rejects(createService(tx,randomUUID(),vehicleId,a),{code:'P2025'})
    assert.equal(await tx.serviceRecord.count({where}),0)

    const r1 = await createService(tx,userId,vehicleId,a)
    assert.equal(r1.isVerifiedPartner,false)
    assert.equal(r1.items[0].componentNameSnapshot,'Oli')
    assert.equal(r1.totalCost,50_000)
    assert.equal(r1.items[0].itemCost,45_000)
    await check('2020-05-01',120.5)
    const r2=await createService(tx,userId,vehicleId,body('2020-04-01',130.01))
    const r3=await createService(tx,userId,vehicleId,body('2020-06-01',119))
    await check('2020-05-01',120.5)
    await createService(tx,userId,vehicleId,body('2020-09-01',150,'inspect'))
    await check('2020-05-01',120.5)

    const r4=await createService(tx,userId,vehicleId,body('2020-07-01',140))
    await check('2020-07-01',140)
    const v = await tx.vehicle.findFirstOrThrow({where:{id:vehicleId,userId},select:bookSelect})
    assert.equal(v.serviceRecords.length,5)
    const pdf=await serviceBook(v)
    assert.equal(Buffer.from(pdf.subarray(0,5)).toString(),'%PDF-')

    await assert.rejects(deleteService(tx,userId,foreign.id,r4.id),{code:'SERVICE_NOT_FOUND'})
    await deleteService(tx,userId,vehicleId,r4.id)
    await check('2020-05-01',120.5)
    await deleteService(tx,userId,vehicleId,r1.id)
    await check('2020-04-01',130.01)
    await deleteService(tx,userId,vehicleId,r2.id)
    await check('2020-06-01',119)
    await deleteService(tx,userId,vehicleId,r3.id)
    await check('2020-01-01',90)
    assert.equal(Number((await tx.vehicle.findFirstOrThrow({where:{id:vehicleId,userId}})).currentOdometer),150)
    assert.equal(await tx.odometerLog.count({where:{...where,source:'service'}}),3)
  })
})

test('authorized partner writes verified snapshots and an exact odometer reading', async () => {
  await isolated(async (tx,userId,vehicleId,part) => {
    const workshop = {id: randomUUID(),name:'Mitra uji'}
    await tx.$executeRaw`INSERT INTO workshops (id,name,slug,address,city,location_geo,is_official_partner,updated_at)
      VALUES (${workshop.id}::uuid, ${workshop.name}, ${randomUUID()}, 'Jalan 1', 'Kota',
        ST_SetSRID(ST_MakePoint(112.1,-7.2),4326)::geography, true, NOW())`
    const body = serviceSchema.parse({
      serviceDate:today(),odometerAtService:101.01,totalCost:150_000,
      workshopNameSnapshot:'Abaikan nama dari klien',items:[{vehicleComponentId:part,action:'replace'}]
    })
    const record=await createService(tx,userId,vehicleId,body,workshop)
    assert.equal(record.isVerifiedPartner,true)
    assert.equal(record.workshopNameSnapshot,workshop.name)
    assert.equal(record.workshopId,workshop.id)
    const log=await tx.odometerLog.findFirstOrThrow({where:{vehicleId,vehicle:{userId},source:'workshop'}})
    assert.equal(Number(log.deltaKm),1.01)
    assert.equal(Number(log.odometerValue),101.01)
  })
})

test('hundredth-kilometer trips preserve distance, privately scoped geometry and wear at recording time', async () => {
  await isolated(async (tx,userId,vehicleId,part) => {
    const routeGeojson={type:'LineString',coordinates:[[112,-7],[112.001,-7.001]]}
    const input=tripSchema.parse({distanceKm:0.01,durationSec:10,routeGeojson})
    const result=await createTrip(tx,userId,vehicleId,input)
    assert.equal('routeGeojson' in result,false)
    const where={vehicleId,vehicle:{userId}}
    await tx.vehicleComponent.update({where:{id:part,...where},data:{customName:'Baru',kmInterval:5000}})
    await createTrip(tx,userId,vehicleId,tripSchema.parse({distanceKm:0.02,durationSec:10}))
    const first=await tx.trip.findFirstOrThrow({where:{id:result.id,...where}})
    assert.deepEqual(first.routeGeojson,routeGeojson)
    assert.equal(Number(first.avgSpeedKmh),3.6)
    assert.deepEqual(first.wearSnapshotJson,[{vehicleComponentId:part,name:'Oli',pct:0.0005}])
    const v=await tx.vehicle.findFirstOrThrow({where:{id:vehicleId,userId}})
    assert.equal(Number(v.currentOdometer),100.03)
    assert.equal(await tx.odometerLog.count({where:{...where,source:'trip'}}),2)
  })
})
