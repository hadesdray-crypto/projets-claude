// Surf : tout ce qu'il faut pour choisir sa séance, sur 16 jours (vagues, houle, vent, marée, eau, meilleurs créneaux).
// Données gratuites Open-Meteo (Météo-France, ECMWF, NOAA). Une relève par heure au plus, gardée pour l'usage sans connexion.
// 1re semaine : prévision détaillée. Au-delà d'environ 9 jours : tendance, avec l'écart entre deux modèles.
// Marée après la fin du modèle : calcul harmonique sur les 92 derniers jours, dont la précision est testée et affichée.
(function () {
  'use strict';
  const H = 3600000, CLE = 'camping10_surf', CLE_REG = 'camping10_surf_choix';
  const MER = 'https://marine-api.open-meteo.com/v1/marine?latitude=46.60&longitude=-1.88&timezone=Europe%2FParis&timeformat=unixtime&forecast_days=16';
  const URLS = {
    mer: MER + '&hourly=wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,sea_surface_temperature,sea_level_height_msl',
    loin: MER + '&hourly=wave_height,wave_period,wave_direction&models=ecmwf_wam,ncep_gfswave016',
    air: 'https://api.open-meteo.com/v1/forecast?latitude=46.6059&longitude=-1.8453&timezone=Europe%2FParis&timeformat=unixtime&forecast_days=16&wind_speed_unit=kmh&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m&daily=sunrise,sunset,uv_index_max',
    maree: 'https://marine-api.open-meteo.com/v1/marine?latitude=46.60&longitude=-1.88&timezone=GMT&timeformat=unixtime&past_days=92&forecast_days=1&hourly=sea_level_height_msl',
  };
  const SPOTS = {
    dunes: { nom: 'Plage des Dunes', vent: 90, niveau: 'Tous niveaux', fond: 'Sable', lat: 46.60252, lon: -1.85309, pied: true,
      texte: 'La plage du camping, à 810 m à pied. Bonne pour apprendre et progresser. Un peu de courant.', ideal: 'Vent d\'est, houle d\'ouest-sud-ouest.' },
    sauzaie: { nom: 'La Sauzaie', vent: 67, niveau: 'Surfeurs expérimentés', fond: 'Sable et rochers', lat: 46.63721, lon: -1.89259, maree: true, expert: true,
      texte: 'La vague la plus connue de Vendée. Elle casse sur des rochers, avec du courant et souvent du monde le week-end.', ideal: 'Vent d\'est-nord-est, houle d\'ouest, de la mi-marée à la marée haute, surtout quand la mer monte.' },
  };
  // hauteur de vagues au large (m) : [trop petit, bien à partir de, bien jusqu'à, trop gros]
  const NIVEAUX = { debutant: ['Débutant', [0.2, 0.4, 0.9, 1.3]], moyen: ['Intermédiaire', [0.4, 0.7, 1.6, 2.2]], confirme: ['Confirmé', [0.5, 1, 2.6, 3.6]] };
  const AVIS = [['bon', 'Bon', 0.62], ['moyen', 'Correct', 0.42], ['faible', 'Faible', 0.2], ['non', 'À éviter', -1]];
  const ROSE = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest'];
  // ondes de marée : vitesse en degrés par heure
  const ONDES = [28.9841042, 30, 28.4397295, 30.0821373, 15.0410686, 13.9430356, 14.9589314, 13.3986609, 57.9682084, 58.9841042, 57.4238337, 27.9682084, 28.5125831, 29.5284789, 86.9523127];

  const nb = (v) => typeof v === 'number' && isFinite(v);
  const fr = (v, d) => nb(v) ? v.toFixed(d || 0).replace('.', ',') : '—';
  const F = (o) => new Intl.DateTimeFormat('fr-FR', Object.assign({ timeZone: 'Europe/Paris' }, o));
  const fJour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  const fL = F({ weekday: 'long', day: 'numeric', month: 'long' }), fLong = { format: (t) => fL.format(t).replace(/ 1 /, ' 1er ') }, fCourt = F({ weekday: 'short' }), fNum = F({ day: 'numeric' }), fH = F({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const heure = (t) => { const [h, m] = fH.format(t).split(':'); return Number(h) + ' h' + (m === '00' ? '' : ' ' + m); };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const rose = (d) => ROSE[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];
  const de = (d) => { const n = rose(d); return (/^[eo]/.test(n) ? 'd\'' : 'de ') + n; };
  const du = (d) => { const n = rose(d); return (/^[eo]/.test(n) ? 'd\'' : 'du ') + n; };
  const ecartAngle = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const interp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));

  // ---------- marée par calcul harmonique ----------
  function ajuster(t, h, t0) { // moindres carrés : moyenne + 15 ondes
    const N = 1 + 2 * ONDES.length, A = [], B = new Float64Array(N); for (let i = 0; i < N; i++) A.push(new Float64Array(N));
    const l = new Float64Array(N); let n = 0;
    for (let k = 0; k < t.length; k++) {
      if (!nb(h[k])) continue; n++;
      const x = (t[k] - t0) / H; l[0] = 1;
      ONDES.forEach((w, i) => { const a = w * x * Math.PI / 180; l[1 + 2 * i] = Math.cos(a); l[2 + 2 * i] = Math.sin(a); });
      for (let i = 0; i < N; i++) { B[i] += l[i] * h[k]; for (let j = i; j < N; j++) A[i][j] += l[i] * l[j]; }
    }
    if (n < 24 * 40) return null;
    for (let i = 0; i < N; i++) { for (let j = 0; j < i; j++) A[i][j] = A[j][i]; if (i) A[i][i] += n * 0.0005; }
    for (let i = 0; i < N; i++) { // élimination de Gauss
      let p = i; for (let r = i + 1; r < N; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      const x = A[i]; A[i] = A[p]; A[p] = x; const y = B[i]; B[i] = B[p]; B[p] = y;
      for (let r = i + 1; r < N; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < N; c++) A[r][c] -= f * A[i][c]; B[r] -= f * B[i]; }
    }
    const c = new Array(N); for (let i = N - 1; i >= 0; i--) { let s = B[i]; for (let j = i + 1; j < N; j++) s -= A[i][j] * c[j]; c[i] = s / A[i][i]; }
    return { t0, c };
  }
  const niveau = (m, t) => { const x = (t - m.t0) / H; let s = m.c[0]; ONDES.forEach((w, i) => { const a = w * x * Math.PI / 180; s += m.c[1 + 2 * i] * Math.cos(a) + m.c[2 + 2 * i] * Math.sin(a); }); return s; };
  function extremes(t, h) {
    const o = [];
    for (let i = 1; i < t.length - 1; i++) {
      const a = h[i - 1], b = h[i], c = h[i + 1]; if (!nb(a) || !nb(b) || !nb(c)) continue;
      const haute = b >= a && b > c, basse = b <= a && b < c; if (!haute && !basse) continue;
      const q = a - 2 * b + c, dt = q ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / q)) : 0;
      o.push({ haute, t: t[i] + dt * H, v: b - 0.25 * (a - c) * dt });
    }
    return o;
  }
  function apprendreMaree(j) {
    const t = j.hourly.time.map((x) => x * 1000), h = j.hourly.sea_level_height_msl, fin = t[t.length - 1], coupe = fin - 15 * 24 * H;
    const essai = ajuster(t.filter((x) => x < coupe), h.filter((x, i) => t[i] < coupe), t[0]);
    let min = null, cm = null;
    if (essai) { // test honnête : on calcule les 15 derniers jours sans les avoir montrés au calcul
      const tt = t.filter((x) => x >= coupe), vrai = extremes(tt, h.filter((x, i) => t[i] >= coupe)), calc = extremes(tt, tt.map((x) => niveau(essai, x))), dm = [], dc = [];
      vrai.forEach((v) => { const c = calc.filter((x) => x.haute === v.haute).sort((a, b) => Math.abs(a.t - v.t) - Math.abs(b.t - v.t))[0]; if (c && Math.abs(c.t - v.t) < 3 * H) { dm.push(Math.abs(c.t - v.t) / 60000); dc.push(Math.abs(c.v - v.v) * 100); } });
      const p90 = (a) => a.length > 10 ? a.sort((x, y) => x - y)[Math.floor(a.length * 0.9)] : null; min = p90(dm); cm = p90(dc);
    }
    const m = ajuster(t, h, t[0]); return m ? Object.assign(m, { min, cm }) : null;
  }

  window.SurfModule = function (A) {
    const $ = A.$, echap = A.echap;
    let MEM = null, enCours = null, ouvert = null;
    let choix = { spot: 'dunes', niveau: 'debutant' };
    try { const c = JSON.parse(localStorage.getItem(CLE_REG)); if (c && SPOTS[c.spot] && NIVEAUX[c.niveau]) choix = { spot: c.spot, niveau: c.niveau }; } catch (e) { /* rien */ }
    const lire = () => { if (!MEM) { try { MEM = JSON.parse(localStorage.getItem(CLE)); } catch (e) { /* rien */ } MEM = MEM && typeof MEM === 'object' ? MEM : {}; } return MEM; };
    const ecrire = () => { if (A.apercu) return; try { localStorage.setItem(CLE, JSON.stringify(MEM)); } catch (e) { /* mémoire pleine */ } };
    function aller(url) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
      return fetch(url, { signal: c.signal }).then((r) => { if (!r.ok) throw new Error('http'); return r.json(); }).finally(() => clearTimeout(t));
    }
    const ar = (a, d) => (a || []).map((x) => nb(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
    function relever(force) {
      if (enCours) return enCours;
      const c = lire(), n = Date.now(), T = [];
      const vieux = (k, d) => force || !c[k] || n - c[k].r > d;
      if (vieux('mer', H)) T.push(aller(URLS.mer).then((j) => { const h = j.hourly; if (h.wave_height.some(nb)) c.mer = { r: n, t: h.time.map((x) => x * 1000), v: ar(h.wave_height, 2), p: ar(h.wave_period, 1), d: ar(h.wave_direction, 0), hv: ar(h.swell_wave_height, 2), hp: ar(h.swell_wave_period, 1), hd: ar(h.swell_wave_direction, 0), eau: ar(h.sea_surface_temperature, 1), n: ar(h.sea_level_height_msl, 2) }; }));
      if (vieux('loin', H)) T.push(aller(URLS.loin).then((j) => { const h = j.hourly, g = (k, m, d) => ar(h[k + '_' + m], d); c.loin = { r: n, t: h.time.map((x) => x * 1000), v: g('wave_height', 'ecmwf_wam', 2), p: g('wave_period', 'ecmwf_wam', 1), d: g('wave_direction', 'ecmwf_wam', 0), v2: g('wave_height', 'ncep_gfswave016', 2), p2: g('wave_period', 'ncep_gfswave016', 1), d2: g('wave_direction', 'ncep_gfswave016', 0) }; }));
      if (vieux('air', H)) T.push(aller(URLS.air).then((j) => { const h = j.hourly, d = j.daily; c.air = { r: n, t: h.time.map((x) => x * 1000), a: ar(h.temperature_2m, 0), pl: ar(h.precipitation_probability, 0), c: ar(h.weather_code, 0), v: ar(h.wind_speed_10m, 0), g: ar(h.wind_gusts_10m, 0), d: ar(h.wind_direction_10m, 0), lever: d.sunrise.map((x) => x * 1000), coucher: d.sunset.map((x) => x * 1000), uv: ar(d.uv_index_max, 0) }; }));
      if (!c.maree || n - c.maree.r > 7 * 24 * H) T.push(aller(URLS.maree).then((j) => { const m = apprendreMaree(j); if (m) c.maree = Object.assign({ r: n }, m); }));
      if (!T.length) return Promise.resolve(false);
      enCours = Promise.all(T.map((p) => p.then(() => true, () => false))).then((r) => { ecrire(); return r; }).finally(() => { enCours = null; });
      return enCours;
    }

    // ---------- note d'une heure ----------
    // jours lointains : on garde l'avis le plus prudent des deux calculs (européen et américain)
    function noter(x, spot, niv) {
      const vs = x.loin ? [x.v1, x.v2].filter(nb) : [];
      if (vs.length < 2) return noterUn(x, spot, niv);
      const L = vs.map((v) => noterUn(Object.assign({}, x, { v }), spot, niv)).filter(Boolean).sort((a, b) => a.n - b.n); if (!L.length) return null;
      return Math.abs(vs[0] - vs[1]) > 0.8 && L[L.length - 1].n - L[0].n > 0.15 ? { n: L[0].n, pourquoi: 'pas encore sûr : les deux calculs donnent des vagues très différentes' } : L[0];
    }
    function noterUn(x, spot, niv) { // x : { v, p, d, vent, dir, mar } ; rend { n: 0..1, pourquoi }
      const S = SPOTS[spot], [a, b, c, d] = NIVEAUX[niv][1];
      if (!nb(x.v) || !nb(x.vent)) return null;
      if (x.v >= d) return { n: 0, pourquoi: 'vagues trop grosses pour ce niveau' };
      if (x.v <= a) return { n: 0.1, pourquoi: 'presque pas de vagues' };
      const taille = x.v < b ? interp(x.v, a, b) : x.v > c ? 1 - interp(x.v, c, d) : 1;
      const per = nb(x.p) ? (x.p < 5 ? 0.15 : 0.15 + 0.85 * interp(x.p, 5, 12)) : 0.5;
      const e = nb(x.dir) ? ecartAngle(x.dir, S.vent) : 90;
      let vent = x.vent < 8 ? 1 : e <= 60 ? (x.vent < 30 ? 1 : 1 - 0.7 * interp(x.vent, 30, 50)) : e <= 110 ? 1 - 0.8 * interp(x.vent, 10, 35) : 1 - 0.95 * interp(x.vent, 8, 26);
      if (x.vent > 50) vent = 0;
      let m = 1; if (S.maree) m = nb(x.mar) ? (x.mar < 0.4 ? 0 : 1) : 0.6;
      const houle = nb(x.d) && (x.d < 190 || x.d > 330) ? 0.5 : 1;
      const n = Math.sqrt(taille) * (0.6 * vent + 0.4 * per) * (vent < 0.25 ? 0.5 : 1) * m * houle;
      const freins = [[m, 'marée trop basse'], [vent, 'vent de mer ou trop fort'], [per, 'vagues trop courtes'], [taille, x.v < b ? 'vagues petites' : 'vagues grosses pour ce niveau']].sort((p, q) => p[0] - q[0]);
      return { n, pourquoi: n < AVIS[0][2] && freins[0][0] < 0.55 ? freins[0][1] : 'vagues, vent et marée vont bien ensemble' };
    }
    const avis = (n) => AVIS.find((a) => n >= a[2]);

    // ---------- toutes les heures et tous les jours ----------
    function construire() {
      const c = lire(); if (!c.air || !(c.mer || c.loin)) return null;
      const ix = (s) => { const m = new Map(); if (s) s.t.forEach((t, i) => m.set(t, i)); return m; }, im = ix(c.mer), il = ix(c.loin);
      const L = c.air.t.map((t, i) => {
        const x = { t, a: c.air.a[i], pl: c.air.pl[i], c: c.air.c[i], vent: c.air.v[i], raf: c.air.g[i], dir: c.air.d[i] }, k = im.get(t), l = il.get(t);
        if (k != null) { x.v = c.mer.v[k]; x.p = c.mer.p[k]; x.d = c.mer.d[k]; x.hv = c.mer.hv[k]; x.hp = c.mer.hp[k]; x.hd = c.mer.hd[k]; x.eau = c.mer.eau[k]; x.niv = c.mer.n[k]; }
        if (l != null) { x.v1 = c.loin.v[l]; x.v2 = c.loin.v2[l]; }
        if (!nb(x.v) && l != null) { x.loin = true; x.v = c.loin.v[l]; x.p = c.loin.p[l]; x.d = c.loin.d[l]; if (!nb(x.v)) { x.v = c.loin.v2[l]; x.p = c.loin.p2[l]; x.d = c.loin.d2[l]; } }
        if (!nb(x.niv) && c.maree) { x.niv = niveau(c.maree, t); x.calc = true; }
        return x;
      });
      const ext = extremes(L.map((x) => x.t), L.map((x) => x.niv));
      L.forEach((x) => { // position entre la basse mer et la pleine mer qui l'entourent
        const av = ext.filter((e) => e.t <= x.t).pop(), ap = ext.find((e) => e.t > x.t); if (!av || !ap || av.haute === ap.haute) return;
        const lo = Math.min(av.v, ap.v), hi = Math.max(av.v, ap.v); x.mar = hi > lo ? Math.max(0, Math.min(1, (x.niv - lo) / (hi - lo))) : null; x.monte = ap.haute;
      });
      const J = [];
      c.air.lever.forEach((lev, i) => {
        const cle = fJour.format(lev), h = L.filter((x) => fJour.format(x.t) === cle), jour = h.filter((x) => x.t >= lev - H / 2 && x.t <= c.air.coucher[i]);
        if (jour.length && jour.some((x) => nb(x.v))) J.push({ cle, t: lev, lever: lev, coucher: c.air.coucher[i], uv: c.air.uv[i], h, jour, ext: ext.filter((e) => fJour.format(e.t) === cle), loin: jour.some((x) => x.loin) });
      });
      return { L, J: J.filter((j) => j.cle >= fJour.format(Date.now())), maree: c.maree, r: Math.min(...['mer', 'loin', 'air'].filter((k) => c[k]).map((k) => c[k].r)) };
    }
    function creneaux(j) { // meilleures heures de suite dans la journée, à partir de maintenant
      const now = Date.now() - H, N = j.jour.filter((x) => x.t >= now).map((x) => ({ x, n: noter(x, choix.spot, choix.niveau) })).filter((o) => o.n);
      if (!N.length) return null;
      const best = N.reduce((a, b) => b.n.n > a.n.n ? b : a), i = N.indexOf(best); let a = i, b = i; const seuil = Math.max(AVIS[2][2], best.n.n * 0.85);
      while (a > 0 && N[a - 1].n.n >= seuil && i - a < 3) a--; while (b < N.length - 1 && N[b + 1].n.n >= seuil && b - i < 3) b++;
      return { n: best.n.n, pourquoi: best.n.pourquoi, x: best.x, de: N[a].x.t, a: N[b].x.t + H, avis: avis(best.n.n) };
    }
    const sens = (dir, v) => { if (!nb(dir) || !nb(v)) return ''; if (v < 8) return 'presque pas de vent'; const e = ecartAngle(dir, SPOTS[choix.spot].vent); return e <= 60 ? 'vent de terre, favorable' : e <= 110 ? 'vent de côté' : 'vent de mer, défavorable'; };
    const combi = (t) => !nb(t) ? '' : t >= 20 ? 'maillot ou combinaison courte' : t >= 17 ? 'combinaison intégrale 3/2 mm' : t >= 13 ? 'combinaison intégrale 4/3 mm' : t >= 11 ? 'combinaison 5/4 mm et chaussons' : 'combinaison 5/4 mm, chaussons, gants et cagoule';
    const plage = (a, d) => { const v = a.filter(nb); if (!v.length) return '—'; const m = Math.min(...v), M = Math.max(...v); return fr(m, d) === fr(M, d) ? fr(m, d) : fr(m, d) + ' à ' + fr(M, d); };
    const ciel = (c) => !nb(c) ? '' : c <= 1 ? 'soleil' : c === 2 ? 'éclaircies' : c === 3 ? 'nuages' : c <= 48 ? 'brouillard' : c <= 67 ? 'pluie' : c <= 77 ? 'neige' : c <= 82 ? 'averses' : 'orage';
    const pastille = (a) => `<span class="sf-avis sf-${a[0]}">${a[1]}</span>`;
    const fleche = (d, t) => nb(d) ? `<svg class="sf-fl" viewBox="0 0 20 20" role="img" aria-label="${t}"><path transform="rotate(${Math.round(d + 180)} 10 10)" d="M10 2l5 7h-3.4v9H8.4V9H5z"/></svg>` : '';
    const marees = (E) => E.length ? E.map((e) => `<li><b>${e.haute ? 'Haute' : 'Basse'}</b> ${heure(Math.round(e.t / 600000) * 600000)}</li>`).join('') : '<li>non disponible</li>';
    function marnage(E) { const h = E.filter((e) => e.haute).map((e) => e.v), b = E.filter((e) => !e.haute).map((e) => e.v); return h.length && b.length ? Math.max(...h) - Math.min(...b) : null; }

    function ligneJour(j, k) {
      const c = creneaux(j), H2 = j.jour, m = marnage(j.ext);
      const sel = j.jour.filter((x, i) => i % 2 === 0);
      const vagues = j.loin ? H2.flatMap((x) => [x.v1, x.v2]) : H2.map((x) => x.v);
      const milieu = c ? c.x : H2[Math.floor(H2.length / 2)];
      return `<details class="carte sf-jour" id="sf-${j.cle}"${ouvert === j.cle ? ' open' : ''} data-j="${j.cle}"><summary>
          <span class="sf-date"><b>${k === 0 && j.cle === fJour.format(Date.now()) ? 'Aujourd\'hui' : cap(fLong.format(j.t))}</b>${c ? pastille(c.avis) : '<span class="sf-avis sf-non">Terminé</span>'}</span>
          <span class="sf-res"><span><small>Vagues</small><b>${plage(vagues, 1)} m</b></span><span><small>Période</small><b>${plage(H2.map((x) => x.p), 0)} s</b></span><span><small>Vent</small><b>${plage(H2.map((x) => x.vent), 0)}</b> km/h ${fleche(milieu.dir, 'vent ' + du(milieu.dir || 0))}</span></span>
          <span class="sf-mieux">${c ? (c.n >= AVIS[2][2] ? `Le mieux : <b>${heure(c.de)} à ${heure(c.a)}</b>. ` : '') + cap(c.pourquoi) + '.' : 'La journée de surf est finie.'}</span></summary>
        <div class="sf-detail">
          <div class="sf-defile"><table><thead><tr><th>Heure</th><th>Vagues</th><th>Période</th><th>Vent</th><th>Rafales</th><th>Marée</th><th>Ciel</th><th>Avis</th></tr></thead><tbody>${sel.map((x) => { const n = noter(x, choix.spot, choix.niveau); return `<tr><th>${heure(x.t)}</th><td><b>${x.loin ? plage([x.v1, x.v2], 1) : fr(x.v, 1)}</b> m ${fleche(x.d, 'vagues ' + de(x.d || 0))}</td><td>${fr(x.p, 0)} s</td><td>${fr(x.vent)} ${fleche(x.dir, 'vent ' + du(x.dir || 0))}</td><td>${fr(x.raf)}</td><td>${nb(x.mar) ? (x.mar > 0.85 ? 'haute' : x.mar < 0.15 ? 'basse' : x.monte ? 'monte' : 'descend') : '—'}</td><td>${ciel(x.c)} ${fr(x.a)}°</td><td>${n ? pastille(avis(n.n)) : '—'}</td></tr>`; }).join('')}</tbody></table></div>
          <ul class="sf-marees">${marees(j.ext)}</ul>
          <p class="petit">${nb(m) ? `La mer varie de ${fr(m, 1)} m : ${m >= 4.2 ? 'grande marée, courants plus forts' : m <= 2.6 ? 'petite marée' : 'marée moyenne'}. ` : ''}${j.ext.length && j.h.some((x) => x.calc) ? 'Marée calculée par l\'appli. ' : ''}Lever du soleil ${heure(j.lever)}, coucher ${heure(j.coucher)}.${nb(j.uv) && j.uv >= 3 ? ` Indice du soleil ${fr(j.uv)} : crème solaire.` : ''}</p>
        </div></details>`;
    }
    function maintenant(D) {
      const x = D.L.reduce((a, b) => Math.abs(b.t - Date.now()) < Math.abs(a.t - Date.now()) ? b : a), ap = extremes(D.L.map((y) => y.t), D.L.map((y) => y.niv)).filter((e) => e.t > Date.now()).slice(0, 2), jour = D.J[0], nuit = !jour || Date.now() < jour.lever - H / 2 || Date.now() > jour.coucher, n = noter(x, choix.spot, choix.niveau);
      return `<section class="carte sf-now"><h2>Maintenant ${nuit ? '<span class="sf-avis sf-non">Il fait nuit</span>' : n ? pastille(avis(n.n)) : ''}</h2><div class="sf-cases">
        <div><small>Vagues</small><b>${fr(x.v, 1)} m</b><span>${nb(x.p) ? fr(x.p, 0) + ' s, ' : ''}${nb(x.d) ? 'viennent ' + de(x.d) : ''}</span></div>
        <div><small>Houle</small><b>${nb(x.hv) ? fr(x.hv, 1) + ' m' : '—'}</b><span>${nb(x.hv) && x.hv > 0 ? fr(x.hp, 0) + ' s, ' + de(x.hd || 0) : ''}</span></div>
        <div><small>Vent</small><b>${fr(x.vent)} km/h</b><span>${nb(x.dir) ? du(x.dir) : ''}, rafales ${fr(x.raf)}<br>${sens(x.dir, x.vent)}</span></div>
        <div><small>Eau</small><b>${fr(x.eau, 0)} °C</b><span>${combi(x.eau)}</span></div>
        <div class="large"><small>Marée</small><b>${nb(x.mar) ? (x.monte ? 'La mer monte' : 'La mer descend') : '—'}</b><span>${ap.map((e) => (e.haute ? 'haute' : 'basse') + ' à ' + heure(Math.round(e.t / 600000) * 600000)).join(', puis ')}</span></div></div></section>`;
    }
    function meilleurs(D) {
      const M = D.J.map((j) => ({ j, c: creneaux(j) })).filter((o) => o.c && o.c.n >= AVIS[1][2]).sort((a, b) => b.c.n - a.c.n).slice(0, 3).sort((a, b) => a.j.t - b.j.t);
      return `<section class="carte sf-top"><h2>Les meilleurs moments</h2>${M.length ? `<ol>${M.map(({ j, c }) => `<li><button type="button" data-va="${j.cle}"><b>${cap(fLong.format(j.t))}</b><span>${heure(c.de)} à ${heure(c.a)}, vagues ${j.loin ? plage([c.x.v1, c.x.v2], 1) : fr(c.x.v, 1)} m, vent ${fr(c.x.vent)} km/h${j.loin ? '. Tendance à revérifier' : ''}</span>${pastille(c.avis)}</button></li>`).join('')}</ol>` : `<p>Rien de vraiment bon en vue pour ce niveau (${echap(SPOTS[choix.spot].nom)}). ${choix.niveau === 'debutant' ? 'Les écoles de surf peuvent te conseiller. ' : ''}Reviens voir demain : les prévisions changent.</p>`}</section>`;
    }
    function bande(D) {
      return `<div class="sf-bande" role="group" aria-label="Les jours à venir">${D.J.map((j) => { const c = creneaux(j), a = c ? c.avis : AVIS[3]; return `<button type="button" data-va="${j.cle}" class="sf-${a[0]}${j.loin ? ' loin' : ''}" aria-label="${fLong.format(j.t)} : ${a[1]}"><small>${fCourt.format(j.t).replace('.', '')}</small><b>${fNum.format(j.t)}</b><i style="height:${Math.round(6 + 30 * (c ? c.n : 0))}px"></i></button>`; }).join('')}</div>
        <p class="petit sf-leg">${AVIS.map(pastille).join(' ')} <span>Plus la barre est haute, meilleure est la journée.</span></p>`;
    }
    function spots() {
      return `<h2>Les deux vagues de Brétignolles</h2>${Object.values(SPOTS).map((s) => `<section class="carte"><h3>${s.nom}</h3><p>${s.texte}</p><p><b>Niveau :</b> ${s.niveau}<br><b>Fond :</b> ${s.fond}<br><b>Le mieux :</b> ${s.ideal}</p>
        <div class="rangee"><a class="bouton orange" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=46.605867,-1.845287&destination=${s.lat},${s.lon}&travelmode=${s.pied ? 'walking' : 'driving'}">Y aller</a>${s.expert ? '<a class="bouton clair" target="_blank" rel="noopener" href="https://pv.viewsurf.com/842/Bretignolles-sur-Mer-La-Sauzaie">Voir la mer en direct</a>' : '<a class="bouton clair" href="#balades">Écoles de surf</a>'}</div></section>`).join('')}`;
    }
    function dessiner(etatTxt) {
      if (!$('#sf-corps')) return;
      const D = construire(), z = $('#sf-corps');
      if (!D || !D.J.length) { z.innerHTML = `<p class="carte" role="status">${etatTxt || 'Je cherche les vagues…'}</p>${spots()}${securite()}`; return; }
      const S = SPOTS[choix.spot], alerte = S.expert && choix.niveau !== 'confirme' ? '<p class="carte sf-alerte"><b>La Sauzaie est réservée aux surfeurs expérimentés.</b> Rochers et courant : choisis plutôt la plage des Dunes.</p>' : '';
      const s1 = D.J.slice(0, 7), s2 = D.J.slice(7), m = D.maree;
      z.innerHTML = `${alerte}${meilleurs(D)}${bande(D)}${maintenant(D)}
        <h2>Cette semaine</h2>${s1.map(ligneJour).join('')}
        ${s2.length ? `<h2>La semaine suivante</h2><p class="petit">C'est une tendance : plus le jour est loin, moins c'est sûr. Pour les derniers jours, la fourchette des vagues montre l'écart entre deux calculs (européen et américain).</p>${s2.map((j, i) => ligneJour(j, i + 7)).join('')}` : ''}
        ${spots()}${securite()}
        <details class="carte"><summary>Comment c'est calculé</summary><p class="petit">Relevé ${heure(D.r)}. Prévisions Open-Meteo (Météo-France, centre européen, service américain), vagues en mer à 3 km du camping : au bord, elles peuvent être plus petites ou plus grosses. L'avis (bon, correct, faible, à éviter) est calculé par l'appli avec la taille des vagues, leur période, le vent et la marée ; ce n'est pas une garantie. Pour les jours lointains, l'appli garde l'avis le plus prudent des deux calculs.</p>
        ${m && nb(m.min) ? `<p class="petit">Marées de la fin de la 2<sup>e</sup> semaine : calculées par l'appli. Testé sur les 15 derniers jours, 9 marées sur 10 tombent à moins de ${Math.max(1, Math.ceil(m.min))} min et ${Math.ceil(m.cm)} cm du modèle.</p>` : ''}
        <p class="petit">Horaires officiels des marées : <a href="https://maree.shom.fr/" target="_blank" rel="noopener">site du Shom</a>.</p></details>`;
      z.querySelectorAll('[data-va]').forEach((b) => { b.onclick = () => { const d = document.getElementById('sf-' + b.dataset.va); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }; });
      z.querySelectorAll('.sf-jour').forEach((d) => d.addEventListener('toggle', () => { if (d.open) ouvert = d.dataset.j; else if (ouvert === d.dataset.j) ouvert = null; }));
    }
    const securite = () => `<section class="carte sf-secu"><h2>Avant d'aller à l'eau</h2><ul><li>Ne pars jamais seul, et dis à quelqu'un où tu vas.</li><li>Un courant t'emporte ? Garde ta planche, ne lutte pas, lève un bras et avance sur le côté.</li><li>Débutant : prends un cours, et reste où tu as pied.</li><li>Laisse la zone de baignade aux nageurs.</li></ul><div class="rangee"><a class="bouton" href="tel:196">Secours en mer : 196</a><a class="bouton clair" href="tel:112">Urgences : 112</a></div><p class="petit"><a href="https://vigilance.meteofrance.fr/fr/vendee" target="_blank" rel="noopener">Vigilance Météo-France en Vendée</a></p></section>`;
    function page() {
      const chips = (nom, liste, val) => `<div class="filtres" role="group" aria-label="${nom}">${liste.map(([k, t]) => `<button type="button" class="puce-filtre${k === val ? ' actif' : ''}" data-${nom === 'Plage' ? 'spot' : 'niveau'}="${k}" aria-pressed="${k === val}">${t}</button>`).join('')}</div>`;
      A.page(`<div class="sf"><h1>Surf</h1><p>Vagues, vent et marée des 16 prochains jours.</p>
        <div class="carte sf-choix"><b>Ton niveau</b>${chips('Niveau', Object.entries(NIVEAUX).map(([k, v]) => [k, v[0]]), choix.niveau)}<b>La plage</b>${chips('Plage', Object.entries(SPOTS).map(([k, v]) => [k, v.nom]), choix.spot)}</div>
        <div id="sf-corps"></div></div>`);
      const c = $('.sf-choix');
      c.onclick = (e) => {
        const b = e.target.closest('.puce-filtre'); if (!b) return;
        if (b.dataset.spot) choix.spot = b.dataset.spot; else choix.niveau = b.dataset.niveau;
        c.querySelectorAll('.puce-filtre').forEach((x) => { const o = x.dataset.spot === choix.spot || x.dataset.niveau === choix.niveau; x.classList.toggle('actif', o); x.setAttribute('aria-pressed', o); });
        if (!A.apercu) try { localStorage.setItem(CLE_REG, JSON.stringify(choix)); } catch (x) { /* rien */ }
        dessiner();
      };
      dessiner();
      relever().then((r) => { if (r) dessiner('Les prévisions ne sont pas disponibles pour le moment. Vérifie la connexion, puis rouvre la page.'); });
    }
    return { page, _noter: noter };
  };
  window.SurfCalcul = { ajuster, niveau, extremes, apprendreMaree };
})();
