/* Tags from every supported container must be read, and the lyric lookup must survive the
   usual spelling differences between a file's tags and LRCLIB. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.window = {};
for (const file of ['track-metadata.js', 'lyric-search.js']) new Function(readFileSync(new URL(`../app/lyrics/${file}`, import.meta.url), 'utf8'))();
const { read } = window.kefeTrackMetadata, search = window.kefeLyricSearch;

const be = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const le = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const syncsafe = n => Buffer.from([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
const cat = (...parts) => Buffer.concat(parts.map(p => Buffer.from(p)));
const box = (type, ...children) => { const body = cat(...children); return cat(be(8 + body.length), Buffer.from(type, 'latin1'), body); };
const want = { title: 'Die With a Smile (Remastered)', artist: 'Lady Gaga & Bruno Mars', album: 'MAYHEM' };

const atom = (name, value) => box(name, box('data', be(1), be(0), Buffer.from(value)));
const moov = box('moov', box('udta', box('meta', be(0), box('ilst', atom('©nam', want.title), atom('©ART', want.artist), atom('©alb', want.album)))));
const ftyp = box('ftyp', Buffer.from('M4A \0\0\0\0'));

const frame = (id, value, version) => { const body = cat([3], Buffer.from(value)); return cat(Buffer.from(id), version === 4 ? syncsafe(body.length) : be(body.length), [0, 0], body); };
const id3 = version => { const frames = cat(frame('TIT2', want.title, version), frame('TPE1', want.artist, version), frame('TALB', want.album, version)); return cat(Buffer.from('ID3'), [version, 0, 0], syncsafe(frames.length), frames); };

const comments = () => { const list = [`TITLE=${want.title}`, `ARTIST=${want.artist}`, `ALBUM=${want.album}`]; return cat(le(1), Buffer.from('k'), le(list.length), ...list.map(v => cat(le(Buffer.byteLength(v)), Buffer.from(v)))); };
const flac = (() => { const c = comments(); return cat(Buffer.from('fLaC'), [0x84, 0, 0, c.length], c); })();
const ogg = (() => { const c = cat(Buffer.from('OpusTags'), comments()); return cat(Buffer.from('OggS'), Buffer.alloc(22), [1, c.length], c); })();
const info = (id, value) => { const v = Buffer.from(value + '\0'); return cat(Buffer.from(id), le(v.length), v, v.length & 1 ? [0] : []); };
const wav = (() => { const list = cat(Buffer.from('INFO'), info('INAM', want.title), info('IART', want.artist), info('IPRD', want.album)); return cat(Buffer.from('RIFF'), le(0), Buffer.from('WAVE'), Buffer.from('LIST'), le(list.length), list); })();

for (const [name, bytes] of Object.entries({
  'm4a, tags first': cat(ftyp, moov), 'm4a, tags after the audio': cat(ftyp, box('mdat', Buffer.alloc(5000)), moov),
  'mp3 id3v2.3': id3(3), 'mp3 id3v2.4': id3(4), flac, opus: ogg, wav,
})) {
  const got = await read(new Blob([bytes]));
  assert.deepEqual({ title: got.title, artist: got.artist, album: got.album }, want, name);
}

const hit = { id: 1, trackName: 'Die With A Smile', artistName: 'Lady Gaga, Bruno Mars', albumName: 'Die With A Smile', duration: 252, syncedLyrics: '[00:01.00] one' };
const query = { ...want, duration: 251 };
let calls = [];
let found = await search.find(query, async url => { calls.push(url); return url.includes('/get?') ? null : [hit]; });
assert.equal(found.result.kind, 'synced', 'different edition and artist spelling still matches');
assert.equal(found.result.loose, false);
assert.equal(calls.length, 2, 'stops at the first good result');

found = await search.find({ ...query, duration: 300 }, async url => (url.includes('/get?') ? null : [hit]));
assert.equal(found.result.loose, true, 'a different length is offered but flagged');
found = await search.find(query, async url => (url.includes('/get?') ? null : [{ ...hit, syncedLyrics: null, plainLyrics: 'one' }]));
assert.equal(found.result.kind, 'plain', 'untimed words beat nothing');
found = await search.find(query, async url => (url.includes('/get?') ? null : [{ ...hit, artistName: 'Someone Else' }]));
assert.equal(found.result, null, 'never takes another artist');
found = await search.find(query, async () => { throw new Error('offline'); });
assert.equal(found.unreachable, true);
assert.equal(search.normalize('좋은 날'), '좋은 날'.normalize('NFKD'), 'non-Latin titles survive normalising');
assert.equal(search.cleanTitle('Song (Official Video)'), 'Song');
assert.equal(search.cleanTitle('(I Can’t Get No) Satisfaction'), '(I Can’t Get No) Satisfaction');

const editor = readFileSync(new URL('../app/editor.js', import.meta.url), 'utf8');
assert.match(editor, /const lyricsLookup=meta\.title&&!state\.lines\.length\?loadAutomaticLyrics\(\)/, 'upload starts the lyric search by itself');
console.log('Lyric fetch test passed: M4A, MP3, FLAC, Opus and WAV tags read; lookup falls back correctly.');
