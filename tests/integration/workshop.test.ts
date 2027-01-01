import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { migrationStatements } from '../migration-statements'
import test from 'node:test'
import { Prisma, PrismaClient } from '@prisma/client'
import { NextRequest } from 'next/server'
import { signAccess } from '@/lib/auth-credentials'
import { today } from '@/lib/health'
import {
  customerHistory, getPartner, nearbyInput, nearbyShops, readSession, readVehicle,
  tokenDigest, workshopProfile,
} from '@/lib/workshop'

test('workshop backend on an empty disposable schema', async t => {
  assert.equal(process.env.NODE_ENV, 'test')
  const origin = process.env.DATABASE_URL!
  const name = 'workshop_' + randomUUID().replaceAll('-', '')
  const schema = Prisma.raw(name)
  const dbUrl = new URL(origin)
  dbUrl.searchParams.set('schema', name)

  // All users, vehicles, shops, session states and records belong to this schema.
  // Do not reuse the main Prisma client until DATABASE_URL points to the temporary schema.
  const admin = new PrismaClient({ datasourceUrl: origin })
  const ddl = migrationStatements()
  const priorSecret = process.env.JWT_SECRET
  let fixturesCreated = false
  let client: PrismaClient | undefined
  t.after(async () => {
    process.env.DATABASE_URL = origin
    if (priorSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = priorSecret
    try {
      await client?.$disconnect()
      if (fixturesCreated) await admin.$executeRaw`DROP SCHEMA ${schema} CASCADE`
    } finally {
      await admin.$disconnect()
    }
  })
  await admin.$transaction(async tx => {
    await tx.$executeRaw`CREATE SCHEMA ${schema}`
    await tx.$executeRaw`SET LOCAL search_path TO ${schema}, public`
    for (const statement of ddl) await tx.$executeRaw(Prisma.raw(statement))
  }, {timeout: 30_000})
  fixturesCreated = true
  process.env.DATABASE_URL = dbUrl.href
  process.env.JWT_SECRET = randomBytes(48).toString('base64url')
  const { prisma } = await import('@/lib/prisma')
  client = prisma
  const [check] = await prisma.$queryRaw<{name:string}[]>`SELECT current_schema()::text AS name`
  assert.equal(check.name, name)
  assert.equal(await prisma.user.count(), 0)

  const merchant = {userId: randomUUID(), role: 'workshop_admin'} as const
  const other = {userId: randomUUID(), role: 'workshop_admin'} as const
  const rider = {userId: randomUUID(), role: 'rider'} as const
  const shopId = randomUUID(), oldShopId = randomUUID(), vehicleId = randomUUID(), partId = randomUUID()
  const validUntil = new Date(Date.now() + 900_000), past = new Date(Date.now() - 60_000)
  const makeToken = () => randomBytes(32).toString('base64url')
  const tokens = {connected: makeToken(), expired: makeToken(), revoked: makeToken(), pending: makeToken()}
  const authId = randomUUID()
  await prisma.$transaction(async tx => {
    await tx.user.createMany({data: [merchant,other,rider].map(({userId,role}, i) =>
      ({id:userId, name:'Synthetic ' + i, role}))})
    await tx.authSession.create({data: {
      id:authId, userId:merchant.userId, refreshHash:randomBytes(32).toString('hex'), expiresAt:validUntil,
    }})
    for (const [id, slug, owner, longitude, validTo] of [
      [shopId, 'near', merchant.userId, 106, validUntil],
      [oldShopId, 'lapsed', merchant.userId, 106.005, past],
      [randomUUID(), 'second', other.userId, 106.01, null],
      [randomUUID(), 'distant', other.userId, 107, validUntil],
    ] as const) {
      await tx.$executeRaw`
        INSERT INTO workshops (id, slug, name, owner_user_id, address, city, location_geo,
                               is_official_partner, partner_expires_at, updated_at)
        VALUES (${id}::uuid, ${slug}, ${slug}, ${owner}::uuid, 'Fixture', 'Test',
                public.ST_GeogFromText(${'POINT(' + longitude + ' -6)'}), true, ${validTo}::timestamptz, now())`
    }
    await tx.vehicle.create({data: {
      id:vehicleId, userId:rider.userId, brand:'Test', model:'V', nickname:'private-name',
      plateNumber:'private-plate', currentOdometer:990,
      components: {create: {
        id:partId, customName:'Test part', zoneKey:'engine', lastServiceOdo:0, notes:'private-notes',
        kmInterval:1000, dayInterval:180, lastServiceDate:new Date(today()),
      }},
      trips:{create: {
        title:'private-trip', distanceKm:10, durationSec:1800, startedAt:new Date(0), endedAt:new Date(1800_000),
        routeGeojson:{type:'LineString', coordinates:[[106,-6],[106.01,-6]]},
      }},
    }})
    for (const state of ['pending','connected','revoked','expired'] as const) {
      // A pre-cleanup expired row must be denied even while its stored status is connected.
      await tx.handoverSession.create({data:{
        token:tokenDigest(tokens[state]), workshopId:shopId,
        status: state==='expired' ? 'connected' : state,
        expiresAt: state==='expired' ? past : validUntil,
        ...(state === 'pending' ? {} : {riderUserId:rider.userId, vehicleId}),
      }})
    }
  })

  await t.test('PostGIS measures geographic radius and filters lapsed partnerships', async () => {
    await prisma.$transaction(async tx => {
      // The PostGIS functions and types are installed in public, the tables in our test schema.
      await tx.$executeRaw`SET LOCAL search_path TO ${schema}, public`
      const origin = {lat:'-6',lng:'106',radiusKm:'2'}
      const official = await nearbyShops(tx,nearbyInput.parse(origin))
      assert.deepEqual(official.map(row=>row.slug),['near','second'])
      assert.equal(official[0].distanceKm,0)
      assert.ok(official[1].distanceKm>1.09 && official[1].distanceKm<1.12)
      const all = await nearbyShops(tx,nearbyInput.parse({...origin,officialOnly:'false'}))
      assert.deepEqual(all.map(row=>row.slug),['near','lapsed','second'])
      const old = await workshopProfile(tx,'lapsed')
      assert.equal(old.isOfficialPartner,false)
      assert.equal(old.lng,106.005)
      assert.equal(old.lat,-6)
    })
  })

  await t.test('only the active owner can view the synthetic vehicle, with no private fields', async () => {
    await assert.rejects(getPartner(prisma,rider,shopId),{code:'ROLE_REQUIRED'})
    await assert.rejects(getPartner(prisma,merchant,oldShopId),{code:'PARTNER_NOT_FOUND'})
    await assert.rejects(readVehicle(prisma,other,tokens.connected),{code:'SESSION_NOT_FOUND'})
    await assert.rejects(readVehicle(prisma,rider,tokens.connected),{code:'ROLE_REQUIRED'})
    await assert.rejects(readVehicle(prisma,merchant,tokens.pending),{code:'SESSION_CHANGED'})
    const view = await readVehicle(prisma,merchant,tokens.connected)
    assert.equal(view.components[0].effectiveLifePct,1)
    assert.equal(view.currentOdometer,990)
    assert.doesNotMatch(JSON.stringify(view), /private-|coordinates|routeGeojson|trips|plateNumber|userId/)
  })

  // Invoke the actual route in memory. No network listener, browser, OTP or provider is involved.
  const {POST} = await import('@/app/api/v1/workshop/handover/sessions/[token]/complete/route')
  const access = await signAccess(merchant.userId,authId)
  const complete = async (token:string,key:string,totalCost=81000) => {
    const req = new NextRequest('http://localhost/api/v1/workshop/handover/sessions/' + token + '/complete', {
      method:'POST', headers:{'Content-Type':'application/json','Idempotency-Key':key,Authorization:'Bearer ' + access},
      body: JSON.stringify({
        serviceDate:today(), odometerAtService:1001.75, totalCost,
        items:[{vehicleComponentId:partId,action:'replace',itemCost:81000}],
      }),
    })
    const response = await POST(req,{params:Promise.resolve({token})})
    return {status:response.status, payload:await response.json()}
  }

  await t.test('expired and revoked sessions deny both reads and writes before cleanup', async () => {
    for (const [state,status,code] of [['expired',410,'SESSION_EXPIRED'],['revoked',409,'SESSION_CHANGED']] as const) {
      const token = tokens[state]
      assert.equal((await readSession(prisma,merchant,'workshop_admin',token)).status,state)
      await assert.rejects(readVehicle(prisma,merchant,token),{code})
      const result = await complete(token,randomUUID())
      assert.equal(result.status,status)
      assert.equal(result.payload.error.code,code)
    }
    assert.equal(await prisma.serviceRecord.count(),0)
    assert.equal(await prisma.odometerLog.count(),0)
    assert.equal(await prisma.idempotencyKey.count(),0)
  })

  await t.test('unknown baseline preserves the grant and histories while blocking completion', async () => {
    await prisma.vehicle.update({where:{id:vehicleId},data:{odometerKnown:false}})
    const view=await readVehicle(prisma,merchant,tokens.connected)
    assert.equal(view.currentOdometer,null)
    assert.equal(view.odometer.status,'unknown')
    assert.equal(view.components[0].remainingKm,null)
    const result=await complete(tokens.connected,randomUUID())
    assert.equal(result.status,409)
    assert.equal(result.payload.error.code,'ODOMETER_BASELINE_REQUIRED')
    assert.equal((await readSession(prisma,merchant,'workshop_admin',tokens.connected)).status,'connected')
    assert.equal(await prisma.serviceRecord.count(),0)
    assert.equal(await prisma.odometerLog.count(),0)
    assert.equal(await prisma.trip.count({where:{vehicleId}}),1)
    await prisma.vehicle.update({where:{id:vehicleId},data:{odometerKnown:true}})
  })

  await t.test('simultaneous retries commit one verified service and one odometer update', async () => {
    const key = randomUUID()
    const [one,two] = await Promise.all([complete(tokens.connected,key),complete(tokens.connected,key)])
    assert.equal(one.status,200,one.payload.error?.code)
    assert.equal(two.status,200,two.payload.error?.code)
    assert.deepEqual(one.payload.data,two.payload.data)
    assert.equal(one.payload.data.status,'completed')
    const conflict = await complete(tokens.connected,key,82000)
    assert.equal(conflict.status,409)
    assert.equal(conflict.payload.error.code,'IDEMPOTENCY_CONFLICT')
    assert.equal((await complete(tokens.connected,randomUUID())).status,409)
    await assert.rejects(readVehicle(prisma,merchant,tokens.connected),{code:'SESSION_CHANGED'})
    const stored = await prisma.handoverSession.findUniqueOrThrow({where:{token:tokenDigest(tokens.connected)}})
    assert.equal(stored.serviceRecordId,one.payload.data.serviceRecordId)
    assert.equal(stored.status,'completed')
    assert.equal(await prisma.serviceRecord.count(),1)
    assert.equal(await prisma.serviceRecordItem.count(),1)
    assert.equal(await prisma.idempotencyKey.count(),1)
    const record = await prisma.serviceRecord.findFirstOrThrow()
    assert.equal(record.isVerifiedPartner,true)
    assert.equal(record.workshopId,shopId)
    assert.equal(record.vehicleId,vehicleId)
    assert.equal(await prisma.odometerLog.count(),1)
    const log = await prisma.odometerLog.findFirstOrThrow()
    assert.equal(log.source,'workshop')
    assert.equal(Number(log.deltaKm),11.75)
    const part = await prisma.vehicleComponent.findFirstOrThrow()
    assert.equal(Number(part.lastServiceOdo),1001.75)
    assert.equal((await customerHistory(prisma,merchant,shopId))[0].totalCost,81000)
    assert.deepEqual(await customerHistory(prisma,other),[])
    await assert.rejects(customerHistory(prisma,other,shopId),{code:'PARTNER_NOT_FOUND'})
  })
  await t.test('archive revokes a connected grant and preserves authorized workshop history', async () => {
    const { changeVehicleLifecycle } = await import('@/lib/vehicle-lifecycle')
    const { authorizeVehicle } = await import('@/lib/workshop')
    const raceToken=makeToken()
    await prisma.handoverSession.create({data:{
      token:tokenDigest(raceToken),workshopId:shopId,status:'connected',expiresAt:validUntil,
      riderUserId:rider.userId,vehicleId,
    }})
    const current=await prisma.vehicle.findUniqueOrThrow({where:{id:vehicleId}})
    let staged!: () => void
    let release!: () => void
    const ready=new Promise<void>(resolve=>{staged=resolve})
    const resume=new Promise<void>(resolve=>{release=resolve})
    const archived=prisma.$transaction(async tx=>{
      await changeVehicleLifecycle(tx,rider.userId,vehicleId,{
        action:'archive',revision:current.lifecycleRevision,wasActive:false,
      })
      staged()
      await resume
    })
    await ready
    const competing=complete(raceToken,randomUUID())
    release()
    await archived
    assert.equal((await competing).status,409)
    assert.equal((await readSession(prisma,merchant,'workshop_admin',raceToken)).status,'revoked')
    await assert.rejects(readVehicle(prisma,merchant,raceToken),{code:'SESSION_CHANGED'})
    await assert.rejects(prisma.$transaction(tx=>authorizeVehicle(tx,rider,tokens.pending,vehicleId)),{code:'VEHICLE_ARCHIVED'})
    assert.equal((await customerHistory(prisma,merchant,shopId)).length,1)
    assert.equal(await prisma.serviceRecord.count({where:{vehicleId}}),1)
    assert.equal(await prisma.trip.count({where:{vehicleId}}),1)
  })

})
