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
  for (const route of ['/', '/editor.html']) {
    await page.goto(`http://localhost:${vite.httpServer.address().port}${route}`);
    assert.equal(await page.evaluate(() => window.KEFE_DEV), true);
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    if (route === '/') {
      await page.waitForFunction(() => window.spectrumBloom?.renderer()?.ready && window.spectrumBloom?.audio);
      assert.equal(await page.locator('#chromaCanvas').count(), 1, 'the React studio mounts the visualiser canvas');
      assert.equal(await page.locator('[data-slot="tabs-trigger"]').count(), 3, 'the studio control tabs are shadcn Tabs');
      assert.equal(await page.locator('[data-slot="slider"]').count() >= 4, true, 'the studio controls are shadcn Sliders');
      assert.equal(await page.evaluate(() => window.spectrumBloom.renderer().frames.length), 88, 'all reference GIF frames are decoded');
      assert.equal(await page.evaluate(() => window.spectrumBloom.renderer().duration), 2640, 'the 3 cs reference loop duration is retained');
      assert.equal(await page.evaluate(() => window.spectrumBloom.renderer().mode), 'webgl', 'Chromium drives the WebGL renderer');
      const rendered = await page.evaluate(() => {
        const canvas = window.spectrumBloom.renderer().activeCanvas;
        const gl = window.spectrumBloom.renderer().gl;
        const pixel = new Uint8Array(4);
        gl.readPixels(canvas.width >> 1, canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return Array.from(pixel);
      });
      assert.ok(rendered[0] + rendered[1] + rendered[2] > 0, `the WebGL plate renders ink at the centre (${rendered})`);
      await page.getByRole('button', { name: 'Play', exact: true }).click();
      await page.waitForFunction(() => window.spectrumBloom.getState().playing, null, { timeout: 5000 });
      await page.waitForTimeout(600);
      assert.ok(await page.evaluate(() => window.spectrumBloom.audio.smooth.bass > 0), 'the generative demo feeds the analyser');
      await page.getByRole('tab', { name: 'Signal' }).click();
      assert.equal(await page.locator('#frequencyGraph i').count(), 32, 'CHROMA input monitor is live');
      /* The second scene is a real reference swap, not a restyle. */
      assert.equal(await page.locator('.bloom-scene').count(), 2, 'the scene picker offers both references');
      await page.evaluate(() => window.spectrumBloom.setScene('orb'));
      await page.waitForFunction(() => window.spectrumBloom.renderer().scene.id === 'orb'
        && window.spectrumBloom.renderer().ready && window.spectrumBloom.renderer().frames.length === 60);
      assert.equal(await page.locator('#chromaCanvas').count(), 1, 'scene switching keeps the single canvas');
      assert.ok(await page.evaluate(() => Math.abs(window.spectrumBloom.renderer().loopSeconds - 2.4) < 0.001), 'the orb keeps its 4 cs loop');
      assert.equal(await page.locator('.bloom-stage-heading h1').textContent(), 'Chromatic orb', 'the stage heading follows the scene');
      const orbPixel = await page.evaluate(() => {
        const canvas = window.spectrumBloom.renderer().activeCanvas;
        const gl = window.spectrumBloom.renderer().gl;
        const pixel = new Uint8Array(4);
        gl.readPixels(canvas.width >> 1, canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return Array.from(pixel);
      });
      assert.ok(orbPixel[0] + orbPixel[1] + orbPixel[2] > 0, `the orb renders ink at the centre (${orbPixel})`);
      await page.evaluate(() => window.spectrumBloom.setScene('bloom'));
      await page.waitForFunction(() => window.spectrumBloom.renderer().scene.id === 'bloom' && window.spectrumBloom.renderer().frames.length === 88);
    } else {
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
    }
    assert.deepEqual(errors, [], 'source development must boot without runtime errors');
    assert.deepEqual(failedRequests, [], 'source development must not fail local asset requests');
  }
  console.log('PASS: real source development boot, classic scripts, React bridges and disabled service worker');
} finally {
  await browser?.close();
  await vite?.close();
}
