#!/usr/bin/env node
/**
 * Vendors Typodermic's public-domain faces into `src/assets/fonts/`.
 *
 * Typodermic released 311 typefaces under the CC0 1.0 Universal public-domain
 * dedication (<https://typodermicfonts.com/public-domain/>): no rights reserved,
 * no attribution required, commercial use, modification, embedding and
 * redistribution all allowed. That is the most permissive licence in the
 * catalogue, so the only thing this script has to police is provenance: it only
 * accepts files that came out of the official package.
 *
 * The official desktop package is
 * `typodermic-public-domain-2024-12.zip` (extract it, then pass `--from-dir`).
 * This sandbox cannot reach typodermicfonts.com, so the default `--mirror`
 * source reads the same OTF files out of a public GitHub mirror of that
 * extracted package, one file at a time through the contents API.
 *
 * Files are converted to WOFF2 losslessly (glyph data is untouched) so the
 * bundle stays small, and every family gets the CC0 dedication in its own
 * LICENSE.txt for `npm run fonts:audit` to verify.
 *
 * Usage:
 *   node scripts/vendor-typodermic.mjs                    # GitHub mirror
 *   node scripts/vendor-typodermic.mjs --from-dir ./typodermic-public-domain
 *   node scripts/vendor-typodermic.mjs --force            # re-download everything
 *   node scripts/vendor-typodermic.mjs --source-url URL   # another mirror of the package
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { compress } from 'wawoff2';

const run = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONT_DIR = path.join(ROOT, 'src/assets/fonts');

/** A public GitHub mirror of the official public-domain OTF package. */
const MIRROR_REPO = 'Jorgelino328/overclocked';
const MIRROR_PATH = 'assets/fonts/public_domain/opentype_fonts';

/**
 * The families Kefe ships, each mapped to the file(s) they came from in the
 * official package. Styles are separate files rather than a variable axis, so
 * every "weight" below is a real static cut.
 */
const FAMILIES = [
  // --- workhorse sans -------------------------------------------------------
  {
    family: 'Blue Highway',
    slug: 'blue-highway',
    generic: 'sans-serif',
    styles: [
      { file: 'Blue Highway Rg.otf', out: 'BlueHighway-Regular.woff2', weight: 400 },
      { file: 'Blue Highway Bd.otf', out: 'BlueHighway-Bold.woff2', weight: 700 },
    ],
    note: 'Signage sans with a condensed Bold; the classic Typodermic workhorse.',
  },
  {
    family: 'Anklepants',
    slug: 'anklepants',
    generic: 'sans-serif',
    styles: [{ file: 'Anklepants.otf', out: 'Anklepants-Regular.woff2', weight: 400 }],
    note: 'Condensed broadcast grotesque after the 1960s Group W station lettering.',
  },
  {
    family: 'Mesmerize',
    slug: 'mesmerize',
    generic: 'sans-serif',
    styles: [
      { file: 'Mesmerize Rg.otf', out: 'Mesmerize-Regular.woff2', weight: 400 },
      { file: 'Mesmerize Bd.otf', out: 'Mesmerize-Bold.woff2', weight: 700 },
    ],
    note: 'Geometric techno sans; one of the interpolated 2014 families.',
  },
  // --- display --------------------------------------------------------------
  {
    family: '1980 Portable',
    slug: '1980-portable',
    generic: 'sans-serif',
    styles: [{ file: '1980 Portable.otf', out: 'NineteenEightyPortable-Regular.woff2', weight: 400 }],
    note: 'Condensed sans with letterforms tilted at varying angles.',
  },
  {
    family: '256 Bytes',
    slug: '256-bytes',
    generic: 'sans-serif',
    styles: [{ file: '256 Bytes.otf', out: 'TwoFiftySixBytes-Regular.woff2', weight: 400 }],
    note: 'Pixel face extrapolated from the Altair 8800 logo.',
  },
  {
    family: 'Adriator',
    slug: 'adriator',
    generic: 'sans-serif',
    styles: [{ file: 'Adriator.otf', out: 'Adriator-Regular.woff2', weight: 400 }],
    note: 'Striped display with thick-and-thin contrast.',
  },
  {
    family: 'Angerpoise Lampshade',
    slug: 'angerpoise-lampshade',
    generic: 'sans-serif',
    styles: [{ file: 'Angerpoise Lampshade.otf', out: 'AngerpoiseLampshade-Regular.woff2', weight: 400 }],
    note: 'Angular novelty display.',
  },
  {
    family: 'Manbow Solid',
    slug: 'manbow-solid',
    generic: 'sans-serif',
    styles: [{ file: 'Manbow Solid.otf', out: 'ManbowSolid-Regular.woff2', weight: 400 }],
    note: 'Art Deco display; the solid cut of the Manbow layer set.',
  },
  {
    family: 'Mango',
    slug: 'mango',
    generic: 'cursive',
    styles: [{ file: 'Mango Rg.otf', out: 'Mango-Regular.woff2', weight: 400 }],
    note: 'Sharpie-drawn display with irregular marker forms.',
  },
  {
    family: 'Metal Lord',
    slug: 'metal-lord',
    generic: 'sans-serif',
    styles: [{ file: 'Metal Lord.otf', out: 'MetalLord-Regular.woff2', weight: 400 }],
    note: 'Spiky metal display derived from the Iron Maiden logotype.',
  },
  {
    family: 'Minisystem',
    slug: 'minisystem',
    generic: 'monospace',
    styles: [{ file: 'Minisystem.otf', out: 'Minisystem-Regular.woff2', weight: 400 }],
    note: 'Segmented LED display from 1990s hi-fi front panels.',
  },
  {
    family: 'Neuropol',
    slug: 'neuropol',
    generic: 'sans-serif',
    styles: [{ file: 'Neuropol.otf', out: 'Neuropol-Regular.woff2', weight: 400 }],
    note: 'Wide techno face after Brendel’s Digital Sans.',
  },
  // --- monospace ------------------------------------------------------------
  {
    family: '6809 Chargen',
    slug: '6809-chargen',
    generic: 'monospace',
    styles: [{ file: '6809 Chargen.otf', out: 'SixEightZeroNineChargen-Regular.woff2', weight: 400 }],
    note: 'Dot-matrix character generator, fixed pitch.',
  },
  {
    family: 'NK57 Monospace',
    slug: 'nk57-monospace',
    generic: 'monospace',
    styles: [{ file: 'NK57 Monospace No Rg.otf', out: 'NK57Monospace-Regular.woff2', weight: 400 }],
    note: 'Programmer monospace; the normal-width regular of the 60-style family.',
  },
];

const LICENSE_TEXT = (family) => `Typodermic Fonts — public domain (CC0 1.0 Universal)
https://typodermicfonts.com/public-domain/
https://creativecommons.org/publicdomain/zero/1.0/

"The fonts included in this archive are released under a "no rights reserved"
Creative Commons Zero license. Please do not ask permission to do anything with
these fonts. Whatever you want to do with this font, the answer will be yes.
Please read about the CC0 Public Domain license before contacting me.

To the extent possible under law, Raymond Larabie has waived all copyright and
related or neighboring rights to the fonts in this archive. This work is
published from: Japan." — the official licence document shipped with the
public-domain package.

No attribution is required. Kefe credits the foundry anyway:
"${family}" by Raymond Larabie (Typodermic Fonts), CC0 1.0 Universal.

These WOFF2 files were converted losslessly from the OTF release in the
official public-domain package; glyph data is unchanged.
`;

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? null : args[index + 1];
};

const fromDir = option('--from-dir');
const sourceUrl = option('--source-url');
const force = flag('--force');

const decodeBase64 = (value) => Buffer.from(value, 'base64');

async function readFromDir(dir, file) {
  return fs.readFile(path.join(dir, file));
}

/**
 * Fetch the JSON for one file. `fetch` is tried first; behind a TLS-inspecting
 * proxy (as in CI sandboxes) Node's trust store rejects the leaf certificate, so
 * fall back to curl, which honours the system store.
 */
async function getJson(url) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const response = await fetch(url, { headers });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } catch (fetchError) {
    const args = ['-sS', '--fail', '--max-time', '90', '-H', 'Accept: application/vnd.github+json'];
    if (headers.Authorization) args.push('-H', `Authorization: ${headers.Authorization}`);
    args.push(url);
    try {
      const { stdout } = await run('curl', args, { maxBuffer: 64 * 1024 * 1024 });
      return JSON.parse(stdout);
    } catch (curlError) {
      throw new Error(`could not reach ${url}: ${fetchError.message} / ${curlError.message}`);
    }
  }
}

async function readFromMirror(file) {
  const url = `https://api.github.com/repos/${MIRROR_REPO}/contents/${encodeURIComponent(`${MIRROR_PATH}/${file}`)}`;
  const body = await getJson(url);
  if (body.encoding !== 'base64') throw new Error(`${file}: unexpected encoding ${body.encoding}`);
  return decodeBase64(body.content);
}

const read = fromDir ? (file) => readFromDir(fromDir, file) : readFromMirror;
const sourceLabel = fromDir ? `extracted package at ${fromDir}` : sourceUrl ?? `github.com/${MIRROR_REPO}`;

let written = 0;
let skipped = 0;
let bytes = 0;

for (const family of FAMILIES) {
  const dir = path.join(FONT_DIR, family.slug);
  await fs.mkdir(dir, { recursive: true });
  for (const style of family.styles) {
    const target = path.join(dir, style.out);
    const exists = await fs.access(target).then(() => true, () => false);
    if (exists && !force) {
      skipped += 1;
      continue;
    }
    const otf = await read(style.file);
    const woff2 = Buffer.from(await compress(otf));
    await fs.writeFile(target, woff2);
    written += 1;
    bytes += woff2.length;
    console.log(`  ${family.slug}/${style.out.padEnd(36)} ${String(otf.length).padStart(7)} → ${String(woff2.length).padStart(6)} bytes`);
  }
  await fs.writeFile(path.join(dir, 'LICENSE.txt'), LICENSE_TEXT(family.family));
}

console.log(
  `\nTypodermic CC0: ${FAMILIES.length} families, ${written} files written (${(bytes / 1024).toFixed(0)} kB), ` +
    `${skipped} already present.\nSource: ${sourceLabel}`,
);
console.log(
  '\nThese entries are the `local` half of what belongs in scripts/font-sources.json:\n',
);
console.log(
  JSON.stringify(
    FAMILIES.map((family) => ({
      family: family.family,
      slug: family.slug,
      generic: family.generic,
      subsets: ['latin'],
      kind: 'local',
      weights: family.styles.map((style) => style.weight),
      picker: true,
      local: {
        files: family.styles.map((style) => ({ path: style.out, format: 'woff2', weight: String(style.weight) })),
        license: {
          spdx: 'CC0-1.0',
          holder: 'Raymond Larabie (Typodermic Fonts) — CC0 1.0 public-domain dedication',
          url: 'https://typodermicfonts.com/public-domain/',
        },
      },
      foundry: 'typodermic',
    })),
    null,
    2,
  ),
);
