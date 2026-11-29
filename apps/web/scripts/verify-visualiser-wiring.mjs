#!/usr/bin/env node
/* KEFE visualiser replacement boundary smoke.
 * Retired engines must not be loaded or referenced by the editor. Shared
 * Web Audio, background media and the generic registration host remain.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => fs.readFileSync(resolve(root, path), "utf8");
const source = read("editor.source.html");
const editor = read("app/editor.js");
const retired = [
  "gradient.js", "liquid-flow.js", "fluted-glass.js", "liquid-glass.js",
  "slow-light.js", "silk-road.js", "apple-fx.js", "visuals-mix.js"
];
for (const file of retired) {
  assert.ok(!source.includes(file), `retired visualiser ${file} must not load`);
}
assert.ok(source.includes("app/visualiser/background.js"), "background media layer must remain loaded");
assert.ok(source.includes("app/visualiser/audio-overlay.js"), "shared audio graph must remain loaded");
assert.ok(source.includes("app/visualiser/shader-vis.js"), "generic replacement registration host must remain loaded");
assert.ok(editor.includes("function activeVisualiserLayer()"), "export must retain one optional visualiser-layer lookup");
assert.ok(editor.includes("window.kefeShaderVis?.current?.()"), "export must support future registered visualiser canvases");
assert.ok(!/kefe(?:FluidInk|FlutedGlass|SlowLight|LiquidGlass)Canvas/.test(editor), "editor must not reference retired engine canvases");
console.log("Visualiser replacement boundary: PASS");
