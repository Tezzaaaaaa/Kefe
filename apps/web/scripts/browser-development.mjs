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
    assert.equal(await page.evaluate(() => window.KEFE_DEV), true);
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    if (route === '/') {
      await page.waitForFunction(() => window.chroma?.renderer?.ready && window.chroma?.audio);
      assert.equal(await page.locator('#chromaCanvas').count(), 1, 'CHROMA source renderer mounts at the visualiser root');
      assert.equal(await page.evaluate(() => window.chroma.renderer.frames.length), 60, 'all reference GIF frames are decoded');
      assert.equal(await page.evaluate(() => window.chroma.renderer.duration), 2400, 'the original reference loop duration is retained');
      assert.equal(await page.locator('#frequencyGraph i').count(), 32, 'CHROMA input monitor is live');
    } else {
      await page.waitForFunction(() => window.kefeProjectAutosave && document.documentElement.classList.contains('kefe-ready'));
      await page.evaluate(() => window.kefeProjectAutosave.ready);
      await page.waitForSelector('#lyricsInput[data-shadcn-hydrated="true"]', { state: 'attached', timeout: 30000 });
      assert.equal(await page.locator('#kefeAutoSync').count(), 1, 'classic auto-sync script executes without ESM helper errors');
      assert.equal(await page.locator('#lyricsInput[data-shadcn-hydrated="true"]').count(), 1, 'source React bridges mount');
      await page.waitForFunction(() => window.kefeChroma?.getState().frames === 60 && window.kefeChroma?.getState().duration === 2400);
      assert.equal(await page.locator('.kv-card[data-visualiser="chroma"]').count(), 1, 'Chromatic Orb joins the editor gallery');
      for (const id of ['lattice-drive', 'chroma', 'prismatic-orb', 'chrome-tiles', 'kaleido-tunnel', 'caustic-waves', 'cobalt-bloom']) {
        assert.ok(await page.locator(`.kefe-vis-tabs [data-visualiser="${id}"]`).count());
      }
      await page.getByRole('button', { name: 'Step 5: Visualiser', exact: true }).click();
      const chromaChoice = page.getByRole('button', { name: /Visualiser: Chromatic Orb/ });
      await chromaChoice.waitFor({ state: 'visible' });
      await chromaChoice.click();
      await page.waitForFunction(() => window.kefeChroma.getState().enabled && window.kefeChroma.getState().active && window.kefeChroma.isReady());
      assert.notEqual(await page.evaluate(() => getComputedStyle(window.kefeChroma.canvas()).display), 'none', 'Chromatic Orb renders in the editor preview');
    }
    assert.deepEqual(errors, [], 'source development must boot without runtime errors');
  }
  console.log('PASS: real source development boot, classic scripts, React bridges and disabled service worker');
} finally {
  await browser?.close();
  await vite?.close();
}
