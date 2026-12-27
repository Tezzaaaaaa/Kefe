/**
 * Lyric parsing, timing utilities and interchange formats.
 *
 * Pure functions with no DOM access so they are unit tested directly.
 */
import type { LyricLine } from '@/domain/project';
import { createId } from '@/lib/id';

const TIMESTAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

/** Parse `mm:ss`, `mm:ss.xx`, `mm:ss.xxx` or plain seconds into milliseconds. */
export function parseTimestamp(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const clockMatch = trimmed.match(/^(\d{1,3}):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (clockMatch) {
    const minutes = Number(clockMatch[1]);
    const seconds = Number(clockMatch[2]);
    const fractionRaw = clockMatch[3] ?? '0';
    const fraction = Number(fractionRaw.padEnd(3, '0'));
    if (seconds > 59 || fraction > 999) return null;
    return minutes * 60_000 + seconds * 1000 + fraction;
  }
  const numeric = Number(trimmed.replace(',', '.'));
  if (Number.isFinite(numeric) && numeric >= 0) return Math.round(numeric * 1000);
  return null;
}

/** Format milliseconds as `m:ss.mmm`, suitable for the timing editor and LRC. */
export function formatTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const minutes = Math.floor(safe / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export interface ParsedLrc {
  lines: LyricLine[];
  /** Text before the first timestamp, if the file carried any. */
  plain: string[];
  offsetMs: number;
}

/** Parse LRC content. Supports multiple timestamps per line and an `[offset:]` tag. */
export function parseLrc(source: string): ParsedLrc {
  const plain: string[] = [];
  const collected: { startMs: number; text: string; words?: { text: string; startMs: number; endMs: number }[] }[] = [];
  let offsetMs = 0;
  const wordTimestamp = /<(\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?)>/g;

  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const offsetTag = line.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (offsetTag) {
      offsetMs = Number(offsetTag[1] ?? 0);
      continue;
    }
    const stamps: number[] = [];
    TIMESTAMP.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP.exec(line)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fractionRaw = match[3] ?? '0';
      const fraction = Number(fractionRaw.padEnd(3, '0').slice(0, 3));
      stamps.push(minutes * 60_000 + seconds * 1000 + fraction);
    }
    const rawText = line.replace(TIMESTAMP, '').trim();
    if (stamps.length === 0) {
      if (!/^\[[a-z]+:.*\]$/i.test(line)) plain.push(line);
      continue;
    }
    wordTimestamp.lastIndex = 0;
    const text = rawText.replace(wordTimestamp, '').trim();
    wordTimestamp.lastIndex = 0;
    if (!text) continue;

    const markers = [...rawText.matchAll(wordTimestamp)];
    const words = markers.flatMap((marker, index) => {
      const markerIndex = marker.index ?? 0;
      const segmentStart = markerIndex + marker[0].length;
      const nextMarker = markers[index + 1];
      const segmentEnd = nextMarker?.index ?? rawText.length;
      const segment = rawText.slice(segmentStart, segmentEnd);
      const startMs = parseTimestamp(marker[1] ?? '') ?? stamps[0] ?? 0;
      const endMs = nextMarker
        ? (parseTimestamp(nextMarker[1] ?? '') ?? startMs + 1)
        : startMs + 1;
      return segment.trim()
        ? [{ text: segment, startMs, endMs }]
        : [];
    });

    stamps.forEach((startMs) => collected.push({
      startMs: Math.max(0, startMs),
      text,
      ...(words.length ? { words } : {}),
    }));
  }

  collected.sort((a, b) => a.startMs - b.startMs);
  return {
    lines: collected.map((entry, index) => {
      const lineEnd = collected[index + 1]?.startMs ?? entry.startMs + 4000;
      const words = entry.words?.map((word, wordIndex, all) => ({
        ...word,
        endMs: all[wordIndex + 1]?.startMs ?? (word.endMs > word.startMs + 1 ? word.endMs : lineEnd),
      }));
      return {
        id: createId('line'),
        text: entry.text,
        startMs: entry.startMs,
        ...(words?.length ? { words } : {}),
      };
    }),
    plain,
    offsetMs,
  };
}

export function serialiseLrc(lines: LyricLine[], options: { offsetMs?: number; title?: string } = {}): string {
  const header = options.title ? `[ti:${options.title}]\n` : '';
  const offset = options.offsetMs ? `[offset:${Math.round(options.offsetMs)}]\n` : '';
  const body = lines
    .map((line) => `[${lrcTime(line.startMs)}]${line.words?.length ? line.words.map((word) => `<${lrcTime(word.startMs)}>${word.text}`).join('') + `<${lrcTime(line.words[line.words.length - 1]?.endMs ?? line.startMs)}>` : line.text}`)
    .join('\n');
  return `${header}${offset}${body}\n`;
}

function lrcTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const minutes = Math.floor(safe / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

/** SRT cue export for lyric videos (each line is one cue). */
export function serialiseSrt(lines: LyricLine[], fallbackDurationMs = 4000): string {
  return lines
    .map((line, index) => {
      const start = line.startMs;
      const next = lines[index + 1]?.startMs ?? start + fallbackDurationMs;
      const end = Math.max(start + 400, next);
      return `${index + 1}\n${srtTime(start)} --> ${srtTime(end)}\n${line.text}\n`;
    })
    .join('\n');
}

function srtTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

/** Split free-form text into trimmed, non-empty lines. */
export function lyricsFromText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Reconcile edited text with existing timing: unchanged lines keep their start
 * time, removed lines disappear, new lines are placed evenly between their
 * neighbours.
 */
export function reconcileLyrics(
  nextTexts: string[],
  previous: LyricLine[],
  durationSeconds: number,
): LyricLine[] {
  const durationMs = Math.max(1000, durationSeconds * 1000);
  const remaining = [...previous];
  const result: LyricLine[] = [];

  for (const text of nextTexts) {
    const matchIndex = remaining.findIndex((line) => line.text === text);
    if (matchIndex >= 0) {
      const [match] = remaining.splice(matchIndex, 1);
      if (match) result.push({ ...match, text });
    } else {
      result.push({ id: createId('line'), text, startMs: -1 });
    }
  }

  // Fill unresolved timings by spreading between resolved neighbours.
  result.forEach((line, index) => {
    if (line.startMs >= 0) return;
    let prevMs = 0;
    for (let i = index - 1; i >= 0; i -= 1) {
      const candidate = result[i];
      if (candidate && candidate.startMs >= 0) {
        prevMs = candidate.startMs;
        break;
      }
    }
    let nextMs = durationMs;
    for (let i = index + 1; i < result.length; i += 1) {
      const candidate = result[i];
      if (candidate && candidate.startMs >= 0) {
        nextMs = candidate.startMs;
        break;
      }
    }
    const gap = Math.max(400, (nextMs - prevMs) / 2);
    line.startMs = Math.min(durationMs - 400, Math.max(0, Math.round(prevMs + gap)));
  });

  return result;
}

/**
 * Spread lines evenly across the usable duration.
 * `leadIn` and `tail` are fractions of the duration left silent.
 */
export function distributeTimings(
  texts: string[],
  durationSeconds: number,
  options: { leadIn?: number; tail?: number; existing?: LyricLine[] } = {},
): LyricLine[] {
  const durationMs = Math.max(1000, durationSeconds * 1000);
  const leadIn = durationMs * (options.leadIn ?? 0.08);
  const tail = durationMs * (options.tail ?? 0.06);
  const usable = Math.max(500, durationMs - leadIn - tail);
  const count = Math.max(1, texts.length);
  const step = usable / count;
  const previous = options.existing ?? [];
  return texts.map((text, index) => {
    const match = previous.find((line) => line.text === text);
    return {
      id: match?.id ?? createId('line'),
      text,
      startMs: Math.round(leadIn + step * index),
      ...(match?.words ? { words: match.words } : {}),
    };
  });
}

/** Add or subtract a fixed offset from every line, clamped at zero. */
export function shiftLyrics(lines: LyricLine[], deltaMs: number): LyricLine[] {
  return lines.map((line) => ({
    ...line,
    startMs: Math.max(0, Math.round(line.startMs + deltaMs)),
    ...(line.words ? { words: line.words.map((word) => ({
      ...word,
      startMs: Math.max(0, Math.round(word.startMs + deltaMs)),
      endMs: Math.max(0, Math.round(word.endMs + deltaMs)),
    })) } : {}),
  }));
}
