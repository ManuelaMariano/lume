// Gera a lista PRECACHE do sw.js com todos os arquivos necessários ao app offline.
// Uso: node tools/gen-precache.mjs
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const include = ['index.html', 'manifest.webmanifest', 'css', 'js', 'vendor', 'assets'];
const skip = (p) => p.includes(`${sep}licenses${sep}`) || p.endsWith('.map') || p.endsWith('.DS_Store');
const files = [];
const walk = (p) => { const s = statSync(p); if (s.isDirectory()) readdirSync(p).sort().forEach((f) => walk(join(p, f))); else if (!skip(p)) files.push(relative(root, p).split(sep).join('/')); };
include.forEach((i) => walk(join(root, i)));
const list = ['./', ...files.map((f) => `./${f}`)];
const sw = join(root, 'sw.js');
const src = readFileSync(sw, 'utf8').replace(/\/\/ <precache>[\s\S]*?\/\/ <\/precache>/, `// <precache>\nconst PRECACHE = ${JSON.stringify(list, null, 2)};\n// </precache>`);
writeFileSync(sw, src);
console.log(`PRECACHE: ${list.length} arquivos`);
