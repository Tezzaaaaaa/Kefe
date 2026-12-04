/* Verify KEFE exposes only the retained Apple and Dots lyric effects. */
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = file => fs.readFileSync(resolve(webRoot, file), "utf8");

const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(read("app/effects/manifest.js"), sandbox, { filename: "manifest.js" });
const manifest = Array.from(sandbox.window.KEFE_EFFECTS || []);
assert.deepEqual(manifest.map(item => item.key), ["apple", "dotmatrix"], "only Apple and Dots may appear in the lyric-effect roster");
assert.deepEqual(manifest.map(item => item.label), ["Apple", "Dots"], "the retained effects must use the requested labels");
assert.ok(manifest.every(item => item.description), "both retained effects need descriptions");

for (const page of ["editor.source.html", "editor.html"]) {
  const html = read(page);
  assert.match(html, /effects\/manifest\.js/, page + " must load the effect manifest");
  assert.match(html, /effects\/core\.js/, page + " must load shared effect utilities");
  assert.match(html, /effects\/lyric-apple\.js/, page + " must load Apple");
  assert.match(html, /effects\/lyric-dot-matrix\.js/, page + " must load Dots");
  for (const retired of [
    "lyric-karaoke.js", "lyric-premium-kit.js", "lyric-signature-pack.js",
    "lyric-signature-four.js", "lyric-typography-pack.js", "lyricfx-matrix-pack.js",
    "lyric-text-swap.js", "lyric-pull.js"
  ]) assert.ok(!html.includes(retired), page + " must not load " + retired);
  assert.doesNotMatch(html, /kefe-lyric-signature|kefe-typography-effects|kefe-lyricfx-effects/, page + " must not advertise retired effect packs");
}

const editor = read("app/editor.js");
assert.match(editor, /let state=\{effect:'apple'/, "Apple must remain the default lyric effect");
assert.match(editor, /effectDefinitions\.filter\(\(\[id\]\)=>id!=='karaoke'&&id!=='bounce'\)\.forEach\(\(\[id,label\]\)=>addLyricEffectOption\(id,label\)\)/, "the picker must be generated from the two-entry manifest");
assert.doesNotMatch(editor, /addLyricEffectOption\('(karaoke|bounce)'/, "legacy Karaoke and Bounce buttons must not be added");

const dots = read("app/effects/lyric-dot-matrix.js");
assert.match(dots, /E\.dotmatrix\s*=/, "Dots must register its renderer");
for (const control of ["shape", "density", "motion", "reveal"]) assert.ok(dots.includes(control), "Dots must retain its " + control + " control");

console.log("Lyric effects verified: Apple + Dots only; source and published editor wiring are aligned.");
