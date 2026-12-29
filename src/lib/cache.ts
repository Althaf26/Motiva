import Redis from 'ioredis'
let client:Redis|undefined
let coolUntil=0
function connection(){
  if(!process.env.REDIS_URL||Date.now()<coolUntil)return
  if(!client||client.status==='end'){
    client=new Redis(process.env.REDIS_URL,{connectTimeout:700,commandTimeout:850,maxRetriesPerRequest:0,
      retryStrategy:()=>null,enableReadyCheck:true,keyPrefix:'motiva:'})
    client.on('error',()=>{coolUntil=Date.now()+30000})
  }
  return client
}
/** Only cache public templates. Permissions, grants, and durable writes use PostgreSQL. */
export async function cache<T>(key:string,ttl:number,load:()=>Promise<T>):Promise<T>{
  let redis:Redis|undefined
  try{
    redis=connection()
    const hit=await redis?.get(key)
    if(hit)return JSON.parse(hit) as T
  }catch{coolUntil=Date.now()+30000}
  const data=await load()
  if(redis?.status==='ready')await redis.set(key,JSON.stringify(data),'EX',ttl).catch(()=>{})
  return data
}
