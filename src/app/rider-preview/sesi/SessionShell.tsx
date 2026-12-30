'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/rider/components/Controls';
import {
  canRestoreSession, logoutView, publishSessionEvent, readSessionEvent,
  sessionEventKey, sessionLock, sessionRequest, type SessionView,
} from '@/rider/session/browser-session';
import styles from './session.module.css';

const messages: Record<SessionView, string> = {
  checking: 'Memeriksa sesi…',
  'signed-out': 'Belum ada sesi aktif.',
  rider: 'Sesi rider aktif.',
  workshop: 'Sesi bengkel aktif.',
  restricted: 'Sesi ini tidak memiliki akses rider.',
  unavailable: 'Sesi belum dapat diperiksa. Periksa koneksi dan coba lagi.',
  fallback: 'Preview anonim.',
  pending: 'Pencabutan sesi belum terkonfirmasi.',
  revoked: 'Sesi telah dicabut.',
};

export default function SessionShell() {
  const [view, setView] = useState<SessionView>('checking');
  const [canRetry, setCanRetry] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const actions = useRef({ restore() {}, logout() {}, retry() {} });

  useEffect(() => {
    let active = true;
    let epoch = 0;
    let access: string | undefined;
    let pending: { id: string; token: string } | undefined;
    let busy = false;
    let observed = readSessionEvent();
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(sessionEventKey) : null;

    async function restore() {
      if (!active) return;
      const blocked = logoutView(observed);
      if (blocked) { setView(blocked); return; }
      if (!canRestoreSession()) { setView('fallback'); return; }
      const attempt = ++epoch;
      access = undefined;
      setView('checking');
      try {
        await navigator.locks.request(sessionLock, async () => {
          if (!active || attempt !== epoch || readSessionEvent() !== observed) return;
          const result = await sessionRequest('refresh');
          if (!active || attempt !== epoch || readSessionEvent() !== observed) return;
          if (!result) { setView('signed-out'); return; }
          if (typeof result.accessToken !== 'string' || typeof result.user?.id !== 'string') {
            throw new Error('Identitas sesi tidak tersedia');
          }
          if (result.user.role === 'rider') {
            access = result.accessToken;
            setView('rider');
          } else {
            setView(result.user.role === 'workshop_admin' ? 'workshop' : 'restricted');
          }
        });
      } catch {
        if (active && attempt === epoch) setView('unavailable');
      }
    }

    function sync(message = readSessionEvent()) {
      if (!active || message === observed) return;
      observed = message;
      epoch++;
      access = undefined;
      pending = undefined;
      busy = false;
      setRevoking(false);
      setCanRetry(false);
      void restore();
    }

    async function retry() {
      if (!pending || busy) return;
      const operation = pending;
      busy = true;
      setRevoking(true);
      setCanRetry(false);
      const revoke = async () => {
        if (!active || operation !== pending) return null;
        return sessionRequest('session/revoke', operation.token);
      };
      try {
        const result = typeof navigator.locks?.request === 'function'
          ? await navigator.locks.request(sessionLock, revoke)
          : await revoke();
        if (!active || operation !== pending || readSessionEvent() !== observed) return;
        pending = undefined;
        if (result?.loggedOut === true) {
          observed = publishSessionEvent('confirmed', operation.id);
          setView('revoked');
        }
      } catch {
        if (active && operation === pending) setCanRetry(true);
      } finally {
        if (active && observed?.endsWith(':' + operation.id)) {
          busy = false;
          setRevoking(false);
        }
      }
    }

    function logout() {
      if (!access) return;
      const id = crypto.randomUUID();
      pending = { id, token: access };
      access = undefined;
      epoch++;
      observed = publishSessionEvent('logout', id);
      setView('pending');
      void retry();
    }

    function onStorage(event: StorageEvent) {
      if (event.key === sessionEventKey || event.key === null) sync();
    }
    function onMessage(event: MessageEvent) {
      if (typeof event.data === 'string') sync(readSessionEvent() ?? event.data);
    }
    function resume() {
      if (document.visibilityState === 'visible') sync();
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        const latest = readSessionEvent();
        if (latest !== observed) sync(latest);
        else if (!pending && !logoutView(latest)) void restore();
      }
    }

    actions.current = { restore, logout, retry };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', resume);
    channel?.addEventListener('message', onMessage);
    void restore();
    return () => {
      active = false;
      access = undefined;
      pending = undefined;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', resume);
      channel?.close();
    };
  }, []);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <span className={styles.wordmark} role="img" aria-label="Motiva" />
        <a href="/rider-preview">Design System</a>
      </header>
      <main>
        <h1>Sesi rider</h1>
        <p className={styles.context}>Pratinjau App Shell Motiva</p>
        <section className={styles.panel} aria-label="Status sesi">
          <p role="status" aria-live="polite">{messages[view]}</p>
          {view === 'checking' && <div aria-hidden="true" className={styles.skeleton}><span /><span /></div>}
          {view === 'fallback' && <p>Penyimpanan browser dan Web Locks diperlukan untuk memulihkan sesi di preview ini.</p>}
          {view === 'workshop' && <a href="/workshop">Buka portal bengkel</a>}
          {view === 'rider' && <Button variant="secondary" onClick={() => actions.current.logout()}>Keluar</Button>}
          {view === 'unavailable' && <Button variant="secondary" onClick={() => actions.current.restore()}>Coba lagi</Button>}
          {view === 'pending' && revoking && <p role="status">Meminta pencabutan sesi…</p>}
          {view === 'pending' && canRetry && <Button variant="secondary" onClick={() => actions.current.retry()}>Coba lagi pencabutan</Button>}
          {!['checking', 'rider', 'workshop'].includes(view) && <a href="/">Buka Motiva lama</a>}
        </section>
      </main>
    </div>
  );
}
