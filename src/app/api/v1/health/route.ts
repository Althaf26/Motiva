import { route, ApiError } from '@/lib/api'
import { prisma } from '@/lib/prisma'
export const dynamic='force-dynamic'
export const GET=route({public:true},async ()=>{
  try {
    const [r] = await prisma.$queryRaw<{ready:boolean}[]>`SELECT EXISTS(SELECT 1 FROM component_templates) AND postgis_version() IS NOT NULL AS ready`
    if(r.ready)return {status:'ready'}
  }catch{}
  throw new ApiError(503,'NOT_READY','Database atau preset belum siap.')
})
