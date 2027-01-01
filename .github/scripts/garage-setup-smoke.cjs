const assert = require('node:assert/strict')
const { createRequire } = require('node:module')
const { join } = require('node:path')
const { chromium } = require('playwright')
const { PrismaClient } = createRequire(join(process.cwd(), 'package.json'))('@prisma/client')

const origin = new URL(process.env.APP_URL).origin
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/)
assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL)
assert.equal(process.env.RIDER_UNKNOWN_ODOMETER_ENABLED, 'true')

const prefix = '/rider-preview'
const wizard = prefix + '/garasi/tambah'
const db = new PrismaClient()

async function signIn(page) {
  await page.goto(origin + '/')
  await page.getByLabel('Alamat email').fill('garage-rider-fixture@example.test')
  await page.getByRole('button', { name: 'Kirim kode OTP' }).click()
  await page.locator('.hint b').waitFor()
  await page.getByLabel('Kode OTP').fill(await page.locator('.hint b').textContent())
  await page.getByRole('button', { name: 'Verifikasi dan masuk' }).click()
  await page.getByRole('button', { name: 'Perbarui Odometer' }).waitFor()
}

const heading = (page, title) => page.getByRole('heading', { name:title, exact:true })
const action = (page, name) => page.getByRole('button', { name, exact:true })

async function checkStep(page, title, option, snapshot) {
  await heading(page, title).waitFor()
  await page.waitForFunction(text => document.activeElement === document.querySelector('h1') &&
    document.activeElement.textContent === text, title)
  assert.equal(await action(page, option).isVisible(), true)
  assert.equal(await page.getByLabel('Pembacaan odometer', {exact:true}).count(), 0)
  if (snapshot) {
    for (const width of [320,390,768,1024,1440]) {
      await page.setViewportSize({width,height:844})
      const layout = await page.evaluate(() => {
        const back = [...document.querySelectorAll('[data-garage-catalog] button')]
          .find(button => button.textContent === 'Kembali').getBoundingClientRect()
        const card = document.querySelector('[data-garage-catalog]').getBoundingClientRect()
        return { fits: document.documentElement.scrollWidth <= innerWidth, header: back.bottom < card.top }
      })
      assert.equal(layout.fits, true, title + ' width ' + width)
      assert.equal(layout.header, width < 1024, title + ' back placement ' + width)
      if (process.env.SCREENSHOTS) await page.screenshot({
        path:join(process.env.SCREENSHOTS, 'catalog-' + snapshot + '-' + width + '.png'),
      })
    }
    await page.setViewportSize({width:390,height:844})
  }
  await page.keyboard.press('Tab')
  await page.waitForFunction(() => document.activeElement instanceof HTMLButtonElement &&
    document.activeElement.matches(':focus-visible') &&
    document.activeElement.getBoundingClientRect().height >= 44 &&
    document.activeElement.getBoundingClientRect().bottom <= innerHeight)
  await page.keyboard.press('Shift+Tab')
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Kembali')
}

async function run(browser) {
  await db.user.update({ where: { email: 'shell-rider-a@example.test' },
    data: { email: 'garage-rider-fixture@example.test', riderOnboarding: 'welcome' } })
  const entries = await Promise.all([[2024,'A'],[2024,'B'],[2025,'C']].map(([year,variant]) =>
    db.garageCatalogEntry.create({ data: { market:'ID', brand:'Fixture', model:'Skuter',
      year, variant, transmission:'matic_cvt', provenance:'Synthetic browser fixture', revision:1, published:true } })))
  const context = await browser.newContext({ serviceWorkers:'block', viewport:{width:390,height:844} })
  // Do not let development-server hot reloads interrupt fixture navigation.
  await context.routeWebSocket(url => url.pathname === '/_next/webpack-hmr', () => {});
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(18000)
    await signIn(page)
    await page.goto(origin + prefix + '/garasi')
    const picker = page.getByLabel('Kendaraan aktif')
    await picker.waitFor()
    const active = await picker.locator('option').last().getAttribute('value')
    await picker.selectOption(active)
    await page.getByRole('link', { name:'Tambah motor', exact:true }).click()
    await heading(page,'Pilih merek').waitFor()
    await action(page,'Fixture').click()
    await checkStep(page,'Pilih model','Skuter','model')
    await action(page,'Skuter').click()
    await checkStep(page,'Tahun produksi','2024','year')

    const second = await context.newPage()
    await second.goto(origin + wizard + '?asal=onboarding&langkah=detail')
    await action(second,'Lanjutkan draf').click()
    await heading(second,'Tahun produksi').waitFor()
    await page.bringToFront()
    await action(page,'2024').click()
    await checkStep(page,'Pilih varian','B','variant')
    await second.bringToFront()
    await action(second,'2025').click()
    await second.getByRole('alert').filter({hasText:'Draf berubah'}).waitFor()
    await action(second,'Muat ulang draf').click()
    await action(second,'Lanjutkan draf').click()
    await heading(second,'Pilih varian').waitFor()
    await page.bringToFront()
    await action(page,'B').click()
    await heading(page,'Tambah motor').waitFor()
    await page.goBack()
    await heading(page,'Pilih varian').waitFor()
    await page.goForward()
    await heading(page,'Tambah motor').waitFor()

    // Invalidate the chosen entry while another 2024 variant still exists.
    await db.garageCatalogEntry.update({where:{id:entries[1].id},data:{published:false}})
    await second.reload()
    await action(second,'Lanjutkan draf').click()
    await heading(second,'Pilih merek').waitFor()
    await second.close()

    await action(page,'Ubah pilihan katalog').click()
    await action(page,'Kembali').click()
    await heading(page,'Tahun produksi').waitFor()
    await action(page,'2025').click()
    await heading(page,'Pilih varian').waitFor()
    assert.equal(await action(page,'A').count(),0)
    assert.equal(await action(page,'B').count(),0)
    await page.getByText('Foto belum terverifikasi',{exact:true}).waitFor()
    await action(page,'C').click()
    await heading(page,'Tambah motor').waitFor()

    await page.getByRole('button', { name:'Tinjau motor' }).click()
    await page.getByText('Isi angka yang terbaca pada odometer.', {exact:true}).waitFor()
    await page.getByLabel('Odometer belum diketahui',{exact:true}).check()
    await page.getByRole('button', { name:'Tinjau motor' }).click()
    await page.getByRole('heading', {name:'Review motor'}).waitFor()
    await page.getByText('Foto belum terverifikasi',{exact:true}).waitFor()
    await page.route('**/api/v1/garage/setup', async route => {
      if (route.request().method() === 'POST' && route.request().postDataJSON().action === 'commit') {
        const response = await route.fetch()
        assert.equal(response.status(),200)
        await route.abort()
      } else await route.continue()
    })
    await page.getByRole('button', { name:'Simpan motor' }).click()
    await page.getByText('Permintaan belum terkonfirmasi. Coba lagi.',{exact:true}).waitFor()
    await page.getByRole('button', {name:'Periksa hasil simpan'}).click()
    await page.waitForURL('**/garasi?ditambahkan=*')
    await page.getByRole('status').filter({hasText:'Fixture Skuter tersimpan.'}).waitFor()
    assert.equal(await picker.inputValue(),active)
    await page.getByText('Fixture Skuter · Belum diketahui',{exact:true}).waitFor()
    const committedId = new URL(page.url()).searchParams.get('ditambahkan')
    const legacy = await context.newPage()
    await legacy.goto(origin + '/#garage')
    await legacy.getByRole('heading', {name:'Fixture Skuter', exact:true}).waitFor()
    await legacy.getByText('Belum diketahui', {exact:true}).first().waitFor()
    await legacy.close()
    await page.getByRole('button', {name:'Catat pembacaan pertama', exact:true}).click()
    await page.getByLabel('Pembacaan odometer Fixture Skuter', {exact:true}).fill('0')
    await page.getByRole('button', {name:'Simpan pembacaan', exact:true}).click()
    await page.getByText('Fixture Skuter · 0 km',{exact:true}).waitFor()
    assert.equal(await db.odometerLog.count({where:{vehicleId:committedId,odometerValue:0,deltaKm:0}}),1)
    const manual = await context.newPage()
    await manual.goto(origin + wizard + '?asal=onboarding')
    await action(manual,'Fixture').click()
    await action(manual,'Cari model lain').click()
    await manual.getByLabel('Nama motor', {exact:true}).waitFor()
    await manual.goBack()
    await heading(manual,'Pilih model').waitFor()
    await manual.goForward()
    await manual.getByLabel('Nama motor', {exact:true}).waitFor()
    await action(manual,'Nanti saja').click()
    await manual.waitForURL('**/beranda')
    await manual.close()
    await picker.selectOption(committedId)
    const observer = await context.newPage()
    await observer.goto(origin + prefix + '/garasi')
    const otherPicker = observer.getByLabel('Kendaraan aktif')
    await otherPicker.selectOption(committedId)
    await page.bringToFront()
    const activeRow = page.getByRole('listitem').filter({hasText:'Fixture Skuter · 0 km'})
    const archive = activeRow.getByRole('button',{name:'Arsipkan motor',exact:true})
    await archive.click()
    await page.getByRole('dialog',{name:'Pilih motor pengganti'}).waitFor()
    await page.getByRole('button',{name:'Batal',exact:true}).click()
    assert.equal(await archive.evaluate(node=>node===document.activeElement),true)
    await archive.click()
    const archiveDialog = page.getByRole('dialog',{name:'Pilih motor pengganti'})
    for (const width of [320,390,768,1024,1440]) {
      await page.setViewportSize({width,height:844})
      assert.ok(await archiveDialog.evaluate(node=>node.getBoundingClientRect().right<=innerWidth))
    }
    await page.setViewportSize({width:390,height:844})
    await archiveDialog.getByLabel('Motor aktif pengganti').selectOption(active)
    await archiveDialog.getByRole('button',{name:'Arsipkan',exact:true}).click()
    await page.getByRole('status').filter({hasText:'Status motor diperbarui.'}).waitFor()
    assert.equal(await picker.inputValue(),active)
    await otherPicker.locator('option[value="'+committedId+'"]').waitFor({state:'detached'})
    await observer.close()
    await page.bringToFront()
    await page.getByLabel('Daftar Garasi').selectOption('all')
    const archivedRow = page.getByRole('listitem').filter({hasText:'Fixture Skuter · 0 km'})
    await archivedRow.getByText('Diarsipkan',{exact:true}).waitFor()
    await page.getByLabel('Daftar Garasi').selectOption('archived')
    await archivedRow.getByRole('button',{name:'Riwayat arsip',exact:true}).click()
    const history = page.getByRole('dialog',{name:'Riwayat arsip'})
    await history.getByText('Hanya baca. Pengingat berhenti.',{exact:true}).waitFor()
    await history.getByRole('button',{name:'Pulihkan motor',exact:true}).waitFor()
    await history.getByRole('button',{name:'Tutup',exact:true}).focus()
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.trim()),'Riwayat servis')
    await history.getByText('Riwayat odometer',{exact:true}).click()
    await history.getByText(/Manual · 0 km/).waitFor()
    await history.getByRole('button',{name:'Pulihkan motor',exact:true}).click()
    const restore = page.getByRole('dialog',{name:'Tinjau sebelum pulih'})
    await restore.getByLabel('Pembacaan saat ini',{exact:true}).fill('5')
    await restore.getByRole('button',{name:'Pulihkan',exact:true}).click()
    await page.getByText('Belum ada motor yang diarsipkan.',{exact:true}).waitFor()
    assert.equal(await picker.inputValue(),active)
    const restored = await db.vehicle.findUniqueOrThrow({where:{id:committedId}})
    assert.equal(restored.archivedAt,null)
    assert.equal(Number(restored.currentOdometer),5)
    assert.equal(await db.odometerLog.count({where:{vehicleId:committedId,source:'restore',deltaKm:0}}),1)
    console.log('PASS SC-03-06/07/08: batal dan fokus, pergantian aktif, silang tab, histori arsip dan pulihkan')
    console.log('PASS SC-02/03: layar terpisah, resume draf dua tab, konflik revisi, katalog berubah, Back/Forward, fallback manual, skip, reflow 320/390/768/1024/1440, keyboard dan pemulihan commit unknown')
  } finally {
    await context.close()
  }
}

;(async () => {
  const browser = await chromium.launch()
  try { await run(browser) }
  finally { await browser.close(); await db.$disconnect() }
})().catch(error => { console.error(error); process.exitCode = 1 })
