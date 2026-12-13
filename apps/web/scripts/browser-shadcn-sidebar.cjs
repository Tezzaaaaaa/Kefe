const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../dist-beui');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
(async () => {
  let browser;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) });
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
      await page.waitForSelector('.kefe-sidebar-bottom[data-shadcn-hydrated="true"]');
      // The hydrated account entry must exist in the DOM at every width; whether
      // it is visible is width-specific (the rail-only visibility assertions
      // below), since the local profile entry is hidden outside the rail.
      await page.waitForSelector('#kefeSidebarUser .kefe-account-trigger', { state: 'attached' });
      assert.ok(await page.locator('#kefeCanvas').count(), 'the editor loads without an account');
      const rail = await page.evaluate(() => matchMedia('(min-width:1000px) and (min-height:540px)').matches);
      assert.equal(rail, width >= 1000);
      const user = await page.locator('#kefeSidebarUser').evaluate(node => ({ display: getComputedStyle(node).display, rect: node.getBoundingClientRect().toJSON() }));
      assert.equal(user.display !== 'none', rail, 'local profile entry only appears in the rail');
      if (rail) {
        const layout = await page.evaluate(() => {
          const editor = document.querySelector('.kefe-editor');
          const sidebar = document.querySelector('.kefe-sidebar');
          const work = document.querySelector('.kefe-work');
          const editing = document.querySelector('.kefe-editing');
          const preview = document.querySelector('.kefe-preview');
          return { columns: getComputedStyle(editor).gridTemplateColumns.split(' ').length, sidebarPosition: getComputedStyle(sidebar).position, sidebarHeight: sidebar.getBoundingClientRect().height, work: work.getBoundingClientRect().toJSON(), editing: editing.getBoundingClientRect().toJSON(), previewPosition: getComputedStyle(preview).position };
        });
        assert.equal(layout.columns, 3, `wide editor has rail, preview and settings columns: ${JSON.stringify(layout)}`);
        assert.equal(layout.sidebarPosition, 'sticky');
        assert.ok(layout.sidebarHeight >= 800);
        assert.ok(layout.editing.x > layout.work.x);
        assert.notEqual(layout.previewPosition, 'sticky', 'preview stays in normal page flow');
        assert.ok(user.rect.width > 0);
      }
      await page.locator('[data-top-panel="settings"]').click();
      const settings = page.locator('[role="dialog"]');
      await settings.waitFor();
      assert.equal(await settings.locator('[data-slot="accordion-trigger"]').count(), 7, 'account entry does not add an eighth settings accordion');
      await settings.getByRole('button', { name: 'Sign in' }).click();
      await page.locator('[role="dialog"] h2, [role="dialog"] [data-slot="dialog-title"]').filter({ hasText: 'Sign in to KEFE' }).waitFor();
      assert.ok(await page.locator('#kefeAccountEmail').isVisible(), 'account access is available through Settings at every width');
      assert.ok(await page.locator('#kefeCanvas').count(), 'account sign-in never gates or replaces the editor');
      assert.deepEqual(errors, [], `no browser errors at ${width}px`);
      await context.close();
    }
    console.log('PASS: desktop shadcn sidebar rail, responsive local account entry and optional sign-in dialog');
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
