import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
  await screen.findByText('Apple settings');
  return { user, projectId };
}

describe('treatments and type presets', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('saves, applies and deletes a preset', async () => {
    const { user, projectId } = await openEffectsStep();

    await user.click(screen.getByRole('radio', { name: /^Dots/ }));
    await screen.findByText('Dots settings');

    await user.type(screen.getByLabelText('Preset name'), 'Dots preset');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Dots preset')).toBeInTheDocument();
    expect(screen.queryByText(/No presets saved yet/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Apple/ }));
    await screen.findByText('Apple settings');
    await user.click(screen.getByRole('button', { name: 'Apply preset Dots preset' }));
    expect(await screen.findByText('Dots settings')).toBeInTheDocument();

    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.id).toBe('dots');
    });

    await user.click(screen.getByRole('button', { name: 'Delete preset Dots preset' }));
    expect(await screen.findByText(/No presets saved yet/i)).toBeInTheDocument();
    expect(localStorage.getItem('kefe-studio:type-presets:v1')).toContain('"presets":[]');
  });

  it('resets a treatment to its documented defaults', async () => {
    const { user } = await openEffectsStep();
    await user.click(screen.getByRole('radio', { name: /^Apple/ }));
    const karaoke = await screen.findByRole('switch', { name: /karaoke fill/i });
    expect(karaoke).toBeChecked();
    await user.click(karaoke);
    expect(karaoke).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: /karaoke fill/i })).toBeChecked(),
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

    await user.click(screen.getByRole('button', { name: 'Impact' }));
    expect(screen.getByRole('button', { name: 'Impact' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(`1 of ${total} treatments`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Chains' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.type(screen.getByLabelText('Filter treatments'), 'dots');
    expect(screen.getByText(`1 of ${total} treatments`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start a project with this treatment/i }));
    await screen.findByRole('heading', { level: 2, name: 'Media' });

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.effect.id).toBe('dots');
      expect(saved?.name).toBe('Dots study');
    });
  });
});
