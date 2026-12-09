import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const scripts = [
  'check-syntax.mjs',
  ...readdirSync(new URL('.', import.meta.url)).filter(name =>
    (/^smoke-.*\.mjs$/.test(name) && name !== 'smoke-build.mjs') || /^test-(?:shadcn-|review-).*\.mjs$/.test(name)
  ).sort(),
  /* SPECTRUM BLOOM: the pure core/shader contract, then the real home page
     booting with both scenes, then the editor's orb wrapper. */
  'test-spectrum-bloom.mjs',
  'test-spectrum-scenes.mjs',
  'test-editor-chroma-orb.mjs',
  'test-haze-glow.mjs',
  'test-base-motion.mjs',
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
