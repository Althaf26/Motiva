import { Prisma, PrismaClient } from "@prisma/client";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { migrationStatements } from '../migration-statements'
import { test } from "node:test";
import type { Deliver } from "@/lib/delivery";

test("WIB worker recovers missed days once, deduplicates concurrent scans and retries only outstanding deliveries", async t => {
  assert.equal(process.env.NODE_ENV, "test");
  assert.notEqual(process.env.NOTIFICATION_DELIVERY_ENABLED, "true");

  // The scheduler is global by design. Give it an empty, test-only schema.
  const origin = process.env.DATABASE_URL!;
  const name = "jobs_" + randomUUID().replaceAll("-", "");
  const schema = Prisma.raw(name);
  const admin = new PrismaClient({ datasourceUrl: origin });
  const ddl = migrationStatements()
  let ownSchema = false;
  t.after(async () => {
    process.env.DATABASE_URL = origin;
    try {
      if (ownSchema) await admin.$executeRaw`DROP SCHEMA ${schema} CASCADE`;
    } finally {
      await admin.$disconnect();
    }
  });
  await admin.$transaction(async tx => {
    await tx.$executeRaw`CREATE SCHEMA ${schema}`;
    await tx.$executeRaw`SET LOCAL search_path TO ${schema}, public`;
    for (const statement of ddl) await tx.$executeRaw(Prisma.raw(statement));
  }, { timeout: 30_000 });
  ownSchema = true;
  const url = new URL(origin);
  url.searchParams.set("schema", name);
  process.env.DATABASE_URL = url.href;
  const { prisma } = await import("@/lib/prisma");
  t.after(async () => { await prisma.$disconnect(); });
  const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_schema()::text AS name`;
  assert.equal(db.name, name);
  const { runJobs } = await import("@/lib/jobs");
  const user = await prisma.user.create({ data: {
    name: "QA", email: randomUUID() + "@example.invalid", notificationChannels: ["email", "web_push"],
  } });
  const vehicle = await prisma.vehicle.create({ data: {
    userId: user.id, model: "Test", nickname: "Test", brand: "Test", currentOdometer: "59.01",
    dailyAvgKm: 10.5, autoEstimateDays: [5, 7], autoEstimateEnabled: true,
    autoEstimateThrough: new Date("2026-12-17"),
  } });
  const component = await prisma.vehicleComponent.create({ data: {
    vehicleId: vehicle.id, customName: "Oli", zoneKey: "engine", kmInterval: 100, dayInterval: 90,
    baseKmConfirmed: true, baseDateConfirmed: true, lastServiceDate: new Date("2026-12-17"), lastServiceOdo: 0,
  } });
  await prisma.pushSubscription.createMany({ data: ["ok", "gone", "retry"].map(endpoint => ({
    userId: user.id, auth: "synthetic", p256dh: "synthetic", endpoint,
  })) });
  const workshopId = randomUUID();
  await prisma.$executeRaw`
    INSERT INTO workshops (id, name, slug, address, city, location_geo, updated_at)
      VALUES (${workshopId}::uuid, 'Test', 'demo', 'Test', 'Test',
        public.ST_GeogFromText('POINT(106 -6)'), now())`;
  const expiresAt = new Date("2026-12-19T17:30:00Z");
  await prisma.handoverSession.createMany({ data: (["pending", "connected", "completed"] as const)
    .map(status => ({ token: randomUUID(), workshopId, expiresAt, status })) });
  await prisma.idempotencyKey.create({ data: {
    id: "a".repeat(64), requestHash: "b".repeat(64), response: {}, expiresAt,
  } });
  const calls: string[] = [];
  const send: Deliver = async (notice, target) => {
    if (target.channel === "web_push") assert.equal(notice.url, `/#reminder/${vehicle.id}/${component.id}`);
    else assert.equal(notice.url, undefined);
    const key = target.channel === "web_push" ? target.subscription.endpoint : target.channel;
    calls.push(key);
    if (key === "gone") return "gone";
    if (key === "retry" && calls.filter(c => c === key).length === 1) return "retry";
    return "accepted";
  };
  const run = (at: string) => runJobs(new Date(at), { channels: ["email", "web_push"], send });
  await Promise.all([run("2026-12-19T17:30Z"), run("2026-12-19T17:30Z")]);
  await run("2026-12-19T17:31Z");
  const logs = await prisma.odometerLog.findMany({ orderBy: { loggedAt: "asc" } });
  assert.deepEqual(logs.map(l => Number(l.odometerValue)), [69.51, 80.01]);
  assert.equal((await prisma.vehicle.findFirstOrThrow()).isOdometerEstimated, true);
  assert.equal(await prisma.notificationLog.count(), 0);
  assert.equal(await prisma.handoverSession.count({ where: { status: "expired" } }), 2);
  assert.equal(await prisma.handoverSession.count({ where: { status: "completed" } }), 1);
  assert.equal(await prisma.idempotencyKey.count(), 0);

  await Promise.all([run("2026-12-20T01:00Z"), run("2026-12-20T01:00Z")]);
  await run("2026-12-20T01:00:30Z");
  assert.equal(await prisma.notificationLog.count({ where: { thresholdType: "warning_30" } }), 2);
  assert.equal(await prisma.notificationLog.count({ where: { state: "queued" } }), 1);
  assert.equal(await prisma.pushSubscription.count(), 2);
  await run("2026-12-20T01:02Z");
  assert.equal(await prisma.notificationLog.count({ where: { state: "sent" } }), 2);
  assert.deepEqual(calls.sort(), ["email", "gone", "ok", "retry", "retry"]);
  await run("2026-12-21T01:00Z");
  assert.equal(calls.length, 5);

  // A queued critical reminder must not go out after a replacement.
  await prisma.vehicle.update({ where: { id: vehicle.id }, data: { currentOdometer: 93 } });
  await runJobs(new Date("2026-12-22T01:00Z"), { channels: [], send });
  assert.equal(await prisma.notificationLog.count({ where: { thresholdType: "critical_10" } }), 2);
  await prisma.vehicleComponent.update({ where: { id: component.id }, data: {
    lastServiceOdo: 93, lastServiceDate: new Date("2026-12-22"),
  } });
  await run("2026-12-22T01:01Z");
  assert.equal(await prisma.notificationLog.count({ where: { state: "skipped" } }), 2);
  assert.equal(calls.length, 5);

  // The same rider starts a new service cycle. Simulate a worker disappearing
  // after claiming email delivery and a rider withdrawing push permission.
  await prisma.vehicle.update({ where: { id: vehicle.id }, data: { currentOdometer: 196 } });
  await runJobs(new Date("2026-12-23T01:00Z"), { channels: [], send });
  await prisma.notificationLog.updateMany({
    where: { thresholdType: "overdue", channel: "email" },
    data: { state: "sending", claimToken: randomUUID(), nextTryAt: new Date("2026-12-23T01:02Z") },
  });
  await prisma.user.update({ where: { id: user.id }, data: { notificationChannels: ["email"] } });
  await run("2026-12-23T01:01Z");
  assert.equal(calls.length, 5);
  await run("2026-12-23T01:03Z");
  assert.equal(calls.length, 6);
  assert.equal(calls.at(-1), "email");
  assert.equal(await prisma.notificationLog.count({ where: { thresholdType: "overdue", state: "sent" } }), 1);
  assert.equal(await prisma.notificationLog.count({ where: { thresholdType: "overdue", state: "skipped" } }), 1);
  const unknown = await prisma.vehicle.create({data:{
    userId:user.id,brand:"Synthetic",model:"Unknown",nickname:"Unknown",odometerKnown:false,
    autoEstimateEnabled:true,autoEstimateDays:[1,2,3,4,5,6,7],autoEstimateThrough:new Date("2026-12-22"),
    components:{create:[
      {customName:"Distance",zoneKey:"engine",kmInterval:100,dayInterval:365,
        lastServiceOdo:80,lastServiceDate:new Date("2026-12-24"),baseKmConfirmed:true},
      {customName:"Calendar",zoneKey:"engine",kmInterval:100,dayInterval:2,
        lastServiceOdo:0,lastServiceDate:new Date("2026-12-22"),baseDateConfirmed:true},
    ]},
  },include:{components:true}});
  const distance=unknown.components.find(c=>c.customName==="Distance")!;
  const calendar=unknown.components.find(c=>c.customName==="Calendar")!;
  await prisma.notificationLog.create({data:{
    userId:user.id,vehicleId:unknown.id,vehicleComponentId:distance.id,channel:"email",
    lastServiceRefDate:distance.lastServiceDate,thresholdType:"warning_30",
    createdAt:new Date("2026-12-24T00:58Z"),nextTryAt:new Date("2026-12-24T01:00Z"),
  }});
  await run("2026-12-24T01:00Z");
  assert.equal(await prisma.odometerLog.count({where:{vehicleId:unknown.id}}),0);
  assert.equal((await prisma.notificationLog.findFirstOrThrow({where:{vehicleComponentId:distance.id}})).state,"skipped");
  assert.equal(await prisma.notificationLog.count({where:{vehicleComponentId:distance.id}}),1);
  assert.equal((await prisma.notificationLog.findFirstOrThrow({where:{vehicleComponentId:calendar.id}})).state,"sent");

  await t.test("archive waits for accepted delivery, holds other jobs, and restore reuses the due cycle", async () => {
    const { changeVehicleLifecycle } = await import("@/lib/vehicle-lifecycle");
    const { flushReminders } = await import("@/lib/jobs-outbox");
    const { today, shift } = await import("@/lib/health");
    const dueDate = new Date(shift(today(), -2));
    const at = new Date(shift(today(), 1) + "T01:00:00Z");
    const target = await prisma.vehicle.create({ data: {
      userId:user.id, brand:"Fixture", model:"Archive", nickname:"Archive target",
      currentOdometer:100, autoEstimateEnabled:true, autoEstimateDays:[1,2,3,4,5,6,7],
      autoEstimateThrough:dueDate,
      components:{create:["Dispatch","Held"].map(customName=>({
        customName,zoneKey:"engine",kmInterval:1000,dayInterval:1,lastServiceOdo:0,
        lastServiceDate:dueDate,baseDateConfirmed:true,
      }))},
    }, include:{components:true} });
    const [first, held] = await Promise.all(target.components.map((part, i) =>
      prisma.notificationLog.create({data:{
        userId:user.id,vehicleId:target.id,vehicleComponentId:part.id,channel:"email",
        lastServiceRefDate:dueDate,thresholdType:"overdue",nextTryAt:new Date(+at+(i?60000:0)),
      }})
    ));
    const deliveries:string[]=[];
    let started!: () => void, release!: () => void;
    const dispatching=new Promise<void>(resolve=>{started=resolve;});
    const resume=new Promise<void>(resolve=>{release=resolve;});
    const sending=flushReminders(at,["email"],async notice=>{
      if (notice.id===first.id) { deliveries.push(notice.id); started(); await resume; }
      return "accepted";
    });
    await dispatching;
    let finished=false;
    const archive=prisma.$transaction(tx=>changeVehicleLifecycle(tx,user.id,target.id,
      {action:"archive",revision:target.lifecycleRevision,wasActive:false})).then(value=>{finished=true;return value;});
    await new Promise(resolve=>setTimeout(resolve,40));
    assert.equal(finished,false);
    release();
    const archived=await archive;
    await sending;
    assert.equal((await prisma.notificationLog.findUniqueOrThrow({where:{id:first.id}})).state,"sent");
    const later=new Date(+at+120000);
    await runJobs(later,{channels:["email"],send:async notice=>{deliveries.push(notice.id);return "accepted";}});
    assert.ok(!deliveries.includes(held.id));
    assert.equal(await prisma.odometerLog.count({where:{vehicleId:target.id}}),0);
    assert.equal((await prisma.notificationLog.findUniqueOrThrow({where:{id:held.id}})).state,"queued");
    await prisma.$transaction(tx=>changeVehicleLifecycle(tx,user.id,target.id,
      {action:"restore",revision:archived.lifecycleRevision,odometerValue:110}));
    await flushReminders(later,["email"],async notice=>{deliveries.push(notice.id);return "accepted";});
    await flushReminders(later,["email"],async notice=>{deliveries.push(notice.id);return "accepted";});
    assert.deepEqual(deliveries.filter(id=>[first.id,held.id].includes(id)),[first.id,held.id]);
    assert.equal(await prisma.notificationLog.count({where:{vehicleId:target.id}}),2);
    assert.equal(await prisma.odometerLog.count({where:{vehicleId:target.id,source:"auto_estimate"}}),0);
  });

});
