const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { chromium } = require('playwright');
const { PrismaClient } = createRequire(process.cwd() + '/package.json')('@prisma/client');
const db = new PrismaClient();
const origin = new URL(process.env.APP_URL).origin;
const provider = new URL(process.env.RIDER_RESEND_MOCK_URL).origin;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(provider, /^http:\/\/127\.0\.0\.1:\d+$/);
const base = origin + '/rider-preview';
const claimUrl = origin + '/api/v1/auth/claim';
const pass = 'motivaabc';
const oldEmail = 'raka@example.test';

async function send(context, action, data = {}, expected = 200) {
  const response = await context.request.post(claimUrl, { data: { action, ...data } });
  const payload = await response.json();
  assert.equal(response.status(), expected, action + ': ' + (payload.error?.code ?? 'success'));
  return payload.data;
}
async function fakeGoogle(sub, email, extras = {}) {
  const url = new URL('/google-token', provider);
  for (const [key, value] of Object.entries({ sub, email, ...extras })) url.searchParams.set(key, value);
  const response = await fetch(url);
  assert.ok(response.ok);
  return (await response.json()).credential;
}
async function mail(email, index = 0) {
  for (let i = 0; i < 100; i++) {
    const data = await fetch(provider + '/mail/' + encodeURIComponent(email)).then(response => response.json());
    const match = data[index]?.text.match(/http:\/\/127\.0\.0\.1:\d+\/rider-preview\/klaim#token=([^\s]+)/);
    if (match) return { url: match[0], token: match[1] };
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('No claim message received');
}
async function isolated(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  return context;
}
async function snapshot(email) {
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const vehicles = await db.vehicle.findMany({ where: { userId: user.id }, select: { id: true }, orderBy: { id: 'asc' } });
  const services = await db.serviceRecord.findMany({
    where: { vehicleId: { in: vehicles.map(vehicle => vehicle.id) } }, select: { id: true }, orderBy: { id: 'asc' },
  });
  return { id: user.id, role: user.role, vehicles, services };
}

const googleScript = 'https://accounts.google.com/gsi/client';
const sdkFixture = `window.google={accounts:{id:{
  initialize(options){ this.options=options },
  renderButton(node){ const button=document.createElement('button'); button.textContent='Pilih akun Google';
    button.onclick=async()=>this.options.callback({credential:await window.fixtureCredential(this.options.nonce)});
    node.append(button);
  }
}}};`;

async function chooseGoogle(page) {
  await page.goto(base + '/masuk');
  await page.getByRole('link', { name: 'Lanjutkan dengan Google' }).click();
  await page.getByRole('button', { name: 'Lanjutkan dengan Google' }).click();
}

async function verifyLoadFailure(page) {
  await chooseGoogle(page);
  await page.getByRole('alert').getByText('Google Sign-In belum tersedia.').waitFor();
  assert.equal(await page.getByRole('status').getByText('Memuat pilihan masuk Google…').count(), 0,
    'Google SDK failure removes the loading status');
  await page.getByRole('button', { name: 'Batal', exact: true }).click();
  await page.getByText('Proses masuk dengan Google dibatalkan.').waitFor();
}

async function run(browser) {
  const first = await isolated(browser);
  const second = await isolated(browser);
  const page = await first.newPage();
  const otherTab = await first.newPage();
  await first.exposeFunction('fixtureCredential', nonce =>
    fakeGoogle('fixture-google-new', 'google-new@example.test', { nonce, hd: 'example.test' }));
  let blockGoogle = true;
  await page.route(googleScript, route => blockGoogle ? route.abort('failed') : route.fulfill({
    contentType: 'text/javascript', body: sdkFixture,
  }));
  const usersBefore = await db.user.count();
  const sessionsBefore = await db.authSession.count();
  await verifyLoadFailure(page);
  assert.equal(await db.user.count(), usersBefore);
  assert.equal(await db.authSession.count(), sessionsBefore);
  blockGoogle = false;
  await page.getByRole('button', { name: 'Lanjutkan dengan Google' }).click();
  await page.getByRole('button', { name: 'Pilih akun Google' }).waitFor();
  await page.getByRole('button', { name: 'Batal', exact: true }).click();
  await page.getByText('Proses masuk dengan Google dibatalkan.').waitFor();
  assert.equal(await db.user.count({ where: { googleSub: 'fixture-google-new' } }), 0);
  await page.getByRole('button', { name: 'Lanjutkan dengan Google' }).click();
  await page.getByRole('button', { name: 'Pilih akun Google' }).click();
  await page.getByRole('button', { name: 'Buat akun dengan Google' }).click();
  await page.getByRole('button', { name: 'Konfirmasi buat akun' }).click();
  await page.getByRole('heading', { name: 'Motor pertama' }).waitFor();
  const newGoogle = await db.user.findUniqueOrThrow({ where: { googleSub: 'fixture-google-new' } });
  assert.equal(await db.authSession.count({ where: { userId: newGoogle.id } }), 1);
  assert.equal(newGoogle.passwordHash, null);

  // A stale or mismatched nonce cannot establish either a login or proof.
  const returning = await send(second, 'start', { mode: 'google' });
  await send(second, 'google', {
    id: returning.id, idToken: await fakeGoogle('fixture-google-new', 'google-renamed@example.test', { nonce: 'wrong' }),
  }, 410);
  await send(second, 'google', { id: returning.id, idToken: await fakeGoogle(
    'fixture-google-new', 'google-renamed@example.test', { nonce: returning.nonce, aud: 'other-client' },
  ) }, 401);
  const returningSession = await send(second, 'google', {
    id: returning.id, idToken: await fakeGoogle('fixture-google-new', 'google-renamed@example.test', { nonce: returning.nonce }),
  });
  assert.equal(returningSession.user.id, newGoogle.id);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: newGoogle.id } })).email, 'google-new@example.test');

  const old = await snapshot(oldEmail);
  const single = await send(first, 'start', { mode: 'email' });
  await send(first, 'mail', { id: single.id, kind: 'owner', email: oldEmail }, 202);
  const link = await mail(oldEmail);
  // The two tabs verify one credential change, and a reopened link may report
  // only the previous result. The browser reading email can differ.
  const a = await second.newPage();
  const b = await second.newPage();
  await Promise.all([a.goto(link.url), b.goto(link.url)]);
  for (const tab of [a, b]) await tab.getByLabel('Kata sandi baru').fill(pass);
  await Promise.all([a, b].map(tab => tab.getByRole('button', { name: 'Konfirmasi email' }).click()));
  await Promise.all([a, b].map(tab => tab.getByText('Perubahan akun tersimpan.').waitFor()));
  assert.deepEqual(await snapshot(oldEmail), old);
  const legacyToken = await fakeGoogle('fixture-link-rider', oldEmail, { hd: 'example.test' });
  const legacyUrl = origin + '/api/v1/auth/google';
  assert.equal((await second.request.post(legacyUrl, { data: { idToken: legacyToken } })).status(), 409);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: old.id } })).googleSub, null);

  const linkingPage = await second.newPage();
  await second.exposeFunction('fixtureCredential', nonce =>
    fakeGoogle('fixture-link-rider', oldEmail, { hd: 'example.test', nonce }));
  await linkingPage.route(googleScript, route => route.fulfill({
    contentType: 'text/javascript', body: sdkFixture,
  }));
  const attempt = linkingPage.waitForResponse(response => response.url() === claimUrl &&
    response.request().postDataJSON()?.action === 'start');
  await chooseGoogle(linkingPage);
  const { data: linking } = await (await attempt).json();
  await linkingPage.getByRole('button', { name: 'Pilih akun Google' }).click();
  const passwordProof = linkingPage.getByRole('button', { name: 'Gunakan kata sandi Motiva' });
  await passwordProof.waitFor();
  await send(second, 'commit', { id: linking.id, intent: 'link' }, 422);
  await passwordProof.click();
  await linkingPage.getByLabel('Email', { exact: true }).fill(oldEmail);
  await linkingPage.getByLabel('Kata sandi', { exact: true }).fill(pass);
  await linkingPage.getByRole('button', { name: 'Verifikasi akun Motiva' }).click();
  const confirmLink = linkingPage.getByRole('button', { name: 'Konfirmasi pengaitan Google' });
  await confirmLink.waitFor();

  const usersBeforeLink = await db.user.count();
  const sessionsBeforeLink = await db.authSession.count();
  let lost = null;
  let confirmedStatus = null;
  let commitRequests = 0;
  let statusRequests = 0;
  await linkingPage.route(claimUrl, async route => {
    const payload = route.request().postDataJSON();
    if (payload.action === 'commit') {
      commitRequests++;
      const response = await route.fetch();
      lost = { id: payload.id, status: response.status(), data: (await response.json()).data };
      await route.abort('failed');
    } else if (payload.action === 'status') {
      statusRequests++;
      const response = await route.fetch();
      confirmedStatus = (await response.json()).data;
      await route.fulfill({ response });
    } else await route.continue();
  });
  await confirmLink.click();
  await linkingPage.getByText('Perubahan akun tersimpan.').waitFor();
  assert.equal(commitRequests, 1, 'browser never resubmits the mutation');
  assert.equal(statusRequests, 1, 'browser requests the committed result');
  assert.equal(lost?.status, 200);
  assert.equal(lost?.data.status, 'done');
  assert.equal(confirmedStatus?.id, lost.id);
  assert.equal(confirmedStatus?.status, 'done');
  assert.equal((await send(second, 'commit', { id: lost.id, intent: 'link' })).status, 'done');
  assert.equal(await db.user.count(), usersBeforeLink);
  assert.equal(await db.authSession.count(), sessionsBeforeLink);
  assert.equal(await db.user.count({ where: { googleSub: 'fixture-link-rider' } }), 1);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: old.id } })).googleSub, 'fixture-link-rider');
  assert.deepEqual(await snapshot(oldEmail), old);
  console.log('PASS: Google SDK load failure clears loading; claim commit response loss restores the same result without another write or session');
  const existingLegacy = await second.request.post(legacyUrl, { data: { idToken: legacyToken } });
  assert.equal(existingLegacy.status(), 200);
  assert.equal((await existingLegacy.json()).data.user.id, old.id);

  // A different Motiva ID holds the Google email. Proof of another account cannot
  // transfer that binding or modify either user's stored data.
  const blocked = await send(second, 'start', { mode: 'google' });
  await send(second, 'google', { id: blocked.id, idToken: await fakeGoogle(
    'fixture-google-conflict', 'google-new@example.test', { nonce: blocked.nonce, hd: 'example.test' },
  ) });
  await send(second, 'owner-password', { id: blocked.id, email: oldEmail, password: pass });
  await send(second, 'commit', { id: blocked.id, intent: 'link' }, 409);
  assert.equal(await db.user.count({ where: { googleSub: 'fixture-google-conflict' } }), 0);

  const third = await send(first, 'start', { mode: 'google' });
  const thirdEmail = 'third-party@example.test';
  await send(first, 'google', { id: third.id, idToken: await fakeGoogle(
    'fixture-third-party', thirdEmail, { nonce: third.nonce },
  ) });
  await send(first, 'commit', { id: third.id, intent: 'create' }, 422);
  await send(first, 'mail', { id: third.id, kind: 'email', email: thirdEmail }, 202);
  const thirdLink = await mail(thirdEmail);
  await send(second, 'verify-link', { token: thirdLink.token }, 403);
  await send(first, 'verify-link', { token: thirdLink.token });
  assert.equal((await send(first, 'commit', { id: third.id, intent: 'create' })).status, 'done');
  const optional = await send(first, 'start', { mode: 'google-password' });
  await send(first, 'google', { id: optional.id, idToken: await fakeGoogle(
    'fixture-google-new', 'google-new@example.test', { nonce: optional.nonce, hd: 'example.test' },
  ) });
  await send(first, 'mail', { id: optional.id, kind: 'email', email: 'google-new@example.test' }, 202);
  const optionalLink = await mail('google-new@example.test');
  await send(first, 'verify-link', { token: optionalLink.token });
  await send(first, 'commit', { id: optional.id, intent: 'password', password: pass });
  assert.ok((await db.user.findUniqueOrThrow({ where: { id: newGoogle.id } })).passwordHash);

  const phone = '+62800000001';
  const phoneUser = await db.user.create({ data: { name: 'Phone fixture', phoneWa: phone } });
  const phoneClaim = await send(first, 'start', { mode: 'phone' });
  await send(first, 'phone-request', { id: phoneClaim.id, phone });
  const { code } = await fetch(provider + '/otp-code?phone=' + encodeURIComponent(phone)).then(response => response.json());
  assert.match(code, /^\d{6}$/);
  await send(first, 'phone-verify', { id: phoneClaim.id, code });
  await send(first, 'mail', { id: phoneClaim.id, kind: 'email', email: 'phone-claim@example.test' }, 202);
  const phoneMail = await mail('phone-claim@example.test');
  await send(second, 'inspect-link', { token: phoneMail.token }, 403);
  await otherTab.goto(phoneMail.url);
  await otherTab.getByRole('button', { name: 'Konfirmasi email' }).click();
  await otherTab.getByLabel('Kata sandi baru').fill(pass);
  await otherTab.getByRole('button', { name: 'Simpan kata sandi' }).click();
  await otherTab.getByText('Perubahan akun tersimpan.').waitFor();
  assert.equal((await db.user.findUniqueOrThrow({ where: { email: 'phone-claim@example.test' } })).id, phoneUser.id);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: phoneUser.id } })).phoneWa, phone);

  const workshopEmail = 'mitra@example.test';
  const shop = await db.user.findUniqueOrThrow({ where: { email: workshopEmail } });
  const shopRows = await db.workshop.findMany({
    where: { ownerUserId: shop.id }, select: { id: true }, orderBy: { id: 'asc' },
  });
  assert.ok(shopRows.length);
  const portalClaim = await send(first, 'start', { mode: 'email' });
  await send(first, 'mail', { id: portalClaim.id, kind: 'owner', email: workshopEmail }, 202);
  const portalLink = await mail(workshopEmail);
  await send(second, 'verify-link', { token: portalLink.token, password: pass });
  const portalLogin = await second.request.post(origin + '/api/v1/auth/email', {
    data: { action: 'login', email: workshopEmail, password: pass },
  });
  assert.equal(portalLogin.status(), 200);
  const portalUser = (await portalLogin.json()).data.user;
  assert.equal(portalUser.id, shop.id);
  assert.equal(portalUser.role, shop.role);
  await b.goto(origin + '/workshop');
  await b.getByRole('heading', { name: 'Portal Bengkel' }).waitFor();
  assert.deepEqual(await db.workshop.findMany({
    where: { ownerUserId: shop.id }, select: { id: true }, orderBy: { id: 'asc' },
  }), shopRows);

  const expired = await send(second, 'start', { mode: 'email' });
  await db.riderIdentityClaim.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1) } });
  await send(second, 'status', { id: expired.id }, 410);
  console.log('PASS: Google fixture and cancellation, nonce, third-party email, explicit legacy linking, two-tab claim, optional password, phone mock, preserved account and history');
  await Promise.all([first.close(), second.close()]);
}

module.exports = { verifyLoadFailure };

if (require.main === module) (async () => {
  const browser = await chromium.launch();
  try { await run(browser); }
  finally { await browser.close(); await db.$disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
