/* Real-browser pixel/timing/export-frame regression, served from the production build. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../dist-beui');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.gif': 'image/gif' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://test').pathname);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
(async () => {
  let browser;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({ headless: true,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
      ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {})
    });
    for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
      await context.route('https://**/*', route => route.abort());
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
      await page.waitForFunction(() => window.kefeReferenceMotion && window.kefeProjectAutosave);
      await page.evaluate(() => window.kefeProjectAutosave.ready);
      for (const id of ['prismatic-orb', 'chrome-tiles', 'kaleido-tunnel', 'caustic-waves', 'cobalt-bloom']) {
        assert.equal(await page.locator(`.kv-card[data-visualiser="${id}"]`).count(), 1, 'real gallery card');
        await page.evaluate(id => {
          document.querySelector(`.shad-vis-backing-controls [data-visualiser="${id}"]`).click();
          window.kefeReferenceMotion.engines().find(e => e.id === id).setEnabled(true);
        }, id);
        await page.waitForFunction(id => window.kefeReferenceMotion.engines().find(e => e.id === id).isReady(), id);
        const result = await page.evaluate(async id => {
          const engine = window.kefeReferenceMotion.current();
          window.kefeResilience.beginOffline();
          const data = (await (await fetch('./app/visualiser/references/manifest.json')).json())[id];
          const stage = document.querySelector('.kefe-stage'), originalRect = stage.getBoundingClientRect;
          stage.getBoundingClientRect = () => ({ width: data.width, height: data.height });
          document.querySelector('#kefeVis-' + id + ' button').click(); // Reference motion
          const expected = document.createElement('canvas'); expected.width = data.width; expected.height = data.height;
          const ctx = expected.getContext('2d'); let sheet = -1, image;
          const mismatches = [];
          for (let i = 0; i < data.frames; i++) {
            const next = Math.floor(i / data.perSheet);
            if (next !== sheet) {
              sheet = next; image = new Image(); image.src = './app/visualiser/references/' + data.sheets[sheet]; await image.decode();
            }
            await engine.prepareFrame(i / 25);
            const local = i % 8;
            ctx.drawImage(image, local % 4 * data.width, Math.floor(local / 4) * data.height, data.width, data.height, 0, 0, data.width, data.height);
            const a = ctx.getImageData(0, 0, data.width, data.height).data;
            const b = engine.canvas().getContext('2d').getImageData(0, 0, data.width, data.height).data;
            if (a.some((value, index) => value !== b[index]) || engine.getState().frameIndex !== i) mismatches.push(i);
            if (engine.getState().cachedSheets > 3) throw new Error('Unbounded sheet cache');
          }
          await engine.prepareFrame(data.frames / 25); const wrapped = engine.getState().frameIndex;
          const response = document.getElementById(id + '-sensitivity'); response.value = 1; response.dispatchEvent(new Event('input', { bubbles: true }));
          window.kefeAudioGraph.setOfflineSource({ context: { sampleRate: 48000 }, analyser: { fftSize: 2048, frequencyBinCount: 1024 }, fill(array) { array.fill(200); } });
          engine.resetAudio(); await engine.prepareFrame(.4);
          const reactive = engine.getState().energy;
          // Repeat an offline frame sequence from a clean state: it must be byte-for-byte deterministic.
          const render = async () => {
            engine.resetAudio(); for (let i = 0; i < 4; i++) await engine.prepareFrame(i / 60);
            return engine.canvas().toDataURL();
          };
          const deterministic = (await render()) === (await render());
          window.kefeAudioGraph.setOfflineSource(null);
          engine.setEnabled(false); stage.getBoundingClientRect = originalRect; window.kefeResilience.endOffline();
          return { mismatches, wrapped, reactive, deterministic, disabled: engine.getState() };
        }, id);
        assert.deepEqual(result.mismatches, [], id + ': every decoded source pixel and 25fps boundary matches');
        assert.equal(result.wrapped, 0);
        assert.ok(result.reactive.every(n => n > 0), 'offline spectrum is consumed');
        assert.ok(result.deterministic, 'repeatable export frames');
        assert.equal(result.disabled.cachedSheets, 0); assert.equal(result.disabled.enabled, false);
      }
      if (viewport.width > 700) {
        await page.evaluate(() => {
          document.querySelector('.shad-vis-backing-controls [data-visualiser="prismatic-orb"]').click();
          window.kefeReferenceMotion.engines()[0].setEnabled(true);
        });
        await page.waitForFunction(() => window.kefeReferenceMotion.current()?.isReady());
        const encoded = await page.evaluate(async () => {
          const reference = window.kefeReferenceMotion.current(), exporter = window.kefeExportEngine;
          const ac = new OfflineAudioContext(1, 48000, 48000), audioBuffer = ac.createBuffer(1, 48000, 48000);
          const channel = audioBuffer.getChannelData(0);
          for (let i = 0; i < channel.length; i++) channel[i] = Math.sin(i * 2 * Math.PI * 90 / 48000) * .4;
          const output = document.createElement('canvas'); output.width = output.height = 256;
          const ctx = output.getContext('2d'); let spectrum;
          window.kefeResilience.beginOffline(); reference.resetAudio();
          try {
            const result = await exporter.run({
              format: 'webm', width: 256, height: 256, fps: 25, audioBuffer,
              onPlan(plan) {
                spectrum = exporter.createSpectrum([channel], 48000, { fftSize: 2048, fps: plan.fps });
                window.kefeAudioGraph.setOfflineSource(spectrum);
              },
              async renderFrame(t) {
                spectrum.update(t); await reference.prepareFrame(t);
                ctx.drawImage(reference.canvas(), 0, 0, 256, 256); return output;
              }
            });
            return { size: result.blob.size, frames: result.frames, audio: result.audio, ext: result.ext };
          } finally { window.kefeAudioGraph.setOfflineSource(null); window.kefeResilience.endOffline(); }
        });
        assert.ok(encoded.size > 1000 && encoded.frames > 0 && encoded.audio, 'actual WebCodecs video and audio export');
        assert.equal(encoded.ext, 'webm');
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('PASS: desktop/mobile production gallery, all 264 frames pixel-exact, original timing, spectrum, deterministic export frames, encoded audio/video and cleanup');
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
