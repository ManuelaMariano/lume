// Servidor estático mínimo, sem dependências, que publica o projeto em /lume/ (igual ao GitHub Pages).
// Uso: node tools/serve.mjs [porta]   →   http://localhost:8080/lume/
// Só este computador acessa. Para abrir no celular pela mesma rede: HOST=0.0.0.0 npm start
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 8080);
const host = process.env.HOST || '127.0.0.1';
const BASE = '/lume/';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.zip': 'application/zip',
};

export function startServer(p = port) {
  const server = createServer(async (req, res) => {
    let url, rel;
    try { url = new URL(req.url, 'http://x'); rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html'; } catch { res.writeHead(400); return res.end('Endereço inválido'); }
    if (url.pathname === '/' || url.pathname === '/lume') { res.writeHead(302, { Location: BASE }); return res.end(); }
    if (!url.pathname.startsWith(BASE)) { res.writeHead(404); return res.end('Não encontrado'); }
    const file = normalize(join(root, rel));
    // Pastas e arquivos ocultos (.git, .env) nunca são servidos.
    if (!file.startsWith(root) || file.slice(root.length).split(sep).some((p) => p === 'node_modules' || p.startsWith('.'))) { res.writeHead(403); return res.end(); }
    try {
      let f = file;
      if ((await stat(f)).isDirectory()) f = join(f, 'index.html');
      const body = await readFile(f);
      res.writeHead(200, { 'Content-Type': TYPES[extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(body);
    } catch { res.writeHead(404); res.end('Não encontrado'); }
  });
  return new Promise((resolve) => server.listen(p, host, () => resolve(server)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await startServer();
  console.log(`lume. rodando em http://localhost:${port}${BASE}  (Ctrl+C para parar)`);
}
