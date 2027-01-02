'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Button } from '@/rider/components/Controls';
import control from '@/rider/components/controls.module.css';
import { PageSkeleton, useVehicleContext } from './AppShell';
import { vehicleViewSchema, type Vehicle } from './queries';
import styles from './garage-wizard.module.css';
import { garage, lifecyclePath } from './garage-lifecycle-routes';

const distance = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' });
export const lifecycleKm = (value: number | null) => value === null ? 'Belum diketahui' : distance.format(value) + ' km';
export const lifecycleDay = (value: string) => date.format(new Date(value));
export const lifecycleLabel = (v: Vehicle) => [v.nickname || v.model, v.plateNumber].filter(Boolean).join(' · ');
const numeric = z.union([z.string(), z.number()]).transform(Number);
const overview = z.object({
  vehicle: vehicleViewSchema,
  notificationLogs: z.array(z.object({
    id: z.string(), createdAt: z.string(), channel: z.string(), state: z.string(),
    vehicleComponent: z.object({ customName: z.string() }),
  })),
});
const serviceActionLabel = {
  replace: 'Ganti', inspect: 'Periksa', clean: 'Bersihkan', adjust: 'Setel',
};
export const lifecycleService = z.array(z.object({
  id: z.string(), serviceDate: z.string(), odometerAtService: numeric,
  items: z.array(z.object({
    action: z.enum(['replace', 'inspect', 'clean', 'adjust']), componentNameSnapshot: z.string(),
  })),
}));
export function lifecycleServiceLabel(service: z.infer<typeof lifecycleService>[number]) {
  return service.items.map(item => `${serviceActionLabel[item.action]} ${item.componentNameSnapshot}`).join(', ')
    || 'Servis terakhir';
}
const trips = z.array(z.object({ id: z.string(), title: z.string().nullable(), endedAt: z.string(), distanceKm: numeric }));
const readings = z.array(z.object({ id: z.string(), loggedAt: z.string(), odometerValue: numeric, source: z.string() }));
const sourceLabel: Record<string, string> = {
  manual: 'Manual', auto_estimate: 'Estimasi', trip: 'Perjalanan', ocr: 'Foto odometer',
  workshop: 'Bengkel', service: 'Servis', restore: 'Pulihkan motor',
};
const deliveryLabel: Record<string, string> = {
  queued: 'Tertahan', sending: 'Tertahan', sent: 'Terkirim', skipped: 'Dilewati', failed: 'Gagal',
};

function vehiclePath(id: string) {
  return '/vehicles/' + encodeURIComponent(id);
}

export const lifecycleOverview = overview;

export default function GarageLifecycle({ vehicle, returnParams }: {
  vehicle: Vehicle; returnParams: URLSearchParams;
}) {
  const id = useId();
  const { read, accountId, online } = useVehicleContext();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const restore = useRef<HTMLAnchorElement>(null);
  const search = useSearchParams();
  const open = search.get('riwayat') === vehicle.id && !!vehicle.archivedAt;
  const returning = search.get('fokus') === vehicle.id;
  const path = vehiclePath(vehicle.id);

  function setHistory(show: boolean) {
    // Ignore a delayed close event if the history component has already left Garasi.
    if (window.location.pathname !== garage) return;
    const url = new URL(window.location.href);
    if (show) url.searchParams.set('riwayat', vehicle.id);
    else url.searchParams.delete('riwayat');
    url.searchParams.delete('fokus');
    window.history.replaceState(null, '', url);
  }

  useEffect(() => {
    if (open && !dialog.current?.open) {
      dialog.current?.showModal();
      cancel.current?.focus();
    } else if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);

  useEffect(() => {
    if (returning && !open) {
      const target = document.getElementById('arsip-' + vehicle.id);
      target?.focus();
    }
  }, [open, returning, vehicle.id]);

  const history = useQuery({
    queryKey: [accountId, 'vehicle', vehicle.id, 'archive-history'],
    enabled: open,
    queryFn: async () => {
      const [summary, services, journeys, odometer] = await Promise.all([
        read(path + '/lifecycle', overview), read(path + '/service-records', lifecycleService),
        read(path + '/trips', trips), read(path + '/odometer/logs', readings),
      ]);
      return { ...summary, services, journeys, odometer };
    },
  });

  useEffect(() => {
    if (returning && open && history.data) restore.current?.focus();
  }, [returning, open, history.data]);

  if (!vehicle.archivedAt) return <Link id={'arsip-' + vehicle.id}
    href={lifecyclePath(vehicle.id, 'arsip', returnParams)}>Arsipkan motor</Link>;

  return <>
    <Button ref={trigger} variant="secondary" compact onClick={() => setHistory(true)}>Riwayat arsip</Button>
    <dialog ref={dialog} className={control.dialog} aria-labelledby={id} onClose={() => {
      const url = new URL(window.location.href);
      if (url.searchParams.get('riwayat') === vehicle.id) setHistory(false);
      trigger.current?.focus();
    }} onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const elements = [...event.currentTarget.querySelectorAll<HTMLElement>('summary, a[href], button:enabled')];
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
    }}>
      <h3 id={id}>Riwayat arsip</h3>
      <p>{lifecycleLabel(vehicle)}</p>
      <p>Hanya baca. Pengingat berhenti.</p>
      {history.isPending && <PageSkeleton text="Memuat riwayat arsip…" />}
      {history.error && <><p role="alert">Riwayat belum dapat dimuat.</p>
        <Button variant="secondary" onClick={() => void history.refetch()} disabled={!online}>Coba lagi</Button></>}
      {history.data && <div className={styles.form}>
        <p>Odometer terakhir · {lifecycleKm(history.data.vehicle.currentOdometer)}</p>
        <details><summary>Riwayat servis</summary><ul>{history.data.services.map(row =>
          <li key={row.id}>{lifecycleDay(row.serviceDate)} · {lifecycleKm(row.odometerAtService)}</li>)}</ul>
          {!history.data.services.length && <p>Belum ada servis.</p>}</details>
        <details><summary>Riwayat perjalanan</summary><ul>{history.data.journeys.map(row =>
          <li key={row.id}>{row.title || 'Perjalanan'} · {lifecycleDay(row.endedAt)} · {lifecycleKm(row.distanceKm)}</li>)}</ul>
          {!history.data.journeys.length && <p>Belum ada perjalanan.</p>}</details>
        <details><summary>Riwayat odometer</summary><ul>{history.data.odometer.map(row =>
          <li key={row.id}>{lifecycleDay(row.loggedAt)} · {sourceLabel[row.source] ?? row.source} · {lifecycleKm(row.odometerValue)}</li>)}</ul>
          {!history.data.odometer.length && <p>Belum ada pembacaan.</p>}</details>
        <details><summary>Pengingat terakhir</summary><ul>{history.data.notificationLogs.map(row =>
          <li key={row.id}>{lifecycleDay(row.createdAt)} · {row.vehicleComponent.customName} · {deliveryLabel[row.state] ?? row.state}</li>)}</ul>
          {!history.data.notificationLogs.length && <p>Belum ada pengingat.</p>}</details>
        <Link ref={restore} href={lifecyclePath(vehicle.id, 'pulihkan', returnParams)}>Pulihkan motor</Link>
      </div>}
      <Button ref={cancel} variant="secondary" onClick={() => dialog.current?.close()}>Tutup</Button>
    </dialog>
  </>;
}
