import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === 'vendor') return [];
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? walk(path) : /\.(?:js|mjs|cjs)$/.test(entry.name) ? [path] : [];
  });
}
const files = ['app', 'beui-src', 'components', 'scripts'].flatMap(dir => walk(resolve(root, dir)));
files.push(resolve(root, 'sw.js'));
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
const templates = ['editor.source.html', 'apple-lyrics-standalone.source.html', 'index.html', 'workspace.html', 'legal-src/privacy.html', 'legal-src/terms.html'];
let inline = 0;
for (const template of templates) {
  for (const [, attributes, text] of readFileSync(resolve(root, template), 'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(attributes) || !text.trim()) continue;
    const type = /\btype=["']([^"']+)["']/i.exec(attributes)?.[1] || 'text/javascript';
    if (!['module', 'text/javascript', 'application/javascript'].includes(type)) continue;
    const result = spawnSync(process.execPath, ['--check', '--input-type=' + (type === 'module' ? 'module' : 'commonjs')], { input: text, encoding: 'utf8' });
    if (result.status !== 0) { console.error(`Invalid inline script in ${template}:\n${result.stderr}`); process.exit(result.status || 1); }
    inline++;
  }
}
console.log(`PASS: syntax checked ${files.length} first-party JavaScript files and ${inline} inline scripts`);
