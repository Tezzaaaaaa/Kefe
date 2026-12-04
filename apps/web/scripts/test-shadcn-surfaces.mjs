import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const dom = new JSDOM(`<!doctype html><html><body><main class="kefe-editor">
  <div class="kefe-step-header"><span class="kefe-step-count">Step 1 of 6</span></div>
  <div id="kefeQuickReel" class="kefe-quick-reel"></div>
  <div class="kbc-card"><span class="kbc-badge">Visualiser</span></div>
  <span class="kbc-count" aria-live="polite">1 / 8</span>
  <span class="kefe-effect-search-status" role="status" aria-live="polite"></span>
  <span class="kefe-percent-loader" role="status" aria-label="Loading">
    <span class="kefe-percent-value">0%</span>
    <span class="kefe-percent-track"><span class="kefe-percent-fill" style="width:0%"></span></span>
  </span>
</main></body></html>`, { url: "http://localhost/", pretendToBeVisual: true });
for (const key of ["window", "document", "HTMLElement", "HTMLButtonElement", "Element", "Node", "NodeFilter", "DocumentFragment", "MutationObserver", "Event", "KeyboardEvent", "MouseEvent", "CustomEvent", "getComputedStyle", "navigator"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
}
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: "custom" });
const tick = () => new Promise(resolve => setTimeout(resolve, 60));
try {
  await server.ssrLoadModule("/beui-src/shadcn-surfaces.js");
  if (document.readyState === "loading") document.dispatchEvent(new Event("DOMContentLoaded"));
  await tick();

  // Card surfaces decorated in place.
  const reel = document.getElementById("kefeQuickReel");
  assert.equal(reel.dataset.slot, "card");
  assert.ok(reel.classList.contains("shad-card"));
  assert.equal(document.querySelector(".kbc-card").dataset.slot, "card");

  // Live badges preserve their live-region attributes and track text changes.
  const count = document.querySelector(".kefe-step-count");
  assert.equal(count.dataset.slot, "badge");
  assert.equal(count.dataset.variant, "secondary");
  count.textContent = "Step 2 of 6"; await tick();
  assert.equal(count.textContent, "Step 2 of 6");
  const kbcCount = document.querySelector(".kbc-count");
  assert.equal(kbcCount.dataset.slot, "badge");
  assert.equal(kbcCount.getAttribute("aria-live"), "polite");
  assert.equal(document.querySelector(".kbc-badge").dataset.variant, "secondary");
  const effectStatus = document.querySelector(".kefe-effect-search-status");
  assert.equal(effectStatus.dataset.slot, "badge");
  assert.equal(effectStatus.getAttribute("role"), "status");

  // Suggestion loader becomes a real Radix Progress mirrored from the native fill.
  const track = document.querySelector(".kefe-percent-track");
  assert.equal(track.hidden, true, "native track is replaced");
  const progress = document.querySelector('.shad-progress-host [data-slot="progress"]');
  assert.ok(progress, "Radix Progress mounted");
  assert.equal(progress.getAttribute("role"), "progressbar");
  document.querySelector(".kefe-percent-fill").style.width = "40%"; await tick();
  assert.equal(progress.getAttribute("aria-valuenow"), "40");

  console.log("PASS: shadcn surfaces — Card shells, live Badges and Radix Progress loader");
} finally { await server.close(); dom.window.close(); }
