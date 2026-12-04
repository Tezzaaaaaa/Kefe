import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const scope = {};
runInNewContext(read('app/lyrics/lyric-model.js'), scope);
const M = scope.kefeLyricModel;
for (const [time, digits, expected] of [[59.999, 2, '01:00.00'], [3599.999, 2, '60:00.00'], [59.6, 0, '01:00'], [59.999, 3, '00:59.999'], [3600, 3, '60:00.000']]) {
  assert.equal(M.fmtStamp(time, digits), expected);
}
assert.equal(M.srtStamp(3599.9996), '01:00:00,000');
const enhanced = M.finalize(M.parseLrc('[00:01.23] <00:01.23>one <00:01.55>two\n[00:02.00] three'));
const restored = M.finalize(M.parseLrc(M.toLrc(enhanced, { words: true })));
assert.deepEqual(Array.from(restored, l => [l.text, l.time]), Array.from(enhanced, l => [l.text, l.time]));
assert.equal(restored[0].words[1].time, 1.55);
function seconds(stamp) { const [h, m, s] = stamp.replace(',', '.').split(':').map(Number); return h * 3600 + m * 60 + s; }
for (const starts of [[0, .1, .2], [0, 0, .1], [59.999, 60, 60.001], [0, .0001, .0002, .001]]) {
  const srt = M.toSrt(M.finalize(starts.map((time, i) => ({ text: `word${i}`, time }))));
  const cues = [...srt.matchAll(/(\d+:\d+:\d+,\d+) --> (\d+:\d+:\d+,\d+)/g)].map(m => [seconds(m[1]), seconds(m[2])]);
  assert.ok(cues.length);
  cues.forEach(([start, end], i) => {
    assert.ok(end > start, 'SRT cues must have positive duration');
    if (i) assert.ok(cues[i - 1][1] <= start, 'SRT cues must not overlap');
  });
  starts.forEach((_, i) => assert.ok(srt.includes(`word${i}`), 'simultaneous text is preserved'));
}
const handlers = {}, deleted = [];
/* Derive the current shell cache from sw.js so this cleanup check never goes
   stale when the cache version is bumped. */
const swSource = read('sw.js');
const currentCache = /const CACHE = '(kefe-shell-v\d+)'/.exec(swSource)?.[1];
assert.ok(currentCache, 'sw.js must declare a kefe-shell-vN cache');
const staleCaches = ['kefe-shell-v1', 'kefe-shell-v10', 'kefe-shell-v11'].filter(key => key !== currentCache);
runInNewContext(swSource, {
  self: { addEventListener: (name, fn) => handlers[name] = fn, clients: { claim: async () => {} } },
  caches: { keys: async () => [...staleCaches, currentCache, 'kefe-models', 'other-project-v1'], delete: async key => deleted.push(key) },
});
let activation;
handlers.activate({ waitUntil: promise => activation = promise });
await activation;
assert.deepEqual(deleted, staleCaches);
console.log('PASS: lyric timestamp boundaries, SRT overlap/duplicate handling, LRC round-trip and scoped cache cleanup');
