// Roda os testes de aceitação em processos paralelos (cada um com servidor, navegador e perfil próprios).
// ONLY="parte do nome" npm test  → roda só os testes correspondentes.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
const APART = 'Demonstração separada|Responsividade|Offline|Aviso de onde|Manifesto'; // não dependem dos ingressos criados pelos outros testes
const ALBUM = ['salvar', 'rascunho', 'fotos', 'galeria', 'album'].map((g) => [`album-${g}`, 'album.mjs', { GROUP: g }]);
const jobs = process.env.ONLY
  ? [['e2e', 'e2e.mjs', {}], ['estilo', 'estilo.mjs', {}], ['seguranca', 'seguranca.mjs', {}], ...ALBUM, ['celular', 'celular.mjs', {}]]
  : [['e2e', 'e2e.mjs', { ONLY: `^(?!${APART})` }], ['e2e-b', 'e2e.mjs', { ONLY: APART }], ['estilo', 'estilo.mjs', {}], ['seguranca', 'seguranca.mjs', {}], ...ALBUM, ['celular', 'celular.mjs', {}]];
const run = ([part, file, env], i) => new Promise((res) => {
  let out = '';
  const p = spawn(process.execPath, [dir + file], { env: { ...process.env, ...env, PART: part, PORT: String(8123 + i) } });
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (c) => { console.log(`\n── ${part} ──\n${out.trim()}`); res(c); });
});
// Cinco navegadores por vez: mais do que isso deixa os tempos de espera pouco confiáveis.
const codes = [], waiting = jobs.map((j, i) => [j, i]);
await Promise.all(Array.from({ length: 5 }, async () => { for (let n; (n = waiting.shift());) codes.push(await run(...n)); }));
console.log(codes.every((c) => c === 0) ? '\nTudo certo.' : '\nHouve falhas.');
process.exit(codes.some((c) => c !== 0) ? 1 : 0);
