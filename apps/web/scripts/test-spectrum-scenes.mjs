/* SPECTRUM BLOOM scene contract: the real index.html must boot, mount the
   React studio and swap references (bloom ⇄ orb) without remounting the canvas.
   Runs under jsdom with stubbed media/canvas, so it needs no GPU or network. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "..");
const require = createRequire(resolve(web, "package.json"));
const esbuild = require(require.resolve("esbuild", { paths: [resolve(web, "..", "api")] }));

const html = readFileSync(resolve(web, "index.html"), "utf8");
const dom = new JSDOM(html, { url: "https://kefe.test/", runScripts: "outside-only", pretendToBeVisual: false });
const { window: w } = dom;
/* Never copy window.performance onto the Node global: the simulated realm has
   its own clock and the mix causes infinite recursion (see AGENTS notes). */
w.performance = globalThis.performance;
globalThis.window = w;
globalThis.document = w.document;
globalThis.CustomEvent = w.CustomEvent;
globalThis.Event = w.Event;

const calls = { ready: [], message: [], scene: [] };
w.addEventListener("chroma-renderer-ready", e => calls.ready.push(e.detail));
w.addEventListener("chroma-renderer-message", e => calls.message.push(e.detail));

// Canvas stubs: 2D works, WebGL absent (exercise the CPU fallback).
const ctx2d = () => new Proxy({}, { get: (t, k) => {
  if (k === "getImageData") return (x, y, w2, h2) => ({ data: new Uint8ClampedArray(w2 * h2 * 4) });
  if (k === "createImageData") return (w2, h2) => ({ data: new Uint8ClampedArray(w2 * h2 * 4) });
  if (k === "measureText") return () => ({ width: 10 });
  return typeof k === "string" ? () => {} : undefined;
}, set: () => true });
w.HTMLCanvasElement.prototype.getContext = function (kind) {
  if (kind === "2d") return ctx2d();
  return null;
};
w.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(null); };
w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600 });
w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.CSS = w.CSS || {}; w.CSS.escape = v => String(v).replace(/[^a-zA-Z0-9_-]/g, c => `\\${c}`);
if (!w.CSSStyleSheet.prototype.insertRule) w.CSSStyleSheet.prototype.insertRule = () => 0;
if (!w.CSSStyleSheet.prototype.deleteRule) w.CSSStyleSheet.prototype.deleteRule = () => {};
const raf = [];
w.requestAnimationFrame = fn => { raf.push(fn); return raf.length; };
w.cancelAnimationFrame = () => {};
w.HTMLMediaElement.prototype.load = () => {};
w.HTMLMediaElement.prototype.play = () => Promise.resolve();

const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const clean = String(url).split("?")[0];
  if (clean.endsWith(".gif")) {
    const bytes = readFileSync(resolve(web, "." + new URL(clean, "https://kefe.test/").pathname));
    return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  }
  return realFetch(url);
};
w.fetch = globalThis.fetch;

const evalFile = async (rel, transform = false) => {
  let code = readFileSync(resolve(web, rel), "utf8");
  if (transform) code = (await esbuild.transform(code, { loader: "js", format: "iife", target: "es2020" })).code;
  w.eval(code);
};

await evalFile("app/vendor/gifuct/gifuct.min.js");
await evalFile("app/chroma/core.js");
await evalFile("app/chroma/renderer.js");
await evalFile("app/chroma/audio.js");
await evalFile("app/chroma/app.js");

const bundle = (await esbuild.build({
  entryPoints: [resolve(web, "beui-src/spectrum-bloom-studio.js")],
  bundle: true, write: false, format: "iife", target: "es2020", platform: "browser",
})).outputFiles[0].text;
w.eval(bundle);

const flush = async (times = 80) => {
  for (let i = 0; i < times; i += 1) {
    const queued = raf.splice(0);
    for (const fn of queued) fn(performance.now() + i * 16);
    await new Promise(r => setTimeout(r, 2));
  }
};
await flush();

const fail = [];
const ok = (name, cond, extra = "") => { if (!cond) fail.push(name + (extra ? ` (${extra})` : "")); };

const api = w.spectrumBloom;
ok("bridge exists", !!api);
ok("core scenes", JSON.stringify(w.SpectrumBloomCore.SCENE_IDS) === '["bloom","orb"]');
ok("scene picker rendered", w.document.querySelectorAll(".bloom-scene").length === 2,
   String(w.document.querySelectorAll(".bloom-scene").length));
ok("scene toggle group labelled", w.document.querySelector('[aria-label="Choose a scene"]') !== null);
ok("stage heading is bloom", w.document.querySelector(".bloom-stage-heading h1")?.textContent === "Spectrum bloom",
   w.document.querySelector(".bloom-stage-heading h1")?.textContent);
ok("heading reads 800 × 600", /800 × 600/.test(w.document.querySelector(".bloom-render-details")?.textContent || ""));
ok("canvas present", !!w.document.getElementById("chromaCanvas"));
ok("renderer ready", !!api?.renderer()?.ready);
ok("default scene bloom", api?.renderer()?.scene.id === "bloom");
ok("frames 88", api?.renderer()?.frames.length === 88, String(api?.renderer()?.frames.length));
ok("loop 2.64", Math.abs((api?.renderer()?.loopSeconds || 0) - 2.64) < 0.001,
   `loop=${api?.renderer()?.loopSeconds}`);

// Switch scene through the public API.
const switched = await api.setScene("orb");
await flush(40);
ok("setScene resolves", switched === true, String(switched));
ok("scene id orb", api.renderer()?.scene.id === "orb", api.renderer()?.scene.id);
ok("orb frames 60", api.renderer()?.frames.length === 60, String(api.renderer()?.frames.length));
ok("orb loop 2.4", Math.abs((api.renderer()?.loopSeconds || 0) - 2.4) < 0.001,
   `loop=${api.renderer()?.loopSeconds}`);
ok("orb plate 460", api.renderer()?.plate === 460, String(api.renderer()?.plate));
ok("orb ground black", api.renderer()?.ground === 0);
ok("orb fills its plate (no edge fade)", api.renderer()?.edgeFade === 0, String(api.renderer()?.edgeFade));
ok("bloom keeps its soft margin", w.SpectrumBloomCore.scene("bloom").edgeFade > 0);
ok("canvas kept", !!w.document.getElementById("chromaCanvas"));
ok("heading switched", w.document.querySelector(".bloom-stage-heading h1")?.textContent === "Chromatic orb",
   w.document.querySelector(".bloom-stage-heading h1")?.textContent);
ok("heading reads 500 × 500", /500 × 500/.test(w.document.querySelector(".bloom-render-details")?.textContent || ""),
   w.document.querySelector(".bloom-render-details")?.textContent);
ok("no error toast for scene switch", calls.message.every(d => !d || typeof d === "object"), JSON.stringify(calls.message));

// The chosen scene persists alongside the visual settings.
const persisted = JSON.parse(w.localStorage.getItem("chroma.bloom.settings.v1") || "null");
ok("scene persisted", persisted?.scene === "orb", JSON.stringify(persisted?.scene));

// Back again.
await api.setScene("bloom");
await flush(30);
ok("back to bloom", api.renderer()?.scene.id === "bloom");
ok("back to 88", api.renderer()?.frames.length === 88);

if (fail.length) {
  console.error("FAIL:\n - " + fail.join("\n - "));
  process.exit(1);
}
console.log("PASS: studio boots, scenes switch bloom ⇄ orb, stage copy and plate follow");

/* Reload contract: reopening the page restores the scene the user last chose.
   A second document shares the first one's localStorage, exactly as a reload does. */
{
  const saved = JSON.stringify({ reactivity: 1, bloom: 1, detail: 0.4, glow: 0.18, palette: 0, autoRotate: true, scene: "orb" });
  const reload = new JSDOM(html, { url: "https://kefe.test/", runScripts: "outside-only", pretendToBeVisual: false });
  const rw = reload.window;
  rw.localStorage.setItem("chroma.bloom.settings.v1", saved);
  rw.performance = globalThis.performance;
  const globals = { window: globalThis.window, document: globalThis.document, CustomEvent: globalThis.CustomEvent };
  globalThis.window = rw; globalThis.document = rw.document; globalThis.CustomEvent = rw.CustomEvent;
  rw.HTMLCanvasElement.prototype.getContext = w.HTMLCanvasElement.prototype.getContext;
  rw.HTMLCanvasElement.prototype.getBoundingClientRect = w.HTMLCanvasElement.prototype.getBoundingClientRect;
  rw.matchMedia = w.matchMedia;
  rw.ResizeObserver = w.ResizeObserver;
  rw.CSS = rw.CSS || {}; rw.CSS.escape = w.CSS.escape;
  const raf2 = [];
  rw.requestAnimationFrame = fn => { raf2.push(fn); return raf2.length; };
  rw.cancelAnimationFrame = () => {};
  rw.HTMLMediaElement.prototype.load = () => {};
  rw.HTMLMediaElement.prototype.play = () => Promise.resolve();
  rw.fetch = globalThis.fetch;

  for (const rel of ["app/vendor/gifuct/gifuct.min.js", "app/chroma/core.js", "app/chroma/renderer.js", "app/chroma/audio.js", "app/chroma/app.js"]) {
    rw.eval(readFileSync(resolve(web, rel), "utf8"));
  }
  rw.eval(bundle);
  for (let i = 0; i < 90; i += 1) {
    for (const fn of raf2.splice(0)) fn(performance.now() + i * 16);
    await new Promise(r => setTimeout(r, 2));
  }
  const reloadFail = [];
  const okReload = (n, c, extra = "") => { if (!c) reloadFail.push(n + (extra ? ` (${extra})` : "")); };
  okReload("reload restores the orb scene", rw.spectrumBloom?.renderer()?.scene.id === "orb", rw.spectrumBloom?.renderer()?.scene.id);
  okReload("reload restores 60 frames", rw.spectrumBloom?.renderer()?.frames.length === 60, String(rw.spectrumBloom?.renderer()?.frames.length));
  okReload("reload heading follows the scene", rw.document.querySelector(".bloom-stage-heading h1")?.textContent === "Chromatic orb",
    rw.document.querySelector(".bloom-stage-heading h1")?.textContent);
  okReload("reload marks the orb picker active", rw.document.querySelector('.bloom-scene[data-state="on"] .bloom-scene-title')?.textContent === "Chromatic orb",
    rw.document.querySelector('.bloom-scene[data-state="on"] .bloom-scene-title')?.textContent);
  Object.assign(globalThis, globals);
  if (reloadFail.length) {
    console.error("FAIL:\n - " + reloadFail.join("\n - "));
    process.exit(1);
  }
  console.log("PASS: reopening the page restores the chosen scene");
}
