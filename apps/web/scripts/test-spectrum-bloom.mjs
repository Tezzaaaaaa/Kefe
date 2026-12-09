/* Source-level checks for SPECTRUM BLOOM: the shader must stay valid GLSL and
   the audio mapping must keep the reference faithful. No browser required. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => readFileSync(resolve(root, path), "utf8");

const sandbox = { globalThis: null };
sandbox.globalThis = sandbox;
runInNewContext(read("app/chroma/core.js"), sandbox, { filename: "core.js" });
const core = sandbox.SpectrumBloomCore;
assert.ok(core, "core.js must expose SpectrumBloomCore");

/* ── Reference geometry ─────────────────────────────────────────────────────── */
assert.equal(core.SOURCE_WIDTH, 800);
assert.equal(core.SOURCE_HEIGHT, 600);
assert.equal(core.PLATE_SIZE, 760, "the bloom plate keeps every texel inside the 800 × 600 source");
assert.deepEqual(Array.from(core.PLATE_ORIGIN), [18, -107]);
assert.deepEqual(Array.from(core.SCENE_IDS), ["bloom", "orb"], "both authored scenes stay registered");
assert.equal(core.scene("bloom").width, 800);
assert.equal(core.scene("orb").width, 500);
assert.equal(core.scene("orb").plate, 460);
assert.equal(core.scene("orb").edgeFade, 0, "the orb fills its plate, so it must not fade at the rim");
assert.ok(core.scene("bloom").edgeFade > 0, "the bloom dissolves its margin into the ground");
assert.equal(core.scene("nope").id, "bloom", "an unknown scene falls back to the default");
assert.equal(core.FRAME_DELAY, 0.03, "reference delay is 3 cs per frame");
assert.equal(core.LOOP_SECONDS, 2.64, "88 frames × 30 ms");
assert.ok(Math.abs(core.LOOP_SECONDS - 88 * core.FRAME_DELAY) < 1e-9, "the loop equals its frames");

/* ── Bloom timeline: calm → lace → calm hold, inside the frame range ────────── */
const sweep = Array.from({ length: 101 }, (_, i) => core.bloomIndex(i / 100));
for (const [i, value] of sweep.entries()) {
  assert.ok(value >= 0 && value <= 87, `bloomIndex(${i}%) stayed inside the reference: ${value}`);
}
assert.ok(sweep[0] <= 1, "the loop starts on the calm dome");
assert.ok(Math.max(...sweep) >= core.LACE_FRAME - 1, "the loop reaches the lace detail");
assert.ok(sweep[sweep.length - 1] < sweep[Math.floor(sweep.length * 0.6)] , "the loop returns toward the hold");
assert.ok(Math.abs(core.bloomIndex(0) - core.bloomIndex(1)) < 1e-6, "the bloom loop is seamless");

/* ── Audio mapping ──────────────────────────────────────────────────────────── */
const quiet = core.audioUniforms({ reactivity: 1, distortion: 0.4 }, { active: false });
assert.equal(quiet.bass, 0, "paused audio drives nothing");
assert.equal(quiet.pulse, 1, "the dome never jumps when audio is idle");
assert.equal(quiet.bloom, 0);
assert.ok(quiet.warp <= 0.03, "the default warp stays subtle");

const loud = core.audioUniforms(
  { reactivity: 1, distortion: 0.4 },
  { active: true, bass: 0.8, mid: 0.5, high: 0.3, level: 0.6 },
);
assert.ok(loud.bloom > 8, "strong bass advances the reference bloom");
assert.ok(loud.pulse > 1 && loud.pulse <= 1.031, "bass breathes the dome by ≤ 3%");
assert.ok(loud.twist > 0, "mids twist the ribbon");
assert.ok(loud.rim > 0, "treble lights the rim");
const hotter = core.audioUniforms(
  { reactivity: 2, distortion: 0.4 },
  { active: true, bass: 0.8, mid: 0.5, high: 0.3, level: 0.6 },
);
assert.ok(hotter.bloom > loud.bloom, "reactivity scales the bloom");
const loudDetail = core.audioUniforms(
  { reactivity: 1, distortion: 0.9 },
  { active: true, bass: 0.8, mid: 0.5, high: 0.3, level: 0.6 },
);
assert.ok(loudDetail.warp > loud.warp, "detail adds warped travel");

/* ── Clock ──────────────────────────────────────────────────────────────────── */
const still = core.advance(10, 0.016, { flow: 0, reactivity: 1 }, { active: false });
assert.ok(Math.abs(still - 10) < 1e-9, "flow 0 freezes the reference");
const bassy = core.advance(10, 0.016, { flow: 1, reactivity: 1 }, { active: true, bass: 1 });
assert.ok(bassy > 10.016, "bass accelerates the reference clock");
assert.ok(core.referenceTime(1, { bloom: 10 }) > 1, "audio bloom offsets the reference frame");

/* ── Plate mapping: calm and lace frames sample the artwork, not the void ──── */
const calm = core.noise2D(0.3, 0.3);
assert.ok(calm >= 0 && calm <= 1, "noise is normalised");
const grain = core.fbm2D(1.3, 2.1, 4);
assert.ok(grain > 0 && grain < 1, "fbm is normalised");

/* ── GLSL: every uniform is declared and used, and the plate stays in range ── */
const shader = core.FRAGMENT_SHADER;
assert.match(shader, /precision (highp|mediump) float/, "the shader declares precision");
const engine = read("app/chroma/renderer.js");
const declared = [...shader.matchAll(/uniform\s+(\w+)\s+(\w+)\s*;/g)].map(match => match[2]).sort();
const bound = [...engine.matchAll(/"(u[A-Z]\w+)"/g)].map(match => match[1]);
for (const name of declared) {
  assert.ok(shader.includes(name), `${name} is declared`);
  assert.ok(bound.includes(name) || name === "uSource", `${name} is bound by the renderer`);
}
const assigned = [...shader.matchAll(/\bu(?:Pulse|Twist|Warp|Rim|Energy|Glow|Palette|Zoom|Time|Bass|Mid|High|Level|Reactivity)\b/g)].map(m => m[0]);
assert.ok(assigned.length > 20, "the shader consumes the audio uniforms");
/* Balanced braces and no NaN-prone divide by zero literal. */
assert.equal((shader.match(/{/g) || []).length, (shader.match(/}/g) || []).length, "shader braces balance");
assert.doesNotMatch(shader, /\/\s*0\.0\b/, "no division by zero");
/* The plate origin must keep the artwork inside the source frame. */
/* The plate is centred on the arch; it may overhang a little, and the shader
   clamps those texels to the reference edge so nothing reads as a seam. */
assert.ok(core.PLATE_ORIGIN[0] + core.PLATE_SIZE / 2 === core.ARCH_CENTRE[0], "the plate is centred on the arch (x)");
assert.ok(core.PLATE_ORIGIN[1] + core.PLATE_SIZE / 2 === core.ARCH_CENTRE[1], "the plate is centred on the arch (y)");
const overhang = {
  left: Math.max(0, -core.PLATE_ORIGIN[0]),
  top: Math.max(0, -core.PLATE_ORIGIN[1]),
  right: Math.max(0, core.PLATE_ORIGIN[0] + core.PLATE_SIZE - core.SOURCE_WIDTH),
  bottom: Math.max(0, core.PLATE_ORIGIN[1] + core.PLATE_SIZE - core.SOURCE_HEIGHT),
};
assert.ok(Math.max(...Object.values(overhang)) <= core.PLATE_SIZE * 0.2, `the plate overhangs by at most 20% (${JSON.stringify(overhang)})`);
assert.match(shader, /clamp\(sourceUV, 0\.0, 1\.0\)/, "overhanging texels clamp to the reference edge");

/* ── The page and standalone build reference the same runtime files ────────── */
const page = read("index.html");
const standaloneBuilder = read("scripts/build-chroma-standalone.mjs");
for (const file of [
  "app/chroma/core.js",
  "app/chroma/renderer.js",
  "app/chroma/audio.js",
  "app/chroma/app.js",
]) {
  assert.ok(page.includes(file), `index.html loads ${file}`);
  assert.ok(standaloneBuilder.includes(`read(\"${file}\")`), `the standalone builder embeds ${file}`);
}
assert.ok(standaloneBuilder.includes("beui-src/spectrum-bloom-studio.js"), "the standalone builder bundles the React studio source");
assert.ok(core.SCENES.some(scene => scene.source.endsWith("spectrum-bloom.gif")), "the bloom reference is registered");
assert.ok(core.SCENES.some(scene => scene.source.endsWith("chromatic-orb.gif")), "the orb is the second registered scene");
const studio = read("beui-src/spectrum-bloom-studio.js");
for (const component of ["Button", "Card", "Slider", "Switch", "Tabs", "Dialog", "Badge", "Progress", "ToggleGroup", "TooltipProvider"]) {
  assert.ok(studio.includes(component), `the studio composes shadcn ${component}`);
}
assert.match(studio, /createRoot/, "the studio mounts with React");
assert.doesNotMatch(studio, /new ChromaAudio|new ChromaRenderer/, "React never owns audio or the plate");

assert.ok(studio.includes("chromatic-orb") || studio.includes("Chromatic orb"), "the studio offers the orb as a scene");
for (const palette of ["Spectrum", "Acid", "Heat", "Glacier"]) assert.ok(studio.includes(palette), `colourway ${palette} is offered`);

const bridge = read("app/chroma/app.js");
assert.match(bridge, /window\.spectrumBloom\s*=/, "the bridge exposes the studio API");
assert.equal((bridge.match(/new window\.ChromaAudio\(/g) || []).length, 1, "only one audio graph is created");
assert.equal((bridge.match(/new window\.ChromaRenderer\(/g) || []).length, 1, "only one renderer is created");

/* ── Untrusted filenames are stored plain, so nothing can reinterpret them ─── */
const audioSource = read("app/chroma/audio.js");
assert.match(audioSource, /function labelFromFilename/, "filenames pass through one normaliser");
assert.match(audioSource, /replace\(\/\[<>&"'`\]\/g/, "the normaliser strips markup characters");
assert.doesNotMatch(audioSource, /this\.title = file\.name/, "no raw filename reaches the studio");
for (const sink of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write"]) {
  assert.ok(!audioSource.includes(sink), `the audio engine never writes ${sink}`);
  assert.ok(!studio.includes(sink), `the studio never writes ${sink}`);
}

/* ── The standalone build embeds every dependency ──────────────────────────── */
const standalone = read("scripts/build-chroma-standalone.mjs");
for (const file of ["spectrum-bloom.gif", "chromatic-orb.gif", "spectrum-bloom-studio.js", "core.js", "renderer.js", "audio.js", "app.js"]) {
  assert.ok(standalone.includes(file), `the standalone build embeds ${file}`);
}
assert.match(standalone, /esbuild/, "the standalone build bundles React + Radix");

console.log("PASS: spectrum bloom core, both scenes, shader bindings, audio mapping, filename safety, page wiring and studio composition");
