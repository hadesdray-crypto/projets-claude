// Jeu « Sauve le petit de la mouette » (route #mouette). Dessins en canvas, aucune dépendance.
// Sauvegarde : localStorage 'camping10_mouette' (une partie par enfant).
(function () {
  'use strict';
  const CLE = 'camping10_mouette';
  const W = 360, H = 440, K = 1.5;
  const $ = (s, r = document) => r.querySelector(s);
  const echap = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const deux = (n) => String(n).padStart(2, '0');
  const jourIso = (d) => d.getFullYear() + '-' + deux(d.getMonth() + 1) + '-' + deux(d.getDate());
  const aujourdhui = () => jourIso(new Date());
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const dateLongue = (d) => d.getDate() + (d.getDate() === 1 ? 'er ' : ' ') + MOIS[d.getMonth()] + ' ' + d.getFullYear();
  const ecart = (iso) => { const [a, m, j] = iso.split('-').map(Number); const t = new Date(a, m - 1, j), n = new Date(); return Math.max(0, Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - t) / 864e5)); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const M = () => window.Mouette || { dessin() {}, parler() {}, taire() {} };

  // ---------- sauvegarde ----------
  let S = { enfants: [], actif: null };
  try { const j = JSON.parse(localStorage.getItem(CLE)); if (j && Array.isArray(j.enfants)) S = j; } catch (e) { /* rien */ }
  const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) { /* rien */ } };
  const enfant = (id) => S.enfants.find((x) => x.id === id);
  const lvl = (e) => e.age === '3-5' ? 0 : e.age === '6-8' ? 1 : 2;

  // ---------- étapes et rythme ----------
  const ETAPES = ['sable', 'rechauffer', 'nid', 'parler', 'eclosion', 'nourrir', 'caresser', 'ombre', 'jouer', 'voler', 'final'];
  const TITRES = { sable: 'Chercher dans le sable', rechauffer: 'Réchauffer l\'œuf', nid: 'Le mettre dans un nid', parler: 'Lui parler', eclosion: 'L\'éclosion', nourrir: 'Donner à manger', caresser: 'Faire un câlin', ombre: 'Le mettre à l\'ombre', jouer: 'Jouer ensemble', voler: 'Apprendre à voler', final: 'L\'envol' };
  function debloque(e) {
    const J = e.jours, d = ecart(e.debut);
    const calc = (J <= 1 || d >= J - 1) ? ETAPES.length - 1 : 4 + Math.ceil(5 * d / (J - 1));
    return Math.max(calc, e.bonus || 0);
  }
  // dans combien de jours l'étape en cours s'ouvre (0 = déjà ouverte)
  function joursAvant(e) {
    if (e.etape <= debloque(e)) return 0;
    const J = e.jours, d = ecart(e.debut);
    for (let n = d + 1; n < J; n++) if (4 + Math.ceil(5 * n / (J - 1)) >= e.etape) return n - d;
    return Math.max(1, J - 1 - d);
  }
  const quandReprendre = (e) => { const n = joursAvant(e); if (n <= 1) return 'demain'; const x = new Date(); x.setDate(x.getDate() + n); return 'dans ' + n + ' jours, le ' + dateLongue(x).replace(/ \d{4}$/, ''); };
  function texteAttente(e) {
    const q = quandReprendre(e), Q = q.charAt(0).toUpperCase() + q.slice(1), oeuf = e.etape < 5, A = lvl(e);
    const repos = oeuf ? 'Maintenant, l\'œuf doit se reposer.' : 'Maintenant, mon petit doit se reposer.';
    if (A === 0) return 'C\'est fini pour aujourd\'hui. Bravo ! ' + repos + ' ' + Q + ', tu pourras encore l\'aider.';
    return 'C\'est fini pour aujourd\'hui, tu as très bien travaillé ! ' + repos + ' Reviens ' + q + ' : on continuera à l\'aider ensemble.';
  }
  const jourNum = (e) => Math.min(e.jours, ecart(e.debut) + 1);

  // ---------- dessins (style de la mouette du logo : dégradés doux, ombres légères) ----------
  function ell(c, x, y, rx, ry, fill, rot) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832); c.fillStyle = fill; c.fill(); }
  function rg(c, x, y, r1, c0, c1) { const g = c.createRadialGradient(x, y, 1, x, y, r1); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
  function lg(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; }
  function fond(c, t, o) {
    o = o || {};
    c.fillStyle = lg(c, 0, 0, 0, 180, o.soir ? ['#f6a86b', '#f9d29a', '#fbe8c8'] : ['#9fd9f6', '#cdeefb', '#eaf7fd']); c.fillRect(0, 0, W, 190);
    const sx = o.soir ? 250 : 300, sy = o.soir ? 150 : 52;
    c.fillStyle = rg(c, sx, sy, 60, 'rgba(255,214,120,.95)', 'rgba(255,214,120,0)'); c.fillRect(sx - 60, sy - 60, 120, 120);
    ell(c, sx, sy, 20, 20, '#f6a21a');
    // nuages doux
    [[60 + (t * 4) % 420 - 60, 70, 1], [220 - (t * 3) % 500 + 100, 105, .7]].forEach(([x, y, s]) => { ell(c, x, y, 34 * s, 12 * s, 'rgba(255,255,255,.85)'); ell(c, x + 18 * s, y - 8 * s, 20 * s, 12 * s, 'rgba(255,255,255,.85)'); });
    // mer
    c.fillStyle = lg(c, 0, 170, 0, 255, ['#6cb6e6', '#3b86c9', '#2a66ad']); c.fillRect(0, 170, W, 90);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const y = 182 + i * 16; c.beginPath(); for (let x = 0; x <= W; x += 12) c.lineTo(x, y + Math.sin(x / 22 + t * 1.6 + i) * 2.5); c.stroke(); }
    // sable
    c.fillStyle = lg(c, 0, 240, 0, H, ['#f7e9c6', '#efd8a2', '#e2c283']); c.beginPath(); c.moveTo(0, 252); for (let x = 0; x <= W; x += 20) c.lineTo(x, 248 + Math.sin(x / 30 + t * 0.8) * 3); c.lineTo(W, H); c.lineTo(0, H); c.fill();
  }
  const TACHES = [[-.32, -.4, .11], [.28, -.2, .08], [-.1, .12, .13], [.32, .38, .07], [-.38, .4, .06], [.04, -.66, .06], [.2, .66, .05], [-.2, -.1, .05]];
  function oeufCorps(c, r) {
    c.beginPath(); c.ellipse(0, 0, r * .78, r, 0, 0, 6.2832); c.fillStyle = rg(c, -r * .25, -r * .35, r * 1.2, '#c8c88e', '#78713f'); c.fill();
    c.save(); c.clip(); TACHES.forEach(([dx, dy, rr]) => ell(c, dx * r, dy * r, rr * r * 1.1, rr * r * .8, 'rgba(78,55,28,.55)', dx)); c.restore();
  }
  function oeuf(c, x, y, r, o) {
    o = o || {}; c.save(); c.translate(x, y); c.rotate(o.rot || 0);
    ell(c, 0, r * .96, r * .85, r * .17, 'rgba(60,40,10,.25)');
    c.save(); oeufCorps(c, r);
    if (o.froid > 0) { c.beginPath(); c.ellipse(0, 0, r * .78, r, 0, 0, 6.2832); c.fillStyle = 'rgba(140,195,240,' + (.5 * o.froid) + ')'; c.fill(); }
    if (o.chaud > 0) { c.beginPath(); c.ellipse(0, 0, r * .78, r, 0, 0, 6.2832); c.fillStyle = 'rgba(255,160,90,' + (.25 * o.chaud) + ')'; c.fill(); }
    ell(c, -r * .3, -r * .45, r * .14, r * .26, 'rgba(255,255,255,.35)', .4);
    const f = o.fele == null ? 0 : o.fele;
    if (f > 0) {
      c.strokeStyle = '#43331d'; c.lineWidth = 1.6; c.lineJoin = 'round';
      const pts = [[-.45, -.55], [-.25, -.38], [-.34, -.2], [-.08, -.05], [-.18, .12], [.08, .22]];
      c.beginPath(); pts.slice(0, 2 + Math.min(4, Math.round(f * 4))).forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0] * r, p[1] * r)); c.stroke();
    }
    c.restore();
    c.restore();
  }
  // moitiés de coquille qui s'ouvrent (u = 0..1)
  function coquille(c, x, y, r, u) {
    c.save(); c.translate(x, y);
    c.save(); c.beginPath(); c.rect(-r, -r * 1.2, r * 2, r * 1.2 + r * .08);
    const zz = new Path2D(); zz.moveTo(-r, r * .08); for (let i = 0; i <= 8; i++) zz.lineTo(-r + i * r / 4, r * .08 + (i % 2 ? -1 : 1) * r * .12); zz.lineTo(r, -r * 1.3); zz.lineTo(-r, -r * 1.3); zz.closePath();
    c.translate(-u * r * .9, -u * r * 1.2); c.rotate(-u * .9); c.globalAlpha = 1 - u * .5; c.clip(zz); oeufCorps(c, r); c.restore();
    c.save(); const zb = new Path2D(); zb.moveTo(-r, r * .08); for (let i = 0; i <= 8; i++) zb.lineTo(-r + i * r / 4, r * .08 + (i % 2 ? -1 : 1) * r * .12); zb.lineTo(r, r * 1.3); zb.lineTo(-r, r * 1.3); zb.closePath(); c.clip(zb); oeufCorps(c, r); c.restore();
    c.restore();
  }
  function poussin(c, x, y, s, t, o) {
    o = o || {}; c.save(); c.translate(x, y); c.scale((o.flip ? -1 : 1) * s, s);
    const b = Math.sin(t * 3 + (o.ph || 0)) * 1.3;
    ell(c, 0, 48, 36, 7, 'rgba(60,40,10,.22)');
    c.strokeStyle = '#d9a79c'; c.lineWidth = 3.5; c.lineCap = 'round';
    [[-12, 0], [12, 0]].forEach(([lx]) => { c.beginPath(); c.moveTo(lx, 32); c.lineTo(lx, 45); c.moveTo(lx - 6, 46); c.lineTo(lx, 45); c.lineTo(lx + 7, 46); c.stroke(); });
    ell(c, 0, 8 + b, 37, 33, rg(c, -10, -10, 50, '#fbfbf9', '#bcc1c8'));
    [[-18, 0, 5], [6, 14, 6], [-4, -12, 4], [20, 4, 4], [-22, 18, 4], [10, -6, 3]].forEach(([dx, dy, r]) => ell(c, dx, dy + 8 + b, r, r * .75, 'rgba(105,110,122,.45)'));
    ell(c, -20, 10 + b, 13, 19, '#d3d7dc', .4);
    ell(c, 14, -28 + b, 23, 22, rg(c, 8, -34, 30, '#ffffff', '#cdd1d6'));
    [[4, -42, 3.5], [20, -44, 3], [10, -36, 2.5]].forEach(([dx, dy, r]) => ell(c, dx, dy + b, r, r * .7, 'rgba(105,110,122,.45)'));
    c.strokeStyle = '#c3c7cd'; c.lineWidth = 2; c.beginPath(); c.moveTo(8, -50 + b); c.quadraticCurveTo(10, -58 + b, 14, -52 + b); c.moveTo(16, -50 + b); c.quadraticCurveTo(20, -57 + b, 22, -50 + b); c.stroke();
    ell(c, 20, -20 + b, 5, 3.4, 'rgba(255,150,150,.45)');
    if (o.dort || o.heureux) { c.strokeStyle = '#2b2a33'; c.lineWidth = 2.2; c.beginPath(); c.arc(24, -31 + b, 4.5, o.dort ? 0.2 : 3.4, o.dort ? 2.9 : 6.0); c.stroke(); }
    else { ell(c, 24, -32 + b, 3.8, 4.4, '#2b2a33'); ell(c, 25.2, -33.4 + b, 1.3, 1.3, '#fff'); }
    c.fillStyle = '#4b403a'; c.beginPath(); c.moveTo(34, -30 + b); c.lineTo(48, -25 + b + (o.bouche ? -3 : 0)); c.lineTo(34, -21 + b); c.closePath(); c.fill();
    if (o.bouche) { c.fillStyle = '#d96a5a'; c.beginPath(); c.moveTo(34, -21 + b); c.lineTo(46, -22 + b); c.lineTo(36, -14 + b); c.closePath(); c.fill(); }
    c.restore();
  }
  const TJ = [[-20, -4, 6], [-6, 4, 5], [8, -6, 4], [18, 6, 4], [-30, 6, 4], [0, 12, 4], [24, -2, 3]];
  function jeune(c, x, y, s, t, o) {
    o = o || {}; c.save(); c.translate(x, y); c.scale((o.flip ? -1 : 1) * s, s); c.rotate(o.rot || 0);
    if (!o.vol) ell(c, 0, 44, 46, 7, 'rgba(60,40,10,.22)');
    if (!o.vol) { c.strokeStyle = '#c99a8e'; c.lineWidth = 3.5; c.lineCap = 'round'; [-8, 10].forEach((lx) => { c.beginPath(); c.moveTo(lx, 20); c.lineTo(lx, 40); c.moveTo(lx - 6, 42); c.lineTo(lx, 40); c.lineTo(lx + 8, 42); c.stroke(); }); }
    const aile = (ang, fond) => {
      c.save(); c.translate(-2, -8); c.rotate(ang); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-30, -26, -62, -10); c.quadraticCurveTo(-40, 6, 0, 8); c.closePath();
      c.fillStyle = fond ? '#6a5240' : lg(c, -60, -20, 0, 6, ['#6e563f', '#9b8062']); c.fill();
      [[-20, -6], [-34, -9], [-48, -9], [-28, 1]].forEach(([dx, dy]) => ell(c, dx, dy, 3.2, 2.2, 'rgba(236,222,196,.75)')); c.restore();
    };
    const a = o.aile == null ? Math.sin(t * 3) * .15 : o.aile;
    aile(-0.2 - a * 1.2, true);
    c.beginPath(); c.moveTo(-46, 4); c.lineTo(-62, -2); c.lineTo(-60, 12); c.closePath(); c.fillStyle = '#6a5240'; c.fill();
    ell(c, 0, 0, 46, 27, rg(c, -10, -12, 58, '#b09373', '#6d5640'));
    TJ.forEach(([dx, dy, r]) => ell(c, dx, dy, r, r * .7, 'rgba(60,45,32,.45)'));
    ell(c, 38, -20, 16, 15, rg(c, 34, -24, 22, '#b89d7e', '#8a7156'));
    ell(c, 42, -12, 10, 6, 'rgba(236,222,196,.55)');
    if (o.dort) { c.strokeStyle = '#2b2a33'; c.lineWidth = 2; c.beginPath(); c.arc(42, -22, 3.8, 0.2, 2.9); c.stroke(); } else { ell(c, 43, -23, 3.2, 3.6, '#2b2a33'); ell(c, 44, -24, 1.1, 1.1, '#fff'); }
    c.fillStyle = '#2b2a33'; c.beginPath(); c.moveTo(52, -19); c.lineTo(68, -14); c.lineTo(52, -10); c.closePath(); c.fill();
    aile(0.1 + a * 1.4, false);
    c.restore();
  }
  function nid(c, x, y, s, devant) {
    c.save(); c.translate(x, y); c.scale(s, s);
    if (!devant) {
      ell(c, 0, 14, 70, 14, 'rgba(60,40,10,.22)');
      ell(c, 0, 0, 62, 24, '#6e4f2c'); ell(c, 0, -3, 54, 18, rg(c, 0, -4, 60, '#a8855a', '#6e4f2c'));
    } else {
      c.strokeStyle = '#8a6a3f'; c.lineWidth = 4; c.lineCap = 'round';
      for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(-58 + i * 4, 6 + i % 3); c.quadraticCurveTo(0, 36 - i * 1.5, 58 - i * 4, 6 + (i + 1) % 3); c.stroke(); }
      c.strokeStyle = '#c3a06c'; c.lineWidth = 2.4; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-50 + i * 18, 8); c.quadraticCurveTo(-40 + i * 18, 20, -30 + i * 18, 9); c.stroke(); }
    }
    c.restore();
  }
  function algues(c, x, y, s, t) {
    c.save(); c.translate(x, y); c.scale(s, s);
    ell(c, 0, 16, 46, 8, 'rgba(60,40,10,.2)');
    [['#3f7a3a', -30, 38], ['#55923f', -10, 46], ['#2f6a35', 12, 40], ['#6aa84a', 30, 34], ['#487f3a', 0, 30]].forEach(([col, dx, h], i) => {
      c.strokeStyle = col; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(dx, 12); c.bezierCurveTo(dx - 16 + Math.sin(t * 2 + i) * 3, 12 - h * .4, dx + 16, 12 - h * .7, dx + 4, 12 - h); c.stroke();
    });
    c.restore();
  }
  function etoile(c, x, y, r) { c.save(); c.translate(x, y); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); c.fillStyle = '#f08a3c'; c.fill(); c.strokeStyle = '#c96a24'; c.lineWidth = 1.5; c.stroke(); c.restore(); }
  function coquillage(c, x, y, r) { c.save(); c.translate(x, y); c.beginPath(); c.moveTo(0, r); for (let i = 0; i <= 6; i++) { const a = Math.PI + i * Math.PI / 6; c.lineTo(Math.cos(a) * r * 1.1, -Math.sin(a) * 0 + Math.sin(a) * r); } c.closePath(); c.fillStyle = lg(c, -r, -r, r, r, ['#fbd6cf', '#e89a8e']); c.fill(); c.strokeStyle = '#c4756b'; c.lineWidth = 1.4; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, r); const a = Math.PI + i * Math.PI / 6; c.lineTo(Math.cos(a) * r * 1.05, Math.sin(a) * r); c.stroke(); } c.restore(); }
  function poisson(c, x, y, s, t, flip) {
    c.save(); c.translate(x, y); c.scale((flip ? -1 : 1) * s, s); const w = Math.sin(t * 8) * 4;
    c.beginPath(); c.moveTo(-22, 0); c.lineTo(-38, -12 + w); c.lineTo(-38, 12 + w); c.closePath(); c.fillStyle = '#4f8fc7'; c.fill();
    ell(c, 0, 0, 26, 13, lg(c, 0, -13, 0, 13, ['#a9cdea', '#5b92c8', '#e9f3fa']));
    ell(c, 10, -2, 3, 3, '#1c1c28'); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-8, -6); c.quadraticCurveTo(-2, 0, -8, 6); c.stroke();
    c.restore();
  }
  function parasol(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.strokeStyle = '#8a6a3f'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -80); c.lineTo(0, 50); c.stroke();
    for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, -84); c.arc(0, -40, 70, Math.PI + i * Math.PI / 6 - 0.0, Math.PI + (i + 1) * Math.PI / 6); c.moveTo(0, -84); c.closePath(); }
    for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, -86); c.arc(0, -46, 78, Math.PI + i * Math.PI / 6, Math.PI + (i + 1) * Math.PI / 6); c.closePath(); c.fillStyle = i % 2 ? '#fff' : '#f6a21a'; c.fill(); }
    c.restore();
  }
  function coeur(c, x, y, r, a) { c.save(); c.globalAlpha = a; c.translate(x, y); c.beginPath(); c.moveTo(0, r * .4); c.bezierCurveTo(-r * 1.2, -r * .5, -r * .4, -r * 1.2, 0, -r * .4); c.bezierCurveTo(r * .4, -r * 1.2, r * 1.2, -r * .5, 0, r * .4); c.fillStyle = '#e8516a'; c.fill(); c.restore(); }
  function ballon(c, x, y, r, t) {
    c.save(); c.translate(x, y); c.rotate(t * 3); c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.clip();
    ['#e8516a', '#f6c21a', '#3b86c9', '#fff', '#2f9e44', '#f6a21a'].forEach((col, i) => { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, i * Math.PI / 3, (i + 1) * Math.PI / 3); c.closePath(); c.fillStyle = col; c.fill(); });
    c.restore(); ell(c, x - r * .3, y - r * .35, r * .22, r * .12, 'rgba(255,255,255,.55)', -.6);
  }
  function mere(c, t, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); c.translate(-352, -298); M().dessin(c, t * 3, .35); c.restore(); }

  // ---------- textes de la mouette ----------
  const DITS = {
    sable: ['Oh là là, mon petit a disparu ! Gratte le sable avec ton doigt pour le trouver.', 'Mon petit est caché dans le sable ! Gratte avec ton doigt. Cherche près de l\'objet que je t\'indique.', 'Mon petit a disparu ! Gratte le sable pour le retrouver. Je te dirai si tu es froid ou chaud.'],
    sableFin: ['Tu l\'as trouvé ! Mais il est tout froid.', 'Un œuf ! Il est froid et un peu fêlé. Vite, il faut le réchauffer.', 'Un œuf, froid et un peu fêlé ! Heureusement, tu es là. Il faut le réchauffer.'],
    rechauffer: ['Frotte doucement l\'œuf avec ton doigt pour le réchauffer.', 'Frotte l\'œuf pour le réchauffer, mais continue : sinon il refroidit.', 'Frotte l\'œuf pour le réchauffer. Surveille la chaleur : elle redescend si tu t\'arrêtes.'],
    algues: ['Bravo ! Maintenant, pousse les algues séchées sur l\'œuf pour le couvrir.', 'Il est tiède ! Fais glisser les algues séchées sur l\'œuf.', 'Il est tiède ! Couvre-le avec les algues séchées : elles gardent la chaleur.'],
    nid: ['Il faut un nid bien doux. Fais glisser l\'œuf jusqu\'au nid.', 'Fais glisser l\'œuf jusqu\'au nid.', 'Fais glisser l\'œuf jusqu\'au nid. Attention, le vent le fait bouger !'],
    parler: ['Parle à l\'œuf : touche-le doucement.', 'Parle à l\'œuf : touche-le quand le rond arrive sur lui.', 'Parle à l\'œuf : touche-le au bon moment, quand le rond arrive sur lui.'],
    eclosion: ['Il bouge ! Touche l\'œuf pour l\'aider à sortir.', 'Il va sortir ! Touche l\'œuf pour l\'aider.', 'La coquille craque ! Touche l\'œuf pour l\'aider à sortir.'],
    eclos: ['Il est né ! Quel beau petit ! Merci, merci !', 'Il est né ! Regarde son duvet gris tacheté. Merci !', 'Il est né ! Son duvet est gris clair, tacheté. Merci pour tout !'],
    nourrir: ['Le petit a faim. Touche les poissons : ils vont dans son bec.', 'Le petit a faim ! Attrape les poissons qui nagent.', 'Le petit a faim ! Attrape les poissons pour remplir la jauge de faim.'],
    nourrirFin: ['Miam ! Il a bien mangé.', 'Miam ! Il n\'a plus faim.', 'Miam ! La jauge est pleine.'],
    caresser: ['Fais-lui un câlin : fais des ronds avec ton doigt sur le petit.', 'Fais-lui un câlin : trace des ronds sur le petit.', 'Fais-lui un câlin : trace des ronds doux avec ton doigt sur le petit.'],
    caresserFin: ['Il est content !', 'Il adore ça !', 'Il est tout heureux !'],
    ombre: ['Il fait chaud ! Fais glisser le petit à l\'ombre du parasol.', 'Il fait chaud ! Fais glisser le petit à l\'ombre.', 'Il fait chaud ! Mets le petit à l\'ombre : la jauge de chaleur doit baisser.'],
    ombreFin: ['Ah, c\'est mieux à l\'ombre !', 'Ah, il est bien au frais !', 'La chaleur est retombée. Il est bien au frais !'],
    jouer: ['Jouons ! Touche le ballon.', 'Jouons ! Touche le ballon quand il rebondit.', 'Jouons ! Touche le ballon pendant qu\'il rebondit et qu\'il rétrécit.'],
    jouerFin: ['Quelle belle partie !', 'On s\'est bien amusés !', 'Quelle belle partie ! Il est en forme.'],
    voler: ['Il a grandi : ses plumes sont brunes ! Aide-le à voler : tape sur l\'écran pour battre des ailes.', 'Il a grandi : ses plumes sont brunes tachetées. Tape pour l\'aider à battre des ailes. Le vent le ralentit !', 'Il a grandi : ses plumes brunes et tachetées sont de jeunes plumes. Tape pour l\'aider à prendre de l\'élan, ou encourage-le de la voix.'],
    vol: ['Il décolle ! Tape pour qu\'il monte.', 'Il décolle ! Tape pour le faire monter.', 'Il décolle ! Tape pour le faire monter et évite les nuages.'],
    voleFin: ['Il vole ! Il vole !', 'Il vole ! Bravo, tu l\'as bien aidé !', 'Il vole ! Regarde ses records.'],
  };
  const dit = (cle, e) => DITS[cle][lvl(e)];

  // ---------- le moteur d'écran ----------
  let racine, cv, cx, sc = null, raf = 0, dernier = 0, e = null, api, micro = null, termine = false;
  function nettoyer() {
    cancelAnimationFrame(raf); raf = 0; sc = null; arreterMicro(); try { M().taire(); } catch (x) { /* rien */ }
  }
  function arreterMicro() { if (micro) { try { micro.flux.getTracks().forEach((t) => t.stop()); micro.ctx.close(); } catch (x) { /* rien */ } micro = null; } }
  const lectureOk = () => !(window.AppCamping && !window.AppCamping.parler) && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  async function demarrerMicro() {
    if (micro) return true;
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser(); an.fftSize = 512;
      ac.createMediaStreamSource(flux).connect(an); micro = { flux, ctx: ac, an, buf: new Uint8Array(an.fftSize), niveau: 0 }; return true;
    } catch (x) { return false; }
  }
  function niveauMicro() {
    if (!micro) return 0;
    micro.an.getByteTimeDomainData(micro.buf); let s = 0; for (let i = 0; i < micro.buf.length; i++) { const v = (micro.buf[i] - 128) / 128; s += v * v; }
    const n = clamp(Math.sqrt(s / micro.buf.length) * 7, 0, 1); micro.niveau = micro.niveau * .6 + n * .4; return micro.niveau;
  }
  function jauges() {
    const bloc = $('#mj-jauges', racine); if (!bloc || !e) return;
    [['faim', 'Faim'], ['chaud', 'Chaleur'], ['energie', 'Énergie']].forEach(([k]) => { const i = $('#j-' + k + ' i', racine); if (i) i.style.width = clamp(e[k] == null ? 60 : e[k], 0, 100) + '%'; });
  }
  function pointeur(ev) { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) / r.width * W, y: (ev.clientY - r.top) / r.height * H }; }

  function jouerEcran(id) {
    nettoyer(); e = enfant(id);
    if (!e) { location.hash = '#mouette'; return; }
    S.actif = id; sauver();
    const A = lvl(e), etape = e.etape;
    const fini = etape >= ETAPES.length;
    const pts = ETAPES.map((n, i) => `<span class="${i < etape ? 'fait' : i === etape ? 'ici' : ''}"></span>`).join('');
    const attente = !fini && etape > debloque(e);
    document.body.classList.add('en-jeu');
    racine.innerHTML = `<div class="mj mj-jeu">
      <div class="mj-haut"><h1>${e.prenom ? echap(e.prenom) + ' et la mouette' : 'Sauve le petit de la mouette'}</h1><a class="bouton orange" id="mj-quitter" href="#aujourdhui">Quitter le jeu</a></div>
      <div class="mj-etapes" aria-label="Étapes">${pts}</div>
      <p class="petit" style="text-align:center;margin:0 0 6px">Jour ${jourNum(e)} sur ${e.jours}${fini ? '' : ' : ' + (attente ? 'c\'est fini pour aujourd\'hui' : TITRES[ETAPES[etape]])}</p>
      <div class="mj-scene"><canvas id="mj-cv" width="${W * K}" height="${H * K}" role="img" aria-label="Scène du jeu"></canvas></div>
      <div class="mj-dit${A === 0 ? ' grand' : ''}" id="mj-dit" role="status" aria-live="polite"></div>
      ${A === 2 && !fini ? `<div id="mj-jauges">${[['faim', 'Faim', 'faim'], ['chaud', 'Chaleur', 'chaud'], ['energie', 'Énergie', 'energie']].map(([k, t, c]) => `<div class="mj-barre"><b>${t}</b><div class="jauge ${c}" id="j-${k}"><i></i></div></div>`).join('')}</div>` : ''}
      <div class="rangee-b" id="mj-actions"></div>
      <div class="rangee-b">${!M().voixPossible || M().voixPossible() ? '<button class="bouton clair" id="mj-ecouter" type="button">Écouter la mouette</button>' : ''}<a class="bouton clair" href="#mouette">Changer d'enfant</a></div>
      <details class="parent"><summary>Pour les parents</summary>
        <p class="petit">Le jeu avance au fil du séjour. Rien n'est jamais perdu : le petit attend toujours.</p>
        <div class="rangee-b"><button class="bouton clair" id="mj-avance" type="button">Avancer d'une étape</button></div>
        <div class="rangee-b"><button class="bouton clair" id="mj-jmoins" type="button" aria-label="Un jour de moins">Un jour de moins</button><button class="bouton clair" id="mj-jplus" type="button" aria-label="Un jour de plus">Un jour de plus</button></div>
        <p class="petit">Séjour : ${e.jours} jour${e.jours > 1 ? 's' : ''}.</p>
        <div class="rangee-b"><button class="bouton clair" id="mj-efface" type="button">Effacer cette partie</button></div>
      </details></div>`;
    cv = $('#mj-cv', racine); cx = cv.getContext('2d');
    window.scrollTo(0, 0); try { document.scrollingElement.scrollTop = 0; } catch (x) { /* rien */ }
    $('#mj-avance').onclick = () => { if (e.etape < ETAPES.length) { e.etape++; if (e.etape > debloque(e) && e.etape < ETAPES.length) e.bonus = e.etape; sauver(); jouerEcran(id); } };
    $('#mj-jmoins').onclick = () => { e.jours = Math.max(1, e.jours - 1); sauver(); jouerEcran(id); };
    $('#mj-jplus').onclick = () => { e.jours = Math.min(21, e.jours + 1); sauver(); jouerEcran(id); };
    $('#mj-efface').onclick = () => { if (confirm('Effacer la partie de ' + (e.prenom || 'cet enfant') + ' ?')) { S.enfants = S.enfants.filter((x) => x !== e); sauver(); location.hash = '#mouette'; } };
    let derniere = '';
    api = {
      A, e,
      dire(txt, parler) { derniere = txt; $('#mj-dit', racine).textContent = txt; if (parler !== false) M().parler(txt); },
      indice(txt) { $('#mj-dit', racine).textContent = txt; if (A === 0) M().parler(txt); },
      stat(k, v) { e[k] = clamp(v, 0, 100); jauges(); },
      actions(html) { $('#mj-actions', racine).innerHTML = html; },
      sauver,
      fin(msgCle, suite) {
        if (sc.termine) return; sc.termine = true;
        if (msgCle) api.dire(DITS[msgCle] ? dit(msgCle, e) : msgCle);
        api.actions('<button class="bouton orange gros" id="mj-suite" type="button">Suite</button>');
        $('#mj-suite').onclick = () => { e.etape = Math.max(e.etape, etape + 1); if (suite) suite(); sauver(); jouerEcran(id); };
      },
    };
    if ($('#mj-ecouter')) $('#mj-ecouter').onclick = () => M().parler(derniere || '', true);
    cv.addEventListener('pointerdown', (ev) => { ev.preventDefault(); try { cv.setPointerCapture(ev.pointerId); } catch (x) { /* rien */ } if (sc && sc.down) { const p = pointeur(ev); sc.down(p.x, p.y); } });
    cv.addEventListener('pointermove', (ev) => { if (sc && sc.move) { const p = pointeur(ev); sc.move(p.x, p.y, ev.buttons > 0 || ev.pressure > 0); } });
    const lever = (ev) => { if (sc && sc.up) { const p = pointeur(ev); sc.up(p.x, p.y); } };
    cv.addEventListener('pointerup', lever); cv.addEventListener('pointercancel', lever);
    cv.addEventListener('contextmenu', (ev) => ev.preventDefault());
    jauges();
    if (fini) { sc = sceneFinale(true); api.dire('Merci, ' + (e.prenom || 'petit sauveur') + ' ! Tu as sauvé mon petit. Garde ce souvenir.', false); souvenirBoutons(); }
    else if (attente) { sc = sceneAttente(); api.dire(texteAttente(e));
      api.actions(`<p class="mj-pause"><b>À ${quandReprendre(e) === 'demain' ? 'demain' : 'bientôt'} !</b> Prochaine étape ${echap(quandReprendre(e))} : ${TITRES[ETAPES[etape]].toLowerCase()}</p><a class="bouton orange gros" href="#aujourdhui">J'ai compris</a>`); }
    else { sc = SCENES[ETAPES[etape]](); }
    last = performance.now(); raf = requestAnimationFrame(boucle);
  }
  let last = 0;
  function boucle(t) {
    raf = requestAnimationFrame(boucle);
    if (!sc || document.hidden) { last = t; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    cx.setTransform(K, 0, 0, K, 0, 0); cx.clearRect(0, 0, W, H);
    sc.draw(cx, t / 1000, dt);
    if (!sc.sansMere) mere(cx, t / 1000, 52, 52, 0.15);
    if (sc.prog != null && !sc.termine) { cx.fillStyle = 'rgba(255,255,255,.7)'; cx.beginPath(); cx.roundRect ? cx.roundRect(112, 12, 236, 12, 6) : cx.rect(112, 12, 236, 12); cx.fill(); cx.fillStyle = '#6eaa06'; cx.beginPath(); cx.roundRect ? cx.roundRect(112, 12, Math.max(12, 236 * clamp(sc.prog, 0, 1)), 12, 6) : cx.rect(112, 12, 236 * clamp(sc.prog, 0, 1), 12); cx.fill(); }
  }
  function souvenirBoutons() { api.actions(`<a class="bouton orange gros" href="#mouette/souvenir/${e.id}">Voir mon souvenir</a>`); }
  const dist = (a, b, c, d) => Math.hypot(a - c, b - d);

  // ---------- les scènes ----------
  const SCENES = {
    sable() {
      const A = lvl(e);
      api.dire(dit('sable', e));
      const sand = document.createElement('canvas'); sand.width = W * K; sand.height = H * K; const sc2 = sand.getContext('2d'); sc2.scale(K, K);
      const Y0 = 215; sc2.fillStyle = lg(sc2, 0, Y0, 0, H, ['#f3e0b0', '#e8cf98', '#d9b774']); sc2.fillRect(0, Y0, W, H - Y0);
      for (let i = 0; i < 900; i++) { sc2.fillStyle = Math.random() < .5 ? 'rgba(255,245,215,.6)' : 'rgba(170,130,70,.25)'; sc2.fillRect(rnd(0, W), rnd(Y0, H), 1.6, 1.6); }
      const bosses = A === 0 ? [[180, 345]] : [[80, 335], [180, 385], [280, 330]];
      let oeufP, indiceTxt = '';
      if (A === 2) oeufP = [rnd(70, 290), rnd(300, 400)]; else { const k = Math.floor(Math.random() * bosses.length); oeufP = bosses[k].slice(); if (A === 1) { const marq = ['étoile de mer', 'coquillage', 'tas d\'algues']; const kk = k; indiceTxt = 'Mon petit est caché près ' + (['de l\'étoile de mer', 'du coquillage', 'du tas d\'algues'][kk]) + '.'; } }
      bosses.forEach(([x, y], i) => { ell(sc2, x, y + 8, 46, 22, 'rgba(120,85,40,.28)'); ell(sc2, x, y, 44, 20, rg(sc2, x - 10, y - 8, 50, '#f8eac6', '#e3c88a'));
        if (A === 0) { etoile(sc2, x, y - 6, 20); } else { [0, 1, 2][i] === 0 ? etoile(sc2, x, y - 4, 15) : i === 1 ? coquillage(sc2, x, y - 8, 15) : algues(sc2, x, y + 4, .55, 0); } });
      if (A === 1) api.dire(dit('sable', e) + ' ' + indiceTxt, true);
      let progres = 0, trouve = false, tFin = 0, last = null;
      const R = A === 0 ? 34 : 26, ex = oeufP[0], ey = oeufP[1];
      const gratte = (x, y) => {
        const a = last || { x, y }; const n = Math.max(1, Math.ceil(dist(a.x, a.y, x, y) / 8));
        sc2.globalCompositeOperation = 'destination-out';
        for (let i = 1; i <= n; i++) { const px = a.x + (x - a.x) * i / n, py = a.y + (y - a.y) * i / n; sc2.beginPath(); sc2.arc(px, py, R, 0, 6.2832); sc2.fill(); }
        sc2.globalCompositeOperation = 'source-over'; last = { x, y };
      };
      const mesurer = () => {
        const d = sc2.getImageData((ex - 28) * K, (ey - 34) * K, 56 * K, 68 * K).data; let v = 0, n = 0;
        for (let i = 3; i < d.length; i += 40) { n++; if (d[i] < 60) v++; } return v / n;
      };
      let ch = 0;
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t);
          oeuf(c, ex, ey, 30, { froid: 1, fele: 1, rot: Math.sin(t * 25) * (trouve ? .04 : 0) });
          c.drawImage(sand, 0, 0, W, H);
          if (A === 0 && !trouve) { c.save(); c.globalAlpha = .5 + Math.sin(t * 4) * .4; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(ex, ey - 6, 34 + Math.sin(t * 4) * 4, 0, 6.2832); c.stroke(); c.restore(); }
          ch += dt; if (!trouve && ch > .15) { ch = 0; progres = mesurer(); this.prog = Math.min(1, progres / (A === 0 ? .3 : .5)); if (progres >= (A === 0 ? .3 : .5)) { trouve = true; this.prog = 1; api.dire(dit('sableFin', e)); tFin = t; } }
          if (trouve) { for (let i = 0; i < 3; i++) coeur(c, ex - 20 + i * 20, ey - 50 - ((t * 30 + i * 12) % 30), 7, .8); if (!this.termine) api.fin(null); }
        },
        down(x, y) { last = null; gratte(x, y); },
        move(x, y, bas) {
          if (!bas) return; gratte(x, y);
          if (A === 2 && !trouve) { const d = dist(x, y, ex, ey); api.indice(d < 55 ? 'Très chaud !' : d < 110 ? 'Chaud !' : d < 180 ? 'Tiède…' : 'Froid…'); }
        },
        up() { last = null; },
      };
    },

    rechauffer() {
      const A = lvl(e); api.dire(dit('rechauffer', e));
      const ex = 180, ey = 320; let chal = 0, phase = 0, ax = 70, ay = 385, tire = false, couvert = 0, p0 = null, ptr = null;
      if (A === 2) { api.stat('chaud', 10); }
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t);
          if (phase === 0 && A > 0 && chal > 0) chal = Math.max(0, chal - dt * (A === 1 ? .03 : .07));
          const froid = 1 - Math.min(1, chal), tr = froid * Math.sin(t * 30) * .03;
          oeuf(c, ex, ey, 52, { froid, chaud: chal, fele: phase === 0 ? 1 : 1, rot: tr });
          if (phase === 1) {
            algues(c, ex, ey + 40, 1.7 * (couvert > 0 ? 1 : 0), t); if (couvert === 0) { /* rien */ }
          }
          if (phase === 0) { c.save(); c.globalAlpha = .5; c.strokeStyle = '#fff'; c.lineWidth = 3; c.setLineDash([6, 6]); c.beginPath(); c.arc(ex, ey, 62, 0, 6.2832); c.stroke(); c.restore();
            if (chal > .2) for (let i = 0; i < 3; i++) { c.globalAlpha = .5; c.strokeStyle = '#ffb27a'; c.lineWidth = 3; c.beginPath(); const xx = ex - 24 + i * 24, yy = ey - 70 - ((t * 25 + i * 15) % 26); c.moveTo(xx, yy); c.quadraticCurveTo(xx + 6, yy - 8, xx, yy - 16); c.stroke(); c.globalAlpha = 1; } }
          if (phase === 1 && !tire && couvert === 0) algues(c, ax, ay, 1.2, t);
          if (phase === 1 && couvert === 1) { for (let i = 0; i < 4; i++) coeur(c, ex - 30 + i * 20, ey - 80 - ((t * 25 + i * 9) % 25), 7, .8); }
          this.prog = phase === 0 ? chal * .6 : .6 + .4 * couvert;
          if (A === 2) api.stat('chaud', phase === 0 ? chal * 100 : 100);
        },
        down(x, y) { p0 = { x, y }; ptr = { x, y }; if (phase === 1 && couvert === 0 && dist(x, y, ax, ay) < (A === 0 ? 90 : 60)) tire = true; },
        move(x, y, bas) {
          if (!bas) return;
          if (phase === 0) { if (p0 && dist(x, y, ex, ey) < 75) { const d = dist(x, y, p0.x, p0.y); chal = Math.min(1, chal + d * (A === 0 ? .0042 : .0022)); if (chal >= 1) { phase = 1; api.dire(dit('algues', e)); } } p0 = { x, y }; }
          else if (tire) { ax = x; ay = y; if (dist(x, y, ex, ey) < (A === 0 ? 100 : 62)) { couvert = 1; tire = false; this.prog = 1; api.fin('Il est au chaud ! Bravo !'); } }
        },
        up(x, y) { p0 = null; if (tire) { tire = false; if (dist(x, y, ex, ey) < (A === 0 ? 120 : 70)) { couvert = 1; api.fin('Il est au chaud ! Bravo !'); } } },
      };
    },

    nid() {
      const A = lvl(e); api.dire(dit('nid', e));
      let ox = 100, oy = 355, pris = false, dedans = false, nx = 260, vent = 0, tt = 0;
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t); tt = t;
          const nidX = A === 2 ? 260 + Math.sin(t * .9) * 36 : 260; nx = nidX;
          nid(c, nidX, 372, 1.1, false);
          let x = ox, y = oy; if (dedans) { x = nidX; y = 346; }
          else if (A === 2 && !pris) x += Math.sin(t * 5) * 1.2;
          oeuf(c, x, y + (pris ? -8 : 0), 40, { chaud: .6, fele: 1, rot: pris ? Math.sin(t * 10) * .08 : 0 });
          nid(c, nidX, 372, 1.1, true);
          if (!pris && !dedans) { c.save(); c.globalAlpha = .6; c.strokeStyle = '#fff'; c.lineWidth = 4; c.setLineDash([8, 8]); c.beginPath(); c.moveTo(ox + 40, oy); c.lineTo(nidX - 40, 360); c.stroke(); c.restore(); }
          if (dedans) for (let i = 0; i < 3; i++) coeur(c, nidX - 20 + i * 20, 300 - ((t * 25 + i * 9) % 25), 7, .8);
          this.prog = dedans ? 1 : 0;
        },
        down(x, y) { if (!dedans && dist(x, y, ox, oy) < 60) pris = true; },
        move(x, y, bas) { if (pris && bas) { ox = clamp(x, 40, W - 40); oy = clamp(y, 260, 410); } },
        up(x, y) { if (!pris) return; pris = false; if (dist(ox, oy, nx, 360) < (A === 0 ? 130 : A === 1 ? 80 : 60)) { dedans = true; api.fin('Voilà un bon nid. Il est bien installé !'); } },
      };
    },

    parler() {
      const A = lvl(e); api.dire(dit('parler', e));
      const MOTS = ['Courage, petit !', 'Tu es au chaud.', 'Je suis là.', 'Tu es fort.', 'Viens, on t\'attend !'];
      let pts = 0, n = 0, tap = 0, bulle = '', tb = 0;
      const periode = A === 1 ? 1.5 : 1.2, besoin = A === 0 ? 3 : 5;
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t);
          nid(c, 180, 372, 1.5, false);
          const sec = Math.sin(t * 12) * (t - tap < .5 ? .1 : .015);
          oeuf(c, 180, 328, 46, { chaud: .6, fele: 1, rot: sec });
          nid(c, 180, 372, 1.5, true);
          if (A > 0 && pts < besoin) { const u = (t % periode) / periode, r = 46 + (1 - u) * 90; c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 5; c.beginPath(); c.arc(180, 328, r, 0, 6.2832); c.stroke(); c.strokeStyle = 'rgba(246,162,26,.9)'; c.lineWidth = 3; c.beginPath(); c.arc(180, 328, 52, 0, 6.2832); c.stroke(); this.u = u; }
          if (A === 0 && pts < besoin) { c.save(); c.globalAlpha = .5 + Math.sin(t * 5) * .4; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(180, 328, 58, 0, 6.2832); c.stroke(); c.restore(); }
          if (t - tb < 1.6 && bulle) { c.font = '22px "Changa One", sans-serif'; c.textAlign = 'center'; const w = c.measureText(bulle).width + 24; c.fillStyle = '#fff'; c.strokeStyle = '#8fd0f0'; c.lineWidth = 3; c.beginPath(); c.roundRect ? c.roundRect(180 - w / 2, 220, w, 38, 18) : c.rect(180 - w / 2, 220, w, 38); c.fill(); c.stroke(); c.fillStyle = '#17407e'; c.fillText(bulle, 180, 246); c.textAlign = 'left'; }
          this.prog = pts / besoin;
        },
        down(x, y, ) {
          if (this.termine || dist(x, y, 180, 328) > 90) return;
          const t = performance.now() / 1000; tap = (this.now || 0);
          let bon = true;
          if (A > 0) { const u = this.u || 0, r = 46 + (1 - u) * 90, tol = A === 1 ? 24 : 14; bon = Math.abs(r - 52) < tol; }
          pts += bon ? 1 : .4; bulle = MOTS[n % MOTS.length]; n++; tb = this.now || 0;
          api.dire(bon ? bulle : 'Presque ! Réessaie quand le rond arrive.', false); M().parler(bulle);
          if (pts >= besoin - 0.01) { pts = besoin; api.fin('Il t\'a entendu ! Il bouge de plus en plus.'); }
        },
        get now() { return performance.now() / 1000; },
      };
    },

    eclosion() {
      const A = lvl(e); api.dire(dit('eclosion', e));
      const besoin = A === 0 ? 3 : 5; let k = 0, u = 0, tt = 0, sorti = false, secoue = 0;
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t); tt = t;
          nid(c, 180, 372, 1.5, false);
          if (!sorti) { oeuf(c, 180, 328, 46, { chaud: .5, fele: Math.min(1, .3 + k / besoin), rot: Math.sin(t * 20) * .03 * (1 + secoue) }); secoue = Math.max(0, secoue - dt * 3); }
          else { u = Math.min(1, u + dt / 1.4); const pt = Math.min(1, u * 1.2); coquille(c, 180, 350, 44, u); poussin(c, 180, 350 - 10 + (1 - pt) * 30, .35 + .65 * pt, t, { heureux: u > .8, ph: 0 }); }
          nid(c, 180, 372, 1.5, true);
          if (sorti && u >= 1) { for (let i = 0; i < 6; i++) coeur(c, 120 + i * 24, 240 - ((t * 30 + i * 11) % 40), 8, .85); if (!this.termine) { api.fin('eclos'); } }
          this.prog = sorti ? 1 : k / besoin;
        },
        down(x, y) {
          if (sorti || dist(x, y, 180, 328) > 90) return; k++; secoue = 1; M().parler(k < besoin ? 'Tac !' : '');
          if (k >= besoin) { sorti = true; api.dire(''); }
        },
      };
    },

    nourrir() {
      const A = lvl(e); api.dire(dit('nourrir', e));
      const besoin = A === 0 ? 3 : A === 1 ? 5 : 100; let mange = 0, bouche = 0, vol = [];
      const nb = A === 0 ? 3 : 4, poissons = [];
      for (let i = 0; i < nb; i++) poissons.push({ x: rnd(60, 300), y: 195 + i * (A === 0 ? 20 : 15), v: (i % 2 ? -1 : 1) * (A === 0 ? 22 : A === 1 ? 55 : 85), ph: rnd(0, 6) });
      if (A === 2) api.stat('faim', 25);
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t);
          if (A === 2 && !this.termine) { api.stat('faim', e.faim - dt * 4); }
          poissons.forEach((p) => { p.x += p.v * dt; if (p.x < 30) { p.x = 30; p.v = Math.abs(p.v); } if (p.x > W - 30) { p.x = W - 30; p.v = -Math.abs(p.v); } const s = A === 0 ? 1.1 : .8; poisson(c, p.x, p.y + Math.sin(t * 2 + p.ph) * 4, s, t + p.ph, p.v < 0); });
          bouche = Math.max(0, bouche - dt);
          poussin(c, 180, 368, 1.35, t, { bouche: bouche > 0, ph: 0 });
          vol = vol.filter((f) => { f.u += dt * 2; const u = Math.min(1, f.u); poisson(c, f.x + (205 - f.x) * u, f.y + (350 - f.y) * u - Math.sin(u * Math.PI) * 60, .7, t * 3, f.x < 205); if (u >= 1) { mange++; bouche = .5; if (A === 2) api.stat('faim', e.faim + 20); coeur(c, 180, 300, 8, 1); return false; } return true; });
          const val = A === 2 ? e.faim : mange; this.prog = A === 2 ? e.faim / 100 : mange / besoin;
          if (!this.termine && ((A < 2 && mange >= besoin) || (A === 2 && e.faim >= 99))) api.fin('nourrirFin');
        },
        down(x, y) {
          if (this.termine) return;
          const r = A === 0 ? 55 : 40;
          for (const p of poissons) if (dist(x, y, p.x, p.y) < r) { vol.push({ x: p.x, y: p.y, u: 0 }); p.x = rnd(40, 320); p.v = (Math.random() < .5 ? -1 : 1) * Math.abs(p.v); break; }
        },
      };
    },

    caresser() {
      const A = lvl(e); api.dire(dit('caresser', e));
      const cxp = 180, cyp = 335, besoin = A === 0 ? 1 : A === 1 ? 2 : 3; let ang = null, total = 0, coeurs = [], longueur = 0;
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t);
          const h = this.prog > .15;
          poussin(c, cxp, cyp + 20, 1.9, t, { heureux: h, ph: 0 });
          coeurs = coeurs.filter((q) => { q.a -= dt * .8; q.y -= dt * 30; coeur(c, q.x, q.y, 9, Math.max(0, q.a)); return q.a > 0; });
          if (A > 0 && this.prog < 1) { c.save(); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4; c.setLineDash([8, 8]); c.beginPath(); c.arc(cxp, cyp - 20, 70, 0, 6.2832); c.stroke(); c.restore(); }
          this.prog = A === 0 ? longueur / 700 : total / (6.2832 * besoin);
          if (!this.termine && this.prog >= 1) api.fin('caresserFin');
        },
        down(x, y) { ang = Math.atan2(y - (cyp - 20), x - cxp); },
        move(x, y, bas) {
          if (!bas || this.termine) return;
          const d = dist(x, y, cxp, cyp - 20);
          if (A === 0) { if (d < 130) { longueur += 8; if (Math.random() < .4) coeurs.push({ x: x + rnd(-10, 10), y: y - 10, a: 1 }); } return; }
          if (d > 25 && d < 130) { const a = Math.atan2(y - (cyp - 20), x - cxp); if (ang != null) { let da = a - ang; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832; total += Math.abs(da); if (Math.random() < .3) coeurs.push({ x: x + rnd(-10, 10), y: y - 10, a: 1 }); } ang = a; }
        },
      };
    },

    ombre() {
      const A = lvl(e); api.dire(dit('ombre', e));
      let px = 80, py = 350, pris = false, dans = 0, tpar = 0;
      if (A === 2) api.stat('chaud', 85);
      const ombreX = (t) => A === 0 ? 270 : 270 + Math.sin(t * .8) * 34;
      const besoin = A === 0 ? 0 : A === 1 ? 1.5 : 2.5;
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t); tpar = t;
          const ox = ombreX(t);
          ell(c, ox, 392, 78, 20, 'rgba(30,50,90,.28)');
          const ds = Math.abs(px - ox) < 62 && py > 330;
          if (!pris && ds) dans += dt; else if (!ds) dans = Math.max(0, dans - dt);
          const soleil = !ds;
          if (soleil && !this.termine) { c.fillStyle = 'rgba(255,200,80,.18)'; c.fillRect(0, 0, W, H); }
          poussin(c, px, py + 20, 1.1, t, { heureux: ds && !pris, ph: 0, flip: false });
          parasol(c, ox, 320, 1);
          if (A === 2) { api.stat('chaud', e.chaud + (soleil ? 9 : -16) * dt); }
          if (soleil && !pris) { c.fillStyle = '#e8516a'; c.font = '20px "Changa One", sans-serif'; c.fillText('Il fait chaud !', px - 50, py - 55); }
          this.prog = A === 0 ? (ds ? 1 : 0) : A === 1 ? dans / besoin : Math.min(1, (85 - e.chaud) / 55) * .5 + Math.min(1, dans / besoin) * .5;
          if (!this.termine && !pris && ds && (A === 0 || (A === 1 && dans >= besoin) || (A === 2 && dans >= besoin && e.chaud < 35))) api.fin('ombreFin');
        },
        down(x, y) { if (dist(x, y, px, py) < (A === 0 ? 80 : 60)) pris = true; },
        move(x, y, bas) { if (pris && bas) { px = clamp(x, 30, W - 30); py = clamp(y, 310, 400); } },
        up(x, y) { if (!pris) return; pris = false; if (A === 0 && py > 300 && Math.abs(px - 270) < 150) { px = 270; py = 360; } },
      };
    },

    jouer() {
      const A = lvl(e); api.dire(dit('jouer', e));
      const besoin = A === 0 ? 3 : A === 1 ? 6 : 8; let n = 0, b = { x: 180, y: 250, vx: A === 0 ? 20 : A === 1 ? 90 : 150, vy: A === 0 ? 0 : -50 }, ef = 0, tt = 0;
      return {
        prog: 0,
        draw(c, t, dt) {
          fond(c, t); tt = t;
          if (A === 0) { b.x = 180 + Math.sin(t * .8) * 110; b.y = 270 + Math.sin(t * 1.3) * 25; }
          else { b.vy += 260 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < 30 || b.x > W - 30) b.vx *= -1; b.x = clamp(b.x, 30, W - 30); if (b.y > 360) { b.y = 360; b.vy = -Math.abs(b.vy) * .9 - (A === 1 ? 140 : 190); } if (b.y < 200) { b.y = 200; b.vy = 40; } }
          const r = A === 0 ? 34 : A === 1 ? 26 : Math.max(18, 26 - n);
          ef = Math.max(0, ef - dt);
          poussin(c, 180, 380, 1.2, t, { flip: b.x < 180, heureux: ef > 0, ph: 0 });
          ell(c, b.x, 398, r * .9, r * .2, 'rgba(60,40,10,.2)');
          ballon(c, b.x, b.y, r, t);
          this.r = r; this.prog = n / besoin;
          if (!this.termine && n >= besoin) api.fin('jouerFin');
        },
        down(x, y) { if (this.termine) return; if (dist(x, y, b.x, b.y) < (this.r || 30) + 16) { n++; ef = .6; b.vy = -(A === 0 ? 0 : 230); b.vx = (b.x < 180 ? 1 : -1) * Math.abs(b.vx) * (Math.random() < .5 ? 1 : -1); } },
      };
    },

    voler() {
      const A = lvl(e); api.dire(dit('voler', e));
      let phase = 0, elan = 0, pret = false, tapT = -9, aile = 0, gustAt = 3, gust = 0, alt = 0, vy = 0, distM = 0, vitesse = 0, hmax = 0, obst = [], nuage = 0, ecoute = false, hint = false;
      const objectif = A === 0 ? 60 : A === 1 ? 120 : 200, X = 120, SOL = 340;
      const pas = A === 0 ? .17 : A === 1 ? .1 : .07;
      if (A === 2) api.stat('energie', 0);
      const html = lectureOk() ? '<button class="bouton orange" id="mj-micro" type="button">Encourager à la voix</button><p class="petit" id="mj-micro-note" style="flex:1 1 100%;text-align:center">Pour encourager le petit, ton téléphone mesure seulement la force de ta voix. Rien n\'est enregistré, rien n\'est envoyé.</p>' : '';
      api.actions(html);
      const bm = $('#mj-micro', racine);
      if (bm) bm.onclick = async () => { if (await demarrerMicro()) { ecoute = true; bm.textContent = 'Je t\'écoute : crie « Courage ! »'; bm.disabled = true; } else { $('#mj-micro-note', racine).textContent = 'Le micro n\'est pas autorisé. Tu peux aider le petit en tapant sur l\'écran.'; } };
      const flap = (force) => { aile = 1; tapT = performance.now() / 1000; };
      return {
        prog: 0,
        draw(c, t, dt) {
          const niv = ecoute ? niveauMicro() : 0;
          if (phase === 0) {
            fond(c, t);
            if (A > 0) { gust -= dt; gustAt -= dt; if (gustAt <= 0) { gust = 1.6; gustAt = rnd(3.5, 6); } if (A === 2 && elan < .9) elan = Math.max(0, elan - dt * .03); }
            elan = Math.min(1, elan + niv * dt * .35 * (A === 0 ? 1.6 : 1)); if (elan >= 1) pret = true;
            aile = Math.max(0, aile - dt * 4);
            const h = elan * 26 + Math.abs(Math.sin(t * 4)) * 4 * (aile > 0 ? 1 : 0);
            jeune(c, X + 30, 330 - h, 1.3, t, { aile: Math.sin(t * 22) * (.15 + aile * .7) , vol: false });
            if (gust > 0) { c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 4; c.lineCap = 'round'; for (let i = 0; i < 4; i++) { const yy = 230 + i * 30, xx = ((t * 260 + i * 70) % (W + 120)) - 60; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx - 46, yy); c.stroke(); } c.fillStyle = '#3b6fb0'; c.font = '20px "Changa One", sans-serif'; c.fillText('Du vent ! Attends un peu…', 80, 215); }
            this.prog = elan;
            if (A === 2) api.stat('energie', elan * 100);
            if (niv > .15 && !hint) { hint = true; }
            if (ecoute) { c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(250, 395, 96, 14); c.fillStyle = '#e8516a'; c.fillRect(250, 395, 96 * niv, 14); c.fillStyle = '#17407e'; c.font = '13px "Open Sans", sans-serif'; c.fillText('Ta voix', 252, 390); }
            if (elan >= 1 || pret) { phase = 1; alt = 20; vy = 120; api.actions(''); api.dire(dit('vol', e)); arreterMicro(); ecoute = false; }
          } else if (phase === 1) {
            c.fillStyle = lg(c, 0, 0, 0, H, ['#7ec6ee', '#bfe7fb', '#eaf7fd']); c.fillRect(0, 0, W, H);
            c.fillStyle = lg(c, 0, 380, 0, H, ['#4a97d4', '#2a66ad']); c.fillRect(0, 380, W, 60);
            c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.beginPath(); for (let x = 0; x <= W; x += 12) c.lineTo(x, 392 + i * 14 + Math.sin(x / 20 - distM * .4 + i) * 2.5); c.stroke(); }
            nuage += (vitesse || 12) * dt * 6; [[60, 90], [220, 140], [320, 60], [150, 230]].forEach(([x, y], i) => { const xx = ((x - nuage * (.4 + i * .1)) % 460 + 460) % 460 - 50; ell(c, xx, y, 30, 11, 'rgba(255,255,255,.85)'); ell(c, xx + 14, y - 7, 18, 10, 'rgba(255,255,255,.85)'); });
            vitesse = Math.min(14, (vitesse || 6) + dt * 3);
            const grav = A === 0 ? 0 : A === 1 ? 200 : 320;
            if (A === 0) { alt += (110 - alt) * dt * .8; vy = 0; } else { vy -= grav * dt; vy += niv * 500 * dt; alt += vy * dt; }
            if (alt < 0) { alt = 0; vy = Math.max(vy, 60); } if (alt > 330) { alt = 330; vy = Math.min(vy, 0); }
            if (A === 1) { gustAt -= dt; if (gustAt <= 0) { gust = 1.2; gustAt = rnd(3, 5); } if (gust > 0) { gust -= dt; vy -= 160 * dt; c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 4; for (let i = 0; i < 3; i++) { const yy = 120 + i * 40, xx = ((t * 300 + i * 90) % (W + 100)) - 50; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx - 40, yy); c.stroke(); } } }
            if (A === 2) { nuage2(c, dt, t); }
            const vole = A === 0 || alt > 14; if (vole) distM += vitesse * dt; else vitesse = Math.max(6, vitesse - dt * 6); hmax = Math.max(hmax, alt / 8);
            const y = SOL - alt + 20;
            aile = Math.max(0, aile - dt * 3);
            jeune(c, X + 40, y, 1.2, t, { aile: Math.sin(t * 14) * .5 + aile * .3, vol: true, rot: clamp(-vy / 700, -.4, .4) });
            this.prog = distM / objectif;
            c.fillStyle = '#17407e'; c.font = '16px "Changa One", sans-serif'; c.fillText('Distance : ' + Math.round(distM) + ' m', 10, 428); c.fillText('Hauteur : ' + Math.round(alt / 8) + ' m', 200, 428); if (!vole) { c.fillStyle = '#c02b0a'; c.font = '20px "Changa One", sans-serif'; c.textAlign = 'center'; c.fillText('Tape pour le faire remonter !', W / 2, 250); c.textAlign = 'left'; }
            if (distM >= objectif && !this.termine) {
              const r = e.record = e.record || { dist: 0, haut: 0 }; r.dist = Math.max(r.dist, Math.round(distM)); r.haut = Math.max(r.haut, Math.round(hmax)); sauver();
              api.fin(DITS.voleFin[A] + (A === 2 ? ' Record de distance : ' + r.dist + ' m. Record de hauteur : ' + r.haut + ' m.' : ''));
            }
          }
          function nuage2(c, dt, t) {
            if (Math.random() < dt * .5 && obst.length < 3) obst.push({ x: W + 40, y: rnd(90, 300) });
            obst = obst.filter((o) => { o.x -= vitesse * 22 * dt; ell(c, o.x, o.y, 34, 16, 'rgba(70,80,110,.9)'); ell(c, o.x + 14, o.y - 8, 20, 12, 'rgba(70,80,110,.9)'); if (Math.abs(o.x - (X + 40)) < 30 && Math.abs(o.y - (SOL - alt + 20)) < 24) { vitesse = Math.max(4, vitesse - 6); vy -= 90; o.x = -99; } return o.x > -60; });
          }
        },
        lire() { return { phase, distM, alt, elan, objectif }; },
        down() {
          if (this.termine) return;
          flap();
          if (phase === 0) { const k = gust > 0 ? .3 : 1; elan = Math.min(1, elan + pas * k); if (elan >= 1) pret = true; }
          else if (A === 0) alt = Math.min(330, alt + 45); else vy = 190;
        },
      };
    },
  };
  function sceneAttente() {
    const jeuneOK = e.etape >= 9, vu = e.etape >= 5;
    let tap = 0, bulle = ['Cui cui !', 'Il dort bien.', (quandReprendre(e) === 'demain' ? 'À demain !' : 'À bientôt !')], n = 0, tb = -9;
    return {
      draw(c, t, dt) {
        fond(c, t);
        nid(c, 180, 380, 1.5, false);
        if (e.etape < 5) oeuf(c, 180, 336, 46, { chaud: .7, fele: 1, rot: Math.sin(t * 2) * .02 });
        else if (!jeuneOK) poussin(c, 180, 350, 1.3, t, { dort: true, ph: 0 });
        else jeune(c, 180, 345, 1.1, t, { dort: true, aile: 0 });
        nid(c, 180, 380, 1.5, true);
        if (t - tb < 1.4) { c.font = '22px "Changa One", sans-serif'; c.textAlign = 'center'; c.fillStyle = '#17407e'; c.fillText(bulle[n % 3], 180, 250 - (t - tb) * 20); c.textAlign = 'left'; }
        c.fillStyle = '#17407e'; c.font = '30px "Changa One", sans-serif'; const z = (t * 1.5) % 3; c.globalAlpha = .7; c.fillText('z', 230 + z * 8, 300 - z * 14); c.globalAlpha = 1;
      },
      down() { n++; tb = performance.now() / 1000 - 0; tb = (tb); },
      sansMere: false,
    };
  }
  function sceneFinale(deja) {
    let t0 = null;
    return {
      sansMere: true,
      draw(c, t, dt) {
        if (t0 == null) t0 = t; const u = clamp((t - t0) / (deja ? 1 : 9), 0, 1), v = deja ? 1 : u;
        fond(c, t, { soir: true });
        if (!deja || true) {
          const x1 = 90 + v * 250, y1 = 290 - v * 170 - Math.sin(v * 6) * 8, x2 = 40 + v * 280, y2 = 350 - v * 210 - Math.sin(v * 6 + 1) * 8;
          const s1 = .19 * (1 - v * .45), s2 = .17 * (1 - v * .4);
          if (deja) { mere(c, t, 110, 140, .22); jeune(c, 250, 330, 1.2, t, { aile: .05 }); coeur(c, 180, 220 + Math.sin(t * 2) * 4, 12, .9); }
          else { mere(c, t, x1, y1, s1 * 1.5); jeune(c, x2, y2, .75 * (1 - v * .45), t, { vol: true, aile: Math.sin(t * 12) * .5, rot: -.2 }); }
        }
        if (!deja && u >= 1 && !this.termine) { this.termine = true; api.dire('Merci ' + (e.prenom || 'petit sauveur') + ' ! Grâce à toi, mon petit vole vers l\'océan. Je ne t\'oublierai jamais.'); e.fin = true; sauver(); setTimeout(() => { e.etape = ETAPES.length; sauver(); souvenirBoutons(); }, 200); }
      },
    };
  }
  SCENES.final = function () {
    api.dire('Ça y est : c\'est le grand jour. Le petit est prêt à partir vers l\'océan avec moi. Regarde.', false);
    M().parler('Ça y est : c\'est le grand jour. Le petit est prêt à partir vers l\'océan avec moi.');
    return sceneFinale(false);
  };

  // ---------- écrans : choix, création, carnet, souvenir ----------
  function ecranAccueil() {
    nettoyer();
    if (!S.enfants.length) return ecranNouveau();
    const L = S.enfants.map((x) => `<div class="enfant carte"><a class="bouton orange" href="#mouette/jeu/${x.id}">${echap(x.prenom || 'Un enfant')} <small>jour ${jourNum(x)} sur ${x.jours}</small></a></div>`).join('');
    racine.innerHTML = `<div class="mj"><h1>Sauve le petit de la mouette</h1>
      <div class="carte"><img src="mouette/mouette.webp" alt="La mouette du camping" width="176" height="149" style="display:block;margin:0 auto;width:60%;height:auto"><p>Qui joue ? Choisis ton prénom.</p></div>
      ${L}
      <a class="bouton large gros" href="#mouette/nouveau">Un nouvel enfant</a>
      <a class="bouton large clair" href="#mouette/carnet">Carnet du soigneur</a>
      <a class="bouton large clair" href="#aujourdhui">Retour à l'accueil</a></div>`;
  }
  function ecranNouveau() {
    nettoyer(); let age = '6-8', jours = 7;
    racine.innerHTML = `<div class="mj"><h1>Sauve le petit de la mouette</h1>
      <div class="carte"><p><b>Pour un parent :</b> trois réglages, puis l'enfant joue.</p>
      <label for="mj-prenom">Prénom ou surnom (facultatif)</label><input type="text" id="mj-prenom" maxlength="20" autocomplete="off">
      <label>Âge de l'enfant</label><div class="age-choix" id="mj-age">${['3-5', '6-8', '9-12'].map((a) => `<button type="button" data-a="${a}" class="${a === age ? 'actif' : ''}">${a} ans</button>`).join('')}</div>
      <label>Jours de séjour qui restent</label><div class="jours"><button type="button" id="mj-moins" aria-label="Un jour de moins">-</button><output id="mj-jours" aria-live="polite">${jours}</output><button type="button" id="mj-plus" aria-label="Un jour de plus">+</button></div></div>
      <button class="bouton large orange gros" id="mj-go" type="button">Commencer</button>
      ${S.enfants.length ? '<a class="bouton large clair" href="#mouette">Retour</a>' : '<a class="bouton large clair" href="#aujourdhui">Retour à l\'accueil</a>'}</div>`;
    $('#mj-age').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; age = b.dataset.a; racine.querySelectorAll('#mj-age button').forEach((x) => x.classList.toggle('actif', x === b)); };
    const maj = () => { $('#mj-jours').textContent = jours; };
    $('#mj-moins').onclick = () => { jours = Math.max(1, jours - 1); maj(); }; $('#mj-plus').onclick = () => { jours = Math.min(21, jours + 1); maj(); };
    $('#mj-go').onclick = () => {
      const x = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), prenom: $('#mj-prenom').value.trim().slice(0, 20), age, jours, debut: aujourdhui(), etape: 0, bonus: 0, faim: 60, chaud: 60, energie: 60, record: { dist: 0, haut: 0 } };
      S.enfants.push(x); sauver(); location.hash = '#mouette/jeu/' + x.id;
    };
  }
  // Faits vérifiés sur les goélands (la « mouette » du camping est un grand oiseau de mer de cette famille)
  const FAITS = [
    ['Le goéland argenté pond en moyenne 3 œufs, verdâtres et tachetés de foncé.', 'oiseaux.net, fiche « Goéland argenté »'],
    ['Les parents couvent à tour de rôle : l\'incubation dure environ 4 semaines.', 'oiseaux.net, fiche « Goéland argenté » ; Muséum national d\'histoire naturelle (INPN), fiche « Goéland marin » : « quatre semaines »'],
    ['Les poussins sont nourris de poissons que les parents ont déjà avalés et qu\'ils leur rendent (régurgitation).', 'Muséum national d\'histoire naturelle (INPN), fiche « Goéland marin »'],
    ['Le goéland argenté peut voler vers 45 à 50 jours. Chez le goéland marin, l\'envol se fait entre 6 et 8 semaines.', 'oiseaux.net ; Muséum national d\'histoire naturelle (INPN)'],
    ['Les jeunes sont tout bruns, parsemés de petites taches plus foncées. Leur plumage d\'adulte demande 4 ans.', 'Muséum national d\'histoire naturelle (INPN) ; oiseaux.net'],
    ['Les goélands sont des oiseaux protégés en France : on ne les touche pas et on ne les dérange pas.', 'Fiche « Goélands » de la Ligue pour la protection des oiseaux (LPO), publiée par la DREAL Nouvelle-Aquitaine'],
    ['Les goélands mangent surtout du poisson, mais aussi des crustacés, des vers et des mollusques.', 'oiseaux.net, fiche « Goéland argenté »'],
  ];
  function ecranCarnet() {
    nettoyer();
    racine.innerHTML = `<div class="mj"><h1>Carnet du soigneur</h1>
      <div class="carte"><p>Ce que les spécialistes savent des goélands, ces grands oiseaux de mer qu'on appelle souvent des mouettes. Chaque fait a sa source.</p>
      <ul class="carnet">${FAITS.map((f) => `<li>${echap(f[0])}<br><span class="petit">Source : ${echap(f[1])}.</span></li>`).join('')}</ul></div>
      <a class="bouton large clair" href="#mouette">Retour au jeu</a></div>`;
  }
  async function dessinerSouvenir(canvas, x) {
    const w = 720, h = 900; canvas.width = w; canvas.height = h; const c = canvas.getContext('2d');
    try { await Promise.all([document.fonts.load('60px "Changa One"'), document.fonts.load('28px "Open Sans"')]); } catch (er) { /* polices de secours */ }
    c.fillStyle = lg(c, 0, 0, 0, 560, ['#8fd0f0', '#cdeefb', '#fdeccc']); c.fillRect(0, 0, w, h);
    c.save(); c.scale(2, 2); c.translate(0, -10); // soleil, mer, sable dans le repère 360 x 450
    c.fillStyle = rg(c, 290, 150, 80, 'rgba(255,214,120,.95)', 'rgba(255,214,120,0)'); c.fillRect(210, 70, 160, 160); ell(c, 290, 150, 22, 22, '#f6a21a');
    c.fillStyle = lg(c, 0, 250, 0, 330, ['#6cb6e6', '#3b86c9', '#2a66ad']); c.fillRect(0, 250, 360, 90);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.6; for (let i = 0; i < 5; i++) { c.beginPath(); for (let X = 0; X <= 360; X += 12) c.lineTo(X, 262 + i * 14 + Math.sin(X / 22 + i) * 2.5); c.stroke(); }
    c.fillStyle = lg(c, 0, 330, 0, 460, ['#f7e9c6', '#efd8a2', '#e2c283']); c.fillRect(0, 332, 360, 130);
    c.restore();
    const logo = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'images/camping/logo.png'; });
    c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2, 100, 74, 0, 6.2832); c.fill();
    if (logo) c.drawImage(logo, w / 2 - 66, 100 - 56, 132, 112);
    c.fillStyle = '#17407e'; c.textAlign = 'center';
    const nom = x.prenom ? x.prenom : 'Un enfant';
    c.font = '54px "Changa One", sans-serif'; c.fillText(nom + ' a sauvé', w / 2, 230); c.fillText('une mouette', w / 2, 290);
    c.font = '34px "Changa One", sans-serif'; c.fillStyle = '#1f4f9c'; c.fillText('au camping Amitié & Nature', w / 2, 340);
    // la mouette du logo et son petit
    c.save(); c.translate(230, 470); c.scale(.55, .55); c.translate(-352, -298); M().dessin(c, 0.5, .5); c.restore();
    c.save(); c.translate(0, 0); jeune(c, 470, 640, 2.0, 0, { aile: .25, vol: false }); c.restore();
    coeur(c, 360, 520, 26, .95);
    c.fillStyle = '#17407e'; c.font = '30px "Open Sans", sans-serif'; c.fillText(dateLongue(new Date()), w / 2, 800);
    c.fillStyle = '#f6a21a'; c.fillRect(0, h - 70, w, 70); c.fillStyle = '#17407e'; c.font = '32px "Changa One", sans-serif'; c.fillText('Camping Amitié & Nature', w / 2, h - 24);
  }
  async function ecranSouvenir(id) {
    nettoyer(); const x = enfant(id); if (!x) return ecranAccueil();
    racine.innerHTML = `<div class="mj"><h1>Ton souvenir</h1><canvas class="souvenir" id="mj-souv" role="img" aria-label="Souvenir : ${echap(x.prenom || 'Un enfant')} a sauvé une mouette au camping Amitié et Nature"></canvas>
      <div class="rangee-b"><button class="bouton orange" id="mj-enreg" type="button">Enregistrer l'image</button><button class="bouton" id="mj-part" type="button">Partager</button></div>
      <p class="petit" id="mj-souv-msg" role="status" style="text-align:center"></p>
      <a class="bouton large clair" href="#mouette">Retour</a></div>`;
    const cvs = $('#mj-souv'); await dessinerSouvenir(cvs, x);
    const blob = () => new Promise((ok) => cvs.toBlob(ok, 'image/png'));
    const msg = (t) => { $('#mj-souv-msg').textContent = t; };
    $('#mj-enreg').onclick = async () => {
      const b = await blob();
      if (window.AppCamping && window.AppCamping.partager) { const r = new FileReader(); r.onload = () => { try { window.AppCamping.partager(String(r.result).split(',')[1], 'image/png', 'souvenir-mouette.png', 'Souvenir du camping'); } catch (er) { /* rien */ } }; r.readAsDataURL(b); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'souvenir-mouette.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg('L\'image est enregistrée sur ton appareil.');
    };
    $('#mj-part').onclick = async () => {
      const b = await blob(); const f = new File([b], 'souvenir-mouette.png', { type: 'image/png' });
      try {
        if (window.AppCamping && window.AppCamping.partager) { $('#mj-enreg').click(); return; }
        if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Souvenir du camping Amitié & Nature' }); return; }
      } catch (er) { if (er && er.name === 'AbortError') return; }
      $('#mj-enreg').click(); msg('Ton appareil ne sait pas partager : l\'image est enregistrée, tu peux l\'envoyer ensuite.');
    };
  }

  // ---------- point d'entrée ----------
  function afficher(h) {
    racine = document.getElementById('ecran'); if (!racine) return;
    document.body.classList.remove('plein'); window.scrollTo(0, 0);
    const sub = h && h[0];
    document.body.classList.toggle('en-jeu', sub === 'jeu' && !!h[1]);
    if (sub === 'nouveau') return ecranNouveau();
    if (sub === 'carnet') return ecranCarnet();
    if (sub === 'jeu' && h[1]) return jouerEcran(h[1]);
    if (sub === 'souvenir' && h[1]) return ecranSouvenir(h[1]);
    ecranAccueil();
  }
  const bloc = () => `<a class="bloc-mouette" href="#mouette"><img src="mouette/mouette.webp" alt="" width="84" height="71"><span><b>Sauve le petit de la mouette</b><span>Un jeu pour les enfants : cherche, soigne et apprends à voler au petit.</span></span></a>`;
  window.addEventListener('hashchange', () => { if (!/^#mouette/.test(location.hash)) nettoyer(); });
  window.MouetteJeu = { afficher, nettoyer, blocAccueil: bloc, _etat: () => S, _scene: () => sc };
})();
