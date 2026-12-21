import { beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { App } from '@/app/App';
import { resetDatabase } from './helpers/db';

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path));

/** MD5s of the files copied verbatim from apps/web/app/brand (main @ 4ac4d4a). */
const UPSTREAM_MD5: Record<string, string> = {
  'public/brand/favicon.svg': '2c8683f9fbc561a0d5eb54c54741209a',
  'public/brand/logo.svg': '4ba2f681c66bdf41a6be3e5dd3baf9a4',
  'public/brand/logo-light.svg': '3b1bc0cc5ce5a1dff4f2a65096b33787',
  'public/brand/icon-192.png': 'beffaf513e433554129e416a3aa206b6',
  'public/brand/icon-512.png': 'd0f6fec259e0f7d9485b975fbfa0afc9',
  'public/brand/icon-maskable-512.png': '5e93e7595999552b379bef5da528811f',
  'public/brand/apple-touch-icon.png': 'a339ec5a9c42bf07cc5665c8d7183941',
};

function pngSize(path: string) {
  const bytes = read(path);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('brand assets', () => {
  beforeEach(async () => {
    await resetDatabase();
    localStorage.clear();
    window.location.hash = '#/';
  });

  it('ships the upstream KEFE artwork byte-for-byte', () => {
    for (const [path, expected] of Object.entries(UPSTREAM_MD5)) {
      expect(existsSync(resolve(root, path)), `${path} is missing`).toBe(true);
      expect(createHash('md5').update(read(path)).digest('hex'), path).toBe(expected);
    }
  });

  it('keeps the official colours and drops the placeholder icon', () => {
    const favicon = read('public/brand/favicon.svg').toString('utf8');
    expect(favicon).toContain('#F6F6F3');
    expect(favicon).toContain('#3070D0');
    expect(favicon).toContain('<title id="favTitle">KEFE</title>');

    expect(read('public/brand/logo.svg').toString('utf8')).toContain('#3070D0');
    expect(read('public/brand/logo-light.svg').toString('utf8')).toContain('#F4F4F6');

    expect(existsSync(resolve(root, 'public/favicon.svg'))).toBe(false);
    expect(existsSync(resolve(root, 'public/brand/wordmark.svg'))).toBe(false);
  });

  it('wires the favicon, touch icon and manifest into the document shell', () => {
    const html = read('index.html').toString('utf8');
    expect(html).toContain('href="./brand/favicon.svg"');
    expect(html).toContain('href="./brand/apple-touch-icon.png"');
    expect(html).toContain('href="./manifest.webmanifest"');
    expect(html).not.toContain('href="/favicon.svg"');
  });

  it('declares a manifest whose icons exist at their stated sizes', () => {
    const manifest = JSON.parse(read('public/manifest.webmanifest').toString('utf8')) as {
      name: string;
      start_url: string;
      theme_color: string;
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
    };

    expect(manifest.name).toBe('Kefe Studio');
    expect(manifest.start_url).toBe('./');
    expect(manifest.theme_color).toBe('#0a0a0b');
    expect(manifest.icons).toHaveLength(4);

    for (const icon of manifest.icons) {
      const path = join('public', icon.src.replace(/^\//, ''));
      expect(existsSync(resolve(root, path)), `${icon.src} is missing`).toBe(true);
      if (icon.type === 'image/png') {
        const [width, height] = icon.sizes.split('x').map(Number);
        expect(pngSize(path)).toEqual({ width, height });
      } else {
        expect(icon.type).toBe('image/svg+xml');
        expect(icon.sizes).toBe('any');
      }
    }

    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  });

  it('ships the supplied still wordmark alongside the vector artwork', () => {
    const still = 'public/brand/kefe-logo.jpg';
    expect(existsSync(resolve(root, still)), `${still} is missing`).toBe(true);
    expect(read(still).subarray(0, 2).toString('hex')).toBe('ffd8');
  });

  it('ships themed animated wordmarks for the home page', () => {
    for (const name of [
      'public/brand/kefe-animated-light.gif',
      'public/brand/kefe-animated-dark.gif',
    ]) {
      expect(existsSync(resolve(root, name)), `${name} is missing`).toBe(true);
      expect(read(name).subarray(0, 4).toString('ascii')).toBe('GIF8');
    }
    for (const name of [
      'public/brand/kefe-animated-light.webp',
      'public/brand/kefe-animated-dark.webp',
    ]) {
      expect(existsSync(resolve(root, name)), `${name} is missing`).toBe(true);
      const bytes = read(name);
      expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
  });

  it('uses the themed animated wordmark on the home page by default', async () => {
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    const logo = screen.getByRole('img', { name: 'KEFE' });
    expect(logo.querySelector('img')?.getAttribute('src')).toBe('./brand/kefe-animated-dark.gif');
    expect(logo.querySelector('source')?.getAttribute('srcset')).toBe('./brand/kefe-animated-dark.webp');
  });

  it('uses the static wordmark when motion is reduced', async () => {
    localStorage.setItem('kefe-studio:reduce-motion', 'true');
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Studio' });
    const logo = screen.getByRole('img', { name: 'KEFE' });
    expect(logo.querySelector('img')?.getAttribute('src')).toBe('./brand/logo-light.svg');
    expect(logo.querySelector('source')).toBeNull();
  });

  it('renders the official wordmark in the app chrome', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Studio' })).toBeInTheDocument();

    const home = screen.getByRole('button', { name: 'Kefe Studio home' });
    expect(home.querySelector('img[src="./brand/logo.svg"]')).not.toBeNull();
    expect(home.querySelector('img[src="./brand/logo-light.svg"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
  });
});
