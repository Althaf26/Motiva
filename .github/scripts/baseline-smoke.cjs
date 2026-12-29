const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const origin = new URL(process.env.APP_URL).origin;
assert.equal(origin, 'http://127.0.0.1:3000');

async function signIn(page, path, email) {
  assert.equal((await page.goto(origin + path)).status(), 200);
  await page.getByLabel('Alamat email').fill(email);
  await page.getByRole('button', { name: 'Kirim kode OTP' }).click();
  const code = await page.locator('.hint b').textContent();
  assert.match(code, /^\d{6}$/);
  await page.getByLabel('Kode OTP').fill(code);
  await page.getByRole('button', { name: 'Verifikasi dan masuk' }).click();
}

async function smoke() {
  const browser = await chromium.launch();
  try {
    const options = { serviceWorkers: 'block', viewport: { width: 1440, height: 900 } };
    const riderContext = await browser.newContext(options);
    const workshopContext = await browser.newContext(options);
    for (const context of [riderContext, workshopContext]) {
      // The smoke may only send requests to the local fixture app.
      await context.route('**/*', route => new URL(route.request().url()).origin === origin
        ? route.continue() : route.abort());
    }
    const rider = await riderContext.newPage();
    const workshop = await workshopContext.newPage();

    await signIn(rider, '/', 'raka@example.test');
    await rider.getByRole('button', { name: 'Perbarui Odometer' }).waitFor();
    console.log('PASS: rider signs in and sees the vehicle dashboard');

    await signIn(workshop, '/workshop', 'mitra@example.test');
    await workshop.getByRole('heading', { name: 'Portal Bengkel' }).waitFor();
    await workshop.getByRole('button', { name: 'Buat sesi QR' }).click();
    await workshop.getByAltText('QR sesi bengkel').waitFor();
    await workshop.getByText('Lihat kode sesi', { exact: true }).click();
    const code = await workshop.locator('details p.wrap').textContent();
    assert.match(code, /^[A-Za-z0-9_-]{43}$/);

    await rider.getByRole('button', { name: 'Pindai QR bengkel' }).click();
    await rider.getByLabel('Atau, tempel kode sesi').fill(code);
    await rider.getByRole('button', { name: 'Periksa kode' }).click();
    await rider.getByRole('heading', { name: 'Izin akses bengkel' }).waitFor();
    await rider.getByRole('button', { name: 'Izinkan akses' }).click();
    await rider.getByRole('heading', { name: 'Motor terhubung' }).waitFor();
    console.log('PASS: workshop signs in and rider authorizes the QR session');

    await workshop.getByRole('button', { name: 'Tandai servis' }).click();
    const service = workshop.locator('#partnerService');
    await service.getByRole('checkbox').first().check();
    await service.getByLabel('Catatan (opsional)').fill('Fixture gate baseline pra-7.3');
    const [completion] = await Promise.all([
      workshop.waitForResponse(response => response.request().method() === 'POST'
        && new URL(response.url()).pathname.endsWith('/complete')),
      service.getByRole('button', { name: 'Tandai selesai' }).click(),
    ]);
    assert.equal(completion.status(), 200);
    const { data } = await completion.json();
    assert.equal(data.status, 'completed');
    assert.match(data.serviceRecordId, /^[a-f0-9-]{36}$/);

    // Reload through the public entry point so the view reads the committed record.
    await rider.goto(`${origin}/#service`);
    await rider.reload();
    await rider.getByRole('heading', { name: 'Riwayat Servis' }).waitFor();
    const committed = rider.locator(`.recordRow[onclick*="${data.serviceRecordId}"]`);
    await committed.waitFor();
    assert.equal(await committed.count(), 1);
    await committed.click();
    await rider.getByRole('heading', { name: 'Detail servis' }).waitFor();
    await rider.getByText('Fixture gate baseline pra-7.3', { exact: true }).waitFor();
    console.log(`PASS: one committed service read back in legacy history (Chromium ${browser.version()})`);
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '', '### Browser smoke',
      `- Chromium ${browser.version()}, desktop 1440×900, two isolated fixture profiles`,
      '- PASS: rider login, workshop login, pasted QR consent, and one committed service read back',
      '',
    ].join('\n'));
  } finally {
    await browser.close();
  }
}

smoke().catch(error => {
  // Playwright call logs can include filled OTP/QR values. Print only the error type.
  console.error(`Legacy browser smoke failed: ${error.name}`);
  process.exitCode = 1;
});
