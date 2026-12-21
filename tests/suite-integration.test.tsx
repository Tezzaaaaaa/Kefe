import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults, ensureRenderersRegistered } from '@/features/registry';
import { listLyricEffects, listVisualisers } from '@/engine/registries';
import { resetDatabase } from './helpers/db';

ensureRenderersRegistered();

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

const EFFECT_IDS = [
  'freehand',
  'neon-3d',
  'title-sequence',
  'chromatic-split',
  'anamorphic',
  'liquid-ink',
  'cyber-hud',
  'crt-phosphor',
  'aurora-wave',
  'kinetic-pop',
  'typewriter',
  'velvet-shadow',
];

const VISUALISER_IDS = [
  'plasma-eye',
  'energy-wave',
  'halftone-orb',
  'radial-opart',
  'solar-ring',
  'capsule',
  'fluid-aurora',
  'vinyl-turntable',
  'lattice-tunnel',
];

describe('ported effect and visualiser suites', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('registers every ported treatment and visualiser with unique ids', () => {
    const effects = listLyricEffects();
    const visualisers = listVisualisers();

    for (const id of EFFECT_IDS) expect(effects.map((effect) => effect.id)).toContain(id);
    for (const id of VISUALISER_IDS) expect(visualisers.map((visualiser) => visualiser.id)).toContain(id);

    expect(new Set(effects.map((effect) => effect.id)).size).toBe(effects.length);
    expect(new Set(visualisers.map((visualiser) => visualiser.id)).size).toBe(visualisers.length);

    const freehand = effects.find((effect) => effect.id === 'freehand');
    expect(freehand?.defaultConfig.wobble).toBe(1);
    expect(freehand?.controls.some((control) => control.key === 'grain')).toBe(true);
    expect(effects.find((effect) => effect.id === 'neon-3d')?.category).toBe('Signature');
    expect(effects.find((effect) => effect.id === 'crt-phosphor')?.category).toBe('Retro');
    expect(visualisers.find((visualiser) => visualiser.id === 'fluid-aurora')?.category).toBe('Ethereal');
    expect(visualisers.find((visualiser) => visualiser.id === 'vinyl-turntable')?.category).toBe('Object');
  });

  it('finds a ported treatment by name and by its new category', async () => {
    window.location.hash = '#/library/effects';
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Lyric treatments' });

    const total = listLyricEffects().length;
    await user.type(screen.getByLabelText('Filter treatments'), 'neon 3d');
    expect(await screen.findByText(`1 of ${total} treatments`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Neon 3D' })).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Filter treatments'));
    await user.click(screen.getByRole('button', { name: 'Signature' }));
    expect(await screen.findByText(`3 of ${total} treatments`)).toBeInTheDocument();
  });

  it('creates a project from a ported visualiser', async () => {
    window.location.hash = '#/library/visualisers';
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Visualisers' });

    await user.type(screen.getByLabelText('Filter visualisers'), 'solar ring');
    const heading = await screen.findByRole('heading', { level: 2, name: 'Solar Ring' });
    const card = heading.parentElement?.parentElement;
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

  it('loads the two marker families used by the Freehand port', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('family=Permanent+Marker');
    expect(html).toContain('family=Caveat+Brush');
  });

  it('ships the ports as canvas code with no embedded frames, scripts or remote assets', () => {
    for (const path of ['src/features/effects/renderers/signature.ts', 'src/features/visualisers/scenes.ts']) {
      const source = readFileSync(resolve(process.cwd(), path), 'utf8');
      expect(source).not.toMatch(/<iframe|createElement\(['"]script|eval\(|https?:\/\//);
      expect(source).not.toMatch(/\.(png|jpe?g|webp|mp4|webm)['"]/i);
    }
  });
});
