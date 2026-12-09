import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const webRoot = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, webRoot), 'utf8');
const retired = [
  ['aura-serif', 'AuraSerif.woff2', 'AuraSerif'],
  ['block-party', 'BlockParty.woff2', 'BlockParty'],
  ['boulder', 'Boulder-Regular.woff2', 'Boulder'],
  ['bubblegum-display', 'BubblegumDisplay.woff2', 'BubblegumDisplay'],
  ['kefe-tracklist-cursive', 'KefeTracklistCursive-Regular.woff2', 'Kefe Tracklist Cursive'],
  ['vogue-noir', 'VogueNoir.woff2', 'VogueNoir'],
];
const typography = read('app/ui/typography.js');
const runtimeCss = readdirSync(new URL('assets/', webRoot))
  .filter(filename => /^style-.*\.css$/.test(filename))
  .map(filename => read(`assets/${filename}`))
  .join('\n');
assert.ok(runtimeCss, 'current generated shell stylesheet is present');
for (const [directory, filename, family] of retired) {
  assert.equal(existsSync(new URL(`fonts/${directory}/${filename}`, webRoot)), false, `${family} source asset was removed`);
  assert.equal(existsSync(new URL(`assets/${filename}`, webRoot)), false, `${family} compiled asset was removed`);
  assert.doesNotMatch(typography, new RegExp(`family:\\s*['\"]${family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['\"]`), `${family} is not registered for runtime font loading`);
  assert.doesNotMatch(runtimeCss, new RegExp(`font-family:(?:\"${family}\"|${family})[^}]*src:`), `${family} has no bundled font-face in the current CHROMA shell`);
}
const notices = read('../../THIRD_PARTY_NOTICES.md');
assert.match(notices, /Font provenance hold/);
assert.match(notices, /Do not reintroduce these font files until/);
console.log('PASS: unresolved merged fonts are excluded from source, current shell assets and release notices');
