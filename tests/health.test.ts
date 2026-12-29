import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Prisma} from '@prisma/client'
import {health,maintenance,today,wearFor} from '@/lib/health'
import {canonical} from '@/lib/db'
import {serial} from '@/lib/errors'
import {parseReading,imageSchema} from '@/lib/ocr'
import {odoSchema,vehicleSchema} from '@/lib/garage'
const dec=(n:number)=>new Prisma.Decimal(n)
const read=(distance:number,avg=10,asOf='2026-01-01')=>health(
  {currentOdometer:dec(distance),dailyAvgKm:dec(avg)},
  {lastServiceDate:new Date('2026-01-01'),kmInterval:1000,dayInterval:100,lastServiceOdo:dec(0)},asOf)
test('exact health thresholds before display rounding',()=>{
  for(const [km,status] of [[699.99,'green'],[700,'yellow'],[899.99,'yellow'],[900,'red'],[1001,'red']] as const)
    assert.equal(read(km).healthStatus,status)
  assert.equal(read(1001).effectiveLifePct,0)
  assert.equal(read(900).estimatedDays,10)
  assert.equal(read(900).estimatedDueDate,'2026-01-11')
})
test('calendar ties, no daily average and local WIB midnight',()=>{
  assert.equal(today(new Date('2026-12-19T17:00:00Z')),'2026-12-20')
  assert.equal(today(new Date('2026-12-19T16:59:59Z')),'2026-12-19')
  const h=read(10,0,'2026-04-01')
  assert.equal(h.estimatedDays,10)
  assert.equal(h.effectiveLifePct,10)
  assert.equal(h.healthStatus,'red')
  assert.equal(read(1000,0).estimatedDays,0)
  assert.equal(read(0,5,'2026-06-01').effectiveLifePct,0)
})
test('trip wear excludes inactive components, uses exact interval',()=>{
  const c={id:'a',customName:'Oli',isActive:true,kmInterval:2000}
  assert.deepEqual(wearFor([c,{...c,id:'b',isActive:false}],17.25),[{vehicleComponentId:'a',name:'Oli',pct:.8625}])
})
test('deterministic input and safe serialization preserve dates, costs and decimals',()=>{
  assert.equal(canonical({a:2,b:{d:1,c:3}}),canonical({b:{c:3,d:1},a:2}))
  assert.deepEqual(serial({x:[1n,dec(1.25),new Date('2026-01-01')]}),{x:[1,1.25,'2026-01-01T00:00:00.000Z']})
  assert.throws(()=>serial(9007199254740993n))
})
test('odometer rejects invalid precision, unauthorized fields and invalid schedule',()=>{
  for(const value of [1e-9,-4,NaN,1.001,1e10])assert.ok(!odoSchema.safeParse({odometerValue:value}).success)
  assert.equal(odoSchema.safeParse({odometerValue:1.23,role:'super_admin'}).success,false)
  assert.equal(vehicleSchema.safeParse({brand:'A',model:'A',transmissionType:'matic_cvt',autoEstimateDays:[1,1]}).success,false)
})
test('manual confirmation for ambiguous, unsupported or malformed OCR inputs',()=>{
  assert.equal(parseReading('ODO 12.480,50 km'),12480.5)
  assert.equal(parseReading('TRIP 34.2\\nODO\\n012480\\nkm'.replaceAll('\\n','\n')),12480)
  for(const text of ['TRIP 814.5 km','103 km/h','Odo 1024\nOdo 2048',''])assert.throws(()=>parseReading(text))
  assert.equal(imageSchema.safeParse({imageBase64:'data:image/png;base64,SGVsbG8='}).success,false)
})

test('maintenance respects evidence, partial limits and due boundaries before rounding',()=>{
  const vehicle={currentOdometer:dec(12450),dailyAvgKm:dec(20)}
  const component={lastServiceOdo:dec(10300),lastServiceDate:new Date('2026-01-01'),
    kmInterval:2000,dayInterval:100,baseDateConfirmed:false,baseKmConfirmed:false,hasReplacement:false}
  const project=(values:Partial<typeof component>,date='2026-01-01')=>
    maintenance(vehicle,{...component,...values},date)
  const empty=project({})
  assert.equal(empty.status,'unknown')
  assert.equal(empty.projectedDate,null)
  assert.equal(empty.remainingKm,null)
  const late=project({baseKmConfirmed:true})
  assert.equal(late.remainingKm,-150)
  assert.equal(late.status,'overdue')
  assert.equal(late.evidence,'partial')
  assert.equal(late.calendarDueDate,null)
  assert.equal(project({baseDateConfirmed:true},'2026-04-11').status,'due')
  assert.equal(project({baseDateConfirmed:true},'2026-04-04').remainingDays,7)
  assert.equal(project({hasReplacement:true,kmInterval:2150}).status,'due')
  assert.equal(project({hasReplacement:true,kmInterval:2151}).status,'soon')
  assert.equal(project({hasReplacement:true,kmInterval:4000}).status,'scheduled')
})
