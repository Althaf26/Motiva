import { createHash } from 'node:crypto'
import { TransmissionType } from '@prisma/client'
import { z } from 'zod'
import { canonical, lockOwner } from './db'
import { ApiError } from './errors'
import { today, zones } from './health'
import { prisma, type Tx } from './prisma'

const DAY = 86_400_000
const id = z.string().uuid()
const version = z.number().int().positive()
const text = (max: number) => z.string().trim().min(1).max(max)
const year = z.number().int().min(1900).max(new Date().getFullYear() + 1)
const transmission = z.nativeEnum(TransmissionType)
const entry = z.object({ catalogEntryId: id, catalogRevision: version }).strict()
const catalogFilter = z.object({
  brand: text(60), model: text(80).optional(), year: year.optional(),
}).strict().refine(value => value.year === undefined || !!value.model)
const selection = z.object({
  step: z.enum(['details', 'review']),
  path: z.enum(['catalog', 'manual']),
  catalog: entry.optional(),
  catalogFilter: catalogFilter.optional(),
  presetVersionId: id.optional(),
}).strict().refine(value => value.path === 'catalog' || (!value.catalog && !value.catalogFilter))
const draftRef = z.object({ draftId: id, revision: version }).strict()
const intent = z.object({
  identity: z.discriminatedUnion('kind', [
    entry.extend({ kind: z.literal('catalog') }),
    z.object({ kind: z.literal('manual'), name: text(80), transmission: transmission.optional(),
      year: year.optional(), variant: text(80).optional() }).strict(),
  ]),
  presetVersionId: id.optional(),
  odometer: z.discriminatedUnion('status', [
    z.object({ status: z.literal('unknown'), valueKm: z.null() }).strict(),
    z.object({ status: z.literal('known'), valueKm: z.number().min(0).max(999999999.99)
      .refine(value => Math.round(value * 100) / 100 === value) }).strict(),
  ]),
}).strict()
const reviewed = { draft: draftRef, intent }
export const garageAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('draft'), expected: draftRef.nullable(), selection }).strict(),
  z.object({ action: z.literal('restart'), expected: draftRef }).strict(),
  z.object({ action: z.literal('review'), operationId: id.optional(), ...reviewed }).strict(),
  z.object({ action: z.literal('commit'), operationId: id, ...reviewed }).strict(),
])
export const garageQuery = z.object({ operationId: id.optional() }).strict()
const actions = z.array(z.object({
  name: text(100), zoneKey: z.enum(zones),
  kmInterval: z.number().int().min(1).max(10_000_000),
  dayInterval: z.number().int().min(1).max(36500),
}).strict()).min(1).max(40)
type Action = z.infer<typeof garageAction>
type Intent = z.infer<typeof intent>

const invalid = (code: string, message: string) => new ApiError(409, code, message)
const catalogChanged = () => invalid('CATALOG_CHANGED', 'Pilihan katalog atau preset berubah. Muat ulang dan tinjau kembali.')
const unknownEnabled = () => process.env.RIDER_UNKNOWN_ODOMETER_ENABLED === 'true'

async function currentDraft(tx: Tx, userId: string) {
  return tx.garageDraft.findFirst({
    where: { userId, expiresAt: { gt: new Date() } },
    select: { id: true, revision: true, expiresAt: true, selection: true },
  })
}

function checkDraft(current: Awaited<ReturnType<typeof currentDraft>>, expected: z.infer<typeof draftRef> | null) {
  if (current?.id !== expected?.draftId || current?.revision !== expected?.revision)
    throw invalid('DRAFT_CONFLICT', 'Draf berubah atau kedaluwarsa. Muat ulang sebelum melanjutkan.')
}

async function catalogEntry(tx: Tx, choice: z.infer<typeof entry>) {
  await tx.$queryRaw`SELECT id FROM garage_catalog_entries WHERE id = ${choice.catalogEntryId}::uuid FOR SHARE`
  const row = await tx.garageCatalogEntry.findFirst({
    where: { id: choice.catalogEntryId, revision: choice.catalogRevision, market: 'ID', published: true },
  })
  if (!row) throw catalogChanged()
  return row
}

async function resolve(tx: Tx, value: Intent) {
  if (value.odometer.status === 'unknown' && !unknownEnabled())
    throw invalid('UNKNOWN_ODOMETER_DISABLED', 'Penyimpanan tanpa odometer belum tersedia.')
  const catalog = value.identity.kind === 'catalog' ? await catalogEntry(tx, value.identity) : null
  const identity = value.identity
  const configuration = catalog?.transmission ?? (identity.kind === 'manual' ? identity.transmission : undefined)
  const preset = value.presetVersionId ? await tx.garagePreset.findUnique({ where: { id: value.presetVersionId } }) : null
  if (value.presetVersionId && (!preset || preset.transmission !== configuration ||
    (preset.kind === 'manufacturer' && preset.id !== catalog?.presetId))) throw catalogChanged()
  return {
    catalog,
    configuration,
    preset: preset ? { id: preset.id, label: preset.label, kind: preset.kind,
      source: preset.source, actions: actions.parse(preset.actions) } : null,
    variant: catalog?.variant ?? (identity.kind === 'manual' ? identity.variant ?? null : null),
    year: catalog?.year ?? (identity.kind === 'manual' ? identity.year ?? null : null),
    name: identity.kind === 'manual' ? identity.name : catalog!.brand + ' ' + catalog!.model,
  }
}

function receipt(operation: { id: string; vehicleId: string | null; expiresAt: Date; receiptUntil: Date | null }) {
  const operationId = operation.id
  const now = new Date()
  if (operation.vehicleId && operation.receiptUntil && operation.receiptUntil > now)
    return { operationId, status: 'committed', vehicleId: operation.vehicleId }
  return { operationId, status: !operation.vehicleId && operation.expiresAt > now ? 'pending' : 'expired' }
}

export async function garageRead(userId: string, operationId?: string) {
  if (operationId) return prisma.$transaction(async tx => {
    await lockOwner(tx, userId)
    return receipt(await tx.garageOperation.findFirstOrThrow({ where: { id: operationId, userId } }))
  })
  const [draft, catalog, generic] = await Promise.all([
    currentDraft(prisma, userId),
    prisma.garageCatalogEntry.findMany({ where: { market: 'ID', published: true }, take: 8,
      orderBy: [{ brand: 'asc' }, { model: 'asc' }, { year: 'desc' }, { variant: 'asc' }],
      select: { id: true, revision: true, brand: true, model: true, year: true, variant: true,
        transmission: true, preset: { select: { id: true, label: true, kind: true } } } }),
    prisma.garagePreset.findMany({ where: { kind: 'generic' },
      select: { id: true, label: true, transmission: true }, orderBy: { label: 'asc' } }),
  ])
  const choice = draft ? selection.parse(draft.selection) : null
  const stale = choice?.catalog && !catalog.some(row =>
    row.id === choice.catalog?.catalogEntryId && row.revision === choice.catalog.catalogRevision)
  const filter = choice?.catalogFilter
  const filterStale = filter && !catalog.some(row => row.brand === filter.brand &&
    (!filter.model || row.model === filter.model) && (!filter.year || row.year === filter.year))
  const presetStale = choice?.presetVersionId && !generic.some(row => row.id === choice.presetVersionId) &&
    !catalog.some(row => row.id === choice.catalog?.catalogEntryId && row.preset?.id === choice.presetVersionId)
  return { catalog, generic, unknownEnabled: unknownEnabled(), draft: draft && {
    ...draft, selection: stale || filterStale ? { step: 'details', path: 'catalog' } :
      presetStale ? { ...choice, step: 'details', presetVersionId: null } : choice,
  } }
}

export async function garageWrite(userId: string, body: Action) {
  return prisma.$transaction(async tx => {
    await lockOwner(tx, userId)
    const now = new Date()
    if (body.action === 'commit') {
      const operation = await tx.garageOperation.findFirstOrThrow({ where: { id: body.operationId, userId } })
      const digest = fingerprint(body.draft, body.intent)
      if (operation.vehicleId && operation.receiptUntil && operation.receiptUntil > now) {
        if (operation.intentDigest !== digest) throw invalid('INTENT_CHANGED', 'Permintaan berbeda dari bahan review.')
        return receipt(operation)
      }
      if (operation.expiresAt <= now || !operation.intentDigest)
        throw invalid('OPERATION_EXPIRED', 'Masa simpan berakhir. Tinjau ulang untuk memulai konfirmasi baru.')
      if (operation.intentDigest !== digest) throw invalid('INTENT_CHANGED', 'Permintaan berbeda dari bahan review.')
      checkDraft(await currentDraft(tx, userId), body.draft)
      return commit(tx, userId, operation.id, body.intent, now)
    }
    const draft = await currentDraft(tx, userId)
    if (body.action === 'restart') {
      checkDraft(draft, body.expected)
      await tx.garageDraft.delete({ where: { userId } })
      return null
    }
    if (body.action === 'draft') {
      checkDraft(draft, body.expected)
      const filter = body.selection.catalogFilter
      const chosen = body.selection.catalog && await catalogEntry(tx, body.selection.catalog)
      if (filter) {
        const applies = chosen ? chosen.brand === filter.brand && chosen.model === filter.model && chosen.year === filter.year
          : await tx.garageCatalogEntry.findFirst({ where: { market: 'ID', published: true, ...filter }, select: { id: true } })
        if (!applies) throw catalogChanged()
      }
      if (body.selection.presetVersionId) {
        const choice = body.selection
        const preset = await tx.garagePreset.findUnique({ where: { id: choice.presetVersionId! } })
        if (!preset || (preset.kind === 'manufacturer' && (!chosen || chosen.presetId !== preset.id)) ||
          (chosen && preset.transmission !== chosen.transmission)) throw catalogChanged()
      }
      if (draft && canonical(draft.selection) === canonical(body.selection)) return draft
      const data = { selection: body.selection, expiresAt: new Date(now.getTime() + 7 * DAY) }
      if (draft) return tx.garageDraft.update({ where: { userId }, data: { ...data, revision: { increment: 1 } } })
      await tx.garageDraft.deleteMany({ where: { userId } })
      return tx.garageDraft.create({ data: { ...data, userId, revision: 1 } })
    }
    checkDraft(draft, body.draft)
    const saved = selection.parse(draft?.selection)
    if (saved.step !== 'review' || saved.path !== body.intent.identity.kind ||
      saved.presetVersionId !== body.intent.presetVersionId ||
      (body.intent.identity.kind === 'catalog' && (saved.catalog?.catalogEntryId !== body.intent.identity.catalogEntryId ||
       saved.catalog.catalogRevision !== body.intent.identity.catalogRevision)))
      throw invalid('DRAFT_CONFLICT', 'Draf belum sesuai dengan pilihan yang ditinjau.')
    const details = await resolve(tx, body.intent)
    const intentDigest = fingerprint(body.draft, body.intent)
    if (body.operationId) {
      const operation = await tx.garageOperation.findFirstOrThrow({ where: { id: body.operationId, userId } })
      if (operation.expiresAt <= now || operation.vehicleId)
        throw invalid('OPERATION_EXPIRED', 'Periksa hasil simpan sebelum melanjutkan.')
      if (operation.intentDigest !== intentDigest)
        throw invalid('INTENT_CHANGED', 'Isi kembali detail yang sama dengan review sebelum koneksi terputus.')
      return { operationId: operation.id, details }
    }
    const operation = await tx.garageOperation.create({ data: { userId,
      intentDigest, expiresAt: new Date(now.getTime() + DAY) } })
    return { operationId: operation.id, details }
  })
}

function fingerprint(draft: z.infer<typeof draftRef>, value: Intent) {
  return createHash('sha256').update(canonical({ draft, value })).digest('hex')
}

async function commit(tx: Tx, userId: string, operationId: string, value: Intent, now: Date) {
  const details = await resolve(tx, value)
  const { catalog, configuration, preset, variant, year, name } = details
  const first = !await tx.vehicle.findFirst({ where: { userId, archivedAt:null }, select: { id: true } })
  const km = value.odometer.valueKm
  const date = new Date(today(now))
  const vehicle = await tx.vehicle.create({ data: {
    userId, isPrimary: first, nickname: name.slice(0, 80), brand: catalog?.brand ?? 'Motor pribadi',
    model: catalog?.model ?? name, year, transmissionType: configuration,
    odometerKnown: km !== null, currentOdometer: km ?? 0, estimateLocked: true,
    setupSnapshot: { catalogEntryId: catalog?.id ?? null, catalogRevision: catalog?.revision ?? null,
      provenance: catalog?.provenance ?? null, market: catalog?.market ?? null, name, variant, year,
      transmission: configuration ?? null, preset },
    ...(km !== null && { odometerLogs: { create: { source: 'manual', odometerValue: km, deltaKm: 0 } } }),
    ...(preset && { components: { create: preset.actions.map(({ name: customName, ...action }) => ({
      ...action, customName, baseServiceDate: date, lastServiceDate: date,
      baseServiceOdo: km ?? 0, lastServiceOdo: km ?? 0,
    })) } }),
  }, select: { id: true } })
  await tx.garageDraft.delete({ where: { userId } })
  const operation = await tx.garageOperation.update({ where: { id: operationId },
    data: { vehicleId: vehicle.id, receiptUntil: new Date(now.getTime() + 30 * DAY) } })
  return receipt(operation)
}
