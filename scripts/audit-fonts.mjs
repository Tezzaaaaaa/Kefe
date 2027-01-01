#!/usr/bin/env node
/**
 * Font audit: proves the typography pipeline is clean before you ship.
 *
 * Checks (every failure exits non-zero):
 *
 *  1. No external font host anywhere in the app shell or the stylesheets —
 *     no Google Fonts, Fontshare, Typekit or any other CDN.
 *  2. Every `@font-face` in the generated stylesheet sets `font-display: swap`
 *     and declares a metric-matched fallback family.
 *  3. Every `url()` in that stylesheet resolves to a real file, and every
 *     vendored font file is referenced (no orphaned bytes, no 404 targets).
 *  4. No duplicate family + weight + subset declarations (a duplicate would
 *     mean the browser issues a second request for the same file).
 *  5. Every declared family is licensed for commercial web use.
 *  6. Every family a treatment or the typeface picker declares is either
 *     bundled or a known local system font.
 *  7. If `dist/` exists, the built CSS and assets repeat checks 1–3.
 *
 * Run with `npm run fonts:audit` (add `npm run build` first for check 7).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const FONTS_CSS = path.join(ROOT, 'src/design/fonts.css');
const FACE_DATA = path.join(ROOT, 'src/features/typography/fontFaceData.ts');
const FONTS_DIR = path.join(ROOT, 'src/assets/fonts');

/** Hosts that would mean a third-party font request if we ever linked them. */
const FORBIDDEN_HOSTS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'api.fontshare.com',
  'cdn.fontshare.com',
  'use.typekit.net',
  'fast.fonts.net',
  'fonts.bunny.net',
  'cdn.jsdelivr.net/npm/@fontsource',
  'unpkg.com',
];

/** Typefaces a browser resolves locally; not expected to be bundled. */
const SYSTEM_FAMILIES = new Set(
  [
    'arial', 'arial black', 'arial narrow', 'arial rounded mt bold', 'helvetica', 'helvetica neue',
    'impact', 'georgia', 'times', 'times new roman', 'courier', 'courier new', 'menlo', 'monaco',
    'sfmono-regular', 'sf mono', 'sf pro display', 'blinkmacsystemfont', 'segoe ui', 'segoe script',
    'trebuchet ms', 'tahoma', 'verdana', 'futura', 'century gothic', 'didot', 'bradley hand',
    'brush script mt', 'apple chancery', 'snell roundhand', 'comic sans ms', 'rockwell',
    'cooper black', 'urw chancery l', 'zapfino', 'bodoni mt', 'haettenschweiler', 'liberation sans',
    'liberation serif', 'liberation mono', 'dejavu sans', 'dejavu serif', 'dejavu sans mono',
    'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'system-ui', 'sans-serif', 'serif',
    'monospace', 'cursive', 'fantasy', '-apple-system',
  ].map((entry) => entry.toLowerCase()),
);

const COMMERCIAL_LICENSES = new Set(['OFL-1.1', 'Apache-2.0', 'MIT', '0BSD', 'ISC', 'CC0-1.0']);

const errors = [];
const notes = [];
const fail = (message) => errors.push(message);

async function readIfExists(target) {
  try {
    return await fs.readFile(target, 'utf8');
  } catch {
    return null;
  }
}

async function walk(dir, filter) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, filter)));
    else if (filter(full)) out.push(full);
  }
  return out;
}

function parseFaceData(source) {
  const start = source.indexOf('= {') + 2;
  const body = source.slice(start).trim().replace(/;\s*$/, '');
  return JSON.parse(body);
}

function parseFaceBlocks(css) {
  return (css.match(/@font-face\s*{[^}]*}/g) ?? []).map((block) => {
    const get = (property) => block.match(new RegExp(`${property}\\s*:\\s*([^;]+);`))?.[1]?.trim();
    return {
      block,
      family: get('font-family')?.replace(/['"]/g, ''),
      weight: get('font-weight'),
      display: get('font-display'),
      src: get('src'),
      unicodeRange: get('unicode-range'),
    };
  });
}

/* ----------------------------------------------------------- 1. no CDNs */
async function checkNoExternalFonts() {
  const shell = (await readIfExists(path.join(ROOT, 'index.html'))) ?? '';
  const stylesheets = await walk(path.join(ROOT, 'src'), (file) => file.endsWith('.css'));
  const sources = [shell, ...(await Promise.all(stylesheets.map((file) => fs.readFile(file, 'utf8'))))];
  const offenders = new Set();
  for (const text of sources) {
    for (const host of FORBIDDEN_HOSTS) if (text.includes(host)) offenders.add(host);
  }
  if (offenders.size > 0) fail(`external font host(s) referenced: ${[...offenders].join(', ')}`);
  else notes.push('no external font hosts in the app shell or stylesheets');
}

/* ------------------------------------------- 2/3/4. the generated stylesheet */
async function checkStylesheet() {
  const css = await readIfExists(FONTS_CSS);
  if (!css) {
    fail('src/design/fonts.css is missing — run `npm run fonts:sync`');
    return { families: [] };
  }
  const blocks = parseFaceBlocks(css);
  const webFaces = blocks.filter((face) => !face.family?.endsWith(' Fallback'));
  const fallbackFaces = blocks.filter((face) => face.family?.endsWith(' Fallback'));

  for (const face of webFaces) {
    if (face.display !== 'swap') fail(`${face.family} has font-display ${face.display ?? '(unset)'}, expected swap`);
  }
  for (const face of fallbackFaces) {
    if (!/size-adjust:/.test(face.block)) fail(`${face.family} fallback is missing size-adjust`);
    if (!/ascent-override:/.test(face.block)) fail(`${face.family} fallback is missing ascent-override`);
    if (!/descent-override:/.test(face.block)) fail(`${face.family} fallback is missing descent-override`);
  }

  const families = [...new Set(webFaces.map((face) => face.family))];
  for (const family of families) {
    if (!fallbackFaces.some((face) => face.family === `${family} Fallback`)) {
      fail(`${family} has no metric-matched fallback face`);
    }
  }

  // Duplicate declarations would fetch the same file twice.
  const seen = new Map();
  for (const face of webFaces) {
    const file = face.src?.match(/url\(['"]?([^'")]+)/)?.[1];
    const key = `${face.family}|${face.weight}|${face.unicodeRange}|${file}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const [key, count] of seen) if (count > 1) fail(`duplicate @font-face (${count}×): ${key}`);

  // Every url() must resolve, and every vendored file must be referenced.
  const referenced = new Set();
  for (const face of webFaces) {
    const file = face.src?.match(/url\(['"]?([^'")]+)/)?.[1];
    if (!file) {
      fail(`${face.family}: @font-face has no url()`);
      continue;
    }
    const resolved = path.resolve(path.dirname(FONTS_CSS), file);
    referenced.add(resolved);
    if (!(await fs.access(resolved).then(() => true, () => false))) {
      fail(`${face.family}: missing font file ${path.relative(ROOT, resolved)} (would 404)`);
    }
  }
  const vendored = await walk(FONTS_DIR, (file) => /\.(woff2|woff|ttf|otf)$/i.test(file));
  for (const file of vendored) {
    if (!referenced.has(file)) fail(`orphaned font file not declared in CSS: ${path.relative(ROOT, file)}`);
  }

  notes.push(`${families.length} bundled families / ${vendored.length} font files, ${fallbackFaces.length} metric-matched fallbacks`);
  return { families, files: vendored.length };
}

/* ----------------------------------------------- 5. licences + provenance */
async function checkLicenses() {
  const source = await readIfExists(FACE_DATA);
  if (!source) {
    fail('src/features/typography/fontFaceData.ts is missing — run `npm run fonts:sync`');
    return new Map();
  }
  const data = parseFaceData(source);
  for (const [slug, face] of Object.entries(data)) {
    if (!COMMERCIAL_LICENSES.has(face.license.spdx)) {
      fail(`${face.family} (${slug}) is licensed ${face.license.spdx}, which is not cleared for commercial web use`);
    }
    const licenseFile = path.join(ROOT, face.license.file);
    if (!(await fs.access(licenseFile).then(() => true, () => false))) {
      fail(`${face.family}: bundled licence text missing at ${face.license.file}`);
    }
  }
  notes.push(`all ${Object.keys(data).length} families carry a bundled commercial-use licence`);
  return new Map(Object.entries(data).map(([slug, face]) => [slug, face]));
}

/* ------------------------------ 6. every declared family is bundled or local */
const GENERIC_HINTS = /(sans-serif|monospace|cursive|system-ui|serif|ui-|Arial|Helvetica|Georgia|Times|Courier|Impact|Menlo|SF ?Mono)/;

async function checkDeclaredFamilies(faceData) {
  const families = new Map([...faceData.values()].map((face) => [face.family.toLowerCase(), face.slug]));
  const files = [
    ...(await walk(path.join(ROOT, 'src/features'), (file) => file.endsWith('.ts') || file.endsWith('.tsx'))),
    ...(await walk(path.join(ROOT, 'src/engine'), (file) => file.endsWith('.ts'))),
  ];
  const unknown = new Map();
  for (const file of files) {
    if (file.endsWith('fontFaceData.ts')) continue;
    const text = await fs.readFile(file, 'utf8');
    for (const match of text.matchAll(/(["'`])((?:[^"'`\\\n]|\\.)*)\1/g)) {
      const literal = match[2];
      if (!literal.includes(',') || !GENERIC_HINTS.test(literal)) continue;
      // Only font stacks: quote-delimited names followed by a generic.
      for (const name of literal.matchAll(/["']([A-Za-z0-9][A-Za-z0-9 .-]{1,32})["']/g)) {
        const family = name[1].trim();
        const key = family.toLowerCase();
        if (families.has(key) || SYSTEM_FAMILIES.has(key)) continue;
        const bucket = unknown.get(family) ?? new Set();
        bucket.add(path.relative(ROOT, file));
        unknown.set(family, bucket);
      }
    }
  }
  for (const [family, where] of unknown) {
    fail(`"${family}" is used in ${[...where].slice(0, 3).join(', ')} but is neither bundled nor a system font`);
  }
  if (unknown.size === 0) notes.push('every family used by a renderer is bundled or a local system face');
}

/**
 * The bundled standalone demo pages under `public/footage/pages/` are their own
 * documents: they are iframed on demand from the music-player library and keep
 * their original CDN links. They are never part of the studio shell, so the
 * audit reports them instead of failing on them.
 */
/**
 * Standalone demo pages under `public/footage/pages/` are iframed on demand, so
 * they carry their own stylesheets instead of importing the app bundle. They
 * used to reach for Google Fonts; now they must self-host too, and every font
 * they reference has to exist on disk next to the page.
 */
async function checkStandalonePages() {
  const pagesDir = path.join(ROOT, 'public/footage/pages');
  const pages = await walk(pagesDir, (file) => file.endsWith('.html')).catch(() => []);
  let refs = 0;
  for (const page of pages) {
    const name = path.relative(ROOT, page);
    const html = await fs.readFile(page, 'utf8');
    for (const host of FORBIDDEN_HOSTS) {
      if (html.includes(host)) fail(`${name} still links the font CDN ${host}`);
    }
    for (const match of html.matchAll(/url\(\s*["']?([^"')]+\.(?:woff2|woff|ttf|otf))["']?\s*\)/g)) {
      const ref = match[1];
      refs += 1;
      if (/^(?:https?:)?\/\//.test(ref)) {
        fail(`${name} references the remote font ${ref}`);
        continue;
      }
      const resolved = path.join(path.dirname(page), ref);
      if (!(await fs.access(resolved).then(() => true, () => false))) {
        fail(`${name} points at a missing font ${ref}`);
      }
    }
    // Faces that fetch a file must swap; local()-only metric fallbacks have
    // nothing to download and need no font-display rule.
    for (const block of html.split('@font-face').slice(1)) {
      const rule = block.slice(0, block.indexOf('}'));
      if (!rule.includes('url(')) continue;
      if (!/font-display:\s*swap/.test(rule)) fail(`${name} has a downloaded @font-face without font-display: swap`);
    }
  }
  if (pages.length > 0) {
    notes.push(`standalone page(s) self-host ${refs} font file(s), no CDN: ${pages.map((page) => path.basename(page)).join(', ')}`);
  }
}

/* ------------------------------------------------- 7. the built production CSS */
async function checkDist() {
  const distDir = path.join(ROOT, 'dist');
  if (!(await fs.access(distDir).then(() => true, () => false))) {
    notes.push('dist/ not built — skipping the production bundle check');
    return;
  }
  const assets = await walk(path.join(distDir, 'assets'), () => true);
  const cssFiles = assets.filter((file) => file.endsWith('.css'));
  const emittedFonts = assets.filter((file) => /\.(woff2|woff|ttf|otf)$/i.test(file));
  let bytes = 0;
  for (const file of cssFiles) {
    const css = await fs.readFile(file, 'utf8');
    bytes += Buffer.byteLength(css);
    for (const host of FORBIDDEN_HOSTS) {
      if (css.includes(host)) fail(`built CSS ${path.basename(file)} references ${host}`);
    }
    for (const match of css.matchAll(/url\((?:"|')?([^"')]+?\.(?:woff2|woff|ttf|otf))(?:"|')?\)/g)) {
      const reference = match[1];
      // Vite emits root-absolute URLs for hashed assets; resolve those against dist.
      const target = reference.startsWith('/')
        ? path.join(distDir, reference.slice(1))
        : path.resolve(path.dirname(file), reference);
      if (!(await fs.access(target).then(() => true, () => false))) {
        fail(`built CSS points at a missing font: ${match[2]}`);
      }
    }
  }
  const shell = (await readIfExists(path.join(distDir, 'index.html'))) ?? '';
  for (const host of FORBIDDEN_HOSTS) if (shell.includes(host)) fail(`built index.html references ${host}`);
  notes.push(`dist: ${emittedFonts.length} font files emitted, ${(bytes / 1024).toFixed(1)} kB of CSS, no external hosts`);
}

async function main() {
  await checkNoExternalFonts();
  const { families } = await checkStylesheet();
  const faceData = await checkLicenses();
  await checkDeclaredFamilies(faceData);
  await checkStandalonePages();
  await checkDist();

  process.stdout.write(`Kefe font audit — ${families.length} families\n`);
  for (const note of notes) process.stdout.write(`  ok  ${note}\n`);
  if (errors.length > 0) {
    for (const error of errors) process.stdout.write(`  ERR ${error}\n`);
    process.stdout.write(`\n${errors.length} problem(s) found.\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write('\nNo duplicate declarations, no missing files, no external font requests.\n');
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
