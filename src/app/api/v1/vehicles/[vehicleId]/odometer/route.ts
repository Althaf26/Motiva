import { route } from '@/lib/api'
import { write } from '@/lib/db'
import { odoSchema, changeOdo } from '@/lib/garage'
export const POST=route({body:odoSchema,status:201},({req,user,params,body})=>write({req,userId:user.userId,body},tx=>changeOdo(tx,user.userId,params.vehicleId,body)))
