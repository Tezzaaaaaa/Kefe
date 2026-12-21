/**
 * LRCLIB lookup for synced lyrics.
 *
 * This is metadata matching, not speech recognition: the track's ID3 tags (or
 * `Artist - Title` filename) identify a recording, LRCLIB returns its timed
 * lyrics and Studio imports them. When there is no confident match the caller
 * receives an explicit `none`/`unsynced` result rather than invented lines.
 */
import type { LyricLine } from '@/domain/project';
import { parseLrc } from './lrc';

const API = 'https://lrclib.net/api/search';
const TIMEOUT_MS = 8000;
const MAX_TAG_BYTES = 1024 * 1024;

export interface TrackQuery {
  title: string;
  artist?: string;
  album?: string;
  durationSeconds?: number;
  /** Where the title/artist came from, for honest UI copy. */
  source: 'tags' | 'filename';
}

export interface TrackMatch {
  title: string;
  artist: string;
  album?: string;
  durationSeconds?: number;
}

export type LyricsLookup =
  | {
      status: 'found';
      match: TrackMatch;
      lines: LyricLine[];
      offsetMs: number;
      query: TrackQuery;
    }
  | {
      status: 'none' | 'unsynced' | 'error';
      query: TrackQuery;
      message?: string;
    };

interface LrclibRecord {
  trackName?: unknown;
  artistName?: unknown;
  albumName?: unknown;
  duration?: unknown;
  instrumental?: unknown;
  syncedLyrics?: unknown;
}

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Remove marketing noise from a filename-derived title. */
export function cleanTrackName(raw: string): string {
  return clean(
    raw
      .replace(/\.(mp3|wav|m4a|aac|flac|ogg|opus|mp4|webm|mov)$/i, '')
      .replace(/^\s*\d{1,3}\s*[.)_-]\s+/, '')
      .replace(/\((?:official|lyrics?|audio|video|visuali[sz]er|hd|hq|explicit)[^)]*\)/gi, '')
      .replace(/\[(?:official|lyrics?|audio|video|visuali[sz]er|hd|hq|explicit)[^\]]*\]/gi, '')
      .replace(/[_.]+/g, ' '),
  );
}

/** Split `Artist - Title` filenames; otherwise the whole name is the title. */
export function queryFromFilename(name: string): TrackQuery {
  const base = cleanTrackName(name);
  const match = base.match(/^(.{1,80}?)\s+[-–—]\s+(.{1,120})$/);
  if (match) {
    return { artist: clean(match[1] ?? ''), title: clean(match[2] ?? ''), source: 'filename' };
  }
  return { title: base, source: 'filename' };
}

function decodeText(bytes: Uint8Array, encoding: number): string {
  if (encoding === 1) {
    // UTF-16 with BOM; fall back to UTF-16LE when the BOM is absent.
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (encoding === 2) return new TextDecoder('utf-16be').decode(bytes);
  if (encoding === 3) return new TextDecoder('utf-8').decode(bytes);
  return new TextDecoder('latin1').decode(bytes);
}

/** Read ID3v2 TIT2/TPE1/TALB text frames from the first megabyte of a file. */
export async function readAudioTags(file: File): Promise<Partial<TrackQuery>> {
  try {
    const head = new Uint8Array(await file.slice(0, MAX_TAG_BYTES).arrayBuffer());
    if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return {};
    const major = head[3] ?? 0;
    const size = ((head[6] ?? 0) & 0x7f) * 0x200000 + ((head[7] ?? 0) & 0x7f) * 0x4000 + ((head[8] ?? 0) & 0x7f) * 0x80 + ((head[9] ?? 0) & 0x7f);
    const end = Math.min(head.length, 10 + size);
    const frames = new Map<string, string>();
    let offset = 10;
    while (offset + 10 < end) {
      const id = new TextDecoder('latin1').decode(head.subarray(offset, offset + 4));
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const frameSize =
        major >= 4
          ? ((head[offset + 4] ?? 0) & 0x7f) * 0x200000 + ((head[offset + 5] ?? 0) & 0x7f) * 0x4000 + ((head[offset + 6] ?? 0) & 0x7f) * 0x80 + ((head[offset + 7] ?? 0) & 0x7f)
          : (((head[offset + 4] ?? 0) << 24) |
              ((head[offset + 5] ?? 0) << 16) |
              ((head[offset + 6] ?? 0) << 8) |
              (head[offset + 7] ?? 0)) >>>
            0;
      if (!Number.isFinite(frameSize) || frameSize <= 0 || offset + 10 + frameSize > end) break;
      const body = head.subarray(offset + 10, offset + 10 + frameSize);
      if (body.length > 1 && (id === 'TIT2' || id === 'TPE1' || id === 'TALB')) {
        const encoding = body[0] ?? 0;
        frames.set(id, clean(decodeText(body.subarray(1), encoding)));
      }
      offset += 10 + frameSize;
    }
    return {
      ...(frames.get('TIT2') ? { title: frames.get('TIT2') } : {}),
      ...(frames.get('TPE1') ? { artist: frames.get('TPE1') } : {}),
      ...(frames.get('TALB') ? { album: frames.get('TALB') } : {}),
      source: 'tags',
    };
  } catch {
    return {};
  }
}

/** Build the best available query from tags, falling back to the filename. */
export async function buildTrackQuery(file: File, durationSeconds?: number): Promise<TrackQuery> {
  const fallback = queryFromFilename(file.name);
  const tags = await readAudioTags(file);
  const title = tags.title?.trim();
  const artist = tags.artist?.trim();
  if (!title) return { ...fallback, durationSeconds };
  const hasTags = Boolean(title || artist);
  return {
    title,
    ...(artist ? { artist } : fallback.artist ? { artist: fallback.artist } : {}),
    ...(tags.album ? { album: tags.album } : {}),
    ...(durationSeconds ? { durationSeconds } : {}),
    source: hasTags ? 'tags' : fallback.source,
  };
}

function normalise(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function similarity(a: string, b: string): number {
  const left = normalise(a);
  const right = normalise(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  if (left.includes(right) || right.includes(left)) return 0.82;
  const leftTokens = new Set(left.split(' '));
  const rightTokens = new Set(right.split(' '));
  let shared = 0;
  for (const token of leftTokens) if (rightTokens.has(token)) shared += 1;
  return (2 * shared) / (leftTokens.size + rightTokens.size || 1);
}

/** Rank a candidate list; synced lyrics and a close duration break ties. */
export function chooseRecord(records: LrclibRecord[], query: TrackQuery): LrclibRecord | null {
  let best: { record: LrclibRecord; score: number } | null = null;
  for (const record of records) {
    const synced = typeof record.syncedLyrics === 'string' ? record.syncedLyrics.trim() : '';
    if (!synced) continue;
    if (record.instrumental === true) continue;
    const title = typeof record.trackName === 'string' ? record.trackName : '';
    const artist = typeof record.artistName === 'string' ? record.artistName : '';
    let score = similarity(title, query.title);
    if (query.artist) score = score * 0.72 + similarity(artist, query.artist) * 0.28;
    if (query.durationSeconds && typeof record.duration === 'number') {
      const delta = Math.abs(record.duration - query.durationSeconds);
      score += delta <= 2 ? 0.12 : delta <= 5 ? 0.07 : delta <= 12 ? 0.03 : -0.08 * Math.min(1, delta / 60);
    }
    if (!best || score > best.score) best = { record, score };
  }
  if (!best) return null;
  // Reject wildly different songs; duration alone must not rescue a bad title.
  return best.score >= 0.55 ? best.record : null;
}

function toMatch(record: LrclibRecord): TrackMatch {
  return {
    title: typeof record.trackName === 'string' ? record.trackName : 'Unknown track',
    artist: typeof record.artistName === 'string' ? record.artistName : 'Unknown artist',
    ...(typeof record.albumName === 'string' && record.albumName ? { album: record.albumName } : {}),
    ...(typeof record.duration === 'number' ? { durationSeconds: record.duration } : {}),
  };
}

/** Search LRCLIB and return timed lines, or an explicit no-match result. */
export async function lookupLyrics(
  file: File,
  options: { durationSeconds?: number; fetchImpl?: typeof fetch } = {},
): Promise<LyricsLookup> {
  const query = await buildTrackQuery(file, options.durationSeconds);
  if (!query.title) {
    return { status: 'none', query, message: 'The file has no usable title.' };
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { status: 'error', query, message: 'This browser cannot make network requests.' };
  }
  const params = new URLSearchParams({ track_name: query.title });
  if (query.artist) params.set('artist_name', query.artist);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${API}?${params.toString()}`, {
      headers: { Accept: 'application/json', 'Lrclib-Client': 'KefeStudio/0.1' },
      signal: controller.signal,
    });
    if (!response.ok) {
      return { status: 'error', query, message: `LRCLIB responded ${response.status}.` };
    }
    const payload: unknown = await response.json();
    const records = Array.isArray(payload) ? (payload as LrclibRecord[]) : [];
    const record = chooseRecord(records, query);
    if (!record) {
      if (records.length === 0) {
        return { status: 'none', query, message: 'Nothing matched on LRCLIB.' };
      }
      const anySynced = records.some((entry) => typeof entry.syncedLyrics === 'string' && entry.syncedLyrics.trim());
      return {
        status: anySynced ? 'none' : 'unsynced',
        query,
        message: anySynced ? 'No close enough match.' : 'Matches were found, but without synced lyrics.',
      };
    }
    const parsed = parseLrc(String(record.syncedLyrics ?? ''));
    if (parsed.lines.length === 0) {
      return { status: 'unsynced', query, message: 'The matched release has no timed lines.' };
    }
    return {
      status: 'found',
      match: toMatch(record),
      lines: parsed.lines,
      offsetMs: parsed.offsetMs,
      query,
    };
  } catch (cause) {
    const message =
      cause instanceof DOMException && cause.name === 'AbortError'
        ? 'The lyrics service timed out.'
        : cause instanceof Error
          ? cause.message
          : 'The lyrics service could not be reached.';
    return { status: 'error', query, message };
  } finally {
    clearTimeout(timer);
  }
}
