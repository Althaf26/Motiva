import assert from 'node:assert/strict';
import test from 'node:test';

test('vehicle context prioritizes an authorized URL, then tab and server defaults', async () => {
  const { resolveVehicle } = await import('../src/rider/app/vehicle-context');
  const list = [{ id: 'a', isPrimary: false }, { id: 'b', isPrimary: true }];
  assert.deepEqual(resolveVehicle(list, 'a', 'b'), { id: 'a' });
  assert.deepEqual(resolveVehicle(list, null, 'a'), { id: 'a' });
  assert.deepEqual(resolveVehicle(list, null, 'gone'), { id: 'b' });
  assert.deepEqual(resolveVehicle(list, 'unowned', 'a'), { unavailable: true });
  assert.deepEqual(resolveVehicle(list, '', 'a'), { unavailable: true });
  assert.deepEqual(resolveVehicle([{ ...list[0] }], null, null), { id: 'a' });
  assert.deepEqual(resolveVehicle([], null, null), { id: null });
  const restored = { id: 'restored', isPrimary: false, restoredAt: '2027-01-01T00:00:00Z' };
  assert.deepEqual(resolveVehicle([restored], null, null), { id: null });
  assert.deepEqual(resolveVehicle([restored], null, 'restored'), { id: 'restored' });
});

test('the read cache deduplicates, expires separately by resource, and drops inactive snapshots', async t => {
  const { createReadClient, freshness, vehicleListOptions, dashboardOptions } =
    await import('../src/rider/app/queries');
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date('2026-12-01T10:00:00Z') });
  const client = createReadClient();
  try {
    const vehicle = { id: 'moto', isPrimary: true, nickname: null, model: 'Test', brand: 'Motiva',
      year: 2020, plateNumber: null, currentOdometer: 10 };
    const calls: string[] = [];
    const read: import('../src/rider/app/queries').Read = async (path, schema) => {
      calls.push(path);
      return schema.parse(path.endsWith('/dashboard') ? {
        vehicle, components: [], maintenanceSummary: { attentionIds: [] },
      } : [vehicle]);
    };
    const list = vehicleListOptions('A', read);
    const dash = dashboardOptions('A', 'moto', read);
    await Promise.all([client.fetchQuery(list), client.fetchQuery(list), client.fetchQuery(dash)]);
    assert.equal(calls.length, 2);
    t.mock.timers.tick(14_999);
    await Promise.all([client.fetchQuery(list), client.fetchQuery(dash)]);
    assert.equal(calls.length, 2);
    t.mock.timers.tick(1);
    await Promise.all([client.fetchQuery(list), client.fetchQuery(dash)]);
    assert.equal(calls.length, 3);
    await client.fetchQuery(vehicleListOptions('B', read));
    assert.equal(calls.length, 4);
    t.mock.timers.tick(freshness.inactive + 1);
    assert.equal(client.getQueryData(dash.queryKey), undefined);
    assert.equal(client.getQueryData(list.queryKey), undefined);
  } finally {
    client.clear();
  }
});

test('retry policy honors permanent failures, offline, and Retry-After', async () => {
  const { ReadError, deadline, shouldRetry } = await import('../src/rider/app/queries');
  assert.equal(deadline('12', 1000), 13000);
  for (const status of [401, 403, 404, 429]) {
    assert.equal(shouldRetry(0, new ReadError(status), true), false);
  }
  for (const status of [408, 503]) {
    assert.equal(shouldRetry(0, new ReadError(status), true), true);
    assert.equal(shouldRetry(1, new ReadError(status), true), false);
    assert.equal(shouldRetry(0, new ReadError(status), false), false);
  }
});

test('a private response that arrives after the session is gone is discarded', async t => {
  const { privateRead } = await import('../src/rider/app/private-read');
  const { z } = await import('zod');
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else Reflect.deleteProperty(globalThis, 'navigator');
  });
  let token: string | undefined = 'fixture';
  let complete!: (response: Response) => void;
  t.mock.method(globalThis, 'fetch', () => new Promise<Response>(resolve => { complete = resolve; }));
  const read = privateRead(() => token, async () => false, () => {}, new AbortController().signal);
  const pending = read('/vehicles', z.array(z.string()));
  token = undefined;
  complete(Response.json({ success: true, data: ['old-session-row'] }));
  await assert.rejects(pending, { status: 401 });
});
