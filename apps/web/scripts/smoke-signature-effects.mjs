#!/usr/bin/env node
/* KEFE lyric-effect replacement boundary smoke. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => fs.readFileSync(resolve(root, path), "utf8");
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(read("app/effects/manifest.js"), sandbox);
assert.deepEqual(Array.from(sandbox.window.KEFE_EFFECTS), [], "retired lyric effects must not remain registered");
const source = read("editor.source.html");
const editor = read("app/editor.js");
for (const file of [
  "lyric-apple.js", "lyric-dot-matrix.js", "lyric-karaoke.js", "lyric-premium-kit.js",
  "lyric-signature-pack.js", "lyric-signature-four.js", "lyric-typography-pack.js",
  "lyricfx-matrix-pack.js", "lyric-text-swap.js", "lyric-pull.js"
]) assert.ok(!source.includes(file), `retired lyric renderer ${file} must not load`);
assert.ok(editor.includes("effect:'none'"), "editor must start with no retired lyric effect selected");
assert.ok(editor.includes("setEffect('none')"), "editor must initialise with no lyric renderer");
assert.ok(!editor.includes("addLyricEffectOption('karaoke'"), "legacy Karaoke option must be removed");
assert.ok(!editor.includes("addLyricEffectOption('bounce'"), "legacy Bounce option must be removed");
console.log("Lyric-effect replacement boundary: PASS");
