import type {Tx} from './prisma'
import {z} from 'zod'
export const partnerInput=z.object({
  ownerEmail:z.string().email().toLowerCase(),
  slug:z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(160),
  name:z.string().trim().min(1).max(150),address:z.string().trim().min(1).max(512),
  city:z.string().trim().min(1).max(80),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),
  servicesOffered:z.array(z.string().min(1).max(80)).max(40).default([]),
  operatingHours:z.record(z.string(),z.string().max(100)).default({}),phoneWa:z.string().regex(/^\+[1-9]\d{7,14}$/).nullable().default(null),
  partnerExpiresAt:z.string().datetime().nullable().default(null)
}).strict()

/** Explicit operator provisioning. Never convert an end-user's account through a public endpoint. */
export async function registerPartner(tx:Tx,d:z.output<typeof partnerInput>){
  const owner=await tx.user.findFirstOrThrow({where:{email:d.ownerEmail,role:'workshop_admin'},select:{id:true}})
  const hours=JSON.stringify(d.operatingHours)
  const n=await tx.$executeRaw`INSERT INTO workshops(owner_user_id,slug,name,address,city,location_geo,
    services_offered,operating_hours,phone_wa,is_official_partner,partner_expires_at,updated_at)
    VALUES(${owner.id}::uuid,${d.slug},${d.name},${d.address},${d.city},
    ST_SetSRID(ST_MakePoint(${d.lng}::float8,${d.lat}::float8),4326)::geography,
    ${d.servicesOffered}::text[],${hours}::jsonb,${d.phoneWa},true,${d.partnerExpiresAt}::timestamptz,now())
    ON CONFLICT(slug) DO UPDATE SET name=EXCLUDED.name,address=EXCLUDED.address,city=EXCLUDED.city,
    location_geo=EXCLUDED.location_geo,services_offered=EXCLUDED.services_offered,
    operating_hours=EXCLUDED.operating_hours,phone_wa=EXCLUDED.phone_wa,is_official_partner=true,
    partner_expires_at=EXCLUDED.partner_expires_at,updated_at=now() WHERE workshops.owner_user_id=EXCLUDED.owner_user_id`
  if(n!==1)throw Error('Slug sudah dimiliki akun lain.')
}
