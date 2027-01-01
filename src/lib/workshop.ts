import { lockVehicle } from './vehicle-lock';
import { createHash, randomBytes } from 'node:crypto';
import type { HandoverStatus, Prisma, UserRole } from '@prisma/client';
import QRCode from 'qrcode';
import { z } from 'zod';
import { ApiError } from '@/lib/errors';
import { health, maintenance } from '@/lib/health';

type Tx = Prisma.TransactionClient;

export const handoverTtlMs = 15 * 60 * 1000;
export const handoverToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Kode sesi tidak valid.');
export const sessionInput = z.object({ workshopId: z.string().uuid() }).strict();
export const consentInput = z.object({ vehicleId: z.string().uuid() }).strict();
export const revokeInput = z.object({}).strict();
export const slugInput = z.string().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const decimal = z.string().regex(/^-?(?:\d+(?:\.\d+)?|\.\d+)$/).transform(Number);
export const nearbyInput = z.object({
  lat: decimal.pipe(z.number().min(-90).max(90)),
  lng: decimal.pipe(z.number().min(-180).max(180)),
  radiusKm: z.string().default('10').pipe(decimal).pipe(z.number().positive().max(100)),
  officialOnly: z.enum(['true', 'false']).default('true').transform(v => v === 'true'),
}).strict();

export function tokenDigest(token: string) {
  return createHash('sha256').update(handoverToken.parse(token), 'utf8').digest('hex');
}

export async function generateHandoverQr() {
  const token = randomBytes(32).toString('base64url');
  const qrDataUrl = await QRCode.toDataURL(token, {
    errorCorrectionLevel: 'M', margin: 4, width: 296,
  });
  return { token, qrDataUrl };
}

export function effectiveStatus(session: {status: HandoverStatus; expiresAt: Date}, now = new Date()): HandoverStatus {
  const open = session.status === 'pending' || session.status === 'connected';
  return open && session.expiresAt <= now ? 'expired' : session.status;
}

export function activePartner(now = new Date()): Prisma.WorkshopWhereInput {
  return {
    isOfficialPartner: true,
    OR: [{ partnerExpiresAt: null }, { partnerExpiresAt: { gt: now } }],
  };
}

export const workshopIdentity = {
  id: true, name: true, city: true, slug: true, address: true,
} satisfies Prisma.WorkshopSelect;

type DirectoryEntry = Prisma.WorkshopGetPayload<{ select: typeof workshopIdentity }> & {
  lat: number; lng: number; isOfficialPartner: boolean; phoneWa: string | null;
  ratingAvg: number; reviewCount: number; servicesOffered: string[]; operatingHours: Prisma.JsonValue;
};

// Never interpolate SQL fragments supplied by the client. Coordinates are (longitude, latitude).
export function nearbyShops(db: Tx, input: z.infer<typeof nearbyInput>) {
  return db.$queryRaw<(DirectoryEntry & {distanceKm: number})[]>`
    WITH origin AS (
      SELECT ST_SetSRID(ST_MakePoint(${input.lng}::float8, ${input.lat}::float8), 4326)::geography AS point
    )
    SELECT w.id, w.name, w.slug, w.city, w.address, w.phone_wa AS "phoneWa",
           w.operating_hours AS "operatingHours", w.services_offered AS "servicesOffered",
           w.rating_avg::float8 AS "ratingAvg", w.review_count AS "reviewCount",
           ST_X(w.location_geo::geometry) AS lng, ST_Y(w.location_geo::geometry) AS lat,
           (w.is_official_partner AND (w.partner_expires_at IS NULL OR w.partner_expires_at > NOW())) AS "isOfficialPartner",
           ST_Distance(w.location_geo, o.point) / 1000.0 AS "distanceKm"
      FROM workshops w CROSS JOIN origin o
     WHERE ST_DWithin(w.location_geo, o.point, ${input.radiusKm * 1000}::float8)
       AND (NOT ${input.officialOnly}::boolean OR
            (w.is_official_partner AND (w.partner_expires_at IS NULL OR w.partner_expires_at > NOW())))
     ORDER BY "distanceKm", w.id
     LIMIT 100`;
}

export async function workshopProfile(db: Tx, slug: string) {
  const [row] = await db.$queryRaw<DirectoryEntry[]>`
    SELECT id, name, slug, city, address, phone_wa AS "phoneWa",
           operating_hours AS "operatingHours", services_offered AS "servicesOffered",
           rating_avg::float8 AS "ratingAvg", review_count AS "reviewCount",
           ST_X(location_geo::geometry) AS lng, ST_Y(location_geo::geometry) AS lat,
           (is_official_partner AND (partner_expires_at IS NULL OR partner_expires_at > NOW())) AS "isOfficialPartner"
      FROM workshops WHERE slug = ${slug} LIMIT 1`;
  return row;
}

const vehicleFields = {
  brand: true, model: true, year: true, transmissionType: true, currentOdometer: true, odometerKnown: true, estimateLocked: true, dailyAvgKm: true,
  components: {
    where: {isActive: true},
    select: {
      id: true, isActive: true, customName: true, zoneKey: true, lastServiceOdo: true,
      lastServiceDate: true, kmInterval: true, dayInterval: true,
      baseKmConfirmed: true, baseDateConfirmed: true, hasReplacement: true,
    },
  },
} satisfies Prisma.VehicleSelect;

// Only the selected subset is read. Internal calculation fields do not leave the server.
export function workshopView(vehicle: Prisma.VehicleGetPayload<{select: typeof vehicleFields}>) {
  const components = vehicle.components.filter(c => c.isActive).map(c => {
    const {healthStatus, effectiveLifePct, remainingKm, remainingDays} = health(vehicle, c);
    const assessed = vehicle.odometerKnown === false || vehicle.estimateLocked ? maintenance(vehicle,c) : null;
    if (assessed) {
      const pct = assessed.effectiveLifePct;
      return { id: c.id, customName: c.customName, zoneKey: c.zoneKey,
        healthStatus: pct === null ? null : pct <= 10 ? 'red' : pct <= 30 ? 'yellow' : 'green',
        effectiveLifePct: pct, remainingKm: assessed.remainingKm, remainingDays: assessed.remainingDays };
    }
    return {
      id: c.id, customName: c.customName, zoneKey: c.zoneKey,
      healthStatus, effectiveLifePct, remainingKm, remainingDays,
    };
  }).sort((a,b) => (a.effectiveLifePct ?? 101) - (b.effectiveLifePct ?? 101));
  return {
    brand: vehicle.brand, model: vehicle.model, year: vehicle.year,
    transmissionType: vehicle.transmissionType, currentOdometer: vehicle.odometerKnown === false ? null : Number(vehicle.currentOdometer),
    odometer: vehicle.odometerKnown === false ? { status: 'unknown', valueKm: null } :
      { status: 'known', valueKm: Number(vehicle.currentOdometer) },
    components,
  };
}

type Actor = { userId: string; role: UserRole };
type SessionSide = 'rider' | 'workshop_admin';

export function requireRole(actor: Actor, role: SessionSide) {
  if (actor.role !== role) throw new ApiError(403, 'ROLE_REQUIRED', 'Peran akun tidak sesuai.');
}

const notFound = () => new ApiError(404, 'SESSION_NOT_FOUND', 'Sesi bengkel tidak ditemukan.');
const changed = () => new ApiError(409, 'SESSION_CHANGED', 'Sesi sudah berubah. Periksa kembali statusnya.');
export function ownedPartner(actor: Actor, now = new Date()): Prisma.WorkshopWhereInput {
  requireRole(actor, 'workshop_admin');
  return { ownerUserId: actor.userId, ...activePartner(now) };
}

export async function getPartner(db: Tx, actor: Actor, id: string) {
  const shop = await db.workshop.findFirst({
    where: {id, ...ownedPartner(actor)}, select: workshopIdentity,
  });
  if (!shop) throw new ApiError(404, 'PARTNER_NOT_FOUND', 'Bengkel mitra aktif tidak ditemukan.');
  return shop;
}

export async function readSession(db: Tx, actor: Actor, side: SessionSide, token: string) {
  requireRole(actor, side);
  const session = await db.handoverSession.findFirst({
    where: {
      token: tokenDigest(token),
      ...(side === 'workshop_admin'
        ? { workshop: ownedPartner(actor) }
        : { workshop: activePartner(), OR: [
            { status: 'pending' as const, riderUserId: null, vehicleId: null },
            { riderUserId: actor.userId },
            { status: 'expired' as const, riderUserId: null, vehicleId: null },
          ] }),
    },
    select: {
      id: true, status: true, expiresAt: true, vehicleId: true, riderUserId: true,
      workshop: { select: workshopIdentity },
    },
  });
  if (!session) throw notFound();
  return { ...session, status: effectiveStatus(session) };
}

type Session = Awaited<ReturnType<typeof readSession>>;
export function statusView(s: Session) {
  return {status: s.status, expiresAt: s.expiresAt, workshop: s.workshop};
}

export function requireOpen(s: Session, expected?: 'pending' | 'connected') {
  const status = effectiveStatus(s);
  if (status === 'expired') throw new ApiError(410, 'SESSION_EXPIRED', 'Kode QR telah kedaluwarsa.');
  if ((status !== 'pending' && status !== 'connected') || (expected && expected !== status)) throw changed();
}

export function linkedVehicle(s: Session) {
  requireOpen(s, 'connected');
  if (!s.vehicleId || !s.riderUserId) throw changed();
  return { vehicleId: s.vehicleId, userId: s.riderUserId };
}

// Compare-and-set over both state and identity. A lost race throws inside the enclosing transaction.
function currentGrant(actor: Actor, session: Session, now: Date): Prisma.HandoverSessionWhereInput {
  requireOpen(session);
  return {
    id: session.id, workshopId: session.workshop.id, status: session.status,
    expiresAt: { gt: now }, riderUserId: session.riderUserId, vehicleId: session.vehicleId,
    workshop: actor.role === 'workshop_admin' ? ownedPartner(actor, now) : activePartner(now),
  };
}

export async function authorizeVehicle(db: Tx, rider: Actor, token: string, vehicleId: string) {
  const s = await readSession(db, rider, 'rider', token);
  requireOpen(s, 'pending');
  const vehicle = await db.vehicle.findFirst({ where: { id: vehicleId, userId: rider.userId }, select: { id: true } });
  if (!vehicle) throw new ApiError(404, 'VEHICLE_NOT_FOUND', 'Motor tidak ditemukan.');
  await lockVehicle(db, rider.userId, vehicleId);
  const now = new Date();
  const result = await db.handoverSession.updateMany({
    where: currentGrant(rider, s, now),
    data: { status: 'connected', riderUserId: rider.userId, vehicleId, connectedAt: now },
  });
  if (result.count !== 1) throw changed();
  return { ...statusView(s), status: 'connected' as const };
}

export async function revokeSession(db: Tx, actor: Actor, side: SessionSide, token: string) {
  const s = await readSession(db, actor, side, token);
  requireOpen(s, side === 'rider' ? 'connected' : undefined);
  const result = await db.handoverSession.updateMany({
    where: currentGrant(actor, s, new Date()),
    data: { status: 'revoked', vehicleId: null },
  });
  if (result.count !== 1) throw changed();
  return { ...statusView(s), status: 'revoked' as const };
}

export async function readVehicle(db: Tx, actor: Actor, token: string) {
  const s = await readSession(db, actor, 'workshop_admin', token);
  const {userId, vehicleId} = linkedVehicle(s);
  const vehicle = await db.vehicle.findFirst({
    where: {
      id: vehicleId, userId, archivedAt:null,
      handoverSessions: { some: currentGrant(actor, s, new Date()) },
    },
    select: vehicleFields,
  });
  if (!vehicle) throw notFound();
  return workshopView(vehicle);
}

// Call only in the same transaction as createService. Failure must cancel the service write.
export async function finishHandover(db: Tx, actor: Actor, s: Session, serviceRecordId: string) {
  requireRole(actor, 'workshop_admin');
  const {userId} = linkedVehicle(s);
  const now = new Date();
  const result = await db.handoverSession.updateMany({
    where: { ...currentGrant(actor, s, now), vehicle: { userId } },
    data: { status: 'completed', completedAt: now, serviceRecordId },
  });
  if (result.count !== 1) throw changed();
  return { status: 'completed' as const, serviceRecordId };
}

export async function customerHistory(db: Tx, actor: Actor, workshopId?: string) {
  const owner = ownedPartner(actor);
  if (workshopId) await getPartner(db, actor, workshopId);
  const rows = await db.serviceRecord.findMany({
    where: { workshop: owner, isVerifiedPartner: true, ...(workshopId ? { workshopId } : {}) },
    select: {
      id: true, serviceDate: true, odometerAtService: true, totalCost: true,
      vehicle: {select:{ brand: true, model: true, year: true }},
      items: {select:{ componentNameSnapshot: true, action: true }},
    },
    orderBy: [{serviceDate:'desc'}, {createdAt:'desc'}, {id:'desc'}], take: 100,
  });
  return rows.map(r => ({ ...r, serviceDate: r.serviceDate.toISOString().slice(0, 10), totalCost: Number(r.totalCost), odometerAtService: Number(r.odometerAtService) }));
}
