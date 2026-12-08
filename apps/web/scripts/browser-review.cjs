const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const playwright = require('playwright');
const root = path.resolve(__dirname, '../dist-beui');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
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
    const browserName = process.env.KEFE_TEST_BROWSER || 'chromium';
    browser = await playwright[browserName].launch({ headless: true,
      ...(browserName === 'chromium' && process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
    });
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
    await context.route('https://**/*', route => route.abort()); // No external services required by these regressions.
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = `http://127.0.0.1:${server.address().port}/editor.html`;
    async function ready() { await page.waitForFunction(() => window.kefeProjectAutosave); await page.evaluate(() => window.kefeProjectAutosave.ready); }
    await page.goto(url); await ready();
    for (const id of ['lattice-drive', 'chroma', 'prismatic-orb', 'chrome-tiles', 'kaleido-tunnel', 'caustic-waves', 'cobalt-bloom']) {
      assert.ok(await page.locator(`.kefe-vis-tabs [data-visualiser="${id}"]`).count(), `${id} registers`);
    }
    for (const fixture of [
      { name: 'words.lrc', text: '[00:01.234] <00:01.234>Hold <00:05.678>me\n[00:09.000] Next' },
      { name: 'words.ttml', text: '<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="1.234s" end="8s"><span begin="1.234s" end="4s">Hold</span> <span begin="5.678s" end="8s">me</span></p></div></body></tt>' },
    ]) {
      await page.locator('#kefeLrcInput').setInputFiles({ name: fixture.name, mimeType: 'text/plain', buffer: Buffer.from(fixture.text) });
      await page.waitForFunction(() => window.kefeLyrics.lines()[0]?.words?.length === 2);
      if (fixture.name.endsWith('ttml')) await page.waitForFunction(() => window.kefeLyrics.lines()[0]?.manualEnd === true);
      const before = await page.evaluate(() => window.kefeLyrics.lines());
      await page.evaluate(() => window.kefeProjectAutosave.saveNow());
      await page.reload(); await ready();
      assert.deepEqual(await page.evaluate(() => window.kefeLyrics.lines()), before, `${fixture.name} survives reload`);
    }
    const held = [{ text: 'Hold me', time: 1.234, endTime: 8, manualEnd: true,
      words: [{ text: 'Hold', time: 1.234, endTime: 4 }, { text: 'me', time: 5.678, endTime: 8 }] }];
    await page.evaluate(lines => window.kefeLyrics.set(lines, 'studio'), held);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('kefe.project.autosave.v1')).lyrics?.lines[0]?.endTime === 8);
    await page.reload(); await ready();
    assert.deepEqual(await page.evaluate(() => window.kefeLyrics.lines()), held);

    for (const mutation of ['typing', 'studio', 'upload']) {
      await page.evaluate(() => {
        const original = window.fetch;
        window.fetch = (input, options) => String(input).includes('lrclib.net')
          ? new Promise(resolve => { window.resolveLyricsSearch = resolve; }) : original(input, options);
        document.getElementById('songTitle').value = 'Test song';
        document.getElementById('songArtist').value = 'Test artist';
        window.resolveLyricsSearch = null;
        document.getElementById('kefeFindLyrics').click();
      });
      await page.waitForFunction(() => typeof window.resolveLyricsSearch === 'function');
      if (mutation === 'typing') await page.evaluate(() => {
        const input = document.getElementById('lyricsInput'); input.value = '[00:02.000] New lyrics'; input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      else if (mutation === 'studio') await page.evaluate(() => window.kefeLyrics.set([{ text: 'Studio edit', time: 3, manualEnd: true, endTime: 7 }], 'studio'));
      else {
        await page.locator('#kefeLrcInput').setInputFiles({ name: 'new.lrc', mimeType: 'text/plain', buffer: Buffer.from('[00:04.000] Uploaded edit') });
        await page.waitForFunction(() => window.kefeLyrics.lines()[0]?.text === 'Uploaded edit');
      }
      const expected = await page.evaluate(() => window.kefeLyrics.lines());
      await page.evaluate(async () => {
        window.resolveLyricsSearch(new Response(JSON.stringify({ syncedLyrics: '[00:01.000] Stale result' }), { headers: { 'content-type': 'application/json' } }));
        await new Promise(resolve => setTimeout(resolve, 50));
      });
      assert.deepEqual(await page.evaluate(() => window.kefeLyrics.lines()), expected, `${mutation} wins over delayed lookup`);
    }

    const supportsMediaRecorder = await page.evaluate(() => typeof window.MediaRecorder === 'function');
    if (supportsMediaRecorder) {
      // Exercise native File/DataTransfer + IndexedDB across a real reload in both browser engines.
      const fixture = await page.evaluate(async () => {
        const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32;
        const ctx = canvas.getContext('2d'), stream = canvas.captureStream(10);
        const type = ['video/webm;codecs=vp8', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
        if (!type) throw new Error('No fixture recording codec available');
        const recorder = new MediaRecorder(stream, { mimeType: type }), chunks = [];
        recorder.ondataavailable = event => chunks.push(event.data);
        const stopped = new Promise(resolve => { recorder.onstop = resolve; });
        recorder.start();
        for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? 'red' : 'blue'; ctx.fillRect(0, 0, 32, 32); await new Promise(resolve => setTimeout(resolve, 100)); }
        recorder.stop(); await stopped; stream.getTracks().forEach(track => track.stop());
        return { type: type.split(';')[0], bytes: Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())) };
      });
      const ext = fixture.type === 'video/mp4' ? 'mp4' : 'webm';
      async function savedName() {
        return page.evaluate(async () => {
          const db = await new Promise((resolve, reject) => { const r = indexedDB.open('kefe-project-autosave', 1); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
          try { return await new Promise(resolve => { const r = db.transaction('media').objectStore('media').get('bgVideoInput'); r.onsuccess = () => resolve(r.result?.name || null); }); }
          finally { db.close(); }
        });
      }
      async function waitName(expected) {
        for (let i = 0; i < 100; i++) { if (await savedName() === expected) return; await page.waitForTimeout(25); }
        assert.equal(await savedName(), expected);
      }
      await page.locator('#bgVideoInput').setInputFiles({ name: `browse.${ext}`, mimeType: fixture.type, buffer: Buffer.from(fixture.bytes) });
      await waitName(`browse.${ext}`);
      await page.waitForFunction(() => window.kefeBackground.video()?.readyState >= 2);
      await page.evaluate(() => window.kefeProjectAutosave.saveNow());
      await page.reload(); await ready();
      await page.waitForFunction(() => window.kefeBackground.video()?.readyState >= 2);
      await page.evaluate(({ fixture, ext }) => {
        const transfer = new DataTransfer(); transfer.items.add(new File([new Uint8Array(fixture.bytes)], `drop.${ext}`, { type: fixture.type }));
        document.getElementById('kefeBgVideoZone').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      }, { fixture, ext });
      await waitName(`drop.${ext}`);
      await page.evaluate(() => window.kefeProjectAutosave.saveNow());
      await page.reload(); await ready();
      await page.waitForFunction(() => window.kefeBackground.video()?.readyState >= 2);
      assert.equal(await savedName(), `drop.${ext}`);
      await page.locator('#bgVideoRemove').evaluate(node => node.click());
      await waitName(null);
      await page.evaluate(() => window.kefeProjectAutosave.saveNow());
      await page.reload(); await ready();
      assert.equal(await page.evaluate(() => window.kefeBackground.hasVideo()), false, 'removed video stays removed');
    } else {
      console.log(`${browserName}: MediaRecorder unavailable; skipped generated video fixture lifecycle checks`);
    }
    assert.deepEqual(errors, [], 'no uncaught page errors');
    await context.close();
    console.log(`PASS: ${browserName} registration, lyric reload/holds/imports/search races and media lifecycle`);
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
