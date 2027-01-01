'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/rider/components/Controls';
import { PageSkeleton, useVehicleContext } from '@/rider/app/AppShell';
import { prefix } from '@/rider/app/routes';
import shell from '@/rider/app/app-shell.module.css';
import styles from '@/rider/auth/email-form.module.css';

const onboarding = z.object({ state: z.enum(['welcome', 'existing', 'completed', 'skipped']) });

export default function OnboardingPage() {
  const { read, send, online } = useVehicleContext();
  const router = useRouter();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    read('/me/onboarding', onboarding).then(result => {
      if (!active) return;
      if (result.state !== 'welcome') router.replace(prefix + '/beranda');
      else setState('ready');
    }).catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [read, router, reload]);

  async function skip() {
    if (saving || !online) return;
    setSaving(true);
    setError('');
    try {
      await send('/me/onboarding', { action: 'skip' }, 'PATCH');
      router.replace(prefix + '/beranda');
    } catch { setError('Pilihan belum terkonfirmasi. Coba lagi.'); }
    finally { setSaving(false); }
  }

  return <section className={shell.card}>
    <h1>Motor pertama</h1>
    {state === 'loading' ? <PageSkeleton text="Memeriksa setup akun…" /> :
      state === 'error' ? <>
        <p role="alert">Setup akun belum dapat dimuat.</p>
        <Button disabled={!online} onClick={() => { setState('loading'); setReload(value => value + 1); }}>Coba lagi</Button>
      </> : <>
        <p>Tambahkan motor untuk melihat jadwal perawatan. Kamu juga bisa melakukannya nanti.</p>
        <p>Nomor telepon opsional di Profil.</p>
        <Link href={prefix + '/garasi/tambah?asal=onboarding'} className={styles.primaryLink}>Tambah motor</Link>
        <a href="/#garage">Buka Garasi lama</a>
        {error && <p role="alert">{error}</p>}
        <Button variant="tertiary" disabled={!online} loadingLabel={saving ? 'Menyimpan…' : undefined}
          onClick={() => void skip()}>Nanti saja</Button>
      </>}
  </section>;
}
