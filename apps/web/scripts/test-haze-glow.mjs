/* Haze Glow runtime wiring: boot the engine in a vm/jsdom harness, drive the real
   vendored hazeglow core against a fake WebGL2 context, and exercise the gallery tab,
   power lifecycle, render loop, select exclusivity and the unsupported-WebGL fallback.
   The engine loads its core with a dynamic import(), which needs vm module support. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

if (!process.execArgv.includes('--experimental-vm-modules')) {
  const rerun = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { stdio: 'inherit' });
  process.exit(rerun.status ?? 1);
}

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(resolve(webRoot, rel), 'utf8');
const coreFile = resolve(webRoot, 'app/vendor/hazeglow/core.mjs');
const expectedCoreUrl = 'https://kefe.example.test/app/vendor/hazeglow/core.mjs';

const EDITOR_HTML = `<!doctype html><html><body>
  <div class="kefe-stage"><canvas id="kefeCanvas" width="1280" height="720"></canvas></div>
  <div class="kefe-panel" data-panel-view="visualiser">
    <div class="kefe-panel-head"><h2 id="kefeVisualiserHeading">Visualisers</h2><span id="kefeVisualiserDescription"></span></div>
    <div class="kefe-vis-tabs" role="tablist"></div>
    <div class="kefe-visualiser-preset-row" id="kefeVisualiserPresetRow" hidden></div>
    <div class="kefe-visualiser-form"></div>
  </div>
  <audio id="kefeAudio"></audio>
</body></html>`;

function fakeWebGL(canvas) {
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    FRAMEBUFFER: 5, FRAMEBUFFER_COMPLETE: 6, TEXTURE_2D: 7, TEXTURE_MIN_FILTER: 8,
    TEXTURE_MAG_FILTER: 9, NEAREST: 10, RGBA32UI: 11, RGBA_INTEGER: 12, UNSIGNED_INT: 13,
    COLOR_ATTACHMENT0: 14, MAX_TEXTURE_SIZE: 15, MAX_RENDERBUFFER_SIZE: 16,
    MAX_VIEWPORT_DIMS: 17, RENDERER: 18, TRIANGLES: 19,
    canvas, draws: 0,
    createShader: () => ({}), shaderSource() {}, compileShader() {},
    getShaderParameter: () => true, getShaderInfoLog: () => '',
    createProgram: () => ({}), attachShader() {}, linkProgram() {},
    deleteShader() {}, deleteProgram() {},
    getProgramParameter: () => true, getProgramInfoLog: () => '',
    getUniformLocation: () => ({}),
    createTexture: () => ({}), deleteTexture() {}, texParameteri() {}, texImage2D() {},
    createFramebuffer: () => ({}), deleteFramebuffer() {}, bindFramebuffer() {}, framebufferTexture2D() {},
    checkFramebufferStatus: () => 6, getError: () => 0, getExtension: () => null,
    getParameter: p => (p === 15 || p === 16 ? 8192 : p === 17 ? [8192, 8192] : p === 18 ? 'Fake GPU' : 0),
    viewport() {}, useProgram() {}, drawArrays() { gl.draws++; },
    uniform1i() {}, uniform1f() {}, uniform1ui() {}, uniform2f() {}, uniform2fv() {}, uniform3fv() {},
    bindTexture() {}, isContextLost: () => false,
    get drawingBufferWidth() { return canvas.width; },
    get drawingBufferHeight() { return canvas.height; },
  };
  return new Proxy(gl, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === 'string' && /^[A-Z][A-Z0-9_]*$/.test(prop)) return 1;
      return () => {};
    },
  });
}

function setupDom({ webgl = true } = {}) {
  const dom = new JSDOM(EDITOR_HTML, { url: 'https://kefe.example.test/editor.html' });
  const { window } = dom;
  const frames = [];
  const ctx = {
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLButtonElement: window.HTMLButtonElement,
    Element: window.Element,
    Node: window.Node,
    CustomEvent: window.CustomEvent,
    Event: window.Event,
    DOMException: window.DOMException || Error,
    AbortController: window.AbortController,
    MutationObserver: window.MutationObserver,
    matchMedia: window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })),
    requestAnimationFrame: fn => { frames.push(fn); return frames.length; },
    cancelAnimationFrame: id => { frames[id - 1] = null; },
    performance,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    localStorage: window.localStorage,
    location: window.location,
    URL: window.URL,
    CSS: { escape: s => String(s).replace(/[^\w-]/g, '\\$&') },
    devicePixelRatio: 1,
    Float32Array,
    Uint8Array,
    Int32Array,
  };
  Object.defineProperty(window.document, 'hidden', { configurable: true, writable: true, value: false });
  Object.assign(window, {
    matchMedia: ctx.matchMedia,
    requestAnimationFrame: ctx.requestAnimationFrame,
    cancelAnimationFrame: ctx.cancelAnimationFrame,
    CSS: ctx.CSS,
  });
  window.document.querySelector('.kefe-stage').getBoundingClientRect = () =>
    ({ width: 800, height: 450, top: 0, left: 0, right: 800, bottom: 450 });
  const fake = { last: null };
  window.HTMLCanvasElement.prototype.getContext = function (type) {
    if (type !== 'webgl2') return null;
    if (!webgl) return null;
    fake.last = fakeWebGL(this);
    return fake.last;
  };
  return { window, ctx, frames, fake };
}

function importCore(context) {
  return async specifier => {
    assert.equal(specifier, expectedCoreUrl, 'the engine imports the vendored core from app/vendor/hazeglow/');
    const real = await import(pathToFileURL(coreFile).href);
    const names = Object.keys(real);
    const mod = new vm.SyntheticModule(names, function () {
      for (const name of names) this.setExport(name, real[name]);
    }, { context });
    await mod.link(() => {});
    await mod.evaluate();
    return mod;
  };
}

const settle = async (turns = 8) => {
  for (let i = 0; i < turns; i++) await new Promise(resolve => setTimeout(resolve, 0));
};
function flushFrames(frames, now) {
  const pending = frames.splice(0);
  pending.forEach(cb => { if (cb) cb(now); });
}
function boot({ webgl = true } = {}) {
  const harness = setupDom({ webgl });
  const context = vm.createContext(harness.ctx);
  vm.runInContext(read('app/ui/resilience.js'), context, { filename: 'resilience.js' });
  vm.runInContext(read('app/visualiser/haze-glow.js'), context, {
    filename: 'haze-glow.js',
    importModuleDynamically: importCore(context),
  });
  return { ...harness, context };
}

/* 1. Happy path: tab, select, power, real hazeglow render loop. */
{
  const { window, frames, fake } = boot();
  const document = window.document;
  if (document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }

  const tab = document.querySelector('[data-visualiser="haze-glow"]');
  assert.ok(tab, 'haze-glow tab registers');
  assert.equal(tab.textContent, 'Haze Glow');
  assert.equal(tab.getAttribute('role'), 'tab');
  assert.equal(tab.getAttribute('aria-selected'), 'false');
  const view = document.getElementById('kefeVisHazeGlowView');
  assert.ok(view, 'settings view mounts');
  assert.equal(view.hidden, true, 'view starts hidden');
  const canvas = document.getElementById('kefeHazeGlowCanvas');
  assert.ok(canvas && canvas.isConnected, 'engine canvas mounts in the stage');
  assert.equal(canvas.style.display, 'none', 'canvas stays hidden until enabled');
  assert.equal(view.querySelectorAll('.kefe-visualiser-control-group').length, 3, 'Drift, Surface and Signal groups');
  assert.ok(view.querySelector('input[aria-label="Audio response"]'), 'audio response slider');
  assert.ok(view.querySelector('input[aria-label="Grain"]'), 'grain slider');

  const api = window.kefeHazeGlow;
  assert.ok(api, 'window.kefeHazeGlow API exposed');
  assert.equal(api.getState().enabled, false, 'engine starts off');
  assert.equal(typeof api.isReady(), 'boolean');

  tab.click();
  assert.equal(view.hidden, false, 'selecting the tab opens the view');
  assert.equal(tab.getAttribute('aria-selected'), 'true');
  assert.equal(document.getElementById('kefeVisualiserHeading').textContent, 'Haze Glow');
  assert.equal(document.getElementById('kefeVisualiserPresetRow').hidden, true, 'preset row hides');
  assert.equal(api.getState().active, true);

  const power = tab.closest('.kefe-vis-option').querySelector('[role="switch"]');
  assert.equal(power.getAttribute('aria-checked'), 'false');
  power.click();
  assert.equal(power.getAttribute('aria-checked'), 'true', 'power turns on');
  assert.equal(canvas.style.display, 'block', 'canvas shows when enabled');

  await settle();
  assert.equal(api.getState().enabled, true, 'renderer starts with the real hazeglow core');
  assert.equal(api.isReady(), true, 'ready once the core resolves');

  flushFrames(frames, 1000);
  flushFrames(frames, 1016);
  flushFrames(frames, 1032);
  assert.ok(fake.last, 'the engine opened a WebGL2 context');
  assert.ok(fake.last.draws >= 2, `render loop draws frames (${fake.last.draws})`);
  assert.equal(fake.last.drawingBufferWidth, 800, 'canvas sized to the stage at devicePixelRatio 1');
  assert.equal(fake.last.drawingBufferHeight, 450);

  /* Selecting another visualiser deactivates Haze Glow. */
  window.dispatchEvent(new window.CustomEvent('kefe-visualiser-select', { detail: { id: 'lattice-drive' } }));
  assert.equal(view.hidden, true, 'another selection hides the view');
  assert.equal(api.getState().active, false);
  assert.equal(canvas.style.display, 'none');
  const drawsBefore = fake.last.draws;
  flushFrames(frames, 1048);
  assert.equal(fake.last.draws, drawsBefore, 'deactivated engine stops drawing');

  /* Re-selecting and powering off stops the loop. */
  tab.click();
  assert.equal(api.getState().active, true);
  await settle();
  flushFrames(frames, 1064);
  assert.ok(fake.last.draws > drawsBefore, 're-selected engine draws again');
  const drawsRunning = fake.last.draws;
  power.click();
  assert.equal(power.getAttribute('aria-checked'), 'false', 'power turns off');
  assert.equal(canvas.style.display, 'none');
  flushFrames(frames, 1080);
  assert.equal(fake.last.draws, drawsRunning, 'powered-off engine stops drawing');
}

/* 2. Without WebGL2 the engine reports unavailable and disables its power switch. */
{
  const { window } = boot({ webgl: false });
  const document = window.document;
  if (document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }
  const tab = document.querySelector('[data-visualiser="haze-glow"]');
  assert.ok(tab, 'tab registers without WebGL');
  tab.click();
  const power = tab.closest('.kefe-vis-option').querySelector('[role="switch"]');
  power.click();
  await settle();
  assert.equal(power.disabled, true, 'power disables when WebGL2 is unavailable');
  assert.equal(power.querySelector('.kefe-switch-state').textContent, 'Unavailable');
  const status = document.querySelector('#kefeVisHazeGlowView [role="status"]');
  assert.match(status.textContent, /WebGL2 is unavailable/);
  assert.equal(window.kefeHazeGlow.getState().enabled, false);
  assert.equal(window.kefeHazeGlow.isReady(), false);
}

console.log('PASS: Haze Glow boots the vendored hazeglow core, renders through the shared loop and fails safely without WebGL2');
