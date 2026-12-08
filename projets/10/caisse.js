// Caisse du camping : produits, panier, encaissement, tickets chaînés, clôtures, chiffres, commandes prêtes.
// Chargé avant app.js. app.js appelle window.CaisseMigrer(etat) puis window.CaisseModule(api).
(function () {
  'use strict';
  const MOYENS = { especes: 'Espèces', carte: 'Carte', cheque: 'Chèque', cv: 'Chèques-vacances', tr: 'Titres-restaurant', note: "Note d'un emplacement" };
  const TAUX = [[10, '10 %'], [5.5, '5,5 %'], [20, '20 %'], [0, '0 % (non assujetti)']];
  const ETATS = { prepa: 'En préparation', bientot: 'Bientôt prête', prete: 'Prête', remise: 'Remise au client', annulee: 'Annulée' };
  const DENOM = [[50000, '500 €'], [20000, '200 €'], [10000, '100 €'], [5000, '50 €'], [2000, '20 €'], [1000, '10 €'], [500, '5 €'], [200, '2 €'], [100, '1 €'], [50, '50 c'], [20, '20 c'], [10, '10 c'], [5, '5 c'], [2, '2 c'], [1, '1 c']];
  const NTFY = 'https://ntfy.sh/';
  const MENTION_NTFY = 'Notification par un service gratuit (ntfy.sh) ; seul le numéro de commande est envoyé.';
  const TEXTE_LOI = "Cette caisse calcule et garde les ventes, mais n'est pas un logiciel certifié. Si vous êtes assujetti à la TVA, la loi (art. 286 I 3° bis du CGI) exige une caisse certifiée ou attestée par son éditeur ; cette appli ne l'est pas : utilisez-la comme outil de suivi et gardez votre caisse officielle, ou demandez à votre comptable. Amende possible : 7 500 €. En franchise en base de TVA : pas d'obligation.";

  const cents = (x) => Math.round((parseFloat(String(x ?? '').replace(',', '.')) || 0) * 100);
  const nombre = (x) => { const v = parseFloat(String(x ?? '').replace(',', '.')); return isNaN(v) ? null : v; };
  const virg = (c) => (c / 100).toFixed(2).replace('.', ',');
  const pctTxt = (t) => String(t).replace('.', ',') + ' %';
  const deux = (n) => String(n).padStart(2, '0');
  const jourDe = (d) => d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate());
  const maintenantIso = () => { const d = new Date(); return jourDe(d) + 'T' + deux(d.getHours()) + ':' + deux(d.getMinutes()) + ':' + deux(d.getSeconds()); };
  const aleatoire = (n) => { const a = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }); return Array.from(a).map((v) => (v % 36).toString(36)).join(''); };

  function reglagesDefaut() {
    return { venteRapide: false, toujoursTicket: true, prevenir: 'appli', franchise: false, ancv: false, tr: false, minCarte: 0, messageMin: '', idAppareil: aleatoire(24), vendeur: { nom: '', adresse: '', siret: '', tva: '' } };
  }
  window.CaisseMigrer = function (E) {
    E.boutons = E.boutons || [];
    E.boutons.forEach((b) => {
      if (b.tva === undefined) b.tva = 10;
      if (b.achat === undefined) b.achat = null;
      if (b.prep === undefined) b.prep = 0;
      if (b.stock === undefined) b.stock = null;
      if (b.seuil === undefined) b.seuil = 5;
      if (!Array.isArray(b.options)) b.options = [];
      if (b.contenance === undefined) b.contenance = '';
      if (!b.hh) b.hh = { actif: false, debut: '17:00', fin: '19:00', remise: 20 };
    });
    E.tickets = E.tickets || []; E.clotures = E.clotures || []; E.commandes = E.commandes || [];
    const d = reglagesDefaut(), r = E.reglCaisse || {};
    E.reglCaisse = Object.assign(d, r); E.reglCaisse.vendeur = Object.assign(d.vendeur, r.vendeur || {});
    if (!E.reglCaisse.idAppareil) E.reglCaisse.idAppareil = aleatoire(24);
    return E;
  };

  // ---------- empreinte SHA-256 ----------
  function sha256js(msg) {
    const K = []; let p = 2; while (K.length < 64) { let ok = true; for (let i = 2; i * i <= p; i++) if (p % i === 0) { ok = false; break; } if (ok) K.push(Math.floor((Math.pow(p, 1 / 3) % 1) * 4294967296) >>> 0); p++; }
    const H = []; p = 2; while (H.length < 8) { let ok = true; for (let i = 2; i * i <= p; i++) if (p % i === 0) { ok = false; break; } if (ok) H.push(Math.floor((Math.pow(p, 0.5) % 1) * 4294967296) >>> 0); p++; }
    const b = Array.from(new TextEncoder().encode(msg)), l = b.length * 8; b.push(0x80); while (b.length % 64 !== 56) b.push(0);
    for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
    const rr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < b.length; o += 64) {
      const w = []; for (let i = 0; i < 16; i++) w[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) { const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, bb, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[i] + w[i]) | 0, S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0; }
      [a, bb, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
    }
    return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }
  async function sha256(texte) {
    try { if (window.crypto && crypto.subtle) { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texte)); return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, '0')).join(''); } } catch (e) { /* repli */ }
    return sha256js(texte);
  }
  window.CaisseSha256 = sha256;

  // ---------- module ----------
  window.CaisseModule = function (A) {
    const $ = A.$, echap = A.echap, E = () => A.etat, R = () => A.etat.reglCaisse;
    const eur = (c) => A.euros(c / 100);
    const sources = []; let minuteurs = [];
    function nettoyer() { sources.splice(0).forEach((s) => { try { s.close(); } catch (e) { /* rien */ } }); minuteurs.forEach(clearInterval); minuteurs = []; document.body.classList.remove('plein'); }
    window.addEventListener('hashchange', nettoyer);
    const aujourdhui = () => jourDe(new Date());
    const heureTxt = (iso) => iso.slice(11, 16).replace(':', ' h ');
    const dateFr = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);

    // ----- calculs -----
    function dansPlage(h, now) { if (!h || !h.actif) return false; const m = now.getHours() * 60 + now.getMinutes(), t = (x) => { const [a, b] = String(x || '0:0').split(':').map(Number); return a * 60 + b; }, d = t(h.debut), f = t(h.fin); return d <= f ? (m >= d && m < f) : (m >= d || m < f); }
    function prixUnit(b, opts, now) {
      let u = cents(b.prix) + opts.reduce((s, o) => s + cents(o.prix), 0), pct = 0;
      if (dansPlage(b.hh, now || new Date())) { pct = Number(b.hh.remise) || 0; u = Math.round(u * (100 - pct) / 100); }
      return { u, pct };
    }
    function calculer(p) {
      const fr = R().franchise;
      const lignes = p.lignes.map((l) => Object.assign({}, l, { brut: l.pu * l.qte, taux: fr ? 0 : Number(l.tva) || 0 }));
      const sous = lignes.reduce((s, l) => s + l.brut, 0);
      let rem = 0; const r = p.remise;
      if (r && Number(r.valeur) > 0 && sous > 0) rem = r.type === 'pct' ? Math.round(sous * Math.min(100, Number(r.valeur)) / 100) : Math.min(sous, cents(r.valeur));
      let reste = rem;
      lignes.forEach((l, i) => { const part = i === lignes.length - 1 ? reste : Math.floor(rem * l.brut / sous); l.remise = part; reste -= part; l.net = l.brut - part; });
      const tva = {};
      lignes.forEach((l) => { const k = String(l.taux); tva[k] = tva[k] || { ttc: 0, ht: 0, tva: 0 }; tva[k].ttc += l.net; });
      Object.keys(tva).forEach((k) => { tva[k].ht = Math.round(tva[k].ttc / (1 + Number(k) / 100)); tva[k].tva = tva[k].ttc - tva[k].ht; });
      const ttc = sous - rem, ht = Object.values(tva).reduce((s, x) => s + x.ht, 0);
      return { lignes, sous, remise: rem, tva, ttc, ht };
    }
    const tauxTries = (tva) => Object.keys(tva).map(Number).sort((a, b) => b - a);

    // ----- tickets -----
    let chaine = Promise.resolve();
    function prochainNumCommande() { const j = aujourdhui(); return E().commandes.filter((c) => c.jour === j).reduce((m, c) => Math.max(m, c.num), 0) + 1; }
    function creerTicket(corps, apres) {
      const p = chaine.then(async () => {
        const e = E(), prev = e.tickets.length ? e.tickets[e.tickets.length - 1] : null;
        corps.num = (prev ? prev.num : 0) + 1; corps.precedente = prev ? prev.empreinte : '0';
        if (corps.type === 'vente' && corps.prepMax > 0) corps.commande = prochainNumCommande();
        corps.empreinte = await sha256(corps.precedente + '|' + JSON.stringify(corps));
        e.tickets.push(corps);
        if (corps.type === 'vente' || corps.type === 'annulation') {
          const sens = corps.type === 'vente' ? -1 : 1;
          corps.lignes.forEach((l) => { const b = e.boutons.find((x) => x.id === l.bid); if (b && b.stock !== null && b.stock !== undefined) b.stock = Math.max(0, Number(b.stock) + sens * Math.abs(l.qte)); });
        }
        if (corps.commande) {
          const c = { num: corps.commande, jour: corps.jour, ticket: corps.num, creeA: Date.now(), prevuMin: corps.prepMax, etat: 'prepa', lignes: corps.lignes.map((l) => ({ nom: l.nom, qte: l.qte })), sujet: 'camping-an-' + R().idAppareil + '-' + corps.jour + '-' + corps.commande };
          e.commandes.push(c); annoncer(c);
        }
        A.enregistrer(); if (apres) apres(corps); return corps;
      });
      chaine = p.catch(() => {}); return p;
    }
    function corpsVente(panier, paiements, recu, rendu, emplacement) {
      const c = calculer(panier);
      return { type: 'vente', jour: aujourdhui(), date: maintenantIso(), franchise: !!R().franchise,
        lignes: c.lignes.map((l) => ({ bid: l.bid, nom: l.nom, categorie: l.categorie, qte: l.qte, pu: l.pu, brut: l.brut, remise: l.remise, net: l.net, tva: l.taux, achat: l.achat, options: l.options.map((o) => o.nom), hh: l.hh || 0 })),
        sous: c.sous, remise: c.remise, ttc: c.ttc, ht: c.ht, tvaDetail: c.tva, paiements, recu, rendu, emplacement: emplacement || '', prepMax: Math.max(0, ...panier.lignes.map((l) => Number(l.prep) || 0)) };
    }
    const annuleePar = (t) => E().tickets.find((x) => x.type === 'annulation' && x.ref === t.num);
    const sommeMoyens = (t) => t.paiements.map((p) => MOYENS[p.moyen] + (p.emplacement ? ' ' + p.emplacement : '')).join(' + ');

    // ----- notifications -----
    let reseauOk = null;
    async function publier(sujet, obj) {
      try { const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000); const r = await fetch(NTFY + sujet, { method: 'POST', body: JSON.stringify(obj), signal: ctl.signal }); clearTimeout(t); reseauOk = r.ok; }
      catch (e) { reseauOk = false; }
      const s = $('#etat-reseau'); if (s) majEtatReseau(s);
    }
    function majEtatReseau(s) { s.textContent = reseauOk === false ? 'Hors connexion : les clients ne reçoivent rien sur leur téléphone. Utilisez « Prévenir autrement ».' : reseauOk ? 'En ligne : les clients sont prévenus.' : ''; s.className = 'petit ' + (reseauOk === false ? 'erreur' : 'ok'); }
    function annoncer(c) {
      const m = R().prevenir, msg = { num: c.num, etat: c.etat, jour: c.jour };
      if (m === 'appli') publier(c.sujet, msg);
      if (m !== 'sms') publier('camping-an-' + R().idAppareil + '-ecran', msg);
    }
    function ecouter(sujet, surMsg, surEtat) {
      try {
        const es = new EventSource(NTFY + sujet + '/sse?since=12h'); sources.push(es);
        es.onmessage = (e) => { try { const j = JSON.parse(e.data); if (j.event && j.event !== 'message') return; surMsg(JSON.parse(j.message)); } catch (x) { /* ignoré */ } };
        es.onopen = () => surEtat(true); es.onerror = () => surEtat(false);
      } catch (e) { surEtat(false); }
    }
    let ctxSon = null;
    function bip(n = 1) { try { ctxSon = ctxSon || new (window.AudioContext || window.webkitAudioContext)(); for (let i = 0; i < n; i++) { const o = ctxSon.createOscillator(), g = ctxSon.createGain(); o.connect(g); g.connect(ctxSon.destination); o.frequency.value = 880; g.gain.value = 0.2; o.start(ctxSon.currentTime + i * 0.35); o.stop(ctxSon.currentTime + i * 0.35 + 0.2); } } catch (e) { /* pas de son */ } }
    function lireLocal() { try { return JSON.parse(localStorage.getItem('camping10')) || {}; } catch (e) { return {}; } }

    // ----- QR -----
    function qr(texte) {
      if (!window.qrcode) return '';
      for (const niv of ['M', 'L']) { try { const q = window.qrcode(0, niv); q.addData(texte); q.make(); return q.createSvgTag({ cellSize: 8, margin: 2, scalable: true }); } catch (e) { /* trop long */ } }
      return '<p class="petit">Ticket trop long pour le code.</p>';
    }
    function texteTicket(t) {
      const v = R().vendeur, l = [(v.nom || 'Camping') + ' - ticket n° ' + t.num, dateFr(t.jour) + ' ' + t.date.slice(11, 16)];
      t.lignes.forEach((x) => l.push(x.qte + ' x ' + x.nom + ' ' + virg(x.net)));
      l.push('TOTAL TTC ' + virg(t.ttc)); tauxTries(t.tvaDetail).forEach((k) => l.push('TVA ' + pctTxt(k) + ' ' + virg(t.tvaDetail[k].tva)));
      l.push(sommeMoyens(t)); if (t.commande) l.push('Commande ' + t.commande);
      return l.join('\n');
    }
    const lienCommande = (c) => A.lienAppli() + '?v=' + R().idAppareil + '#commande/' + c.sujet + '/' + c.num;

    // ----- affichage ticket -----
    function encart(label, val) { return val ? `<div>${echap(val)}</div>` : `<div class="acompleter">${label} : ................................</div>`; }
    function papierTicket(t) {
      const v = R().vendeur;
      const entete = `<div class="entete-ticket">${encart('Nom commercial', v.nom)}${encart('Adresse', v.adresse)}${encart('SIRET', v.siret ? 'SIRET ' + v.siret : '')}${R().franchise ? '' : encart('N° TVA intracommunautaire', v.tva ? 'TVA ' + v.tva : '')}</div>`;
      let titre = 'TICKET n° ' + t.num;
      if (t.type === 'annulation') titre = 'ANNULATION n° ' + t.num + ' du ticket n° ' + t.ref;
      if (t.type === 'reglement') titre = 'RÈGLEMENT DE NOTE n° ' + t.num;
      const lignes = t.lignes.map((l) => `<div class="lt"><span>${l.qte} × ${echap(l.nom)}${l.options.length ? '<small> (' + echap(l.options.join(', ')) + ')</small>' : ''}${l.hh ? '<small> prix réduit -' + l.hh + ' %</small>' : ''}</span><b>${virg(l.net)}</b></div>`).join('');
      const tvaL = tauxTries(t.tvaDetail || {}).map((k) => `<div class="lt petit"><span>TVA ${pctTxt(k)} (sur ${virg(t.tvaDetail[k].ht)} HT)</span><span>${virg(t.tvaDetail[k].tva)}</span></div>`).join('');
      return `<div class="ticket-papier imprimable">${entete}<h3>${titre}</h3><p class="petit">${dateFr(t.jour)} à ${heureTxt(t.date)}</p>${t.motif ? `<p><b>Motif :</b> ${echap(t.motif)}</p>` : ''}${t.type === 'reglement' ? `<p>Emplacement ${echap(t.emplacement)}</p>` : ''}
        ${lignes}${t.remise ? `<div class="lt"><span>Remise</span><b>-${virg(Math.abs(t.remise))}</b></div>` : ''}
        ${t.lignes.length ? `<div class="lt"><span>Total HT</span><span>${virg(t.ht)}</span></div>${tvaL}` : ''}
        <div class="lt gros"><span>TOTAL TTC</span><b>${virg(t.ttc)} €</b></div>
        ${t.lignes.length ? '<p class="petit">Prix en euros, toutes taxes et service compris.</p>' : ''}
        <div class="lt"><span>Paiement</span><span>${echap(sommeMoyens(t))}</span></div>
        ${t.rendu > 0 ? `<div class="lt"><span>Reçu ${virg(t.recu)} - rendu</span><b>${virg(t.rendu)}</b></div>` : ''}
        ${t.commande ? `<p class="num-commande">Commande n° ${t.commande}</p>` : ''}
        ${t.franchise ? '<p class="petit">TVA non applicable, art. 293 B du CGI</p>' : ''}
        <p class="petit">Empreinte : ${t.empreinte.slice(0, 16)}</p></div>`;
    }
    function boutonImprimer(classe) { return `<button class="bouton large clair" id="imprimer">Imprimer</button>`; }
    function brancherImprimer() { const b = $('#imprimer'); if (b) b.onclick = () => window.print(); }

    // ================= CAISSE =================
    let panier = { lignes: [], remise: { type: 'pct', valeur: 0 } };
    let filtreCat = '';
    let nouveauTicket = null;
    const ventesDuJour = () => E().tickets.filter((t) => t.type === 'vente' && t.jour === aujourdhui() && !annuleePar(t));

    function elementBouton(b, balise = 'button') {
      const el = document.createElement(balise);
      el.className = 'bouton-caisse forme-' + (b.forme || 'arrondi') + ' police-' + (b.police || 'titres') + ' taille-' + (b.taille || 'grand');
      el.style.background = b.couleur || '#8fd0f0'; el.style.color = A.couleurTexte(b.couleur || '#8fd0f0');
      const avecPhoto = b.photo && b.affichage !== 'texte', avecTexte = !b.photo || b.affichage !== 'photo';
      const pu = prixUnit(b, [], new Date());
      const epuise = b.stock !== null && b.stock !== undefined && Number(b.stock) <= 0;
      const bas = !epuise && b.stock !== null && b.stock !== undefined && b.stock !== '' && Number(b.stock) <= Number(b.seuil);
      el.innerHTML = (avecPhoto ? `<img src="${echap(b.photo)}" alt="">` : '') + (avecTexte ? `<span class="nom">${echap(b.nom)}</span>` : '') +
        `<span class="prix">${pu.pct ? `<s>${eur(cents(b.prix))}</s> ` : ''}${eur(pu.u)}</span>` + (epuise ? '<span class="badge epuise">Épuisé</span>' : bas ? `<span class="badge bas">Reste ${b.stock}</span>` : '');
      el.setAttribute('aria-label', b.nom + ', ' + eur(pu.u) + (epuise ? ', épuisé' : ''));
      if (epuise) { el.classList.add('grise'); if (balise === 'button') el.disabled = true; }
      return el;
    }

    function ecranCaisse() {
      nettoyer();
      if (!A.peut('caisse')) return A.refus();
      const peutBoutons = A.peut('boutons');
      A.page(A.barreGerant('Caisse') + `
        <div class="total carte" aria-live="polite"><span>Total du jour</span><b id="total">${eur(ventesDuJour().reduce((s, v) => s + v.ttc, 0))}</b><span id="nb-ventes">${ventesDuJour().length} ${ventesDuJour().length > 1 ? 'ventes' : 'vente'}</span></div>
        <div class="liens-caisse">
          <a class="bouton clair" href="#gerant/commandes">Commandes</a><a class="bouton clair" href="#gerant/notes">Notes des emplacements</a><a class="bouton clair" href="#gerant/tickets">Tickets et annulations</a>
          <a class="bouton clair" href="#gerant/cloture">Clôture et exports</a><a class="bouton clair" href="#gerant/chiffres">Chiffres</a>${A.peut('reglages') ? '<a class="bouton clair" href="#gerant/caisse-reglages">Réglages de la caisse</a>' : ''}
        </div>
        ${R().venteRapide ? '<p class="carte rapide">Vente rapide : un appui sur un produit = une vente payée en espèces.</p>' : ''}
        <p class="flash" id="flash" role="status"></p>
        <div class="categories" id="categories"></div>
        <div class="caisse-cols"><div><div class="grille-caisse" id="grille"></div></div>
        <div class="panier carte" id="panier"></div></div>
        <a class="bouton orange barre-panier" id="barre-panier" href="#panier">Voir le panier</a>
        <details class="carte plus"><summary>Plus d'options</summary>
          ${peutBoutons ? '<button class="bouton large orange" id="ajout-bouton">Ajouter un produit</button><p class="petit">Pour régler un produit : « Régler » sous chaque produit.</p><label class="interrupteur"><input type="checkbox" id="mode-reglage"> Afficher « Régler » sous les produits</label><a class="bouton large clair" href="#gerant/affiche-prix">Affiche des prix</a>' : ''}
        </details>`);
      A.brancherQuitter();
      const grille = $('#grille');
      const majTotal = () => { const vj = ventesDuJour(); $('#total').textContent = eur(vj.reduce((s, v) => s + v.ttc, 0)); $('#nb-ventes').textContent = vj.length + (vj.length > 1 ? ' ventes' : ' vente'); };
      const cats = () => Array.from(new Set(E().boutons.map((b) => b.categorie || 'Divers')));
      const dessinerCats = () => { $('#categories').innerHTML = cats().length > 1 ? ['', ...cats()].map((c) => `<button class="bouton ${c === filtreCat ? '' : 'clair'} cat" data-c="${echap(c)}">${c ? echap(c) : 'Tout'}</button>`).join('') : ''; ecranCat(); };
      const ecranCat = () => document.querySelectorAll('.cat').forEach((b) => b.onclick = () => { filtreCat = b.dataset.c; dessinerCats(); dessinerGrille(); });
      const dessinerGrille = () => {
        grille.innerHTML = '';
        const reglage = $('#mode-reglage') && $('#mode-reglage').checked;
        E().boutons.filter((b) => !filtreCat || (b.categorie || 'Divers') === filtreCat).forEach((b) => {
          const c = document.createElement('div'); c.className = 'case-caisse';
          const el = elementBouton(b);
          el.onclick = async () => {
            if (R().venteRapide) {
              const pan = { lignes: [ligneDe(b, [], 1)], remise: { type: 'pct', valeur: 0 } }, t = calculer(pan).ttc;
              const tk = await creerTicket(corpsVente(pan, [{ moyen: 'especes', montant: t }], t, 0, ''));
              flash('Vendu : ' + b.nom + ' ' + eur(t) + (tk.commande ? ' - commande n° ' + tk.commande : '')); majTotal(); dessinerGrille(); return;
            }
            if (b.options && b.options.length) choisirOptions(b, (opts) => ajouter(b, opts)); else ajouter(b, []);
            el.classList.remove('appui'); void el.offsetWidth; el.classList.add('appui');
          };
          c.appendChild(el);
          if (reglage) { const r = document.createElement('button'); r.className = 'bouton clair regler'; r.textContent = 'Régler'; r.onclick = () => { location.hash = '#gerant/bouton/' + b.id; }; c.appendChild(r); }
          grille.appendChild(c);
        });
      };
      const flash = (t) => { const f = $('#flash'); f.textContent = t; f.classList.remove('vu'); void f.offsetWidth; f.classList.add('vu'); if (navigator.vibrate) navigator.vibrate(30); };
      function ligneDe(b, opts, qte) { const p = prixUnit(b, opts); return { cle: b.id + '|' + opts.map((o) => o.nom).join(','), bid: b.id, nom: b.nom, categorie: b.categorie || 'Divers', qte, pu: p.u, hh: p.pct, options: opts, tva: b.tva, achat: b.achat === null || b.achat === undefined || b.achat === '' ? null : cents(b.achat), prep: Number(b.prep) || 0 }; }
      function qteDansPanier(bid) { return panier.lignes.filter((l) => l.bid === bid).reduce((s, l) => s + l.qte, 0); }
      function ajouter(b, opts) {
        if (b.stock !== null && b.stock !== undefined && b.stock !== '' && qteDansPanier(b.id) >= Number(b.stock)) { flash('Il n\'en reste plus.'); return; }
        const n = ligneDe(b, opts, 1), ex = panier.lignes.find((l) => l.cle === n.cle);
        if (ex) ex.qte++; else panier.lignes.push(n);
        dessinerPanier();
      }
      function choisirOptions(b, ok) {
        const f = document.createElement('div'); f.className = 'feuille'; f.setAttribute('role', 'dialog');
        f.innerHTML = `<div class="feuille-dedans"><h2>${echap(b.nom)}</h2><p>Choisissez les options :</p>${b.options.map((o, i) => `<label class="interrupteur"><input type="checkbox" class="opt" data-i="${i}"> ${echap(o.nom)} (+ ${eur(cents(o.prix))})</label>`).join('')}
          <button class="bouton large" id="opt-ok">Ajouter au panier</button><button class="bouton large clair" id="opt-non">Annuler</button></div>`;
        document.body.appendChild(f);
        $('#opt-ok').onclick = () => { const o = Array.from(f.querySelectorAll('.opt:checked')).map((x) => b.options[Number(x.dataset.i)]); f.remove(); ok(o); };
        $('#opt-non').onclick = () => f.remove();
      }
      function dessinerPanier() {
        const c = calculer(panier), p = $('#panier'), n = panier.lignes.reduce((s, l) => s + l.qte, 0);
        $('#barre-panier').textContent = n ? `Voir le panier : ${n} article${n > 1 ? 's' : ''}, ${eur(c.ttc)}` : 'Panier vide';
        p.innerHTML = `<h2>Panier</h2>${panier.lignes.length ? panier.lignes.map((l, i) => `<div class="ligne-panier"><div class="nom-l"><b>${echap(l.nom)}</b>${l.options.length ? `<br><small>${echap(l.options.map((o) => o.nom).join(', '))}</small>` : ''}${l.hh ? `<br><small>Prix réduit -${l.hh} %</small>` : ''}</div>
          <div class="qte"><button class="bouton clair moins" data-i="${i}" aria-label="Enlever un">−</button><b>${l.qte}</b><button class="bouton clair plus-q" data-i="${i}" aria-label="Ajouter un">+</button></div>
          <div class="prix-l">${eur(l.pu * l.qte)}</div><button class="bouton rouge retirer" data-i="${i}" aria-label="Retirer la ligne">Retirer</button></div>`).join('') : '<p>Appuyez sur un produit pour le mettre dans le panier.</p>'}
          ${panier.lignes.length ? `<div class="rangee remise"><div><label for="rem-type">Remise</label><select id="rem-type"><option value="pct" ${panier.remise.type === 'pct' ? 'selected' : ''}>en pourcentage (%)</option><option value="eur" ${panier.remise.type === 'eur' ? 'selected' : ''}>en euros (€)</option></select></div>
            <div><label for="rem-val">Montant de la remise</label><input id="rem-val" type="number" inputmode="decimal" min="0" step="0.5" value="${panier.remise.valeur || ''}"></div></div>
          <div class="totaux"><div class="lt"><span>Sous-total</span><span>${eur(c.sous)}</span></div>${c.remise ? `<div class="lt"><span>Remise</span><span>-${eur(c.remise)}</span></div>` : ''}
            <div class="lt"><span>Total HT</span><span>${eur(c.ht)}</span></div>${tauxTries(c.tva).map((k) => `<div class="lt"><span>TVA ${pctTxt(k)}</span><span>${eur(c.tva[k].tva)}</span></div>`).join('')}
            <div class="lt gros"><span>Total TTC</span><b>${eur(c.ttc)}</b></div></div>
          <button class="bouton large orange gros-bouton" id="encaisser">Encaisser ${eur(c.ttc)}</button><button class="bouton large clair" id="vider">Vider le panier</button>` : ''}`;
        p.querySelectorAll('.moins').forEach((b) => b.onclick = () => { const l = panier.lignes[b.dataset.i]; l.qte--; if (l.qte <= 0) panier.lignes.splice(b.dataset.i, 1); dessinerPanier(); });
        p.querySelectorAll('.plus-q').forEach((b) => b.onclick = () => { const l = panier.lignes[b.dataset.i], bt = E().boutons.find((x) => x.id === l.bid); if (bt && bt.stock !== null && bt.stock !== undefined && bt.stock !== '' && qteDansPanier(bt.id) >= Number(bt.stock)) return flash("Il n'en reste plus."); l.qte++; dessinerPanier(); });
        p.querySelectorAll('.retirer').forEach((b) => b.onclick = () => { panier.lignes.splice(b.dataset.i, 1); dessinerPanier(); });
        if ($('#rem-type')) { $('#rem-type').onchange = () => { panier.remise.type = $('#rem-type').value; dessinerPanier(); }; $('#rem-val').onchange = () => { panier.remise.valeur = Math.max(0, nombre($('#rem-val').value) || 0); dessinerPanier(); }; }
        if ($('#encaisser')) { $('#encaisser').onclick = () => { panier.remise.valeur = Math.max(0, nombre($('#rem-val').value) || 0); ecranPaiement(); }; $('#vider').onclick = () => { panier = { lignes: [], remise: { type: 'pct', valeur: 0 } }; dessinerPanier(); }; }
      }
      dessinerCats(); dessinerGrille(); dessinerPanier(); majTotal();
      if ($('#ajout-bouton')) { $('#ajout-bouton').onclick = () => { location.hash = '#gerant/bouton/nouveau'; }; $('#mode-reglage').onchange = dessinerGrille; }
    }

    // ================= ENCAISSEMENT =================
    function premiereVente() { return !E().tickets.some((t) => t.type === 'vente'); }
    function avertVendeur() {
      const v = R().vendeur, m = [];
      if (!v.nom) m.push('le nom commercial'); if (!v.siret) m.push('le numéro SIRET');
      if (!m.length) return '';
      return `<div class="carte avertissement" id="avert-vendeur" role="alert"><p><b>Attention : ${m.join(' et ')} ne sont pas renseignés.</b></p><p>Le ticket sera incomplet. ${A.peut('reglages') ? '<a href="#gerant/caisse-reglages">Compléter dans les réglages de la caisse</a>' : 'Prévenez le gérant : il doit les écrire dans les réglages de la caisse.'} Vous pouvez quand même continuer cette vente.</p></div>`;
    }
    function ecranPaiement() {
      nettoyer();
      if (!panier.lignes.length) { location.hash = '#gerant/caisse'; return ecranCaisse(); }
      const c = calculer(panier); let paiements = [], recuTotal = 0, moyen = '';
      const reste = () => c.ttc - paiements.reduce((s, p) => s + p.montant, 0);
      const moyens = ['especes', 'carte', 'cheque'].concat(R().ancv ? ['cv'] : [], R().tr ? ['tr'] : [], ['note']);
      A.page(A.barreGerant('Encaisser') + `
        ${premiereVente() ? avertVendeur() : ''}
        <div class="carte total"><span>À payer</span><b id="reste">${eur(c.ttc)}</b></div>
        <div id="deja"></div>
        <div class="moyens">${moyens.map((m) => `<button class="bouton tuile-moyen ${m === 'especes' ? 'orange' : 'violet'}" data-m="${m}">${MOYENS[m]}</button>`).join('')}</div>
        <div class="carte" id="saisie" hidden></div>
        <p class="erreur" id="err" role="alert"></p>
        <button class="bouton large clair" id="retour-panier">Retour au panier</button>`);
      A.brancherQuitter();
      const err = (t) => { $('#err').textContent = t || ''; };
      const dessinerDeja = () => {
        $('#reste').textContent = eur(Math.max(0, reste()));
        $('#deja').innerHTML = paiements.length ? '<div class="carte">' + paiements.map((p, i) => `<div class="lt"><span>${MOYENS[p.moyen]}${p.emplacement ? ' ' + echap(p.emplacement) : ''}</span><span>${eur(p.montant)} <button class="bouton clair retirer-p" data-i="${i}">Retirer</button></span></div>`).join('') + '</div>' : '';
        document.querySelectorAll('.retirer-p').forEach((b) => b.onclick = () => { paiements.splice(b.dataset.i, 1); recuTotal = paiements.filter((p) => p.moyen === 'especes').reduce((s, p) => s + (p.recu || p.montant), 0); dessinerDeja(); });
      };
      const finir = async () => {
        const esp = paiements.filter((p) => p.moyen === 'especes'), recu = esp.reduce((s, p) => s + (p.recu || p.montant), 0), applique = esp.reduce((s, p) => s + p.montant, 0);
        const note = paiements.find((p) => p.moyen === 'note');
        const t = await creerTicket(corpsVente(panier, paiements.map((p) => ({ moyen: p.moyen, montant: p.montant, emplacement: p.emplacement || '' })), recu, Math.max(0, recu - applique), note ? note.emplacement : ''));
        panier = { lignes: [], remise: { type: 'pct', valeur: 0 } }; nouveauTicket = t.num; location.hash = '#gerant/ticket/' + t.num;
      };
      const ouvrir = (m) => {
        moyen = m; err(''); const s = $('#saisie'); s.hidden = false; const r = reste();
        if (r <= 0) return finir();
        s.innerHTML = `<h2>${MOYENS[m]}</h2>` + (m === 'especes' ? `<label for="s-recu">Argent reçu (€)</label><input id="s-recu" type="number" inputmode="decimal" min="0" step="0.01" value="">
            <div class="rangee billets">${[5, 10, 20, 50].map((v) => `<button class="bouton orange billet" data-v="${v}">${v} €</button>`).join('')}<button class="bouton clair" id="juste">Compte juste</button></div>
            <p class="rendu" id="rendu" aria-live="polite"></p>`
          : `${m === 'note' ? '<label for="s-empl">Numéro de l\'emplacement (ex. P38)</label><input id="s-empl" maxlength="8" autocapitalize="characters">' : ''}
            <label for="s-mont">Montant (€)</label><input id="s-mont" type="number" inputmode="decimal" min="0" step="0.01" value="${(r / 100).toFixed(2)}">`) +
          `<button class="bouton large gros-bouton" id="valider-p">Valider ${MOYENS[m].toLowerCase()}</button>`;
        const majRendu = () => { const v = cents($('#s-recu').value), rr = reste(); $('#rendu').innerHTML = v > rr ? `Rendre : <b>${eur(v - rr)}</b>` : v > 0 ? `Il manque ${eur(rr - v)}` : ''; };
        if (m === 'especes') { $('#s-recu').oninput = majRendu; s.querySelectorAll('.billet').forEach((b) => b.onclick = () => { $('#s-recu').value = b.dataset.v; majRendu(); }); $('#juste').onclick = () => { $('#s-recu').value = (reste() / 100).toFixed(2); majRendu(); }; }
        $('#valider-p').onclick = async () => {
          const rr = reste(); err('');
          if (m === 'especes') {
            const recu = cents($('#s-recu').value); if (recu <= 0) return err("Tapez l'argent reçu.");
            if (recu > 100000 && !confirm('Attention : plus de 1 000 € en espèces. La loi limite les paiements en espèces. Continuer ?')) return;
            paiements.push({ moyen: m, montant: Math.min(recu, rr), recu });
          } else {
            const mont = cents($('#s-mont').value); if (mont <= 0) return err('Tapez un montant.'); if (mont > rr) return err('Le montant dépasse ce qui reste à payer (' + eur(rr) + ').');
            if ((m === 'carte' || m === 'cheque') && R().minCarte > 0 && mont < cents(R().minCarte)) return err(R().messageMin || ('Paiement par ' + MOYENS[m].toLowerCase() + ' à partir de ' + eur(cents(R().minCarte)) + '.'));
            if (m === 'tr' && mont > 2500 && !confirm('Attention : les titres-restaurant sont limités à 25 € par jour et par client. Continuer ?')) return;
            let empl = '';
            if (m === 'note') { empl = $('#s-empl').value.trim().toUpperCase(); if (!/^[A-Z0-9 -]{1,8}$/.test(empl)) return err("Tapez le numéro de l'emplacement, par exemple P38."); }
            paiements.push({ moyen: m, montant: mont, emplacement: empl });
          }
          dessinerDeja(); if (reste() <= 0) await finir(); else { $('#saisie').hidden = true; }
        };
      };
      document.querySelectorAll('.tuile-moyen').forEach((b) => b.onclick = () => ouvrir(b.dataset.m));
      $('#retour-panier').onclick = () => { location.hash = '#gerant/caisse'; ecranCaisse(); };
      dessinerDeja();
    }

    // ================= TICKET =================
    function ecranTicket(num) {
      nettoyer();
      if (!A.peut('caisse')) return A.refus();
      const t = E().tickets.find((x) => x.num === Number(num));
      if (!t) { location.hash = '#gerant/tickets'; return; }
      const nouveau = nouveauTicket === t.num, annul = annuleePar(t), cmd = t.commande && E().commandes.find((c) => c.jour === t.jour && c.num === t.commande);
      const compact = nouveau && !R().toujoursTicket && !window.__montrerTicket;
      A.page(A.barreGerant('Ticket n° ' + t.num) + `
        ${nouveau ? `<div class="carte ok-vente"><h2>Vente enregistrée</h2>${t.rendu > 0 ? `<p class="rendu-gros">Rendre <b>${eur(t.rendu)}</b></p>` : ''}${t.commande ? `<p class="rendu-gros">Commande n° <b>${t.commande}</b></p>` : ''}</div>` : ''}
        ${t.type === 'vente' && E().tickets.find((x) => x.type === 'vente') === t ? avertVendeur() : ''}
        ${compact ? '<button class="bouton large" id="montrer">Afficher le ticket</button>' : `<div class="colonne-ticket">${papierTicket(t)}</div>`}
        ${annul ? `<p class="carte erreur">Annulé par le ticket n° ${annul.num} (${echap(annul.motif)}).</p>` : ''}
        ${compact ? '' : `<div class="rangee actions-ticket">${boutonImprimer()}
          <button class="bouton large orange" id="voir-qr">Ticket sur le téléphone du client (code à scanner)</button>
          ${cmd ? '<button class="bouton large orange" id="voir-qr-cmd">Suivre la commande (code à scanner)</button>' : ''}</div>
        <div id="zone-qr"></div>`}
        ${cmd ? '<p class="petit">' + MENTION_NTFY + '</p>' : ''}
        ${t.type === 'vente' && !annul ? '<button class="bouton large rouge" id="annuler-t">Annuler cette vente</button><form id="form-annul" class="carte" hidden><label for="motif">Pourquoi annuler ? (obligatoire)</label><textarea id="motif" maxlength="120" required></textarea><p class="erreur" id="err-a" role="alert"></p><button class="bouton large rouge" type="submit">Confirmer l\'annulation</button></form>' : ''}
        ${nouveau ? '<a class="bouton large violet" href="#gerant/caisse">Nouvelle vente</a>' : '<a class="bouton large clair" href="#gerant/tickets">Retour à la liste</a>'}`);
      A.brancherQuitter(); brancherImprimer();
      if (nouveau) { const m = $('#montrer'); if (m) m.onclick = () => { window.__montrerTicket = true; ecranTicket(num); window.__montrerTicket = false; }; }
      if ($('#voir-qr')) $('#voir-qr').onclick = () => { $('#zone-qr').innerHTML = `<div class="carte qr-accueil"><p class="grand-texte">Le client garde son ticket</p><div class="qr">${qr(texteTicket(t))}</div></div>`; };
      if ($('#voir-qr-cmd')) $('#voir-qr-cmd').onclick = () => { $('#zone-qr').innerHTML = `<div class="carte qr-accueil"><p class="grand-texte">Suivre ma commande n° ${cmd.num}</p><div class="qr">${qr(lienCommande(cmd))}</div><p class="petit">${MENTION_NTFY}</p></div>`; };
      if ($('#annuler-t')) {
        $('#annuler-t').onclick = () => { $('#form-annul').hidden = false; $('#annuler-t').hidden = true; };
        $('#form-annul').onsubmit = async (e) => {
          e.preventDefault(); const motif = $('#motif').value.trim(); if (!motif) { $('#err-a').textContent = 'Le motif est obligatoire.'; return; }
          const neg = (x) => -x;
          const a = await creerTicket({ type: 'annulation', jour: aujourdhui(), date: maintenantIso(), franchise: t.franchise, ref: t.num, motif,
            lignes: t.lignes.map((l) => Object.assign({}, l, { qte: neg(l.qte), brut: neg(l.brut), remise: neg(l.remise), net: neg(l.net) })), sous: neg(t.sous), remise: neg(t.remise), ttc: neg(t.ttc), ht: neg(t.ht),
            tvaDetail: Object.fromEntries(Object.entries(t.tvaDetail).map(([k, v]) => [k, { ttc: neg(v.ttc), ht: neg(v.ht), tva: neg(v.tva) }])),
            paiements: t.paiements.map((p) => Object.assign({}, p, { montant: neg(p.montant) })), recu: 0, rendu: 0, emplacement: t.emplacement, prepMax: 0 });
          if (cmd) { cmd.etat = 'annulee'; A.enregistrer(); }
          location.hash = '#gerant/ticket/' + a.num;
        };
      }
    }
    function ecranTickets() {
      nettoyer();
      if (!A.peut('caisse')) return A.refus();
      const j = window.__jourTickets || aujourdhui();
      const l = E().tickets.filter((t) => t.jour === j && t.type !== 'reglement').slice().reverse();
      A.page(A.barreGerant('Tickets et annulations') + `<div class="carte"><label for="jour-t">Jour</label><input type="date" id="jour-t" value="${j}"></div>
        <p class="petit">Une vente enregistrée ne se supprime plus. Pour la corriger, ouvrez le ticket et faites une annulation.</p>
        ${l.map((t) => `<a class="carte ligne-tk" href="#gerant/ticket/${t.num}"><b>n° ${t.num}</b><span>${heureTxt(t.date)}</span><b>${eur(t.ttc)}</b><span class="petit">${t.type === 'annulation' ? 'Annulation du n° ' + t.ref : annuleePar(t) ? 'Annulé' : echap(sommeMoyens(t))}</span></a>`).join('') || '<p class="carte">Aucun ticket ce jour.</p>'}
        <a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a>`);
      A.brancherQuitter();
      $('#jour-t').onchange = (e) => { window.__jourTickets = e.target.value || aujourdhui(); ecranTickets(); };
    }

    // ================= NOTES DES EMPLACEMENTS =================
    function notes() {
      const m = {};
      E().tickets.forEach((t) => {
        if (t.type === 'reglement') { m[t.emplacement] = m[t.emplacement] || { solde: 0, tickets: [] }; m[t.emplacement].solde -= t.soldeNote; m[t.emplacement].tickets.push(t); }
        else t.paiements.filter((p) => p.moyen === 'note').forEach((p) => { m[p.emplacement] = m[p.emplacement] || { solde: 0, tickets: [] }; m[p.emplacement].solde += p.montant; m[p.emplacement].tickets.push(t); });
      });
      return m;
    }
    function ecranNotes() {
      nettoyer();
      if (!A.peut('caisse')) return A.refus();
      const n = notes(), ouv = Object.entries(n).filter(([, x]) => x.solde > 0);
      A.page(A.barreGerant('Notes des emplacements') + (ouv.length ? ouv.map(([e, x]) => `<div class="carte"><h2>Emplacement ${echap(e)}</h2><p class="rendu-gros">À payer : <b>${eur(x.solde)}</b></p>
        <ul>${x.tickets.filter((t) => t.type !== 'reglement').map((t) => `<li>Ticket n° ${t.num}, ${dateFr(t.jour)} : ${eur(t.paiements.filter((p) => p.moyen === 'note' && p.emplacement === e).reduce((s, p) => s + p.montant, 0))}</li>`).join('')}</ul>
        <p>Payé avec :</p><div class="moyens">${['especes', 'carte', 'cheque'].concat(R().ancv ? ['cv'] : [], R().tr ? ['tr'] : []).map((m) => `<button class="bouton tuile-moyen violet solder" data-e="${echap(e)}" data-m="${m}">${MOYENS[m]}</button>`).join('')}</div></div>`).join('') : '<p class="carte">Aucune note à payer.</p>') + '<a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a>');
      A.brancherQuitter();
      document.querySelectorAll('.solder').forEach((b) => b.onclick = async () => {
        const e = b.dataset.e, x = notes()[e]; if (!x || x.solde <= 0) return;
        if (!confirm('Solder la note de ' + e + ' : ' + eur(x.solde) + ' par ' + MOYENS[b.dataset.m].toLowerCase() + ' ?')) return;
        const t = await creerTicket({ type: 'reglement', jour: aujourdhui(), date: maintenantIso(), franchise: R().franchise, lignes: [], sous: 0, remise: 0, ttc: x.solde, ht: x.solde, tvaDetail: {}, paiements: [{ moyen: b.dataset.m, montant: x.solde, emplacement: '' }], recu: 0, rendu: 0, emplacement: e, soldeNote: x.solde, prepMax: 0 });
        nouveauTicket = null; location.hash = '#gerant/ticket/' + t.num;
      });
    }

    // ================= CLÔTURES =================
    function agreger(tickets) {
      const r = { nbTickets: 0, nbAnnul: 0, totalAnnul: 0, ttc: 0, ht: 0, tva: {}, parMoyen: {} };
      tickets.forEach((t) => {
        if (t.type === 'vente') r.nbTickets++;
        if (t.type === 'annulation') { r.nbAnnul++; r.totalAnnul += Math.abs(t.ttc); }
        if (t.type === 'vente' || t.type === 'annulation') { r.ttc += t.ttc; r.ht += t.ht; Object.entries(t.tvaDetail).forEach(([k, v]) => { r.tva[k] = r.tva[k] || { ttc: 0, ht: 0, tva: 0 }; r.tva[k].ttc += v.ttc; r.tva[k].ht += v.ht; r.tva[k].tva += v.tva; }); }
        t.paiements.forEach((p) => { r.parMoyen[p.moyen] = (r.parMoyen[p.moyen] || 0) + p.montant; });
      });
      return r;
    }
    const dernierJour = () => E().clotures.filter((c) => c.type === 'jour').slice(-1)[0];
    const ticketsAClore = () => { const d = dernierJour(); return E().tickets.filter((t) => t.num > (d ? d.dernier : 0)); };
    async function verifier() {
      let prev = '0';
      for (const t of E().tickets) {
        const { empreinte, ...corps } = t;
        if (t.precedente !== prev || empreinte !== await sha256(t.precedente + '|' + JSON.stringify(corps))) return 'Le ticket n° ' + t.num + ' a été modifié ou un ticket manque.';
        prev = empreinte;
      }
      prev = '0';
      for (const c of E().clotures) { const { empreinte, ...corps } = c; if (c.precedente !== prev || empreinte !== await sha256(c.precedente + '|' + JSON.stringify(corps))) return 'La clôture n° ' + c.num + ' a été modifiée.'; prev = empreinte; }
      return '';
    }
    function papierCloture(c) {
      const v = R().vendeur, titre = { jour: 'CLÔTURE DU JOUR', mois: 'CLÔTURE DU MOIS', an: "CLÔTURE DE L'ANNÉE" }[c.type];
      return `<div class="ticket-papier imprimable"><div class="entete-ticket">${encart('Nom commercial', v.nom)}${encart('Adresse', v.adresse)}</div><h3>${titre} n° ${c.num}</h3><p class="petit">${c.type === 'jour' ? dateFr(c.jour) : echap(c.periode)} - faite le ${dateFr(c.date.slice(0, 10))} à ${heureTxt(c.date)}</p>
        ${c.premier ? `<p class="petit">Tickets n° ${c.premier} à ${c.dernier}</p>` : ''}
        <div class="lt"><span>Nombre de tickets</span><b>${c.nbTickets}</b></div><div class="lt"><span>Annulations</span><b>${c.nbAnnul} (${virg(c.totalAnnul)})</b></div>
        <div class="lt gros"><span>Total TTC</span><b>${virg(c.ttc)}</b></div><div class="lt"><span>Total HT</span><span>${virg(c.ht)}</span></div>
        ${tauxTries(c.tva).map((k) => `<div class="lt petit"><span>TVA ${pctTxt(k)} (sur ${virg(c.tva[k].ht)} HT)</span><span>${virg(c.tva[k].tva)}</span></div>`).join('')}
        <h3>Par moyen de paiement</h3>${Object.entries(c.parMoyen).map(([m, x]) => `<div class="lt"><span>${MOYENS[m]}</span><span>${virg(x)}</span></div>`).join('') || '<p class="petit">Rien.</p>'}
        ${c.type === 'jour' ? `<h3>Espèces</h3><div class="lt"><span>Fond de caisse</span><span>${virg(c.fond)}</span></div><div class="lt"><span>Attendu</span><span>${virg(c.attendu)}</span></div><div class="lt"><span>Compté</span><span>${virg(c.compte)}</span></div><div class="lt gros"><span>Écart</span><b>${c.ecart > 0 ? '+' : ''}${virg(c.ecart)}</b></div>` : ''}
        ${R().franchise ? '<p class="petit">TVA non applicable, art. 293 B du CGI</p>' : ''}<p class="petit">Empreinte : ${c.empreinte.slice(0, 16)}</p></div>`;
    }
    function ecranCloture(numVoir) {
      nettoyer();
      if (!A.peut('caisse')) return A.refus();
      if (numVoir) {
        const c = E().clotures.find((x) => x.num === Number(numVoir)); if (!c) { location.hash = '#gerant/cloture'; return; }
        A.page(A.barreGerant('Clôture n° ' + c.num) + `<div class="colonne-ticket">${papierCloture(c)}</div>${boutonImprimer()}<a class="bouton large clair" href="#gerant/cloture">Retour</a>`); A.brancherQuitter(); brancherImprimer(); return;
      }
      const ag = agreger(ticketsAClore()), esp = ag.parMoyen.especes || 0;
      const moisC = aujourdhui().slice(0, 7), anC = aujourdhui().slice(0, 4);
      A.page(A.barreGerant('Clôture et exports') + `
        <form class="carte" id="form-cl"><h2>Clôture du jour</h2>
          <p>Depuis la dernière clôture : <b>${ag.nbTickets}</b> tickets, <b>${eur(ag.ttc)}</b> TTC, ${ag.nbAnnul} annulation${ag.nbAnnul > 1 ? 's' : ''}.</p>
          <label for="fond">Fond de caisse (argent au départ, en €)</label><input id="fond" type="number" inputmode="decimal" min="0" step="0.01" value="0">
          <h3>Comptez l'argent de la caisse</h3><div class="comptage">${DENOM.map(([v, n]) => `<div><label for="d-${v}">${n}</label><input id="d-${v}" class="denom" data-v="${v}" type="number" inputmode="numeric" min="0" step="1" value="0"></div>`).join('')}</div>
          <div class="totaux"><div class="lt"><span>Espèces attendues (fond + ventes)</span><b id="att">${eur(esp)}</b></div><div class="lt"><span>Espèces comptées</span><b id="cpt">0,00 €</b></div><div class="lt gros"><span>Écart</span><b id="ecart"></b></div></div>
          <button class="bouton large orange gros-bouton" type="submit">Clôturer la journée</button><p class="petit">Une clôture ne peut plus être modifiée.</p></form>
        <div class="carte"><h2>Autres clôtures</h2>${A.peut('reglages') ? `<button class="bouton large clair" id="cl-mois" ${E().clotures.some((c) => c.type === 'mois' && c.periode === moisC) ? 'disabled' : ''}>Clôturer le mois (${moisC})</button><button class="bouton large clair" id="cl-an" ${E().clotures.some((c) => c.type === 'an' && c.periode === anC) ? 'disabled' : ''}>Clôturer l'année (${anC})</button>` : '<p>Les clôtures du mois et de l\'année sont réservées au gérant.</p>'}</div>
        <div class="carte"><h2>Clôtures faites</h2>${E().clotures.slice().reverse().map((c) => `<div class="lt"><span>n° ${c.num} - ${{ jour: 'jour', mois: 'mois', an: 'année' }[c.type]} ${c.type === 'jour' ? dateFr(c.jour) : echap(c.periode)}</span><a class="bouton clair" href="#gerant/cloture/${c.num}">Ouvrir</a></div>`).join('') || '<p>Aucune pour l\'instant.</p>'}</div>
        <div class="carte"><h2>Exports (tableur et archive)</h2><p class="rappel"><b>À garder pendant 6 ans.</b> Faites un export à chaque clôture et rangez les fichiers en lieu sûr (clé, ordinateur, comptable).</p>
          <button class="bouton large" id="ex-t">Les tickets (tableur)</button><button class="bouton large" id="ex-l">Les lignes de vente (tableur)</button><button class="bouton large" id="ex-c">Les clôtures (tableur)</button><button class="bouton large clair" id="ex-j">Archive complète (fichier JSON)</button>
          <p class="petit">Les fichiers tableur se lisent avec n'importe quel tableur (séparateur : point-virgule). L'archive JSON est un format ouvert : elle contient tous les tickets, les clôtures et les empreintes, sans rien cacher.</p>
          <button class="bouton large clair" id="verif">Vérifier que rien n'a été modifié</button><p id="verif-r" role="status"></p></div>
        <a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a>`);
      A.brancherQuitter();
      const maj = () => {
        const fond = cents($('#fond').value), cpt = Array.from(document.querySelectorAll('.denom')).reduce((s, i) => s + Number(i.dataset.v) * (parseInt(i.value, 10) || 0), 0), ecart = cpt - (fond + esp);
        $('#att').textContent = eur(fond + esp); $('#cpt').textContent = eur(cpt); $('#ecart').textContent = (ecart > 0 ? '+' : '') + eur(ecart) + (ecart === 0 ? ' (juste)' : '');
        return { fond, cpt, ecart };
      };
      $('#form-cl').addEventListener('input', maj); maj();
      const clore = async (type, tickets, periode, extra) => {
        const e = E(), prev = e.clotures.length ? e.clotures[e.clotures.length - 1] : null, a = agreger(tickets);
        const c = Object.assign({ num: (prev ? prev.num : 0) + 1, type, jour: aujourdhui(), periode: periode || '', date: maintenantIso(), premier: tickets.length ? tickets[0].num : 0, dernier: tickets.length ? tickets[tickets.length - 1].num : 0 }, a, extra || {});
        c.precedente = prev ? prev.empreinte : '0'; c.empreinte = await sha256(c.precedente + '|' + JSON.stringify(c));
        e.clotures.push(c); A.enregistrer(); location.hash = '#gerant/cloture/' + c.num;
      };
      $('#form-cl').onsubmit = async (ev) => {
        ev.preventDefault(); const m = maj(), comptage = {}; document.querySelectorAll('.denom').forEach((i) => { if (parseInt(i.value, 10) > 0) comptage[i.dataset.v] = parseInt(i.value, 10); });
        if (!confirm('Clôturer la journée ? Après, on ne peut plus la modifier.')) return;
        await clore('jour', ticketsAClore(), '', { fond: m.fond, comptage, compte: m.cpt, attendu: m.fond + esp, ecart: m.ecart });
      };
      if ($('#cl-mois')) $('#cl-mois').onclick = async () => { if (!A.peut('reglages')) return; if (confirm('Clôturer le mois ' + moisC + ' ?')) await clore('mois', E().tickets.filter((t) => t.jour.slice(0, 7) === moisC), moisC); };
      if ($('#cl-an')) $('#cl-an').onclick = async () => { if (!A.peut('reglages')) return; if (confirm("Clôturer l'année " + anC + ' ?')) await clore('an', E().tickets.filter((t) => t.jour.slice(0, 4) === anC), anC); };
      const csv = (nom, lignes) => A.telecharger(nom + '-' + aujourdhui() + '.csv', '﻿' + lignes.map((r) => r.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(';')).join('\r\n'), 'text/csv');
      $('#ex-t').onclick = () => csv('tickets', [['numero', 'type', 'date', 'heure', 'ticket annulé', 'motif', 'total TTC', 'total HT', 'paiements', 'emplacement', 'commande', 'empreinte']].concat(E().tickets.map((t) => [t.num, t.type, dateFr(t.jour), t.date.slice(11, 16), t.ref || '', t.motif || '', virg(t.ttc), virg(t.ht), t.paiements.map((p) => MOYENS[p.moyen] + ' ' + virg(p.montant)).join(' + '), t.emplacement, t.commande || '', t.empreinte])));
      $('#ex-l').onclick = () => csv('lignes', [['ticket', 'date', 'produit', 'catégorie', 'quantité', 'prix unitaire TTC', 'remise', 'total TTC', 'taux TVA']].concat(E().tickets.flatMap((t) => t.lignes.map((l) => [t.num, dateFr(t.jour), l.nom, l.categorie, l.qte, virg(l.pu), virg(l.remise), virg(l.net), pctTxt(l.tva)]))));
      $('#ex-c').onclick = () => csv('clotures', [['numero', 'type', 'période', 'date', 'tickets', 'annulations', 'total TTC', 'total HT', 'fond de caisse', 'espèces comptées', 'écart', 'empreinte']].concat(E().clotures.map((c) => [c.num, c.type, c.periode || c.jour, dateFr(c.date.slice(0, 10)), c.nbTickets, c.nbAnnul, virg(c.ttc), virg(c.ht), virg(c.fond || 0), virg(c.compte || 0), virg(c.ecart || 0), c.empreinte])));
      $('#ex-j').onclick = () => A.telecharger('archive-caisse-' + aujourdhui() + '.json', JSON.stringify({ tickets: E().tickets, clotures: E().clotures, commandes: E().commandes, vendeur: R().vendeur }, null, 1), 'application/json');
      $('#verif').onclick = async () => { const r = await verifier(); $('#verif-r').textContent = r || 'Tout est en ordre : aucun ticket ni aucune clôture modifié.'; $('#verif-r').className = r ? 'erreur' : 'ok'; };
    }

    // ================= CHIFFRES =================
    function ecranChiffres() {
      nettoyer();
      if (!A.peut('chiffres')) return A.refus();
      const auj = aujourdhui(), prem = E().tickets.length ? E().tickets[0].jour : auj;
      const d = window.__chiffres || { de: auj, a: auj };
      const calc = () => {
        const val = E().tickets.filter((t) => t.type === 'vente' && !annuleePar(t) && t.jour >= d.de && t.jour <= d.a);
        const ca = val.reduce((s, t) => s + t.ttc, 0), ht = val.reduce((s, t) => s + t.ht, 0);
        const prod = {}, cat = {}, heures = {}; let marge = 0, avecAchat = false;
        val.forEach((t) => {
          const h = Number(t.date.slice(11, 13)); heures[h] = (heures[h] || 0) + 1;
          t.lignes.forEach((l) => { prod[l.nom] = prod[l.nom] || { qte: 0, ttc: 0 }; prod[l.nom].qte += l.qte; prod[l.nom].ttc += l.net; cat[l.categorie] = (cat[l.categorie] || 0) + l.net;
            if (l.achat !== null && l.achat !== undefined) { avecAchat = true; marge += Math.round(l.net / (1 + l.tva / 100)) - l.achat * l.qte; } });
        });
        const cmds = E().commandes.filter((c) => c.jour >= d.de && c.jour <= d.a && c.preteA && c.etat !== 'annulee');
        const tp = cmds.length ? cmds.reduce((s, c) => s + (c.preteA - c.creeA), 0) / cmds.length / 60000 : null;
        return { val, ca, ht, prod, cat, heures, marge, avecAchat, tp, nbCmd: cmds.length };
      };
      const barres = (obj, total, fmt) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const p = total > 0 ? Math.round(v * 100 / total) : 0; return `<div class="ligne-barre"><span class="nom-barre">${echap(k)}</span><div class="barre"><span style="width:${Math.max(0, p)}%"></span></div><span class="val-barre">${p} %${fmt ? ' · ' + fmt(v) : ''}</span></div>`; }).join('') || '<p>Rien sur cette période.</p>';
      const dessiner = () => {
        const s = calc(), nb = s.val.length, tot = s.ca;
        const prodTtc = Object.fromEntries(Object.entries(s.prod).map(([k, v]) => [k, v.ttc]));
        const hmax = Math.max(1, ...Object.values(s.heures)), hs = Object.keys(s.heures).map(Number);
        const top = Object.entries(s.prod).sort((a, b) => b[1].qte - a[1].qte).slice(0, 5);
        $('#resultats').innerHTML = `<div class="grille-chiffres"><div class="carte"><span>Chiffre d'affaires TTC</span><b>${eur(s.ca)}</b></div><div class="carte"><span>Chiffre d'affaires HT</span><b>${eur(s.ht)}</b></div>
          <div class="carte"><span>Nombre de tickets</span><b>${nb}</b></div><div class="carte"><span>Panier moyen</span><b>${eur(nb ? Math.round(s.ca / nb) : 0)}</b></div>
          <div class="carte"><span>Marge totale</span><b>${s.avecAchat ? eur(s.marge) : '-'}</b>${s.avecAchat ? '' : '<small>Ajoutez un prix d\'achat aux produits.</small>'}</div>
          <div class="carte"><span>Temps moyen de préparation</span><b>${s.tp === null ? '-' : Math.round(s.tp * 10) / 10 + ' min'}</b><small>${s.nbCmd} commande${s.nbCmd > 1 ? 's' : ''}</small></div></div>
          <div class="carte"><h2>Meilleures ventes</h2><ol>${top.map(([k, v]) => `<li>${echap(k)} : ${v.qte} vendu${v.qte > 1 ? 's' : ''}</li>`).join('') || '<li>Rien</li>'}</ol></div>
          <div class="carte"><h2>Part de chaque produit</h2>${barres(prodTtc, tot, eur)}</div>
          <div class="carte"><h2>Part de chaque catégorie</h2>${barres(s.cat, tot, eur)}</div>
          <div class="carte"><h2>Heures de pointe</h2>${hs.length ? Array.from({ length: Math.max(...hs) - Math.min(...hs) + 1 }, (_, i) => Math.min(...hs) + i).map((h) => `<div class="ligne-barre"><span class="nom-barre">${h} h</span><div class="barre"><span style="width:${Math.round((s.heures[h] || 0) * 100 / hmax)}%"></span></div><span class="val-barre">${s.heures[h] || 0} ticket${(s.heures[h] || 0) > 1 ? 's' : ''}</span></div>`).join('') : '<p>Rien sur cette période.</p>'}</div>`;
      };
      A.page(A.barreGerant('Chiffres') + `<div class="carte"><div class="rangee"><button class="bouton clair" id="p-jour">Aujourd'hui</button><button class="bouton clair" id="p-sem">7 derniers jours</button><button class="bouton clair" id="p-saison">Toute la saison</button></div>
        <div class="rangee"><div><label for="c-de">Du</label><input type="date" id="c-de" value="${d.de}"></div><div><label for="c-a">Au</label><input type="date" id="c-a" value="${d.a}"></div></div></div><div id="resultats"></div><a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a>`);
      A.brancherQuitter();
      const poser = (de, a) => { d.de = de; d.a = a; window.__chiffres = d; $('#c-de').value = de; $('#c-a').value = a; dessiner(); };
      $('#p-jour').onclick = () => poser(auj, auj);
      $('#p-sem').onclick = () => { const x = new Date(); x.setDate(x.getDate() - 6); poser(jourDe(x), auj); };
      $('#p-saison').onclick = () => poser(prem, auj);
      $('#c-de').onchange = () => poser($('#c-de').value || auj, d.a); $('#c-a').onchange = () => poser(d.de, $('#c-a').value || auj);
      dessiner();
    }

    // ================= COMMANDES (vendeur) =================
    function ecranCommandes() {
      nettoyer();
      if (!A.peut('commandes')) return A.refus();
      const montrerFinies = !!window.__cmdFinies;
      A.page(A.barreGerant('Commandes') + `<div class="rangee"><a class="bouton orange" href="#ecran-commandes" target="_blank" rel="noopener">Ouvrir l'écran des commandes</a><label class="interrupteur"><input type="checkbox" id="finies" ${montrerFinies ? 'checked' : ''}> Montrer aussi les commandes remises</label></div>
        <p class="petit" id="etat-reseau"></p><p class="petit">${MENTION_NTFY}</p><div id="cartes"></div>`);
      A.brancherQuitter(); majEtatReseau($('#etat-reseau'));
      const liste = () => E().commandes.filter((c) => c.jour === aujourdhui() && (montrerFinies ? true : ['prepa', 'bientot', 'prete'].includes(c.etat))).sort((a, b) => a.num - b.num);
      const mmss = (ms) => deux(Math.floor(ms / 60000)) + ':' + deux(Math.floor(ms / 1000) % 60);
      const dessiner = () => {
        const l = liste();
        $('#cartes').innerHTML = l.length ? l.map((c) => `<div class="carte cmd ${c.etat}" data-n="${c.num}"><div class="entete-cmd"><span class="num-cmd">n° ${c.num}</span><span class="etat-cmd">${ETATS[c.etat]}</span><span class="minuteur" data-n="${c.num}"></span></div>
          <p>${c.lignes.map((x) => x.qte + ' × ' + echap(x.nom)).join(', ')}</p>
          ${['prepa', 'bientot', 'prete'].includes(c.etat) ? `<div class="boutons-cmd"><button class="bouton geant violet chg" data-n="${c.num}" data-e="bientot">Bientôt prête</button><button class="bouton geant orange chg" data-n="${c.num}" data-e="prete">Prête</button><button class="bouton geant chg" data-n="${c.num}" data-e="remise">Remise au client</button></div>
          <button class="bouton clair autrement" data-n="${c.num}">Prévenir autrement (SMS ou WhatsApp)</button><div class="zone-autre" id="autre-${c.num}"></div>` : ''}</div>`).join('') : '<p class="carte">Aucune commande en cours.</p>';
        document.querySelectorAll('.chg').forEach((b) => b.onclick = () => changer(Number(b.dataset.n), b.dataset.e));
        document.querySelectorAll('.autrement').forEach((b) => b.onclick = () => autrement(Number(b.dataset.n)));
        tic();
      };
      const tic = () => document.querySelectorAll('.minuteur').forEach((m) => { const c = E().commandes.find((x) => x.jour === aujourdhui() && x.num === Number(m.dataset.n)); if (!c) return; const fin = c.preteA || Date.now(); m.textContent = mmss(fin - c.creeA) + ' / ' + c.prevuMin + ' min'; m.classList.toggle('retard', !c.preteA && fin - c.creeA > c.prevuMin * 60000); });
      const changer = (num, etat) => {
        const c = E().commandes.find((x) => x.jour === aujourdhui() && x.num === num); if (!c) return;
        c.etat = etat; if (etat === 'prete' && !c.preteA) c.preteA = Date.now(); if (etat === 'remise') c.remiseA = Date.now(); A.enregistrer(); annoncer(c); dessiner();
        if (etat === 'prete' && R().prevenir === 'sms') autrement(num);
      };
      const autrement = (num) => {
        const z = $('#autre-' + num); if (!z) return;
        z.innerHTML = `<label for="tel-${num}">Numéro du client (donné par le client)</label><input id="tel-${num}" type="tel" inputmode="tel" autocomplete="off" placeholder="06 ...">
          <div class="rangee"><a class="bouton" id="sms-${num}" href="#">SMS</a><a class="bouton orange" id="wa-${num}" href="#" target="_blank" rel="noopener">WhatsApp</a></div><p class="petit">Le numéro sert uniquement à prévenir que la commande est prête, il n'est pas conservé.</p>`;
        const txt = 'Votre commande n° ' + num + ' est prête';
        const maj = () => { let n = $('#tel-' + num).value.replace(/[^\d+]/g, ''); const int = n.startsWith('+') ? n.slice(1) : n.startsWith('00') ? n.slice(2) : n.startsWith('0') ? '33' + n.slice(1) : n; $('#sms-' + num).href = 'sms:' + n + '?body=' + encodeURIComponent(txt); $('#wa-' + num).href = 'https://wa.me/' + int + '?text=' + encodeURIComponent(txt); };
        $('#tel-' + num).oninput = maj; maj();
      };
      $('#finies').onchange = (e) => { window.__cmdFinies = e.target.checked; ecranCommandes(); };
      dessiner(); minuteurs.push(setInterval(tic, 1000));
    }

    // ================= ÉCRAN PUBLIC DES COMMANDES =================
    function ecranPublicCommandes(idApp) {
      nettoyer(); document.body.classList.add('plein');
      const mon = lireLocal().reglCaisse && lireLocal().reglCaisse.idAppareil, id = idApp || mon;
      const distant = {}, deja = new Set(); let son = false;
      ecran().innerHTML = `<div class="ecran-public"><div class="bandeau-public"><h1>Commandes</h1><button class="bouton clair" id="son">Activer le son</button></div>
        <div class="colonnes-public"><section><h2>En préparation</h2><div id="col-prepa" class="numeros"></div></section><section class="prete"><h2>Prêtes</h2><div id="col-prete" class="numeros"></div></section></div>
        <p class="petit" id="info-reseau"></p></div>`;
      const dessiner = (bip_) => {
        const etats = Object.assign({}, distant);
        if (id === mon) { const j = aujourdhui(); (lireLocal().commandes || []).filter((c) => c.jour === j).forEach((c) => { etats[c.num] = c.etat; }); }
        const prep = [], pret = [];
        Object.entries(etats).forEach(([n, e]) => { if (e === 'prepa' || e === 'bientot') prep.push([n, e]); if (e === 'prete') pret.push(n); });
        $('#col-prepa').innerHTML = prep.sort((a, b) => a[0] - b[0]).map(([n, e]) => `<span class="num ${e}">${n}${e === 'bientot' ? '<small>bientôt</small>' : ''}</span>`).join('') || '<p>Aucune</p>';
        $('#col-prete').innerHTML = pret.sort((a, b) => a - b).map((n) => `<span class="num prete">${n}</span>`).join('') || '<p>Aucune</p>';
        const nouv = pret.filter((n) => !deja.has(n)); pret.forEach((n) => deja.add(n));
        if (nouv.length && bip_ && son) bip(2);
      };
      $('#son').onclick = () => { son = !son; $('#son').textContent = son ? 'Son activé' : 'Activer le son'; if (son) bip(1); };
      if (id) ecouter('camping-an-' + id + '-ecran', (m) => { if (m.jour === aujourdhui()) { distant[m.num] = m.etat; dessiner(true); } }, (ok) => { $('#info-reseau').textContent = ok ? 'Connecté. ' + MENTION_NTFY : 'Hors connexion : seules les commandes de cet appareil s\'affichent.'; });
      dessiner(false); window.addEventListener('storage', () => dessiner(true));
      minuteurs.push(setInterval(() => dessiner(true), 1500));
    }
    const ecran = () => A.ecran;

    // ================= CLIENT =================
    const LIBELLES = { prepa: ['En préparation', 'Nous préparons votre commande.'], bientot: ['Bientôt prête', 'Encore un petit instant.'], prete: ['Prête !', 'Venez la chercher au comptoir.'], remise: ['Remise', 'Bon appétit !'], annulee: ['Annulée', 'Cette commande est annulée.'] };
    function ecranClientCommande(sujet, num) {
      nettoyer();
      const m = /^camping-an-([a-z0-9]+)-(\d{4}-\d\d-\d\d)-(\d+)$/.exec(sujet || '');
      if (!m || String(m[3]) !== String(num)) { A.page('<h1>Ma commande</h1><p class="carte">Ce lien ne marche pas. Scannez de nouveau le code de votre ticket.</p><a class="bouton large" href="#macommande">Taper mon numéro</a>'); return; }
      try { localStorage.setItem('camping10_vendeur', m[1]); } catch (e) { /* rien */ }
      let etat = '', dernier = '';
      A.page(`<h1>Commande n° ${echap(num)}</h1><div class="carte etat-client" id="etat-client" aria-live="assertive"><p class="etat-gros" id="etat-gros">Recherche...</p><p id="etat-detail"></p></div>
        <div class="carte"><button class="bouton large orange" id="notif">Me prévenir sur ce téléphone (son et notification)</button><p class="petit" id="notif-r" role="status"></p><p class="petit">${MENTION_NTFY}</p><p class="petit" id="hors"></p></div>
        <a class="bouton large clair" href="#aujourdhui">Retour à l'accueil</a>`);
      const poser = (e, signaler) => {
        if (!e || e === dernier) return; const avant = dernier; dernier = e; const l = LIBELLES[e] || [e, ''];
        $('#etat-gros').textContent = l[0]; $('#etat-detail').textContent = l[1]; const z = $('#etat-client'); z.className = 'carte etat-client ' + e;
        if (avant && (e === 'prete' || e === 'bientot')) {
          if (navigator.vibrate) navigator.vibrate([300, 150, 300]); bip(e === 'prete' ? 3 : 1);
          if ('Notification' in window && Notification.permission === 'granted') { try { navigator.serviceWorker && navigator.serviceWorker.getRegistration().then((r) => r ? r.showNotification('Commande n° ' + num, { body: l[0] }) : new Notification('Commande n° ' + num, { body: l[0] })).catch(() => new Notification('Commande n° ' + num, { body: l[0] })); } catch (x) { try { new Notification('Commande n° ' + num, { body: l[0] }); } catch (y) { /* rien */ } } }
        }
      };
      $('#notif').onclick = async () => { bip(1); if (navigator.vibrate) navigator.vibrate(100); if (!('Notification' in window)) { $('#notif-r').textContent = 'Les notifications ne marchent pas sur ce téléphone. Le son et la vibration restent actifs.'; return; } const p = await Notification.requestPermission(); $('#notif-r').textContent = p === 'granted' ? 'C\'est activé.' : 'Notifications refusées. Gardez cette page ouverte : le son et la vibration marchent.'; };
      const local = () => { const L = lireLocal(); if (L.reglCaisse && L.reglCaisse.idAppareil === m[1]) { const c = (L.commandes || []).find((x) => x.jour === m[2] && x.num === Number(num)); if (c) poser(c.etat); } };
      local(); minuteurs.push(setInterval(local, 1500));
      ecouter(sujet, (x) => { if (Number(x.num) === Number(num)) poser(x.etat); }, (ok) => { $('#hors').textContent = ok ? '' : 'Pas de connexion internet : demandez au comptoir.'; });
    }
    function ecranMaCommande() {
      nettoyer();
      const v = localStorage.getItem('camping10_vendeur');
      A.page(`<h1>Ma commande</h1><form class="carte" id="form-mc"><label for="mc-num">Numéro de ma commande (sur le ticket)</label><input id="mc-num" type="number" inputmode="numeric" min="1" required>
        <button class="bouton large orange gros-bouton" type="submit">Suivre ma commande</button><p class="erreur" id="mc-err" role="alert"></p></form>
        <p class="petit carte">${v ? 'Taper le numéro suffit.' : 'La première fois, scannez le code (QR) de votre ticket avec l\'appareil photo.'}</p>`);
      $('#form-mc').onsubmit = (e) => { e.preventDefault(); const n = parseInt($('#mc-num').value, 10); if (!v) { $('#mc-err').textContent = 'Scannez d\'abord le code de votre ticket.'; return; } location.hash = '#commande/camping-an-' + v + '-' + aujourdhui() + '-' + n + '/' + n; };
    }

    // ================= PRODUIT (réglage) =================
    function ecranReglerBouton(idB) {
      nettoyer();
      if (!A.peut('boutons')) return A.refus();
      const nouveau = idB === 'nouveau', ex = E().boutons.find((x) => x.id === idB);
      if (!nouveau && !ex) { location.hash = '#gerant/caisse'; return; }
      const b = nouveau ? { nom: 'Nouveau', prix: 1, categorie: 'Divers', couleur: '#8fd0f0', forme: 'arrondi', police: 'titres', taille: 'grand', affichage: 'texte', photo: '', tva: 10, achat: null, prep: 0, stock: null, seuil: 5, options: [], contenance: '', hh: { actif: false, debut: '17:00', fin: '19:00', remise: 20 } } : JSON.parse(JSON.stringify(ex));
      const choix = (nom, valeurs, actuel) => `<div class="choix" role="radiogroup">${valeurs.map(([v, t]) => `<label class="option"><input type="radio" name="${nom}" value="${v}" ${String(v) === String(actuel) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
      A.page(A.barreGerant(nouveau ? 'Nouveau produit' : 'Régler le produit') + `
        <div class="deux-colonnes"><form class="carte" id="form-b">
          <label for="b-nom">Nom</label><input id="b-nom" required maxlength="24" value="${echap(b.nom)}">
          <div class="rangee"><div><label for="b-prix">Prix de vente TTC (€)</label><input id="b-prix" type="number" inputmode="decimal" min="0" step="0.01" required value="${b.prix}"></div>
          <div><label for="b-cat">Catégorie</label><input id="b-cat" maxlength="24" value="${echap(b.categorie)}"></div></div>
          <label>Taux de TVA</label>${choix('tva', TAUX, b.tva)}
          <p class="calcul" id="calc-prix" aria-live="polite"></p>
          <div class="rangee"><div><label for="b-achat">Prix d'achat HT (facultatif, €)</label><input id="b-achat" type="number" inputmode="decimal" min="0" step="0.01" value="${b.achat === null || b.achat === undefined ? '' : b.achat}"></div>
          <div><label for="b-cont">Contenance (facultatif, ex : 33 cl)</label><input id="b-cont" maxlength="12" value="${echap(b.contenance)}"></div></div>
          <p class="calcul" id="calc-marge" aria-live="polite"></p>
          <div class="rangee"><div><label for="b-prep">Temps de préparation (minutes, 0 = tout de suite)</label><input id="b-prep" type="number" inputmode="numeric" min="0" step="1" value="${b.prep}"></div>
          <div><label for="b-stock">Stock (vide = illimité)</label><input id="b-stock" type="number" inputmode="numeric" min="0" step="1" value="${b.stock === null || b.stock === undefined ? '' : b.stock}"></div>
          <div><label for="b-seuil">Prévenir quand il en reste</label><input id="b-seuil" type="number" inputmode="numeric" min="0" step="1" value="${b.seuil}"></div></div>
          <h3>Options payantes</h3><div id="liste-opt"></div><button class="bouton clair" type="button" id="ajout-opt">Ajouter une option</button>
          <h3>Prix réduit à certaines heures</h3>
          <label class="interrupteur"><input type="checkbox" id="hh-actif" ${b.hh.actif ? 'checked' : ''}> Activer</label>
          <div class="rangee"><div><label for="hh-debut">De</label><input type="time" id="hh-debut" value="${b.hh.debut}"></div><div><label for="hh-fin">À</label><input type="time" id="hh-fin" value="${b.hh.fin}"></div><div><label for="hh-rem">Remise (%)</label><input type="number" id="hh-rem" min="0" max="100" step="1" value="${b.hh.remise}"></div></div>
          <label>Couleur</label><div class="choix">${A.COULEURS.map((c) => `<label class="pastille-couleur" style="background:${c}"><input type="radio" name="couleur" value="${c}" ${c.toLowerCase() === (b.couleur || '').toLowerCase() ? 'checked' : ''} aria-label="couleur ${c}"></label>`).join('')}</div>
          <label>Forme</label>${choix('forme', [['arrondi', 'Arrondi'], ['carre', 'Carré'], ['rond', 'Rond']], b.forme)}
          <label>Police</label>${choix('police', [['titres', 'Titres'], ['texte', 'Texte']], b.police)}
          <label>Taille du texte</label>${choix('taille', [['normal', 'Normal'], ['grand', 'Grand'], ['tres-grand', 'Très grand']], b.taille)}
          <label>Afficher</label>${choix('affichage', [['texte', 'Texte'], ['photo', 'Photo'], ['photo-texte', 'Photo + texte']], b.affichage)}
          <div class="rangee"><label class="bouton orange fichier">Prendre une photo<input type="file" accept="image/*" capture="environment" id="b-photo-cam"></label><label class="bouton clair fichier">Choisir une photo<input type="file" accept="image/*" id="b-photo"></label></div>
          <button class="bouton large" type="submit" id="b-enregistrer">Enregistrer</button>
          ${nouveau ? '' : '<button class="bouton large rouge" type="button" id="b-suppr">Supprimer ce produit</button>'}
          <a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a></form>
        <div><h2>Aperçu</h2><div class="grille-caisse apercu-bouton" id="apercu-b"></div></div></div>`);
      A.brancherQuitter();
      const f = $('#form-b');
      const lire = () => {
        b.nom = $('#b-nom').value.trim() || 'Sans nom'; b.prix = Math.max(0, nombre($('#b-prix').value) || 0); b.categorie = $('#b-cat').value.trim() || 'Divers';
        const a = nombre($('#b-achat').value); b.achat = a === null ? null : Math.max(0, a); b.contenance = $('#b-cont').value.trim();
        b.prep = Math.max(0, parseInt($('#b-prep').value, 10) || 0); const s = parseInt($('#b-stock').value, 10); b.stock = isNaN(s) ? null : Math.max(0, s); b.seuil = Math.max(0, parseInt($('#b-seuil').value, 10) || 0);
        b.hh = { actif: $('#hh-actif').checked, debut: $('#hh-debut').value || '17:00', fin: $('#hh-fin').value || '19:00', remise: Math.min(100, Math.max(0, parseFloat($('#hh-rem').value) || 0)) };
        ['tva', 'couleur', 'forme', 'police', 'taille', 'affichage'].forEach((k) => { const r = f.querySelector(`input[name="${k}"]:checked`); if (r) b[k] = k === 'tva' ? Number(r.value) : r.value; });
      };
      const calc = () => {
        const ttc = cents(b.prix), ht = Math.round(ttc / (1 + b.tva / 100));
        $('#calc-prix').textContent = `Prix TTC ${eur(ttc)} = prix HT ${eur(ht)} + TVA ${eur(ttc - ht)} (${pctTxt(b.tva)})`;
        if (b.achat === null) $('#calc-marge').textContent = ''; else { const a = cents(b.achat), m = ht - a; $('#calc-marge').textContent = `Marge : ${eur(m)}` + (ht > 0 ? ` (${Math.round(m * 1000 / ht) / 10} % du prix de vente HT)` : '') + (a > 0 ? `. Le prix de vente est ${Math.round(ht * 100 / a) / 100} fois le prix d'achat.` : ''); }
      };
      const optHtml = () => { $('#liste-opt').innerHTML = b.options.map((o, i) => `<div class="rangee opt-ligne"><div><label>Nom</label><input class="o-nom" data-i="${i}" maxlength="20" value="${echap(o.nom)}"></div><div><label>Prix en plus (€)</label><input class="o-prix" data-i="${i}" type="number" inputmode="decimal" min="0" step="0.1" value="${o.prix}"></div><button class="bouton rouge o-suppr" type="button" data-i="${i}">Retirer</button></div>`).join(''); document.querySelectorAll('.o-suppr').forEach((x) => x.onclick = () => { lireOpt(); b.options.splice(x.dataset.i, 1); optHtml(); }); };
      const lireOpt = () => { document.querySelectorAll('.o-nom').forEach((x) => { b.options[x.dataset.i].nom = x.value.trim() || 'Option'; }); document.querySelectorAll('.o-prix').forEach((x) => { b.options[x.dataset.i].prix = Math.max(0, nombre(x.value) || 0); }); };
      $('#ajout-opt').onclick = () => { lireOpt(); b.options.push({ nom: 'Option', prix: 0.5 }); optHtml(); };
      const apercu = () => { lire(); lireOpt(); calc(); const a = $('#apercu-b'); a.innerHTML = ''; a.appendChild(elementBouton(b, 'div')); };
      f.addEventListener('input', apercu); f.addEventListener('change', apercu);
      const surPhoto = async (inp) => { if (!inp.files[0]) return; try { b.photo = await A.reduirePhoto(inp.files[0]); if (b.affichage === 'texte') f.querySelector('input[name="affichage"][value="photo-texte"]').checked = true; apercu(); } catch (e) { alert('Photo illisible.'); } };
      $('#b-photo').onchange = (e) => surPhoto(e.target); $('#b-photo-cam').onchange = (e) => surPhoto(e.target);
      optHtml(); apercu();
      f.onsubmit = (e) => { e.preventDefault(); lire(); lireOpt(); if (nouveau) { b.id = A.id(); E().boutons.push(b); } else E().boutons[E().boutons.findIndex((x) => x.id === idB)] = b; if (A.enregistrer()) location.hash = '#gerant/caisse'; };
      if ($('#b-suppr')) $('#b-suppr').onclick = () => { if (confirm('Supprimer le produit « ' + b.nom + ' » ? Les ventes déjà faites restent gardées.')) { E().boutons = E().boutons.filter((x) => x.id !== idB); A.enregistrer(); location.hash = '#gerant/caisse'; } };
    }

    // ================= RÉGLAGES CAISSE =================
    function ecranReglagesCaisse() {
      nettoyer();
      if (!A.peut('reglages')) return A.refus();
      const r = R(), v = r.vendeur, gerant = A.peut('reglages');
      const coche = (id, val, txt) => `<label class="interrupteur"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> ${txt}</label>`;
      A.page(A.barreGerant('Réglages de la caisse') + `
        <div class="carte avertissement"><p>${TEXTE_LOI}</p></div>
        <form class="carte" id="form-rc"><h2>Vente</h2>
          ${coche('rc-rapide', r.venteRapide, 'Vente rapide : un appui sur un produit = une vente payée en espèces')}
          ${coche('rc-ticket', r.toujoursTicket, 'Toujours afficher le ticket après une vente (obligatoire pour une note de restauration)')}
          <p class="petit">Le ticket n'est pas obligatoire sinon : donnez-le si le client le demande.</p>
          <h2>Prévenir le client que sa commande est prête</h2>
          <div class="choix" role="radiogroup">${[['appli', 'Par l\'appli (sur son téléphone)'], ['comptoir', 'Écran du comptoir'], ['sms', 'SMS ou WhatsApp']].map(([k, t]) => `<label class="option"><input type="radio" name="prev" value="${k}" ${r.prevenir === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
          <p class="petit">${MENTION_NTFY}</p>
          <h2>Moyens de paiement</h2><p class="petit">Les espèces sont toujours acceptées : on ne peut pas les refuser.</p>
          ${coche('rc-ancv', r.ancv, 'J\'ai une convention avec l\'ANCV : accepter les chèques-vacances')}
          ${coche('rc-tr', r.tr, 'Accepter les titres-restaurant (25 € par jour au plus par client)')}
          <label for="rc-min">Minimum pour payer par carte ou chèque (€, 0 = pas de minimum)</label><input id="rc-min" type="number" inputmode="decimal" min="0" step="0.5" value="${r.minCarte || 0}">
          <label for="rc-msg">Message à afficher au comptoir (facultatif)</label><input id="rc-msg" maxlength="80" value="${echap(r.messageMin)}">
          <h2>TVA</h2>${coche('rc-fr', r.franchise, 'Je suis en franchise en base de TVA (pas de TVA sur le ticket)')}
          <p class="petit">Le ticket portera : « TVA non applicable, art. 293 B du CGI ».</p>
          <h2>Le vendeur (à compléter)</h2><p class="petit">Ces informations apparaissent sur le ticket. Écrivez-les ici, ne les mettez nulle part ailleurs.</p>
          <label for="v-nom">Nom commercial</label><input id="v-nom" maxlength="60" value="${echap(v.nom)}"><label for="v-adr">Adresse</label><input id="v-adr" maxlength="100" value="${echap(v.adresse)}">
          <label for="v-siret">SIRET</label><input id="v-siret" maxlength="20" value="${echap(v.siret)}"><label for="v-tva">N° de TVA intracommunautaire</label><input id="v-tva" maxlength="20" value="${echap(v.tva)}">
          <button class="bouton large" type="submit">Enregistrer</button><p class="ok" id="rc-ok" role="status"></p></form>
        <div class="carte"><h2>Écran des commandes</h2><p>Pour une tablette posée au comptoir. Sur une autre tablette, ouvrez le lien suivant (ou scannez le code) :</p>
          <div class="qr">${qr(A.lienAppli() + '#ecran-commandes/' + r.idAppareil)}</div><a class="bouton large orange" href="#ecran-commandes" target="_blank" rel="noopener">Ouvrir l'écran des commandes ici</a></div>
        <div class="carte rappel"><h2>Conservation</h2><p>Gardez vos exports (tableur et archive) pendant <b>6 ans</b>. Les ventes ne se suppriment pas : on corrige avec une annulation.</p><a class="bouton large clair" href="#gerant/cloture">Clôture et exports</a></div>
        <a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a>`);
      A.brancherQuitter();
      $('#form-rc').onsubmit = (e) => {
        e.preventDefault();
        r.venteRapide = $('#rc-rapide').checked; r.toujoursTicket = $('#rc-ticket').checked; r.prevenir = document.querySelector('input[name="prev"]:checked').value;
        r.ancv = $('#rc-ancv').checked; r.tr = $('#rc-tr').checked; r.minCarte = Math.max(0, nombre($('#rc-min').value) || 0); r.messageMin = $('#rc-msg').value.trim(); r.franchise = $('#rc-fr').checked;
        v.nom = $('#v-nom').value.trim(); v.adresse = $('#v-adr').value.trim(); v.siret = $('#v-siret').value.trim(); v.tva = $('#v-tva').value.trim();
        if (A.enregistrer()) $('#rc-ok').textContent = 'Enregistré.';
      };
    }

    // ================= AFFICHE DES PRIX =================
    function ecranAffichePrix() {
      nettoyer();
      if (!A.peut('boutons')) return A.refus();
      const cats = {}; E().boutons.forEach((b) => { (cats[b.categorie || 'Divers'] = cats[b.categorie || 'Divers'] || []).push(b); });
      const v = R().vendeur;
      A.page(A.barreGerant('Affiche des prix') + `<div class="carte imprimable affiche-prix"><h1>${echap(v.nom || 'Nos prix')}</h1><p>Prix service compris, en euros (TTC).</p>
        ${Object.entries(cats).map(([c, l]) => `<h2>${echap(c)}</h2>${l.map((b) => `<div class="lt prix-aff"><span>${echap(b.nom)}${b.contenance ? ' <small>(' + echap(b.contenance) + ')</small>' : ''}</span><b>${eur(cents(b.prix))}</b></div>${(b.options || []).map((o) => `<div class="lt petit"><span>+ ${echap(o.nom)}</span><span>${eur(cents(o.prix))}</span></div>`).join('')}`).join('')}`).join('')}
        ${R().minCarte > 0 ? `<p class="petit">${echap(R().messageMin || 'Carte à partir de ' + eur(cents(R().minCarte)))}</p>` : ''}</div>${boutonImprimer()}<a class="bouton large clair" href="#gerant/caisse">Retour à la caisse</a>`);
      A.brancherQuitter(); brancherImprimer();
    }

    return {
      nettoyer, caisse: ecranCaisse, bouton: ecranReglerBouton, ticket: ecranTicket, tickets: ecranTickets, notes: ecranNotes, cloture: ecranCloture, chiffres: ecranChiffres,
      commandes: ecranCommandes, publicCommandes: ecranPublicCommandes, client: ecranClientCommande, maCommande: ecranMaCommande, reglages: ecranReglagesCaisse, affichePrix: ecranAffichePrix,
    };
  };
})();
