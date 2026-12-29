import { route } from '@/lib/api'
import { write } from '@/lib/db'
import { patchSchema, changeVehicle, removeVehicle } from '@/lib/garage'
export const PATCH=route({body:patchSchema},({req,user,params,body})=>write({req,userId:user.userId,body},tx=>changeVehicle(tx,user.userId,params.vehicleId,body)))
export const DELETE=route({},({req,user,params})=>write({req,userId:user.userId,body:null},tx=>removeVehicle(tx,user.userId,params.vehicleId)))
