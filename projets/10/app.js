// Application du camping — campeurs (téléphone) et mode gérant (tablette).
// Tout est stocké sur l'appareil (localStorage). Pas de serveur, pas de synchronisation.
(function () {
  'use strict';
  const CLE = 'camping10';
  const ROLES = {
    gerant: 'Gérant', reception: 'Réception', animateur: 'Animateur', vendeur: 'Vendeur',
  };
  // Autorisations de chaque rôle
  const DROITS = {
    gerant:    { evenements: true,  caisse: true,  boutons: true,  arrivees: true,  plan: true,  reglages: true },
    reception: { evenements: true,  caisse: true,  boutons: false, arrivees: true,  plan: true,  reglages: false },
    animateur: { evenements: true,  caisse: false, boutons: false, arrivees: false, plan: false, reglages: false },
    vendeur:   { evenements: false, caisse: true,  boutons: false, arrivees: false, plan: false, reglages: false },
  };
  const TYPES = ['Soirée', 'Spectacle', 'Animation', 'Intervenant'];
  const COULEURS = ['#789CF2', '#1d3f9e', '#FE8D4F', '#E6E6E6', '#C02B0A', '#3D2F81', '#607382', '#E6DB55', '#2f9e44', '#ffffff'];
  const PLAN = '../8/index.html';

  // ---------- outils ----------
  const $ = (s, r = document) => r.querySelector(s);
  const echap = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const deux = (n) => String(n).padStart(2, '0');
  const dateLocale = (d) => d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate());
  const aujourdhui = () => dateLocale(new Date());
  const euros = (n) => (Math.round(n * 100) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const dateLongue = (iso) => { const [a, m, j] = iso.split('-').map(Number); const d = new Date(a, m - 1, j); return JOURS[d.getDay()] + ' ' + j + ' ' + MOIS[m - 1]; };
  const heureTexte = (h) => h ? h.replace(':', ' h ').replace(/ h 00$/, ' h') : '';
  const couleurTexte = (hex) => {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#1c1c28' : '#ffffff';
  };

  // ---------- données ----------
  function etatDeDepart() {
    const D = window.DEMO, auj = new Date();
    return {
      version: 1,
      codes: { gerant: '1234', reception: '1234', animateur: '1234', vendeur: '1234' },
      evenements: D.evenements.map((e) => {
        const d = new Date(auj); d.setDate(d.getDate() + e.jour);
        return { id: id(), titre: e.titre, texte: e.texte, type: e.type, date: dateLocale(d), heure: e.heure, photo: e.photo };
      }),
      boutons: D.boutons.map((b) => Object.assign({ id: id() }, b)),
      ventes: [],
      arrivees: D.arrivees.map((a) => Object.assign({ date: dateLocale(auj) }, a)),
    };
  }
  let etat;
  try { etat = JSON.parse(localStorage.getItem(CLE)); } catch (e) { etat = null; }
  if (!etat || etat.version !== 1) etat = etatDeDepart();
  function enregistrer() {
    try { localStorage.setItem(CLE, JSON.stringify(etat)); return true; }
    catch (e) { alert("Mémoire de l'appareil pleine : la dernière modification n'est pas enregistrée. Utilisez des photos plus petites ou supprimez d'anciens événements."); return false; }
  }
  enregistrer();

  const role = () => sessionStorage.getItem('camping10_role');
  const peut = (droit) => !!(role() && DROITS[role()][droit]);

  // ---------- images ----------
  function chargerImage(src) {
    return new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  }
  // Photo choisie -> JPEG réduit (900 px max) pour tenir dans la mémoire de l'appareil
  function reduirePhoto(fichier) {
    return new Promise((ok, ko) => {
      const lecteur = new FileReader();
      lecteur.onload = async () => {
        const img = await chargerImage(lecteur.result);
        if (!img) return ko(new Error('image illisible'));
        const k = Math.min(1, 900 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.8));
      };
      lecteur.onerror = ko; lecteur.readAsDataURL(fichier);
    });
  }

  // ---------- affiche automatique (canvas) ----------
  function lignes(ctx, texte, largeur) {
    const mots = String(texte || '').split(/\s+/).filter(Boolean), res = []; let l = '';
    for (const m of mots) { const t = l ? l + ' ' + m : m; if (ctx.measureText(t).width > largeur && l) { res.push(l); l = m; } else l = t; }
    if (l) res.push(l); return res;
  }
  function arrondi(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  async function dessinerAffiche(canvas, ev) {
    const W = 720, H = 1020; canvas.width = W; canvas.height = H;
    try { await Promise.all([document.fonts.load('60px "Changa One"'), document.fonts.load('28px "Open Sans"'), document.fonts.load('bold 28px "Open Sans"')]); } catch (e) { /* polices de secours */ }
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#3D2F81'; ctx.fillRect(0, 0, W, H);
    // photo (recadrée pour remplir le cadre)
    const img = await chargerImage(ev.photo);
    const px = 30, py = 30, pw = W - 60, ph = 480;
    ctx.save(); arrondi(ctx, px, py, pw, ph, 28); ctx.clip();
    if (img) {
      const k = Math.max(pw / img.width, ph / img.height), w = img.width * k, h = img.height * k;
      ctx.drawImage(img, px + (pw - w) / 2, py + (ph - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#789CF2'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#1d3f9e'; ctx.font = '40px "Changa One", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Photo', W / 2, py + ph / 2); ctx.textAlign = 'left';
    }
    ctx.restore();
    // étiquette du type
    ctx.font = '34px "Changa One", sans-serif';
    const tt = (ev.type || 'Animation').toUpperCase(), tw = ctx.measureText(tt).width + 44;
    ctx.fillStyle = '#FE8D4F'; arrondi(ctx, 50, py + ph - 34, tw, 64, 32); ctx.fill();
    ctx.fillStyle = '#3D2F81'; ctx.fillText(tt, 72, py + ph + 10);
    // titre
    let y = py + ph + 100;
    ctx.fillStyle = '#ffffff'; let taille = 64; ctx.font = taille + 'px "Changa One", sans-serif';
    let tl = lignes(ctx, ev.titre || 'Titre', W - 100);
    if (tl.length > 2) { taille = 50; ctx.font = taille + 'px "Changa One", sans-serif'; tl = lignes(ctx, ev.titre, W - 100); }
    tl.slice(0, 3).forEach((l) => { ctx.fillText(l, 50, y); y += taille * 1.05; });
    // date et heure
    ctx.fillStyle = '#E6DB55'; ctx.font = '42px "Changa One", sans-serif';
    const dh = (ev.date ? dateLongue(ev.date) : '') + (ev.heure ? ' · ' + heureTexte(ev.heure) : '');
    ctx.fillText(dh.charAt(0).toUpperCase() + dh.slice(1), 50, y + 10); y += 66;
    // texte
    ctx.fillStyle = '#ffffff'; ctx.font = '30px "Open Sans", sans-serif';
    lignes(ctx, ev.texte, W - 100).slice(0, Math.max(0, Math.floor((H - 90 - y) / 40))).forEach((l) => { ctx.fillText(l, 50, y); y += 40; });
    // bandeau bas
    ctx.fillStyle = '#FE8D4F'; ctx.fillRect(0, H - 70, W, 70);
    ctx.fillStyle = '#3D2F81'; ctx.font = '32px "Changa One", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Camping Amitié & Nature', W / 2, H - 24); ctx.textAlign = 'left';
  }
  function canvasAffiche(ev) {
    const c = document.createElement('canvas'); c.className = 'affiche'; c.setAttribute('role', 'img');
    c.setAttribute('aria-label', (ev.type || '') + ' : ' + ev.titre + ', ' + dateLongue(ev.date) + ' ' + heureTexte(ev.heure) + '. ' + (ev.texte || ''));
    dessinerAffiche(c, ev); return c;
  }

  // ---------- écrans campeurs ----------
  const ecran = $('#ecran');
  function page(html) { ecran.innerHTML = html; ecran.focus({ preventScroll: true }); window.scrollTo(0, 0); }

  function ecranAujourdhui() {
    const auj = aujourdhui();
    const tri = (a, b) => (a.date + a.heure).localeCompare(b.date + b.heure);
    const duJour = etat.evenements.filter((e) => e.date === auj).sort(tri);
    const aVenir = etat.evenements.filter((e) => e.date > auj).sort(tri).slice(0, 6);
    const h = window.DEMO.horaires;
    page(`
      <figure class="bandeau"><img src="images/camping/accueil.jpg" alt="L'accueil du camping Amitié et Nature"><figcaption>Bienvenue au camping Amitié &amp; Nature</figcaption></figure>
      <h1>Aujourd'hui</h1>
      <p class="date-du-jour">${echap(dateLongue(auj))}</p>
      <div class="horaires">${h.map((x) => `<div class="carte horaire"><h3>${echap(x.nom)}</h3><p class="grand">${echap(x.quand)}</p><p>${echap(x.ou)}${x.fictif ? ' <span class="fictif">fictif</span>' : ''}</p></div>`).join('')}</div>
      <h2>Programme</h2>
      ${duJour.length ? `<ol class="programme carte">${duJour.map((e) => `<li><b>${echap(heureTexte(e.heure))}</b> ${echap(e.titre)} <span class="type">${echap(e.type)}</span></li>`).join('')}</ol>` : '<p class="carte">Rien de prévu aujourd\'hui.</p>'}
      <div class="affiches" id="affiches-jour"></div>
      ${aVenir.length ? '<h2>Les prochains jours</h2><div class="affiches petites" id="affiches-avenir"></div>' : ''}
      ${blocOffresDispos()}
      ${blocSuivre()}
      ${boutonPartagerAppli()}
    `);
    brancherPartagerAppli();
    duJour.forEach((e) => $('#affiches-jour').appendChild(canvasAffiche(e)));
    aVenir.forEach((e) => $('#affiches-avenir').appendChild(canvasAffiche(e)));
  }

  function ecranPlan() {
    page(`<h1>Plan</h1>
      <div class="carte"><img class="emplacement-image zoom" src="images/camping/plan.jpg" alt="Plan du camping : emplacements, mobil-homes, accueil, sanitaires, piscine">
      <p class="petit">Touchez le plan pour l'agrandir.</p></div>
      <div class="carte"><p>Le plan du camping en 3D : bâtiments, piscine, chemin de la plage.</p>
      <a class="bouton large" href="${PLAN}">Ouvrir le plan 3D</a>
      <p class="petit">Le plan 3D demande une connexion internet.</p></div>`);
  }

  function ecranBalades() {
    page(`<h1>Balades</h1><p>À pied, depuis le camping.</p>
      ${window.DEMO.balades.map((b) => `<div class="carte balade">
        <h2>${echap(b.nom)}</h2>
        <p class="chiffres"><span>${(b.metres / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km</span><span>${b.minutes} min</span></p>
        <p>Départ : ${echap(b.depart)}</p>
        <ul>${b.etapes.map((t) => `<li>${echap(t)}</li>`).join('')}</ul>
        ${b.fictif ? '<p class="fictif">Données fictives (exemple), non vérifiées.</p>' : `<p class="petit">${echap(b.source)}</p>`}
        <a class="bouton clair" href="${PLAN}">Voir sur le plan</a>
      </div>`).join('')}`);
  }

  function blocContact() {
    const c = window.DEMO.contact;
    return `<p>${echap(c.texte)}</p>
      ${c.telephone ? `<a class="bouton large" href="tel:${echap(c.telephone)}">Appeler</a>` : '<p class="petit">Téléphone : à renseigner.</p>'}
      ${c.courriel ? `<a class="bouton large clair" href="mailto:${echap(c.courriel)}">Écrire</a>` : '<p class="petit">Courriel : à renseigner.</p>'}`;
  }
  function ecranInfos() {
    page(`<h1>Infos pratiques</h1>
      ${window.DEMO.infos.map((i) => `<div class="carte"><h2>${echap(i.titre)}</h2><p>${echap(i.texte).replace(/\(fictif\)/g, '<span class="fictif">fictif</span>')}</p></div>`).join('')}
      <h2>Le camping en photos</h2>
      <div class="galerie">${PHOTOS.map((p) => `<figure><img class="zoom" src="images/camping/${p[0]}" alt="${echap(p[1])}" loading="lazy"><figcaption>${echap(p[1])}</figcaption></figure>`).join('')}</div>
      <div class="carte"><h2>Tarifs</h2><img class="emplacement-image zoom" src="images/camping/tarifs.jpg" alt="Tableau des tarifs des emplacements et des mobil-homes" loading="lazy"><p class="petit">Touchez le tableau pour l'agrandir.</p></div>
      <div class="carte"><h2>Contact</h2>${blocContact()}</div>
      ${blocSuivre()}${boutonPartagerAppli()}`);
    brancherPartagerAppli();
  }
  const PHOTOS = [
    ['piscine.jpg', 'La piscine couverte'], ['mobilhomes-allee.jpg', 'Les mobil-homes sous les arbres'],
    ['mobilhome-terrasse.jpg', 'Mobil-home et sa terrasse'], ['mobilhome-cuisine.jpg', 'La cuisine d\'un mobil-home'],
    ['mobilhome-chambre.jpg', 'Une chambre de mobil-home'], ['mobilhome-douche.jpg', 'La salle d\'eau'],
    ['ping-pong.jpg', 'Les tables de ping-pong'], ['jeux-enfants.jpg', 'L\'aire de jeux des enfants'],
    ['coucher-soleil.jpg', 'Coucher de soleil sur la plage'], ['mer.jpg', 'Voile sur le lac et la mer'],
  ];
  function ecranContact() { page(`<h1>Contact</h1><div class="carte">${blocContact()}</div>`); }
  function ecranReserver() {
    const l = window.DEMO.lienReserver;
    page(`<h1>Réserver</h1><div class="carte">${l ? `<a class="bouton large orange" href="${echap(l)}">Réserver un séjour</a>` : "<p>Réservation à l'accueil du camping.</p><p class=\"petit\">Lien de réservation en ligne : à renseigner.</p>"}</div>`);
  }

  // ---------- mode gérant ----------
  function ecranConnexion() {
    page(`<h1>Mode gérant</h1><p>Qui êtes-vous ?</p>${etat.codesActifs ? '' : '<p class="petit">Essai : pas de code pour l\'instant.</p>'}
      <div class="grille-roles">${Object.keys(ROLES).map((r) => `<button class="bouton violet role" data-role="${r}">${ROLES[r]}</button>`).join('')}</div>`);
    // codes pas encore actifs (phase d'essai) : un appui suffit. Activer dans « Codes et sauvegarde ».
    ecran.querySelectorAll('.role').forEach((b) => b.onclick = () => {
      if (etat.codesActifs) return ecranCode(b.dataset.role);
      sessionStorage.setItem('camping10_role', b.dataset.role); location.hash = '#gerant'; afficher();
    });
  }
  function ecranCode(r) {
    let saisie = '';
    page(`<h1>${ROLES[r]}</h1><p>Tapez le code.</p>
      <div class="code-affiche" aria-live="polite" id="code-points">○ ○ ○ ○</div>
      <p class="erreur" id="code-erreur" role="alert"></p>
      <div class="pave">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((t) => t === '' ? '<span></span>' : `<button class="bouton clair touche" data-t="${t}" aria-label="${t === '⌫' ? 'Effacer' : t}">${t}</button>`).join('')}</div>
      <button class="bouton clair large" id="retour-roles">Retour</button>`);
    const maj = () => { $('#code-points').textContent = [0, 1, 2, 3].map((i) => i < saisie.length ? '●' : '○').join(' '); };
    ecran.querySelectorAll('.touche').forEach((b) => b.onclick = () => {
      if (b.dataset.t === '⌫') saisie = saisie.slice(0, -1); else if (saisie.length < 4) saisie += b.dataset.t;
      maj();
      if (saisie.length === 4) {
        if (saisie === etat.codes[r]) { sessionStorage.setItem('camping10_role', r); location.hash = '#gerant'; afficher(); }
        else { $('#code-erreur').textContent = 'Code faux. Recommencez.'; saisie = ''; setTimeout(maj, 300); }
      }
    });
    $('#retour-roles').onclick = ecranConnexion;
  }

  function barreGerant(titre) {
    return `<div class="barre-gerant"><span class="pastille">${ROLES[role()]}</span><a class="bouton clair" href="#gerant">Accueil gérant</a><button class="bouton clair" id="quitter">Changer de rôle</button></div><h1>${titre}</h1>`;
  }
  function brancherQuitter() { const q = $('#quitter'); if (q) q.onclick = () => { sessionStorage.removeItem('camping10_role'); location.hash = '#gerant'; afficher(); }; }
  function refus() { page(barreGerant('Accès refusé') + `<p class="carte">Le rôle ${ROLES[role()]} n'a pas accès à cette page.</p>`); brancherQuitter(); }

  function ecranGerantAccueil() {
    const tuiles = [
      ['evenements', '#gerant/social', 'Réseaux sociaux', 'orange'],
      ['evenements', '#gerant/accueil', "Donner l'appli (code à scanner)", ''],
      ['evenements', '#gerant/evenements', 'Publier un événement', 'violet'],
      ['evenements', '#gerant/offres', 'Offres et places libres', ''],
      ['caisse', '#gerant/caisse', 'Caisse', ''],
      ['arrivees', '#gerant/arrivees', 'Arrivées du jour', 'violet'],
      ['plan', '#gerant/plan', 'Plan (modifier)', ''],
      ['reglages', '#gerant/reglages', 'Codes et sauvegarde', 'clair'],
    ].filter((t) => peut(t[0]));
    page(barreGerant('Mode gérant') + `<div class="tuiles">${tuiles.map((t) => `<a class="bouton tuile ${t[3]}" href="${t[1]}" data-droit="${t[0]}">${t[2]}</a>`).join('')}</div>
      <p class="petit carte">Les données restent sur cet appareil. Pas de synchronisation entre appareils pour l'instant : utilisez Exporter / Importer.</p>`);
    brancherQuitter();
  }

  // --- événements ---
  function ecranEvenements(idModif) {
    if (!peut('evenements')) return refus();
    const ev = idModif ? Object.assign({}, etat.evenements.find((e) => e.id === idModif)) : { titre: '', texte: '', type: 'Soirée', date: aujourdhui(), heure: '21:00', photo: '' };
    const liste = etat.evenements.slice().sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
    page(barreGerant(idModif ? "Modifier l'événement" : 'Publier un événement') + `
      <div class="deux-colonnes">
        <form class="carte" id="form-ev">
          <div class="rangee"><label class="bouton orange fichier">Prendre une photo<input type="file" accept="image/*" capture="environment" id="ev-photo-cam"></label>
          <label class="bouton clair fichier">Choisir une photo<input type="file" accept="image/*" id="ev-photo"></label></div>
          <label for="ev-titre">Titre</label><input id="ev-titre" required maxlength="60" value="${echap(ev.titre)}">
          <label for="ev-type">Genre</label><select id="ev-type">${TYPES.map((t) => `<option ${t === ev.type ? 'selected' : ''}>${t}</option>`).join('')}</select>
          <div class="rangee"><div><label for="ev-date">Date</label><input type="date" id="ev-date" required value="${ev.date}"></div>
          <div><label for="ev-heure">Heure</label><input type="time" id="ev-heure" value="${ev.heure}"></div></div>
          <label for="ev-texte">Texte</label><textarea id="ev-texte" maxlength="200">${echap(ev.texte)}</textarea>
          <button class="bouton large orange" id="publier" type="submit">${idModif ? 'Enregistrer' : 'Publier'}</button>
          ${idModif ? '<a class="bouton large clair" href="#gerant/evenements">Annuler</a>' : ''}
          <p class="ok" id="ev-message" role="status"></p>
        </form>
        <div><h2>Aperçu de l'affiche</h2><canvas class="affiche" id="apercu"></canvas></div>
      </div>
      <h2>Événements publiés</h2>
      <div class="liste-ev">${liste.map((e) => `<div class="carte ligne-ev"><div><b>${echap(e.titre)}</b><br>${echap(dateLongue(e.date))} · ${echap(heureTexte(e.heure))} · ${echap(e.type)}</div>
        <div class="rangee"><button class="bouton clair modif" data-id="${e.id}">Modifier</button><button class="bouton rouge suppr" data-id="${e.id}">Supprimer</button></div></div>`).join('') || '<p>Aucun.</p>'}</div>`);
    brancherQuitter();
    const lire = () => { ev.titre = $('#ev-titre').value.trim(); ev.type = $('#ev-type').value; ev.date = $('#ev-date').value; ev.heure = $('#ev-heure').value; ev.texte = $('#ev-texte').value.trim(); };
    const apercu = () => { lire(); dessinerAffiche($('#apercu'), ev); };
    ['#ev-titre', '#ev-type', '#ev-date', '#ev-heure', '#ev-texte'].forEach((s) => $(s).addEventListener('input', apercu));
    const surPhoto = async (inp) => { if (!inp.files[0]) return; try { ev.photo = await reduirePhoto(inp.files[0]); apercu(); } catch (e) { alert('Photo illisible.'); } };
    $('#ev-photo').onchange = (e) => surPhoto(e.target); $('#ev-photo-cam').onchange = (e) => surPhoto(e.target);
    apercu();
    $('#form-ev').onsubmit = (e) => {
      e.preventDefault(); lire();
      if (!ev.titre || !ev.date) return;
      if (idModif) { const i = etat.evenements.findIndex((x) => x.id === idModif); etat.evenements[i] = ev; }
      else { ev.id = id(); etat.evenements.push(ev); }
      if (enregistrer()) {
        if (idModif) { location.hash = '#gerant/evenements'; return; }
        ecranEvenements();
        $('#ev-message').innerHTML = `Publié ! <a href="#aujourdhui">Voir côté campeurs</a>`;
      }
    };
    ecran.querySelectorAll('.modif').forEach((b) => b.onclick = () => { location.hash = '#gerant/evenements/' + b.dataset.id; });
    ecran.querySelectorAll('.suppr').forEach((b) => b.onclick = () => {
      if (!confirm('Supprimer cet événement ?')) return;
      etat.evenements = etat.evenements.filter((e) => e.id !== b.dataset.id); enregistrer(); ecranEvenements();
    });
  }

  // --- caisse ---
  function elementBouton(b, balise = 'button') {
    const el = document.createElement(balise);
    el.className = 'bouton-caisse forme-' + (b.forme || 'arrondi') + ' police-' + (b.police || 'titres') + ' taille-' + (b.taille || 'grand');
    el.style.background = b.couleur || '#789CF2'; el.style.color = couleurTexte(b.couleur || '#789CF2');
    const avecPhoto = b.photo && b.affichage !== 'texte', avecTexte = !b.photo || b.affichage !== 'photo';
    el.innerHTML = (avecPhoto ? `<img src="${echap(b.photo)}" alt="">` : '') + (avecTexte ? `<span class="nom">${echap(b.nom)}</span>` : '') + `<span class="prix">${euros(b.prix || 0)}</span>`;
    el.setAttribute('aria-label', b.nom + ', ' + euros(b.prix || 0));
    return el;
  }
  const ventesDuJour = () => etat.ventes.filter((v) => v.date.slice(0, 10) === aujourdhui());
  function ecranCaisse() {
    if (!peut('caisse')) return refus();
    page(barreGerant('Caisse') + `
      <div class="total carte" aria-live="polite"><span>Total du jour</span><b id="total">${euros(ventesDuJour().reduce((s, v) => s + v.prix, 0))}</b><span id="nb-ventes">${ventesDuJour().length} ventes</span></div>
      <p class="flash" id="flash" role="status"></p>
      <div class="grille-caisse" id="grille"></div>
      <details class="carte plus"><summary>Plus d'options</summary>
        <button class="bouton large rouge" id="annuler-vente">Annuler la dernière vente</button>
        <div id="detail-jour"></div>
        <button class="bouton large clair" id="export-csv">Exporter les ventes du jour (tableur)</button>
        ${peut('boutons') ? '<button class="bouton large orange" id="ajout-bouton">Ajouter un bouton</button><p class="petit">Pour régler un bouton : « Régler » sous chaque bouton.</p><label class="interrupteur"><input type="checkbox" id="mode-reglage"> Afficher « Régler » sous les boutons</label>' : ''}
      </details>`);
    brancherQuitter();
    const grille = $('#grille');
    const maj = () => {
      const vj = ventesDuJour();
      $('#total').textContent = euros(vj.reduce((s, v) => s + v.prix, 0));
      $('#nb-ventes').textContent = vj.length + (vj.length > 1 ? ' ventes' : ' vente');
      const parCat = {}; vj.forEach((v) => { parCat[v.categorie] = parCat[v.categorie] || { n: 0, s: 0 }; parCat[v.categorie].n++; parCat[v.categorie].s += v.prix; });
      $('#detail-jour').innerHTML = Object.keys(parCat).length ? '<table class="tableau"><tr><th>Catégorie</th><th>Nombre</th><th>Total</th></tr>' + Object.entries(parCat).map(([c, x]) => `<tr><td>${echap(c)}</td><td>${x.n}</td><td>${euros(x.s)}</td></tr>`).join('') + '</table>' : '<p>Aucune vente aujourd\'hui.</p>';
    };
    const dessinerGrille = () => {
      grille.innerHTML = '';
      const reglage = $('#mode-reglage') && $('#mode-reglage').checked;
      etat.boutons.forEach((b) => {
        const case_ = document.createElement('div'); case_.className = 'case-caisse';
        const el = elementBouton(b);
        el.onclick = () => {
          const d = new Date();
          etat.ventes.push({ id: id(), boutonId: b.id, nom: b.nom, prix: Number(b.prix) || 0, categorie: b.categorie || '', date: dateLocale(d) + 'T' + deux(d.getHours()) + ':' + deux(d.getMinutes()) + ':' + deux(d.getSeconds()) });
          enregistrer(); maj();
          const f = $('#flash'); f.textContent = '+ ' + b.nom + ' ' + euros(b.prix); f.classList.remove('vu'); void f.offsetWidth; f.classList.add('vu');
          el.classList.remove('appui'); void el.offsetWidth; el.classList.add('appui');
          if (navigator.vibrate) navigator.vibrate(30);
        };
        case_.appendChild(el);
        if (reglage) { const r = document.createElement('button'); r.className = 'bouton clair regler'; r.textContent = 'Régler'; r.onclick = () => { location.hash = '#gerant/bouton/' + b.id; }; case_.appendChild(r); }
        grille.appendChild(case_);
      });
    };
    dessinerGrille(); maj();
    $('#annuler-vente').onclick = () => {
      const vj = ventesDuJour(); if (!vj.length) return;
      const der = vj[vj.length - 1];
      if (!confirm('Annuler : ' + der.nom + ' ' + euros(der.prix) + ' ?')) return;
      etat.ventes = etat.ventes.filter((v) => v.id !== der.id); enregistrer(); maj();
      $('#flash').textContent = 'Annulé : ' + der.nom;
    };
    $('#export-csv').onclick = () => {
      const l = [['date', 'heure', 'produit', 'catégorie', 'prix']].concat(ventesDuJour().map((v) => [v.date.slice(0, 10), v.date.slice(11, 16), v.nom, v.categorie, String(v.prix).replace('.', ',')]));
      telecharger('ventes-' + aujourdhui() + '.csv', '﻿' + l.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n'), 'text/csv');
    };
    if ($('#ajout-bouton')) { $('#ajout-bouton').onclick = () => { location.hash = '#gerant/bouton/nouveau'; }; $('#mode-reglage').onchange = dessinerGrille; }
  }

  function ecranReglerBouton(idB) {
    if (!peut('boutons')) return refus();
    const nouveau = idB === 'nouveau';
    const existant = etat.boutons.find((x) => x.id === idB);
    if (!nouveau && !existant) { location.hash = '#gerant/caisse'; return; }
    const b = nouveau ? { nom: 'Nouveau', prix: 1, categorie: 'Divers', couleur: '#789CF2', forme: 'arrondi', police: 'titres', taille: 'grand', affichage: 'texte', photo: '' } : Object.assign({}, existant);
    const choix = (nom, valeurs, actuel) => `<div class="choix" role="radiogroup">${valeurs.map(([v, t]) => `<label class="option"><input type="radio" name="${nom}" value="${v}" ${v === actuel ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
    page(barreGerant(nouveau ? 'Nouveau bouton' : 'Régler le bouton') + `
      <div class="deux-colonnes">
        <form class="carte" id="form-b">
          <label for="b-nom">Nom</label><input id="b-nom" required maxlength="24" value="${echap(b.nom)}">
          <div class="rangee"><div><label for="b-prix">Prix (€)</label><input id="b-prix" type="number" inputmode="decimal" min="0" step="0.1" required value="${b.prix}"></div>
          <div><label for="b-cat">Catégorie</label><input id="b-cat" maxlength="24" value="${echap(b.categorie)}"></div></div>
          <label>Couleur</label><div class="choix">${COULEURS.map((c) => `<label class="pastille-couleur" style="background:${c}"><input type="radio" name="couleur" value="${c}" ${c.toLowerCase() === (b.couleur || '').toLowerCase() ? 'checked' : ''} aria-label="couleur ${c}"></label>`).join('')}</div>
          <label>Forme</label>${choix('forme', [['arrondi', 'Arrondi'], ['carre', 'Carré'], ['rond', 'Rond']], b.forme)}
          <label>Police</label>${choix('police', [['titres', 'Titres'], ['texte', 'Texte']], b.police)}
          <label>Taille du texte</label>${choix('taille', [['normal', 'Normal'], ['grand', 'Grand'], ['tres-grand', 'Très grand']], b.taille)}
          <label>Afficher</label>${choix('affichage', [['texte', 'Texte'], ['photo', 'Photo'], ['photo-texte', 'Photo + texte']], b.affichage)}
          <div class="rangee"><label class="bouton orange fichier">Prendre une photo<input type="file" accept="image/*" capture="environment" id="b-photo-cam"></label>
          <label class="bouton clair fichier">Choisir une photo<input type="file" accept="image/*" id="b-photo"></label></div>
          <button class="bouton large" type="submit" id="b-enregistrer">Enregistrer</button>
          ${nouveau ? '' : '<button class="bouton large rouge" type="button" id="b-suppr">Supprimer ce bouton</button>'}
          <a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a>
        </form>
        <div><h2>Aperçu</h2><div class="grille-caisse apercu-bouton" id="apercu-b"></div></div>
      </div>`);
    brancherQuitter();
    const f = $('#form-b');
    const lire = () => {
      b.nom = $('#b-nom').value.trim() || 'Sans nom'; b.prix = Math.max(0, parseFloat(String($('#b-prix').value).replace(',', '.')) || 0); b.categorie = $('#b-cat').value.trim() || 'Divers';
      ['couleur', 'forme', 'police', 'taille', 'affichage'].forEach((k) => { const r = f.querySelector(`input[name="${k}"]:checked`); if (r) b[k] = r.value; });
    };
    const apercu = () => { lire(); const a = $('#apercu-b'); a.innerHTML = ''; a.appendChild(elementBouton(b, 'div')); };
    f.addEventListener('input', apercu); f.addEventListener('change', apercu);
    const surPhoto = async (inp) => { if (!inp.files[0]) return; try { b.photo = await reduirePhoto(inp.files[0]); if (b.affichage === 'texte') { f.querySelector('input[name="affichage"][value="photo-texte"]').checked = true; } apercu(); } catch (e) { alert('Photo illisible.'); } };
    $('#b-photo').onchange = (e) => surPhoto(e.target); $('#b-photo-cam').onchange = (e) => surPhoto(e.target);
    apercu();
    f.onsubmit = (e) => {
      e.preventDefault(); lire();
      if (nouveau) { b.id = id(); etat.boutons.push(b); } else etat.boutons[etat.boutons.findIndex((x) => x.id === idB)] = b;
      if (enregistrer()) location.hash = '#gerant/caisse';
    };
    if ($('#b-suppr')) $('#b-suppr').onclick = () => { if (confirm('Supprimer le bouton « ' + b.nom + ' » ?')) { etat.boutons = etat.boutons.filter((x) => x.id !== idB); enregistrer(); location.hash = '#gerant/caisse'; } };
  }

  // --- arrivées ---
  function ecranArrivees() {
    if (!peut('arrivees')) return refus();
    const l = etat.arrivees.filter((a) => a.date === aujourdhui());
    page(barreGerant('Arrivées du jour') + `<p class="fictif">Données fictives de démonstration.</p>
      <div class="carte"><table class="tableau" id="table-arrivees"><tr><th>Heure</th><th>Emplacement</th><th>Nom</th><th>Pers.</th></tr>
      ${l.map((a) => `<tr><td>${echap(heureTexte(a.heure))}</td><td>${echap(a.emplacement)}</td><td>${echap(a.nom)}</td><td>${a.personnes}</td></tr>`).join('') || '<tr><td colspan="4">Aucune arrivée.</td></tr>'}</table></div>`);
    brancherQuitter();
  }

  // --- plan ---
  function ecranPlanGerant() {
    if (!peut('plan')) return refus();
    page(barreGerant('Plan') + `<div class="carte"><p>Dans la maquette 3D, touchez <b>Modifier</b> pour ajouter des douches, poteaux, jeux, mobil-homes (bouton « Ajouter », puis « Changer le type »).</p>
      <a class="bouton large orange" href="${PLAN}">Ouvrir l'éditeur du plan</a>
      <p class="petit">Les modifications du plan sont enregistrées sur cet appareil (Exporter / Importer dans la maquette).</p></div>`);
    brancherQuitter();
  }

  // --- codes et sauvegarde ---
  function telecharger(nom, contenu, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(contenu instanceof Blob ? contenu : new Blob([contenu], { type })); a.download = nom;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function ecranReglages() {
    if (!peut('reglages')) return refus();
    page(barreGerant('Codes et sauvegarde') + `
      <form class="carte" id="form-codes"><h2>Codes (4 chiffres)</h2>
        ${Object.keys(ROLES).map((r) => `<label for="code-${r}">${ROLES[r]}</label><input id="code-${r}" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required value="${etat.codes[r]}">`).join('')}
        <label class="interrupteur"><input type="checkbox" id="codes-actifs" ${etat.codesActifs ? 'checked' : ''}> Demander le code (à activer au lancement réel)</label>
        <button class="bouton large" type="submit">Enregistrer les codes</button><p class="ok" id="codes-ok" role="status"></p></form>
      <div class="carte"><h2>Sauvegarde</h2>
        <p>Les données restent sur cet appareil. <b>Pas de synchronisation entre appareils pour l'instant.</b> Pour passer à un autre appareil : Exporter ici, puis Importer là-bas.</p>
        <button class="bouton large" id="exporter">Exporter (fichier JSON)</button>
        <label class="bouton large clair fichier">Importer un fichier JSON<input type="file" accept="application/json,.json" id="importer"></label>
        <p class="ok" id="import-ok" role="status"></p></div>`);
    brancherQuitter();
    $('#form-codes').onsubmit = (e) => {
      e.preventDefault();
      const n = {}; for (const r of Object.keys(ROLES)) { const v = $('#code-' + r).value; if (!/^\d{4}$/.test(v)) { $('#codes-ok').textContent = 'Il faut 4 chiffres pour ' + ROLES[r] + '.'; return; } n[r] = v; }
      etat.codes = n; etat.codesActifs = $('#codes-actifs').checked; if (enregistrer()) $('#codes-ok').textContent = etat.codesActifs ? 'Codes enregistrés et activés.' : 'Codes enregistrés (pas encore demandés).';
    };
    $('#exporter').onclick = () => telecharger('camping-sauvegarde-' + aujourdhui() + '.json', JSON.stringify(etat, null, 1), 'application/json');
    $('#importer').onchange = (e) => {
      const fi = e.target.files[0]; if (!fi) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (d.version !== 1 || !Array.isArray(d.evenements) || !Array.isArray(d.boutons) || !Array.isArray(d.ventes) || !d.codes) throw new Error('format');
          if (!confirm('Remplacer toutes les données de cet appareil par ce fichier ?')) return;
          etat = d; enregistrer(); $('#import-ok').textContent = 'Import terminé.';
        } catch (err) { $('#import-ok').textContent = "Ce fichier n'est pas une sauvegarde de l'application."; }
      };
      r.readAsText(fi);
    };
  }


  // ================= RÉSEAUX, OFFRES, DISPONIBILITÉS, DIFFUSION =================
  const RESEAUX = {
    facebook: { nom: 'Facebook', couleur: '#1877F2' }, instagram: { nom: 'Instagram', couleur: '#C13584' },
    whatsapp: { nom: 'WhatsApp', couleur: '#25D366' }, tiktok: { nom: 'TikTok', couleur: '#111111' },
    youtube: { nom: 'YouTube', couleur: '#FF0000' }, google: { nom: 'Fiche Google', couleur: '#4285F4' },
    x: { nom: 'X', couleur: '#000000' }, threads: { nom: 'Threads', couleur: '#000000' }, linkedin: { nom: 'LinkedIn', couleur: '#0A66C2' },
    pinterest: { nom: 'Pinterest', couleur: '#E60023' }, snapchat: { nom: 'Snapchat', couleur: '#FFFC00' }, site: { nom: 'Site internet', couleur: '#3D2F81' },
    autre: { nom: 'Autre', couleur: '#607382' },
  };
  // anciennes sauvegardes : on ajoute les nouvelles rubriques sans rien perdre
  etat.reseaux = etat.reseaux || [];
  etat.offres = etat.offres || [];
  etat.dispos = etat.dispos || { mobilhomes: '', emplacements: '', texte: '', maj: '' };
  etat.diffusions = etat.diffusions || [];
  const offresEnCours = () => etat.offres.filter((o) => (!o.au || o.au >= aujourdhui()) && (!o.du || o.du <= aujourdhui()));
  const lienAppli = () => location.href.split('#')[0].replace(/index\.html$/, '');

  function blocSuivre() {
    if (!etat.reseaux.length) return '';
    return `<h2>Suivez le camping</h2><div class="grille-reseaux">${etat.reseaux.map((r) => {
      const t = RESEAUX[r.type] || RESEAUX.autre;
      return `<a class="bouton reseau" style="background:${t.couleur};color:${couleurTexte(t.couleur)}" href="${echap(r.lien)}" target="_blank" rel="noopener">${echap(r.nom || t.nom)}</a>`;
    }).join('')}</div>`;
  }
  function blocOffresDispos() {
    const o = offresEnCours(), d = etat.dispos;
    let h = '';
    if (o.length) h += `<h2>Offres du moment</h2>${o.map((x) => `<div class="carte offre">${x.photo ? `<img class="zoom" src="${echap(x.photo)}" alt="">` : ''}<div><h3>${echap(x.titre)}</h3>${x.prix ? `<p class="prix-offre">${echap(x.prix)}</p>` : ''}<p>${echap(x.texte)}</p>${x.au ? `<p class="petit">Jusqu'au ${echap(dateLongue(x.au))}</p>` : ''}</div></div>`).join('')}`;
    if (d.mobilhomes !== '' || d.emplacements !== '' || d.texte) h += `<h2>Places disponibles</h2><div class="carte dispos">
      ${d.mobilhomes !== '' ? `<p><b class="grand">${echap(d.mobilhomes)}</b> mobil-home${Number(d.mobilhomes) > 1 ? 's' : ''} libre${Number(d.mobilhomes) > 1 ? 's' : ''}</p>` : ''}
      ${d.emplacements !== '' ? `<p><b class="grand">${echap(d.emplacements)}</b> emplacement${Number(d.emplacements) > 1 ? 's' : ''} libre${Number(d.emplacements) > 1 ? 's' : ''}</p>` : ''}
      ${d.texte ? `<p>${echap(d.texte)}</p>` : ''}${d.maj ? `<p class="petit">Mis à jour le ${echap(dateLongue(d.maj))}</p>` : ''}
      <a class="bouton large orange" href="#reserver">Réserver</a></div>`;
    return h;
  }
  function boutonPartagerAppli() {
    return `<button class="bouton large clair" id="partager-appli">Envoyer l'appli à un ami</button>`;
  }
  function brancherPartagerAppli() {
    const b = $('#partager-appli'); if (!b) return;
    b.onclick = async () => {
      const d = { title: 'Camping Amitié & Nature', text: "L'appli du camping Amitié & Nature : programme, plan, offres.", url: lienAppli() };
      if (window.AppCamping) return window.AppCamping.partagerTexte(d.text + ' ' + d.url);
      try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(d.url); b.textContent = 'Lien copié !'; } } catch (e) { /* annulé */ }
    };
  }

  // --- mes réseaux (gérant) ---
  function ecranMesReseaux() {
    if (!peut('reglages')) return refus();
    page(barreGerant('Mes réseaux') + `
      <p>Ajoutez chaque réseau du camping. Les campeurs verront un bouton pour le suivre.</p>
      <form class="carte" id="form-r">
        <label>1. Quel réseau ?</label>
        <div class="grille-reseaux choix-reseau">${Object.keys(RESEAUX).map((k) => `<label class="option-reseau"><input type="radio" name="type" value="${k}" ${k === 'facebook' ? 'checked' : ''}><span style="background:${RESEAUX[k].couleur};color:${couleurTexte(RESEAUX[k].couleur)}">${RESEAUX[k].nom}</span></label>`).join('')}</div>
        <label for="r-lien">2. Collez le lien de la page</label><input id="r-lien" type="text" inputmode="url" autocapitalize="off" required placeholder="https://…">
        <label for="r-nom">3. Nom affiché (facultatif)</label><input id="r-nom" maxlength="30" placeholder="Ex. : Notre chaîne WhatsApp">
        <button class="bouton large orange" type="submit">Ajouter</button>
        <p class="ok" id="r-ok" role="status"></p>
      </form>
      <h2>Réseaux ajoutés</h2>
      <div>${etat.reseaux.map((r) => `<div class="carte ligne-ev"><div><b>${echap(r.nom || (RESEAUX[r.type] || RESEAUX.autre).nom)}</b><br><span class="petit">${echap(r.lien)}</span></div><button class="bouton rouge suppr-r" data-id="${r.id}">Retirer</button></div>`).join('') || '<p class="carte">Aucun pour l\'instant.</p>'}</div>`);
    brancherQuitter();
    $('#form-r').onsubmit = (e) => {
      e.preventDefault();
      let lien = $('#r-lien').value.trim(); if (!/^https?:\/\//i.test(lien)) lien = 'https://' + lien;
      etat.reseaux.push({ id: id(), type: $('#form-r').querySelector('input[name="type"]:checked').value, lien, nom: $('#r-nom').value.trim() });
      if (enregistrer()) { ecranMesReseaux(); $('#r-ok').textContent = 'Ajouté !'; }
    };
    ecran.querySelectorAll('.suppr-r').forEach((b) => b.onclick = () => { if (confirm('Retirer ce réseau ?')) { etat.reseaux = etat.reseaux.filter((r) => r.id !== b.dataset.id); enregistrer(); ecranMesReseaux(); } });
  }

  // --- offres et disponibilités (gérant) ---
  function ecranOffres() {
    if (!peut('evenements')) return refus();
    const d = etat.dispos;
    page(barreGerant('Offres et places libres') + `
      <form class="carte" id="form-d"><h2>Places libres</h2>
        <div class="rangee"><div><label for="d-mh">Mobil-homes libres</label><input id="d-mh" type="number" min="0" inputmode="numeric" value="${echap(d.mobilhomes)}"></div>
        <div><label for="d-em">Emplacements libres</label><input id="d-em" type="number" min="0" inputmode="numeric" value="${echap(d.emplacements)}"></div></div>
        <label for="d-txt">Petit mot (facultatif)</label><input id="d-txt" maxlength="120" value="${echap(d.texte)}" placeholder="Ex. : Encore de la place pour le week-end !">
        <button class="bouton large" type="submit">Enregistrer</button>
        <a class="bouton large orange" href="#gerant/diffuser/dispos">Diffuser sur les réseaux</a>
        <p class="ok" id="d-ok" role="status"></p></form>
      <form class="carte" id="form-o"><h2>Nouvelle offre</h2>
        <div class="rangee"><label class="bouton orange fichier">Prendre une photo<input type="file" accept="image/*" capture="environment" id="o-cam"></label>
        <label class="bouton clair fichier">Choisir une photo<input type="file" accept="image/*" id="o-photo"></label></div>
        <img id="o-apercu" class="apercu-photo" alt="" hidden>
        <label for="o-titre">Titre</label><input id="o-titre" required maxlength="50" placeholder="Ex. : -20 % sur les mobil-homes">
        <label for="o-prix">Prix ou remise (facultatif)</label><input id="o-prix" maxlength="30" placeholder="Ex. : 49 € la nuit">
        <label for="o-texte">Texte</label><textarea id="o-texte" maxlength="200"></textarea>
        <div class="rangee"><div><label for="o-du">Du</label><input type="date" id="o-du" value="${aujourdhui()}"></div><div><label for="o-au">Au</label><input type="date" id="o-au"></div></div>
        <button class="bouton large orange" type="submit">Publier l'offre</button></form>
      <h2>Offres</h2>
      <div>${etat.offres.map((o) => `<div class="carte ligne-ev"><div><b>${echap(o.titre)}</b><br><span class="petit">${o.au ? 'jusqu\'au ' + echap(dateLongue(o.au)) : 'sans date de fin'}</span></div>
        <div class="rangee"><a class="bouton orange" href="#gerant/diffuser/offre/${o.id}">Diffuser</a><button class="bouton rouge suppr-o" data-id="${o.id}">Supprimer</button></div></div>`).join('') || '<p class="carte">Aucune offre.</p>'}</div>`);
    brancherQuitter();
    $('#form-d').onsubmit = (e) => {
      e.preventDefault();
      etat.dispos = { mobilhomes: $('#d-mh').value, emplacements: $('#d-em').value, texte: $('#d-txt').value.trim(), maj: aujourdhui() };
      if (enregistrer()) $('#d-ok').textContent = 'Enregistré. Les campeurs le voient dans « Aujourd\'hui ».';
    };
    let photo = '';
    const surPhoto = async (inp) => { if (!inp.files[0]) return; try { photo = await reduirePhoto(inp.files[0]); const a = $('#o-apercu'); a.src = photo; a.hidden = false; } catch (e) { alert('Photo illisible.'); } };
    $('#o-photo').onchange = (e) => surPhoto(e.target); $('#o-cam').onchange = (e) => surPhoto(e.target);
    $('#form-o').onsubmit = (e) => {
      e.preventDefault();
      const o = { id: id(), titre: $('#o-titre').value.trim(), prix: $('#o-prix').value.trim(), texte: $('#o-texte').value.trim(), du: $('#o-du').value, au: $('#o-au').value, photo };
      if (!o.titre) return;
      etat.offres.push(o); if (enregistrer()) location.hash = '#gerant/diffuser/offre/' + o.id;
    };
    ecran.querySelectorAll('.suppr-o').forEach((b) => b.onclick = () => { if (confirm('Supprimer cette offre ?')) { etat.offres = etat.offres.filter((o) => o.id !== b.dataset.id); enregistrer(); ecranOffres(); } });
  }

  // --- textes tout prêts ---
  const MOT_FIN = '\n\nCamping Amitié & Nature, Brétignolles-sur-Mer';
  function texteEvenement(e) { return `${e.type ? e.type + ' : ' : ''}${e.titre}\n${dateLongue(e.date).replace(/^./, (c) => c.toUpperCase())}${e.heure ? ' à ' + heureTexte(e.heure) : ''}${e.texte ? '\n' + e.texte : ''}${MOT_FIN}`; }
  function texteOffre(o) { return `Offre : ${o.titre}${o.prix ? '\n' + o.prix : ''}${o.texte ? '\n' + o.texte : ''}${o.au ? '\nJusqu\'au ' + dateLongue(o.au) : ''}${MOT_FIN}`; }
  function texteDispos() {
    const d = etat.dispos, l = [];
    if (d.mobilhomes !== '') l.push(`${d.mobilhomes} mobil-home${Number(d.mobilhomes) > 1 ? 's' : ''} libre${Number(d.mobilhomes) > 1 ? 's' : ''}`);
    if (d.emplacements !== '') l.push(`${d.emplacements} emplacement${Number(d.emplacements) > 1 ? 's' : ''} libre${Number(d.emplacements) > 1 ? 's' : ''}`);
    return `Places disponibles : ${l.join(' et ') || 'demandez à l\'accueil'}${d.texte ? '\n' + d.texte : ''}\nRéservez vite !${MOT_FIN}`;
  }
  async function texteDuJour() {
    const auj = aujourdhui();
    const ev = etat.evenements.filter((e) => e.date === auj).sort((a, b) => (a.heure || '').localeCompare(b.heure || ''));
    let meteo = '';
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=46.6055&longitude=-1.8465&daily=temperature_2m_max,precipitation_probability_max,weather_code&timezone=Europe%2FParis&forecast_days=1');
      const j = await r.json(); const t = Math.round(j.daily.temperature_2m_max[0]), p = j.daily.precipitation_probability_max[0], c = j.daily.weather_code[0];
      const ciel = c <= 1 ? 'grand soleil' : c <= 3 ? 'quelques nuages' : c >= 61 ? 'de la pluie' : 'un ciel gris';
      meteo = `Météo : ${ciel}, ${t} °C${p >= 50 ? ', pensez au parapluie' : ''}.\n`;
    } catch (e) { /* hors connexion : pas de météo */ }
    const o = offresEnCours();
    return `Bonjour à tous ! ${dateLongue(auj).replace(/^./, (c) => c.toUpperCase())} au camping.\n${meteo}` +
      (ev.length ? `Au programme :\n${ev.map((e) => `• ${heureTexte(e.heure)} : ${e.titre}`).join('\n')}` : 'Journée détente, profitez de la piscine et de la plage !') +
      (o.length ? `\n\nOffre du moment : ${o[0].titre}${o[0].prix ? ' (' + o[0].prix + ')' : ''}` : '') + MOT_FIN;
  }

  // --- visuels dans tous les formats ---
  const FORMATS = { carre: [1080, 1080, 'Carré (publication)'], histoire: [1080, 1920, 'Vertical (story, statut)'], large: [1200, 630, 'Large (Facebook, site)'] };
  async function dessinerVisuel(canvas, f, contenu) {
    const [W, H] = FORMATS[f]; canvas.width = W; canvas.height = H;
    try { await Promise.all([document.fonts.load('60px "Changa One"'), document.fonts.load('30px "Open Sans"')]); } catch (e) { /* secours */ }
    const ctx = canvas.getContext('2d'), u = f === 'large' ? 0.8 : f === 'histoire' ? 1.15 : 1;
    ctx.fillStyle = '#3D2F81'; ctx.fillRect(0, 0, W, H);
    const img = await chargerImage(contenu.photo);
    const large = f === 'large', ph = large ? H : f === 'histoire' ? H * 0.58 : H * 0.48, pw = large ? W * 0.48 : W;
    if (img) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, ph); ctx.clip(); const k = Math.max(pw / img.width, ph / img.height); ctx.drawImage(img, (pw - img.width * k) / 2, (ph - img.height * k) / 2, img.width * k, img.height * k); ctx.restore(); }
    else { ctx.fillStyle = '#789CF2'; ctx.fillRect(0, 0, pw, ph); }
    const logo = await chargerImage('images/camping/logo.png');
    if (logo) { const s = 150 * u; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(30 * u + s / 2, 30 * u + s / 2, s / 2 + 6 * u, 0, 7); ctx.fill(); ctx.drawImage(logo, 30 * u, 30 * u + (s - s * logo.height / logo.width) / 2, s, s * logo.height / logo.width); }
    const x0 = large ? pw + 40 : 60 * u, larg = large ? W - pw - 80 : W - 120 * u; let y = large ? 110 : ph + 90 * u;
    if (contenu.etiquette) { ctx.font = `${40 * u}px "Changa One", sans-serif`; const tw = ctx.measureText(contenu.etiquette).width + 50 * u; ctx.fillStyle = '#FE8D4F'; arrondi(ctx, x0, y - 50 * u, tw, 66 * u, 33 * u); ctx.fill(); ctx.fillStyle = '#3D2F81'; ctx.fillText(contenu.etiquette, x0 + 25 * u, y - 5 * u); y += 50 * u; }
    ctx.fillStyle = '#fff'; let t = 84 * u; ctx.font = `${t}px "Changa One", sans-serif`;
    let tl = lignes(ctx, contenu.titre, larg); if (tl.length > 2) { t *= 0.78; ctx.font = `${t}px "Changa One", sans-serif`; tl = lignes(ctx, contenu.titre, larg); }
    y += t * 0.6; tl.slice(0, 3).forEach((l) => { ctx.fillText(l, x0, y); y += t * 1.05; });
    if (contenu.ligne2) { ctx.fillStyle = '#E6DB55'; ctx.font = `${56 * u}px "Changa One", sans-serif`; lignes(ctx, contenu.ligne2, larg).slice(0, 2).forEach((l) => { ctx.fillText(l, x0, y + 10 * u); y += 62 * u; }); y += 10 * u; }
    ctx.fillStyle = '#fff'; ctx.font = `${40 * u}px "Open Sans", sans-serif`;
    lignes(ctx, contenu.texte, larg).slice(0, Math.max(0, Math.floor((H - 110 * u - y) / (50 * u)))).forEach((l) => { ctx.fillText(l, x0, y); y += 50 * u; });
    ctx.fillStyle = '#FE8D4F'; ctx.fillRect(large ? pw : 0, H - 80 * u, large ? W - pw : W, 80 * u);
    ctx.fillStyle = '#3D2F81'; ctx.font = `${40 * u}px "Changa One", sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('Camping Amitié & Nature', large ? pw + (W - pw) / 2 : W / 2, H - 26 * u); ctx.textAlign = 'left';
  }
  const versFichier = (canvas, nom) => new Promise((ok) => canvas.toBlob((b) => ok(new File([b], nom, { type: 'image/jpeg' })), 'image/jpeg', 0.88));

  // --- écran « Diffuser partout » ---
  function ecranDiffuser(quoi, idElt) {
    if (!peut('evenements')) return refus();
    if (!quoi) {
      page(barreGerant('Diffuser partout') + `<p>Que voulez-vous annoncer ?</p>
        <div class="tuiles">
          <a class="bouton tuile orange" href="#gerant/diffuser/jour">Le message du jour</a>
          <a class="bouton tuile" href="#gerant/diffuser/evenement">Un événement</a>
          <a class="bouton tuile violet" href="#gerant/offres">Une offre</a>
          <a class="bouton tuile" href="#gerant/diffuser/dispos">Les places libres</a>
          <a class="bouton tuile clair" href="#gerant/diffuser/libre">Un message, une photo ou une vidéo</a>
        </div>`);
      return brancherQuitter();
    }
    if (quoi === 'evenement' && !idElt) {
      const l = etat.evenements.filter((e) => e.date >= aujourdhui()).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
      page(barreGerant('Quel événement ?') + `<div class="tuiles">${l.map((e) => `<a class="bouton tuile" href="#gerant/diffuser/evenement/${e.id}">${echap(e.titre)}<br><small>${echap(dateLongue(e.date))}</small></a>`).join('') || '<p class="carte">Aucun événement à venir.</p>'}
        <a class="bouton tuile orange" href="#gerant/evenements">Créer un événement</a></div>`);
      return brancherQuitter();
    }
    let contenu = { titre: '', ligne2: '', texte: '', photo: '', etiquette: '', message: '' };
    if (quoi === 'evenement') { const e = etat.evenements.find((x) => x.id === idElt); if (!e) { location.hash = '#gerant/diffuser'; return; }
      contenu = { titre: e.titre, ligne2: (dateLongue(e.date) + (e.heure ? ' · ' + heureTexte(e.heure) : '')).replace(/^./, (c) => c.toUpperCase()), texte: e.texte, photo: e.photo, etiquette: (e.type || '').toUpperCase(), message: texteEvenement(e) }; }
    if (quoi === 'offre') { const o = etat.offres.find((x) => x.id === idElt); if (!o) { location.hash = '#gerant/offres'; return; }
      contenu = { titre: o.titre, ligne2: o.prix, texte: o.texte, photo: o.photo || 'images/camping/mobilhome-terrasse.jpg', etiquette: 'OFFRE', message: texteOffre(o) }; }
    if (quoi === 'dispos') { const d = etat.dispos;
      contenu = { titre: 'Places disponibles', ligne2: [d.mobilhomes !== '' ? d.mobilhomes + (Number(d.mobilhomes) > 1 ? ' mobil-homes' : ' mobil-home') : '', d.emplacements !== '' ? d.emplacements + (Number(d.emplacements) > 1 ? ' emplacements' : ' emplacement') : ''].filter(Boolean).join(' · '), texte: d.texte || 'Réservez vite !', photo: 'images/camping/mobilhomes-allee.jpg', etiquette: 'DISPONIBLE', message: texteDispos() }; }
    if (quoi === 'jour') contenu = { titre: "Aujourd'hui au camping", ligne2: dateLongue(aujourdhui()).replace(/^./, (c) => c.toUpperCase()), texte: '', photo: 'images/camping/accueil.jpg', etiquette: 'BONJOUR', message: '…' };
    if (quoi === 'libre') contenu = { titre: '', ligne2: '', texte: '', photo: '', etiquette: '', message: '' };
    let video = null;
    page(barreGerant('Diffuser partout') + `
      <div class="deux-colonnes">
        <div class="carte">
          <div class="etape"><span>1</span> Photo ou vidéo</div>
          <div class="rangee"><label class="bouton orange fichier">Prendre une photo<input type="file" accept="image/*" capture="environment" id="m-cam"></label>
          <label class="bouton clair fichier">Choisir photo ou vidéo<input type="file" accept="image/*,video/*" id="m-fichier"></label></div>
          <p class="petit" id="m-video-info" hidden></p>
          <div class="etape"><span>2</span> Le titre sur l'image</div>
          <input id="m-titre" maxlength="60" value="${echap(contenu.titre)}" placeholder="Ex. : Soirée crêpes ce soir !">
          <div class="etape"><span>3</span> Le message</div>
          <textarea id="m-texte" rows="7" maxlength="1500">${echap(contenu.message)}</textarea>
          <div class="etape"><span>4</span> Publier</div>
          <p>Touchez <b>Publier</b>, puis choisissez l'appli (WhatsApp, Instagram, Facebook…). Le message est déjà copié : si l'appli ne l'affiche pas, faites « Coller ».</p>
          <div id="m-boutons"></div>
          <details class="plus"><summary>Plus d'options</summary>
            <p>Format de l'image :</p><div class="choix">${Object.keys(FORMATS).map((k) => `<label class="option"><input type="radio" name="format" value="${k}" ${k === 'carre' ? 'checked' : ''}><span>${FORMATS[k][2]}</span></label>`).join('')}</div>
            <button class="bouton large clair" id="m-telecharger">Enregistrer l'image sur l'appareil</button>
            <button class="bouton large clair" id="m-copier">Copier seulement le message</button>
          </details>
          <p class="ok" id="m-ok" role="status"></p>
        </div>
        <div><h2>Aperçu</h2><canvas class="affiche" id="m-apercu"></canvas><video id="m-video" class="affiche" controls hidden></video></div>
      </div>`);
    brancherQuitter();
    if (quoi === 'jour') texteDuJour().then((t) => { if ($('#m-texte')) $('#m-texte').value = t; });
    const fmt = () => ecran.querySelector('input[name="format"]:checked').value;
    const apercu = () => { contenu.titre = $('#m-titre').value.trim(); if (!video) dessinerVisuel($('#m-apercu'), fmt(), Object.assign({}, contenu, { texte: contenu.texte || ($('#m-texte').value.split('\n')[1] || '') })); };
    $('#m-titre').addEventListener('input', apercu); ecran.querySelectorAll('input[name="format"]').forEach((r) => r.onchange = apercu);
    const surFichier = async (inp) => {
      const fi = inp.files[0]; if (!fi) return;
      if (fi.type.startsWith('video/')) {
        video = fi; $('#m-apercu').hidden = true; const v = $('#m-video'); v.src = URL.createObjectURL(fi); v.hidden = false;
        const i = $('#m-video-info'); i.hidden = false; i.textContent = `Vidéo : ${(fi.size / 1048576).toFixed(1)} Mo. Elle sera publiée telle quelle avec le message.`;
      } else { video = null; $('#m-video').hidden = true; $('#m-apercu').hidden = false; $('#m-video-info').hidden = true; try { contenu.photo = await reduirePhoto(fi); } catch (e) { alert('Photo illisible.'); } apercu(); }
    };
    $('#m-cam').onchange = (e) => surFichier(e.target); $('#m-fichier').onchange = (e) => surFichier(e.target);
    apercu();
    const message = () => $('#m-texte').value.trim();
    const fichier = async () => video || versFichier($('#m-apercu'), 'camping-' + aujourdhui() + '-' + fmt() + '.jpg');
    const noter = (ou) => { etat.diffusions.push({ date: new Date().toISOString(), ou, titre: $('#m-titre').value.trim() || message().slice(0, 40) }); enregistrer(); };
    // un gros bouton « Publier » + un bouton par réseau ajouté (pour cocher ce qui est fait)
    const reseaux = etat.reseaux.length ? etat.reseaux : [];
    $('#m-boutons').innerHTML = `<button class="bouton large orange" id="m-publier">Publier</button>
      ${reseaux.length ? `<p class="petit">À faire sur chaque réseau (touchez pour publier, il se coche) :</p><div class="grille-reseaux">${reseaux.map((r) => { const t = RESEAUX[r.type] || RESEAUX.autre; return `<button class="bouton reseau publier-r" data-id="${r.id}" style="background:${t.couleur};color:${couleurTexte(t.couleur)}">${echap(r.nom || t.nom)}</button>`; }).join('')}</div>` : '<p class="petit">Astuce : ajoutez vos réseaux dans « Mes réseaux » pour les cocher au fur et à mesure.</p>'}`;
    const publier = async (bouton, ou) => {
      const m = message(); try { if (window.AppCamping) window.AppCamping.copier(m); else await navigator.clipboard.writeText(m); } catch (e) { /* pas de presse-papiers */ }
      const f = await fichier();
      const d = { text: m, files: [f] };
      if (window.AppCamping) {   // version APK : partage par Android
        const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(f); });
        window.AppCamping.partager(b64, f.type, f.name, m); noter(ou);
        if (bouton) { bouton.classList.add('fait'); bouton.textContent = '✓ ' + bouton.textContent.replace(/^✓ /, ''); }
        $('#m-ok').textContent = 'Envoyé ! Recommencez pour un autre réseau.'; return;
      }
      try {
        if (navigator.canShare && navigator.canShare(d)) await navigator.share(d);
        else if (navigator.share) await navigator.share({ text: m });
        else { telecharger(f.name, f, f.type); noter(ou); $('#m-ok').textContent = "Image enregistrée et message copié : ouvrez le réseau, ajoutez l'image et collez le message."; return; }
        noter(ou); if (bouton) { bouton.classList.add('fait'); bouton.textContent = '✓ ' + bouton.textContent.replace(/^✓ /, ''); }
        $('#m-ok').textContent = 'Envoyé ! Recommencez pour un autre réseau.';
      } catch (e) { /* annulé par l'utilisateur */ }
    };
    $('#m-publier').onclick = (e) => publier(null, 'partout');
    ecran.querySelectorAll('.publier-r').forEach((b) => b.onclick = () => publier(b, b.dataset.id));
    $('#m-telecharger').onclick = async () => { const f = await fichier(); telecharger(f.name, f, f.type); };
    $('#m-copier').onclick = async () => { try { await navigator.clipboard.writeText(message()); $('#m-ok').textContent = 'Message copié.'; } catch (e) { $('#m-ok').textContent = 'Copie impossible : sélectionnez le texte à la main.'; } };
  }



  // ================= RUBRIQUE « RÉSEAUX SOCIAUX » =================
  function ecranSocialGerant() {
    if (!peut('evenements')) return refus();
    const der = etat.diffusions.slice(-15).reverse();
    const nomOu = (ou) => { if (ou === 'partout') return 'au choix'; const r = etat.reseaux.find((x) => x.id === ou); return r ? (r.nom || (RESEAUX[r.type] || RESEAUX.autre).nom) : 'réseau retiré'; };
    page(barreGerant('Réseaux sociaux') + `
      <div class="tuiles">
        <a class="bouton tuile orange" href="#gerant/diffuser">Publier partout</a>
        <a class="bouton tuile" href="#gerant/diffuser/jour">Message du jour</a>
        <a class="bouton tuile violet" href="#gerant/offres">Offres et places libres</a>
        ${peut('reglages') ? '<a class="bouton tuile clair" href="#gerant/reseaux">Mes réseaux (ajouter, retirer)</a>' : ''}
      </div>
      ${blocSuivre() || '<p class="carte">Aucun réseau ajouté : touchez « Mes réseaux ».</p>'}
      <h2>Dernières publications</h2>
      <div class="carte">${der.length ? `<table class="tableau"><tr><th>Quand</th><th>Quoi</th><th>Où</th></tr>${der.map((d) => `<tr><td>${echap(dateLongue(d.date.slice(0, 10)))} ${echap(d.date.slice(11, 16).replace(':', ' h '))}</td><td>${echap(d.titre || '—')}</td><td>${echap(nomOu(d.ou))}</td></tr>`).join('')}</table>` : '<p>Rien de publié pour l\'instant.</p>'}</div>`);
    brancherQuitter();
  }
  function ecranSocialCampeur() {
    page(`<h1>Réseaux sociaux</h1>
      ${blocSuivre() || '<p class="carte">Les réseaux du camping arrivent bientôt.</p>'}
      <div class="carte"><h2>Partagez vos vacances</h2>
        <p>Prenez une photo : l'appli ajoute le cadre du camping, puis vous la partagez où vous voulez.</p>
        <div class="rangee"><label class="bouton orange fichier">Prendre une photo<input type="file" accept="image/*" capture="environment" id="c-cam"></label>
        <label class="bouton clair fichier">Choisir une photo<input type="file" accept="image/*" id="c-photo"></label></div>
        <canvas class="affiche" id="c-apercu" hidden></canvas>
        <button class="bouton large orange" id="c-partager" hidden>Partager</button><p class="ok" id="c-ok" role="status"></p></div>
      ${boutonPartagerAppli()}`);
    brancherPartagerAppli();
    let photo = '';
    const surPhoto = async (inp) => {
      if (!inp.files[0]) return; try { photo = await reduirePhoto(inp.files[0]); } catch (e) { return alert('Photo illisible.'); }
      const c = $('#c-apercu'); c.hidden = false; c.style.aspectRatio = '1 / 1';
      await dessinerVisuel(c, 'carre', { titre: 'Mes vacances', ligne2: 'Brétignolles-sur-Mer', texte: '', photo, etiquette: '' });
      $('#c-partager').hidden = false;
    };
    $('#c-cam').onchange = (e) => surPhoto(e.target); $('#c-photo').onchange = (e) => surPhoto(e.target);
    $('#c-partager').onclick = async () => {
      const f = await versFichier($('#c-apercu'), 'vacances-camping.jpg'), t = 'Mes vacances au camping Amitié & Nature, Brétignolles-sur-Mer';
      if (window.AppCamping) { const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(f); }); return window.AppCamping.partager(b64, f.type, f.name, t); }
      try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: t }); else { telecharger(f.name, f, f.type); $('#c-ok').textContent = 'Photo enregistrée.'; } } catch (e) { /* annulé */ }
    };
  }

  // ================= DONNER L'APPLI À L'ACCUEIL, SÉJOUR =================
  function qrSvg(texte) {
    if (!window.qrcode) return '';
    const q = window.qrcode(0, 'M'); q.addData(texte); q.make();
    return q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  }
  function ecranDonnerAppli() {
    if (!peut('evenements')) return refus();
    const lien = lienAppli() + '?depuis=accueil#bienvenue';
    const wa = etat.reseaux.find((r) => r.type === 'whatsapp');
    page(barreGerant("Donner l'appli aux campeurs") + `
      <div class="carte qr-accueil">
        <p class="grand-texte">Visez ce carré avec l'appareil photo du téléphone</p>
        <div class="qr">${qrSvg(lien)}</div>
        <p>L'appli s'ouvre tout de suite. Rien à autoriser, rien à télécharger.</p>
      </div>
      ${wa ? `<div class="carte qr-accueil"><p class="grand-texte">Recevoir les nouvelles sur WhatsApp</p><div class="qr">${qrSvg(wa.lien)}</div></div>` : ''}
      <p class="petit carte">Astuce : posez la tablette sur le comptoir, écran vers le campeur.</p>`);
    brancherQuitter();
  }
  // installation et séjour côté campeur
  let invitationInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitationInstall = e; });
  const estInstallee = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone || !!window.AppCamping;
  const estIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  function ecranBienvenue() {
    page(`<figure class="bandeau"><img src="images/camping/accueil.jpg" alt=""><figcaption>Bienvenue !</figcaption></figure>
      <h1>Bienvenue au camping</h1>
      ${estInstallee() ? '' : `<div class="carte"><h2>Garder l'appli sur votre téléphone</h2>
        ${estIphone() ? '<p>Touchez le bouton <b>Partager</b> en bas de l\'écran, puis <b>« Sur l\'écran d\'accueil »</b>.</p>' : '<button class="bouton large orange" id="installer">Ajouter l\'appli sur mon téléphone</button><p class="petit" id="installer-aide"></p>'}
      </div>`}
      <form class="carte" id="form-sejour"><h2>Votre départ</h2>
        <p>À la fin de votre séjour, l'appli vous proposera de la garder pour suivre les nouvelles du camping, ou de tout effacer.</p>
        <label for="s-depart">Date de départ</label><input type="date" id="s-depart" min="${aujourdhui()}" value="${echap(localStorage.getItem('camping10_depart') || '')}">
        <button class="bouton large" type="submit">C'est noté</button><p class="ok" id="s-ok" role="status"></p></form>
      <a class="bouton large violet" href="#aujourdhui">Voir le programme du jour</a>`);
    const i = $('#installer');
    if (i) i.onclick = async () => {
      if (invitationInstall) { invitationInstall.prompt(); const r = await invitationInstall.userChoice; if (r.outcome === 'accepted') i.textContent = 'Appli ajoutée !'; invitationInstall = null; }
      else $('#installer-aide').textContent = 'Ouvrez le menu du navigateur (les 3 points en haut), puis « Ajouter à l\'écran d\'accueil ».';
    };
    $('#form-sejour').onsubmit = (e) => { e.preventDefault(); const d = $('#s-depart').value; if (d) localStorage.setItem('camping10_depart', d); else localStorage.removeItem('camping10_depart'); $('#s-ok').textContent = d ? 'Noté. Bon séjour !' : 'Date effacée.'; };
  }
  function verifierFinSejour() {
    const d = localStorage.getItem('camping10_depart');
    if (!d || d >= aujourdhui() || sessionStorage.getItem('camping10_role') || $('#fin-sejour')) return;
    const f = document.createElement('div'); f.className = 'loupe'; f.id = 'fin-sejour'; f.setAttribute('role', 'dialog');
    f.innerHTML = `<div class="carte fin-sejour"><h2>Votre séjour est terminé</h2><p>Merci et à bientôt au camping Amitié &amp; Nature !</p>
      <button class="bouton large orange" id="garder">Garder l'appli pour suivre le camping</button>
      <button class="bouton large clair" id="effacer">Tout effacer de mon téléphone</button></div>`;
    document.body.appendChild(f);
    $('#garder').onclick = () => { localStorage.removeItem('camping10_depart'); f.remove(); };
    $('#effacer').onclick = async () => {
      try { localStorage.clear(); sessionStorage.clear(); if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
        if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) { /* rien */ }
      f.querySelector('.carte').innerHTML = `<h2>C'est effacé</h2><p>Il ne reste que l'icône. Pour l'enlever : <b>appui long sur l'icône</b>, puis <b>« Supprimer »</b> ou <b>« Désinstaller »</b>.</p>`;
    };
  }

  // ---------- navigation ----------
  function afficher() {
    $('#feuille-menu').hidden = true;
    const h = (location.hash || '#aujourdhui').slice(1).split('/');
    document.body.classList.toggle('gerant', h[0] === 'gerant');
    document.querySelectorAll('.menu-large a').forEach((a) => a.classList.toggle('actif', a.getAttribute('href') === '#' + h[0]));
    if (h[0] === 'gerant') {
      if (!role() || !DROITS[role()]) return ecranConnexion();
      if (h[1] === 'evenements') return ecranEvenements(h[2]);
      if (h[1] === 'caisse') return ecranCaisse();
      if (h[1] === 'bouton') return ecranReglerBouton(h[2]);
      if (h[1] === 'arrivees') return ecranArrivees();
      if (h[1] === 'plan') return ecranPlanGerant();
      if (h[1] === 'reglages') return ecranReglages();
      if (h[1] === 'diffuser') return ecranDiffuser(h[2], h[3]);
      if (h[1] === 'offres') return ecranOffres();
      if (h[1] === 'reseaux') return ecranMesReseaux();
      if (h[1] === 'accueil') return ecranDonnerAppli();
      if (h[1] === 'social') return ecranSocialGerant();
      return ecranGerantAccueil();
    }
    verifierFinSejour();
    ({ reseaux: ecranSocialCampeur, bienvenue: ecranBienvenue, plan: ecranPlan, balades: ecranBalades, infos: ecranInfos, contact: ecranContact, reserver: ecranReserver }[h[0]] || ecranAujourdhui)();
  }
  window.addEventListener('hashchange', afficher);
  // photo agrandie : toucher une image marquée « zoom »
  ecran.addEventListener('click', (e) => {
    if (!e.target.classList || !e.target.classList.contains('zoom')) return;
    const l = $('#loupe'); l.querySelector('img').src = e.target.src; l.querySelector('img').alt = e.target.alt; l.hidden = false; $('#fermer-loupe').focus();
  });
  $('#fermer-loupe').onclick = () => { $('#loupe').hidden = true; };
  $('#loupe').onclick = (e) => { if (e.target.id === 'loupe') e.currentTarget.hidden = true; };
  $('#bouton-menu').onclick = () => { $('#feuille-menu').hidden = false; $('#feuille-menu a').focus(); };
  $('#fermer-menu').onclick = () => { $('#feuille-menu').hidden = true; };
  $('#feuille-menu').onclick = (e) => { if (e.target.id === 'feuille-menu') e.currentTarget.hidden = true; };
  afficher();

  // Fonctionnement sans réseau (seulement servi en http/https)
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
