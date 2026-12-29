import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { readSession, statusView } from '@/lib/workshop';

export const GET = route({}, async ({user,params}) =>
  statusView(await readSession(prisma, user, 'workshop_admin', params.token)));
