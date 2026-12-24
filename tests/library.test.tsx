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

  it('plays the ten bundled 4K loops in motion', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    const region = screen.getByRole('region', { name: 'Motion loops' });
    const videos = [...region.querySelectorAll('video')];
    expect(videos).toHaveLength(10);
    for (const video of videos) {
      expect(video.loop).toBe(true);
      expect(video.muted).toBe(true);
      expect(video.autoplay).toBe(false);
      expect(video.getAttribute('playsinline')).not.toBeNull();
      expect(video.getAttribute('src')).toMatch(/\/footage\/loops\/[a-z0-9-]+-preview\.webm$/);
      expect(video.getAttribute('poster')).toMatch(/\/footage\/loops\/[a-z0-9-]+-poster\.jpg$/);
    }

    const masters = within(region).getAllByRole('link', { name: /open 4k loop/i });
    expect(masters).toHaveLength(10);
    for (const link of masters) {
      expect(link.getAttribute('href')).toMatch(/\/footage\/loops\/[a-z0-9-]+-4k\.webm$/);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      expect(link.getAttribute('rel')).toContain('noreferrer');
    }

    // Every loop card is a real bundled clip, never an external search.
    expect(within(region).queryByText(/search on pexels/i)).not.toBeInTheDocument();
  });

  it('opens a detailed view with specs, honest links and related entries', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    await user.click(screen.getByRole('button', { name: 'View details about Aurora veil' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Aurora veil' })).toBeInTheDocument();
    expect(within(dialog).getByText('6s seamless loop')).toBeInTheDocument();
    expect(within(dialog).getByText('Bundled 4K loop')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /use in a project/i })).toBeInTheDocument();

    const master = within(dialog).getByRole('link', { name: /open 4k loop/i });
    expect(master.getAttribute('href')).toMatch(/aurora-veil-4k\.webm$/);
    expect(master).toHaveAttribute('target', '_blank');
    expect(master.getAttribute('rel')).toContain('noopener');
    expect(within(dialog).getByText(/more in night ambience/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers the bundled live pages with safe links and live examples', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    const region = screen.getByRole('region', { name: 'Live pages' });

    // Each card embeds a live example of the page that ships with the app.
    const frames = region.querySelectorAll('iframe');
    expect(frames).toHaveLength(3);
    for (const frame of frames) {
      expect(frame.getAttribute('src')).toMatch(/\/footage\/pages\/[a-z0-9-]+\.html$/);
      expect(frame.getAttribute('title')).toMatch(/live example/i);
      expect(frame.getAttribute('loading')).toBe('lazy');
    }

    const links = within(region).getAllByRole('link', { name: /open live page/i });
    expect(links).toHaveLength(3);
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

    await user.click(screen.getByRole('button', { name: 'View details about Rain' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('combobox', { name: 'Choose a project' }));
    await user.click(await screen.findByRole('option', { name: 'Existing study' }));
    await user.click(within(dialog).getByRole('button', { name: /apply background/i }));

    await waitFor(async () => {
      const saved = await repository.get(existing.id);
      expect(saved?.background.id).toBe('ambient-rain');
    });
  });

  it('sorts collections by title', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    await user.click(screen.getByRole('button', { name: 'Stock footage' }));
    const region = screen.getByRole('region', { name: 'Stock footage' });
    expect(within(region).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Mountain valley sunrise');

    await user.click(screen.getByRole('combobox', { name: 'Sort collections' }));
    await user.click(await screen.findByRole('option', { name: 'Title A–Z' }));
    expect(within(region).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Aerial ocean coastline');
  });

  it('starts a project from a bundled motion loop', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Footage library' });

    const region = screen.getByRole('region', { name: 'Motion loops' });
    const useButtons = within(region).getAllByRole('button', { name: /use in a project/i });
    expect(useButtons).toHaveLength(10);
    await user.click(useButtons[0]!);

    expect(await screen.findByRole('heading', { level: 2, name: 'Media' }, { timeout: 8000 })).toBeInTheDocument();
    expect(window.location.hash).toMatch(/#\/editor\//);

    const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
    const repository = new ProjectRepository({ defaults: { ...catalogueDefaults() } });
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.background.id).toBe('motion-loop');
      expect(saved?.background.config.loop).toBe('aurora-veil');
    });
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
