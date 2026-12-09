import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const editor = readFileSync(new URL('../app/editor.js', import.meta.url), 'utf8');
const search = editor.slice(editor.indexOf('  async function fetchItunesMatches('), editor.indexOf('  function setLyricsFromLines('));
assert.match(search, /\.slice\(0,3\)/, 'catalogue search has a hard cap of three unique queries');
assert.match(search, /countries=\['AU','US'\]/, 'catalogue search is bounded to two storefronts');
assert.match(search, /signal\.addEventListener\('abort',abortFromLookup/, 'outer cancellation aborts each active request');
assert.match(editor, /activeCatalogueController\?\.abort\(\)/, 'superseded uploads cancel catalogue lookup');
assert.match(editor, /catalogueController\.signal\.aborted\)return/, 'aborted/stale catalogue results are not applied');

const api = readFileSync(new URL('../../api/src/app.ts', import.meta.url), 'utf8');
assert.match(api, /process\.env\.CORS_ORIGINS\s*\?\?\s*""/, 'API CORS is configured explicitly from an environment allowlist');
assert.match(api, /corsOrigins\.has\(origin\)/, 'only exact configured origins receive CORS permission');
assert.doesNotMatch(api, /app\.use\(cors\(\)\)/, 'wildcard CORS is not enabled');
const env = readFileSync(new URL('../../api/.env.example', import.meta.url), 'utf8');
assert.match(env, /^CORS_ORIGINS=$/m, 'sample API environment defaults to no browser origins');

console.log('PASS: bounded/cancellable iTunes lookup and explicit API CORS allowlist');
