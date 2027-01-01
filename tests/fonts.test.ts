/**
 * Font pipeline contract.
 *
 * The studio ships every typeface itself: no font CDN in the document shell,
 * one generated stylesheet of `@font-face` rules with `font-display: swap` and
 * metric-matched fallbacks, a licence-cleared family list, and a per-treatment
 * manifest so preview cards can await the exact face they draw with.
 *
 * These assertions are the ones a Network tab would otherwise have to prove:
 * no duplicate declarations (which would mean duplicate requests), no URL that
 * points at a missing file (a 404), and no cross-origin font (a CORS surface).
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { listLyricEffects } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { FONTS, LEGACY_FONT_ALIASES, fontFaceFor, getFont } from '@/features/typography/fonts';
import { FONT_FACE_DATA } from '@/features/typography/fontFaceData';
import { allFaces, faceForFamily, fallbackFamilyFor, isCommerciallyLicensed } from '@/features/typography/fontLoading';
import { TREATMENT_FONTS, primaryTreatmentFaceId } from '@/features/typography/treatmentFonts';

ensureRenderersRegistered();

/** Typefaces a browser resolves locally; a stack may legitimately end on these. */
const SYSTEM_FAMILIES = new Set(
  [
    'arial', 'arial black', 'arial narrow', 'arial rounded mt bold', 'helvetica', 'helvetica neue',
    'impact', 'georgia', 'times new roman', 'courier new', 'menlo', 'sf mono', 'sfmono-regular',
    'sf pro display', 'blinkmacsystemfont', 'segoe ui', 'segoe script', 'trebuchet ms', 'futura',
    'century gothic', 'didot', 'bradley hand', 'brush script mt', 'apple chancery', 'snell roundhand',
    'comic sans ms', 'rockwell', 'cooper black', 'urw chancery l', 'zapfino', 'bodoni mt',
    'haettenschweiler', 'liberation sans', 'dejavu sans', 'system-ui', 'ui-sans-serif', 'ui-serif',
    'ui-monospace', 'sans-serif', 'serif', 'monospace', 'cursive', 'fantasy',
  ].map((entry) => entry.toLowerCase()),
);

const familiesOf = (stack: string | undefined) =>
  [...(stack ?? '').matchAll(/"([^"]+)"/g)].map((match) => match[1]!);

/** The families bound to the UI tokens in `src/design/tokens.css`. */
const CORE_SLUGS = new Set(['inter', 'jetbrains-mono', 'instrument-serif']);

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const css = read('src/design/fonts.css');
const faceBlocks = css.match(/@font-face\s*{[^}]*}/g) ?? [];

interface Block {
  family: string;
  weight: string | undefined;
  display: string | undefined;
  src: string | undefined;
}

const blocks: Block[] = faceBlocks.map((block) => ({
  family: block.match(/font-family:\s*'([^']+)'/)?.[1] ?? '',
  weight: block.match(/font-weight:\s*([^;]+);/)?.[1]?.trim(),
  display: block.match(/font-display:\s*([^;]+);/)?.[1]?.trim(),
  src: block.match(/src:\s*([^;]+);/)?.[1]?.trim(),
}));

const webFaces = blocks.filter((block) => !block.family.endsWith(' Fallback'));
const fallbackFaces = blocks.filter((block) => block.family.endsWith(' Fallback'));

describe('font sources', () => {
  it('never links a third-party font host anywhere in src/ or public/', () => {
    const hosts = ['fonts.googleapis.com', 'fonts.gstatic.com', 'api.fontshare.com', 'cdn.fontshare.com', 'use.typekit.net'];
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(html|css|ts|tsx|js|mjs)$/.test(entry.name)) continue;
        const body = readFileSync(full, 'utf8');
        for (const host of hosts) if (body.includes(host)) offenders.push(`${full}: ${host}`);
      }
    };
    walk(join(root, 'src'));
    walk(join(root, 'public'));
    expect(offenders).toEqual([]);
  });

  it('never links a third-party font host in the document shell', () => {
    const html = read('index.html');
    for (const host of ['fonts.googleapis.com', 'fonts.gstatic.com', 'api.fontshare.com', 'use.typekit.net']) {
      expect(html).not.toContain(host);
    }
    expect(html).not.toContain('<link rel="preconnect"');
  });

  it('keeps the stylesheet free of remote and data URLs', () => {
    expect(css).not.toMatch(/url\(['"]?https?:/);
    expect(css).not.toMatch(/url\(['"]?\/\//);
    expect(css).not.toMatch(/url\(['"]?data:/);
  });

  it('takes Google Fonts as the default source, with Velvetyne and the League on top', () => {
    const foundries = allFaces().map((face) => face.foundry);
    const google = foundries.filter((foundry) => foundry === 'google').length;
    expect(google).toBeGreaterThan(foundries.length / 2);
    expect(foundries).toContain('velvetyne');
    expect(foundries).toContain('league-of-movable-type');
    expect(foundries).toContain('typodermic');
  });

  it('takes Typodermic\'s CC0 public-domain faces from the official package', () => {
    const typodermic = allFaces().filter((face) => face.foundry === 'typodermic');
    expect(typodermic.map((face) => face.family)).toEqual(
      expect.arrayContaining([
        'Blue Highway',
        'Anklepants',
        'Mesmerize',
        '1980 Portable',
        '256 Bytes',
        'Adriator',
        'Angerpoise Lampshade',
        'Manbow Solid',
        'Mango',
        'Metal Lord',
        'Minisystem',
        'Neuropol',
        '6809 Chargen',
        'NK57 Monospace',
      ]),
    );
    for (const face of typodermic) {
      // CC0 1.0: no rights reserved, so nothing is owed for commercial use.
      expect(face.license.spdx, face.family).toBe('CC0-1.0');
      expect(face.license.url).toBe('https://typodermicfonts.com/public-domain/');
      const text = readFileSync(resolve(root, face.license.file), 'utf8');
      expect(text, `${face.family} dedication`).toMatch(/CC0 1\.0 Universal/);
      expect(text, `${face.family} waiver`).toMatch(/waived all copyright/);
      expect(text, `${face.family} attribution`).toMatch(/No attribution is required/);
    }
    // All fourteen are selectable, all are static single-subset cuts, all have
    // real metrics for the fallback face, and none is a first-paint core family.
    for (const face of typodermic) {
      expect(face.picker, face.family).toBe(true);
      expect(face.subsets, face.family).toEqual(['latin']);
      expect(face.variable, face.family).toBe(false);
      expect(face.metric, `${face.family} metrics`).not.toBeNull();
      expect(CORE_SLUGS.has(face.slug), `${face.family} is not core`).toBe(false);
    }
  });
});

describe('bundled faces', () => {
  it('ships every family under a licence cleared for commercial web use', () => {
    for (const face of allFaces()) {
      expect(isCommerciallyLicensed(face), `${face.family} (${face.license.spdx})`).toBe(true);
      expect(existsSync(resolve(root, face.license.file)), `${face.family} licence file`).toBe(true);
    }
  });

  it('declares every family with font-display: swap', () => {
    expect(webFaces.length).toBeGreaterThan(80);
    for (const block of webFaces) expect(block.display, block.family).toBe('swap');
  });

  it('gives every family a metric-matched fallback face', () => {
    const families = new Set(webFaces.map((block) => block.family));
    for (const family of families) {
      const fallback = fallbackFaces.find((block) => block.family === fallbackFamilyFor(family));
      expect(fallback, `${family} fallback`).toBeTruthy();
      const block = faceBlocks.find((entry) => entry.includes(`font-family: '${fallbackFamilyFor(family)}'`))!;
      expect(block).toContain('size-adjust:');
      expect(block).toContain('ascent-override:');
      expect(block).toContain('descent-override:');
      expect(block).toContain('line-gap-override:');
    }
  });

  it('declares no duplicate family + weight + file combination', () => {
    const seen = new Set<string>();
    for (const block of webFaces) {
      const key = `${block.family}|${block.weight}|${block.src}`;
      expect(seen.has(key), `duplicate @font-face: ${key}`).toBe(false);
      seen.add(key);
    }
  });

  it('points every url() at a file that exists (no 404s)', () => {
    for (const block of webFaces) {
      const url = block.src?.match(/url\(['"]?([^'")]+)/)?.[1];
      expect(url, `${block.family} src`).toBeTruthy();
      expect(existsSync(resolve(root, 'src/design', url!)), `${block.family} → ${url}`).toBe(true);
    }
  });

  it('keeps variable families to a single file per subset', () => {
    for (const face of allFaces().filter((entry) => entry.variable)) {
      const files = new Set(
        webFaces.filter((block) => block.family === face.family).map((block) => block.src),
      );
      expect(files.size, `${face.family} should ship one file per subset`).toBe(face.subsets.length);
    }
  });
});

describe('treatment manifest', () => {
  it('covers every registered lyric treatment', () => {
    const effects = listLyricEffects();
    expect(effects.length).toBeGreaterThan(80);
    for (const effect of effects) {
      // Either the treatment forces a bundled face, or it paints with the
      // project typeface and needs none.
      const face = primaryTreatmentFaceId(effect.id);
      if (face) {
        expect(FONT_FACE_DATA[face], `${effect.id} → ${face}`).toBeTruthy();
        expect(TREATMENT_FONTS[effect.id]).toContain(face);
      } else {
        // No bundled face: the treatment paints with the project typeface, and
        // any stack it declares must bottom out in local system families.
        for (const family of familiesOf(effect.fontStack)) {
          expect(SYSTEM_FAMILIES.has(family.toLowerCase()), `${effect.id} → ${family}`).toBe(true);
        }
      }
    }
  });

  it('resolves families inside renderer stacks to bundled faces', () => {
    // Every web family a renderer forces must be a face we ship, otherwise the
    // preview would silently fall back to a system font.
    for (const effect of listLyricEffects()) {
      for (const family of familiesOf(effect.fontStack)) {
        if (SYSTEM_FAMILIES.has(family.toLowerCase())) continue;
        expect(faceForFamily(family), `${effect.id} forces unhandled family "${family}"`).toBeTruthy();
      }
    }
  });
});

describe('typeface picker', () => {
  it('offers only bundled, licence-cleared families', () => {
    expect(FONTS.length).toBeGreaterThan(35);
    for (const font of FONTS) {
      const face = fontFaceFor(font.id);
      expect(face, `${font.id} has no bundled face`).toBeTruthy();
      expect(isCommerciallyLicensed(face!)).toBe(true);
      expect(font.weights.length).toBeGreaterThan(0);
      expect(font.weights.every((weight) => face!.weights.includes(weight))).toBe(true);
    }
  });

  it('builds stacks from the family, its metric-matched fallback and the generic', () => {
    for (const font of FONTS) {
      expect(font.stack.startsWith(`"${font.family}", "${fallbackFamilyFor(font.family)}",`)).toBe(true);
    }
  });

  it('maps retired Fontshare ids onto their licence-clean replacements', () => {
    for (const [legacy, replacement] of Object.entries(LEGACY_FONT_ALIASES)) {
      expect(getFont(legacy).id, legacy).toBe(replacement);
      expect(replacement).not.toBe('inter');
    }
    expect(Object.keys(LEGACY_FONT_ALIASES).sort()).toEqual(
      ['cabinet-grotesk', 'chillax', 'clash-display', 'ranade', 'satoshi'],
    );
  });

  it('keeps retired Fontshare ids out of the source, alias table aside', () => {
    const retired = Object.keys(LEGACY_FONT_ALIASES);
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx|css)$/.test(entry.name) || full.endsWith('typography/fonts.ts')) continue;
        const body = readFileSync(full, 'utf8');
        for (const id of retired) {
          if (body.includes(`'${id}'`) || body.includes(`"${id}"`)) offenders.push(`${full}: ${id}`);
        }
      }
    };
    walk(join(root, 'src'));
    expect(offenders).toEqual([]);
  });
});
