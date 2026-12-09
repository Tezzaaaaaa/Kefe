/* Cross-engine production export capability check. A browser that advertises the
   deterministic path must complete a short real encode; otherwise the editor must
   show a clear unsupported message rather than starting a broken render. */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const playwright = require('playwright');
const root = path.resolve(__dirname, '../dist-beui');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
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
    const browserName = process.env.KEFE_TEST_BROWSER || 'webkit';
    browser = await playwright[browserName].launch({ headless: true,
      ...(browserName === 'chromium' && process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
    });
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
    await context.route('https://**/*', route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/editor.html`);
    await page.waitForFunction(() => window.kefeExportEngine?.mediabunnyReady || window.kefeExportEngine?.mediabunnyError);
    const result = await page.evaluate(async () => {
      const engine = window.kefeExportEngine;
      if (!engine?.mediabunnyReady) throw new Error('Production export module failed to load');
      if (!engine.supported()) {
        // Force the no-legacy-encoder path to exercise the editor's user-facing fallback.
        Object.defineProperty(window, 'MediaRecorder', { configurable: true, value: undefined });
        document.getElementById('exportButton').click();
        await new Promise(resolve => setTimeout(resolve, 0));
        return { supported: false, message: document.getElementById('exportStatus').textContent };
      }
      const audioContext = new AudioContext({ sampleRate: 48000 });
      const audio = audioContext.createBuffer(1, 24000, 48000);
      for (let i = 0; i < audio.length; i++) audio.getChannelData(0)[i] = Math.sin(2 * Math.PI * 440 * i / 48000) * 0.1;
      const result = await engine.run({
        format: 'webm', width: 320, height: 180, fps: 10, audioBuffer: audio,
        renderFrame: async (_time, index) => {
          const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 180;
          const ctx = canvas.getContext('2d'); ctx.fillStyle = index % 2 ? '#e23b34' : '#172554'; ctx.fillRect(0, 0, 320, 180);
          return canvas;
        },
      });
      await audioContext.close();
      return { supported: true, bytes: result.blob.size, frames: result.frames, audio: result.audio };
    });
    if (result.supported) {
      assert.ok(result.bytes > 1024, `${browserName}: actual short WebCodecs export returns a non-empty file`);
      assert.ok(result.frames > 0, `${browserName}: video frames were encoded`);
      assert.ok(result.audio, `${browserName}: audio was encoded`);
      console.log(`PASS: ${browserName} produced an actual short audio/video export`);
    } else {
      assert.match(result.message, /Video export is not supported by this browser/i, `${browserName}: unsupported export is explained clearly`);
      console.log(`PASS: ${browserName} unsupported-export fallback is clear`);
    }
    assert.deepEqual(errors, [], 'no uncaught page errors');
    await context.close();
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
