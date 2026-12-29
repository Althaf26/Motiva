import { ApiError, route } from "@/lib/api";
import { preferencesInput } from "@/lib/auth-input";
import { prisma } from "@/lib/prisma";

export const PATCH = route({ body: preferencesInput }, async ({ user, body }) => {
  const { notificationChannels } = body;
  const { phoneWa, email } = await prisma.user.findUniqueOrThrow({
    where: { id: user.userId }, select: { phoneWa: true, email: true },
  });
  if ((notificationChannels.includes("whatsapp") && !phoneWa) ||
      (notificationChannels.includes("email") && !email)) {
    throw new ApiError(422, "MISSING_CONTACT", "Pilih kanal yang terhubung dengan akun Anda.");
  }
  return prisma.user.update({
    where: { id: user.userId },
    data: { notificationChannels },
    select: { notificationChannels: true },
  });
});
