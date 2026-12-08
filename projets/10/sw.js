// Fonctionnement sans réseau : tous les fichiers de l'application sont mis en cache à l'installation.
// Changer VERSION à chaque mise à jour des fichiers.
const VERSION = 'camping10-v7';
const FICHIERS = [
  './', './index.html', './theme.css', './app.css', './app.js', './caisse.js', './vendor/qrcode.js', './donnees-demo.js', './manifest.webmanifest', './plan.html', './autour.js', './plan-donnees.js',
  './polices/changa-one.woff2', './polices/open-sans.woff2',
  './icones/icone-192.png', './icones/icone-512.png',
  './images/demo-soiree.jpg', './images/camping/logo.png', './images/camping/accueil.jpg', './images/camping/plan.jpg', './images/camping/tarifs.jpg', './images/camping/soiree.jpg', './images/camping/piscine.jpg', './images/camping/mobilhomes-allee.jpg', './images/camping/mobilhome-terrasse.jpg', './images/camping/mobilhome-cuisine.jpg', './images/camping/mobilhome-chambre.jpg', './images/camping/mobilhome-douche.jpg', './images/camping/ping-pong.jpg', './images/camping/jeux-enfants.jpg', './images/camping/coucher-soleil.jpg', './images/camping/mer.jpg', './images/demo-pizza.jpg', './images/demo-spectacle.svg', './images/emplacement-plan.svg',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).catch(() =>
    e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())));
});
