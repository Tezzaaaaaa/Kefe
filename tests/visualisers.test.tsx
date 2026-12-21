import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults, ensureRenderersRegistered } from '@/features/registry';
import { listVisualisers } from '@/engine/registries';
import { resetDatabase } from './helpers/db';

ensureRenderersRegistered();

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

describe('visualisers', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('filters the library by category and starts a configured project', async () => {
    window.location.hash = '#/library/visualisers';
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Visualisers' });
    const total = listVisualisers().length;
    expect(screen.getByText(`${total} of ${total} visualisers`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Spatial' }));
    expect(screen.getByText(`3 of ${total} visualisers`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Lattice Drive' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Spectrum' })).not.toBeInTheDocument();

    const card = screen.getByRole('heading', { level: 2, name: 'Lattice Drive' }).parentElement?.parentElement;
    expect(card).toBeTruthy();
    await user.click(within(card as HTMLElement).getByRole('button', { name: /start a project with this visualiser/i }));
    await screen.findByRole('heading', { level: 2, name: 'Media' });

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.name).toBe('Lattice Drive study');
      expect(saved?.visualiser.enabled).toBe(true);
      expect(saved?.visualiser.id).toBe('lattice-drive');
    });
  });

  it('toggles, switches and configures the visualiser in the editor', async () => {
    window.location.hash = '#/';
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/start your first composition/i);
    await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
    await screen.findByRole('heading', { name: 'Media' });
    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);

    await user.click(screen.getByRole('button', { name: 'Visuals' }));
    const toggle = await screen.findByRole('switch', { name: /show visualiser/i });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    await user.click(screen.getByRole('radio', { name: /^Waveform/ }));
    await screen.findByText('Waveform settings');

    const amplitude = screen.getByRole('slider', { name: 'Amplitude' });
    expect(Number(amplitude.getAttribute('aria-valuenow'))).toBeCloseTo(0.45, 2);
    amplitude.focus();
    fireEvent.keyDown(amplitude, { key: 'ArrowRight' });
    await waitFor(() =>
      expect(
        Number(screen.getByRole('slider', { name: 'Amplitude' }).getAttribute('aria-valuenow')),
      ).toBeCloseTo(0.46, 2),
    );

    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.visualiser.enabled).toBe(true);
      expect(saved?.visualiser.id).toBe('waveform-line');
      expect(saved?.visualiser.config.amplitude).toBeCloseTo(0.46, 2);
    });
  });
});
