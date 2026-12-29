import { route } from '@/lib/api'
import { imageSchema,readOdometer } from '@/lib/ocr'
export const POST=route({pro:true,body:imageSchema,maxBytes:5_600_000},({user,params,body})=>readOdometer(user.userId,params.vehicleId,body.content))
