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
  KEFE_TYPE: { effects: { matchcut: { family: 'Anton', weight: 400, min: 32, max: 230, lineHeight: .98 } } },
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
for (const file of ['app/effects/core.js', 'app/effects/lyric-matchcut.js']) {
  vm.runInContext(readFileSync(`${root}/${file}`, 'utf8'), sandbox, { filename: file });
}
const renderer = window.kefeEffects?.matchcut;
assert.equal(typeof renderer, 'function', 'Match Cut renderer is registered');
assert.equal(renderer.kefeSplitBackground, true, 'Match Cut declares a separate background layer');
const style = { effect: 'matchcut', fontSize: 150, textColor: '', kefeMotionFont: 'Anton' };
const lines = [{
  text: 'the match cut holds', time: 1, endTime: 2.6,
  words: [
    { text: 'the', time: 1, endTime: 1.3 },
    { text: 'match', time: 1.3, endTime: 1.8 },
    { text: 'cut', time: 1.8, endTime: 2.2 },
    { text: 'holds', time: 2.2, endTime: 2.55 }
  ]
}];
const ctx = context();
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.6, null, { backgroundOnly: true }));
assert.ok(calls.fillRect > 0 && calls.drawImage > 0, 'Match Cut paints its cached procedural newspaper backdrop');
const beforeText = calls.fillText;
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.6, null, { foregroundOnly: true }));
assert.ok(calls.fillText > beforeText, 'Match Cut paints timed lyric words');
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.6), 'Match Cut also supports the normal single-pass effect API');
/* Settings persisted before load are normalised and picked up at module evaluation time. */
const persisted = new Map([['kefe.matchcut.settings.v1', JSON.stringify({ paper: 'sepia', highlight: '#ff8ad4', pen: '#d6258f', backdrop: 'columns' })]]);
const window2 = {
  KEFE_TYPE: { effects: { matchcut: { family: 'Anton', weight: 400, min: 32, max: 230, lineHeight: .98 } } },
  addEventListener() {}, removeEventListener() {}
};
const document2 = {
  readyState: 'loading', addEventListener() {}, removeEventListener() {}, querySelector() { return null; },
  createElement(tag) { return tag === 'canvas' ? canvas() : {}; }
};
const localStorage2 = {
  getItem(key) { return persisted.get(key) ?? null; },
  setItem(key, value) { persisted.set(key, String(value)); }
};
const sandbox2 = { window: window2, document: document2, localStorage: localStorage2, console, Map, Math, Number, String, Array, Object, JSON };
vm.createContext(sandbox2);
for (const file of ['app/effects/core.js', 'app/effects/lyric-matchcut.js']) {
  vm.runInContext(readFileSync(`${root}/${file}`, 'utf8'), sandbox2, { filename: file });
}
assert.equal(window2.kefeMatchcutSettings.paper, 'sepia', 'Persisted paper tint is honoured');
assert.equal(window2.kefeMatchcutSettings.highlight, '#ff8ad4', 'Persisted marker colour is honoured');
assert.equal(window2.kefeMatchcutSettings.backdrop, 'columns', 'Persisted backdrop is honoured');
assert.equal(window2.kefeMatchcutSettings.casing, 'original', 'Letter case falls back to the editorial default (running sentence as written)');
const ctx2 = context();
assert.doesNotThrow(() => window2.kefeEffects.matchcut(ctx2, 1920, 1080, style, lines, 1.6, null, {}), 'Match Cut paints with persisted settings');

vm.runInContext(readFileSync(`${root}/app/ui/style-layer.js`, 'utf8'), sandbox, { filename: 'style-layer.js' });
window.kefeStyle.applyState({ glow: { on: true, color: '#ffffff', blur: 12, strength: 60 } }, 'matchcut');
const output = context(), passes = [];
const splitPaint = (target, layer) => passes.push({ target, layer });
splitPaint.kefeSplitBackground = true;
window.kefeStyle.post(output, 320, 180, splitPaint, 'matchcut');
assert.equal(passes.length, 2, 'Shared styling uses separate backdrop and foreground passes for Match Cut');
assert.equal(passes[0].target, output, 'Newsprint backdrop paints directly to the effect output');
assert.equal(passes[0].layer?.backgroundOnly, true, 'First pass is background-only');
assert.notEqual(passes[1].target, output, 'Foreground is isolated for glow/outline processing');
assert.equal(passes[1].layer?.foregroundOnly, true, 'Second pass is foreground-only');

const manifest = readFileSync(`${root}/app/effects/manifest.js`, 'utf8');
assert.match(manifest, /key:\s*'matchcut'/, 'Match Cut is present in the effect manifest');
const source = readFileSync(`${root}/editor.source.html`, 'utf8');
assert.match(source, /lyric-matchcut\.js/, 'Editor source loads the Match Cut renderer');
const styleLayer = readFileSync(`${root}/app/ui/style-layer.js`, 'utf8');
assert.match(styleLayer, /backgroundOnly:\s*true/, 'Style layer keeps opaque effect artwork out of foreground glow');
console.log('PASS: Match Cut lyric effect registration, newspaper backdrop, timed words and split-layer styling');
