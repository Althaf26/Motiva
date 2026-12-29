import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { ownedPartner, workshopIdentity } from '@/lib/workshop';

export const GET = route({}, async ({user}) => prisma.workshop.findMany({
  where: ownedPartner(user), select: workshopIdentity, orderBy: [{ name: 'asc' }, { id: 'asc' }],
}));
