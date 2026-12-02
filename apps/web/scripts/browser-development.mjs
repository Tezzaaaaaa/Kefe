import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

let vite, browser;
try {
  vite = await createServer({
    configFile: fileURLToPath(new URL('../beui.vite.config.ts', import.meta.url)),
    server: { port: 0, open: false }, logLevel: 'error',
  });
  await vite.listen();
  browser = await chromium.launch({ headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
  });
  const context = await browser.newContext(); // Do not block workers: verify the actual dev guard.
  await context.route('https://**/*', route => route.abort());
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const route of ['/', '/editor.html']) {
    await page.goto(`http://localhost:${vite.httpServer.address().port}${route}`);
    await page.waitForFunction(() => window.kefeProjectAutosave && document.documentElement.classList.contains('kefe-ready'));
    await page.evaluate(() => window.kefeProjectAutosave.ready);
    assert.equal(await page.evaluate(() => window.KEFE_DEV), true);
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    assert.equal(await page.locator('#kefeAutoSync').count(), 1, 'classic auto-sync script executes without ESM helper errors');
    assert.equal(await page.locator('#lyricsInput[data-shadcn-hydrated="true"]').count(), 1, 'source React bridges mount');
    for (const id of ['emerald-silk', 'filament', 'prismatic-halo']) {
      assert.ok(await page.locator(`.kefe-vis-tabs [data-visualiser="${id}"]`).count());
    }
    assert.deepEqual(errors, [], 'source development must boot without runtime errors');
  }
  console.log('PASS: real source development boot, classic scripts, React bridges and disabled service worker');
} finally {
  await browser?.close();
  await vite?.close();
}
