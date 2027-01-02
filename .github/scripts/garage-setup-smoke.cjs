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

async function signIn(page, email = 'garage-rider-fixture@example.test') {
  await page.goto(origin + '/')
  await page.getByLabel('Alamat email').fill(email)
  await page.getByRole('button', { name: 'Kirim kode OTP' }).click()
  await page.locator('.hint b').waitFor()
  await page.getByLabel('Kode OTP').fill(await page.locator('.hint b').textContent())
  await page.getByRole('button', { name: 'Verifikasi dan masuk' }).click()
  await page.getByRole('button', { name: 'Perbarui Odometer' }).waitFor()
}

const heading = (page, title) => page.getByRole('heading', { name:title, exact:true })
const action = (page, name) => page.getByRole('button', { name, exact:true })

async function checkLifecycleSession(page, userId) {
  const otherOwner = await db.user.findUniqueOrThrow({where:{email:'shell-rider-b@example.test'}})
  assert.notEqual(otherOwner.id, userId)
  const archivedAt = new Date(Date.now() - 60_000)
  const otherVehicle = await db.vehicle.create({data:{
    userId:otherOwner.id, nickname:'Motor privat fixture', brand:'Fixture', model:'Privat', archivedAt,
  }})
  const foreignApi = origin + '/api/v1/vehicles/' + otherVehicle.id + '/lifecycle'
  const checkDenial = async route => {
    const response = await route.fetch()
    assert.equal(response.status(), 404)
    const body = await response.json()
    assert.equal(body.success, false)
    assert.equal(body.data, undefined)
    assert.equal(JSON.stringify(body).includes(otherVehicle.nickname), false)
    await route.fulfill({response})
  }
  await page.route(foreignApi, checkDenial)
  for (const screen of ['arsip', 'pulihkan']) {
    const read = page.waitForResponse(response => response.url() === foreignApi && response.request().method() === 'GET')
    await page.goto(origin + prefix + '/garasi/' + otherVehicle.id + '/' + screen)
    const denied = await read
    assert.equal(denied.status(), 404)
    await page.getByRole('alert').filter({hasText:'Motor tidak tersedia atau tidak dapat diakses.'}).waitFor()
    assert.equal(await page.getByText(otherVehicle.nickname, {exact:true}).count(), 0)
    assert.equal(await page.locator('[data-garage-lifecycle] form').count(), 0)
  }
  await page.unroute(foreignApi, checkDenial)
  assert.deepEqual(await db.vehicle.findUniqueOrThrow({where:{id:otherVehicle.id}}), otherVehicle)

  const vehicle = await db.vehicle.create({data:{
    userId, nickname:'Motor sesi fixture', brand:'Fixture', model:'Rantai', archivedAt, currentOdometer:8720,
  }})
  await db.serviceRecord.create({data:{
    vehicleId:vehicle.id, odometerAtService:8000, serviceDate:new Date(Date.now() - 86_400_000),
    items:{create:{componentNameSnapshot:'rantai', action:'adjust'}},
  }})
  const reviewUrl = origin + prefix + '/garasi/' + vehicle.id + '/pulihkan'
  const lifecycleApi = origin + '/api/v1/vehicles/' + vehicle.id + '/lifecycle'
  const readReview = () => page.waitForResponse(response =>
    response.url() === lifecycleApi && response.request().method() === 'GET')
  let submissions = 0
  page.on('request', request => {
    if (request.url() === lifecycleApi && request.method() === 'POST') submissions++
  })
  const initialRead = readReview()
  await page.goto(reviewUrl)
  const review = await initialRead
  assert.equal(review.status(), 200)
  const reading = page.getByLabel('Pembacaan saat ini', {exact:true})
  await page.getByText('Setel rantai', {exact:true}).locator('..').getByText('8.000 km', {exact:true}).waitFor()
  await reading.fill('8820')

  // Expire only this fixture session after the browser has rendered its review.
  const authorization = review.request().headers().authorization
  const { sid } = JSON.parse(Buffer.from(authorization.split('.')[1], 'base64url').toString())
  const expired = await db.authSession.updateMany({
    where:{id:sid, userId}, data:{expiresAt:new Date(Date.now() - 1000)},
  })
  assert.equal(expired.count, 1)
  const submit = page.waitForResponse(response => response.url() === lifecycleApi && response.request().method() === 'POST')
  await action(page, 'Pulihkan').click()
  assert.equal((await submit).status(), 401)
  await page.getByRole('status').filter({hasText:'Belum ada sesi aktif.'}).waitFor()
  assert.equal(await reading.count(), 0)
  assert.deepEqual(await db.vehicle.findUniqueOrThrow({where:{id:vehicle.id}}), vehicle)

  // Use a fresh synthetic OTP destination on the same account to avoid its resend cooldown.
  const email = 'garage-renewed-fixture@example.test'
  await db.user.update({where:{id:userId}, data:{email}})
  await signIn(page, email)
  const renewedRead = readReview()
  await page.goto(reviewUrl)
  assert.equal((await renewedRead).status(), 200)
  await reading.waitFor()
  assert.equal(await reading.inputValue(), '')
  assert.equal(await action(page, 'Periksa hasil simpan').count(), 0)
  assert.equal(submissions, 1)
  assert.deepEqual(await db.vehicle.findUniqueOrThrow({where:{id:vehicle.id}}), vehicle)
  assert.equal(await db.odometerLog.count({where:{vehicleId:vehicle.id, source:'restore'}}), 0)
  console.log('PASS E-08j: akun lain ditolak tanpa bocor; sesi kedaluwarsa tidak menulis, masuk ulang wajib meninjau')
}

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
  const owner = await db.user.update({ where: { email: 'shell-rider-a@example.test' },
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
    const archive = activeRow.getByRole('link',{name:'Arsipkan motor',exact:true})
    const revisionBefore = (await db.vehicle.findUniqueOrThrow({where:{id:committedId}})).lifecycleRevision
    async function screen(title) {
      await heading(page,title).waitFor()
      assert.equal(await page.getByRole('dialog').count(),0)
    }
    async function checkLayout(title) {
      await screen(title)
      for (const width of [320,390,768,1024,1440]) {
        await page.setViewportSize({width,height:844})
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
      await page.setViewportSize({width:390,height:844})
    }
    await archive.click()
    await checkLayout('Arsipkan motor?')
    await action(page,'Batal').locator('span').evaluate(label => {
      const actual = getComputedStyle(label).color
      label.style.color = 'var(--status-error)'
      const expected = getComputedStyle(label).color
      label.style.removeProperty('color')
      if (actual !== expected) throw new Error('Tombol Batal arsip tidak menggunakan warna error DS V2')
    })
    await action(page,'Pilih motor pengganti').click()
    await screen('Pilih motor pengganti')
    await page.goBack()
    await screen('Arsipkan motor?')
    await page.goForward()
    await screen('Pilih motor pengganti')
    await action(page,'Batal').click()
    await archive.waitFor()
    await page.waitForFunction(id=>document.activeElement?.id==='arsip-'+id,committedId)
    assert.equal((await db.vehicle.findUniqueOrThrow({where:{id:committedId}})).lifecycleRevision,revisionBefore)
    await archive.click()
    await action(page,'Pilih motor pengganti').waitFor()
    await db.vehicle.update({where:{id:committedId},data:{nickname:'Fixture Skuter'}})
    await action(page,'Pilih motor pengganti').click()
    await screen('Pilih motor pengganti')
    await page.getByRole('alert').filter({hasText:'data motor berubah'}).waitFor()
    assert.equal(await action(page,'Arsipkan').count(),0)
    await action(page,'Tinjau ulang arsip').click()
    await action(page,'Pilih motor pengganti').click()
    await screen('Pilih motor pengganti')
    await page.reload()
    await screen('Pilih motor pengganti')
    await page.getByLabel('Motor aktif pengganti').selectOption(active)
    await action(page,'Arsipkan').click()
    await page.getByRole('status').filter({hasText:'Fixture Skuter diarsipkan.'}).waitFor()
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
    await history.getByRole('link',{name:'Pulihkan motor',exact:true}).waitFor()
    await history.getByRole('button',{name:'Tutup',exact:true}).focus()
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(()=>document.activeElement?.textContent?.trim()),'Riwayat servis')
    await history.getByText('Riwayat odometer',{exact:true}).click()
    await history.getByText(/Manual · 0 km/).waitFor()
    const restoreLink = history.getByRole('link',{name:'Pulihkan motor',exact:true})
    await restoreLink.click()
    await checkLayout('Tinjau sebelum pulih')
    const reading = page.getByLabel('Pembacaan saat ini',{exact:true})
    assert.equal(await reading.inputValue(),'')
    await reading.fill('5')
    await action(page,'Batal').click()
    await restoreLink.waitFor()
    await restoreLink.click()
    await screen('Tinjau sebelum pulih')
    assert.equal(await reading.inputValue(),'')
    const restoreUrl = page.url()
    const attempts = []
    await page.route('**/api/v1/vehicles/'+committedId+'/lifecycle', async route => {
      if (route.request().method() !== 'POST') return route.continue()
      attempts.push({key:route.request().headers()['idempotency-key'],body:route.request().postDataJSON()})
      if (attempts.length === 1) {
        const response = await route.fetch()
        assert.equal(response.status(),200)
        await route.abort()
      } else await route.continue()
    })
    await reading.fill('5')
    await action(page,'Pulihkan').click()
    await action(page,'Periksa hasil simpan').click()
    await page.getByRole('status').filter({hasText:'Fixture Skuter dipulihkan.'}).waitFor()
    assert.equal(attempts.length,2)
    assert.deepEqual(attempts[0],attempts[1])
    assert.equal(await picker.inputValue(),active)
    await action(page,'Jadikan motor aktif').waitFor()
    const reloaded = await context.newPage()
    await reloaded.goto(restoreUrl)
    await reloaded.getByText('Motor saat ini tersedia.',{exact:false}).waitFor()
    assert.equal(await action(reloaded,'Pulihkan').count(),0)
    await reloaded.goto(origin+prefix+'/garasi/00000000-0000-0000-0000-000000000001/pulihkan')
    await reloaded.getByRole('alert').filter({hasText:'Motor tidak tersedia'}).waitFor()
    await reloaded.close()
    const restored = await db.vehicle.findUniqueOrThrow({where:{id:committedId}})
    assert.equal(restored.archivedAt,null)
    assert.equal(Number(restored.currentOdometer),5)
    assert.equal(await db.odometerLog.count({where:{vehicleId:committedId,source:'restore',deltaKm:0}}),1)
    console.log('PASS SC-03-06/07/08: layar terpisah, Back/Forward, reload, batal dan fokus, pergantian aktif lintas tab, histori dan pemulihan respons')
    console.log('PASS SC-02/03: layar terpisah, resume draf dua tab, konflik revisi, katalog berubah, Back/Forward, fallback manual, skip, reflow 320/390/768/1024/1440, keyboard dan pemulihan commit unknown')
    await checkLifecycleSession(page, owner.id)
  } finally {
    await context.close()
  }
}

;(async () => {
  const browser = await chromium.launch()
  try { await run(browser) }
  finally { await browser.close(); await db.$disconnect() }
})().catch(error => { console.error(error); process.exitCode = 1 })
