import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { readVehicle } from '@/lib/workshop';

export const GET = route({}, async ({user, params}) => readVehicle(prisma, user, params.token));
