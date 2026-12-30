'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, ConfirmDialog, ContentState, TextField } from '@/rider/components/Controls';
import styles from './page.module.css';

function HistoryExample() {
  const [state, setState] = useState<'error' | 'loading' | 'empty'>('error');
  const retry = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state !== 'loading') return;
    const timer = window.setTimeout(() => setState('empty'), 1500);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <div ref={retry} tabIndex={-1}>
      {state === 'loading'
        ? <ContentState state="loading" message="Memuat riwayat…" />
        : <ContentState state={state}
            message={state === 'error' ? 'Riwayat servis gagal dimuat' : 'Belum ada riwayat servis'}
            actionLabel={state === 'error' ? 'Coba lagi' : 'Ulangi simulasi'}
            onAction={() => {
              retry.current?.focus();
              setState(state === 'error' ? 'loading' : 'error');
            }} />}
    </div>
  );
}

export default function ComponentPreview() {
  const [removed, setRemoved] = useState(false);
  const [checked, setChecked] = useState<'valid' | 'invalid'>();
  const email = useRef<HTMLInputElement>(null);
  const restore = useRef<HTMLButtonElement>(null);
  const restoring = useRef(false);

  useEffect(() => {
    if (removed) restore.current?.focus();
    else if (restoring.current) email.current?.focus();
    restoring.current = removed;
  }, [removed]);

  return (
    <section id="komponen" aria-labelledby="components-heading" className={styles.examples}>
      <header>
        <h2 id="components-heading">Komponen dasar</h2>
        <p>Simulasi lokal. Gunakan data contoh saja.</p>
      </header>
      <h3>Kolom isian dan tombol</h3>
      {removed ? (
        <Button ref={restore} onClick={() => setRemoved(false)}>Pulihkan contoh</Button>
      ) : (
        <form noValidate autoComplete="off" onSubmit={event => {
          event.preventDefault();
          const valid = email.current?.validity.valid;
          setChecked(valid ? 'valid' : 'invalid');
          if (!valid) email.current?.focus();
        }} onReset={() => setChecked(undefined)}>
          <div className={styles.fields}>
            <TextField ref={email} type="email" label="Email" placeholder="nama@email.com" required
              onChange={() => setChecked(undefined)} hint="Gunakan alamat email contoh."
              error={checked === 'invalid' ? 'Masukkan alamat email yang valid.' : undefined} />
            <TextField label="Kata sandi" type="password" autoComplete="new-password"
              hint="Jangan gunakan kata sandi asli." />
            <TextField label="Odometer saat ini (km)" inputMode="numeric" placeholder="12.450"
              unit="km" hint="Ikuti angka pada panel motor." />
          </div>
          <div className={styles.buttons}>
            <Button type="submit">Periksa isian</Button>
            <Button type="reset" variant="secondary">Atur ulang</Button>
            <Button loadingLabel="Menyimpan…" />
            <Button variant="secondary" disabled>Ubah</Button>
            <ConfirmDialog trigger="Hapus contoh" title="Hapus contoh?" confirmLabel="Hapus" destructive
              onConfirm={() => { setChecked(undefined); setRemoved(true); }}>
              Semua isian contoh akan dihapus dari pratinjau ini. Data kendaraan tidak berubah.
            </ConfirmDialog>
          </div>
          <div role="status">{checked === 'valid' && 'Format email sesuai.'}</div>
        </form>
      )}
      <h3>Status riwayat servis</h3>
      <HistoryExample />
    </section>
  );
}
