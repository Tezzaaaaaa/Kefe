import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults, ensureRenderersRegistered } from '@/features/registry';
import { getLyricEffect, listLyricEffects, listVisualisers } from '@/engine/registries';
import { resetDatabase } from './helpers/db';

ensureRenderersRegistered();

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

const EFFECT_IDS = [
  'brat',
  'gta-vi',
  'scrawl',
  'bubblegum',
  'spin',
  'typewriter',
  'glitch',
  'cyber-hud',
  'lets-boil',
  'margin-note',
];

const VISUALISER_IDS = [
  'plasma-eye',
  'plasma-wave',
  'grey-classic',
  'grey-spikes',
  'grey-opart',
  'tunnel',
  'drive',
  'capsule',
  'solar-ring',
  'ethereal-morph',
  'fluid-aurora',
  'liquid-glass',
  'glass-lens',
  'particle-orb',
  'burnt-reel',
];

describe('ported effect and visualiser suites', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('registers every ported treatment and visualiser with unique ids', () => {
    const effects = listLyricEffects();
    const visualisers = listVisualisers();

    // LyricFX catalogue entries are kinetic motions now: still registered
    // (hidden) so saved projects resolve, but no longer library treatments.
    for (const id of EFFECT_IDS) expect(getLyricEffect(id)?.id).toBe(id);
    for (const id of EFFECT_IDS) {
      if (getLyricEffect(id)?.category === 'LyricFX') {
        expect(effects.map((effect) => effect.id)).not.toContain(id);
      } else {
        expect(effects.map((effect) => effect.id)).toContain(id);
      }
    }
    for (const id of VISUALISER_IDS) expect(visualisers.map((visualiser) => visualiser.id)).toContain(id);

    expect(new Set(effects.map((effect) => effect.id)).size).toBe(effects.length);
    expect(new Set(visualisers.map((visualiser) => visualiser.id)).size).toBe(visualisers.length);

    // Keep this assertion resilient as treatments are intentionally added and removed.
    expect(effects.length).toBeGreaterThan(EFFECT_IDS.length);
    expect(effects[0]?.id).toBe('y2k-netwrkz');
    expect(effects[0]?.category).toBe('Typography');
    expect(effects.some((effect) => effect.id === 'void' || effect.id === 'script')).toBe(false);
    expect(getLyricEffect('crossfade')?.category).toBe('LyricFX');
    expect(getLyricEffect('crossfade')?.hidden).toBe(true);
    expect(getLyricEffect('typewriter')?.category).toBe('LyricFX');
    expect(getLyricEffect('typewriter')?.hidden).toBe(true);
    expect(effects.some((effect) => effect.category === 'LyricFX')).toBe(false);
    expect(effects.find((effect) => effect.id === 'cyber-hud')?.category).toBe('Typography');
    expect(effects.find((effect) => effect.id === 'lets-boil')?.category).toBe('Typography');
    expect(effects.find((effect) => effect.id === 'neon-flow')?.category).toBe('Neon & Light');
    expect(effects.find((effect) => effect.id === 'acid-glow')?.category).toBe('Neon & Light');
    expect(effects.find((effect) => effect.id === 'pop-stack')?.category).toBe('Typography');
    expect(effects.find((effect) => effect.id === 'echo-dash')?.category).toBe('Typography');
    expect(effects.find((effect) => effect.id === 'jelly')?.category).toBe('Editorial');
    const allowedLyricCategories = new Set(['Typography', 'Handwriting & Ink', 'Neon & Light', 'Editorial']);
    expect(effects.every((effect) => allowedLyricCategories.has(effect.category))).toBe(true);
    expect(visualisers.find((visualiser) => visualiser.id === 'fluid-aurora')?.category).toBe('Gradients');
    expect(visualisers.find((visualiser) => visualiser.id === 'plasma-eye')?.category).toBe('Light & Spectrum');
  });

  it('finds a ported treatment by name and by its new category', async () => {
    window.location.hash = '#/library/effects';
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Lyric treatments' });

    const total = listLyricEffects().length;
    await user.type(screen.getByLabelText('Filter treatments'), 'bubblegum');
    expect(await screen.findByText(`1 of ${total} treatments`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Bubblegum' })).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Filter treatments'));
    // LyricFX is a motion layer now, not a library group.
    expect(screen.queryByRole('button', { name: 'LyricFX' })).toBeNull();
    expect(await screen.findByText(`${total} of ${total} treatments`)).toBeInTheDocument();
  });

  it('creates a project from a ported visualiser', async () => {
    window.location.hash = '#/library/visualisers';
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Visualisers' });

    await user.type(screen.getByLabelText('Filter visualisers'), 'solar ring');
    const headings = await screen.findAllByRole('heading', { level: 2, name: 'Solar Ring' });
    const heading = headings.find((item) => item.parentElement?.parentElement?.textContent?.includes('Start a project'));
    const card = heading?.parentElement?.parentElement;
    expect(card).toBeTruthy();
    await user.click(within(card as HTMLElement).getByRole('button', { name: /start a project with this visualiser/i }));
    await screen.findByRole('heading', { level: 2, name: 'Media' });

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.visualiser.id).toBe('solar-ring');
      expect(saved?.visualiser.enabled).toBe(true);
      expect(saved?.name).toBe('Solar Ring study');
    });
  });

  it('serves the display families used by the imported catalogue locally', () => {
    // No font CDN in the document shell; every face is declared once in the
    // generated stylesheet and fetched from our own assets on demand.
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fontshare');

    const css = readFileSync(resolve(process.cwd(), 'src/design/fonts.css'), 'utf8');
    for (const family of ['Meow Script', 'Bodoni Moda', 'Titan One', 'Great Vibes']) {
      expect(css).toContain(`font-family: '${family}';`);
    }
  });

  it('ships the ports as canvas code with no embedded frames, scripts or remote assets', () => {
    for (const path of ['src/features/effects/renderers/imported/signature.ts', 'src/features/effects/renderers/imported/premium.ts', 'src/features/effects/renderers/imported/lyricfx.ts', 'src/features/effects/renderers/imported/classic.ts', 'src/features/visualisers/scenes.ts', 'src/features/visualisers/scenes/hourglass.ts', 'src/features/visualisers/scenes/hourglassParticles.ts', 'src/features/visualisers/shaders/hourglass.ts']) {
      const source = readFileSync(resolve(process.cwd(), path), 'utf8');
      expect(source).not.toMatch(/<iframe|createElement\(['"]script|eval\(|https?:\/\//);
      expect(source).not.toMatch(/\.(png|jpe?g|webp|mp4|webm)['"]/i);
    }
  });
});
