// Verificações rápidas sem navegador: sintaxe dos módulos, lista de cache do SW e ausência de CDNs.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
let fail = 0;
const ok = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) fail++; };
for (const f of readdirSync(join(root, 'js'))) { try { execFileSync(process.execPath, ['--check', join(root, 'js', f)]); } catch { ok(false, `sintaxe: js/${f}`); } }
ok(true, 'sintaxe dos módulos em js/');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const list = JSON.parse(sw.match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);
ok(list.every((p) => p === './' || existsSync(join(root, p))), 'todos os arquivos do PRECACHE existem');
for (const dir of ['js', 'css']) for (const f of readdirSync(join(root, dir))) ok(list.includes(`./${dir}/${f}`), `PRECACHE contém ${dir}/${f}`);
const code = ['index.html', ...readdirSync(join(root, 'js')).map((f) => `js/${f}`), ...readdirSync(join(root, 'css')).map((f) => `css/${f}`)].map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
ok(!/https?:\/\/(cdn|unpkg|fonts\.googleapis|fonts\.gstatic|cdnjs)/.test(code), 'nenhum CDN externo referenciado');
process.exit(fail ? 1 : 0);
