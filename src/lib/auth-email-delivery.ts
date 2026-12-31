export const deliveryWindow = 300_000;
const retryDelay = [5000, 30000];

type Message = { id: string; body: string; url: string; key: string };

export async function sendAuthEmail(message: Message, attempt: number, request = fetch, now = Date.now) {
  let retryAfter = 0;
  try {
    const response = await request(message.url, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + message.key, 'Idempotency-Key': message.id },
      body: message.body,
    });
    const header = response.headers.get('Retry-After');
    if (header) retryAfter = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now();
    await response.body?.cancel();
    if (response.ok) return { sent: true };
    if (![408, 429].includes(response.status) && response.status < 500) return { sent: false };
  } catch { /* A timeout can follow acceptance by the provider. Keep the same key. */ }
  const delay = retryDelay[attempt - 1];
  return { sent: false, delay: delay === undefined ? undefined : Math.max(delay, retryAfter || 0) };
}
