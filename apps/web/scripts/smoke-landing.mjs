import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* The published landing page is the hand-authored root index.html. Keep its
   production renderers, official visualiser inventory, media assets, and card
   fill behavior aligned with the shipped page. */
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = rel => readFileSync(resolve(repoRoot, rel), 'utf8');
const html = read('index.html');
const refMotion = read('apps/web/app/visualiser/reference-motion.js');
const apple = read('apps/web/app/effects/lyric-apple.js');
const dots = read('apps/web/app/effects/lyric-dot-matrix.js');
const failures = [];
const check = (label, fn) => {
  try { fn(); } catch (error) { failures.push(`${label}: ${error.message}`); }
};

check('static HTML ids are unique', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert.deepEqual([...new Set(duplicates)], [], `duplicate ids: ${[...new Set(duplicates)].join(', ')}`);
});

check('landing scripts and local media assets exist', () => {
  const scriptPaths = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)]
    .map(match => match[1]).filter(value => !/^https?:\/\//.test(value));
  const mapping = html.match(/const ASSETS = \{([\s\S]*?)\n    \};/);
  assert.ok(mapping, 'ASSETS map missing');
  const assetPaths = [...mapping[1].matchAll(/:\s*'([^']+)'/g)].map(match => match[1]);
  const localPaths = [...scriptPaths, ...assetPaths].map(value => value.replace(/^\.\//, '').split('?')[0]);
  const missing = localPaths.filter(value => !existsSync(resolve(repoRoot, value)));
  assert.deepEqual(missing, [], `missing local files: ${missing.join(', ')}`);
  const empty = localPaths.filter(value => existsSync(resolve(repoRoot, value)) && statSync(resolve(repoRoot, value)).size === 0);
  assert.deepEqual(empty, [], `empty local files: ${empty.join(', ')}`);
});

check('official visualiser categories and counts match their cards', () => {
  const cards = [...html.matchAll(/\{ id: '[^']+', category: '(live|reference|gif)'/g)].map(match => match[1]);
  assert.equal(cards.filter(category => category === 'live').length, 2, 'expected the two production renderers');
  assert.equal(cards.filter(category => category === 'reference').length, 5, 'expected five reference-motion engines');
  assert.equal(cards.filter(category => category === 'gif').length, 8, 'expected eight animated loop visualisers');
  assert.equal(cards.length, 15, 'official carousel inventory total');
  assert.match(html, /All official visualisers \(15\)/);
  assert.match(html, /Animated loop visualisers \(8\)/);
  assert.match(html, /data-cat="gif"/);
});

check('visualiser card media and live renderer canvases fill their cards', () => {
  assert.match(html, /#vis-carousel-stage \.vis-carousel-poster[\s\S]*?object-fit:\s*cover/);
  assert.match(html, /#landing-vis-engine-mount canvas[\s\S]*?width:\s*100% !important[\s\S]*?height:\s*100% !important/);
  assert.match(html, /current\.category !== 'gif'/, 'animated GIF cards must not mount an unrelated engine layer');
  assert.match(refMotion, /cfg\.fit === 'cover' \? Math\.max : Math\.min/, 'reference canvases need a cover render mode');
  assert.match(refMotion, /setFit, prepareFrame/, 'reference engine must expose preview fit');
  assert.match(html, /engine\.setFit\?\.\('cover', false\)/, 'landing cover crop must not overwrite editor preferences');
});

check('only production lyric renderers are presented as live effects', () => {
  assert.match(html, /window\.kefeEffects\?\.\[effect\.key\]/);
  assert.match(html, /paintProductionLyric\(canvas, item\.rendererId \|\| item\.id, elapsed\)/);
  assert.match(apple, /kefeEffects\.apple\s*=/);
  assert.match(dots, /\.dotmatrix\s*=/);
  assert.match(html, /brutalistAppleExample/);
  assert.match(html, /hungryCriesExample/);
});

check('fabricated landing visualiser helpers are retired', () => {
  assert.doesNotMatch(html, /attachLiveShader|renderShaderFrame|hasShader|shaderMode/);
});

check('landing still routes to the editor', () => {
  assert.match(html, /href="\.\/apps\/web\/editor\.html"/);
});

if (failures.length) {
  console.error(`FAIL: landing page (${failures.length} problem${failures.length === 1 ? '' : 's'})`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('PASS: landing page — 15 official visualisers, production lyric renderers, full-card media, and local asset wiring');
