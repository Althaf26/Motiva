'use client';

import { useEffect, useRef, useState } from 'react';
import { decodeJwt } from 'jose';
import {
  canRestoreSession, logoutView, publishSessionEvent, readSessionEvent,
  sessionEventKey, sessionLock, sessionRequest, type SessionView,
} from '@/rider/session/browser-session';

export type RiderScope = { accountId: string; sessionId: string };

export function useRiderSession() {
  const [view, setView] = useState<SessionView>('checking');
  const [scope, setScope] = useState<RiderScope>();
  const [canRetry, setCanRetry] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const actions = useRef<{
    restore(quiet?: boolean): Promise<boolean>;
    credential(scope: RiderScope): string | undefined;
    invalidate(scope: RiderScope): void;
    logout(): void;
    retry(): void;
  }>({ restore: async () => false, credential: () => undefined, invalidate() {}, logout() {}, retry() {} });

  useEffect(() => {
    let active = true;
    let epoch = 0;
    let access: string | undefined;
    let identity: RiderScope | undefined;
    let restoring: Promise<boolean> | undefined;
    let pending: { id: string; token: string } | undefined;
    let busy = false;
    let observed = readSessionEvent();
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(sessionEventKey) : null;

    function clearAccess() {
      access = undefined;
      identity = undefined;
      setScope(undefined);
    }

    async function restore(quiet = false): Promise<boolean> {
      if (!active) return false;
      const latest = readSessionEvent();
      if (latest !== observed) {
        sync(latest);
        return false;
      }
      const blocked = logoutView(observed);
      if (blocked) { setView(blocked); return false; }
      if (!canRestoreSession()) { clearAccess(); setView('fallback'); return false; }
      if (restoring) return restoring;
      const attempt = ++epoch;
      if (!quiet) setView('checking');
      const request = navigator.locks.request(sessionLock, async () => {
          if (!active || attempt !== epoch || readSessionEvent() !== observed) return false;
          const result = await sessionRequest('refresh');
          if (!active || attempt !== epoch || readSessionEvent() !== observed) return false;
          if (!result) { clearAccess(); setView('signed-out'); return false; }
          if (typeof result.accessToken !== 'string' || typeof result.user?.id !== 'string') {
            throw new Error('Identitas sesi tidak tersedia');
          }
          if (result.user.role === 'rider') {
            // The token came from the same-origin refresh endpoint. The claim
            // partitions local state; the API still authorizes every read.
            const sessionId = decodeJwt(result.accessToken).sid;
            if (typeof sessionId !== 'string') throw new Error('Sesi tidak dikenali');
            if (identity?.accountId !== result.user.id || identity?.sessionId !== sessionId) {
              identity = { accountId: result.user.id, sessionId };
              setScope(identity);
            }
            access = result.accessToken;
            setView('rider');
            return true;
          } else {
            clearAccess();
            setView(result.user.role === 'workshop_admin' ? 'workshop' : 'restricted');
            return false;
          }
      }).then(result => result);
      restoring = request;
      try {
        return await request;
      } catch {
        if (active && attempt === epoch && (!quiet || !identity)) {
          clearAccess();
          setView('unavailable');
        }
        return false;
      } finally {
        if (restoring === request) restoring = undefined;
      }
    }

    function sync(message = readSessionEvent()) {
      if (!active || message === observed) return;
      observed = message;
      epoch++;
      restoring = undefined;
      clearAccess();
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
      restoring = undefined;
      clearAccess();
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

    actions.current = {
      restore, logout, retry,
      credential: expected => active && expected === identity && readSessionEvent() === observed
        ? access : undefined,
      invalidate: expected => {
        if (!active || expected !== identity) return;
        epoch++;
        restoring = undefined;
        clearAccess();
        setView('signed-out');
      },
    };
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

  return { view, scope, canRetry, revoking, actions };
}
