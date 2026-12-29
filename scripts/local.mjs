import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {parseEnv} from 'node:util'
function run(exe,args) {
  const res=spawnSync(exe,args,{stdio:'inherit'})
  if(res.error||res.status!==0)throw Error('Proses gagal. Periksa Node, Docker Compose, dan pesan di atas.')
}
const random=()=>randomBytes(32).toString('hex')
const envFile='.env'
if(!existsSync(envFile)){
  const key=random()
  const defaults=readFileSync('.env.example','utf8')
    .replace('REPLACE',key).replace(/^POSTGRES_PASSWORD=$/m,'POSTGRES_PASSWORD='+key)
    .replace(/^JWT_SECRET=$/m,'JWT_SECRET='+random())
    .replace(/^TEST_DATABASE_URL=$/m,'TEST_DATABASE_URL=postgresql://motiva:'+key+'@127.0.0.1:55432/motiva_test?schema=public')
    .replace('OTP_DEV_MODE=false','OTP_DEV_MODE=true')
  writeFileSync(envFile,defaults,{mode:0o600,flag:'wx'})
}
const cfg=parseEnv(readFileSync(envFile,'utf8'))
const expected='postgresql://motiva:'+cfg.POSTGRES_PASSWORD+'@127.0.0.1:55432/motiva?schema=public'
if(cfg.DATABASE_URL!==expected||cfg.APP_URL!=='http://localhost:3000'||cfg.OTP_DEV_MODE!=='true'||
  !/^[a-f0-9]{64}$/.test(cfg.POSTGRES_PASSWORD)||cfg.NOTIFICATION_DELIVERY_ENABLED==='true'||existsSync('.env.local')||
  (process.env.DATABASE_URL&&process.env.DATABASE_URL!==expected)||process.env.NODE_ENV==='production'){
  throw Error('Konfigurasi sudah ada dan berbeda. setup:local hanya untuk folder dan database pengembangan terpisah. Lihat README.md.')
}
Object.assign(process.env,cfg)
run('docker',['compose','-f','compose.local.yaml','up','-d','--wait'])
if(cfg.TEST_DATABASE_URL===expected.replace('/motiva?', '/motiva_test?')){
  const init=spawnSync('docker',['compose','-f','compose.local.yaml','exec','-T','db','psql','-U','motiva','-d','motiva','-v','ON_ERROR_STOP=1'],{
    input:"SELECT 'CREATE DATABASE motiva_test' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='motiva_test')\\gexec\n",stdio:['pipe','inherit','inherit']
  })
  if(init.status!==0)throw Error('Database pengujian lokal belum terbentuk.')
}
for(const task of ['db:generate','db:migrate','db:seed','db:demo'])run(process.execPath,[process.env.npm_execpath,'run',task])
console.log('Siap. Jalankan npm run dev, lalu npm run worker di terminal lain.')
