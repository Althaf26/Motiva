import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { customerHistory, sessionInput } from '@/lib/workshop';

export const GET = route({query: sessionInput.partial()}, async ({user, query}) =>
  customerHistory(prisma, user, query.workshopId));
