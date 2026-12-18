const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../dist-beui');
const evidence = path.join(root, 'audit-evidence');
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.json': 'application/json'
};
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end(); return;
  }
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  let browser;
  try {
    fs.rmSync(evidence, { recursive: true, force: true });
    fs.mkdirSync(evidence, { recursive: true });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {})
    });
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const records = [];
    const editorViewports = [
      [1440, 900], [1280, 800], [1024, 768], [768, 1024],
      [390, 844], [375, 667], [844, 390]
    ];

    async function capture(route, name, viewport, theme) {
      const context = await browser.newContext({ viewport: { width: viewport[0], height: viewport[1] }, serviceWorkers: 'block' });
      await context.route('https://**/*', route => route.abort());
      if (theme) await context.addInitScript(value => localStorage.setItem('kefe.theme', value), theme);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`${base}/${route}`, { waitUntil: 'domcontentloaded' });
      if (route === 'editor.html') {
        await page.locator('.kefe-step-header').waitFor({ state: 'visible', timeout: 20000 });
        await page.waitForFunction(() => document.documentElement.classList.contains('kefe-ready'), null, { timeout: 20000 });
      } else {
        await page.locator('body').waitFor({ state: 'visible' });
      }
      await page.evaluate(() => document.fonts ? document.fonts.ready.then(() => true) : true);
      await page.waitForTimeout(250);
      const metrics = await page.evaluate(() => ({
        title: document.title,
        viewportWidth: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        height: document.documentElement.scrollHeight,
        heading: document.querySelector('h1')?.innerText?.trim() || ''
      }));
      if (route === 'launch-manifesto.html') {
        const colours = await page.evaluate(() => ({
          background: getComputedStyle(document.body).backgroundColor,
          brand: getComputedStyle(document.querySelector('.brand')).color
        }));
        assert.equal(colours.background, 'rgb(17, 17, 20)', 'manifesto retains its own dark canvas');
        assert.equal(colours.brand, 'rgb(244, 244, 241)', 'manifesto brand remains legible against its canvas');
      }
      assert.ok(metrics.documentWidth <= viewport[0] + 1, `${route} has horizontal document overflow at ${viewport[0]}px: ${metrics.documentWidth}px`);
      assert.deepEqual(errors, [], `${route} has uncaught page errors: ${errors.join('; ')}`);
      const file = path.join(evidence, `${name}-${viewport[0]}x${viewport[1]}${theme ? `-${theme}` : ''}.png`);
      await page.screenshot({ path: file, animations: 'disabled' });
      records.push({ route, file: path.basename(file), viewport, theme: theme || 'default', ...metrics });
      await context.close();
    }

    for (const viewport of editorViewports) {
      for (const theme of ['night', 'day']) await capture('editor.html', 'editor', viewport, theme);
    }
    for (const [route, name] of [
      ['launch-manifesto.html', 'launch-manifesto'],
      ['apple-lyrics-standalone.html', 'lyrics-standalone'],
      ['legal/privacy.html', 'privacy-draft'],
      ['legal/terms.html', 'terms-draft']
    ]) {
      await capture(route, name, [1440, 900]);
      await capture(route, name, [390, 844]);
    }
    fs.writeFileSync(path.join(evidence, 'manifest.json'), JSON.stringify(records, null, 2));
    console.log(`PASS: captured ${records.length} design-evidence screenshots across editor themes, responsive sizes and published secondary pages`);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
