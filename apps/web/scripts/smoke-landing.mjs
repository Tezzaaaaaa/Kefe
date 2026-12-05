import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* The landing page is hand-authored HTML + CSS + JS at the repository root, so the
   usual module graph never imports it. This smoke test keeps the three files, the
   reference-scene assets, and the wiring between them honest.

   Covered here:
   - every `lp-*` class used by index.html resolves to a rule in landing.css (no drift)
   - every referenced local asset exists and is non-empty
   - the visualiser tablist keeps one tab per reference scene and the panels keep
     their poster + animated source pointers
   - the studio form still reaches the editor, and the quick-effect chips map to
     renderers exported by the editor's effect bundle
   - the hero canvas keeps its reduced-motion and no-WebGL escape hatches */

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = rel => readFileSync(resolve(repoRoot, rel), 'utf8');
const landingDir = 'apps/web/app/landing';

const html = read('index.html');
const css = read(`${landingDir}/landing.css`);
const js = read(`${landingDir}/landing.js`);

const failures = [];
const check = (label, fn) => {
  try { fn(); } catch (error) { failures.push(`${label}: ${error.message}`); }
};

/* ── Class coverage ─────────────────────────────────────────────────────────── */

const htmlClasses = new Set();
for (const match of html.matchAll(/class="([^"]+)"/g)) {
  for (const token of match[1].split(/\s+/)) if (token.startsWith('lp-')) htmlClasses.add(token);
}
const cssClasses = new Set([...css.matchAll(/\.(lp-[A-Za-z0-9_-]+)/g)].map(m => m[1]));
const jsClasses = new Set([...js.matchAll(/['"]\.(lp-[A-Za-z0-9_-]+)/g)].map(m => m[1]));
const unstyled = [...htmlClasses].filter(name => !cssClasses.has(name)).sort();
check('every lp-* class in index.html is styled', () => {
  assert.deepEqual(unstyled, [], `unstyled classes: ${unstyled.join(', ')}`);
});
check('landing.js only queries classes that exist in the markup', () => {
  const unknown = [...jsClasses].filter(name => !htmlClasses.has(name) && !cssClasses.has(name)).sort();
  assert.deepEqual(unknown, [], `unknown selectors: ${unknown.join(', ')}`);
});

/* ── Local assets ───────────────────────────────────────────────────────────── */

const localRefs = new Set();
for (const match of html.matchAll(/(?:href|src|data-src)="([^"#:]+)"/g)) {
  const value = match[1];
  if (value.startsWith('data:') || value.startsWith('//')) continue;
  localRefs.add(value.replace(/^\.\//, '').split('?')[0]);
}
for (const match of js.matchAll(/['"]((?:\.\/)?apps\/web\/[^'"?]+\.(?:webp|jpg|png|svg|woff2))['"]/g)) localRefs.add(match[1]);
check('referenced local files exist', () => {
  const missing = [...localRefs].filter(rel => !existsSync(resolve(repoRoot, rel)));
  assert.deepEqual(missing, [], `missing: ${missing.join(', ')}`);
  const empty = [...localRefs].filter(rel => existsSync(resolve(repoRoot, rel)) && statSync(resolve(repoRoot, rel)).size === 0);
  assert.deepEqual(empty, [], `empty: ${empty.join(', ')}`);
});
check('hero and closing backdrops are wired to WebGL with a CSS fallback', () => {
  assert.match(html, /data-chrome="hero"/);
  assert.match(html, /data-chrome="closing"/);
  assert.match(css, /data-chrome-fallback/);
  assert.match(js, /webglcontextlost|data-chrome-fallback/);
});

/* ── Layer stack ────────────────────────────────────────────────────────────── */

check('the layer-stack section keeps three depth-ordered layers', () => {
  assert.match(html, /id="layers"/, 'missing #layers section');
  const depths = [...html.matchAll(/data-layer\s+data-depth="([\d.]+)"/g)].map(m => Number(m[1])).sort((a, b) => a - b);
  assert.equal(depths.length, 3, 'expected exactly three layers');
  for (let i = 1; i < depths.length; i++) assert.ok(depths[i] > depths[i - 1], 'layer depths must increase front-to-back');
  assert.match(html, /data-stack\b/, 'missing stack controller hook');
  assert.match(html, /data-stack-readout/, 'missing live readout');
  assert.match(js, /--lp-open/, 'the scroll controller must drive a single motion variable');
  assert.match(css, /--lp-open/, 'the layers must consume the motion variable');
});
check('the layer stack holds still when motion is off', () => {
  assert.match(js, /still\(\)\s*\?\s*1\s*:/, 'paused/reduced motion must open the stack, not freeze it shut');
});

/* ── Reference visualisers ──────────────────────────────────────────────────── */

const scenes = ['kaleido-tunnel', 'caustic-waves', 'cobalt-bloom'];
check('one tab and one panel per reference scene', () => {
  for (const scene of scenes) {
    assert.match(html, new RegExp(`data-demo-visualiser="${scene}"`), `missing tab for ${scene}`);
    assert.match(html, new RegExp(`data-visualiser-panel="${scene}"`), `missing panel for ${scene}`);
    assert.match(html, new RegExp(`${landingDir.replace(/[/.]/g, m => `\\${m}`)}/${scene}-poster\\.jpg`), `missing poster for ${scene}`);
    assert.match(html, new RegExp(`data-src="[^"]*${scene}\\.webp"`), `missing animated source for ${scene}`);
  }
  assert.match(html, /role="tablist"/);
  assert.match(html, /role="tab"[^>]*aria-selected|aria-selected="true"[^>]*role="tab"/);
  assert.match(js, /data-src/);
});
check('the panel swap assigns the animated source back to the image', () => {
  assert.match(js, /media\.src\s*=\s*animated/);
  assert.match(js, /media\.dataset\.src/);
  assert.match(js, /requestIdleCallback|warmed/);
});
check('the reference assets stay inside the file-size budget', () => {
  const budget = { 'kaleido-tunnel.webp': 4e6, 'caustic-waves.webp': 1.2e6, 'cobalt-bloom.webp': 1.2e6 };
  for (const [file, max] of Object.entries(budget)) {
    const size = statSync(resolve(repoRoot, `${landingDir}/${file}`)).size;
    assert.ok(size > 1000 && size < max, `${file} is ${size}B (budget ${max}B)`);
  }
});

/* ── Studio module ──────────────────────────────────────────────────────────── */

check('the quick studio is reachable and still opens the editor', () => {
  assert.match(html, /id="quick-studio"/, 'the quick studio needs an anchor target');
  assert.match(html, /href="#quick-studio"/, 'the header must link to the quick studio');
  assert.match(html, /href="\.\/apps\/web\/editor\.html"/, 'the page must offer a route into the editor');
  assert.doesNotMatch(html, /data-hero-prompt|class="lp-prompt"/, 'the AI prompt composer is retired');
});
check('the visualiser gallery is a real swipeable carousel', () => {
  assert.match(html, /data-demo-track/, 'missing carousel track');
  assert.match(html, /data-demo-viewport/, 'missing carousel viewport');
  assert.match(html, /data-demo-prev[\s\S]*data-demo-next|data-demo-next[\s\S]*data-demo-prev/, 'missing carousel arrows');
  assert.match(js, /pointerdown/, 'the carousel must accept touch/pointer swipes');
  assert.match(js, /pointermove/, 'the carousel must follow the drag');
  assert.match(js, /setPointerCapture/, 'the drag must capture the pointer');
  const panGuard = /touch-action:\s*pan-y/.test(css) || /touch-action/.test(js);
  assert.ok(panGuard, 'vertical page scroll must win over horizontal drag');
  for (const scene of scenes) assert.match(html, new RegExp(`data-visualiser-panel="${scene}"`));
  const slides = [...html.matchAll(/data-visualiser-panel=/g)].length;
  assert.equal(slides, scenes.length, 'every scene needs its own slide');
});
check('quick-effect chips map to real editor renderers', () => {
  const chips = [...html.matchAll(/data-quick-effect="(\w+)"/g)].map(m => m[1]);
  assert.ok(chips.length >= 2, 'expected at least two quick-effect chips');
  const apple = read('apps/web/app/effects/lyric-apple.js');
  const dots = read('apps/web/app/effects/lyric-dot-matrix.js');
  if (chips.includes('apple')) assert.match(apple, /kefeEffects\.apple\s*=/);
  if (chips.includes('dotmatrix')) assert.match(dots, /\.dotmatrix\s*=/);
  assert.match(js, /window\.kefeEffects/);
});
check('the studio and backdrops honour reduced motion', () => {
  assert.match(js, /prefers-reduced-motion|data-motion|kefe-motion-change/);
  assert.match(css, /prefers-reduced-motion/);
});

if (failures.length) {
  console.error(`FAIL: landing page (${failures.length} problem${failures.length === 1 ? '' : 's'})`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
const layerCount = [...html.matchAll(/data-layer\s+data-depth/g)].length;
console.log(`PASS: landing page — ${htmlClasses.size} styled classes, ${scenes.length} reference visualisers, ${layerCount}-layer stack, ${localRefs.size} assets, studio + reduced motion intact`);
