import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const scripts = [
  'check-syntax.mjs',
  ...readdirSync(new URL('.', import.meta.url)).filter(name =>
    (/^smoke-.*\.mjs$/.test(name) && name !== 'smoke-build.mjs') || /^test-(?:shadcn-|review-).*\.mjs$/.test(name)
  ).sort(),
  /* SPECTRUM BLOOM: the real home page boots, both scenes load and the
     editor's orb wrapper still drives the same renderer. */
  'test-spectrum-scenes.mjs',
  'test-editor-chroma-orb.mjs',
  'verify-visualiser-wiring.mjs',
  /* The standalone document is rebuilt from source before it is audited, so the
     checked file is always the one this revision produces. */
  'build-chroma-standalone.mjs',
  'test-chroma-standalone.mjs',
];
for (const script of scripts) {
  console.log(`\n--- ${script} ---`);
  const result = spawnSync(process.execPath, [`scripts/${script}`], { cwd, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`\nPASS: ${scripts.length} source test scripts`);
