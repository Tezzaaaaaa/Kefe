import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, "..", "dist-beui");
const repoRoot = resolve(scriptDir, "../../..");
const pages = ["index.html", "editor.html", "legal/privacy.html", "legal/terms.html", "apple-lyrics-standalone.html", "launch-manifesto.html"];
const failures = [];

function checkLocalRef(pagePath, page, ref, assetRoot = root) {
  if (/^(?:https?:|data:|mailto:|tel:|#|javascript:)/i.test(ref)) return;
  const clean = decodeURIComponent(ref.split(/[?#]/, 1)[0]);
  const target = clean.startsWith("/") ? resolve(assetRoot, `.${clean}`) : resolve(dirname(pagePath), clean);
  if (!target.startsWith(assetRoot + sep) && target !== assetRoot) {
    failures.push(`Path escapes asset root in ${page}: ${ref}`);
    return;
  }
  if (!existsSync(target)) failures.push(`Missing asset from ${page}: ${ref}`);
}

for (const page of pages) {
  const pagePath = resolve(root, page);
  if (!existsSync(pagePath)) {
    failures.push(`Missing built page: ${page}`);
    continue;
  }
  const html = readFileSync(pagePath, "utf8");
  const refs = [...html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
  for (const ref of refs) checkLocalRef(pagePath, page, ref);
}

for (const asset of ["app/chroma/chromatic-orb.gif", "app/vendor/gifuct/gifuct.min.js"]) {
  if (!existsSync(resolve(root, asset))) failures.push(`Missing CHROMA reference runtime asset: ${asset}`);
}

/* The root landing page is outside the Vite output. Check its local scripts, styles and links
   against the repository root so landing-page-only changes receive the same asset-integrity gate. */
{
  const pagePath = resolve(repoRoot, "index.html");
  if (!existsSync(pagePath)) {
    failures.push("Missing root landing page: index.html");
  } else {
    const html = readFileSync(pagePath, "utf8");
    const refs = [...html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
    for (const ref of refs) checkLocalRef(pagePath, "index.html", ref, repoRoot);
    /* The landing visualiser ring plays every reference animation. Rather than
       duplicating the roster here, read each card's poster and animated source out
       of the markup and prove both files exist — the ring's assets live in two
       places (packed landing copies and the reference atlas bank) and either is
       valid as long as the card actually points at it. */
    const ringCards = [...html.matchAll(/data-ring-card[\s\S]{0,700}?<\/article>/g)].map((m) => m[0]);
    if (ringCards.length < 5) failures.push(`Landing visualiser ring has ${ringCards.length} cards, expected at least 5.`);
    for (const card of ringCards) {
      const scene = /data-visualiser-panel="([^"]+)"/.exec(card)?.[1] ?? "(unnamed)";
      const poster = /\ssrc="([^"]+)"/.exec(card)?.[1];
      const source = /data-src="([^"]+)"/.exec(card)?.[1];
      for (const [kind, ref] of [["poster", poster], ["animated source", source]]) {
        if (!ref) { failures.push(`Landing card ${scene} has no ${kind}.`); continue; }
        if (!existsSync(resolve(repoRoot, ref.replace(/^\.\//, "")))) failures.push(`Landing card ${scene} points at a missing ${kind}: ${ref}`);
      }
    }
    if (!/data-ring-stage/.test(html)) failures.push("Landing visualiser ring needs its stage.");
    /* The lyric deck is the landing's live treatment preview now; one card per
       renderer the editor actually ships. */
    for (const effect of ["apple", "dotmatrix"]) {
      if (!html.includes(`data-deck-card="${effect}"`)) failures.push(`Landing page is missing its ${effect} lyric treatment card.`);
    }
  }
}

/* The PWA manifest must keep its stable, root-relative URL. A fingerprinted copy under
   /assets/ breaks every relative icon path, so fail fast if that regresses. */
const editorPath = resolve(root, "editor.html");
if (existsSync(editorPath)) {
  const editorHtml = readFileSync(editorPath, "utf8");
  if (!/rel="manifest"\s+href="\.\/manifest\.webmanifest"/.test(editorHtml)) {
    failures.push("editor.html must link ./manifest.webmanifest, not a fingerprinted copy.");
  }
  if (/assets\/manifest-[^"']+\.webmanifest/.test(editorHtml)) {
    failures.push("editor.html still references a fingerprinted manifest.");
  }
}

const manifestPath = resolve(root, "manifest.webmanifest");
if (!existsSync(manifestPath)) {
  failures.push("Missing built manifest: manifest.webmanifest");
} else {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    failures.push(`manifest.webmanifest is not valid JSON: ${error.message}`);
  }
  if (manifest) {
    for (const icon of Array.isArray(manifest.icons) ? manifest.icons : []) {
      if (!icon || typeof icon.src !== "string") {
        failures.push("manifest.webmanifest contains an icon without a src.");
        continue;
      }
      checkLocalRef(manifestPath, "manifest.webmanifest", icon.src);
    }
    if (!manifest.start_url) failures.push("manifest.webmanifest must define start_url.");
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
// Verify that optional Web Audio analysis/export APIs cannot silence the media element.
{
  const audio = {};
  const destination = {};
  const connected = [];
  let sourceCreations = 0;
  class MockAudioContext {
    constructor() { this.destination = destination; }
    createMediaElementSource() {
      sourceCreations++;
      return { connect(node) { connected.push(node); } };
    }
    createAnalyser() { throw new Error("analysis unavailable"); }
    createMediaStreamDestination() { throw new Error("stream capture unavailable"); }
  }
  const mockWindow = {
    AudioContext: MockAudioContext,
    get kefeSettings() { return null; },
    document: null,
  };
  const sandbox = {
    window: mockWindow,
    console: { warn() {} },
    document: { getElementById(id) { return id === "kefeAudio" ? audio : null; } },
  };
  runInNewContext(
    readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../app/visualiser/audio-overlay.js"), "utf8"),
    sandbox,
  );
  const first = mockWindow.kefeAudioGraph.ensure();
  const second = mockWindow.kefeAudioGraph.ensure();
  if (!first || first.analyser !== null || first.stream !== null || !connected.includes(destination)) {
    failures.push("Audio graph must route media to speakers before optional analysis/export setup.");
  }
  if (first !== second || sourceCreations !== 1) {
    failures.push("Audio graph must reuse one MediaElementSource for the player.");
  }
}
// Exercise the lyric sync quality report with deterministic synthetic word timings.
await import("../app/lyrics/auto-sync.js");
const autoSync = globalThis.kefeAutoSync;
if (!autoSync || typeof autoSync.align !== "function" || typeof autoSync.validateReport !== "function") {
  failures.push("Lyric auto-sync must expose align() and validateReport().");
} else {
  const outOfWindow = autoSync.align(
    [{ text: "one", start: 10, end: 10.4 }, { text: "two", start: 10.5, end: 10.9 }],
    "one two",
    { wordTimings: [10, 1] },
  );
  if (outOfWindow.matched !== 1 || outOfWindow.recognized !== 2) {
    failures.push("Lyric sync must count only word timestamps actually emitted, not rejected out-of-window timestamps.");
  }
  const outOfWindowReport = autoSync.validateReport(outOfWindow);
  if (outOfWindowReport.measuredWords !== 1 || outOfWindowReport.estimatedWords !== 1) {
    failures.push("Lyric sync quality report must distinguish measured and estimated word timings.");
  }
  const weakMatch = autoSync.align([{ text: "bna", start: 2, end: 2.5 }], "banana");
  const weakMatchReport = autoSync.validateReport(weakMatch);
  if (weakMatchReport.lowMatchWords !== 1) {
    failures.push("Lyric sync quality report must flag weak lyric-to-recognition text matches.");
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("Production entry points, local assets, and PWA manifest are present and valid.");
