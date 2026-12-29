import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { nearbyInput, nearbyShops } from '@/lib/workshop';

export const GET = route({ query: nearbyInput }, ({ query }) => nearbyShops(prisma, query));
