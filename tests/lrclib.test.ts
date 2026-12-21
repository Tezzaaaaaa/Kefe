import { describe, expect, it, vi } from 'vitest';
import {
  buildTrackQuery,
  chooseRecord,
  cleanTrackName,
  lookupLyrics,
  queryFromFilename,
  readAudioTags,
} from '@/features/lyrics/lrclib';

function syncsafe(size: number): number[] {
  return [(size >> 21) & 0x7f, (size >> 14) & 0x7f, (size >> 7) & 0x7f, size & 0x7f];
}

function textFrame(id: string, text: string): number[] {
  const body = [3, ...Array.from(new TextEncoder().encode(text))];
  const size = body.length;
  return [...Array.from(new TextEncoder().encode(id)), (size >> 24) & 0xff, (size >> 16) & 0xff, (size >> 8) & 0xff, size & 0xff, 0, 0, ...body];
}

function taggedFile(tags: { title?: string; artist?: string; album?: string }, name = 'track.mp3'): File {
  const frames = [
    ...(tags.title ? textFrame('TIT2', tags.title) : []),
    ...(tags.artist ? textFrame('TPE1', tags.artist) : []),
    ...(tags.album ? textFrame('TALB', tags.album) : []),
  ];
  const header = [0x49, 0x44, 0x33, 3, 0, 0, ...syncsafe(frames.length)];
  return new File([new Uint8Array([...header, ...frames])], name, { type: 'audio/mpeg' });
}

describe('filename queries', () => {
  it('cleans track numbers, extensions and marketing brackets', () => {
    expect(cleanTrackName('03. Artist - Song (Official Audio).mp3')).toBe('Artist - Song');
    expect(cleanTrackName('my_song_[lyrics].wav')).toBe('my song');
  });

  it('splits artist and title on a spaced dash only', () => {
    expect(queryFromFilename('01 - Nova - Hold the Light.mp3')).toMatchObject({
      artist: 'Nova',
      title: 'Hold the Light',
      source: 'filename',
    });
    expect(queryFromFilename('Hold the Light.mp3')).toMatchObject({ title: 'Hold the Light' });
  });
});

describe('ID3 tags', () => {
  it('reads TIT2/TPE1/TALB from an ID3v2.3 header', async () => {
    const tags = await readAudioTags(taggedFile({ title: 'Night Drive', artist: 'Nova', album: 'Signals' }));
    expect(tags).toMatchObject({ title: 'Night Drive', artist: 'Nova', album: 'Signals', source: 'tags' });
  });

  it('falls back to the filename when a file has no tags', async () => {
    const query = await buildTrackQuery(new File(['x'], 'Nova - Night Drive.mp3'), 212);
    expect(query).toMatchObject({ artist: 'Nova', title: 'Night Drive', durationSeconds: 212 });
  });
});

describe('record choice', () => {
  const query = { title: 'Night Drive', artist: 'Nova', durationSeconds: 212, source: 'tags' as const };

  it('prefers a synced match with a close duration', () => {
    const record = chooseRecord(
      [
        { trackName: 'Night Drive', artistName: 'Nova', duration: 212, syncedLyrics: '[00:01.00]one' },
        { trackName: 'Night Drive', artistName: 'Nova', duration: 260, syncedLyrics: '[00:01.00]two' },
        { trackName: 'Night Drive', artistName: 'Someone', duration: 211, syncedLyrics: null },
      ],
      query,
    );
    expect(record?.syncedLyrics).toBe('[00:01.00]one');
  });

  it('rejects unrelated songs even when they have synced lyrics', () => {
    expect(
      chooseRecord(
        [{ trackName: 'Entirely Different', artistName: 'Another Band', duration: 212, syncedLyrics: '[00:01.00]x' }],
        query,
      ),
    ).toBeNull();
  });
});

describe('lookupLyrics', () => {
  const file = taggedFile({ title: 'Night Drive', artist: 'Nova' });

  it('returns timed lines and the matched recording', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          trackName: 'Night Drive',
          artistName: 'Nova',
          albumName: 'Signals',
          duration: 212,
          syncedLyrics: '[00:05.50]First line\n[00:09.00]Second line\n',
        },
      ],
    });
    const result = await lookupLyrics(file, { durationSeconds: 212, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.status).toBe('found');
    if (result.status !== 'found') return;
    expect(result.lines.map((line) => line.text)).toEqual(['First line', 'Second line']);
    expect(result.lines[0]?.startMs).toBe(5500);
    expect(result.match).toMatchObject({ artist: 'Nova', title: 'Night Drive', album: 'Signals' });
    const url = String(fetchImpl.mock.calls[0]?.[0]);
    expect(url).toContain('track_name=Night+Drive');
    expect(url).toContain('artist_name=Nova');
  });

  it('reports unsynced when only plain lyrics exist', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ trackName: 'Night Drive', artistName: 'Nova', plainLyrics: 'words' }],
    });
    const result = await lookupLyrics(file, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.status).toBe('unsynced');
  });

  it('reports none for an empty result list', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
    const result = await lookupLyrics(file, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.status).toBe('none');
  });

  it('reports network failures without inventing lyrics', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('offline'));
    const result = await lookupLyrics(file, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.status).toBe('error');
    if (result.status === 'error') expect(result.message).toContain('offline');
  });
});
