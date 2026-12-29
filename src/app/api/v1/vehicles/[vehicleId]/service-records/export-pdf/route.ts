import { NextResponse } from 'next/server'
import { route, ApiError } from '@/lib/api'
import { prisma } from '@/lib/prisma'
import { bookSelect, serviceBook } from '@/lib/reports'

export const GET = route({pro:true}, async ({user, params}) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: {id: params.vehicleId, userId: user.userId}, select: bookSelect
  })
  if (!vehicle) throw new ApiError(404, 'VEHICLE_NOT_FOUND', 'Motor tidak ditemukan.')
  const bytes = await serviceBook(vehicle)
  return new NextResponse(new Uint8Array(bytes), {headers:{
    'Content-Type':'application/pdf',
    'Content-Disposition':'attachment; filename="Motiva-servis-' + params.vehicleId + '.pdf"',
    'Cache-Control':'private, no-store'
  }})
})
