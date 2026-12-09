/* Build a genuinely self-contained CHROMA (Spectrum Bloom) document for
   download and offline use. React + Radix are bundled by esbuild from the
   workspace's own copy so the studio works with no network at all. */
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(scriptDirectory, "..");
const repositoryRoot = resolve(webRoot, "../..");
const read = (path) => readFile(resolve(webRoot, path), "utf8");
const readBytes = (path) => readFile(resolve(webRoot, path));
const replaceOnce = (source, search, replacement, label) => {
  if (!source.includes(search)) throw new Error(`Standalone build could not find ${label}`);
  return source.replace(search, () => replacement);
};
const script = (source) => source.replace(/<\/script/gi, "<\\/script");

const [template, bloomGif, orbGif, font, favicon, decoder, core, renderer, audio, app, gifuctLicense, parserLicense, fontLicense] = await Promise.all([
  read("index.html"),
  readBytes("app/chroma/spectrum-bloom.gif"),
  readBytes("app/chroma/chromatic-orb.gif"),
  readBytes("fonts/inter-tight/InterTight-VariableFont_wght.woff2"),
  readBytes("app/brand/favicon.svg"),
  read("app/vendor/gifuct/gifuct.min.js"),
  read("app/chroma/core.js"),
  read("app/chroma/renderer.js"),
  read("app/chroma/audio.js"),
  read("app/chroma/app.js"),
  read("app/vendor/gifuct/LICENSE.txt"),
  read("app/vendor/gifuct/js-binary-schema-parser-LICENSE.txt"),
  read("fonts/inter-tight/OFL.txt"),
]);

/* Bundle the React studio and its Radix primitives from this workspace. */
const require = createRequire(resolve(webRoot, "package.json"));
const resolveEsbuild = () => {
  for (const base of [resolve(webRoot, "package.json"), resolve(repositoryRoot, "package.json"), resolve(repositoryRoot, "apps/api/package.json")]) {
    try { return createRequire(base).resolve("esbuild"); } catch (_) { /* try the next workspace */ }
  }
  return null;
};
let studio;
try {
  const esbuildPath = resolveEsbuild();
  if (!esbuildPath) throw new Error("esbuild is not installed in this workspace");
  const { build } = require(esbuildPath);
  const result = await build({
    entryPoints: [resolve(webRoot, "beui-src/spectrum-bloom-studio.js")],
    bundle: true,
    write: false,
    minify: true,
    format: "iife",
    target: ["es2020"],
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  studio = result.outputFiles[0].text;
} catch (error) {
  throw new Error(`The standalone studio bundle needs esbuild (install the workspace dependencies): ${error.message}`);
}
if (/<\/script/i.test(studio)) studio = studio.replace(/<\/script/gi, "<\\/script");

let css = await read("app/chroma/chroma.css");
css = replaceOnce(
  css,
  'url("../../fonts/inter-tight/InterTight-VariableFont_wght.woff2")',
  `url("data:font/woff2;base64,${font.toString("base64")}")`,
  "the embedded font",
);

let html = template;
const faviconLink = /<link\b[^>]*rel="icon"[^>]*>/i;
if (!faviconLink.test(html)) throw new Error("Standalone build could not find the favicon link");
html = html.replace(faviconLink, `<link rel="icon" href="data:image/svg+xml;base64,${favicon.toString("base64")}" type="image/svg+xml">`);
const stylesheetLink = /<link\b(?=[^>]*rel="stylesheet")(?=[^>]*href="[^"]+")[^>]*>/i;
if (!stylesheetLink.test(html)) throw new Error("Standalone build could not find the stylesheet link");
html = html.replace(stylesheetLink, `<style>\n${css}\n  </style>`);
/* The checked-in app shell is Vite-built: runtime and studio code are in
   fingerprinted modules. The standalone output bundles those same sources
   directly, so remove either source-form or built-form script references. */
html = html.replace(/^[ \t]*<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>[ \t]*\r?\n?/gm, "");
html = html.replace(/^[ \t]*<script type="module" src="\.\/beui-src\/spectrum-bloom-studio\.js"><\/script>[ \t]*\r?\n?/gm, "");
html = html.replace(/^[ \t]*<link\b[^>]*rel="modulepreload"[^>]*>[ \t]*\r?\n?/gm, "");
if (/<script\b[^>]+src=|<link\b[^>]+(?:stylesheet|modulepreload)[^>]+href=/i.test(html)) throw new Error("Not every CHROMA dependency was inlined");

/* Both references ship inside the document. The bloom is the default and must
   stay under the historical #chromaReferenceData id so older shells and the
   renderer's embedded fast path keep working. */
const encodeGIF = (bytes) => bytes.toString("base64").match(/.{1,120}/g).join("\n");
const encodedGIF = encodeGIF(bloomGif);
const embeddedScenes = [
  `<script type="application/octet-stream" id="chromaReferenceData">\n${encodedGIF}\n</script>`,
  `<script type="application/octet-stream" id="chromaSceneData-orb">\n${encodeGIF(orbGif)}\n</script>`,
];
const licences = [
  "gifuct-js and js-binary-schema-parser are distributed under the MIT licences below.",
  gifuctLicense,
  parserLicense,
  "Inter Tight font — SIL Open Font License 1.1",
  fontLicense,
  "React, react-dom and Radix UI primitives are distributed under MIT licences.",
].join("\n\n").replace(/\*\//g, "* /");
const runtime = [
  `<!-- CHROMA standalone: save this complete file as chroma-visualiser.html and open it in a modern browser. -->`,
  ...embeddedScenes,
  `<script>\n/*\n${licences}\n*/\n${script(decoder)}\n</script>`,
  `<script>\n${script(core)}\n</script>`,
  `<script>\n${script(renderer)}\n</script>`,
  `<script>\n${script(audio)}\n</script>`,
  `<script>\n${script(app)}\n</script>`,
  `<script>\n${script(studio)}\n</script>`,
].join("\n  ");
html = replaceOnce(html, "</body>", `  ${runtime}\n</body>`, "the document body");

const output = resolve(repositoryRoot, "chroma-visualiser.html");
await writeFile(output, html);
console.log(`Built ${output} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB); all runtime assets are embedded.`);
