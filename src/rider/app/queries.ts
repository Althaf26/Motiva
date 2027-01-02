import { QueryClient, queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

export const freshness = { vehicles: 30_000, dashboard: 15_000, inactive: 300_000 };

const vehicle = z.object({
  id: z.string(), archivedAt: z.string().nullable().optional(), restoredAt: z.string().nullable().optional(),
  lifecycleRevision: z.number().int().optional(), isPrimary: z.boolean(), nickname: z.string().nullable(),
  model: z.string(), brand: z.string(), year: z.number().nullable(), plateNumber: z.string().nullable(),
  currentOdometer: z.union([z.number(), z.string()]).transform(Number).pipe(z.number().nonnegative()).nullable(),
});

const dashboard = z.object({
  vehicle,
  components: z.array(z.object({
    id: z.string(), customName: z.string(),
    maintenance: z.object({
      status: z.string(), remainingKm: z.number().nullable(), remainingDays: z.number().nullable(),
    }),
  })),
  maintenanceSummary: z.object({ attentionIds: z.array(z.string()) }),
});

export const vehicleViewSchema = vehicle;
export type Vehicle = z.infer<typeof vehicle>;
export type Read = <T>(path: string, schema: z.ZodType<T>) => Promise<T>;

export class ReadError extends Error {
  constructor(readonly status: number, readonly retryAt = 0, message = 'Data belum dapat dimuat.', readonly code?: string) {
    super(message);
  }
}

export function denied(error: unknown) {
  return error instanceof ReadError && [401, 403, 404].includes(error.status);
}

export function shouldRetry(failures: number, error: unknown, online: boolean) {
  return online && failures === 0 && error instanceof ReadError &&
    (error.status === 408 || error.status >= 500);
}

export function createReadClient() {
  return new QueryClient({ defaultOptions: { queries: {
    gcTime: freshness.inactive,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: query => !(query.state.error instanceof ReadError) ||
      query.state.error.retryAt <= Date.now(),
    // Session validation owns reconnect. No paused requests may resume ahead of it.
    networkMode: 'always',
    retry: (failures, error) => shouldRetry(failures, error, typeof navigator !== 'undefined' && navigator.onLine),
  } } });
}

export function vehicleListOptions(account: string, read: Read, status: 'active' | 'archived' | 'all' = 'active') {
  return queryOptions({
    queryKey: [account, 'account', 'vehicles', { attention: false, status }],
    staleTime: freshness.vehicles,
    queryFn: () => read(status === 'active' ? '/vehicles' : '/vehicles?status=' + status, z.array(vehicle)),
  });
}

export function dashboardOptions(account: string, id: string, read: Read) {
  return queryOptions({
    queryKey: [account, 'vehicle', id, 'dashboard'],
    staleTime: freshness.dashboard,
    queryFn: async () => {
      const result = await read('/vehicles/' + encodeURIComponent(id) + '/dashboard', dashboard);
      if (result.vehicle.id !== id) throw new ReadError(404);
      return result;
    },
  });
}

export function deadline(value: string | null, now = Date.now()) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return now + Number(value) * 1000;
  return Date.parse(value) || 0;
}
