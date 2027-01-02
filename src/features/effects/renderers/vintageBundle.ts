/**
 * Vintage Bundle: a hand-drawn type-specimen poster that sets each lyric line.
 *
 * The line is locked up as an extruded headline, one giant hero word and a
 * monoline script tail, framed by double rules, corner words and two roundels
 * (line number and timecode). Each face is swappable; every bundled option is
 * SIL OFL, so it is free for commercial use. Motion is a pure function of time
 * and audio, so exports match the preview.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readNumber, readString } from '@/engine/contracts';
import { applyCasing, fontSpec } from '@/engine/text';
import { ensureStackLoaded } from '@/features/typography/fonts';
import { hashNoise } from '../shared';
import { paperTooth, softVignette } from '../premiumFinish';

type C = CanvasRenderingContext2D;

interface Face { id: string; name: string; stack: string; }

export const HEADLINE_FACES: Face[] = [
  { id: 'bigshot', name: 'Bigshot One (closest)', stack: '"Bigshot One", Georgia, serif' },
  { id: 'rye', name: 'Rye', stack: '"Rye", Georgia, serif' },
  { id: 'sancreek', name: 'Sancreek', stack: '"Sancreek", Georgia, serif' },
  { id: 'chunk', name: 'Chunk Five', stack: '"ChunkFive", "Chunk Five", Georgia, serif' },
];
export const SCRIPT_FACES: Face[] = [
  { id: 'damion', name: 'Damion (closest)', stack: '"Damion", cursive' },
  { id: 'yellowtail', name: 'Yellowtail', stack: '"Yellowtail", cursive' },
  { id: 'grand', name: 'Grand Hotel', stack: '"Grand Hotel", cursive' },
  { id: 'lobster', name: 'Lobster Two', stack: '"Lobster Two", cursive' },
];
export const DETAIL_FACES: Face[] = [
  { id: 'patrick', name: 'Patrick Hand SC (closest)', stack: '"Patrick Hand SC", sans-serif' },
  { id: 'jost', name: 'Jost', stack: '"Jost", sans-serif' },
  { id: 'oswald', name: 'Oswald', stack: '"Oswald", sans-serif' },
];
const BOLD_SANS = '"Secular One", "Jost", sans-serif';

const PALETTES = [
  { id: 'olive', name: 'Olive + mustard', paper: '#ecdfd3', face: '#c89a39', ink: '#313c1d' },
  { id: 'navy', name: 'Navy + rust', paper: '#eee3cf', face: '#bd5a31', ink: '#1d2b45' },
  { id: 'wine', name: 'Wine + rose', paper: '#f1e2d8', face: '#d3786c', ink: '#4a1622' },
  { id: 'night', name: 'Night print', paper: '#1b1d15', face: '#d9ab45', ink: '#7a8a4c' },
];
type Palette = (typeof PALETTES)[number];

const SMALL_WORDS = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'for', 'with', 'i', 'you', 'my', 'me', 'it', 'is', 'that', 'this']);

const unit = (v: number) => Math.max(0, Math.min(1, v));

export interface BundleParts { top: number[]; hero: number; tail: number[]; }

/** Pick the giant word, keeping reading order: headline, hero, script tail. */
export function bundleParts(words: string[]): BundleParts {
  const indexes = words.map((_, i) => i);
  let hero = 0;
  if (words.length === 2) hero = 1;
  else if (words.length > 2) {
    let best = -Infinity;
    words.forEach((word, i) => {
      const bare = word.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
      const score = bare.length - (SMALL_WORDS.has(bare) ? 20 : 0) - Math.abs(i - (words.length - 1) * 0.55) * 0.6;
      if (score > best) { best = score; hero = i; }
    });
  }
  return { top: indexes.slice(0, hero), hero, tail: indexes.slice(hero + 1) };
}

/** Balance words into rows of roughly `perRow` characters. */
function rowsOf(indexes: number[], words: string[], perRow: number): number[][] {
  if (!indexes.length) return [];
  const length = indexes.reduce((n, i) => n + words[i]!.length + 1, 0);
  const count = Math.max(1, Math.ceil(length / perRow));
  const rows: number[][] = [[]];
  let used = 0;
  for (const i of indexes) {
    const half = (words[i]!.length + 1) / 2;
    if (rows.at(-1)!.length && rows.length < count && used + half > (length / count) * rows.length) rows.push([]);
    rows.at(-1)!.push(i);
    used += half * 2;
  }
  return rows;
}

type Kind = 'headline' | 'hero' | 'script';
interface Row { kind: Kind; items: number[]; size: number; height: number; }

function clocksFor(frame: LyricFrame, count: number): number[] {
  const { line, time } = frame;
  const timed = line.wordElapsedMs;
  if (timed && timed.length === count) return timed.map((ms) => ms / 1000);
  const elapsed = time - line.startMs / 1000;
  const step = Math.min(0.2, ((line.endMs - line.startMs) / 2000) / Math.max(1, count));
  return Array.from({ length: count }, (_, i) => elapsed - i * step);
}

/** Shrink a face until `text` fits `maxWidth`, never above `size`. */
function fitSize(ctx: C, text: string, stack: string, size: number, maxWidth: number): number {
  ctx.font = fontSpec(size, 400, stack);
  return size * Math.min(1, maxWidth / Math.max(1, ctx.measureText(text).width));
}

function label(ctx: C, text: string, stack: string, x: number, y: number, size: number, maxWidth: number, colour: string, align: CanvasTextAlign): void {
  ctx.font = fontSpec(fitSize(ctx, text, stack, size, maxWidth), 400, stack);
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

/** Block-shadowed lettering: ink extrusion down-right, thin outline, flat face. */
function extruded(ctx: C, text: string, size: number, depth: number, face: string, ink: string): void {
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const steps = Math.ceil(depth / Math.max(1, size * 0.008));
  for (let s = steps; s > 0; s -= 1) {
    const d = (depth * s) / steps;
    ctx.strokeText(text, d, d);
    ctx.fillText(text, d, d);
  }
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = face;
  ctx.fillText(text, 0, 0);
}

function roundel(ctx: C, x: number, y: number, r: number, text: string, stack: string, palette: Palette): void {
  ctx.fillStyle = palette.ink;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.textBaseline = 'middle';
  label(ctx, text, stack, x, y + r * 0.06, r * 1.05, r * 1.55, palette.face, 'center');
  ctx.textBaseline = 'alphabetic';
}

/** Double rule band with a bold word at each end and a line of text between. */
function band(ctx: C, x: number, y: number, w: number, h: number, ends: [string, string], middle: string, detail: string, palette: Palette, wobble: number): void {
  ctx.fillStyle = palette.face;
  const t = Math.max(1.5, w * 0.0032);
  ctx.fillRect(x, y - wobble, w, t);
  ctx.fillRect(x, y + h - t + wobble, w, t);
  ctx.textBaseline = 'middle';
  const mid = y + h / 2;
  label(ctx, ends[0], BOLD_SANS, x, mid, h * 0.62, w * 0.16, palette.ink, 'left');
  label(ctx, ends[1], BOLD_SANS, x + w, mid, h * 0.62, w * 0.16, palette.ink, 'right');
  label(ctx, middle, detail, x + w / 2, mid, h * 0.62, w * 0.6, palette.ink, 'center');
  ctx.textBaseline = 'alphabetic';
}

const timecode = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const options = (faces: Face[]) => [...faces.map((f) => ({ value: f.id, label: f.name })), { value: 'project', label: 'Project typeface' }];

export const VINTAGE_BUNDLE_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'vintage-bundle',
  name: 'Vintage Bundle',
  description: 'A hand-drawn specimen poster: 3D headline, giant hero word, script tail and audio-reactive roundels.',
  category: 'Typography',
  fontStack: HEADLINE_FACES[0]!.stack,
  wordSync: true,
  previewCycle: 3.4,
  controls: [
    { key: 'headlineFont', label: 'Headline font', type: 'select', default: 'bigshot', options: options(HEADLINE_FACES) },
    { key: 'scriptFont', label: 'Script font', type: 'select', default: 'damion', options: options(SCRIPT_FACES) },
    { key: 'detailFont', label: 'Detail font', type: 'select', default: 'patrick', options: options(DETAIL_FACES) },
    { key: 'palette', label: 'Colours', type: 'select', default: 'olive', options: PALETTES.map((p) => ({ value: p.id, label: p.name })) },
    { key: 'stage', label: 'Stage', type: 'select', default: 'paper', options: [{ value: 'paper', label: 'Poster paper' }, { value: 'clear', label: 'Over background' }] },
    { key: 'depth', label: '3D depth', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
    { key: 'react', label: 'Audio reaction', type: 'slider', min: 0, max: 2, step: 0.05, default: 1, format: (v: number) => `${Math.round(v * 100)}%` },
  ],
  defaultConfig: { headlineFont: 'bigshot', scriptFont: 'damion', detailFont: 'patrick', palette: 'olive', stage: 'paper', depth: 1, react: 1 },
  draw(frame) {
    const { ctx, width, height, audio, line, time, config, typography, reduceMotion } = frame;
    const pick = (faces: Face[], key: string) => {
      const id = readString(config, key, faces[0]!.id);
      return id === 'project' ? frame.fontStack : (faces.find((f) => f.id === id) ?? faces[0]!).stack;
    };
    const headline = pick(HEADLINE_FACES, 'headlineFont');
    const script = pick(SCRIPT_FACES, 'scriptFont');
    const detail = pick(DETAIL_FACES, 'detailFont');
    for (const stack of [headline, script, detail, BOLD_SANS]) ensureStackLoaded(stack);

    const palette = PALETTES.find((p) => p.id === readString(config, 'palette', 'olive')) ?? PALETTES[0]!;
    const paper = readString(config, 'stage', 'paper') === 'paper';
    const react = reduceMotion ? 0 : readNumber(config, 'react', 1);
    const beat = audio.beat * react;
    const bass = audio.bass * react;
    const depthScale = readNumber(config, 'depth', 1);

    ctx.save();
    if (paper) {
      ctx.fillStyle = palette.paper;
      ctx.fillRect(0, 0, width, height);
      paperTooth(ctx, width, height, 11, 900, 0.05);
    }

    const portrait = height > width;
    const H = portrait ? Math.min(height * 0.84, width * 1.55) : height * 0.9;
    const W = portrait ? width * 0.9 : Math.min(width * 0.9, H * 1.55);
    const x = (width - W) / 2;
    const y = (height - H) / 2;
    if (!paper) {
      ctx.fillStyle = palette.paper;
      ctx.fillRect(x - W * 0.025, y - W * 0.025, W * 1.05, H + W * 0.05);
    }

    const bandH = Math.min(W * (portrait ? 0.095 : 0.066), H * 0.11);
    const wobble = (audio.treble * react) * bandH * 0.07 * Math.sin(time * 31);
    const previous = line.previousText.trim();
    const next = line.nextText.trim();
    band(ctx, x, y, W, bandH, ['ONLY', 'ONCE'], (previous || 'NOW PLAYING').toUpperCase(), detail, palette, wobble);
    band(ctx, x, y + H - bandH, W, bandH, ['UP', 'NEXT'], next ? `”${next.toUpperCase()}”` : 'THE END', detail, palette, -wobble);

    // Caption strip above the footer: roundels (portrait) and a live meter.
    const stripH = Math.min(W * (portrait ? 0.22 : 0.085), H * 0.16);
    const stripMid = y + H - bandH - stripH / 2 - H * 0.01;
    const bars = 9;
    const meterW = W * (portrait ? 0.22 : 0.11);
    ctx.fillStyle = palette.face;
    for (let i = 0; i < bars; i += 1) {
      const level = reduceMotion ? 0.4 : unit((audio.spectrum[i * 3 + 1] ?? 0) * react);
      const h = stripH * (0.12 + level * 0.6);
      ctx.fillRect(width / 2 - meterW / 2 + (meterW / bars) * i, stripMid - h / 2, (meterW / bars) * 0.65, h);
    }
    const roundR = portrait ? stripH * 0.46 : Math.min(W * 0.075, H * 0.12);
    const pulse = 1 + beat * 0.09 + bass * 0.04;
    const number = String(Math.max(0, line.index) + 1);
    if (!portrait) {
      ctx.textBaseline = 'middle';
      const capX = meterW / 2 + W * 0.025;
      const capSize = stripH * 0.28;
      label(ctx, 'A HANDDRAWN COLLECTION', BOLD_SANS, width / 2 - capX, stripMid - capSize * 0.6, capSize, W * 0.34, palette.ink, 'right');
      label(ctx, 'SET TO THE MUSIC', BOLD_SANS, width / 2 - capX, stripMid + capSize * 0.6, capSize, W * 0.34, palette.ink, 'right');
      label(ctx, 'SANS · SCRIPT · HANDDRAWN', BOLD_SANS, width / 2 + capX, stripMid - capSize * 0.6, capSize, W * 0.34, palette.ink, 'left');
      label(ctx, 'FOR VINTAGE MOOD', BOLD_SANS, width / 2 + capX, stripMid + capSize * 0.6, capSize, W * 0.34, palette.ink, 'left');
      ctx.textBaseline = 'alphabetic';
    }

    const zoneTop = y + bandH + H * 0.025;
    const zoneH = stripMid - stripH / 2 - H * 0.015 - zoneTop;
    const heroSide = portrait ? 0 : roundR * 2 + W * 0.03;
    const heroY = { mid: zoneTop + zoneH / 2 };

    const visible = line.text.trim().length > 0 && !line.upcoming;
    const words = visible ? applyCasing(line.text, typography.casing).split(/\s+/).filter(Boolean) : [];
    if (words.length) {
      const parts = bundleParts(words);
      const shown = (i: number, kind: Kind) => (kind === 'script' ? words[i]! : words[i]!.toUpperCase());
      const perRow = portrait ? 11 : 18;
      const rows: Row[] = [
        ...rowsOf(parts.top, words, perRow).map((items): Row => ({ kind: 'headline', items, size: 0, height: 0 })),
        { kind: 'hero', items: [parts.hero], size: 0, height: 0 },
        ...rowsOf(parts.tail, words, perRow * 1.5).map((items): Row => ({ kind: 'script', items, size: 0, height: 0 })),
      ];
      const userScale = typography.sizePct / 6;
      const grow = Math.max(0.7, Math.min(1.25, userScale));
      for (const row of rows) {
        const stack = row.kind === 'script' ? script : headline;
        const cap = zoneH * (row.kind === 'hero' ? 0.5 : row.kind === 'headline' ? 0.27 : 0.19) * grow;
        // The tail sits under the roundels; everything else stays between them.
        const room = row.kind === 'script' ? W * 0.97 : W - heroSide * 2;
        ctx.letterSpacing = row.kind === 'script' ? '0px' : `${cap * 0.045}px`;
        row.size = fitSize(ctx, row.items.map((i) => shown(i, row.kind)).join(' '), stack, cap, room * 0.93);
      }
      // The hero word stays clearly the biggest thing on the poster.
      const heroSize = rows.find((r) => r.kind === 'hero')!.size;
      for (const row of rows) {
        if (row.kind !== 'hero') row.size = Math.min(row.size, heroSize * (row.kind === 'headline' ? 0.72 : 0.6));
        row.height = row.size * (row.kind === 'script' ? 1.18 : 1.08);
      }
      const total = rows.reduce((n, r) => n + r.height, 0);
      const fit = Math.min(1, zoneH / total);
      const clocks = clocksFor(frame, words.length);
      const exit = reduceMotion ? 1 : unit((line.endMs / 1000 - time) / 0.22);
      let cursorY = zoneTop + (zoneH - total * fit) / 2;

      for (const row of rows) {
        const size = row.size * fit;
        const rowH = row.height * fit;
        const stack = row.kind === 'script' ? script : headline;
        if (row.kind === 'hero') heroY.mid = cursorY + rowH / 2;
        ctx.font = fontSpec(size, 400, stack);
        ctx.textAlign = 'left';
        const tracking = row.kind === 'script' ? '0px' : `${size * 0.045}px`;
        ctx.letterSpacing = tracking;
        const space = ctx.measureText(' ').width;
        const widths = row.items.map((i) => ctx.measureText(shown(i, row.kind)).width);
        let cursorX = width / 2 - (widths.reduce((n, w) => n + w + space, -space)) / 2;
        const baseline = cursorY + rowH * (row.kind === 'script' ? 0.74 : 0.84);
        row.items.forEach((i, n) => {
          const word = shown(i, row.kind);
          const wide = widths[n]!;
          const t = clocks[i]!;
          const left = cursorX;
          cursorX += wide + space;
          if (!reduceMotion && t <= 0) return;
          // Stamp on: lands oversized, settles with one small rebound.
          const arrive = reduceMotion ? 1 : 1 - Math.exp(-11 * t) * Math.cos(13 * t);
          const bump = row.kind === 'hero' ? beat * 0.07 : beat * 0.02;
          const scale = 1 + (1 - arrive) * 0.35 + bump;
          ctx.save();
          ctx.globalAlpha *= (reduceMotion ? 1 : unit(t / 0.07)) * exit;
          ctx.translate(left + wide / 2, baseline - size * 0.33);
          ctx.rotate((hashNoise(i + line.index * 7) - 0.5) * 0.02 * bass);
          ctx.scale(scale, scale);
          ctx.translate(-wide / 2, size * 0.33);
          ctx.font = fontSpec(size, 400, stack);
          ctx.textAlign = 'left';
          ctx.letterSpacing = tracking;
          if (row.kind === 'script') {
            ctx.fillStyle = palette.face;
            ctx.fillText(word, 0, 0);
          } else {
            const depth = size * (row.kind === 'hero' ? 0.11 : 0.13) * depthScale * (1 + beat * 0.5 + bass * 0.25);
            extruded(ctx, word, size, depth, palette.face, palette.ink);
          }
          ctx.restore();
        });
        cursorY += rowH;
      }
      ctx.letterSpacing = '0px';
    }

    if (portrait) {
      roundel(ctx, x + roundR, stripMid, roundR * pulse, number, script, palette);
      roundel(ctx, x + W - roundR, stripMid, roundR * pulse, timecode(time), script, palette);
    } else {
      roundel(ctx, x + roundR, heroY.mid, roundR * pulse, number, script, palette);
      roundel(ctx, x + W - roundR, heroY.mid, roundR * pulse, timecode(time), script, palette);
    }
    if (paper) softVignette(ctx, width, height, 0.1);
    ctx.restore();
  },
};
