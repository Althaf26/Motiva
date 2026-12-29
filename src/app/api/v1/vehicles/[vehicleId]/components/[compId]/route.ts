import { route } from '@/lib/api'
import { write } from '@/lib/db'
import { changeSchema, changeComponent } from '@/lib/garage'
export const PATCH=route({body:changeSchema},({req,user,params,body})=>write({req,userId:user.userId,body},tx=>changeComponent(tx,user.userId,params.vehicleId,params.compId,body)))
