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
    for (const width of [1440, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
      await page.waitForFunction(() => window.kefeSettingsPanelAdapter && document.querySelector('.kefe-step-header') && document.documentElement.classList.contains('kefe-ready'));

      assert.equal(await page.locator('.kefe-step-dot').count(), 6, 'six numbered workflow steps');
      assert.equal(await page.locator('[data-workspace-tablist]').isVisible(), false, 'the six-step flow is the only visible section navigator');
      assert.equal(await page.locator('[data-workspace-tablist] [role="tab"]').count(), 4, 'workspace tabs remain mounted as adapter backing controls');

      const expected = [
        ['Add your song', 'media', 'Media', 'media'],
        ['Check your lyrics', 'lyrics', 'Lyrics', 'lyric-sync'],
        ['Choose a lyric effect', 'style', 'Lyric Effects', 'lyric-effects'],
        ['Set the background', 'background', 'Background', 'background'],
        ['Add a visualiser', 'visualiser', 'Visualiser', 'background'],
        ['Export your video', 'export', 'Export', 'export'],
      ];
      for (let i = 0; i < expected.length; i++) {
        assert.equal(await page.locator('.kefe-step-title').textContent(), expected[i][0], 'step ' + (i + 1) + ' title');
        assert.equal(await page.locator('.kefe-step-count').textContent(), 'Step ' + (i + 1) + ' of 6');
        assert.equal(await page.locator('.kefe-step-dot').nth(i).getAttribute('aria-current'), 'step', 'current step is announced');
        assert.equal(await page.locator('html').getAttribute('data-kefe-step'), expected[i][1]);
        assert.equal((await page.locator('.kefe-step-dot .kefe-step-label').nth(i).textContent()).trim(), expected[i][2], 'step label ' + (i + 1));
        assert.equal(await page.locator('#kefe-subpanel-' + expected[i][3]).isVisible(), true, 'step ' + (i + 1) + ' opens its original panel');
        if (i < expected.length - 1) {
          assert.equal(await page.locator('.kefe-step-next').isVisible(), true);
          await page.locator('.kefe-step-next').click();
        }
      }

      assert.equal(await page.locator('.kefe-step-next').isVisible(), false, 'Export is the final step');
      assert.equal(await page.locator('.kefe-step-back').isVisible(), true, 'Back remains available from Export');
      assert.equal(await page.locator('#kefe-subpanel-export').isVisible(), true, 'Export section is active');

      await page.locator('.kefe-step-back').click();
      await page.waitForFunction(() => document.querySelector('html')?.dataset.kefeStep === 'visualiser');
      assert.equal(await page.locator('[data-kefe-slot="visualisers"]').isVisible(), true, 'visualiser settings are visible on step five');
      assert.equal(await page.locator('[data-kefe-slot="background"] .shad-upload-wrap').isVisible(), false, 'background video upload is hidden on step five');
      await page.waitForFunction(() => {
        const slides = [...document.querySelectorAll('.kbc-slide')].filter(node => node.offsetParent);
        return slides.length > 0 && slides.every(node => node.dataset.kind === 'Visualiser');
      });

      await page.locator('.kefe-step-back').click();
      await page.waitForFunction(() => document.querySelector('html')?.dataset.kefeStep === 'background');
      assert.equal(await page.locator('[data-kefe-slot="visualisers"]').isVisible(), false, 'visualiser settings are hidden on step four');
      await page.waitForFunction(() => {
        const slides = [...document.querySelectorAll('.kbc-slide')].filter(node => node.offsetParent);
        return slides.length > 0 && slides.every(node => node.dataset.kind === 'Background');
      });

      if (width <= 760) {
        const preview = page.locator('.kefe-step-preview');
        assert.equal(await preview.isVisible(), true, 'preview sizing control is available on phones');
        await preview.click();
        assert.equal(await preview.getAttribute('aria-pressed'), 'true', 'preview can expand');
        assert.equal(await preview.isVisible(), true, 'preview control remains available after expanding');
        await preview.click();
        assert.equal(await preview.getAttribute('aria-pressed'), 'false', 'preview can return to compact size');
      } else {
        assert.equal(await page.locator('.kefe-step-preview').isVisible(), false, 'preview sizing control is reserved for compact layouts');
        const progress = await page.locator('.kefe-step-progress').boundingBox();
        assert.ok(progress.x >= 0 && progress.x + progress.width <= width + 1, 'desktop step labels fit the viewport');
      }

      // Step buttons support direct navigation and keyboard activation.
      await page.locator('.kefe-step-dot').nth(2).focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('html')?.dataset.kefeStep === 'style');
      await page.evaluate(() => window.kefeSettingsPanelAdapter.activateSection('export'));
      await page.waitForFunction(() => document.querySelector('html')?.dataset.kefeStep === 'export', null, { timeout: 3000 });
      const navBox = await page.locator('.kefe-step-nav').boundingBox();
      assert.ok(navBox.x >= 0 && navBox.x + navBox.width <= width + 1, 'step navigation fits the viewport');
      assert.deepEqual(errors, [], `no page errors at ${width}px`);
      await context.close();
    }
    console.log('PASS: six-step editor flow, desktop/mobile layout, direct and keyboard navigation, background/visualiser separation, preview sizing and adapter routing');
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
