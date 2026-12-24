import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { App } from '@/app/App';
import { resetDatabase } from './helpers/db';

/**
 * Automated accessibility smoke tests with axe-core.
 *
 * jsdom has no layout engine, so rules that depend on geometry (notably
 * colour contrast) cannot be evaluated here and are disabled. Manual contrast
 * and keyboard checks are documented in docs/VERIFICATION.md instead of being
 * claimed as automated coverage.
 */
async function analyse(container: HTMLElement) {
  const results = await axe.run(container, {
    // axe talks to same-origin frames over postMessage, which jsdom cannot
    // answer, so embedded live-page previews (iframes) are not traversed here.
    // Their `frame-title` rule still runs on the iframe element itself, and
    // each preview carries a descriptive title in the real app.
    iframes: false,
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: false },
      'landmark-unique': { enabled: false },
    },
  });
  return results.violations.map((violation) => ({
    id: violation.id,
    help: violation.help,
    nodes: violation.nodes.map((node) => node.target.join(' ')),
  }));
}

describe('accessibility', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
  });

  it('dashboard has no axe violations', async () => {
    render(<App />);
    await screen.findByText(/start your first composition/i);
    expect(await analyse(document.body)).toEqual([]);
  }, 20_000);

  it('library and settings pages have no axe violations', async () => {
    for (const route of ['#/library/footage', '#/library/effects', '#/library/visualisers', '#/settings', '#/projects']) {
      window.location.hash = route;
      const view = render(<App />);
      await screen.findByRole('heading', { level: 1 });
      const violations = await analyse(document.body);
      expect({ route, violations }).toEqual({ route, violations: [] });
      view.unmount();
    }
  }, 40_000);

  it('editor has no axe violations across steps', async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/start your first composition/i);
    await user.click(screen.getAllByRole('button', { name: /new project/i })[0]!);
    await screen.findByRole('heading', { name: 'Media' });

    for (const step of ['Media', 'Lyrics', 'Effects', 'Export']) {
      await user.click(screen.getByRole('button', { name: new RegExp(`^${step}`) }));
      expect({ step, violations: await analyse(document.body) }).toEqual({ step, violations: [] });
    }
  }, 30_000);
});
