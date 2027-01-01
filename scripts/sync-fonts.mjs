#!/usr/bin/env node
/**
 * Vendor Kefe Studio's webfonts and regenerate the @font-face stylesheet.
 *
 * `scripts/font-sources.json` is the curated, licence-checked source list.
 * This script downloads each family's official build from its `@fontsource`
 * npm package (SIL OFL 1.1 / Apache-2.0 only — never personal-use, demo or
 * trial files), copies the Latin `.woff2` files and their licence text into
 * `src/assets/fonts/<slug>/`, reads real font metrics, and writes:
 *
 *   - `src/design/fonts.css`                     every @font-face rule plus a
 *                                                metric-matched fallback face
 *   - `src/features/typography/fontFaceData.ts`  runtime data (family, weights,
 *                                                licence, source package)
 *
 * Run `npm run fonts:sync` after editing the source list; the generated files
 * are committed so a normal `npm ci && npm run build` needs no font downloads.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSync as openFontSync } from 'fontkit';

const run = promisify(execFile);
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const SPEC_PATH = path.join(ROOT, 'scripts/font-sources.json');

/**
 * Reference metrics for the local fallback faces, per generic family.
 * Values are the conventional Arial / Times New Roman / Courier New metrics
 * (units per em 2048) that every desktop platform can resolve through
 * `local()`, so a fallback never changes the line box.
 */
const REFERENCE = {
  'sans-serif': { upm: 2048, ascent: 1854, descent: 434, avgWidth: 904, xHeight: 1062, locals: ['Arial', 'Helvetica Neue', 'Helvetica', 'Liberation Sans', 'DejaVu Sans'] },
  serif: { upm: 2048, ascent: 1825, descent: 443, avgWidth: 889, xHeight: 916, locals: ['Times New Roman', 'Times', 'Liberation Serif', 'DejaVu Serif', 'Georgia'] },
  monospace: { upm: 2048, ascent: 1705, descent: 615, avgWidth: 1229, xHeight: 863, locals: ['Courier New', 'Courier', 'Liberation Mono', 'DejaVu Sans Mono', 'Menlo'] },
  cursive: { upm: 2048, ascent: 1854, descent: 434, avgWidth: 904, xHeight: 1062, locals: ['Arial', 'Helvetica Neue', 'Helvetica', 'Liberation Sans'] },
  fantasy: { upm: 2048, ascent: 1854, descent: 434, avgWidth: 904, xHeight: 1062, locals: ['Arial', 'Helvetica Neue', 'Helvetica', 'Liberation Sans'] },
};

const pct = (value) => `${(Math.round(value * 10000) / 100).toFixed(2)}%`;

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function readJson(target) {
  return JSON.parse(await fs.readFile(target, 'utf8'));
}

/** Parse the @font-face blocks out of a Fontsource stylesheet. */
function parseFaces(css) {
  const blocks = css.match(/@font-face\s*{[^}]*}/g) ?? [];
  return blocks.map((block) => {
    const get = (property) => block.match(new RegExp(`${property}\\s*:\\s*([^;]+);`))?.[1]?.trim();
    const src = get('src') ?? '';
    return {
      file: src.match(/url\(['"]?\.?\/?files\/([^'")]+)['"]?\)/)?.[1] ?? null,
      weight: get('font-weight') ?? '400',
      style: get('font-style') ?? 'normal',
      unicodeRange: get('unicode-range') ?? null,
      stretch: get('font-stretch') ?? null,
      format: /woff2-variations/.test(src) ? 'woff2-variations' : 'woff2',
    };
  });
}

/** The copyright line from a bundled licence file, for the notices table. */
function licenseHolder(text) {
  const line = text
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => /^copyright/i.test(entry));
  return line ? line.replace(/\s+/g, ' ').slice(0, 160) : null;
}

/** True when a Fontsource file name belongs to the requested subset. */
function inSubset(file, subset) {
  if (subset === 'latin') return file.includes('-latin-') && !file.includes('-latin-ext-');
  return file.includes(`-${subset}-`);
}

/** Pick the requested weight, or the closest available one, for a static family. */
function closest(available, wanted) {
  return available.reduce((best, candidate) =>
    Math.abs(candidate - wanted) < Math.abs(best - wanted) ? candidate : best,
  );
}

async function installPackages(packages, cacheDir) {
  const missing = [];
  for (const name of packages) {
    if (!(await exists(path.join(cacheDir, 'node_modules', name.replace('/', path.sep))))) missing.push(name);
  }
  if (missing.length === 0) return;
  process.stdout.write(`Downloading ${missing.length} font package(s) from npm…\n`);
  await fs.mkdir(cacheDir, { recursive: true });
  // npm reconciles the tree with this manifest, so every family stays in the
  // cache manifest (otherwise each run would prune the ones it does not touch).
  const manifest = { name: 'kefe-font-cache', private: true, dependencies: Object.fromEntries(packages.map((name) => [name, '*'])) };
  await fs.writeFile(path.join(cacheDir, 'package.json'), JSON.stringify(manifest, null, 2));
  await run('npm', ['install', '--no-audit', '--no-fund', '--no-package-lock', '--ignore-scripts'], {
    cwd: cacheDir,
    maxBuffer: 32 * 1024 * 1024,
  });
}

/** Height of the lowercase `x` (or a stand-in) as a fraction of the em. */
function measureXHeight(font, upm) {
  for (const codePoint of [0x78, 0x6f, 0x6e, 0x48]) {
    try {
      const glyph = font.glyphForCodePoint(codePoint);
      const height = glyph?.bbox?.maxY;
      if (height > 0) return height / upm;
    } catch {
      /* Keep looking for a glyph this face actually has. */
    }
  }
  return 0.5;
}

/** Read real metrics so the fallback face can be metric-matched. */
function metricsFor(file) {
  const font = openFontSync(file);
  const upm = font.unitsPerEm || 2048;
  const os2 = font['OS/2'] ?? {};
  const ascent = font.ascent > 0 ? font.ascent : (font.hhea?.ascent ?? upm * 0.9);
  const descent = Math.abs(font.descent ?? font.hhea?.descent ?? upm * 0.2);
  const avgWidth = os2.xAvgCharWidth > 0 ? os2.xAvgCharWidth : upm * 0.5;
  // x-height decides apparent text size, so measure the real `x` glyph: OS/2
  // sxHeight is often absent from web fonts and fontkit does not expose it.
  const xHeight = measureXHeight(font, upm);
  return {
    upm,
    ascent: ascent / upm,
    descent: descent / upm,
    avgWidth: avgWidth / upm,
    xHeight,
  };
}

async function main() {
  const spec = await readJson(SPEC_PATH);
  const fontsDir = path.join(ROOT, spec.generated.fontsDir);
  const cacheDir = path.join(ROOT, 'node_modules', '.cache', 'kefe-fonts');

  const families = spec.families;
  const remote = families.filter((entry) => entry.kind !== 'local');
  const packages = remote.map((entry) => (entry.kind === 'variable' ? `@fontsource-variable/${entry.slug}` : `@fontsource/${entry.slug}`));
  await installPackages([...new Set(packages)], cacheDir);

  await fs.mkdir(fontsDir, { recursive: true });

  /** @type {Map<string, any>} */
  const rendered = new Map();
  const warnings = [];

  for (const entry of families) {
    const dir = path.join(fontsDir, entry.slug);
    const files = [];

    if (entry.kind === 'local') {
      // Locally authored/bundled faces are committed as-is; this script only
      // validates them and writes their @font-face rules.
      for (const file of entry.local.files) {
        const source = path.join(dir, file.path);
        if (!(await exists(source))) {
          throw new Error(`Missing bundled font file ${path.relative(ROOT, source)}. See docs/TYPOGRAPHY.md.`);
        }
        files.push({ file: file.path, weight: file.weight, style: 'normal', subset: 'latin', format: file.format, unicodeRange: null });
      }
      if (!(await exists(path.join(dir, 'LICENSE.txt')))) {
        warnings.push(`${entry.family}: add the upstream licence text at ${path.relative(ROOT, path.join(dir, 'LICENSE.txt'))}`);
      }
      const localRegular = files[0];
      rendered.set(entry.slug, {
        entry,
        files,
        license: entry.local.license,
        source: null,
        metric: metricsFor(path.join(dir, localRegular.file)),
      });
      continue;
    }

    const pkgName = entry.kind === 'variable' ? `@fontsource-variable/${entry.slug}` : `@fontsource/${entry.slug}`;
    const pkgDir = path.join(cacheDir, 'node_modules', ...pkgName.split('/'));
    const meta = await readJson(path.join(pkgDir, 'package.json'));

    await fs.rm(dir, { recursive: true, force: true });
    await fs.mkdir(dir, { recursive: true });

    if (entry.kind === 'variable') {
      // Variable packages ship one stylesheet per axis; prefer the weight axis,
      // otherwise the package's primary variable stylesheet.
      let cssFile = 'index.css';
      for (const candidate of ['wght.css', 'standard.css', 'index.css']) {
        if (await exists(path.join(pkgDir, candidate))) {
          cssFile = candidate;
          break;
        }
      }
      const faces = parseFaces(await fs.readFile(path.join(pkgDir, cssFile), 'utf8'));
      if (faces.length === 0) throw new Error(`No @font-face blocks in ${pkgName}/${cssFile}.`);
      const weightRange = faces[0].weight;
      for (const subset of entry.subsets) {
        const face = faces.find(
          (candidate) => candidate.file && candidate.style === 'normal' && inSubset(candidate.file, subset),
        );
        if (!face) {
          warnings.push(`${entry.family}: no ${subset} file.`);
          continue;
        }
        await fs.copyFile(path.join(pkgDir, 'files', face.file), path.join(dir, face.file));
        files.push({
          file: face.file,
          weight: weightRange,
          style: 'normal',
          subset,
          format: face.format,
          unicodeRange: face.unicodeRange,
          stretch: face.stretch,
        });
      }
    } else {
      // Static packages ship one stylesheet per weight (`400.css`, `700.css`…).
      const weightSheets = (await fs.readdir(pkgDir)).filter((name) => /^\d{3}\.css$/.test(name));
      const available = [...new Set(weightSheets.map((name) => Number(name.slice(0, 3))))].sort((a, b) => a - b);
      if (available.length === 0) throw new Error(`${pkgName} has no static weight stylesheets.`);
      const wanted = [];
      for (const request of entry.weights) {
        const weight = closest(available, request);
        if (weight !== request) warnings.push(`${entry.family}: weight ${request} is not published, using ${weight}.`);
        if (!wanted.includes(weight)) wanted.push(weight);
      }
      for (const weight of wanted) {
        const faces = parseFaces(await fs.readFile(path.join(pkgDir, `${weight}.css`), 'utf8'));
        for (const subset of entry.subsets) {
          const face = faces.find(
            (candidate) =>
              candidate.file?.endsWith('-normal.woff2') &&
              candidate.file.includes(`-${weight}-`) &&
              inSubset(candidate.file, subset),
          );
          if (!face) {
            if (subset === 'latin') warnings.push(`${entry.family}: no latin file for weight ${weight}.`);
            continue;
          }
          await fs.copyFile(path.join(pkgDir, 'files', face.file), path.join(dir, face.file));
          files.push({
            file: face.file,
            weight: String(weight),
            style: 'normal',
            subset,
            format: face.format,
            unicodeRange: face.unicodeRange,
            stretch: face.stretch,
          });
        }
      }
    }

    if (files.length === 0) throw new Error(`${entry.family}: no font files were vendored.`);

    const licenseSource = path.join(pkgDir, 'LICENSE');
    await fs.copyFile(licenseSource, path.join(dir, 'LICENSE.txt'));
    const licenseText = await fs.readFile(licenseSource, 'utf8');

    const regularFile = files.find((file) => file.subset === 'latin' && file.weight.startsWith('400')) ?? files[0];
    rendered.set(entry.slug, {
      entry,
      files,
      license: {
        spdx: meta.license,
        holder: licenseHolder(licenseText) ?? meta.homepage ?? 'See the bundled licence text',
        url: meta.homepage ?? 'https://fontsource.org/',
      },
      source: { package: pkgName, version: meta.version },
      metric: metricsFor(path.join(dir, regularFile.file)),
    });
  }

  // Drop directories whose family no longer exists in the source list.
  const keep = new Set(families.map((entry) => entry.slug));
  for (const existing of await fs.readdir(fontsDir, { withFileTypes: true })) {
    if (existing.isDirectory() && !keep.has(existing.name)) {
      await fs.rm(path.join(fontsDir, existing.name), { recursive: true, force: true });
      warnings.push(`removed stale font directory ${existing.name}`);
    }
  }

  await writeCss(rendered, path.join(ROOT, spec.generated.css));
  await writeData(rendered, path.join(ROOT, spec.generated.data));
  await writeDocs(rendered, path.join(ROOT, 'docs/FONTS.md'));

  const fileCount = [...rendered.values()].reduce((total, item) => total + item.files.length, 0);
  process.stdout.write(`Vendored ${rendered.size} families / ${fileCount} files into ${spec.generated.fontsDir}\n`);
  for (const warning of warnings) process.stdout.write(`  note: ${warning}\n`);
}

function metricOverrides(metric, generic) {
  const reference = REFERENCE[generic] ?? REFERENCE['sans-serif'];
  // x-height is what makes a swap look like a size jump, so the fallback is
  // scaled to match it. The ascent/descent overrides below then restore the
  // exact line box of the real face (each override is divided by size-adjust,
  // which is how the browser multiplies them back), so text never reflows or
  // nudges the layout while the webfont is still arriving.
  const xHeightRatio = reference.xHeight / reference.upm / metric.xHeight;
  const sizeAdjust = Math.min(1.6, Math.max(0.55, Math.round(xHeightRatio * 1000) / 1000));
  return {
    sizeAdjust,
    ascent: metric.ascent / sizeAdjust,
    descent: metric.descent / sizeAdjust,
  };
}

async function writeCss(rendered, target) {
  const lines = [
    '/*',
    ' * Self-hosted webfonts. GENERATED by `npm run fonts:sync` — do not edit.',
    ' * Source list: scripts/font-sources.json. Files: src/assets/fonts/<slug>/.',
    ' *',
    ' * Every family ships under the SIL Open Font License 1.1 or Apache-2.0.',
    ' * Each face is declared here but downloaded only when text actually uses it,',
    ' * so declaring all of them costs a few kilobytes of CSS and zero font bytes',
    ' * at first paint. `document.fonts.load()` (see fontLoading.ts) triggers the',
    ' * fetch; `font-display: swap` keeps text visible while it arrives.',
    ' *',
    ' * Every family also gets a metric-matched fallback face built from a local',
    ' * system font with size-adjust / ascent / descent overrides taken from the',
    ' * real font metrics, so swapping in the webfont does not move a single line.',
    ' */',
    '',
  ];

  for (const { entry, files, metric } of rendered.values()) {
    lines.push(`/* ${entry.family} — ${entry.foundry ?? 'google'}${entry.kind === 'variable' ? ', variable' : ''} */`);
    for (const file of files) {
      const url = `../assets/fonts/${entry.slug}/${file.file}`;
      lines.push('@font-face {');
      lines.push(`  font-family: '${entry.family}';`);
      lines.push('  font-style: normal;');
      lines.push(`  font-weight: ${file.weight};`);
      if (file.stretch) lines.push(`  font-stretch: ${file.stretch};`);
      lines.push('  font-display: swap;');
      lines.push(`  src: url('${url}') format('${file.format}');`);
      if (file.unicodeRange) lines.push(`  unicode-range: ${file.unicodeRange};`);
      lines.push('}');
    }

    if (metric) {
      const overrides = metricOverrides(metric, entry.generic);
      const reference = REFERENCE[entry.generic] ?? REFERENCE['sans-serif'];
      const weights = [...new Set(files.map((file) => file.weight))];
      lines.push('@font-face {');
      lines.push(`  font-family: '${entry.family} Fallback';`);
      lines.push(`  src: ${reference.locals.map((name) => `local('${name}')`).join(', ')};`);
      lines.push(`  size-adjust: ${pct(overrides.sizeAdjust)};`);
      lines.push(`  ascent-override: ${pct(overrides.ascent)};`);
      lines.push(`  descent-override: ${pct(overrides.descent)};`);
      lines.push('  line-gap-override: 0.00%;');
      lines.push(`  font-weight: ${weights.length === 1 ? weights[0] : `${weights[0]} ${weights[weights.length - 1]}`};`);
      lines.push('}');
    }
    lines.push('');
  }

  await fs.writeFile(target, `${lines.join('\n')}\n`);
}

function weightList(files) {
  const weights = new Set();
  for (const file of files) {
    const range = file.weight.split(/\s+/).map(Number).filter(Number.isFinite);
    if (range.length < 2) {
      if (range.length === 1) weights.add(range[0]);
      continue;
    }
    const [min, max] = range;
    // A variable axis is continuous; expose even 100-unit steps so the weight
    // picker offers real instances rather than just the endpoints.
    weights.add(min);
    weights.add(max);
    for (let step = Math.ceil(min / 100) * 100; step < max; step += 100) weights.add(step);
  }
  return [...weights].sort((a, b) => a - b);
}

async function writeData(rendered, target) {
  const rows = [];
  for (const { entry, files, license, source, metric } of rendered.values()) {
    const overrides = metric ? metricOverrides(metric, entry.generic) : null;
    rows.push({
      slug: entry.slug,
      family: entry.family,
      generic: entry.generic,
      foundry: entry.foundry ?? 'google',
      subsets: [...new Set(files.map((file) => file.subset))],
      weights: weightList(files),
      variable: entry.kind === 'variable',
      picker: Boolean(entry.picker),
      license: { spdx: license.spdx, holder: license.holder, url: license.url, file: `src/assets/fonts/${entry.slug}/LICENSE.txt` },
      source,
      metric: overrides ? { sizeAdjust: overrides.sizeAdjust, ascent: overrides.ascent, descent: overrides.descent } : null,
    });
  }

  const body = `/* GENERATED by \`npm run fonts:sync\` — do not edit.
 * Source list: scripts/font-sources.json. See docs/TYPOGRAPHY.md.
 */
import type { VendoredFontFace } from './fontFaceTypes';

export const FONT_FACE_DATA: Record<string, VendoredFontFace> = ${JSON.stringify(
    Object.fromEntries(rows.map((row) => [row.slug, row])),
    null,
    2,
  )};
`;
  await fs.writeFile(target, body);
}

/**
 * The families the first paint needs: the three faces bound to the design
 * tokens in `src/design/tokens.css`. Everything else waits for a card to scroll
 * into view or for the visitor to pick it.
 */
const CORE_SLUGS = new Set(['inter', 'jetbrains-mono', 'instrument-serif']);

const FOUNDRY_DOCS = {
  google: { label: 'Google Fonts', url: 'https://fonts.google.com/' },
  velvetyne: { label: 'Velvetyne Type Foundry', url: 'https://velvetyne.fr/' },
  'league-of-movable-type': { label: 'The League of Moveable Type', url: 'https://www.theleagueofmoveabletype.com/' },
  typodermic: { label: 'Typodermic Fonts (CC0)', url: 'https://typodermicfonts.com/public-domain/' },
  bundled: { label: 'Bundled with Kefe', url: 'https://github.com/Tezzaaaaaa/Kefe' },
};

async function writeDocs(rendered, target) {
  const rows = [...rendered.values()].sort((a, b) => a.entry.family.localeCompare(b.entry.family));
  const core = rows.filter(({ entry }) => CORE_SLUGS.has(entry.slug));
  const weightLabel = (files) => {
    const weights = new Set(files.map((file) => file.weight));
    return [...weights].sort().join(', ');
  };
  const fileCount = rows.reduce((total, { files }) => total + files.length, 0);

  const lines = [
    '# Fonts',
    '',
    '*Generated by `npm run fonts:sync` — edit `scripts/font-sources.json` instead.*',
    '',
    'Every typeface in Kefe Studio is self-hosted. There is no font CDN in the document shell:',
    'no Google Fonts `<link>`, no Fontshare stylesheet, no third-party request, no CORS surface',
    'and nothing to 404 when the network is slow or offline.',
    '',
    '## How loading works',
    '',
    `- **${core.length} core families** (${core.map(({ entry }) => entry.family).join(', ')}) back the UI tokens`,
    '  (`--font-ui`, `--font-display`, `--font-mono`) and are fetched with the first screen.',
    '- **Every other family is declared but not downloaded.** A browser fetches a `@font-face`',
    '  file only when text or a canvas draw actually uses that family, so declaring the whole',
    '  catalogue costs a few kilobytes of CSS and zero font bytes at first paint.',
    '- **Lyric treatment previews await their face.** The manifest in',
    '  `src/features/typography/treatmentFonts.ts` maps each treatment id to its bundled face;',
    '  `RendererThumb` loads it when the card scrolls into view (IntersectionObserver) and waits',
    '  for `document.fonts.load()` before the first frame, so previews never flash a fallback.',
    '  Selecting a treatment or a typeface warms the same face through `fontLoading.ts`.',
    '- **`font-display: swap` on every face**, plus a metric-matched fallback family',
    '  (`<Family> Fallback`) built from the real font metrics with `size-adjust`,',
    '  `ascent-override`, `descent-override` and `line-gap-override`. Text stays visible while',
    '  the file arrives and no line box moves when it does.',
    '',
    '## Sources',
    '',
    '- **Google Fonts** — the default source for every family below unless stated otherwise.',
    '- **Velvetyne Type Foundry** — <https://velvetyne.fr/>.',
    '- **The League of Moveable Type** — <https://www.theleagueofmoveabletype.com/>.',
    '- **Typodermic Fonts** — <https://typodermicfonts.com/public-domain/>, Raymond Larabie\'s',
    '  CC0 1.0 public-domain releases, vendored with `npm run fonts:vendor:typodermic`.',
    '',
    'Files are vendored from the official Fontsource builds of those catalogues (and from the',
    'official Typodermic public-domain package), so each family keeps its upstream licence',
    'text next to its `.woff2` files in `src/assets/fonts/<slug>/LICENSE.txt`.',
    '',
    'Only SIL Open Font License 1.1, Apache-2.0 and CC0 1.0 families ship. Nothing here is a',
    'personal-use, demo or trial cut, and the retired Fontshare families (closed-source ITF',
    'Free Font License) were replaced by the licence-clean faces listed in the table below.',
    '',
    `## Bundled families (${rows.length} families, ${fileCount} files)`,
    '',
    '| Family | Foundry | Licence | Weights | Subsets | Loading | Source package |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const { entry, files, license, source } of rows) {
    const foundry = FOUNDRY_DOCS[entry.foundry] ?? FOUNDRY_DOCS.google;
    const origin = source
      ? `\`${source.package}@${source.version}\``
      : entry.foundry === 'typodermic'
        ? 'official CC0 package'
        : 'committed file';
    const subsets = [...new Set(files.map((file) => file.subset))].join(', ');
    const load = CORE_SLUGS.has(entry.slug) ? 'core (immediate)' : 'lazy (on view/select)';
    lines.push(`| ${entry.family} | ${foundry.label} | ${license.spdx} | ${weightLabel(files)} | ${subsets} | ${load} | ${origin} |`);
  }

  lines.push(
    '',
    '## Replaced families',
    '',
    'The closed-source Fontshare families (ITF Free Font License: free to use, but the licence',
    'forbids redistributing the files and forbids offering them as selectable fonts in a design',
    'tool) were retired. Each picker id still resolves, so saved projects keep working:',
    '',
    '| Retired id | Now resolves to | Licence |',
    '| --- | --- | --- |',
    '| `satoshi` | Instrument Sans | OFL-1.1 |',
    '| `clash-display` | Bricolage Grotesque | OFL-1.1 |',
    '| `cabinet-grotesk` | Familjen Grotesk | OFL-1.1 |',
    '| `chillax` | Fredoka | OFL-1.1 |',
    '| `ranade` | Manrope | OFL-1.1 |',
    '',
    '## Licence notes',
    '',
    '- SIL OFL 1.1 families may be embedded, modified and redistributed with the licence text;',
    '  the bundled `.woff2` files are unmodified upstream builds and keep their copyright lines.',
    '- Apache-2.0 families (for example Redressed) ship under the Apache License, Version 2.0.',
    '- CC0-1.0 families are Raymond Larabie\'s Typodermic public-domain releases: no rights',
    '  reserved, no attribution required, commercial use and redistribution unrestricted.',
    '- Kefe\'s MIT licence covers the app code, not the fonts. Each family keeps its own terms.',
    '',
  );

  await fs.writeFile(target, `${lines.join('\n')}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
