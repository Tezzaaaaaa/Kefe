const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../dist-beui');
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + decodeURIComponent(pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200).end(fs.readFileSync(file));
});
(async () => {
  try {
    for (const draft of ['privacy.html', 'terms.html']) {
      assert.equal(fs.existsSync(path.resolve(root, 'legal', draft)), false, `unreviewed ${draft} is excluded from production output`);
      assert.equal(fs.existsSync(path.resolve(__dirname, '../legal-src', draft)), true, `${draft} remains available for review in source control`);
    }
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    for (const width of [1440, 390, 320]) {
      for (const draft of ['privacy.html', 'terms.html']) {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/legal/${draft}`);
        assert.equal(response.status, 404, `unreviewed legal draft is not publicly served (${draft}, ${width}px)`);
      }
    }
    console.log('PASS: unreviewed privacy and terms drafts remain in source control but are absent and return 404 from production output');
  } finally {
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
