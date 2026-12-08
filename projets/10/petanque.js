// Pétanque du camping : concours, équipes, tirage au sort, scores, classement, palmarès, écran géant, règles.
// Chargé avant app.js. app.js appelle window.PetanqueMigrer(etat) puis window.PetanqueModule(api).
// Toutes les données sont dans etat.petanque (concours, parties entre amis, palmarès, marquoir en cours). Jamais de nom de famille ni de contact.
(function () {
  'use strict';
  const LIEU = 'Place des Boulistes';
  const FORMATS = {
    tete: { nom: 'Tête-à-tête', court: '1 contre 1', joueurs: 1, boules: 3, max: 3 },
    doublette: { nom: 'Doublette', court: '2 contre 2', joueurs: 2, boules: 3, max: 6 },
    triplette: { nom: 'Triplette', court: '3 contre 3', joueurs: 3, boules: 2, max: 6 },
  };
  const FORMULES = {
    elim: { nom: 'Élimination directe (tableau)', min: 2, aide: "On perd, on sort. Si le nombre d'équipes est impair, certaines équipes sont exemptes au premier tour (elles passent sans jouer)." },
    poules: { nom: 'Poules de 4, puis élimination', min: 3, aide: 'Chaque équipe joue contre toutes les autres équipes de sa poule (4 équipes, parfois 3 ou 5). Les 2 premières de chaque poule jouent ensuite un tableau à élimination directe.' },
    suisse: { nom: 'Système suisse', min: 2, aide: "Le nombre de parties est choisi à l'avance. Personne n'est éliminé. À chaque tour, on joue contre une équipe qui a autant de victoires que soi, jamais deux fois la même." },
    principal: { nom: 'Concours principal et complémentaire', min: 4, aide: 'Tout le monde joue le premier tour. Les gagnants continuent dans le concours principal, les perdants jouent le concours complémentaire.' },
  };
  const MODES = { formees: 'Équipes déjà formées', melee: 'À la mêlée (équipes tirées au sort)' };
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const deux = (n) => String(n).padStart(2, '0');
  const jourDe = (d) => d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate());
  const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const dateLongue = (iso) => { const [a, m, j] = String(iso).split('-').map(Number); if (!a) return ''; const d = new Date(a, m - 1, j); return JOURS[d.getDay()] + ' ' + j + (j === 1 ? 'er' : '') + ' ' + MOIS[m - 1] + ' ' + a; };
  const heureTxt = (h) => h ? h.replace(':', ' h ').replace(/ h 00$/, ' h') : '';
  const liste = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1];
  const pluriel = (n, un, plus) => n + ' ' + (n > 1 ? plus : un);

  // ---------- données de départ : rien d'inventé ----------
  function vide() { return { concours: [], parties: [], palmares: [], marquoir: null, exemplesNettoyes: true }; }
  // <personnel>
  // exemples pour essayer : chargés seulement par le gérant (Codes et sauvegarde), jamais créés d'office
  function donneesExemple() {
    const d = new Date(); d.setDate(d.getDate() + 7);
    return {
      concours: { id: 'ex1', exemple: true, nom: 'Concours des estivants', date: jourDe(d), heure: '15:00', terrain: LIEU, format: 'doublette', mode: 'melee', formule: 'elim', nbTerrains: 4, cible: 13, nbTours: 0, statut: 'inscription', joueurs: [], equipes: [], matchs: [], resultat: null },
      palmares: [
        { id: 'ex-p1', exemple: true, date: '2025-07-19', nom: 'Concours des estivants', format: 'doublette', vainqueurs: 'Les Mouettes', complementaire: 'Les Goélands' },
        { id: 'ex-p2', exemple: true, date: '2025-08-09', nom: 'Grand concours du mois d’août', format: 'triplette', vainqueurs: 'Les Dunes', complementaire: '' },
      ],
    };
  }
  window.PetanqueExemples = {
    charger(E) { const P = E.petanque, x = donneesExemple(); if (!P.concours.some((c) => c.id === 'ex1')) P.concours.push(x.concours); x.palmares.forEach((p) => { if (!P.palmares.some((q) => q.id === p.id)) P.palmares.push(p); }); },
    retirer(E) { const P = E.petanque; if (!P) return; P.concours = P.concours.filter((c) => !c.exemple); P.palmares = P.palmares.filter((p) => !p.exemple); },
    present(E) { const P = E.petanque; return !!P && (P.concours.some((c) => c.exemple) || P.palmares.some((p) => p.exemple)); },
  };
  // </personnel>
  window.PetanqueMigrer = function (E) {
    if (!E.petanque || typeof E.petanque !== 'object') E.petanque = vide();
    const P = E.petanque;
    if (!Array.isArray(P.concours)) P.concours = []; if (!Array.isArray(P.parties)) P.parties = []; if (!Array.isArray(P.palmares)) P.palmares = [];
    if (P.marquoir === undefined) P.marquoir = null;
    // anciennes versions : le concours et le palmarès d'exemple créés d'office sont retirés une seule fois
    if (!P.exemplesNettoyes) {
      P.concours = P.concours.filter((c) => !(c.exemple && c.id === 'ex1'));
      P.palmares = P.palmares.filter((p) => !(p.exemple && (p.id === 'ex-p1' || p.id === 'ex-p2')));
      P.exemplesNettoyes = true;
    }
    return E;
  };

  // ================= MOTEUR (sans écran) =================
  const melanger = (t) => { const a = t.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cle = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const puissance2 = (n) => { let p = 1; while (p < n) p *= 2; return p; };
  const eqDe = (c, id) => c.equipes.find((e) => e.id === id);
  const label = (c, id) => { const e = eqDe(c, id); if (!e) return 'À déterminer'; return e.nom ? e.nom : liste(e.joueurs); };
  const sousLabel = (c, id) => { const e = eqDe(c, id); return e && e.nom && e.joueurs.length ? liste(e.joueurs) : ''; };
  const complet = (c, id) => { const e = eqDe(c, id); if (!e) return 'À déterminer'; return e.nom ? e.nom + ' (' + liste(e.joueurs) + ')' : liste(e.joueurs); };
  const nouveauMatch = (phase, tour, pos, a, b, extra) => Object.assign({ id: nid(), phase, tour, pos, a: a || null, b: b || null, sa: 0, sb: 0, etat: 'attente', terrain: null }, extra || {});
  const gagnant = (m) => m.bye ? m.a : (m.etat === 'termine' ? (m.sa > m.sb ? m.a : m.b) : null);
  const perdant = (m) => m.bye ? null : (m.etat === 'termine' ? (m.sa > m.sb ? m.b : m.a) : null);
  const prete = (m) => !m.bye && m.etat !== 'termine' && m.a && m.b;
  const matchsPhase = (c, ph) => c.matchs.filter((m) => m.phase === ph);
  const toursMax = (c, ph) => Math.max(0, ...matchsPhase(c, ph).map((m) => m.tour));

  function ordreTableau(p) { let s = [1]; while (s.length < p) { const k = s.length * 2; s = s.flatMap((x) => [x, k + 1 - x]); } return s; }
  // tableau à élimination : ids classés par tête de série ; les places vides deviennent des équipes exemptes
  function tableau(phase, ids) {
    const n = ids.length, p = Math.max(2, puissance2(n)), ordre = ordreTableau(p), ms = [];
    for (let i = 0; i < p / 2; i++) {
      const sa = ordre[2 * i], sb = ordre[2 * i + 1], a = sa <= n ? ids[sa - 1] : null, b = sb <= n ? ids[sb - 1] : null;
      const m = nouveauMatch(phase, 1, i, a, b);
      if (!a || !b) { m.a = a || b; m.b = null; m.bye = true; m.etat = 'termine'; }
      ms.push(m);
    }
    for (let t = 2, k = p / 4; k >= 1; t++, k /= 2) for (let i = 0; i < k; i++) ms.push(nouveauMatch(phase, t, i));
    return ms;
  }
  function avancer(c) {
    ['E', 'A', 'C'].forEach((ph) => {
      const ms = matchsPhase(c, ph); if (!ms.length) return;
      const get = (t, pos) => ms.find((m) => m.tour === t && m.pos === pos);
      ms.filter((m) => m.tour > 1).sort((x, y) => x.tour - y.tour).forEach((m) => {
        const f1 = get(m.tour - 1, m.pos * 2), f2 = get(m.tour - 1, m.pos * 2 + 1);
        m.a = f1 ? gagnant(f1) : null; m.b = f2 ? gagnant(f2) : null;
      });
    });
  }
  function rondes(c, m) { return toursMax(c, m.phase); }
  function nomRonde(tot, t) { const r = tot - t; return r === 0 ? 'Finale' : r === 1 ? 'Demi-finales' : r === 2 ? 'Quarts de finale' : r === 3 ? 'Huitièmes de finale' : 'Tour ' + t; }
  function nomTour(c, m) {
    if (m.phase === 'P') return 'Poule ' + String.fromCharCode(65 + m.groupe) + ', tour ' + m.tour;
    if (m.phase === 'S') return 'Tour ' + m.tour + ' sur ' + c.nbTours;
    if (m.phase === 'T') return 'Premier tour';
    const rr = rondes(c, m) - m.tour, r = rr === 0 ? 'Finale' : rr === 1 ? 'Demi-finale' : rr === 2 ? 'Quart de finale' : rr === 3 ? 'Huitième de finale' : 'Tour ' + m.tour;
    return (m.phase === 'A' ? 'Principal : ' : m.phase === 'C' ? 'Complémentaire : ' : '') + r;
  }
  // poules : chacune joue contre toutes les autres (méthode du cercle)
  function poulesMatchs(ids) {
    const n = ids.length, g = Math.max(1, Math.round(n / 4)), groupes = Array.from({ length: g }, () => []);
    ids.forEach((id, i) => groupes[i % g].push(id));
    const ms = [];
    groupes.forEach((gr, k) => {
      const t = gr.slice(); if (t.length % 2) t.push(null);
      for (let r = 0; r < t.length - 1; r++) {
        for (let i = 0; i < t.length / 2; i++) { const a = t[i], b = t[t.length - 1 - i]; if (a && b) ms.push(nouveauMatch('P', r + 1, ms.length, a, b, { groupe: k })); }
        t.splice(1, 0, t.pop());
      }
    });
    return ms;
  }
  const groupesDe = (c) => { const g = {}; matchsPhase(c, 'P').forEach((m) => { (g[m.groupe] = g[m.groupe] || new Set()).add(m.a).add(m.b); }); return Object.keys(g).sort((a, b) => a - b).map((k) => ({ k: Number(k), ids: Array.from(g[k]) })); };
  function phaseFinalePoules(c) {
    const gs = groupesDe(c), premiers = [], seconds = [];
    gs.forEach((g) => { const cl = classement(c, (m) => m.phase === 'P' && m.groupe === g.k, g.ids); premiers.push({ id: cl[0].id, g: g.k }); seconds.push({ id: cl[1].id, g: g.k }); });
    const q = premiers.length * 2, p = Math.max(2, puissance2(q)), ordre = ordreTableau(p);
    const conflit = (sel) => { for (let i = 0; i < p / 2; i++) { const a = sel[ordre[2 * i] - 1], b = sel[ordre[2 * i + 1] - 1]; if (a && b && a.g === b.g) return true; } return false; };
    let choix = premiers.concat(seconds);
    for (let essai = 0; essai < 400; essai++) { const t = premiers.concat(melanger(seconds)); choix = t; if (!conflit(t)) break; }
    return tableau('E', choix.map((x) => x.id));
  }
  function apparier(liste_, joues) {
    let pas = 0;
    const rec = (rest) => {
      if (!rest.length) return [];
      if (++pas > 30000) return null;
      const a = rest[0];
      for (let i = 1; i < rest.length; i++) {
        const b = rest[i]; if (joues.has(cle(a, b))) continue;
        const r = rec(rest.slice(1, i).concat(rest.slice(i + 1)));
        if (r) return [[a, b]].concat(r);
      }
      return null;
    };
    return rec(liste_);
  }
  function tourSuisse(c, t) {
    const ids = c.equipes.map((e) => e.id), joues = new Set(), byes = new Set();
    c.matchs.filter((m) => m.phase === 'S').forEach((m) => { if (m.bye) byes.add(m.a); else joues.add(cle(m.a, m.b)); });
    const ordre = t === 1 ? melanger(ids) : classement(c, (m) => m.phase === 'S', ids).map((r) => r.id);
    let paires = null, exempt = null;
    if (ordre.length % 2 === 0) paires = apparier(ordre, joues);
    else for (let i = ordre.length - 1; i >= 0 && !paires; i--) { if (byes.has(ordre[i])) continue; const p = apparier(ordre.filter((_, j) => j !== i), joues); if (p) { paires = p; exempt = ordre[i]; } }
    let reprise = false;
    if (!paires) { // impossible sans rejouer : on relâche la règle (très rare, nombre de tours trop grand)
      reprise = true;
      if (ordre.length % 2) exempt = ordre.slice().reverse().find((id) => !byes.has(id)) || ordre[ordre.length - 1];
      paires = apparier(ordre.filter((id) => id !== exempt), new Set());
    }
    const ms = paires.map((pr, i) => nouveauMatch('S', t, i, pr[0], pr[1], reprise ? { revanche: true } : {}));
    if (exempt) { const m = nouveauMatch('S', t, ms.length, exempt, null, { bye: true }); m.etat = 'termine'; ms.push(m); }
    return ms;
  }
  function premierTourPrincipal(ids) {
    const o = melanger(ids), ms = [];
    for (let i = 0; i + 1 < o.length; i += 2) ms.push(nouveauMatch('T', 1, ms.length, o[i], o[i + 1]));
    if (o.length % 2) { const m = nouveauMatch('T', 1, ms.length, o[o.length - 1], null, { bye: true }); m.etat = 'termine'; ms.push(m); }
    return ms;
  }
  function classement(c, filtre, ids) {
    ids = ids || c.equipes.map((e) => e.id);
    const S = {}; ids.forEach((id) => { S[id] = { id, V: 0, D: 0, PM: 0, PE: 0, J: 0 }; });
    c.matchs.forEach((m) => {
      if (filtre && !filtre(m)) return;
      if (m.bye) { if (m.phase === 'S' && S[m.a]) { S[m.a].V++; S[m.a].J++; S[m.a].PM += c.cible; } return; }
      if (m.etat !== 'termine') return;
      const a = S[m.a], b = S[m.b]; if (!a || !b) return;
      a.J++; b.J++; a.PM += m.sa; a.PE += m.sb; b.PM += m.sb; b.PE += m.sa;
      if (m.sa > m.sb) { a.V++; b.D++; } else { b.V++; a.D++; }
    });
    const rows = Object.values(S); rows.forEach((r) => { r.diff = r.PM - r.PE; });
    // élimination directe : on classe d'abord par tour atteint (vainqueur, finaliste, demi-finalistes…), puis victoires et écart
    if (!filtre && c.formule === 'elim') {
      const ms = matchsPhase(c, 'E'), tot = ms.length ? Math.max(...ms.map((m) => m.tour)) : 0;
      rows.forEach((r) => {
        r.niveau = 0;
        ms.forEach((m) => { if (m.a === r.id || m.b === r.id) { r.niveau = Math.max(r.niveau, m.tour); if (m.tour === tot && m.etat === 'termine' && gagnant(m) === r.id) r.niveau = tot + 1; } });
        const d = tot + 1 - r.niveau;
        r.tourTxt = !r.niveau ? '' : d === 0 ? 'Vainqueur' : d === 1 ? 'Finaliste' : d === 2 ? 'Demi-finaliste' : d === 3 ? 'Quart de finale' : d === 4 ? 'Huitième de finale' : 'Tour ' + r.niveau;
      });
      rows.sort((x, y) => y.niveau - x.niveau || y.V - x.V || y.diff - x.diff || y.PM - x.PM || label(c, x.id).localeCompare(label(c, y.id), 'fr'));
      rows.forEach((r, i) => { const p = rows[i - 1]; r.rang = p && p.niveau === r.niveau && p.V === r.V && p.diff === r.diff && p.PM === r.PM ? p.rang : i + 1; });
      return rows;
    }
    rows.sort((x, y) => y.V - x.V || y.diff - x.diff || y.PM - x.PM || label(c, x.id).localeCompare(label(c, y.id), 'fr'));
    rows.forEach((r, i) => { const p = rows[i - 1]; r.rang = p && p.V === r.V && p.diff === r.diff && p.PM === r.PM ? p.rang : i + 1; });
    return rows;
  }
  function dependants(c, m) {
    if (m.phase === 'S') return c.matchs.filter((x) => x.phase === 'S' && x.tour > m.tour);
    if (m.phase === 'P') return c.matchs.filter((x) => x.phase === 'E');
    if (m.phase === 'T') return c.matchs.filter((x) => x.phase === 'A' || x.phase === 'C');
    return c.matchs.filter((x) => x.phase === m.phase && x.tour === m.tour + 1 && x.pos === Math.floor(m.pos / 2));
  }
  const peutCorriger = (c, m) => m.etat === 'termine' && !m.bye && !dependants(c, m).some((x) => x.etat === 'termine' && !x.bye);
  function corriger(c, m) {
    if (!peutCorriger(c, m)) return false;
    if (m.phase === 'S') c.matchs = c.matchs.filter((x) => !(x.phase === 'S' && x.tour > m.tour));
    if (m.phase === 'P') c.matchs = c.matchs.filter((x) => x.phase !== 'E');
    if (m.phase === 'T') c.matchs = c.matchs.filter((x) => x.phase !== 'A' && x.phase !== 'C');
    m.etat = 'attente'; m.terrain = null;
    progresser(c); return true;
  }
  function attribuer(c) {
    if (c.statut !== 'encours') return;
    const rang = { T: 0, P: 0, S: 0, E: 1, A: 1, C: 2 }, actifs = c.matchs.filter(prete);
    const occupe = new Set(), occupes = new Set();
    actifs.forEach((m) => { if (m.terrain && m.terrain > c.nbTerrains) m.terrain = null; });
    actifs.filter((m) => m.terrain).forEach((m) => { occupe.add(m.terrain); occupes.add(m.a); occupes.add(m.b); });
    c.matchs.filter((m) => !prete(m)).forEach((m) => { m.terrain = null; });
    actifs.filter((m) => !m.terrain).sort((x, y) => x.tour - y.tour || rang[x.phase] - rang[y.phase] || x.pos - y.pos).forEach((m) => {
      if (occupes.has(m.a) || occupes.has(m.b)) return;
      for (let t = 1; t <= c.nbTerrains; t++) if (!occupe.has(t)) { m.terrain = t; occupe.add(t); occupes.add(m.a); occupes.add(m.b); return; }
    });
  }
  function progresser(c) {
    avancer(c);
    if (c.formule === 'poules' && !c.matchs.some((m) => m.phase === 'E')) { const ps = matchsPhase(c, 'P'); if (ps.length && ps.every((m) => m.etat === 'termine')) c.matchs = c.matchs.concat(phaseFinalePoules(c)); }
    if (c.formule === 'principal' && !c.matchs.some((m) => m.phase === 'A')) {
      const ts = matchsPhase(c, 'T');
      if (ts.length && ts.every((m) => m.etat === 'termine')) {
        const gag = melanger(ts.map(gagnant)), per = melanger(ts.map(perdant).filter(Boolean));
        c.matchs = c.matchs.concat(tableau('A', gag), per.length >= 2 ? tableau('C', per) : []);
      }
    }
    if (c.formule === 'suisse') {
      const t = toursMax(c, 'S');
      if (t && t < c.nbTours && matchsPhase(c, 'S').filter((m) => m.tour === t).every((m) => m.etat === 'termine')) c.matchs = c.matchs.concat(tourSuisse(c, t + 1));
    }
    avancer(c); attribuer(c); verifierFin(c);
  }
  function finaleDe(c, ph) { const ms = matchsPhase(c, ph); if (!ms.length) return null; const t = Math.max(...ms.map((m) => m.tour)); return ms.find((m) => m.tour === t && m.pos === 0); }
  function verifierFin(c) {
    let fini = false, res = null;
    if (c.formule === 'elim' || c.formule === 'poules') { const f = finaleDe(c, 'E'); if (f && f.etat === 'termine') { fini = true; res = { principal: [gagnant(f)], complementaire: null }; } }
    else if (c.formule === 'principal') { const fa = finaleDe(c, 'A'), fc = finaleDe(c, 'C'); if (fa && fa.etat === 'termine' && (!fc || fc.etat === 'termine')) { fini = true; res = { principal: [gagnant(fa)], complementaire: fc ? [gagnant(fc)] : null }; } }
    else if (c.formule === 'suisse') { const t = toursMax(c, 'S'); if (t && t >= c.nbTours && matchsPhase(c, 'S').every((m) => m.etat === 'termine')) { fini = true; res = { principal: classement(c, (m) => m.phase === 'S').filter((r) => r.rang === 1).map((r) => r.id), complementaire: null }; } }
    return majFin(c, fini, res);
  }
  let palmaresGet = null; // fournit la liste du palmarès (donnée par le module)
  function majFin(c, fini, res) {
    const pal = palmaresGet && palmaresGet();
    if (pal) { const i = pal.findIndex((p) => p.concours === c.id); if (i >= 0) pal.splice(i, 1); }
    if (fini) {
      c.statut = 'termine'; c.resultat = res;
      if (pal) pal.push({ id: 'pc-' + c.id, concours: c.id, date: c.date, nom: c.nom, format: c.format, vainqueurs: liste(res.principal.map((id) => complet(c, id))) + (res.principal.length > 1 ? ' (ex æquo)' : ''), complementaire: res.complementaire ? liste(res.complementaire.map((id) => complet(c, id))) : '' });
    } else if (c.statut === 'termine') { c.statut = 'encours'; c.resultat = null; }
    return fini;
  }
  function lancer(c) {
    const ids = c.equipes.map((e) => e.id);
    c.matchs = [];
    if (c.formule === 'elim') c.matchs = tableau('E', melanger(ids));
    else if (c.formule === 'poules') c.matchs = poulesMatchs(melanger(ids));
    else if (c.formule === 'suisse') { c.nbTours = Math.max(1, Math.min(ids.length - 1, c.nbTours || Math.ceil(Math.log2(ids.length)))); c.matchs = tourSuisse(c, 1); }
    else c.matchs = premierTourPrincipal(ids);
    c.statut = 'encours'; c.resultat = null;
    progresser(c);
  }
  function saisir(c, m, sa, sb) { m.sa = sa; m.sb = sb; m.etat = 'termine'; m.terrain = null; progresser(c); }

  window.PetanqueMoteur = { lancer, saisir, corriger, classement, tableau, apparier, gagnant, melanger, label, prete, progresser, peutCorriger, toursMax, setPalmares: (f) => { palmaresGet = f; } };

  // ================= STYLE =================
  function injecterStyle() {
    if (document.getElementById('pt-style')) return;
    const s = document.createElement('style'); s.id = 'pt-style';
    s.textContent = `
.pt-grille{display:grid;gap:12px}
@media(min-width:700px){.pt-2col{grid-template-columns:1fr 1fr}.pt-3col{grid-template-columns:1fr 1fr 1fr}}
.pt-badge{display:inline-block;background:var(--orange);color:var(--violet);font-family:var(--titres);padding:2px 12px;border-radius:999px;font-size:1rem}
.pt-badge.gris{background:var(--gris);color:var(--texte)} .pt-badge.vert{background:#2f9e44;color:#fff}
.pt-lien{display:block;text-decoration:none;color:var(--texte);min-height:56px}
.pt-lien b{font-family:var(--titres);font-weight:400;font-size:1.25rem;color:var(--violet)}
.pt-match{background:var(--fond);border-radius:14px;padding:10px 12px;margin:0 0 8px;overflow-wrap:break-word}
.pt-match.fin{background:#fff;border:2px solid var(--gris)}
.pt-eqline{display:flex;justify-content:space-between;gap:10px;align-items:baseline;padding:2px 0}
.pt-eqline .pt-nom{flex:1;min-width:0} .pt-eqline small{display:block;color:#3e4a55;font-size:.8rem}
.pt-pts{font-family:var(--titres);font-weight:400;font-size:1.5rem;min-width:2ch;text-align:right}
.pt-eqline.gagne{color:#1f6b2e;font-weight:700}
.pt-exempt{color:#3e4a55}
.pt-table{width:100%;table-layout:auto;border-collapse:collapse}
.pt-table th,.pt-table td{padding:8px 4px;border-bottom:1px solid var(--gris);text-align:left;overflow-wrap:break-word;vertical-align:top}
.pt-table th{font-size:.75rem;overflow-wrap:normal;word-break:normal} .pt-table .n{text-align:right;white-space:nowrap;padding-left:8px} .pt-table .r{width:2.4em} .pt-table td:nth-child(2){min-width:6em} .pt-tour b{color:#1f6b2e}.pt-geant .pt-tour b{color:var(--jaune)}
.pt-table small{display:block;color:#3e4a55}
.pt-saisie{margin:0 0 12px}
.pt-ligne{display:flex;align-items:center;gap:10px;margin:6px 0}
.pt-ligne label{flex:1;margin:0;min-width:0;overflow-wrap:break-word}
.pt-ligne input{width:104px;flex:none;text-align:center;font-size:1.6rem;font-family:var(--titres)}
.pt-vainqueur{background:var(--violet);color:#fff;text-align:center}
.pt-vainqueur h2{color:var(--jaune)} .pt-gros{font-family:var(--titres);font-size:1.8rem;line-height:1.15;margin:4px 0;overflow-wrap:break-word}
.pt-tableau{display:block}
@media(min-width:900px){.pt-tableau{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);gap:12px;overflow-x:auto}}
.pt-tour h3{margin-top:4px}
.pt-scores{display:grid;gap:12px}
@media(min-width:700px){.pt-scores{grid-template-columns:1fr 1fr}}
.pt-eq{text-align:center;border:4px solid transparent;margin:0}
.pt-eq.but{border-color:var(--orange)}
.pt-eq h2{overflow-wrap:break-word}
.pt-grosscore{font-family:var(--titres);font-size:5.5rem;line-height:1;color:var(--violet);margin:0}
.pt-pave{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px}
.pt-pave .bouton{min-height:64px;font-size:1.5rem;padding:6px}
.pt-chrono{font-family:var(--titres);font-size:3rem;text-align:center;color:var(--violet);margin:0}
.pt-fin{background:var(--violet);color:#fff;text-align:center} .pt-fin h2{color:var(--jaune)}
.pt-histo{padding-left:1.6em;margin:0} .pt-histo li{padding:4px 0}
.pt-regles li{margin-bottom:8px}
.pt-geant{padding:12px 16px}
.pt-geant h1{font-size:clamp(1.6rem,3.2vw,2.6rem)}
.pt-geant-cols{display:grid;gap:12px}
@media(min-width:900px){.pt-geant-cols{grid-template-columns:1fr 1fr 1fr}.pt-defile{max-height:calc(100vh - 150px);overflow:hidden}}
.pt-geant section{background:rgba(255,255,255,.1);border-radius:var(--rayon);padding:12px;min-width:0}
.pt-geant .pt-match{background:#fff;color:var(--texte);font-size:clamp(1.1rem,2vw,1.7rem)}
.pt-geant .pt-badge{font-size:clamp(1.1rem,2vw,1.6rem)}
.pt-geant .pt-table{color:#fff;font-size:clamp(1rem,1.8vw,1.5rem)} .pt-geant .pt-table th,.pt-geant .pt-table td{border-color:rgba(255,255,255,.3)} .pt-geant .pt-table small{color:#dbe6f5}
.pt-geant .pt-nom,.pt-geant .pt-table td,.pt-geant .pt-gros{word-break:normal;overflow-wrap:normal;hyphens:none}
.pt-nb{white-space:nowrap}
.pt-geant .pt-table{table-layout:fixed} .pt-geant .pt-table th:nth-child(1){width:10%} .pt-geant .pt-table th:nth-child(2){width:40%} .pt-geant .pt-table th:nth-child(3){width:20%} .pt-geant .pt-table th:nth-child(4),.pt-geant .pt-table th:nth-child(5){width:15%} .pt-geant .pt-table th{font-size:.7rem;padding-left:2px;padding-right:2px} .pt-geant .pt-table td{padding-left:2px;padding-right:2px} .pt-geant .pt-table th:nth-child(2),.pt-geant .pt-table td:nth-child(2){padding-left:10px}
.pt-geant .pt-vainqueur{background:var(--jaune);color:var(--violet)} .pt-geant .pt-vainqueur h2{color:var(--violet)}
.pt-feuille{border:2px solid #000;border-radius:8px;padding:12px;margin:0 0 14px;background:#fff;page-break-inside:avoid;break-inside:avoid}
.pt-feuille h2{margin:0 0 4px;color:#000} .pt-cases{display:flex;flex-wrap:wrap;gap:3px;margin:4px 0}
.pt-cases span{display:inline-block;width:2.1em;height:2.1em;border:1px solid #000;text-align:center;line-height:2.1em;font-size:.85rem}
.pt-sign{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px} .pt-sign div{border-top:1px solid #000;padding-top:2px;font-size:.85rem}
.pt-texte{width:100%;min-height:220px;font-size:1rem}
@media print{.pt-noprint{display:none !important} .pt-print,.pt-print *{visibility:visible} .pt-print{background:#fff;color:#000} body{padding:0}}
`;
    document.head.appendChild(s);
  }

  // ================= MODULE (écrans) =================
  window.PetanqueModule = function (A) {
    const $ = A.$, echap = A.echap, ecran = () => A.ecran, page = A.page;
    const P = () => A.etat.petanque, sauver = () => A.enregistrer();
    let minuteurs = [];
    injecterStyle();
    const ancrerPalmares = () => window.PetanqueMoteur.setPalmares(() => P().palmares); ancrerPalmares();
    function nettoyer() { minuteurs.forEach(clearInterval); minuteurs = []; document.body.classList.remove('plein'); }
    function lire() { try { const j = JSON.parse(localStorage.getItem('camping10')); if (j && j.petanque) return j.petanque; } catch (e) { /* rien */ } return P(); }
    const auj = () => jourDe(new Date());
    const fmt = (c) => FORMATS[c.format] || FORMATS.doublette;
    const resumeFormat = (c) => fmt(c).nom + ' (' + fmt(c).court + ', ' + pluriel(fmt(c).boules, 'boule', 'boules') + ' par joueur)';
    const statutTxt = { inscription: 'Inscriptions ouvertes', encours: 'En cours', termine: 'Terminé' };
    const trier = (l) => l.slice().sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
    const prochain = (p) => trier(p.concours.filter((c) => c.statut === 'inscription' && c.date >= auj()))[0];
    const enDirect = (p) => p.concours.filter((c) => c.statut === 'encours').sort((a, b) => b.date.localeCompare(a.date))[0] || p.concours.find((c) => c.statut === 'termine' && c.date === auj());

    // ----- morceaux d'affichage -----
    const nb = (t) => echap(t).replace(/[^\s&;]+-[^\s&;]+/g, (m) => `<span class="pt-nb">${m}</span>`);
    const nomHtml = (c, id) => `<span class="pt-nom">${nb(label(c, id))}${sousLabel(c, id) ? `<small>${nb(sousLabel(c, id))}</small>` : ''}</span>`;
    function ligneMatch(c, m) {
      if (m.bye) return `<div class="pt-match pt-exempt"><div class="pt-eqline">${nomHtml(c, m.a)}</div><span class="petit">exempte : passe sans jouer</span></div>`;
      const fin = m.etat === 'termine', ga = fin && m.sa > m.sb, gb = fin && m.sb > m.sa;
      return `<div class="pt-match ${fin ? 'fin' : ''}">${m.terrain && !fin ? `<span class="pt-badge">Terrain ${m.terrain}</span>` : ''}
        <div class="pt-eqline ${ga ? 'gagne' : ''}">${nomHtml(c, m.a)}<b class="pt-pts">${fin ? m.sa : ''}</b></div>
        <div class="pt-eqline ${gb ? 'gagne' : ''}">${nomHtml(c, m.b)}<b class="pt-pts">${fin ? m.sb : ''}</b></div></div>`;
    }
    function tableClassement(c, rows, max) {
      rows = max ? rows.slice(0, max) : rows;
      return `<table class="pt-table"><thead><tr><th class="r">Place</th><th>Équipe</th><th class="n">Victoires</th><th class="n">Écart</th><th class="n">Points</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.rang}</td><td>${nb(label(c, r.id))}${sousLabel(c, r.id) ? `<small>${nb(sousLabel(c, r.id))}</small>` : ''}${r.tourTxt ? `<small class="pt-tour"><b>${nb(r.tourTxt)}</b></small>` : ''}</td><td class="n">${r.V}</td><td class="n">${r.diff > 0 ? '+' : ''}${r.diff}</td><td class="n">${r.PM}</td></tr>`).join('')}</tbody></table>`;
    }
    const legendeClassement = '<p class="petit">En élimination directe, le classement suit le tour atteint (vainqueur, finaliste, demi-finalistes…). Sinon, il compte les victoires. À égalité : l’écart (points marqués moins points reçus), puis les points marqués.</p>';
    function bracketHtml(c, ph, titre) {
      const ms = matchsPhase(c, ph); if (!ms.length) return '';
      const tot = Math.max(...ms.map((m) => m.tour));
      let h = titre ? `<h2>${titre}</h2>` : '';
      h += '<div class="pt-tableau">';
      for (let t = 1; t <= tot; t++) h += `<div class="pt-tour"><h3>${nomRonde(tot, t)}</h3>${ms.filter((m) => m.tour === t).sort((a, b) => a.pos - b.pos).map((m) => ligneMatch(c, m)).join('')}</div>`;
      return h + '</div>';
    }
    function vueTableau(c) {
      if (!c.matchs.length) return '<p class="carte">Le concours n’a pas encore commencé.</p>';
      if (c.formule === 'elim') return bracketHtml(c, 'E', 'Tableau');
      if (c.formule === 'poules') {
        let h = groupesDe(c).map((g) => `<div class="carte"><h2>Poule ${String.fromCharCode(65 + g.k)}</h2>${tableClassement(c, classement(c, (m) => m.phase === 'P' && m.groupe === g.k, g.ids))}<h3>Parties</h3>${matchsPhase(c, 'P').filter((m) => m.groupe === g.k).map((m) => ligneMatch(c, m)).join('')}</div>`).join('');
        return h + (c.matchs.some((m) => m.phase === 'E') ? bracketHtml(c, 'E', 'Phase finale (élimination)') : '<p class="carte">La phase finale commence quand toutes les parties de poule sont jouées.</p>');
      }
      if (c.formule === 'suisse') { let h = ''; for (let t = 1; t <= toursMax(c, 'S'); t++) h += `<div class="carte"><h2>Tour ${t} sur ${c.nbTours}</h2>${matchsPhase(c, 'S').filter((m) => m.tour === t).map((m) => ligneMatch(c, m)).join('')}</div>`; return h; }
      return `<div class="carte"><h2>Premier tour</h2>${matchsPhase(c, 'T').map((m) => ligneMatch(c, m)).join('')}</div>` + (c.matchs.some((m) => m.phase === 'A') ? bracketHtml(c, 'A', 'Concours principal') + bracketHtml(c, 'C', 'Concours complémentaire') : '<p class="carte">Les deux concours commencent quand le premier tour est terminé.</p>');
    }
    function annonceVainqueur(c) {
      if (c.statut !== 'termine' || !c.resultat) return '';
      const r = c.resultat, n = (ids) => ids.map((id) => echap(complet(c, id))).join(' et ');
      return `<div class="carte pt-vainqueur" role="status"><h2>${c.formule === 'principal' ? 'Vainqueur du concours principal' : r.principal.length > 1 ? 'Vainqueurs (ex æquo)' : 'Vainqueur du concours'}</h2><p class="pt-gros">${n(r.principal)}</p>${r.complementaire ? `<h3 style="color:#fff">Vainqueur du concours complémentaire</h3><p class="pt-gros">${n(r.complementaire)}</p>` : ''}</div>`;
    }
    function listeDirect(c) {
      const cours = c.matchs.filter((m) => prete(m) && m.terrain).sort((a, b) => a.terrain - b.terrain), attente = c.matchs.filter((m) => prete(m) && !m.terrain);
      const faits = c.matchs.filter((m) => m.etat === 'termine' && !m.bye);
      return { cours, attente, faits };
    }
    function directHtml(c) {
      const L = listeDirect(c), cl = classement(c);
      return `<h2>Concours en cours : ${echap(c.nom)}</h2><p>${echap(c.terrain || LIEU)} — ${echap(resumeFormat(c))}</p>${annonceVainqueur(c)}
        <h3>Parties en cours</h3>${L.cours.map((m) => `<div>${ligneMatch(c, m)}</div>`).join('') || '<p class="carte">Aucune partie en ce moment.</p>'}
        ${L.attente.length ? `<h3>Prochaines parties</h3>${L.attente.map((m) => ligneMatch(c, m)).join('')}` : ''}
        <h3>Classement</h3><div class="carte">${tableClassement(c, cl, 10)}${legendeClassement}</div>
        <details class="plus carte"><summary>Voir toutes les parties et le tableau</summary>${vueTableau(c)}</details>`;
    }

    // ================= CAMPEURS =================
    function blocAccueil() {
      const p = lire(), d = enDirect(p), n = prochain(p);
      let t = '<p>Parties entre amis sur la ' + LIEU + '. Comptez vos points avec le marquoir.</p>';
      if (d && d.statut === 'encours') t = `<p><b>Concours en cours : ${echap(d.nom)}</b></p><p>Suivez les parties et le classement en direct.</p>`;
      else if (n) t = `<p><b>Prochain concours : ${echap(n.nom)}</b></p><p>${echap(dateLongue(n.date))} à ${echap(heureTxt(n.heure))}. Inscription à l’accueil.</p>`;
      return `<div class="carte"><h2>Pétanque</h2>${t}<a class="bouton large orange" href="#petanque">Pétanque : concours et parties</a></div>`;
    }
    function campeur(sous) {
      if (sous === 'marquoir') return marquoir();
      if (sous === 'regles') return regles();
      const p = lire(), n = prochain(p), d = enDirect(p);
      const palm = p.palmares.slice().sort((a, b) => b.date.localeCompare(a.date));
      page(`<h1>Pétanque</h1><p>Le terrain : <b>${LIEU}</b>.</p>
        <div class="carte"><h2>Prochain concours</h2>${n ? `<p class="pt-gros">${echap(n.nom)}${n.exemple ? ' <span class="fictif">exemple</span>' : ''}</p>
          <p><b>${echap(dateLongue(n.date))}</b> à <b>${echap(heureTxt(n.heure))}</b></p>
          <p>Lieu : ${echap(n.terrain || LIEU)}<br>Format : ${echap(resumeFormat(n))}<br>${n.mode === 'melee' ? 'À la mêlée : on s’inscrit tout seul et les équipes sont tirées au sort.' : 'Venez avec votre équipe, déjà formée.'}</p>
          <p><b>Inscription à l’accueil du camping</b> (un prénom ou un surnom suffit).</p><p class="petit">${pluriel(n.mode === 'melee' ? n.joueurs.length : n.equipes.length, n.mode === 'melee' ? 'joueur inscrit' : 'équipe inscrite', n.mode === 'melee' ? 'joueurs inscrits' : 'équipes inscrites')} pour l’instant.</p>`
          : '<p>Aucun concours n’est annoncé pour le moment.</p><p class="petit">Le camping organise des concours de pétanque en saison. Les dates ne sont pas encore publiées : demandez à l’accueil.</p>'}</div>
        <div id="pt-direct">${d ? directHtml(d) : ''}</div>
        <div class="carte"><h2>Palmarès du camping</h2>${palm.length ? `<table class="pt-table"><thead><tr><th style="width:30%">Date</th><th>Concours et vainqueurs</th></tr></thead><tbody>${palm.map((x) => `<tr><td>${echap(dateLongue(x.date).replace(/^\S+ /, ''))}</td><td><b>${echap(x.nom)}</b>${x.exemple ? ' <span class="fictif">exemple</span>' : ''}<small>${echap((FORMATS[x.format] || {}).nom || '')}</small>Vainqueur : ${echap(x.vainqueurs)}${x.complementaire ? `<small>Complémentaire : ${echap(x.complementaire)}</small>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Pas encore de vainqueur. Ce sera peut-être vous !</p>'}</div>
        <a class="bouton large orange" href="#petanque/marquoir">Compter une partie entre amis</a>
        <a class="bouton large clair" href="#petanque/regles">Les règles essentielles</a>`);
      if (d) { let derniere = ''; minuteurs.push(setInterval(() => { const c = enDirect(lire()), z = $('#pt-direct'); if (!c || !z) return; const h = directHtml(c); if (h !== derniere) { const ouvert = z.querySelector('details') && z.querySelector('details').open; z.innerHTML = h; if (ouvert) z.querySelector('details').open = true; derniere = h; } }, 4000)); }
    }

    // ----- règles -----
    function regles() {
      page(`<h1>Les règles essentielles</h1><a class="bouton clair" href="#petanque">Retour à la pétanque</a>
        <div class="carte pt-regles"><h2>Le jeu</h2><p>Deux équipes lancent des boules pour les placer le plus près possible du but (le cochonnet).</p>
        <h2>Combien de boules ?</h2><ul>
          <li><b>Tête-à-tête</b> (1 contre 1) : 3 boules par joueur.</li>
          <li><b>Doublette</b> (2 contre 2) : 3 boules par joueur.</li>
          <li><b>Triplette</b> (3 contre 3) : 2 boules par joueur.</li></ul>
        <p>Toute autre formule est interdite. Les boules sont jouées une par une ; une boule lancée ne peut pas être rejouée.</p>
        <h2>Le matériel</h2><ul><li>Boules en métal, de 7,05 cm à 8 cm de diamètre, de 650 g à 800 g.</li><li>But (cochonnet) : 30 mm de diamètre.</li></ul>
        <h2>Le cercle de lancer</h2><ul><li>Cercle tracé au sol de 35 cm à 50 cm de diamètre (cercle posé : 50 cm à l’intérieur).</li>
          <li>Les deux pieds doivent être entièrement dans le cercle, sans le toucher. On n’en sort qu’après que la boule a touché le sol.</li>
          <li>Le cercle doit être à 1 m au moins de tout obstacle.</li></ul>
        <h2>Le lancer du but</h2><ul><li>Le but est lancé entre <b>6 m et 10 m</b> du bord intérieur du cercle (adultes).</li><li>Il doit être à 1 m au moins de tout obstacle.</li><li>Il doit rester visible depuis le cercle (un but caché seulement par une boule reste valable).</li></ul>
        <h2>Une partie</h2><ul>
          <li>Une partie se joue en <b>13 points</b>. Pour les poules et les cadrages d’un concours, 11 points.</li>
          <li>Un tirage au sort désigne l’équipe qui commence. La première boule d’une mène est lancée par l’équipe qui a gagné le tirage, ou qui a marqué la mène d’avant. Ensuite, c’est à l’équipe qui n’a pas le point de jouer.</li>
          <li>Quand toutes les boules sont jouées, la mène est finie : l’équipe dont la boule est la plus proche marque <b>1 point par boule plus proche du but que la meilleure boule adverse</b>.</li>
          <li>Il est interdit de ramasser les boules avant la fin de la mène.</li>
          <li>On a 1 minute pour jouer sa boule.</li></ul>
        <h2>La mesure</h2><ul><li>C’est le joueur qui a joué en dernier (ou un de ses coéquipiers) qui mesure. Les adversaires peuvent mesurer après lui.</li>
          <li>Il est interdit de mesurer avec les pieds.</li><li>Si on déplace le but ou la boule discutée pendant la mesure, on perd le point.</li>
          <li>Deux boules à égale distance : si les deux équipes ont encore des boules, l’équipe qui a joué en dernier rejoue, puis on joue chacun son tour. S’il n’en reste plus, la mène est nulle.</li></ul>
        <h2>Boule nulle, but nul</h2><ul><li><b>Boule nulle</b> : une boule qui passe entièrement en terrain interdit est nulle. On la retire tout de suite.</li>
          <li><b>But nul</b> : il est nul s’il va en terrain interdit, s’il n’est plus visible du cercle (sauf s’il est caché par une boule), s’il est déplacé à plus de 20 m ou à moins de 3 m du cercle, ou s’il est introuvable après 5 minutes de recherche.</li>
          <li>Si le but est nul et qu’une seule équipe a encore des boules, elle marque 1 point par boule qui lui reste.</li></ul>
        <p class="petit">Résumé du règlement officiel de la Fédération française de pétanque et jeu provençal (FFPJP), pétanque, applicable au 1er janvier 2021 : site ffpjp.org, rubrique « Règlements ». En concours, c’est l’arbitre qui tranche. Seuls les points vérifiés dans ce règlement sont indiqués ici.</p></div>
        <a class="bouton large clair" href="#petanque">Retour à la pétanque</a>`);
    }

    // ----- marquoir -----
    function setupMarquoir(msg) {
      const dern = P().parties.slice(0, 5);
      page(`<h1>Compter une partie</h1><a class="bouton clair" href="#petanque">Retour à la pétanque</a>
        <p class="ok" id="mq-msg" role="status">${msg || ''}</p>
        <form class="carte" id="mq-form">
          <label for="mq-a">Nom de la première équipe</label><input id="mq-a" maxlength="24" value="Équipe 1">
          <label for="mq-b">Nom de la seconde équipe</label><input id="mq-b" maxlength="24" value="Équipe 2">
          <label for="mq-format">Format</label><select id="mq-format">${Object.entries(FORMATS).map(([k, f]) => `<option value="${k}" ${k === 'doublette' ? 'selected' : ''}>${f.nom} (${f.court})</option>`).join('')}</select>
          <label for="mq-cible">La partie se joue en</label><select id="mq-cible"><option value="13" selected>13 points</option><option value="11">11 points</option><option value="15">15 points</option><option value="temps">Au temps (minuteur)</option></select>
          <div id="mq-temps" hidden><label for="mq-min">Durée de la partie</label><select id="mq-min">${[20, 30, 45, 60, 90].map((m) => `<option value="${m}" ${m === 45 ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></div>
          <label for="mq-but">Qui lance le but en premier ?</label><select id="mq-but"><option value="sort">Tirage au sort</option><option value="0">La première équipe</option><option value="1">La seconde équipe</option></select>
          <button class="bouton large orange" type="submit">Commencer la partie</button></form>
        ${dern.length ? `<div class="carte"><h2>Dernières parties entre amis</h2>${dern.map((x) => `<p><b>${echap(x.noms[0])}</b> ${x.scores[0]} – ${x.scores[1]} <b>${echap(x.noms[1])}</b><br><small class="petit">${echap(dateLongue(x.date))} · ${echap((FORMATS[x.format] || {}).nom || '')}${x.vainqueur < 0 ? ' · égalité' : ''}</small></p>`).join('')}</div>` : ''}`);
      $('#mq-cible').onchange = () => { $('#mq-temps').hidden = $('#mq-cible').value !== 'temps'; };
      $('#mq-form').onsubmit = (e) => {
        e.preventDefault();
        const cible = $('#mq-cible').value, b = $('#mq-but').value, sec = parseInt($('#mq-min').value, 10) * 60;
        P().marquoir = { noms: [$('#mq-a').value.trim() || 'Équipe 1', $('#mq-b').value.trim() || 'Équipe 2'], format: $('#mq-format').value, cible: cible === 'temps' ? 'temps' : parseInt(cible, 10), temps: cible === 'temps' ? { total: sec, reste: sec, depart: null } : null, but: b === 'sort' ? (Math.random() < 0.5 ? 0 : 1) : parseInt(b, 10), butTire: b === 'sort', menes: [], fini: false };
        sauver(); marquoir();
      };
    }
    function marquoir() {
      nettoyer(); const M = P().marquoir;
      if (!M) return setupMarquoir();
      const tot = () => [0, 1].map((i) => M.menes.filter((m) => m.eq === i).reduce((s, m) => s + m.pts, 0));
      const aff = () => { const t = tot(); return M.cible === 'temps' ? t : t.map((x) => Math.min(x, M.cible)); };
      const reste = () => M.temps ? (M.temps.depart ? Math.max(0, M.temps.reste - (Date.now() - M.temps.depart) / 1000) : M.temps.reste) : 0;
      const chrono = () => { const r = Math.ceil(reste()); return deux(Math.floor(r / 60)) + ' : ' + deux(r % 60); };
      const gagnantIdx = () => { const t = tot(); if (M.cible !== 'temps') return t[0] >= M.cible ? 0 : t[1] >= M.cible ? 1 : -1; return t[0] > t[1] ? 0 : t[1] > t[0] ? 1 : -1; };
      const max = FORMATS[M.format].max;
      page(`<h1>Partie en cours</h1><p class="petit">${FORMATS[M.format].nom} · ${M.cible === 'temps' ? 'partie au temps' : 'partie en ' + M.cible + ' points'}</p><div id="mq"></div>`);
      const dessiner = () => {
        const s = aff(), t = tot(), gi = gagnantIdx(), fini = M.fini;
        let cum = [0, 0];
        const histo = M.menes.map((m, i) => { cum[m.eq] += m.pts; return `<li>${m.pts ? `<b>${echap(M.noms[m.eq])}</b> marque ${pluriel(m.pts, 'point', 'points')}` : 'Mène nulle (personne ne marque)'} — score : ${cum[0]} à ${cum[1]}</li>`; }).reverse().join('');
        const eqHtml = (i) => `<section class="carte pt-eq ${M.but === i && !fini ? 'but' : ''}"><h2>${echap(M.noms[i])}</h2><p class="pt-grosscore" id="mq-s${i}" aria-live="polite">${s[i]}</p>
          ${M.but === i && !fini ? '<p><span class="pt-badge">A le but</span></p>' : '<p>&nbsp;</p>'}
          ${fini ? '' : `<div class="pt-pave">${Array.from({ length: max }, (_, k) => `<button class="bouton orange" data-pts="${k + 1}" data-eq="${i}" aria-label="Ajouter ${k + 1} point${k ? 's' : ''} à ${echap(M.noms[i])}">+${k + 1}</button>`).join('')}</div>
          <button class="bouton clair large" data-but="${i}">Donner le but à cette équipe</button>`}</section>`;
        $('#mq').innerHTML = `${M.temps ? `<div class="carte"><p class="pt-chrono" id="mq-chrono" role="timer">${chrono()}</p><p class="petit" style="text-align:center" id="mq-tfin">${reste() <= 0 ? 'Temps écoulé !' : M.temps.depart ? 'Le temps passe.' : 'Le minuteur est arrêté.'}</p>
            ${fini ? '' : `<button class="bouton large" id="mq-play">${M.temps.depart ? 'Mettre en pause' : (M.temps.reste < M.temps.total ? 'Reprendre le minuteur' : 'Démarrer le minuteur')}</button>`}</div>` : ''}
          ${fini ? `<div class="carte pt-fin" role="status"><h2>${gi < 0 ? 'Égalité !' : 'Victoire de ' + echap(M.noms[gi]) + ' !'}</h2><p class="pt-gros">${s[0]} à ${s[1]}</p><p>Partie terminée en ${pluriel(M.menes.length, 'mène', 'mènes')}.</p></div>` : (M.butTire && !M.menes.length ? `<p class="carte">Le tirage au sort a choisi : <b>${echap(M.noms[M.but])}</b> lance le but en premier.</p>` : '')}
          <div class="pt-scores">${eqHtml(0)}${eqHtml(1)}</div>
          ${fini ? `<button class="bouton large orange" id="mq-enreg">Enregistrer la partie</button>` : '<button class="bouton large clair" id="mq-nulle">Mène nulle (0 point)</button>'}
          <button class="bouton large clair" id="mq-annule" ${M.menes.length ? '' : 'disabled'}>Annuler la dernière mène</button>
          ${!fini && M.cible === 'temps' ? '<button class="bouton large violet" id="mq-fin">Terminer la partie</button>' : ''}
          <div class="carte"><h2>Les mènes</h2>${histo ? `<ol class="pt-histo" reversed>${histo}</ol>` : '<p>Aucune mène jouée pour l’instant.</p>'}</div>
          <button class="bouton large rouge" id="mq-abandon">${fini ? 'Ne pas enregistrer et fermer' : 'Abandonner la partie'}</button>`;
      };
      const ajouter = (eq, pts) => {
        if (M.fini) return;
        M.menes.push({ eq, pts, butAvant: M.but }); if (pts > 0) M.but = eq;
        if (M.cible !== 'temps' && tot()[eq] >= M.cible) M.fini = true;
        sauver(); dessiner();
      };
      const zone = $('#mq');
      zone.onclick = (e) => {
        const b = e.target.closest('button'); if (!b || b.disabled) return;
        if (b.dataset.pts) return ajouter(parseInt(b.dataset.eq, 10), parseInt(b.dataset.pts, 10));
        if (b.dataset.but !== undefined) { M.but = parseInt(b.dataset.but, 10); M.butTire = false; sauver(); return dessiner(); }
        if (b.id === 'mq-nulle') return ajouter(M.but, 0);
        if (b.id === 'mq-annule') { const d = M.menes.pop(); if (d) { M.but = d.butAvant; M.fini = false; M.butTire = false; } sauver(); return dessiner(); }
        if (b.id === 'mq-play') { const T = M.temps; if (T.depart) { T.reste = reste(); T.depart = null; } else T.depart = Date.now(); sauver(); return dessiner(); }
        if (b.id === 'mq-fin') { if (M.temps) { M.temps.reste = reste(); M.temps.depart = null; } M.fini = true; sauver(); return dessiner(); }
        if (b.id === 'mq-enreg') { const t = tot(), s = aff(); P().parties.unshift({ id: nid(), date: auj(), noms: M.noms.slice(), scores: s, format: M.format, cible: M.cible, menes: M.menes.length, vainqueur: gagnantIdx() }); P().parties = P().parties.slice(0, 30); P().marquoir = null; sauver(); return setupMarquoir('Partie enregistrée. Bravo aux deux équipes !'); }
        if (b.id === 'mq-abandon') { if (confirm(M.fini ? 'Fermer sans enregistrer cette partie ?' : 'Abandonner cette partie ? Les points seront perdus.')) { P().marquoir = null; sauver(); setupMarquoir(); } }
      };
      dessiner();
      if (M.temps) minuteurs.push(setInterval(() => {
        const c = $('#mq-chrono'); if (!c) return;
        c.textContent = chrono();
        if (M.temps.depart && reste() <= 0) { M.temps.reste = 0; M.temps.depart = null; sauver(); try { navigator.vibrate && navigator.vibrate(400); } catch (e) { /* rien */ } dessiner(); }
      }, 500));
    }

    // ================= ÉCRAN GÉANT =================
    // écran géant : un nom n'est jamais coupé lettre par lettre ; la taille diminue si un mot est trop long
    function ajusterNoms() {
      document.querySelectorAll('.pt-geant .pt-nom, .pt-geant .pt-gros').forEach((el) => {
        el.style.fontSize = ''; const base = parseFloat(getComputedStyle(el).fontSize); let k = 0;
        while (el.scrollWidth > el.clientWidth + 1 && k < 14) { k++; el.style.fontSize = (base * Math.pow(0.92, k)) + 'px'; }
      });
      document.querySelectorAll('.pt-geant .pt-table td:nth-child(2)').forEach((td) => {
        td.style.fontSize = ''; const base = parseFloat(getComputedStyle(td).fontSize); let k = 0;
        while (td.scrollWidth > td.clientWidth + 1 && k < 14) { k++; td.style.fontSize = (base * Math.pow(0.92, k)) + 'px'; }
      });
    }
    // <personnel>
    function ecranGeant(idc) {
      nettoyer(); document.body.classList.add('plein');
      const choisir = () => { const p = lire(); return idc ? p.concours.find((c) => c.id === idc) : enDirect(p); };
      ecran().innerHTML = `<div class="ecran-public pt-geant"><div class="bandeau-public"><h1 id="g-titre">Pétanque</h1><div class="rangee"><a class="bouton clair" href="${A.peut('petanque') ? '#gerant/petanque' : '#petanque'}" id="g-retour">Retour</a><button class="bouton clair" id="g-plein">Plein écran</button></div></div>
        <div id="g-corps"></div></div>`;
      $('#g-plein').onclick = () => { try { const e = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : e.requestFullscreen()); } catch (er) { /* rien */ } };
      let derniere = null;
      const dessiner = () => {
        const c = choisir(), p = lire();
        const cle_ = JSON.stringify(c ? [c.id, c.statut, c.matchs.map((m) => [m.id, m.a, m.b, m.sa, m.sb, m.etat, m.terrain])] : [p.concours.map((x) => [x.id, x.date, x.statut])]);
        if (cle_ === derniere) return; derniere = cle_;
        if (!c) {
          const n = prochain(p);
          $('#g-titre').textContent = 'Pétanque';
          $('#g-corps').innerHTML = `<section class="pt-geant" style="text-align:center"><p class="pt-gros" style="font-size:clamp(1.6rem,4vw,3rem)">Place des Boulistes</p>${n ? `<p class="pt-gros" style="font-size:clamp(1.4rem,3.4vw,2.6rem)">Prochain concours : ${echap(n.nom)}</p><p class="pt-gros" style="font-size:clamp(1.4rem,3.4vw,2.6rem)">${echap(dateLongue(n.date))} à ${echap(heureTxt(n.heure))}</p><p style="font-size:1.4rem">Inscription à l’accueil</p>` : '<p style="font-size:1.6rem">Aucun concours en cours.</p>'}</section>`;
          return;
        }
        const L = listeDirect(c), cl = classement(c);
        $('#g-titre').textContent = 'Pétanque : ' + c.nom;
        $('#g-corps').innerHTML = `${c.statut === 'termine' ? annonceVainqueur(c) : ''}<div class="pt-geant-cols">
          <section><h2>Parties en cours</h2><div class="pt-defile" id="g-cours">${L.cours.map((m) => ligneMatch(c, m)).join('') || '<p style="font-size:1.3rem">Aucune partie en ce moment.</p>'}</div></section>
          <section><h2>Prochaines parties</h2><div class="pt-defile" id="g-next">${L.attente.map((m) => ligneMatch(c, m)).join('') || '<p style="font-size:1.3rem">Aucune partie en attente.</p>'}${L.faits.length ? '<h2>Résultats</h2>' + L.faits.slice().reverse().map((m) => ligneMatch(c, m)).join('') : ''}</div></section>
          <section><h2>Classement</h2><div class="pt-defile" id="g-clas">${tableClassement(c, cl)}</div></section></div>`;
        ajusterNoms();
      };
      dessiner(); minuteurs.push(setInterval(dessiner, 2000));
      // défilement automatique, avec une pause en haut et en bas
      const etats = new Map();
      minuteurs.push(setInterval(() => {
        document.querySelectorAll('.pt-defile').forEach((z) => {
          const s = etats.get(z) || { pause: 40, haut: true }; etats.set(z, s);
          if (z.scrollHeight <= z.clientHeight + 2) { z.scrollTop = 0; return; }
          if (s.pause > 0) { s.pause--; return; }
          if (s.haut) { z.scrollTop += 1; if (z.scrollTop + z.clientHeight >= z.scrollHeight - 1) { s.haut = false; s.pause = 60; } }
          else { z.scrollTop = 0; s.haut = true; s.pause = 60; }
        });
      }, 40));
    }

    // ================= ORGANISATEUR =================
    function gerant(sous) {
      if (!A.peut('petanque')) return A.refus();
      ancrerPalmares();
      const [a, b, onglet] = sous;
      if (a === 'nouveau') return formulaire(null);
      if (a === 'modifier') return formulaire(b);
      if (a === 'palmares') return gererPalmares();
      if (a) return ecranConcours(a, b);
      const p = P(), l = trier(p.concours).reverse();
      page(A.barreGerant('Pétanque : concours') + `<a class="bouton large orange" href="#gerant/petanque/nouveau">Créer un concours</a>
        <h2>Les concours</h2>${l.map((c) => `<a class="carte pt-lien" href="#gerant/petanque/${c.id}"><b>${echap(c.nom)}</b>${c.exemple ? ' <span class="fictif">exemple</span>' : ''}<br>${echap(dateLongue(c.date))} à ${echap(heureTxt(c.heure))}<br><span class="petit">${echap(fmt(c).nom)} · ${echap(FORMULES[c.formule].nom)}</span> <span class="pt-badge ${c.statut === 'termine' ? 'gris' : c.statut === 'encours' ? 'vert' : ''}">${statutTxt[c.statut]}</span></a>`).join('') || '<p class="carte">Aucun concours pour l’instant.</p>'}
        <div class="pt-grille pt-2col"><a class="bouton large" href="#gerant/petanque/palmares">Palmarès</a><a class="bouton large violet" href="#ecran-petanque">Écran géant (tablette)</a>
        <a class="bouton large clair" href="#petanque">Voir comme un campeur</a><a class="bouton large clair" href="#petanque/regles">Règles essentielles</a></div>`);
      A.brancherQuitter();
    }
    function formulaire(idc) {
      const c0 = idc ? P().concours.find((c) => c.id === idc) : null;
      if (idc && (!c0 || c0.statut !== 'inscription')) return gerant([]);
      const d = new Date(); d.setDate(d.getDate() + 7);
      const c = c0 || { nom: '', date: jourDe(d), heure: '15:00', terrain: LIEU, format: 'doublette', mode: 'melee', formule: 'elim', nbTerrains: 4, cible: 13 };
      const opts = (o, v) => Object.entries(o).map(([k, x]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${echap(x.nom || x)}</option>`).join('');
      page(A.barreGerant(idc ? 'Modifier le concours' : 'Créer un concours') + `<form class="carte" id="pc-form">
        <label for="pc-nom">Nom du concours</label><input id="pc-nom" required maxlength="50" value="${echap(c.nom)}" placeholder="Concours de la fête du camping">
        <div class="rangee"><div><label for="pc-date">Date</label><input type="date" id="pc-date" required value="${echap(c.date)}"></div><div><label for="pc-heure">Heure</label><input type="time" id="pc-heure" value="${echap(c.heure)}"></div></div>
        <label for="pc-terrain">Terrain</label><input id="pc-terrain" maxlength="40" value="${echap(c.terrain || LIEU)}">
        <label for="pc-format">Format</label><select id="pc-format">${opts(FORMATS, c.format)}</select>
        <label for="pc-mode">Les équipes</label><select id="pc-mode">${opts(MODES, c.mode)}</select>
        <label for="pc-formule">Formule du concours</label><select id="pc-formule">${opts(FORMULES, c.formule)}</select><p class="petit" id="pc-aide"></p>
        <div class="rangee"><div><label for="pc-terrains">Nombre de terrains numérotés</label><input type="number" id="pc-terrains" min="1" max="30" inputmode="numeric" value="${c.nbTerrains}"></div>
        <div><label for="pc-cible">Une partie se joue en</label><select id="pc-cible">${[11, 13, 15].map((x) => `<option value="${x}" ${x === c.cible ? 'selected' : ''}>${x} points</option>`).join('')}</select></div></div>
        <button class="bouton large orange" type="submit">${idc ? 'Enregistrer' : 'Créer le concours'}</button><p class="erreur" id="pc-err" role="alert"></p>
        <a class="bouton large clair" href="${idc ? '#gerant/petanque/' + idc : '#gerant/petanque'}">Annuler</a></form>`);
      A.brancherQuitter();
      const aide = () => { $('#pc-aide').textContent = FORMULES[$('#pc-formule').value].aide; };
      $('#pc-formule').onchange = aide; aide();
      $('#pc-form').onsubmit = (e) => {
        e.preventDefault();
        const nb = parseInt($('#pc-terrains').value, 10);
        if (!(nb >= 1 && nb <= 30)) { $('#pc-err').textContent = 'Le nombre de terrains doit être entre 1 et 30.'; return; }
        const v = { nom: $('#pc-nom').value.trim(), date: $('#pc-date').value, heure: $('#pc-heure').value, terrain: $('#pc-terrain').value.trim() || LIEU, format: $('#pc-format').value, mode: $('#pc-mode').value, formule: $('#pc-formule').value, nbTerrains: nb, cible: parseInt($('#pc-cible').value, 10) };
        if (!v.nom || !v.date) { $('#pc-err').textContent = 'Il faut un nom et une date.'; return; }
        let cc = c0;
        if (!cc) { cc = Object.assign({ id: nid(), nbTours: 0, statut: 'inscription', joueurs: [], equipes: [], matchs: [], resultat: null }, v); P().concours.push(cc); }
        else { if (cc.format !== v.format || cc.mode !== v.mode) { cc.equipes = []; cc.joueurs = []; } Object.assign(cc, v); }
        if (sauver()) location.hash = '#gerant/petanque/' + cc.id;
      };
    }
    function ecranConcours(idc, onglet) {
      const c = P().concours.find((x) => x.id === idc);
      if (!c) return gerant([]);
      const k = fmt(c).joueurs;
      const infos = () => `<div class="carte"><p><b>${echap(dateLongue(c.date))}</b> à ${echap(heureTxt(c.heure))} — ${echap(c.terrain || LIEU)}</p><p>${echap(resumeFormat(c))}<br>${echap(MODES[c.mode])}<br>${echap(FORMULES[c.formule].nom)} · ${pluriel(c.nbTerrains, 'terrain', 'terrains')} · parties en ${c.cible} points</p><span class="pt-badge ${c.statut === 'termine' ? 'gris' : c.statut === 'encours' ? 'vert' : ''}">${statutTxt[c.statut]}</span></div>`;
      const tabs = [['parties', 'Parties'], ['tableau', 'Tableau'], ['classement', 'Classement'], ['equipes', 'Équipes'], ['partage', 'Partager'], ['feuilles', 'Feuilles de match']];
      const tab = tabs.some((t) => t[0] === onglet) ? onglet : 'parties';
      const entete = `<div class="pt-noprint">${A.barreGerant(echap(c.nom))}${c.exemple ? '<p class="fictif">Exemple de démonstration : vous pouvez le modifier ou le supprimer.</p>' : ''}${infos()}</div>`;
      const nav = c.statut === 'inscription' ? '' : `<nav class="filtres pt-noprint" aria-label="Pages du concours">${tabs.map((t) => `<a class="puce-filtre ${t[0] === tab ? 'actif' : ''}" href="#gerant/petanque/${c.id}/${t[0]}">${t[1]}</a>`).join('')}</nav>`;
      page(`${entete}${nav}<p class="ok pt-noprint" id="pt-msg" role="status"></p><div id="pt-corps"></div>
        <div class="pt-noprint"><a class="bouton large violet" href="#ecran-petanque/${c.id}">Écran géant (tablette)</a><a class="bouton large clair" href="#gerant/petanque">Tous les concours</a>
        ${c.statut === 'inscription' ? `<a class="bouton large clair" href="#gerant/petanque/modifier/${c.id}">Modifier le concours</a>` : ''}<button class="bouton large rouge" id="pc-suppr">Supprimer ce concours</button></div>`);
      A.brancherQuitter();
      const msg = (t, ko) => { const z = $('#pt-msg'); if (z) { z.textContent = t || ''; z.className = (ko ? 'erreur' : 'ok') + ' pt-noprint'; } };
      $('#pc-suppr').onclick = () => { if (confirm('Supprimer ce concours et tous ses résultats ?')) { const p = P(); p.concours = p.concours.filter((x) => x.id !== c.id); p.palmares = p.palmares.filter((x) => x.concours !== c.id); sauver(); location.hash = '#gerant/petanque'; } };
      const corps = () => {
        const z = $('#pt-corps');
        if (c.statut === 'inscription') z.innerHTML = corpsInscription(c);
        else z.innerHTML = { parties: corpsParties, tableau: () => vueTableau(c), classement: corpsClassement, equipes: corpsEquipes, partage: corpsPartage, feuilles: corpsFeuilles }[tab](c);
      };
      corps();
      const z = $('#pt-corps');
      const apres = (texte, ko) => { const sc = window.scrollY; sauver(); ecranConcours(c.id, tab); window.scrollTo(0, sc); msg(texte, ko); };
      z.addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target;
        if (f.id === 'pj-form') { // inscription d'un joueur ou d'une équipe
          const noms = Array.from(f.querySelectorAll('.pj-nom')).map((i) => i.value.trim()).filter(Boolean);
          if (c.mode === 'formees' && noms.length < k) return msg('Écrivez le prénom des ' + k + ' joueurs de l’équipe.', true);
          if (!noms.length) return msg('Écrivez un prénom ou un surnom.', true);
          const empl = f.querySelector('.pj-empl').value.trim();
          if (c.mode === 'melee') { c.joueurs.push({ id: nid(), nom: noms[0], empl }); c.equipes = []; }
          else c.equipes.push({ id: nid(), nom: (f.querySelector('.pj-eq') || { value: '' }).value.trim(), joueurs: noms, empl });
          sauver(); ecranConcours(c.id, tab); msg('Inscrit !'); const n = $('.pj-nom'); if (n) n.focus(); return;
        }
        if (f.classList.contains('pt-saisie')) {
          const m = c.matchs.find((x) => x.id === f.dataset.m); if (!m) return;
          const ia = f.querySelector('.sa').value, ib = f.querySelector('.sb').value, sa = parseInt(ia, 10), sb = parseInt(ib, 10), er = f.querySelector('.erreur');
          if (ia === '' || ib === '' || !(sa >= 0 && sb >= 0 && sa <= 99 && sb <= 99)) { er.textContent = 'Écrivez les deux scores (des nombres de 0 à 99).'; return; }
          if (sa === sb) { er.textContent = 'Il ne peut pas y avoir d’égalité : une équipe doit gagner.'; return; }
          if (Math.max(sa, sb) !== c.cible && !confirm('Aucune équipe n’a ' + c.cible + ' points. Enregistrer quand même ce score ?')) return;
          saisir(c, m, sa, sb); const fini = c.statut === 'termine'; apres(fini ? 'Dernier score enregistré : le concours est terminé !' : 'Score enregistré.');
        }
      });
      z.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.rj) { c.joueurs = c.joueurs.filter((j) => j.id !== b.dataset.rj); c.equipes = []; sauver(); return ecranConcours(c.id, tab); }
        if (b.dataset.re) { c.equipes = c.equipes.filter((q) => q.id !== b.dataset.re); sauver(); return ecranConcours(c.id, tab); }
        if (b.id === 'tirage') {
          const n = c.joueurs.length;
          if (n < 2 * k) return msg('Il faut au moins ' + 2 * k + ' joueurs pour avoir deux équipes.', true);
          if (n % k) return msg('Il manque ' + pluriel(k - (n % k), 'joueur', 'joueurs') + ' pour former des équipes complètes (ou retirez ' + pluriel(n % k, 'joueur', 'joueurs') + ').', true);
          const m = melanger(c.joueurs); c.equipes = [];
          for (let i = 0; i < n; i += k) { const g = m.slice(i, i + k); c.equipes.push({ id: nid(), nom: '', joueurs: g.map((j) => j.nom), empl: g.map((j) => j.empl).filter(Boolean).join(', ') }); }
          sauver(); ecranConcours(c.id, tab); return msg('Équipes tirées au sort : ' + c.equipes.length + '.');
        }
        if (b.id === 'lancer') {
          const min = FORMULES[c.formule].min;
          if (c.mode === 'melee' && !c.equipes.length) return msg('Tirez d’abord les équipes au sort.', true);
          if (c.equipes.length < min) return msg('Il faut au moins ' + min + ' équipes pour cette formule.', true);
          if (c.formule === 'suisse') { const t = parseInt(($('#pc-tours') || {}).value, 10); if (!(t >= 1 && t <= c.equipes.length - 1)) return msg('Le nombre de parties doit être entre 1 et ' + (c.equipes.length - 1) + '.', true); c.nbTours = t; }
          if (c.date > auj()) { if (!confirm('Ce concours est prévu le ' + dateLongue(c.date) + '. Le lancer maintenant ? Il prendra la date d’aujourd’hui (' + dateLongue(auj()) + ').')) return; c.date = auj(); }
          ancrerPalmares(); lancer(c); sauver(); location.hash = '#gerant/petanque/' + c.id + '/parties'; return;
        }
        if (b.dataset.corr) { const m = c.matchs.find((x) => x.id === b.dataset.corr); ancrerPalmares(); if (m && corriger(c, m)) return apres('Résultat annulé : vous pouvez saisir le bon score.'); return msg('Impossible : le match suivant est déjà joué. Corrigez-le d’abord.', true); }
        if (b.id === 'retour-inscr') { if (confirm('Revenir aux inscriptions ? Les parties créées seront effacées.')) { c.matchs = []; c.statut = 'inscription'; c.resultat = null; sauver(); location.hash = '#gerant/petanque/' + c.id; } }
        if (b.id === 'partager') partager(c);
        if (b.id === 'copier') copier($('#pt-texte').value).then((ok) => msg(ok ? 'Texte copié. Vous pouvez le coller dans un message.' : 'Copie impossible : sélectionnez le texte et copiez-le.', !ok));
        if (b.id === 'imprimer') window.print();
      });
      ancrerPalmares();
      function partager(cc) {
        const t = texteResultats(cc);
        if (navigator.share) navigator.share({ title: 'Concours de pétanque : ' + cc.nom, text: t }).catch(() => {});
        else copier(t).then((ok) => msg(ok ? 'Le partage n’existe pas sur cet appareil : le texte est copié, collez-le dans un message.' : 'Copie impossible : sélectionnez le texte ci-dessous.', !ok));
      }
    }
    function copier(t) {
      return new Promise((ok) => {
        const repli = () => { try { const z = document.createElement('textarea'); z.value = t; z.style.position = 'fixed'; z.style.opacity = '0'; document.body.appendChild(z); z.select(); const r = document.execCommand('copy'); z.remove(); ok(r); } catch (e) { ok(false); } };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => ok(true), repli); else repli();
      });
    }
    function corpsInscription(c) {
      const k = fmt(c).joueurs, n = c.mode === 'melee' ? c.joueurs.length : c.equipes.length;
      const champs = c.mode === 'melee'
        ? '<label for="pj-n1">Prénom ou surnom</label><input class="pj-nom" id="pj-n1" maxlength="20" autocomplete="off">'
        : `<label for="pj-eq">Nom de l’équipe (facultatif)</label><input class="pj-eq" id="pj-eq" maxlength="30" autocomplete="off">${Array.from({ length: k }, (_, i) => `<label for="pj-n${i + 1}">Prénom ou surnom du joueur ${i + 1}</label><input class="pj-nom" id="pj-n${i + 1}" maxlength="20" autocomplete="off">`).join('')}`;
      const tire = c.mode === 'melee' && c.equipes.length;
      return `<div class="carte"><h2>${c.mode === 'melee' ? 'Inscrire un joueur' : 'Inscrire une équipe'}</h2><p class="petit">Prénom ou surnom seulement : pas de nom de famille, pas de téléphone.</p>
        <form id="pj-form">${champs}<label for="pj-empl">Emplacement (facultatif)</label><input class="pj-empl" id="pj-empl" maxlength="10" autocomplete="off">
        <button class="bouton large orange" type="submit">Ajouter</button></form></div>
        <div class="carte"><h2>${c.mode === 'melee' ? pluriel(n, 'joueur inscrit', 'joueurs inscrits') : pluriel(n, 'équipe inscrite', 'équipes inscrites')}</h2>
        ${c.mode === 'melee' ? (c.joueurs.map((j) => `<div class="ligne-ev"><span>${echap(j.nom)}${j.empl ? ' <small class="petit">(emplacement ' + echap(j.empl) + ')</small>' : ''}</span><button class="bouton clair" data-rj="${j.id}" aria-label="Retirer ${echap(j.nom)}">Retirer</button></div>`).join('') || '<p>Personne pour l’instant.</p>')
        : (c.equipes.map((q) => `<div class="ligne-ev"><span>${echap(q.nom ? q.nom + ' : ' : '')}${echap(liste(q.joueurs))}${q.empl ? ' <small class="petit">(emplacement ' + echap(q.empl) + ')</small>' : ''}</span><button class="bouton clair" data-re="${q.id}" aria-label="Retirer cette équipe">Retirer</button></div>`).join('') || '<p>Aucune équipe pour l’instant.</p>')}
        ${c.mode === 'melee' ? `<button class="bouton large violet" id="tirage" ${n >= 2 * k ? '' : 'disabled'}>${tire ? 'Tirer au sort de nouveau' : 'Tirer au sort les équipes'}</button>${n % k && n ? `<p class="erreur">Il manque ${pluriel(k - (n % k), 'joueur', 'joueurs')} pour des équipes complètes.</p>` : ''}` : ''}</div>
        ${tire ? `<div class="carte"><h2>Les équipes tirées au sort</h2>${c.equipes.map((q, i) => `<p><b>Équipe ${i + 1}</b> : ${echap(liste(q.joueurs))}</p>`).join('')}</div>` : ''}
        <div class="carte"><h2>Lancer le concours</h2><p>${echap(FORMULES[c.formule].nom)} : <span class="petit">${echap(FORMULES[c.formule].aide)}</span></p>
        ${c.formule === 'suisse' ? `<label for="pc-tours">Nombre de parties pour chaque équipe</label><input type="number" id="pc-tours" min="1" max="${Math.max(1, c.equipes.length - 1)}" inputmode="numeric" value="${c.nbTours || Math.max(1, Math.min(Math.max(1, c.equipes.length - 1), Math.ceil(Math.log2(Math.max(2, c.equipes.length)))))}">` : ''}
        <button class="bouton large orange" id="lancer">Lancer le concours</button><p class="petit">Une fois lancé, les inscriptions sont fermées. Les terrains sont donnés automatiquement.</p></div>`;
    }
    function formSaisie(c, m) {
      return `<form class="carte pt-saisie" data-m="${m.id}"><p><span class="pt-badge ${m.terrain ? '' : 'gris'}">${m.terrain ? 'Terrain ' + m.terrain : 'En attente d’un terrain'}</span> <span class="petit">${echap(nomTour(c, m))}</span></p>
        <div class="pt-ligne"><label for="sa-${m.id}">${echap(label(c, m.a))}${sousLabel(c, m.a) ? `<small class="petit" style="display:block;font-weight:400">${echap(sousLabel(c, m.a))}</small>` : ''}</label><input class="sa" id="sa-${m.id}" type="number" min="0" max="99" inputmode="numeric" ${m.sa || m.sb ? `value="${m.sa}"` : ''}></div>
        <div class="pt-ligne"><label for="sb-${m.id}">${echap(label(c, m.b))}${sousLabel(c, m.b) ? `<small class="petit" style="display:block;font-weight:400">${echap(sousLabel(c, m.b))}</small>` : ''}</label><input class="sb" id="sb-${m.id}" type="number" min="0" max="99" inputmode="numeric" ${m.sa || m.sb ? `value="${m.sb}"` : ''}></div>
        <button class="bouton large orange" type="submit">Enregistrer le score</button><p class="erreur" role="alert"></p></form>`;
    }
    function corpsParties(c) {
      const L = listeDirect(c);
      return `${annonceVainqueur(c)}
        ${c.statut === 'encours' ? `<h2>Sur les terrains</h2><div class="pt-grille pt-2col">${L.cours.map((m) => formSaisie(c, m)).join('') || '<p class="carte">Aucune partie sur un terrain.</p>'}</div>
        ${L.attente.length ? `<h2>En attente d’un terrain</h2><div class="pt-grille pt-2col">${L.attente.map((m) => formSaisie(c, m)).join('')}</div>` : ''}` : ''}
        ${c.matchs.filter((m) => m.bye && m.phase !== 'S').length || c.matchs.some((m) => m.bye && m.phase === 'S') ? `<p class="petit">Équipes exemptes : ${echap(liste(c.matchs.filter((m) => m.bye).map((m) => label(c, m.a) + (m.phase === 'S' ? ' (tour ' + m.tour + ')' : ''))))}.</p>` : ''}
        <h2>Parties terminées</h2>${L.faits.slice().reverse().map((m) => `<div class="carte">${ligneMatch(c, m)}<p class="petit">${echap(nomTour(c, m))}</p>${peutCorriger(c, m) ? `<button class="bouton clair" data-corr="${m.id}">Corriger ce score</button>` : '<p class="petit">Score verrouillé : le match suivant est déjà joué.</p>'}</div>`).join('') || '<p class="carte">Aucune partie terminée.</p>'}
        ${c.statut === 'encours' && !L.faits.length ? '<button class="bouton large clair" id="retour-inscr">Revenir aux inscriptions</button>' : ''}`;
    }
    function corpsClassement(c) { return `${annonceVainqueur(c)}<div class="carte"><h2>Classement</h2>${tableClassement(c, classement(c))}${legendeClassement}</div>`; }
    function corpsEquipes(c) { return `<div class="carte"><h2>${pluriel(c.equipes.length, 'équipe', 'équipes')}</h2>${c.equipes.map((q, i) => `<p><b>${i + 1}.</b> ${echap(q.nom ? q.nom + ' : ' : '')}${echap(liste(q.joueurs))}${q.empl ? ' <span class="petit">(emplacement ' + echap(q.empl) + ')</span>' : ''}</p>`).join('')}</div>`; }
    function texteResultats(c) {
      const cl = classement(c), L = [];
      L.push('Concours de pétanque : ' + c.nom, 'Camping Amitié & Nature, ' + (c.terrain || LIEU), dateLongue(c.date) + ' à ' + heureTxt(c.heure), fmt(c).nom + ' · ' + FORMULES[c.formule].nom, '');
      if (c.statut === 'termine' && c.resultat) {
        L.push((c.formule === 'principal' ? 'Vainqueur du concours principal : ' : 'Vainqueur : ') + liste(c.resultat.principal.map((id) => complet(c, id))));
        if (c.resultat.complementaire) L.push('Vainqueur du concours complémentaire : ' + liste(c.resultat.complementaire.map((id) => complet(c, id))));
      } else L.push('Concours en cours.');
      L.push('', 'Classement :');
      cl.forEach((r) => L.push(r.rang + '. ' + label(c, r.id) + ' : ' + pluriel(r.V, 'victoire', 'victoires') + ', écart ' + (r.diff > 0 ? '+' : '') + r.diff + ', ' + r.PM + ' points'));
      const faits = c.matchs.filter((m) => m.etat === 'termine' && !m.bye);
      if (faits.length) { L.push('', 'Résultats des parties :'); faits.forEach((m) => L.push('- ' + nomTour(c, m) + ' : ' + label(c, m.a) + ' ' + m.sa + ' – ' + m.sb + ' ' + label(c, m.b))); }
      return L.join('\n');
    }
    function corpsPartage(c) {
      return `<div class="carte"><h2>Partager les résultats</h2><p>Envoyez les résultats par message ou collez-les où vous voulez.</p><textarea class="pt-texte" id="pt-texte" readonly>${echap(texteResultats(c))}</textarea>
        <button class="bouton large orange" id="partager">Partager les résultats</button><button class="bouton large clair" id="copier">Copier le texte</button></div>`;
    }
    function corpsFeuilles(c) {
      const ms = c.matchs.filter((m) => !m.bye && m.a && m.b).sort((x, y) => x.tour - y.tour || x.pos - y.pos);
      return `<div class="pt-noprint"><div class="carte"><p>Une feuille par partie : les équipes cochent les points de chaque mène et signent. Seules les parties dont les deux équipes sont connues sont imprimées.</p><button class="bouton large orange" id="imprimer" ${ms.length ? '' : 'disabled'}>Imprimer les feuilles de match</button></div></div>
        <div class="pt-print">${ms.map((m) => `<div class="pt-feuille"><h2>${echap(c.nom)}</h2><p>${echap(dateLongue(c.date))} — ${echap(nomTour(c, m))} — ${m.terrain ? 'Terrain ' + m.terrain : 'Terrain : ........'} — Partie en ${c.cible} points</p>
          ${[m.a, m.b].map((id) => `<p><b>${echap(complet(c, id))}</b></p><div class="pt-cases">${Array.from({ length: c.cible + 1 }, (_, i) => `<span>${i}</span>`).join('')}</div><p>Score final : ______</p>`).join('')}
          <div class="pt-sign"><div>Signature de la première équipe</div><div>Signature de la seconde équipe</div></div></div>`).join('') || '<p class="carte pt-noprint">Aucune partie à imprimer pour l’instant.</p>'}</div>`;
    }
    function gererPalmares() {
      const l = () => P().palmares.slice().sort((a, b) => b.date.localeCompare(a.date));
      const dessiner = () => {
        page(A.barreGerant('Palmarès du camping') + `<form class="carte" id="pp-form"><h2>Ajouter un ancien concours</h2>
          <label for="pp-nom">Nom du concours</label><input id="pp-nom" required maxlength="50">
          <label for="pp-date">Date</label><input type="date" id="pp-date" required value="${auj()}">
          <label for="pp-vain">Vainqueurs (prénoms ou nom de l’équipe)</label><input id="pp-vain" required maxlength="80">
          <button class="bouton large orange" type="submit">Ajouter au palmarès</button></form>
          <div class="carte"><h2>Le palmarès</h2>${l().map((p) => `<div class="ligne-ev"><span><b>${echap(p.nom)}</b>${p.exemple ? ' <span class="fictif">exemple</span>' : ''}<br><span class="petit">${echap(dateLongue(p.date))} : ${echap(p.vainqueurs)}</span></span><button class="bouton clair" data-sp="${p.id}">Supprimer</button></div>`).join('') || '<p>Vide.</p>'}</div>
          <a class="bouton large clair" href="#gerant/petanque">Retour</a>`);
        A.brancherQuitter();
        $('#pp-form').onsubmit = (e) => { e.preventDefault(); P().palmares.push({ id: nid(), date: $('#pp-date').value, nom: $('#pp-nom').value.trim(), format: '', vainqueurs: $('#pp-vain').value.trim(), complementaire: '' }); sauver(); dessiner(); };
        ecran().querySelectorAll('[data-sp]').forEach((b) => { b.onclick = () => { P().palmares = P().palmares.filter((p) => p.id !== b.dataset.sp); sauver(); dessiner(); }; });
      };
      dessiner();
    }

    // </personnel>
    const API = { nettoyer, campeur, blocAccueil };
    // <personnel>
    API.gerant = gerant; API.ecranGeant = ecranGeant;
    // </personnel>
    return API;
  };
})();
