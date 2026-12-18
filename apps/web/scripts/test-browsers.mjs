import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const scripts = readdirSync(new URL('.', import.meta.url)).filter(name => /^browser-shadcn-.*\.cjs$/.test(name)).sort((a, b) => {
  if (a === 'browser-shadcn-export.cjs') return -1;
  if (b === 'browser-shadcn-export.cjs') return 1;
  return a.localeCompare(b);
});
scripts.push('browser-reference-motion.cjs', 'browser-smoke.cjs', 'browser-development.mjs');
const jobs = scripts.map(script => ({ script, browser: 'chromium' }));
for (const browser of (process.env.KEFE_TEST_BROWSERS || 'chromium,webkit').split(',')) {
  if (!['chromium', 'webkit', 'firefox'].includes(browser)) throw new Error(`Unknown browser: ${browser}`);
  jobs.push({ script: 'browser-review.cjs', browser });
  jobs.push({ script: 'browser-export-capability.cjs', browser });
}
for (const { script, browser } of jobs) {
  console.log(`\n--- ${script} (${browser}) ---`);
  const result = spawnSync(process.execPath, [`scripts/${script}`], {
    cwd, stdio: 'inherit', timeout: 300000,
    env: { ...process.env, KEFE_TEST_BROWSER: browser },
  });
  if (result.error) console.error(result.error);
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`PASS: ${jobs.length} browser regression jobs`);
