import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults, ensureRenderersRegistered } from '@/features/registry';
import { listLyricEffects } from '@/engine/registries';
import { resetDatabase } from './helpers/db';

ensureRenderersRegistered();

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

async function openEffectsStep() {
  window.location.hash = '#/';
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText(/start your first composition/i);
  await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
  await screen.findByRole('heading', { name: 'Media' });
  const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
  await user.click(screen.getByRole('button', { name: 'Effects' }));
  await screen.findByText('Brat settings');
  return { user, projectId };
}

describe('treatments and type presets', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('saves, applies and deletes a preset', async () => {
    const { user, projectId } = await openEffectsStep();

    await user.click(screen.getByRole('radio', { name: /^Scrawl/ }));
    await screen.findByText('Scrawl settings');

    await user.type(screen.getByLabelText('Preset name'), 'Scrawl preset');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Scrawl preset')).toBeInTheDocument();
    expect(screen.queryByText(/No presets saved yet/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Brat(?! Soft)/ }));
    await screen.findByText('Brat settings');
    await user.click(screen.getByRole('button', { name: 'Apply preset Scrawl preset' }));
    expect(await screen.findByText('Scrawl settings')).toBeInTheDocument();

    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.id).toBe('scrawl');
    });

    await user.click(screen.getByRole('button', { name: 'Delete preset Scrawl preset' }));
    expect(await screen.findByText(/No presets saved yet/i)).toBeInTheDocument();
    expect(localStorage.getItem('kefe-studio:type-presets:v1')).toContain('"presets":[]');
  });

  it('puts the selected treatment settings above the catalogue and keeps dark fade', async () => {
    const { user, projectId } = await openEffectsStep();

    const settings = screen.getByText('Brat settings');
    const picker = screen.getByRole('radiogroup', { name: 'Lyric treatment' });
    expect(settings.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const fade = screen.getByRole('slider', { name: 'Dark fade' });
    expect(Number(fade.getAttribute('aria-valuenow'))).toBe(0);
    fireEvent.keyDown(fade, { key: 'ArrowRight' });
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.config.darkFade).toBeCloseTo(0.01, 2);
    });

    await user.click(screen.getByRole('radio', { name: /^Scrawl/ }));
    await screen.findByText('Scrawl settings');
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.id).toBe('scrawl');
      expect(saved?.effect.config.darkFade).toBeCloseTo(0.01, 2);
    });
  });

  it('keeps the words-on-screen slider value across treatments and reset', async () => {
    const { user, projectId } = await openEffectsStep();

    const words = screen.getByRole('slider', { name: 'Words on screen' });
    expect(Number(words.getAttribute('aria-valuenow'))).toBe(40);
    fireEvent.keyDown(words, { key: 'ArrowLeft' });
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.config.visibleWords).toBe(39);
    });

    await user.click(screen.getByRole('radio', { name: /^Scrawl/ }));
    await screen.findByText('Scrawl settings');
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.id).toBe('scrawl');
      expect(saved?.effect.config.visibleWords).toBe(39);
    });
    expect(Number(screen.getByRole('slider', { name: 'Words on screen' }).getAttribute('aria-valuenow'))).toBe(39);

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.config.visibleWords).toBe(39);
    });
  });

  it('shows the Brat frame map for timed lyrics', async () => {
    const { user } = await openEffectsStep();
    await user.click(screen.getByRole('button', { name: 'Lyrics' }));
    const lyrics = screen.getByLabelText('Lyric text, one line per phrase');
    await user.type(lyrics, 'Hello world again');
    await user.click(screen.getByRole('button', { name: 'Apply lyrics' }));
    await user.click(screen.getByRole('button', { name: 'Effects' }));
    expect(await screen.findByText('Frame map')).toBeInTheDocument();
    await user.click(screen.getByText('Hello world again'));
    expect(screen.getByText(/Audio waveform/)).toBeInTheDocument();
    expect(screen.getAllByText('Hello').length).toBeGreaterThan(0);
    expect(screen.getAllByText('world').length).toBeGreaterThan(0);
    expect(screen.getAllByText('again').length).toBeGreaterThan(0);
  });

  it('resets a treatment to its documented defaults', async () => {
    const { user } = await openEffectsStep();
    await user.click(screen.getByRole('radio', { name: /^Brat(?! Soft)/ }));
    const speed = await screen.findByRole('slider', { name: /speed/i });
    expect(Number(speed.getAttribute('aria-valuenow'))).toBe(1);
    fireEvent.keyDown(speed, { key: 'ArrowRight' });
    await waitFor(() =>
      expect(Number(screen.getByRole('slider', { name: /speed/i }).getAttribute('aria-valuenow'))).not.toBe(1),
    );
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() =>
      expect(Number(screen.getByRole('slider', { name: /speed/i }).getAttribute('aria-valuenow'))).toBe(1),
    );
  });
});

describe('treatment library', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('filters by query and category and creates a configured project', async () => {
    window.location.hash = '#/library/effects';
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Lyric treatments' });
    const total = listLyricEffects().length;
    expect(screen.getByText(`${total} of ${total} treatments`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Handwriting & Ink' }));
    expect(screen.getByRole('button', { name: 'Handwriting & Ink' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(new RegExp(`of ${total} treatments`))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Distressed Ink' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.type(screen.getByLabelText('Filter treatments'), 'distressed');
    expect(screen.getByText(`1 of ${total} treatments`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start a project with this treatment/i }));
    await screen.findByRole('heading', { level: 2, name: 'Media' });

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.id).toBe('distressed-ink');
      expect(saved?.name).toBe('Distressed Ink study');
    });
  });
});
