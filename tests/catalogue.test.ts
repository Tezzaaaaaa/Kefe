import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  FOOTAGE_CATEGORIES,
  FOOTAGE_ENTRIES,
  FOOTAGE_SECTIONS,
  filterFootage,
} from '@/features/backgrounds/footageCatalog';
import { getBackground, listBackgrounds } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';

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

  it('uses catalogue categories and orientations consistently', () => {
    for (const entry of FOOTAGE_ENTRIES) {
      expect(FOOTAGE_CATEGORIES).toContain(entry.category);
      expect(['Landscape', 'Portrait', 'Both']).toContain(entry.orientation);
      expect(['4K', '1080p', 'Varies']).toContain(entry.resolution);
      expect(entry.description.length).toBeGreaterThan(20);
      if (entry.kind === 'external') expect(entry.duration.length).toBeGreaterThan(0);
    }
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
