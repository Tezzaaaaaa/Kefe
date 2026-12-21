import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { resetDatabase } from './helpers/db';

async function openEditor() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText(/start your first composition/i);
  await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
  await screen.findByRole('heading', { name: 'Media' });
  return user;
}

describe('transport and shortcuts', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
  });

  it('plays without media, loops and returns to start', async () => {
    const user = await openEditor();
    const play = screen.getByRole('button', { name: 'Play composition' });
    await user.click(play);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Pause composition' })).toBeInTheDocument(),
    );

    const loop = screen.getByRole('button', { name: 'Loop composition' });
    expect(loop).toHaveAttribute('aria-pressed', 'false');
    await user.click(loop);
    expect(screen.getByRole('button', { name: 'Disable loop' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Return to start' }));
    expect(screen.getByText('0:00', { selector: 'span' })).toBeInTheDocument();
  });

  it('respects Space globally but not inside a text field', async () => {
    const user = await openEditor();

    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Pause composition' })).toBeInTheDocument(),
    );
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Play composition' })).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Lyrics' }));
    const textarea = await screen.findByLabelText(/lyric text/i);
    textarea.focus();
    fireEvent.keyDown(textarea, { key: ' ', code: 'Space' });
    expect(screen.getByRole('button', { name: 'Play composition' })).toBeInTheDocument();
  });

  it('lets the keyboard adjust the preview volume slider', async () => {
    await openEditor();
    const slider = screen.getByRole('slider', { name: 'Preview volume' });
    const before = Number(slider.getAttribute('aria-valuenow'));
    expect(before).toBe(90);
    slider.focus();
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    await waitFor(() => {
      const after = Number(screen.getByRole('slider', { name: 'Preview volume' }).getAttribute('aria-valuenow'));
      expect(after).toBeLessThan(before);
    });
  });

  it('seeks with the timeline keyboard shortcuts', async () => {
    await openEditor();
    const timeline = screen.getByRole('slider', { name: 'Timeline position' });
    expect(Number(timeline.getAttribute('aria-valuenow'))).toBe(0);
    timeline.focus();

    fireEvent.keyDown(timeline, { key: 'ArrowRight' });
    await waitFor(() =>
      expect(Number(screen.getByRole('slider', { name: 'Timeline position' }).getAttribute('aria-valuenow'))).toBe(1),
    );

    fireEvent.keyDown(timeline, { key: 'ArrowRight', shiftKey: true });
    await waitFor(() =>
      expect(Number(screen.getByRole('slider', { name: 'Timeline position' }).getAttribute('aria-valuenow'))).toBe(6),
    );

    fireEvent.keyDown(timeline, { key: 'ArrowLeft', shiftKey: true });
    await waitFor(() =>
      expect(Number(screen.getByRole('slider', { name: 'Timeline position' }).getAttribute('aria-valuenow'))).toBe(1),
    );

    fireEvent.keyDown(timeline, { key: 'Home' });
    await waitFor(() =>
      expect(Number(screen.getByRole('slider', { name: 'Timeline position' }).getAttribute('aria-valuenow'))).toBe(0),
    );
  });
});
