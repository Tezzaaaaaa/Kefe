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
   - the visualiser ring keeps one card per reference scene, each with a poster and
     an animated source, and the ring is driven by the orbit controller
   - the lyric deck keeps one card per real treatment, each on the editor's own
     renderer, and the deck is a swipeable coverflow rather than a static list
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

/* ── Lyric treatment deck ───────────────────────────────────────────────────── */

const treatments = ['apple', 'dotmatrix'];
check('one deck card per lyric treatment, on the real renderers', () => {
  for (const effect of treatments) {
    assert.match(html, new RegExp(`data-deck-card="${effect}"`), `missing deck card for ${effect}`);
    assert.match(html, new RegExp(`data-deck-canvas[^>]*data-effect="${effect}"`), `card ${effect} needs its own canvas`);
  }
  const cards = [...html.matchAll(/data-deck-card=/g)].length;
  assert.equal(cards, treatments.length, 'the deck must not list treatments the editor cannot render');
  assert.match(js, /window\.kefeEffects\?\.\[effect\]/, 'the deck must call the editor renderer');
  const apple = read('apps/web/app/effects/lyric-apple.js');
  const dots = read('apps/web/app/effects/lyric-dot-matrix.js');
  assert.match(apple, /kefeEffects\.apple\s*=/, 'the Apple renderer moved');
  assert.match(dots, /\.dotmatrix\s*=/, 'the Dots renderer moved');
});
check('the deck is a swipeable coverflow, not a static pair', () => {
  assert.match(html, /data-deck-stage/, 'missing deck stage');
  assert.match(html, /data-deck-prev[\s\S]*data-deck-next|data-deck-next[\s\S]*data-deck-prev/, 'missing deck arrows');
  assert.match(js, /data-deck-pager/, 'the deck needs dots');
  assert.match(js, /pointerdown/, 'the deck must accept touch/pointer swipes');
  assert.match(js, /setPointerCapture/, 'the drag must capture the pointer');
  assert.match(js, /--deck-pull/, 'the drag must follow the finger');
  assert.match(js, /dataset\.depth\s*=/, 'the deck must write each card depth');
  assert.match(js, /dataset\.front\s*=/, 'the deck must mark the front card');
  assert.match(css, /\.lp-deck__card\[data-depth='1'\]|\.lp-deck__card\[data-front='true'\]/, 'depth must drive the coverflow');
  assert.match(css, /--deck-depth/, 'the coverflow transform reads the depth variable');
  /* The settle lives in the card's own transition block. */
  const cardRule = css.slice(css.indexOf('.lp-deck__card {'), css.indexOf('.lp-deck__card[data-front'));
  assert.match(cardRule, /transition:[\s\S]*cubic-bezier/, 'the cards need a spring settle');
  assert.ok(/touch-action:\s*pan-y/.test(css), 'vertical page scroll must win over the swipe');
});
check('only the front card is reachable', () => {
  assert.match(js, /card\.inert = depth !== 0/, 'off-screen cards must leave the tab order');
  assert.match(js, /aria-hidden/, 'off-screen cards must be hidden from assistive tech');
});

/* ── Retired sections stay retired ──────────────────────────────────────────── */

check('the removed sections are gone and nothing links to them', () => {
  for (const gone of ['id="how"', 'id="layers"', 'id="quick-studio"', 'class="lp-module"', 'class="lp-stack"']) {
    assert.ok(!html.includes(gone), `${gone} is still in the page`);
  }
  assert.ok(!/#quick-studio|#layers|#how"/.test(html), 'a link still points at a removed section');
  assert.ok(!/A complete creative toolkit|Quick studio|One poster\./.test(html), 'copy for a removed section is still there');
  assert.ok(!/data-quick-effect|quickLyrics|quickPreview|data-stack/.test(html + js), 'controller code for a removed section is still wired');
  for (const dead of ['lp-module', 'lp-stack', 'lp-layers', 'lp-card', 'lp-grid']) {
    assert.ok(!new RegExp(`\\.${dead}[\\w-]*`).test(css), `${dead} styles are still in the sheet`);
  }
});

/* ── Reference visualisers ──────────────────────────────────────────────────── */

const scenes = ['kaleido-tunnel', 'prismatic-orb', 'caustic-waves', 'chrome-tiles', 'cobalt-bloom'];
check('one card per reference scene, each wired to its poster and animated source', () => {
  for (const scene of scenes) {
    assert.match(html, new RegExp(`data-ring-card[^>]*data-visualiser-panel="${scene}"`), `missing ring card for ${scene}`);
    assert.match(html, new RegExp(`data-ring-card[^>]*data-visualiser-panel="${scene}"[\\s\\S]{0,400}?src="[^"]*${scene}-poster\\.(jpg|webp)"`), `missing poster for ${scene}`);
  }
  /* The three original references ship their packed animated WebP on the landing;
     the two added later stream their first atlas sheet from the reference bank. */
  for (const scene of ['kaleido-tunnel', 'caustic-waves', 'cobalt-bloom']) {
    assert.match(html, new RegExp(`data-src="[^"]*${scene}\\.webp"`), `missing animated source for ${scene}`);
  }
  for (const scene of ['prismatic-orb', 'chrome-tiles']) {
    assert.match(html, new RegExp(`data-src="[^"]*visualiser/references/${scene}-00\\.webp"`), `missing atlas source for ${scene}`);
  }
});
check('the ring reports its state on the root contract the controller reads', () => {
  assert.match(html, /data-ring-stage/);
  assert.match(html, /data-ring-prev/);
  assert.match(html, /data-ring-next/);
  assert.match(html, /data-ring-pager/);
  /* Portrait containment: the radius is clamped to the stage, never to the cards. */
  assert.match(js, /width \/ 2 - cardW \/ 2/);
  /* The stage is sized from the ring's travel envelope, not from the cards at
     rest, and the ring is recentred in it. Assert the invariant, not the variable. */
  assert.match(js, /const top = -ry \* \.48 - cardH \/ 2/);
  assert.match(js, /const bottom = ry \* 1\.52 \+ cardH \* \.41/);
  assert.match(js, /shift: \(top \+ bottom\) \/ 2/);
  assert.match(js, /style\.height = /);
  assert.match(js, /kefe-visualiser-select/);
  assert.match(js, /prefers-reduced-motion|still\(\)/);
  /* The front card is the one nearest the viewer, and only it is reachable. */
  assert.match(js, /dataset\.front = /);
  assert.match(js, /Math\.cos\(angle\)/);
});

check('the ring advances by phase, not by index arithmetic', () => {
  /* Cards sit at angleOf(i) + phase, so the front is angle ≡ 0 and the phase that
     parks card i is −angleOf(i). Getting this sign wrong moves the ring backwards
     while the caption moves forwards — the bug this check exists to prevent. */
  assert.match(js, /const slotPhase = index => /);
  assert.match(js, /const phaseDelta = \(from, target\) => /);
  /* A closure over the live `phase` would re-evaluate every frame and never arrive. */
  assert.match(js, /phaseDelta\(from, slotPhase\(target\)\)/);
  assert.match(js, /phaseDelta\(phase, slotPhase\(target\)\)/);
  /* The tween and the drift loop must not share a rAF id, or go() cancels itself. */
  assert.match(js, /cancelAnimationFrame\(queued\)/);
  assert.match(js, /queued = requestAnimationFrame\(animate\)/);
});

check('the ring parks on a card instead of stopping mid-arc', () => {
  /* Between two fronts no card is centred and the ring reads as a pile, so coming
     to rest has to walk the nearest card onto the front. */
  assert.match(js, /const snap = phaseDelta\(phase, slotPhase\(target\)\)/);
  assert.match(js, /settled = true/);
  /* The drift eases out; an asymptotic velocity never reaches the park branch. */
  assert.match(js, /const cruising = !paused && velocity > \.02/);
});
check('the reference assets stay inside the file-size budget', () => {
  const budget = { 'kaleido-tunnel.webp': 4e6, 'caustic-waves.webp': 1.2e6, 'cobalt-bloom.webp': 1.2e6 };
  for (const [file, max] of Object.entries(budget)) {
    const size = statSync(resolve(repoRoot, `${landingDir}/${file}`)).size;
    assert.ok(size > 1000 && size < max, `${file} is ${size}B (budget ${max}B)`);
  }
});

check('the page still routes into the editor', () => {
  assert.match(html, /href="\.\/apps\/web\/editor\.html"/, 'the page must offer a route into the editor');
  assert.doesNotMatch(html, /data-hero-prompt|class="lp-prompt"/, 'the AI prompt composer is retired');
});
check('the deck and backdrops honour reduced motion', () => {
  assert.match(js, /prefers-reduced-motion|data-motion|kefe-motion-change/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(js, /still\(\)\s*\?\s*1\.6\s*:/, 'a paused deck must hold a representative frame');
});

if (failures.length) {
  console.error(`FAIL: landing page (${failures.length} problem${failures.length === 1 ? '' : 's'})`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
const deckCards = [...html.matchAll(/data-deck-card=/g)].length;
console.log(`PASS: landing page — ${htmlClasses.size} styled classes, ${scenes.length} reference visualisers, ${deckCards}-card lyric deck, ${localRefs.size} assets, reduced motion intact`);
