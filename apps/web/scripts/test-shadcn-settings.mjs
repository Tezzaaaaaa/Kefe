import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const dom = new JSDOM('<!doctype html><html><body><button data-top-panel="settings">Settings</button><button id="lyricsEnabledToggle" role="switch" aria-checked="true" aria-label="Lyrics on/off" type="button"></button><select id="fontOverride"><option value="">Effect default</option><option value="Inter">Inter</option></select><select id="visualiserBackground"><option value="off">Off</option><option value="apple">Apple Motion Art</option><option value="gradient">Album Palette Gradient</option><option value="video" disabled>Uploaded video</option></select><input id="backgroundTransparency" type="range" min="0" max="100" value="0"></body></html>', { url: "http://localhost/", pretendToBeVisual: true });
for (const key of ["window", "document", "HTMLElement", "HTMLInputElement", "HTMLSelectElement", "Element", "Node", "NodeFilter", "DocumentFragment", "MutationObserver", "Event", "KeyboardEvent", "MouseEvent", "CustomEvent", "getComputedStyle", "navigator", "localStorage"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
}
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
dom.window.HTMLElement.prototype.scrollIntoView = function () {};
dom.window.KEFE_EFFECTS = [{ key: "apple", label: "Apple Lyrics" }, { key: "chains", label: "Chains" }];
dom.window.document.getElementById("lyricsEnabledToggle").addEventListener("click", event => {
  const node = event.currentTarget;
  node.setAttribute("aria-checked", node.getAttribute("aria-checked") !== "true" ? "true" : "false");
});
let lyricState = { mode: "line", chunk: 3, caseMode: "asis", alignment: "justify" };
dom.window.kefeLyricStudio = {
  settings: () => ({ ...lyricState }),
  applySettings: value => { lyricState = { ...lyricState, ...value }; dom.window.dispatchEvent(new dom.window.Event("kefe-lyric-studio-changed")); return { ...lyricState }; }
};
const defaultStyle = () => ({ textColor: "", accentColor: "", inactiveColor: "", scale: 100, offsetX: 0, offsetY: 0, outline: { on: false, color: "#000000", width: 4 }, glow: { on: false, color: "#ffffff", blur: 24, strength: 70 } });
const styles = { apple: defaultStyle(), chains: defaultStyle() };
dom.window.kefeStyle = { renderingEffect: "apple", state: id => structuredClone(styles[id] || defaultStyle()), applyState: (value, id) => { styles[id] = structuredClone(value); return structuredClone(styles[id]); } };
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
  assert.equal(dialog.querySelectorAll('[data-slot="accordion-trigger"]').length, 7, "all major feature categories are represented");
  assert.ok(dialog.querySelector(".shad-settings-account [data-kefe-account-open]"), "local account entry is outside the fixed seven settings groups");
  assert.ok(dialog.querySelector('a[href="https://github.com/Tezzaaaaaa/Kefe"]'));
  assert.equal(dialog.querySelector(".shad-dialog-footer"), null);
  assert.equal(dialog.getAttribute("data-slot"), "dialog-content");

  dialog.querySelector("#kefe-settings-playback-trigger").click(); await tick();
  const titleCard = dialog.querySelector('[role="switch"][aria-label="Show title card"]');
  assert.ok(titleCard);
  titleCard.click(); await tick();
  assert.equal(window.kefeSettings.get("titleCard"), false);

  dialog.querySelector("#kefe-settings-lyrics-trigger").click(); await tick();
  assert.ok(dialog.querySelector('[aria-label="Lyric display"]'));
  const showLyrics = dialog.querySelector('[role="switch"][aria-label="Show lyrics"]');
  assert.ok(showLyrics);
  showLyrics.click(); await tick();
  assert.equal(document.getElementById("lyricsEnabledToggle").getAttribute("aria-checked"), "false");
  assert.ok(dialog.querySelector('[aria-label="Text case"]'));
  assert.ok(dialog.querySelector('[aria-label="Fetched lyrics alignment"]'));

  dialog.querySelector("#kefe-settings-appearance-trigger").click(); await tick();
  assert.ok(dialog.querySelector('[aria-label="Effect style"]'));
  assert.ok(dialog.querySelector('[aria-label="Lyric font"]'));
  assert.ok(dialog.querySelector('[aria-label="Text colour"]'));
  assert.ok(dialog.querySelector('[aria-label="Text size"]'));

  dialog.querySelector("#kefe-settings-background-trigger").click(); await tick();
  assert.ok(dialog.querySelector('[aria-label="Background source"]'));
  const darkness = dialog.querySelector('[role="slider"][aria-label="Background darkness"]');
  assert.ok(darkness);
  darkness.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); await tick();
  assert.equal(document.getElementById("backgroundTransparency").value, "1");

  dialog.querySelector("#kefe-settings-visualisers-trigger").click(); await tick();
  const fft = dialog.querySelector('[role="slider"][aria-label="Audio analysis detail"]');
  assert.ok(fft);
  fft.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); await tick();
  assert.equal(window.kefeSettings.get("fftPower"), 12);

  dialog.querySelector("#kefe-settings-export-trigger").click(); await tick();
  assert.ok(dialog.querySelector('[aria-label="Preview and export aspect ratio"]'));
  assert.ok(dialog.querySelector('[aria-label="Export resolution"]'));
  assert.ok(dialog.querySelector('[aria-label="Export format"]'));

  dialog.querySelector("#kefe-settings-interface-trigger").click(); await tick();
  const safeInset = dialog.querySelector('[role="slider"][aria-label="Safe-area inset"]');
  assert.ok(safeInset);
  safeInset.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); await tick();
  assert.equal(JSON.parse(localStorage.getItem("kefe.toolbar.preferences.v1")).safeInset, 6);
  const allowDrag = dialog.querySelector('[role="switch"][aria-label="Allow toolbar dragging"]');
  const showLabels = dialog.querySelector('[role="switch"][aria-label="Show toolbar labels"]');
  assert.ok(allowDrag && showLabels);
  allowDrag.click(); await tick();
  assert.equal(window.kefeToolbarPreferences.allowDrag, false);

  dialog.querySelector('button').focus();
  [...dialog.querySelectorAll("button")].find(button => button.textContent === "Reset all settings").click(); await tick();
  assert.equal(window.kefeSettings.get("titleCard"), true);
  assert.equal(window.kefeSettings.get("fftPower"), 11);
  assert.equal(window.kefeSettings.get("aspect"), "16:9");
  assert.equal(window.kefeSettings.get("exportResolution"), "1080");
  assert.equal(window.kefeSettings.get("exportFormat"), "webm");
  assert.deepEqual(lyricState, { mode: "line", chunk: 3, caseMode: "asis", alignment: "justify" });
  assert.equal(document.getElementById("backgroundTransparency").value, "0");
  assert.equal(window.kefeToolbarPreferences.allowDrag, true);
  assert.equal(JSON.parse(localStorage.getItem("kefe.toolbar.preferences.v1")).safeInset, 5);
  assert.equal(document.getElementById("lyricsEnabledToggle").getAttribute("aria-checked"), "true");

  dialog.querySelector('button[aria-label="Close settings"]').click(); await tick();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.querySelector(".shad-settings-root").hidden, true);
  await waitForFocus(opener);
  assert.equal(document.activeElement, opener);
  opener.click(); await tick();
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await tick();
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await waitForFocus(opener);
  assert.equal(document.activeElement, opener);
  console.log("PASS: all major Settings categories, live controls, reset, Escape and focus restoration");
} finally {
  await server.close();
  dom.window.close();
}
