import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { GET } from '@/app/api/v1/fleet/overview/route'
import { signAccess } from '@/lib/auth-credentials'
import { shift, today } from '@/lib/health'
import { prisma } from '@/lib/prisma'

test('Pro fleet is restricted to the rider, summarizes active parts, and limits lists independently of totals', async t => {
  assert.equal(process.env.NODE_ENV, 'test')
  const savedSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = randomBytes(48).toString('base64url')
  const userId=randomUUID(), otherId=randomUUID(), sessionId=randomUUID()
  t.after(async () => {
    if (savedSecret===undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET=savedSecret
    try { await prisma.user.deleteMany({where:{id:{in:[userId,otherId]}}}) }
    finally { await prisma.$disconnect() }
  })
  await prisma.user.createMany({data:[userId,otherId].map(id=>({id,name:'Fleet fixture'}))})
  await prisma.authSession.create({data:{
    id:sessionId,userId,refreshHash:randomBytes(32).toString('hex'),expiresAt:new Date(Date.now()+600_000)
  }})
  const token = await signAccess(userId, sessionId)
  async function get(query='', authorized=true) {
    const req=new NextRequest('http://localhost:3000/api/v1/fleet/overview'+query,{
      headers:authorized ? {authorization:'Bearer '+token} : {}
    })
    const response=await GET(req,{params:Promise.resolve({})})
    const payload=await response.json()
    return {status:response.status, data:payload.data}
  }
  assert.equal((await get('',false)).status,401)
  assert.equal((await get()).status,403)
  await prisma.user.update({where:{id:userId},data:{subscriptionTier:'pro',subscriptionExpiresAt:new Date(0)}})
  assert.equal((await get()).status,403)
  await prisma.user.update({where:{id:userId},data:{subscriptionExpiresAt:null,role:'workshop_admin'}})
  assert.equal((await get()).status,403)
  await prisma.user.update({where:{id:userId},data:{role:'rider'}})
  for (const query of ['?limit=0','?limit=101','?days=366','?days=3.5','?userId='+otherId]) {
    assert.equal((await get(query)).status,422)
  }
  const vehicle={brand:'Test',model:'X',plateNumber:'private-plate',currentOdometer:900,dailyAvgKm:20}
  const part={zoneKey:'engine',lastServiceDate:new Date(today()),dayInterval:100,kmInterval:1000,lastServiceOdo:0,notes:'private-note'}
  await prisma.vehicle.create({data:{...vehicle,userId:otherId,nickname:'private-owner',
    components:{create:{...part,customName:'private-part'}}}})
  assert.deepEqual((await get()).data.vehicles,[])
  await prisma.vehicle.create({data:{...vehicle,userId,nickname:'A',components:{create:[
    {...part,customName:'Oli'}, {...part,customName:'Busi',lastServiceOdo:200},
    {...part,customName:'private-inactive',isActive:false,kmInterval:500}
  ]}}})
  await prisma.vehicle.create({data:{...vehicle,userId,nickname:'B',dailyAvgKm:0,components:{create:[
    {...part,customName:'Ban',lastServiceOdo:900,lastServiceDate:new Date(shift(today(),-100))},
    {...part,customName:'Rem',lastServiceOdo:900}
  ]}}})
  await prisma.vehicle.create({data:{...vehicle,userId,nickname:'C'}})
  const {status,data}=await get('?limit=1&days=5')
  assert.equal(status,200)
  assert.equal(data.vehicleCount,3)
  assert.equal(data.componentCount,4)
  assert.deepEqual(data.counts,{red:2,yellow:1,green:1})
  assert.equal(data.dueCount,2)
  assert.equal(data.priorities.length,1)
  assert.equal(data.priorities[0].customName,'Ban')
  assert.equal(data.upcoming.length,1)
  assert.equal(data.vehicles[0].nextDueDate,shift(data.asOf,5))
  assert.equal(data.vehicles[2].healthStatus,null)
  assert.equal(data.vehicles[2].nextDueDate,null)
  assert(!JSON.stringify(data).includes('private-'))
  assert(!JSON.stringify(data).includes(userId))
  const all=(await get('?days=0')).data
  assert.equal(all.dueCount,1)
  assert.equal(all.upcoming[0].estimatedDueDate,all.asOf)
  assert.deepEqual(all.priorities.map((part:{customName:string})=>part.customName),['Ban','Oli','Busi','Rem'])
})
