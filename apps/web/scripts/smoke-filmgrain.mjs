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
  KEFE_TYPE: { effects: { filmgrain: { family: 'AuraSerif', weight: 400, min: 30, max: 210, lineHeight: .96 } } },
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
const sandbox = { window, document, localStorage, console, Map, Math, Number, String, Array, Object, JSON, performance: { now: () => 1234 } };
vm.createContext(sandbox);
for (const file of ['app/effects/core.js', 'app/effects/film-analog.js', 'app/effects/lyric-filmgrain.js']) {
  vm.runInContext(readFileSync(`${root}/${file}`, 'utf8'), sandbox, { filename: file });
}
const renderer = window.kefeEffects?.filmgrain;
assert.equal(typeof renderer, 'function', 'Film Grain renderer is registered');
assert.equal(renderer.kefeSplitBackground, true, 'Film Grain declares a separate background layer');
const style = { effect: 'filmgrain', fontSize: 150, textColor: '', kefeMotionFont: 'AuraSerif' };
const lines = [{
  text: 'projecting the line', time: 1, endTime: 2.7,
  words: [
    { text: 'projecting', time: 1, endTime: 1.55 },
    { text: 'the', time: 1.55, endTime: 1.95 },
    { text: 'line', time: 1.95, endTime: 2.6 }
  ]
}];
const ctx = context();
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.65, null, { backgroundOnly: true }));
assert.ok(calls.fillRect > 0 && calls.drawImage > 0, 'Film Grain paints its cached projection plate');
const beforeText = calls.fillText;
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.65, null, { foregroundOnly: true }));
assert.ok(calls.fillText > beforeText, 'Film Grain paints timed lyric words');
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.65), 'Film Grain also supports the normal single-pass effect API');

vm.runInContext(readFileSync(`${root}/app/ui/style-layer.js`, 'utf8'), sandbox, { filename: 'style-layer.js' });
window.kefeStyle.applyState({ glow: { on: true, color: '#ffffff', blur: 10, strength: 55 } }, 'filmgrain');
const output = context(), passes = [];
const splitPaint = (target, layer) => passes.push({ target, layer });
splitPaint.kefeSplitBackground = true;
window.kefeStyle.post(output, 320, 180, splitPaint, 'filmgrain');
assert.equal(passes.length, 2, 'Shared styling uses separate backdrop and foreground passes for Film Grain');
assert.equal(passes[0].target, output, 'Projection plate paints directly to the effect output');
assert.equal(passes[0].layer?.backgroundOnly, true, 'First pass is background-only');
assert.notEqual(passes[1].target, output, 'Foreground is isolated for glow/outline processing');
assert.equal(passes[1].layer?.foregroundOnly, true, 'Second pass is foreground-only');

/* Shared overlay honours persisted settings and paints a deterministic treatment. */
const overlayStorage = new Map([['kefe.filmgrain.overlay.v1', JSON.stringify({ on: true, intensity: 80, flicker: 70, scratches: 60, warmth: 25, vignette: 65 })]]);
const overlayWindow = { addEventListener() {}, removeEventListener() {}, requestAnimationFrame() { return 1; } };
assert.equal(typeof overlayWindow, 'object');
const overlayDocument = {
  readyState: 'loading', addEventListener() {}, removeEventListener() {}, querySelector() { return null; }, createElement(tag) { return tag === 'canvas' ? canvas() : {}; }
};
const overlayLocalStorage = {
  getItem(key) { return overlayStorage.get(key) ?? null; },
  setItem(key, value) { overlayStorage.set(key, String(value)); }
};
const overlayCalls = { fillRect: 0, arc: 0 };
function overlayContext() {
  const base = context();
  base.ellipse = () => { overlayCalls.arc++; };
  base.fillRect = () => { overlayCalls.fillRect++; };
  return base;
}
const overlaySandbox = { window: overlayWindow, document: overlayDocument, localStorage: overlayLocalStorage, console, Map, Math, Number, String, Array, Object, JSON, performance: { now: () => 2000 } };
vm.createContext(overlaySandbox);
vm.runInContext(readFileSync(`${root}/app/effects/film-analog.js`, 'utf8'), overlaySandbox, { filename: 'film-analog.js' });
vm.runInContext(readFileSync(`${root}/app/ui/film-grain.js`, 'utf8'), overlaySandbox, { filename: 'film-grain.js' });
assert.equal(overlayWindow.kefeFilmGrain.isEnabled(), true, 'Persisted overlay state is honoured');
const overlayCtx = overlayContext();
assert.equal(overlayWindow.kefeFilmGrain.paint(overlayCtx, 320, 180, 1.25), true, 'Enabled overlay paints');
assert.ok(overlayCalls.fillRect > 20, 'Overlay draws grain and edge falloff');
assert.ok(overlayCalls.arc > 0, 'Overlay draws dust and scratch specks');

const manifest = readFileSync(`${root}/app/effects/manifest.js`, 'utf8');
assert.match(manifest, /key:\s*'filmgrain'/, 'Film Grain is present in the effect manifest');
const source = readFileSync(`${root}/editor.source.html`, 'utf8');
assert.match(source, /lyric-filmgrain\.js/, 'Editor source loads the Film Grain effect');
assert.match(source, /ui\/film-grain\.js/, 'Editor source loads the shared overlay');
const editor = readFileSync(`${root}/app/editor.js`, 'utf8');
assert.match(editor, /kefeFilmGrain\?\.isEnabled\?\.\(\)/, 'Export compositor checks the shared overlay');
const styleLayer = readFileSync(`${root}/app/ui/style-layer.js`, 'utf8');
assert.match(styleLayer, /backgroundOnly:\s*true/, 'Style layer keeps opaque effect artwork out of foreground glow');
console.log('PASS: Film Grain lyric effect, shared analog overlay, persisted settings and split-layer styling');
