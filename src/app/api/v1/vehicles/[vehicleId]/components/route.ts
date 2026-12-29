import { route } from '@/lib/api'
import { write } from '@/lib/db'
import { componentSchema, addComponent } from '@/lib/garage'
export const POST=route({body:componentSchema,status:201},({req,user,params,body})=>write({req,userId:user.userId,body},tx=>addComponent(tx,user.userId,params.vehicleId,body)))
