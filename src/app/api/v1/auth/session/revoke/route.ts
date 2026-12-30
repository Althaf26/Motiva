import { z } from 'zod';
import { route } from '@/lib/api';
import { revokeOriginSession } from '@/lib/auth';
import { assertAuthOrigin } from '@/lib/auth-credentials';

export const POST = route({ public: true, body: z.object({}).strict() }, async ({ req }) => {
  assertAuthOrigin(req);
  return revokeOriginSession(req);
});
