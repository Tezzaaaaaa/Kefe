import { describe, expect, it } from 'vitest';
import { formatBytes, formatClock, formatTimecode, pluralize, clamp } from '@/lib/format';
import { validateMediaFile, MEDIA_ACCEPT, mediaKindLabel } from '@/features/media/validation';
import { anchorY, applyCasing, limitVisibleWords, resolveLyricView, visibleWordCount, withAlpha, wrapText } from '@/engine/text';
import { createMockContext } from './helpers/canvas';

const ctx = createMockContext();

function file(name: string, type: string, bytes = 8): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe('format helpers', () => {
  it('formats clocks and timecodes', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(61)).toBe('1:01');
    expect(formatClock(3661)).toBe('1:01:01');
    expect(formatClock(-4)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatTimecode(61.5, 30)).toBe('01:01:15');
    expect(formatTimecode(0.99, 10)).toBe('00:00:09');
  });

  it('formats bytes and plurals', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(999)).toBe('999 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(25 * 1024 * 1024)).toBe('25 MB');
    expect(pluralize(1, 'project')).toBe('1 project');
    expect(pluralize(2, 'project')).toBe('2 projects');
    expect(pluralize(3, 'match', 'matches')).toBe('3 matches');
    expect(clamp(12, 0, 10)).toBe(10);
  });
});

describe('media validation', () => {
  it('accepts supported audio and video by MIME', () => {
    expect(validateMediaFile(file('track.mp3', 'audio/mpeg'))).toEqual({ ok: true, kind: 'audio' });
    expect(validateMediaFile(file('track.wav', 'audio/wav'))).toEqual({ ok: true, kind: 'audio' });
    expect(validateMediaFile(file('clip.mp4', 'video/mp4'))).toEqual({ ok: true, kind: 'video' });
    expect(validateMediaFile(file('clip.webm', 'video/webm'))).toEqual({ ok: true, kind: 'video' });
  });

  it('falls back to extensions when the MIME is missing', () => {
    expect(validateMediaFile(file('song.flac', ''))).toEqual({ ok: true, kind: 'audio' });
    expect(validateMediaFile(file('movie.mov', 'application/octet-stream'))).toEqual({
      ok: true,
      kind: 'video',
    });
  });

  it('rejects empty, oversized and unsupported files with actionable copy', () => {
    const empty = validateMediaFile(file('empty.mp3', 'audio/mpeg', 0));
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.message).toMatch(/empty/i);

    const big = new File([new Uint8Array(10)], 'big.wav', { type: 'audio/wav' });
    Object.defineProperty(big, 'size', { value: 300 * 1024 * 1024 });
    const oversized = validateMediaFile(big);
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.message).toMatch(/250 MB/);

    const unsupported = validateMediaFile(file('notes.txt', 'text/plain'));
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) expect(unsupported.message).toMatch(/MP3/);
  });

  it('exports an accept list and kind labels', () => {
    expect(MEDIA_ACCEPT).toContain('audio/*');
    expect(MEDIA_ACCEPT).toContain('.flac');
    expect(mediaKindLabel('audio')).toBe('Audio');
    expect(mediaKindLabel('video')).toBe('Video');
  });
});

describe('text engine', () => {
  it('wraps on word boundaries within the measured width', () => {
    ctx.font = '20px sans-serif';
    const lines = wrapText(ctx, 'one two three four five six', 120, 0);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe('one two three four five six');
    for (const line of lines) {
      expect(ctx.measureText(line).width).toBeLessThanOrEqual(120);
    }
    expect(wrapText(ctx, '   ', 100, 0)).toEqual([]);
  });

  it('applies casing rules', () => {
    expect(applyCasing('Hold the light', 'upper')).toBe('HOLD THE LIGHT');
    expect(applyCasing('Hold The Light', 'lower')).toBe('hold the light');
    expect(applyCasing('hold the light', 'title')).toBe('Hold The Light');
    expect(applyCasing('Hold the Light', 'none')).toBe('Hold the Light');
  });

  it('anchors type vertically', () => {
    expect(anchorY('upper', 1000)).toBe(300);
    expect(anchorY('center', 1000)).toBe(500);
    expect(anchorY('lower', 1000)).toBe(720);
  });

  it('converts colours to rgba and clamps alpha', () => {
    expect(withAlpha('#ff0000', 0.5)).toBe('rgba(255, 0, 0, 0.5)');
    expect(withAlpha('#f00', 2)).toBe('rgba(255, 0, 0, 1)');
    expect(withAlpha('rgb(10, 20, 30)', 0.25)).toBe('rgba(10, 20, 30, 0.25)');
    expect(withAlpha('currentColor', 0.5)).toBe('currentColor');
  });

  it('limits the active lyric to a moving window of the requested word count', () => {
    const text = 'One two three four five six';
    expect(limitVisibleWords(text, 6, 0.5)).toBe(text);
    expect(limitVisibleWords(text, 2, 0)).toBe('One two');
    expect(limitVisibleWords(text, 2, 0.5)).toBe('three four');
    expect(limitVisibleWords(text, 2, 1)).toBe('five six');
    expect(limitVisibleWords(text, 0, 0)).toBe('One');
    expect(limitVisibleWords(text, -3, 0)).toBe('One');
    expect(limitVisibleWords(text, 2, Number.NaN)).toBe('One two');
    expect(limitVisibleWords(text, 2, 2)).toBe('five six');
    expect(limitVisibleWords('  One   two  three ', 2, 0)).toBe('One two');
    expect(limitVisibleWords('   ', 2, 0.5)).toBe('');
    expect(visibleWordCount({})).toBe(40);
    expect(visibleWordCount({ visibleWords: 3 })).toBe(3);
    expect(visibleWordCount({ visibleWords: 0 })).toBe(1);
    expect(visibleWordCount({ visibleWords: 999 })).toBe(40);
    expect(visibleWordCount({ visibleWords: '3' })).toBe(40);
  });

  it('resolves word-level progress and neighbouring lyric rows', () => {
    const lines = [
      { id: 'a', text: 'First', startMs: 0, words: [{ text: 'First', startMs: 0, endMs: 1000 }] },
      { id: 'b', text: 'Second line', startMs: 1000, words: [
        { text: 'Second ', startMs: 1000, endMs: 1500 },
        { text: 'line', startMs: 1500, endMs: 2500 },
      ] },
      { id: 'c', text: 'Third', startMs: 3000 },
    ];
    const view = resolveLyricView(lines, 0, 1750, 5000);
    expect(view.previousLines).toEqual(['First']);
    expect(view.nextLines).toEqual(['Third']);
    expect(view.wordProgress).toEqual([1, 0.25]);
    expect(view.wordTexts).toEqual(['Second ', 'line']);
  });

  it('resolves the active lyric line and progress', () => {
    const lines = [
      { id: 'a', text: 'First', startMs: 1000 },
      { id: 'b', text: 'Second', startMs: 5000 },
    ];
    const before = resolveLyricView(lines, 0, 500, 10_000);
    expect(before.upcoming).toBe(true);
    expect(before.hasLyrics).toBe(true);
    expect(before.text).toBe('');

    const middle = resolveLyricView(lines, 0, 3000, 10_000);
    expect(middle.text).toBe('First');
    expect(middle.nextText).toBe('Second');
    expect(middle.progress).toBeCloseTo(0.5, 2);

    const after = resolveLyricView(lines, 0, 9000, 10_000);
    expect(after.text).toBe('Second');
    expect(after.progress).toBe(1);

    const empty = resolveLyricView([], 0, 0, 10_000);
    expect(empty.hasLyrics).toBe(false);
  });
});
