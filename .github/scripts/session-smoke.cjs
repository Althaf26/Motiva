const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = new URL(process.env.APP_URL).origin;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const shell = '/rider-preview/sesi';
const refreshPath = '/api/v1/auth/refresh';
const revokePath = '/api/v1/auth/session/revoke';
const status = (page, value) => page.locator('main').getByText(value, { exact: true }).waitFor();

async function signIn(page, path, email) {
  await page.goto(origin + path);
  await page.getByLabel('Alamat email').fill(email);
  await page.getByRole('button', { name: 'Kirim kode OTP' }).click();
  const fixture = await page.locator('.hint b').textContent();
  assert.match(fixture, /^\d{6}$/);
  await page.getByLabel('Kode OTP').fill(fixture);
  await page.getByRole('button', { name: 'Verifikasi dan masuk' }).click();
}

async function main(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const a = await context.newPage();
  const b = await context.newPage();
  const html = await context.request.get(origin + shell);
  assert.equal(html.status(), 200, 'shell sesi tersedia');
  const initial = await html.text();
  assert.match(initial, /Memeriksa sesi/);
  assert.doesNotMatch(initial, /accessToken|raka@example.test/);

  await signIn(a, '/', 'session-rider-a@example.test');
  await a.getByRole('button', { name: 'Perbarui Odometer' }).waitFor();
  await b.goto(origin + shell);
  await status(b, 'Sesi rider aktif.');

  // Hold one actual refresh response while the other tab tries to restore.
  let unlock;
  const release = new Promise(resolve => { unlock = resolve; });
  let reached;
  const received = new Promise(resolve => { reached = resolve; });
  let secondRequests = 0;
  await a.route('**' + refreshPath, async route => {
    const response = await route.fetch();
    reached(response.status());
    await release;
    await route.fulfill({ response });
  });
  await b.route('**' + refreshPath, route => { secondRequests++; return route.continue(); });
  await a.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await received, 200);
  await b.reload({ waitUntil: 'domcontentloaded' });
  await status(b, 'Memeriksa sesi…');
  try {
    await b.waitForFunction(() => navigator.locks.query().then(info =>
      info.held.some(lock => lock.name === 'motiva-refresh') &&
      info.pending.some(lock => lock.name === 'motiva-refresh')));
    assert.equal(secondRequests, 0);
  } finally {
    unlock();
  }
  await status(b, 'Sesi rider aktif.');
  await a.getByRole('button', { name: 'Perbarui Odometer' }).waitFor();
  await a.unroute('**' + refreshPath);
  assert.equal(secondRequests, 1);

  // Start another real refresh, then request logout while that response is held.
  let finishRefresh;
  let refreshArrived;
  const finish = new Promise(resolve => { finishRefresh = resolve; });
  const arrived = new Promise(resolve => { refreshArrived = resolve; });
  await a.route('**' + refreshPath, async route => {
    const response = await route.fetch();
    refreshArrived(response.status());
    await finish;
    await route.fulfill({ response });
  });
  await a.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await arrived, 200);

  // Commit, then discard the response. A manual retry must confirm the same session.
  let revokes = 0;
  let committedStatus;
  await b.route('**' + revokePath, async route => {
    revokes++;
    if (revokes > 1) return route.continue();
    const committed = await route.fetch();
    committedStatus = committed.status();
    await route.abort('failed');
  });
  try {
    await b.getByRole('button', { name: 'Keluar', exact: true }).click();
    await status(b, 'Pencabutan sesi belum terkonfirmasi.');
    await a.getByLabel('Alamat email').waitFor();
    assert.equal(revokes, 0);
  } finally {
    finishRefresh();
  }
  const retry = b.getByRole('button', { name: 'Coba lagi pencabutan' });
  await retry.waitFor();
  await a.unroute('**' + refreshPath);
  assert.equal(committedStatus, 200);
  await a.getByLabel('Alamat email').waitFor();
  await b.evaluate(() => window.dispatchEvent(new Event('online')));
  await status(b, 'Pencabutan sesi belum terkonfirmasi.');
  assert.equal(revokes, 1);
  await retry.click();
  await status(b, 'Sesi telah dicabut.');
  assert.equal(revokes, 2);
  assert.equal(await a.getByRole('button', { name: 'Perbarui Odometer' }).count(), 0);

  // A newer login invalidates the pending UI in the other tab.
  await signIn(a, '/', 'session-rider-b@example.test');
  await status(b, 'Sesi rider aktif.');
  await b.unroute('**' + revokePath);
  await b.route('**' + revokePath, route => route.abort('internetdisconnected'));
  await context.setOffline(true);
  await b.getByRole('button', { name: 'Keluar', exact: true }).click();
  await status(b, 'Pencabutan sesi belum terkonfirmasi.');
  await context.setOffline(false);
  await b.reload();
  await status(b, 'Pencabutan sesi belum terkonfirmasi.');
  assert.equal(await retry.count(), 0);
  await signIn(a, '/workshop', 'session-workshop@example.test');
  await a.getByRole('heading', { name: 'Portal Bengkel' }).waitFor();
  await status(b, 'Sesi bengkel aktif.');
  assert.equal(await b.getByRole('link', { name: 'Buka portal bengkel' }).getAttribute('href'), '/workshop');
  await context.close();
  console.log('PASS: two tabs, legacy lock, lost logout response, manual retry, offline reload and workshop account switch');

  const fallback = await browser.newContext({ serviceWorkers: 'block' });
  await fallback.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  let authCalls = 0;
  await fallback.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/v1/auth/')) authCalls++;
    return route.continue();
  });
  const one = await fallback.newPage();
  const two = await fallback.newPage();
  await Promise.all([one, two].map(async page => {
    await page.goto(origin + shell);
    await status(page, 'Preview anonim.');
    assert.equal(await page.getByRole('link', { name: 'Buka Motiva lama' }).getAttribute('href'), '/');
  }));
  assert.equal(authCalls, 0);
  for (const [width, height] of [[320,568],[390,844],[568,320],[768,1024],[1024,768],[1440,900]]) {
    await one.setViewportSize({ width, height });
    for (const colorScheme of ['light', 'dark']) {
      await one.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      const cta = one.getByRole('link', { name: 'Buka Motiva lama' });
      const box = await cta.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
      assert.ok(await one.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await cta.focus();
      assert.ok(await cta.evaluate(el => el.matches(':focus-visible')));
      if (process.env.SCREENSHOTS && [320, 1440].includes(width)) {
        await one.screenshot({ path: process.env.SCREENSHOTS + '/session-' + width + '-' + colorScheme + '.png' });
      }
    }
  }
  await fallback.close();
  console.log('PASS: two anonymous tabs without Web Locks, zero auth requests, 6 viewports and 2 themes');

  const worker = await browser.newContext();
  const portal = await worker.newPage();
  await portal.goto(origin + '/workshop');
  await portal.waitForFunction(() => !!navigator.serviceWorker.controller);
  await portal.goto(origin + shell);
  await status(portal, 'Belum ada sesi aktif.');
  assert.equal(await portal.evaluate(async () => {
    const wanted = ['/rider-preview/sesi', '/api/v1/auth/refresh'];
    const all = await Promise.all((await caches.keys()).map(async key => (await caches.open(key)).keys()));
    return all.flat().some(req => wanted.includes(new URL(req.url).pathname));
  }), false);
  await portal.goto(origin + '/workshop');
  await portal.getByLabel('Alamat email').waitFor();
  await worker.close();
  console.log('PASS: active legacy worker, shell/auth uncached and workshop entry');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { await main(browser); } finally { await browser.close(); }
})().catch(error => {
  // Browser diagnostics can contain fixture auth bodies. Emit no request data.
  console.error('Session smoke failed:', error.name,
    error.stack?.split('\n').find(line => line.includes(' at ') && line.includes('session-smoke.cjs')));
  process.exitCode = 1;
});
