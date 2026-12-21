import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';
import { resetDatabase } from './helpers/db';

function makeRepository() {
  return new ProjectRepository({ defaults: { ...catalogueDefaults() } });
}

async function openLyricsStep() {
  window.location.hash = '#/';
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText(/start your first composition/i);
  await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
  await screen.findByRole('heading', { name: 'Media' });
  const projectId = decodeURIComponent(window.location.hash.split('/editor/')[1]!);
  await user.click(screen.getByRole('button', { name: 'Lyrics' }));
  const textarea = await screen.findByLabelText(/lyric text/i);
  return { user, projectId, textarea };
}

describe('lyrics editor', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('writes, distributes, shifts and deletes lines with persisted timing', async () => {
    const { user, projectId, textarea } = await openLyricsStep();
    await user.type(textarea, 'First line{enter}Second line{enter}Third line');
    await user.click(screen.getByRole('button', { name: 'Apply lyrics' }));
    expect(await screen.findByText('3 lines')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Distribute/ }));
    expect(await screen.findByText('Timing distributed evenly')).toBeInTheDocument();

    const repository = makeRepository();
    let starts: number[] = [];
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      starts = saved?.lyrics.lines.map((line) => line.startMs) ?? [];
      expect(starts).toHaveLength(3);
      expect(starts[0]!).toBeGreaterThan(0);
      expect(starts[1]!).toBeGreaterThan(starts[0]!);
      expect(starts[2]!).toBeGreaterThan(starts[1]!);
      expect(starts[2]!).toBeLessThan(30_000);
    });

    await user.click(screen.getByRole('button', { name: 'Shift all lines 100 milliseconds later' }));
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines[0]?.startMs).toBe(starts[0]! + 100);
    });

    await user.click(screen.getByRole('button', { name: 'Delete line 2' }));
    expect(await screen.findByText('2 lines')).toBeInTheDocument();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines.map((line) => line.text)).toEqual(['First line', 'Third line']);
    });
  });

  it('imports timed LRC and edits the global offset', async () => {
    const { projectId } = await openLyricsStep();
    const lrc = ['[00:01.00]Imported one', '[00:03.50]Imported two'].join('\n');
    const input = screen.getByLabelText('Import lyrics from a file') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File([lrc], 'timed.lrc', { type: 'text/plain' })] },
    });

    expect(await screen.findByText('Imported one')).toBeInTheDocument();
    const repository = makeRepository();
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines.map((line) => line.startMs)).toEqual([1000, 3500]);
    });

    const offset = screen.getByRole('slider', { name: 'Global offset' });
    expect(Number(offset.getAttribute('aria-valuenow'))).toBe(0);
    offset.focus();
    fireEvent.keyDown(offset, { key: 'ArrowRight' });
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.offsetMs).toBe(10);
    });
  });

  it('keeps the timing of unchanged lines when new lines are inserted', async () => {
    const { user, projectId, textarea } = await openLyricsStep();
    await user.type(textarea, 'Alpha{enter}Beta');
    await user.click(screen.getByRole('button', { name: 'Apply lyrics' }));
    await user.click(await screen.findByRole('button', { name: /^Distribute/ }));

    const repository = makeRepository();
    let before: number[] = [];
    await waitFor(async () => {
      const saved = await repository.get(projectId);
      before = saved?.lyrics.lines.map((line) => line.startMs) ?? [];
      expect(before).toHaveLength(2);
      expect(before[1]!).toBeGreaterThan(before[0]!);
    });

    await user.clear(textarea);
    await user.type(textarea, 'Alpha{enter}Inserted{enter}Beta');
    await user.click(screen.getByRole('button', { name: 'Apply lyrics' }));
    expect(await screen.findByText('3 lines')).toBeInTheDocument();

    await waitFor(async () => {
      const saved = await repository.get(projectId);
      expect(saved?.lyrics.lines.map((line) => line.text)).toEqual(['Alpha', 'Inserted', 'Beta']);
      expect(saved?.lyrics.lines[0]?.startMs).toBe(before[0]);
      expect(saved?.lyrics.lines[2]?.startMs).toBe(before[1]);
      const inserted = saved!.lyrics.lines[1]!.startMs;
      expect(inserted).toBeGreaterThan(before[0]!);
      expect(inserted).toBeLessThan(before[1]!);
    });
  });
});
