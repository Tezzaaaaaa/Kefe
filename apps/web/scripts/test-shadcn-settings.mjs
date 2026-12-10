import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const dom = new JSDOM('<!doctype html><html><body><button data-top-panel="settings">Settings</button></body></html>', { url: "http://localhost/", pretendToBeVisual: true });
for (const key of ["window", "document", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "Element", "Node", "NodeFilter", "DocumentFragment", "MutationObserver", "Event", "KeyboardEvent", "MouseEvent", "CustomEvent", "getComputedStyle", "navigator"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
}
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: "custom" });
const tick = () => new Promise(resolve => setTimeout(resolve, 80));
async function waitForFocus(element) {
  const deadline = Date.now() + 2000;
  while (document.activeElement !== element && Date.now() < deadline) await tick();
}
try {
  await server.ssrLoadModule("/app/settings.beui.js");
  await server.ssrLoadModule("/beui-src/shadcn-settings-dialog.js");
  if (document.readyState === "loading") document.dispatchEvent(new Event("DOMContentLoaded"));
  await tick();
  const opener = document.querySelector('[data-top-panel="settings"]');
  opener.focus(); opener.click(); await tick();
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog, "settings dialog opens");
  assert.ok(dialog.querySelector('a[href="https://github.com/Tezzaaaaaa/Kefe"]'), "GitHub link is inside Settings");
  assert.ok(dialog.querySelector(".shad-settings-actions"), "settings actions are inside the dialog body");
  assert.equal(dialog.querySelector(".shad-dialog-footer"), null, "settings dialog has no footer");
  assert.equal(dialog.getAttribute("data-slot"), "dialog-content");
  assert.equal(document.querySelector('.shad-settings-root').hidden, false);
  const toolbarSettings = dialog.querySelector('.shad-toolbar-settings');
  assert.ok(toolbarSettings, "toolbar preferences are inside Settings");
  assert.doesNotMatch(toolbarSettings.textContent, /Double-click the grip|unlock Toolbar position/);
  const allowDrag = toolbarSettings.querySelector('[role="switch"][aria-label="Allow toolbar dragging"]');
  const showLabels = toolbarSettings.querySelector('[role="switch"][aria-label="Show toolbar labels"]');
  assert.ok(allowDrag && showLabels, "toolbar drag and label preferences are available");
  assert.equal(allowDrag.getAttribute("aria-checked"), "true");
  allowDrag.click(); await tick();
  assert.equal(window.kefeToolbarPreferences.allowDrag, false, "toolbar drag preference is persisted and broadcast");
  assert.equal(allowDrag.getAttribute("aria-checked"), "false");
  showLabels.click(); await tick();
  assert.equal(window.kefeToolbarPreferences.showLabels, false, "toolbar label preference is persisted and broadcast");
  toolbarSettings.querySelector(".shad-toolbar-reset").click(); await tick();
  assert.equal(window.kefeToolbarPreferences.allowDrag, false, "reset position does not change toolbar preferences");
  assert.equal(dialog.querySelectorAll('[data-slot="accordion-trigger"]').length, 2);
  assert.equal(dialog.querySelectorAll('button[aria-controls$="-content"]').length, 2);
  const toggle = dialog.querySelector('[role="switch"]');
  assert.ok(toggle, "initial title card group has a Radix switch");
  assert.equal(window.kefeSettings.get("titleCard"), true);
  toggle.click(); await tick();
  assert.equal(window.kefeSettings.get("titleCard"), false);
  assert.equal(toggle.getAttribute("aria-checked"), "false");
  dialog.querySelector('#kefe-settings-performance-trigger').click(); await tick();
  const slider = dialog.querySelector('[role="slider"][aria-label="Audio analysis detail"]');
  assert.ok(slider, "engine group retains the audio-analysis detail control");
  assert.equal(dialog.querySelector('[role="slider"][aria-label="FPS target"]'), null, "export frame rate is not exposed as a setting");
  slider.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); await tick();
  assert.equal(window.kefeSettings.get("fftPower"), 12);
  window.kefeSettings.set("fftPower", 10); await tick();
  assert.equal(slider.getAttribute("aria-valuenow"), "10");
  assert.equal(dialog.querySelector('[aria-label="Aspect ratio"]'), null, "aspect ratio remains in the workspace, not duplicated in Settings");
  assert.equal(dialog.querySelector('[aria-label="Export resolution"]'), null, "export resolution remains in Export, not duplicated in Settings");
  [...dialog.querySelectorAll('button')].find(b => b.textContent === "Reset all settings").click(); await tick();
  assert.equal(window.kefeSettings.get("titleCard"), true);
  assert.equal(window.kefeSettings.get("fftPower"), 11, "reset restores audio analysis defaults");
  assert.equal(window.kefeSettings.get("fpsTarget"), undefined, "retired frame-rate setting is not restored");
  assert.equal(window.kefeSettings.get("aspect"), undefined);
  dialog.querySelector('button[aria-label="Close settings"]').click(); await tick();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.querySelector('.shad-settings-root').hidden, true);
  await waitForFocus(opener);
  assert.equal(document.activeElement, opener);
  opener.click(); await tick();
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await tick();
  assert.equal(document.querySelector('[role="dialog"]'), null, "Escape closes the modal");
  await waitForFocus(opener);
  assert.equal(document.activeElement, opener, "Escape returns focus to its opener");
  console.log("PASS: settings dialog, accordion, slider, switch, select, reset, Escape and focus restoration");
} finally {
  await server.close();
  dom.window.close();
}
