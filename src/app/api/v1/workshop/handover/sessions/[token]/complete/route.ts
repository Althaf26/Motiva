import { route } from '@/lib/api';
import { write } from '@/lib/db';
import { createService, serviceSchema } from '@/lib/service';
import { finishHandover, linkedVehicle, readSession, requireRole } from '@/lib/workshop';

export const POST = route({body: serviceSchema}, async ({user, params, req, body}) => {
  requireRole(user, 'workshop_admin');
  return write({req, userId: user.userId, body}, async tx => {
    const session = await readSession(tx, user, 'workshop_admin', params.token);
    const {userId, vehicleId} = linkedVehicle(session);
    // createService locks the owner-scoped vehicle inside this transaction.
    const record = await createService(tx, userId, vehicleId, body, session.workshop);
    return finishHandover(tx, user, session, record.id);
  });
});
