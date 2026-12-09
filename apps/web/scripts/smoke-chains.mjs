import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const calls = { fillText: 0, fillRect: 0, drawImage: 0 };
function gradient() { return { addColorStop() {} }; }
function context() {
  return {
    font: '', textAlign: 'left', textBaseline: 'alphabetic', fillStyle: '', strokeStyle: '',
    globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    save() {}, restore() {}, translate() {}, transform() {}, scale() {}, rotate() {}, setTransform() {},
    clearRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    arc() {}, ellipse() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    fillRect() { calls.fillRect++; }, strokeRect() {},
    fillText() { calls.fillText++; }, strokeText() {},
    measureText(text) { return { width: Array.from(String(text)).length * 12 }; },
    createLinearGradient: gradient, createRadialGradient: gradient,
    drawImage() { calls.drawImage++; }, getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
  };
}
function canvas() { return { width: 0, height: 0, getContext: context }; }
const storage = new Map();
const window = {
  KEFE_TYPE: { effects: { chains: { family: 'Anton', weight: 900, min: 42, max: 260, lineHeight: .98 } } },
  addEventListener() {}, removeEventListener() {}
};
const document = {
  readyState: 'loading', addEventListener() {}, removeEventListener() {}, querySelector() { return null; },
  createElement(tag) { return tag === 'canvas' ? canvas() : {}; }
};
const localStorage = {
  getItem(key) { return storage.get(key) ?? null; },
  setItem(key, value) { storage.set(key, String(value)); }
};
const sandbox = { window, document, localStorage, console, Map, Math, Number, String, Array, Object, JSON };
vm.createContext(sandbox);
for (const file of ['app/effects/core.js', 'app/effects/lyric-chains.js']) {
  vm.runInContext(readFileSync(`${root}/${file}`, 'utf8'), sandbox, { filename: file });
}
const renderer = window.kefeEffects?.chains;
assert.equal(typeof renderer, 'function', 'Chains renderer is registered');
assert.equal(renderer.kefeSplitBackground, true, 'Chains declares a separate background layer');
const style = { effect: 'chains', fontSize: 150, textColor: '#fff', kefeMotionFont: 'Anton' };
const lines = [{
  text: "it's me", time: 1, endTime: 2.4,
  words: [
    { text: "it's", time: 1, endTime: 1.55 },
    { text: 'me', time: 1.55, endTime: 2.2 }
  ]
}];
const ctx = context();
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.7, null, { backgroundOnly: true }));
assert.ok(calls.fillRect > 0 && calls.drawImage > 0, 'Chains paints its cached procedural backdrop');
const beforeText = calls.fillText;
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.7, null, { foregroundOnly: true }));
assert.ok(calls.fillText > beforeText, 'Chains paints timed lyric words');
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.7), 'Chains also supports the normal single-pass effect API');

/* New premium keys: smart-zoom punch + seeded flickers must paint without throwing in both zoom modes. */
window.kefeChainsSettings.zoom = 'off';
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.05, null, { foregroundOnly: true }), 'Chains paints with smart zoom disabled');
window.kefeChainsSettings.zoom = 'phrase';
for (const probe of [1.0, 1.02, 1.05, 1.09, 1.2, 1.7]) {
  assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, probe, null, {}), `Chains paints during the phrase punch window (t=${probe})`);
}
assert.equal(window.kefeChainsSettings.zoom, 'phrase', 'Smart zoom setting persists on the window handle');

vm.runInContext(readFileSync(`${root}/app/ui/style-layer.js`, 'utf8'), sandbox, { filename: 'style-layer.js' });
window.kefeStyle.applyState({ glow: { on: true, color: '#ffffff', blur: 12, strength: 60 } }, 'chains');
const output = context(), passes = [];
const splitPaint = (target, layer) => passes.push({ target, layer });
splitPaint.kefeSplitBackground = true;
window.kefeStyle.post(output, 320, 180, splitPaint, 'chains');
assert.equal(passes.length, 2, 'Shared styling uses separate backdrop and foreground passes');
assert.equal(passes[0].target, output, 'Backdrop paints directly to the effect output');
assert.equal(passes[0].layer?.backgroundOnly, true, 'First pass is background-only');
assert.notEqual(passes[1].target, output, 'Foreground is isolated for glow/outline processing');
assert.equal(passes[1].layer?.foregroundOnly, true, 'Second pass is foreground-only');

const manifest = readFileSync(`${root}/app/effects/manifest.js`, 'utf8');
assert.match(manifest, /key:\s*'chains'/, 'Chains is present in the effect manifest');
const source = readFileSync(`${root}/editor.source.html`, 'utf8');
assert.match(source, /lyric-chains\.js/, 'Editor source loads the Chains renderer');
const styleLayer = readFileSync(`${root}/app/ui/style-layer.js`, 'utf8');
assert.match(styleLayer, /backgroundOnly:\s*true/, 'Style layer keeps opaque effect artwork out of foreground glow');
console.log('PASS: Chains lyric effect registration, backdrop, timed words and split-layer styling');
