const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = new URL(process.env.APP_URL).origin;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const home = '/rider-preview/beranda';
const garage = '/rider-preview/garasi';
const listPath = '/api/v1/vehicles';
const dashboardPath = /\/api\/v1\/vehicles\/([^/]+)\/dashboard$/;

async function signIn(page, address) {
  await page.goto(origin + '/');
  await page.getByLabel('Alamat email').fill(address);
  await page.getByRole('button', { name: 'Kirim kode OTP' }).click();
  await page.locator('.hint b').waitFor();
  await page.getByLabel('Kode OTP').fill(await page.locator('.hint b').textContent());
  await page.getByRole('button', { name: 'Verifikasi dan masuk' }).click();
}

async function run(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width:1440, height:900 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const login = await context.newPage();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  login.setDefaultTimeout(12000);
  const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
  const link = label => nav.getByRole('link', { name: label, exact: true });
  const pick = page.getByLabel('Kendaraan aktif', { exact: true });
  const vehicle = page.getByTestId('active-vehicle');
  const odometer = page.getByText('Odometer', { exact: true });
  const count = { list: 0, dash: 0, writes: 0 };
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === listPath && request.method() === 'GET') count.list++;
    if (dashboardPath.test(path)) count.dash++;
    if (path.startsWith(listPath) && request.method() !== 'GET') count.writes++;
  });

  const html = await context.request.get(origin + home);
  assert.equal(html.status(), 200);
  assert.doesNotMatch(await html.text(), /B 4821 RKA|accessToken/);
  await signIn(login, 'shell-rider-a@example.test');
  await login.getByRole('button', { name: 'Perbarui Odometer' }).waitFor();
  const start = Date.now();
  await page.clock.setFixedTime(start);
  await page.goto(origin + home);
  await odometer.waitFor();
  assert.equal(count.list, 1);
  assert.equal(count.dash, 1);
  const [first, second] = await pick.locator('option').evaluateAll(options =>
    options.map(option => ({ id: option.value, label: option.textContent })));
  assert.equal(await vehicle.textContent(), first.label);
  await link('Garasi').click();
  await page.waitForURL('**' + garage);
  await pick.waitFor();
  assert.equal(await link('Garasi').getAttribute('aria-current'), 'page');
  await page.goBack();
  await odometer.waitFor();
  assert.equal(count.list, 1);
  assert.equal(count.dash, 1);
  await page.goForward();
  await page.waitForURL('**' + garage);
  await page.clock.setFixedTime(start + 16_000);
  const newer = page.waitForResponse(response => response.url().endsWith('/dashboard') && response.ok());
  await link('Beranda').click();
  await page.waitForFunction(() => document.querySelector('[aria-current=page]')?.textContent === 'Beranda');
  await odometer.waitFor();
  await newer;
  assert.equal(count.list, 1);
  assert.equal(count.dash, 2);
  console.log('PASS: API reads, Back/Forward, fresh reuse and one stale dashboard refetch');

  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  let started;
  const requested = new Promise(resolve => { started = resolve; });
  await page.route('**' + listPath + '/' + second.id + '/dashboard', async route => {
    started();
    await waiting;
    await route.continue().catch(() => {});
  });
  await pick.selectOption(second.id);
  await requested;
  assert.equal(await vehicle.textContent(), second.label);
  assert.equal(await odometer.count(), 0);
  await pick.selectOption(first.id);
  await odometer.waitFor();
  release();
  assert.equal(await vehicle.textContent(), first.label);
  await page.unroute('**' + listPath + '/' + second.id + '/dashboard');
  assert.equal(count.writes, 0);

  await page.goto(origin + home + '?kendaraan=' + encodeURIComponent(second.id));
  await odometer.waitFor();
  assert.equal(await vehicle.textContent(), second.label);
  await page.reload();
  await odometer.waitFor();
  assert.equal(await vehicle.textContent(), second.label);
  await page.goto(origin + home + '?kendaraan=00000000-0000-0000-0000-000000000001');
  await page.getByText('Kendaraan pada tautan tidak tersedia.', { exact: false }).waitFor();
  assert.equal(await odometer.count(), 0);
  await pick.selectOption(first.id);
  await odometer.waitFor();
  assert.equal(new URL(page.url()).searchParams.has('kendaraan'), false);
  console.log('PASS: A → B → A, URL precedence, invalid vehicle recovery, zero writes');
  await require('./app-shell-focus.cjs')(page);

  await context.setOffline(true);
  await page.getByText('Offline. Data terakhir', { exact: false }).first().waitFor();
  await odometer.waitFor();
  const blocked = await context.newPage();
  await blocked.route('**/api/v1/auth/refresh', route => route.abort('internetdisconnected'));
  await context.setOffline(false);
  await blocked.goto(origin + home);
  await blocked.getByText('Sesi belum dapat diperiksa.', { exact: false }).waitFor();
  assert.equal(await blocked.getByText('Odometer', { exact: true }).count(), 0);
  await blocked.close();

  await page.route('**/dashboard', route => route.fulfill({ status: 404, json: { success:false } }));
  await page.clock.setFixedTime(start + 45_000);
  await link('Garasi').click();
  await page.waitForURL('**' + garage);
  await link('Beranda').click();
  await page.getByText('Ringkasan tidak tersedia atau tidak dapat diakses.', { exact: true }).waitFor();
  assert.equal(await odometer.count(), 0);
  await page.unroute('**/dashboard');

  await page.getByRole('button', { name: 'Keluar', exact: true }).click();
  await page.getByText('Sesi telah dicabut.', { exact: true }).waitFor();
  await signIn(login, 'shell-rider-b@example.test');
  await page.getByText('Belum ada kendaraan.', { exact: true }).waitFor();
  assert.equal(await vehicle.count(), 0);
  assert.equal(await odometer.count(), 0);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).every(key =>
    key === 'motiva.session.change' || key === 'motiva.rider.theme')), true);
  console.log('PASS: offline snapshot, cold offline recovery, 404 clears snapshot, account switch clears cache');

  for (const [width, height] of [[320,568],[390,844],[568,320],[768,1024],[1024,768],[1440,900]]) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ['light','dark']) {
      await page.emulateMedia({ colorScheme });
      const links = await nav.getByRole('link').all();
      assert.equal(links.length, width < 768 ? 4 : 6);
      for (const item of links) {
        const box = await item.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await link('Beranda').focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      assert.ok(await link('Beranda').evaluate(el => el.matches(':focus-visible')));
      assert.ok(await page.getByRole('link', {name:'Semua pengingat'}).isVisible());
      assert.ok(await page.locator('main').getByRole('link', {name:'Profil', exact:true}).isVisible());
      if (process.env.SCREENSHOTS && [390,1440].includes(width)) {
        await page.screenshot({ path: process.env.SCREENSHOTS + '/shell-' + width + '-' + colorScheme + '.png' });
      }
    }
  }
  await context.close();
  console.log('PASS: shell navigation and targets at six viewports and two themes (Chromium ' + browser.version() + ')');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { await run(browser); } finally { await browser.close(); }
})().catch(error => {
  console.error('App shell smoke failed:', error.name,
    error.stack?.split('\n').find(line => line.includes(' at ') && line.includes('app-shell-smoke.cjs')));
  process.exitCode = 1;
});
