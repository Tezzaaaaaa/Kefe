/* The shipped chroma-visualiser.html must be genuinely self-contained: build it
   first (node scripts/build-chroma-standalone.mjs), then this checks that it
   embeds both references byte-for-byte and switches scenes with no network. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const html = readFileSync(resolve(repo, "chroma-visualiser.html"), "utf8");
const dom = new JSDOM(html, { url: "file:///chroma-visualiser.html", runScripts: "outside-only" });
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
w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600 });
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
w.CSS = w.CSS || {}; w.CSS.escape = v => String(v);
const raf = [];
w.requestAnimationFrame = fn => { raf.push(fn); return raf.length; };
w.cancelAnimationFrame = () => {};
w.HTMLMediaElement.prototype.load = () => {};
w.HTMLMediaElement.prototype.play = () => Promise.resolve();
globalThis.fetch = async () => { throw new Error("offline: real network access attempted"); };
w.fetch = globalThis.fetch;

// Execute every inline script in document order, as a browser would.
for (const node of [...w.document.querySelectorAll("script")]) {
  if (node.type === "application/octet-stream") continue;
  w.eval(node.textContent);
}

const flush = async (times = 90) => {
  for (let i = 0; i < times; i += 1) {
    for (const fn of raf.splice(0)) fn(performance.now() + i * 16);
    await new Promise(r => setTimeout(r, 2));
  }
};
await flush();

const fail = [];
const ok = (n, c, extra = "") => { if (!c) fail.push(n + (extra ? ` (${extra})` : "")); };
const api = w.spectrumBloom;
ok("standalone bridge", !!api, "spectrumBloom missing");
ok("no external refs", !/(?:src|href)="(?:https?:)?\/\//.test(html), "external URL found");
const bloomBytes = Buffer.from(w.document.getElementById("chromaReferenceData").textContent.trim(), "base64");
ok("bloom embedded roundtrip", bloomBytes.equals(readFileSync(resolve(repo, "apps/web/app/chroma/spectrum-bloom.gif"))));
const orbBytes = Buffer.from(w.document.getElementById("chromaSceneData-orb").textContent.trim(), "base64");
ok("orb embedded roundtrip", orbBytes.equals(readFileSync(resolve(repo, "apps/web/app/chroma/chromatic-orb.gif"))));
ok("bloom loaded offline", api?.renderer()?.frames.length === 88, String(api?.renderer()?.frames.length));
ok("bloom loop", Math.abs((api?.renderer()?.loopSeconds || 0) - 2.64) < 0.001, String(api?.renderer()?.loopSeconds));
ok("two scenes offered", w.document.querySelectorAll(".bloom-scene").length === 2);
const switched = await api.setScene("orb");
await flush(40);
ok("orb switches offline", switched === true && api.renderer()?.frames.length === 60, `${switched}/${api.renderer()?.frames.length}`);
ok("orb loop", Math.abs((api?.renderer()?.loopSeconds || 0) - 2.4) < 0.001, String(api?.renderer()?.loopSeconds));
if (fail.length) { console.error("FAIL:\n - " + fail.join("\n - ")); process.exit(1); }
console.log("PASS: standalone runs offline with both scenes embedded");
