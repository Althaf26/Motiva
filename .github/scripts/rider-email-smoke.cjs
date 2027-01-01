const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { chromium } = require('playwright');
const { PrismaClient } = createRequire(process.cwd() + '/package.json')('@prisma/client');
const db = new PrismaClient();
const origin = new URL(process.env.APP_URL).origin;
const mock = new URL(process.env.RIDER_RESEND_MOCK_URL).origin;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(mock, /^http:\/\/127\.0\.0\.1:\d+$/);

const preview = origin + '/rider-preview';
const api = origin + '/api/v1/auth/email';
const main = 'email-main@example.test';
const oldPassword = 'eightaaa';
const newPassword = 'eightbbb';
const linkPattern = /http:\/\/127\.0\.0\.1:\d+\/rider-preview\/[^\s]+/;
const tokenFrom = link => new URLSearchParams(new URL(link).hash.slice(1)).get('token');
const body = (request, action, fields) => request.post(api, { data: { action, ...fields } });
const heading = (page, name) => page.getByRole('heading', { name, exact: true }).waitFor();

async function mail(email, index = 0, attempts = 1) {
  for (let i = 0; i < 160; i++) {
    const data = await fetch(mock + '/mail/' + encodeURIComponent(email)).then(response => response.json());
    if (data[index]?.attempts >= attempts) {
      const match = data[index].text.match(linkPattern);
      assert.ok(match, 'delivery contains a fixture verification link');
      return match[0];
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('expected fixture email was not sent');
}

async function isolated(browser, viewport) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport });
  // Do not let development-server hot reloads interrupt fixture navigation.
  await context.routeWebSocket(url => url.pathname === '/_next/webpack-hmr', () => {});
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  return context;
}

async function otp(context, email) {
  const requested = await context.request.post(origin + '/api/v1/auth/otp/request', {
    data: { channel: 'email', destination: email },
  });
  assert.equal(requested.status(), 200);
  const { data } = await requested.json();
  const response = await context.request.post(origin + '/api/v1/auth/otp/verify', {
    data: { challengeId: data.challengeId, code: data.devCode },
  });
  assert.equal(response.status(), 200);
  return (await response.json()).data;
}

async function run(browser) {
  const owner = await isolated(browser, { width: 390, height: 844 });
  const a = await owner.newPage();
  const b = await owner.newPage();
  await a.goto(preview + '/daftar');
  await a.getByLabel('Email', { exact: true }).fill(main);
  await a.getByLabel('Kata sandi', { exact: true }).fill('shortxx');
  await a.getByRole('button', { name: 'Daftar', exact: true }).press('Enter');
  await a.getByText('Gunakan minimal 8 karakter.', { exact: true }).first().waitFor();
  assert.equal((await body(owner.request, 'register', { email: main, password: 'shortxx' })).status(), 422);
  await a.getByLabel('Kata sandi', { exact: true }).fill(oldPassword);
  await a.getByRole('button', { name: 'Daftar', exact: true }).click();
  await heading(a, 'Periksa email');
  assert.equal(await a.getByRole('button', { name: /Kirim ulang/ }).isDisabled(), true);
  assert.equal((await body(owner.request, 'login', { email: main, password: oldPassword })).status(), 401);
  assert.equal(await db.user.count({ where: { email: main } }), 0);
  assert.equal((await body(owner.request, 'resend', { email: main })).status(), 202);
  const verification = await mail(main, 0, 2);
  const originalChallenge = await db.riderEmailChallenge.findFirstOrThrow({ where: { email: main } });
  assert.ok(originalChallenge.expiresAt.getTime() - Date.now() > 23 * 3600_000);
  await Promise.all([a.goto(verification), b.goto(verification)]);
  const confirm = page => page.getByRole('button', { name: 'Konfirmasi email' });
  await Promise.all([confirm(a).waitFor(), confirm(b).waitFor()]);
  assert.equal(await a.getByLabel('Kata sandi baru', { exact: true }).count(), 0);
  await Promise.all([confirm(a).click(), confirm(b).click()]);
  await Promise.all([heading(a, 'Email terverifikasi'), heading(b, 'Email terverifikasi')]);
  const account = await db.user.findUniqueOrThrow({ where: { email: main } });
  assert.equal(await db.authSession.count({ where: { userId: account.id } }), 1);
  const winner = await a.getByRole('link', { name: 'Lanjutkan' }).count() ? a : b;
  await (winner === a ? b : a).close();
  await winner.getByRole('link', { name: 'Lanjutkan' }).click();
  await heading(winner, 'Motor pertama');
  assert.equal(await winner.getByRole('link', { name: 'Tambah motor' }).getAttribute('href'), '/rider-preview/garasi/tambah?asal=onboarding');
  await winner.getByRole('link', { name: 'Tambah motor', exact: true }).click();
  try {
    await winner.waitForURL('**/garasi/tambah?asal=onboarding');
    await heading(winner, 'Tambah motor');
  } catch (error) {
    console.error('Garage navigation', new URL(winner.url()).pathname,
      await winner.getByRole('heading', {level:1}).allTextContents(),
      await winner.getByRole('status').allTextContents());
    throw error;
  }
  await winner.getByLabel('Nama motor', { exact: true }).fill('Nama motor privat fixture');
  await winner.getByRole('button', { name: 'Simpan draf', exact: true }).click();
  await winner.getByText('Draf tersimpan.', { exact: false }).waitFor();
  await winner.getByRole('button', { name: 'Nanti saja' }).click();
  await heading(winner, 'Beranda');
  await winner.getByText('Belum ada kendaraan.').waitFor();
  await winner.reload();
  await winner.getByText('Belum ada kendaraan.').waitFor();
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: account.id } })).riderOnboarding, 'skipped');
  await winner.getByRole('link', { name: 'Tambah motor', exact: true }).click();
  await winner.getByRole('button', { name: 'Lanjutkan draf', exact: true }).click();
  assert.equal(await winner.getByLabel('Nama motor', { exact: true }).inputValue(), '');


  const other = await isolated(browser, { width: 1440, height: 900 });
  const c = await other.newPage();
  const cross = 'email-other-device@example.test';
  assert.equal((await body(owner.request, 'register', { email: cross, password: oldPassword })).status(), 202);
  const crossLink = await mail(cross);
  await c.goto(crossLink);
  await c.getByLabel('Kata sandi baru', { exact: true }).fill(newPassword);
  await confirm(c).click();
  await heading(c, 'Email terverifikasi');
  assert.equal((await body(other.request, 'login', { email: cross, password: oldPassword })).status(), 401);
  assert.equal((await body(other.request, 'login', { email: cross, password: newPassword })).status(), 200);

  const conflict = 'email-otp-race@example.test';
  assert.equal((await body(owner.request, 'register', { email: conflict, password: oldPassword })).status(), 202);
  const pendingConflict = await mail(conflict);
  const legacy = await otp(other, conflict);
  assert.equal((await body(other.request, 'verify', { token: tokenFrom(pendingConflict), password: newPassword })).status(), 409);
  const unchanged = await db.user.findUniqueOrThrow({ where: { email: conflict } });
  assert.equal(unchanged.id, legacy.user.id);
  assert.equal(unchanged.passwordHash, null);

  assert.equal((await body(owner.request, 'forgot', { email: main })).status(), 202);
  const resetLink = await mail(main, 1);
  const resetRow = await db.riderEmailChallenge.findFirstOrThrow({ where: { email: main, purpose: 'reset' } });
  assert.ok(resetRow.expiresAt.getTime() - Date.now() > 29 * 60_000);
  assert.equal((await body(owner.request, 'inspect', { purpose: 'verify', token: tokenFrom(resetLink) })).status(), 410);
  await db.riderEmailChallenge.update({ where: { id: resetRow.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await body(owner.request, 'reset', { token: tokenFrom(resetLink), password: newPassword })).status(), 410);
  await db.riderEmailChallenge.update({ where: { id: resetRow.id }, data: { expiresAt: resetRow.expiresAt } });
  const mainSession = await body(other.request, 'login', { email: main, password: oldPassword });
  assert.equal(mainSession.status(), 200);
  const oldBearer = (await mainSession.json()).data.accessToken;
  await b.goto(resetLink);
  await b.getByLabel('Kata sandi baru', { exact: true }).fill(newPassword);
  await b.getByLabel('Ulangi kata sandi baru').fill(newPassword);
  await b.getByRole('button', { name: 'Simpan kata sandi' }).click();
  await heading(b, 'Kata sandi diubah');
  assert.equal((await other.request.get(origin + '/api/v1/me', {
    headers: { Authorization: 'Bearer ' + oldBearer },
  })).status(), 401);
  const replay = await body(other.request, 'reset', { token: tokenFrom(resetLink), password: oldPassword });
  assert.equal(replay.status(), 200);
  assert.equal((await body(other.request, 'login', { email: main, password: oldPassword })).status(), 401);
  assert.equal((await body(other.request, 'login', { email: main, password: newPassword })).status(), 200);

  const expired = 'email-expired@example.test';
  assert.equal((await body(owner.request, 'register', { email: expired, password: oldPassword })).status(), 202);
  const expiredLink = await mail(expired);
  await db.riderEmailChallenge.updateMany({
    where: { email: expired }, data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal((await body(owner.request, 'verify', { token: tokenFrom(expiredLink), startSession: true })).status(), 410);
  assert.equal(await db.user.count({ where: { email: expired } }), 0);

  const replaced = 'email-replaced@example.test';
  const replacement = 'email-replacement@example.test';
  assert.equal((await body(owner.request, 'register', { email: replaced, password: oldPassword })).status(), 202);
  const oldLink = await mail(replaced);
  assert.equal((await body(owner.request, 'register', { email: replacement, password: oldPassword })).status(), 202);
  const newLink = await mail(replacement);
  assert.equal((await body(owner.request, 'inspect', { purpose: 'verify', token: tokenFrom(oldLink) })).status(), 410);
  assert.equal((await body(owner.request, 'inspect', { purpose: 'verify', token: tokenFrom(newLink) })).status(), 200);

  // A dual-method workshop fixture proves account-wide revocation and OTP re-entry.
  const workshop = await db.user.findUniqueOrThrow({ where: { email: 'mitra@example.test' } });
  const shopEmail = 'email-workshop@example.test';
  await db.user.update({ where: { id: workshop.id }, data: {
    email: shopEmail, emailVerifiedAt: new Date(), passwordHash: account.passwordHash,
  } });
  const shop = await isolated(browser);
  const d = await shop.newPage();
  const portalBearer = (await otp(shop, shopEmail)).accessToken;
  await d.goto(origin + '/workshop');
  await d.getByRole('heading', { name: 'Portal Bengkel' }).waitFor();
  assert.equal((await body(other.request, 'forgot', { email: shopEmail })).status(), 202);
  const shopReset = await mail(shopEmail);
  assert.equal((await body(other.request, 'reset', { token: tokenFrom(shopReset), password: newPassword })).status(), 200);
  assert.equal((await shop.request.get(origin + '/api/v1/workshop/me', {
    headers: { Authorization: 'Bearer ' + portalBearer },
  })).status(), 401);
  await d.reload();
  await d.getByLabel('Alamat email').waitFor();
  assert.equal(await db.authSession.count({ where: { userId: workshop.id, revokedAt: null } }), 0);
  assert.ok(await db.authSession.count({ where: { userId: account.id, revokedAt: null } }));
  await db.user.update({ where: { id: workshop.id }, data: {
    email: workshop.email, emailVerifiedAt: workshop.emailVerifiedAt, passwordHash: workshop.passwordHash,
  } });
  await Promise.all([owner.close(), other.close(), shop.close()]);
  console.log('PASS: mock retry, create once in two tabs, device transfer, legacy collision, skip, cross-device reset and workshop revocation');
}

(async () => {
  const browser = await chromium.launch();
  try { await run(browser); }
  finally { await browser.close(); await db.$disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
