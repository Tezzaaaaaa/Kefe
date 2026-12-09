import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const freePort = await new Promise((resolvePort, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(error => error ? reject(error) : resolvePort(port));
  });
});
const child = spawn(process.execPath, ['dist/index.mjs'], {
  cwd: apiRoot,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(freePort),
    CORS_ORIGINS: 'https://studio.example, https://admin.example',
  },
  stdio: 'ignore',
});
const endpoint = `http://127.0.0.1:${freePort}/api/healthz`;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw new Error(`API exited early with status ${child.exitCode}`);
    try { await fetch(endpoint); ready = true; break; }
    catch { await new Promise(resolveWait => setTimeout(resolveWait, 50)); }
  }
  assert.ok(ready, 'API starts and serves health check');

  const allowed = await fetch(endpoint, { headers: { Origin: 'https://studio.example' } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://studio.example');

  const denied = await fetch(endpoint, { headers: { Origin: 'https://untrusted.example' } });
  assert.equal(denied.headers.get('access-control-allow-origin'), null, 'unlisted origins receive no CORS permission');

  const originless = await fetch(endpoint);
  assert.equal(originless.status, 200, 'non-browser health clients continue to work');
  assert.equal(originless.headers.get('access-control-allow-origin'), null, 'originless requests do not receive a wildcard CORS header');
  console.log('PASS: exact API CORS allowlist, denied origin, and originless health request');
} finally {
  child.kill('SIGTERM');
  if (child.exitCode === null) await new Promise(resolveExit => child.once('exit', resolveExit));
}
