const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../dist-beui');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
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
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
      await page.locator('.kefe-step-dot').nth(2).click();
      const toolbar = page.locator('#kefeFloatingToolbar');
      await page.waitForFunction(() => {
        const node = document.getElementById('kefeFloatingToolbar');
        return node?.classList.contains('is-screen-editing') && node.classList.contains('is-open') && getComputedStyle(node).display !== 'none';
      });
      const grip = toolbar.getByRole('button', { name: /Move toolbar/ });
      const dock = await toolbar.evaluate(node => {
        const preview = node.parentElement;
        const stage = preview?.querySelector('.kefe-stage');
        return { docked: node.classList.contains('is-preview-docked'), parent: preview?.classList.contains('kefe-preview') === true,
          gap: stage ? node.getBoundingClientRect().top - stage.getBoundingClientRect().bottom : Infinity };
      });
      assert.equal(dock.docked, true, 'toolbar starts docked');
      assert.equal(dock.parent, true, 'toolbar is mounted below the preview stage');
      assert.ok(dock.gap >= -2 && dock.gap <= 4, `toolbar touches the preview lower edge (measured gap: ${dock.gap}px)`);

      const box = await grip.boundingBox();
      assert.ok(box, 'drag grip is visible');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 34, box.y + box.height / 2 + 28, { steps: 5 });
      await page.mouse.up();
      await page.waitForFunction(() => document.getElementById('kefeFloatingToolbar')?.classList.contains('is-floating'));
      await grip.dblclick();
      await page.waitForFunction(() => {
        const node = document.getElementById('kefeFloatingToolbar');
        return node?.classList.contains('is-preview-docked') && node.parentElement?.classList.contains('kefe-preview');
      });

      await page.locator('[data-top-panel="settings"]').click();
      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await dialog.waitFor({ state: 'visible' });
      const toolbarSettings = dialog.locator('.shad-toolbar-settings');
      assert.equal(await toolbarSettings.isVisible(), true, 'Settings contains toolbar guidance');
      assert.match(await toolbarSettings.textContent(), /Drag the dotted grip/);
      const allowDrag = toolbarSettings.getByRole('switch', { name: 'Allow toolbar dragging' });
      const showLabels = toolbarSettings.getByRole('switch', { name: 'Show toolbar labels' });
      await allowDrag.click();
      await page.waitForFunction(() => document.querySelector('#kefeFloatingToolbar .kft-grip')?.disabled === true);
      await allowDrag.click();
      await page.waitForFunction(() => document.querySelector('#kefeFloatingToolbar .kft-grip')?.disabled === false);
      await showLabels.click();
      await page.waitForFunction(() => document.getElementById('kefeFloatingToolbar')?.classList.contains('kft-hide-labels'));
      await showLabels.click();
      await page.waitForFunction(() => !document.getElementById('kefeFloatingToolbar')?.classList.contains('kft-hide-labels'));
      await toolbarSettings.getByRole('button', { name: 'Reset toolbar position' }).click();
      await page.waitForFunction(() => document.getElementById('kefeFloatingToolbar')?.classList.contains('is-preview-docked'));
      await dialog.getByRole('button', { name: 'Close settings' }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.deepEqual(errors, [], `page errors at ${width}px`);
      await context.close();
    }
    console.log('PASS: toolbar dock position, pointer dragging, re-docking and Settings preferences on desktop and mobile Chromium');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
