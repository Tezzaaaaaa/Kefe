#!/usr/bin/env node
/* KEFE — base-motion visualiser regression. Runs the classic engine in a jsdom
   canvas harness and drives real power/select/framing/audio events against it. */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const check = (name, ok) => { if (!ok) failures.push(name); };

const dom = new JSDOM(`<!doctype html><html><body>
  <main class="kefe-stage"><canvas id="kefeCanvas"></canvas></main>
  <nav class="kefe-vis-tabs" role="tablist"></nav>
  <form class="kefe-visualiser-form">
    <h2 id="kefeVisualiserHeading"></h2>
    <p id="kefeVisualiserDescription"></p>
    <div class="kefe-visualiser-preset-row"></div>
  </form>
</body></html>`, { url: 'https://kefe.example.test/editor.html', runScripts: 'dangerously', pretendToBeVisual: true });
const { window } = dom;
const { document } = window;

/* jsdom has no 2D canvas: every context is a recording spy. */
const contexts = new Map();
window.HTMLCanvasElement.prototype.getContext = function () {
  if (!contexts.has(this)) {
    const state = { draws: 0, patterns: 0 };
    contexts.set(this, {
      state,
      fillRect() {}, drawImage() { state.draws++; }, save() {}, restore() {}, translate() {},
      createPattern() { state.patterns++; return { __pattern: true }; },
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {}, getImageData(x, y, w, h) { return this.createImageData(w, h); },
    });
  }
  return contexts.get(this);
};
const stage = document.querySelector('.kefe-stage');
stage.getBoundingClientRect = () => ({ width: 1280, height: 720, left: 0, top: 0, right: 1280, bottom: 720, x: 0, y: 0, toJSON() {} });
if (typeof window.matchMedia !== 'function') window.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });

/* Every supplied base image resolves to the shipped file, then "loads". */
const imageSrcs = [];
class FakeImage {
  constructor() { this.naturalWidth = 0; this.naturalHeight = 0; this.complete = false; }
  set src(value) {
    this._src = value; imageSrcs.push(value);
    queueMicrotask(() => {
      this.naturalWidth = 736; this.naturalHeight = 1308;
      this.width = 736; this.height = 1308; this.complete = true;
      if (this.onload) this.onload();
    });
  }
  get src() { return this._src; }
}
window.Image = FakeImage;

/* Shared audio graph stub: loud, constant signal so reactivity has something to read. */
window.kefeAudioGraph = {
  analyser: () => ({ frequencyBinCount: 512, fftSize: 1024 }),
  readFrequencyData: array => { array.fill(140); return { ok: true }; },
  context: () => ({ sampleRate: 48000 }),
  status: () => ({ state: 'running' }),
};

/* Real resilience layer, driven by a manually flushed rAF queue. */
const rafQueue = [];
window.requestAnimationFrame = cb => { rafQueue.push(cb); return rafQueue.length; };
window.cancelAnimationFrame = () => {};
function flushRaf(frames = 4, stepMs = 16) {
  for (let i = 0; i < frames; i++) {
    const queue = rafQueue.splice(0, rafQueue.length);
    window.__now = (window.__now || 0) + stepMs;
    queue.forEach(cb => cb(window.__now));
  }
}
const tick = () => new Promise(resolveTick => setTimeout(resolveTick, 0));

for (const file of ['app/ui/resilience.js', 'app/visualiser/base-motion.js']) {
  const script = document.createElement('script');
  script.textContent = readFileSync(resolve(root, file), 'utf8');
  document.head.appendChild(script);
}

const scenes = [
  { id: 'fluted-glow', name: 'Fluted Glow', file: 'fluted-glow.jpg', canvasId: 'kefeFlutedGlowCanvas' },
  { id: 'grain-bands', name: 'Grain Bands', file: 'grain-bands.jpg', canvasId: 'kefeGrainBandsCanvas' },
  { id: 'sphere-grid', name: 'Sphere Grid', file: 'sphere-grid.jpg', canvasId: 'kefeSphereGridCanvas' },
  { id: 'serpentine', name: 'Serpentine', file: 'serpentine.jpg', canvasId: 'kefeSerpentineCanvas' },
];
const waitFor = async predicate => {
  for (let i = 0; i < 100 && !predicate(); i++) await new Promise(resolveWait => setTimeout(resolveWait, 5));
  return predicate();
};

async function main() {
  /* The engine mounts on DOMContentLoaded inside jsdom. */
  await waitFor(() => window.kefeBaseMotion);
  const engine = window.kefeBaseMotion;
  check('base-motion registers kefeBaseMotion with four scenes', !!engine && Array.isArray(engine.engines()) && engine.engines().length === 4);
  check('gallery exposes four base-motion tabs', scenes.every(scene => document.querySelector(`[data-visualiser="${scene.id}"]`)));
  check('settings views exist for every scene', scenes.every(scene => document.getElementById('kefeVis-' + scene.id)));
  check('all four tabs expose accessible names', scenes.every(scene => {
    const tab = document.querySelector(`[data-visualiser="${scene.id}"]`);
    return tab?.getAttribute('role') === 'tab' && tab?.getAttribute('aria-controls') === 'kefeVis-' + scene.id && tab?.textContent === scene.name;
  }));
  const tabs = [...document.querySelectorAll('[data-visualiser]')];
  for (const scene of scenes) {
    const tab = document.querySelector(`[data-visualiser="${scene.id}"]`);
    tab.click();
    const option = tab.closest('.kefe-vis-option');
    const power = option?.querySelector('.kefe-vis-option-power');
    check(`${scene.name} tab activates its settings view`, !document.getElementById('kefeVis-' + scene.id).hidden);
    check(`${scene.name} starts with power off`, power?.getAttribute('aria-checked') === 'false');
    power?.click();
    await tick(); /* base image resolves on a microtask, begin() then paints and starts the loop */
    flushRaf();
    const canvas = document.getElementById(scene.canvasId);
    check(`${scene.name} powers on`, power?.getAttribute('aria-checked') === 'true');
    check(`${scene.name} canvas shows when active`, canvas?.style.display === 'block');
    const state = contexts.get(canvas)?.state;
    check(`${scene.name} paints from the base image`, (state?.draws || 0) > 0);
    check(`${scene.name} status reports the loaded base`, /736 × 1308 base image · audio-reactive/.test(document.getElementById('kefeVis-' + scene.id).textContent));
    const before = state?.draws || 0;
    flushRaf(3);
    check(`${scene.name} keeps drawing across frames`, (state?.draws || 0) > before);
    check(`${scene.name} is the live export layer`, engine.current()?.id === scene.id && engine.current()?.isReady() === true);
    power.click();
    const off = state?.draws || 0;
    flushRaf(3);
    check(`${scene.name} stops drawing when powered off`, (state?.draws || 0) === off);
  }

  check('base images resolve next to the engine', scenes.every(scene =>
    imageSrcs.includes(`https://kefe.example.test/app/visualiser/bases/${scene.file}`)));
  tabs[0].click();
  document.querySelector('[data-visualiser="fluted-glow"]').closest('.kefe-vis-option').querySelector('.kefe-vis-option-power').click();
  await tick();
  flushRaf();
  tabs[3].click();
  document.querySelector('[data-visualiser="serpentine"]').closest('.kefe-vis-option').querySelector('.kefe-vis-option-power').click();
  await tick();
  flushRaf();
  check('selecting one scene deactivates the rest', scenes.slice(0, 3).every(scene =>
    document.getElementById(scene.canvasId).style.display === 'none') && engine.current()?.id === 'serpentine');

  /* Framing and response settings persist. */
  const fit = document.getElementById('serpentine-fit');
  check('framing control offers contain and cover', fit?.options.length === 2 && fit.options[0].value === 'contain' && fit.options[1].value === 'cover');
  fit.value = 'cover';
  fit.dispatchEvent(new window.Event('change'));
  check('framing choice persists', JSON.parse(window.localStorage.getItem('kefe.baseMotion.serpentine.v1') || '{}').fit === 'cover');
  const response = document.getElementById('serpentine-sensitivity');
  response.value = '1.5';
  response.dispatchEvent(new window.Event('input'));
  check('audio response persists', JSON.parse(window.localStorage.getItem('kefe.baseMotion.serpentine.v1') || '{}').sensitivity === 1.5);
}

main().then(() => {
  if (failures.length) {
    console.error('Base motion visualiser test failed:');
    failures.forEach(name => console.error(` - ${name}`));
    process.exit(1);
  }
  console.log('Base motion visualiser test passed: four supplied-image scenes mount, paint, respond to power and exclusivity, and persist settings.');
});
