// lume. — Service Worker. Cache versionado dos arquivos do app (os dados ficam no IndexedDB e nunca são apagados aqui).
// A lista PRECACHE é gerada por `node tools/gen-precache.mjs`. Ao publicar mudanças, aumente VERSION.
const VERSION = '0.4.0';
const CACHE = `lume-app-${VERSION}`;
// <precache>
const PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/animations.css",
  "./css/components.css",
  "./css/main.css",
  "./css/print.css",
  "./css/responsive.css",
  "./js/album-export.js",
  "./js/app.js",
  "./js/art.js",
  "./js/backup.js",
  "./js/color.js",
  "./js/database.js",
  "./js/decor.js",
  "./js/demo.js",
  "./js/editor.js",
  "./js/export.js",
  "./js/fx.js",
  "./js/gallery.js",
  "./js/icons.js",
  "./js/photos.js",
  "./js/print.js",
  "./js/profile.js",
  "./js/scene.js",
  "./js/stage.js",
  "./js/store.js",
  "./js/textures.js",
  "./js/tickets.js",
  "./js/ui.js",
  "./js/utils.js",
  "./js/zip.js",
  "./vendor/exifr-lite.js",
  "./vendor/fflate.js",
  "./vendor/jspdf.umd.min.js",
  "./vendor/qrcode.js",
  "./assets/demo/margaridas.jpg",
  "./assets/demo/por-do-sol.jpg",
  "./assets/demo/roda-gigante.jpg",
  "./assets/demo/show.jpg",
  "./assets/fonts/doto-latin-700-normal.woff2",
  "./assets/fonts/doto-latin-900-normal.woff2",
  "./assets/fonts/poppins-latin-500-normal.woff2",
  "./assets/fonts/poppins-latin-600-normal.woff2",
  "./assets/fonts/poppins-latin-700-normal.woff2",
  "./assets/fonts/poppins-latin-800-italic.woff2",
  "./assets/fonts/poppins-latin-800-normal.woff2",
  "./assets/fonts/poppins-latin-900-italic.woff2",
  "./assets/fonts/poppins-latin-ext-500-normal.woff2",
  "./assets/fonts/poppins-latin-ext-600-normal.woff2",
  "./assets/fonts/poppins-latin-ext-700-normal.woff2",
  "./assets/fonts/poppins-latin-ext-800-italic.woff2",
  "./assets/fonts/poppins-latin-ext-800-normal.woff2",
  "./assets/fonts/poppins-latin-ext-900-italic.woff2",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/favicon-32.png",
  "./assets/icons/favicon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png"
];
// </precache>

// `reload` ignora o cache HTTP do GitHub Pages: sem isso, uma versão nova podia nascer com arquivos antigos misturados.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('lume-app-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => { if (event.data === 'skipWaiting') self.skipWaiting(); });

/** Endereço da própria página do app (e não de outro arquivo ou de um caminho inexistente). */
const isAppPage = (url) => { const base = new URL('./', self.location).pathname; return url.pathname === base || url.pathname === `${base}index.html`; };
const cached = async (req) => (await caches.open(CACHE)).match(req, { ignoreSearch: true });

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // links externos (músicas) não passam pelo cache
  if (req.mode === 'navigate') {
    // A página sai do mesmo cache dos scripts: HTML e código são sempre da mesma versão. A atualização chega pelo
    // próprio Service Worker, que instala a versão nova por inteiro e espera a pessoa tocar em “Atualizar”.
    event.respondWith((async () => {
      const page = await cached('./index.html');
      if (page && isAppPage(url)) return page;
      try { return await fetch(req); } catch { return page || Response.error(); }
    })());
    return;
  }
  event.respondWith((async () => {
    const hit = await cached(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') { const c = await caches.open(CACHE); c.put(req, res.clone()); }
      return res;
    } catch { return Response.error(); }
  })());
});
