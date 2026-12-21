import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import { resetDatabase } from './helpers/db';

describe('footage library', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/library/footage';
  });

  it('searches, filters and resets', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Footage library' })).toBeInTheDocument();

    const search = screen.getByLabelText('Search footage collections');
    await user.type(search, 'rain');
    expect(await screen.findByRole('heading', { name: 'Ambient backgrounds' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Stock footage' })).not.toBeInTheDocument();

    const reset = screen.getAllByRole('button', { name: 'Reset filters' })[0]!;
    await user.click(reset);
    expect(await screen.findByRole('heading', { name: 'Stock footage' })).toBeInTheDocument();
    expect(search).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Stock footage' }));
    expect(screen.getByRole('button', { name: 'Stock footage' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('heading', { name: 'Ambient backgrounds' })).not.toBeInTheDocument();
  });

  it('never offers an unsafe external link or a fake download', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });
    const links = screen.getAllByRole('link');
    const external = links.filter((link) => link.getAttribute('href')?.startsWith('https://www.pexels.com/'));
    expect(external.length).toBeGreaterThan(0);
    for (const link of external) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link.getAttribute('rel')).toContain('noreferrer');
    }
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument();
    expect(screen.getByText(/never downloaded automatically/i)).toBeInTheDocument();
  });

  it('starts a project from a procedural background', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    await user.click(screen.getByRole('button', { name: 'Ambient backgrounds' }));
    const region = screen.getByRole('region', { name: 'Ambient backgrounds' });
    const startButtons = within(region).getAllByRole('button', { name: /start a project with this background/i });
    expect(startButtons).toHaveLength(2);
    await user.click(startButtons[0]!);

    expect(await screen.findByRole('heading', { level: 2, name: 'Media' })).toBeInTheDocument();
    expect(window.location.hash).toMatch(/#\/editor\//);

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = new ProjectRepository({ defaults: { ...catalogueDefaults() } });
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.background.id).toBe('ambient-rain');
    });
  });
});
