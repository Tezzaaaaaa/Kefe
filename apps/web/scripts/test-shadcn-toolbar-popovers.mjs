import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const dom = new JSDOM(`<!doctype html><html><body>
  <div id="kefeFloatingToolbar"><button id="trig" type="button" aria-haspopup="dialog" aria-expanded="false">Move</button></div>
</body></html>`, { url: "http://localhost/", pretendToBeVisual: true });
for (const key of ["window", "document", "HTMLElement", "HTMLButtonElement", "Element", "Node", "NodeFilter", "DocumentFragment", "MutationObserver", "Event", "KeyboardEvent", "MouseEvent", "PointerEvent", "CustomEvent", "getComputedStyle", "navigator"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
}
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: "custom" });
const tick = () => new Promise(resolve => setTimeout(resolve, 80));
try {
  await server.ssrLoadModule("/beui-src/shadcn-toolbar-popovers.js");
  if (document.readyState !== "complete") window.dispatchEvent(new Event("load"));
  await tick();

  const trig = document.getElementById("trig");
  // The toolbar opens a panel: appends it to body and marks its trigger expanded.
  const pop = document.createElement("div");
  pop.className = "kft-popover kft-panel";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Move layer");
  pop.innerHTML = '<button type="button">Nudge right</button>';
  document.body.appendChild(pop);
  trig.setAttribute("aria-expanded", "true");
  await tick();

  // The panel shell is adopted into a real Radix Popover content, node retained.
  const content = document.querySelector('[data-slot="popover-content"].shad-kft-popover');
  assert.ok(content, "Radix Popover content mounted");
  assert.ok(content.contains(pop), "original panel node moved into the popover");
  assert.equal(pop.dataset.shadcnPopover, "true");
  assert.equal(pop.getAttribute("role"), "dialog");
  assert.equal(pop.getAttribute("aria-label"), "Move layer");
  assert.ok(pop.querySelector("button"), "panel controls retained");

  // The toolbar closes the panel: removes the node and collapses the trigger.
  pop.remove();
  trig.setAttribute("aria-expanded", "false");
  await tick();
  assert.equal(document.querySelector('[data-slot="popover-content"].shad-kft-popover'), null, "popover unmounted on close");

  // Reopening the same panel node adopts it again.
  document.body.appendChild(pop);
  trig.setAttribute("aria-expanded", "true");
  await tick();
  const again = document.querySelector('[data-slot="popover-content"].shad-kft-popover');
  assert.ok(again && again.contains(pop), "panel re-adopted on reopen");

  // Close again so no React root is left mounted when jsdom tears down.
  pop.remove();
  trig.setAttribute("aria-expanded", "false");
  await tick();
  assert.equal(document.querySelector('[data-slot="popover-content"].shad-kft-popover'), null);

  console.log("PASS: toolbar panel shells adopt into Radix Popover and hand back on close");
} finally { await server.close(); dom.window.close(); }
