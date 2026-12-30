const assert = require('node:assert/strict');

module.exports = async function components(page) {
  const area = page.getByRole('region', { name: 'Komponen dasar' });
  assert.equal(await area.count(), 1, 'Komponen dasar harus tersedia');
  const button = (name, root = area) => root.getByRole('button', { name, exact: true });
  const focused = locator => locator.evaluate(el => el === document.activeElement);
  const email = area.getByLabel('Email', { exact: true });
  await button('Periksa isian').click();
  assert.ok(await focused(email));
  assert.equal(await email.getAttribute('aria-invalid'), 'true');
  assert.match(await email.getAttribute('aria-describedby'), /error/);
  await email.fill('rider@example.test');
  await button('Periksa isian').click();
  await area.getByText('Format email sesuai.').waitFor();
  assert.notEqual(await email.getAttribute('aria-invalid'), 'true');
  await button('Tampilkan kata sandi').click();
  assert.equal(await area.getByLabel('Kata sandi', { exact: true }).getAttribute('type'), 'text');
  await button('Sembunyikan kata sandi').click();
  await button('Tampilkan kata sandi').click();
  await button('Atur ulang').click();
  assert.equal(await area.getByLabel('Kata sandi', { exact: true }).getAttribute('type'), 'password');
  assert.equal(await email.inputValue(), '');
  assert.ok(await button('Menyimpan…').isDisabled());
  const trigger = button('Hapus contoh');
  const dialog = page.getByRole('dialog', { name: 'Hapus contoh?' });
  const cancel = button('Batal', dialog);
  const confirm = button('Hapus', dialog);
  for (const [width, height] of [[320,568],[390,844],[568,320],[768,1024],[1024,768],[1440,900]]) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme });
      for (const el of await area.locator('button:visible,input:visible').all()) {
        const box = await el.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44, width + ' target');
      }
      await trigger.click();
      await dialog.waitFor();
      for (const action of [cancel, confirm]) {
        const size = await action.boundingBox();
        assert.ok(size.width >= 44 && size.height >= 44);
      }
      assert.ok(await focused(cancel));
      await page.keyboard.press('Shift+Tab');
      assert.ok(await focused(confirm));
      await page.keyboard.press('Tab');
      assert.ok(await focused(cancel));
      const box = await dialog.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width && box.height <= height);
      if (process.env.SCREENSHOTS && [320,1440].includes(width)) {
        await page.screenshot({ path: process.env.SCREENSHOTS + '/dialog-' + width + '-' + colorScheme + '.png' });
      }
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.ok(await focused(trigger));
    }
  }
  await trigger.click();
  await cancel.click();
  assert.ok(await focused(trigger));
  await trigger.click();
  await confirm.click();
  await email.waitFor({ state: 'hidden' });
  await button('Pulihkan contoh').click();
  assert.equal(await email.inputValue(), '');
  await button('Coba lagi').click();
  await area.getByText('Memuat riwayat…').waitFor();
  assert.ok(await button('Memuat…').isDisabled());
  await area.getByText('Belum ada riwayat servis').waitFor();
  await button('Ulangi simulasi').click();
  await button('Coba lagi').waitFor();
  console.log('PASS: inputs, disabled and busy buttons, dialog focus loop and restore, error/loading/empty transitions');
};
