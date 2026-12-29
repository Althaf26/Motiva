import { route } from '@/lib/api';
import { prisma } from '@/lib/prisma';
import { authorizeVehicle, consentInput } from '@/lib/workshop';

export const POST = route({body: consentInput}, async ({user, body, params}) =>
  prisma.$transaction(tx => authorizeVehicle(tx, user, params.token, body.vehicleId)));
