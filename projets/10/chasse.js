// Chasse au trésor (côté familles). Le camping crée la chasse et l'envoie par un code à scanner ou un lien :
// toute la chasse est dans le lien, rien n'est gardé sur un serveur. Une fois ouverte, elle reste sur ce téléphone.
(function () {
  'use strict';
  const CLE = 'camping10_chasses';
  const DIFFICULTES = {
    carte: ['Petits', 'La carte montre tout le chemin jusqu\'à la croix.'],
    indices: ['Moyens', 'Un indice à la fois, avec la zone à fouiller sur la carte.'],
    enigmes: ['Grands', 'Des indices, sans carte. Un coup de pouce est possible.'],
  };
  const TRESORS = ['Porte-clés', 'Stylo', 'Bonbons', 'Autre surprise'];
  const KX = Math.cos(46.6 * Math.PI / 180) * 111320, KY = 111320;
  const echap = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  const empreinte = (s) => { let h = 2166136261; for (const c of norm(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
  const nb = (v) => typeof v === 'number' && isFinite(v);

  // ---------- la chasse dans un lien ----------
  // court : { i, n nom, p famille, d difficulté, l lieu (c camping, p plage, a ailleurs), o nom du lieu, t trésor, j jour, w empreinte du mot secret, s: [[x, y, indice]…] (0 = départ, dernier = trésor) }
  function coder(c) {
    const b = new TextEncoder().encode(JSON.stringify(c)); let s = ''; b.forEach((x) => { s += String.fromCharCode(x); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decoder(t) {
    try {
      const s = atob(String(t).replace(/-/g, '+').replace(/_/g, '/')), c = JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (x) => x.charCodeAt(0))));
      if (!c || !Array.isArray(c.s) || c.s.length < 2 || c.s.length > 12 || !DIFFICULTES[c.d] || !['c', 'p', 'a'].includes(c.l)) return null;
      const txt = (v, n) => String(v || '').slice(0, n);
      return { i: txt(c.i, 24).replace(/[^\w-]/g, ''), n: txt(c.n, 60), p: txt(c.p, 60), d: c.d, l: c.l, o: txt(c.o, 80), t: txt(c.t, 60), j: /^\d{4}-\d\d-\d\d$/.test(c.j) ? c.j : '', w: txt(c.w, 12), s: c.s.map((e) => [nb(e[0]) ? e[0] : null, nb(e[1]) ? e[1] : null, txt(e[2], 200)]) };
    } catch (e) { return null; }
  }

  // ---------- cartes : le camping (plan officiel) et la plage (IGN, OpenStreetMap) ----------
  const pts = (l) => 'M' + l.map((p) => Math.round(p[0] * 10) / 10 + ' ' + Math.round(p[1] * 10) / 10).join('L');
  function anneaux(g) { return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; }
  const versPlage = (p) => { const E = window.CARTE_MAREE.entree; return [(p[0] - E[0]) * KX, (E[1] - p[1]) * KY]; };
  // ligne de marée haute, du sud au nord ; tout ce qui est à l'ouest est sous l'eau à marée haute
  function ligneHaute() {
    const h = window.CARTE_MAREE.limites.filter((x) => x.niveau === 'haute').flatMap((x) => x.geo.type === 'MultiLineString' ? x.geo.coordinates : [x.geo.coordinates]).map((q) => q.map(versPlage)).sort((a, b) => b.length - a.length)[0];
    return h && (h[0][1] < h[h.length - 1][1] ? h : h.slice().reverse());
  }
  function versPlan(lon, lat) { // position du téléphone → plan du camping (Lambert 93)
    const P = window.PLAN, n = 0.7256077650532670, C = 11754255.426096, e = 0.0818191910428158, r = Math.PI / 180, p = lat * r, es = e * Math.sin(p);
    const R = C * Math.exp(-n * Math.log(Math.tan(Math.PI / 4 + p / 2) * Math.pow((1 - es) / (1 + es), e / 2))), g = n * (lon * r - 3 * r);
    const X = 700000 + R * Math.sin(g) - P.origineL93[0], Y = 12655612.049876 - R * Math.cos(g) - P.origineL93[1], [th, tx, ty] = P.transf, c = Math.cos(th), s = Math.sin(th);
    return [c * (X - tx) + s * (Y - ty), s * (X - tx) - c * (Y - ty)];
  }
  const VUES = { c: [-18, 0, 190, 226], p: [-1150, -420, 1330, 1050] };
  const echelle = (l) => l === 'p' ? 5.4 : 1; // taille des dessins selon la carte
  let nCarte = 0;
  function fond(l) {
    const id = 'cp' + (++nCarte); let s = '';
    if (l === 'c') {
      const P = window.PLAN; if (!P) return '';
      s += `<path d="${pts(P.contour)}Z" fill="#f3e4bd" stroke="#8a6534" stroke-width="1.6" stroke-linejoin="round"/>`;
      s += P.routes.map(([a, b, t]) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#fffaf0" stroke-width="${/Route|residential|service/.test(t) ? 5 : 2}" stroke-linecap="round"/>`).join('');
      s += P.emp.map((e) => `<path d="${pts(e[2])}Z" fill="#b9cf8f" stroke="#f3e4bd" stroke-width=".7"/>`).join('');
      s += P.bat.map((b) => `<path d="${pts(b[2])}Z" fill="${b[1] === 'piscine' ? '#8fd0f0' : b[1] === 'petanque' ? '#d8cbb0' : '#8a5a2c'}" stroke="#5a3a18" stroke-width=".5"/>`).join('');
      const noms = P.bat.map((b) => [b[0], b[3]]).concat(P.autres.map((a) => [a[0], a[2]])).filter((x) => !/Remise|Local|Refuge|^Sanitaires$/.test(x[0]));
      s += noms.map(([n, c]) => `<text x="${c[0]}" y="${c[1] - 4}" text-anchor="middle" class="ch-t">${echap(n.replace(/ \(.*|,.*/g, '').replace("Salle d'animation", 'Animation').replace('Place des Boulistes', 'Pétanque').replace('Jeux pour enfants', 'Jeux').replace('Piscine couverte', 'Piscine'))}</text>`).join('');
    } else {
      const D = window.CARTE_MAREE; if (!D) return '';
      const zone = (L) => L.map((x) => anneaux(x.geo).map((p) => p.map((r) => pts(r.map(versPlage)) + 'Z').join('')).join('')).join('');
      const q = ligneHaute();
      s += '<rect x="-3000" y="-3000" width="6000" height="6000" fill="#cfe0b0"/>';
      if (q) { s += `<path d="${pts(q)}L-6000 ${q[q.length - 1][1]}L-6000 ${q[0][1]}Z" fill="#8fd0f0"/>`; }
      s += `<path d="${zone(D.plages)}" fill="#f3e0ae" fill-rule="evenodd"/><path d="${zone(D.estran.filter((e) => e.nature === 'Sable'))}" fill="#dcd3a6" fill-rule="evenodd"/><path d="${zone(D.estran.filter((e) => e.nature !== 'Sable').concat(D.rochers))}" fill="#a89a84" fill-rule="evenodd"/>`;
      if (D.chemin) s += `<path d="${pts(D.chemin.map(versPlage))}" fill="none" stroke="#fffaf0" stroke-width="13" stroke-linejoin="round"/>`;
      s += '<circle cx="0" cy="0" r="20" fill="#8a5a2c"/><text x="-10" y="-38" text-anchor="end" class="ch-t gros">Le camping</text>';
      const f = D.chemin && versPlage(D.chemin[D.chemin.length - 1]); if (f) s += `<text x="${f[0]}" y="${f[1] - 30}" text-anchor="middle" class="ch-t gros">Plage des Dunes</text>`;
    }
    return `<g id="${id}">${s}</g>`;
  }
  // croix, étapes et chemin pointillé
  function carte(c, o) { // o : { chemin, jusque (étape en cours), croix, zone: [x, y, r], moi: [x, y], tout }
    const l = c.l, k = echelle(l), v = VUES[l], S = c.s.filter((p) => nb(p[0])); if (!v) return '';
    let s = `<svg class="ch-carte" viewBox="${v.join(' ')}" role="img" aria-label="Carte au trésor">${fond(l)}`;
    if (o.chemin && S.length > 1) s += `<path d="${pts(S)}" fill="none" stroke="#b3261e" stroke-width="${2 * k}" stroke-dasharray="${5 * k} ${4 * k}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (o.zone) s += `<circle cx="${o.zone[0]}" cy="${o.zone[1]}" r="${o.zone[2]}" fill="#f6a21a" fill-opacity=".35" stroke="#b3261e" stroke-width="${1.4 * k}" stroke-dasharray="${4 * k} ${3 * k}"/>`;
    if (o.points) c.s.forEach((p, i) => {
      if (!nb(p[0])) return; const fin = i === c.s.length - 1 && c.s.length > 1 && o.croix;
      if (fin) s += `<g transform="translate(${p[0]} ${p[1]}) scale(${k})" stroke="#b3261e" stroke-width="3.4" stroke-linecap="round"><path stroke="#fff" stroke-width="6.5" d="M-6 -6L6 6M6 -6L-6 6"/><path d="M-6 -6L6 6M6 -6L-6 6"/></g>`;
      else s += `<g transform="translate(${p[0]} ${p[1]}) scale(${k})"><circle r="6.2" fill="${o.jusque != null && i < o.jusque ? '#2c7a1f' : i === 0 ? '#17407e' : '#b3261e'}" stroke="#fff" stroke-width="1.4"/><text y="2.7" text-anchor="middle" class="ch-n">${i === 0 ? 'D' : i}</text></g>`;
    });
    if (o.moi) s += `<circle cx="${o.moi[0]}" cy="${o.moi[1]}" r="${4.5 * k}" fill="#1f78d1" stroke="#fff" stroke-width="${1.6 * k}"/>`;
    return s + '</svg>';
  }
  function chargerPlan() {
    if (window.PLAN) return Promise.resolve();
    return new Promise((ok) => { const s = document.createElement('script'); s.src = 'plan-donnees.js'; s.onload = s.onerror = () => ok(); document.head.appendChild(s); });
  }
  window.ChasseOutils = { DIFFICULTES, TRESORS, coder, decoder, carte, chargerPlan, empreinte, norm, versPlan, versPlage, ligneHaute, VUES };

  // ---------- la partie ----------
  window.ChasseModule = function (A) {
    const $ = A.$;
    let suivi = null;
    const lire = () => { try { const l = JSON.parse(localStorage.getItem(CLE)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
    const sauver = (l) => { if (!A.apercu) try { localStorage.setItem(CLE, JSON.stringify(l.slice(-20))); } catch (e) { /* mémoire pleine */ } };
    const nettoyer = () => { if (suivi != null && navigator.geolocation) navigator.geolocation.clearWatch(suivi); suivi = null; };
    const jourTxt = (j) => { if (!j) return ''; const [a, m, d] = j.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
    const dire = (t) => { try { window.Mouette && window.Mouette.parler(t); } catch (e) { /* pas de voix */ } };
    const lieu = (c) => c.l === 'c' ? 'dans le camping' : c.l === 'p' ? 'entre le camping et la plage' : c.o || 'autour du camping';

    function accueil() {
      const l = lire().slice().reverse();
      A.page(`<div class="ch"><h1>Chasse au trésor</h1>
        ${l.length ? l.map((x) => `<a class="carte ch-lien" href="#chasse/jeu/${echap(x.c.i)}"><b>${echap(x.c.n)}</b><span>${x.fini ? 'Trésor trouvé, bravo !' : x.etape ? 'En cours : on continue' : 'Prête à commencer'}${x.c.j ? ' · ' + echap(jourTxt(x.c.j)) : ''}</span></a>`).join('') : `<div class="carte"><p><b>Un trésor est peut-être caché pour ta famille !</b></p><p>Le camping prépare des chasses au trésor, dans le camping ou jusqu'à la plage. Demande à l'accueil : on te montrera un code à scanner et la chasse s'ouvrira ici.</p></div><a class="bouton large orange" href="#ecrire">Demander une chasse au trésor</a>`}
        <div class="carte"><h2>Trois niveaux</h2>${Object.values(DIFFICULTES).map((d) => `<p><b>${d[0]} :</b> ${d[1]}</p>`).join('')}</div></div>`);
    }
    function recevoir(t) {
      const c = decoder(t);
      if (!c || !c.i) { A.page('<h1>Chasse au trésor</h1><p class="carte">Ce lien est incomplet. Demande à l\'accueil de te le renvoyer.</p><a class="bouton large" href="#chasse">Retour</a>'); return; }
      const l = lire(), x = l.find((y) => y.c.i === c.i);
      if (x) x.c = c; else l.push({ c, etape: 0, fini: false });
      sauver(l); history.replaceState(null, '', '#chasse/jeu/' + c.i); jouer(c.i, x ? null : { c, etape: 0, fini: false });
    }
    async function jouer(id, secours) {
      nettoyer(); await chargerPlan();
      if (!/^#chasse\/jeu\//.test(location.hash)) return;
      const l = lire(), x = l.find((y) => y.c.i === id) || secours; if (!x) return accueil();
      const c = x.c, n = c.s.length - 1, e = x.etape, D = c.d, avecCarte = c.l !== 'a' && (c.l !== 'c' || window.PLAN);
      const garder = () => sauver(l), alerte = c.l !== 'c' ? '<p class="carte ch-alerte"><b>Avec un adulte.</b> Attention aux voitures sur le chemin. À la plage, regarde la marée avant de partir : <a href="#meteo">voir la marée</a>.</p>' : '<p class="petit">Un adulte t\'accompagne. Attention aux voitures dans les allées.</p>';
      const tete = `<div class="ch"><h1>${echap(c.n)}</h1>`;
      if (x.fini) {
        A.page(`${tete}<div class="carte ch-bravo"><h2>Trésor trouvé !</h2><p>Bravo${c.p ? ' ' + echap(c.p) : ''} ! Tu as trouvé : <b>${echap(c.t)}</b>.</p><p>Le trésor est à toi.</p>${avecCarte ? carte(c, { chemin: true, points: true, croix: true, jusque: n }) : ''}</div><button class="bouton large clair" id="ch-refaire">Rejouer depuis le début</button><a class="bouton large" href="#aujourdhui">Retour à l'accueil</a></div>`);
        $('#ch-refaire').onclick = () => { x.etape = 0; x.fini = false; x.aide = {}; garder(); jouer(id, x); }; return;
      }
      if (!e) {
        A.page(`${tete}<div class="carte"><p class="ch-grand">${c.p ? echap(c.p) + ', un' : 'Un'} trésor est caché ${echap(lieu(c))} !</p><p><b>Trésor :</b> ${echap(c.t)}</p>${c.j ? `<p><b>Jour :</b> ${echap(jourTxt(c.j))}</p>` : ''}<p><b>Niveau :</b> ${DIFFICULTES[D][0]}. ${DIFFICULTES[D][1]}</p>${c.s[0][2] ? `<p><b>Départ :</b> ${echap(c.s[0][2])}</p>` : ''}</div>${alerte}${avecCarte ? `<div class="carte">${carte(D === 'carte' ? c : { l: c.l, s: [c.s[0]] }, { chemin: D === 'carte', points: true, croix: D === 'carte' })}</div>` : ''}<button class="bouton large orange" id="ch-go">C'est parti !</button></div>`);
        $('#ch-go').onclick = () => { x.etape = 1; garder(); jouer(id, x); }; return;
      }
      const p = c.s[e], der = e === n, aide = (x.aide = x.aide || {})[e], r = c.l === 'c' ? 20 : 95;
      // la zone est décalée au hasard (toujours pareil pour une même étape) : la cible n'est pas au centre
      const g = parseInt(empreinte(c.i + e), 36), a = (g % 360) * Math.PI / 180, zone = nb(p[0]) ? [p[0] + Math.cos(a) * r * 0.5, p[1] + Math.sin(a) * r * 0.5, r] : null;
      const voir = avecCarte && nb(p[0]) && (D !== 'enigmes' || aide);
      const gps = avecCarte && nb(p[0]) && navigator.geolocation && !window.AppCamping;
      A.page(`${tete}<p class="ch-etape">${der ? 'Dernière étape : le trésor !' : 'Étape ' + e + ' sur ' + (n - 1)}</p>
        <div class="carte ch-indice"><p class="ch-grand">${echap(p[2] || (der ? 'Cherche le trésor à l\'endroit de la croix !' : 'Suis le chemin jusqu\'au point ' + e + '.'))}</p><button class="bouton clair" id="ch-lire" type="button">Écouter</button></div>
        ${voir ? `<div class="carte" id="ch-zone">${carte(c, D === 'carte' ? { chemin: true, points: true, croix: true, jusque: e } : { zone })}</div>` : ''}
        ${D === 'enigmes' && avecCarte && nb(p[0]) && !aide ? '<button class="bouton large clair" id="ch-aide">Un coup de pouce : voir la zone</button>' : ''}
        ${gps ? '<button class="bouton large clair" id="ch-gps">Suis-je près ?</button><p class="petit" id="ch-gps-t" role="status"></p>' : ''}
        ${der ? (c.w ? '<form class="carte" id="ch-mot"><label for="ch-m">Le mot secret écrit avec le trésor</label><input id="ch-m" autocomplete="off" maxlength="30"><button class="bouton large orange" type="submit">J\'ai trouvé !</button><p id="ch-non" class="petit" role="status"></p></form>' : '<button class="bouton large orange" id="ch-ok">J\'ai trouvé le trésor !</button>') : '<button class="bouton large orange" id="ch-ok">J\'y suis ! Étape suivante</button>'}
        ${e > 1 ? '<button class="bouton large clair" id="ch-avant">Revenir à l\'étape d\'avant</button>' : ''}${alerte}</div>`);
      const suite = () => { if (der) { x.fini = true; dire('Bravo ! Tu as trouvé le trésor !'); } else x.etape = e + 1; garder(); jouer(id, x); };
      const lireB = $('#ch-lire'); if (window.Mouette && window.Mouette.voixPossible && window.Mouette.voixPossible()) lireB.onclick = () => window.Mouette.parler($('.ch-indice .ch-grand').textContent, true); else lireB.remove();
      if ($('#ch-ok')) $('#ch-ok').onclick = suite;
      if ($('#ch-avant')) $('#ch-avant').onclick = () => { x.etape = e - 1; garder(); jouer(id, x); };
      if ($('#ch-aide')) $('#ch-aide').onclick = () => { x.aide[e] = 1; garder(); jouer(id, x); };
      if ($('#ch-mot')) $('#ch-mot').onsubmit = (ev) => { ev.preventDefault(); if (empreinte($('#ch-m').value) === c.w) suite(); else $('#ch-non').textContent = 'Ce n\'est pas le bon mot. Regarde bien ce qui est écrit avec le trésor.'; };
      if ($('#ch-gps')) $('#ch-gps').onclick = () => {
        const t = $('#ch-gps-t'); t.textContent = 'Je cherche ta position…'; nettoyer();
        suivi = navigator.geolocation.watchPosition((q) => {
          const z = $('#ch-gps-t'); if (!z) return nettoyer();
          const m = c.l === 'c' ? versPlan(q.coords.longitude, q.coords.latitude) : versPlage([q.coords.longitude, q.coords.latitude]), d = Math.hypot(m[0] - p[0], m[1] - p[1]);
          z.textContent = d < 15 ? 'Brûlant ! C\'est tout près, cherche bien.' : d < 40 ? 'Chaud ! Tu approches.' : d < 100 ? 'Tiède.' : d < 300 ? 'Froid.' : 'Glacé : c\'est encore loin.';
          z.className = 'ch-temp';
        }, () => { const z = $('#ch-gps-t'); if (z) z.textContent = 'Position indisponible. Continue avec l\'indice !'; }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 20000 });
      };
    }
    function page(h) { nettoyer(); if (h[1] === 'r' && h[2]) return recevoir(h[2]); if (h[1] === 'jeu' && h[2]) return jouer(h[2]); accueil(); }
    return { page, nettoyer, nombre: () => lire().filter((x) => !x.fini).length };
  };
})();
