// Arrivée du campeur : emplacement → chemin à suivre → « je suis arrivé » → deux questions → conseils adaptés.
// Tout reste sur ce téléphone (clé camping10_sejour). Rien n'est obligatoire : « Passer » est toujours là.
(function () {
  'use strict';
  const CLE = 'camping10_sejour';
  const QUI = [['famille', 'En famille'], ['couple', 'En couple'], ['amis', 'Entre amis'], ['seul', 'Seul']];
  const ENVIES = [['surf', 'Surfer'], ['balade', 'Se balader'], ['explorer', 'Explorer'], ['manger', 'Bien manger']];
  const IDEES = {
    surf: { href: '#surf', img: 'images/camping/mer.jpg', pos: 'center 85%', titre: 'Surf', sous: 'Vagues et vent, 16 jours' },
    balade: { href: '#balades', img: 'images/chemin-plage.webp', titre: 'Balades', sous: 'La plage est à 11 min à pied' },
    explorer: { href: 'carte-environs.html', cls: 'v-vert2', titre: 'Explorer', sous: 'La carte des sorties à 1 h' },
    manger: { href: '#manger', img: 'images/camping/coucher-soleil.jpg', pos: 'center 60%', titre: 'Où manger', sous: 'Du plus près au plus loin' },
    mouette: { href: '#mouette', cls: 'v-ciel', fig: 'mouette/mouette.webp', titre: 'Le petit de la mouette', sous: 'Un jeu, un peu chaque jour' },
    chasse: { href: '#chasse', cls: 'v-orange', titre: 'Chasse au trésor', sous: 'Le jeu des familles' },
    jeux: { href: 'plan.html?lieu=jeux', img: 'images/camping/jeux-enfants.jpg', titre: 'Jeux des enfants', sous: 'Voir sur le plan' },
    petanque: { href: '#petanque', cls: 'v-vert', titre: 'Pétanque', sous: 'Place des Boulistes' },
    piscine: { href: '#infos', img: 'images/camping/piscine.jpg', titre: 'Piscine', sous: 'Couverte et chauffée' },
    programme: { href: '#aujourdhui', img: 'images/camping/soiree.jpg', titre: 'Le programme', sous: 'Ce qui se passe aujourd\'hui' },
  };
  const PROFILS = { famille: ['mouette', 'chasse', 'piscine', 'jeux', 'balade'], couple: ['balade', 'manger', 'explorer', 'piscine'], amis: ['petanque', 'manger', 'surf', 'programme'], seul: ['balade', 'explorer', 'surf', 'programme'] };
  const MOTS = { famille: 'Les enfants peuvent sauver le petit de la mouette, un peu chaque jour.', couple: 'La plage est à 11 minutes à pied : parfait pour le coucher du soleil.', amis: 'Rendez-vous à la Place des Boulistes pour la pétanque.', seul: 'La plage est à 11 minutes à pied, et la carte montre tout ce qu\'il y a à voir.' };

  // ---------- chemin dans les allées ----------
  // Le plan est découpé en cases de 1 m : allées dessinées = facile, passage libre entre les rangées = possible,
  // emplacements et bâtiments = interdits (sauf l'emplacement cherché). On cherche ensuite le chemin le moins coûteux.
  let G = null;
  const dansPoly = (p, r) => { let o = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) o = !o; return o; };
  const distSeg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  function grille() {
    if (G) return G;
    const P = window.PLAN, c = P.cadre, x0 = Math.floor(c[0]) - 6, y0 = Math.floor(c[1]) - 6, W = Math.ceil(c[2]) + 6 - x0, H = Math.ceil(c[3]) + 12 - y0, K = new Float32Array(W * H).fill(60);
    const zone = (r, m, f) => { const X = r.map((p) => p[0]), Y = r.map((p) => p[1]); for (let y = Math.max(0, Math.floor(Math.min(...Y) - m - y0)); y <= Math.min(H - 1, Math.max(...Y) + m - y0); y++) for (let x = Math.max(0, Math.floor(Math.min(...X) - m - x0)); x <= Math.min(W - 1, Math.max(...X) + m - x0); x++) f(y * W + x, [x + x0 + 0.5, y + y0 + 0.5]); };
    zone(P.contour, 0, (k, p) => { if (dansPoly(p, P.contour)) K[k] = 2.2; });
    P.emp.map((e) => e[2]).concat(P.bat.filter((b) => b[1] !== 'petanque').map((b) => b[2])).forEach((r) => zone(r, 1, (k, p) => { if (dansPoly(p, r) || r.some((a, i) => distSeg(p, a, r[(i + 1) % r.length]) < 0.9)) K[k] = Math.max(K[k], 60); }));
    P.routes.forEach(([a, b, t]) => { if (/Sentier|footway/.test(t)) return; zone([a, b], 2, (k, p) => { if (distSeg(p, a, b) < 1.2) K[k] = 1; }); });
    return (G = { K, W, H, x0, y0 });
  }
  const DEPART = () => window.PLAN.bat.find((b) => b[1] === 'accueil')[3];
  function chemin(vers, contour) {
    const { K, W, H, x0, y0 } = grille(), dep = DEPART(), N = W * H, D = new Float64Array(N).fill(Infinity), av = new Int32Array(N).fill(-1);
    const n = (p) => Math.max(0, Math.min(H - 1, Math.floor(p[1] - y0))) * W + Math.max(0, Math.min(W - 1, Math.floor(p[0] - x0))), s = n(dep), but = n(vers);
    const T = [[0, s]], sup = (a) => { T.push(a); let i = T.length - 1; while (i) { const q = (i - 1) >> 1; if (T[q][0] <= T[i][0]) break; [T[q], T[i]] = [T[i], T[q]]; i = q; } };
    const ot = () => { const r = T[0], d = T.pop(); if (T.length) { T[0] = d; let i = 0; for (;;) { let m = i; const l = 2 * i + 1; if (l < T.length && T[l][0] < T[m][0]) m = l; if (l + 1 < T.length && T[l + 1][0] < T[m][0]) m = l + 1; if (m === i) break; [T[m], T[i]] = [T[i], T[m]]; i = m; } } return r; };
    D[s] = 0;
    while (T.length) {
      const [d, k] = ot(); if (k === but) break; if (d > D[k]) continue; const x = k % W, y = (k - x) / W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= W || b >= H) continue; const q = b * W + a;
        let c = K[q]; if (c > 50 && contour && dansPoly([a + x0 + 0.5, b + y0 + 0.5], contour)) c = 1.5;
        const e = d + c * (dx && dy ? 1.4142 : 1); if (e < D[q] - 1e-4) { D[q] = e; av[q] = k; sup([e, q]); }
      }
    }
    const l = []; let k = but, bloque = 0; while (k >= 0) { l.push([k % W + x0 + 0.5, Math.floor(k / W) + y0 + 0.5]); if (K[k] > 50 && !(contour && dansPoly(l[l.length - 1], contour))) bloque++; k = av[k]; }
    l.reverse(); let m = 0; for (let i = 1; i < l.length; i++) m += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
    const simple = (a) => { if (a.length < 3) return a; let b = 0, w = 0; for (let i = 1; i < a.length - 1; i++) { const d = distSeg(a[i], a[0], a[a.length - 1]); if (d > w) { w = d; b = i; } } return w < 1.1 ? [a[0], a[a.length - 1]] : simple(a.slice(0, b + 1)).slice(0, -1).concat(simple(a.slice(b))); };
    return { pts: simple(l), m: Math.round(m / 10) * 10, bloque };
  }
  const tr = (l) => 'M' + l.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  function carte(nom, C) {
    const P = window.PLAN, X = C.pts.map((p) => p[0]), Y = C.pts.map((p) => p[1]);
    let x0 = Math.min(...X) - 16, x1 = Math.max(...X) + 16, y0 = Math.min(...Y) - 16, y1 = Math.max(...Y) + 16;
    const l = Math.max(80, x1 - x0, (y1 - y0) * 0.8), h = Math.max(l * 0.9, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const coul = { e: '#a9cf6b', l: '#f2d06b', r: '#8fd0dd', u: '#e58a8a' }, a = l / 100;
    const but = P.emp.find((e) => e[0] === nom), dep = DEPART();
    return `<svg class="ar-carte" viewBox="${[cx - l / 2, cy - h / 2, l, h].map((v) => v.toFixed(1)).join(' ')}" role="img" aria-label="Chemin de l'accueil à l'emplacement ${nom}">
      <path d="${tr(P.contour)}Z" fill="#f7fbf2" stroke="#9cc46b"/>
      ${P.routes.map(([p, q, t]) => `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${/Route|residential|service/.test(t) ? '#fff' : '#efe3c4'}" stroke-width="${/Route|residential|service/.test(t) ? 5 : 2}" stroke-linecap="round"/>`).join('')}
      ${P.emp.map((e) => `<path d="${tr(e[2])}Z" fill="${coul[e[1]]}" stroke="#fff" stroke-width=".6"/>`).join('')}
      ${P.bat.map((b) => `<path d="${tr(b[2])}Z" fill="${b[1] === 'piscine' ? '#8fd0f0' : b[1] === 'petanque' ? '#ddd' : '#70421a'}"/>`).join('')}
      ${P.emp.map((e) => `<text x="${e[3][0]}" y="${e[3][1] + 1}" class="ar-n">${e[0]}</text>`).join('')}
      <path d="${tr(but[2])}Z" fill="#f6a21a" stroke="#b3261e" stroke-width="1.4"/>
      <path d="${tr(C.pts)}" fill="none" stroke="#fff" stroke-width="${3.4 * a}" stroke-linejoin="round" stroke-linecap="round"/><path class="ar-ligne" d="${tr(C.pts)}" fill="none" stroke="#1f4f9c" stroke-width="${2 * a}" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${dep[0]}" cy="${dep[1]}" r="${2.6 * a}" fill="#1f4f9c" stroke="#fff" stroke-width="${.8 * a}"/><text x="${dep[0]}" y="${dep[1] + 8 * a}" class="ar-t" style="font-size:${5 * a}px;stroke-width:${1.4 * a}px">Accueil</text>
      <text x="${but[3][0]}" y="${but[3][1] - 5 * a}" class="ar-t but" style="font-size:${6.4 * a}px;stroke-width:${1.8 * a}px">${nom}</text>
      <g id="ar-moi" hidden><circle r="${3 * a}" fill="#1f78d1" stroke="#fff" stroke-width="${a}"/></g></svg>`;
  }

  window.ArriveeModule = function (A) {
    const $ = A.$, echap = A.echap; let suivi = null;
    const lire = () => { try { const s = JSON.parse(localStorage.getItem(CLE)); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } };
    const garder = (o) => { const s = Object.assign(lire(), o); if (!A.apercu) try { localStorage.setItem(CLE, JSON.stringify(s)); } catch (e) { /* mémoire pleine */ } return s; };
    const nettoyer = () => { if (suivi != null) navigator.geolocation.clearWatch(suivi); suivi = null; };
    const vers = (r) => { const h = '#bienvenue' + (r ? '/' + r : ''); if (location.hash === h) page(h.slice(1).split('/')); else location.hash = h; };

    function idees(s, max) {
      const l = [...(s.envies || []), ...(PROFILS[s.qui] || ['balade', 'manger', 'explorer', 'surf'])];
      return [...new Set(l)].filter((k) => k !== 'piscine' || window.DEMO.piscineOuverte()).slice(0, max).map((k) => A.vignette(IDEES[k])).join('');
    }
    function proche(nom) { // sanitaires les plus proches de l'emplacement
      const P = window.PLAN, e = P && P.emp.find((x) => x[0] === nom); if (!e) return '';
      const b = P.bat.filter((x) => x[1] === 'sanitaires').map((x) => [x[0], Math.hypot(x[3][0] - e[3][0], x[3][1] - e[3][1])]).sort((p, q) => p[1] - q[1])[0];
      return `<li><b>Sanitaires les plus proches :</b> ${/laverie/.test(b[0]) ? 'le bloc avec laverie' : /Refuge/.test(b[0]) ? 'le Refuge' : 'près de l\'accueil'}, à environ ${Math.max(10, Math.round(b[1] / 10) * 10)} m. <a href="plan.html?lieu=${/laverie/.test(b[0]) ? 'central' : /Refuge/.test(b[0]) ? 'refuge' : 'est'}">Voir</a></li>`;
    }

    // 1. l'emplacement
    function demander(msg, valeur) {
      A.page(`<div class="ar"><h1>Bienvenue au camping !</h1>
        <form class="carte" id="ar-f"><label for="ar-e" class="ar-q">Votre numéro d'emplacement ?</label><input id="ar-e" class="ar-gros" autocomplete="off" autocapitalize="characters" maxlength="6" placeholder="P38" value="${echap(valeur || '')}" enterkeyhint="go"><p class="ar-err" id="ar-m" role="alert">${msg || ''}</p><div id="ar-c" class="rangee"></div><button class="bouton large orange" type="submit">Montrez-moi le chemin</button></form>
        <button class="bouton large clair" id="ar-p">Passer cette étape</button></div>`);
      $('#ar-p').onclick = () => vers('vous');
      $('#ar-f').onsubmit = (ev) => { ev.preventDefault(); const v = $('#ar-e').value.trim(); if (v) chercher(v); };
    }
    function chercher(v) {
      const r = window.PLAN_TROUVER ? window.PLAN_TROUVER(v) : { liste: [] };
      if (!r.liste.length) { $('#ar-m').textContent = 'Je ne trouve pas ce numéro. Il ressemble à P38, A16 ou B01.'; return; }
      if (r.exact || r.liste.length === 1) return guider(r.exact || r.liste[0]);
      $('#ar-m').textContent = 'Lequel ?'; $('#ar-c').innerHTML = r.liste.slice(0, 8).map((n) => `<button type="button" class="bouton" data-n="${echap(n)}">${echap(n)}</button>`).join('');
      $('#ar-c').onclick = (ev) => { const b = ev.target.closest('[data-n]'); if (b) guider(b.dataset.n); };
    }
    // 2. le chemin
    function guider(nom) { garder({ emp: nom, arrive: false }); vers('chemin'); }
    function montrerChemin(s) {
      const e = window.PLAN && window.PLAN.emp.find((x) => x[0] === s.emp); if (!e) return demander();
      const C = chemin(e[3], e[2]), gps = navigator.geolocation && !window.AppCamping;
      A.page(`<div class="ar"><h1>Emplacement ${echap(s.emp)}</h1><p>Suivez la ligne bleue depuis l'accueil : environ ${C.m} m.</p>
        <div class="carte ar-c">${carte(s.emp, C)}</div>
        <button class="bouton large orange" id="ar-ok">Je suis arrivé !</button>
        ${gps ? '<button class="bouton large clair" id="ar-g">Me voir sur la carte</button><p class="petit" id="ar-gt" role="status"></p>' : ''}
        <button class="bouton large clair" id="ar-x">Changer de numéro</button><p class="petit">Roulez au pas : des enfants jouent dans les allées. Chemin calculé sur le plan du camping ; en cas de doute, suivez les panneaux et l'accueil.</p></div>`);
      $('#ar-ok').onclick = () => { garder({ arrive: true }); vers('vous'); };
      $('#ar-x').onclick = () => { nettoyer(); demander('', s.emp); };
      if (gps) $('#ar-g').onclick = () => {
        $('#ar-gt').textContent = 'Je cherche votre position…'; nettoyer();
        suivi = navigator.geolocation.watchPosition((q) => {
          const t = $('#ar-gt'), m = $('#ar-moi'); if (!t || !m) return nettoyer();
          const p = window.ChasseOutils.versPlan(q.coords.longitude, q.coords.latitude), d = Math.hypot(p[0] - e[3][0], p[1] - e[3][1]);
          if (d > 600) { t.textContent = 'Vous n\'êtes pas encore au camping.'; return; }
          m.removeAttribute('hidden'); m.setAttribute('transform', `translate(${p[0]} ${p[1]})`);
          t.textContent = d < 14 ? 'Vous y êtes !' : 'Le point bleu, c\'est vous. Encore environ ' + Math.round(d / 10) * 10 + ' m à vol d\'oiseau.';
        }, () => { const t = $('#ar-gt'); if (t) t.textContent = 'Position indisponible : suivez la ligne bleue.'; }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
      };
    }
    // 3. deux questions
    function questions(s) {
      const puces = (l, v, n) => `<div class="filtres ar-ch" data-g="${n}">${l.map(([k, t]) => `<button type="button" class="puce-filtre${v.includes(k) ? ' actif' : ''}" data-k="${k}" aria-pressed="${v.includes(k)}">${t}</button>`).join('')}</div>`;
      let qui = s.qui || ''; const env = new Set(s.envies || []);
      A.page(`<div class="ar"><h1>${s.arrive ? 'Vous êtes installé !' : 'Faisons connaissance'}</h1><form class="carte" id="ar-v">
        <p class="ar-q">Vous êtes…</p>${puces(QUI, [qui], 'qui')}<p class="ar-q">Vos envies</p>${puces(ENVIES, [...env], 'env')}
        <label for="ar-nom" class="ar-q">Votre prénom ou un surnom (facultatif)</label><input id="ar-nom" maxlength="30" autocomplete="off" value="${echap(s.nom || '')}">
        <button class="bouton large orange" type="submit">C'est parti !</button><p class="petit">Ces réponses restent sur ce téléphone.</p></form></div>`);
      $('#ar-v').onclick = (ev) => {
        const b = ev.target.closest('.puce-filtre'); if (!b) return; const k = b.dataset.k;
        if (b.parentNode.dataset.g === 'qui') { qui = qui === k ? '' : k; b.parentNode.querySelectorAll('.puce-filtre').forEach((x) => { x.classList.toggle('actif', x.dataset.k === qui); x.setAttribute('aria-pressed', x.dataset.k === qui); }); }
        else { if (env.has(k)) env.delete(k); else env.add(k); b.classList.toggle('actif', env.has(k)); b.setAttribute('aria-pressed', env.has(k)); }
      };
      $('#ar-v').onsubmit = (ev) => { ev.preventDefault(); garder({ qui, envies: [...env], nom: $('#ar-nom').value.trim(), fait: true }); vers('conseils'); };
    }
    // 4. l'essentiel, adapté
    function conseils(s) {
      A.page(`<div class="ar"><h1>Bon séjour${s.nom ? ', ' + echap(s.nom) : ''} !</h1>
        <div class="carte"><ul class="ar-l">${proche(s.emp)}<li><b>Une question ?</b> Touchez la mouette, en haut à gauche.</li>${MOTS[s.qui] ? `<li>${MOTS[s.qui]}</li>` : ''}</ul></div>
        <h2>Pour vous</h2><div class="vignettes">${idees(s, 6)}</div>
        <a class="bouton large" href="#aujourdhui">Voir toute l'appli</a>${A.blocInstaller()}<a class="bouton large clair" href="#bienvenue/telephone">Noter mon départ (facultatif)</a></div>`);
      A.brancherInstaller();
    }
    async function page(h) {
      nettoyer(); await window.ChasseOutils.chargerPlan(); if (!/^#bienvenue/.test(location.hash)) return;
      const s = lire(), r = h[1];
      if (r === 'telephone') return A.telephone();
      if (r === 'chemin') return montrerChemin(s);
      if (r === 'vous') return questions(s);
      if (r === 'conseils') return conseils(s);
      // code de l'accueil avec le numéro déjà rempli : #bienvenue/n-P38
      const m = /^n-([A-Za-z0-9]{1,6})$/.exec(r || ''), t = m && window.PLAN_TROUVER ? window.PLAN_TROUVER(m[1]) : null;
      if (t && t.exact) { garder({ emp: t.exact, arrive: false }); history.replaceState(null, '', '#bienvenue/chemin'); return montrerChemin(lire()); }
      if (s.fait && !m) return conseils(s);
      demander('', m ? m[1] : s.emp);
    }
    // bloc en haut de l'accueil des campeurs
    function bloc() {
      const s = lire();
      if (!s.fait) return `<a class="bouton large orange ar-b" href="#bienvenue">${s.emp ? 'Continuer mon arrivée' : 'J\'arrive : trouver mon emplacement'}</a>`;
      return `<section class="ar-b"><h2>${s.nom ? echap(s.nom) + ', pour vous' : 'Pour vous'}</h2><div class="vignettes">${idees(s, 4)}</div><p class="petit">${s.emp ? `Emplacement <a href="plan.html?emp=${encodeURIComponent(s.emp)}">${echap(s.emp)}</a>. ` : ''}<a href="#bienvenue/vous">Changer mes réponses</a></p></section><h2>Toute l'appli</h2>`;
    }
    return { page, bloc, nettoyer };
  };
  window.ArriveeOutils = { chemin, carte };
})();
