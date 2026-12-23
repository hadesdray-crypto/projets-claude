// Fonctionnement sans réseau de l'appli du PERSONNEL (personnel.html). Programme séparé de celui des campeurs (sw.js) :
// il ne gère que la page personnel.html (portée « ./personnel.html »).
// Changer VERSION à chaque mise à jour des fichiers.
const VERSION = 'camping10-personnel-v8';
const FICHIERS = [
  './personnel.html', './theme.css', './app.css', './app.js', './caisse.js', './commande.js', './petanque.js', './personnel.js', './acces.js', './ranger.js', './messages.js', './vendor/qrcode.js', './donnees-demo.js', './donnees-personnel.js', './manifest-personnel.webmanifest', './relais.js', './meteo.js', './surf.js', './surf.css', './chasse.js', './chasse.css', './chasse-personnel.js', './plan-donnees.js', './carte-maree-donnees.js', './carte-environs-donnees.js', './autour.js', './equipements.js', './restos.js', './mouette/assistant.js', './mouette/jeu.js', './mouette/mouette.css', './mouette/corps.webp', './mouette/aile-loin.webp', './mouette/aile-pres.webp', './mouette/mouette.webp', './mouette/logo-fond.webp', './polices/changa-one.woff2', './polices/open-sans.woff2', './icones/icone-192.png', './icones/icone-512.png', './images/chemin-plage.webp', './images/photo-manquante.svg', './images/demo-soiree.jpg', './images/camping/logo.png', './images/camping/accueil.jpg', './images/camping/plan.jpg', './images/camping/tarifs.jpg', './images/camping/soiree.jpg', './images/camping/piscine.jpg', './images/camping/mobilhomes-allee.jpg', './images/camping/mobilhome-terrasse.jpg', './images/camping/mobilhome-cuisine.jpg', './images/camping/mobilhome-chambre.jpg', './images/camping/mobilhome-douche.jpg', './images/camping/ping-pong.jpg', './images/camping/jeux-enfants.jpg', './images/camping/coucher-soleil.jpg', './images/camping/mer.jpg', './images/demo-pizza.jpg', './images/demo-spectacle.svg', './images/emplacement-plan.svg'
];
// Messages vers l'application pour montrer le chargement réel.
async function prevenir(msg) { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg); }
// Installation : on charge les fichiers un par un et on dit où on en est.
// Pas de skipWaiting automatique (sauf toute première installation) : l'application demande elle-même (message SKIP_WAITING).
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    let fait = 0; const total = FICHIERS.length;
    await prevenir({ type: 'progression', fait, total, version: VERSION });
    for (const f of FICHIERS) {
      const rep = await fetch(new Request(f, { cache: 'reload' }));
      if (!rep.ok) throw new Error('Fichier introuvable : ' + f);
      await cache.put(f, rep);
      fait++; await prevenir({ type: 'progression', fait, total, version: VERSION });
    }
    // anciennes versions (avant la v8) : elles ne savent pas demander la mise à jour, on la passe directement
    const anciennes = (await caches.keys()).some((k) => /^camping10-personnel-v0$/.test(k));
    if (!self.registration.active || anciennes) self.skipWaiting();
  })());
});
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
// Activation : on supprime tous les anciens caches (les données de l'utilisateur sont dans localStorage, jamais touchées ici).
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => /^camping10-personnel-v\d+$/.test(k) && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // météo, vent et mer : les réponses des sites météo ne vont jamais dans le cache du programme (l'appli garde elle-même sa dernière relève)
  if (new URL(e.request.url).origin !== location.origin) return;
  // version.json : réseau d'abord, le cache seulement s'il n'y a pas de réseau
  if (new URL(e.request.url).pathname.endsWith('/version.json')) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).then((rep) => {
    if (rep.ok && new URL(e.request.url).origin === location.origin) { const copie = rep.clone(); caches.open(VERSION).then((c) => c.put(e.request, copie)); }
    return rep;
  }).catch(() => e.request.mode === 'navigate' ? caches.match('./personnel.html') : Response.error())));
});
