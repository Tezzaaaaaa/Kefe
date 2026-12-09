import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../app/lyrics/auto-sync.js', import.meta.url), 'utf8');
const sandbox = { module: { exports: {} }, console, Math, Number, String, Array, Object, Map, Set, Uint8Array, Uint16Array, Float64Array };
runInNewContext(source, sandbox);
const autoSync = sandbox.module.exports;

const recognized = [
  ['intro', 0, 0.3], ['we', 1, 1.2], ['go', 1.3, 1.5], ['home', 1.6, 2],
  ['we', 4, 4.2], ['go', 4.3, 4.5], ['home', 4.6, 5],
];
const result = autoSync.align(recognized, '[Verse 1]\nwe go home\n[Verse 2]\nwe go home');
assert.equal(result.words, 6);
assert.equal(result.matched, 6);
assert.match(result.lrc, /\[00:01\.00\].*<00:01\.30>go/);
assert.match(result.lrc, /\[00:04\.00\].*<00:04\.30>go/);
assert.deepEqual(Array.from(result.lineStarts), [1, 4]);

// ASR insertions and skipped lyric words should not derail monotonic matching.
const withInsertion = [
  ['well', 0, 0.2], ['we', 0.5, 0.7], ['can', 0.8, 1], ['go', 1.1, 1.3], ['home', 1.4, 1.7],
];
const partial = autoSync.align(withInsertion, 'we go home');
assert.ok(partial.matched >= 2, 'alignment retains high-confidence words around inserted ASR words');
assert.ok(partial.lineStarts[0] >= 0.5);

assert.throws(() => autoSync.align([['noise', 0, 0.2], ['crowd', 0.3, 0.5]], 'unrelated words'), /No lyric words matched/);
const report = autoSync.validateReport({ words: 10, matched: 2, lines: 3, measuredLineIndexes: [0], matchScores: [0.6], lineStarts: [1, 1.01, 3] });
assert.equal(report.coverage, 0.2);
assert.ok(report.warnings.some(warning => warning.includes('Low measured-word coverage')));
assert.ok(report.warnings.some(warning => warning.includes('weak lyric-text matches')));
assert.ok(report.warnings.some(warning => warning.includes('nearly identical')));

console.log('PASS: auto-sync repeated phrases, ASR insertions, poor-match rejection, and timing quality warnings');
