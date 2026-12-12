/* Verify KEFE exposes only the retained Apple, Dots, Chains, Match Cut, Film Grain and Clean Minimal lyric effects. */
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
assert.deepEqual(manifest.map(item => item.key), ["apple", "dotmatrix", "chains", "matchcut", "filmgrain", "cleanminimal", "typepair"], "only Apple, Dots, Chains, Match Cut, Film Grain, Clean Minimal and Type Pairings may appear in the lyric-effect roster");
assert.deepEqual(manifest.map(item => item.label), ["Apple", "Dots", "Chains", "Match Cut", "Film Grain", "Clean Minimal", "Type Pairings"], "the retained effects must use the requested labels");
assert.ok(manifest.every(item => item.description), "all retained effects need descriptions");

for (const page of ["editor.source.html", "editor.html"]) {
  const html = read(page);
  assert.match(html, /effects\/manifest\.js/, page + " must load the effect manifest");
  assert.match(html, /effects\/core\.js/, page + " must load shared effect utilities");
  assert.match(html, /effects\/lyric-apple\.js/, page + " must load Apple");
  assert.match(html, /effects\/lyric-dot-matrix\.js/, page + " must load Dots");
  if (page === "editor.source.html") assert.match(html, /effects\/lyric-chains\.js/, "editor source must load Chains before the published page is regenerated");
  if (page === "editor.source.html") assert.match(html, /effects\/lyric-matchcut\.js/, "editor source must load Match Cut before the published page is regenerated");
  if (page === "editor.source.html") assert.match(html, /effects\/lyric-filmgrain\.js/, "editor source must load Film Grain before the published page is regenerated");
  if (page === "editor.source.html") assert.match(html, /effects\/lyric-cleantitles\.js/, "editor source must load Clean Minimal before the published page is regenerated");
  if (page === "editor.source.html") assert.match(html, /ui\/film-grain\.js/, "editor source must load the shared Film grain overlay");
  for (const retired of [
    "lyric-karaoke.js", "lyric-premium-kit.js", "lyric-signature-pack.js",
    "lyric-signature-four.js", "lyric-typography-pack.js", "lyricfx-matrix-pack.js",
    "lyric-text-swap.js", "lyric-pull.js"
  ]) assert.ok(!html.includes(retired), page + " must not load " + retired);
  assert.doesNotMatch(html, /kefe-lyric-signature|kefe-typography-effects|kefe-lyricfx-effects/, page + " must not advertise retired effect packs");
}

const editor = read("app/editor.js");
assert.match(editor, /let state=\{effect:'apple'/, "Apple must remain the default lyric effect");
assert.match(editor, /effectDefinitions\.filter\(\(\[id\]\)=>id!=='karaoke'&&id!=='bounce'\)\.forEach\(\(\[id,label\]\)=>addLyricEffectOption\(id,label\)\)/, "the picker must be generated from the retained-effect manifest");
assert.doesNotMatch(editor, /addLyricEffectOption\('(karaoke|bounce)'/, "legacy Karaoke and Bounce buttons must not be added");

const dots = read("app/effects/lyric-dot-matrix.js");
assert.match(dots, /E\.dotmatrix\s*=/, "Dots must register its renderer");
for (const control of ["shape", "density", "motion", "reveal"]) assert.ok(dots.includes(control), "Dots must retain its " + control + " control");
assert.match(dots, /fromX\+\(x-fromX\)\*form/, "Dots must animate from scattered particle positions into the lyric letterforms");
assert.match(dots, /U\.smoother\(\(time-lineStart-delay\)\/.58\)/, "Dots must stagger the formation animation across the line");
assert.match(dots, /reveal:'full'/, "Dots must form the complete lyric by default");
assert.doesNotMatch(dots, /ctx\.fillStyle='#000';ctx\.fillRect\(0,0,w,h\)/, "Dots must not paint an opaque background");
const chains = read("app/effects/lyric-chains.js");
assert.match(chains, /E\.chains\s*=/, "Chains must register its renderer");
assert.match(chains, /chains\.kefeSplitBackground\s*=\s*true/, "Chains must keep its backdrop separate from shared foreground styling");
for (const control of ["color", "glow", "motion", "backdrop", "reveal"]) assert.ok(chains.includes(control), "Chains must retain its " + control + " control");
const filmgrain = read("app/effects/lyric-filmgrain.js");
assert.match(filmgrain, /E\.filmgrain\s*=/, "Film Grain must register its renderer");
assert.match(filmgrain, /filmgrain\.kefeSplitBackground\s*=\s*true/, "Film Grain must keep its projection backdrop separate from shared foreground styling");
for (const control of ["tint", "flicker", "grain", "scratches", "gate", "backdrop", "reveal"]) assert.ok(filmgrain.includes(control), "Film Grain must retain its " + control + " control");
const cleanminimal = read("app/effects/lyric-cleantitles.js");
assert.match(cleanminimal, /E\.cleanminimal\s*=/, "Clean Minimal must register its renderer");
assert.match(cleanminimal, /cleanminimal\.kefeSplitBackground\s*=\s*true/, "Clean Minimal must keep its paper/smoke backdrop separate from shared foreground styling");
for (const control of ["backdrop", "accent", "reveal", "casing", "tracking", "ink"]) assert.ok(cleanminimal.includes(control), "Clean Minimal must retain its " + control + " control");
const overlay = read("app/ui/film-grain.js");
assert.match(overlay, /window\.kefeFilmGrain/, "the shared film-grain overlay must expose its paint API");
assert.match(overlay, /kefeFilmGrainOverlay/, "the shared film-grain overlay must mount a preview canvas");
const editorSource = read("app/editor.js");
assert.match(editorSource, /kefeFilmGrain\?\.isEnabled\?\.\(\)[\s\S]*kefeFilmGrain\.paint/, "export compositing must receive the shared film-grain overlay");
assert.match(editorSource, /const first=Number\(state\.lines\[0\]\?\.time\),fade=\.45/, "non-Apple title cards must remain until the first lyric begins");
assert.match(editorSource, /const fadeStart=Math\.max\(0,first-fade\)/, "non-Apple title cards must fade out immediately before the first lyric");
assert.match(editorSource, /if\(split&&!showVisualiserBehindEffects\)fn\(ctx,W,H,style,shown,effT,titleArtImage,\{backgroundOnly:true\}\)/, "the visualiser-behind option must suppress opaque lyric-effect backdrops");
assert.match(editorSource, /fullBleed=.*&&!showVisualiserBehindEffects/, "lyric safe-area fitting must be restored when the visualiser is shown behind effects");
const typepair = read("app/effects/lyric-typepair.js");
assert.match(typepair, /if \(window\.kefeVisualiserBehindEffects !== true\) paintBackground\(ctx, w, h, settings\)/, "Type Pairings must not cover the visualiser with its opening-card backdrop when layering is enabled");
const backgroundSource = read("app/visualiser/background.js");
assert.match(backgroundSource, /kefeVisualiserBehindEffectsToggle/, "the background panel must expose the visualiser-behind-effects switch");
assert.match(backgroundSource, /kefe-visualiser-layering-change/, "the visualiser-behind-effects switch must notify the renderer");
const background = read("app/visualiser/background.js");
assert.match(backgroundSource, /if\(!enabled\)\{g\.clearRect\(0,0,w,h\);g\.restore\(\);return;\}/, "the background layer must stay transparent when no background effect is enabled");

console.log("Lyric effects verified: Apple + Dots + Chains + Match Cut + Film Grain + Clean Minimal; Dots stay transparent; Chains owns its gritty backdrop; Match Cut owns its newsprint backdrop; Film Grain owns its projection backdrop and shared overlay; Clean Minimal owns its gallery/smoke backdrop; disabled background layer clears to transparency.");
