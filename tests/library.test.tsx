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
    expect(await screen.findByRole('heading', { name: 'Live pages' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Visual assets' })).toBeInTheDocument();

    const reset = screen.getAllByRole('button', { name: 'Reset filters' })[0]!;
    await user.click(reset);
    expect(await screen.findByRole('heading', { name: 'Visual assets' })).toBeInTheDocument();
    expect(search).toHaveValue('');

    const sectionFilters = within(screen.getByRole('group', { name: 'Section' }));
    await user.click(sectionFilters.getByRole('button', { name: 'Footage' }));
    expect(sectionFilters.getByRole('button', { name: 'Footage' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('heading', { name: 'Live pages' })).not.toBeInTheDocument();
  });

  it('never offers an unsafe external link or a fake download', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });
    const links = screen.getAllByRole('link');
    const external = links.filter((link) => link.getAttribute('href')?.startsWith('https://www.pexels.com/'));
    expect(external).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument();
    expect(screen.getByText(/never downloaded automatically/i)).toBeInTheDocument();
  });

  it('plays the three bundled 1080p clips in motion', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    const region = screen.getByRole('region', { name: 'Visual assets' });
    const videos = [...region.querySelectorAll('video')];
    expect(videos).toHaveLength(3);
    for (const video of videos) {
      expect(video.loop).toBe(true);
      expect(video.muted).toBe(true);
      expect(video.autoplay).toBe(false);
      expect(video.getAttribute('playsinline')).not.toBeNull();
      expect(video.getAttribute('src')).toMatch(/\/footage\/loops\/[a-z0-9-]+-preview\.webm$/);
      expect(video.getAttribute('poster')).toMatch(/\/footage\/loops\/[a-z0-9-]+-poster\.jpg$/);
    }

    const masters = within(region).getAllByRole('link', { name: /open loop/i });
    expect(masters).toHaveLength(3);
    for (const link of masters) {
      expect(link.getAttribute('href')).toMatch(/\/footage\/loops\/[a-z0-9-]+-1080p\.webm$/);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link.getAttribute('rel')).toContain('noreferrer');
    }

    // Every loop card is a real bundled clip, never an external search.
    expect(within(region).queryByText(/search on pexels/i)).not.toBeInTheDocument();
  });

  it('opens a detailed view with specs and honest links', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    await user.click(screen.getByRole('button', { name: 'View details about Rainforest Rain' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Rainforest Rain' })).toBeInTheDocument();
    expect(within(dialog).getByText('8s loop')).toBeInTheDocument();
    expect(within(dialog).getByText('Bundled loop')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /use in a project/i })).toBeInTheDocument();

    const master = within(dialog).getByRole('link', { name: /open loop/i });
    expect(master.getAttribute('href')).toMatch(/rainforest-rain-1080p\.webm$/);
    expect(master).toHaveAttribute('target', '_blank');
    expect(master.getAttribute('rel')).toContain('noopener');

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers the bundled live pages with safe links and live examples', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    const region = screen.getByRole('region', { name: 'Live pages' });

    // Each card embeds a live example of the page that ships with the app.
    const frames = region.querySelectorAll('iframe');
    expect(frames).toHaveLength(4);
    for (const frame of frames) {
      expect(frame.getAttribute('src')).toMatch(/\/footage\/pages\/[a-z0-9-]+\.html$/);
      expect(frame.getAttribute('title')).toMatch(/live example/i);
      expect(frame.getAttribute('loading')).toBe('lazy');
    }

    const links = within(region).getAllByRole('link', { name: /open live page/i });
    expect(links).toHaveLength(4);
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/\/footage\/pages\/[a-z0-9-]+\.html$/);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link.getAttribute('rel')).toContain('noreferrer');
    }
    // Live pages are honest bundled pages: no Pexels link and no background
    // action that would pretend they are canvas presets.
    expect(within(region).queryByText(/search on pexels/i)).not.toBeInTheDocument();
    expect(
      within(region).queryByRole('button', { name: /start a project with this background/i }),
    ).not.toBeInTheDocument();
  });

  it('applies a background to an existing project from the detail view', async () => {
    const user = userEvent.setup();
    const repository = new ProjectRepository({ defaults: { ...catalogueDefaults() } });
    const existing = await repository.create({ name: 'Existing study' });

    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    await user.click(screen.getByRole('button', { name: 'View details about Rainforest Rain' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('combobox', { name: 'Choose a project' }));
    await user.click(await screen.findByRole('option', { name: 'Existing study' }));
    await user.click(within(dialog).getByRole('button', { name: /apply background/i }));

    await waitFor(async () => {
      const saved = await repository.get(existing.id);
      expect(saved?.background.id).toBe('motion-loop');
      expect(saved?.background.config.loop).toBe('rainforest-rain');
    });
  });

  it('sorts collections by title', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    await user.click(screen.getAllByRole('button', { name: 'Footage' })[0]!);
    const region = screen.getByRole('region', { name: 'Visual assets' });
    expect(within(region).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Synthwave Horizon');

    await user.click(screen.getByRole('combobox', { name: 'Sort collections' }));
    await user.click(await screen.findByRole('option', { name: 'Title A–Z' }));
    expect(within(region).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Ocean Sunset');
  });

  it('starts a project from a bundled motion loop', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    const region = screen.getByRole('region', { name: 'Visual assets' });
    const useButtons = within(region).getAllByRole('button', { name: /use in a project/i });
    expect(useButtons).toHaveLength(3);
    await user.click(useButtons[0]!);

    expect(await screen.findByRole('heading', { level: 2, name: 'Media' }, { timeout: 8000 })).toBeInTheDocument();
    expect(window.location.hash).toMatch(/#\/editor\//);

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = new ProjectRepository({ defaults: { ...catalogueDefaults() } });
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.background.id).toBe('motion-loop');
      expect(saved?.background.config.loop).toBe('ocean-sunset');
    });
  });

  it('starts a project from a procedural background', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    await user.click(screen.getAllByRole('button', { name: 'Footage' })[0]!);
    const region = screen.getByRole('region', { name: 'Visual assets' });
    const startButtons = within(region).getAllByRole('button', { name: /start a project with this background/i });
    expect(startButtons).toHaveLength(1);
    await user.click(startButtons[0]!);

    expect(await screen.findByRole('heading', { level: 2, name: 'Media' })).toBeInTheDocument();
    expect(window.location.hash).toMatch(/#\/editor\//);

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = new ProjectRepository({ defaults: { ...catalogueDefaults() } });
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.background.id).toBe('synthwave-horizon');
    });
  });
});
