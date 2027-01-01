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

async function keyboard(page) {
  await page.getByRole('heading', { name: 'Tambah motor' }).evaluate(heading => {
    heading.tabIndex = -1
    heading.focus()
  })
  async function check() {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const clear = await page.evaluate(() => {
      const focused = document.activeElement
      const rect = focused.getBoundingClientRect()
      const nav = document.querySelector('nav[aria-label="Navigasi utama"]')
      return getComputedStyle(nav).position !== 'fixed' || nav.contains(focused) ||
        (rect.top >= 0 && rect.bottom <= nav.getBoundingClientRect().top + 1)
    })
    assert.equal(clear, true, 'keyboard focus must be visible')
  }
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); await check() }
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Shift+Tab'); await check() }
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
    await page.getByLabel('Merek', { exact:true }).selectOption('Fixture')
    await page.getByLabel('Model', { exact:true }).selectOption({label:'Skuter'})
    await page.getByLabel('Tahun produksi', { exact:true }).selectOption('2024')
    await page.getByLabel('Varian', { exact:true }).selectOption(entries[1].id)
    await page.getByLabel('Tahun produksi', { exact:true }).selectOption('2025')
    assert.equal(await page.getByLabel('Varian', { exact:true }).inputValue(),'')
    await page.getByLabel('Varian', { exact:true }).selectOption(entries[2].id)
    await page.getByRole('button', { name:'Simpan draf' }).click()
    await page.getByText('Draf tersimpan.', {exact:false}).waitFor()

    const second = await context.newPage()
    await second.goto(origin + wizard + '?asal=onboarding')
    await second.getByRole('button', { name:'Lanjutkan draf' }).click()
    assert.equal(await second.getByLabel('Varian', { exact:true }).inputValue(),entries[2].id)
    await second.getByRole('button', { name:'Nanti saja' }).click()
    await second.waitForURL('**/beranda')
    await second.close()

    for (const width of [320,390,768,1024,1440]) {
      await page.setViewportSize({width,height:844})
      const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth,window.innerWidth])
      assert.ok(dimensions[0] <= dimensions[1], 'layout at width '+width)
    }
    await page.setViewportSize({width:390,height:844})
    await keyboard(page)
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
    console.log('PASS SC-02/03: katalog, draf dua tab, skip, reflow 320/390/768/1024/1440, keyboard dan pemulihan commit unknown')
  } finally {
    await context.close()
  }
}

;(async () => {
  const browser = await chromium.launch()
  try { await run(browser) }
  finally { await browser.close(); await db.$disconnect() }
})().catch(error => { console.error(error); process.exitCode = 1 })
