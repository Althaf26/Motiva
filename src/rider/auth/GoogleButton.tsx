'use client';

import { useEffect, useRef, useState } from 'react';

type GoogleIdentity = {
  initialize(options: { client_id: string; nonce: string; callback: (result: { credential?: string }) => void }): void;
  renderButton(node: HTMLElement, options: { size: string; locale: string; text: string }): void;
};
function identity() {
  return (window as Window & { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id;
}
let loading: Promise<GoogleIdentity> | undefined;
function load() {
  const available = identity();
  if (available) return Promise.resolve(available);
  if (!loading) loading = new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      const api = identity();
      if (api) resolve(api);
      else reject(new Error('Google Sign-In belum tersedia.'));
    };
    script.onerror = () => { script.remove(); reject(new Error('Google Sign-In belum tersedia.')); };
    document.head.append(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}
export function GoogleButton({ clientId, nonce, onCredential, onError }: {
  clientId: string; nonce: string; onCredential: (value: string) => void; onError: (message: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onCredential, onError });
  const [sdkPending, setSdkPending] = useState(true);
  useEffect(() => { callbacks.current = { onCredential, onError }; }, [onCredential, onError]);
  useEffect(() => {
    let enabled = true;
    const slot = element.current;
    if (!slot) return;
    setSdkPending(true);
    load().then(api => {
      if (!enabled) return;
      api.initialize({ client_id: clientId, nonce, callback: ({ credential }) => {
        if (!enabled) return;
        if (credential) callbacks.current.onCredential(credential);
        else callbacks.current.onError('Google Sign-In dibatalkan.');
      } });
      api.renderButton(slot, { size: 'large', locale: 'id', text: 'continue_with' });
      setSdkPending(false);
    }).catch(error => {
      if (!enabled) return;
      setSdkPending(false);
      callbacks.current.onError(error.message);
    });
    return () => { enabled = false; slot.replaceChildren(); };
  }, [clientId, nonce]);
  return <div>{sdkPending && <p role="status">Memuat pilihan masuk Google…</p>}<div ref={element} /></div>;
}
