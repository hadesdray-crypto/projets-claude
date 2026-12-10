// Météo, vent et mer : bloc de l'accueil (bande, cadran ou carte au choix) et page détaillée « #meteo ».
// Données gratuites, sans compte, relevées depuis le téléphone : Open-Meteo (prévision et mer, licence CC BY 4.0) et,
// quand une balise est proche, la mesure réelle du réseau Pioupiou. Une seule relève toutes les 10 minutes au plus,
// gardée dans le stockage local pour l'affichage immédiat et hors connexion. Aucune bibliothèque externe : tout est en SVG.
(function () {
  'use strict';
  const CAMP = { lat: 46.6059, lon: -1.8453 };
  const LARGE = { lat: 46.60, lon: -1.88 }; // point en mer tout proche, si le point du camping tombe à terre pour les vagues
  const CLE_CACHE = 'camping10_meteo', CLE_CHOIX = 'camping10_meteo_affichage';
  const DIX_MIN = 600000, UNE_MIN = 60000, DEUX_H = 7200000, H = 3600000;
  const FORMES = [['bande', 'Bande'], ['cadran', 'Cadran'], ['carte', 'Carte']];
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
      enCours = Promise.all(taches.map((p) => p.catch(() => null))).then(() => { ecrireCache(c); return c; }).finally(() => { enCours = null; rendre(); });
      return enCours;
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
        om, ma, pp, ppProche, tide: c.ti && c.ti.d ? { d: c.ti.d, lieu: 'sg' } : (ma ? { d: ma, lieu: 'camp' } : null), ca: c.ca && c.ca.d, lieuMer: c.ma && c.ma.lieu, maj: Math.max((c.om && c.om.t) || 0, (c.ma && c.ma.t) || 0) || 0,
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
    // contenu intérieur du bloc, selon le choix (bande, cadran ou carte)
    function interieur(lien, grand) {
      const m = etat(), forme = lireChoix();
      let corps = '';
      if (!m.ok) corps = '<p class="mt-vide" role="status">' + (enCours ? 'Chargement de la météo…' : 'Météo indisponible pour le moment') + '</p>';
      else if (forme === 'cadran') corps = cadran(m);
      else if (forme === 'carte') {
        corps = carte(m);
        if (!corps) { corps = bande(m); lireTerre().then((ok) => { if (ok) rendre(); }); }
      } else corps = bande(m);
      const pied = m.ok ? '<small class="mt-pied">' + (m.maj ? 'Dernière mise à jour à ' + heureTxt(m.maj) : '') + (lien ? ' · Toucher pour le détail' : '') + '</small>' : '';
      return '<span class="mt-titre">Météo, vent et mer</span>' + (m.ok && m.ciel ? '<span class="mt-ciel">' + echap(m.ciel) + '</span>' : '') + corps + (m.ok ? reel(m) + (grand ? '' : panneauMaree(m, false)) + pied : '');
    }
    // bloc de l'accueil : un seul toucher ouvre la page détaillée
    function bloc(classes) {
      return '<div class="meteo-bloc meteo-zone ' + (classes || '') + '" role="link" tabindex="0" data-href="#meteo" data-mt="lien" aria-label="Météo, vent et mer : voir le détail">' + interieur(true) + '</div>';
    }
    function rendre() {
      document.querySelectorAll('.meteo-zone').forEach((z) => { z.innerHTML = interieur(z.dataset.mt === 'lien', z.dataset.mt === 'page'); });
      const pg = document.getElementById('mt-page');
      if (pg && !pg.dataset.fige) { const y = window.scrollY; dessinerPage(pg); window.scrollTo(0, y); }
    }
    function armer() {
      if (minuterie) return;
      minuterie = setInterval(() => { if (!document.querySelector('.meteo-zone')) { clearInterval(minuterie); minuterie = 0; return; } if (!document.hidden) charger(); }, UNE_MIN);
    }
    // à appeler après le dessin d'un écran qui contient le bloc
    function brancher() {
      if (!document.querySelector('.meteo-zone')) return;
      if (lireChoix() === 'carte') lireTerre().then((ok) => { if (ok) rendre(); });
      charger(); armer();
    }
    // le bloc entier est un lien vers la page détaillée (un élément à part, pour ne pas gêner la mouette ni le rangement)
    const ouvrir = () => { location.hash = '#meteo'; };
    document.addEventListener('click', (e) => { const z = e.target.closest && e.target.closest('.meteo-bloc[data-mt="lien"]'); if (z && !e.defaultPrevented) ouvrir(); });
    document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.meteo-bloc[data-mt="lien"]')) { e.preventDefault(); ouvrir(); } });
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
    function dessinerPage(zone) {
      graphes = {}; compteur = 0;
      const m = etat(), now = Date.now(), fen = { now, t0: now - 24 * H, t1: now + 48 * H };
      const accueil = A.accueil();
      let h = '<h1>Météo, vent et mer</h1>' + selecteur('mt-choix-page') + '<p class="ok mt-choix-etat" role="status"></p>';
      if (!m.ok) {
        h += '<div class="carte meteo-bloc" role="status"><p class="mt-vide">' + (enCours ? 'Chargement de la météo…' : 'Météo indisponible pour le moment') + '</p></div>';
      } else {
        h += '<div class="meteo-bloc meteo-zone mt-grand" data-mt="page">' + interieur(false, true) + '</div>';
        h += '<section class="carte mt-groupe" id="mt-maree"><h2>Marée</h2>' + panneauMaree(m, true) + (m.tide ? '<p class="mt-source">Source : prévision de modèle (Open-Meteo Marine), ' + (m.tide.lieu === 'sg' ? 'point en mer près de Saint-Gilles-Croix-de-Vie (46,69 ; −1,97)' : 'au point du camping ou en mer tout près') + '.</p>' : '') + '</section>';
        if (lireChoix() !== 'carte') { const pc = carte(m); h += '<section class="carte mt-groupe" id="mt-capteurs"><h2>Carte et capteurs</h2>' + (pc || '<p class="mt-vide">Chargement de la carte…</p>') + '</section>'; }
        const reelVent = m.pp ? [{ t: m.pp.t, v: m.pp.moy }] : [];
        const lieu = m.lieuMer === 'large' ? 'prévision de modèle (Open-Meteo Marine), en mer à ' + fr(km(CAMP, LARGE), 1) + ' km du camping (point le plus proche où le modèle calcule la mer)' : 'prévision de modèle (Open-Meteo Marine), au point du camping';
        const g = (o) => construireGraphe(o, fen);
        const passe = '<p class="mt-note">Les 24 dernières heures sont aussi calculées par le modèle : ce ne sont pas des mesures.</p>';
        const dirs = { min: 0, max: 360, pas: 90, mode: 'points', etiqY: (v) => ({ 0: 'N', 90: 'E', 180: 'S', 270: 'O', 360: 'N' }[v] || ''), etiqV: (v) => nb(v) ? fr(v, 0) + ' (' + nomCardinal(v) + ')' : '—' };
        h += '<section class="carte mt-groupe"><h2>Vent</h2>' +
          g({ titre: 'Vent moyen et rafales', unite: 'km/h', d: m.om, zero: true, series: [{ cle: 'wind_speed_10m', nom: 'Vent moyen', couleur: COUL1 }, { cle: 'wind_gusts_10m', nom: 'Rafales', couleur: COUL2 }], reel: reelVent }) +
          g(Object.assign({ titre: "Direction d'où vient le vent", unite: 'degrés, 0 = nord', d: m.om, series: [{ cle: 'wind_direction_10m', nom: 'Direction', couleur: COUL1 }] }, dirs)) +
          '<p class="mt-source">Source : prévision de modèle (Open-Meteo), au point du camping.</p>' + passe + (m.pp ? reel(m) + '<p class="mt-source">Source : mesure réelle, balise Pioupiou « ' + echap(m.pp.nom) + ' », à ' + fr(m.pp.km, 1) + ' km. Citation : contributeurs du réseau Pioupiou.</p>' : '') + '</section>';
        h += '<section class="carte mt-groupe"><h2>Air</h2>' +
          g({ titre: "Température de l'air", unite: '°C', d: m.om, series: [{ cle: 'temperature_2m', nom: 'Température', couleur: COUL1 }] }) +
          g({ titre: 'Humidité', unite: '%', d: m.om, min: 0, max: 100, pas: 25, series: [{ cle: 'relative_humidity_2m', nom: 'Humidité', couleur: COUL1 }] }) +
          g({ titre: 'Pression au niveau de la mer', unite: 'hPa', d: m.om, series: [{ cle: 'pressure_msl', nom: 'Pression', couleur: COUL1 }] }) +
          g({ titre: 'Pluie', unite: 'mm par heure', d: m.om, zero: true, mode: 'barres', dec: 1, series: [{ cle: 'precipitation', nom: 'Pluie', couleur: COUL1 }] }) +
          '<p class="mt-source">Source : prévision de modèle (Open-Meteo), au point du camping.</p></section>';
        if (m.ma) h += '<section class="carte mt-groupe"><h2>Mer</h2>' +
          g({ titre: 'Hauteur des vagues', unite: 'm', d: m.ma, zero: true, dec: 1, series: [{ cle: 'wave_height', nom: 'Vagues', couleur: COUL1 }] }) +
          g({ titre: 'Période des vagues', unite: 's', d: m.ma, zero: true, series: [{ cle: 'wave_period', nom: 'Période', couleur: COUL1 }] }) +
          g({ titre: "Température de l'eau", unite: '°C', d: m.ma, series: [{ cle: 'sea_surface_temperature', nom: 'Eau', couleur: COUL1 }] }) +
          g({ titre: 'Niveau de la mer', unite: 'm, par rapport au niveau moyen', d: m.tide ? m.tide.d : m.ma, dec: 1, marees: true, series: [{ cle: 'sea_level_height_msl', nom: 'Niveau', couleur: COUL1 }] }) +
          '<p class="mt-source">Source : ' + lieu + '. ' + 'Le niveau de la mer vient du point de la marée (voir plus haut).</p></section>';
        else h += '<section class="carte mt-groupe"><h2>Mer</h2><p class="mt-vide">Données de la mer indisponibles pour le moment.</p></section>';
        h += tableau(m, fen);
      }
      h += '<div class="carte mt-licence"><p class="petit">Données météo : <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>, licence <a href="https://creativecommons.org/licenses/by/4.0/deed.fr" target="_blank" rel="noopener">CC BY 4.0</a>. Mesures réelles du vent : contributeurs du réseau Pioupiou (<a href="https://pioupiou.fr/" target="_blank" rel="noopener">pioupiou.fr</a>), quand une balise proche a émis depuis moins de 2 heures.</p></div><a class="bouton large clair" href="' + accueil + '">Retour à l\'accueil</a>';
      zone.innerHTML = h;
      const ch = zone.querySelector('#mt-choix-page'); if (ch) brancherSelecteur(ch);
      brancherGraphes(zone);
    }
    function page() {
      A.page('<div id="mt-page"></div>');
      const z = document.getElementById('mt-page'); dessinerPage(z);
      lireTerre().then((ok) => { if (ok) rendre(); });
      charger(); armer();
    }

    return { bloc, brancher, page, charger, rafales, blocReglage, brancherReglage, lireChoix, etat, extremes };
  };
})();
