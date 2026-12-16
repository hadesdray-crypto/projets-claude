// Fonctionnement sans réseau et mises à jour sur place. Changer VERSION à chaque mise à jour des fichiers.
const PREFIXE = 'commerce-modele-';
const VERSION = PREFIXE + 'v1';
const FICHIERS = ['./', './index.html', './app.css', './app.js', './commerce.js', './manifest.webmanifest', './polices/changa-one.woff2', './polices/open-sans.woff2', './icones/icone-192.png', './icones/icone-512.png'];
async function prevenir(msg) { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg); }
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    let fait = 0; const total = FICHIERS.length;
    for (const f of FICHIERS) {
      const rep = await fetch(new Request(f, { cache: 'reload' }));
      if (!rep.ok) throw new Error('Fichier introuvable : ' + f);
      await cache.put(f, rep); fait++; await prevenir({ type: 'progression', fait, total });
    }
    if (!self.registration.active) self.skipWaiting();
  })());
});
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
// Activation : les anciennes versions sont effacées (ce qui ne sert plus ne reste pas).
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => k.startsWith(PREFIXE) && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.endsWith('/version.json')) { e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => Response.error())); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).catch(() => e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
