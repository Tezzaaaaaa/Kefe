import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer as createHttpServer, request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const backend = createHttpServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ path: req.url }));
});
let vite;
const previous = process.env.KEFE_API_PROXY_TARGET;
try {
  await new Promise(resolve => backend.listen(0, '127.0.0.1', resolve));
  process.env.KEFE_API_PROXY_TARGET = `http://127.0.0.1:${backend.address().port}`;
  vite = await createServer({
    configFile: fileURLToPath(new URL('../beui.vite.config.ts', import.meta.url)),
    server: { port: 0, open: false }, optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'error',
  });
  await vite.listen();
  const port = vite.httpServer.address().port;
  async function get(path) {
    return new Promise((resolve, reject) => {
      // Requests arrive with the remote preview host, not localhost.
      request({ host: '127.0.0.1', port, path, headers: { host: `${port}-sandbox.e2b.app` } }, res => {
        let body = ''; res.setEncoding('utf8'); res.on('data', part => { body += part; });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      }).on('error', reject).end();
    });
  }
  for (const path of ['/', '/index.html']) {
    const { status, body } = await get(path);
    assert.equal(status, 200, path);
    assert.match(body, /window\.KEFE_DEV = true/);
    assert.match(body, /app\/chroma\/renderer\.js/);
    assert.match(body, /app\/chroma\/audio\.js/);
    assert.doesNotMatch(body, /src="[^\"]*\/assets\/editor-[^\"]+\.js/);
  }
  for (const path of ['/editor.html?test=source', '/editor.source.html']) {
    const { status, body } = await get(path);
    assert.equal(status, 200, path);
    assert.match(body, /window\.KEFE_DEV = true/);
    assert.match(body, /\/beui-src\/shadcn-slider\.js/);
    assert.match(body, /app\/visualiser\/chroma\.js/);
    assert.match(body, /app\/chroma\/renderer\.js/);
    assert.match(body, /app\/vendor\/gifuct\/gifuct\.min\.js/);
    assert.match(body, /!window\.KEFE_DEV && 'serviceWorker' in navigator/);
    assert.doesNotMatch(body, /src="[^\"]*\/assets\/editor-[^\"]+\.js/);
  }
  const classic = await get('/app/lyrics/auto-sync.js?v=test');
  assert.equal(classic.body, readFileSync(new URL('../app/lyrics/auto-sync.js', import.meta.url), 'utf8'), 'classic scripts are not rewritten into ESM');
  const module = await get('/beui-src/shadcn-slider.js');
  assert.equal(module.status, 200);
  assert.match(module.body, /shadcn/);
  for (const path of ['/apple-lyrics-standalone.html', '/legal/privacy.html', '/legal/terms.html']) {
    const result = await get(path);
    assert.equal(result.status, 200, path);
    assert.match(result.body, /window\.KEFE_DEV = true/);
  }
  const proxied = await get('/api/healthz');
  assert.equal(proxied.status, 200);
  assert.equal(JSON.parse(proxied.body).path, '/api/healthz');
  console.log('PASS: editable development routes, preview hosts, source modules, disabled dev worker and relative API proxy');
} finally {
  await vite?.close();
  await new Promise(resolve => backend.close(resolve));
  if (previous === undefined) delete process.env.KEFE_API_PROXY_TARGET;
  else process.env.KEFE_API_PROXY_TARGET = previous;
}
