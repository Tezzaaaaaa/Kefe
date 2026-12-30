import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import { resetDatabase } from './helpers/db';

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

async function renderAt(hash: string) {
  window.location.hash = hash;
  const user = userEvent.setup();
  const view = render(<App />);
  return { user, view };
}

describe('application integration', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
    document.title = 'Kefe Studio';
  });

  it('shows the dashboard empty state', async () => {
    const { user } = await renderAt('#/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Studio' })).toBeInTheDocument();
    expect(await screen.findByText(/start your first composition/i)).toBeInTheDocument();
    expect(screen.getByText('Nothing saved yet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  });

  it('creates a project, edits lyrics and persists them', async () => {
    const { user } = await renderAt('#/');
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);

    expect(await screen.findByRole('heading', { name: 'Media' })).toBeInTheDocument();
    const projectId = window.location.hash.split('/editor/')[1];
    expect(projectId).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Lyrics' }));
    const textarea = await screen.findByLabelText(/lyric text/i);
    await user.type(textarea, 'First line{enter}Second line');
    await user.click(screen.getByRole('button', { name: /apply lyrics/i }));

    expect(await screen.findByText('2 lines')).toBeInTheDocument();
    expect(screen.getByText('2 timed lines')).toBeInTheDocument();

    const repository = makeRepository();
    await waitFor(
      async () => {
        const saved = await repository.get(decodeURIComponent(projectId!));
        expect(saved?.lyrics.lines).toHaveLength(2);
        expect(saved?.lyrics.lines[1]?.text).toBe('Second line');
      },
      { timeout: 4000 },
    );
  });

  it('switches lyric treatments and backgrounds', async () => {
    const { user } = await renderAt('#/');
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
    await screen.findByRole('heading', { name: 'Media' });

    await user.click(screen.getByRole('button', { name: 'Effects' }));
    expect(await screen.findByText('Brat settings')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Scrawl/ }));
    expect(await screen.findByText('Scrawl settings')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Backdrop/ }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Background' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Rain/ }));
    await waitFor(() =>
      expect(screen.getByText('Rain settings')).toBeInTheDocument(),
    );
  });

  it('applies saved canvas and export defaults to new projects', async () => {
    localStorage.setItem('kefe-studio:default-aspect', '9:16');
    localStorage.setItem('kefe-studio:default-resolution', '720');
    localStorage.setItem('kefe-studio:default-fps', '60');
    localStorage.setItem('kefe-studio:default-bitrate', '12');
    localStorage.setItem('kefe-studio:default-include-audio', 'false');

    const { user } = await renderAt('#/');
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
    await screen.findByRole('heading', { name: 'Media' });
    const projectId = window.location.hash.split('/editor/')[1];
    expect(projectId).toBeTruthy();

    const saved = await makeRepository().get(decodeURIComponent(projectId!));
    expect(saved?.aspect).toBe('9:16');
    expect(saved?.export).toMatchObject({ resolution: 720, fps: 60, bitrateMbps: 12, includeAudio: false });
  });

  it('explains unavailable recording honestly instead of faking an export', async () => {
    const { user } = await renderAt('#/');
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
    await screen.findByRole('heading', { name: 'Media' });

    await user.click(screen.getByRole('button', { name: 'Export' }));
    expect(await screen.findByText(/does not provide MediaRecorder/i)).toBeInTheDocument();
    const record = screen.getByRole('button', { name: /record .* clip/i });
    expect(record).toBeDisabled();
    // Poster export remains available even when video recording is not.
    expect(screen.getByRole('button', { name: /export poster/i })).toBeEnabled();
  });

  it('lists, searches and opens saved projects', async () => {
    const repository = makeRepository();
    await repository.create({ name: 'Blue hour' });
    await repository.create({ name: 'Paper cut' });

    const { user } = await renderAt('#/projects');
    expect(await screen.findByRole('heading', { level: 1, name: /Projects/ })).toBeInTheDocument();
    expect(await screen.findByText('Blue hour')).toBeInTheDocument();
    expect(screen.getByText('Paper cut')).toBeInTheDocument();

    const search = screen.getByLabelText('Search projects');
    await user.type(search, 'paper');
    expect(await screen.findByText('Paper cut')).toBeInTheDocument();
    expect(screen.queryByText('Blue hour')).not.toBeInTheDocument();

    const article = screen.getByText('Paper cut').closest('article');
    expect(article).not.toBeNull();
    await user.click(within(article as HTMLElement).getByRole('button', { name: /open paper cut/i }));
    expect(await screen.findByRole('heading', { name: 'Media' })).toBeInTheDocument();
    expect(window.location.hash).toMatch(/#\/editor\//);
  });
});
