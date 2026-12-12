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
  const page = await context.newPage(), errors = [], failedRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith(`http://localhost:${vite.httpServer.address().port}/`) && response.status() >= 400) {
      failedRequests.push(`${response.status()} ${response.url()}`);
    }
  });
  for (const route of ['/editor.html']) {
    await page.goto(`http://localhost:${vite.httpServer.address().port}${route}`);
    assert.equal(await page.evaluate(() => window.KEFE_DEV), true);
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
      await page.waitForFunction(() => window.kefeProjectAutosave && document.documentElement.classList.contains('kefe-ready'));
      await page.evaluate(() => window.kefeProjectAutosave.ready);
      try {
        await page.waitForSelector('#lyricsInput[data-shadcn-hydrated="true"]', { state: 'attached', timeout: 30000 });
      } catch (error) {
        console.error('Development boot diagnostics:', JSON.stringify({
          errors, failedRequests,
          document: await page.evaluate(() => ({ readyState: document.readyState, input: document.getElementById('lyricsInput')?.outerHTML, url: location.href })),
        }, null, 2));
        throw error;
      }
      assert.equal(await page.locator('#kefeAutoSync').count(), 1, 'classic auto-sync script executes without ESM helper errors');
      assert.equal(await page.locator('#lyricsInput[data-shadcn-hydrated="true"]').count(), 1, 'source React bridges mount');
      const editorVisualisers = ['lattice-drive', 'prismatic-orb', 'chrome-tiles', 'kaleido-tunnel', 'caustic-waves', 'cobalt-bloom'];
      for (const id of editorVisualisers) {
        assert.equal(await page.locator(`.kefe-vis-tabs .kv-tab[role="tab"][data-visualiser="${id}"]`).count(), 1, `${id} has one visible shadcn tab in the editor`);
      }
      await page.getByRole('button', { name: 'Step 5: Visualiser', exact: true }).click();
      const latticeChoice = page.getByRole('button', { name: /Visualiser: Lattice Drive/ });
      await latticeChoice.waitFor({ state: 'visible' });
      await latticeChoice.click();
      await page.waitForFunction(() => window.kefeLatticeDrive?.canvas?.()?.isConnected);
      assert.equal(await page.evaluate(() => window.kefeLatticeDrive.canvas().tagName), 'CANVAS', 'Lattice Drive mounts its editor canvas');
    assert.deepEqual(errors, [], 'source development must boot without runtime errors');
    assert.deepEqual(failedRequests, [], 'source development must not fail local asset requests');
  }
  console.log('PASS: real source development boot, classic scripts, React bridges and disabled service worker');
} finally {
  await browser?.close();
  await vite?.close();
}
