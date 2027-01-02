'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/rider/components/Controls';
import { useRiderSession, type RiderScope } from '@/rider/session/use-rider-session';
import { createReadClient, ReadError, type Read } from './queries';
import { privateRead } from './private-read';
import { prefix, sections } from './routes';
import styles from './app-shell.module.css';

type ReadContext = {
  accountId: string;
  read: Read;
  selected: string | null;
  select: (id: string | null) => void;
  notifyVehicleChange: (id: string, replacement?: string) => void;
  online: boolean;
  send: (path: string, body: unknown, method?: string, idempotencyKey?: string) => Promise<unknown>;
};

const VehicleContext = createContext<ReadContext | null>(null);

export function useVehicleContext() {
  const state = useContext(VehicleContext);
  if (!state) throw new Error('Konteks rider belum tersedia');
  return state;
}

function RiderData({ scope, actions, children }: {
  scope: RiderScope;
  actions: ReturnType<typeof useRiderSession>['actions'];
  children: ReactNode;
}) {
  const [client] = useState(createReadClient);
  const [lifetime] = useState(() => new AbortController());
  const mounts = useRef(0);
  const [selected, select] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const verification = useRef<Promise<boolean> | null>(null);
  const lifecycleChannel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel !== 'function') return;
    const channel = new BroadcastChannel('motiva.vehicles.' + scope.accountId);
    lifecycleChannel.current = channel;
    channel.onmessage = ({ data }) => {
      if (!actions.current.credential(scope) || typeof data?.id !== 'string') return;
      select(previous => previous === data.id ? (typeof data.replacement === 'string' ? data.replacement : null) : previous);
      void client.invalidateQueries({ queryKey: [scope.accountId, 'account', 'vehicles'] });
      void client.invalidateQueries({ queryKey: [scope.accountId, 'vehicle', data.id] });
    };
    return () => { lifecycleChannel.current = null; channel.close(); };
  }, [actions, client, scope]);

  const read = useMemo<Read>(() => {
    const request = privateRead(
      () => actions.current.credential(scope),
      () => actions.current.restore(true),
      () => actions.current.invalidate(scope),
      lifetime.signal,
    );
    return async (path, schema) => {
      if (verification.current && !(await verification.current)) {
        throw new ReadError(0, 0, 'Sesi belum dapat diperiksa.');
      }
      return request(path, schema);
    };
  }, [scope, actions, lifetime]);

  const send = useMemo<ReadContext['send']>(() => async (path, body, method = 'POST', idempotencyKey) => {
    if (verification.current && !(await verification.current)) throw new ReadError(0);
    const token = actions.current.credential(scope);
    if (!token || !navigator.onLine) throw new ReadError(0, 0, 'Sesi atau koneksi belum tersedia.');
    const response = await fetch('/api/v1' + path, {
      method, credentials: 'omit', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
        ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }) },
      body: JSON.stringify(body), signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(12000)]),
    });
    const result = await response.json();
    if (response.status === 401) {
      const restored = await actions.current.restore(true);
      if (restored) throw new ReadError(401, 0, 'Sesi diperbarui. Periksa hasil sebelum mengulangi konfirmasi.');
    }
    if (!actions.current.credential(scope) || lifetime.signal.aborted) throw new ReadError(401);
    if (!response.ok || result.success !== true) throw new ReadError(response.status, 0, result.error?.message, result.error?.code);
    return result.data;
  }, [actions, scope, lifetime]);

  useEffect(() => {
    let active = true;
    const mount = ++mounts.current;
    setOnline(navigator.onLine);
    function offline() { setOnline(false); }
    async function resume() {
      if (!navigator.onLine || verification.current) return;
      const pending = actions.current.restore(true);
      verification.current = pending;
      setOnline(true);
      const valid = await pending;
      if (verification.current === pending) verification.current = null;
      if (active && valid && actions.current.credential(scope)) {
        void client.refetchQueries({ type: 'active', stale: true, predicate: query =>
          !query.state.error || !(query.state.error instanceof ReadError) ||
          query.state.error.retryAt <= Date.now()
        }, { cancelRefetch: false });
      }
    }
    function visible() { if (document.visibilityState === 'visible') void resume(); }
    window.addEventListener('offline', offline);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', visible);
    return () => {
      active = false;
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', visible);
      // Strict Mode can repeat the effect within the same session. Share the
      // pending reads on that replay, and dispose when this provider leaves.
      queueMicrotask(() => {
        if (mounts.current === mount) {
          lifetime.abort();
          void client.cancelQueries();
          client.clear();
        }
      });
    };
  }, [actions, client, scope, lifetime]);

  return (
    <QueryClientProvider client={client}>
      <VehicleContext.Provider value={{ accountId: scope.accountId, read, send, selected, select, online,
        notifyVehicleChange: (id, replacement) => lifecycleChannel.current?.postMessage({ id, replacement }),
      }}>
        {children}
      </VehicleContext.Provider>
    </QueryClientProvider>
  );
}

function Navigation() {
  const path = usePathname();
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navigation.current;
    if (!nav) return;
    const root = document.documentElement;
    const measure = () => {
      const height = getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().height : 0;
      root.style.setProperty('--rider-bottom-nav-height', Math.ceil(height) + 'px');
    };
    const observer = new ResizeObserver(measure);
    observer.observe(nav, { box: 'border-box' });
    measure();
    return () => {
      observer.disconnect();
      root.style.removeProperty('--rider-bottom-nav-height');
    };
  }, []);
  return (
    <nav ref={navigation} aria-label="Navigasi utama" className={styles.navigation}>
      {sections.map(section => {
        const href = prefix + '/' + section.slug;
        return (
          <Link href={href} key={section.slug} aria-current={path === href ? 'page' : undefined}
            className={'glyph' in section ? undefined : styles.desktopOnly}>
            {'glyph' in section && <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"
              stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
              <path d={section.glyph} />
            </svg>}
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageSkeleton({ text = 'Memuat data…' }: { text?: string }) {
  return <div className={styles.wait}>
    <p role="status">{text}</p>
    <div className={styles.skeleton} aria-hidden="true"><span /><span /><span /></div>
  </div>;
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { view, scope, actions, canRetry, revoking } = useRiderSession();
  return (
    <div className={styles.shell}>
      <a href="#konten" className={styles.skip}>Ke konten utama</a>
      <aside className={styles.rail}>
        <Link href={prefix + '/beranda'} className={styles.brand} aria-label="Motiva, Beranda" />
        <Navigation />
      </aside>
      <main id="konten" className={styles.main} tabIndex={-1}>
        {view === 'rider' && scope ? (
          <RiderData key={scope.sessionId} scope={scope} actions={actions}>
            {children}
            <div className={styles.accountActions}>
              <Link href={prefix + '/sesi'}>Status sesi</Link>
              <Button variant="secondary" onClick={() => actions.current.logout()}>Keluar</Button>
            </div>
          </RiderData>
        ) : (
          <section className={styles.card}>
            <h1>Pratinjau rider</h1>
            {view === 'checking' ? <PageSkeleton text="Memeriksa sesi…" /> : (
              <>
                <p role="status">{{
                  'signed-out': 'Belum ada sesi aktif.', workshop: 'Sesi bengkel aktif.',
                  restricted: 'Sesi ini tidak memiliki akses rider.',
                  unavailable: 'Sesi belum dapat diperiksa. Periksa koneksi dan coba lagi.',
                  fallback: 'Preview anonim. Pemulihan sesi memerlukan Web Locks dan penyimpanan browser.',
                  pending: 'Pencabutan sesi belum terkonfirmasi.', revoked: 'Sesi telah dicabut.',
                  rider: 'Sesi belum dapat diperiksa.',
                }[view]}</p>
                {(view === 'signed-out' || view === 'revoked') && <Link href={prefix + '/masuk'}>Masuk</Link>}
                {view === 'workshop' ? <a href="/workshop">Buka portal bengkel</a> : <a href="/">Buka Motiva lama</a>}
                {view === 'unavailable' && <Button variant="secondary" onClick={() => void actions.current.restore()}>Coba lagi</Button>}
                {view === 'pending' && revoking && <p role="status">Meminta pencabutan sesi…</p>}
                {view === 'pending' && canRetry && <Button variant="secondary" onClick={() => actions.current.retry()}>Coba lagi pencabutan</Button>}
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
