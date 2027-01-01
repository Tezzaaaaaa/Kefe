import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import { resetDatabase } from './helpers/db';

async function renderSettings() {
  window.location.hash = '#/settings';
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Settings' });
  return user;
}

describe('settings', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.dataset.reduceMotion = 'false';
    // jsdom does not load index.html, so provide the meta tag the app updates.
    if (!document.querySelector('meta[name="theme-color"]')) {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.append(meta);
    }
  });

  it('switches theme immediately and remembers it', async () => {
    const user = await renderSettings();
    const light = screen.getByRole('button', { name: 'Light' });
    expect(light).toHaveAttribute('aria-pressed', 'false');

    await user.click(light);
    expect(light).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('kefe-studio:theme')).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#f5f5f6');

    await user.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('kefe-studio:theme')).toBe('dark');
  });

  it('persists the reduce-motion preference', async () => {
    const user = await renderSettings();
    const toggle = screen.getByRole('switch', { name: /reduce interface motion/i });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem('kefe-studio:reduce-motion')).toBe('true');
    expect(document.documentElement.dataset.reduceMotion).toBe('true');
  });

  it('persists the new-project canvas and export defaults', async () => {
    const user = await renderSettings();
    expect(screen.getByRole('combobox', { name: 'Default aspect ratio' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Default export resolution' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Default frame rate' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Default video bitrate' })).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Default aspect ratio' }));
    await user.click(await screen.findByRole('option', { name: /Portrait/ }));
    await waitFor(() => expect(localStorage.getItem('kefe-studio:default-aspect')).toBe('9:16'));

    const audio = screen.getByRole('switch', { name: /include source audio in exports/i });
    await user.click(audio);
    await waitFor(() => expect(localStorage.getItem('kefe-studio:default-include-audio')).toBe('false'));
  });

  it('clears projects, media and preferences behind a confirmation', async () => {
    const repository = new ProjectRepository({ defaults: { ...catalogueDefaults() } });
    const project = await repository.create({ name: 'Doomed project' });
    await repository.attachMedia(project.id, new File(['x'], 'a.wav', { type: 'audio/wav' }), {
      kind: 'audio',
      durationSeconds: 3,
    });
    localStorage.setItem('kefe-studio:theme', 'dark');
    localStorage.setItem('unrelated', 'keep me');

    const reload = vi.fn();
    const descriptor = Object.getOwnPropertyDescriptor(window, 'location');
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, hash: '#/settings', reload },
    });

    try {
      const user = await renderSettings();
      await user.click(screen.getByRole('button', { name: /clear all local data/i }));
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveAccessibleName(/clear all local data/i);

      await user.click(screen.getByRole('button', { name: /delete everything/i }));
      await waitFor(async () => {
        expect(await repository.list()).toHaveLength(0);
      });
      expect(await repository.listAssets()).toHaveLength(0);
      await waitFor(() => expect(localStorage.getItem('kefe-studio:theme')).toBeNull());
      expect(localStorage.getItem('unrelated')).toBe('keep me');
      await waitFor(() => expect(reload).toHaveBeenCalled());
    } finally {
      if (descriptor) Object.defineProperty(window, 'location', { configurable: true, value: descriptor.value });
    }
  });
});
