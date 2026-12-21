/**
 * Token-level WCAG 2.2 contrast checks.
 *
 * axe cannot evaluate colour contrast in jsdom (no layout engine), so this test
 * does the arithmetic directly on the design tokens that every colour class
 * resolves to. It covers the semantic text pairs, status badges over their soft
 * tints, and filled controls with their labels.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/design/tokens.css'), 'utf8');

type TokenMap = Record<string, string>;

function parseBlock(block: string): TokenMap {
  const tokens: TokenMap = {};
  for (const match of block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    if (name && value) tokens[name.slice(2)] = value.trim();
  }
  return tokens;
}

const lightStart = css.indexOf(":root[data-theme='light']");
const darkTokens = parseBlock(css.slice(0, lightStart));
const lightOverrides = parseBlock(css.slice(lightStart));
const lightTokens: TokenMap = { ...darkTokens, ...lightOverrides };

function rgb(value: string): [number, number, number] {
  const hex = value.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) throw new Error(`Not a plain hex colour: ${value}`);
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Composite an `rgba(...)` token over an opaque surface. */
function blend(rgba: string, background: string): string {
  const match = rgba.match(/rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)/);
  if (!match) throw new Error(`Not an rgba colour: ${rgba}`);
  const [, r, g, b, alpha] = match.map(Number) as unknown as [string, number, number, number, number];
  const [br, bg, bb] = rgb(background);
  const mix = (foreground: number, back: number) => Math.round(foreground * alpha + back * (1 - alpha));
  return `#${[mix(r, br), mix(g, bg), mix(b, bb)].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

const SURFACES = ['bg-app', 'surface-1', 'surface-2', 'surface-3', 'surface-hover', 'surface-active', 'surface-inset'];

function expectPair(theme: TokenMap, foreground: string, background: string, minimum = 4.5) {
  const fg = theme[foreground];
  const bg = theme[background];
  expect(fg, `${foreground} must be defined`).toBeTruthy();
  expect(bg, `${background} must be defined`).toBeTruthy();
  const ratio = contrast(fg!, bg!);
  expect(ratio, `${foreground} on ${background} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum);
}

describe.each([
  ['dark', darkTokens],
  ['light', lightTokens],
] as const)('%s theme contrast', (_name, theme) => {
  it('body and metadata text meets AA on every surface', () => {
    for (const surface of SURFACES) {
      expectPair(theme, 'text-primary', surface);
      expectPair(theme, 'text-secondary', surface);
      expectPair(theme, 'text-tertiary', surface);
    }
  });

  it('status text meets AA over its soft tint', () => {
    const pairs: [string, string, string][] = [
      ['brand', 'brand-soft', 'surface-1'],
      ['success', 'success-soft', 'surface-1'],
      ['warning', 'warning-soft', 'surface-1'],
      ['danger', 'danger-soft', 'surface-1'],
      ['info', 'info-soft', 'surface-1'],
    ];
    for (const [foreground, soft, base] of pairs) {
      const background = blend(theme[soft]!, theme[base]!);
      const ratio = contrast(theme[foreground]!, background);
      expect(ratio, `${foreground} on ${soft} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('filled controls carry their labels', () => {
    expectPair(theme, 'brand-contrast', 'brand-solid');
    expectPair(theme, 'brand-contrast', 'brand-solid-hover');
    expectPair(theme, 'brand-contrast', 'danger-solid');
    expectPair(theme, 'brand-contrast', 'danger-solid-hover');
    expectPair(theme, 'text-inverse', 'text-primary');
  });

  it('focus rings remain visible against surfaces (3:1 non-text)', () => {
    for (const surface of ['bg-app', 'surface-1', 'surface-2']) {
      expectPair(theme, 'focus-ring', surface, 3);
    }
  });
});
