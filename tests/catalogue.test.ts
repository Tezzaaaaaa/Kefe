import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  FOOTAGE_CATEGORIES,
  FOOTAGE_ENTRIES,
  FOOTAGE_LOOPS,
  FOOTAGE_SECTIONS,
  filterFootage,
  loopMediaUrl,
  pageMediaUrl,
  sortFootage,
} from '@/features/backgrounds/footageCatalog';
import { createSilentBands } from '@/engine/contracts';
import { getBackground, listBackgrounds } from '@/engine/registries';
import { defaultTypography } from '@/domain/project';
import { ensureRenderersRegistered } from '@/features/registry';
import { createMockContext } from './helpers/canvas';

ensureRenderersRegistered();

describe('footage catalogue', () => {
  it('has unique ids and every section represented', () => {
    expect(new Set(FOOTAGE_ENTRIES.map((entry) => entry.id)).size).toBe(FOOTAGE_ENTRIES.length);
    for (const section of FOOTAGE_SECTIONS) {
      expect(FOOTAGE_ENTRIES.some((entry) => entry.section === section.id)).toBe(true);
    }
  });

  it('keeps external links honest and safe', () => {
    for (const entry of FOOTAGE_ENTRIES.filter((item) => item.kind === 'external')) {
      const url = entry.url;
      expect(url, `${entry.id} needs a search URL`).not.toBeNull();
      expect(url).toMatch(/^https:\/\/www\.pexels\.com\/search\/videos\/[a-z0-9%-]+\/$/);
      expect(entry.licence.length).toBeGreaterThan(10);
      expect(entry.source).toMatch(/Pexels/);
      expect(url!.endsWith('/')).toBe(true);
      // The catalogue offers no direct file download link and no invented asset id.
      expect(url).not.toMatch(/\.(mp4|mov|webm)(\?|$)/i);
      expect(entry).not.toHaveProperty('downloadUrl');
    }
  });

  it('points procedural entries at renderers that exist', () => {
    for (const entry of FOOTAGE_ENTRIES.filter((item) => item.kind === 'procedural')) {
      expect(entry.presetId).toBeTruthy();
      expect(getBackground(entry.presetId!)).not.toBeNull();
      expect(entry.url).toBeNull();
    }
    // Every background in the registry can be reached from the library.
    const referenced = new Set(
      FOOTAGE_ENTRIES.map((entry) => entry.presetId).filter((id): id is string => Boolean(id)),
    );
    for (const background of listBackgrounds()) {
      // `project-video` is the user's own imported footage, not a collection.
      if (background.id === 'project-video') continue;
      expect(referenced.has(background.id)).toBe(true);
    }
  });

  it('wires every bundled loop to the motion-loop background', () => {
    const background = getBackground('motion-loop');
    expect(background).not.toBeNull();
    const control = background!.controls.find((item) => item.key === 'loop');
    expect(control?.type).toBe('select');
    expect((control?.options ?? []).map((option) => option.value)).toEqual(
      FOOTAGE_LOOPS.map((entry) => entry.loopSlug),
    );
    expect(background!.defaultConfig.loop).toBe(FOOTAGE_LOOPS[0]!.loopSlug);
    for (const entry of FOOTAGE_LOOPS) expect(entry.presetId).toBe('motion-loop');
  });

  it('draws the motion-loop background safely before any video is ready', () => {
    const background = getBackground('motion-loop')!;
    const ctx = createMockContext();
    const frame = {
      ctx,
      width: 640,
      height: 360,
      time: 1,
      duration: 10,
      audio: createSilentBands(),
      config: { ...background.defaultConfig },
      typography: defaultTypography(),
      fontStack: 'sans-serif',
      video: null,
    };
    expect(() => background.draw({ ...frame, reduceMotion: false })).not.toThrow();
    expect(() => background.draw({ ...frame, reduceMotion: true })).not.toThrow();
    // An unknown clip slug falls back to the first bundled loop, never a crash.
    expect(() => background.draw({ ...frame, config: { loop: 'not-a-slug' }, reduceMotion: false })).not.toThrow();
  });

  it('ships ten original 4K motion loops that exist on disk', () => {
    expect(FOOTAGE_LOOPS).toHaveLength(10);
    expect(new Set(FOOTAGE_LOOPS.map((entry) => entry.loopSlug)).size).toBe(10);

    const loopsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'footage', 'loops');
    for (const entry of FOOTAGE_LOOPS) {
      expect(entry.section).toBe('loops');
      expect(entry.resolution).toBe('4K');
      expect(entry.orientation).toBe('Landscape');
      expect(entry.hasAudio).toBe(false);
      expect(entry.url).toBeNull();
      // Bundled loops are fulfilled locally by the motion-loop background.
      expect(entry.presetId).toBe('motion-loop');
      expect(entry.duration).toMatch(/loop/);
      expect(entry.source).toMatch(/Kefe/);
      expect(entry.licence).toMatch(/original/i);

      const slug = entry.loopSlug!;
      expect(slug).toMatch(/^[a-z0-9-]+$/);

      const master = path.join(loopsDir, `${slug}-4k.webm`);
      const preview = path.join(loopsDir, `${slug}-preview.webm`);
      const poster = path.join(loopsDir, `${slug}-poster.jpg`);
      for (const file of [master, preview, poster]) {
        expect(fs.existsSync(file), `${path.basename(file)} is missing`).toBe(true);
        expect(fs.statSync(file).size).toBeGreaterThan(10_000);
      }
      // Real WebM/EBML and JPEG payloads, not placeholders.
      expect(fs.readFileSync(master).subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
      expect(fs.readFileSync(preview).subarray(0, 4)).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
      expect(fs.readFileSync(poster).subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    }
  });

  it('exposes base-aware URLs for every loop asset', () => {
    for (const entry of FOOTAGE_LOOPS) {
      expect(loopMediaUrl(entry.loopSlug!, 'master')).toMatch(
        /^(\/|\.\/|\/Kefe\/)footage\/loops\/[a-z0-9-]+-4k\.webm$/,
      );
      expect(loopMediaUrl(entry.loopSlug!, 'preview')).toMatch(/-preview\.webm$/);
      expect(loopMediaUrl(entry.loopSlug!, 'poster')).toMatch(/-poster\.jpg$/);
    }
  });

  it('filters the bundled loops by section, resolution and source', () => {
    const section = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, section: 'loops' });
    expect(section).toHaveLength(10);
    expect(section.every((entry) => entry.kind === 'local-loop')).toBe(true);

    const bundled = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, kind: 'local-loop' });
    expect(bundled).toHaveLength(10);

    const fourK = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, resolution: '4K' });
    expect(fourK.filter((entry) => entry.kind === 'local-loop')).toHaveLength(10);

    const silent = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, audioOnly: true });
    expect(silent.some((entry) => entry.kind === 'local-loop')).toBe(false);
  });

  it('ships the bundled live pages that exist on disk', () => {
    const pages = FOOTAGE_ENTRIES.filter((entry) => entry.kind === 'page');
    expect(pages).toHaveLength(3);

    const pagesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'footage', 'pages');
    for (const entry of pages) {
      expect(entry.section).toBe('pages');
      expect(entry.presetId).toBeUndefined();
      expect(entry.loopSlug).toBeUndefined();
      expect(entry.url).toBeNull();
      expect(entry.source).toMatch(/Kefe/);
      expect(entry.licence).toMatch(/Kefe/);

      const slug = entry.pageSlug!;
      expect(slug).toMatch(/^[a-z0-9-]+$/);
      const file = path.join(pagesDir, `${slug}.html`);
      expect(fs.existsSync(file), `${slug}.html is missing`).toBe(true);
      const html = fs.readFileSync(file, 'utf8');
      expect(html).toContain('<title>');
      expect(pageMediaUrl(slug)).toMatch(/^(\/|\.\/|\/Kefe\/)footage\/pages\/[a-z0-9-]+\.html$/);
    }

    const filtered = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, kind: 'page' });
    expect(filtered).toHaveLength(3);
    expect(filtered.every((entry) => entry.kind === 'page')).toBe(true);
  });

  it('uses catalogue categories and orientations consistently', () => {
    for (const entry of FOOTAGE_ENTRIES) {
      expect(FOOTAGE_CATEGORIES).toContain(entry.category);
      expect(['Landscape', 'Portrait', 'Both']).toContain(entry.orientation);
      expect(['4K', '1080p', 'Varies']).toContain(entry.resolution);
      expect(entry.description.length).toBeGreaterThan(20);
      if (entry.kind === 'external') expect(entry.duration.length).toBeGreaterThan(0);
    }
  });

  it('sorts by title in both directions and keeps curated order by default', () => {
    const stock = FOOTAGE_ENTRIES.filter((entry) => entry.section === 'stock');
    const az = sortFootage(stock, 'az');
    expect(az[0]!.title).toBe('Aerial ocean coastline');
    const za = sortFootage(stock, 'za');
    expect(za[0]!.title).toBe(az[az.length - 1]!.title);
    expect(sortFootage(stock, 'section')).toEqual(stock);
  });

  it('filters by query, section, category, orientation, audio and source', () => {
    expect(filterFootage(FOOTAGE_ENTRIES, DEFAULT_FILTERS)).toHaveLength(FOOTAGE_ENTRIES.length);

    const rain = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, query: 'rain' });
    expect(rain.length).toBeGreaterThan(0);
    expect(
      rain.every((entry) =>
        `${entry.title} ${entry.description} ${entry.category} ${entry.url ?? ''}`.toLowerCase().includes('rain'),
      ),
    ).toBe(true);

    const stock = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, section: 'stock' });
    expect(stock.every((entry) => entry.section === 'stock')).toBe(true);

    const local = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, kind: 'procedural' });
    expect(local.every((entry) => entry.kind === 'procedural')).toBe(true);
    expect(local.every((entry) => entry.url === null)).toBe(true);

    const withAudio = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, audioOnly: true });
    expect(withAudio.every((entry) => entry.hasAudio)).toBe(true);

    const portrait = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, orientation: 'Portrait' });
    expect(portrait.every((entry) => entry.orientation === 'Portrait' || entry.orientation === 'Both')).toBe(true);

    const none = filterFootage(FOOTAGE_ENTRIES, { ...DEFAULT_FILTERS, query: 'zzzz-no-match' });
    expect(none).toHaveLength(0);
  });
});
