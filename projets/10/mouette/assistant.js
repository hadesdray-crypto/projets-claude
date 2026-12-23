// La mouette du camping : assistante sur toutes les pages. Elle habite dans le logo de l'en-tête.
// Réponses uniquement avec les vraies données de l'appli (autour.js, restos.js, equipements.js, donnees-demo.js, événements).
(function () {
  'use strict';
  const BASE = (document.currentScript && document.currentScript.src) ? document.currentScript.src : location.href;
  const CLE = 'camping10_mouette_assistant';
  const $ = (s, r = document) => r.querySelector(s);
  const echap = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- images de la vraie mouette du logo ----------
  const charger = (n) => { const i = new Image(); i.src = new URL(n + '.webp', BASE).href; return i; };
  const CORPS = charger('corps'), LOIN = charger('aile-loin'), PRES = charger('aile-pres');
  const FOND = new URL('logo-fond.webp', BASE).href;
  const PIV_LOIN = [352, 268], PIV_PRES = [488, 268];
  // dessine la mouette (repère 704 × 596) ; t = phase du battement, force = amplitude 0..1
  function dessin(ctx, t, force) {
    if (!CORPS.complete || !CORPS.naturalWidth) return;
    const a = Math.sin(t) * (force == null ? 1 : force);
    ctx.save(); ctx.translate(PIV_LOIN[0], PIV_LOIN[1]); ctx.rotate(a * 0.28); ctx.scale(1, 1 - Math.max(0, -a) * 0.35); ctx.translate(-PIV_LOIN[0], -PIV_LOIN[1]); ctx.drawImage(LOIN, 0, 0); ctx.restore();
    ctx.drawImage(CORPS, 0, 0);
    ctx.save(); ctx.translate(PIV_PRES[0], PIV_PRES[1]); ctx.rotate(-a * 0.32); ctx.scale(1, 1 - Math.max(0, a) * 0.3); ctx.translate(-PIV_PRES[0], -PIV_PRES[1]); ctx.drawImage(PRES, 0, 0); ctx.restore();
  }

  // ---------- réglages mémorisés ----------
  let reg = { voix: true, explications: true, presentee: false, fx: 0.8, fy: 0.72, vus: {} };
  try { Object.assign(reg, JSON.parse(localStorage.getItem(CLE)) || {}); } catch (e) { /* rien */ }
  if (!reg.vus || typeof reg.vus !== 'object') reg.vus = {};
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(reg)); } catch (e) { /* rien */ } };

  // ---------- voix ----------
  // Dans l'appli Android, la voix du navigateur n'existe pas : on passe par la voix du téléphone (pont AppCamping.parler, version 1.4).
  let voixFr = null;
  const pontVoix = () => { try { return window.AppCamping && typeof window.AppCamping.parler === 'function' ? window.AppCamping : null; } catch (e) { return null; } };
  const voixPossible = () => { const p = pontVoix(); if (p) { try { return p.voixPrete() !== 'non'; } catch (e) { return true; } } return !window.AppCamping && !!(window.speechSynthesis && window.SpeechSynthesisUtterance); };
  function choisirVoix() { try { voixFr = speechSynthesis.getVoices().find((x) => /^fr[-_]FR/i.test(x.lang)) || speechSynthesis.getVoices().find((x) => /^fr/i.test(x.lang)) || voixFr; } catch (e) { /* rien */ } }
  if (window.speechSynthesis) { choisirVoix(); try { speechSynthesis.addEventListener('voiceschanged', choisirVoix); } catch (e) { /* rien */ } }
  let enCours = null; // gardée en mémoire : sinon certains téléphones coupent la phrase
  function parler(txt, force) {
    if (!reg.voix && !force) return;
    const t = String(txt || '').replace(/\s+/g, ' ').trim(); if (!t) return;
    const p = pontVoix();
    if (p) { try { p.parler(t); } catch (e) { /* pas de voix */ } return; }
    try {
      if (!voixPossible()) return;
      const lancer = () => {
        const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; u.rate = 0.98; u.pitch = 1.15;
        if (!voixFr) choisirVoix(); if (voixFr) u.voice = voixFr;
        enCours = u; speechSynthesis.resume(); speechSynthesis.speak(u);
      };
      // Chrome sur Android perd la phrase si elle suit immédiatement une coupure
      clearTimeout(minuteurVoix);
      if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); minuteurVoix = setTimeout(lancer, 120); } else lancer();
    } catch (e) { /* pas de voix */ }
  }
  let minuteurVoix = 0;
  const taire = () => { clearTimeout(minuteurVoix); const p = pontVoix(); if (p) { try { p.taire(); } catch (e) { /* rien */ } return; } try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* rien */ } };

  // ---------- données de l'appli ----------
  const lireEtat = () => { try { return JSON.parse(localStorage.getItem('camping10')) || {}; } catch (e) { return {}; } };
  const deux = (n) => String(n).padStart(2, '0');
  const aujourdhui = () => { const d = new Date(); return d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate()); };
  const heureTexte = (h) => h ? h.replace(':', ' h ').replace(/ h 00$/, ' h') : '';
  const metres = (m) => m < 1000 ? (Math.round(m / 10) * 10) + ' m' : (m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' km';
  const piscineOuverte = () => (window.DEMO && window.DEMO.piscineOuverte) ? window.DEMO.piscineOuverte() : true;
  const LIENS_UTILES = () => [lien('Contact de l\'accueil', '#contact', true), lien('Le plan', 'plan.html'), lien('Infos pratiques', '#infos')];
  const sans = (h) => h.replace(/<[^>]+>/g, '');
  const rep1 = (t, liens) => ({ html: ligne(t), dire: t, liens: liens || LIENS_UTILES() });
  const info = (re) => { const I = (window.DEMO && window.DEMO.infos) || []; return I.find((i) => re.test(i.titre)); };

  // ---------- compréhension : mots-clés tolérants ----------
  const norm = (s) => String(s).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = []; for (let i = 0; i <= a.length; i++) { d[i] = [i]; } for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function motTouche(tokens, texte, kw) {
    if (kw.indexOf(' ') >= 0) return (' ' + texte + ' ').indexOf(' ' + kw + ' ') >= 0 || texte.indexOf(kw) >= 0;
    return tokens.some((t) => t === kw || (kw.length >= 4 && t.length >= 4 && (t.startsWith(kw) || kw.startsWith(t) && t.length >= kw.length - 1)) || (kw.length >= 5 && t.length >= 4 && lev(t, kw) <= (kw.length >= 8 ? 2 : 1)));
  }
  const URGENCE = ['urgence', 'urgences', 'medecin', 'docteur', 'secours', 'tempete', 'blesse', 'blessee', 'samu', 'pompier', 'pompiers', 'ambulance', 'accident', 'malaise', 'incendie'];
  const INTENTIONS = [
    ['salut', ['bonjour', 'salut', 'coucou', 'bonsoir', 'hello'], []],
    ['merci', ['merci'], ['super', 'genial']],
    ['qui', ['qui es tu', 'tu es qui', 'comment tu t appelles', 'ton nom', 'tu fais quoi'], ['aide', 'aider']],
    ['meteo', ['meteo', 'quel temps', 'pluie', 'pleuvoir', 'parapluie', 'soleil', 'nuageux', 'orage', 'temperature'], ['temps', 'chaud', 'froid', 'ciel', 'degres', 'vent']],
    ['programme', ['programme', 'ce soir', 'soiree', 'spectacle', 'animation', 'evenement', 'prevu', 'aujourd hui', 'aujourdhui', 'quoi de neuf'], ['demain', 'musique']],
    ['autour', ['balade', 'visite', 'sortie', 'activite', 'promenade', 'autour', 'que faire', 'quoi faire', 'a faire', 'ennuie', 'surf', 'plage', 'parc', 'marche', 'velo'], ['faire', 'voir', 'decouvrir', 'proche', 'pres']],
    ['boulangerie', ['boulangerie', 'baguette', 'croissant', 'viennoiserie', 'pain', 'boulanger'], ['gouter']],
    ['courses', ['courses', 'supermarche', 'epicerie', 'magasin', 'boucherie', 'lidl', 'super u', 'vival', 'biocoop', 'acheter'], ['manque']],
    ['pharmacie', ['pharmacie', 'medicament', 'pharmacien', 'doliprane'], ['malade', 'mal']],
    ['manger', ['manger', 'restaurant', 'resto', 'pizza', 'pizzas', 'creperie', 'crepe', 'crepes', 'dejeuner', 'diner', 'glace', 'glacier', 'burger', 'camion', 'bar', 'cafe', 'boire', 'apero'], ['faim', 'repas', 'midi', 'gouter']],
    ['laverie', ['laverie', 'lessive', 'laver', 'linge', 'seche linge', 'machine a laver'], ['machine', 'seche']],
    ['bebe', ['bebe', 'biberon', 'couche', 'couches', 'change', 'poussette'], ['nourrisson']],
    ['campingcar', ['camping car', 'camping cars', 'campingcar', 'vidange', 'caravane', 'van', 'fourgon'], ['eaux usees', 'eau potable']],
    ['sanitaires', ['sanitaire', 'sanitaires', 'toilette', 'toilettes', 'wc', 'douche', 'douches', 'lavabo', 'pmr', 'handicape', 'accessible'], ['salle de bain']],
    ['piscine', ['piscine', 'baignade', 'nager', 'pataugeoire', 'transat'], ['bain']],
    ['petanque', ['petanque', 'boule', 'boules', 'boulistes', 'concours', 'cochonnet'], []],
    ['wifi', ['wifi', 'wi fi', 'internet', 'connexion'], ['reseau']],
    ['animaux', ['chien', 'chat', 'animaux', 'animal'], []],
    ['paiement', ['payer', 'paiement', 'carte bancaire', 'cheque', 'cheques vacances', 'vacaf', 'especes'], ['argent']],
    ['plan', ['plan', 'emplacement', 'ou est', 'ou se trouve', 'trouver', 'chemin', 'se reperer', 'carte du camping', 'mon emplacement'], ['accueil', 'entree']],
    ['reserver', ['reserver', 'reservation', 'louer', 'location', 'mobil home', 'mobilhome', 'disponibilite', 'sejour'], ['tarif', 'prix', 'combien']],
    ['contact', ['contact', 'telephone', 'appeler', 'mail', 'courriel', 'joindre', 'parler a quelqu un', 'accueil'], ['numero', 'ouvert', 'horaires']],
    ['maj', ['mise a jour', 'mises a jour', 'mettre a jour', 'version', 'nouveaute', 'nouveautes'], ['actualiser']],
    ['jeu', ['jeu', 'jouer', 'petit de la mouette', 'sauver', 'sauve', 'ton petit', 'oeuf'], ['enfant', 'amuser']],
    ['rentre', ['rentre', 'rentrer', 'au revoir', 'va dormir', 'dispara', 'ferme'], ['chut']],
  ];
  // numéro d'emplacement : « A12 », « B5 », « P 3 », « p03r »… (« a » compte quand un nombre le suit, sauf « à 12 h » ou « il y a 12 jours »)
  const UNITES = ['h', 'heure', 'heures', 'ans', 'an', 'km', 'm', 'min', 'minutes', 'euros', 'eur', 'jours', 'jour', 'personnes', 'pers', 'nuits', 'nuit', 'metres'];
  function trouverCode(q, tokens) {
    const brut = String(q).toLowerCase();
    for (let i = 0; i < tokens.length; i++) {
      let m = tokens[i].match(/^([a-z]{1,2})(\d{1,3})([a-z]{0,3})$/);
      if (m && !UNITES.includes(m[3]) && !/^(y|en|au|de|le|la|un|ou|il|je|tu|on)$/.test(m[1])) return (m[1] + m[2] + m[3]).toUpperCase();
      if (/^[a-z]{1,2}$/.test(tokens[i]) && tokens[i + 1]) {
        m = tokens[i + 1].match(/^(\d{1,3})([a-z]{0,3})$/);
        if (!m || UNITES.includes(m[2]) || UNITES.includes(tokens[i + 2] || '') || /^(y|en|au|de|le|la|un|ou|il|je|tu|on)$/.test(tokens[i])) continue;
        if (tokens[i] === 'a' && /(^|\s)à\s*\d/.test(brut)) continue;
        return (tokens[i] + m[1] + m[2]).toUpperCase();
      }
    }
    return null;
  }
  function comprendre(q) {
    const texte = norm(q), tokens = texte.split(' ').filter(Boolean);
    if (tokens.some((t) => URGENCE.includes(t)) || /au secours/.test(texte)) return { id: 'urgence', texte, tokens };
    if (/(^| )(horaires?|ouverture|ouvert|ouverts|ferme)( |$)/.test(texte) && /(^| )(accueil|reception)( |$)/.test(texte)) return { id: 'horaires', texte, tokens };
    const code = trouverCode(q, tokens); if (code) return { id: 'emp', code, texte, tokens };
    let best = null, bs = 0;
    for (const [id, forts, faibles] of INTENTIONS) {
      let s = 0;
      forts.forEach((k) => { if (motTouche(tokens, texte, k)) s += 2; });
      faibles.forEach((k) => { if (motTouche(tokens, texte, k)) s += 1; });
      if (s > bs) { bs = s; best = id; }
    }
    // précisions : mêmes lieux, selon le mot dit
    return { id: bs ? best : 'inconnu', texte, tokens };
  }

  // ---------- réponses ----------
  const lien = (t, href, orange, externe) => ({ t, href, orange, externe });
  const ligne = (h) => `<p>${h}</p>`;
  const LIENS_PETANQUE = () => (window.PetanqueModule ? [lien('Ouvrir la pétanque', '#petanque')] : []);
  const textePlain = (h) => h.replace(/<li>/g, ' ').replace(/<\/(p|li)>/g, '. ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, 'et').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

  const CIEL = (c) => c === 0 ? 'grand soleil' : c <= 2 ? 'soleil avec quelques nuages' : c === 3 ? 'ciel couvert' : c <= 48 ? 'du brouillard' : c <= 57 ? 'de la bruine' : c <= 67 ? 'de la pluie' : c <= 77 ? 'de la neige' : c <= 82 ? 'des averses' : 'de l\'orage';
  async function repMeteo() {
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=46.6055&longitude=-1.8465&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Europe%2FParis&forecast_days=2', { signal: ctl.signal });
      clearTimeout(to);
      const j = await r.json(), cu = j.current, d = j.daily;
      const t = Math.round(cu.temperature_2m), mx = Math.round(d.temperature_2m_max[0]), p = d.precipitation_probability_max[0];
      let h = ligne(`Maintenant : <b>${echap(CIEL(cu.weather_code))}</b>, ${t} °C. Aujourd'hui, jusqu'à ${mx} °C.`);
      if (p >= 50) h += ligne('Prends un parapluie : il risque de pleuvoir.'); else if (p != null) h += ligne(`Risque de pluie : ${p} sur 100.`);
      h += `<p class="petit">Demain : ${echap(CIEL(d.weather_code[1]))}, de ${Math.round(d.temperature_2m_min[1])} à ${Math.round(d.temperature_2m_max[1])} °C. Météo du camping (Open-Meteo).</p>`;
      return { html: h, dire: `Maintenant, il y a ${CIEL(cu.weather_code)}, ${t} degrés. Aujourd'hui, jusqu'à ${mx} degrés.${p >= 50 ? ' Prends un parapluie.' : ''}`, liens: [] };
    } catch (e) {
      return { html: ligne('La météo n\'est pas disponible sans internet. Regarde le ciel par la fenêtre !'), dire: 'La météo n\'est pas disponible sans internet. Regarde le ciel par la fenêtre !', liens: [] };
    }
  }
  function repProgramme() {
    const E = lireEtat(), auj = aujourdhui();
    const tri = (a, b) => ((a.date || '') + (a.heure || '')).localeCompare((b.date || '') + (b.heure || ''));
    const jour = (E.evenements || []).filter((e) => e.date === auj).sort(tri);
    const suite = (E.evenements || []).filter((e) => e.date > auj).sort(tri).slice(0, 3);
    let h, d;
    if (jour.length) { h = ligne('<b>Aujourd\'hui</b>') + '<ul>' + jour.map((e) => `<li>${echap(heureTexte(e.heure))} : ${echap(e.titre)}</li>`).join('') + '</ul>'; d = 'Aujourd\'hui : ' + jour.map((e) => heureTexte(e.heure) + ', ' + e.titre).join('. '); }
    else if (suite.length) { h = ligne('Rien de prévu aujourd\'hui.'); d = 'Rien de prévu aujourd\'hui.'; }
    else { h = ligne('Rien de prévu pour l\'instant, demandez à l\'accueil.'); d = 'Rien de prévu pour l\'instant, demande à l\'accueil.'; }
    if (suite.length) h += '<p class="petit">Bientôt : ' + suite.map((e) => echap(e.titre)).join(', ') + '.</p>';
    return { html: h, dire: d, liens: [lien('Voir le programme', '#aujourdhui', true)].concat(jour.length || suite.length ? [] : [lien('Contact de l\'accueil', '#contact')]) };
  }
  function repAutour(q) {
    const A = window.AUTOUR; if (!A || !A.lieux) return rep1('Je n\'ai pas la liste des sorties sur cet appareil. Demande à l\'accueil.');
    const t = q.texte || '';
    const cat = /surf/.test(t) ? 'surf' : /plage|mer|baigner/.test(t) ? 'plage' : /marche/.test(t) ? 'marche' : /parc|jeux|attraction/.test(t) ? 'loisirs' : /nature|velo|rando/.test(t) ? 'nature' : /visite|patrimoine|histoire/.test(t) ? 'culture' : '';
    const dist = (l) => l.pied || l.auto || l.vol || 0;
    let L = A.lieux.slice().sort((a, b) => dist(a) - dist(b));
    if (cat) { const f = L.filter((l) => l.cat === cat); if (f.length) L = f; }
    L = L.slice(0, 4);
    const notePlage = cat === 'plage' ? ligne('Plage des Dunes : ' + ((window.DEMO && window.DEMO.plage) || '810 m à pied depuis l\'entrée (environ 11 min) ; le site du camping annonce 500 m') + '.') : '';
    const txt = (l) => l.pied ? `à ${metres(l.pied)} à pied` : l.auto ? `à ${metres(l.auto)} en voiture` : `à ${metres(l.vol)} à vol d'oiseau`;
    return { html: notePlage + ligne('<b>Du plus près au plus loin</b>') + '<ul>' + L.map((l) => `<li><b>${echap(l.nom)}</b>, ${txt(l)}</li>`).join('') + '</ul>', dire: (cat === 'plage' ? sans(notePlage) + ' ' : '') + 'Du plus près au plus loin : ' + L.map((l) => l.nom + ', ' + txt(l)).join('. '), liens: [lien('Voir toutes les balades', '#balades', true)] };
  }
  const TYPES = {
    manger: { types: ['Restaurant', 'Restauration rapide'], nom: 'pour manger' },
    pizza: { types: ['Restaurant', 'Restauration rapide'], filtre: (r) => r.cuisine === 'pizzas' || /pizz/i.test(r.nom), nom: 'pour une pizza' },
    creperie: { types: ['Restaurant', 'Restauration rapide'], filtre: (r) => /cr[êe]perie/i.test(r.cuisine + ' ' + r.nom), nom: 'pour une crêpe' },
    glace: { types: ['Glacier'], nom: 'pour une glace' },
    bar: { types: ['Bar', 'Café'], nom: 'pour boire un verre' },
    boulangerie: { types: ['Boulangerie'], nom: 'pour le pain' },
    courses: { types: ['Supermarché', 'Épicerie', 'Boucherie'], nom: 'pour les courses' },
    pharmacie: { types: ['Pharmacie'], nom: 'pharmacie' },
  };
  function repLieux(genre, q) {
    const R = window.RESTOS; if (!R) return rep1('Je n\'ai pas la liste des adresses sur cet appareil. Demande à l\'accueil.');
    const t = q.texte || '';
    let g = genre;
    if (genre === 'manger') g = /pizz/.test(t) ? 'pizza' : /crep/.test(t) ? 'creperie' : /glac/.test(t) ? 'glace' : /\bbar\b|cafe|boire|apero/.test(t) ? 'bar' : 'manger';
    const def = TYPES[g];
    let L = R.filter((r) => def.types.includes(r.type) && (!def.filtre || def.filtre(r))).sort((a, b) => a.vol - b.vol);
    const vus = new Set(); L = L.filter((r) => { const k = r.nom + r.type; if (vus.has(k)) return false; vus.add(k); return true; }).slice(0, 3);
    let h = '', d = '';
    if (L.length) {
      h += ligne(`<b>Les 3 plus proches (${def.nom})</b>`) + '<ul>' + L.map((r) => `<li><b>${echap(r.nom)}</b>, ${echap(r.type.toLowerCase())}, à ${metres(r.vol)} à vol d'oiseau</li>`).join('') + '</ul><p class="petit">Horaires à vérifier.</p>';
      d = 'Les plus proches : ' + L.map((r) => r.nom + ', à ' + metres(r.vol)).join('. ') + '. Horaires à vérifier.';
    } else { return rep1('Je n\'ai pas trouvé d\'adresse de ce genre dans l\'appli. Demande à l\'accueil.'); }
    const pain = info(/pain/i);
    if (g === 'boulangerie' || g === 'manger' || g === 'courses') { if (pain) { h += `<p>Au camping : dépôt de pain le matin. <small>Commande et heures à l'accueil.</small></p>`; d += ' Au camping, il y a un dépôt de pain le matin.'; } }
    const A = window.AUTOUR, liens = [];
    if (L[0] && A && A.depart) liens.push(lien('Itinéraire vers ' + L[0].nom, `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${A.depart[0]}%2C${A.depart[1]}%3B${L[0].lat}%2C${L[0].lon}`, true, true));
    liens.push(lien('Voir le plan', 'plan.html'));
    return { html: h, dire: d, liens };
  }
  // équipements : ce qui est vérifié et ce qui est à confirmer
  function repEquip(cles, titre, plus, liensPlan) {
    const E = window.EQUIP; if (!E) return rep1('Je n\'ai pas cette information. Demande à l\'accueil.');
    const g = {};
    for (const k in E.lieux) {
      const L = E.lieux[k];
      for (const [cle, lib] of E.liste) {
        if (!cles.includes(cle) || !L.items[cle]) continue;
        const it = L.items[cle], c = lib + '|' + it[0] + '|' + (it[1] === 'vérifié');
        (g[c] = g[c] || { lib, v: it[0], ok: it[1] === 'vérifié', lieux: [] }).lieux.push(L.nom);
      }
    }
    const ok = [], conf = [];
    Object.values(g).forEach((x) => (x.ok ? ok : conf).push(`${x.lib} : ${x.v === 'oui' ? 'oui' : 'non'} (${x.lieux.length > 2 ? x.lieux.length + ' endroits' : x.lieux.join(' et ')})`));
    let h = '', d = '';
    if (ok.length) { h += ligne('<b>Vérifié</b>') + '<ul>' + ok.map((x) => `<li>${echap(x)}</li>`).join('') + '</ul>'; d += 'Vérifié : ' + ok.join('. ') + '. '; }
    if (conf.length) { h += ligne('<b>À confirmer sur place</b>') + '<ul>' + conf.map((x) => `<li>${echap(x)}</li>`).join('') + '</ul>'; d += 'À confirmer sur place : ' + conf.join('. ') + '. '; }
    if (plus) { h += plus.html; d += plus.dire; }
    if (!ok.length && !conf.length && !plus) return rep1(`Pour ${titre}, l'information n'est pas encore dans l'appli. Demande à l'accueil.`);
    return { html: h, dire: d, liens: (liensPlan && liensPlan.length ? liensPlan : [lien('Voir sur le plan', 'plan.html', true)]).concat([lien('Contact de l\'accueil', '#contact')]) };
  }
  // recherche tolérante d'emplacement (la liste du plan est chargée seulement quand on en a besoin)
  function chargerPlan() {
    if (window.PLAN && window.PLAN_TROUVER) return Promise.resolve(true);
    return new Promise((ok) => { const sc = document.createElement('script'); sc.src = new URL('../plan-donnees.js', BASE).href; sc.onload = () => ok(!!window.PLAN_TROUVER); sc.onerror = () => ok(false); document.head.appendChild(sc); });
  }
  async function repEmplacement(code) {
    const pret = await chargerPlan();
    if (!pret) return rep1('Je n\'arrive pas à lire le plan pour le moment. Ouvre le plan et cherche ton numéro.', [lien('Ouvrir le plan', 'plan.html', true)]);
    const r = window.PLAN_TROUVER(code);
    if (!r.liste.length) return { html: ligne(`Je ne trouve pas l'emplacement <b>${echap(code)}</b> sur le plan. Vérifie le numéro (les numéros ressemblent à A12, B05 ou P38).`), dire: `Je ne trouve pas l'emplacement ${code} sur le plan. Vérifie le numéro.`, liens: [lien('Ouvrir le plan', 'plan.html', true), lien('Contact de l\'accueil', '#contact')] };
    const lienEmp = (n, o) => lien((o ? 'Voir ' : '') + n + (o ? ' sur le plan' : ''), 'plan.html?emp=' + encodeURIComponent(n), o);
    if (r.liste.length === 1 || r.exact) {
      const n = r.exact || r.liste[0], autres = r.liste.filter((x) => x !== n);
      return { html: ligne(`Voici l'emplacement <b>${echap(n)}</b> sur le plan.`) + (autres.length ? '<p class="petit">Autres numéros proches : ' + autres.map(echap).join(', ') + '.</p>' : ''), dire: `Voici l'emplacement ${n.replace(/(\D+)(\d+)/, '$1 $2')} sur le plan.`, liens: [lienEmp(n, true)].concat(autres.map((x) => lienEmp(x))) };
    }
    return { html: ligne(`Plusieurs emplacements correspondent à <b>${echap(code)}</b>. Choisis le bon :`), dire: `Plusieurs emplacements correspondent à ${code}. Choisis le bon.`, liens: r.liste.map((x) => lienEmp(x, true)) };
  }
  function repInfo(re, texteSecours, liens) {
    const i = info(re);
    if (!i) return rep1(texteSecours || 'Je n\'ai pas cette réponse dans l\'appli. Demande à l\'accueil.', liens);
    const t = i.texte;
    return { html: `<p><b>${echap(i.titre)}</b></p><p>${echap(t)}</p>`, dire: i.titre + '. ' + t, liens: liens || [lien('Toutes les infos', '#infos', true)] };
  }
  const INCONNU = { html: '<p>Je n\'ai pas la réponse à ça dans l\'appli. Demande à l\'accueil, ou regarde le plan et les infos pratiques.</p>', dire: 'Je n\'ai pas la réponse à ça dans l\'appli. Demande à l\'accueil, ou regarde le plan et les infos pratiques.', liens: LIENS_UTILES() };
  async function repondre(q) {
    const c = comprendre(q);
    switch (c.id) {
      case 'salut': return { html: ligne('Bonjour ! Je suis la mouette du camping. Touche une option.'), dire: 'Bonjour ! Je suis la mouette du camping. Touche une option.', liens: [] };
      case 'merci': return { html: ligne('Avec plaisir !'), dire: 'Avec plaisir !', liens: [] };
      case 'qui': return { html: ligne('Je suis la mouette du logo du camping. Je connais la météo, le programme, les balades, où manger, les sanitaires et plus encore.'), dire: 'Je suis la mouette du logo du camping. Je connais la météo, le programme, les balades, où manger, les sanitaires et plus encore.', liens: [] };
      case 'rentre': return { rentrer: true };
      case 'meteo': return repMeteo();
      case 'programme': return repProgramme();
      case 'autour': return repAutour(c);
      case 'boulangerie': case 'courses': case 'pharmacie': case 'manger': return repLieux(c.id, c);
      case 'sanitaires': {
        const t = c.texte || '';
        const douche = /douche/.test(t) ? { html: ligne('<b>Douches</b> : l\'appli ne les indique pas encore avec certitude. Demande à l\'accueil.'), dire: 'Douches : l\'appli ne les indique pas encore avec certitude. Demande à l\'accueil.' } : null;
        return repEquip(['wc', 'douches', 'lavabos', 'pmr', 'chauffage', 'points_eau'], 'les sanitaires', douche, [lien('Voir les sanitaires sur le plan', 'plan.html?lieu=central', true), lien('Sanitaires près de l\'accueil', 'plan.html?lieu=est'), lien('Refuge (sanitaires)', 'plan.html?lieu=refuge')]);
      }
      case 'laverie': return repEquip(['laverie', 'sechage', 'linge', 'vaisselle'], 'la laverie', null, [lien('Voir la laverie sur le plan', 'plan.html?lieu=central', true)]);
      case 'horaires': {
        const h = ((window.EQUIP || {}).autres || []).find((x) => /Horaires de l.accueil/i.test(x[0]));
        if (!h) return rep1('Les horaires de l\'accueil ne sont pas dans l\'appli. Demande à l\'accueil.');
        const t = `Horaires de l'accueil : ${h[1].replace(/\.$/, '')}. ${h[2] === 'vérifié' ? '' : 'À confirmer : ces horaires ne figurent pas sur le site officiel du camping.'}`;
        return { html: ligne(echap(t)), dire: t, liens: [lien('Contact de l\'accueil', '#contact', true)] };
      }
      case 'urgence': {
        const ph = (window.RESTOS || []).filter((r) => r.type === 'Pharmacie').sort((a, b) => a.vol - b.vol)[0];
        const t1 = 'En cas d\'urgence : 15 Samu, 18 pompiers, 112 urgence européenne, 114 par message pour les personnes sourdes ou malentendantes.';
        const t2 = 'Préviens aussi l\'accueil du camping.';
        const t3 = ph ? `Pharmacie la plus proche : ${ph.nom}, à ${metres(ph.vol)} à vol d'oiseau.` : '';
        return { html: `<p><b>En cas d'urgence</b></p><ul><li><b>15</b> : Samu</li><li><b>18</b> : pompiers</li><li><b>112</b> : urgence européenne</li><li><b>114</b> : par message, pour les personnes sourdes ou malentendantes</li></ul>${ligne(t2)}${t3 ? ligne(echap(t3)) : ''}`, dire: t1 + ' ' + t2 + ' ' + t3, liens: [lien('Appeler le 15', 'tel:15', true, true), lien('Appeler le 18', 'tel:18', true, true), lien('Appeler le 112', 'tel:112', true, true), lien('Contact de l\'accueil', '#contact')] };
      }
      case 'bebe': return repEquip(['bebe'], 'le bébé');
      case 'campingcar': {
        const au = ((window.EQUIP || {}).autres || []).find((x) => /Camping-cars/i.test(x[0]));
        return repEquip(['vidange', 'eaux_usees', 'eau_cc'], 'les camping-cars', au ? { html: `<p>${echap(au[1])} <small>(${echap(au[2])})</small></p>`, dire: au[1] } : null);
      }
      case 'piscine': {
        const r = repInfo(/piscine/i, null, [lien('Voir la piscine en photo', '#infos', true)]);
        if (piscineOuverte()) return r;
        const t = 'Piscine fermée, réouverture le 1er avril.';
        return { html: `<p><b>${t}</b></p>` + r.html, dire: t + ' ' + r.dire, liens: r.liens };
      }
      case 'wifi': return repInfo(/wi-?fi/i);
      case 'animaux': return repInfo(/animaux/i);
      case 'paiement': return repInfo(/paiement/i);
      case 'petanque': {
        const i = info(/p[ée]tanque/i), liens = LIENS_PETANQUE();
        return { html: `<p>${echap(i ? i.texte : 'Terrain de pétanque : demande à l\'accueil.')}</p>`, dire: i ? i.texte : 'Demande à l\'accueil pour la pétanque.', liens: liens.length ? liens : [lien('Toutes les infos', '#infos')] };
      }
      case 'emp': return repEmplacement(c.code);
      case 'plan': return { html: ligne('Sur le plan, tu trouves ton emplacement, l\'accueil, les sanitaires et la piscine. Cherche ton numéro, comme P38.'), dire: 'Sur le plan, tu trouves ton emplacement, l\'accueil, les sanitaires et la piscine. Cherche ton numéro, comme P 38.', liens: [lien('Ouvrir le plan', 'plan.html', true)] };
      case 'reserver': {
        const l = window.DEMO && window.DEMO.lienReserver;
        return { html: ligne(l ? 'Tu peux réserver un séjour en ligne, ou à l\'accueil.' : 'Réservation à l\'accueil du camping.'), dire: l ? 'Tu peux réserver un séjour en ligne, ou à l\'accueil.' : 'Réservation à l\'accueil du camping.', liens: [lien('Réserver', '#reserver', true)] };
      }
      case 'contact': return { html: ligne('Pour joindre l\'accueil du camping, ouvre la page Contact.'), dire: 'Pour joindre l\'accueil du camping, ouvre la page Contact.', liens: [lien('Contact', '#contact', true)] };
      case 'maj': return { html: ligne('Tu peux vérifier si l\'appli est à jour, directement dedans.'), dire: 'Tu peux vérifier si l\'appli est à jour, directement dedans.', liens: [lien('Mises à jour', '#mises-a-jour', true)] };
      case 'jeu': return { html: ligne('J\'ai perdu mon petit ! Tu veux m\'aider à le retrouver ? C\'est un jeu pour les enfants.'), dire: 'J\'ai perdu mon petit ! Tu veux m\'aider à le retrouver ?', liens: [lien('Sauver le petit de la mouette', '#mouette', true)] };
      default: return INCONNU;
    }
  }

  // ---------- explications des écrans (une seule fois par écran) ----------
  const EXPLIC = {
    aujourdhui: 'Ici, tu vois ce qui se passe aujourd\'hui au camping : les horaires et le programme.',
    plan: 'Ici, le plan du camping. Tu peux y trouver ton emplacement.',
    petanque: 'Ici, la pétanque : les concours, les équipes et les scores.',
    balades: 'Ici, ce qu\'il y a à faire autour du camping, du plus près au plus loin.',
    infos: 'Ici, toutes les infos pratiques : piscine, pain, laverie, Wi-Fi, paiements.',
    cartes: 'Ici, toutes les cartes : le camping, la plage, les environs, la marée et la vue en relief.',
    surf: 'Ici, tout pour surfer : les vagues, le vent et la marée des 16 prochains jours.',
    reseaux: 'Ici, tu retrouves le camping sur les réseaux sociaux.',
    'mises-a-jour': 'Ici, tu peux mettre l\'appli à jour.',
    contact: 'Ici, pour joindre l\'accueil du camping.',
    reserver: 'Ici, pour réserver un séjour au camping.',
    macommande: 'Ici, tu suis ta commande.',
    gerant: 'Ici, c\'est la partie réservée au gérant du camping.',
  };
  const route = () => (location.hash || '#aujourdhui').slice(1).split('/')[0];
  const ROUTES_SILENCE = ['chasse', 'bienvenue', 'ecran-commandes', 'ecran-petanque', 'commande', 'mouette'];

  // ---------- la mouette à l'écran ----------
  let couche, oiseau, ctx, bulle, logo, etat = 'logo', anim = null, phase = 0, pos = { x: 0, y: 0, s: 1, r: 0 }, bulleMode = null, derniereReponse = null;
  let rafId = 0, logoSrc = '', scrollRef = 0, tFin = 0, tNav = 0;
  const echelle = () => Math.max(0.5, Math.min(0.72, innerWidth / 600));
  function logoRect() {
    logo = $('.nom-camping img.logo') || $('img.logo');
    if (!logo) return null;
    const r = logo.getBoundingClientRect(); return r.width ? r : null;
  }
  function posLogo() {
    const r = logoRect();
    if (!r) return { x: 12, y: 8, s: 0.25, r: 0 };
    const s = (r.width - 4) / 176, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return { x: cx - 88, y: cy - 74.5, s, r: 0 };
  }
  // position choisie à la main (appui long) ou mémorisée
  function reposDepuisReg() {
    const s = echelle(), W = innerWidth, H = innerHeight;
    const cx = Math.max(88 * s + 6, Math.min(W - 88 * s - 6, reg.fx * W)), cy = Math.max(75 * s + 70, Math.min(H - 75 * s - 80, reg.fy * H));
    return { x: cx - 88, y: cy - 74.5, s, r: 0 };
  }
  let repos = null, manuel = false, libre = true;
  const posRepos = () => repos || reposDepuisReg();
  // éléments sur lesquels la mouette ne doit jamais se poser : boutons, tuiles, images, lignes de texte
  function bloqueurs() {
    const W = innerWidth, H = innerHeight, R = [];
    const vis = (r) => r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;
    document.querySelectorAll('main a, main button, main input, main select, main textarea, main img, main canvas, main summary, main .vignette, main svg, .entete a, .entete img, .barre-basse, .feuille-dedans').forEach((e) => {
      if (couche && couche.contains(e)) return; if (e.closest('.hero-diapo')) return; /* photo de fond de l'accueil : pas un obstacle */ const r = e.getBoundingClientRect(); if (vis(r)) R.push(r);
    });
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() && n.parentElement && !n.parentElement.closest('#mouette-couche, script, style, noscript, [hidden]')) ? 1 : 2 });
    const rg = document.createRange();
    while (tw.nextNode()) { rg.selectNodeContents(tw.currentNode); const l = rg.getClientRects(); for (let i = 0; i < l.length; i++) if (vis(l[i])) R.push(l[i]); }
    return R;
  }
  // cherche la zone libre la plus proche de la place préférée ; sinon, la moins gênante
  function calculerRepos() {
    const W = innerWidth, H = innerHeight, R = bloqueurs(), pref = reposDepuisReg();
    let meilleur = null;
    [1, 0.8, 0.65].forEach((k) => {
      const s = echelle() * k, w = 176 * s + 18, h = 149 * s + 18;
      for (let y = 4; y <= H - h - 4; y += 20) for (let x = 4; x <= W - w - 4; x += 20) {
        let a = 0; for (let i = 0; i < R.length; i++) { const r = R[i], ox = Math.min(x + w, r.right) - Math.max(x, r.left), oy = Math.min(y + h, r.bottom) - Math.max(y, r.top); if (ox > 0 && oy > 0) a += ox * oy; }
        const d = Math.hypot(x + w / 2 - (pref.x + 88), y + h / 2 - (pref.y + 74.5));
        const sc = (a > 0 ? 1e6 + a * 50 : 0) + d - (k === 1 ? 0 : -400);
        if (!meilleur || sc < meilleur.sc) meilleur = { sc, a, s, x: x + w / 2 - 88, y: y + h / 2 - 74.5 };
      }
    });
    if (!meilleur) return { pos: pref, libre: false };
    return { pos: { x: meilleur.x, y: meilleur.y, s: meilleur.s, r: 0 }, libre: meilleur.a === 0 };
  }
  // après un changement d'écran : la mouette se déplace vers une zone libre, ou se range dans le logo s'il n'y en a pas
  let minuteurVerif = 0;
  function verifierPlace(delai) {
    clearTimeout(minuteurVerif);
    minuteurVerif = setTimeout(() => {
      if (etat !== 'sortie' || tenue || manuel || anim) return;
      const c = calculerRepos(); libre = c.libre;
      if (!c.libre && (!bulle || bulle.hidden)) return rentrer();
      const p = c.pos, q = posRepos();
      if (Math.abs(p.x - q.x) > 2 || Math.abs(p.y - q.y) > 2 || Math.abs(p.s - q.s) > .01) { repos = p; voler({ ...pos }, posRepos, 700); if (bulle && !bulle.hidden) placerBulle(); }
    }, delai == null ? 350 : delai);
  }
  const lisse = (u) => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  function placerOiseau() { oiseau.style.transform = `translate(${pos.x}px, ${pos.y}px) rotate(${pos.r}rad) scale(${pos.s})`; }
  function voler(de, versF, duree, fin) {
    const t0 = performance.now();
    anim = (t) => {
      const v = versF(), u = Math.min(1, (t - t0) / duree), e = lisse(u);
      pos = { x: de.x + (v.x - de.x) * e, y: de.y + (v.y - de.y) * e - Math.sin(u * Math.PI) * 50, s: de.s + (v.s - de.s) * e, r: (v.x > de.x ? -0.12 : 0.12) * Math.sin(u * Math.PI) };
      placerOiseau();
      if (u >= 1) { anim = null; fin && fin(); }
    };
  }
  function boucle(t) {
    rafId = requestAnimationFrame(boucle);
    if (etat === 'logo' || document.hidden) return;
    phase += etat === 'vol' ? 0.3 : 0.07;
    if (anim) anim(t);
    else if (etat === 'sortie' && !tenue) {
      const r = posRepos(); pos = { x: r.x + Math.sin(t / 1300) * 6, y: r.y + Math.sin(t / 900) * 5, s: r.s, r: Math.sin(t / 1100) * 0.04 }; placerOiseau();
    }
    ctx.setTransform(0.5, 0, 0, 0.5, 0, 0); ctx.clearRect(0, 0, 704, 596);
    dessin(ctx, phase, etat === 'vol' ? 1 : 0.3);
  }

  function placerBulle() {
    if (!bulle || bulle.hidden) return;
    const W = innerWidth, H = innerHeight, bw = Math.min(340, W - 24), r = posRepos(), marge = 10;
    const hautO = r.y + 74.5 * (1 - r.s), basO = r.y + 74.5 * (1 + r.s), cx = r.x + 88;
    bulle.style.width = bw + 'px';
    bulle.style.left = Math.max(12, Math.min(W - bw - 12, cx - bw / 2)) + 'px';
    const haut = hautO - 6 - marge, bas = H - basO - 6 - marge;
    if (Math.max(haut, bas) < 230) { bulle.style.bottom = 'auto'; bulle.style.top = marge + 'px'; bulle.style.maxHeight = (H - 2 * marge) + 'px'; }
    else if (haut >= bas) { bulle.style.top = 'auto'; bulle.style.bottom = (H - hautO + 6) + 'px'; bulle.style.maxHeight = haut + 'px'; }
    else { bulle.style.bottom = 'auto'; bulle.style.top = (basO + 6) + 'px'; bulle.style.maxHeight = bas + 'px'; }
  }
  // options à ouvrir : [titre du groupe, [[nom, question comprise par repondre(), ou lien direct]]]
  // (l'appli du personnel ajoute ses propres raccourcis avec window.MOUETTE_OPTIONS)
  const OPTIONS = [
    ['Aujourd\'hui', [['Météo', 'meteo'], ['Programme', 'programme'], ['Surf : vagues et vent', '#surf']]],
    ['Manger et courses', [['Restaurants', 'restaurant'], ['Pizza', 'pizza'], ['Crêperie', 'creperie'], ['Glaces', 'glace'], ['Bar et café', 'bar'], ['Pain', 'boulangerie'], ['Courses', 'supermarche'], ['Pharmacie', 'pharmacie']]],
    ['Dans le camping', [['Toutes les cartes', '#cartes'], ['Plan', 'plan.html'], ['Sanitaires', 'sanitaires'], ['Laverie', 'laverie'], ['Piscine', 'piscine'], ['Wi-Fi', 'wifi'], ['Pétanque', 'petanque'], ['Bébé', 'bebe'], ['Camping-car', 'camping car'], ['Animaux', 'animaux'], ['Paiements', 'paiement']]],
    ['Sortir autour', [['Au plus près', 'balade'], ['Plages', 'plage'], ['Marchés', 'marche'], ['Visites', 'visite'], ['Chasse au trésor', '#chasse']]],
    ['Accueil et séjour', [['Horaires de l\'accueil', 'horaires accueil'], ['Contact', '#contact'], ['Écrire au camping', '#ecrire'], ['Réserver', '#reserver'], ['Mises à jour', '#mises-a-jour']]],
  ];
  let groupeOuvert = '';
  function menuOptions() {
    let plus = []; try { plus = (window.MOUETTE_OPTIONS && window.MOUETTE_OPTIONS()) || []; } catch (e) { /* pas de raccourcis */ }
    const bouton = ([t, q]) => /^#|\.html/.test(q) ? `<a class="mb-lien" href="${echap(q)}">${echap(t)}</a>` : `<button type="button" data-q="${echap(q)}">${echap(t)}</button>`;
    return '<div class="mb-options">' + plus.concat(OPTIONS).map(([t, l]) => `<details${t === groupeOuvert ? ' open' : ''} data-groupe="${echap(t)}"><summary>${echap(t)}</summary><div class="mb-rangee mb-puces">${l.map(bouton).join('')}</div></details>`).join('') + '<button type="button" class="mb-urgence" data-q="urgence">Urgence</button></div>';
  }
  function montrer(html, liens, dire, opts) {
    opts = opts || {};
    bulleMode = opts.mode || 'rep';
    const L = (liens || []).map((l) => `<a class="mb-lien${l.orange ? ' orange' : ''}" href="${echap(l.href)}"${l.externe ? ' target="_blank" rel="noopener"' : ''}>${echap(l.t)}</a>`).join('');
    bulle.innerHTML = `<div class="mb-texte" aria-live="polite">${html}</div>${L ? `<div class="mb-rangee">${L}</div>` : ''}` +
      (opts.court ? `<div class="mb-rangee"><button type="button" id="mb-ok">Compris</button><button type="button" class="clair" id="mb-options">Voir les options</button></div>` :
        `${opts.menu ? menuOptions() : '<div class="mb-rangee"><button type="button" id="mb-options">Toutes les options</button></div>'}
        <div class="mb-rangee"><button type="button" class="clair" id="mb-regl">Réglages</button><button type="button" class="clair" id="mb-jeu">Mon petit</button><button type="button" id="mb-rentre">Rentre</button></div>`);
    bulle.hidden = false; placerBulle();
    brancherBulle();
    if (dire) parler(dire);
    bulle.scrollTop = 0;
  }
  function brancherBulle() {
    bulle.querySelectorAll('a.mb-lien').forEach((a) => a.addEventListener('click', () => { if (!a.target) { bulle.hidden = true; taire(); } }));
    const ok = $('#mb-ok', bulle); if (ok) ok.onclick = () => { bulle.hidden = true; taire(); verifierPlace(80); };
    const op = $('#mb-options', bulle); if (op) op.onclick = () => accueil(true);
    bulle.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => poser(b.dataset.q); });
    // un seul groupe ouvert à la fois
    bulle.querySelectorAll('.mb-options details').forEach((d) => d.addEventListener('toggle', () => {
      if (d.open) { groupeOuvert = d.dataset.groupe; bulle.querySelectorAll('.mb-options details[open]').forEach((x) => { if (x !== d) x.open = false; }); d.scrollIntoView({ block: 'nearest' }); }
      else if (groupeOuvert === d.dataset.groupe) groupeOuvert = '';
    }));
    const re = $('#mb-rentre', bulle);
    if (re) { re.onclick = rentrer; $('#mb-regl', bulle).onclick = reglages; $('#mb-jeu', bulle).onclick = () => { location.hash = '#mouette'; bulle.hidden = true; taire(); }; }
  }
  function accueil(retour) {
    const t = retour === true ? 'Touche ce qui t\'intéresse.' : 'Bonjour ! Je suis la mouette du camping. Touche ce qui t\'intéresse.';
    montrer(ligne(t), [], retour === true ? null : t, { menu: true });
  }
  async function poser(q) {
    montrer(ligne('<i>Je cherche…</i>'), [], null);
    let r;
    try { r = await repondre(q); } catch (e) { r = INCONNU; }
    if (r.rentrer) return rentrer();
    derniereReponse = r;
    montrer(r.html, r.liens, r.dire);
  }
  function reglages() {
    bulleMode = 'regl';
    bulle.innerHTML = `<div class="mb-texte"><p><b>Réglages de la mouette</b></p></div><div class="mb-regl">
      ${voixPossible() ? `<label><input type="checkbox" id="r-voix" ${reg.voix ? 'checked' : ''}> La mouette parle à voix haute</label>
      <button type="button" class="clair" id="r-essai">Écouter la voix</button>` : '<p>La voix n\'est pas disponible ici. ' + (window.AppCamping ? 'Installe la nouvelle version de l\'appli Android (menu, Mises à jour).' : 'Ce navigateur n\'a pas de voix.') + '</p>'}
      <label><input type="checkbox" id="r-expl" ${reg.explications ? 'checked' : ''}> La mouette m'explique les écrans</label></div>
      <div class="mb-rangee"><button type="button" id="r-ok">Fermer les réglages</button></div>`;
    const es = $('#r-essai', bulle); if (es) es.onclick = () => parler('Bonjour ! Je suis la mouette du camping. Tu m\'entends bien ?', true);
    const rv = $('#r-voix', bulle); if (rv) rv.onchange = (e) => { reg.voix = e.target.checked; if (!reg.voix) taire(); sauver(); };
    $('#r-expl', bulle).onchange = (e) => { reg.explications = e.target.checked; sauver(); };
    $('#r-ok', bulle).onclick = () => accueil(true);
    placerBulle();
  }

  // ---------- sortie / retour ----------
  function monter() {
    if (couche) return;
    couche = document.createElement('div'); couche.id = 'mouette-couche';
    oiseau = document.createElement('canvas'); oiseau.id = 'mouette-oiseau'; oiseau.width = 352; oiseau.height = 298; oiseau.hidden = true; oiseau.setAttribute('role', 'button'); oiseau.setAttribute('aria-label', 'La mouette. Touche-la pour voir les options, garde le doigt appuyé pour la déplacer.');
    bulle = document.createElement('div'); bulle.id = 'mouette-bulle'; bulle.hidden = true; bulle.setAttribute('role', 'dialog'); bulle.setAttribute('aria-label', 'La mouette parle');
    couche.appendChild(oiseau); couche.appendChild(bulle); document.body.appendChild(couche);
    ctx = oiseau.getContext('2d');
    brancherDeplacement();
    window.addEventListener('resize', () => { if (etat === 'sortie') { placerBulle(); verifierPlace(250); } });
    // quand on fait défiler la page, la mouette se range dans le logo (sauf si elle parle)
    window.addEventListener('scroll', () => {
      if (etat !== 'sortie' || tenue || !bulle.hidden || performance.now() - tFin < 900 || performance.now() - tNav < 900) return;
      if (Math.abs(window.scrollY - scrollRef) > 6) rentrer();
    }, { passive: true });
    const zone = document.getElementById('ecran');
    if (zone && window.MutationObserver) new MutationObserver(() => { tNav = performance.now(); scrollRef = window.scrollY; verifierPlace(500); }).observe(zone, { childList: true });
    rafId = requestAnimationFrame(boucle);
  }
  function sortir(cb) {
    if (etat !== 'logo') return;
    monter();
    const L = $('.nom-camping img.logo'); if (L) { logoSrc = logoSrc || L.getAttribute('src'); L.src = FOND; }
    etat = 'vol'; oiseau.hidden = false; pos = posLogo(); placerOiseau();
    const c = calculerRepos(); repos = c.pos; libre = c.libre; manuel = false;
    voler(posLogo(), posRepos, 1300, () => { etat = 'sortie'; scrollRef = window.scrollY; tFin = performance.now(); cb ? cb() : accueil(); });
  }
  function rentrer() {
    if (etat !== 'sortie') return;
    bulle.hidden = true; taire(); etat = 'vol'; manuel = false;
    voler({ ...pos }, posLogo, 1100, () => {
      etat = 'logo'; oiseau.hidden = true; repos = null;
      const L = $('.nom-camping img.logo'); if (L && logoSrc) L.src = logoSrc;
    });
  }
  // appui long : déplacer ; appui court : options
  let tenue = false;
  function brancherDeplacement() {
    let t0 = 0, minuteur = 0, dx = 0, dy = 0, x0 = 0, y0 = 0, actif = false, bouge = false;
    oiseau.addEventListener('pointerdown', (e) => {
      if (etat !== 'sortie') return;
      if (e.pointerType === 'mouse') e.preventDefault();
      actif = true; bouge = false; x0 = e.clientX; y0 = e.clientY; t0 = performance.now();
      try { oiseau.setPointerCapture(e.pointerId); } catch (x) { /* rien */ }
      minuteur = setTimeout(() => { if (!actif) return; tenue = true; oiseau.classList.add('prise'); bulle.hidden = true; taire(); try { navigator.vibrate && navigator.vibrate(30); } catch (x) { /* rien */ } manuel = true; dx = x0 - (pos.x + 88); dy = y0 - (pos.y + 74.5); repos = null; }, 450);
    });
    oiseau.addEventListener('pointermove', (e) => {
      if (!actif) return;
      if (!tenue) { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 12) { bouge = true; clearTimeout(minuteur); } return; }
      const s = echelle(), cx = e.clientX - dx, cy = e.clientY - dy;
      reg.fx = Math.max(88 * s / innerWidth, Math.min(1 - 88 * s / innerWidth, cx / innerWidth)); reg.fy = Math.max(0.12, Math.min(0.88, cy / innerHeight));
      const r = reposDepuisReg(); repos = r; pos = { x: r.x, y: r.y, s: r.s, r: 0 }; placerOiseau();
    });
    const fin = () => {
      if (!actif) return; actif = false; clearTimeout(minuteur);
      if (tenue) { tenue = false; oiseau.classList.remove('prise'); sauver(); parler('Je reste ici.'); montrer(ligne('Je reste ici ! Tu peux me déplacer quand tu veux, en gardant le doigt appuyé sur moi.'), [], null, { court: true }); }
      else if (!bouge && performance.now() - t0 < 450 && etat === 'sortie') { if (!bulle.hidden && bulleMode !== 'rep') { bulle.hidden = true; taire(); verifierPlace(80); } else accueil(); }
    };
    oiseau.addEventListener('pointerup', fin); oiseau.addEventListener('pointercancel', fin);
    oiseau.addEventListener('contextmenu', (e) => e.preventDefault());
    oiseau.addEventListener('dragstart', (e) => e.preventDefault());
    oiseau.addEventListener('keydown', (e) => { if (e.key === 'Enter') accueil(); });
  }

  // explication de l'écran, une seule fois par écran
  function expliquer() {
    const r = route();
    if (etat !== 'sortie' || !reg.explications || reg.vus[r] || !EXPLIC[r] || ROUTES_SILENCE.includes(r)) return;
    reg.vus[r] = 1; sauver();
    montrer(ligne(echap(EXPLIC[r])), [], EXPLIC[r], { court: true, mode: 'expl' });
  }
  function expliquerCetEcran() { const r = route(); const t = EXPLIC[r] || 'Je n\'ai pas d\'explication pour cet écran. Demande à l\'accueil.'; montrer(ligne(echap(t)), EXPLIC[r] ? [] : LIENS_UTILES(), t); }

  function demarrer() {
    const L = $('.nom-camping img.logo') || $('img.logo');
    if (L) {
      L.classList.add('mouette-logo'); L.setAttribute('role', 'button'); L.setAttribute('tabindex', '0'); L.setAttribute('aria-label', 'Appeler la mouette');
      document.addEventListener('click', (e) => { if (e.target === L || (e.target.closest && e.target.closest('img.logo') === L)) { e.preventDefault(); e.stopPropagation(); if (etat === 'logo') sortir(); else if (etat === 'sortie') { accueil(); } } }, true);
      L.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (etat === 'logo') sortir(); } });
    }
    window.addEventListener('hashchange', () => setTimeout(expliquer, 350));
    // toute première ouverture : elle sort une fois pour se présenter
    if (!reg.presentee && !ROUTES_SILENCE.includes(route()) && !/^(gerant)/.test(route())) {
      setTimeout(() => {
        if (etat !== 'logo') return;
        reg.presentee = true; reg.vus[route()] = 1; sauver();
        const t = 'Bonjour ! Je suis la mouette du camping. Touche une option et je te réponds.';
        sortir(() => montrer(ligne(t) + ligne('Les enfants peuvent m\'aider : j\'ai perdu mon petit !'), [lien('Sauver le petit de la mouette', '#mouette', true)], t + ' Les enfants peuvent m\'aider : j\'ai perdu mon petit !', { menu: true }));
      }, 1800);
    }
  }
  window.Mouette = { dessin, parler, taire, voixPossible, reglages: () => reg, sauverReglages: sauver, sortir, rentrer, etat: () => etat, poser, charge: () => CORPS.complete, FOND, expliquerCetEcran };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
