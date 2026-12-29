import { z } from 'zod'
import { TransmissionType } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { zones } from '@/lib/health'
import presets from './presets.json'

const item=z.object({
  code:z.string().min(1),name:z.string().min(1),category:z.string(),zoneKey:z.enum(zones),
  applicableTransmissions:z.array(z.nativeEnum(TransmissionType)).min(1),
  defaultKmInterval:z.number().int().positive(),defaultDayInterval:z.number().int().positive(),
  educationDesc:z.string(),wearSymptoms:z.string(),displayOrder:z.number().int()
})
async function seed(){
  const templates=await z.array(item).parseAsync(presets)
  for(const transmission of Object.values(TransmissionType)){
    const included=templates.filter(t=>t.applicableTransmissions.includes(transmission))
    if(new Set(included.map(t=>t.zoneKey)).size!==zones.length)throw Error('Preset tidak lengkap untuk '+transmission)
  }
  await prisma.$transaction(async tx=>{
    for(const t of templates)await tx.componentTemplate.upsert({where:{code:t.code},create:t,update:t})
  })
  console.log(templates.length+' preset dimuat untuk empat tipe motor.')
}
seed().catch(()=>{console.error('Gagal memuat preset. Periksa koneksi dan migrasi.');process.exitCode=1}).finally(()=>prisma.$disconnect())
