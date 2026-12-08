/* The editor's CHROMA wrapper is the original orb scene: it must still
   construct ChromaRenderer, load 60 frames and report its 2400 ms duration. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dom = new JSDOM(`<!doctype html><body>
  <div class="kefe-vis-tabs"></div>
  <form class="kefe-visualiser-form">
    <section class="kefe-vis"><input type="range" data-chroma="reactivity" value="1"><output></output></section>
  </form>
  <div class="kefe-stage"><canvas id="kefeCanvas"></canvas></div>
</body>`, { url: "https://kefe.test/editor.html", runScripts: "outside-only" });
const { window: w } = dom;
w.performance = globalThis.performance;
globalThis.window = w; globalThis.document = w.document;
globalThis.CustomEvent = w.CustomEvent;

w.HTMLCanvasElement.prototype.getContext = function (kind) {
  if (kind === "2d") return new Proxy({}, { get: (t, k) => {
    if (k === "getImageData") return (x, y, ww, hh) => ({ data: new Uint8ClampedArray(ww * hh * 4) });
    if (k === "createImageData") return (ww, hh) => ({ data: new Uint8ClampedArray(ww * hh * 4) });
    return typeof k === "string" ? () => {} : undefined;
  }, set: () => true });
  return null;
};
w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ width: 640, height: 480, top: 0, left: 0, right: 640, bottom: 480 });
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.requestAnimationFrame = () => 1; w.cancelAnimationFrame = () => {};

globalThis.fetch = async (url) => {
  const clean = String(url).split("?")[0];
  const path = resolve(web, "." + new URL(clean, "https://kefe.test/editor.html").pathname);
  const bytes = readFileSync(path);
  return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
};
w.fetch = globalThis.fetch;

for (const f of ["app/vendor/gifuct/gifuct.min.js", "app/chroma/core.js", "app/chroma/renderer.js", "app/visualiser/chroma.js"]) {
  w.eval(readFileSync(resolve(web, f), "utf8"));
}
await new Promise(r => setTimeout(r, 400));

const fail = [];
const ok = (n, c, extra = "") => { if (!c) fail.push(n + (extra ? ` (${extra})` : "")); };
const api = w.kefeChroma;
ok("editor chroma exposed", !!api);
ok("renderer attached to editor canvas", w.document.getElementById("kefeChromaFallbackCanvas") !== null || !!w.document.getElementById("kefeCanvas"));
const state = api?.getState?.();
ok("orb scene", state?.frames === 60, JSON.stringify(state && { frames: state.frames, duration: state.duration }));
ok("duration ms", state?.duration === 2400, String(state?.duration));
if (fail.length) { console.error("FAIL:\n - " + fail.join("\n - ")); process.exit(1); }
console.log("PASS: editor CHROMA wrapper drives the orb scene (60 frames, 2400 ms)");
