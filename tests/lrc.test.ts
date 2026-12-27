import { describe, expect, it } from 'vitest';
import {
  distributeTimings,
  formatTimestamp,
  lyricsFromText,
  parseLrc,
  parseTimestamp,
  reconcileLyrics,
  serialiseLrc,
  serialiseSrt,
  shiftLyrics,
} from '@/features/lyrics/lrc';
import type { LyricLine } from '@/domain/project';

describe('timestamps', () => {
  it('parses clock and plain-second formats', () => {
    expect(parseTimestamp('1:02.500')).toBe(62_500);
    expect(parseTimestamp('0:03')).toBe(3_000);
    expect(parseTimestamp('12:00.05')).toBe(720_050);
    expect(parseTimestamp('83.5')).toBe(83_500);
    expect(parseTimestamp('nonsense')).toBeNull();
    expect(parseTimestamp('1:99')).toBeNull();
  });

  it('formats milliseconds for the timing editor', () => {
    expect(formatTimestamp(62_500)).toBe('1:02.500');
    expect(formatTimestamp(0)).toBe('0:00.000');
    expect(formatTimestamp(-5)).toBe('0:00.000');
  });
});

describe('parseLrc', () => {
  it('reads timestamps, metadata and offset', () => {
    const source = [
      '[ti:Test song]',
      '[ar:Artist]',
      '[offset:+500]',
      '[00:01.00]First line',
      '[00:03.25]Second line',
      '[00:05.00]',
    ].join('\n');
    const parsed = parseLrc(source);
    expect(parsed.lines).toHaveLength(2);
    expect(parsed.lines[0]).toMatchObject({ text: 'First line', startMs: 1_000 });
    expect(parsed.lines[1]).toMatchObject({ text: 'Second line', startMs: 3_250 });
    expect(parsed.offsetMs).toBe(500);
  });

  it('expands repeated timestamps and sorts lines', () => {
    const parsed = parseLrc('[00:10.00][00:20.00]Chorus\n[00:05.00]Verse');
    expect(parsed.lines.map((line) => line.startMs)).toEqual([5_000, 10_000, 20_000]);
    expect(parsed.lines.filter((line) => line.text === 'Chorus')).toHaveLength(2);
  });

  it('parses enhanced LRC word timestamps and assigns word end times', () => {
    const parsed = parseLrc('[00:01.00]<00:01.00>Hello <00:01.50>world!\n[00:03.00]Next line');
    expect(parsed.lines[0]).toMatchObject({
      text: 'Hello world!',
      words: [
        { text: 'Hello ', startMs: 1_000, endMs: 1_500 },
        { text: 'world!', startMs: 1_500, endMs: 3_000 },
      ],
    });
  });

  it('keeps untimed text separate', () => {
    const parsed = parseLrc('A plain line\n[00:01.00]Timed');
    expect(parsed.plain).toEqual(['A plain line']);
    expect(parsed.lines).toHaveLength(1);
  });
});

describe('serialisation', () => {
  const lines: LyricLine[] = [
    { id: 'a', text: 'One', startMs: 1_000 },
    { id: 'b', text: 'Two', startMs: 61_500 },
  ];

  it('round-trips through LRC', () => {
    const text = serialiseLrc(lines, { title: 'Round trip', offsetMs: 0 });
    const parsed = parseLrc(text);
    expect(parsed.lines.map((line) => line.text)).toEqual(['One', 'Two']);
    expect(parsed.lines[0]?.startMs).toBeCloseTo(1_000, -1);
    expect(parsed.lines[1]?.startMs).toBeCloseTo(61_500, -1);
  });

  it('round-trips enhanced LRC word timings', () => {
    const timed: LyricLine[] = [{
      id: 'word-timed',
      text: 'Hello world!',
      startMs: 1_000,
      words: [
        { text: 'Hello ', startMs: 1_000, endMs: 1_500 },
        { text: 'world!', startMs: 1_500, endMs: 3_000 },
      ],
    }, { id: 'next', text: 'Next', startMs: 3_000 }];
    const parsed = parseLrc(serialiseLrc(timed));
    expect(parsed.lines[0]?.words).toEqual(timed[0]?.words);
  });

  it('writes SRT cues with bounded ends', () => {
    const srt = serialiseSrt(lines);
    expect(srt).toContain('00:00:01,000 --> 00:01:01,500');
    expect(srt).toContain('One');
    expect(srt).toContain('Two');
  });

  it('splits free-form text into clean lines', () => {
    expect(lyricsFromText('  a \n\n b \n')).toEqual(['a', 'b']);
  });
});

describe('timing operations', () => {
  it('distributes lines inside the usable duration', () => {
    const lines = distributeTimings(['a', 'b', 'c'], 60);
    expect(lines).toHaveLength(3);
    expect(lines[0]!.startMs).toBeGreaterThan(0);
    expect(lines[1]!.startMs).toBeGreaterThan(lines[0]!.startMs);
    expect(lines[2]!.startMs).toBeLessThan(60_000);
  });

  it('reuses ids for unchanged text when redistributing', () => {
    const existing: LyricLine[] = [{ id: 'keep', text: 'a', startMs: 400 }];
    const lines = distributeTimings(['a', 'b'], 20, { existing });
    expect(lines[0]?.id).toBe('keep');
  });

  it('preserves timing for unchanged lines and fills new ones', () => {
    const previous: LyricLine[] = [
      { id: 'one', text: 'One', startMs: 2_000 },
      { id: 'three', text: 'Three', startMs: 9_000 },
    ];
    const next = reconcileLyrics(['One', 'Two', 'Three'], previous, 12);
    expect(next.map((line) => line.text)).toEqual(['One', 'Two', 'Three']);
    expect(next[0]?.id).toBe('one');
    expect(next[0]?.startMs).toBe(2_000);
    expect(next[2]?.startMs).toBe(9_000);
    expect(next[1]!.startMs).toBeGreaterThan(2_000);
    expect(next[1]!.startMs).toBeLessThan(9_000);
  });

  it('shifts word timing with its parent lyric line', () => {
    const shifted = shiftLyrics([{
      id: 'timed', text: 'hello', startMs: 1_000,
      words: [{ text: 'hello', startMs: 1_000, endMs: 1_500 }],
    }], 250);
    expect(shifted[0]?.words?.[0]).toEqual({ text: 'hello', startMs: 1_250, endMs: 1_750 });
  });

  it('shifts lines without going negative', () => {
    const shifted = shiftLyrics([{ id: 'a', text: 'x', startMs: 80 }], -500);
    expect(shifted[0]?.startMs).toBe(0);
    const later = shiftLyrics([{ id: 'a', text: 'x', startMs: 80 }], 120);
    expect(later[0]?.startMs).toBe(200);
  });
});
