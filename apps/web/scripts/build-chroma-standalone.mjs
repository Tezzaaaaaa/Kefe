/* Build a genuinely self-contained CHROMA document for download and offline use. */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(scriptDirectory, "..");
const repositoryRoot = resolve(webRoot, "../..");
const read = (path) => readFile(resolve(webRoot, path), "utf8");
const replaceOnce = (source, search, replacement, label) => {
  if (!source.includes(search)) throw new Error(`Standalone build could not find ${label}`);
  return source.replace(search, () => replacement);
};
const script = (source) => source.replace(/<\/script/gi, "<\\/script");

const [template, gif, font, favicon, decoder, renderer, audio, app, gifuctLicense, parserLicense, fontLicense] = await Promise.all([
  read("index.html"),
  readFile(resolve(webRoot, "app/chroma/chromatic-orb.gif")),
  readFile(resolve(webRoot, "fonts/inter-tight/InterTight-VariableFont_wght.woff2")),
  readFile(resolve(webRoot, "app/brand/favicon.svg")),
  read("app/vendor/gifuct/gifuct.min.js"),
  read("app/chroma/renderer.js"),
  read("app/chroma/audio.js"),
  read("app/chroma/app.js"),
  read("app/vendor/gifuct/LICENSE.txt"),
  read("app/vendor/gifuct/js-binary-schema-parser-LICENSE.txt"),
  read("fonts/inter-tight/OFL.txt"),
]);

let css = await read("app/chroma/chroma.css");
css = replaceOnce(
  css,
  'url("../../fonts/inter-tight/InterTight-VariableFont_wght.woff2")',
  `url("data:font/woff2;base64,${font.toString("base64")}")`,
  "the embedded font",
);

let html = template;
html = replaceOnce(html, '<link rel="icon" href="./app/brand/favicon.svg" type="image/svg+xml">',
  `<link rel="icon" href="data:image/svg+xml;base64,${favicon.toString("base64")}" type="image/svg+xml">`, "the favicon");
html = replaceOnce(html, '<link rel="stylesheet" href="./app/chroma/chroma.css">', `<style>\n${css}\n  </style>`, "the stylesheet");
html = html.replace(/^\s*<script defer src="\.\/app\/(?:vendor\/gifuct\/gifuct\.min|chroma\/(?:renderer|audio|app))\.js"><\/script>\n/gm, "");
if (/script defer src=|stylesheet" href="\.\/app\/chroma/.test(html)) throw new Error("Not every CHROMA dependency was inlined");
html = html.replace(/\s*<a class="editor-link"[\s\S]*?<\/a>/, "");
html = replaceOnce(html, '<a class="brand" href="./index.html" aria-label="CHROMA home">',
  '<a class="brand" href="#" aria-label="CHROMA home">', "the standalone home link");

const encodedGIF = gif.toString("base64").match(/.{1,120}/g).join("\n");
const licences = [
  "gifuct-js and js-binary-schema-parser are distributed under the MIT licences below.",
  gifuctLicense,
  parserLicense,
  "Inter Tight font — SIL Open Font License 1.1",
  fontLicense,
].join("\n\n").replace(/\*\//g, "* /");
const runtime = [
  `<!-- CHROMA standalone: save this complete file as chroma-visualiser.html and open it in a modern browser. -->`,
  `<script type="application/octet-stream" id="chromaReferenceData">\n${encodedGIF}\n</script>`,
  `<script>\n/*\n${licences}\n*/\n${script(decoder)}\n</script>`,
  `<script>\n${script(renderer)}\n</script>`,
  `<script>\n${script(audio)}\n</script>`,
  `<script>\n${script(app)}\n</script>`,
].join("\n  ");
html = replaceOnce(html, "</body>", `  ${runtime}\n</body>`, "the document body");

const output = resolve(repositoryRoot, "chroma-visualiser.html");
await writeFile(output, html);
console.log(`Built ${output} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB); all runtime assets are embedded.`);
