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
    for (const viewport of [{ width: 360, height: 780 }, { width: 390, height: 844 }, { width: 760, height: 844 }, { width: 844, height: 390 }, { width: 768, height: 900 }, { width: 1440, height: 900 }]) {
      const context = await browser.newContext({ viewport, serviceWorkers: 'block', ...(viewport.height <= 520 ? { hasTouch: true } : {}) });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
      await page.locator('.kefe-step-header').waitFor({ state: 'visible' });
      const metrics = await page.evaluate(() => {
        const box = selector => {
          const node = document.querySelector(selector);
          if (!node) return null;
          const rect = node.getBoundingClientRect();
          return { width: rect.width, height: rect.height };
        };
        return {
          preview: box('.kefe-preview'),
          timeline: box('.kefe-timeline'),
          play: box('#playButton'),
          volume: box('#kefeMuteToggle'),
          step: box('.kefe-step-dot'),
          next: box('.kefe-step-next'),
          previewToken: getComputedStyle(document.documentElement).getPropertyValue('--lk-preview-h').trim(),
          docWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          viewportWidth: innerWidth
        };
      });
      assert.ok(metrics.preview && metrics.timeline && metrics.play && metrics.volume && metrics.step && metrics.next, 'editor frame controls are mounted');
      assert.ok(metrics.docWidth <= viewport.width + 1 && metrics.bodyWidth <= viewport.width + 1, `no horizontal overflow at ${viewport.width}px`);
      if (viewport.width <= 760) {
        assert.ok(metrics.preview.height >= viewport.height * 0.30, `mobile preview retains the upper-half workspace share at ${viewport.width}px: ${metrics.preview.height}px`);
        assert.ok(metrics.play.height >= 36 && metrics.volume.height >= 36, 'mobile playback controls remain easy to tap');
        assert.ok(metrics.step.height >= 40 && metrics.next.height >= 40, 'mobile step navigation retains usable touch targets');
      }
      for (let step = 0; step < 6; step++) {
        await page.locator(`.kefe-step-dot[data-step="${step}"]`).click();
        await page.waitForFunction(value => document.documentElement.dataset.kefeStep === value, ['media','lyrics','style','background','visualiser','export'][step]);
        assert.ok(await page.locator('.kefe-step-nav').isVisible(), `step navigation remains visible at step ${step + 1}`);
        if (viewport.width <= 760 || viewport.height <= 520) {
          const heading = await page.evaluate(() => {
            const selectors = ['.kefe-step-count', '.kefe-step-title', '.kefe-step-hint'];
            const nodes = selectors.map(selector => document.querySelector(selector));
            return nodes.map(node => {
              const rect = node.getBoundingClientRect();
              return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, display: getComputedStyle(node).display };
            });
          });
          assert.ok(heading.every(item => item.width > 0 && item.display !== 'none'), `all three heading fields remain visible at step ${step + 1}`);
          const centers = heading.map(item => (item.top + item.bottom) / 2);
          assert.ok(Math.max(...centers) - Math.min(...centers) <= 4, `step count, title and hint share one horizontal line at step ${step + 1}: ${JSON.stringify(heading)}`);
          assert.ok(heading[1].left >= heading[0].right && heading[2].left >= heading[1].right, `heading fields remain in count-title-hint order at step ${step + 1}`);
        }
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(width <= viewport.width + 1, `no horizontal overflow in step ${step + 1} at ${viewport.width}px`);
      }
      assert.deepEqual(errors, [], `no browser errors at ${viewport.width}px`);
      await context.close();
    }
    console.log('PASS: compact responsive layout, mobile preview share, touch targets, all six steps and horizontal containment');
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
