import {readFileSync} from 'node:fs'
import {prisma} from '@/lib/prisma'
import {registerPartner,partnerInput} from '@/lib/partner'

async function main(){
  const path=process.argv[2]
  if(!path)throw Error('Gunakan npm run db:partner -- <file.json> [--promote]')
  const d=partnerInput.parse(JSON.parse(readFileSync(path,'utf8')))
  await prisma.$transaction(async tx=>{
    if(process.argv[3]==='--promote'){
      const u=await tx.user.findFirstOrThrow({where:{email:d.ownerEmail,role:'rider',vehicles:{none:{}}}})
      await tx.user.update({where:{id:u.id},data:{role:'workshop_admin'}})
      await tx.authSession.updateMany({where:{userId:u.id},data:{revokedAt:new Date()}})
    }
    await registerPartner(tx,d)
  })
  console.log('Bengkel mitra tersimpan.')
}
main().catch(()=>{console.error('Periksa JSON, akun pemilik dan slug bengkel. Transaksi dibatalkan.');process.exitCode=1}).finally(()=>prisma.$disconnect())
