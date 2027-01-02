'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, TextField } from '@/rider/components/Controls';
import { PageSkeleton, useVehicleContext } from './AppShell';
import { dashboardOptions, denied, ReadError, type Vehicle, vehicleListOptions } from './queries';
import { prefix, sections } from './routes';
import { resolveVehicle } from './vehicle-context';
import GarageLifecycle, { lifecycleOverview } from './GarageLifecycle';
import { z } from 'zod';
import styles from './app-shell.module.css';
import wizard from './garage-wizard.module.css';

const km = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat('id-ID', { dateStyle: 'short', timeStyle: 'short' });
const statusText: Record<string, string> = {
  overdue: 'Lewat jatuh tempo', due: 'Jatuh tempo', soon: 'Segera servis',
};

type FetchState = { isFetching: boolean; dataUpdatedAt: number; error: unknown; refetch: () => unknown };

function UpdateStatus({ query, resource, online }: { query: FetchState; resource: string; online: boolean }) {
  const { isFetching, dataUpdatedAt, error, refetch } = query;
  const retryAt = error instanceof ReadError ? error.retryAt : 0;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const current = Date.now();
    setNow(current);
    if (retryAt <= current) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(retryAt - current, 2147483647));
    return () => window.clearTimeout(timer);
  }, [retryAt, now < retryAt]);
  if (denied(error)) return <p role="alert">{resource} tidak tersedia atau tidak dapat diakses.</p>;
  const time = dataUpdatedAt ? clock.format(dataUpdatedAt) : undefined;
  if (!online || error) return (
    <div className={styles.message}>
      <p role="status">
        {!online ? (time ? 'Offline.' : 'Data belum tersedia saat offline.') : isFetching ? 'Mencoba lagi…' : resource + ' belum dapat diperbarui.'}
        {time && ' Data terakhir ' + time + '.'}
        {retryAt > now && ' Coba lagi setelah ' + clock.format(retryAt) + '.'}
      </p>
      {online && <Button variant="tertiary" compact disabled={isFetching || retryAt > now}
        onClick={() => { if (Date.now() >= retryAt) void refetch(); }}>Coba lagi {resource.toLowerCase()}</Button>}
    </div>
  );
  return isFetching && time ? <p className={styles.note} role="status">Memperbarui {resource.toLowerCase()}…</p> : null;
}

function vehicleLabel(vehicle: Vehicle) {
  return [vehicle.nickname || vehicle.model, vehicle.plateNumber].filter(Boolean).join(' · ');
}

function VehiclePicker({ items, id, choose }: {
  items: Vehicle[];
  id: string | null;
  choose: (id: string) => void;
}) {
  return (
    <div className={styles.picker}>
      <label htmlFor="motor-aktif">Kendaraan aktif</label>
      <select id="motor-aktif" value={id ?? ''} onChange={event => choose(event.target.value)}>
        {id === null && <option value="" disabled>Pilih kendaraan</option>}
        {items.map(item => <option key={item.id} value={item.id}>{vehicleLabel(item)}</option>)}
      </select>
    </div>
  );
}

function FirstReading({ vehicle }: { vehicle: Vehicle }) {
  const { send, accountId, online } = useVehicleContext();
  const cache = useQueryClient();
  const operation = useRef<{ value: number; key: string } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (open) input.current?.focus(); }, [open]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !reading.trim() || !online) return;
    const value = Number(reading);
    if (operation.current?.value !== value) operation.current = { value, key: crypto.randomUUID() };
    setSaving(true);
    setError('');
    try {
      await send('/vehicles/' + encodeURIComponent(vehicle.id) + '/odometer', {
        firstReading: true, odometerValue: value,
      }, 'POST', operation.current.key);
    } catch (failure) {
      setError(failure instanceof ReadError ? failure.message : 'Pembacaan belum terkonfirmasi. Coba lagi dengan angka yang sama.');
    } finally {
      await Promise.all([
        cache.invalidateQueries({ queryKey: [accountId, 'account', 'vehicles'] }),
        cache.invalidateQueries({ queryKey: [accountId, 'vehicle', vehicle.id, 'dashboard'] }),
      ]);
      setSaving(false);
    }
  }

  if (!open) return <Button ref={trigger} variant="secondary" onClick={() => setOpen(true)}>
    Catat pembacaan pertama
  </Button>;
  return <form className={wizard.form} onSubmit={save}>
    <TextField ref={input} label={'Pembacaan odometer ' + vehicleLabel(vehicle)} value={reading}
      unit="km" type="number" inputMode="decimal" required min={0} max={999999999.99} step={0.01}
      onChange={event => setReading(event.target.value)} disabled={saving} error={error} />
    <div className={wizard.actions}>
      <Button type="submit" disabled={!online} loadingLabel={saving ? 'Menyimpan…' : undefined}>Simpan pembacaan</Button>
      <Button variant="secondary" disabled={saving} onClick={() => {
        setOpen(false);
        requestAnimationFrame(() => trigger.current?.focus());
      }}>Batal</Button>
    </div>
  </form>;
}

function Dashboard({ vehicle }: { vehicle: Vehicle }) {
  const { accountId, read, online } = useVehicleContext();
  const query = useQuery(dashboardOptions(accountId, vehicle.id, read));
  const snapshot = denied(query.error) ? undefined : query.data;
  return (
    <div className={styles.dashboard} aria-label="Ringkasan kendaraan">
      <p data-testid="active-vehicle" className={styles.note}>{vehicleLabel(vehicle)}</p>
      {!snapshot && !query.error && online && <PageSkeleton text="Memuat ringkasan kendaraan…" />}
      <UpdateStatus query={query} resource="Ringkasan" online={online} />
      {snapshot && (
        <>
          <div className={styles.metric}><span>Odometer</span><strong>{snapshot.vehicle.currentOdometer === null ? 'Belum diketahui' : km.format(snapshot.vehicle.currentOdometer) + ' km'}</strong></div>
          {snapshot.vehicle.currentOdometer === null && <FirstReading vehicle={snapshot.vehicle} />}
          <h2>Perlu perhatian</h2>
          {snapshot.maintenanceSummary.attentionIds.length ? (
            <ul className={styles.rows}>
              {snapshot.components.filter(item => snapshot.maintenanceSummary.attentionIds.includes(item.id))
                .slice(0, 2).map(item => (
                  <li key={item.id}>
                    <span>{item.customName}</span>
                    <strong>{statusText[item.maintenance.status] ?? 'Perlu perhatian'}</strong>
                  </li>
                ))}
            </ul>
          ) : <p className={styles.note}>Belum ada tindakan yang perlu perhatian.</p>}
        </>
      )}
      {denied(query.error) && <Link href={prefix + '/garasi'}>Pilih kendaraan di Garasi</Link>}
    </div>
  );
}

function LinksFromHome() {
  return <div className={styles.homeLinks}>
    <Link href={prefix + '/pengingat'}>Semua pengingat</Link>
    <Link href={prefix + '/profil'}>Profil</Link>
  </div>;
}

function VehiclePage({ section }: { section: 'beranda' | 'garasi' }) {
  const { accountId, read, selected, select, online } = useVehicleContext();
  const heading = useRef<HTMLHeadingElement>(null);
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const filter = params.get('daftar');
  const listStatus = filter === 'archived' || filter === 'all' ? filter : 'active';
  const outcome = section === 'garasi' ? z.string().uuid().safeParse(params.get('dipulihkan') ?? params.get('diarsipkan')).data : undefined;
  const restoreOutcome = params.has('dipulihkan');
  const verified = useQuery({
    queryKey: [accountId, 'vehicle', outcome, 'lifecycle-outcome'],
    enabled: !!outcome,
    queryFn: () => read('/vehicles/' + encodeURIComponent(outcome!) + '/lifecycle', lifecycleOverview),
  });
  const result = verified.data?.vehicle;
  const notice = result && (restoreOutcome ? result.restoredAt && !result.archivedAt : result.archivedAt);
  useEffect(() => { if (notice) heading.current?.focus(); }, [notice]);
  const query = useQuery(vehicleListOptions(accountId, read));
  const list = denied(query.error) ? undefined : query.data;
  const alternate = useQuery({ ...vehicleListOptions(accountId, read, listStatus),
    enabled: section === 'garasi' && listStatus !== 'active' });
  const displayed = listStatus === 'active' ? list : denied(alternate.error) ? undefined : alternate.data;
  const explicit = params.get('kendaraan');
  const target = list ? resolveVehicle(list, explicit, selected) : null;
  const unavailable = !!target && 'unavailable' in target;
  const current = target && 'id' in target ? list?.find(item => item.id === target.id) : undefined;
  const title = section === 'beranda' ? 'Beranda' : 'Garasi';

  function choose(id: string) {
    select(id);
    if (explicit !== null) {
      const next = new URLSearchParams(params);
      next.delete('kendaraan');
      router.replace(path + (next.size ? '?' + next.toString() : ''), { scroll: false });
    }
  }
  const returnParams = new URLSearchParams();
  if (listStatus !== 'active') returnParams.set('daftar', listStatus);
  if (explicit) returnParams.set('kendaraan', explicit);
  if (current) returnParams.set('konteks', current.id);
  function filterGarage(value: string) {
    const next = new URLSearchParams(params);
    if (value === 'active') next.delete('daftar');
    else next.set('daftar', value);
    next.delete('riwayat');
    next.delete('fokus');
    window.history.replaceState(null, '', path + (next.size ? '?' + next : ''));
  }

  const added = list?.find(item => item.id === params.get('ditambahkan'));
  return (
    <section className={styles.card}>
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
            {notice && result && <p role="status">{vehicleLabel(result)} {restoreOutcome ? 'dipulihkan.' : 'diarsipkan.'}</p>}
      {notice && result && restoreOutcome && list?.some(item => item.id === result.id) && current?.id !== result.id &&
        <Button variant="secondary" onClick={() => choose(result.id)}>Jadikan motor aktif</Button>}
      {section === 'garasi' && added && <p role="status">{vehicleLabel(added)} tersimpan.</p>}
      {section === 'garasi' && list && <Link href={prefix + '/garasi/tambah'}>Tambah motor</Link>}
      <UpdateStatus query={query} resource="Daftar kendaraan" online={online} />
      {!list && !query.error && online && <PageSkeleton text="Memuat daftar kendaraan…" />}
      {unavailable && <p role="alert">Kendaraan pada tautan tidak tersedia. Pilih kendaraan lain atau lihat Arsip di Garasi.</p>}
      {list && list.length === 0 && <><p>Belum ada kendaraan.</p>{section === 'beranda' && <Link href={prefix + '/garasi/tambah'}>Tambah motor</Link>}</>}
      {section === 'beranda' && current && <Dashboard vehicle={current} />}
      {list && list.length > 0 && <VehiclePicker items={list} id={current?.id ?? null} choose={choose} />}
      {section === 'garasi' && list && <>
        <div className={styles.picker}>
          <label htmlFor="filter-garasi">Daftar Garasi</label>
          <select id="filter-garasi" value={listStatus} onChange={event =>
            filterGarage(event.target.value)}>
            <option value="active">Tersedia</option>
            <option value="archived">Arsip</option>
            <option value="all">Semua motor</option>
          </select>
        </div>
        {listStatus !== 'active' && <UpdateStatus query={alternate} resource="Daftar Garasi" online={online} />}
        {!displayed && !alternate.error && online && <PageSkeleton text="Memuat daftar Garasi…" />}
        {listStatus === 'archived' && displayed?.length === 0 && <p>Belum ada motor yang diarsipkan.</p>}
        {displayed && <ul className={styles.rows}>
          {displayed.map(item => <li key={item.id}>
            <span>{vehicleLabel(item)} · {item.currentOdometer === null ? 'Belum diketahui' : km.format(item.currentOdometer) + ' km'}</span>
            {item.archivedAt && <strong>Diarsipkan</strong>}
            {!item.archivedAt && item.currentOdometer === null && <FirstReading vehicle={item} />}
            {item.isPrimary && <strong>Motor utama</strong>}
            {item.lifecycleRevision !== undefined && <GarageLifecycle vehicle={item} returnParams={returnParams} />}
          </li>)}
        </ul>}
      </>}
      {section === 'beranda' && <LinksFromHome />}
    </section>
  );
}

export default function RiderSection({ section }: { section: typeof sections[number]['slug'] }) {
  if (section === 'beranda' || section === 'garasi') return <VehiclePage section={section} />;
  const item = sections.find(entry => entry.slug === section)!;
  return <section className={styles.card}>
    <h1>{item.label}</h1>
    <p>Modul ini belum tersedia di preview rider.</p>
    <a href={'legacy' in item ? item.legacy : '/'}>Buka Motiva lama</a>
  </section>;
}
