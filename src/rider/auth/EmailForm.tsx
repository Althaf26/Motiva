'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button, TextField } from '@/rider/components/Controls';
import { prefix } from '@/rider/app/routes';
import { canRestoreSession, publishSessionEvent, sessionLock } from '@/rider/session/browser-session';
import styles from './email-form.module.css';

export type EmailPage = 'masuk' | 'daftar' | 'verifikasi' | 'lupa-password' | 'reset-password';
const titles: Record<EmailPage, string> = {
  masuk: 'Masuk', daftar: 'Buat akun', verifikasi: 'Verifikasi email',
  'lupa-password': 'Pulihkan akun', 'reset-password': 'Kata sandi baru',
};
const submitLabels: Record<EmailPage, string> = {
  masuk: 'Masuk', daftar: 'Daftar', verifikasi: 'Konfirmasi email',
  'lupa-password': 'Kirim tautan', 'reset-password': 'Simpan kata sandi',
};
type Result = { status?: string; needsPassword?: boolean; accessToken?: string; onboarding?: string; sessionRevoked?: boolean };
class FormError extends Error {
  constructor(message: string, readonly fields: Record<string, string> = {}) { super(message); }
}

async function request(body: Record<string, unknown>): Promise<Result> {
  const response = await fetch('/api/v1/auth/email', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
    cache: 'no-store', redirect: 'error', body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
  });
  const payload = await response.json();
  if (!response.ok || payload.success !== true) {
    const fields: Record<string, string> = {};
    for (const item of payload.error?.details?.fields ?? []) fields[item.path] ??= item.message;
    throw new FormError(payload.error?.message ?? 'Permintaan belum bisa dilanjutkan.', fields);
  }
  return payload.data;
}

export function AuthPageFrame({ title, back, children }: { title: string; back?: string; children: ReactNode }) {
  return <div className={styles.page}>
    <header className={styles.header}>
      <a href={prefix + '/beranda'} className={styles.brand} aria-label="Motiva, Beranda" />
      {back && <a href={back}>Kembali</a>}
    </header>
    <main className={styles.content}>
      <h1>{title}</h1>
      {children}
    </main>
  </div>;
}

export function AuthPrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className={styles.primaryLink}>{children}</a>;
}

export default function EmailForm({ page }: { page: EmailPage }) {
  const linkPage = page === 'verifikasi' || page === 'reset-password';
  const purpose = page === 'verifikasi' ? 'verify' : 'reset';
  const [link, setLink] = useState('');
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [mode, setMode] = useState<'form' | 'checking' | 'sent' | 'invalid' | 'done'>(linkPage ? 'checking' : 'form');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [destination, setDestination] = useState(prefix + '/masuk');
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [until, setUntil] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!linkPage) return;
    let active = true;
    const raw = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    if (!/^[A-Za-z0-9_-]{43}$/.test(raw)) { setMode('invalid'); return; }
    setLink(raw);
    request({ action: 'inspect', purpose, token: raw }).then(result => {
      if (!active) return;
      setNeedsPassword(!!result.needsPassword);
      setMode(result.status === 'done' ? 'done' : 'form');
    }).catch(reason => {
      if (!active) return;
      setError(reason instanceof FormError ? reason.message : 'Layanan belum dapat memeriksa tautan.');
      setMode('invalid');
    });
    return () => { active = false; };
  }, [linkPage, purpose]);

  useEffect(() => {
    if (!until) return;
    const update = () => setRemaining(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  useEffect(() => {
    if (error) alert.current?.focus();
    else if (mode === 'sent' || mode === 'done') status.current?.focus();
  }, [error, mode]);

  function sent() {
    setMode('sent');
    setUntil(Date.now() + 60_000);
    setRemaining(60);
  }

  async function send(action: string, password?: string) {
    return request({ action, email, ...(password !== undefined && { password }) });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError('');
    setFields({});
    const password = new FormData(event.currentTarget).get('password');
    if (typeof password === 'string' && [...password].length < 8) {
      setFields({ password: 'Gunakan minimal 8 karakter.' });
      setError('Periksa kembali isian Anda.');
      return;
    }
    if (page === 'reset-password' && password !== new FormData(event.currentTarget).get('confirmation')) {
      setFields({ confirmation: 'Kata sandi belum sama.' });
      setError('Periksa kembali isian Anda.');
      return;
    }
    setPending(true);
    try {
      if (page === 'daftar' || page === 'lupa-password') {
        await send(page === 'daftar' ? 'register' : 'forgot', page === 'daftar' ? String(password) : undefined);
        form.current?.reset();
        sent();
        return;
      }
      const supportsSession = canRestoreSession();
      if (page === 'masuk' && !supportsSession) {
        throw new FormError('Preview ini memerlukan Web Locks. Gunakan Motiva lama untuk melanjutkan.');
      }
      const operation = async () => {
        const result = page === 'masuk'
          ? await send('login', String(password))
          : await request({ action: purpose, token: link,
            ...(purpose === 'verify' && { startSession: supportsSession }),
            ...(typeof password === 'string' && { password }),
          });
        if (result.accessToken) publishSessionEvent('login', crypto.randomUUID());
        if (result.sessionRevoked) publishSessionEvent('confirmed', crypto.randomUUID());
        return result;
      };
      const result = supportsSession ? await navigator.locks.request(sessionLock, operation) : await operation();
      const next = prefix + (result.onboarding === 'welcome' ? '/onboarding' : '/beranda');
      if (page === 'masuk') { window.location.assign(next); return; }
      if (result.accessToken) setDestination(next);
      window.history.replaceState(null, '', window.location.pathname);
      form.current?.reset();
      setMode('done');
    } catch (reason) {
      if (reason instanceof FormError) {
        setFields(reason.fields);
        setError(reason.message);
      } else if (linkPage) {
        try {
          const result = await request({ action: 'inspect', purpose, token: link });
          if (result.status === 'done') {
            window.history.replaceState(null, '', window.location.pathname);
            setMode('done');
            return;
          }
        } catch { /* The user can revisit the link to recheck its state. */ }
        setError('Hasil belum terkonfirmasi. Buka kembali tautan untuk memeriksa status.');
      } else {
        setError('Layanan belum dapat dihubungi. Periksa koneksi dan coba lagi.');
      }
    } finally { setPending(false); }
  }

  async function resend() {
    setError('');
    setPending(true);
    try { await send(page === 'daftar' ? 'resend' : 'forgot'); sent(); }
    catch (reason) { setError(reason instanceof FormError ? reason.message : 'Permintaan kirim ulang belum terkonfirmasi.'); }
    finally { setPending(false); }
  }

  const requireEmail = page === 'masuk' || page === 'daftar' || page === 'lupa-password';
  const requirePassword = page === 'masuk' || page === 'daftar' || (linkPage && needsPassword);
  const title = mode === 'sent' ? 'Periksa email' : mode === 'done'
    ? page === 'verifikasi' ? 'Email terverifikasi' : 'Kata sandi diubah' : titles[page];
  return <AuthPageFrame title={title} back={page === 'masuk' ? prefix + '/beranda' : prefix + '/masuk'}>
    {error && <p className={styles.notice} role="alert" tabIndex={-1} ref={alert}>{error}</p>}
    {mode === 'checking' && <p role="status">Memeriksa tautan…</p>}
    {mode === 'invalid' && <>
      {!error && <p>Tautan kedaluwarsa atau tidak berlaku.</p>}
      <a href={prefix + (purpose === 'verify' ? '/daftar' : '/lupa-password')}>Minta tautan baru</a>
    </>}
    {mode === 'sent' && <>
      <p role="status" tabIndex={-1} ref={status}>Jika tersedia, petunjuk akan dikirim lewat email. Periksa juga folder spam.</p>
      <div className={styles.links}>
        <Button variant="secondary" disabled={pending || remaining > 0} onClick={() => void resend()}>
          {remaining ? 'Kirim ulang (' + remaining + ' dtk)' : 'Kirim ulang'}
        </Button>
        <Button variant="tertiary" disabled={pending} onClick={() => { setError(''); setMode('form'); }}>Ubah email</Button>
      </div>
    </>}
    {mode === 'form' && <form ref={form} className={styles.form} onSubmit={submit}>
      {page === 'daftar' && <p>Email ini akan digunakan untuk memverifikasi akunmu.</p>}
      {page === 'masuk' && <p>Gunakan akun Motiva untuk melanjutkan.</p>}
      {page === 'verifikasi' && !needsPassword && <p>Konfirmasi alamat email untuk mengaktifkan akun.</p>}
      {page === 'lupa-password' && <p>Gunakan email akun Motiva untuk meminta tautan pemulihan.</p>}
      {requireEmail && <TextField label="Email" name="email" type="email" autoComplete="email"
        value={email} onChange={event => setEmail(event.target.value)} error={fields.email} required />}
      {requirePassword && <TextField label={linkPage ? 'Kata sandi baru' : 'Kata sandi'} name="password"
        type="password" autoComplete={page === 'masuk' ? 'current-password' : 'new-password'}
        hint={page !== 'masuk' ? 'Minimal 8 karakter.' : undefined} error={fields.password} required maxLength={256} />}
      {page === 'reset-password' && needsPassword && <TextField label="Ulangi kata sandi baru"
        name="confirmation" type="password" autoComplete="new-password" error={fields.confirmation} required maxLength={256} />}
      <Button type="submit" loadingLabel={pending ? 'Memproses…' : undefined}>{submitLabels[page]}</Button>
    </form>}
    {mode === 'done' && <>
      <p role="status" tabIndex={-1} ref={status}>{page === 'verifikasi'
        ? 'Akun siap dipakai.' : 'Gunakan kata sandi baru saat masuk.'}</p>
      <AuthPrimaryLink href={destination}>{destination.endsWith('/masuk') ? 'Masuk' : 'Lanjutkan'}</AuthPrimaryLink>
    </>}
    {mode !== 'done' && <div className={styles.links}>
      {page === 'masuk'
        ? <><a href={prefix + '/daftar'}>Daftar dengan email</a><a href={prefix + '/lupa-password'}>Lupa kata sandi?</a></>
        : <a href={prefix + '/masuk'}>{page === 'daftar' ? 'Sudah punya akun' : 'Masuk'}</a>}
      {(page === 'masuk' || page === 'lupa-password') && <a href={prefix + '/klaim?google=1'}>Lanjutkan dengan Google</a>}
      {(page === 'masuk' || page === 'daftar') && <a href={prefix + '/klaim'}>Saya sudah punya akun Motiva</a>}
      <a href="/">Bantuan masuk di Motiva lama</a>
    </div>}
  </AuthPageFrame>;
}
