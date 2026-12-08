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
function audioFixture() {
  const sampleRate = 8000, samples = sampleRate * 4;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVEfmt ', 8); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24); buffer.writeUInt32LE(sampleRate * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36); buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) buffer.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / sampleRate) * 9000), 44 + i * 2);
  return buffer;
}
async function backgroundVideoFixture(page, moving = true) {
  const bytes = await page.evaluate(async moving => {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(15);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const stopped = new Promise(resolve => { recorder.onstop = resolve; });
    ctx.fillStyle = '#101820'; ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = '#f5d547'; ctx.fillRect(40, 48, 40, 84);
    ctx.fillStyle = '#31b6a5'; ctx.beginPath(); ctx.arc(160, 90, 30, 0, Math.PI * 2); ctx.fill();
    recorder.start();
    const start = performance.now();
    let frame = 0;
    while (performance.now() - start < 4200) {
      if (moving) {
        ctx.fillStyle = '#101820'; ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = '#f5d547'; ctx.fillRect((frame * 7) % 360 - 40, 48, 40, 84);
        ctx.fillStyle = '#31b6a5'; ctx.beginPath(); ctx.arc(160, 90, 24 + (frame % 12), 0, Math.PI * 2); ctx.fill();
        frame++;
      }
      await new Promise(resolve => setTimeout(resolve, 1000 / 15));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach(track => track.stop());
    return Array.from(new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer()));
  }, moving);
  return Buffer.from(bytes);
}
(async () => {
  let browser;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) });
    for (const width of [1440, 390]) {
      const context = await browser.newContext({
        viewport: { width, height: 844 }, serviceWorkers: 'block', acceptDownloads: true,
        ...(width === 390 ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' } : {})
      });
      const page = await context.newPage(), errors = [];
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          const button = document.getElementById('exportButton');
          const mediaInput = document.getElementById('mediaInput');
          const backgroundInput = document.getElementById('bgVideoInput');
          if (button) window.__originalExportButton = button;
          if (mediaInput) window.__originalMediaInput = mediaInput;
          if (backgroundInput) window.__originalBackgroundInput = backgroundInput;
          if (button && mediaInput && backgroundInput) observer.disconnect();
        });
        observer.observe(document, { childList: true, subtree: true });
      });
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error' && /hydrat|react error/i.test(message.text())) errors.push(message.text()); });
      await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
      await page.waitForFunction(() => window.kefeExportDialog && document.getElementById('bgVideoInput'));
      assert.equal(await page.evaluate(() => document.getElementById('mediaInput') === window.__originalMediaInput), true, 'primary file input identity retained after UI startup');
      assert.equal(await page.evaluate(() => document.getElementById('bgVideoInput') === window.__originalBackgroundInput), true, 'background-video file input identity retained after UI startup');
      await page.locator('#mediaInput').setInputFiles({ name: 'export-test.wav', mimeType: 'audio/wav', buffer: audioFixture() });
      await page.waitForFunction(() => document.getElementById('kefeAudio')?.duration >= 3.5);
      await page.locator('#bgVideoInput').setInputFiles({ name: 'moving-background.webm', mimeType: 'video/webm', buffer: await backgroundVideoFixture(page) });
      await page.waitForFunction(() => document.getElementById('bgVideoFileStatus')?.textContent === 'Ready to use' && window.kefeBackground?.mode?.() === 'video', null, { timeout: 20000 });
      await page.locator('[data-workspace-tab="export"]').evaluate(node => node.click());
      await page.locator('#kefe-subtab-export').evaluate(node => node.click());
      await page.evaluate(() => { const select = document.getElementById('exportResolution'); select.value = '720'; select.dispatchEvent(new Event('change', { bubbles: true })); });
      const exportButton = page.locator('#exportButton');
      await page.waitForSelector('#exportButton[data-shadcn-hydrated="true"]');
      assert.equal(await page.evaluate(() => document.getElementById('exportButton') === window.__originalExportButton), true, 'export button identity retained');
      assert.equal(await exportButton.getAttribute('data-slot'), 'button');
      const exportBounds = await exportButton.boundingBox();
      assert.ok(exportBounds && exportBounds.x >= 0 && exportBounds.x + exportBounds.width <= width + 1, 'export button fits viewport');
      await exportButton.focus();
      await page.evaluate(() => window.kefeExportDialog.open({ title: 'Track', artist: 'Artist', format: 'webm', resolution: '1280 × 720', aspect: '16:9', duration: '0:01' }));
      const dialog = page.getByRole('dialog', { name: 'Rendering your video' });
      await dialog.waitFor();
      assert.equal(await dialog.getAttribute('data-slot'), 'dialog-content');
      const rect = await dialog.boundingBox();
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1, 'dialog fits viewport');
      await page.keyboard.press('Escape');
      assert.equal(await dialog.isVisible(), true, 'active render cannot be dismissed');
      await page.evaluate(() => window.kefeExportDialog.progress(42, 'Rendering test'));
      await page.waitForFunction(() => document.querySelector('[data-slot="progress"]')?.getAttribute('aria-valuenow') === '42');
      await page.evaluate(() => window.kefeExportDialog.finish(false, 'Test failure'));
      await page.getByRole('dialog', { name: 'Export failed' }).getByRole('button', { name: 'Close' }).click();
      await page.waitForFunction(() => document.activeElement?.id === 'exportButton');
      await page.evaluate(() => {
        window.__originalRecorder = window.MediaRecorder;
        window.__originalEngineSupported = window.kefeExportEngine.supported;
        window.kefeExportEngine.supported = () => false;
        window.MediaRecorder = class { static isTypeSupported() { return true; } constructor() { throw new Error('Forced recorder failure'); } };
      });
      await exportButton.click();
      const failed = page.getByRole('dialog', { name: 'Export failed' });
      try {
        await failed.waitFor({ timeout: 30000 });
      } catch (error) {
        const state = await page.evaluate(() => ({
          exportButtonDisabled: document.getElementById('exportButton')?.disabled,
          exportStatus: document.getElementById('exportStatus')?.textContent,
          progressHostHidden: document.querySelector('.shad-export-dialog-host')?.hidden,
          progressTitle: document.getElementById('kefeExportTitle')?.textContent,
          progressFootnote: document.getElementById('kefeExportFootnote')?.textContent,
          mediaRecorder: typeof window.MediaRecorder,
          audioReadyState: document.getElementById('kefeAudio')?.readyState,
          audioDuration: document.getElementById('kefeAudio')?.duration,
          gradientState: window.kefeGradientLayer?.state?.(),
          gradientTabSelected: document.querySelector('.shad-vis-backing-controls [data-visualiser="gradient"]')?.getAttribute('aria-selected'),
          gradientPowerChecked: document.querySelector('.shad-vis-backing-controls [data-visualiser="gradient"]')?.closest('.kefe-vis-option')?.querySelector('.kefe-switch')?.getAttribute('aria-checked')
        }));
        throw new Error(`Export failure dialog was not shown: ${JSON.stringify(state)}; ${error.message}`);
      }
      assert.match(await failed.locator('#kefeExportFootnote').textContent(), /Forced recorder failure/);
      await failed.getByRole('button', { name: 'Close' }).click();
      await page.evaluate(() => { window.MediaRecorder = window.__originalRecorder; window.kefeExportEngine.supported = window.__originalEngineSupported; });
      const engineAvailable = await page.evaluate(() => window.kefeExportEngine.supported());
      const downloadPromise = width === 390 ? null : page.waitForEvent('download', { timeout: 30000 });
      await exportButton.click();
      const complete = page.getByRole('dialog', { name: 'Export complete' });
      const exportFailed = page.getByRole('dialog', { name: 'Export failed' });
      const outcome = await Promise.race([
        complete.waitFor({ state: 'visible', timeout: 120000 }).then(() => 'complete'),
        exportFailed.waitFor({ state: 'visible', timeout: 120000 }).then(() => 'failed')
      ]);
      if (outcome === 'failed') {
        const reason = await exportFailed.locator('#kefeExportFootnote').textContent();
        throw new Error('Moving-background export was rejected: ' + reason);
      }
      assert.equal(await complete.getByRole('progressbar').getAttribute('aria-valuenow'), '100');
      assert.match(await page.locator('#exportStatus').textContent(), /Export complete/);
      assert.doesNotMatch(await page.locator('#exportStatus').textContent(), /verification failed|frozen|stopped changing|could not be verified/i, 'a rendered file is delivered without a second inspection pass');
      if (engineAvailable) assert.match(await page.locator('#exportStatus').textContent(), / fps · /, 'the precise offline renderer produced the video');
      let download;
      if (width === 390) {
        const saveLink = complete.locator('#kefeExportDownload');
        await saveLink.waitFor({ state: 'visible' });
        assert.match(await saveLink.getAttribute('href'), /^blob:/, 'iPhone export exposes the rendered video as a Save video link');
        assert.match(await saveLink.getAttribute('download'), /\.(mp4|webm)$/);
        const savePromise = page.waitForEvent('download', { timeout: 30000 });
        await saveLink.click();
        download = await savePromise;
      } else {
        download = await downloadPromise;
      }
      assert.match(download.suggestedFilename(), /\.(mp4|webm)$/);
      assert.ok(fs.statSync(await download.path()).size > 0, 'the recorded video is downloaded');
      await complete.getByRole('button', { name: 'Close' }).click();
      await page.waitForFunction(() => document.activeElement?.id === 'exportButton');
      // Cancelling during the final encode must never deliver a file.
      if (width === 1440) {
        const cancelledDownloads = [];
        const onDownload = download => cancelledDownloads.push(download);
        page.on('download', onDownload);
        await page.evaluate(() => {
          window.__originalFinalize = window.kefeExportEngine.run;
          window.kefeExportEngine.run = async options => {
            window.__exportSignal = options.signal;
            await new Promise(resolve => setTimeout(resolve, 3000));
            return window.__originalFinalize(options);
          };
        });
        await exportButton.click();
        await page.waitForFunction(() => window.__exportSignal, null, { timeout: 120000 });
        await page.getByRole('button', { name: 'Cancel export', exact: true }).click();
        assert.equal(await page.evaluate(() => window.__exportSignal.aborted), true);
        const cancelled = page.getByRole('dialog', { name: 'Export cancelled' });
        await cancelled.waitFor();
        assert.match(await page.locator('#exportStatus').textContent(), /cancelled/i);
        assert.equal(await page.locator('#kefeExportDownload:visible').count(), 0);
        assert.deepEqual(cancelledDownloads, [], 'a cancelled export never delivers a file');
        assert.equal(await exportButton.isEnabled(), true);
        await cancelled.getByRole('button', { name: 'Close' }).click();
        await page.evaluate(() => { window.kefeExportEngine.run = window.__originalFinalize; });
        page.off('download', onDownload);
        await page.reload();
        await page.waitForFunction(() => window.kefeExportDialog && document.getElementById('exportStatus'));
        await page.locator('[data-workspace-tab="export"]').evaluate(node => node.click());
        await page.locator('#kefe-subtab-export').evaluate(node => node.click());
        await page.evaluate(() => { const select = document.getElementById('exportResolution'); select.value = '720'; select.dispatchEvent(new Event('change', { bubbles: true })); });
        await page.waitForSelector('#exportButton[data-shadcn-hydrated="true"]');
      }
      assert.deepEqual(errors, [], `no page errors at ${width}px`);
      if (width === 390) {
        // A background video that does not change is exported as-is: the renderer succeeded, so the file is
        // delivered rather than held back by a motion check on the finished video.
        await page.locator('#bgVideoInput').setInputFiles({ name: 'still-background.webm', mimeType: 'video/webm', buffer: await backgroundVideoFixture(page, false) });
        await page.waitForFunction(() => document.getElementById('bgVideoFileStatus')?.textContent === 'Ready to use' && window.kefeBackground?.mode?.() === 'video', null, { timeout: 20000 });
        await exportButton.click();
        const stillOutcome = await Promise.race([
          complete.waitFor({ state: 'visible', timeout: 120000 }).then(() => 'complete'),
          exportFailed.waitFor({ state: 'visible', timeout: 120000 }).then(() => 'failed')
        ]);
        assert.equal(stillOutcome, 'complete', 'a still background is still a successful export');
        await complete.getByRole('button', { name: 'Close' }).click();
        await page.waitForFunction(() => document.activeElement?.id === 'exportButton');
      }
      await context.close();
    }
    console.log('PASS: export delivery for moving and still backgrounds, cancellation and iPhone save link in desktop and mobile Chromium');
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
