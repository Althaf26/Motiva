import fs from 'node:fs'
import assert from 'node:assert/strict'
const root='src/app/api/v1'
const docs=fs.readFileSync('docs/spesifikasi/spesifikasi_rest_api_motiva.md','utf8')
const spec=Array.from(docs.matchAll(/^\* \x60(GET|POST|PATCH|DELETE) ([^\x60]+)\x60 — (.+)$/gm),m=>[m[1]+' '+m[2].split('?')[0],m[3]])
assert.equal(spec.length,34, 'Periksa dokumen dan jumlah operasi spesifikasi.')
const found=new Map()
for(const f of fs.readdirSync(root,{recursive:true})){
  const name=f.replaceAll('\\','/')
  if(!name.endsWith('/route.ts'))continue
  const path='/'+name.replace(/\/route\.ts$/,'').replace(/\[(\w+)\]/g,':$1')
  const file=root+'/'+name
  const content=fs.readFileSync(file,'utf8')
  for(const m of content.matchAll(/export\s+const\s+(GET|POST|DELETE|PATCH|PUT)\s*=\s*route\s*\(\s*\{([^}]*)\}/g)){
    const method=m[1],options=m[2]
    const k=method+' '+path
    if(method==='POST'||method==='PATCH')assert.match(options,/\bbody\s*:/,k+' tanpa skema')
    assert(!found.has(k),'Operasi ganda '+k)
    found.set(k,{file,access:/\bpublic:\s*true/.test(options)?'Sesi atau publik':/\bpro:\s*true/.test(options)?'Pro':path.startsWith('/workshop/')?'Mitra':path.startsWith('/handover/')?'Pengendara':'Akun'})
  }
}
const required=new Map(spec)
for(const k of required.keys())assert(found.has(k),'Operasi belum ada '+k)
const extra={
  'GET /garage/setup':'Katalog terverifikasi, draf akun dan status simpan',
  'POST /garage/setup':'Kelola draf, tinjau dan konfirmasi tambah motor',
  'GET /vehicles/:vehicleId/lifecycle':'Baca status dan histori pengingat kendaraan',
  'POST /vehicles/:vehicleId/lifecycle':'Arsipkan atau pulihkan kendaraan',
  'GET /config':'Konfigurasi publik tanpa kunci rahasia',
  'GET /health':'Kesiapan PostgreSQL, PostGIS dan preset',
  'POST /auth/claim':'Google Sign-In dan klaim identitas akun lama',
  'POST /auth/email':'Registrasi rider, verifikasi email, masuk dan reset kata sandi',
  'GET /me/onboarding':'Baca status onboarding rider',
  'PATCH /me/onboarding':'Simpan pilihan Nanti saja',
  'POST /auth/logout':'Cabut sesi aktif dan hapus cookie',
  'POST /auth/session/revoke':'Cabut sesi asal berdasarkan bearer tanpa mengubah cookie',
  'PATCH /me/preferences':'Ubah kanal pengingat',
  'DELETE /me/push-subscriptions':'Lepaskan langganan perangkat',
  'GET /vehicles/:vehicleId/service-records/:recordId':'Baca satu catatan servis',
  'GET /workshop/handover/sessions/:token':'Pantau status dan batas waktu sesi bengkel',
  'GET /workshop/me':'Daftar bengkel yang dikelola akun',
  'POST /handover/sessions/:token/revoke':'Cabut izin berbagi kendaraan',
  'POST /workshop/handover/sessions/:token/revoke':'Batalkan sesi dari sisi bengkel',
  'GET /fleet/overview':'Ringkasan perawatan beberapa motor milik pengendara Pro'
}
const quote=s=>String.fromCharCode(96)+s+String.fromCharCode(96)
function table(rows) {
  const text=['| Operasi | Akses | Kegunaan |','| --- | --- | --- |']
  for(const [key,desc] of rows){
    const {access}=found.get(key)
    text.push('| '+quote(key)+' | '+access+' | '+desc+' |')
  }
  return text.join('\n')
}
const more=[...found.keys()].filter(k=>!required.has(k)).sort().map(k=>[k,extra[k]||'Lihat implementasi rute'])
const md=['# Indeks API Motiva',
  'Awalan semua rute ialah '+quote('/api/v1')+'. Gunakan metode dan jalur di bawah, lalu ganti parameter berawalan tanda titik dua dengan nilai sebenarnya. Nama parameter kueri dan contoh muatan dijelaskan dalam panduan per modul.',
  'Kirim JSON UTF-8. Nama kolom permintaan dapat memakai camelCase atau snake_case. Respons memakai camelCase. Sertakan '+quote('Authorization: Bearer <accessToken>')+' untuk akses akun. Refresh menggunakan cookie HttpOnly. Peran, paket, dan kepemilikan diperiksa server.',
  'Respons JSON yang berhasil memuat '+quote('success')+', '+quote('data')+' dan '+quote('meta.timestamp')+'. Ekspor PDF mengembalikan berkas biner. Untuk kegagalan gunakan '+quote('error.code')+', '+quote('error.message')+' dan '+quote('error.details')+'. Cantumkan '+quote('X-Request-ID')+' saat melaporkan masalah. Jangan kirim token atau OTP dalam laporan.',
  '## '+spec.length+' operasi dalam spesifikasi',table(spec),
  '## '+more.length+' operasi tambahan',table(more),
  '## Panduan per modul',
  '[Akun](auth.md) · [Garasi](garage.md) · [Servis dan perjalanan](records.md) · [Bengkel](workshop.md) · [Armada](fleet.md) · [Worker](jobs.md)',
  'Jalankan '+quote('npm run check:api')+' untuk memeriksa pemetaan metode dan jalur ke ekspor Route Handler. Pengujian perilaku dijalankan secara terpisah. Perbarui dokumen ini melalui '+quote('npm run check:api -- --write')+'.',''].join('\n\n')
if(process.argv.includes('--write'))fs.writeFileSync('docs/api.md',md)
else assert(fs.readFileSync('docs/api.md','utf8')===md,'Perbarui docs/api.md setelah perubahan rute.')
console.log('Spesifikasi '+required.size+'/'+spec.length+' | Tambahan '+more.length+' | Total '+found.size)

