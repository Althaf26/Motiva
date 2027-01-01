import { z } from 'zod'
import { ApiError } from './errors'
import { prisma } from './prisma'
import { today } from './health'

export const imageSchema=z.object({
  imageBase64:z.string().max(5_592_450).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
}).strict().transform(({imageBase64},ctx)=>{
  const [type,content]=imageBase64.split(',')
  const bytes=Buffer.from(content,'base64')
  const match=type.includes('jpeg')?bytes.subarray(0,3).toString('hex')==='ffd8ff':
    type.includes('png')?bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a':
    bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'
  if(bytes.length>4*1024*1024||bytes.length<32||!match||bytes.toString('base64')!==content){
    ctx.addIssue({code:'custom',message:'Gunakan foto JPEG, PNG, atau WebP paling besar 4 MB.'})
    return z.NEVER
  }
  return {content}
})

export function parseReading(text:string){
  const found=new Map<number,number>()
  // Avoid confusing trip, clock, speed and RPM indicators with the total reading.
  const lines=text.toUpperCase().split(/[\r\n]+/).map(s=>s.trim()).filter(Boolean)
  lines.forEach((line,i)=>{
    if(/\b(TRIP|CLOCK|RPM|AVG|RANGE)\b|KM\s*\/\s*(H|J)|\d:\d/.test(line))return
    const marker=/\b(ODO|ODOMETER|TOTAL)\b/.test(line)||/^(ODO|ODOMETER|TOTAL)$/.test(lines[i-1]??'')
    const units=/\bKM\b/.test(line)||lines[i+1]==='KM'
    if(!marker&&!units)return
    const numbers=line.match(/\d{1,3}(?:[., ]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g)??[]
    if(numbers.length!==1)return
    const n=Number(numbers[0].replace(/[., ](?=\d{3}(?:\D|$))/g,'').replace(',','.'))
    if(Number.isFinite(n)&&n>=0&&n<=999999999.99&&(marker||n>=1000))
      found.set(n,Math.max(found.get(n)??0,(marker?2:0)+(units?1:0)))
  })
  const rows=[...found].sort((a,b)=>b[1]-a[1])
  if(!rows.length||rows[0][1]===rows[1]?.[1])throw new ApiError(422,'OCR_UNCLEAR','Angka ODO kurang jelas. Gunakan foto lain atau masukkan secara manual.')
  return rows[0][0]
}
export async function readOdometer(userId:string,id:string,content:string){
  await prisma.vehicle.findFirstOrThrow({where:{id,userId,archivedAt:null},select:{id:true}})
  const apiKey=process.env.GOOGLE_VISION_API_KEY
  if(!apiKey)throw new ApiError(503,'OCR_DISABLED','Pembacaan foto belum diaktifkan. Gunakan input manual.')
  const key='ocr:'+today()+':'+userId
  const accepted=await prisma.$executeRaw`
    INSERT INTO integration_quotas (key,used,expires_at) VALUES (${key},1,now()+interval '2 days')
    ON CONFLICT (key) DO UPDATE SET used=integration_quotas.used+1 WHERE integration_quotas.used<20`
  if(!accepted)throw new ApiError(429,'OCR_QUOTA','Batas pembacaan foto hari ini tercapai.')
  let value:unknown
  try{
    const resp=await fetch('https://vision.googleapis.com/v1/images:annotate',{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),
      headers:{'Content-Type':'application/json','X-Goog-Api-Key':apiKey},
      body:JSON.stringify({requests:[{image:{content},features:[{type:'TEXT_DETECTION',maxResults:1}]}]})
    })
    if(!resp.ok)throw new Error()
    value=await resp.json()
  }catch{throw new ApiError(502,'OCR_PROVIDER','Layanan pembacaan foto tidak tersedia.')}
  const schema=z.object({responses:z.array(z.object({fullTextAnnotation:z.object({text:z.string()}).optional(),error:z.unknown().optional()})).min(1)})
  const result=schema.safeParse(value)
  if(!result.success||result.data.responses[0].error)throw new ApiError(502,'OCR_PROVIDER','Foto tidak dapat diproses oleh penyedia.')
  const odometerValue=parseReading(result.data.responses[0].fullTextAnnotation?.text??'')
  return {odometerValue,requiresConfirmation:true}
}
