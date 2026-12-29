import { randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { authenticate, type AuthUser } from './auth'
import { ApiError, serial } from './errors'
export { ApiError } from './errors'
type Dict = Record<string, string>
type Opt = z.ZodTypeAny | undefined
type Input<T extends Opt,D> = T extends z.ZodTypeAny ? z.output<T> : D
type Context<B extends Opt,Q extends Opt> = {
  req:NextRequest; params:Dict; body:Input<B,undefined>; query:Input<Q,Dict>; user:AuthUser
}
export function ok(data:unknown,status=200) {
  return NextResponse.json({success:true,data:serial(data),meta:{timestamp:new Date().toISOString()}},{status})
}
function asError(e:unknown):ApiError {
  if(e instanceof ApiError) return e
  if(e instanceof z.ZodError) return new ApiError(422,'INVALID_INPUT','Periksa kembali isian Anda.',{
    fields:e.issues.map(({path,code,message})=>({path:path.join('.'),code,message})).slice(0,32)
  })
  const code=(e as {code?:string}|null)?.code
  if(code==='P2002')return new ApiError(409,'ALREADY_EXISTS','Data sudah terdaftar.')
  if(code==='P2025')return new ApiError(404,'NOT_FOUND','Data tidak ditemukan.')
  if(code==='P2003'||code==='P2034')return new ApiError(409,'WRITE_CONFLICT','Data berubah. Muat ulang dan coba lagi.')
  if(code==='P2024'||code==='P1001'||code==='P1002'||code==='P1017')return new ApiError(503,'DB_UNAVAILABLE','Layanan data belum tersedia.')
  if(code==='P2000'||code==='P2020'||code==='P2033')return new ApiError(422,'OUT_OF_RANGE','Nilai di luar batas yang diizinkan.')
  return new ApiError(500,'INTERNAL_ERROR','Terjadi kesalahan pada server.')
}
function normalize(obj: unknown,depth=0):unknown {
  if (depth>15) throw new ApiError(422,'INVALID_INPUT','Struktur data terlalu dalam.')
  if (typeof obj==='string' && /[\0\uD800-\uDFFF]/u.test(obj))
    throw new ApiError(422,'INVALID_TEXT','Teks mengandung karakter yang tidak didukung.')
  if (Array.isArray(obj)) return obj.map(v=>normalize(v,depth+1))
  if (!obj || typeof obj!=='object') return obj
  const out:Record<string,unknown>={}
  for (const [key,value] of Object.entries(obj)) {
    const name=key.replace(/_([a-z])/g,(_,s:string)=>s.toUpperCase())
    if (['__proto__','prototype','constructor'].includes(key)||Object.hasOwn(out,name))
      throw new ApiError(422,'AMBIGUOUS_KEY','Nama field ganda atau tidak didukung.')
    out[name]=normalize(value,depth+1)
  }
  return out
}
async function readBody(req:NextRequest,max:number) {
  const large=()=>new ApiError(413,'BODY_TOO_LARGE','Ukuran permintaan terlalu besar.')
  if (Number(req.headers.get('content-length'))>max) throw large()
  const reader=req.body?.getReader()
  if (!reader) return {}
  const parts:Buffer[]=[]
  let length=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    length+=value.byteLength
    if(length>max) {await reader.cancel();throw large()}
    parts.push(Buffer.from(value))
  }
  if(!length)return {}
  if(!/^application\/json\s*(?:;|$)/i.test(req.headers.get('content-type')||''))throw new ApiError(415,'JSON_REQUIRED','Gunakan application/json.')
  let obj
  try { obj=JSON.parse(Buffer.concat(parts).toString('utf8')) }
  catch { throw new ApiError(400,'INVALID_JSON','Format JSON tidak valid.') }
  return normalize(obj)
}
export function isPro(user:AuthUser) {
  return user.subscriptionTier==='pro' && (!user.subscriptionExpiresAt || new Date(user.subscriptionExpiresAt)>new Date())
}

export function route<B extends Opt=undefined,Q extends Opt=undefined>(
  options:{public?:boolean;pro?:boolean;body?:B;query?:Q;status?:number;maxBytes?:number},
  handle:(ctx:Context<B,Q>)=>Promise<unknown>|unknown,
){
  return async (req:NextRequest,context:{params:Promise<Dict>}):Promise<Response>=>{
    const requestId=randomUUID()
    let response:Response
    try {
      const params=await context.params
      for(const [key,value] of Object.entries(params??{})) if(key.endsWith('Id')) z.string().uuid().parse(value)
      if(!['GET','HEAD'].includes(req.method)){
        const origin=req.headers.get('origin')
        const trusted=process.env.APP_URL ? new URL(process.env.APP_URL).origin : req.nextUrl.origin
        if (origin && origin!==trusted) throw new ApiError(403,'ORIGIN_DENIED','Asal permintaan tidak sesuai.')
        if(['POST','PATCH','PUT'].includes(req.method)&&!options.body)throw new ApiError(500,'SCHEMA_MISSING','Skema permintaan belum tersedia.')
      }
      // Parse and validate inputs before authentication accesses any table.
      const body=options.body?.parse(await readBody(req,options.maxBytes??(req.nextUrl.pathname.endsWith('/trips')?2_100_000:96_000)))
      const entries=[...req.nextUrl.searchParams]
      if(entries.length!==new Set(entries.map(([name])=>name)).size)
        throw new ApiError(422,'AMBIGUOUS_KEY','Parameter kueri tidak boleh berulang.')
      const qs=normalize(Object.fromEntries(entries))
      const query=options.query?options.query.parse(qs):qs
      const user=options.public ? undefined : await authenticate(req)
      if(options.pro&&(!user||!isPro(user)))throw new ApiError(403,'PRO_REQUIRED','Fitur ini memerlukan paket Pro aktif.')
      const result=await handle({req,user,params,body,query} as Context<B,Q>)
      response=result instanceof Response ? result : ok(result,options.status)
    }catch(e){
      const error=asError(e)
      if(error.status>=500)console.error(JSON.stringify({requestId,code:error.code,source:e instanceof Error?e.name:'unknown'}))
      response=NextResponse.json({success:false,error:{code:error.code,message:error.message,details:serial(error.details)}},{status:error.status})
    }
    response.headers.set('X-Request-ID',requestId)
    response.headers.set('Cache-Control','private, no-store, max-age=0')
    response.headers.set('X-Content-Type-Options','nosniff')
    return response
  }
}

