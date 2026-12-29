import {existsSync,readdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
if(existsSync('.env'))process.loadEnvFile('.env')
if(!process.env.TEST_DATABASE_URL)throw Error('Isi TEST_DATABASE_URL untuk database uji khusus di localhost.')
const url=new URL(process.env.TEST_DATABASE_URL)
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!url.protocol.startsWith('postgres')||process.env.NODE_ENV==='production')
  throw Error('Gunakan PostgreSQL lokal terpisah untuk pengujian.')
if(process.env.DATABASE_URL){
  const live=new URL(process.env.DATABASE_URL)
  if((live.port||'5432')===(url.port||'5432')&&decodeURIComponent(live.pathname)===decodeURIComponent(url.pathname))
    throw Error('Pisahkan database pengujian dari database aplikasi.')
}
const env={...process.env,APP_URL:'http://localhost:3000',DATABASE_URL:url.href,OTP_DEV_MODE:'true',
  JWT_SECRET:randomBytes(48).toString('hex'),NODE_ENV:'test',TRUST_PROXY_IP:'false',NEXT_TELEMETRY_DISABLED:'1',
  GOOGLE_CLIENT_ID:'',GOOGLE_VISION_API_KEY:'',REDIS_URL:'',NOTIFICATION_DELIVERY_ENABLED:'false',
  OTP_WEBHOOK_URL:'',OTP_WEBHOOK_SECRET:'',NOTIFICATION_WEBHOOK_URL:'',NOTIFICATION_WEBHOOK_SECRET:''}
const run=(args)=>{const r=spawnSync(process.execPath,args,{env,stdio:'inherit'});if(r.status!==0)process.exit(r.status||1)}
run(['node_modules/prisma/build/index.js','migrate','deploy'])
run(['--import','tsx','prisma/seed.ts'])
if(process.argv.includes('--http'))run(['--import','tsx','tests/http.ts'])
else run(['--import','tsx','--test','--test-concurrency=1',...readdirSync('tests/integration').filter(f=>f.endsWith('.test.ts')).map(f=>'tests/integration/'+f)])

