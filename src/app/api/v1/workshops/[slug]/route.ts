import { ApiError, route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { slugInput, workshopProfile } from '@/lib/workshop';

export const GET = route({}, async ({params}) => {
  const shop = await workshopProfile(prisma, slugInput.parse(params.slug));
  if (!shop) throw new ApiError(404, 'WORKSHOP_NOT_FOUND', 'Bengkel tidak ditemukan.');
  return shop;
});
