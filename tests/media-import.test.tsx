import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import { installFakeAudio } from './helpers/audio';
import { resetDatabase } from './helpers/db';

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

function audioFile(name = 'track.wav'): File {
  return new File([new Uint8Array([1, 2, 3, 4])], name, { type: 'audio/wav' });
}

async function openProject() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText(/start your first composition/i);
  await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
  await screen.findByRole('heading', { name: 'Media' });
  const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  expect(input).not.toBeNull();
  return { user, projectId, input };
}

describe('media import', () => {
  beforeEach(async () => {
    installFakeAudio();
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('imports a real file, stores the blob and shows probed metadata', async () => {
    const { user, projectId, input } = await openProject();
    await user.upload(input, audioFile());

    expect(await screen.findByText(/Audio · 0:04/)).toBeInTheDocument();
    expect(screen.getAllByText('track.wav').length).toBeGreaterThan(0);
    expect(screen.getByText('48.0 kHz')).toBeInTheDocument();
    expect(screen.getByText('Stereo')).toBeInTheDocument();
    expect(screen.getByText('audio/wav')).toBeInTheDocument();

    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.media?.name).toBe('track.wav');
      expect(saved?.media?.durationSeconds).toBe(4);
      expect(saved?.media?.sampleRate).toBe(48_000);
      expect(saved?.media?.channels).toBe(2);
      const asset = await repository.getAsset(saved!.media!.assetId);
      expect(asset?.sizeBytes).toBe(4);
      expect(asset?.projectId).toBe(projectId);
    });

    // The transport adopts the imported duration.
    expect(screen.getByText('/ 0:04')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play composition' })).toBeEnabled();
  });

  it('rejects an unsupported file without storing anything', async () => {
    const { projectId, input } = await openProject();
    const unsupported = new File(['notes'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [unsupported] } });

    expect(await screen.findByText(/Import failed/i)).toBeInTheDocument();
    const repository = makeRepository();
    const saved = await repository.get(projectId);
    expect(saved?.media).toBeNull();
    expect(await repository.listAssets()).toHaveLength(0);
  });

  it('removes media and its blob after confirmation', async () => {
    const { user, input } = await openProject();
    await user.upload(input, audioFile());
    await screen.findByText(/Audio · 0:04/);

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    expect(await screen.findByText(/Drop an audio or video file/i)).toBeInTheDocument();
    const repository = makeRepository();
    await waitFor(async () => {
      expect((await repository.listAssets())).toHaveLength(0);
    });
    const projects = await repository.list();
    expect(projects[0]?.media).toBeNull();
  });

  it('warns about dropping more than one file', async () => {
    const { projectId } = await openProject();
    const dropzone = screen.getByText(/Drop an audio or video file/i).closest('div');
    expect(dropzone).not.toBeNull();

    fireEvent.drop(dropzone!, {
      dataTransfer: { files: [audioFile('one.wav'), audioFile('two.wav')] },
    });

    expect(await screen.findByText('One file at a time')).toBeInTheDocument();
    await waitFor(async () => {
      const saved = await makeRepository().get(projectId);
      expect(saved?.media?.name).toBe('one.wav');
    });
  });
});

describe('automatic synced-lyrics lookup', () => {
  beforeEach(async () => {
    installFakeAudio();
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
    (globalThis as { __kefeLyricsFetch?: boolean }).__kefeLyricsFetch = true;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (globalThis as { __kefeLyricsFetch?: boolean }).__kefeLyricsFetch;
  });

  const record = {
    trackName: 'Night Drive',
    artistName: 'Nova',
    albumName: 'Signals',
    duration: 4,
    syncedLyrics: '[00:00.50]First line\n[00:02.00]Second line\n',
  };

  it('applies timed lines from the filename match and can undo them', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [record] }));
    const { user, projectId, input } = await openProject();
    await user.upload(input, new File([new Uint8Array([1, 2, 3, 4])], 'Nova - Night Drive.wav', { type: 'audio/wav' }));

    expect(await screen.findByText(/Synced lyrics imported/i)).toBeInTheDocument();
    expect(screen.getByText(/Nova — Night Drive/)).toBeInTheDocument();

    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines.map((line) => line.text)).toEqual(['First line', 'Second line']);
      expect(saved?.lyrics.lines[0]?.startMs).toBe(500);
    });
    const url = String((globalThis.fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0]);
    expect(url).toContain('lrclib.net');
    expect(url).toContain('track_name=Night+Drive');

    await user.click(screen.getByRole('button', { name: /undo import/i }));
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines).toHaveLength(0);
    });
  });

  it('reports a miss honestly and offers a retry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
    const { user, projectId, input } = await openProject();
    await user.upload(input, new File([new Uint8Array([1, 2, 3, 4])], 'Unknown Track.wav', { type: 'audio/wav' }));

    expect(await screen.findByText(/No synced lyrics found/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines).toHaveLength(0);
    });
  });
});

describe('replacing existing lyrics', () => {
  beforeEach(async () => {
    installFakeAudio();
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
    (globalThis as { __kefeLyricsFetch?: boolean }).__kefeLyricsFetch = true;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (globalThis as { __kefeLyricsFetch?: boolean }).__kefeLyricsFetch;
  });

  it('never overwrites existing lines without an explicit replace', async () => {
    const first = {
      trackName: 'Night Drive',
      artistName: 'Nova',
      duration: 4,
      syncedLyrics: '[00:00.50]First line\n[00:02.00]Second line\n',
    };
    const second = { ...first, syncedLyrics: '[00:01.00]Replacement line\n' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => [first] })
      .mockResolvedValueOnce({ ok: true, json: async () => [second] });
    vi.stubGlobal('fetch', fetchMock);

    const { user, projectId, input } = await openProject();
    await user.upload(input, new File([new Uint8Array([1, 2, 3, 4])], 'Nova - Night Drive.wav', { type: 'audio/wav' }));
    await screen.findByText(/Synced lyrics imported/i);

    await user.click(screen.getByRole('button', { name: 'Lyrics' }));
    await user.click(await screen.findByRole('button', { name: /find synced lyrics/i }));

    expect(await screen.findByText(/Synced lyrics found/i)).toBeInTheDocument();
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines.map((line) => line.text)).toEqual(['First line', 'Second line']);
    });

    await user.click(screen.getByRole('button', { name: /use these lyrics/i }));
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines.map((line) => line.text)).toEqual(['Replacement line']);
    });
  });
});

describe('audio inside a video container', () => {
  beforeEach(async () => {
    installFakeAudio();
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('falls back to audio when the container has no usable video track', async () => {
    const validation = await import('@/features/media/validation');
    const probeVideo = vi
      .spyOn(validation, 'probeVideo')
      .mockRejectedValue(new Error('The browser could not read usable metadata from this video.'));
    const audioOnly = new File([new Uint8Array([1, 2, 3, 4])], 'audio-only.mp4', { type: 'video/mp4' });
    const { user, projectId, input } = await openProject();
    await user.upload(input, audioOnly);

    expect(await screen.findByText(/Audio · 0:04/)).toBeInTheDocument();
    expect(await screen.findByText(/no readable video track/i)).toBeInTheDocument();
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.media?.kind).toBe('audio');
    });
    expect(probeVideo).toHaveBeenCalled();
  });
});
