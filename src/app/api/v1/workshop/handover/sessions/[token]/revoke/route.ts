import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { revokeInput, revokeSession } from '@/lib/workshop';

export const POST = route({body: revokeInput}, async ({user, params}) =>
  prisma.$transaction(tx => revokeSession(tx, user, 'workshop_admin', params.token)));
