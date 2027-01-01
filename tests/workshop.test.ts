import assert from 'node:assert/strict';
import test from 'node:test';
import { Prisma } from '@prisma/client';
import {
  authorizeVehicle, consentInput, customerHistory, effectiveStatus, finishHandover,
  generateHandoverQr, handoverTtlMs, linkedVehicle, nearbyInput, nearbyShops, ownedPartner,
  readSession, readVehicle, requireOpen, revokeSession, statusView, tokenDigest, workshopView,
} from '@/lib/workshop';

const rider = {role: 'rider', userId: 'test-rider'} as const;
const merchant = {role: 'workshop_admin', userId: 'test-merchant'} as const;
const workshop = {id: 'test-shop', slug: 'test-shop', name: 'Bengkel Uji', city: 'Uji', address: 'Jl. Uji'};
const connected = {
  id: 'test-session', workshop, status: 'connected' as const, expiresAt: new Date(Date.now() + handoverTtlMs),
  riderUserId: rider.userId, vehicleId: 'test-vehicle',
};
const pending = {...connected, status: 'pending' as const, riderUserId: null, vehicleId: null};
const token = 'a'.repeat(43);
const fakeTx = (delegates: object) => delegates as Prisma.TransactionClient;

test('directory coordinates are validated and passed as bound PostGIS arguments', async () => {
  const q = nearbyInput.parse({lat:'-6.22', lng:'106.81'});
  assert.deepEqual(q, {lat:-6.22, lng:106.81, radiusKm:10, officialOnly:true});
  assert.equal(nearbyInput.parse({lat:'0',lng:'0',officialOnly:'false'}).officialOnly, false);
  for (const bad of [{lat:''},{lat:'-90.1'},{lng:'180.01'},{radiusKm:'0'}, {radiusKm:'110'}, {officialOnly:'yes'}]) {
    assert.equal(nearbyInput.safeParse({lat:'0',lng:'1',...bad}).success, false);
  }
  const tx = fakeTx({
    async $queryRaw(sql: TemplateStringsArray, ...values: unknown[]) {
      assert.match(sql.join('?'), /ST_DWithin/);
      assert.match(sql.join('?'), /ST_Distance/);
      assert.deepEqual(values, [106.81, -6.22, 10_000, true]);
      return [];
    },
  });
  assert.deepEqual(await nearbyShops(tx, q), []);
});

test('handover QR is a local PNG and the stored token digest is distinct', async () => {
  const a = await generateHandoverQr(), b = await generateHandoverQr();
  assert.match(a.qrDataUrl, /^data:image\/png;base64,iVBOR/);
  assert.match(a.token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a.token, b.token);
  assert.match(tokenDigest(a.token), /^[0-9a-f]{64}$/);
  assert.notEqual(tokenDigest(a.token), tokenDigest(b.token));
  assert.throws(() => tokenDigest('short'));
});

test('exact TTL boundary closes open grants but never rewrites terminal statuses', () => {
  assert.equal(handoverTtlMs, 900_000);
  for (const s of [pending, connected]) {
    assert.equal(effectiveStatus(s,new Date(s.expiresAt.getTime()-1)), s.status);
    assert.equal(effectiveStatus(s,s.expiresAt),'expired');
  }
  for (const status of ['completed','revoked','expired'] as const) {
    assert.equal(effectiveStatus({...connected,status}, connected.expiresAt), status);
    assert.throws(() => requireOpen({...connected,status}));
  }
  assert.throws(() => linkedVehicle({...connected,expiresAt:new Date(0)}));
  assert.throws(() => linkedVehicle(pending));
  assert.throws(() => linkedVehicle({...connected,vehicleId:null}));
  assert.deepEqual(statusView(connected), {status:'connected',expiresAt:connected.expiresAt,workshop});
});

test('merchant access requires matching role, ownership and an active partner', async () => {
  assert.throws(() => ownedPartner(rider));
  assert.throws(() => ownedPartner({...merchant,role:'super_admin'}));
  await assert.rejects(readSession(fakeTx({}), merchant, 'rider', token), /Peran/);
  const tx = fakeTx({
    handoverSession: {
      async findFirst({where}: {where:Prisma.HandoverSessionWhereInput}) {
        assert.equal(where.token,tokenDigest(token));
        const filter = where.workshop as Prisma.WorkshopWhereInput;
        assert.equal(filter.ownerUserId,merchant.userId);
        assert.equal(filter.isOfficialPartner,true);
        assert.equal(filter.OR?.length,2);
        return null;
      },
    },
  });
  await assert.rejects(readSession(tx,merchant,'workshop_admin',token), /tidak ditemukan/);
});

test('consent accepts only the rider’s vehicle, refuses reassignment, and handles simultaneous claims', async () => {
  const id = '08d790be-7f72-47b5-8fb7-ec11035552ac';
  assert.ok(consentInput.safeParse({vehicleId:id}).success);
  assert.equal(consentInput.safeParse({vehicleId:id, riderUserId:'other'}).success,false);
  let ownerMatch = false, updated = 0;
  const tx = fakeTx({
    $queryRaw: async () => [],
    handoverSession: {
      async findFirst() {return pending},
      async updateMany({where,data}: {where:Prisma.HandoverSessionWhereInput; data:Prisma.HandoverSessionUncheckedUpdateManyInput}) {
        assert.equal(where.status,'pending');
        assert.equal(where.riderUserId,null);
        assert.equal(where.vehicleId,null);
        assert.equal(data.status,'connected');
        assert.equal(data.riderUserId,rider.userId);
        assert.equal(data.vehicleId,id);
        return {count:updated++ === 0 ? 1 : 0};
      },
    },
    vehicle: {
      async findFirstOrThrow() { return { id, archivedAt:null } },
      async findFirst({where}:{where:Prisma.VehicleWhereInput}) {
        assert.deepEqual(where,{id,userId:rider.userId});
        return ownerMatch ? {id} : null;
      },
    },
  });
  await assert.rejects(authorizeVehicle(tx,rider,token,id),/Motor tidak ditemukan/);
  assert.equal(updated,0);
  ownerMatch = true;
  assert.equal((await authorizeVehicle(tx,rider,token,id)).status,'connected');
  await assert.rejects(authorizeVehicle(tx,rider,token,id),/berubah/);
  await assert.rejects(authorizeVehicle(fakeTx({handoverSession:{findFirst: async () => connected}}),rider,token,id),/berubah/);
});

test('rider cannot cancel a pending QR and a withdrawn grant cannot be completed', async () => {
  const tx = fakeTx({handoverSession: {
    findFirst: async () => pending,
    updateMany: async () => ({count:0}),
  }});
  await assert.rejects(revokeSession(tx,rider,'rider',token), /berubah/);
  await assert.rejects(finishHandover(tx,merchant,connected,'test-record'), /berubah/);
  await assert.rejects(finishHandover(tx,merchant,{...connected,status:'revoked'},'test-record'), /berubah/);
  await assert.rejects(finishHandover(tx,merchant,{...connected,expiresAt:new Date(0)},'test-record'), /kedaluwarsa/);
  const completeTx = fakeTx({handoverSession: {
    updateMany: async ({where,data}: {where:Prisma.HandoverSessionWhereInput;data:Prisma.HandoverSessionUncheckedUpdateManyInput}) => {
      assert.equal(where.status,'connected');
      assert.equal(where.vehicleId,connected.vehicleId);
      assert.deepEqual(where.vehicle, {userId:rider.userId});
      assert.ok(where.expiresAt);
      assert.equal(data.status,'completed');
      assert.equal(data.serviceRecordId,'test-record');
      return {count:1};
    },
  }});
  assert.deepEqual(await finishHandover(completeTx,merchant,connected,'test-record'), {
    status:'completed', serviceRecordId:'test-record',
  });
});

test('vehicle view excludes all rider identifiers, personal notes, trips, coordinates and disabled parts', async () => {
  const component = {id:'test-part', customName:'Oli', zoneKey:'engine', kmInterval:1000, dayInterval:100,
    lastServiceOdo:new Prisma.Decimal(0),lastServiceDate:new Date(), isActive:true, baseKmConfirmed:false, baseDateConfirmed:false, hasReplacement:false, notes:'private'};
  const v = {
    brand:'Contoh', model:'Tipe Uji', year:2026, transmissionType:'matic_cvt' as const,
    odometerKnown:true, estimateLocked:false, currentOdometer:new Prisma.Decimal(950), dailyAvgKm:new Prisma.Decimal(10), userId:'private',
    plateNumber:'private', homeAddress:'private', trips:[{ routeGeojson:'private' }], gps:'private',
    components:[component,{...component,id:'hidden',isActive:false}],
  };
  const tx = fakeTx({
    handoverSession:{findFirst:async () => connected},
    vehicle:{findFirst:async ({where, select}: {where:Prisma.VehicleWhereInput; select:Prisma.VehicleSelect}) => {
      assert.equal(select.trips, undefined);
      assert.equal(select.user, undefined);
      assert.equal(select.plateNumber, undefined);
      assert.equal(where.id,connected.vehicleId);
      assert.equal(where.userId,rider.userId);
      assert.equal(where.handoverSessions?.some?.status,'connected');
      return v;
    }},
  });
  const reply = await readVehicle(tx,merchant,token);
  assert.deepEqual(reply,workshopView(v));
  assert.deepEqual(Object.keys(reply).sort(),['brand','components','currentOdometer','model','odometer','transmissionType','year']);
  assert.equal(reply.currentOdometer,950);
  assert.equal(reply.components.length,1);
  assert.equal(reply.components[0].healthStatus,'red');
  assert.doesNotMatch(JSON.stringify(reply),/private|hidden/);
  const initial = workshopView({...v,estimateLocked:true});
  assert.equal(initial.components[0].remainingKm,null);
  assert.equal(initial.components[0].healthStatus,null);

});

test('customer history selects only verified visits for an owned partner, with JSON-safe amounts', async () => {
  const tx = fakeTx({serviceRecord:{
    async findMany({where,select}: {where:Prisma.ServiceRecordWhereInput;select:Prisma.ServiceRecordSelect}) {
      assert.equal(where.isVerifiedPartner,true);
      assert.equal((where.workshop as Prisma.WorkshopWhereInput).ownerUserId,merchant.userId);
      assert.deepEqual(select.vehicle,{select:{brand:true,model:true,year:true}});
      return [{id:'test-record',serviceDate:new Date('2026-01-01'),odometerAtService:new Prisma.Decimal('42.14'),totalCost:30000n}];
    },
  }});
  const items = await customerHistory(tx,merchant);
  assert.deepEqual(items,[{id:'test-record',serviceDate:'2026-01-01',odometerAtService:42.14,totalCost:30000}]);
});
