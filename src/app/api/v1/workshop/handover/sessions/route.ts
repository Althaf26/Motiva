import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import {
  generateHandoverQr, getPartner, handoverTtlMs, requireRole, sessionInput, tokenDigest,
} from '@/lib/workshop';

export const POST = route({body: sessionInput, status: 201}, async ({user, body}) => {
  requireRole(user, 'workshop_admin');
  const {token, qrDataUrl} = await generateHandoverQr();
  const result = await prisma.$transaction(async tx => {
    const workshop = await getPartner(tx, user, body.workshopId);
    const session = await tx.handoverSession.create({
      data: {
        workshopId: workshop.id, token: tokenDigest(token),
        expiresAt: new Date(Date.now() + handoverTtlMs), status: 'pending',
      },
      select: { expiresAt: true, status: true },
    });
    return { ...session, workshop };
  });
  return { ...result, token, qrDataUrl };
});
