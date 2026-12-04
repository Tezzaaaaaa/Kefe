import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const source = read('../app/export/export-engine-mediabunny.js');
const html = read('../editor.source.html');
const editor = read('../app/editor.js');
const pkg = JSON.parse(read('../package.json'));
const lock = read('../../../pnpm-lock.yaml');

assert.equal(pkg.dependencies.mediabunny, '1.66.5', 'Mediabunny is pinned');
assert.equal(pkg.dependencies['@mediabunny/aac-encoder'], '1.66.5', 'AAC fallback is pinned');
assert.match(lock, /mediabunny@1\.66\.5:/, 'Mediabunny is present in the pnpm lockfile');
assert.match(lock, /@mediabunny\/aac-encoder@1\.66\.5/, 'AAC fallback is present in the pnpm lockfile');

assert.match(source, /from 'mediabunny'/);
assert.match(source, /from '@mediabunny\/aac-encoder'/);
assert.match(source, /new MB\.Output/);
assert.match(source, /new MB\.CanvasSource/);
assert.match(source, /new MB\.AudioSampleSource/);
assert.match(source, /output\.finalize\(\)/);
assert.match(source, /registerAacEncoder\(\)/);
assert.doesNotMatch(source, /inspectOutput|AudioSampleSink/, 'the writer does not re-open its own file after muxing');
assert.match(source, /if \(!videoPackets \|\| !audioPackets\)/, 'only a genuinely unencodable file fails');

assert.match(html, /type="module" src="\.\/app\/export\/export-engine-mediabunny\.js"/);
assert.doesNotMatch(html, /vendor\/(?:mp4-muxer|webm-muxer)\/.*\.js/);
assert.match(editor, /kefe-export-engine-ready/);
assert.match(editor, /engine\.mediabunnyReady/);
console.log('PASS: Mediabunny/AAC dependency pins, local module wiring, single-pass delivery and editor readiness gate');
