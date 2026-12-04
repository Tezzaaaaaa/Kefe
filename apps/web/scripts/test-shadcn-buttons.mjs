import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const dom = new JSDOM(`<!doctype html><html><body><main class="kefe-editor">
  <div class="kefe-panel" data-panel-view="lyrics">
    <button id="plain" class="kefe-btn" type="button">Do thing</button>
    <button id="icon" class="kefe-mini" type="button" aria-label="Play line" title="Play line"><span data-kefe-icon="play" aria-hidden="true"></span></button>
    <button id="aswitch" class="kefe-switch" role="switch" aria-checked="false" type="button">Off</button>
    <button id="primary" class="kefe-btn primary" type="button">Export</button>
  </div>
  <div class="kefe-transport"><button id="playButton" type="button">Play</button><button id="restartButton" type="button">Restart</button></div>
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
  const plain = document.getElementById("plain");
  let clicks = 0;
  plain.addEventListener("click", () => { clicks++; });

  await server.ssrLoadModule("/beui-src/shadcn-button-bridge.js");
  if (document.readyState !== "complete") window.dispatchEvent(new Event("load"));
  await tick();

  // Plain text button → outline shadcn Button, hydrated in place, node + listener retained.
  assert.equal(plain.dataset.slot, "button");
  assert.equal(plain.dataset.variant, "outline");
  assert.ok(plain.classList.contains("shad-btn"));
  assert.ok(plain.parentElement.classList.contains("shad-button-host"));
  plain.click(); await tick();
  assert.equal(clicks, 1, "original click handler still fires");

  // Primary button keeps the default (primary) variant.
  assert.equal(document.getElementById("primary").dataset.variant, "default");

  // Icon-only button → ghost icon Button with a Radix Tooltip trigger.
  const icon = document.getElementById("icon");
  assert.equal(icon.dataset.slot, "button");
  assert.equal(icon.dataset.variant, "ghost");
  assert.equal(icon.dataset.size, "icon");
  assert.equal(icon.getAttribute("aria-label"), "Play line");
  assert.ok(icon.hasAttribute("data-state"), "tooltip trigger state present");

  // Composite controls and other bridges' containers are left alone.
  assert.equal(document.getElementById("aswitch").dataset.slot, undefined, "role=switch is not a plain button");
  assert.equal(document.getElementById("playButton").dataset.slot, undefined, "transport is owned by its own bridge");

  // Dynamically added buttons are hydrated by the observer.
  const panel = document.querySelector(".kefe-panel");
  const dynamic = document.createElement("button");
  dynamic.type = "button"; dynamic.className = "kefe-mini"; dynamic.textContent = "Fix line";
  panel.appendChild(dynamic); await tick();
  assert.equal(dynamic.dataset.slot, "button");
  assert.equal(dynamic.dataset.size, "sm");

  // Removed buttons are cleaned up, and re-appended buttons hydrate again.
  const host = plain.parentElement;
  plain.remove(); await tick();
  assert.equal(host.isConnected, false, "host removed with the button");
  panel.appendChild(plain); await tick();
  assert.equal(plain.dataset.slot, "button");
  assert.ok(plain.parentElement.classList.contains("shad-button-host"));
  plain.click(); await tick();
  assert.equal(clicks, 2, "listener survives remount");

  console.log("PASS: shadcn button bridge hydrates native/dynamic buttons, keeps handlers, tooltips icons and cleans up");
} finally { await server.close(); dom.window.close(); }
