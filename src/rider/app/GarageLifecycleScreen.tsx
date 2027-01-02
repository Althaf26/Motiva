'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { Button, TextField } from '@/rider/components/Controls';
import { PageSkeleton, useVehicleContext } from './AppShell';
import { lifecycleKm, lifecycleLabel, lifecycleOverview, lifecycleService, lifecycleServiceLabel } from './GarageLifecycle';
import { garage, lifecyclePath, type LifecycleAction } from './garage-lifecycle-routes';
import { ReadError, vehicleListOptions, vehicleViewSchema, type Vehicle } from './queries';
import { resolveVehicle } from './vehicle-context';
import card from './app-shell.module.css';
import wizard from './garage-wizard.module.css';
import styles from './garage-lifecycle.module.css';

const identifier = z.string().uuid();
const titles = { arsip: 'Arsipkan motor?', pengganti: 'Pilih motor pengganti', pulihkan: 'Tinjau sebelum pulih' };

function Replacement({ name, vehicles }: { name: string; vehicles: Vehicle[] }) {
  const id = useId();
  return <div className={wizard.field}>
    <label htmlFor={id}>{name}</label>
    <select id={id} name={name} defaultValue="" required>
      <option value="" disabled>Pilih motor pengganti</option>
      {vehicles.map(item => <option key={item.id} value={item.id}>{lifecycleLabel(item)}</option>)}
    </select>
  </div>;
}

type Archive = { action: 'archive'; revision: number; wasActive: boolean;
  activeReplacementId?: string; primaryReplacementId?: string };
type Restore = { action: 'restore'; revision: number; odometerValue: number };
type Operation = { key: string; body: Archive | Restore };

export default function GarageLifecycleScreen({ id, action }: { id: string; action: LifecycleAction }) {
  const router = useRouter();
  const params = useSearchParams();
  const cache = useQueryClient();
  const { accountId, read, send, online, selected, select, notifyVehicleChange } = useVehicleContext();
  const heading = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const [pending, setPending] = useState<Operation>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [needsReview, setNeedsReview] = useState(false);
  const valid = identifier.safeParse(id).success;
  const restore = action === 'pulihkan';
  const path = '/vehicles/' + encodeURIComponent(id);
  const query = useQuery({
    queryKey: [accountId, 'vehicle', id, 'lifecycle-review', action, params.toString()],
    enabled: valid,
    gcTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      const summary = await read(path + '/lifecycle', lifecycleOverview);
      const [service, candidates] = await Promise.all([
        restore && summary.vehicle.archivedAt ? read(path + '/service-records', lifecycleService) : [],
        !restore && !summary.vehicle.archivedAt ? read('/vehicles', z.array(vehicleViewSchema)) : [],
      ]);
      return { vehicle: summary.vehicle, latestService: service[0], active: candidates };
    },
  });
  const [review, setReview] = useState<typeof query.data>();
  useEffect(() => {
    if (query.data && !query.isFetching) setReview(current => current ?? query.data);
  }, [query.data, query.isFetching]);
  useEffect(() => { heading.current?.focus(); }, [action, id]);

  const vehicle = review?.vehicle;
  const candidates = review?.active.filter(row => row.id !== id) ?? [];
  const explicit = identifier.safeParse(params.get('kendaraan')).data ?? null;
  const contextId = identifier.safeParse(params.get('konteks')).data;
  const explicitActive = review?.active.some(item => item.id === explicit) ? explicit : null;
  const active = review ? resolveVehicle(review.active, explicitActive, contextId ?? selected) : null;
  const wasActive = !!active && 'id' in active && active.id === id;
  const activeNeedsReplacement = wasActive && candidates.length > 0;
  const primaryNeedsReplacement = !!vehicle?.isPrimary && candidates.length > 0;
  const needsReplacement = activeNeedsReplacement || primaryNeedsReplacement;
  const returnParams = new URLSearchParams();
  if (['archived', 'all'].includes(params.get('daftar') ?? '')) returnParams.set('daftar', params.get('daftar')!);
  if (explicit) returnParams.set('kendaraan', explicit);
  const stepParams = new URLSearchParams(returnParams);
  if (contextId) stepParams.set('konteks', contextId);
  const vehicleMatchesAction = vehicle && !!vehicle.archivedAt === restore;
  const replacementValid = action !== 'pengganti' ||
    (needsReplacement && params.get('revisi') === String(vehicle?.lifecycleRevision));
  function leave(success = false) {
    const next = new URLSearchParams(returnParams);
    if (contextId && (!success || restore) && (!restore || contextId !== id)) select(contextId);
    if (valid) {
      if (success) {
        next.delete('kendaraan');
        next.set(restore ? 'dipulihkan' : 'diarsipkan', id);
        if (restore) next.delete('daftar');
      } else {
        if (restore && vehicleMatchesAction) {
          next.set('riwayat', id);
          if (next.get('daftar') !== 'all') next.set('daftar', 'archived');
        }
        next.set('fokus', id);
      }
    }
    router.replace(garage + (next.size ? '?' + next : ''));
  }

  async function commit(operation: Operation) {
    if (lock.current || !online) return;
    lock.current = true;
    setPending(operation);
    setBusy(true);
    setMessage('');
    try {
      const result = vehicleViewSchema.parse(await send(path + '/lifecycle', operation.body, 'POST', operation.key));
      const actual = (await read(path + '/lifecycle', lifecycleOverview)).vehicle;
      const replacement = operation.body.action === 'archive' ? operation.body.activeReplacementId : undefined;
      const unchanged = actual.id === id && actual.lifecycleRevision === result.lifecycleRevision &&
        !!actual.archivedAt === !restore;
      if (unchanged && operation.body.action === 'archive' && operation.body.wasActive) select(replacement ?? null);
      notifyVehicleChange(id, unchanged ? replacement : undefined);
      await Promise.all([
        cache.invalidateQueries({ queryKey: [accountId, 'account', 'vehicles'] }),
        cache.invalidateQueries({ queryKey: [accountId, 'vehicle', id], refetchType: 'none' }),
      ]);
      if (unchanged) leave(true);
      else {
        setPending(undefined);
        setNeedsReview(true);
        setMessage('Status motor berubah lagi. Baca ulang sebelum melanjutkan.');
      }
    } catch (error) {
      if (error instanceof ReadError && error.status >= 400 && error.status < 500 && ![401, 408, 429].includes(error.status)) {
        setPending(undefined);
        setNeedsReview(error.status === 409 && error.code !== 'RESTORE_ODOMETER_CONFLICT');
      }
      setMessage(error instanceof ReadError ? error.message :
        'Hasil belum terkonfirmasi. Periksa hasil dengan mengulang konfirmasi yang sama.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vehicleMatchesAction || !replacementValid || needsReview || vehicle.lifecycleRevision === undefined) return;
    if (action === 'arsip' && needsReplacement) {
      const next = new URLSearchParams(stepParams);
      next.set('revisi', String(vehicle.lifecycleRevision));
      router.push(lifecyclePath(id, 'pengganti', next));
      return;
    }
    const form = new FormData(event.currentTarget);
    const value = (name: string) => form.get(name)?.toString() || undefined;
    const revision = vehicle.lifecycleRevision;
    const body: Operation['body'] = restore ? {
      action: 'restore', revision, odometerValue: Number(value('odometer')),
    } : {
      action: 'archive', revision, wasActive,
      activeReplacementId: value('Motor aktif pengganti'),
      primaryReplacementId: value('Motor utama pengganti'),
    };
    void commit({ key: crypto.randomUUID(), body });
  }

  const error = query.error;
  const unavailable = !valid || (error instanceof ReadError && [403, 404].includes(error.status));
  return <section className={card.card} data-garage-lifecycle>
    <Button className={wizard.back} variant="tertiary" disabled={busy} onClick={() => {
      if (action === 'pengganti' && !pending) router.replace(lifecyclePath(id, 'arsip', stepParams));
      else leave();
    }}>Kembali</Button>
    <div className={styles.title}>
      {action === 'arsip' && <p className={styles.eyebrow}>Konfirmasi</p>}
      <h1 ref={heading} tabIndex={-1}>{titles[action]}</h1>
    </div>
    {unavailable && <p role="alert">Motor tidak tersedia atau tidak dapat diakses.</p>}
    {!unavailable && error && <><p role="alert">Data motor belum dapat dimuat.</p>
      <Button disabled={!online} onClick={() => void query.refetch()}>Coba lagi</Button></>}
    {!unavailable && !error && !vehicle && <PageSkeleton text="Memuat data motor…" />}
    {vehicle && <p className={card.note}>{lifecycleLabel(vehicle)}</p>}
    {vehicle && !vehicleMatchesAction && <p role="status">{vehicle.archivedAt ?
      'Motor saat ini diarsipkan. Lihat statusnya di Garasi.' : 'Motor saat ini tersedia. Lihat statusnya di Garasi.'}</p>}
    {vehicleMatchesAction && !replacementValid && <>
      <p role="alert">Pilihan pengganti atau data motor berubah. Kembali ke konfirmasi arsip.</p>
      <Button onClick={() => router.replace(lifecyclePath(id, 'arsip', stepParams))}>Tinjau ulang arsip</Button>
    </>}
    {!online && <p role="status">Offline. Sambungkan kembali untuk mengonfirmasi.</p>}
    {message && <p role="alert">{message}</p>}
    {pending && !busy && <Button disabled={!online} onClick={() => void commit(pending)}>
      Periksa hasil simpan
    </Button>}
    {needsReview && <Button variant="secondary" disabled={!online} onClick={() => {
      setReview(undefined);
      setMessage('');
      setNeedsReview(false);
      if (action === 'pengganti') router.replace(lifecyclePath(id, 'arsip', stepParams));
      else void query.refetch().then(result => setReview(result.data));
    }}>Tinjau ulang data</Button>}
    {vehicleMatchesAction && replacementValid && <form className={wizard.form} onSubmit={submit}>
      {action === 'arsip' && <dl className={styles.summary}>
        <div><dt>Riwayat</dt><dd>Tetap bisa dibaca</dd></div>
        <div><dt>Pencatatan baru</dt><dd>Dinonaktifkan</dd></div>
        <div><dt>Pengingat</dt><dd>Dihentikan</dd></div>
      </dl>}
      {restore && <dl className={styles.summary}>
        {review?.latestService && <div><dt>{lifecycleServiceLabel(review.latestService)}</dt>
          <dd>{lifecycleKm(review.latestService.odometerAtService)}</dd></div>}
        <div><dt>Odometer terakhir</dt><dd>{lifecycleKm(vehicle.currentOdometer)}</dd></div>
      </dl>}
      <fieldset className={wizard.form} disabled={busy || !!pending || needsReview}>
        {action === 'pengganti' && <>
          {activeNeedsReplacement && <Replacement name="Motor aktif pengganti" vehicles={candidates} />}
          {primaryNeedsReplacement && <Replacement name="Motor utama pengganti" vehicles={candidates} />}
        </>}
        {restore && <TextField name="odometer" label="Pembacaan saat ini" unit="km" type="number"
          inputMode="decimal" required min={0} max={999999999.99} step={0.01} onChange={() => setMessage('')} />}
      </fieldset>
      <Button type="submit" disabled={!online || !!pending || needsReview}
        loadingLabel={busy ? (restore ? 'Memulihkan…' : 'Mengarsipkan…') : undefined}>
        {restore ? 'Pulihkan' : action === 'arsip' && needsReplacement ? 'Pilih motor pengganti' : 'Arsipkan'}
      </Button>
      <Button variant="tertiary" className={action === 'arsip' ? styles.cancelArchive : undefined}
        disabled={busy} onClick={() => leave()}>Batal</Button>
    </form>}
  </section>;
}
