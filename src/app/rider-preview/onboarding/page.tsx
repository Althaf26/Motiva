'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthPageFrame } from '@/rider/auth/EmailForm';
import styles from '@/rider/auth/email-form.module.css';
import { Button } from '@/rider/components/Controls';
import { prefix } from '@/rider/app/routes';
import { useRiderSession } from '@/rider/session/use-rider-session';

export default function OnboardingPage() {
  const { view, scope, actions } = useRiderSession();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (view !== 'rider' || !scope) return;
    const cancel = new AbortController();
    const token = actions.current.credential(scope);
    if (!token) return;
    fetch('/api/v1/me/onboarding', {
      cache: 'no-store', credentials: 'omit', headers: { Authorization: 'Bearer ' + token }, signal: cancel.signal,
    }).then(async response => {
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (cancel.signal.aborted || !actions.current.credential(scope)) return;
      if (data.state !== 'welcome') window.location.replace(prefix + '/beranda');
      else setState('ready');
    }).catch(() => { if (!cancel.signal.aborted) setState('error'); });
    return () => cancel.abort();
  }, [view, scope, actions, reload]);

  async function skip() {
    if (!scope || saving) return;
    const token = actions.current.credential(scope);
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/v1/me/onboarding', {
        method: 'PATCH', cache: 'no-store', credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: '{"action":"skip"}', signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error();
      if (actions.current.credential(scope)) window.location.replace(prefix + '/beranda');
    } catch { setError('Pilihan belum terkonfirmasi. Coba lagi.'); }
    finally { setSaving(false); }
  }

  return <AuthPageFrame title="Motor pertama">
    {view === 'checking' || (view === 'rider' && state === 'loading')
      ? <p role="status">Memeriksa setup akun…</p>
      : view !== 'rider' ? <><p>Sesi pengendara belum tersedia.</p><a href={prefix + '/masuk'}>Masuk</a></>
        : state === 'error' ? <>
          <p role="alert">Setup akun belum dapat dimuat.</p>
          <Button onClick={() => { setState('loading'); setReload(value => value + 1); }}>Coba lagi</Button>
        </> : <>
          <p>Tambahkan motor untuk melihat jadwal perawatan. Kamu juga bisa melakukannya nanti.</p>
          <p>Nomor telepon opsional di Profil.</p>
          <Link href={prefix + '/garasi/tambah?asal=onboarding'} className={styles.primaryLink}>Tambah motor</Link>
          <a href="/#garage">Buka Garasi lama</a>
          {error && <p role="alert">{error}</p>}
          <Button variant="tertiary" loadingLabel={saving ? 'Menyimpan…' : undefined} onClick={() => void skip()}>Nanti saja</Button>
        </>}
  </AuthPageFrame>;
}
