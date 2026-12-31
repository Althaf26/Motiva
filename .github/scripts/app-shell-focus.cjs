const assert = require('node:assert/strict');

module.exports = async function checkAppShellFocus(page) {
  const controls = [
    page.getByRole('combobox', { name: 'Kendaraan aktif' }),
    page.getByRole('link', { name: 'Semua pengingat' }),
    page.locator('main').getByRole('link', { name: 'Profil', exact: true }),
    page.getByRole('link', { name: 'Status sesi' }),
    page.getByRole('button', { name: 'Keluar', exact: true }),
  ];
  const cases = [[320, 568, 'light', false], [568, 320, 'dark', false], [320, 330, 'dark', true]];
  try {
    for (const [width, height, colorScheme, enlarged] of cases) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      const typography = enlarged ? await page.addStyleTag({ content:
        'html{font-size:200%!important} *{letter-spacing:.12em!important;word-spacing:.16em!important;line-height:1.5!important}',
      }) : null;
      try {
        const nav = page.getByRole('navigation', { name: 'Navigasi utama' });
        for (const key of ['Tab', 'Shift+Tab']) {
          const checked = new Set();
          await nav.getByRole('link', { name: 'Garasi', exact: true }).focus();
          for (let i = 0; i < 24 && checked.size < controls.length; i++) {
            await page.keyboard.press(key);
            for (const [index, control] of controls.entries()) {
              if (!(await control.evaluate(element => document.activeElement === element))) continue;
              const { top, bottom, visible } = await control.evaluate(element => {
                const box = element.getBoundingClientRect();
                return { top: box.top, bottom: box.bottom, visible: element.matches(':focus-visible') };
              });
              const navTop = (await nav.boundingBox()).y;
              assert.ok(visible && top >= 0 && bottom <= navTop + 0.5,
                `${width}×${height} ${key}: control ${index + 1} at ${top}–${bottom}, navigation starts at ${navTop}`);
              checked.add(index);
            }
          }
          assert.equal(checked.size, controls.length, `${width}×${height} ${key}: controls traversed`);
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (process.env.SCREENSHOTS) {
          await page.screenshot({ path: `${process.env.SCREENSHOTS}/focus-${width}x${height}.png` });
        }
        console.log(`PASS: ${width}×${height}${enlarged ? ', 200% text' : ''}, Tab and Shift+Tab across five shell controls`);
      } finally {
        await typography?.evaluate(style => style.remove());
      }
    }
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: 'light' });
  }
};
