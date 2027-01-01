import type { Tx } from './prisma'
import { ApiError } from './errors'

export async function lockVehicle(tx:Tx,userId:string,vehicleId:string, includeArchived=false){
  await tx.$queryRaw`SELECT id FROM vehicles WHERE id=${vehicleId}::uuid AND user_id=${userId}::uuid FOR NO KEY UPDATE`
  const vehicle = await tx.vehicle.findFirstOrThrow({where:{id:vehicleId,userId}})
  if (vehicle.archivedAt && !includeArchived)
    throw new ApiError(409,'VEHICLE_ARCHIVED','Motor diarsipkan. Pulihkan sebelum mengubah data.')
  return vehicle
}
