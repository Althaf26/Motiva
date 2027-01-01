'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { Button, TextField } from '@/rider/components/Controls';
import control from '@/rider/components/controls.module.css';
import { PageSkeleton, useVehicleContext } from './AppShell';
import { ReadError, vehicleViewSchema, type Vehicle } from './queries';
import styles from './garage-wizard.module.css';

const distance = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' });
const km = (value: number | null) => value === null ? 'Belum diketahui' : distance.format(value) + ' km';
const day = (value: string) => date.format(new Date(value));
const label = (v: Vehicle) => [v.nickname || v.model, v.plateNumber].filter(Boolean).join(' · ');
const numeric = z.union([z.string(), z.number()]).transform(Number);
const overview = z.object({
  vehicle: vehicleViewSchema,
  notificationLogs: z.array(z.object({
    id: z.string(), createdAt: z.string(), channel: z.string(), state: z.string(),
    vehicleComponent: z.object({ customName: z.string() }),
  })),
});
const service = z.array(z.object({ id: z.string(), serviceDate: z.string(), odometerAtService: numeric }));
const trips = z.array(z.object({ id: z.string(), title: z.string().nullable(), endedAt: z.string(), distanceKm: numeric }));
const readings = z.array(z.object({ id: z.string(), loggedAt: z.string(), odometerValue: numeric, source: z.string() }));
const sourceLabel: Record<string, string> = {
  manual: 'Manual', auto_estimate: 'Estimasi', trip: 'Perjalanan', ocr: 'Foto odometer',
  workshop: 'Bengkel', service: 'Servis', restore: 'Pulihkan motor',
};
const deliveryLabel: Record<string, string> = {
  queued: 'Tertahan', sending: 'Tertahan', sent: 'Terkirim', skipped: 'Dilewati', failed: 'Gagal',
};

function Replacement({ name, vehicles }: { name: string; vehicles: Vehicle[] }) {
  const id = useId();
  return <div className={styles.field}><label htmlFor={id}>{name}</label>
    <select id={id} name={name} defaultValue="" required>
      <option value="" disabled>Pilih motor pengganti</option>
      {vehicles.map(item => <option key={item.id} value={item.id}>{label(item)}</option>)}
    </select>
  </div>;
}

export default function GarageLifecycle({ vehicle, candidates, wasActive, onChanged }: {
  vehicle: Vehicle; candidates: Vehicle[]; wasActive: boolean;
  onChanged: (id: string, replacement?: string) => Promise<void>;
}) {
  const id = useId();
  const cache = useQueryClient();
  const { read, send, accountId, online } = useVehicleContext();
  const dialog = useRef<HTMLDialogElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const operation = useRef<{ fingerprint: string; key: string } | null>(null);
  const inFlight = useRef(false);
  const [view, setView] = useState<'history' | 'restore' | 'archive'>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [revisionAtReview, setRevisionAtReview] = useState<number>();
  const [refreshNeeded, setRefreshNeeded] = useState(false);
  const path = '/vehicles/' + encodeURIComponent(vehicle.id);
  const archived = !!vehicle.archivedAt;
  const history = useQuery({
    queryKey: [accountId, 'vehicle', vehicle.id, 'archive-history'],
    enabled: archived && !!view,
    queryFn: async () => {
      const [summary, services, journeys, odometer] = await Promise.all([
        read(path + '/lifecycle', overview), read(path + '/service-records', service),
        read(path + '/trips', trips), read(path + '/odometer/logs', readings),
      ]);
      return { ...summary, services, journeys, odometer };
    },
  });
  const activeNeedsReplacement = wasActive && candidates.length > 0;
  const primaryNeedsReplacement = vehicle.isPrimary && candidates.length > 0;

  function open() {
    setMessage('');
    setRefreshNeeded(false);
    setView(archived ? 'history' : 'archive');
    setRevisionAtReview(vehicle.lifecycleRevision);
    dialog.current?.showModal();
    requestAnimationFrame(() => cancel.current?.focus());
  }

  async function commit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !online || refreshNeeded) return;
    const values = new FormData(event.currentTarget);
    const revision = revisionAtReview;
    if (revision === undefined) return;
    const replacement = values.get('Motor aktif pengganti')?.toString() || undefined;
    const body = view === 'restore' ? {
      action: 'restore', revision, odometerValue: Number(values.get('odometer')),
    } : {
      action: 'archive', revision, wasActive, activeReplacementId: replacement,
      primaryReplacementId: values.get('Motor utama pengganti')?.toString() || undefined,
    };
    const fingerprint = JSON.stringify(body);
    if (operation.current?.fingerprint !== fingerprint) operation.current = { fingerprint, key: crypto.randomUUID() };
    inFlight.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = vehicleViewSchema.parse(await send(path + '/lifecycle', body, 'POST', operation.current.key));
      const actual = await read(path + '/lifecycle', overview);
      if (actual.vehicle.id !== vehicle.id || actual.vehicle.lifecycleRevision !== result.lifecycleRevision ||
          !!actual.vehicle.archivedAt !== (body.action === 'archive')) {
        setMessage('Status motor berubah lagi. Periksa daftar Garasi.');
        await onChanged(vehicle.id);
        return;
      }
      dialog.current?.close();
      await onChanged(vehicle.id, replacement);
    } catch (error) {
      setRefreshNeeded(error instanceof ReadError && error.status === 409);
      setMessage(error instanceof ReadError ? error.message : 'Hasil belum terkonfirmasi. Ulangi dengan pilihan yang sama.');
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  const refreshAction = refreshNeeded && <Button variant="tertiary" onClick={() => {
    dialog.current?.close();
    void cache.invalidateQueries({ queryKey: [accountId, 'account', 'vehicles'] });
    void cache.invalidateQueries({ queryKey: [accountId, 'vehicle', vehicle.id] });
  }}>Muat ulang Garasi</Button>;

  const title = view === 'history' ? 'Riwayat arsip' : view === 'restore' ? 'Tinjau sebelum pulih' :
    activeNeedsReplacement ? 'Pilih motor pengganti' : 'Arsipkan motor?';
  return <>
    <Button ref={openButton} variant="secondary" compact onClick={open}>
      {archived ? 'Riwayat arsip' : 'Arsipkan motor'}
    </Button>
    <dialog ref={dialog} className={control.dialog} aria-labelledby={id} onCancel={event => {
      if (inFlight.current) event.preventDefault();
    }} onClose={() => {
      setView(undefined);
      openButton.current?.focus();
    }} onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const elements = [...event.currentTarget.querySelectorAll<HTMLElement>('summary, a[href], button:enabled, input:enabled, select:enabled')];
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
    }}>
      <h3 id={id}>{title}</h3>
      <p>{label(vehicle)}</p>
      {view === 'archive' && <form className={styles.form} onSubmit={commit}>
        <dl className={styles.review}>
          <dt>Riwayat</dt><dd>Tetap bisa dibaca</dd>
          <dt>Pencatatan baru</dt><dd>Dinonaktifkan</dd>
          <dt>Pengingat</dt><dd>Dihentikan</dd>
        </dl>
        <fieldset className={styles.form} disabled={busy}>
          {activeNeedsReplacement && <Replacement name="Motor aktif pengganti" vehicles={candidates} />}
          {primaryNeedsReplacement && <Replacement name="Motor utama pengganti" vehicles={candidates} />}
        </fieldset>
        {message && <p role="alert">{message}</p>}
        {refreshAction}
        <div className={styles.actions}>
          <Button ref={cancel} disabled={busy} variant="secondary" onClick={() => dialog.current?.close()}>Batal</Button>
          <Button type="submit" disabled={!online || refreshNeeded} loadingLabel={busy ? 'Mengarsipkan…' : undefined}>
            Arsipkan
          </Button>
        </div>
      </form>}
      {view === 'history' && <>
        <p>Hanya baca. Pengingat berhenti.</p>
        {history.isPending && <PageSkeleton text="Memuat riwayat arsip…" />}
        {history.error && <><p role="alert">Riwayat belum dapat dimuat.</p>
          <Button variant="secondary" onClick={() => void history.refetch()} disabled={!online}>Coba lagi</Button></>}
        {history.data && <div className={styles.form}>
          <p>Odometer terakhir · {km(history.data.vehicle.currentOdometer)}</p>
          <details><summary>Riwayat servis</summary><ul>{history.data.services.map(row =>
            <li key={row.id}>{day(row.serviceDate)} · {km(row.odometerAtService)}</li>)}</ul>
            {!history.data.services.length && <p>Belum ada servis.</p>}</details>
          <details><summary>Riwayat perjalanan</summary><ul>{history.data.journeys.map(row =>
            <li key={row.id}>{row.title || 'Perjalanan'} · {day(row.endedAt)} · {km(row.distanceKm)}</li>)}</ul>
            {!history.data.journeys.length && <p>Belum ada perjalanan.</p>}</details>
          <details><summary>Riwayat odometer</summary><ul>{history.data.odometer.map(row =>
            <li key={row.id}>{day(row.loggedAt)} · {sourceLabel[row.source] ?? row.source} · {km(row.odometerValue)}</li>)}</ul>
            {!history.data.odometer.length && <p>Belum ada pembacaan.</p>}</details>
          <details><summary>Pengingat terakhir</summary><ul>{history.data.notificationLogs.map(row =>
            <li key={row.id}>{day(row.createdAt)} · {row.vehicleComponent.customName} · {deliveryLabel[row.state] ?? row.state}</li>)}</ul>
            {!history.data.notificationLogs.length && <p>Belum ada pengingat.</p>}</details>
          <Button onClick={() => {
            setRevisionAtReview(history.data?.vehicle.lifecycleRevision);
            setView('restore');
            requestAnimationFrame(() => cancel.current?.focus());
          }}>Pulihkan motor</Button>
        </div>}
        <Button ref={cancel} variant="secondary" onClick={() => dialog.current?.close()}>Tutup</Button>
      </>}
      {view === 'restore' && history.data && <form className={styles.form} onSubmit={commit}>
        <dl className={styles.review}>
          {history.data.services[0] && <><dt>Servis terakhir</dt>
            <dd>{day(history.data.services[0].serviceDate)} · {km(history.data.services[0].odometerAtService)}</dd></>}
          <dt>Odometer terakhir</dt><dd>{km(history.data.vehicle.currentOdometer)}</dd>
        </dl>
        <TextField name="odometer" label="Pembacaan saat ini" unit="km" type="number" inputMode="decimal"
          required min={0} max={999999999.99} step={0.01} disabled={busy} onChange={() => { setRefreshNeeded(false); setMessage(''); }} error={message || undefined} />
        {refreshAction}
        <div className={styles.actions}>
          <Button ref={cancel} disabled={busy} variant="secondary" onClick={() => dialog.current?.close()}>Batal</Button>
          <Button type="submit" disabled={!online || refreshNeeded} loadingLabel={busy ? 'Memulihkan…' : undefined}>Pulihkan</Button>
        </div>
      </form>}
    </dialog>
  </>;
}
