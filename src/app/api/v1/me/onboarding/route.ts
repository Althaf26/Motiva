import { z } from 'zod';
import { route, ApiError } from '@/lib/api';
import { prisma } from '@/lib/prisma';

async function status(id: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id }, select: { riderOnboarding: true } });
  if (user.riderOnboarding !== 'welcome') return { state: user.riderOnboarding ?? 'existing' };
  const count = await prisma.vehicle.count({ where: { userId: id } });
  return { state: count ? 'completed' : 'welcome' };
}

export const GET = route({}, ({ user }) => {
  if (user.role !== 'rider') throw new ApiError(403, 'RIDER_REQUIRED', 'Akses pengendara diperlukan.');
  return status(user.userId);
});

const skipInput = z.object({ action: z.literal('skip') }).strict();
export const PATCH = route({ body: skipInput }, async ({ user }) => {
  if (user.role !== 'rider') throw new ApiError(403, 'RIDER_REQUIRED', 'Akses pengendara diperlukan.');
  await prisma.user.updateMany({
    where: { id: user.userId, riderOnboarding: 'welcome' }, data: { riderOnboarding: 'skipped' },
  });
  return status(user.userId);
});
