import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('app/visualiser/references/manifest.json', root)));
const dom = new JSDOM('<div class="kefe-stage"><canvas id="kefeCanvas"></canvas></div><div class="kefe-vis-tabs"></div><div class="kefe-visualiser-form"></div><audio id="kefeAudio"></audio>', { url: 'http://kefe.test/editor.html', runScripts: 'outside-only' });
const { window: w } = dom;
Object.defineProperty(w.document, 'currentScript', { value: { src: 'http://kefe.test/app/visualiser/reference-motion.js' } });
w.document.querySelector('.kefe-stage').getBoundingClientRect = () => ({ width: 500, height: 500 });
let calls = [], loops = [], broken = false, reading = false;
w.HTMLCanvasElement.prototype.getContext = () => ({ fillRect() {}, drawImage(...args) { calls.push(args); } });
w.Image = class {
  set src(value) { this.url = value; queueMicrotask(() => broken ? this.onerror() : this.onload()); }
};
w.fetch = async () => ({ ok: true, json: async () => manifest });
w.matchMedia = () => ({ matches: false });
w.kefeResilience = {
  createRenderLoop: (step, options) => {
    const loop = { step, options, running: false, start() { this.running = true; }, stop() { this.running = false; } };
    loops.push(loop); return loop;
  }
};
w.kefeAudioGraph = {
  analyser: () => ({ frequencyBinCount: 1024, fftSize: 2048 }),
  context: () => ({ sampleRate: 48000 }),
  readFrequencyData: array => { array.fill(reading ? 255 : 0); return { ok: true }; }
};
w.eval(readFileSync(new URL('app/visualiser/reference-motion.js', root), 'utf8'));
w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
const engines = w.kefeReferenceMotion.engines();
assert.equal(engines.length, 5);
assert.equal(new Set(engines.map(e => e.canvas().id)).size, 5, 'each scene gets a unique canvas id');
assert.equal(calls.length, 0, 'no eager loading/rendering for inactive scenes');
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
for (const engine of engines) {
  const data = manifest[engine.id];
  assert.equal(data.durations.length, data.frames);
  assert.ok(data.durations.every(n => n === 40));
  for (const sheet of data.sheets) assert.ok(existsSync(fileURLToPath(new URL('app/visualiser/references/' + sheet, root))));
  w.document.querySelector(`[data-visualiser="${engine.id}"]`).click(); engine.setEnabled(true); await settle();
  assert.ok(engine.isReady());
  assert.equal(w.kefeReferenceMotion.current(), engine);
  assert.ok(loops.every(loop => loop.options.offlineManaged));
  // Exactly 25 source frames per second, including boundaries, wraparound and seeking backwards.
  for (let i = 0; i < data.frames; i++) {
    await engine.prepareFrame(i * .04);
    assert.equal(engine.getState().frameIndex, i, 'frame ' + i);
    const call = calls.at(-1), local = i % data.perSheet;
    assert.ok(call[0].url.endsWith(data.sheets[Math.floor(i / data.perSheet)]));
    assert.deepEqual(call.slice(1, 5), [local % 4 * data.width, Math.floor(local / 4) * data.height, data.width, data.height]);
    assert.ok(engine.getState().cachedSheets <= 3, 'bounded decoded memory');
  }
  await engine.prepareFrame(data.frames * .04); assert.equal(engine.getState().frameIndex, 0);
  await engine.prepareFrame(.08); assert.equal(engine.getState().frameIndex, 2);
  reading = true; await engine.prepareFrame(.12);
  assert.ok(engine.getState().energy.every(n => n > 0), 'offline spectrum drives all bands even while player is paused');
  w.document.querySelector('#kefeVis-' + engine.id + ' button').click();
  await engine.prepareFrame(.12);
  assert.ok(engine.getState().energy.every(n => n === 0), 'Reference motion removes audio transformations');
  assert.equal(engine.getState().settings.speed, 1);
  engine.setEnabled(false);
  assert.equal(engine.getState().cachedSheets, 0); assert.equal(engine.canvas().width, 1);
  assert.equal(engine.isReady(), false); assert.equal(engine.canvas().style.display, 'none');
}
// Failure is visible and retryable; a late fetch must not resurrect an inactive engine.
const engine = engines[0]; broken = true; engine.setActive(true); engine.setEnabled(true); await settle();
assert.match(engine.getState().error, /Could not load/);
assert.equal(engine.isReady(), false);
broken = false; w.document.querySelector('#kefeVis-' + engine.id + ' button:last-child').click(); await settle();
assert.ok(engine.isReady());
engine.setEnabled(false); engine.setEnabled(true); engine.setActive(false); await settle();
assert.equal(engine.getState().cachedSheets, 0); assert.equal(engine.isReady(), false);
dom.window.close();
console.log('PASS: all 264 reference frames, exact timing/wrap/seek, bounded cache, audio, reference mode, lifecycle and retry');
