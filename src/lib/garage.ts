import { requireOdometer, odometerView } from './odometer-state'
import { z } from 'zod'
import { Prisma, TransmissionType } from '@prisma/client'
import { lockOwner,lockVehicle } from './db'
import { ApiError } from './errors'
import { today,zones } from './health'
import type { Tx } from './prisma'

const name=(n:number)=>z.string().trim().min(1).max(n)
const km=z.number().nonnegative().max(999999999.99).refine(n=>Math.round(n*100)/100===n)
const date=z.string().date().refine(d=>d>='1900-01-01'&&d<=today(),'Tanggal acuan tidak valid.')
const days=z.array(z.number().int().min(1).max(7)).max(7).refine(d=>new Set(d).size===d.length,'Hari tidak boleh berulang.')
const editable=z.object({
  brand:name(60), model:name(80), nickname:name(80).optional(),
  plateNumber:z.string().trim().max(20).toUpperCase().nullable().optional(),
  year:z.number().int().min(1900).max(new Date().getFullYear()+1).nullable().optional(),
  paintHex:z.string().regex(/^#[a-fA-F0-9]{6}$/).optional(),
  dailyAvgKm:z.number().min(0).max(9999.9).refine(n=>Math.round(n*10)/10===n).optional(),
  autoEstimateEnabled:z.boolean().optional(), autoEstimateDays:days.optional(),
  isPrimary:z.boolean().optional()
}).strict()
export const vehicleSchema=editable.extend({
  transmissionType:z.nativeEnum(TransmissionType),currentOdometer:km.default(0)
})
export const patchSchema=editable.partial().refine(d=>Object.keys(d).length>0)
export const partInput=z.object({
  customName:name(100).optional(),zoneKey:z.enum(zones).optional(),
  kmInterval:z.number().int().min(1).max(10000000).optional(),
  dayInterval:z.number().int().min(1).max(36500).optional(),
  lastServiceOdo:km.optional(),lastServiceDate:date.optional(),
  notes:z.string().trim().max(2000).nullable().optional()
}).strict()
export const componentSchema=partInput.extend({templateId:z.string().uuid().optional()})
  .refine(x=>!!x.templateId||!!(x.customName&&x.zoneKey&&x.dayInterval&&x.kmInterval),'Isi nama, zona, dan interval komponen.')
export const changeSchema=partInput.extend({isActive:z.boolean().optional()}).refine(v=>Object.keys(v).length>0)
export const odoSchema=z.object({
  odometerValue:km, forceOverride:z.boolean().default(false),
  source:z.enum(['manual','ocr']).default('manual'), expectedOdometer:km.optional(), firstReading:z.literal(true).optional()
}).strict()

function settings(enabled:boolean,avg:number,week:number[]){
  if(enabled&&(!(avg>0)||!week.length))throw new ApiError(422,'INVALID_SCHEDULE','Pilih hari dan isi jarak rata-rata di atas nol.')
}
export async function addVehicle(tx:Tx,userId:string,body:z.infer<typeof vehicleSchema>){
  const {isPrimary,...d}=body
  settings(!!d.autoEstimateEnabled,d.dailyAvgKm??20,d.autoEstimateDays??[1,2,3,4,5])
  await lockOwner(tx,userId)
  const first=!(await tx.vehicle.findFirst({where:{userId,archivedAt:null},select:{id:true}}))
  if(isPrimary&&!first)await tx.vehicle.updateMany({where:{userId,isPrimary:true},data:{isPrimary:false}})
  const templates=await tx.componentTemplate.findMany({where:{applicableTransmissions:{has:d.transmissionType}}})
  if(!templates.length)throw new ApiError(503,'PRESETS_MISSING','Preset belum dimuat oleh pengelola.')
  const date=new Date(today())
  return tx.vehicle.create({data:{...d,userId,isPrimary:first||!!isPrimary,
    nickname:d.nickname??(d.brand+' '+d.model).slice(0,80),autoEstimateThrough:date,
    odometerLogs:{create:{source:'manual',odometerValue:d.currentOdometer,deltaKm:0}},
    components:{createMany:{data:templates.map(t=>({
      templateId:t.id,customName:t.name,zoneKey:t.zoneKey,kmInterval:t.defaultKmInterval,dayInterval:t.defaultDayInterval,
      baseServiceDate:date,lastServiceDate:date,baseServiceOdo:d.currentOdometer,lastServiceOdo:d.currentOdometer
    }))}}
  }})
}
export async function changeVehicle(tx:Tx,userId:string,id:string,d:z.infer<typeof patchSchema>){
  await lockOwner(tx,userId)
  const current=await lockVehicle(tx,userId,id)
  if(d.autoEstimateEnabled&&(current.estimateLocked||!current.odometerKnown))
    throw new ApiError(409,'ESTIMATE_DISABLED','Estimasi penambahan odometer tidak tersedia untuk motor ini.')
  settings(d.autoEstimateEnabled??current.autoEstimateEnabled,d.dailyAvgKm??Number(current.dailyAvgKm),d.autoEstimateDays??current.autoEstimateDays)
  if(current.isPrimary&&d.isPrimary===false)throw new ApiError(409,'PRIMARY_REQUIRED','Pilih motor utama yang lain terlebih dahulu.')
  if(d.isPrimary&&!current.isPrimary)await tx.vehicle.updateMany({where:{userId,isPrimary:true},data:{isPrimary:false}})
  const scheduleChanged=(d.autoEstimateEnabled!==undefined&&d.autoEstimateEnabled!==current.autoEstimateEnabled)||
    (d.dailyAvgKm!==undefined&&d.dailyAvgKm!==Number(current.dailyAvgKm))||
    (d.autoEstimateDays!==undefined&&d.autoEstimateDays.join()!==current.autoEstimateDays.join())
  return odometerView(await tx.vehicle.update({where:{id,userId},data:{...d,...(scheduleChanged?{autoEstimateThrough:new Date(today())}:{})}}))
}
export async function removeVehicle(tx:Tx,userId:string,id:string) {
  await lockOwner(tx,userId)
  const current=await lockVehicle(tx,userId,id)
  await tx.handoverSession.updateMany({where:{vehicleId:id,riderUserId:userId,status:'connected'},data:{status:'revoked'}})
  await tx.vehicle.delete({where:{id,userId}})
  if(current.isPrimary){
    const next=await tx.vehicle.findFirst({where:{userId,archivedAt:null},orderBy:[{createdAt:'asc'},{id:'asc'}],select:{id:true}})
    if(next)await tx.vehicle.update({where:{id:next.id,userId},data:{isPrimary:true}})
  }
  return {id,deleted:true}
}
function assertBase(odo:number|undefined,current:Prisma.Decimal){
  if(odo!==undefined&&current.lt(odo))throw new ApiError(422,'INVALID_BASELINE','Acuan komponen melebihi odometer kendaraan.')
}
export async function addComponent(tx:Tx,userId:string,vehicleId:string,d:z.infer<typeof componentSchema>){
  const v=await lockVehicle(tx,userId,vehicleId)
  const t=d.templateId?await tx.componentTemplate.findFirstOrThrow({where:{id:d.templateId,applicableTransmissions:{has:v.transmissionType}}}):null
  if(d.lastServiceOdo!==undefined) requireOdometer(v)
  assertBase(d.lastServiceOdo,v.currentOdometer)
  const odo=d.lastServiceOdo??v.currentOdometer,when=new Date(d.lastServiceDate??today())
  return tx.vehicleComponent.create({data:{vehicleId,templateId:t?.id,
    customName:d.customName??t!.name,zoneKey:d.zoneKey??t!.zoneKey,notes:d.notes,
    kmInterval:d.kmInterval??t!.defaultKmInterval,dayInterval:d.dayInterval??t!.defaultDayInterval,
    baseKmConfirmed:d.lastServiceOdo!==undefined,baseDateConfirmed:d.lastServiceDate!==undefined,
    lastServiceOdo:odo,lastServiceDate:when,baseServiceOdo:odo,baseServiceDate:when}})
}
export async function changeComponent(tx:Tx,userId:string,vehicleId:string,id:string,d:z.infer<typeof changeSchema>){
  const v=await lockVehicle(tx,userId,vehicleId)
  if(d.lastServiceOdo!==undefined) requireOdometer(v)
  assertBase(d.lastServiceOdo,v.currentOdometer)
  const {lastServiceOdo:odo,lastServiceDate:date,...rest}=d
  const current=await tx.vehicleComponent.findFirstOrThrow({where:{id,vehicleId,vehicle:{userId}}})
  const baseChanged=(odo!==undefined&&(!current.baseKmConfirmed||!current.lastServiceOdo.equals(odo)))||
    (date!==undefined&&(!current.baseDateConfirmed||date!==current.lastServiceDate.toISOString().slice(0,10)))
  if(baseChanged&&await tx.serviceRecordItem.findFirst({where:{vehicleComponentId:id,action:'replace',serviceRecord:{vehicleId,vehicle:{userId}}}}))
    throw new ApiError(409,'BASELINE_LOCKED','Acuan sudah mengikuti catatan penggantian. Perbaiki melalui riwayat servis.')
  return tx.vehicleComponent.update({where:{id,vehicleId,vehicle:{userId}},data:{...rest,...(baseChanged?{
    ...(odo!==undefined?{baseKmConfirmed:true,lastServiceOdo:odo,baseServiceOdo:odo}:{}),
    ...(date?{baseDateConfirmed:true,lastServiceDate:new Date(date),baseServiceDate:new Date(date)}:{})
  }:{})}})
}
export async function changeOdo(tx:Tx,userId:string,vehicleId:string,d:z.infer<typeof odoSchema>){
  const v=await lockVehicle(tx,userId,vehicleId)
  if(d.firstReading){
    if(v.odometerKnown)throw new ApiError(409,'STALE_READING','Pembacaan pertama sudah disimpan.')
    if(d.expectedOdometer!==undefined||d.forceOverride||d.source!=='manual')
      throw new ApiError(422,'INVALID_BASELINE','Konfirmasikan pembacaan fisik pertama.')
    return odometerView(await tx.vehicle.update({where:{id:vehicleId,userId},data:{
      currentOdometer:d.odometerValue,odometerKnown:true,isOdometerEstimated:false,
      autoEstimateThrough:new Date(today()),
      odometerLogs:{create:{deltaKm:0,odometerValue:d.odometerValue,source:'manual'}}
    }}))
  }
  requireOdometer(v)
  if(d.expectedOdometer!==undefined&&!v.currentOdometer.equals(d.expectedOdometer))throw new ApiError(409,'STALE_READING','Odometer telah berubah. Muat ulang sebelum menyimpan.')
  const deltaKm=new Prisma.Decimal(d.odometerValue).minus(v.currentOdometer)
  if(deltaKm.lt(0)){
    if(!d.forceOverride)throw new ApiError(409,'ODOMETER_DECREASE','Angka menurun. Konfirmasikan koreksi terlebih dahulu.')
    const past=await tx.serviceRecord.findFirst({where:{vehicleId,vehicle:{userId},odometerAtService:{gt:d.odometerValue}},select:{id:true}})
    const base=await tx.vehicleComponent.findFirst({
      where:{vehicleId,vehicle:{userId},lastServiceOdo:{gt:d.odometerValue},
        OR:[{baseKmConfirmed:true},{hasReplacement:true}]},
      select:{id:true}
    })
    if(past||base)throw new ApiError(409,'BELOW_SERVICE','Angka lebih kecil dari acuan komponen atau riwayat servis.')
    // Move only unconfirmed registration placeholders with a downward correction.
    await tx.vehicleComponent.updateMany({
      where:{vehicleId,vehicle:{userId},baseKmConfirmed:false,hasReplacement:false,
        baseServiceOdo:{gt:d.odometerValue}},
      data:{baseServiceOdo:d.odometerValue,lastServiceOdo:d.odometerValue}
    })
  }
  return tx.vehicle.update({where:{id:vehicleId,userId},data:{currentOdometer:d.odometerValue,isOdometerEstimated:false,autoEstimateThrough:new Date(today()),
    odometerLogs:{create:{deltaKm,odometerValue:d.odometerValue,source:d.source}}}})
}

