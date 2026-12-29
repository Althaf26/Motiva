import { ApiError, route } from "@/lib/api";
import { pushInput, unsubscribeInput } from "@/lib/auth-input";
import { prisma } from "@/lib/prisma";

export const POST = route({ body: pushInput, status: 201 }, async ({ req, user, body }) => {
  const { endpoint, keys } = body;
  const details = { ...keys, userAgent: req.headers.get("user-agent")?.slice(0, 255) };
  // Never attach a different user's existing endpoint to this account.
  try {
    return await prisma.pushSubscription.upsert({
      where: { endpoint, userId: user.userId },
      create: { userId: user.userId, endpoint, ...details },
      update: details,
      select: { id: true },
    });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "P2025" || code === "P2002") {
      throw new ApiError(409, "PUSH_CONFLICT", "Perbarui langganan push di perangkat ini.");
    }
    throw error;
  }
});

export const DELETE = route({ body: unsubscribeInput }, async ({ user, body }) => {
  await prisma.pushSubscription.deleteMany({
    where: { userId: user.userId, endpoint: body.endpoint },
  });
  return { removed: true };
});
