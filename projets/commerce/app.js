// Modèle d'appli pour un commerce. Tout le contenu vient de commerce.js.
(function () {
  'use strict';
  const VERSION_APPLI = '2026.12.16-1'; // identique à « version » dans version.json
  const C = window.COMMERCE;
  const $ = (s) => document.querySelector(s);
  const ecran = $('#ecran');
  const echap = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const heure = (hm) => { const [h, m] = hm.split(':'); return Number(h) + ' h' + (m === '00' ? '' : ' ' + m); };
  const minutes = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const jourISO = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dateLongue = (iso) => { const [a, m, j] = iso.split('-').map(Number); return (j === 1 ? '1er' : j) + ' ' + MOIS[m - 1] + ' ' + a; };

  // couleurs et nom du commerce
  const r = document.documentElement.style, k = C.couleurs || {};
  if (k.principale) r.setProperty('--principale', k.principale);
  if (k.fonce) r.setProperty('--fonce', k.fonce);
  if (k.accent) r.setProperty('--accent', k.accent);
  if (k.fond) r.setProperty('--fond', k.fond);
  document.title = C.nom;
  $('#nom-entete').innerHTML = echap(C.nom) + '<small>' + echap(C.metier) + '</small>';
  const aCarte = C.carte && C.carte.length;
  if (!aCarte) $('#lien-carte').remove(); else $('#lien-carte').textContent = (C.titreCarte || 'Carte').replace(/^(La|Le|Les|Nos) /, '').replace(/^./, (c) => c.toUpperCase());

  function fermeture(d) { const j = jourISO(d); return (C.fermetures || []).find((f) => j >= f.du && j <= f.au); }
  // Ouvert ou fermé à l'instant donné, et prochain changement.
  function etat(maintenant) {
    const d = maintenant || new Date();
    const f = fermeture(d);
    const m = d.getHours() * 60 + d.getMinutes();
    if (!f) for (const [o, fe] of C.horaires[JOURS[d.getDay()]] || []) {
      if (m >= minutes(o) && m < minutes(fe)) return { ouvert: true, texte: 'Ferme à ' + heure(fe) };
    }
    for (let i = 0; i < 60; i++) {
      const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      if (fermeture(x)) continue;
      for (const [o] of C.horaires[JOURS[x.getDay()]] || []) {
        if (i > 0 || minutes(o) > m) return { ouvert: false, texte: 'Ouvre ' + (i === 0 ? "aujourd'hui" : i === 1 ? 'demain' : JOURS[x.getDay()]) + ' à ' + heure(o), raison: f ? f.texte : '' };
      }
    }
    return { ouvert: false, texte: f ? f.texte : 'Horaires non renseignés', raison: '' };
  }
  window.COMMERCE_ETAT = etat; // pour les tests

  function message(t) { const m = $('#message'); m.textContent = t; m.hidden = false; clearTimeout(message.t); message.t = setTimeout(() => { m.hidden = true; }, 3000); }
  function fenetre(html, boutons) {
    $('#fenetre-texte').innerHTML = html; const z = $('#fenetre-boutons'); z.innerHTML = '';
    boutons.forEach(([texte, cls, action]) => { const b = document.createElement('button'); b.className = 'bouton ' + cls; b.textContent = texte; b.onclick = () => { if (action() !== false) $('#fenetre').hidden = true; }; z.appendChild(b); });
    $('#fenetre').hidden = false; z.querySelector('button').focus();
  }
  async function copier(t, dit) {
    try { await navigator.clipboard.writeText(t); message(dit || 'Copié'); }
    catch (e) { fenetre('<p>Copie impossible sur cet appareil. Voici le texte :</p><textarea readonly>' + echap(t) + '</textarea>', [['Fermer', 'clair', () => {}]]); }
  }
  const aide = (page) => `<p class="pied"><button class="aide" data-aide="${echap(page)}" aria-label="Signaler une erreur sur cette page">? Signaler une erreur</button></p>`;

  function ecranAccueil() {
    const e = etat();
    const actu = (C.actualites || []).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
    return `<h1>${echap(C.nom)}</h1><p>${echap(C.phrase || '')}</p>
      <div class="etat ${e.ouvert ? 'ouvert' : 'ferme'}"><b>${e.ouvert ? 'Ouvert maintenant' : 'Fermé maintenant'}</b>${echap(e.texte)}${e.raison ? ' · ' + echap(e.raison) : ''}</div>
      ${C.telephone ? `<a class="bouton accent" href="tel:${echap(C.telephone.replace(/\s/g, ''))}">Appeler</a>` : ''}
      ${C.reserver ? `<a class="bouton accent" href="${echap(C.reserver)}" target="_blank" rel="noopener">Réserver</a>` : ''}
      <div class="grille">
        <a class="bouton" href="#horaires">Horaires</a>
        ${aCarte ? `<a class="bouton" href="#carte">${echap(C.titreCarte || 'La carte')}</a>` : ''}
        <a class="bouton" href="#venir">Venir</a>
        <a class="bouton" href="#actualites">Actualités</a>
        ${(C.reseaux || []).length ? '<a class="bouton" href="#reseaux">Réseaux</a>' : ''}
        <a class="bouton clair" href="#mises-a-jour">Mises à jour</a>
      </div>
      ${actu ? `<div class="carte"><p class="date">${dateLongue(actu.date)}</p><h3>${echap(actu.titre)}</h3><p>${echap(actu.texte)}</p></div>` : ''}
      ${(C.sections || []).map((s) => `<div class="carte"><h3>${echap(s.titre)}</h3><ul>${s.lignes.map((l) => `<li>${echap(l)}</li>`).join('')}</ul></div>`).join('')}
      ${aide('Accueil')}`;
  }
  function ecranHoraires() {
    const auj = JOURS[new Date().getDay()];
    const ordre = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
    const futures = (C.fermetures || []).filter((f) => f.au >= jourISO(new Date()));
    return `<h1>Horaires</h1><div class="carte"><table>${ordre.map((j) => {
      const c = C.horaires[j] || [];
      return `<tr class="${j === auj ? 'aujourdhui' : ''}"><td>${maj(j)}${j === auj ? " (aujourd'hui)" : ''}</td><td>${c.length ? c.map(([o, f]) => heure(o) + ' – ' + heure(f)).join('<br>') : 'Fermé'}</td></tr>`;
    }).join('')}</table></div>
    ${futures.length ? `<div class="carte"><h3>Fermetures prévues</h3>${futures.map((f) => `<p>${echap(f.texte)} : du ${dateLongue(f.du)} au ${dateLongue(f.au)}</p>`).join('')}</div>` : ''}${aide('Horaires')}`;
  }
  function ecranCarte() {
    return `<h1>${echap(C.titreCarte || 'La carte')}</h1>${(C.carte || []).map((rub) => `<div class="carte"><h3>${echap(rub.rubrique)}</h3><table>${rub.lignes.map(([n, p, d]) => `<tr><td>${echap(n)}${d ? `<p class="petit">${echap(d)}</p>` : ''}</td><td>${echap(p || '')}</td></tr>`).join('')}</table></div>`).join('')}${aide('Carte et prix')}`;
  }
  function ecranVenir() {
    const q = encodeURIComponent(C.adresse);
    return `<h1>Venir</h1><div class="carte"><p><b>${echap(C.nom)}</b><br>${echap(C.adresse)}</p></div>
      <a class="bouton" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Ouvrir dans Google Maps</a>
      <a class="bouton" href="https://www.openstreetmap.org/search?query=${q}" target="_blank" rel="noopener">Ouvrir dans OpenStreetMap</a>
      <button class="bouton clair" id="copier-adresse">Copier l'adresse</button>${aide('Venir')}`;
  }
  function ecranActualites() {
    const l = (C.actualites || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    return `<h1>Actualités</h1>${l.length ? l.map((a) => `<div class="carte"><p class="date">${dateLongue(a.date)}</p><h3>${echap(a.titre)}</h3><p>${echap(a.texte)}</p></div>`).join('') : '<div class="carte"><p>Aucune actualité pour le moment.</p></div>'}${aide('Actualités')}`;
  }
  function ecranReseaux() {
    return `<h1>Réseaux</h1>${(C.reseaux || []).map(([n, u]) => `<a class="bouton" href="${echap(u)}" target="_blank" rel="noopener">${echap(n)}</a>`).join('') || '<div class="carte"><p>Aucun réseau renseigné.</p></div>'}${aide('Réseaux')}`;
  }
  function ecranMaj() {
    return `<h1>Mises à jour</h1><div class="carte"><p>Version installée : <b>${VERSION_APPLI}</b></p><p id="maj-etat" class="petit"></p></div>
      <button class="bouton" id="maj-verifier">Vérifier maintenant</button>`;
  }

  // Mises à jour sur place : l'appli propose, montre ce qui change, charge, puis redémarre.
  let enregistrement = null;
  async function verifierMaj(parMain) {
    const dire = (t) => { const z = $('#maj-etat'); if (z) z.textContent = t; };
    let v;
    try { v = await (await fetch('version.json', { cache: 'no-store' })).json(); }
    catch (e) { if (parMain) dire('Pas de connexion : vérification impossible.'); return; }
    if (v.version === VERSION_APPLI) { if (parMain) dire('Tout est à jour.'); return; }
    fenetre(`<h2>Mise à jour disponible</h2><p>Version ${echap(v.version)} du ${echap(v.date)}</p><ul>${v.changements.map((c) => `<li>${echap(c)}</li>`).join('')}</ul><div id="maj-barre"></div>`,
      [['Mettre à jour', '', () => { installer(); return false; }], ['Plus tard', 'clair', () => {}]]);
  }
  async function installer() {
    const z = $('#maj-barre'); z.innerHTML = '<p>Chargement…</p><progress max="1" value="0"></progress>';
    if (!enregistrement) { location.reload(); return; }
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
    const passer = (sw) => sw.postMessage({ type: 'SKIP_WAITING' });
    try {
      await enregistrement.update();
      const sw = enregistrement.installing || enregistrement.waiting;
      if (!sw) { location.reload(); return; }
      if (sw.state === 'installed') passer(sw);
      else sw.addEventListener('statechange', () => { if (sw.state === 'installed') passer(sw); if (sw.state === 'redundant') z.innerHTML = '<p>Le chargement a échoué. Réessayez plus tard.</p>'; });
    } catch (e) { z.innerHTML = '<p>Pas de connexion. Réessayez plus tard.</p>'; }
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => { enregistrement = reg; }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => { const p = document.querySelector('#maj-barre progress'); if (p && e.data && e.data.type === 'progression') { p.max = e.data.total; p.value = e.data.fait; } });
  }

  function signaler(page) {
    fenetre(`<h2>Signaler une erreur</h2><p>Page : ${echap(page)}</p><label for="sig">Qu'est-ce qui est faux ?</label><textarea id="sig"></textarea>`, [
      ['Envoyer', '', () => {
        const t = $('#sig').value.trim(); if (!t) { message('Écrivez ce qui est faux.'); return false; }
        const texte = `Erreur signalée — ${C.nom} — page ${page} — version ${VERSION_APPLI}\n${t}`;
        if (C.signalement) location.href = 'mailto:' + C.signalement + '?subject=' + encodeURIComponent('Erreur signalée — ' + C.nom) + '&body=' + encodeURIComponent(texte);
        else if (navigator.share) navigator.share({ text: texte }).catch(() => {});
        else copier(texte, 'Signalement copié : collez-le dans un message.');
      }], ['Annuler', 'clair', () => {}]]);
  }

  const ROUTES = { accueil: ecranAccueil, horaires: ecranHoraires, carte: ecranCarte, venir: ecranVenir, actualites: ecranActualites, reseaux: ecranReseaux, 'mises-a-jour': ecranMaj };
  function afficher() {
    let nom = (location.hash || '#accueil').slice(1); if (!ROUTES[nom] || (nom === 'carte' && !aCarte)) nom = 'accueil';
    ecran.innerHTML = ROUTES[nom](); scrollTo(0, 0);
    document.querySelectorAll('.barre-basse a').forEach((a) => { if (a.getAttribute('href') === '#' + nom) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const ca = $('#copier-adresse'); if (ca) ca.onclick = () => copier(C.adresse, 'Adresse copiée');
    const mv = $('#maj-verifier'); if (mv) mv.onclick = () => verifierMaj(true);
    ecran.querySelectorAll('[data-aide]').forEach((b) => { b.onclick = () => signaler(b.dataset.aide); });
  }
  addEventListener('hashchange', afficher);
  afficher();
  setInterval(() => { if ((location.hash || '#accueil') === '#accueil' && $('#fenetre').hidden) afficher(); }, 60000);
  verifierMaj(false);
})();
