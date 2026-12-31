'use client';

import { Button } from '@/rider/components/Controls';
import { useRiderSession } from '@/rider/session/use-rider-session';
import type { SessionView } from '@/rider/session/browser-session';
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
  const { view, canRetry, revoking, actions } = useRiderSession();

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
