import { z } from 'zod'
import { TransmissionType } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { route } from '@/lib/api'
import { cache } from '@/lib/cache'
export const GET=route({query:z.object({transmission:z.nativeEnum(TransmissionType)}).strict()},({query})=>
  cache('presets:v1:'+query.transmission,300,()=>prisma.componentTemplate.findMany({
    where:{applicableTransmissions:{has:query.transmission}},orderBy:[{displayOrder:'asc'},{name:'asc'}]
  })))
