// Météo, vent et mer : petit encadré dans le coin de l'image d'accueil (pilule, cadran ou vignette de carte au choix) et station complète « #meteo » en onglets.
// Données gratuites, sans compte, relevées depuis le téléphone : Open-Meteo (prévision et mer, licence CC BY 4.0) et,
// quand une balise est proche, la mesure réelle du réseau Pioupiou. Une seule relève toutes les 10 minutes au plus,
// gardée dans le stockage local pour l'affichage immédiat et hors connexion. Aucune bibliothèque externe : tout est en SVG.
(function () {
  'use strict';
  const CAMP = { lat: 46.6059, lon: -1.8453 };
  const LARGE = { lat: 46.60, lon: -1.88 }; // point en mer tout proche, si le point du camping tombe à terre pour les vagues
  const CLE_CACHE = 'camping10_meteo', CLE_CHOIX = 'camping10_meteo_affichage', CLE_HIST = 'camping10_meteo_hist';
  const DIX_MIN = 600000, UNE_MIN = 60000, DEUX_H = 7200000, H = 3600000;
  const FORMES = [['bande', 'Bande'], ['cadran', 'Cadran'], ['carte', 'Carte']];
  // plusieurs modèles gratuits d'Open-Meteo pour le vent au camping (une seule requête, dans la même relève que les autres)
  const MODELES = [['meteofrance_seamless', 'Météo-France'], ['ecmwf_ifs025', 'Centre européen (ECMWF)'], ['icon_seamless', 'Allemagne (DWD ICON)'], ['gfs_seamless', 'États-Unis (NOAA GFS)']];
  const URL_MODELES = 'https://api.open-meteo.com/v1/forecast?latitude=46.6059&longitude=-1.8453&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m&models=' + MODELES.map((x) => x[0]).join(',') + '&forecast_days=3&timezone=Europe%2FParis&wind_speed_unit=kmh';
  const JOURS_HIST = 30, SEUIL_JUSTE = 5, SEUIL_SUR = 6, MIN_COMPARES = 24; // 30 jours gardés ; juste à 5 km/h près ; modèles d'accord à moins de 6 km/h ; 24 heures comparées au minimum
  const URL_PREV = 'https://api.open-meteo.com/v1/forecast?latitude=46.6059&longitude=-1.8453&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,precipitation,weather_code&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,pressure_msl,precipitation&past_days=1&forecast_days=3&timezone=Europe%2FParis&wind_speed_unit=kmh';
  const urlMer = (p) => 'https://marine-api.open-meteo.com/v1/marine?latitude=' + p.lat + '&longitude=' + p.lon + '&current=wave_height,wave_period,wave_direction,sea_surface_temperature&hourly=wave_height,wave_period,wave_direction,sea_surface_temperature,sea_level_height_msl&past_days=1&forecast_days=3&timezone=Europe%2FParis';
  const URL_PIOUPIOU = 'https://api.pioupiou.fr/v1/live/all';
  // carte : cadre d'environ 70 km sur 55 km (côte, Saint-Gilles, Les Sables, Île d'Yeu) et grille de points de vent et de vagues
  const CADRE = { lat0: 46.38, lat1: 46.88, lon0: -2.42, lon1: -1.52 };
  const POINTS_CARTE = [];
  [46.45, 46.60, 46.75].forEach((la) => [-2.35, -2.15, -1.95, -1.75, -1.57].forEach((lo) => POINTS_CARTE.push({ lat: la, lon: lo })));
  [-2.15, -1.9, -1.65].forEach((lo) => POINTS_CARTE.push({ lat: 46.82, lon: lo }));
  const listeLat = POINTS_CARTE.map((p) => p.lat).join(','), listeLon = POINTS_CARTE.map((p) => p.lon).join(',');
  const URL_CARTE_VENT = 'https://api.open-meteo.com/v1/forecast?latitude=' + listeLat + '&longitude=' + listeLon + '&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m&timezone=Europe%2FParis&wind_speed_unit=kmh';
  const URL_CARTE_MER = 'https://marine-api.open-meteo.com/v1/marine?latitude=' + listeLat + '&longitude=' + listeLon + '&current=wave_height,wave_direction&timezone=Europe%2FParis';
  // marée : point en mer près de Saint-Gilles-Croix-de-Vie
  const URL_MAREE = 'https://marine-api.open-meteo.com/v1/marine?latitude=46.69&longitude=-1.97&hourly=sea_level_height_msl&past_days=1&forecast_days=3&timezone=Europe%2FParis';
  // capteurs connus mais pas encore reliés (aucun appel : compte requis ou autre protocole)
  const FIXES = [{ id: 'mf', lat: 46.6937, lon: -2.3302, nom: "Station Météo-France de l'Île d'Yeu" }, { id: 'cd', lat: 46.8332, lon: -2.295, nom: "Bouée de vagues Candhis 08504, Île d'Yeu" }];
  const CLES_OM = ['temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'pressure_msl', 'precipitation'];
  const CLES_OM_COURANT = CLES_OM.concat(['weather_code']);
  const CLES_MER = ['wave_height', 'wave_period', 'wave_direction', 'sea_surface_temperature', 'sea_level_height_msl'];
  const CLES_MER_COURANT = ['wave_height', 'wave_period', 'wave_direction', 'sea_surface_temperature'];
  const POINTS_CARDINAUX = [['nord', 'N'], ['nord-nord-est'], ['nord-est'], ['est-nord-est'], ['est'], ['est-sud-est'], ['sud-est'], ['sud-sud-est'], ['sud'], ['sud-sud-ouest'], ['sud-ouest'], ['ouest-sud-ouest'], ['ouest'], ['ouest-nord-ouest'], ['nord-ouest'], ['nord-nord-ouest']];
  const CIEL = (c) => c === 0 ? 'Grand soleil' : c === 1 ? 'Plutôt ensoleillé' : c === 2 ? 'Éclaircies' : c === 3 ? 'Nuageux' : (c === 45 || c === 48) ? 'Brouillard' : (c >= 51 && c <= 57) ? 'Bruine' : (c >= 61 && c <= 67) ? 'Pluie' : (c >= 71 && c <= 77) ? 'Neige' : (c >= 80 && c <= 82) ? 'Averses' : c >= 95 ? 'Orage' : '';

  window.MeteoModule = function (A) {
    const $ = A.$, echap = A.echap;
    const nb = (v) => typeof v === 'number' && isFinite(v);
    const fr = (v, d) => nb(v) ? v.toFixed(d || 0).replace('.', ',') : '—';
    const deux = (n) => String(n).padStart(2, '0');
    let MEM = null;          // copie du cache (utilisée seule dans l'aperçu, où rien n'est écrit)
    let enCours = null;      // relève en cours : jamais deux en même temps
    let minuterie = 0;       // une seule minuterie, seulement tant qu'un bloc météo est affiché
    let graphes = {}, compteur = 0, terreEnChargement = null;

    // ---------- heures de Paris ----------
    const fmtHeure = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const fmtJour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
    const fmtCourt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' });
    const fmtSemaine = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' });
    const fmtParties = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' });
    const partie = (ms, type) => { const p = fmtHeure.formatToParts(ms).find((x) => x.type === type); return p ? p.value : ''; };
    const heureTxt = (ms) => partie(ms, 'hour') + ' h ' + partie(ms, 'minute');
    const heureRonde = (ms) => partie(ms, 'hour') + ' h';
    const jourCle = (ms) => fmtJour.format(ms);
    const heureParis = (ms) => Number(partie(ms, 'hour'));
    function decalageParis(ms) { // décalage de Paris par rapport à l'heure universelle, en ms, à cet instant
      const o = {}; fmtParties.formatToParts(ms).forEach((p) => { o[p.type] = Number(p.value); });
      return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - Math.floor(ms / 1000) * 1000;
    }
    function quandTexte(ms) { // « 14 h 20 », « demain 03 h 10 » ou « sam. 12 déc. 03 h 10 »
      const auj = jourCle(Date.now()), j = jourCle(ms);
      if (j === auj) return heureTxt(ms);
      if (j === jourCle(Date.now() + 24 * H)) return 'demain ' + heureTxt(ms);
      return fmtCourt.format(ms) + ' ' + heureTxt(ms);
    }
    const ilYa = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 60 ? 'il y a ' + m + ' min' : 'il y a ' + Math.floor(m / 60) + ' h ' + deux(m % 60); };

    // ---------- géométrie et vent ----------
    function km(a, b) {
      const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
      const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
      return 6371 * 2 * Math.asin(Math.sqrt(x));
    }
    const nomCardinal = (deg) => POINTS_CARDINAUX[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16][0];
    const ventDe = (deg) => { if (!nb(deg)) return 'direction inconnue'; const n = nomCardinal(deg); return (/^[eo]/.test(n) ? "d'" : 'du ') + n; };
    const polaire = (cx, cy, r, deg) => { const a = deg * Math.PI / 180; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; };
    const arrondi = (n) => Math.round(n * 10) / 10;
    function arc(cx, cy, r, a0, a1) {
      const p0 = polaire(cx, cy, r, a0), p1 = polaire(cx, cy, r, a1);
      return 'M' + arrondi(p0[0]) + ' ' + arrondi(p0[1]) + 'A' + r + ' ' + r + ' 0 ' + ((a1 - a0) > 180 ? 1 : 0) + ' 1 ' + arrondi(p1[0]) + ' ' + arrondi(p1[1]);
    }
    // flèche pointant vers le haut, centrée en (0,0) ; on la tourne ensuite : elle indique où le vent va
    function formeFleche(long, large, tete, queue) {
      const t = queue, w = large, h = tete, L = long / 2;
      return 'M' + -t + ' ' + L + 'V' + (-L + h) + 'H' + -w + 'L0 ' + -L + 'L' + w + ' ' + (-L + h) + 'H' + t + 'V' + L + 'Z';
    }
    const fleche = (x, y, dir, long, large, tete, queue, cls) => nb(dir) ? '<path class="' + cls + '" transform="translate(' + arrondi(x) + ' ' + arrondi(y) + ') rotate(' + Math.round((dir + 180) % 360) + ')" d="' + formeFleche(long, large, tete, queue) + '"/>' : '';

    // ---------- cache ----------
    function lireCache() {
      if (A.apercu && MEM) return MEM;
      let c = null;
      try { c = JSON.parse(localStorage.getItem(CLE_CACHE)); } catch (e) { /* cache absent */ }
      MEM = c && typeof c === 'object' ? c : {};
      return MEM;
    }
    function ecrireCache(c) {
      MEM = c;
      if (A.apercu) return; // l'aperçu n'écrit rien
      try { localStorage.setItem(CLE_CACHE, JSON.stringify(c)); } catch (e) { /* mémoire pleine : le cache ne sera pas gardé */ }
    }
    const lireChoix = () => { try { const v = localStorage.getItem(CLE_CHOIX); return FORMES.some((f) => f[0] === v) ? v : 'bande'; } catch (e) { return 'bande'; } };
    function ecrireChoix(v) { if (!FORMES.some((f) => f[0] === v)) return; try { localStorage.setItem(CLE_CHOIX, v); } catch (e) { /* rien */ } }

    // ---------- lecture des réponses ----------
    function normaliser(j, cles, courantes) {
      if (!j || !j.hourly || !Array.isArray(j.hourly.time)) return null;
      const dec = nb(j.utc_offset_seconds) ? j.utc_offset_seconds * 1000 : null;
      const ep = (s) => {
        const m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec(s || ''); if (!m) return NaN;
        const brut = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
        return brut - (dec != null ? dec : decalageParis(brut - 3600000));
      };
      const t = j.hourly.time.map(ep), v = {};
      cles.forEach((k) => { v[k] = Array.isArray(j.hourly[k]) ? j.hourly[k].map((x) => nb(x) ? x : null) : t.map(() => null); });
      const cur = {};
      if (j.current && typeof j.current === 'object') { cur.t = j.current.time ? ep(j.current.time) : NaN; courantes.forEach((k) => { cur[k] = nb(j.current[k]) ? j.current[k] : null; }); }
      return { t, v, cur };
    }
    const normPrevision = (j) => { const d = normaliser(j, CLES_OM, CLES_OM_COURANT); return d && d.t.length ? d : null; };
    function normMer(j) {
      const d = normaliser(j, CLES_MER, CLES_MER_COURANT); if (!d) return null;
      const vide = CLES_MER.every((k) => d.v[k].every((x) => x == null)) && d.cur.wave_height == null;
      return vide ? null : d;
    }
    function normModeles(j) { // vent prévu par chaque modèle : { t, v: { identifiant: [km/h par heure] } }
      const d = normaliser(j, [], []); if (!d || !d.t.length) return null;
      const v = {}; let any = false;
      MODELES.forEach(([id]) => { const a = j.hourly['wind_speed_10m_' + id]; v[id] = Array.isArray(a) && a.length === d.t.length ? a.map((x) => nb(x) ? x : null) : null; if (v[id] && v[id].some((x) => x != null)) any = true; else v[id] = null; });
      return any ? { t: d.t, v } : null;
    }
    function choisirBalise(j) { // la balise la plus proche (moins de 15 km) ; on garde sa dernière mesure, récente ou non
      const L = j && j.data; if (!Array.isArray(L)) return null;
      let recent = null, proche = null;
      L.forEach((s) => {
        const lo = (s && s.location) || {}, me = (s && s.measurements) || {};
        if (!nb(lo.latitude) || !nb(lo.longitude)) return;
        const d = km(CAMP, { lat: lo.latitude, lon: lo.longitude }); if (d > 15) return;
        const t = me.date ? Date.parse(me.date) : NaN;
        const o = { id: s.id, nom: String((s.meta && s.meta.name) || 'balise').slice(0, 60), lat: lo.latitude, lon: lo.longitude, km: d, t: t > 0 ? t : null, moy: nb(me.wind_speed_avg) ? me.wind_speed_avg : null, max: nb(me.wind_speed_max) ? me.wind_speed_max : null, dir: nb(me.wind_heading) ? me.wind_heading : null };
        if (!proche || d < proche.km) proche = o;
        if (o.t && Date.now() - o.t < DEUX_H && (o.moy != null || o.max != null) && (!recent || d < recent.km)) recent = o;
      });
      return recent || proche;
    }

    // ---------- relève (au plus une série d'appels toutes les 10 minutes) ----------
    function aller(url) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
      return fetch(url, { signal: ctl.signal }).then((r) => { if (!r.ok) throw new Error('http'); return r.json(); }).finally(() => clearTimeout(t));
    }
    function aReleverSource(c, s, maintenant) {
      const t = c[s] && c[s].t, e = c.e && c.e[s];
      if (t && maintenant - t < DIX_MIN) return false;           // données récentes : rien à faire
      if (e && maintenant - e < (c[s] ? DIX_MIN : UNE_MIN)) return false; // essai récent : on ne martèle pas le serveur
      return true;
    }
    const tableauCarte = (j) => Array.isArray(j) ? j : (j ? [j] : []);
    function charger() {
      if (enCours) return enCours;
      const c = lireCache(), maintenant = Date.now(), avecCarte = lireChoix() === 'carte' || !!document.getElementById('mt-page');
      const taches = [];
      c.e = c.e || {};
      const essai = (s) => { c.e[s] = Date.now(); };
      if (aReleverSource(c, 'om', maintenant)) { essai('om'); taches.push(aller(URL_PREV).then((j) => { const d = normPrevision(j); if (d) c.om = { t: Date.now(), d }; })); }
      if (aReleverSource(c, 'ma', maintenant)) {
        essai('ma');
        taches.push((async () => {
          const premier = c.ma && c.ma.lieu === 'large' ? LARGE : CAMP;
          let d = null, lieu = premier === LARGE ? 'large' : 'camping';
          try { d = normMer(await aller(urlMer(premier))); } catch (e) { /* on essaie le point en mer */ }
          if (!d && premier === CAMP) { try { d = normMer(await aller(urlMer(LARGE))); lieu = 'large'; } catch (e) { /* rien */ } }
          if (d) c.ma = { t: Date.now(), d, lieu };
        })());
      }
      if (aReleverSource(c, 'ti', maintenant)) { essai('ti'); taches.push(aller(URL_MAREE).then((j) => { const d = normaliser(j, ['sea_level_height_msl'], []); if (d && d.v.sea_level_height_msl.some((x) => x != null)) c.ti = { t: Date.now(), d }; })); }
      if (aReleverSource(c, 'mo', maintenant)) { essai('mo'); taches.push(aller(URL_MODELES).then((j) => { const d = normModeles(j); if (d) c.mo = { t: Date.now(), d }; })); }
      if (aReleverSource(c, 'pp', maintenant)) { essai('pp'); taches.push(aller(URL_PIOUPIOU).then((j) => { c.pp = { t: Date.now(), d: choisirBalise(j) }; })); }
      if (avecCarte && aReleverSource(c, 'ca', maintenant)) {
        essai('ca');
        taches.push(Promise.all([aller(URL_CARTE_VENT).catch(() => null), aller(URL_CARTE_MER).catch(() => null)]).then(([v, m]) => {
          const lv = tableauCarte(v), lm = tableauCarte(m);
          if (lv.length !== POINTS_CARTE.length) return;
          c.ca = { t: Date.now(), d: POINTS_CARTE.map((p, i) => {
            const a = (lv[i] && lv[i].current) || {}, b = (lm[i] && lm[i].current) || {};
            return { lat: p.lat, lon: p.lon, vit: nb(a.wind_speed_10m) ? a.wind_speed_10m : null, raf: nb(a.wind_gusts_10m) ? a.wind_gusts_10m : null, dir: nb(a.wind_direction_10m) ? a.wind_direction_10m : null, vag: nb(b.wave_height) ? b.wave_height : null };
          }) };
        }));
      }
      if (!taches.length) return Promise.resolve(c);
      enCours = Promise.all(taches.map((p) => p.catch(() => null))).then(() => { try { majHist(c); } catch (e) { /* l'historique ne doit jamais bloquer la météo */ } ecrireCache(c); return c; }).finally(() => { enCours = null; rendre(); });
      return enCours;
    }

    // ---------- historique léger du vent prévu et mesuré (stockage local, 30 jours au plus) ----------
    // p[heure] = [Open-Meteo, Météo-France, ECMWF, ICON, GFS] : vent prévu en km/h pour cette heure (celui fait environ 3 h avant)
    // m[heure] = [somme, nombre, dernière mesure] : mesures réelles de la balise Pioupiou pendant cette heure
    let HIST = null;
    const cleHeure = (t) => Math.round(t / H);
    function lireHist() {
      if (A.apercu && HIST) return HIST;
      let h = null;
      try { h = JSON.parse(localStorage.getItem(CLE_HIST)); } catch (e) { /* historique absent */ }
      HIST = h && typeof h === 'object' && h.p && typeof h.p === 'object' && h.m && typeof h.m === 'object' ? h : { p: {}, m: {} };
      return HIST;
    }
    function ecrireHist(h) {
      HIST = h;
      if (A.apercu) return;
      try { localStorage.setItem(CLE_HIST, JSON.stringify(h)); } catch (e) { /* mémoire pleine : l'historique ne sera pas gardé */ }
    }
    function majHist(c) {
      const h = lireHist(), now = Date.now(), kn = cleHeure(now);
      const noter = (k, col, v) => {
        if (!nb(v) || k <= kn || k > kn + 48) return;
        const e = h.p[k] || (h.p[k] = [null, null, null, null, null]);
        if (k - kn > 3 || e[col] == null) e[col] = Math.round(v * 10) / 10; // la prévision se fige quand l'heure est à moins de 3 h
      };
      const om = c.om && c.om.d, mo = c.mo && c.mo.d;
      if (om) om.t.forEach((t, i) => noter(cleHeure(t), 0, om.v.wind_speed_10m[i]));
      if (mo) MODELES.forEach(([id], j) => { if (mo.v[id]) mo.t.forEach((t, i) => noter(cleHeure(t), j + 1, mo.v[id][i])); });
      const pp = c.pp && c.pp.d;
      if (pp && pp.t && now - pp.t < DEUX_H && nb(pp.moy)) {
        const k = cleHeure(pp.t), e = h.m[k] || (h.m[k] = [0, 0, 0]);
        if (e[2] !== pp.t) { e[0] += pp.moy; e[1] += 1; e[2] = pp.t; }
      }
      [h.p, h.m].forEach((o) => Object.keys(o).forEach((k) => { if (Number(k) < kn - JOURS_HIST * 24) delete o[k]; }));
      ecrireHist(h);
    }
    const moyenne = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
    // comparaison prévision / mesure réelle : col 0 = prévision Open-Meteo du camping, 1 à 4 = modèles ; jours = fenêtre (null = tout l'historique)
    function comparaison(col, jours) {
      const h = lireHist(), kn = cleHeure(Date.now()), ecarts = [];
      Object.keys(h.m).forEach((k) => {
        const e = h.m[k], p = h.p[k]; k = Number(k);
        if (!p || !e[1] || !nb(p[col]) || k > kn || (jours && k < kn - jours * 24)) return;
        ecarts.push(Math.abs(p[col] - e[0] / e[1]));
      });
      const n = ecarts.length;
      return { n, moy: moyenne(ecarts), juste: n ? ecarts.filter((x) => x <= SEUIL_JUSTE).length / n * 100 : null };
    }
    // accord entre modèles sur les 24 prochaines heures : { n, moy, ecartMoy, ecartMax, sur, d (série pour la courbe) } ou null
    function accordModeles(mo) {
      if (!mo) return null;
      const now = Date.now(), ids = MODELES.map((x) => x[0]).filter((id) => mo.v[id]);
      if (ids.length < 2) return null;
      const t = [], v = { moy: [] }; ids.forEach((id) => { v[id] = []; });
      const moys = [], ecs = [];
      mo.t.forEach((ti, i) => {
        if (ti < now - 2 * H || ti > now + 24 * H) return;
        const vals = ids.map((id) => mo.v[id][i]).filter(nb);
        t.push(ti); ids.forEach((id) => v[id].push(nb(mo.v[id][i]) ? mo.v[id][i] : null));
        if (vals.length >= 2) { const mm = moyenne(vals); v.moy.push(mm); if (ti >= now - H / 2) { moys.push(mm); ecs.push(Math.max.apply(null, vals) - Math.min.apply(null, vals)); } } else v.moy.push(null);
      });
      if (!ecs.length) return null;
      const em = moyenne(ecs);
      return { n: ecs.length, moy: moyenne(moys), min: Math.min.apply(null, moys), max: Math.max.apply(null, moys), ecartMoy: em, ecartMax: Math.max.apply(null, ecs), sur: em <= SEUIL_SUR, ids, d: { t, v } };
    }

    // ---------- valeurs du moment ----------
    const procheIndex = (t, ms) => { let b = -1, bd = Infinity; for (let i = 0; i < t.length; i++) { const d = Math.abs(t[i] - ms); if (d < bd) { bd = d; b = i; } } return b; };
    function val(d, k, ms) {
      if (!d) return null;
      if (d.cur && nb(d.cur[k]) && (!nb(d.cur.t) || Math.abs(ms - d.cur.t) < 5400000)) return d.cur[k];
      const i = procheIndex(d.t, ms); if (i < 0 || Math.abs(d.t[i] - ms) > 5400000) return null;
      const v = d.v[k] && d.v[k][i]; return nb(v) ? v : null;
    }
    // extrêmes de la courbe du niveau de la mer : marée haute et basse déduites du modèle (heure arrondie à 10 minutes)
    function extremes(ma) {
      const out = [], t = ma && ma.t, h = ma && ma.v.sea_level_height_msl; if (!t || !h) return out;
      for (let i = 1; i < t.length - 1; i++) {
        const a = h[i - 1], b = h[i], c = h[i + 1]; if (!nb(a) || !nb(b) || !nb(c)) continue;
        const haute = b >= a && b > c, basse = b <= a && b < c; if (!haute && !basse) continue;
        const den = a - 2 * b + c, dt = den ? 0.5 * (a - c) / den : 0;
        out.push({ haute, t: Math.round((t[i] + Math.max(-0.5, Math.min(0.5, dt)) * H) / 600000) * 600000, v: b });
      }
      return out;
    }
    function etat() {
      const c = lireCache(), ms = Date.now(), om = c.om && c.om.d, ma = c.ma && c.ma.d;
      const ppProche = c.pp && c.pp.d || null, pp = ppProche && ppProche.t && ms - ppProche.t < DEUX_H ? ppProche : null;
      const m = {
        om, ma, mo: c.mo && c.mo.d, moT: (c.mo && c.mo.t) || 0, omT: (c.om && c.om.t) || 0, maT: (c.ma && c.ma.t) || 0, tiT: (c.ti && c.ti.t) || 0, pp, ppProche, tide: c.ti && c.ti.d ? { d: c.ti.d, lieu: 'sg' } : (ma ? { d: ma, lieu: 'camp' } : null), ca: c.ca && c.ca.d, lieuMer: c.ma && c.ma.lieu, maj: Math.max((c.om && c.om.t) || 0, (c.ma && c.ma.t) || 0) || 0,
        air: val(om, 'temperature_2m', ms), app: val(om, 'apparent_temperature', ms), hum: val(om, 'relative_humidity_2m', ms), vent: val(om, 'wind_speed_10m', ms), raf: val(om, 'wind_gusts_10m', ms), dir: val(om, 'wind_direction_10m', ms),
        pres: val(om, 'pressure_msl', ms), pluie: val(om, 'precipitation', ms), ciel: om && om.cur && nb(om.cur.weather_code) ? CIEL(om.cur.weather_code) : '',
        vagues: val(ma, 'wave_height', ms), periode: val(ma, 'wave_period', ms), eau: val(ma, 'sea_surface_temperature', ms),
      };
      m.ok = !!om || !!ma;
      return m;
    }
    // rafales prévues dans les 48 prochaines heures (pour le point du jour du patron) : même relève que le bloc météo
    function rafales() {
      const c = lireCache(), d = c.om && c.om.d; if (!d) return [];
      const ms = Date.now(), a = d.v.wind_gusts_10m;
      const futur = a.filter((x, i) => nb(x) && d.t[i] >= ms - H && d.t[i] <= ms + 48 * H);
      return futur.length ? futur : a.filter((x) => nb(x));
    }

    // ---------- affichages de l'accueil ----------
    const signe = (v, d) => nb(v) ? (v > 0.0049 ? '+' : v < -0.0049 ? '−' : '') + fr(Math.abs(v), d) : '—';
    const luminance = (hex) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const encre = (fond) => (luminance(fond) + 0.05) / 0.05 > 1.05 / (luminance(fond) + 0.05) ? '#1c1c28' : '#ffffff';
    const unite = (v, u, d) => nb(v) ? '<b>' + fr(v, d) + '</b> ' + u : '<b>—</b>';
    // échelle de Beaufort, en 8 cases (force 0-1, 2, 3, 4, 5, 6, 7, 8 et plus)
    const SEUILS_BF = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118]; // vitesse minimale en km/h des forces 1 à 12
    const NOMS_BF = ['calme', 'très légère brise', 'légère brise', 'petite brise', 'jolie brise', 'bonne brise', 'vent frais', 'grand frais', 'coup de vent', 'fort coup de vent', 'tempête', 'violente tempête', 'ouragan'];
    const CASES_BF = [['0-1', '#e8f3fa'], ['2', '#cfe6f4'], ['3', '#a9d4ec'], ['4', '#7fbde0'], ['5', '#f6d36b'], ['6', '#f6a21a'], ['7', '#e8741c'], ['8+', '#c02b0a']];
    const forceBf = (v) => { let f = 0; SEUILS_BF.forEach((s, i) => { if (v >= s) f = i + 1; }); return f; };
    function beaufort(m) {
      if (!nb(m.vent)) return '';
      const f = forceBf(m.vent), cur = f <= 1 ? 0 : f >= 8 ? 7 : f - 1;
      const plage = f === 0 ? 'moins de 1 km/h' : f === 12 ? '118 km/h et plus' : SEUILS_BF[f - 1] + ' à ' + (SEUILS_BF[f] - 1) + ' km/h';
      return '<div class="mt-bf"><div class="mt-bf-cases" aria-hidden="true">' + CASES_BF.map(([l, fond], i) => '<span class="mt-bf-case' + (i === cur ? ' actuelle' : '') + '" style="background:' + fond + ';color:' + encre(fond) + '">' + l + '</span>').join('') + '</div>' +
        '<p class="mt-bf-texte"><b>Force ' + f + '</b> sur l\'échelle de Beaufort : ' + NOMS_BF[f] + ' (' + plage + ')</p></div>';
    }
    // petite courbe des dernières heures (12 h avant, 6 h après), avec un point « maintenant »
    function mini(d, cle, o) {
      if (!d || !d.v[cle]) return '<svg class="mt-minic" viewBox="0 0 80 30" aria-hidden="true"></svg>';
      const now = Date.now(), t0 = now - 12 * H, t1 = now + 6 * H, pts = [];
      for (let i = 0; i < d.t.length; i++) if (d.t[i] >= t0 && d.t[i] <= t1 && nb(d.v[cle][i])) pts.push([d.t[i], d.v[cle][i]]);
      if (pts.length < 2) return '<svg class="mt-minic" viewBox="0 0 80 30" aria-hidden="true"></svg>';
      let mn = Math.min.apply(null, pts.map((p) => p[1])), mx = Math.max.apply(null, pts.map((p) => p[1]));
      if (o && o.zero) mn = Math.min(0, mn); if (o && nb(o.max)) mx = Math.max(mx, o.max); if (mx - mn < 1e-6) mx = mn + 1;
      const X = (t) => 3 + (t - t0) / (t1 - t0) * 74, Y = (v) => 27 - (v - mn) / (mx - mn) * 24;
      let p = ''; pts.forEach((q, i) => { p += (i ? 'L' : 'M') + arrondi(X(q[0])) + ' ' + arrondi(Y(q[1])); });
      const iNow = procheIndex(pts.map((q) => q[0]), now), q = pts[iNow];
      return '<svg class="mt-minic" viewBox="0 0 80 30" aria-hidden="true"><path class="mt-mc-l" d="' + p + '"/><circle class="mt-mc-p" cx="' + arrondi(X(now)) + '" cy="' + arrondi(Y(q[1])) + '" r="3"/></svg>';
    }
    // petit cadran du vent (bande) : graduations N, E, S, O et flèche
    function petitCadran(dir) {
      let s = '<svg class="mt-pcad" viewBox="0 0 64 64" aria-hidden="true"><circle class="mt-rose" cx="32" cy="32" r="19"/>';
      for (let k = 0; k < 8; k++) { const a = k * 45, p1 = polaire(32, 32, 19, a), p2 = polaire(32, 32, k % 2 ? 16.5 : 14, a); s += '<line class="mt-grad mt-fin" x1="' + arrondi(p1[0]) + '" y1="' + arrondi(p1[1]) + '" x2="' + arrondi(p2[0]) + '" y2="' + arrondi(p2[1]) + '"/>'; }
      [['N', 0, 1], ['E', 90], ['S', 180], ['O', 270]].forEach(([l, a, g]) => { const p = polaire(32, 32, 27, a); s += '<text class="mt-cardinal' + (g ? ' mt-gras' : '') + '" x="' + arrondi(p[0]) + '" y="' + arrondi(p[1] + 4) + '" text-anchor="middle">' + l + '</text>'; });
      return s + fleche(32, 32, dir, 28, 4, 11, 1.8, 'mt-fl') + '</svg>';
    }
    function jaugeHum(h) { const f = nb(h) ? Math.max(0, Math.min(100, h)) : 0; return '<svg class="mt-jauge-h" viewBox="0 0 60 12" aria-hidden="true"><rect class="mt-piste-h" x="1" y="3" width="58" height="7" rx="3.5"/><rect class="mt-rempli-h" x="1" y="3" width="' + arrondi(Math.max(0.1, 58 * f / 100)) + '" height="7" rx="3.5"/></svg>'; }
    function bande(m) {
      const om = m.om, ma = m.ma;
      return '<div class="mt-bande5">' +
        '<div class="mt-col"><span class="mt-lib">Air</span><span class="mt-gr">' + unite(m.air, '°C', 0) + '</span><span class="mt-sub">ressenti ' + (nb(m.app) ? '<b>' + fr(m.app, 0) + '</b> °C' : '—') + '</span>' + mini(om, 'temperature_2m') + '</div>' +
        '<div class="mt-col mt-col-vent"><span class="mt-lib">Vent</span>' + petitCadran(m.dir) + '<span class="mt-gr">' + unite(m.vent, 'km/h', 0) + '</span><span class="mt-sub">rafales ' + (nb(m.raf) ? '<b>' + fr(m.raf, 0) + '</b>' : '—') + '</span><span class="mt-sub">' + (nb(m.dir) ? '<b>' + lettresVent(m.dir) + '</b>' : '') + '</span>' + mini(om, 'wind_speed_10m', { zero: true }) + '</div>' +
        '<div class="mt-col"><span class="mt-lib">Vagues</span><span class="mt-gr">' + unite(m.vagues, 'm', 1) + '</span><span class="mt-sub">période ' + (nb(m.periode) ? '<b>' + fr(m.periode, 0) + '</b> s' : '—') + '</span>' + mini(ma, 'wave_height', { zero: true }) + '</div>' +
        '<div class="mt-col"><span class="mt-lib">Eau</span><span class="mt-gr">' + unite(m.eau, '°C', 0) + '</span><span class="mt-sub">mer</span>' + mini(ma, 'sea_surface_temperature') + '</div>' +
        '<div class="mt-col"><span class="mt-lib">Humidité</span><span class="mt-gr">' + unite(m.hum, '%', 0) + '</span>' + jaugeHum(m.hum) + '<span class="mt-sub">pluie ' + (nb(m.pluie) ? '<b>' + fr(m.pluie, 1) + '</b> mm' : '—') + '</span>' + mini(om, 'relative_humidity_2m', { zero: true, max: 100 }) + '</div></div>' + beaufort(m);
    }
    function lettresVent(deg) { const n = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO']; return n[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]; }
    function texteVent(m) { return nb(m.vent) ? 'Vent ' + ventDe(m.dir) + ' : ' + fr(m.vent, 0) + ' km/h, rafales ' + fr(m.raf, 0) + ' km/h' : 'Vent indisponible'; }
    // plage des directions prévues dans les 3 prochaines heures (arc orange du cadran) : [début, fin] en degrés, ou null
    function plageDirections(om) {
      if (!om) return null;
      const now = Date.now(), a = [];
      for (let i = 0; i < om.t.length; i++) if (om.t[i] >= now - H && om.t[i] <= now + 3 * H && nb(om.v.wind_direction_10m[i])) a.push(om.v.wind_direction_10m[i]);
      if (!a.length) return null;
      const rad = Math.PI / 180, sx = a.reduce((s, x) => s + Math.sin(x * rad), 0), sy = a.reduce((s, x) => s + Math.cos(x * rad), 0), mu = Math.atan2(sx, sy) / rad;
      const dev = Math.max(5, Math.max.apply(null, a.map((x) => Math.abs((((x - mu) % 360) + 540) % 360 - 180))));
      return [mu - dev, mu + dev];
    }
    function cadran(m) {
      const C = 130, frac = nb(m.vagues) ? Math.max(0, Math.min(1, m.vagues / 4)) : 0, plage = plageDirections(m.om);
      let s = '<svg class="mt-cadran" viewBox="0 0 260 260" role="img" aria-label="' + echap('Boussole : ' + texteVent(m) + '. Température ' + fr(m.air, 0) + ' °C, humidité ' + fr(m.hum, 0) + ' %. Vagues ' + fr(m.vagues, 1) + ' m.') + '">';
      s += '<path class="mt-piste" d="' + arc(C, C, 108, -135, 135) + '"/>';
      if (frac > 0.005) s += '<path class="mt-jauge" d="' + arc(C, C, 108, -135, -135 + 270 * frac) + '"/>';
      for (let i = 0; i <= 4; i++) {
        const a = -135 + 270 * i / 4, p1 = polaire(C, C, 101, a), p2 = polaire(C, C, 113, a), t = polaire(C, C, 124, a);
        s += '<line class="mt-grad" x1="' + arrondi(p1[0]) + '" y1="' + arrondi(p1[1]) + '" x2="' + arrondi(p2[0]) + '" y2="' + arrondi(p2[1]) + '"/><text class="mt-etiq" x="' + arrondi(t[0]) + '" y="' + arrondi(t[1] + 4) + '" text-anchor="middle">' + i + '</text>';
      }
      if (plage) s += '<path class="mt-plage" d="' + arc(C, C, 96, plage[0], plage[1]) + '"/>';
      s += '<circle class="mt-rose" cx="' + C + '" cy="' + C + '" r="90"/>';
      for (let k = 0; k < 16; k++) { const a = k * 22.5, p1 = polaire(C, C, 90, a), p2 = polaire(C, C, k % 4 === 0 ? 80 : k % 2 === 0 ? 83 : 85, a); s += '<line class="mt-grad' + (k % 4 === 0 ? '' : ' mt-fin') + '" x1="' + arrondi(p1[0]) + '" y1="' + arrondi(p1[1]) + '" x2="' + arrondi(p2[0]) + '" y2="' + arrondi(p2[1]) + '"/>'; }
      [['N', 0, 1], ['E', 90], ['S', 180], ['O', 270]].forEach(([l, a, g]) => { const p = polaire(C, C, 70, a); s += '<text class="mt-cardinal' + (g ? ' mt-gras mt-nord' : '') + '" x="' + arrondi(p[0]) + '" y="' + arrondi(p[1] + 5) + '" text-anchor="middle">' + l + '</text>'; });
      if (nb(m.dir)) { // flèche épaisse : le cercle est la queue (d'où vient le vent), la pointe montre où il va
        const q = polaire(C, C, 56, m.dir);
        s += fleche(C, C, m.dir, 124, 8, 24, 3.4, 'mt-fl') + '<circle class="mt-queue" cx="' + arrondi(q[0]) + '" cy="' + arrondi(q[1]) + '" r="6.5"/>';
      }
      const h = nb(m.hum) ? Math.max(0, Math.min(100, m.hum)) : 0;
      s += '<circle class="mt-moyeu" cx="' + C + '" cy="' + C + '" r="30"/><path class="mt-hum-piste" d="' + arc(C, C, 34, -135, 135) + '"/>' + (h > 0.5 ? '<path class="mt-hum" d="' + arc(C, C, 34, -135, -135 + 270 * h / 100) + '"/>' : '');
      s += '<text class="mt-temp" x="' + C + '" y="' + (C + 4) + '" text-anchor="middle">' + (nb(m.air) ? fr(m.air, 0) + ' °C' : '—') + '</text><text class="mt-etiq" x="' + C + '" y="' + (C + 19) + '" text-anchor="middle">' + (nb(m.hum) ? fr(m.hum, 0) + ' %' : '') + '</text>';
      s += '<text class="mt-etiq mt-bas" x="' + C + '" y="252" text-anchor="middle">Vagues, en mètres</text></svg>';
      return '<div class="mt-cadran-ligne">' + s + '<ul class="mt-lignes">' +
        '<li class="mt-gros">' + (nb(m.vent) ? 'Vent ' + echap(ventDe(m.dir)) + ' (' + (nb(m.dir) ? lettresVent(m.dir) + ', ' + fr(m.dir, 0) + '°' : '') + ') <b>' + fr(m.vent, 0) + '</b> km/h' : 'Vent indisponible') + '</li>' +
        '<li><i class="mt-sw mt-sw-raf"></i>Rafales ' + unite(m.raf, 'km/h', 0) + '</li>' +
        '<li><i class="mt-sw mt-sw-vag"></i>Vagues ' + unite(m.vagues, 'm', 1) + (nb(m.periode) ? ', période ' + fr(m.periode, 0) + ' s' : '') + '</li>' +
        '<li>Eau ' + unite(m.eau, '°C', 0) + '</li><li>Humidité ' + unite(m.hum, '%', 0) + '</li>' +
        (plage ? '<li class="mt-petit"><i class="mt-sw mt-sw-plage"></i>Arc orange : directions prévues dans les 3 prochaines heures.</li>' : '') +
        '<li class="mt-petit">La flèche pointe là où le vent va ; son cercle est du côté d\'où il vient.</li></ul></div>' + beaufort(m);
    }

    // ---------- carte de la côte ----------
    const FOND_MER = ['#c3e1f2', '#6fb6dd', '#2a7fae']; // moins de 1 m, de 1 à 2 m, 2 m et plus
    const classeVagues = (v) => v < 1 ? 0 : v < 2 ? 1 : 2;
    function vaguesA(pts, x, y) { // hauteur des vagues interpolée entre les points en mer (inverse de la distance)
      let sw = 0, sv = 0;
      for (let i = 0; i < pts.length; i++) { const d2 = (pts[i].x - x) ** 2 + (pts[i].y - y) ** 2 + 1; sw += 1 / d2; sv += pts[i].v / d2; }
      return sw ? sv / sw : null;
    }
    function capteurs(m) {
      const l = [];
      const bp = m.ppProche;
      if (bp) l.push({ id: 'pp', lat: bp.lat, lon: bp.lon, nom: 'Balise de vent Pioupiou « ' + bp.nom + ' »', recent: !!m.pp, t: bp.t, km: bp.km });
      FIXES.forEach((f) => l.push({ id: f.id, lat: f.lat, lon: f.lon, nom: f.nom, km: km(CAMP, f) }));
      return l;
    }
    function carteSvg(m) {
      const T = window.CARTE_ENVIRONS;
      if (!T || !T.terre) return null;
      const b = T.bornes, X = (lon) => (lon - b[1]) / (b[3] - b[1]) * T.larg, Y = (lat) => (b[2] - lat) / (b[2] - b[0]) * T.haut;
      const x0 = X(CADRE.lon0), x1 = X(CADRE.lon1), y0 = Y(CADRE.lat1), y1 = Y(CADRE.lat0), lg = x1 - x0, ht = y1 - y0;
      const cx = X(CAMP.lon), cy = Y(CAMP.lat), u = lg / 25 / ((CADRE.lon1 - CADRE.lon0) * 111.32 * Math.cos(CAMP.lat * Math.PI / 180) / 25); // unités de la carte par km
      const pts = (m.ca || []).map((p) => ({ x: X(p.lon), y: Y(p.lat), p })), mer = pts.filter((q) => nb(q.p.vag)).map((q) => ({ x: q.x, y: q.y, v: q.p.vag }));
      let s = '<svg class="mt-carte" viewBox="' + arrondi(x0) + ' ' + arrondi(y0) + ' ' + arrondi(lg) + ' ' + arrondi(ht) + '" role="img" aria-label="' + echap('Carte de la côte autour du camping : ' + texteVent(m) + '. Hauteur des vagues au large, balises et station les plus proches.') + '">';
      s += '<rect class="mt-mer" x="' + arrondi(x0) + '" y="' + arrondi(y0) + '" width="' + arrondi(lg) + '" height="' + arrondi(ht) + '"/>';
      if (mer.length) { // mer en trois teintes selon la hauteur des vagues (cases de 16 unités, regroupées par lignes)
        const c = 16;
        for (let y = y0; y < y1; y += c) {
          let run = null;
          for (let x = x0; x <= x1 + c; x += c) {
            const cl = x < x1 ? classeVagues(vaguesA(mer, x + c / 2, y + c / 2)) : -1;
            if (run && run.cl === cl) { run.fin = x + c; continue; }
            if (run && run.cl >= 0) s += '<rect fill="' + FOND_MER[run.cl] + '" x="' + arrondi(run.deb) + '" y="' + arrondi(y) + '" width="' + arrondi(Math.min(run.fin, x1) - run.deb) + '" height="' + (c + 0.6) + '"/>';
            run = cl >= 0 ? { cl, deb: x, fin: x + c } : null;
          }
        }
      }
      s += '<path class="mt-terre" d="' + T.terre + '"/>';
      // villes repérées
      [['Saint-Gilles', 46.69299, -1.92545, 1], ["Sables-d'Olonne", 46.49905, -1.77679, 1]].forEach(([n, la, lo]) => {
        const x = X(lo), y = Y(la);
        s += '<rect class="mt-ville" x="' + arrondi(x - 4) + '" y="' + arrondi(y - 4) + '" width="8" height="8"/><text class="mt-cn" x="' + arrondi(x + 9) + '" y="' + arrondi(y + 5) + '">' + n + '</text>';
      });
      s += '<text class="mt-cn mt-ital" x="' + arrondi(X(-2.3302)) + '" y="' + arrondi(Y(46.6937) + 30) + '" text-anchor="middle">Île d\'Yeu</text>';
      const fl = (x, y, vit, dir, etiq) => {
        if (!nb(dir) || !nb(vit)) return '';
        const long = Math.min(56, 28 + vit * 0.8);
        return fleche(x, y, dir, long, 5.5, 12, 2, 'mt-fl') + (etiq ? '<text class="mt-cn mt-vit" x="' + arrondi(x + 9) + '" y="' + arrondi(y + long / 2 + 6) + '">' + fr(vit, 0) + '</text>' : '');
      };
      pts.forEach((q, i) => {
        s += fl(q.x, q.y, q.p.vit, q.p.dir, i % 2 === 0);
        if (nb(q.p.vag)) s += '<text class="mt-vag" x="' + arrondi(q.x) + '" y="' + arrondi(q.y - 24) + '" text-anchor="middle">' + fr(q.p.vag, 1) + ' m</text>';
      });
      s += fl(cx, cy, m.vent, m.dir, true);
      // capteurs : balise, station, bouée, point de prévision (le camping)
      capteurs(m).forEach((k) => {
        const x = X(k.lon), y = Y(k.lat);
        if (k.id === 'pp') s += '<path class="mt-cap mt-cap-pp' + (k.recent ? '' : ' mt-gris') + '" d="M' + arrondi(x) + ' ' + arrondi(y - 9) + 'L' + arrondi(x + 9) + ' ' + arrondi(y) + 'L' + arrondi(x) + ' ' + arrondi(y + 9) + 'L' + arrondi(x - 9) + ' ' + arrondi(y) + 'Z"/>';
        else if (k.id === 'mf') s += '<rect class="mt-cap mt-cap-mf" x="' + arrondi(x - 7) + '" y="' + arrondi(y - 7) + '" width="14" height="14"/>';
        else s += '<circle class="mt-cap mt-cap-cd" cx="' + arrondi(x) + '" cy="' + arrondi(y) + '" r="8"/>';
      });
      s += '<circle class="mt-camp-anneau" cx="' + arrondi(cx) + '" cy="' + arrondi(cy) + '" r="11"/><circle class="mt-camp" cx="' + arrondi(cx) + '" cy="' + arrondi(cy) + '" r="6"/><text class="mt-cn mt-gras mt-grand-t" x="' + arrondi(cx + 15) + '" y="' + arrondi(cy + 5) + '">Camping</text>';
      const e = 10 * u, bx = x0 + 14, by = y1 - 14;
      s += '<path class="mt-echelle" d="M' + arrondi(bx) + ' ' + arrondi(by - 6) + 'V' + arrondi(by) + 'H' + arrondi(bx + e) + 'V' + arrondi(by - 6) + '"/><text class="mt-cn" x="' + arrondi(bx + e / 2) + '" y="' + arrondi(by - 10) + '" text-anchor="middle">10 km</text>';
      s += '<text class="mt-cn mt-gras" x="' + arrondi(x1 - 18) + '" y="' + arrondi(y0 + 22) + '" text-anchor="middle">N</text><path class="mt-fl" transform="translate(' + arrondi(x1 - 18) + ' ' + arrondi(y0 + 44) + ')" d="' + formeFleche(26, 5, 11, 1.4) + '"/></svg>';
      return s;
    }
    function legendeCarte(m) {
      const sym = (c) => '<svg class="mt-sym" viewBox="-10 -10 20 20" aria-hidden="true">' + c + '</svg>';
      const l = [];
      l.push('<li>' + sym('<circle r="7" class="mt-camp"/><circle r="9.5" class="mt-camp-anneau" fill="none"/>') + '<span>Point de prévision Open-Meteo : au camping</span></li>');
      capteurs(m).forEach((k) => {
        if (k.id === 'pp') l.push('<li>' + sym('<path class="mt-cap mt-cap-pp' + (k.recent ? '' : ' mt-gris') + '" d="M0 -9L9 0L0 9L-9 0Z"/>') + '<span>' + echap(k.nom) + ', à ' + fr(k.km, 1) + ' km : ' + (k.recent ? '<b>mesure réelle</b>, ' + ilYa(k.t) : '<b>ne répond pas</b>' + (k.t ? ' (dernière mesure ' + ilYa(k.t) + ')' : '')) + '</span></li>');
        else if (k.id === 'mf') l.push('<li>' + sym('<rect class="mt-cap mt-cap-mf" x="-7" y="-7" width="14" height="14"/>') + '<span>Station Météo-France de l\'Île d\'Yeu, à ' + fr(k.km, 0) + ' km : pas encore reliée</span></li>');
        else l.push('<li>' + sym('<circle class="mt-cap mt-cap-cd" r="8"/>') + '<span>Bouée de vagues Candhis 08504, Île d\'Yeu, à ' + fr(k.km, 0) + ' km : pas encore reliée</span></li>');
      });
      const mer = (m.ca || []).some((p) => nb(p.vag));
      l.push('<li class="mt-leg-mer">' + (mer ? 'Mer, hauteur des vagues : <i class="mt-sw" style="background:' + FOND_MER[0] + '"></i>moins de 1 m <i class="mt-sw" style="background:' + FOND_MER[1] + '"></i>1 à 2 m <i class="mt-sw" style="background:' + FOND_MER[2] + '"></i>2 m et plus' : 'Hauteur des vagues au large indisponible pour le moment') + '</li>');
      l.push('<li><span>Flèches : vent en km/h, elles pointent là où il va.</span></li>');
      return '<ul class="mt-leg">' + l.join('') + '</ul>';
    }
    function carte(m) {
      const svg = carteSvg(m);
      if (!svg) return null;
      return '<div class="mt-carte-ligne">' + svg + legendeCarte(m) + (m.ca && m.ca.length ? '' : '<p class="mt-petit">Flèches et vagues du large indisponibles pour le moment.</p>') + '</div>';
    }
    function lireTerre() {
      if (window.CARTE_ENVIRONS) return Promise.resolve(true);
      if (!terreEnChargement) {
        terreEnChargement = new Promise((ok) => {
          const s = document.createElement('script'); s.src = 'carte-environs-donnees.js';
          s.onload = () => ok(!!window.CARTE_ENVIRONS); s.onerror = () => { terreEnChargement = null; ok(false); };
          document.head.appendChild(s);
        });
      }
      return terreEnChargement;
    }

    // ---------- marée (niveau de la mer du modèle, relatif au niveau moyen) ----------
    function niveauA(d, ms) {
      const t = d.t, h = d.v.sea_level_height_msl;
      for (let i = 0; i < t.length - 1; i++) if (ms >= t[i] && ms <= t[i + 1] && nb(h[i]) && nb(h[i + 1])) return h[i] + (h[i + 1] - h[i]) * (ms - t[i]) / (t[i + 1] - t[i]);
      return null;
    }
    function infoMaree(tide) {
      const d = tide.d, now = Date.now(), ext = extremes(d), auj = jourCle(now);
      const a = niveauA(d, now - 1800000), b = niveauA(d, now + 1800000);
      return { d, ext, jour: ext.filter((x) => jourCle(x.t) === auj), prochain: ext.find((x) => x.t > now) || null, etat: nb(a) && nb(b) ? (b > a ? 'montante' : 'descendante') : '', niveau: niveauA(d, now), lieu: tide.lieu };
    }
    const titreMaree = (info) => info.lieu === 'sg' ? 'Marée à Saint-Gilles' : 'Marée près du camping';
    function mareeSvg(info, grand) {
      const d = info.d, now = Date.now(), W2 = 360, H2 = grand ? 210 : 140, ml = 40, mr = 12, mt = 20, mb = 22, pw = W2 - ml - mr, ph = H2 - mt - mb;
      const t0 = Math.floor(now / 60000) * 60000 - (heureParis(now) * 60 + Number(partie(now, 'minute'))) * 60000, t1 = t0 + 24 * H;
      const pts = []; for (let i = 0; i < d.t.length; i++) if (d.t[i] >= t0 - H && d.t[i] <= t1 + H && nb(d.v.sea_level_height_msl[i])) pts.push([d.t[i], d.v.sea_level_height_msl[i]]);
      if (pts.length < 3) return '';
      const mn = Math.min.apply(null, pts.map((p) => p[1]).concat([0])), mx = Math.max.apply(null, pts.map((p) => p[1]).concat([0])), e = pasNet(mn, mx, 3);
      const X = (t) => ml + (t - t0) / (t1 - t0) * pw, Y = (v) => mt + ph - (v - e.min) / (e.max - e.min) * ph;
      let s = '<svg class="mt-maree-svg" viewBox="0 0 ' + W2 + ' ' + H2 + '" role="img" aria-label="' + echap(titreMaree(info) + ' : niveau de la mer sur la journée, ' + (info.etat || '') + '.') + '">';
      for (let v = e.min; v <= e.max + e.pas / 1000; v += e.pas) s += '<line class="' + (Math.abs(v) < 1e-9 ? 'mt-zero' : 'mt-quad') + '" x1="' + ml + '" y1="' + arrondi(Y(v)) + '" x2="' + (W2 - mr) + '" y2="' + arrondi(Y(v)) + '"/><text class="mt-axe" x="' + (ml - 5) + '" y="' + arrondi(Y(v) + 4) + '" text-anchor="end">' + (Math.abs(v) < 1e-9 ? '0' : signe(v, e.pas < 1 ? 1 : 0)) + '</text>';
      [0, 6, 12, 18, 24].forEach((h) => { s += '<text class="mt-axe" x="' + arrondi(X(t0 + h * H)) + '" y="' + (H2 - 6) + '" text-anchor="middle">' + h + ' h</text>'; });
      s += '<defs><clipPath id="cm' + (grand ? 'g' : 'p') + '"><rect x="' + ml + '" y="' + mt + '" width="' + pw + '" height="' + ph + '"/></clipPath></defs><path class="mt-courbe mt-c-maree" clip-path="url(#cm' + (grand ? 'g' : 'p') + ')" d="' + pts.map((p, i) => (i ? 'L' : 'M') + arrondi(X(p[0])) + ' ' + arrondi(Y(p[1]))).join('') + '"/>';
      info.jour.forEach((x) => {
        const px = X(x.t), py = Y(x.v), ancre = px < ml + 38 ? 'start' : px > W2 - 44 ? 'end' : 'middle';
        s += '<circle class="mt-maree' + (x.haute ? ' haute' : '') + '" cx="' + arrondi(px) + '" cy="' + arrondi(py) + '" r="4.5"/><text class="mt-axe mt-heure" x="' + arrondi(px) + '" y="' + arrondi(py + (x.haute ? -9 : 17)) + '" text-anchor="' + ancre + '">' + (x.haute ? 'haute ' : 'basse ') + heureTxt(x.t) + '</text>';
      });
      const xn = X(now);
      s += '<line class="mt-maint-r" x1="' + arrondi(xn) + '" y1="' + (mt - 6) + '" x2="' + arrondi(xn) + '" y2="' + (mt + ph) + '"/>';
      if (nb(info.niveau)) s += '<circle class="mt-pt-r" cx="' + arrondi(xn) + '" cy="' + arrondi(Y(info.niveau)) + '" r="5"/>';
      s += '<text class="mt-maint-t" x="' + arrondi(xn + (xn > W2 * 0.7 ? -5 : 5)) + '" y="' + (mt - 7) + '" text-anchor="' + (xn > W2 * 0.7 ? 'end' : 'start') + '">maintenant ' + signe(info.niveau, 1) + ' m</text></svg>';
      return s;
    }
    function panneauMaree(m, grand) {
      if (!m.tide) return '<div class="mt-maree-bloc"><p class="mt-titre-m">Marée</p><p class="mt-vide" role="status">Marée indisponible pour le moment</p></div>';
      const info = infoMaree(m.tide), svg = mareeSvg(info, grand);
      const ligne = (x) => '<li class="' + (x.haute ? 'haute' : 'basse') + (x.t > Date.now() ? '' : ' passee') + '"><span class="mt-mh">' + (x.haute ? 'Haute' : 'Basse') + '</span> <b>' + heureTxt(x.t) + '</b> <small>' + signe(x.v, 1) + ' m</small></li>';
      const prochain = info.prochain ? '<p class="mt-prochaine">Prochaine marée ' + (info.prochain.haute ? 'haute' : 'basse') + ' : <b>' + quandTexte(info.prochain.t) + '</b> (' + signe(info.prochain.v, 1) + ' m par rapport au niveau moyen)</p>' : '';
      return '<div class="mt-maree-bloc"><p class="mt-titre-m">' + titreMaree(info) + (info.etat ? ' <span class="mt-etat mt-' + info.etat + '">' + info.etat + '</span>' : '') + '</p>' + svg + prochain +
        (info.jour.length ? '<ul class="mt-mar-liste">' + info.jour.map(ligne).join('') + '</ul>' : '') +
        '<p class="mt-note">Hauteurs relatives au niveau moyen de la mer (ce ne sont pas celles des annuaires de marée). Heures estimées par modèle : elles peuvent différer de quelques minutes, voire plus, de l\'annuaire officiel. Pas de coefficient.</p></div>';
    }
    function reel(m) {
      if (!m.pp) return '';
      return '<p class="mt-reel"><b>Mesure réelle</b>, balise Pioupiou « ' + echap(m.pp.nom) + ' » à ' + fr(m.pp.km, 1) + ' km du camping, ' + ilYa(m.pp.t) + ' : vent ' + (nb(m.pp.moy) ? fr(m.pp.moy, 0) + ' km/h' : '—') + (nb(m.pp.max) ? ', rafales ' + fr(m.pp.max, 0) + ' km/h' : '') + (nb(m.pp.dir) ? ', ' + echap(ventDe(m.pp.dir)) : '') + '.</p>';
    }
    const quandA = (ms) => { const auj = jourCle(Date.now()), j = jourCle(ms); return j === auj ? 'à ' + heureTxt(ms) : j === jourCle(Date.now() + 24 * H) ? 'demain à ' + heureTxt(ms) : fmtCourt.format(ms) + ' à ' + heureTxt(ms); };
    // grand affichage (écran « Maintenant ») : la bande, le cadran ou la carte au choix
    function interieur() {
      const m = etat(), forme = lireChoix();
      let corps = '';
      if (!m.ok) corps = '<p class="mt-vide" role="status">' + (enCours ? 'Chargement de la météo…' : 'Météo indisponible pour le moment') + '</p>';
      else if (forme === 'cadran') corps = cadran(m);
      else if (forme === 'carte') {
        corps = carte(m);
        if (!corps) { corps = bande(m); lireTerre().then((ok) => { if (ok) rendre(); }); }
      } else corps = bande(m);
      const pied = m.ok ? '<small class="mt-pied">' + (m.maj ? 'Dernière mise à jour à ' + heureTxt(m.maj) : '') + '</small>' : '';
      return '<span class="mt-titre">Météo, vent et mer</span>' + (m.ok && m.ciel ? '<span class="mt-ciel">' + echap(m.ciel) + '</span>' : '') + corps + (m.ok ? reel(m) + pied : '');
    }

    // ---------- petit encadré dans le coin de l'image d'accueil ----------
    const miniFleche = (dir) => '<svg class="mt-pf" viewBox="0 0 20 20" aria-hidden="true">' + fleche(10, 10, dir, 18, 3.4, 7.5, 1.2, 'mt-fl') + '</svg>';
    function texteCoin(m) {
      if (!m.ok) return 'Météo, vent et mer : ' + (enCours ? 'chargement' : 'indisponible pour le moment') + '. Toucher pour ouvrir.';
      return 'Météo : ' + (nb(m.air) ? fr(m.air, 0) + ' °C, ' : '') + texteVent(m).toLowerCase() + (nb(m.vagues) ? ', vagues ' + fr(m.vagues, 1) + ' m' : '') + '. Toucher pour ouvrir la station météo.';
    }
    function coinPilule(m) { // A : « 9° · flèche 28 km/h · vagues 1,8 m »
      return '<span class="mt-pil" data-forme="bande"><b>' + (nb(m.air) ? fr(m.air, 0) + '°' : '—') + '</b><i class="mt-sep">·</i>' + miniFleche(m.dir) + '<b>' + fr(m.vent, 0) + '</b>&nbsp;km/h' +
        (nb(m.vagues) ? '<i class="mt-sep">·</i>vagues&nbsp;<b>' + fr(m.vagues, 1) + '</b>&nbsp;m' : '') + '</span>';
    }
    function coinCadran(m) { // B : petit cadran rond de 56 px, flèche du vent et température
      let s = '<svg class="mt-cc" viewBox="0 0 56 56" data-forme="cadran" aria-hidden="true"><circle class="mt-cc-fond" cx="28" cy="28" r="26.5"/>';
      for (let k = 0; k < 8; k++) { const a = k * 45, p1 = polaire(28, 28, 26.5, a), p2 = polaire(28, 28, k % 2 ? 23.5 : 21, a); s += '<line class="mt-grad mt-fin" x1="' + arrondi(p1[0]) + '" y1="' + arrondi(p1[1]) + '" x2="' + arrondi(p2[0]) + '" y2="' + arrondi(p2[1]) + '"/>'; }
      s += fleche(28, 28, m.dir, 46, 3.6, 13, 1.3, 'mt-fl') + '<circle class="mt-cc-centre" cx="28" cy="28" r="15"/><text class="mt-cc-t" x="28" y="33.5" text-anchor="middle">' + (nb(m.air) ? fr(m.air, 0) + '°' : '—') + '</text></svg>';
      return s;
    }
    function coinCarte(m) { // C : vignette de carte de 64 x 56 px, côte, camping et flèche du vent
      const T = window.CARTE_ENVIRONS; if (!T || !T.terre) return null;
      const b = T.bornes, X = (lon) => (lon - b[1]) / (b[3] - b[1]) * T.larg, Y = (lat) => (b[2] - lat) / (b[2] - b[0]) * T.haut;
      const cx = X(CAMP.lon), cy = Y(CAMP.lat), w = 46, h = w * 56 / 64;
      const f = nb(m.dir) ? fleche(cx, cy, m.dir, 17, 3.4, 7, 1.2, 'mt-fl') : '';
      return '<svg class="mt-cv" viewBox="' + arrondi(cx - w * 0.58) + ' ' + arrondi(cy - h / 2) + ' ' + w + ' ' + arrondi(h) + '" data-forme="carte" aria-hidden="true"><rect class="mt-mer" x="' + arrondi(cx - w) + '" y="' + arrondi(cy - h) + '" width="' + w * 2 + '" height="' + arrondi(h * 2) + '"/><path class="mt-terre" style="stroke-width:.5" d="' + T.terre + '"/>' +
        '<g class="mt-halo">' + f + '</g>' + f + '<circle class="mt-camp" style="stroke-width:1" cx="' + arrondi(cx) + '" cy="' + arrondi(cy) + '" r="2.3"/></svg>';
    }
    function coinInterieur() {
      const m = etat(), forme = lireChoix();
      if (!m.ok) return '<span class="mt-pil" data-forme="bande">' + (enCours ? 'Météo…' : 'Météo indisponible') + '</span>';
      if (forme === 'cadran') return coinCadran(m);
      if (forme === 'carte') { const c = coinCarte(m); if (c) return c; lireTerre().then((ok) => { if (ok) rendre(); }); }
      return coinPilule(m);
    }
    // à poser dans l'image d'accueil : un seul toucher ouvre la station météo
    function coin() {
      return '<a class="meteo-zone mt-coin" data-vue="coin" data-mt="lien" href="#meteo" aria-label="' + echap(texteCoin(etat())) + '">' + coinInterieur() + '</a>';
    }
    // carte compacte du point du jour (version Pro) : une ligne, plus la marée
    function pointInterieur() {
      const m = etat();
      if (!m.ok) return '<span>Météo, vent et mer</span><small>' + (enCours ? 'Chargement…' : 'Indisponible pour le moment') + '</small>';
      const info = m.tide ? infoMaree(m.tide) : null, haute = info && info.ext.find((x) => x.t > Date.now() && x.haute);
      const ligne = [nb(m.air) ? '<b>' + fr(m.air, 0) + ' °C</b>' : '', nb(m.vent) ? 'vent ' + fr(m.vent, 0) + ' km/h ' + echap(ventDe(m.dir)) : '', nb(m.vagues) ? 'vagues ' + fr(m.vagues, 1) + ' m' : ''].filter(Boolean).join(' · ');
      const maree = info && (info.etat || haute) ? 'Marée ' + (info.etat || '') + (haute ? (info.etat ? ', ' : '') + 'haute ' + quandA(haute.t) : '') : '';
      return '<span>Météo, vent et mer</span><span class="mt-pj-ligne">' + ligne + '</span>' + (maree ? '<small>' + maree + '</small>' : '');
    }
    function pointCarte() {
      return '<div class="meteo-zone point point-meteo" data-vue="point" data-mt="lien" data-href="#meteo" role="link" tabindex="0" aria-label="Météo, vent et mer : voir la station">' + pointInterieur() + '</div>';
    }
    function rendre() {
      document.querySelectorAll('.meteo-zone').forEach((z) => {
        if (z.dataset.vue === 'coin') { z.innerHTML = coinInterieur(); z.setAttribute('aria-label', texteCoin(etat())); }
        else if (z.dataset.vue === 'point') z.innerHTML = pointInterieur();
      });
      const pg = document.getElementById('mt-page');
      if (pg && !pg.dataset.fige) { const y = window.scrollY; dessinerPage(pg); window.scrollTo(0, y); }
    }
    function armer() {
      if (minuterie) return;
      minuterie = setInterval(() => { if (!document.querySelector('.meteo-zone')) { clearInterval(minuterie); minuterie = 0; return; } if (!document.hidden) charger(); }, UNE_MIN);
    }
    // à appeler après le dessin d'un écran qui contient l'encadré
    function brancher() {
      if (!document.querySelector('.meteo-zone')) return;
      if (lireChoix() === 'carte') lireTerre().then((ok) => { if (ok) rendre(); });
      charger(); armer();
    }
    // l'encadré entier est un lien vers la station (un élément à part, pour ne pas gêner la mouette ni le rangement)
    const ouvrir = () => { location.hash = '#meteo'; };
    document.addEventListener('click', (e) => { const z = e.target.closest && e.target.closest('.meteo-zone[data-mt="lien"]'); if (z && !e.defaultPrevented) { if (z.tagName === 'A') e.preventDefault(); ouvrir(); } });
    document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.meteo-zone[data-mt="lien"]:not(a)')) { e.preventDefault(); ouvrir(); } });
    window.addEventListener('hashchange', () => setTimeout(() => { if (minuterie && !document.querySelector('.meteo-zone')) { clearInterval(minuterie); minuterie = 0; } }, 0));

    // ---------- choix de l'affichage ----------
    function selecteur(id) {
      const v = lireChoix();
      return '<div class="mt-choix" id="' + id + '" role="radiogroup" aria-label="Affichage de la météo"><span class="mt-choix-lib">Affichage :</span>' +
        FORMES.map(([k, n]) => '<button type="button" role="radio" aria-checked="' + (k === v) + '" class="mt-choisir' + (k === v ? ' actif' : '') + '" data-forme="' + k + '">' + n + '</button>').join('') + '</div>';
    }
    function brancherSelecteur(racine) {
      racine.querySelectorAll('.mt-choisir').forEach((b) => b.addEventListener('click', () => {
        ecrireChoix(b.dataset.forme);
        document.querySelectorAll('.mt-choisir').forEach((x) => { const on = x.dataset.forme === lireChoix(); x.classList.toggle('actif', on); x.setAttribute('aria-checked', String(on)); });
        if (lireChoix() === 'carte') lireTerre().then((ok) => { if (ok) rendre(); });
        rendre(); charger();
        const n = racine.parentElement && racine.parentElement.querySelector('.mt-choix-etat'); if (n) n.textContent = 'Affichage choisi : ' + b.textContent + '.';
      }));
    }
    // réglage de la version Pro : affichage par défaut de cet appareil
    function blocReglage() {
      return '<div class="carte" id="mt-reglage"><h2>Météo, vent et mer</h2><p>Affichage de la météo sur l\'accueil, pour cet appareil. On peut aussi le changer en haut de la page de la météo.</p>' + selecteur('mt-choix-reglage') + '<p class="ok mt-choix-etat" role="status"></p></div>';
    }
    function brancherReglage() { const r = document.getElementById('mt-choix-reglage'); if (r) brancherSelecteur(r); }

    // ---------- page détaillée ----------
    const pasNet = (min, max, n) => {
      const brut = (max - min) / n || 1, p = Math.pow(10, Math.floor(Math.log10(brut))), r = brut / p;
      const pas = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p;
      return { pas, min: Math.floor(min / pas + 1e-9) * pas, max: Math.ceil(max / pas - 1e-9) * pas };
    };
    const W = 360, HT = 170, ML = 42, MR = 10, MT = 16, MB = 24, PW = W - ML - MR, PH = HT - MT - MB;
    function construireGraphe(o, fen) {
      const d = o.d; if (!d) return '';
      const idx = []; for (let i = 0; i < d.t.length; i++) if (d.t[i] >= fen.t0 - H / 2 && d.t[i] <= fen.t1 + H / 2) idx.push(i);
      const valeurs = [];
      o.series.forEach((s) => idx.forEach((i) => { const v = d.v[s.cle][i]; if (nb(v)) valeurs.push(v); }));
      if (!valeurs.length) return '';
      let min = o.min != null ? o.min : Math.min.apply(null, valeurs), max = o.max != null ? o.max : Math.max.apply(null, valeurs);
      if (o.zero) min = Math.min(0, min);
      if (max - min < 1e-6) max = min + 1;
      if (o.min == null || o.max == null) { const e = pasNet(min, max, 4); if (o.min == null) min = e.min; if (o.max == null) max = e.max; if (max <= min) max = min + e.pas; o.pas = e.pas; } else o.pas = o.pas || (max - min) / 4;
      const X = (t) => ML + (t - fen.t0) / (fen.t1 - fen.t0) * PW, Y = (v) => MT + PH - (v - min) / (max - min) * PH;
      const id = 'g' + (++compteur);
      let s = '<svg class="mt-svg" viewBox="0 0 ' + W + ' ' + HT + '" tabindex="0" role="img" aria-label="' + echap(o.titre + ', ' + o.unite + '. Touchez ou utilisez les flèches pour lire les valeurs.') + '" data-g="' + id + '">';
      s += '<defs><clipPath id="c-' + id + '"><rect x="' + ML + '" y="' + MT + '" width="' + PW + '" height="' + PH + '"/></clipPath></defs>';
      s += '<rect class="mt-passe" x="' + ML + '" y="' + MT + '" width="' + arrondi(Math.max(0, X(fen.now) - ML)) + '" height="' + PH + '"/>';
      const dec = o.dec != null ? o.dec : (o.pas < 1 ? 1 : 0);
      for (let v = min; v <= max + o.pas / 1000; v += o.pas) {
        const lib = o.etiqY ? o.etiqY(v) : fr(Math.abs(v) < 1e-9 ? 0 : v, dec);
        s += '<line class="mt-quad" x1="' + ML + '" y1="' + arrondi(Y(v)) + '" x2="' + (W - MR) + '" y2="' + arrondi(Y(v)) + '"/><text class="mt-axe" x="' + (ML - 5) + '" y="' + arrondi(Y(v) + 3.5) + '" text-anchor="end">' + lib + '</text>';
      }
      // repères horaires : minuit (jour) et midi, toutes les 12 h
      for (let t = Math.ceil(fen.t0 / H) * H; t <= fen.t1; t += H) {
        const hh = heureParis(t); if (hh !== 0 && hh !== 12) continue;
        s += (hh === 0 ? '<line class="mt-jour" x1="' + arrondi(X(t)) + '" y1="' + MT + '" x2="' + arrondi(X(t)) + '" y2="' + (MT + PH) + '"/>' : '') +
          '<text class="mt-axe" x="' + arrondi(X(t)) + '" y="' + (HT - 8) + '" text-anchor="middle">' + (hh === 0 ? fmtSemaine.format(t) : '12 h') + '</text>';
      }
      s += '<g clip-path="url(#c-' + id + ')">';
      o.series.forEach((se) => {
        if (o.mode === 'barres') {
          const bw = Math.max(1.5, PW / 72 * 0.7);
          idx.forEach((i) => { const v = d.v[se.cle][i]; if (nb(v) && v > 0) s += '<rect class="mt-barre" fill="' + se.couleur + '" x="' + arrondi(X(d.t[i]) - bw / 2) + '" y="' + arrondi(Y(v)) + '" width="' + arrondi(bw) + '" height="' + arrondi(Y(min) - Y(v)) + '" rx="1"/>'; });
        } else if (o.mode === 'points') {
          idx.forEach((i) => { const v = d.v[se.cle][i]; if (nb(v)) s += '<circle fill="' + se.couleur + '" cx="' + arrondi(X(d.t[i])) + '" cy="' + arrondi(Y(v)) + '" r="2.2"/>'; });
        } else {
          let p = '', ouvert = false;
          idx.forEach((i) => { const v = d.v[se.cle][i]; if (!nb(v)) { ouvert = false; return; } p += (ouvert ? 'L' : 'M') + arrondi(X(d.t[i])) + ' ' + arrondi(Y(v)); ouvert = true; });
          s += '<path class="mt-courbe" stroke="' + se.couleur + '" d="' + p + '"/>';
        }
      });
      s += '</g>';
      // mesure réelle (balise Pioupiou) : un seul point, bien distinct
      (o.reel || []).forEach((r) => { if (r.t >= fen.t0 && r.t <= fen.t1 && nb(r.v)) s += '<circle class="mt-reelpt" cx="' + arrondi(X(r.t)) + '" cy="' + arrondi(Y(Math.min(max, r.v))) + '" r="5"/>'; });
      // marée haute et basse déduites du niveau de la mer
      if (o.marees) extremes(d).filter((x) => x.t >= fen.t0 && x.t <= fen.t1).forEach((x) => {
        s += '<circle class="mt-maree' + (x.haute ? ' haute' : '') + '" cx="' + arrondi(X(x.t)) + '" cy="' + arrondi(Y(x.v)) + '" r="3.5"/><text class="mt-axe mt-heure" x="' + arrondi(X(x.t)) + '" y="' + arrondi(Y(x.v) + (x.haute ? -8 : 15)) + '" text-anchor="middle">' + heureTxt(x.t).replace(' h 00', ' h') + '</text>';
      });
      const xm = X(fen.now), ancre = xm > W * 0.72 ? 'end' : 'start';
      s += '<line class="mt-maint" x1="' + arrondi(xm) + '" y1="' + (MT - 4) + '" x2="' + arrondi(xm) + '" y2="' + (MT + PH) + '"/><text class="mt-maint-t" x="' + arrondi(xm + (ancre === 'end' ? -4 : 4)) + '" y="' + (MT - 5) + '" text-anchor="' + ancre + '">maintenant</text>';
      s += '<line class="mt-croix" x1="0" y1="' + MT + '" x2="0" y2="' + (MT + PH) + '" visibility="hidden"/><g class="mt-marques"></g>';
      s += '<rect class="mt-zone" x="' + ML + '" y="' + MT + '" width="' + PW + '" height="' + PH + '"/></svg>';
      const legende = '<p class="mt-legende-g">' + o.series.map((se) => '<span class="mt-cle"><i style="background:' + se.couleur + '"></i>' + echap(se.nom) + '</span>').join('') + (o.reel && o.reel.some((r) => nb(r.v)) ? '<span class="mt-cle"><i class="mt-cle-reel"></i>Mesure réelle</span>' : '') + (o.marees ? '<span class="mt-cle"><i class="mt-cle-pm"></i>marée haute (heure estimée)</span><span class="mt-cle"><i class="mt-cle-bm"></i>marée basse</span>' : '') + '</p>';
      graphes[id] = { o, d, idx, X, Y, fen, dec, min, max, courant: null };
      return '<figure class="mt-graphe"><figcaption>' + echap(o.titre) + ' <span class="mt-unite">(' + echap(o.unite) + ')</span></figcaption>' + legende + '<p class="mt-lecture" role="status" aria-live="polite" data-g="' + id + '"></p>' + s + '</figure>';
    }
    function textePoint(g, i) {
      const t = g.d.t[i], o = g.o;
      const quand = Math.abs(t - g.fen.now) < H / 2 ? 'Maintenant (' + heureRonde(t) + ')' : fmtCourt.format(t) + ', ' + heureRonde(t);
      return '<span class="mt-quand">' + quand + '</span> ' + o.series.map((se) => { const v = g.d.v[se.cle][i]; return '<span class="mt-pt"><i style="background:' + se.couleur + '"></i>' + echap(se.nom) + ' <b>' + (o.etiqV ? o.etiqV(v) : fr(v, o.dec != null ? o.dec : (o.pas < 1 ? 1 : 0))) + '</b> ' + echap(o.unite) + '</span>'; }).join(' ');
    }
    function placerCurseur(id, i) {
      const g = graphes[id]; if (!g) return;
      const svg = document.querySelector('svg[data-g="' + id + '"]'); if (!svg) return;
      g.courant = i;
      const x = g.X(g.d.t[i]);
      const c = svg.querySelector('.mt-croix'); c.setAttribute('x1', arrondi(x)); c.setAttribute('x2', arrondi(x)); c.setAttribute('visibility', 'visible');
      svg.querySelector('.mt-marques').innerHTML = g.o.series.map((se) => { const v = g.d.v[se.cle][i]; return nb(v) ? '<circle class="mt-marque" fill="' + se.couleur + '" cx="' + arrondi(x) + '" cy="' + arrondi(g.Y(v)) + '" r="4.5"/>' : ''; }).join('');
      const l = document.querySelector('.mt-lecture[data-g="' + id + '"]'); if (l) l.innerHTML = textePoint(g, i);
    }
    function brancherGraphes(racine) {
      racine.querySelectorAll('svg.mt-svg').forEach((svg) => {
        const id = svg.dataset.g, g = graphes[id]; if (!g) return;
        const plusProche = (clientX) => {
          const r = svg.getBoundingClientRect(), x = (clientX - r.left) / r.width * W, t = g.fen.t0 + (x - ML) / PW * (g.fen.t1 - g.fen.t0);
          let b = g.idx[0], bd = Infinity; g.idx.forEach((i) => { const dd = Math.abs(g.d.t[i] - t); if (dd < bd) { bd = dd; b = i; } }); return b;
        };
        const surMouvement = (e) => placerCurseur(id, plusProche(e.clientX));
        svg.addEventListener('pointerdown', (e) => { surMouvement(e); try { svg.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } });
        svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) surMouvement(e); });
        svg.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
          const p = g.idx.indexOf(g.courant == null ? procheIndex(g.d.t, g.fen.now) : g.courant), n = Math.max(0, Math.min(g.idx.length - 1, p + (e.key === 'ArrowRight' ? 1 : -1)));
          placerCurseur(id, g.idx[n]);
        });
        placerCurseur(id, procheIndex(g.d.t, g.fen.now));
        const c = svg.querySelector('.mt-croix'); if (c) c.setAttribute('visibility', 'hidden'); // au départ : seulement la valeur du moment, sans curseur
      });
    }
    const COUL1 = '#257de0', COUL2 = '#f47230';
    function tableau(m, fen) {
      const lignes = [], om = m.om, ma = m.ma, base = om || ma; if (!base) return '';
      for (let t = Math.ceil(fen.t0 / (3 * H)) * 3 * H; t <= fen.t1; t += 3 * H) {
        const a = om ? procheIndex(om.t, t) : -1, b = ma ? procheIndex(ma.t, t) : -1;
        const va = (k) => a >= 0 && Math.abs(om.t[a] - t) < H ? om.v[k][a] : null, vb = (k) => b >= 0 && Math.abs(ma.t[b] - t) < H ? ma.v[k][b] : null;
        lignes.push('<tr><th scope="row">' + fmtSemaine.format(t) + ' ' + heureRonde(t) + '</th><td>' + fr(va('wind_speed_10m'), 0) + '</td><td>' + fr(va('wind_gusts_10m'), 0) + '</td><td>' + fr(va('wind_direction_10m'), 0) + '</td><td>' + fr(va('temperature_2m'), 1) + '</td><td>' + fr(va('relative_humidity_2m'), 0) + '</td><td>' + fr(va('pressure_msl'), 0) + '</td><td>' + fr(va('precipitation'), 1) + '</td><td>' + fr(vb('wave_height'), 1) + '</td><td>' + fr(vb('wave_period'), 0) + '</td><td>' + fr(vb('sea_surface_temperature'), 1) + '</td><td>' + fr(vb('sea_level_height_msl'), 2) + '</td></tr>');
      }
      return '<details class="carte mt-tableau"><summary>Voir les valeurs en tableau (toutes les 3 heures)</summary><div class="mt-defile"><table><thead><tr><th scope="col">Heure</th><th scope="col">Vent (km/h)</th><th scope="col">Rafales (km/h)</th><th scope="col">Direction (°)</th><th scope="col">Air (°C)</th><th scope="col">Humidité (%)</th><th scope="col">Pression (hPa)</th><th scope="col">Pluie (mm/h)</th><th scope="col">Vagues (m)</th><th scope="col">Période (s)</th><th scope="col">Eau (°C)</th><th scope="col">Niveau de la mer (m)</th></tr></thead><tbody>' + lignes.join('') + '</tbody></table></div></details>';
    }
    // ---------- carte de la marée près du camping : vraies données IGN BD TOPO et OpenStreetMap ----------
    // projection locale : x = longitude × cos 46,6° (en mètres), y = latitude, l'origine est l'entrée du camping ; 1 unité = 1 mètre
    const KX = Math.cos(46.6 * Math.PI / 180) * 111320, KY = 111320;
    const VUE = { x0: -1750, y0: -1000, l: 2000, h: 1700 };
    let GEO = null;
    const mFmt = (v) => (Math.round(v / 10) * 10).toLocaleString('fr-FR').replace(/[  ]/g, ' ');
    function plusProche(p, ln) { // point d'une ligne le plus proche de p : { d, q }
      let best = { d: Infinity, q: null };
      for (let i = 0; i < ln.length - 1; i++) {
        const a = ln[i], b = ln[i + 1], vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy;
        const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2)) : 0, q = [a[0] + t * vx, a[1] + t * vy], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < best.d) best = { d, q };
      }
      return best;
    }
    const plusProcheDe = (p, lignes) => lignes.reduce((b, ln) => { const r = plusProche(p, ln); return r.d < b.d ? r : b; }, { d: Infinity, q: null });
    function cote(p, ln) { // > 0 : du côté de la terre (à droite de la limite haute, orientée du sud au nord)
      const r = plusProche(p, ln); let bi = 0, bd = Infinity;
      for (let i = 0; i < ln.length - 1; i++) { const d = plusProche(p, [ln[i], ln[i + 1]]).d; if (d < bd) { bd = d; bi = i; } }
      const a = ln[bi], b = ln[bi + 1]; return r.q ? (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) : 0;
    }
    function geoMaree() {
      if (GEO) return GEO;
      const D = window.CARTE_MAREE;
      if (!D || !Array.isArray(D.limites) || !Array.isArray(D.entree) || !Array.isArray(D.estran)) return null;
      const E = D.entree, pr = (p) => [(p[0] - E[0]) * KX, (E[1] - p[1]) * KY];
      const pt = (q) => arrondi(q[0]) + ' ' + arrondi(q[1]);
      const anneaux = (g) => g && g.type === 'Polygon' ? [g.coordinates] : g && g.type === 'MultiPolygon' ? g.coordinates : [];
      const dessin = (L) => L.map((e) => anneaux(e.geo).map((poly) => poly.map((r) => 'M' + r.map((p) => pt(pr(p))).join('L') + 'Z').join('')).join('')).join('');
      const lignes = (niv) => { const o = []; D.limites.forEach((l) => { if (l.niveau !== niv || !l.geo) return; const cs = l.geo.coordinates; (l.geo.type === 'MultiLineString' ? cs : [cs]).forEach((ln) => { if (ln.length > 1) o.push(ln.map(pr)); }); }); return o; };
      const haute = lignes('haute'), basse = lignes('basse');
      if (!haute.length || !basse.length) return null;
      const longue = (L) => L.reduce((a, b) => b.length > a.length ? b : a, L[0]);
      const sudNord = (ln) => ln[0][1] < ln[ln.length - 1][1] ? ln.slice().reverse() : ln; // y vers le bas : le sud a le plus grand y
      const B = sudNord(longue(basse)), Hh = sudNord(longue(haute));
      const trace = (L) => L.map((ln) => 'M' + ln.map(pt).join('L')).join('');
      const route = Array.isArray(D.chemin) && D.chemin.length > 1 ? D.chemin.map(pr) : null;
      const centre = (e) => { const r = anneaux(e.geo)[0] && anneaux(e.geo)[0][0]; if (!r) return null; const q = r.map(pr); return [moyenne(q.map((x) => x[0])), moyenne(q.map((x) => x[1]))]; };
      GEO = {
        B, Hh, haute, basse, route, metres: D.chemin_m, source: D.source,
        sable: dessin(D.estran.filter((e) => e.nature === 'Sable')), rocheE: dessin(D.estran.filter((e) => e.nature !== 'Sable')),
        plages: dessin(D.plages || []), rochers: dessin(D.rochers || []),
        noms: (D.plages || []).filter((e) => e.nom).map((e) => ({ nom: e.nom, c: centre(e) })).filter((e) => e.c && e.c[0] > VUE.x0 + 200 && e.c[0] < VUE.x0 + VUE.l - 200 && e.c[1] > VUE.y0 + 100 && e.c[1] < VUE.y0 + VUE.h - 100 && cote(e.c, Hh) > 0),
        zone: 'M' + B.map(pt).join('L') + 'L' + Hh.slice().reverse().map(pt).join('L') + 'Z',
        traceHaute: trace(haute), traceBasse: trace(basse), traceRoute: route ? 'M' + route.map(pt).join('L') : '',
        dHaute: plusProcheDe([0, 0], haute), dBasse: plusProcheDe([0, 0], basse), cache: {},
      };
      return GEO;
    }
    // bord de l'eau pour une fraction f de la marée (0 = plus basses eaux, 1 = plus hautes eaux) : chaque point de la limite basse glisse vers le point le plus proche de la limite haute
    function bordEau(g, f) {
      const k = Math.round(f * 100); if (g.cache[k]) return g.cache[k];
      const ff = k / 100, e = g.B.map((v) => { const q = plusProche(v, g.Hh).q; return [v[0] + ff * (q[0] - v[0]), v[1] + ff * (q[1] - v[1])]; });
      const a = e[0], z = e[e.length - 1];
      return (g.cache[k] = { pts: e, ligne: 'M' + e.map((p) => arrondi(p[0]) + ' ' + arrondi(p[1])).join('L'), eau: 'M' + e.map((p) => arrondi(p[0]) + ' ' + arrondi(p[1])).join('L') + 'L-6000 ' + arrondi(z[1]) + 'L-6000 ' + arrondi(a[1]) + 'Z', dist: plusProche([0, 0], e) });
    }
    // fraction de la marée du moment : niveau entre le minimum (0) et le maximum (1) de la journée
    function fractionMaree(tide) {
      if (!tide) return null;
      const d = tide.d, h = d.v.sea_level_height_msl, auj = jourCle(Date.now()), v = [];
      d.t.forEach((t, i) => { if (jourCle(t) === auj && nb(h[i])) v.push(h[i]); });
      const n = niveauA(d, Date.now()); if (v.length < 6 || !nb(n)) return null;
      const mn = Math.min.apply(null, v), mx = Math.max.apply(null, v); if (mx - mn < 0.05) return null;
      return Math.max(0, Math.min(1, (n - mn) / (mx - mn)));
    }
    let idHach = 0;
    function carteMareeSvg(g, f, o) { // o.mini : vignette sans étiquettes
      const id = 'hach' + (++idHach), V = VUE, mini = !!(o && o.mini), x1 = V.x0 + V.l, y1 = V.y0 + V.h, bord = f != null ? bordEau(g, f) : null;
      let s = '<svg class="mt-pres' + (mini ? ' mt-pres-mini' : '') + '" viewBox="' + V.x0 + ' ' + V.y0 + ' ' + V.l + ' ' + V.h + '" role="img" aria-label="' + echap((o && o.alt) || 'Carte de la marée près du camping : zone d\'estran, limites de marée haute et basse, chemin à pied.') + '">';
      s += '<defs><pattern id="' + id + '" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="46" height="46" fill="#bfe0f3" fill-opacity=".55"/><line x1="0" y1="0" x2="0" y2="46" stroke="#2a7fae" stroke-width="12"/></pattern></defs>';
      s += '<rect class="mt-p-terre" x="' + V.x0 + '" y="' + V.y0 + '" width="' + V.l + '" height="' + V.h + '"/>';
      s += '<path class="mt-p-plage" fill-rule="evenodd" d="' + g.plages + '"/><path class="mt-p-roche" fill-rule="evenodd" d="' + g.rochers + '"/>';
      s += '<path class="mt-p-sable" fill-rule="evenodd" d="' + g.sable + '"/><path class="mt-p-roche-e" fill-rule="evenodd" d="' + g.rocheE + '"/>';
      s += '<path fill="url(#' + id + ')" d="' + g.zone + '"/>';
      if (bord) s += '<path class="mt-p-eau" d="' + bord.eau + '"/>';
      s += '<path class="mt-p-basse" d="' + g.traceBasse + '"/><path class="mt-p-haute" d="' + g.traceHaute + '"/>';
      if (bord) s += '<path class="mt-p-bord-o" d="' + bord.ligne + '"/><path class="mt-p-bord" d="' + bord.ligne + '"/>';
      if (g.traceRoute) s += '<path class="mt-p-chemin-o" d="' + g.traceRoute + '"/><path class="mt-p-chemin" d="' + g.traceRoute + '"/>';
      if (!mini && bord) s += '<line class="mt-p-mesure" x1="0" y1="0" x2="' + arrondi(bord.dist.q[0]) + '" y2="' + arrondi(bord.dist.q[1]) + '"/>';
      s += '<circle class="mt-p-entree-a" cx="0" cy="0" r="' + (mini ? 70 : 46) + '"/><circle class="mt-p-entree" cx="0" cy="0" r="' + (mini ? 36 : 24) + '"/>';
      if (!mini) {
        s += '<text class="mt-p-t mt-p-gras" x="60" y="-72" text-anchor="end">Camping, entrée</text>';
        if (g.route) { const m = g.route[Math.floor(g.route.length * 0.55)]; s += '<text class="mt-p-t mt-p-chemint" x="' + arrondi(m[0] + 60) + '" y="' + arrondi(m[1] + 150) + '">À pied : ' + mFmt(g.metres || 0) + ' m</text>'; }
        g.noms.forEach((n) => { s += '<text class="mt-p-t mt-p-ital" x="' + arrondi(n.c[0]) + '" y="' + arrondi(n.c[1]) + '" text-anchor="middle">' + echap(n.nom) + '</text>'; });
        s += '<text class="mt-p-t mt-p-mer" x="' + (V.x0 + 130) + '" y="' + (V.y0 + Math.round(V.h * 0.8)) + '">Mer</text>';
        if (bord) s += '<text class="mt-p-t mt-p-bordt" x="' + arrondi(Math.max(V.x0 + 40, bord.dist.q[0] - 40)) + '" y="' + arrondi(bord.dist.q[1] - 70) + '" text-anchor="end">eau maintenant<tspan x="' + arrondi(Math.max(V.x0 + 40, bord.dist.q[0] - 40)) + '" dy="78">(estimation)</tspan></text>';
        const bx = V.x0 + 90, by = y1 - 90;
        s += '<path class="mt-p-echelle" d="M' + bx + ' ' + (by - 34) + 'V' + by + 'H' + (bx + 500) + 'V' + (by - 34) + 'M' + (bx + 250) + ' ' + by + 'V' + (by - 20) + '"/><text class="mt-p-t" x="' + (bx + 250) + '" y="' + (by - 48) + '" text-anchor="middle">500 m</text>';
        s += '<text class="mt-p-t mt-p-gras" x="' + (x1 - 70) + '" y="' + (V.y0 + 100) + '" text-anchor="middle">N</text><path class="mt-fl" transform="translate(' + (x1 - 70) + ' ' + (V.y0 + 210) + ')" d="' + formeFleche(180, 30, 62, 8) + '"/>';
      }
      return s + '</svg>';
    }
    function vignetteMaree(g, f, titre, sous, petit, alt) {
      return '<figure class="mt-vign">' + carteMareeSvg(g, f, { mini: true, alt }) + '<figcaption><span>' + titre + '</span><b>' + sous + '</b><small>' + petit + '</small></figcaption></figure>';
    }
    function traineesVent(m) {
      const v = m.vent, trav = ((m.dir + 180) % 360 + 360) % 360, dur = Math.max(1.1, Math.min(7, 60 / Math.max(v, 3)));
      let sp = ''; for (let i = 0; i < 26; i++) { const p = ((i * 0.618) % 1), top = ((i * 37 + 11) % 97) + 1; sp += '<span style="top:' + top + '%;width:' + (9 + (i % 3) * 5) + '%;--p:' + p.toFixed(2) + ';animation-delay:-' + (p * dur).toFixed(2) + 's"></span>'; }
      return '<div class="mt-souffle" aria-hidden="true"><div class="mt-souffle-in" style="transform:rotate(' + Math.round(trav - 90) + 'deg);--dur:' + dur.toFixed(2) + 's">' + sp + '</div></div>';
    }
    function presCamping(m) {
      const g = geoMaree();
      if (!g) return '<p class="mt-vide" role="status">La carte de la marée près du camping est indisponible.</p>';
      const f = fractionMaree(m.tide), now = Date.now(), info = m.tide ? infoMaree(m.tide) : null;
      const bord = f != null ? bordEau(g, f) : null, ext = info ? info.ext : [];
      const hautes = ext.find((x) => x.t > now && x.haute), basses = ext.find((x) => x.t > now && !x.haute);
      const dH = g.dHaute.d, dB = g.dBasse.d, minutes = g.metres ? Math.round(g.metres / 75) : null;
      const leg = (cls, txt) => '<li><i class="mt-lg ' + cls + '"></i><span>' + txt + '</span></li>';
      const dist = '<ul class="mt-dist">' +
        '<li><span>Limite de marée haute</span><b>' + mFmt(dH) + ' m</b><small>à vol d\'oiseau depuis l\'entrée</small></li>' +
        '<li class="mt-dist-now"><span>Bord de l\'eau maintenant</span>' + (bord ? '<b>' + mFmt(bord.dist.d) + ' m</b><small>estimation, ' + (info && info.etat ? 'marée ' + info.etat : 'selon le niveau de la marée') + '</small>' : '<b>—</b><small>niveau de la marée indisponible</small>') + '</li>' +
        '<li><span>Limite de marée basse</span><b>' + mFmt(dB) + ' m</b><small>à vol d\'oiseau depuis l\'entrée</small></li>' +
        '<li><span>À pied jusqu\'à la plage</span><b>' + (g.metres ? mFmt(g.metres) + ' m' : '—') + '</b><small>' + (minutes ? 'environ ' + minutes + ' min (estimation à 4,5 km/h)' : 'chemin relevé') + '</small></li></ul>';
      const vignettes = '<div class="mt-vignettes">' +
        vignetteMaree(g, 1, 'Marée haute', hautes ? quandTexte(hautes.t) : '—', 'eau à ' + mFmt(dH) + ' m', 'Bord de l\'eau à marée haute : la limite de marée haute, à ' + mFmt(dH) + ' mètres de l\'entrée.') +
        vignetteMaree(g, f != null ? f : 0.5, 'Maintenant', heureTxt(now), bord ? 'eau à ' + mFmt(bord.dist.d) + ' m (estimation)' : 'niveau indisponible', 'Bord de l\'eau maintenant, estimation.') +
        vignetteMaree(g, 0, 'Marée basse', basses ? quandTexte(basses.t) : '—', 'eau à ' + mFmt(dB) + ' m', 'Bord de l\'eau à marée basse : la limite de marée basse, à ' + mFmt(dB) + ' mètres de l\'entrée.') + '</div>';
      const peutVent = nb(m.vent) && nb(m.dir);
      return '<div class="mt-pres-barre"><button type="button" class="mt-bouton-vent' + (ventCarte && peutVent ? ' actif' : '') + '" id="mt-vent-bouton" aria-pressed="' + (ventCarte && peutVent) + '"' + (peutVent ? '' : ' disabled') + '>Vent</button><span class="mt-note">' + (peutVent ? 'Touchez pour voir le vent passer sur la carte ; touchez encore pour revenir.' : 'Vent indisponible pour le moment.') + '</span></div>' +
        '<div class="mt-pres-carte' + (ventCarte && peutVent ? ' vent' : '') + '" id="mt-pres-carte">' + carteMareeSvg(g, f) + (peutVent ? traineesVent(m) + '<p class="mt-souffle-val" role="status">Vent ' + echap(ventDe(m.dir)) + ' : <b>' + fr(m.vent, 0) + '</b> km/h</p>' : '') + '</div>' +
        '<ul class="mt-leg mt-leg-p">' +
        leg('mt-lg-mer', 'Mer') + leg('mt-lg-hach', 'Zone d\'estran : sous l\'eau à marée haute, à découvert à marée basse') + leg('mt-lg-sable', 'Sable sec') + leg('mt-lg-roche', 'Rochers') + leg('mt-lg-terre', 'Terre') +
        leg('mt-lg-haute', 'Trait plein : limite de marée haute (plus hautes eaux)') + leg('mt-lg-basse', 'Pointillé : limite de marée basse (plus basses eaux)') + leg('mt-lg-bord', 'Trait blanc épais : bord de l\'eau maintenant (estimation)') + leg('mt-lg-chemin', 'Orange : chemin à pied depuis l\'entrée') + '</ul>' +
        '<h3 class="mt-h3">Distances depuis l\'entrée du camping</h3>' + dist +
        '<h3 class="mt-h3">Marée haute, maintenant, marée basse</h3>' + vignettes +
        '<p class="mt-phrase">À marée haute, la zone hachurée est sous l\'eau ; à marée basse elle devient du sable et l\'eau est à environ 1 km.</p>' +
        '<p class="mt-note">Le bord de l\'eau maintenant est une estimation : il est placé entre les deux limites selon le niveau de la marée du moment (' + (f != null ? Math.round(f * 100) + ' % entre le plus bas et le plus haut de la journée' : 'niveau indisponible') + '), calculé par modèle. Les distances sont à vol d\'oiseau, mesurées sur les données. Marées estimées par modèle : elles peuvent différer de l\'annuaire officiel.</p>' +
        '<p class="mt-source">Crédits : IGN BD TOPO, OpenStreetMap.</p>';
    }
    function brancherPres(zone) {
      const b = zone.querySelector('#mt-vent-bouton'), c = zone.querySelector('#mt-pres-carte'); if (!b || !c) return;
      const basculer = () => { ventCarte = !ventCarte; c.classList.toggle('vent', ventCarte); b.classList.toggle('actif', ventCarte); b.setAttribute('aria-pressed', String(ventCarte)); };
      b.addEventListener('click', basculer);
      c.addEventListener('click', () => { if (ventCarte) basculer(); });
    }

    // ---------- écrans de la station ----------
    const ONGLETS = [['maintenant', 'Maintenant'], ['vent', 'Vent'], ['mer', 'Mer et marée'], ['carte', 'Carte'], ['capteurs', 'Capteurs'], ['fiabilite', 'Fiabilité']];
    let onglet = 'maintenant', vueCarte = 'autour', ventCarte = false;
    const plat = (x) => '<div class="meteo-bloc mt-plat">' + x + '</div>';
    function resume(m) {
      const info = m.tide ? infoMaree(m.tide) : null, ac = accordModeles(m.mo), haute = info && info.ext.find((x) => x.t > Date.now() && x.haute);
      const l = [];
      l.push('<li><b>Vent</b> ' + (nb(m.vent) ? echap(ventDe(m.dir)) + (nb(m.dir) ? ' (' + lettresVent(m.dir) + ', ' + fr(m.dir, 0) + '°)' : '') + ' : ' + fr(m.vent, 0) + ' km/h, rafales ' + fr(m.raf, 0) + ' km/h, force ' + forceBf(m.vent) + ' de Beaufort' : 'indisponible') + '</li>');
      l.push('<li><b>Mer</b> ' + (nb(m.vagues) ? 'vagues ' + fr(m.vagues, 1) + ' m' + (nb(m.periode) ? ', période ' + fr(m.periode, 0) + ' s' : '') + (nb(m.eau) ? ', eau ' + fr(m.eau, 0) + ' °C' : '') : 'indisponible') + '</li>');
      l.push('<li><b>Marée</b> ' + (info ? (info.etat || '') + (haute ? (info.etat ? ', ' : '') + 'prochaine haute ' + quandA(haute.t) : '') : 'indisponible') + '</li>');
      l.push('<li><b>Air</b> ' + (nb(m.air) ? fr(m.air, 0) + ' °C, ressenti ' + fr(m.app, 0) + ' °C, humidité ' + fr(m.hum, 0) + ' %, pluie ' + fr(m.pluie, 1) + ' mm' : 'indisponible') + '</li>');
      if (ac) l.push('<li><b>Prévision du vent, 24 prochaines heures</b> ' + (ac.sur ? 'sûre' : 'incertaine') + ' : les modèles s\'écartent de ' + fr(ac.ecartMoy, 0) + ' km/h en moyenne</li>');
      return '<section class="carte mt-groupe"><h2>En résumé</h2><ul class="mt-resume">' + l.join('') + '</ul></section>';
    }
    function ecranMaintenant(m, fen, g) {
      let h = '<div class="meteo-bloc meteo-zone mt-grand" data-vue="grand" data-mt="page">' + interieur() + '</div>' + resume(m);
      h += '<details class="carte mt-tableau"><summary>Courbes de l\'air (température, humidité, pression, pluie)</summary>' +
        g({ titre: "Température de l'air", unite: '°C', d: m.om, series: [{ cle: 'temperature_2m', nom: 'Température', couleur: COUL1 }] }) +
        g({ titre: 'Humidité', unite: '%', d: m.om, min: 0, max: 100, pas: 25, series: [{ cle: 'relative_humidity_2m', nom: 'Humidité', couleur: COUL1 }] }) +
        g({ titre: 'Pression au niveau de la mer', unite: 'hPa', d: m.om, series: [{ cle: 'pressure_msl', nom: 'Pression', couleur: COUL1 }] }) +
        g({ titre: 'Pluie', unite: 'mm par heure', d: m.om, zero: true, mode: 'barres', dec: 1, series: [{ cle: 'precipitation', nom: 'Pluie', couleur: COUL1 }] }) +
        '<p class="mt-source">Source : prévision de modèle (Open-Meteo), au point du camping.</p></details>';
      return h + tableau(m, fen);
    }
    function ecranVent(m, fen, g) {
      const reelVent = m.pp ? [{ t: m.pp.t, v: m.pp.moy }] : [];
      const dirs = { min: 0, max: 360, pas: 90, mode: 'points', etiqY: (v) => ({ 0: 'N', 90: 'E', 180: 'S', 270: 'O', 360: 'N' }[v] || ''), etiqV: (v) => nb(v) ? fr(v, 0) + ' (' + nomCardinal(v) + ')' : '—' };
      return '<section class="carte mt-groupe"><h2>Vent</h2>' + plat((nb(m.vent) ? '<p class="mt-gros-vent">Vent ' + echap(ventDe(m.dir)) + ' : <b>' + fr(m.vent, 0) + '</b> km/h, rafales <b>' + fr(m.raf, 0) + '</b> km/h</p>' : '') + beaufort(m) + reel(m)) +
        g({ titre: 'Vent moyen et rafales', unite: 'km/h', d: m.om, zero: true, series: [{ cle: 'wind_speed_10m', nom: 'Vent moyen', couleur: COUL1 }, { cle: 'wind_gusts_10m', nom: 'Rafales', couleur: COUL2 }], reel: reelVent }) +
        g(Object.assign({ titre: "Direction d'où vient le vent", unite: 'degrés, 0 = nord', d: m.om, series: [{ cle: 'wind_direction_10m', nom: 'Direction', couleur: COUL1 }] }, dirs)) +
        '<p class="mt-source">Source : prévision de modèle (Open-Meteo), au point du camping.</p><p class="mt-note">Les 24 dernières heures sont aussi calculées par le modèle : ce ne sont pas des mesures.</p>' +
        (m.pp ? '<p class="mt-source">Source : mesure réelle, balise Pioupiou « ' + echap(m.pp.nom) + ' », à ' + fr(m.pp.km, 1) + ' km. Citation : contributeurs du réseau Pioupiou.</p>' : '') + '</section>';
    }
    function ecranMer(m, fen, g) {
      const lieu = m.lieuMer === 'large' ? 'prévision de modèle (Open-Meteo Marine), en mer à ' + fr(km(CAMP, LARGE), 1) + ' km du camping (point le plus proche où le modèle calcule la mer)' : 'prévision de modèle (Open-Meteo Marine), au point du camping';
      let h = '<section class="carte mt-groupe" id="mt-maree"><h2>Marée</h2>' + plat(panneauMaree(m, true)) + (m.tide ? '<p class="mt-source">Source : prévision de modèle (Open-Meteo Marine), ' + (m.tide.lieu === 'sg' ? 'point en mer près de Saint-Gilles-Croix-de-Vie (46,69 ; −1,97)' : 'au point du camping ou en mer tout près') + '.</p>' : '') + '</section>';
      if (m.ma) h += '<section class="carte mt-groupe"><h2>Mer</h2>' +
        g({ titre: 'Hauteur des vagues', unite: 'm', d: m.ma, zero: true, dec: 1, series: [{ cle: 'wave_height', nom: 'Vagues', couleur: COUL1 }] }) +
        g({ titre: 'Période des vagues', unite: 's', d: m.ma, zero: true, series: [{ cle: 'wave_period', nom: 'Période', couleur: COUL1 }] }) +
        g({ titre: "Température de l'eau", unite: '°C', d: m.ma, series: [{ cle: 'sea_surface_temperature', nom: 'Eau', couleur: COUL1 }] }) +
        g({ titre: 'Niveau de la mer', unite: 'm, par rapport au niveau moyen', d: m.tide ? m.tide.d : m.ma, dec: 1, marees: true, series: [{ cle: 'sea_level_height_msl', nom: 'Niveau', couleur: COUL1 }] }) +
        '<p class="mt-source">Source : ' + lieu + '. Le niveau de la mer vient du point de la marée (voir plus haut).</p></section>';
      else h += '<section class="carte mt-groupe"><h2>Mer</h2><p class="mt-vide">Données de la mer indisponibles pour le moment.</p></section>';
      return h;
    }
    function ecranCarte(m) {
      const seg = '<div class="mt-seg" role="radiogroup" aria-label="Vue de la carte">' + [['autour', 'Autour'], ['pres', 'Près du camping']].map(([k, n]) => '<button type="button" role="radio" aria-checked="' + (k === vueCarte) + '" class="mt-choisir' + (k === vueCarte ? ' actif' : '') + '" data-vue-carte="' + k + '">' + n + '</button>').join('') + '</div>';
      if (vueCarte === 'pres') return '<section class="carte mt-groupe" id="mt-pres">' + seg + '<h2>Marée près du camping</h2>' + plat(presCamping(m)) + '</section>';
      const pc = m.ok ? carte(m) : null;
      return '<section class="carte mt-groupe" id="mt-capteurs-carte">' + seg + '<h2>Autour du camping</h2>' + plat(pc ? '<h3 class="mt-h3">Capteurs, avec leur distance au camping</h3>' + pc : '<p class="mt-vide">Chargement de la carte…</p>') + '</section>';
    }
    function ficheCapteur(titre, nature, distance, etatTxt, licence, note) {
      return '<article class="mt-fiche"><h3>' + titre + '</h3><dl><dt>Nature</dt><dd>' + nature + '</dd><dt>Distance</dt><dd>' + distance + '</dd><dt>État</dt><dd>' + etatTxt + '</dd><dt>Licence</dt><dd>' + licence + '</dd></dl>' + (note ? '<p class="mt-note">' + note + '</p>' : '') + '</article>';
    }
    function ecranCapteurs(m) {
      const rel = (t) => t ? 'relevé ' + ilYa(t) : 'pas encore reçu';
      const cc = '<a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noopener">CC BY 4.0</a> (Open-Meteo.com)';
      const f = [];
      f.push(ficheCapteur('Prévision du vent et de l\'air, Open-Meteo', '<b>prévision</b> de modèle, pas une mesure', 'au point du camping (0 km)', m.om ? rel(m.omT) : 'indisponible pour le moment', cc));
      f.push(ficheCapteur('Vagues et eau, Open-Meteo Marine', '<b>prévision</b> de modèle, pas une mesure', m.lieuMer === 'large' ? 'en mer, à ' + fr(km(CAMP, LARGE), 1) + ' km du camping' : 'au point du camping', m.ma ? rel(m.maT) : 'indisponible pour le moment', cc));
      f.push(ficheCapteur('Niveau de la mer, Open-Meteo Marine', '<b>prévision</b> de modèle, pas une mesure', 'point en mer près de Saint-Gilles-Croix-de-Vie, à ' + fr(km(CAMP, { lat: 46.69, lon: -1.97 }), 0) + ' km', m.tide && m.tide.lieu === 'sg' ? rel(m.tiT) : (m.tide ? 'point de repli : niveau pris près du camping' : 'indisponible pour le moment'), cc));
      f.push(ficheCapteur('Quatre modèles du vent, Open-Meteo', '<b>prévision</b> de quatre modèles (' + MODELES.map((x) => x[1]).join(', ') + ')', 'au point du camping (0 km)', m.mo ? rel(m.moT) : 'indisponible pour le moment', cc));
      const bp = m.ppProche;
      f.push(bp ? ficheCapteur('Balise de vent Pioupiou « ' + echap(bp.nom) + ' »', '<b>mesure réelle</b> du vent', fr(bp.km, 1) + ' km du camping', m.pp ? 'répond : dernière mesure ' + ilYa(bp.t) : '<b>ne répond pas</b>' + (bp.t ? ' (dernière mesure ' + ilYa(bp.t) + ')' : ''), 'données du réseau Pioupiou, à citer : contributeurs du réseau Pioupiou (<a href="https://pioupiou.fr/" target="_blank" rel="noopener">pioupiou.fr</a>)') : ficheCapteur('Balise de vent Pioupiou', '<b>mesure réelle</b> du vent', 'aucune balise à moins de 15 km du camping', 'aucune mesure reçue', 'données du réseau Pioupiou'));
      FIXES.forEach((x) => f.push(ficheCapteur(echap(x.nom), '<b>mesure réelle</b>', fr(km(CAMP, x), 0) + ' km du camping', 'pas encore reliée', 'à vérifier avant la liaison')));
      f.push(ficheCapteur('Estran et limites des marées, IGN BD TOPO', 'donnée de référence fixe, pas une mesure du jour', 'autour du camping', 'dans l\'appli (carte « Près du camping »)', 'licence ouverte (IGN)'));
      f.push(ficheCapteur('Plages et rochers, OpenStreetMap', 'donnée de référence fixe', 'autour du camping', 'dans l\'appli', 'ODbL, © contributeurs d\'OpenStreetMap'));
      return '<section class="carte mt-groupe"><h2>Capteurs et sources</h2><p class="mt-note">Chaque source dit s\'il s\'agit d\'une mesure réelle ou d\'une prévision de modèle.</p><div class="mt-fiches">' + f.join('') + '</div></section>';
    }
    function ecranFiabilite(m, fen, g) {
      const tot = comparaison(0, null), h = lireHist(), nbP = Object.keys(h.p).length, nbM = Object.keys(h.m).length, ac = accordModeles(m.mo);
      const part1 = '<section class="carte mt-groupe"><h2>Le vent prévu était-il juste ?</h2><p class="mt-note">Chaque fois que l\'appli relève la météo, elle garde le vent prévu pour les heures à venir. Quand une heure est passée, elle le compare à la mesure réelle de la balise Pioupiou.</p><ul class="mt-fiab">' +
        (tot.n >= MIN_COMPARES ? '<li>vent juste à ' + SEUIL_JUSTE + ' km/h près : <b>' + fr(tot.juste, 0) + ' %</b> des heures (sur ' + tot.n + ' heures comparées)</li><li>écart moyen : <b>' + fr(tot.moy, 1) + ' km/h</b></li>' : '<li>en cours de calcul (<b>' + tot.n + '</b> heures comparées)</li>') + '</ul>' +
        (tot.n >= MIN_COMPARES ? '' : '<p class="mt-note">Le résultat s\'affiche à partir de ' + MIN_COMPARES + ' heures comparées. Il se construit au fil des ouvertures de l\'appli.</p>') +
        '<p class="mt-note">Gardé sur cet appareil, ' + JOURS_HIST + ' jours au plus : ' + nbP + ' heures de vent prévu, ' + nbM + ' heures mesurées.' + (m.pp ? '' : ' La balise ne répond pas en ce moment : pas de nouvelle mesure.') + '</p></section>';
      let part2 = '<section class="carte mt-groupe"><h2>Les modèles sont-ils d\'accord ?</h2>';
      if (ac) {
        part2 += '<p class="mt-verdict"><span class="mt-badge ' + (ac.sur ? 'sur' : 'incertaine') + '">' + (ac.sur ? 'Prévision sûre' : 'Prévision incertaine') + '</span></p>' +
          '<ul class="mt-fiab"><li>moyenne des ' + ac.ids.length + ' modèles sur les 24 prochaines heures : <b>' + fr(ac.moy, 0) + ' km/h</b> (de ' + fr(ac.min, 0) + ' à ' + fr(ac.max, 0) + ' km/h)</li><li>écart entre modèles : <b>' + fr(ac.ecartMoy, 1) + ' km/h</b> en moyenne, jusqu\'à ' + fr(ac.ecartMax, 0) + ' km/h</li></ul>' +
          '<p class="mt-note">Repère : « sûre » quand l\'écart moyen entre les modèles est de ' + SEUIL_SUR + ' km/h ou moins, « incertaine » au-delà.</p>' +
          g({ titre: 'Vent prévu par chaque modèle', unite: 'km/h', d: ac.d, zero: true, series: ac.ids.map((id, i) => ({ cle: id, nom: MODELES.find((x) => x[0] === id)[1], couleur: ['#257de0', '#f47230', '#2e9b5a', '#8a4fc7'][i % 4] })).concat([{ cle: 'moy', nom: 'Moyenne', couleur: '#1c1c28' }]) }, { now: fen.now, t0: fen.now - 2 * H, t1: fen.now + 24 * H }) +
          '<p class="mt-source">Source : prévision de modèles (Open-Meteo), au point du camping, mêmes variables que la prévision principale.</p>';
      } else part2 += '<p class="mt-vide">Prévision des modèles indisponible pour le moment.</p>';
      part2 += '</section>';
      const lignes = MODELES.map(([id, nom], j) => ({ id, nom, c: comparaison(j + 1, 7) }));
      const prets = lignes.filter((x) => x.c.n >= MIN_COMPARES).sort((a, b) => a.c.moy - b.c.moy), maxN = Math.max.apply(null, lignes.map((x) => x.c.n));
      const part3 = '<section class="carte mt-groupe"><h2>Quel modèle a été le plus juste ?</h2>' + (prets.length ? '<p class="mt-verdict">Le plus juste ces derniers jours : <b>' + prets[0].nom + '</b> (écart moyen ' + fr(prets[0].c.moy, 1) + ' km/h sur ' + prets[0].c.n + ' heures comparées)</p>' : '<p class="mt-verdict">En cours de calcul (<b>' + maxN + '</b> heures comparées)</p>') +
        '<div class="mt-defile"><table class="mt-tab-mod"><thead><tr><th scope="col">Modèle</th><th scope="col">Écart moyen</th><th scope="col">À ' + SEUIL_JUSTE + ' km/h près</th><th scope="col">Heures</th></tr></thead><tbody>' +
        lignes.map((x) => '<tr><th scope="row">' + x.nom + '</th><td>' + (x.c.n >= MIN_COMPARES ? fr(x.c.moy, 1) + ' km/h' : '—') + '</td><td>' + (x.c.n >= MIN_COMPARES ? fr(x.c.juste, 0) + ' %' : '—') + '</td><td>' + x.c.n + '</td></tr>').join('') + '</tbody></table></div>' +
        '<p class="mt-note">Les 7 derniers jours, comparés à la mesure réelle de la balise Pioupiou. Un modèle n\'est classé qu\'à partir de ' + MIN_COMPARES + ' heures comparées.</p></section>';
      return part1 + part2 + part3;
    }
    function dessinerPage(zone) {
      graphes = {}; compteur = 0;
      const m = etat(), now = Date.now(), fen = { now, t0: now - 24 * H, t1: now + 48 * H };
      const accueil = A.accueil(), g = (o, f) => construireGraphe(o, f || fen);
      let h = '<h1>Météo, vent et mer</h1>' + selecteur('mt-choix-page') + '<p class="ok mt-choix-etat" role="status"></p>';
      if (!m.ok) {
        h += '<div class="carte meteo-bloc" role="status"><p class="mt-vide">' + (enCours ? 'Chargement de la météo…' : 'Météo indisponible pour le moment') + '</p></div>';
      } else {
        h += '<div class="mt-onglets" role="tablist" aria-label="Écrans de la station météo">' + ONGLETS.map(([k, n]) => '<button type="button" role="tab" class="mt-onglet' + (k === onglet ? ' actif' : '') + '" id="mt-tab-' + k + '" data-onglet="' + k + '" aria-selected="' + (k === onglet) + '" aria-controls="mt-panneau" tabindex="' + (k === onglet ? 0 : -1) + '">' + n + '</button>').join('') + '</div>';
        const ecrans = { maintenant: ecranMaintenant, vent: ecranVent, mer: ecranMer, carte: ecranCarte, capteurs: ecranCapteurs, fiabilite: ecranFiabilite };
        h += '<div id="mt-panneau" role="tabpanel" aria-labelledby="mt-tab-' + onglet + '" data-onglet="' + onglet + '">' + (ecrans[onglet] || ecranMaintenant)(m, fen, g) + '</div>';
      }
      h += '<div class="carte mt-licence"><p class="petit">Données météo : <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>, licence <a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noopener">CC BY 4.0</a>. Mesures réelles du vent : contributeurs du réseau Pioupiou (<a href="https://pioupiou.fr/" target="_blank" rel="noopener">pioupiou.fr</a>), quand une balise proche a émis depuis moins de 2 heures. Carte de la marée : IGN BD TOPO, OpenStreetMap.</p></div><a class="bouton large clair" href="' + accueil + '">Retour à l\'accueil</a>';
      zone.innerHTML = h;
      const ch = zone.querySelector('#mt-choix-page'); if (ch) brancherSelecteur(ch);
      brancherOnglets(zone); brancherGraphes(zone); brancherPres(zone);
      zone.querySelectorAll('[data-vue-carte]').forEach((b) => b.addEventListener('click', () => { vueCarte = b.dataset.vueCarte; ventCarte = false; dessinerPage(zone); const n = zone.querySelector('[data-vue-carte="' + vueCarte + '"]'); if (n) n.focus({ preventScroll: true }); }));
      const act = zone.querySelector('.mt-onglet.actif'); if (act && act.scrollIntoView) { const bar = act.parentElement; if (bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, act.offsetLeft - 16); }
    }
    function brancherOnglets(zone) {
      const tabs = Array.from(zone.querySelectorAll('.mt-onglet'));
      const aller = (k, focus) => { onglet = k; ventCarte = false; const y = window.scrollY; dessinerPage(zone); window.scrollTo(0, y); if (focus) { const n = zone.querySelector('#mt-tab-' + k); if (n) n.focus({ preventScroll: true }); } };
      tabs.forEach((b, i) => {
        b.addEventListener('click', () => aller(b.dataset.onglet, true));
        b.addEventListener('keydown', (e) => {
          const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault();
          aller(tabs[(i + d + tabs.length) % tabs.length].dataset.onglet, true);
        });
      });
    }
    function page(vue) { // vue « maree » : ouverte depuis « Toutes les cartes », directement sur la carte
      if (vue === 'maree') { onglet = 'carte'; vueCarte = 'pres'; ventCarte = false; }
      A.page((vue === 'maree' && window.CartesBarre ? window.CartesBarre('maree') : '') + '<div id="mt-page"></div>');
      const z = document.getElementById('mt-page'); dessinerPage(z);
      lireTerre().then((ok) => { if (ok) rendre(); });
      charger(); armer();
    }

    return { coin, pointCarte, brancher, page, charger, rafales, blocReglage, brancherReglage, lireChoix, etat, extremes };
  };
})();
