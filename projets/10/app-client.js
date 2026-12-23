// Fichier fabriqué par outils/fabriquer-client.py à partir de app.js : ne pas le modifier à la main.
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
    return e;
  }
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

  function telecharger(nom, contenu, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(contenu instanceof Blob ? contenu : new Blob([contenu], { type })); a.download = nom;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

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
  const PETANQUE = window.PetanqueModule(API_PETANQUE);


  // ---------- mises à jour (dans l'appli, sans rien retélécharger) ----------
  // Clés localStorage UTILISÉES (ne jamais effacer) : 'camping10' (toutes les données), 'camping10_depart', 'camping10_vendeur', 'camping10_maj_plus_tard', 'camping10_mouette' (jeu de la mouette : une partie par enfant), 'camping10_mouette_assistant' (réglages et position de la mouette), 'camping10_relais' (adresse du relais), 'camping10_relais_attente' (messages gardés en attente d'envoi), 'camping10_relais_seq' (position de lecture), 'camping10_relais_appareil' (identifiant anonyme de l'appareil), 'camping10_messages' (messages envoyés au camping et réponses), 'camping10_meteo' (dernière relève de la météo, du vent et de la mer), 'camping10_meteo_affichage' (bande, cadran ou carte), 'camping10_meteo_hist' (vent prévu et mesuré, 30 jours au plus).
  // Clés OBSOLÈTES : seules celles listées ici sont effacées. Ajouter ici les clés d'anciennes versions quand on en abandonne une.
  const CLES_OBSOLETES = [];
  // Clés PROTÉGÉES : jamais effacées par une mise à jour, même si quelqu'un les ajoutait par erreur à CLES_OBSOLETES.
  const CLES_PROTEGEES = ['camping10', 'camping10_depart', 'camping10_vendeur', 'camping10_maj_plus_tard', 'camping10_mouette', 'camping10_mouette_assistant', 'camping10_relais', 'camping10_relais_attente', 'camping10_relais_seq', 'camping10_relais_appareil', 'camping10_messages', 'camping10_meteo', 'camping10_meteo_affichage', 'camping10_meteo_hist', 'camping10_surf', 'camping10_surf_choix', 'camping10_chasses', 'camping10_sejour'];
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
    document.body.classList.remove('en-jeu');
    if (h[0] === 'plan') { location.replace('plan.html'); return; }
    COMMANDE.nettoyer(); PETANQUE.nettoyer(); CHASSE.nettoyer(); ARRIVEE.nettoyer();
    document.querySelectorAll('.menu-large a').forEach((a) => a.classList.toggle('actif', a.getAttribute('href') === '#' + h[0]));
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

  // Fonctionnement sans réseau (seulement servi en http/https)
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register(EST_PERSONNEL ? 'sw-personnel.js' : 'sw.js', EST_PERSONNEL ? { scope: './personnel.html' } : undefined).catch(() => {});
  // l'appli du personnel garde aussi hors connexion le plan et la carte des environs (programme des campeurs, sans code du personnel)
  if (EST_PERSONNEL && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
