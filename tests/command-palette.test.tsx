import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '@/app/App';
import { resetDatabase } from './helpers/db';

async function openDashboard() {
  window.location.hash = '#/';
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Studio' });
  return user;
}

function openPalette() {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
}

describe('command palette', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
  });

  it('opens with Ctrl+K and navigates with the keyboard', async () => {
    const user = await openDashboard();
    openPalette();

    const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
    const input = screen.getByLabelText('Search commands');
    await user.type(input, 'footage');
    expect(screen.queryByRole('option', { name: /new project/i })).not.toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Footage library' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/library/footage');
  });

  it('runs an action, then closes with Escape', async () => {
    const user = await openDashboard();
    openPalette();
    const input = await screen.findByLabelText('Search commands');
    await user.type(input, 'appearance');
    expect(screen.getByRole('option', { name: /switch to light appearance/i })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Command palette' }), { key: 'Enter' });
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));

    openPalette();
    const reopened = await screen.findByRole('dialog', { name: 'Command palette' });
    fireEvent.keyDown(reopened, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument(),
    );
  });

  it('reports no matches instead of pretending to act', async () => {
    const user = await openDashboard();
    openPalette();
    await user.type(await screen.findByLabelText('Search commands'), 'zzzz');
    expect(screen.getByText(/No commands match/)).toBeInTheDocument();
  });
});
