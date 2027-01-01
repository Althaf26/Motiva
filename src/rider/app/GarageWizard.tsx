'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { z } from 'zod'
import { Button, ConfirmDialog, TextField } from '@/rider/components/Controls'
import { PageSkeleton, useVehicleContext } from './AppShell'
import { ReadError, vehicleListOptions } from './queries'
import { prefix } from './routes'
import styles from './app-shell.module.css'
import wizard from './garage-wizard.module.css'

const endpoint = '/garage/setup'
const types = { matic_cvt: 'Matik CVT', bebek_semi: 'Bebek semiotomatis', sport_manual: 'Manual', electric: 'Listrik' }
const configuration = z.enum(['matic_cvt', 'bebek_semi', 'sport_manual', 'electric'])
const presetSchema = z.object({ id: z.string(), label: z.string() })
const catalogSchema = z.object({
  id: z.string(), revision: z.number(), brand: z.string(), model: z.string(),
  year: z.number(), variant: z.string(), transmission: configuration,
  preset: presetSchema.extend({ kind: z.string() }).nullable(),
})
const catalogChoice = z.object({ catalogEntryId: z.string(), catalogRevision: z.number() })
const draftSchema = z.object({ id: z.string(), revision: z.number(), selection: z.object({
  step: z.enum(['details', 'review']), path: z.enum(['catalog', 'manual']),
  catalog: catalogChoice.nullish(),
  catalogFilter: z.object({ brand: z.string(), model: z.string().optional(), year: z.number().optional() }).nullish(),
  presetVersionId: z.string().nullish(),
}) })
const dataSchema = z.object({
  draft: draftSchema.nullable(), catalog: z.array(catalogSchema),
  generic: z.array(presetSchema.extend({ transmission: configuration })), unknownEnabled: z.boolean(),
})
const receiptSchema = z.object({
  status: z.enum(['committed', 'expired', 'pending']), vehicleId: z.string().optional(),
})
const reviewSchema = z.object({
  operationId: z.string(), details: z.object({
    name: z.string(), year: z.number().nullable(), variant: z.string().nullable(),
    configuration: configuration.nullish(),
    preset: presetSchema.extend({ kind: z.string(), source: z.string(), actions: z.array(z.object({
      name: z.string(), kmInterval: z.number(), dayInterval: z.number(),
    })) }).nullable(),
  }),
})
type Draft = z.infer<typeof draftSchema>
type Data = z.infer<typeof dataSchema>
type Choice = z.infer<typeof catalogChoice>
type Mode = 'catalog' | 'manual'
type CatalogEntry = z.infer<typeof catalogSchema>
type CatalogSelection = { brand?: string; model?: string; year?: number; entry?: CatalogEntry }
const steps = ['merek', 'model', 'tahun', 'varian', 'detail'] as const
type CatalogStep = typeof steps[number]
const titles: Record<CatalogStep, string> = {
  merek: 'Pilih merek', model: 'Pilih model', tahun: 'Tahun produksi', varian: 'Pilih varian', detail: 'Tambah motor',
}

function availableStep(selection: CatalogSelection): CatalogStep {
  if (!selection.brand) return 'merek'
  if (!selection.model) return 'model'
  if (!selection.year) return 'tahun'
  return selection.entry ? 'detail' : 'varian'
}

function savedSelection(data: Data): CatalogSelection {
  const saved = data.draft?.selection
  const entry = data.catalog.find(item => item.id === saved?.catalog?.catalogEntryId &&
    item.revision === saved.catalog.catalogRevision)
  if (entry) return { brand: entry.brand, model: entry.model, year: entry.year, entry }
  return saved?.catalogFilter ?? {}
}
type Configuration = z.infer<typeof configuration>
type VehicleIntent = {
  identity: ({ kind: 'catalog' } & Choice) |
    { kind: 'manual'; name: string; year?: number; variant?: string; transmission?: Configuration },
  presetVersionId?: string;
  odometer: { status: 'known'; valueKm: number } | { status: 'unknown'; valueKm: null };
}
type Review = z.infer<typeof reviewSchema> & { draft: ReturnType<typeof draftRef>; intent: VehicleIntent }

const format = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })
const draftRef = (draft: Draft) => ({ draftId: draft.id, revision: draft.revision })
const message = (error: unknown) => error instanceof ReadError ? error.message : 'Permintaan belum terkonfirmasi. Coba lagi.'
const garage = prefix + '/garasi'

function Select({ label, children, ...props }: React.ComponentProps<'select'> & { label: string; children: ReactNode }) {
  const id = useId()
  return <div className={wizard.field}>
    <label htmlFor={id}>{label}</label>
    <select {...props} id={id}>{children}</select>
  </div>
}

function UnverifiedPhoto() {
  return (
      <figure className={wizard.placeholder}>
        <svg viewBox="0 0 120 58" width="120" height="58" aria-hidden="true">
          <circle cx="23" cy="42" r="12" /><circle cx="95" cy="42" r="12" />
          <path d="M23 42 39 22h31l13 20H23m42-20 20-7 10 27M80 15l-4-7h-9M31 20h21" />
        </svg>
        <figcaption>Foto belum terverifikasi</figcaption>
      </figure>
  )
}

function CatalogChoices({ step, catalog, selection, disabled, onSelect, onManual }: {
  step: Exclude<CatalogStep, 'detail'>; catalog: CatalogEntry[]; selection: CatalogSelection; disabled: boolean;
  onSelect: (selection: CatalogSelection) => void; onManual: () => void;
}) {
  const { brand, model, year, entry } = selection
  const models = catalog.filter(item => item.brand === brand)
  const years = models.filter(item => item.model === model)
  const variants = years.filter(item => item.year === year)
  const options = {
    merek: [...new Set(catalog.map(item => item.brand))].map(value => ({
      label: value, value: { brand: value }, selected: value === brand,
    })),
    model: [...new Set(models.map(item => item.model))].map(value => ({
      label: value, value: { brand, model: value }, selected: value === model,
    })),
    tahun: [...new Set(years.map(item => item.year))].map(value => ({
      label: String(value), value: { brand, model, year: value }, selected: value === year,
    })),
    varian: variants.map(item => ({
      label: item.variant, value: { brand, model, year, entry: item }, selected: item.id === entry?.id,
    })),
  }[step]
  const subtitle = {
    merek: 'Indonesia', model: [brand, '2 dari 5'].join(' · '), tahun: [model, 'Indonesia', '3 dari 5'].join(' · '),
    varian: [model, year, 'Indonesia'].join(' · '),
  }[step]
  const fallback = { merek: 'Tambah manual', model: 'Cari model lain', tahun: 'Belum tahu', varian: 'Varian tidak ada' }[step]
  return <>
    <p className={styles.note}>{subtitle}</p>
    {step === 'varian' && <>
      <UnverifiedPhoto />
      <p className={styles.note}>Pilihan varian mengikuti tahun motor.</p>
    </>}
    <ul className={wizard.choices} aria-label={titles[step]}>
      {options.map(option => <li key={option.label}>
        <Button variant={step === 'varian' ? 'primary' : 'secondary'} className={wizard.option}
          data-arrow={step !== 'varian'} aria-current={option.selected || undefined} disabled={disabled}
          onClick={() => onSelect(option.selected ? selection : option.value)}>
          {option.label}
        </Button>
      </li>)}
      <li><Button variant="secondary" className={wizard.option} data-arrow={step !== 'varian'}
        disabled={disabled} onClick={onManual}>{fallback}</Button></li>
    </ul>
  </>
}

export default function GarageWizard() {
  const { read, send, accountId, online } = useVehicleContext()
  const router = useRouter()
  const query = useQueryClient()
  const params = useSearchParams()
  const fromOnboarding = params.get('asal') === 'onboarding'
  const requested = steps.find(value => value === params.get('langkah'))
  const manualRequested = params.get('langkah') === 'manual'
  const recoveryKey = 'motiva.garage.operation.' + accountId
  const heading = useRef<HTMLHeadingElement>(null)
  const busyRef = useRef(false)
  const [data, setData] = useState<Data>()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [draftMode, setDraftMode] = useState<Mode>('manual')
  const [selection, setSelection] = useState<CatalogSelection>({})
  const [presetId, setPresetId] = useState('')
  const [name, setName] = useState('')
  const [year, setYear] = useState('')
  const [variant, setVariant] = useState('')
  const [type, setType] = useState('')
  const [reading, setReading] = useState('')
  const [unknown, setUnknown] = useState(false)
  const [review, setReview] = useState<Review>()
  const [recovery, setRecovery] = useState('')
  const [retryCommit, setRetryCommit] = useState(false)
  const recoveryBlocksEdit = !!recovery && !retryCommit
  const [resumable, setResumable] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [nameError, setNameError] = useState('')
  const [distanceError, setDistanceError] = useState('')

  function remember(operationId: string) {
    setRecovery(operationId)
    try {
      if (operationId) sessionStorage.setItem(recoveryKey, operationId)
      else sessionStorage.removeItem(recoveryKey)
    } catch { /* Recovery remains available in the current page. */ }
  }

  const load = useCallback(async (active: () => boolean = () => true) => {
    try {
      const loaded = await read(endpoint, dataSchema)
      if (!active()) return
      setData(loaded)
      setDraft(loaded.draft)
      setResumable(!!loaded.draft)
      setDraftMode(loaded.draft?.selection.path === 'manual' || !loaded.catalog.length ? 'manual' : 'catalog')
      setSelection(savedSelection(loaded))
      setPresetId(loaded.draft?.selection.presetVersionId ?? '')
    } catch (failure) {
      if (active()) setError(message(failure))
    }
  }, [read])

  useEffect(() => {
    let active = true
    void load(() => active)
    try { setRecovery(sessionStorage.getItem(recoveryKey) ?? '') } catch { /* Optional storage. */ }
    return () => { active = false }
  }, [load, recoveryKey])

  async function perform(label: string, action: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(label)
    setError('')
    setNotice('')
    try { await action() } catch (failure) { setError(message(failure)) }
    finally { busyRef.current = false; setBusy('') }
  }

  const catalog = data?.catalog ?? []
  const mode = !catalog.length || manualRequested ? 'manual' : requested ? 'catalog' : draftMode
  const row = selection.entry
  const limit = availableStep(selection)
  const step = requested && steps.indexOf(requested) <= steps.indexOf(limit) ? requested : limit
  const activeStep = data && !resumable && mode === 'catalog' && step !== 'detail' && !recovery ? step : null
  const visibleReview = review && !activeStep ? review : undefined
  const title = activeStep ? titles[activeStep] : visibleReview ? 'Review motor' : 'Tambah motor'

  useEffect(() => {
    heading.current?.focus()
  }, [title])

  function navigate(next: CatalogStep | 'manual' | null, replace = false) {
    const url = new URL(window.location.href)
    if (next) url.searchParams.set('langkah', next)
    else url.searchParams.delete('langkah')
    if (url.href === window.location.href) return
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
  }

  const applicable = mode === 'catalog' ? row?.transmission : type
  const presets = [
    ...(row?.preset && mode === 'catalog' ? [{ ...row.preset, kind: row.preset.kind }] : []),
    ...(data?.generic.filter(item => item.transmission === applicable).map(item => ({ ...item, kind: 'generic' })) ?? []),
  ]
  const chosenPreset = presets.find(item => item.id === presetId)?.id
  const choice = row && mode === 'catalog' ? { catalogEntryId: row.id, catalogRevision: row.revision } : undefined

  async function saveDraft(step: 'details' | 'review', path = mode, selected = selection, preset: string | null | undefined = chosenPreset) {
    const { brand, model, year, entry } = selected
    const updated = draftSchema.parse(await send(endpoint, {
      action: 'draft', expected: draft ? draftRef(draft) : null,
      selection: { path, step,
        catalog: path === 'catalog' && entry ? { catalogEntryId: entry.id, catalogRevision: entry.revision } : undefined,
        presetVersionId: preset ?? undefined,
        catalogFilter: path === 'catalog' && brand ? { brand, model, year } : undefined,
      },
    }))
    setDraft(updated)
    return updated
  }

  function selectCatalog(next: CatalogSelection) {
    if (!activeStep) return
    void perform('Menyimpan pilihan…', async () => {
      await saveDraft('details', 'catalog', next, next.entry && next.entry.id === row?.id ? chosenPreset : null)
      if (row?.id !== next.entry?.id) setPresetId('')
      setSelection(next)
      setDraftMode('catalog')
      setReview(undefined)
      navigate(steps[Math.min(steps.indexOf(activeStep) + 1, steps.indexOf(availableStep(next)))])
    })
  }

  function openManual() {
    void perform('Menyimpan pilihan…', async () => {
      await saveDraft('details', 'manual', {}, null)
      setDraftMode('manual')
      setReview(undefined)
      setPresetId('')
      navigate('manual')
    })
  }

  function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNameError('')
    setDistanceError('')
    if (mode === 'manual' && !name.trim()) { setNameError('Isi nama motor.'); return }
    if (mode === 'catalog' && !choice) { setError('Pilih model, tahun, dan varian.'); return }
    if (!unknown && (!reading.trim() || !Number.isFinite(Number(reading)))) {
      setDistanceError('Isi angka yang terbaca pada odometer.'); return
    }
    const intent: VehicleIntent = {
      identity: mode === 'catalog' && choice ? { kind: 'catalog', ...choice } : {
        kind: 'manual', name: name.trim(), year: year ? Number(year) : undefined,
        variant: variant.trim() || undefined, transmission: configuration.safeParse(type).data,
      },
      odometer: unknown ? { status: 'unknown', valueKm: null } : { status: 'known', valueKm: Number(reading) },
      presetVersionId: chosenPreset,
    }
    void perform('Menyiapkan review…', async () => {
      const recovered = !!recovery && retryCommit
      if (recovered && !draft) throw new ReadError(409, 0, 'Draf belum tersedia. Periksa hasil simpan lagi.')
      const saved = draftRef(recovered ? draft! : await saveDraft('review'))
      const result = reviewSchema.parse(await send(endpoint, {
        action: 'review', draft: saved, intent, operationId: recovered ? recovery : undefined,
      }))
      setReview({ ...result, draft: saved, intent })
      requestAnimationFrame(() => heading.current?.focus())
    })
  }

  async function readBack(vehicleId: string) {
    const options = vehicleListOptions(accountId, read)
    await query.invalidateQueries({ queryKey: [accountId, 'account', 'vehicles'] })
    const vehicles = await query.fetchQuery({ ...options, staleTime: 0 })
    if (!vehicles.some(vehicle => vehicle.id === vehicleId)) throw new ReadError(404, 0, 'Motor belum terlihat di Garasi. Periksa hasil simpan lagi.')
    remember('')
    router.replace(garage + '?ditambahkan=' + encodeURIComponent(vehicleId))
  }

  async function checkCommit() {
    let result: z.infer<typeof receiptSchema>
    try {
      result = await read(endpoint + '?operationId=' + encodeURIComponent(recovery), receiptSchema)
    } catch (failure) {
      if (!(failure instanceof ReadError) || failure.status !== 404) throw failure
      result = { status: 'expired' }
    }
    if (result.status === 'committed' && result.vehicleId) await readBack(result.vehicleId)
    else if (result.status === 'expired') {
      remember('')
      setRetryCommit(false)
      setReview(undefined)
      setNotice('Konfirmasi kedaluwarsa. Tinjau kembali sebelum menyimpan.')
    } else {
      setRetryCommit(true)
      setNotice(review ? 'Simpan belum tercatat. Kamu bisa mengulangi konfirmasi yang sama.' :
        'Simpan belum tercatat. Lanjutkan draf dan isi kembali detail dari review untuk mengulangi konfirmasi yang sama.')

    }
  }

  function saveVehicle() {
    if (!review) return
    void perform('Menyimpan motor…', async () => {
      remember(review.operationId)
      setRetryCommit(false)
      let result: z.infer<typeof receiptSchema>
      try {
        result = receiptSchema.parse(await send(endpoint, { action: 'commit', operationId: review.operationId,
          draft: review.draft, intent: review.intent }))
      } catch (failure) {
        if (failure instanceof ReadError && failure.status === 409) remember('')
        throw failure
      }
      if (result.status === 'committed' && result.vehicleId) await readBack(result.vehicleId)
    })
  }

  function reload() {
    setReview(undefined)
    void perform('Memuat draf…', () => load())
  }

  return <section className={styles.card} data-garage-catalog={activeStep || undefined}>
    {activeStep && <Button className={wizard.back} variant="tertiary" disabled={!!busy} onClick={() => {
      setError('')
      if (activeStep === 'merek') router.push(fromOnboarding ? prefix + '/onboarding' : garage)
      else navigate(steps[steps.indexOf(activeStep) - 1])
    }}>Kembali</Button>}
    <h1 tabIndex={-1} ref={heading}>{title}</h1>
    {error && <div className={styles.message}><p role="alert">{error}</p>
      {!recovery && <Button onClick={reload} variant="tertiary" disabled={!!busy}>Muat ulang draf</Button>}</div>}
    {notice && <p role="status">{notice}</p>}
    {!online && <p role="status">Offline. Draf dan konfirmasi membutuhkan koneksi.</p>}
    {recovery && <Button variant="secondary" loadingLabel={busy === 'Memeriksa hasil…' ? busy : undefined}
      disabled={!!busy || !online} onClick={() => void perform('Memeriksa hasil…', checkCommit)}>Periksa hasil simpan</Button>}
    {!data && !error && <PageSkeleton text="Memuat katalog dan draf…" />}
    {data && resumable && !review && <div className={wizard.actions}>
      <Button disabled={recoveryBlocksEdit} onClick={() => {
        setResumable(false)
        navigate(draftMode === 'catalog' ? limit : null, true)
        requestAnimationFrame(() => heading.current?.focus())
      }}>Lanjutkan draf</Button>
      {!recovery && draft && <ConfirmDialog trigger="Mulai ulang" title="Hapus draf Tambah motor?"
        confirmLabel="Hapus draf" destructive onConfirm={() => void perform('Menghapus draf…', async () => {
          await send(endpoint, { action: 'restart', expected: draftRef(draft) })
          setDraft(null); setSelection({}); setPresetId(''); setDraftMode(catalog.length ? 'catalog' : 'manual'); navigate(null, true)
          setName(''); setYear(''); setVariant(''); setType(''); setReading(''); setUnknown(false); setResumable(false)
        })}><p>Pilihan yang tersimpan di draf akan dihapus.</p></ConfirmDialog>}
    </div>}
    {activeStep && <CatalogChoices step={activeStep} catalog={catalog} selection={selection}
      disabled={!!busy || !online || !!recovery} onSelect={selectCatalog} onManual={openManual} />}
    {data && !resumable && !visibleReview && !activeStep && <form className={wizard.form} onSubmit={submitDetails}>
      <fieldset disabled={!!busy || recoveryBlocksEdit} className={wizard.form}>
        <legend>Identitas motor</legend>
        {mode === 'catalog' && row ? <>
          <p>{[row.brand + ' ' + row.model, row.year, row.variant].join(' · ')}</p>
          <Button variant="secondary" disabled={!!recovery} onClick={() => navigate('varian')}>Ubah pilihan katalog</Button>
        </> : <>
          {catalog.length ? <Button variant="secondary" disabled={!!recovery} onClick={() => {
            setPresetId(''); navigate('merek')
          }}>Pilih dari katalog</Button> : <p>Katalog terverifikasi belum tersedia. Tambahkan motor pribadi secara manual.</p>}
          <TextField label="Nama motor" value={name} onChange={event => setName(event.target.value)} maxLength={80}
            error={nameError} hint="Tersimpan hanya di akunmu setelah konfirmasi." />
          <Select label="Jenis motor" value={type} onChange={event => { setType(event.target.value); setPresetId('') }}>
            <option value="">Belum diketahui</option>
            {Object.entries(types).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select>
          <TextField label="Tahun produksi (opsional)" type="number" min={1900} max={new Date().getFullYear() + 1}
            value={year} onChange={event => setYear(event.target.value)} />
          <TextField label="Varian (opsional)" maxLength={80} value={variant} onChange={event => setVariant(event.target.value)} />
        </>}
        <Select label="Preset perawatan" value={chosenPreset ?? ''} onChange={event => setPresetId(event.target.value)}>
          <option value="">Atur interval sendiri · Perlu data</option>
          {presets.map(item => <option key={item.id} value={item.id}>
            {item.kind === 'generic' ? 'Preset umum' : 'Pabrikan'} · {item.label}</option>)}</Select>
        {data.unknownEnabled && <label className={wizard.check}><input type="checkbox" checked={unknown}
          onChange={event => { setUnknown(event.target.checked); setDistanceError('') }} />Odometer belum diketahui</label>}
        <TextField label="Pembacaan odometer" type="number" inputMode="decimal" min={0} max={999999999.99} step={0.01}
          unit="km" disabled={unknown} value={reading} onChange={event => setReading(event.target.value)} error={distanceError} />
      </fieldset>
      <div className={wizard.actions}>
        <Button type="submit" loadingLabel={busy === 'Menyiapkan review…' ? busy : undefined}
          disabled={!!busy || !online || recoveryBlocksEdit}>Tinjau motor</Button>
        <Button variant="secondary" disabled={!!busy || !online || !!recovery} onClick={() => void perform('Menyimpan draf…', async () => {
          await saveDraft('details')
          setNotice('Draf tersimpan. Nama, varian manual, tahun manual dan angka odometer perlu diisi kembali setelah keluar.')
        })}>Simpan draf</Button>
      </div>
    </form>}
    {visibleReview && <>
      <UnverifiedPhoto />
      <dl className={wizard.review}>
        <dt>Motor</dt><dd>{[visibleReview.details.name, visibleReview.details.year, visibleReview.details.variant].filter(Boolean).join(' · ')}</dd>
        <dt>Jenis</dt><dd>{visibleReview.details.configuration ? types[visibleReview.details.configuration] : 'Belum diketahui'}</dd>
        <dt>Odometer</dt><dd>{visibleReview.intent.odometer.valueKm === null ? 'Belum diketahui' : format.format(visibleReview.intent.odometer.valueKm) + ' km'}</dd>
        <dt>Preset</dt><dd>{visibleReview.details.preset ? <>
          {visibleReview.details.preset.kind === 'generic' ? 'Preset umum' : 'Pabrikan'} · {visibleReview.details.preset.label}
          <p>{visibleReview.details.preset.source}</p>
          <ul>{visibleReview.details.preset.actions.map(item => <li key={item.name}>{item.name} · {format.format(item.kmInterval)} km atau {item.dayInterval} hari</li>)}</ul>
        </> : 'Atur interval · Perlu data'}</dd>
      </dl>
      <div className={wizard.actions}>
        <Button loadingLabel={busy === 'Menyimpan motor…' ? busy : undefined} disabled={!!busy || !online || (!!recovery && !retryCommit)}
          onClick={saveVehicle}>{retryCommit ? 'Ulangi konfirmasi' : 'Simpan motor'}</Button>
        <Button variant="secondary" disabled={!!busy || (!!recovery && !retryCommit)} onClick={() => {
          remember(''); setReview(undefined); setRetryCommit(false); requestAnimationFrame(() => heading.current?.focus())
        }}>Ubah isian</Button>
      </div>
    </>}
    {!activeStep && <div className={wizard.actions}>
      {fromOnboarding && <Button variant="tertiary" disabled={!!busy || !online || !!recovery} onClick={() =>
        void perform('Menyimpan pilihan…', async () => {
          await send('/me/onboarding', { action: 'skip' }, 'PATCH')
          router.replace(prefix + '/beranda')
        })}>Nanti saja</Button>}
      <Link href={garage}>Kembali ke Garasi</Link>
      <a href="/#garage">Buka Garasi lama</a>
    </div>}
  </section>
}
