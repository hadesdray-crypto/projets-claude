// Fonctionnement sans réseau de l'appli du PERSONNEL (personnel.html). Programme séparé de celui des campeurs (sw.js) :
// il ne gère que la page personnel.html (portée « ./personnel.html »).
// Changer VERSION à chaque mise à jour des fichiers.
const VERSION = 'camping10-personnel-v15';
const FICHIERS = [
  './personnel.html', './theme.css', './app.css', './app.js', './caisse.js', './commande.js', './petanque.js', './personnel.js', './acces.js', './ranger.js', './messages.js', './vendor/qrcode.js', './donnees-demo.js', './donnees-personnel.js', './manifest-personnel.webmanifest', './relais.js', './meteo.js', './surf.js', './cartes-barre.js', './surf.css', './chasse.js', './chasse.css', './arrivee.js', './arrivee.css', './chasse-personnel.js', './plan-donnees.js', './carte-maree-donnees.js', './carte-environs-donnees.js', './autour.js', './equipements.js', './restos.js', './mouette/assistant.js', './mouette/jeu.js', './mouette/mouette.css', './mouette/corps.webp', './mouette/aile-loin.webp', './mouette/aile-pres.webp', './mouette/mouette.webp', './mouette/logo-fond.webp', './polices/changa-one.woff2', './polices/open-sans.woff2', './icones/icone-192.png', './icones/icone-512.png', './images/chemin-plage.webp', './images/photo-manquante.svg', './images/demo-soiree.jpg', './images/camping/logo.png', './images/camping/accueil.jpg', './images/camping/plan.jpg', './images/camping/tarifs.jpg', './images/camping/soiree.jpg', './images/camping/piscine.jpg', './images/camping/mobilhomes-allee.jpg', './images/camping/mobilhome-terrasse.jpg', './images/camping/mobilhome-cuisine.jpg', './images/camping/mobilhome-chambre.jpg', './images/camping/mobilhome-douche.jpg', './images/camping/ping-pong.jpg', './images/camping/jeux-enfants.jpg', './images/camping/coucher-soleil.jpg', './images/camping/mer.jpg', './images/demo-pizza.jpg', './images/demo-spectacle.svg', './images/emplacement-plan.svg'
];
// Messages vers l'application pour montrer le chargement réel.
async function prevenir(msg) { for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage(msg); }
// Installation : on charge les fichiers un par un et on dit où on en est.
// Le nouveau programme prend la place de l'ancien dès qu'il est complet.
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
    self.skipWaiting(); // mise à jour automatique : la page se recharge d'elle-même quand personne ne s'en sert
  })());
});
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
// Activation : on supprime tous les anciens caches (les données de l'utilisateur sont dans localStorage, jamais touchées ici).
// Pages ouvertes avec une ancienne version (qui ne sait pas se recharger seule) : on les recharge. Les pages récentes répondent « ok » et choisissent leur moment.
async function relancerAnciennes() {
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const ok = await new Promise((fin) => { const m = new MessageChannel(); m.port1.onmessage = () => fin(true); setTimeout(() => fin(false), 1500); c.postMessage({ type: 'MAJ_PRETE' }, [m.port2]); });
    if (!ok) c.navigate(c.url).catch(() => { /* la nouvelle version s'ouvrira la prochaine fois */ });
  }
}
self.addEventListener('activate', (e) => {
  const majDe = caches.keys().then((c) => c.some((k) => /^camping10-personnel-v\d+$/.test(k) && k !== VERSION));
  e.waitUntil(majDe.then((maj) => caches.keys().then((cles) => Promise.all(cles.filter((k) => /^camping10-personnel-v\d+$/.test(k) && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()).then(() => { if (maj) setTimeout(relancerAnciennes, 300); /* après l'activation, sinon la page rechargée attendrait sans fin */ })));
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
