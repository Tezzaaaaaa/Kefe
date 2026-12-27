import { describe, expect, it } from 'vitest';
import { resolveLyricView } from '@/engine/text';
import type { LyricLine } from '@/domain/project';

const lines: LyricLine[] = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].map(
  (text, index) => ({ id: `line-${index}`, text, startMs: index * 1000 }),
);

const viewAt = (timeMs: number, offsetMs = 0) => resolveLyricView(lines, offsetMs, timeMs, 60_000);

describe('lyric history', () => {
  it('lists the lines before the active one, oldest first', () => {
    const view = viewAt(3500);
    expect(view.index).toBe(3);
    expect(view.text).toBe('four');
    expect(view.history?.map((entry) => entry.text)).toEqual(['one', 'two', 'three']);
  });

  it('carries the timing of each past line', () => {
    const view = viewAt(3500);
    expect(view.history?.at(-1)).toEqual({ text: 'three', startMs: 2000, endMs: 3000 });
  });

  it('keeps a short window so a long song cannot grow the frame', () => {
    const view = viewAt(9500);
    expect(view.index).toBe(9);
    expect(view.history).toHaveLength(8);
    expect(view.history?.[0]?.text).toBe('two');
    expect(view.history?.at(-1)?.text).toBe('nine');
  });

  it('is empty before the first line and when there are no lyrics', () => {
    expect(viewAt(0).history).toEqual([]);
    expect(resolveLyricView([], 0, 5000, 60_000).history).toEqual([]);
  });

  it('shifts the history timings with the lyric offset', () => {
    const view = viewAt(3500, 1500);
    expect(view.index).toBe(2);
    expect(view.history?.map((entry) => entry.startMs)).toEqual([1500, 2500]);
  });

  it('exposes vocal end and previous vocal end for spring handoffs', () => {
    const timed: LyricLine[] = [
      { id: 'a', text: 'first', startMs: 0, words: [{ text: 'first', startMs: 0, endMs: 700 }] },
      { id: 'b', text: 'second', startMs: 1200, words: [{ text: 'second', startMs: 1200, endMs: 1900 }] },
    ];
    const view = resolveLyricView(timed, 100, 1400, 10_000);
    expect(view.previousEndMs).toBe(800);
    expect(view.lineEndMs).toBe(2000);
    expect(view.nextStartMs).toBe(2000);
    expect(view.wordElapsedMs).toEqual([100]);
    expect(view.wordDurationMs).toEqual([700]);
  });
});
