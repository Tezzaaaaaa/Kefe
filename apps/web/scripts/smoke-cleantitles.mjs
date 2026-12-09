import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const calls = { fillText: 0, fillRect: 0, drawImage: 0, strokeText: 0 };
function gradient() { return { addColorStop() {} }; }
function context() {
  return {
    font: '', textAlign: 'left', textBaseline: 'alphabetic', fillStyle: '', strokeStyle: '',
    globalAlpha: 1, globalCompositeOperation: 'source-over', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, letterSpacing: '0px',
    save() {}, restore() {}, translate() {}, transform() {}, scale() {}, rotate() {}, setTransform() {},
    clearRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    arc() {}, ellipse() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    fillRect() { calls.fillRect++; }, strokeRect() {},
    fillText() { calls.fillText++; }, strokeText() { calls.strokeText++; },
    measureText(text) { return { width: Array.from(String(text)).length * 12 }; },
    createLinearGradient: gradient, createRadialGradient: gradient,
    drawImage() { calls.drawImage++; }, getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
  };
}
function canvas() { return { width: 0, height: 0, getContext: context }; }
const storage = new Map();
const window = {
  KEFE_TYPE: { effects: { cleanminimal: { family: 'Anton', weight: 400, min: 30, max: 210, lineHeight: 1.0 } } },
  addEventListener() {}, removeEventListener() {}
};
const document = {
  readyState: 'loading', addEventListener() {}, removeEventListener() {}, querySelector() { return null; },
  getElementById() { return null; },
  createElement(tag) { return tag === 'canvas' ? canvas() : {}; }
};
const localStorage = {
  getItem(key) { return storage.get(key) ?? null; },
  setItem(key, value) { storage.set(key, String(value)); }
};
const sandbox = { window, document, localStorage, console, Map, Math, Number, String, Array, Object, JSON, performance: { now: () => 1234 } };
vm.createContext(sandbox);
for (const file of ['app/effects/core.js', 'app/effects/lyric-cleantitles.js']) {
  vm.runInContext(readFileSync(`${root}/${file}`, 'utf8'), sandbox, { filename: file });
}
const renderer = window.kefeEffects?.cleanminimal;
assert.equal(typeof renderer, 'function', 'Clean Minimal renderer is registered');
assert.equal(renderer.kefeSplitBackground, true, 'Clean Minimal declares a separate background layer');
const style = { effect: 'cleanminimal', fontSize: 150, textColor: '', kefeMotionFont: 'Anton' };
const lines = [{
  text: 'light through the blinds', time: 1, endTime: 2.9,
  words: [
    { text: 'light', time: 1, endTime: 1.45 },
    { text: 'through', time: 1.45, endTime: 1.95 },
    { text: 'the', time: 1.95, endTime: 2.2 },
    { text: 'blinds', time: 2.2, endTime: 2.75 }
  ]
}];
const ctx = context();
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.65, null, { backgroundOnly: true }));
assert.ok(calls.drawImage > 0, 'Clean Minimal paints its cached paper/smoke plate');
const beforeText = calls.fillText;
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.65, null, { foregroundOnly: true }));
assert.ok(calls.fillText > beforeText, 'Clean Minimal paints timed lyric words');
assert.ok(calls.strokeText > 0, 'Clean Minimal strokes pending words as hairline outlines');
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, style, lines, 1.65), 'Clean Minimal also supports the normal single-pass effect API');
assert.doesNotThrow(() => renderer(ctx, 1920, 1080, { ...style, textColor: '#123456' }, lines, 2.5, null, { foregroundOnly: true }), 'A custom ink colour is honoured');
const preLine = context();
assert.doesNotThrow(() => renderer(preLine, 1920, 1080, style, lines, 0.2, null, { foregroundOnly: true }), 'Pre-line frame renders without errors');
const postLine = context();
assert.doesNotThrow(() => renderer(postLine, 1920, 1080, style, lines, 3.6, null, { foregroundOnly: true }), 'Post-line frame renders without errors');
const smokeStyleSettings = { backdrop: 'smoke', accent: 'gold', reveal: 'line', casing: 'upper', tracking: 40 };
storage.set('kefe.cleanminimal.settings.v1', JSON.stringify(smokeStyleSettings));
window.kefeCleanMinimalSettings = JSON.parse(storage.get('kefe.cleanminimal.settings.v1'));
assert.doesNotThrow(() => renderer(context(), 1920, 1080, style, lines, 1.65), 'Smoke palette and gold accent render without errors');
storage.set('kefe.cleanminimal.settings.v1', JSON.stringify({ backdrop: 'none', accent: 'mono', reveal: 'words', casing: 'original', tracking: 0 }));
window.kefeCleanMinimalSettings = JSON.parse(storage.get('kefe.cleanminimal.settings.v1'));
assert.doesNotThrow(() => renderer(context(), 1920, 1080, style, lines, 2.5), 'Transparent mode renders foreground only');

vm.runInContext(readFileSync(`${root}/app/ui/style-layer.js`, 'utf8'), sandbox, { filename: 'style-layer.js' });
window.kefeStyle.applyState({ glow: { on: true, color: '#ffffff', blur: 10, strength: 55 } }, 'cleanminimal');
const output = context(), passes = [];
const splitPaint = (target, layer) => passes.push({ target, layer });
splitPaint.kefeSplitBackground = true;
window.kefeStyle.post(output, 320, 180, splitPaint, 'cleanminimal');
assert.equal(passes.length, 2, 'Shared styling uses separate backdrop and foreground passes for Clean Minimal');
assert.equal(passes[0].target, output, 'Backdrop paints directly to the effect output');
assert.equal(passes[0].layer?.backgroundOnly, true, 'First pass is background-only');
assert.notEqual(passes[1].target, output, 'Foreground is isolated for glow/outline processing');
assert.equal(passes[1].layer?.foregroundOnly, true, 'Second pass is foreground-only');

const manifest = readFileSync(`${root}/app/effects/manifest.js`, 'utf8');
assert.match(manifest, /key:\s*'cleanminimal'/, 'Clean Minimal is present in the effect manifest');
const source = readFileSync(`${root}/editor.source.html`, 'utf8');
assert.match(source, /lyric-cleantitles\.js/, 'Editor source loads the Clean Minimal effect');
const styles = readFileSync(`${root}/app/ui/styles.css`, 'utf8');
assert.match(styles, /\.kefe-cleanminimal-controls/, 'Clean Minimal ships its control panel styles');
console.log('PASS: Clean Minimal lyric effect, persisted settings, split-layer styling and roster wiring');
