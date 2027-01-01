import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { PDFDocument } from 'pdf-lib'
import { serviceSchema, createService, replayReplacements } from '@/lib/service'
import { tripSchema, tripTimes, createTrip, tripSummary } from '@/lib/trips'
import { annualCost, serviceBook, yearBounds, yearSchema } from '@/lib/reports'
import { today } from '@/lib/health'

const dec = (n: number) => new Prisma.Decimal(n)
const d = (day: string) => new Date(day + 'T00:00:00Z')
const userId = '11111111-1111-4111-8111-111111111111'
const vehicleId = '22222222-2222-4222-8222-222222222222'
const part = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const replace = { vehicleComponentId: part, action: 'replace' as const, itemCost: 60_000 }
const input = {
  serviceDate: '2024-02-29', odometerAtService: 101.15, totalCost: 80_000,
  notes: ' Test ', workshopNameSnapshot: 'Mandiri', items: [replace]
}
const ride = {title:'Ke kampus', distanceKm: 1.25, durationSec: 150}

test('service schema accepts exact currency and valid leap dates, protects server-owned fields', () => {
  const data = serviceSchema.parse(input)
  assert.equal(data.notes, 'Test')
  assert.equal(serviceSchema.parse({...input, serviceDate:today()}).serviceDate, today())
  for (const extra of [
    {serviceDate:'2023-02-29'}, {serviceDate:'0000-01-01'}, {serviceDate:'9999-12-31'},
    {odometerAtService:1e-9}, {odometerAtService:1.005}, {odometerAtService:-1}, {odometerAtService:1e9},
    {totalCost:-1}, {totalCost:0.5}, {totalCost:Number.MAX_SAFE_INTEGER+1},
    {items:[]}, {items:[{...replace, itemCost: -1}]}, {items:[{...replace, vehicleComponentId:'untrusted'}]},
    {items:[{...replace, action:'repair'}]}, {items:[replace, {...replace,vehicleComponentId:part.toUpperCase()}]},
    {items:[{...replace,componentNameSnapshot:'Palsu'}]}, {isVerifiedPartner:true}, {workshopId:part},
    {notes:'invalid\0text'}, {writeOrder:1}, {userId}
  ]) {
    assert.equal(serviceSchema.safeParse({...input,...extra}).success, false, JSON.stringify(extra))
  }
  const items = ['replace','inspect','adjust','clean'].map(action=>({...replace, action}))
  assert.equal(serviceSchema.safeParse({...input,items}).success,false)
  for (const action of items) assert.equal(serviceSchema.parse({...input,items:[action]}).items[0].action,action.action)
})

test('replay uses write order, rejects either stale coordinate, honors equal values, and restores baseline', () => {
  const pair = (date:string, odo:number) => ({ serviceDate:d(date), odometerAtService:dec(odo) })
  const base = pair('2023-01-01',10)
  const a = pair('2023-03-03',40)
  const b = pair('2023-03-02',41)
  const c = pair('2023-03-04',39.99)
  const x = pair('2023-03-03',40)
  assert.equal(replayReplacements(base,[a,b,c]),a)
  assert.equal(replayReplacements(base,[b,c]),b)
  assert.equal(replayReplacements(base,[a,b,c,x]),x)
  assert.equal(replayReplacements(base,[a,b,c,pair('2023-03-04',40.01)]).odometerAtService.toString(),'40.01')
  assert.equal(replayReplacements(base,[pair('2022-12-31',55),pair('2024-01-01',9)]),base)
  assert.equal(replayReplacements(base,[]),base)
})

test('workshop service takes identity from session, uses both guards, writes one absolute odometer increment', async () => {
  let resets=0, logs=0
  const tx = {
    $queryRaw: async () => [],
    vehicle: {
      findFirstOrThrow: async ({where}: Prisma.VehicleFindFirstOrThrowArgs) => {
        assert.deepEqual(where,{id:vehicleId,userId})
        return {currentOdometer:dec(100.05)}
      },
      update: async ({where,data}:Prisma.VehicleUpdateArgs) => {
        logs++
        assert.deepEqual(where,{id:vehicleId,userId})
        assert.deepEqual(data.currentOdometer,{increment:dec(1.10)})
        assert.deepEqual(data.autoEstimateThrough,d(today()))
        assert.deepEqual(data.odometerLogs,{create:{odometerValue:dec(101.15),deltaKm:dec(1.10),source:'workshop'}})
      }
    },
    vehicleComponent: {
      findMany: async ({where}:Prisma.VehicleComponentFindManyArgs) => {
        assert.deepEqual(where,{id:{in:[part]},vehicleId,vehicle:{userId},isActive:true})
        return [{id:part,customName:'Oli'}]
      },
      updateMany: async ({where,data}:Prisma.VehicleComponentUpdateManyArgs) => {
        resets++
        assert.deepEqual(where?.vehicle,{userId})
        assert.deepEqual(where?.lastServiceDate,{lte:d(input.serviceDate)})
        assert.deepEqual(where?.lastServiceOdo,{lte:dec(101.15)})
        assert.deepEqual(data,{hasReplacement:true,lastServiceDate:d(input.serviceDate),lastServiceOdo:dec(101.15)})
      }
    },
    serviceRecord: {
      create: async ({data}: Prisma.ServiceRecordCreateArgs) => {
        assert.equal(data.workshopNameSnapshot,'Mitra')
        assert.equal(data.isVerifiedPartner,true)
        assert.deepEqual(data.vehicle,{connect:{id:vehicleId,userId}})
        assert.equal(data.totalCost,BigInt(input.totalCost))
        return {...data,id:'test',items:data.items?.create}
      }
    }
  } as unknown as Prisma.TransactionClient
  const shop = {id:'partner',name:'Mitra'}
  const result = await createService(tx,userId,vehicleId,serviceSchema.parse(input),shop)
  assert.equal(result.id,'test')
  assert.equal(result.items[0].componentNameSnapshot,'Oli')
  assert.equal(result.items[0].itemCost,60_000)
  assert.equal(result.totalCost,80_000)
  assert.equal(result.serviceDate,input.serviceDate)
  assert.equal(result.odometerAtService,101.15)
  await createService(tx,userId,vehicleId,{...input,odometerAtService:90,items:[{...replace,action:'inspect'}]},shop)
  assert.equal(resets,1)
  assert.equal(logs,1)
})

test('foreign component is rejected before creating a service or touching the odometer', async () => {
  const tx = {
    $queryRaw: async () => [],
    vehicle:{findFirstOrThrow: async () => ({currentOdometer:dec(0)})},
    vehicleComponent:{findMany: async () => []}
  } as unknown as Prisma.TransactionClient
  await assert.rejects(createService(tx,userId,vehicleId,input),{code:'INVALID_COMPONENT'})
})

test('trips validate ISO times, distance, route bounds, line geometry and immutable output fields', () => {
  const line = {type:'LineString',coordinates:[[112.3,-7.5],[112.4,-7.6]]}
  const data = tripSchema.parse({...ride,routeGeojson:line})
  assert.deepEqual(data.routeGeojson,line)
  const end = Date.parse('2024-07-03T12:15:00+07:00')
  const times = tripTimes(ride,end)
  assert.equal(+times.startedAt,end - 150000)
  assert.deepEqual(tripTimes({...ride,startedAt:times.startedAt.toISOString()}),times)
  assert.deepEqual(tripTimes({...ride,endedAt:times.endedAt.toISOString()}),times)
  const invalidGeos = [
    {...line,type:'Point'}, {...line,coordinates:[[1,2]]}, {...line,coordinates:[[180.1,0],[1,2]]},
    {...line,coordinates:[[0,-91],[1,2]]}, {...line,coordinates:[[0,0,5],[1,2]]},
    {...line,coordinates:[[0,'4'],[1,2]]}, {...line,properties:{phone:'x'}},
    {...line,coordinates:Array.from({length:10001},()=>[1,2])}
  ]
  for (const geo of invalidGeos) assert(!tripSchema.safeParse({...ride,routeGeojson:geo}).success)
  for (const extra of [
    {distanceKm:0},{distanceKm:.001},{distanceKm:1_000_000},{durationSec:0},{durationSec:1.5},
    {startedAt:'2024-10-20T17:00:00'}, {endedAt:'2024-02-30T00:00:00Z'},
    {startedAt:'2024-01-01T00:00:00Z',endedAt:'2024-01-01T00:00:59Z'},
    {endedAt:'2999-10-10T00:00:00Z'}, {topSpeedKmh:-1},{wearSnapshotJson:[]},{avgSpeedKmh:51}
  ]) assert(!tripSchema.safeParse({...ride,...extra}).success,JSON.stringify(extra))
  assert(!('routeGeojson' in tripSummary))
})

test('trip creation increments exact decimal distance, freezes wear and blocks overflow before writes', async () => {
  let odo=dec(55.99)
  const component={id:part,isActive:true,customName:'Oli',kmInterval:2500}
  const tx = {
    $queryRaw: async () => [],
    vehicle:{
      findFirstOrThrow: async () => ({currentOdometer:odo}),
      update: async ({where,data}:Prisma.VehicleUpdateArgs) => {
        assert.deepEqual(where,{id:vehicleId,userId})
        assert.deepEqual(data.currentOdometer,{increment:dec(1.25)})
        assert.deepEqual(data.odometerLogs,{create:{source:'trip',deltaKm:dec(1.25),odometerValue:dec(57.24)}})
      }
    },
    vehicleComponent: {findMany: async ({where}:Prisma.VehicleComponentFindManyArgs)=>{
      assert.deepEqual(where,{vehicleId,vehicle:{userId},isActive:true})
      return [component]
    }},
    trip: {create: async ({data}:Prisma.TripCreateArgs) => data}
  } as unknown as Prisma.TransactionClient
  const result=await createTrip(tx,userId,vehicleId,ride)
  component.customName='Rename'
  component.kmInterval=100
  assert.equal(Number(result.avgSpeedKmh),30)
  assert.deepEqual(result.wearSnapshotJson,[{vehicleComponentId:part,name:'Oli',pct:0.05}])
  odo=dec(999999999.99)
  await assert.rejects(createTrip(tx,userId,vehicleId,ride),{code:'ODOMETER_OVERFLOW'})
})

test('annual cost uses calendar DATE and WIB timestamps, counting signed corrections once', () => {
  assert.equal(yearSchema.parse('2026'),2026)
  assert(!yearSchema.safeParse('20a6').success)
  assert.equal(yearBounds(2026).loggedAt.gte.toISOString(),'2025-12-31T17:00:00.000Z')
  const distance = (date:string,km:number) => ({loggedAt:new Date(date),deltaKm:dec(km)})
  const cost = (day:string,amount:number) => ({serviceDate:d(day),totalCost:BigInt(amount)})
  const stats = annualCost(2026,[cost('2025-12-31',999),cost('2026-01-01',100),cost('2026-12-31',120)],[
    distance('2025-12-31T16:59:59Z',100),distance('2025-12-31T17:00:00Z',10.25),
    distance('2026-01-10T00:00:00Z',-0.25),distance('2026-12-31T16:59:59Z',20),
    distance('2026-12-31T17:00:00Z',999)
  ])
  assert.equal(stats.totalCost,220)
  assert.equal(stats.serviceCount,2)
  assert.equal(stats.distanceKm,30)
  assert.equal(stats.costPerKm,7.33)
  assert.equal(stats.months[0].costPerKm,10)
  assert.equal(stats.months[11].costPerKm,6)
  assert.equal(stats.months[1].costPerKm,null)
  assert.equal(annualCost(2026,[],[]).costPerKm,null)
})

test('PDF renders an empty book, paginates long records, and tolerates non-Latin free text', async () => {
  const v = {nickname:'Motorku 🛵',brand:'Merek',model:'Contoh',plateNumber:null,year:2026,odometerKnown:true,currentOdometer:dec(101.1)}
  const empty = await PDFDocument.load(await serviceBook({...v,serviceRecords:[]}))
  assert.equal(empty.getPageCount(),1)
  const record = {
    serviceDate:d('2025-10-01'),odometerAtService:dec(98.25),workshopNameSnapshot:'Bengkel – Motor',
    totalCost:BigInt(90000), isVerifiedPartner:true, notes:'arsip\n' + '測'.repeat(500),
    items:[{componentNameSnapshot:'Oli',action:'replace' as const,partBrand:'A',itemCost:BigInt(90000)}]
  }
  const pdf = await PDFDocument.load(await serviceBook({...v,serviceRecords:Array(10).fill(record)}))
  assert(pdf.getPageCount()>1)
  assert.equal(pdf.getTitle(),'Buku servis Motiva')
})
