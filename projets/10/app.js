// Application du camping — campeurs (téléphone) et mode gérant (tablette).
// Tout est stocké sur l'appareil (localStorage). Pas de serveur, pas de synchronisation.
(function () {
  'use strict';
  // Mode « intégré » : l'appli peut s'afficher dans une page du site internet (adresse avec ?integre=1) ;
  // l'en-tête et la barre du bas sont alors cachés, le site garde les siens.
  try { if (new URLSearchParams(location.search).has('integre')) document.documentElement.classList.add('integre'); } catch (e) { /* rien */ }
  // Photo absente ou introuvable : dessin « Photo pas encore disponible » à la place (une seule fois par image)
  const PHOTO_MANQUANTE = 'images/photo-manquante.svg';
  document.addEventListener('error', (e) => { const i = e.target; if (i && i.tagName === 'IMG' && !i.dataset.manquante && !/logo|mouette\//.test(i.getAttribute('src') || '')) { i.dataset.manquante = '1'; i.src = PHOTO_MANQUANTE; i.alt = 'Photo pas encore disponible'; i.classList.add('photo-manquante'); } }, true);
  const CLE = 'camping10';
  const VERSION_APPLI = '2026.12.23-8'; // doit être identique à « version » dans version.json
  // Aperçu : l'appli des campeurs affichée dans un cadre par le patron (« Voir comme campeur ») ; rien n'y est écrit ni envoyé.
  const APERCU = (() => { try { return new URLSearchParams(location.search).has('apercu'); } catch (e) { return false; } })();
  let EST_PERSONNEL = false;       // vrai seulement dans l'appli du personnel (personnel.html)
  let ROUTE_DEFAUT = 'aujourdhui'; // écran ouvert quand l'adresse n'a pas de #
  let apresEnregistrement = null;  // appelé après chaque enregistrement (envoi des mises à jour aux téléphones)
  // <personnel>
  EST_PERSONNEL = true; ROUTE_DEFAUT = 'gerant';
  const ROLES = {
    gerant: 'Gérant', reception: 'Réception', animateur: 'Animateur', vendeur: 'Vendeur',
  };
  // Autorisations de chaque rôle
  const DROITS = {
    gerant:    { evenements: true,  caisse: true,  boutons: true,  arrivees: true,  plan: true,  reglages: true,  commandes: true,  chiffres: true, petanque: true, reservations: true,  messages: true,  contenu: true,  voircomme: true },
    reception: { evenements: true,  caisse: true,  boutons: false, arrivees: true,  plan: true,  reglages: false, commandes: true,  chiffres: true, petanque: false, reservations: true, messages: true,  contenu: true,  voircomme: false },
    animateur: { evenements: true,  caisse: false, boutons: false, arrivees: false, plan: false, reglages: false, commandes: false, chiffres: false, petanque: true, reservations: false, messages: false, contenu: false, voircomme: false },
    vendeur:   { evenements: false, caisse: true,  boutons: false, arrivees: false, plan: false, reglages: false, commandes: true,  chiffres: true, petanque: false, reservations: false, messages: false, contenu: false, voircomme: false },
  };
  const TYPES = ['Soirée', 'Spectacle', 'Animation', 'Intervenant'];
  const COULEURS = ['#8fd0f0', '#1d3f9e', '#f6a21a', '#E6E6E6', '#C02B0A', '#17407e', '#607382', '#E6DB55', '#2f9e44', '#ffffff'];
  // </personnel>
  const PLAN = '../8/index.html';

  // ---------- outils ----------
  const $ = (s, r = document) => r.querySelector(s);
  const echap = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const deux = (n) => String(n).padStart(2, '0');
  const dateLocale = (d) => d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate());
  const aujourdhui = () => dateLocale(new Date());
  let formatEuros = null; // le formateur coûte cher à créer : un seul pour toute l'appli
  const euros = (n) => { if (!formatEuros) formatEuros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }); return formatEuros.format(Math.round(n * 100) / 100); };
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
    const e = { version: 1, evenements: [], exemplesNettoyes: true };
    // <personnel>
    completerPersonnel(e);
    // </personnel>
    return e;
  }
  // <personnel>
  // données propres au personnel : ajoutées si elles manquent (par exemple quand l'appli des campeurs a créé le stockage la première)
  function completerPersonnel(e) {
    window.AccesMigrer(e); // codes : seulement des empreintes, jamais en clair (acces.js)
    if (!Array.isArray(e.boutons)) e.boutons = window.DEMO.boutons.map((b) => Object.assign({ id: id() }, b));
    if (!Array.isArray(e.ventes)) e.ventes = [];
    if (!Array.isArray(e.arrivees)) e.arrivees = [];
    if (!Array.isArray(e.evenements)) e.evenements = [];
    return e;
  }
  // exemples (événements, arrivées) : chargés seulement par le gérant, marqués « exemple »
  function chargerExemples() {
    const D = window.DEMO.exemples, auj = new Date();
    D.evenements.forEach((e) => {
      const d = new Date(auj); d.setDate(d.getDate() + e.jour);
      etat.evenements.push({ id: id(), titre: e.titre, texte: e.texte, type: e.type, date: dateLocale(d), heure: e.heure, photo: e.photo, exemple: true });
    });
    D.arrivees.forEach((a) => etat.arrivees.push(Object.assign({ date: dateLocale(auj), exemple: true }, a)));
    if (window.PetanqueExemples) window.PetanqueExemples.charger(etat);
    return enregistrer();
  }
  function retirerExemples() {
    etat.evenements = etat.evenements.filter((e) => !e.exemple);
    etat.arrivees = (etat.arrivees || []).filter((a) => !a.exemple);
    if (window.PetanqueExemples) window.PetanqueExemples.retirer(etat);
    return enregistrer();
  }
  const aDesExemples = () => etat.evenements.some((e) => e.exemple) || (etat.arrivees || []).some((a) => a.exemple) || !!(window.PetanqueExemples && window.PetanqueExemples.present(etat));
  // </personnel>
  // anciennes données : les événements et arrivées d'exemple créés d'office par les versions précédentes sont retirés une seule fois
  function nettoyerAnciensExemples() {
    if (etat.exemplesNettoyes) return;
    const anciens = [['Soirée guinguette', (t) => t === 'Musique et lampions sur la place.'], ['Spectacle de magie', (t) => t === 'Pour les enfants, devant la piscine.'], ['Pizza party', (t) => /^Le .+ vient au camping\.$/.test(t)]];
    etat.evenements = (etat.evenements || []).filter((e) => !anciens.some((a) => a[0] === e.titre && a[1](e.texte || '')));
    etat.arrivees = (etat.arrivees || []).filter((a) => !/\(fictif\)/.test(a.nom || ''));
    etat.exemplesNettoyes = true;
  }
  let etat;
  try { etat = JSON.parse(localStorage.getItem(CLE)); } catch (e) { etat = null; }
  if (!etat || etat.version !== 1) etat = etatDeDepart();
  // <personnel>
  completerPersonnel(etat); window.CaisseMigrer(etat);
  // </personnel>
  window.PetanqueMigrer(etat); nettoyerAnciensExemples();
  // Écritures regroupées : la première écriture d'une série part tout de suite (et dit si la mémoire est pleine) ;
  // les suivantes, dans la même série, sont réunies en une seule écriture juste après.
  let serieEnCours = false, ecritureEnAttente = false;
  function ecrireEtat() {
    try { localStorage.setItem(CLE, JSON.stringify(etat)); return true; }
    catch (e) { alert("Mémoire de l'appareil pleine : la dernière modification n'est pas enregistrée. Utilisez des photos plus petites ou supprimez d'anciens événements."); return false; }
  }
  function enregistrer() {
    if (APERCU) return true; // aperçu du patron : rien n'est écrit
    if (!serieEnCours) {
      serieEnCours = true; queueMicrotask(() => { serieEnCours = false; if (ecritureEnAttente) { ecritureEnAttente = false; ecrireEtat(); } });
      if (!ecrireEtat()) return false;
    } else ecritureEnAttente = true;
    if (apresEnregistrement) { try { apresEnregistrement(); } catch (e) { /* rien */ } }
    return true;
  }
  enregistrer();

  // <personnel>
  const role = () => sessionStorage.getItem('camping10_role');
  const peut = (droit) => !!(role() && DROITS[role()][droit]);
  // </personnel>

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
    ctx.fillStyle = '#17407e'; ctx.fillRect(0, 0, W, H);
    // photo (recadrée pour remplir le cadre)
    const img = await chargerImage(ev.photo);
    const px = 30, py = 30, pw = W - 60, ph = 480;
    ctx.save(); arrondi(ctx, px, py, pw, ph, 28); ctx.clip();
    if (img) {
      const k = Math.max(pw / img.width, ph / img.height), w = img.width * k, h = img.height * k;
      ctx.drawImage(img, px + (pw - w) / 2, py + (ph - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#8fd0f0'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#1d3f9e'; ctx.font = '40px "Changa One", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Photo', W / 2, py + ph / 2); ctx.textAlign = 'left';
    }
    ctx.restore();
    // étiquette du type
    ctx.font = '34px "Changa One", sans-serif';
    const tt = (ev.type || 'Animation').toUpperCase(), tw = ctx.measureText(tt).width + 44;
    ctx.fillStyle = '#f6a21a'; arrondi(ctx, 50, py + ph - 34, tw, 64, 32); ctx.fill();
    ctx.fillStyle = '#17407e'; ctx.fillText(tt, 72, py + ph + 10);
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
    ctx.fillStyle = '#f6a21a'; ctx.fillRect(0, H - 70, W, 70);
    ctx.fillStyle = '#17407e'; ctx.font = '32px "Changa One", sans-serif'; ctx.textAlign = 'center';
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
  // météo, vent et mer (meteo.js) : bloc de l'accueil et page #meteo ; la relève est partagée avec le point du jour du patron
  const METEO = window.MeteoModule({ $, echap, page, apercu: APERCU, accueil: () => EST_PERSONNEL ? '#gerant' : '#aujourdhui' });

  // surf (surf.js) et chasse au trésor (chasse.js)
  const SURF = window.SurfModule({ $, page, echap, apercu: APERCU });
  const CHASSE = window.ChasseModule({ $, page, apercu: APERCU });
  const ARRIVEE = window.ArriveeModule({ $, page, echap, apercu: APERCU, vignette: (o) => vignette(o), telephone: () => ecranBienvenue(), blocInstaller: () => blocInstaller(), brancherInstaller: () => brancherInstaller() });

  // ---------- accueils : bandeau photo, météo, tuiles ----------
  const CIEL = (c) => c === 0 ? 'Grand soleil' : c === 1 ? 'Plutôt ensoleillé' : c === 2 ? 'Éclaircies' : c === 3 ? 'Nuageux' : (c === 45 || c === 48) ? 'Brouillard' : (c >= 51 && c <= 57) ? 'Bruine' : (c >= 61 && c <= 67) ? 'Pluie' : (c >= 71 && c <= 77) ? 'Neige' : (c >= 80 && c <= 82) ? 'Averses' : c >= 95 ? 'Orage' : 'Ciel changeant';
  const sansMouvement = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function diaporama() {
    const h = $('.hero-diapo'); if (!h) return;
    const im = h.querySelectorAll('img'); if (im.length < 2 || sansMouvement()) return;
    let n = 0;
    const t = setInterval(() => {
      if (!document.body.contains(h)) return clearInterval(t);
      im[n].classList.remove('actif'); n = (n + 1) % im.length; im[n].classList.add('actif');
    }, 5500);
  }
  const bandeauPhoto = (o) => `<section class="hero ${o.classe || ''}" aria-label="${echap(o.titre)}">
      <div class="hero-diapo">${o.photos.map((p, i) => `<img src="images/camping/${p[0]}" alt="${i ? '' : echap(p[1])}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" class="${i ? '' : 'actif'}"${p[2] ? ` style="object-position:${p[2]}"` : ''}>`).join('')}</div>
      <span class="hero-voile"></span>${o.coin || ''}
      <div class="hero-texte"><h1>${o.titre}</h1><p class="hero-date">${echap(dateLongue(aujourdhui()))}</p>${o.html || ''}</div></section>`;
  const vignette = (o) => `<a class="vignette ${o.cls || ''}" href="${o.href}"${o.ancre ? ` data-ancre="${o.ancre}"` : ''}${o.externe ? ' target="_blank" rel="noopener"' : ''}>${o.img ? `<img class="v-photo" src="${o.img}" alt="" loading="lazy" decoding="async"${o.pos ? ` style="object-position:${o.pos}"` : ''}>` : ''}${o.fig ? `<img class="v-fig" src="${o.fig}" alt="" loading="lazy" decoding="async">` : ''}<span class="v-voile"></span><span class="v-texte"><b>${o.titre}</b>${o.sous ? `<small>${o.sous}</small>` : ''}</span></a>`;
  function brancherAncres() {
    ecran.querySelectorAll('[data-ancre]').forEach((a) => a.addEventListener('click', (ev) => {
      ev.preventDefault(); const c = document.getElementById(a.dataset.ancre); if (c) c.scrollIntoView({ behavior: sansMouvement() ? 'auto' : 'smooth', block: 'start' });
    }));
  }
  function prochainConcours() {
    const p = etat.petanque; if (!p || !Array.isArray(p.concours)) return null;
    return p.concours.filter((c) => c.statut === 'inscription' && c.date >= aujourdhui()).sort((x, y) => (x.date + x.heure).localeCompare(y.date + y.heure))[0] || null;
  }

  function ecranAujourdhui() {
    const auj = aujourdhui();
    const tri = (a, b) => (a.date + a.heure).localeCompare(b.date + b.heure);
    const duJour = etat.evenements.filter((e) => e.date === auj).sort(tri);
    const aVenir = etat.evenements.filter((e) => e.date > auj).sort(tri).slice(0, 6);
    const h = window.DEMO.horaires, lien = window.DEMO.lienReserver;
    const pc = prochainConcours();
    const boutons = `<div class="hero-boutons">${lien ? `<a class="bouton orange" href="${echap(lien)}" target="_blank" rel="noopener">Réserver un séjour</a>` : '<a class="bouton orange" href="#reserver">Réserver un séjour</a>'}<a class="bouton blanc" href="plan.html">Le plan</a></div>`;
    page(`
      ${bandeauPhoto({ classe: 'hero-campeur', titre: 'Bienvenue au camping Amitié &amp; Nature', html: boutons, coin: METEO.coin(), photos: [['piscine.jpg', 'La piscine du camping'], ['coucher-soleil.jpg', 'Coucher de soleil sur la plage'], ['mobilhomes-allee.jpg', 'Les mobil-homes sous les arbres'], ['accueil.jpg', "L'accueil du camping"]] })}
      ${APERCU || EST_PERSONNEL ? '' : ARRIVEE.bloc()}
      <div class="vignettes">
        ${vignette({ href: '#programme', ancre: 'programme', img: 'images/camping/soiree.jpg', titre: 'Programme du jour', sous: duJour.length ? (duJour.length > 1 ? duJour.length + ' animations' : '1 animation') + " aujourd'hui" : 'Ce qui se passe' })}
        ${vignette({ href: 'plan.html', img: 'images/camping/plan.jpg', pos: 'center 30%', titre: 'Le plan', sous: 'Où est quoi, et vous' })}
        ${vignette({ href: '#cartes', cls: 'v-vert2', titre: 'Toutes les cartes', sous: 'Camping, plage, environs, marée' })}
        ${vignette({ href: '#cartes/plage', img: 'images/chemin-plage.webp', titre: 'La plage à pied', sous: '810 m, environ 11 min ; le site annonce 500 m' })}
        ${vignette({ href: '#infos', img: 'images/camping/piscine.jpg', titre: 'Piscine', sous: window.DEMO.piscineOuverte() ? 'ouverte du 1er avril au 30 septembre' : 'fermée, réouverture le 1er avril' })}
        ${vignette({ href: '#balades', img: 'images/camping/mer.jpg', titre: 'Balades et sorties', sous: 'Autour du camping' })}
        ${vignette({ href: '#surf', img: 'images/camping/mer.jpg', pos: 'center 85%', titre: 'Surf', sous: 'Vagues et vent, 16 jours' })}
        ${vignette({ href: '#chasse', cls: 'v-orange', titre: 'Chasse au trésor', sous: CHASSE.nombre() ? 'Une chasse t\'attend !' : 'Le jeu des familles' })}
        ${vignette({ href: '#manger', img: 'images/camping/coucher-soleil.jpg', pos: 'center 60%', titre: 'Où manger', sous: 'Pain, restos, courses' })}
        ${vignette({ href: '#petanque', cls: 'v-vert', titre: 'Pétanque', sous: pc ? 'Prochain concours : ' + echap(pc.nom) : 'Concours en saison, dates à l\'accueil' })}
        ${vignette({ href: '#mouette', cls: 'v-ciel', fig: 'mouette/mouette.webp', titre: 'Jeu de la mouette', sous: 'Pour les enfants' })}
        ${vignette({ href: '#infos', img: 'images/camping/ping-pong.jpg', titre: 'Jeux et ping-pong', sous: 'Pour toute la famille' })}
        ${vignette({ href: '#ecrire', cls: 'v-bleu', titre: 'Écrire au camping', sous: MESSAGES.nouvelles() ? MESSAGES.nouvelles() + (MESSAGES.nouvelles() > 1 ? ' réponses du camping' : ' réponse du camping') : 'Message, demande, idée' })}
        ${vignette({ href: '#macommande', cls: 'v-orange', titre: 'Ma commande', sous: 'Suivre ma commande' })}
      </div>
      <h2>Aujourd'hui</h2>
      <div class="horaires">${h.map((x) => { const ferme = x.piscine && !window.DEMO.piscineOuverte(); return `<div class="carte horaire"><h3>${echap(x.nom)}</h3><p class="grand">${echap(ferme ? 'Piscine fermée, réouverture le 1er avril' : x.quand)}</p><p>${echap(x.ou)}</p></div>`; }).join('')}</div>
      <h2 id="programme">Programme</h2>
      ${duJour.length ? `<ol class="programme carte">${duJour.map((e) => `<li><b>${echap(heureTexte(e.heure))}</b> ${echap(e.titre)} <span class="type">${echap(e.type)}</span></li>`).join('')}</ol>` : (aVenir.length ? '<p class="carte">Rien de prévu aujourd\'hui.</p>' : '<p class="carte">Rien de prévu pour l\'instant, demandez à l\'accueil.</p>')}
      <div class="affiches" id="affiches-jour"></div>
      ${aVenir.length ? '<h2>Les prochains jours</h2><div class="affiches petites" id="affiches-avenir"></div>' : ''}
      ${blocOffresDispos()}
      ${blocSuivre()}
      ${boutonPartagerAppli()}
    `);
    brancherPartagerAppli(); brancherAncres(); METEO.brancher(); diaporama();
    duJour.forEach((e) => $('#affiches-jour').appendChild(canvasAffiche(e)));
    aVenir.forEach((e) => $('#affiches-avenir').appendChild(canvasAffiche(e)));
  }

  // --- Où manger ---
  // --- itinéraires : Google Maps, OpenStreetMap, copier l'adresse ---
  const DEPART_CAMPING = [46.605867, -1.845287];
  function boutonsItineraire(l, aPied) {
    const mode = aPied ? 'walking' : 'driving';
    const g = `https://www.google.com/maps/dir/?api=1&origin=${DEPART_CAMPING[0]},${DEPART_CAMPING[1]}&destination=${l.lat},${l.lon}&travelmode=${mode}`;
    const o = `https://www.openstreetmap.org/directions?engine=${aPied ? 'fossgis_osrm_foot' : 'fossgis_osrm_car'}&route=${DEPART_CAMPING[0]}%2C${DEPART_CAMPING[1]}%3B${l.lat}%2C${l.lon}`;
    const adr = [l.nom, l.ville || ''].filter(Boolean).join(', ') + ` (${(+l.lat).toFixed(5)}, ${(+l.lon).toFixed(5)})`;
    return `<div class="rangee itineraire"><a class="bouton orange" href="${g}" target="_blank" rel="noopener">Google Maps</a><a class="bouton clair" href="${o}" target="_blank" rel="noopener">OpenStreetMap</a><button type="button" class="bouton clair copier-adresse" data-adresse="${echap(adr)}">Copier l'adresse</button></div>`;
  }
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('.copier-adresse'); if (!b) return;
    const t = b.dataset.adresse; let ok = false;
    try { if (window.AppCamping && AppCamping.copier) { AppCamping.copier(t); ok = true; } else { await navigator.clipboard.writeText(t); ok = true; } } catch (e) { /* repli */ }
    if (!ok) { const z = document.createElement('textarea'); z.value = t; document.body.appendChild(z); z.select(); try { ok = document.execCommand('copy'); } catch (e) { /* rien */ } z.remove(); }
    const avant = b.textContent; b.textContent = ok ? 'Adresse copiée' : 'Copie impossible'; setTimeout(() => { b.textContent = avant; }, 1800);
  });

  // fermé ou ouvert aujourd'hui : annoncé par le camping (informatif ; les horaires restent à vérifier auprès de chaque adresse)
  function etatResto(l) {
    const x = (etat.restosEtat || {})[l.nom + '@' + l.vol];
    if (!x || x.jour !== aujourdhui()) return '';
    return `<p class="annonce-resto ${x.etat === 'ferme' ? 'ferme' : 'ouvert'}"><b>${x.etat === 'ferme' ? "Annoncé fermé aujourd'hui" : "Annoncé ouvert aujourd'hui"}</b> par le camping</p>`;
  }
  function ecranManger() {
    const R = window.RESTOS || [], A = window.AUTOUR || { depart: [46.605867, -1.845287] };
    const GROUPES = [
      ['boulangeries', 'Boulangeries', ['Boulangerie']], ['restaurants', 'Restaurants', ['Restaurant']],
      ['rapide', 'Restauration rapide', ['Restauration rapide']], ['bars', 'Bars, cafés et glaciers', ['Bar', 'Café', 'Glacier']],
      ['epiceries', 'Épiceries et supermarchés', ['Épicerie', 'Supermarché']], ['boucherie', 'Boucherie', ['Boucherie']], ['pharmacies', 'Pharmacies', ['Pharmacie']],
    ];
    const km = (m) => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' km';
    const iti = (l) => `https://www.openstreetmap.org/directions?engine=${l.vol <= 1500 ? 'fossgis_osrm_foot' : 'fossgis_osrm_car'}&route=${A.depart[0]}%2C${A.depart[1]}%3B${l.lat}%2C${l.lon}`;
    const carte = (l) => `<div class="carte resto"><div class="resto-nom"><h3>${echap(l.nom)}</h3><p class="petit">${echap(l.type)}${l.cuisine ? ' · ' + echap(l.cuisine) : ''}</p></div>
      <p class="resto-dist"><b>${km(l.vol)}</b><span class="petit">à vol d'oiseau</span></p>
      ${etatResto(l)}<p class="petit resto-h">Horaires à vérifier</p>
      ${boutonsItineraire(l, l.vol <= 1500)}</div>`;
    const blocs = GROUPES.map(([k, titre, types]) => {
      const l = R.filter((r) => types.includes(r.type)).sort((a, b) => a.vol - b.vol);
      return l.length ? `<section class="groupe-manger" data-g="${k}"><h2>${titre} <span class="nb">${l.length}</span></h2>${l.map(carte).join('')}</section>` : '';
    }).join('');
    const filtres = GROUPES.filter(([, , types]) => R.some((r) => types.includes(r.type)));
    page(`<h1>Où manger</h1>
      <div class="carte rappel"><b>Pain du matin :</b> un dépôt de pain est fait le matin au camping (site officiel). Commande et heures : à l'accueil.</div>
      <p>Les adresses autour du camping, de la plus proche à la plus loin.</p>
      <div class="filtres" role="group" aria-label="Choisir un type"><button class="puce-filtre actif" data-f="tout">Tout</button>${filtres.map(([k, t]) => `<button class="puce-filtre" data-f="${k}">${t}</button>`).join('')}</div>
      ${blocs}
      <p class="petit">Source : OpenStreetMap, relevé le 8 décembre 2026. Distances à vol d'oiseau depuis l'entrée du camping ; horaires à vérifier auprès de chaque adresse.</p>`);
    $('.filtres').onclick = (ev) => {
      const b = ev.target.closest('.puce-filtre'); if (!b) return;
      ecran.querySelectorAll('.puce-filtre').forEach((x) => x.classList.toggle('actif', x === b));
      ecran.querySelectorAll('.groupe-manger').forEach((g) => { g.hidden = !(b.dataset.f === 'tout' || g.dataset.g === b.dataset.f); });
    };
  }

  function ecranPlan() {
    page(`<h1>Plan</h1>
      <div class="carte"><p>Trouvez votre emplacement, l'accueil, les sanitaires, la piscine, la pétanque… et le point bleu « Vous êtes ici ».</p>
      <a class="bouton large" href="plan.html">Ouvrir le plan du camping</a>
      <p class="petit">Fonctionne aussi sans internet.</p></div>
      <div class="carte"><img class="emplacement-image zoom" src="images/camping/plan.jpg" alt="Plan officiel du camping : emplacements, mobil-homes, accueil, sanitaires, piscine">
      <p class="petit">Plan officiel du camping. Touchez pour l'agrandir.</p></div>
      <div class="carte"><p>Le camping et ses alentours en 3D.</p>
      <a class="bouton large clair" href="${PLAN}">Ouvrir la vue 3D</a>
      <p class="petit">La vue 3D demande une connexion internet.</p></div>`);
  }

  // toutes les cartes au même endroit, avec ce que chacune permet de faire
  try { sessionStorage.setItem('camping10_appli', EST_PERSONNEL ? 'p' : 'c'); } catch (e) { /* rien */ }
  const carteBalade = (b) => `<div class="carte balade">
        <h2>${echap(b.nom)}</h2>
        <p class="chiffres"><span>${(b.metres / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km</span><span>${b.minutes} min</span></p>
        <p>Départ : ${echap(b.depart)}</p>
        ${b.image ? `<img class="emplacement-image zoom" src="${b.image}" alt="Chemin à pied du camping à la plage des Dunes, sur la photo aérienne" loading="lazy">` : `<img class="emplacement-image photo-manquante" src="${PHOTO_MANQUANTE}" alt="Photo pas encore disponible" loading="lazy">`}
        <ul>${b.etapes.map((t) => `<li>${echap(t)}</li>`).join('')}</ul>
        <p class="petit">${echap(b.source)}</p>
        <a class="bouton clair" href="plan.html">Voir le plan du camping</a>
      </div>`;
  function ecranCartes(vue) {
    if (vue === 'maree') { METEO.page('maree'); window.CartesCentrer(ecran); return; }
    if (vue === 'plage') {
      page(window.CartesBarre('plage') + `<h1>Aller à la plage</h1><p>Touchez la photo pour l'agrandir.</p>${window.DEMO.balades.map(carteBalade).join('')}<div class="rangee itineraire"><a class="bouton orange" href="https://www.google.com/maps/dir/?api=1&origin=${DEPART_CAMPING[0]},${DEPART_CAMPING[1]}&destination=46.60252,-1.85309&travelmode=walking" target="_blank" rel="noopener">Me guider à pied</a><a class="bouton clair" href="#cartes/maree">Voir la marée</a></div>`);
      window.CartesCentrer(ecran); return;
    }
    const une = (img, titre, l, b) => `<section class="carte une-carte">${img ? `<img src="${img}" alt="" loading="lazy">` : '<span class="uc-fond"></span>'}<h2>${titre}</h2><ul>${l.map((t) => `<li>${t}</li>`).join('')}</ul><div class="rangee">${b}</div></section>`;
    const o = (h, t, c) => `<a class="bouton ${c || 'orange'}" href="${h}">${t}</a>`;
    page(window.CartesBarre('toutes') + `<h1>Toutes les cartes</h1><p>Choisissez ce que vous cherchez.</p>
      ${une('images/camping/plan.jpg', 'Le camping', ['Trouver un emplacement', 'Sanitaires, piscine, jeux, pétanque', 'Voir où vous êtes'], o('plan.html', 'Ouvrir le plan') + (EST_PERSONNEL ? '' : o('#bienvenue', 'Mon emplacement', 'clair')))}
      ${une('images/chemin-plage.webp', 'Aller à la plage', ['Le chemin à pied : 810 m, environ 11 min', 'Les étapes, une par une'], o('#cartes/plage', 'Voir le chemin'))}
      ${une('images/camping/coucher-soleil.jpg', 'Autour du camping, 1 h', ['Plages, parcs, zoos, musées, points de vue', 'Restaurants, pain, courses, pharmacie', 'Itinéraire en un geste'], o('carte-environs.html', 'Explorer') + o('carte-environs.html?type=manger', 'Où manger', 'clair'))}
      ${une('images/camping/mer.jpg', 'Marée et vent', ['Où est la mer, maintenant et plus tard', 'D\'où vient le vent'], o('#cartes/maree', 'Voir la mer') + o('#surf', 'Surf', 'clair'))}
      ${une('images/camping/mobilhomes-allee.jpg', 'Vue 3D', ['Se promener dans le camping en relief', 'Mesurer une distance'], o('../8/index.html', 'Ouvrir la vue 3D'))}`);
  }
  function ecranBalades() {
    const A = window.AUTOUR || { lieux: [], agenda: [], depart: [0, 0] };
    const CATS = [['tout', 'Tout'], ['pied', 'À pied'], ['plage', 'Plages'], ['surf', 'Surf'], ['loisirs', 'Loisirs'], ['nature', 'Nature'], ['marche', 'Marchés'], ['culture', 'Patrimoine'], ['sortie', 'Sorties'], ['sport', 'Sport']];
    const km = (m) => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' km';
    const mn = (m, v) => { const t = Math.max(1, Math.round(m / v)); return t < 60 ? t + ' min' : Math.floor(t / 60) + ' h ' + deux(t % 60); };
    const iti = (l, mode) => `https://www.openstreetmap.org/directions?engine=${mode}&route=${A.depart[0]}%2C${A.depart[1]}%3B${l.lat}%2C${l.lon}`;
    const tri = A.lieux.slice().sort((a, b) => (a.pied || a.auto || a.vol) - (b.pied || b.auto || b.vol));
    const carte = (l) => {
      const ch = [];
      if (l.pied && l.pied <= 4000) ch.push(`<span>À pied ${mn(l.pied, 75)}</span>`);
      if (l.velo && l.velo <= 16000) ch.push(`<span>Vélo ${mn(l.velo, 250)}</span>`);
      if (l.auto && l.auto > 1500) ch.push(`<span>Voiture ${l.autoMin} min</span>`);
      const dist = l.pied ? `${km(l.pied)} à pied par la route` : l.auto ? `${km(l.auto)} par la route` : `${km(l.vol)} à vol d'oiseau`;
      return `<div class="carte autour" data-cat="${l.cat}" data-pied="${l.pied && l.pied <= 2500 ? 1 : 0}">
        <h2>${echap(l.nom)}</h2><p class="petit">${echap(l.ville)}</p>
        <p class="chiffres">${ch.join('')}</p>
        <p><b>${dist}</b>${l.planOfficiel ? ` · accès le plus proche à environ ${l.planOfficiel} m (plan officiel du camping)` : ''}</p>
        <p>${echap(l.texte)}</p><p class="petit">Quand : ${echap(l.saison)}</p>
        ${l.lat ? boutonsItineraire(l, l.pied && l.pied <= 3000) : ''}<div class="rangee">${l.site ? `<a class="bouton clair" href="${echap(l.site)}" target="_blank" rel="noopener">Site</a>` : ''}</div>
        <p class="petit">Source : ${echap(l.source)}.</p></div>`;
    };
    page(`<h1>Balades et sorties</h1>
      <p>Tout ce qu'il y a à faire autour du camping, du plus près au plus loin. Distances réelles par la route depuis l'entrée du camping.</p>
      <a class="bouton orange" style="display:flex;margin:8px 0" href="#cartes">Toutes les cartes</a><a class="bouton clair" style="display:flex;margin:8px 0" href="carte-environs.html">Carte des environs (1 h de route, sans internet)</a>
      <div class="filtres" role="group" aria-label="Choisir un type">${CATS.map(([k, t], n) => `<button class="puce-filtre${n ? '' : ' actif'}" data-f="${k}">${t}</button>`).join('')}</div>
      <div id="liste-autour">${tri.map(carte).join('')}</div>
      <h2>Fêtes et marchés</h2>
      ${A.agenda.map((a) => `<div class="carte"><h3>${echap(a.titre)}</h3><p>${echap(a.quand)}</p><p class="petit">${echap(a.ou)} · ${echap(a.source)}${a.statut === 'à confirmer' ? ' · <span class="fictif">à confirmer</span>' : ''}</p></div>`).join('')}
      <h2>Balade à pied</h2>
      ${window.DEMO.balades.map(carteBalade).join('')}
      <p class="petit">Distances calculées avec BRouter et OpenStreetMap le 8 décembre 2026 ; temps à pied à 4,5 km/h, à vélo à 15 km/h. Horaires et dates : à vérifier auprès de chaque lieu.</p>`);
    document.querySelector('.filtres').onclick = (ev) => {
      const b = ev.target.closest('.puce-filtre'); if (!b) return;
      document.querySelectorAll('.puce-filtre').forEach((x) => x.classList.toggle('actif', x === b));
      const f = b.dataset.f;
      document.querySelectorAll('#liste-autour .autour').forEach((c) => { c.hidden = !(f === 'tout' || (f === 'pied' ? c.dataset.pied === '1' : c.dataset.cat === f)); });
    };
  }

  function blocContact() {
    const c = window.DEMO.contact;
    return `<p>${echap(c.texte)}</p>
      <a class="bouton large orange" href="#ecrire">Écrire au camping</a>
      ${c.telephone ? `<a class="bouton large" href="tel:${echap(c.telephone)}">Appeler</a>` : '<p class="petit">Téléphone : à renseigner.</p>'}
      ${c.courriel ? `<a class="bouton large clair" href="mailto:${echap(c.courriel)}">Écrire</a>` : '<p class="petit">Courriel : à renseigner.</p>'}
      ${window.DEMO.existant && window.DEMO.existant.site ? `<a class="bouton large clair" href="${echap(window.DEMO.existant.site)}#contact" target="_blank" rel="noopener">Téléphone et courriel sur le site officiel</a>` : ''}`;
  }
  // Liens vers ce qui existe déjà (site officiel, documents, page Facebook) : informatif, jamais obligatoire
  function blocExistant() {
    const E = window.DEMO.existant; if (!E || !E.site) return '';
    const lien = (t, u, cl) => `<a class="bouton ${cl || 'clair'}" href="${echap(u)}" target="_blank" rel="noopener">${echap(t)}</a>`;
    return `<div class="carte"><h2>Le site du camping</h2>
      <p>Toutes ces informations se trouvent aussi sur le site officiel du camping, avec ou sans l'appli.</p>
      <div class="rangee">${lien('Ouvrir le site officiel', E.site, 'orange')}${E.siteAnglais ? lien('Version anglaise', E.siteAnglais) : ''}</div>
      ${(E.rubriques || []).length ? `<div class="liens-site">${E.rubriques.map(([t, u]) => lien(t, u)).join('')}</div>` : ''}
      ${(E.documents || []).length ? `<h3>Documents</h3><div class="liens-site">${E.documents.map(([t, u]) => lien(t, u)).join('')}</div>` : ''}
      ${E.officeTourisme ? `<p class="petit">Le camping est aussi présenté par l'office de tourisme : ${lien('voir la fiche', E.officeTourisme)}</p>` : ''}</div>`;
  }
  // infos du site, avec les textes modifiés ou ajoutés par le camping (envoyés par la liaison Wi-Fi)
  function infosAffichees() {
    const M = etat.infosModif || {}, rem = M.remplace || {};
    return window.DEMO.infos.map((i) => ({ titre: i.titre, texte: rem[i.titre] !== undefined && rem[i.titre] !== '' ? rem[i.titre] : i.texte })).concat((M.ajouts || []).map((x) => ({ titre: x.titre, texte: x.texte })));
  }
  function ecranInfos() {
    page(`<h1>Infos pratiques</h1>
      ${infosAffichees().map((i) => `<div class="carte"><h2>${echap(i.titre)}</h2><p>${echap(i.texte)}</p></div>`).join('')}
      <h2>Le camping en photos</h2>
      <div class="galerie">${PHOTOS.map((p) => `<figure><img class="zoom" src="images/camping/${p[0]}" alt="${echap(p[1])}" loading="lazy"><figcaption>${echap(p[1])}</figcaption></figure>`).join('')}</div>
      <div class="carte"><h2>Tarifs</h2><img class="emplacement-image zoom" src="images/camping/tarifs.jpg" alt="Tableau des tarifs des emplacements et des mobil-homes" loading="lazy"><p class="petit">Touchez le tableau pour l'agrandir.</p></div>
      <div class="carte"><h2>Contact</h2>${blocContact()}</div>
      ${blocExistant()}${blocSuivre()}${boutonPartagerAppli()}`);
    brancherPartagerAppli();
  }
  const PHOTOS = [
    ['piscine.jpg', 'La piscine couverte'], ['mobilhomes-allee.jpg', 'Les mobil-homes sous les arbres'],
    ['mobilhome-terrasse.jpg', 'Mobil-home et sa terrasse'], ['mobilhome-cuisine.jpg', 'La cuisine d\'un mobil-home'],
    ['mobilhome-chambre.jpg', 'Une chambre de mobil-home'], ['mobilhome-douche.jpg', 'La salle d\'eau'],
    ['ping-pong.jpg', 'Les tables de ping-pong'], ['jeux-enfants.jpg', 'L\'aire de jeux des enfants'],
    ['coucher-soleil.jpg', 'Coucher de soleil sur la plage'], ['mer.jpg', 'Voile sur le lac et la mer'],
  ];
  function ecranContact() { page(`<h1>Contact</h1><div class="carte">${blocContact()}</div>${blocExistant()}${MESSAGES.blocLiaison()}`); MESSAGES.brancherLiaison(); }
  function ecranReserver() {
    const l = window.DEMO.lienReserver;
    page(`<h1>Réserver</h1><div class="carte">${l ? `<a class="bouton large orange" href="${echap(l)}" target="_blank" rel="noopener">Réserver un séjour</a><p class="petit">Réservation en ligne sur le site de réservation du camping.</p>` : "<p>Réservation à l'accueil du camping.</p><p class=\"petit\">Lien de réservation en ligne : à renseigner.</p>"}</div>`);
  }

  // <personnel>
  // ---------- mode gérant ----------
  function barreGerant(titre) {
    return `<div class="barre-gerant"><span class="pastille">${ROLES[role()]}</span><a class="bouton clair" href="#gerant">${role() === 'gerant' ? 'Accueil gérant' : 'Mon accueil'}</a><button class="bouton orange" id="quitter">Changer de personne</button></div><h1>${titre}</h1>`;
  }
  function brancherQuitter() { const q = $('#quitter'); if (q) q.onclick = () => { if (PERSONNEL.voirComme()) { PERSONNEL.revenir(); return; } ACCES.changer(); location.hash = '#gerant'; afficher(); }; }
  function refus() { page(barreGerant('Accès refusé') + `<p class="carte">Le rôle ${ROLES[role()]} n'a pas accès à cette page.</p>`); brancherQuitter(); }

  function ecranGerantAccueil() {
    const auj = aujourdhui(), pc = prochainConcours(), nbMsg = PERSONNEL.nonLus();
    const T = (droit, href, titre, o) => peut(droit) ? vignette(Object.assign({ href, titre }, o)) : '';
    const groupes = [
      ['Réservations et clients', [
        T('reservations', '#gerant/reservations', 'Réservations et messages du site', { img: 'images/camping/mobilhomes-allee.jpg' }),
        T('messages', '#gerant/messages', 'Messages des campeurs', { cls: 'v-bleu', sous: nbMsg ? nbMsg + (nbMsg > 1 ? ' non lus' : ' non lu') : 'Boîte à idées' }),
        T('arrivees', '#gerant/arrivees', 'Arrivées du jour', { img: 'images/camping/accueil.jpg' }),
        T('evenements', '#gerant/accueil', "Donner l'appli", { cls: 'v-bleu', sous: 'Code à scanner' }),
      ]],
      ['Vente', [
        T('caisse', '#gerant/caisse', 'Caisse', { img: 'images/demo-pizza.jpg' }),
        T('commandes', '#gerant/commandes', 'Commandes', { cls: 'v-orange' }),
        T('commandes', '#ecran-commandes', 'Écran des commandes', { cls: 'v-violet', sous: 'Au comptoir' }),
        T('chiffres', '#gerant/chiffres', 'Chiffres', { cls: 'v-bleu' }),
      ]],
      ['Animation', [
        T('evenements', '#gerant/evenements', 'Publier un événement', { img: 'images/camping/soiree.jpg' }),
        T('evenements', '#gerant/chasse', 'Chasse au trésor', { cls: 'v-orange', sous: 'Créer, envoyer' }),
        T('petanque', '#gerant/petanque', 'Pétanque', { cls: 'v-vert', sous: 'Concours' }),
        T('petanque', '#ecran-petanque', 'Écran géant pétanque', { cls: 'v-vert2' }),
        T('evenements', '#gerant/social', 'Réseaux sociaux', { img: 'images/camping/coucher-soleil.jpg', pos: 'center 60%' }),
        T('evenements', '#gerant/offres', 'Offres et places libres', { img: 'images/camping/mobilhome-terrasse.jpg' }),
      ]],
      ['Camping', [
        T('plan', '#gerant/plan', 'Plan', { img: 'images/camping/plan.jpg', pos: 'center 30%', sous: 'Modifier' }),
        T('plan', '#gerant/plan/equipements', 'Équipements', { img: 'images/camping/piscine.jpg' }),
        T('contenu', '#gerant/infos', 'Infos et restaurants', { cls: 'v-ciel', sous: 'Modifier en direct' }),
        T('reglages', '#gerant/relais', 'Relais Wi-Fi de l\'accueil', { cls: 'v-bleu', sous: 'Allumer, tester' }),
        T('reglages', '#gerant/reglages', 'Codes et sauvegarde', { cls: 'v-violet' }),
        vignette({ href: '#surf', titre: 'Surf', cls: 'v-bleu', sous: 'Vagues et vent' }),
        vignette({ href: '#mises-a-jour', titre: 'Mises à jour', cls: 'v-ciel' }),
      ]],
    ].map(([t, l]) => [t, l.filter(Boolean)]).filter(([, l]) => l.length);

    // le point du jour : seulement ce qui existe
    const cartes = [METEO.pointCarte()];
    const carteChiffre = (href, n, t, sous) => `<a class="point" href="${href}"><b>${n}</b><span>${t}</span>${sous ? `<small>${sous}</small>` : ''}</a>`;
    const nbArr = (etat.arrivees || []).filter((a) => a.date === auj).length;
    if (peut('arrivees') && nbArr) cartes.push(carteChiffre('#gerant/arrivees', nbArr, nbArr > 1 ? 'arrivées du jour' : 'arrivée du jour'));
    if (peut('messages')) cartes.push(carteChiffre('#gerant/messages', nbMsg, nbMsg > 1 ? 'messages non lus' : 'message non lu', 'messages, demandes et idées des campeurs'));
    const nbDem = (etat.demandes || []).filter((d) => d.statut === 'à traiter').length;
    if (peut('reservations') && nbDem) cartes.push(carteChiffre('#gerant/reservations', nbDem, nbDem > 1 ? 'demandes à traiter' : 'demande à traiter'));
    const nbCmd = (etat.commandes || []).filter((c) => c.etat === 'prepa' || c.etat === 'bientot' || c.etat === 'prete').length;
    if (peut('commandes') && nbCmd) cartes.push(carteChiffre('#gerant/commandes', nbCmd, nbCmd > 1 ? 'commandes en cours' : 'commande en cours'));
    const ventes = (etat.tickets || []).filter((t) => t.type === 'vente' && t.jour === auj);
    if (peut('chiffres') && ventes.length) cartes.push(carteChiffre('#gerant/chiffres', euros(ventes.reduce((s, v) => s + v.ttc, 0) / 100), 'de ventes aujourd\'hui', ventes.length + (ventes.length > 1 ? ' ventes' : ' vente')));
    const nbEv = etat.evenements.filter((e) => e.date === auj).length;
    if (peut('evenements') && nbEv) cartes.push(carteChiffre('#gerant/evenements', nbEv, nbEv > 1 ? 'événements aujourd\'hui' : 'événement aujourd\'hui'));
    if (peut('petanque') && pc) cartes.push(carteChiffre('#gerant/petanque', echap(dateLongue(pc.date)), 'prochain concours', echap(pc.nom)));

    page(`<div class="barre-gerant"><span class="pastille">${ROLES[role()]}</span><button class="bouton orange" id="quitter">Changer de personne</button><button class="bouton clair" id="ranger-ouvrir" type="button">Ranger l'écran</button></div>
      ${bandeauPhoto({ classe: 'hero-gerant', titre: 'Bonjour ' + echap(ROLES[role()].toLowerCase()), coin: METEO.coin(), photos: [['accueil.jpg', "L'accueil du camping"]] })}
      <h2>Le point du jour</h2>
      ${cartes.length ? `<div class="points">${cartes.join('')}</div>` : '<p class="carte">Rien de particulier pour le moment. Bonne journée !</p>'}
      ${PERSONNEL.pointDuJourPlus()}
      ${PERSONNEL.blocVoirComme()}
      <div class="tuiles groupes-gerant">${groupes.map(([t, l]) => `<h2 class="titre-groupe">${t}</h2><div class="vignettes vignettes-gerant">${l.join('')}</div>`).join('')}</div>
      <p class="petit carte">Les données restent sur cet appareil. Pas de synchronisation entre appareils pour l'instant : utilisez Exporter / Importer.</p>`);
    brancherQuitter(); METEO.brancher(); PERSONNEL.brancherPointDuJourPlus(); RANGER.apresDessin();
  }

  // --- réservations et messages du site ---
  const STATUTS_DEM = ['à traiter', 'confirmée', 'refusée'];
  const TYPES_EMPL = ['Tente', 'Caravane', 'Camping-car', 'Mobil-home'];
  function adresseSure(u) { u = String(u || '').trim(); return /^https?:\/\/\S+$/i.test(u) ? u : ''; }
  function ecranReservations(filtre, tri) {
    if (!peut('reservations')) return refus();
    filtre = filtre || 'toutes'; tri = tri || 'arrivee';
    etat.demandes = etat.demandes || [];
    const R = etat.reglResa = Object.assign({ urlResa: '', urlMessages: '' }, etat.reglResa || {});
    const urlResa = adresseSure(R.urlResa) || 'https://premium-camplive.com/fr/campingamitieetnature', urlMsg = adresseSure(R.urlMessages);
    const liste = etat.demandes.filter((d) => filtre === 'toutes' || d.statut === filtre).sort((a, b) => tri === 'nom' ? a.nom.localeCompare(b.nom, 'fr') : tri === 'recente' ? b.cree.localeCompare(a.cree) : (a.arrivee || '9999').localeCompare(b.arrivee || '9999'));
    const nb = (s) => s === 'toutes' ? etat.demandes.length : etat.demandes.filter((d) => d.statut === s).length;
    const dates = (d) => d.arrivee ? 'Du ' + dateLongue(d.arrivee) + (d.depart ? ' au ' + dateLongue(d.depart) : '') : 'Dates à préciser';
    page(barreGerant('Réservations et messages du site') + `
      <div class="carte rappel"><p>Les réservations et les messages arrivent sur le logiciel de réservation en ligne du camping et sur sa boîte mail. L'appli ne peut pas encore les lire toute seule : il faudrait un accès fourni par ce logiciel.</p></div>
      <div class="deux-gros">
        <a class="bouton large orange gros-bouton" href="${echap(urlResa)}" target="_blank" rel="noopener">Voir les réservations</a>
        ${urlMsg ? `<a class="bouton large gros-bouton" href="${echap(urlMsg)}" target="_blank" rel="noopener">Voir les messages</a>` : `<button class="bouton large gros-bouton" type="button" disabled>Voir les messages</button>`}
      </div>
      ${urlMsg ? '' : '<div class="a-completer">À compléter : adresse de la messagerie du camping (réglage en bas de page).</div>'}
      <h2>Noter une demande reçue</h2>
      <form class="carte" id="form-dem">
        <label for="d-nom">Nom ou prénom</label><input id="d-nom" required maxlength="60" autocomplete="off">
        <div class="rangee"><div><label for="d-arr">Arrivée</label><input type="date" id="d-arr"></div><div><label for="d-dep">Départ</label><input type="date" id="d-dep"></div></div>
        <div class="rangee"><div><label for="d-pers">Nombre de personnes</label><input type="number" id="d-pers" min="1" max="30" inputmode="numeric"></div>
        <div><label for="d-type">Type d'emplacement</label><select id="d-type">${TYPES_EMPL.map((t) => `<option>${t}</option>`).join('')}</select></div></div>
        <label for="d-tel">Téléphone (facultatif)</label><input id="d-tel" type="tel" maxlength="20" inputmode="tel" autocomplete="off">
        <label for="d-statut">Statut</label><select id="d-statut">${STATUTS_DEM.map((t) => `<option>${t}</option>`).join('')}</select>
        <button class="bouton large orange" type="submit">Enregistrer la demande</button><p class="ok" id="d-ok" role="status"></p>
      </form>
      <h2>Demandes notées</h2>
      <div class="filtres" role="group" aria-label="Filtrer par statut">${['toutes', ...STATUTS_DEM].map((s) => `<button class="puce-filtre${s === filtre ? ' actif' : ''}" data-f="${s}">${s === 'toutes' ? 'Toutes' : s.charAt(0).toUpperCase() + s.slice(1)} (${nb(s)})</button>`).join('')}</div>
      <label for="d-tri">Trier par</label><select id="d-tri"><option value="arrivee"${tri === 'arrivee' ? ' selected' : ''}>Date d'arrivée</option><option value="recente"${tri === 'recente' ? ' selected' : ''}>Les plus récentes</option><option value="nom"${tri === 'nom' ? ' selected' : ''}>Nom</option></select>
      <div id="liste-dem">${liste.map((d) => `<div class="carte demande st-${d.statut === 'à traiter' ? 'att' : d.statut === 'confirmée' ? 'ok' : 'non'}"><div><b>${echap(d.nom)}</b><br>${echap(dates(d))}<br>${d.personnes ? d.personnes + (d.personnes > 1 ? ' personnes' : ' personne') + ' · ' : ''}${echap(d.type)}${d.tel ? ' · ' + echap(d.tel) : ''}</div>
        <div class="rangee"><select class="d-st" data-id="${d.id}" aria-label="Statut de la demande de ${echap(d.nom)}">${STATUTS_DEM.map((t) => `<option${t === d.statut ? ' selected' : ''}>${t}</option>`).join('')}</select><button class="bouton rouge d-suppr" data-id="${d.id}">Supprimer</button></div></div>`).join('') || '<p class="carte">Aucune demande notée.</p>'}</div>
      <details class="plus carte"><summary>Régler les adresses</summary>
        <label for="r-resa">Adresse des réservations</label><input id="r-resa" type="url" inputmode="url" placeholder="https://premium-camplive.com/fr/campingamitieetnature" value="${echap(R.urlResa || '')}">
        <label for="r-msg">Adresse de la messagerie</label><input id="r-msg" type="url" inputmode="url" placeholder="À compléter" value="${echap(R.urlMessages || '')}">
        <p class="petit">Si l'adresse des réservations est vide, celle du site de réservation du camping est utilisée.</p>
        <button class="bouton large" id="r-ok" type="button">Enregistrer les adresses</button><p class="ok" id="r-msg-ok" role="status"></p></details>`);
    brancherQuitter();
    const rafr = (f, t) => { const y = window.scrollY; ecranReservations(f, t); window.scrollTo(0, y); };
    $('#form-dem').onsubmit = (e) => {
      e.preventDefault();
      const nom = $('#d-nom').value.trim(); if (!nom) return;
      etat.demandes.push({ id: id(), nom, arrivee: $('#d-arr').value, depart: $('#d-dep').value, personnes: Number($('#d-pers').value) || 0, type: $('#d-type').value, tel: $('#d-tel').value.trim(), statut: $('#d-statut').value, cree: new Date().toISOString() });
      if (enregistrer()) { rafr(filtre, tri); $('#d-ok').textContent = 'Demande enregistrée.'; }
    };
    ecran.querySelector('.filtres').onclick = (ev) => { const b = ev.target.closest('.puce-filtre'); if (b) rafr(b.dataset.f, tri); };
    $('#d-tri').onchange = (e) => rafr(filtre, e.target.value);
    ecran.querySelectorAll('.d-st').forEach((s) => s.onchange = () => { const d = etat.demandes.find((x) => x.id === s.dataset.id); if (d) { d.statut = s.value; enregistrer(); rafr(filtre, tri); } });
    ecran.querySelectorAll('.d-suppr').forEach((b) => b.onclick = () => { if (!confirm('Supprimer cette demande ?')) return; etat.demandes = etat.demandes.filter((x) => x.id !== b.dataset.id); enregistrer(); rafr(filtre, tri); });
    $('#r-ok').onclick = () => {
      const a = $('#r-resa').value.trim(), m = $('#r-msg').value.trim();
      if ((a && !adresseSure(a)) || (m && !adresseSure(m))) { $('#r-msg-ok').textContent = "Adresse non valide : elle doit commencer par https://"; return; }
      etat.reglResa = { urlResa: a, urlMessages: m }; if (enregistrer()) rafr(filtre, tri);
    };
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
      <div class="liste-ev">${liste.map((e) => `<div class="carte ligne-ev"><div><b>${echap(e.titre)}</b>${e.exemple ? ' <span class="fictif">exemple</span>' : ''}<br>${echap(dateLongue(e.date))} · ${echap(heureTexte(e.heure))} · ${echap(e.type)}</div>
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

  // --- arrivées ---
  function ecranArrivees() {
    if (!peut('arrivees')) return refus();
    const l = etat.arrivees.filter((a) => a.date === aujourdhui());
    page(barreGerant('Arrivées du jour') + `${l.some((a) => a.exemple) ? '<p class="fictif">Exemples chargés pour essayer.</p>' : ''}
      <div class="carte"><table class="tableau" id="table-arrivees"><tr><th>Heure</th><th>Emplacement</th><th>Nom</th><th>Pers.</th></tr>
      ${l.map((a) => `<tr><td>${echap(heureTexte(a.heure))}</td><td>${echap(a.emplacement)}</td><td>${echap(a.nom)}</td><td>${a.personnes}</td></tr>`).join('') || '<tr><td colspan="4">Aucune arrivée.</td></tr>'}</table></div>`);
    brancherQuitter();
  }

  // --- plan ---
  function ecranPlanGerant(ancre) {
    if (!peut('plan')) return refus();
    page(barreGerant('Plan') + `<div class="carte"><p>Dans la maquette 3D, touchez <b>Modifier</b> pour ajouter des douches, poteaux, jeux, mobil-homes (bouton « Ajouter », puis « Changer le type »).</p>
      <a class="bouton large orange" href="${PLAN}">Ouvrir l'éditeur du plan</a>
      <p class="petit">Les modifications du plan sont enregistrées sur cet appareil (Exporter / Importer dans la maquette).</p></div>
      <div class="carte" id="equipements"><h2>Équipements des bâtiments</h2>
      <p>Pour chaque bloc, choisissez « Oui », « Non » ou « Je ne sais pas ». Les campeurs le voient sur le plan.</p>
      <form id="form-equip">${equipForm()}<button class="bouton large" type="submit">Enregistrer</button><p class="ok" id="equip-ok" role="status"></p></form>
      <p class="petit">Enregistré sur cet appareil. Pour que tous les téléphones l'affichent, envoyez le fichier « Exporter » à la personne qui met l'appli à jour.</p>
      <button class="bouton large clair" id="equip-export">Exporter les équipements</button></div>`);
    brancherQuitter();
    if (ancre === 'equipements') $('#equipements').scrollIntoView();
    const f = $('#form-equip');
    f.onsubmit = (ev) => {
      ev.preventDefault(); const e = {};
      const ancien = etat.equipements || {};
      f.querySelectorAll('select').forEach((s) => { const [l, k] = s.name.split('.'); e[l] = e[l] || {}; if (s.value !== s.dataset.init || (ancien[l] && ancien[l][k] !== undefined)) e[l][k] = s.value; });
      etat.equipements = e; if (enregistrer()) { $('#equip-ok').textContent = 'Enregistré. Rouvrez le plan pour voir les changements.'; }
    };
    $('#equip-export').onclick = () => telecharger('equipements-camping.json', JSON.stringify(etat.equipements || {}, null, 1), 'application/json');
  }
  function equipForm() {
    const E = window.EQUIP; if (!E) return '<p>Liste des équipements indisponible.</p>';
    const perso = etat.equipements || {};
    return Object.entries(E.lieux).filter(([l]) => l !== 'poubelles').map(([l, L]) => `<details class="equip-bloc"><summary>${echap(L.nom)}</summary>
      ${E.liste.map(([k, lib]) => { const it = L.items[k], v = (perso[l] && perso[l][k]) || (it ? it[0] : '?');
        return `<label class="equip-ligne"><span>${echap(lib)}${it && it[1] !== 'vérifié' && !(perso[l] && perso[l][k]) ? ' <small class="fictif">à confirmer</small>' : ''}</span><select name="${l}.${k}" data-init="${v}"><option value="oui"${v === 'oui' ? ' selected' : ''}>Oui</option><option value="non"${v === 'non' ? ' selected' : ''}>Non</option><option value="?"${v === '?' ? ' selected' : ''}>Je ne sais pas</option></select></label>`; }).join('')}</details>`).join('');
  }

  // </personnel>
  function telecharger(nom, contenu, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(contenu instanceof Blob ? contenu : new Blob([contenu], { type })); a.download = nom;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  // <personnel>
  // --- codes et sauvegarde ---
  function ecranReglages(message) {
    if (!peut('reglages')) return refus();
    page(barreGerant('Codes et sauvegarde') + `
      ${ACCES.blocReglages()}
      ${METEO.blocReglage()}
      <div class="carte"><a class="bouton large orange" href="#gerant/caisse-reglages">Réglages de la caisse</a></div>
      <div class="carte" id="bloc-exemples"><h2>Pour essayer l'appli</h2>
        <p>Rien n'est inventé dans l'appli des campeurs. Pour essayer, vous pouvez ajouter des événements, des arrivées et un concours de pétanque d'exemple, puis les retirer d'un seul geste.</p>
        <button class="bouton large clair" id="ex-charger" type="button">Charger des exemples pour essayer</button>
        <button class="bouton large clair" id="ex-retirer" type="button" ${aDesExemples() ? '' : 'hidden'}>Retirer les exemples</button>
        <p class="ok" id="ex-ok" role="status"></p></div>
      <div class="carte"><h2>Sauvegarde</h2>
        <p>Les données restent sur cet appareil. <b>Pas de synchronisation entre appareils pour l'instant.</b> Pour passer à un autre appareil : Exporter ici, puis Importer là-bas.</p>
        <button class="bouton large" id="exporter">Exporter (fichier JSON)</button>
        <label class="bouton large clair fichier">Importer un fichier JSON<input type="file" accept="application/json,.json" id="importer"></label>
        <p class="ok" id="import-ok" role="status"></p></div>`);
    brancherQuitter();
    METEO.brancherReglage(); ACCES.brancherReglages(); if (message) $('#codes-ok').textContent = message;
    $('#ex-charger').onclick = () => { if (aDesExemples()) { $('#ex-ok').textContent = 'Les exemples sont déjà chargés.'; return; } if (chargerExemples()) { $('#ex-ok').textContent = 'Exemples chargés.'; $('#ex-retirer').hidden = false; } };
    $('#ex-retirer').onclick = () => { if (retirerExemples()) { $('#ex-ok').textContent = 'Exemples retirés.'; $('#ex-retirer').hidden = true; } };
    $('#exporter').onclick = () => telecharger('camping-sauvegarde-' + aujourdhui() + '.json', JSON.stringify(etat, null, 1), 'application/json');
    $('#importer').onchange = (e) => {
      const fi = e.target.files[0]; if (!fi) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const d = JSON.parse(r.result);
          if (d.version !== 1 || !Array.isArray(d.evenements) || !Array.isArray(d.boutons) || !Array.isArray(d.ventes) || !d.codes) throw new Error('format');
          if (!confirm('Remplacer toutes les données de cet appareil par ce fichier ?')) return;
          etat = d; window.AccesMigrer(etat); window.CaisseMigrer(etat); window.PetanqueMigrer(etat); enregistrer(); $('#import-ok').textContent = 'Import terminé.';
        } catch (err) { $('#import-ok').textContent = "Ce fichier n'est pas une sauvegarde de l'application."; }
      };
      r.readAsText(fi);
    };
  }

  // </personnel>

  // ================= RÉSEAUX, OFFRES, DISPONIBILITÉS, DIFFUSION =================
  const RESEAUX = {
    facebook: { nom: 'Facebook', couleur: '#1877F2' }, instagram: { nom: 'Instagram', couleur: '#C13584' },
    whatsapp: { nom: 'WhatsApp', couleur: '#25D366' }, tiktok: { nom: 'TikTok', couleur: '#111111' },
    youtube: { nom: 'YouTube', couleur: '#FF0000' }, google: { nom: 'Fiche Google', couleur: '#4285F4' },
    x: { nom: 'X', couleur: '#000000' }, threads: { nom: 'Threads', couleur: '#000000' }, linkedin: { nom: 'LinkedIn', couleur: '#0A66C2' },
    pinterest: { nom: 'Pinterest', couleur: '#E60023' }, snapchat: { nom: 'Snapchat', couleur: '#FFFC00' }, site: { nom: 'Site internet', couleur: '#17407e' },
    autre: { nom: 'Autre', couleur: '#607382' },
  };
  // anciennes sauvegardes : on ajoute les nouvelles rubriques sans rien perdre
  etat.reseaux = etat.reseaux || [];
  etat.offres = etat.offres || [];
  etat.dispos = etat.dispos || { mobilhomes: '', emplacements: '', texte: '', maj: '' };
  etat.diffusions = etat.diffusions || [];
  const offresEnCours = () => etat.offres.filter((o) => (!o.au || o.au >= aujourdhui()) && (!o.du || o.du <= aujourdhui()));
  // adresse de l'appli des campeurs (le dossier : il ouvre index.html), même depuis l'appli du personnel
  const lienAppli = () => location.href.split('#')[0].split('?')[0].replace(/(index|personnel)\.html$/, '');

  function blocSuivre() {
    const E = window.DEMO.existant;
    if (!etat.reseaux.length) return E && E.facebook ? `<h2>Suivez le camping</h2><div class="grille-reseaux"><a class="bouton reseau" style="background:${RESEAUX.facebook.couleur};color:#fff" href="${echap(E.facebook)}" target="_blank" rel="noopener">Page Facebook du camping</a></div>` : '';
    return `<h2>Suivez le camping</h2><div class="grille-reseaux">${etat.reseaux.map((r) => {
      const t = RESEAUX[r.type] || RESEAUX.autre;
      return `<a class="bouton reseau" style="background:${t.couleur};color:${couleurTexte(t.couleur)}" href="${echap(r.lien)}" target="_blank" rel="noopener">${echap(r.nom || t.nom)}</a>`;
    }).join('')}</div>`;
  }
  function blocOffresDispos() {
    const o = offresEnCours(), d = etat.dispos;
    let h = '';
    if (o.length) h += `<h2>Offres du moment</h2>${o.map((x) => `<div class="carte offre"><img class="zoom${x.photo ? '' : ' photo-manquante'}" src="${x.photo ? echap(x.photo) : PHOTO_MANQUANTE}" alt="${x.photo ? '' : 'Photo pas encore disponible'}"><div><h3>${echap(x.titre)}</h3>${x.prix ? `<p class="prix-offre">${echap(x.prix)}</p>` : ''}<p>${echap(x.texte)}</p>${x.au ? `<p class="petit">Jusqu'au ${echap(dateLongue(x.au))}</p>` : ''}</div></div>`).join('')}`;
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

  // <personnel>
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
      (ev.length ? `Au programme :\n${ev.map((e) => `• ${heureTexte(e.heure)} : ${e.titre}`).join('\n')}` : 'Journée détente, profitez ' + (window.DEMO.piscineOuverte() ? 'de la piscine et de la plage' : 'de la plage') + ' !') +
      (o.length ? `\n\nOffre du moment : ${o[0].titre}${o[0].prix ? ' (' + o[0].prix + ')' : ''}` : '') + MOT_FIN;
  }

  // </personnel>
  // --- visuels dans tous les formats ---
  const FORMATS = { carre: [1080, 1080, 'Carré (publication)'], histoire: [1080, 1920, 'Vertical (story, statut)'], large: [1200, 630, 'Large (Facebook, site)'] };
  async function dessinerVisuel(canvas, f, contenu) {
    const [W, H] = FORMATS[f]; canvas.width = W; canvas.height = H;
    try { await Promise.all([document.fonts.load('60px "Changa One"'), document.fonts.load('30px "Open Sans"')]); } catch (e) { /* secours */ }
    const ctx = canvas.getContext('2d'), u = f === 'large' ? 0.8 : f === 'histoire' ? 1.15 : 1;
    ctx.fillStyle = '#17407e'; ctx.fillRect(0, 0, W, H);
    const img = await chargerImage(contenu.photo);
    const large = f === 'large', ph = large ? H : f === 'histoire' ? H * 0.58 : H * 0.48, pw = large ? W * 0.48 : W;
    if (img) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, ph); ctx.clip(); const k = Math.max(pw / img.width, ph / img.height); ctx.drawImage(img, (pw - img.width * k) / 2, (ph - img.height * k) / 2, img.width * k, img.height * k); ctx.restore(); }
    else { ctx.fillStyle = '#8fd0f0'; ctx.fillRect(0, 0, pw, ph); }
    const logo = await chargerImage('images/camping/logo.png');
    if (logo) { const s = 150 * u; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(30 * u + s / 2, 30 * u + s / 2, s / 2 + 6 * u, 0, 7); ctx.fill(); ctx.drawImage(logo, 30 * u, 30 * u + (s - s * logo.height / logo.width) / 2, s, s * logo.height / logo.width); }
    const x0 = large ? pw + 40 : 60 * u, larg = large ? W - pw - 80 : W - 120 * u; let y = large ? 110 : ph + 90 * u;
    if (contenu.etiquette) { ctx.font = `${40 * u}px "Changa One", sans-serif`; const tw = ctx.measureText(contenu.etiquette).width + 50 * u; ctx.fillStyle = '#f6a21a'; arrondi(ctx, x0, y - 50 * u, tw, 66 * u, 33 * u); ctx.fill(); ctx.fillStyle = '#17407e'; ctx.fillText(contenu.etiquette, x0 + 25 * u, y - 5 * u); y += 50 * u; }
    ctx.fillStyle = '#fff'; let t = 84 * u; ctx.font = `${t}px "Changa One", sans-serif`;
    let tl = lignes(ctx, contenu.titre, larg); if (tl.length > 2) { t *= 0.78; ctx.font = `${t}px "Changa One", sans-serif`; tl = lignes(ctx, contenu.titre, larg); }
    y += t * 0.6; tl.slice(0, 3).forEach((l) => { ctx.fillText(l, x0, y); y += t * 1.05; });
    if (contenu.ligne2) { ctx.fillStyle = '#E6DB55'; ctx.font = `${56 * u}px "Changa One", sans-serif`; lignes(ctx, contenu.ligne2, larg).slice(0, 2).forEach((l) => { ctx.fillText(l, x0, y + 10 * u); y += 62 * u; }); y += 10 * u; }
    ctx.fillStyle = '#fff'; ctx.font = `${40 * u}px "Open Sans", sans-serif`;
    lignes(ctx, contenu.texte, larg).slice(0, Math.max(0, Math.floor((H - 110 * u - y) / (50 * u)))).forEach((l) => { ctx.fillText(l, x0, y); y += 50 * u; });
    ctx.fillStyle = '#f6a21a'; ctx.fillRect(large ? pw : 0, H - 80 * u, large ? W - pw : W, 80 * u);
    ctx.fillStyle = '#17407e'; ctx.font = `${40 * u}px "Changa One", sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('Camping Amitié & Nature', large ? pw + (W - pw) / 2 : W / 2, H - 26 * u); ctx.textAlign = 'left';
  }
  const versFichier = (canvas, nom) => new Promise((ok) => canvas.toBlob((b) => ok(new File([b], nom, { type: 'image/jpeg' })), 'image/jpeg', 0.88));

  // <personnel>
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
  // </personnel>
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
  // <personnel>
  function qrSvg(texte) {
    if (!window.qrcode) return '';
    const q = window.qrcode(0, 'M'); q.addData(texte); q.make();
    return q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  }
  function ecranDonnerAppli() {
    if (!peut('evenements')) return refus();
    const lien = lienAppli() + '?depuis=accueil&v=' + etat.reglCaisse.idAppareil + '#bienvenue';
    const wa = etat.reseaux.find((r) => r.type === 'whatsapp');
    page(barreGerant("Donner l'appli aux campeurs") + `
      <div class="carte qr-accueil">
        <p class="grand-texte">Visez ce carré avec l'appareil photo du téléphone</p>
        <div class="qr">${qrSvg(lien)}</div>
        <p>L'appli des campeurs s'ouvre tout de suite. Rien à autoriser, rien à télécharger.</p>
        <label for="da-emp">Numéro d'emplacement (facultatif) : l'appli le guide directement</label><input id="da-emp" autocomplete="off" maxlength="6" placeholder="P38"><p class="petit" id="da-msg" role="status"></p>
      </div>
      ${wa ? `<div class="carte qr-accueil"><p class="grand-texte">Recevoir les nouvelles sur WhatsApp</p><div class="qr">${qrSvg(wa.lien)}</div></div>` : ''}
      <p class="petit carte">Astuce : posez la tablette sur le comptoir, écran vers le campeur.</p>`);
    brancherQuitter();
    window.ChasseOutils.chargerPlan().then(() => { if (!$('#da-emp')) return; $('#da-emp').oninput = () => {
      const v = $('#da-emp').value.trim(), r = v ? window.PLAN_TROUVER(v) : null, n = r && r.exact;
      $('.qr-accueil .qr').innerHTML = qrSvg(n ? lien + '/n-' + n : lien);
      $('#da-msg').textContent = !v ? '' : n ? 'Le code guide maintenant vers ' + n + '.' : 'Numéro incomplet ou introuvable.';
    }; });
  }
  // </personnel>
  // installation et séjour côté campeur
  let invitationInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitationInstall = e; });
  const estInstallee = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone || !!window.AppCamping;
  const estIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const blocInstaller = () => (estInstallee() || EST_PERSONNEL ? '' : `<div class="carte"><h2>Garder l'appli sur votre téléphone</h2>
        ${estIphone() ? '<p>Touchez le bouton <b>Partager</b> en bas de l\'écran, puis <b>« Sur l\'écran d\'accueil »</b>.</p>' : '<button class="bouton large orange" id="installer">Ajouter l\'appli sur mon téléphone</button><p class="petit" id="installer-aide"></p>'}
      </div>`);
  function brancherInstaller() {
    const i = $('#installer');
    if (i) i.onclick = async () => {
      if (invitationInstall) { invitationInstall.prompt(); const r = await invitationInstall.userChoice; if (r.outcome === 'accepted') i.textContent = 'Appli ajoutée !'; invitationInstall = null; }
      else $('#installer-aide').textContent = 'Ouvrez le menu du navigateur (les 3 points en haut), puis « Ajouter à l\'écran d\'accueil ».';
    };
  }
  function ecranBienvenue() {
    page(`<figure class="bandeau"><img src="images/camping/accueil.jpg" alt=""><figcaption>Bienvenue !</figcaption></figure>
      <h1>L'appli et votre départ</h1>
      ${blocInstaller()}
      <form class="carte" id="form-sejour"><h2>Votre départ</h2>
        <p>À la fin de votre séjour, l'appli vous proposera de la garder pour suivre les nouvelles du camping, ou de tout effacer.</p>
        <label for="s-depart">Date de départ</label><input type="date" id="s-depart" min="${aujourdhui()}" value="${echap(localStorage.getItem('camping10_depart') || '')}">
        <button class="bouton large" type="submit">C'est noté</button><p class="ok" id="s-ok" role="status"></p></form>
      <a class="bouton large violet" href="#aujourdhui">Voir le programme du jour</a>`);
    brancherInstaller();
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

  // ---------- liens de commande : l'identifiant du comptoir reçu par le QR du ticket ----------
  try { const v = new URLSearchParams(location.search).get('v'); if (v && /^[a-z0-9]{8,40}$/.test(v)) localStorage.setItem('camping10_vendeur', v); } catch (e) { /* rien */ }

  // ---------- suivi de commande (module commande.js, dans les deux applis) ----------
  const COMMANDE = window.CommandeModule({ get etat() { return etat; }, $, echap, page });

  // ---------- écrire au camping (module messages.js, dans les deux applis) ----------
  const MESSAGES = window.MessagesModule({
    get etat() { return etat; }, $, echap, id, page, enregistrer, apercu: APERCU, surMiseAJour,
  });

  // ---------- pétanque (module petanque.js) ----------
  const API_PETANQUE = { get etat() { return etat; }, get ecran() { return ecran; }, $, echap, id, page, enregistrer };
  // <personnel>
  Object.assign(API_PETANQUE, { barreGerant, brancherQuitter, refus, peut });
  // </personnel>
  const PETANQUE = window.PetanqueModule(API_PETANQUE);

  // <personnel>
  // ---------- caisse (module caisse.js) ----------
  const CAISSE = window.CaisseModule({
    get etat() { return etat; }, get ecran() { return ecran; }, $, echap, euros, id, page, barreGerant, brancherQuitter, refus, peut, telecharger, lienAppli, couleurTexte, reduirePhoto, COULEURS, enregistrer,
  });

  // ---------- module du personnel (personnel.js) : messages reçus, relais, voir comme, infos et restaurants, point du jour ----------
  const CHASSE_P = window.ChassePersonnelModule({ get etat() { return etat; }, get ecran() { return ecran; }, $, echap, id, page, enregistrer, barreGerant, brancherQuitter, refus, peut, lienAppli, qrSvg, aujourdhui });
  const PERSONNEL = window.PersonnelModule({
    get etat() { return etat; }, get ecran() { return ecran; }, $, echap, id, page, barreGerant, brancherQuitter, refus, peut, role, ROLES, enregistrer, dateLongue, heureTexte, aujourdhui, afficher, meteo: METEO,
    changerRole: (r) => { if (r) sessionStorage.setItem('camping10_role', r); else sessionStorage.removeItem('camping10_role'); },
  });
  apresEnregistrement = PERSONNEL.suivreEtat;
  // accès (choix de la personne, code) et rangement de l'accueil : acces.js et ranger.js
  const ACCES = window.AccesModule({ get etat() { return etat; }, $, echap, page, afficher, get ecran() { return ecran; }, enregistrer, rafraichirReglages: (m) => ecranReglages(m) });
  const RANGER = window.RangerModule({ get ecran() { return ecran; }, $, role, afficher });
  // </personnel>

  // ---------- mises à jour (dans l'appli, sans rien retélécharger) ----------
  // Clés localStorage UTILISÉES (ne jamais effacer) : 'camping10' (toutes les données), 'camping10_depart', 'camping10_vendeur', 'camping10_maj_plus_tard', 'camping10_mouette' (jeu de la mouette : une partie par enfant), 'camping10_mouette_assistant' (réglages et position de la mouette), 'camping10_relais' (adresse du relais), 'camping10_relais_attente' (messages gardés en attente d'envoi), 'camping10_relais_seq' (position de lecture), 'camping10_relais_appareil' (identifiant anonyme de l'appareil), 'camping10_messages' (messages envoyés au camping et réponses), 'camping10_meteo' (dernière relève de la météo, du vent et de la mer), 'camping10_meteo_affichage' (bande, cadran ou carte), 'camping10_meteo_hist' (vent prévu et mesuré, 30 jours au plus).
  // Clés OBSOLÈTES : seules celles listées ici sont effacées. Ajouter ici les clés d'anciennes versions quand on en abandonne une.
  const CLES_OBSOLETES = [];
  // Clés PROTÉGÉES : jamais effacées par une mise à jour, même si quelqu'un les ajoutait par erreur à CLES_OBSOLETES.
  const CLES_PROTEGEES = ['camping10', 'camping10_depart', 'camping10_vendeur', 'camping10_maj_plus_tard', 'camping10_mouette', 'camping10_mouette_assistant', 'camping10_relais', 'camping10_relais_attente', 'camping10_relais_seq', 'camping10_relais_appareil', 'camping10_messages', 'camping10_meteo', 'camping10_meteo_affichage', 'camping10_meteo_hist', 'camping10_surf', 'camping10_surf_choix', 'camping10_chasses', 'camping10_sejour'];
  // <personnel>
  // Utilisées aussi, dans l'appli du personnel : 'camping10_personne' (la personne gardée à l'ouverture), 'camping10_ordre' (ordre de l'accueil rangé par chaque rôle).
  CLES_PROTEGEES.push('camping10_personne', 'camping10_ordre'); // appli du personnel : la personne gardée et l'ordre de rangement de chaque accueil
  // </personnel>
  // Champs OBSOLÈTES de l'objet de données principal (aucun pour l'instant : ventes, tickets, clôtures, événements, réglages, réseaux sont tous utilisés).
  const CHAMPS_OBSOLETES = [];
  function nettoyer() {
    try {
      CLES_OBSOLETES.forEach((k) => { if (CLES_PROTEGEES.indexOf(k) < 0) localStorage.removeItem(k); });
      if (CHAMPS_OBSOLETES.length) { CHAMPS_OBSOLETES.forEach((c) => { delete etat[c]; }); enregistrer(); }
    } catch (e) { /* rien */ }
  }
  const PLUS_TARD = 'camping10_maj_plus_tard', DOUZE_HEURES = 12 * 3600 * 1000;
  const partsVersion = (v) => String(v).split(/[.\-]/).map((n) => parseInt(n, 10) || 0);
  function plusRecente(a, b) { // vrai si a est plus récente que b
    const x = partsVersion(a), y = partsVersion(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; }
    return false;
  }
  let infoDistante = null, majEnCours = false;
  async function lireVersionDistante() {
    try {
      const r = await fetch('version.json', { cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json();
      if (!j || typeof j.version !== 'string') return null;
      j.changements = Array.isArray(j.changements) ? j.changements : [];
      return (infoDistante = j);
    } catch (e) { return null; }
  }
  function reporte(version) { try { const p = JSON.parse(localStorage.getItem(PLUS_TARD)); return !!p && p.version === version && p.jusqua > Date.now(); } catch (e) { return false; } }
  // résultat : 'nouvelle' | 'a-jour' | 'hors-ligne'
  async function verifierMiseAJour(manuel) {
    if (majEnCours) return 'nouvelle';
    const j = await lireVersionDistante();
    if (!j) return 'hors-ligne';
    if (!plusRecente(j.version, VERSION_APPLI)) return 'a-jour';
    if (manuel) ouvrirFenetreMaj(j); else majAuto();
    return 'nouvelle';
  }
  // ---------- mise à jour automatique : rien à faire pour l'utilisateur ----------
  // Le nouveau programme se télécharge en arrière-plan ; la page se recharge toute seule dès que personne ne s'en sert.
  const MAJ_FAITE = 'camping10_maj_faite', AVAIT_PROGRAMME = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  let aRecharger = false, dernierGeste = 0, saisie = false;
  ['pointerdown', 'keydown', 'touchmove', 'wheel'].forEach((t) => document.addEventListener(t, () => { dernierGeste = Date.now(); }, { passive: true, capture: true }));
  document.addEventListener('input', () => { saisie = true; }, true);
  window.addEventListener('hashchange', () => { saisie = false; });
  let occupePro = () => false;
  // <personnel>
  occupePro = () => /^#gerant\/(caisse|commandes|bouton|ticket|note|cloture|diffuser)/.test(location.hash);
  // </personnel>
  const occupe = () => saisie || majEnCours || document.body.classList.contains('en-jeu') || !!$('#maj-fond') || occupePro() || /^#(ecran-|bienvenue|chasse\/jeu)/.test(location.hash) || (Date.now() - dernierGeste < 30000 && document.visibilityState === 'visible');
  function essayerRechargement() {
    if (!aRecharger || occupe()) return;
    aRecharger = false; try { localStorage.setItem(MAJ_FAITE, VERSION_APPLI); } catch (e) { /* rien */ }
    rechargerFrais();
  }
  async function majAuto() {
    if (APERCU || majEnCours || !navigator.serviceWorker) return;
    try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (e) { /* on réessaiera */ }
  }
  if (navigator.serviceWorker && !APERCU) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (majEnCours || !AVAIT_PROGRAMME) return; aRecharger = true; essayerRechargement(); });
    // le nouveau programme demande si la page sait se recharger seule : les anciennes versions ne répondent pas
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'MAJ_PRETE' && e.ports[0]) e.ports[0].postMessage('ok'); });
    setInterval(essayerRechargement, 5000);
    document.addEventListener('visibilitychange', essayerRechargement);
  }
  try {
    const av = localStorage.getItem(MAJ_FAITE);
    if (av) { localStorage.removeItem(MAJ_FAITE); if (plusRecente(VERSION_APPLI, av)) { const b = document.createElement('div'); b.className = 'bandeau-maj'; b.setAttribute('role', 'status'); b.innerHTML = '<span>L\'appli est à jour.</span><a href="#mises-a-jour">Ce qui change</a>'; document.body.appendChild(b); setTimeout(() => b.remove(), 7000); b.onclick = () => b.remove(); } }
  } catch (e) { /* rien */ }
  function ouvrirFenetreMaj(j) {
    if ($('#maj-fond')) return;
    const fond = document.createElement('div'); fond.id = 'maj-fond'; fond.className = 'maj-fond';
    fond.innerHTML = `<div class="maj-boite" role="dialog" aria-modal="true" aria-labelledby="maj-titre" aria-describedby="maj-corps">
      <h2 id="maj-titre">Nouvelle version</h2>
      <div class="maj-corps" id="maj-corps" tabindex="0">
        <p>Une nouvelle version de l'appli est prête${j.date ? ' (' + echap(j.date) + ')' : ''}. Voici ce qui a changé :</p>
        <ul>${j.changements.map((c) => `<li>${echap(c)}</li>`).join('')}</ul>
        <div id="maj-progres" hidden><p id="maj-etape" role="status"></p><div class="maj-barre" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Chargement"><div id="maj-rempli"></div></div><p id="maj-pct" class="petit"></p></div>
      </div>
      <div class="maj-boutons"><button class="bouton large orange" id="maj-go">Mettre à jour</button><button class="bouton large clair" id="maj-plus-tard">Plus tard</button></div></div>`;
    document.body.appendChild(fond);
    const fermer = () => { fond.remove(); };
    const plusTard = () => { try { localStorage.setItem(PLUS_TARD, JSON.stringify({ version: j.version, jusqua: Date.now() + DOUZE_HEURES })); } catch (e) { /* rien */ } fermer(); };
    $('#maj-plus-tard').onclick = plusTard;
    fond.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !majEnCours) plusTard(); });
    $('#maj-go').onclick = () => lancerMiseAJour(j);
    $('#maj-go').focus();
  }
  function progres(etape, pct) {
    $('#maj-progres').hidden = false;
    $('#maj-etape').textContent = etape; $('#maj-pct').textContent = pct + ' %';
    $('#maj-rempli').style.width = pct + '%';
    $('#maj-progres .maj-barre').setAttribute('aria-valuenow', String(pct));
    $('#maj-progres').scrollIntoView({ block: 'nearest' });
  }
  const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
  function rechargerFrais() {
    const u = new URL(location.href); u.searchParams.set('maj', Date.now()); location.replace(u.toString());
  }
  async function lancerMiseAJour(j) {
    majEnCours = true;
    $('#maj-go').disabled = true; $('#maj-plus-tard').disabled = true;
    $('#maj-go').textContent = 'Mise à jour en cours...';
    progres('Étape 1 sur 3 : téléchargement des nouveaux fichiers', 0);
    try { await mettreAJourFichiers(); } catch (e) { /* on recharge quand même pour ne pas bloquer */ }
  }
  async function mettreAJourFichiers() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') {
      progres('Étape 3 sur 3 : redémarrage', 100); await attendre(400); return rechargerFrais();
    }
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) { progres('Étape 3 sur 3 : redémarrage', 100); await attendre(400); return rechargerFrais(); }
    let dernierTotal = 0;
    navigator.serviceWorker.addEventListener('message', (e) => {
      const m = e.data; if (!m || m.type !== 'progression' || !m.total) return;
      dernierTotal = m.total;
      progres(`Étape 1 sur 3 : téléchargement des nouveaux fichiers (${m.fait} sur ${m.total})`, Math.min(80, Math.round(80 * m.fait / m.total)));
    });
    let rechargement = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (rechargement) return; rechargement = true; progres('Étape 3 sur 3 : redémarrage', 100); setTimeout(rechargerFrais, 500); });
    await reg.update().catch(() => {});
    // on attend que le nouveau programme soit installé (au plus 60 s)
    const nouveau = await new Promise((ok) => {
      const fin = setTimeout(() => ok(null), 60000);
      const suivre = (w) => {
        if (/^(installed|activating|activated)$/.test(w.state)) { clearTimeout(fin); return ok(w); }
        w.addEventListener('statechange', () => { if (w.state === 'installed') { clearTimeout(fin); ok(w); } else if (w.state === 'redundant') { clearTimeout(fin); ok(null); } });
      };
      if (reg.waiting) return suivre(reg.waiting);
      if (reg.installing) return suivre(reg.installing);
      reg.addEventListener('updatefound', () => { if (reg.installing) suivre(reg.installing); }, { once: true });
      setTimeout(() => { if (!reg.installing && !reg.waiting) { clearTimeout(fin); ok(null); } }, 6000);
    });
    if (!nouveau) {
      // pas de nouveau programme : on vide le cache courant pour que les fichiers se rechargent depuis le réseau
      progres('Étape 2 sur 3 : nettoyage', 85); nettoyer();
      if (window.caches) for (const k of await caches.keys()) { if (k.indexOf(EST_PERSONNEL ? 'camping10-personnel-' : 'camping10-v') === 0) await caches.delete(k); }
      progres('Étape 3 sur 3 : redémarrage', 100); await attendre(500); return rechargerFrais();
    }
    progres('Étape 2 sur 3 : nettoyage de ce qui ne sert plus', 90);
    nettoyer(); await attendre(500);
    progres('Étape 3 sur 3 : redémarrage', 95);
    nouveau.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => { if (!rechargement) rechargerFrais(); }, 8000); // sécurité
  }

  function ecranMisesAJour() {
    const apk = window.AppCamping && typeof window.AppCamping.versionApk === 'function';
    let vApk = ''; if (apk) { try { vApk = String(window.AppCamping.versionApk()); } catch (e) { vApk = ''; } }
    page(`<h1>Mises à jour</h1>
      <div class="carte"><h2>Votre appli</h2>
        <p>Version de l'appli : <b>${echap(VERSION_APPLI)}</b></p>
        ${apk ? `<p>Version de l'appli sur le téléphone : <b>${echap(vApk || 'inconnue')}</b></p>` : ''}
        <p id="mj-date" class="petit"></p>
        <button class="bouton large orange" id="mj-verif">Vérifier maintenant</button>
        <p id="mj-msg" role="status" class="ok"></p></div>
      <div class="carte"><h2>Ce qui a changé récemment</h2><ul id="mj-liste"><li>Chargement...</li></ul></div>`);
    const montrer = (j) => {
      if (!j) { $('#mj-liste').innerHTML = '<li>La liste n\'est pas disponible sans connexion.</li>'; return; }
      $('#mj-date').textContent = j.date ? 'Dernière version publiée : ' + j.date : '';
      $('#mj-liste').innerHTML = j.changements.map((c) => `<li>${echap(c)}</li>`).join('') || '<li>Rien à signaler.</li>';
    };
    (infoDistante ? Promise.resolve(infoDistante) : lireVersionDistante()).then(montrer);
    $('#mj-verif').onclick = async () => {
      const b = $('#mj-verif'); b.disabled = true; $('#mj-msg').textContent = 'Vérification...';
      const r = await verifierMiseAJour(true);
      montrer(infoDistante);
      if (window.AppCamping && typeof window.AppCamping.verifierMiseAJourApk === 'function') { try { window.AppCamping.verifierMiseAJourApk(); } catch (e) { /* rien */ } }
      $('#mj-msg').textContent = r === 'a-jour' ? 'Votre appli est à jour.' : r === 'nouvelle' ? 'Une nouvelle version est disponible.' : 'Impossible de vérifier : pas de connexion.';
      b.disabled = false;
    };
  }
  // vérification : au démarrage, toutes les 30 minutes, et au retour sur l'appli
  setTimeout(() => verifierMiseAJour(false), 1500);
  setInterval(() => verifierMiseAJour(false), 30 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifierMiseAJour(false); });
  nettoyer();

  // Une mise à jour est arrivée par la liaison Wi-Fi : on redessine l'écran ouvert s'il est concerné (sans déranger une saisie).
  function surMiseAJour(cle) {
    const h = (location.hash || '#' + ROUTE_DEFAUT).slice(1).split('/');
    const concerne = { evenements: ['aujourdhui'], infos: ['infos'], restos: ['manger'], petanque: ['petanque', 'aujourdhui'], messages: ['ecrire'] }[cle] || [];
    if (concerne.indexOf(h[0]) < 0 || (cle === 'messages' && h[1] !== 'mes')) return;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    const y = window.scrollY; afficher(); window.scrollTo(0, y);
  }

  // ---------- navigation ----------
  function afficher() {
    $('#feuille-menu').hidden = true;
    const h = (location.hash || '#' + ROUTE_DEFAUT).slice(1).split('/');
    // <personnel>
    document.body.classList.toggle('gerant', h[0] === 'gerant');
    // </personnel>
    document.body.classList.remove('en-jeu');
    if (h[0] === 'plan') { location.replace('plan.html'); return; }
    // <personnel>
    CAISSE.nettoyer(); PERSONNEL.nettoyer(); PERSONNEL.bandeau(); RANGER.route(h);
    // </personnel>
    COMMANDE.nettoyer(); PETANQUE.nettoyer(); CHASSE.nettoyer(); ARRIVEE.nettoyer();
    document.querySelectorAll('.menu-large a').forEach((a) => a.classList.toggle('actif', a.getAttribute('href') === '#' + h[0]));
    // <personnel>
    if (h[0] === 'gerant') {
      if ((!role() || !DROITS[role()]) && !ACCES.ouverture()) return;
      if (h[1] === 'evenements') return ecranEvenements(h[2]);
      if (h[1] === 'chasse') return CHASSE_P.page(h.slice(2));
      if (h[1] === 'caisse') return CAISSE.caisse();
      if (h[1] === 'bouton') return CAISSE.bouton(h[2]);
      if (h[1] === 'ticket') return CAISSE.ticket(h[2]);
      if (h[1] === 'tickets') return CAISSE.tickets();
      if (h[1] === 'notes') return CAISSE.notes();
      if (h[1] === 'cloture') return CAISSE.cloture(h[2]);
      if (h[1] === 'chiffres') return CAISSE.chiffres();
      if (h[1] === 'commandes') return CAISSE.commandes();
      if (h[1] === 'caisse-reglages') return CAISSE.reglages();
      if (h[1] === 'affiche-prix') return CAISSE.affichePrix();
      if (h[1] === 'arrivees') return ecranArrivees();
      if (h[1] === 'petanque') return PETANQUE.gerant(h.slice(2));
      if (h[1] === 'plan') return ecranPlanGerant(h[2]);
      if (h[1] === 'reservations') return ecranReservations();
      if (h[1] === 'reglages') return ecranReglages();
      if (h[1] === 'diffuser') return ecranDiffuser(h[2], h[3]);
      if (h[1] === 'offres') return ecranOffres();
      if (h[1] === 'reseaux') return ecranMesReseaux();
      if (h[1] === 'accueil') return ecranDonnerAppli();
      if (h[1] === 'social') return ecranSocialGerant();
      if (h[1] === 'messages') return PERSONNEL.messages(h[2]);
      if (h[1] === 'relais') return PERSONNEL.relais();
      if (h[1] === 'infos') return PERSONNEL.infosRestos();
      if (h[1] === 'voir-campeur') return PERSONNEL.voirCampeur();
      if (h[1] === 'voir-comme') return PERSONNEL.voirCommeRole(h[2]);
      return ecranGerantAccueil();
    }
    if (h[0] === 'ecran-commandes') return CAISSE.publicCommandes(h[1]);
    if (h[0] === 'ecran-petanque') return PETANQUE.ecranGeant(h[1]);
    // </personnel>
    if (h[0] === 'meteo') return METEO.page();
    if (h[0] === 'surf') return SURF.page();
    if (h[0] === 'cartes') return ecranCartes(h[1]);
    if (h[0] === 'bienvenue') return ARRIVEE.page(h);
    if (h[0] === 'chasse') return CHASSE.page(h);
    if (h[0] === 'commande') return COMMANDE.client(h[1], h[2]);
    if (h[0] === 'macommande') return COMMANDE.maCommande();
    if (h[0] === 'petanque') return PETANQUE.campeur(h[1]);
    if (h[0] === 'mouette' && window.MouetteJeu) return window.MouetteJeu.afficher(h.slice(1));
    if (h[0] === 'ecrire') return MESSAGES.ecrire(h[1]);
    verifierFinSejour();
    ({ 'mises-a-jour': ecranMisesAJour, reseaux: ecranSocialCampeur, plan: ecranPlan, balades: ecranBalades, manger: ecranManger, infos: ecranInfos, contact: ecranContact, reserver: ecranReserver }[h[0]] || ecranAujourdhui)();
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
  // liaison Wi-Fi de l'accueil : les campeurs reçoivent réponses et mises à jour ; le personnel reçoit les messages
  if (!EST_PERSONNEL) MESSAGES.demarrer();
  // <personnel>
  // raccourcis de la mouette pour le personnel, selon les droits de la personne
  window.MOUETTE_OPTIONS = () => {
    if (!role() || !DROITS[role()]) return [];
    const l = [['messages', 'Messages des campeurs', 'messages'], ['reservations', 'Réservations', 'reservations'], ['arrivees', 'Arrivées du jour', 'arrivees'], ['caisse', 'Caisse', 'caisse'], ['commandes', 'Commandes', 'commandes'], ['evenements', 'Publier un événement', 'evenements'], ['evenements', 'Chasse au trésor', 'chasse'], ['petanque', 'Concours de pétanque', 'petanque'], ['plan', 'Modifier le plan', 'plan'], ['contenu', 'Infos et restaurants', 'infos'], ['reglages', 'Codes et sauvegarde', 'reglages']].filter((x) => peut(x[0])).map((x) => [x[1], '#gerant/' + x[2]]);
    return [['Mon travail', [['Accueil du personnel', '#gerant']].concat(l)]];
  };
  PERSONNEL.demarrer();
  // </personnel>

  // Fonctionnement sans réseau (seulement servi en http/https)
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register(EST_PERSONNEL ? 'sw-personnel.js' : 'sw.js', EST_PERSONNEL ? { scope: './personnel.html' } : undefined).catch(() => {});
  // l'appli du personnel garde aussi hors connexion le plan et la carte des environs (programme des campeurs, sans code du personnel)
  if (EST_PERSONNEL && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
