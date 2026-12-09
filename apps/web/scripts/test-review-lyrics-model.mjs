import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../app/lyrics/lyric-model.js', import.meta.url), 'utf8');
const scope = {};
runInNewContext(source, scope);
const M = scope.kefeLyricModel;

// BOM, metadata, multiple stamps, offsets, and malformed timestamps.
const parsed = M.finalize(M.parseLrc('\uFEFF[ti:Song]\n[offset:-500]\n[00:01.00][00:02.00] chorus\n[00:99.00] invalid'));
assert.deepEqual(Array.from(parsed, line => [line.text, line.time]), [['chorus', 1.5], ['chorus', 2.5], ['invalid', 99.5]]);

// Word data is sorted, clipped to following starts, and receives a usable minimum duration.
const cleaned = M.finalize([{ text: 'one two three', time: 1, endTime: 4, manualEnd: true, words: [
  { text: 'two', time: 2, endTime: 3.5 },
  { text: 'one', time: 1, endTime: 3 },
  { text: 'three', time: 3, endTime: 2 },
] }]);
assert.deepEqual(Array.from(cleaned[0].words, word => [word.text, word.time, word.endTime]), [
  ['one', 1, 2], ['two', 2, 3], ['three', 3, 4],
]);

// Editing changes text without shifting same-count measured words; changing token count re-estimates.
const measured = M.finalize([{ text: 'Hold me', time: 1, endTime: 5, manualEnd: true, words: [
  { text: 'Hold', time: 1, endTime: 2 }, { text: 'me', time: 3, endTime: 4 },
] }]);
const typo = M.setLineText(measured, 0, 'Hold us');
assert.deepEqual(Array.from(typo[0].words, word => [word.text, word.time]), [['Hold', 1], ['us', 3]]);
const rewritten = M.setLineText(measured, 0, 'Keep us close');
assert.equal(rewritten[0].words.length, 3);
assert.deepEqual(Array.from(rewritten[0].words, word => word.text), ['Keep', 'us', 'close']);

// Split/merge and word-start editing preserve line order and positive word spans.
const sourceLines = M.finalize([{ text: 'we go home', time: 1, endTime: 4, manualEnd: true }]);
const split = M.splitAtWord(sourceLines, 0, 2);
assert.deepEqual(Array.from(split, line => line.text), ['we go', 'home']);
const merged = M.mergeWithNext(split, 0);
assert.deepEqual(Array.from(merged, line => line.text), ['we go home']);
const timed = M.setWordStart(sourceLines, 0, 1, 2.4);
assert.equal(timed[0].words[1].time, 2.4);
assert.ok(timed[0].words.every(word => word.endTime > word.time));

// Plain lyric auto-timing stays ordered and within non-negative timestamps.
const auto = M.autoTimePlain('first line\nsecond line\nthird line', 30, 2);
assert.equal(auto.length, 3);
assert.ok(auto.every(line => line.time >= 2));
assert.ok(auto[0].time < auto[1].time && auto[1].time < auto[2].time);

console.log('PASS: lyric parsing, offsets, word cleanup, edit invariants, split/merge, and plain-text timing');
