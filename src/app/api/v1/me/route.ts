import { odometerView } from '@/lib/odometer-state'
import { route } from "@/lib/api";
import { publicProfile } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const GET = route({}, async ({ user }) => {
  const { _count, ...profile } = await prisma.user.findUniqueOrThrow({
    where: { id: user.userId },
    select: {
      ...publicProfile,
      vehicles: {
        where: { userId: user.userId, archivedAt: null },
        select: {
          id: true, nickname: true, brand: true, model: true, year: true, transmissionType: true,
          plateNumber: true, paintHex: true, currentOdometer: true, odometerKnown: true, isOdometerEstimated: true,
          isPrimary: true, restoredAt: true,
        },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      },
      _count: { select: { pushSubscriptions: true } },
    },
  });
  return { ...profile, vehicles: profile.vehicles.map(odometerView), pushSubscriptionCount: _count.pushSubscriptions };
});
