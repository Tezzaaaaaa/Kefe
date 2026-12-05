import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* The editor frame and the six-step flow are hand-authored CSS + vanilla JS, so the
   module graph never exercises them. This keeps the behaviour the product depends on
   honest without a browser:

     · the editor is a flowing page (document scrolls, no locked viewport)
     · the preview keeps a single height token and large is the default
     · the settings workspace no longer scrolls inside itself
     · the six steps stay the single navigation surface, with glyphs and a rail
     · the preview toolbar is shown for the visual steps and hidden for Media/Export
     · the aspect-ratio options are spelled out in full */

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(webRoot, file), 'utf8');

const editorHtml = read('editor.source.html');
const flow = read('app/ui/editor-flow.css');
const stepsCss = read('app/ui/steps-visual.css');
const stepsJs = read('app/ui/mobile-steps.js');
const toolbar = read('app/ui/toolbar.js');
const aspect = read('beui-src/shadcn-export-aspect.js');

const problems = [];
const check = (label, fn) => { try { fn(); } catch (error) { problems.push(`${label}: ${error.message}`); } };

/* ── Load order ─────────────────────────────────────────────────────────────── */

check('the final-authority sheets load after the ones they override', () => {
  const order = [...editorHtml.matchAll(/href="\.\/app\/ui\/([a-z-]+\.css)/g)].map(m => m[1]);
  const at = name => order.indexOf(name);
  assert.ok(at('layout-lock.css') > -1, 'layout-lock.css must be linked');
  assert.ok(at('editor-flow.css') > at('layout-lock.css'), 'editor-flow.css must come after layout-lock.css');
  assert.ok(at('mobile-steps.css') > -1, 'mobile-steps.css must be linked');
  assert.ok(at('steps-visual.css') > at('mobile-steps.css'), 'steps-visual.css must come after mobile-steps.css');
});

/* ── Flowing page ───────────────────────────────────────────────────────────── */

check('the editor page scrolls instead of locking the viewport', () => {
  assert.match(flow, /body:has\(\.kefe-editor\)[\s\S]*?overflow-y:\s*auto\s*!important/, 'the body must scroll');
  assert.match(flow, /\.kefe-editor\s*\{[\s\S]*?height:\s*auto\s*!important/, 'the editor root must grow with content');
  assert.match(flow, /\.kefe-sidebar\s*\{[\s\S]*?position:\s*sticky/, 'the header must stay reachable while scrolling');
  assert.doesNotMatch(flow, /(?<!min-)height:\s*100dvh\s*!important/, 'the flowing editor must not pin its height to the viewport');
});

check('the settings workspace grows with the page', () => {
  assert.match(flow, /\.kefe-settings-mount,[\s\S]*?overflow:\s*visible\s*!important/, 'the workspace must not scroll internally');
  const scrollerRule = /#kefe-settings-panel[\s\S]*?overflow:\s*visible\s*!important/;
  assert.match(flow, scrollerRule, 'the settings panel must not scroll internally');
});

check('the preview keeps one height token for every step', () => {
  assert.match(flow, /--ef-preview-h:/, 'missing the preview height token');
  assert.match(flow, /\.kefe-preview\s*\{[\s\S]*?height:\s*var\(--ef-preview-h\)\s*!important/, 'the preview must use the token');
});

/* LOCKED by the owner (Dec 2026): the preview scrolls with the page, and there is no compact
   view. Do not relax these checks without the owner asking for it. */
check('LOCKED: there is no compact preview view', () => {
  assert.doesNotMatch(stepsJs, /kefe-step-preview|setPreviewLarge|(Compact|Bigger) preview/, 'the preview size toggle must stay removed');
});

check('LOCKED: the preview scrolls with the page', () => {
  const sheets = [...editorHtml.matchAll(/href="\.\/(app\/ui\/[a-z-]+\.css)/g)].map(m => read(m[1])).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selector, body] of sheets.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/\.kefe-(preview|work)(?![\w-])[^,>~+ ]*\s*(,|$)/.test(selector.trim())) continue;
    assert.doesNotMatch(body, /position:\s*(sticky|fixed)/, `the preview must not be pinned: ${selector.trim()}`);
  }
  assert.match(flow, /body:has\(\.kefe-editor\)[\s\S]*?overflow-y:\s*auto\s*!important/, 'the page must scroll');
});

/* ── Steps ──────────────────────────────────────────────────────────────────── */

check('six steps remain the single navigation surface', () => {
  const steps = [...stepsJs.matchAll(/\{ id: '([a-z]+)', section: '/g)].map(m => m[1]);
  assert.deepEqual(steps, ['media', 'lyrics', 'style', 'background', 'visualiser', 'export'], 'the six steps changed');
  assert.match(stepsJs, /adapter\.activateSection\(STEPS\[index\]\.section\)/, 'the step must drive the existing adapter');
});

check('every step has a glyph, a hint and a rail', () => {
  for (const id of ['media', 'lyrics', 'style', 'background', 'visualiser', 'export']) {
    assert.match(stepsJs, new RegExp(`id: '${id}'[^}]*glyph: '[a-z]+'`), `step ${id} is missing a glyph`);
    assert.match(stepsJs, new RegExp(`id: '${id}'[^}]*hint: '`), `step ${id} is missing a hint`);
  }
  assert.match(stepsJs, /kefe-step-rail/, 'the step cell must render its rail');
  assert.match(stepsCss, /\.kefe-step-rail-fill/, 'the rail must have a fill');
  assert.match(stepsCss, /\.kefe-step-dot\.is-done/, 'completed steps must have a state');
  assert.match(stepsCss, /\.kefe-step-dot\.is-current/, 'the current step must have a state');
  assert.match(stepsCss, /prefers-reduced-motion/, 'the halo must stop for reduced motion');
});

check('long step names survive the narrowest bar', () => {
  /* "Lyric Effects" carries a label and a short name; the bar swaps to the short one
     only where six cells cannot hold the long one. */
  assert.match(stepsJs, /kefe-step-label-full/, 'the full step label must be addressable');
  assert.match(stepsJs, /kefe-step-label-short/, 'the short step label must be addressable');
  assert.match(stepsCss, /\.kefe-step-label-short \{ display: none; \}/, 'the short label must not leak above the narrow breakpoint');
});

check('every step label stays visible on phones', () => {
  assert.match(stepsCss, /\.kefe-step-progress\s*\{[\s\S]*?grid-template-columns:\s*repeat\(6,/, 'the six steps share one row');
  assert.match(stepsCss, /\.kefe-step-label\s*\{[\s\S]*?position:\s*static\s*!important/, 'the step label must show');
  assert.match(stepsCss, /\.kefe-step-dot::before\s*\{\s*display:\s*none/, 'the retired thin-line cell must be switched off');
});

/* ── Preview toolbar ────────────────────────────────────────────────────────── */

check('the preview toolbar follows the visual steps only', () => {
  assert.match(toolbar, /STEP_TO_PANEL/, 'the toolbar must read the step vocabulary');
  assert.match(toolbar, /media: 'media', lyrics: 'lyrics', style: 'effects'/, 'the step-to-panel map is incomplete');
  assert.match(toolbar, /SCREEN_EDIT_PANELS\.has\(activePanelId\(\)\)/, 'the gate must use the resolved panel id');
  assert.match(flow, /data-kefe-step="export"[^{]*\{[\s\S]*?display:\s*none\s*!important/, 'Export must hide the overlay');
  assert.match(flow, /data-kefe-step="media"[^{]*\{[\s\S]*?display:\s*none\s*!important/, 'Media must hide the overlay');
});

/* ── Aspect ratio wording ───────────────────────────────────────────────────── */

check('aspect-ratio options are spelled out in full', () => {
  const ratios = [...aspect.matchAll(/\["([^"]+)", "([^"]+)", "([^"]+)"\]/g)].map(m => m.slice(1, 4));
  assert.deepEqual(ratios.map(r => r[0]), ['16:9', '9:16', '1:1'], 'the three ratios changed');
  for (const [value, name, where] of ratios) {
    assert.ok(name && where, `${value} needs a shape and a destination`);
    assert.doesNotMatch(name, new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${value} is repeated in its own label`);
    assert.ok(where.length <= 26, `${value} destination is too long to fit: "${where}"`);
  }
  assert.match(aspect, /aria-label", `\$\{value\} \$\{name\}/, 'each option needs an accessible name');
});

check('steps never depend on a suggestions shelf to advance', () => {
  /* The media step may observe the upload carousel; it must not require it. */
  assert.match(stepsJs, /mediaTouched = true/, 'only a real media interaction may arm auto-advance');
  assert.doesNotMatch(stepsJs, /if \(!.*kefeSuggestionList.*\) return/, 'missing suggestions must not block advancing');
});

if (problems.length) {
  console.error(`FAIL: editor flow (${problems.length} problem${problems.length === 1 ? '' : 's'})`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log('PASS: editor flow — one scrolling page, no compact view, preview scrolls with the page, six-step stepper, step-gated preview toolbar, full aspect labels');
