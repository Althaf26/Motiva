import { ReadError, deadline, type Read } from './queries';

export function privateRead(
  credential: () => string | undefined,
  restore: () => Promise<boolean>,
  invalidate: () => void,
  signal: AbortSignal,
): Read {
  return async (path, schema) => {
    const expectCredential = () => {
      signal.throwIfAborted();
      const current = credential();
      if (!current) throw new ReadError(401);
      return current;
    };

    const send = async (token: string) => {
      if (!navigator.onLine) throw new ReadError(0, 0, 'Perangkat sedang offline.');
      let response: Response;
      try {
        response = await fetch('/api/v1' + path, {
          cache: 'no-store',
          redirect: 'error',
          credentials: 'omit',
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        });
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof DOMException && error.name === 'TimeoutError') throw new ReadError(408);
        throw new ReadError(0, 0, 'Koneksi ke Motiva terputus.');
      }
      expectCredential();
      return response;
    };

    const previous = expectCredential();
    let response = await send(previous);
    if (response.status === 401) {
      if (expectCredential() === previous && !(await restore())) {
        // A transient recovery failure may leave the known snapshot valid.
        expectCredential();
        throw new ReadError(0, 0, 'Sesi belum dapat diperiksa.');
      }
      response = await send(expectCredential());
      if (response.status === 401) invalidate();
    }
    if (!response.ok) throw new ReadError(response.status, deadline(response.headers.get('Retry-After')));
    const payload = await response.json();
    expectCredential();
    if (payload.success !== true) throw new ReadError(response.status);
    return schema.parse(payload.data);
  };
}
