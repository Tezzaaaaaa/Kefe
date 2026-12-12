/* SPECTRUM BLOOM scene contract: the real index.html must boot, mount the
   React studio and render the bloom scene. Runs under jsdom with stubbed
   media/canvas, so it needs no GPU or network. */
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
ok("core scenes", JSON.stringify(w.SpectrumBloomCore.SCENE_IDS) === '["bloom"]', JSON.stringify(w.SpectrumBloomCore.SCENE_IDS));
ok("no orb scene registered", !w.SpectrumBloomCore.SCENES.some(s => s.id === "orb" || /chromatic.?orb/i.test(String(s.source))));
ok("scene picker hidden for single scene", w.document.querySelectorAll(".bloom-scene").length === 0,
   String(w.document.querySelectorAll(".bloom-scene").length));
ok("stage heading is bloom", w.document.querySelector(".bloom-stage-heading h1")?.textContent === "Spectrum bloom",
   w.document.querySelector(".bloom-stage-heading h1")?.textContent);
ok("heading reads 800 × 600", /800 × 600/.test(w.document.querySelector(".bloom-render-details")?.textContent || ""));
ok("canvas present", !!w.document.getElementById("chromaCanvas"));
ok("renderer ready", !!api?.renderer()?.ready);
ok("default scene bloom", api?.renderer()?.scene.id === "bloom");
ok("frames 88", api?.renderer()?.frames.length === 88, String(api?.renderer()?.frames.length));
ok("loop 2.64", Math.abs((api?.renderer()?.loopSeconds || 0) - 2.64) < 0.001,
   `loop=${api?.renderer()?.loopSeconds}`);
ok("no chromatic orb copy", !/chromatic.?orb/i.test(w.document.body.textContent || ""));
ok("no error toast on boot", calls.message.every(d => !d || typeof d === "object"), JSON.stringify(calls.message));

if (fail.length) {
  console.error("FAIL:\n - " + fail.join("\n - "));
  process.exit(1);
}
console.log("PASS: studio boots with Spectrum Bloom only (no chromatic orb)");
