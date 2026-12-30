const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');
const { collections, variables } = require(process.cwd() + '/docs/handoff/Tokens.json');
const { text_styles } = require(process.cwd() + '/design/phase-6/frozen/Typography.json');

const origin = new URL(process.env.APP_URL).origin;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const url = origin + '/rider-preview';
const radio = (page, name) => page.getByRole('radio', { name, exact: true });
const canvas = (page, color) => page.waitForFunction(expected =>
  getComputedStyle(document.body).backgroundColor === expected, color);
const light = 'rgb(243, 245, 246)';
const dark = 'rgb(16, 25, 32)';

function contrast(first, second) {
  function luminance(hex) {
    const [r, g, b] = hex.match(/[0-9a-f]{2}/gi).map(channel => {
      const c = parseInt(channel, 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function checkTokens(page, mode) {
  const id = collections[0].modes.find(item => item.name === mode).id;
  const style = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    return Object.fromEntries([...css].filter(key => key.startsWith('--')).map(key => [key, css.getPropertyValue(key).trim()]));
  });
  for (const { name, values } of variables) {
    const key = '--' + name.replaceAll('/', '-').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
    const { value } = values[id];
    const expected = typeof value === 'number' ? value + 'px' :
      '#' + [value.r, value.g, value.b].map(c => Math.round(255 * c).toString(16).padStart(2, '0')).join('');
    assert.equal(style[key]?.toLowerCase(), expected, mode + ' ' + name);
  }
  const ratio = (a, b) => contrast(style['--' + a], style['--' + b]);
  const text = Math.min(
    ...['text-primary', 'text-secondary', 'brand-primary', 'status-warning', 'status-error', 'status-success']
      .flatMap(color => ['surface-canvas', 'surface-default'].map(surface => ratio(color, surface))),
    ratio('text-secondary', 'surface-selected'), ratio('text-on-primary', 'brand-primary'));
  const control = Math.min(...['focus-ring', 'border-control']
    .flatMap(color => ['surface-canvas', 'surface-default'].map(surface => ratio(color, surface))));
  console.log(mode, 'min contrast', { text, control });
  assert.ok(text >= 4.5 && control >= 3);
  const wordmark = await page.getByRole('img', { name: 'Motiva' }).evaluate(async logo => {
    const image = new Image();
    image.src = getComputedStyle(logo).backgroundImage.slice(5, -2);
    await image.decode();
    return (await fetch(image.src)).text();
  });
  assert.equal(wordmark, fs.readFileSync('brand/motiva-v2/wordmark-' + mode.toLowerCase() + '.svg', 'utf8'));
}

async function checkStorage(browser, page) {
  await radio(page.getByRole('group', { name: 'Tema aplikasi' }), 'Gelap').check();
  const other = await browser.newPage({ colorScheme: 'light' });
  await other.goto(url);
  await canvas(other, light);
  await other.evaluate(() => localStorage.setItem('motiva.rider.theme', 'bad-value'));
  await other.reload();
  await canvas(other, light);
  await other.emulateMedia({ colorScheme: 'dark' });
  await canvas(other, dark);
  await other.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  });
  await other.reload();
  await canvas(other, dark);
  await radio(other, 'Terang').check();
  await canvas(other, light);
  await other.getByRole('status').filter({ hasText: 'tab ini' }).waitFor();
  await other.close();
  await canvas(page, dark);
  for (const path of ['/', '/workshop']) {
    assert.equal((await page.goto(origin + path)).status(), 200);
    await page.getByLabel('Alamat email').waitFor();
    assert.equal(await page.locator('[data-rider-theme]').count(), 0);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--brand-primary')), '');
    await page.goBack();
    await canvas(page, dark);
  }
  console.log('PASS: profile isolation, invalid and blocked storage, legacy route separation and back');
}

async function checkType(page) {
  const metrics = await page.getByText('12.450 km', { exact: true }).evaluate(async element => {
    await document.fonts.ready;
    const css = getComputedStyle(element);
    const range = document.createRange();
    range.selectNodeContents(element);
    return {
      faces: [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family + ' ' + font.weight),
      width: range.getBoundingClientRect().width,
      style: [css.fontFamily, css.fontWeight, css.fontSize, css.lineHeight, css.fontVariantNumeric],
    };
  });
  for (const face of ['DM Sans 400', 'DM Sans 700', 'Barlow Semi Condensed 700']) {
    assert.ok(metrics.faces.some(item => item.replaceAll('"', '') === face), face);
  }
  assert.match(metrics.style[0], /^"Barlow Semi Condensed", "DM Sans"/);
  assert.deepEqual(metrics.style.slice(1), ['700', '44px', '50px', 'tabular-nums']);
  console.log('Odometer width (px)', metrics.width, 'vs frame 171842 (190 px)');
  assert.ok(Math.abs(metrics.width - 190) <= 1);
  for (const { name, style } of text_styles) {
    const key = '--' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const actual = await page.evaluate(token => {
      const sample = document.createElement('span');
      sample.style.font = 'var(' + token + ')';
      document.body.append(sample);
      const css = getComputedStyle(sample);
      const result = [css.fontFamily.split(',')[0].replaceAll('"', ''), css.fontSize, css.lineHeight, css.fontWeight];
      sample.remove();
      return result;
    }, key);
    assert.deepEqual(actual, [style.font_family, style.font_size + 'px', style.line_height.value + 'px',
      style.font_style === 'Bold' ? '700' : '400'], name);
  }
}

async function smoke(browser) {
  console.log('Chromium', browser.version());
  const context = await browser.newContext({ colorScheme: 'light', serviceWorkers: 'block' });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (/hydration|did not match/i.test(msg.text())) errors.push(msg.text()); });
  page.setDefaultTimeout(10000);
  assert.equal((await page.goto(url)).status(), 200, 'preview harus tersedia');
  await page.getByRole('heading', { name: 'Fondasi visual' }).waitFor();
  await canvas(page, light);
  await checkTokens(page, 'Light');
  await checkType(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await canvas(page, dark);
  await checkTokens(page, 'Dark');
  console.log('PASS: DS V2, Switchback, type and live OS changes');
  await page.locator('input[name="theme-app"]:enabled:checked').waitFor();
  await page.keyboard.press('Tab');
  assert.ok(await radio(page, 'Sistem').evaluate(el => el.matches(':focus-visible')));
  await page.keyboard.press('ArrowRight');
  await canvas(page, light);
  await page.reload();
  await canvas(page, light);
  await radio(page, 'Terang').waitFor();
  const tab = await context.newPage();
  await tab.goto(url);
  await radio(tab, 'Gelap').check();
  await canvas(page, dark);
  await page.emulateMedia({ colorScheme: 'light' });
  await canvas(page, dark);
  await radio(page, 'Sistem').check();
  await canvas(tab, light);
  await tab.close();
  console.log('PASS: keyboard, reload, tabs and explicit modes');

  const demo = page.getByRole('group', { name: 'Tema perekaman' });
  const toggle = page.getByText('Tema perekaman', { exact: true }).first();
  await toggle.click();
  await radio(demo, 'Gelap').check();
  await canvas(page, light);
  assert.equal(await demo.evaluate(el => getComputedStyle(el).colorScheme), 'dark');
  await toggle.click();
  await demo.waitFor({ state: 'hidden' });
  await toggle.click();
  assert.ok(await radio(demo, 'Ikuti aplikasi').isChecked());
  await radio(demo, 'Gelap').check();
  await page.reload();
  await canvas(page, light);
  await page.locator('input[name="theme-app"]:enabled:checked').waitFor();
  await toggle.click();
  assert.ok(await radio(demo, 'Ikuti aplikasi').isChecked());
  console.log('PASS: temporary recording override resets on close and reload');

  for (const [width, height] of [[320,568],[390,844],[568,320],[768,1024],[1024,768],[1440,900]]) {
    await page.setViewportSize({ width, height });
    for (const mode of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
      await canvas(page, mode === 'light' ? light : dark);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + ' overflow');
      assert.ok(await page.getByText('Odometer', { exact: true }).evaluate(el =>
        el.offsetHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1), width + ' odometer label wrapped');
      for (const target of await page.getByRole('radio').all()) {
        const box = await target.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44, width + ' target');
      }
      if (process.env.SCREENSHOTS) {
        await page.screenshot({ path: process.env.SCREENSHOTS + '/' + width + '-' + mode + '.png', fullPage: true });
      }
    }
  }
  await require('./components-smoke.cjs')(page);
  await checkStorage(browser, page);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      '\n### Fondasi rider\n- Chromium ' + browser.version() +
      ', 6 viewport × 2 tema, ' + variables.length + ' token, ' + text_styles.length + ' gaya teks.\n');
  }
  assert.deepEqual(errors, []);
  console.log('PASS: width, target and hydration checks for 6 viewports and 2 themes');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { await smoke(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
