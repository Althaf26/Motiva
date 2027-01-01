import { Prisma } from '@prisma/client'
import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { prisma, type Tx } from './prisma'
import { ApiError, serial } from './errors'

const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export function canonical(value:unknown):string {
  if(value instanceof Date)return JSON.stringify(value.toISOString())
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']'
  if(value&&typeof value==='object')return '{'+Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}'
  return JSON.stringify(value)??'null'
}

export async function lockVehicle(tx:Tx,userId:string,vehicleId:string, includeArchived=false){
  await tx.$queryRaw`SELECT id FROM vehicles WHERE id=${vehicleId}::uuid AND user_id=${userId}::uuid FOR UPDATE`
  const vehicle = await tx.vehicle.findFirstOrThrow({where:{id:vehicleId,userId}})
  if (vehicle.archivedAt && !includeArchived)
    throw new ApiError(409,'VEHICLE_ARCHIVED','Motor diarsipkan. Pulihkan sebelum mengubah data.')
  return vehicle
}
export async function lockOwner(tx:Tx,userId:string){
  await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`
}

export async function write<T>({req,userId,body}:{req:NextRequest;userId:string;body:unknown},operation:(tx:Tx)=>Promise<T>):Promise<T>{
  const key=req.headers.get('idempotency-key')
  if(key!==null&&!/^[A-Za-z0-9._:-]{1,128}$/.test(key))
    throw new ApiError(400,'INVALID_IDEMPOTENCY_KEY','Gunakan kunci unik 1 sampai 128 karakter ASCII.')
  const id=key?hash(JSON.stringify([userId,req.method,req.nextUrl.pathname.replace(/\/$/,''),key])):null
  const requestHash=id?hash(canonical(body)):''
  for(let attempt=0;;attempt++){
    try{
      return await prisma.$transaction(async tx=>{
        if(id){
          // Lock across all server replicas. The stored record and domain writes commit together.
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id},0))::text AS lock`
          const prev=await tx.idempotencyKey.findUnique({where:{id}})
          if(prev && prev.expiresAt>new Date()){
            if(prev.requestHash!==requestHash)throw new ApiError(409,'IDEMPOTENCY_CONFLICT','Kunci ini sudah digunakan untuk permintaan berbeda.')
            return prev.response as T
          }
          if(prev)await tx.idempotencyKey.delete({where:{id}})
        }
        const data=await operation(tx)
        if(id)await tx.idempotencyKey.create({data:{id,requestHash,response:serial(data)??Prisma.JsonNull,expiresAt:new Date(Date.now()+86400000)}})
        return data
      },{isolationLevel:Prisma.TransactionIsolationLevel.ReadCommitted})
    }catch(e){
      const err=e as {code?:string;meta?:{code?:string}}
      if(attempt>=2||!(err.code==='P2034'||['40001','40P01'].includes(err.meta?.code??'')))throw e
      await new Promise(resolve=>setTimeout(resolve,20*(attempt+1)+Math.random()*25))
    }
  }
}

