'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button, TextField } from '@/rider/components/Controls';
import { prefix } from '@/rider/app/routes';
import { canRestoreSession, publishSessionEvent, sessionLock } from '@/rider/session/browser-session';
import { AuthPageFrame, AuthPrimaryLink } from './EmailForm';
import { GoogleButton } from './GoogleButton';
import styles from './email-form.module.css';

type Mode = 'email' | 'phone' | 'google' | 'google-password';
type Flow = {
  id: string; mode: Mode; status: string; nonce?: string; clientId?: string;
  owner?: boolean; google?: boolean; googleMailboxVerified?: boolean; emailVerified?: boolean;
  single?: boolean; linkDone?: boolean;
};
type Result = Flow & { accessToken?: string; onboarding?: string; user?: { role: string } };
class ClaimError extends Error {}
async function request(action: string, body: object = {}): Promise<Result> {
  const response = await fetch('/api/v1/auth/claim', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    signal: AbortSignal.timeout(12000), headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...body }),
  });
  const responseBody = await response.json();
  if (response.status >= 500) throw new Error('Permintaan belum terkonfirmasi.');
  if (!response.ok || !responseBody.success) throw new ClaimError(responseBody.error?.message || 'Klaim belum dapat diproses.');
  return responseBody.data;
}
function Fields({ children, label, submit, busy, disabled }: {
  children: ReactNode; label: string; submit: (data: FormData) => void; busy: boolean; disabled?: boolean;
}) {
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && !disabled) submit(new FormData(event.currentTarget));
  }
  return <form className={styles.form} onSubmit={send}>
    {children}<Button disabled={disabled} type="submit" loadingLabel={busy ? 'Memproses…' : undefined}>{label}</Button>
  </form>;
}
const emailField = <TextField label="Email" name="email" type="email" required autoComplete="email" />;
const passwordField = (newPassword = true) => <TextField label={newPassword ? 'Kata sandi baru' : 'Kata sandi'} name="password"
  type="password" minLength={8} maxLength={256} required
  autoComplete={newPassword ? 'new-password' : 'current-password'} hint={newPassword ? 'Minimal 8 karakter.' : undefined} />;

export default function ClaimForm() {
  const [flow, setFlow] = useState<Flow>();
  const [link, setLink] = useState('');
  const [linkView, setLinkView] = useState<Flow>();
  const [loadingLink, setLoadingLink] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [proof, setProof] = useState<'email' | 'phone' | 'password' | 'create'>();
  const [otp, setOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [suggestGoogle, setSuggestGoogle] = useState(false);
  const inFlight = useRef(false);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let active = true;
    setSuggestGoogle(new URLSearchParams(window.location.search).has('google'));
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (!value) { setLoadingLink(false); return; }
    setLink(value);
    request('inspect-link', { token: value })
      .then(result => { if (active) setLinkView(result); })
      .catch(reason => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoadingLink(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(value => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function clearLink() {
    window.history.replaceState(null, '', window.location.pathname);
    setLink('');
    setLinkView(undefined);
  }
  async function run(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try { await work(); }
    catch (reason) {
      setError(reason instanceof ClaimError ? reason.message : 'Hasil belum terkonfirmasi. Periksa status sebelum mencoba lagi.');
    } finally { inFlight.current = false; setBusy(false); }
  }
  function start(mode: Mode) {
    void run(async () => {
      if (mode.startsWith('google') && !canRestoreSession()) {
        throw new ClaimError('Google Sign-In memerlukan koordinasi sesi browser. Gunakan metode masuk legacy.');
      }
      setFlow(await request('start', { mode }));
      setProof(undefined);
      setOtp(false);
      setCooldown(0);
      clearLink();
    });
  }
  function cancel() {
    const canceledGoogle = flow?.mode.startsWith('google');
    clearLink();
    setFlow(undefined);
    setProof(undefined);
    setOtp(false);
    setError('');
    setMessage(canceledGoogle ? 'Proses masuk dengan Google dibatalkan.' : 'Percobaan dibatalkan.');
  }
  function update(action: string, fields: object = {}) {
    if (!flow) return;
    void run(async () => {
      const result = await request(action, { id: flow.id, ...fields });
      if (action === 'mail') {
        setCooldown(60);
        setMessage('Jika tersedia, petunjuk dikirim lewat email. Buka tautan untuk mengonfirmasi.');
      } else if (action === 'phone-request') {
        setOtp(true);
        setCooldown(60);
        setMessage('Jika tersedia, masukkan kode WhatsApp dari Motiva.');
      } else setFlow(result);
    });
  }
  function sessionAction(action: 'google' | 'commit', data: { idToken?: string; intent?: string; password?: FormDataEntryValue | null }) {
    if (!flow) return;
    void run(async () => {
      const operation = async () => {
        const result = await request(action, { id: flow.id, ...data });
        if (result.accessToken) publishSessionEvent('login', crypto.randomUUID());
        return result;
      };
      const coordinated = canRestoreSession();
      if (!coordinated && (action === 'google' || data.intent === 'create')) {
        throw new ClaimError('Sesi browser tidak dapat dikoordinasikan. Coba masuk kembali.');
      }
      let result: Result;
      try {
        result = coordinated ? await navigator.locks.request(sessionLock, operation) : await operation();
      } catch (reason) {
        if (reason instanceof ClaimError) throw reason;
        const previous = await request('status', { id: flow.id });
        if (previous.status !== 'done') throw reason;
        result = previous;
      }
      if (result.accessToken) {
        const destination = result.user?.role === 'workshop_admin' ? '/workshop'
          : prefix + (result.onboarding === 'welcome' ? '/onboarding' : '/beranda');
        window.location.assign(destination);
      } else setFlow(result);
    });
  }
  const startOptions = <>
    {suggestGoogle && <p>Masuk kembali dengan Google untuk melanjutkan pendaftaran atau mengaitkan akun lama.</p>}
    <Button onClick={() => start('google')} disabled={busy}>Lanjutkan dengan Google</Button>
    <Button variant="secondary" onClick={() => start('email')} disabled={busy}>Akun lama OTP email</Button>
    <Button variant="secondary" onClick={() => start('phone')} disabled={busy}>Akun lama WhatsApp</Button>
    <Button variant="tertiary" onClick={() => start('google-password')} disabled={busy}>Tambahkan kata sandi ke akun Google</Button>
  </>;

  function mail(kind: 'owner' | 'email') {
    return <Fields label={cooldown ? 'Kirim tautan (' + cooldown + ' dtk)' : 'Kirim tautan'}
      busy={busy} disabled={cooldown > 0} submit={form => update('mail', { kind, email: form.get('email') })}>
      {emailField}
    </Fields>;
  }
  function phone() {
    return <>
      <Fields label={cooldown ? 'Kirim kode WhatsApp (' + cooldown + ' dtk)' : 'Kirim kode WhatsApp'}
        busy={busy} disabled={cooldown > 0}
        submit={form => update('phone-request', { phone: form.get('phone') })}>
        <TextField label="Nomor WhatsApp lama" name="phone" type="tel" autoComplete="tel" required />
      </Fields>
      {otp && <Fields label="Verifikasi kode" busy={busy} submit={form => update('phone-verify', { code: form.get('code') })}>
        <TextField label="Kode OTP" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required />
      </Fields>}
    </>;
  }
  function claimFlow() {
    if (!flow) return startOptions;
    if (flow.status === 'done') return <>
      <p role="status">Perubahan akun tersimpan.</p>
      <AuthPrimaryLink href={prefix + '/masuk'}>Masuk</AuthPrimaryLink>
    </>;
    if (flow.nonce && flow.clientId && !flow.google) return <>
      <p>Lanjutkan ke Motiva dengan akun pilihanmu.</p>
      <GoogleButton clientId={flow.clientId} nonce={flow.nonce}
        onCredential={idToken => sessionAction('google', { idToken })} onError={setError} />
    </>;
    if (flow.mode === 'email') return <><p>Gunakan email yang dipakai untuk menerima OTP Motiva.</p>{mail('owner')}</>;
    if (flow.mode !== 'google') {
      if (flow.mode === 'phone' && !flow.owner) return phone();
      if (!flow.emailVerified) return <><p>Verifikasi alamat email untuk metode masuk baru.</p>{mail('email')}</>;
      return <Fields label="Simpan kata sandi" busy={busy}
        submit={form => sessionAction('commit', { intent: 'password', password: form.get('password') })}>
        {passwordField()}
      </Fields>;
    }
    if (flow.owner) return <Button disabled={busy} onClick={() => sessionAction('commit', { intent: 'link' })}>
      Konfirmasi pengaitan Google
    </Button>;
    if (proof === 'create') return flow.googleMailboxVerified || flow.emailVerified
      ? <Button disabled={busy} onClick={() => sessionAction('commit', { intent: 'create' })}>Konfirmasi buat akun</Button>
      : <><p>Konfirmasi alamat email Google lewat tautan yang dikirim Motiva.</p>{mail('email')}</>;
    if (proof === 'phone') return phone();
    if (proof === 'email') return mail('owner');
    if (proof === 'password') return <Fields label="Verifikasi akun Motiva" busy={busy}
      submit={form => update('owner-password', { email: form.get('email'), password: form.get('password') })}>
      {emailField}{passwordField(false)}
    </Fields>;
    return <>
      <p>Pilih Buat akun jika baru memakai Motiva. Untuk akun lama, buktikan akses lewat metode yang sudah digunakan.</p>
      <Button onClick={() => setProof('create')}>Buat akun dengan Google</Button>
      <Button variant="secondary" onClick={() => setProof('email')}>Gunakan OTP email lama</Button>
      <Button variant="secondary" onClick={() => setProof('phone')}>Gunakan WhatsApp lama</Button>
      <Button variant="secondary" onClick={() => setProof('password')}>Gunakan kata sandi Motiva</Button>
    </>;
  }
  function finishLink(data: FormData) {
    void run(async () => {
      const password = data.get('password');
      let result: Result;
      try {
        result = await request('verify-link', { token: link, ...(typeof password === 'string' && { password }) });
      } catch (reason) {
        if (reason instanceof ClaimError) throw reason;
        result = await request('inspect-link', { token: link });
        if (!result.linkDone && result.status !== 'done') throw reason;
      }
      clearLink();
      setProof(result.mode === 'google' && result.emailVerified ? 'create' : undefined);
      setFlow(result);
    });
  }
  const title = link ? 'Konfirmasi klaim akun'
    : flow?.nonce ? 'Pilih akun Google'
    : flow?.status === 'done' ? 'Klaim selesai'
    : flow ? 'Verifikasi identitas' : 'Saya sudah punya akun Motiva';
  return <AuthPageFrame title={title} back={prefix + '/masuk'}>
    {error && <p ref={alert} role="alert" tabIndex={-1}>{error}</p>}
    {message && <p role="status">{message}</p>}
    {loadingLink ? <p role="status">Memeriksa tautan…</p>
      : link ? linkView ? linkView.status === 'done'
        ? <AuthPrimaryLink href={prefix + '/masuk'}>Masuk</AuthPrimaryLink>
        : <Fields label={linkView.linkDone ? 'Lanjutkan' : 'Konfirmasi email'} busy={busy} submit={finishLink}>
          {linkView.single && !linkView.linkDone && passwordField()}
        </Fields>
        : <Button variant="secondary" onClick={cancel}>Mulai ulang</Button>
      : claimFlow()}
    {!link && flow && flow.status !== 'done' && <>
      {!flow.nonce && <Button variant="tertiary" disabled={busy} onClick={() => update('status')}>Periksa status</Button>}
      <Button variant="tertiary" disabled={busy} onClick={cancel}>Batal</Button>
    </>}
    <a href="/">Bantuan masuk di Motiva lama</a>
  </AuthPageFrame>;
}
