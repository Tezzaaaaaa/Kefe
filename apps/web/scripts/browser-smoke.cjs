/* Semantic baseline for the current editor. Component behavior, export and
   persistence are covered by browser-shadcn-* and browser-review.cjs. Avoid
   asserting retired sidebar layouts or internal React/icon wrapper structure. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../dist-beui');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://test').pathname);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
(async () => {
  let browser;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) });
    for (const width of [1440, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      await context.route('https://**/*', route => route.abort());
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
      await page.waitForFunction(() => document.documentElement.classList.contains('kefe-ready') && window.kefeProjectAutosave);
      await page.evaluate(() => window.kefeProjectAutosave.ready);
      assert.equal(await page.locator('#kefeFloatingToolbar').count(), 1);
      assert.equal(await page.locator('.kefe-panel[data-panel-view]').count(), 6);
      const actions = ['[data-editor-tab]', '[data-top-panel="settings"]', '#kefeResetButton', '#kefeSaveButton', '#kefeThemeToggle'];
      for (const selector of actions) {
        const control = page.locator(`.kefe-sidebar ${selector}`);
        assert.equal(await control.count(), 1, `${selector} exists once`);
        const box = await control.boundingBox();
        assert.ok(box && box.width > 0 && box.x >= 0 && box.x + box.width <= width + 1, `${selector} fits ${width}px`);
      }
      if (width <= 760) {
        await page.locator('.kefe-step-header').waitFor({ state: 'visible' });
        assert.equal(await page.locator('[data-workspace-tablist]').isVisible(), false);
        assert.equal(await page.locator('.kefe-step-dot').count(), 6);
        assert.equal(await page.locator('.kefe-step-title').textContent(), 'Add your song');
      } else {
        await page.locator('.kefe-step-header').waitFor({ state: 'visible' });
        assert.equal(await page.locator('[data-workspace-tablist]').isVisible(), false);
        assert.equal(await page.locator('.kefe-step-dot').count(), 6);
        assert.deepEqual((await page.locator('.kefe-step-dot .kefe-step-label').allTextContents()).map(value => value.trim()), ['Media', 'Lyrics', 'Effects', 'Background', 'Visualiser', 'Export']);
        assert.equal(await page.locator('.kefe-step-title').textContent(), 'Add your song');
        assert.equal(await page.locator('.kefe-workspace[data-group]:visible').count(), 1);
      }
      await page.locator('#kefeThemeToggle').click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'day');
      await page.locator('#kefeThemeToggle').click();
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'night');
      await page.locator('[data-top-panel="settings"]').click();
      const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
      await settings.waitFor({ state: 'visible' });
      assert.equal(await settings.locator('a[href="https://github.com/Tezzaaaaaa/Kefe"]').count(), 1);
      await page.keyboard.press('Escape');
      await settings.waitFor({ state: 'hidden' });
      if (process.env.KEFE_SCREENSHOT_DIR) {
        fs.mkdirSync(process.env.KEFE_SCREENSHOT_DIR, { recursive: true });
        await page.screenshot({ path: path.join(process.env.KEFE_SCREENSHOT_DIR, `editor-${width}.png`), animations: 'disabled' });
      }
      assert.deepEqual(errors, [], `no uncaught errors at ${width}px`);
      await context.close();
    }
    console.log('PASS: editor baseline, unique controls, six-step desktop/mobile workflow, theme and settings');
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
