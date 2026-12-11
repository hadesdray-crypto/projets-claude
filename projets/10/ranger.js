// Ranger l'écran (personnel.html) : le personnel change l'ordre des cartes du « Point du jour » et des tuiles de son accueil.
//  - appui long sur une carte ou une tuile, ou bouton « Ranger l'écran » : mode Ranger ;
//  - on fait glisser (souris, doigt, stylet : événements pointeur) ou on utilise Monter / Descendre ;
//  - « Remettre l'ordre d'origine » ; « Terminé » pour sortir ; toucher une tuile ne l'ouvre pas pendant le mode.
// L'ordre est gardé par rôle dans le stockage local (clé « camping10_ordre »). Jamais chargé par l'appli des campeurs.
(function () {
  'use strict';
  const CLE = 'camping10_ordre';
  const DUREE_APPUI = 500;   // ms d'appui avant le mode Ranger
  const MARGE_DEFIL = 70;    // px du bord de l'écran où le défilement automatique démarre
  const CIBLES = '.groupes-gerant .vignette, .points .point';

  window.RangerModule = function (A) {
    const $ = A.$;
    let actif = false, ignorerJusque = 0, g = null, appui = null, raf = 0;
    const lire = () => { try { const o = JSON.parse(localStorage.getItem(CLE)); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
    const ecrire = (o) => { try { localStorage.setItem(CLE, JSON.stringify(o)); } catch (e) { /* mémoire pleine : l'ordre ne sera pas gardé */ } };
    const enAccueil = () => !!A.ecran.querySelector('.groupes-gerant') && /^#gerant\/?$/.test(location.hash || '#gerant');
    const idDe = (el) => el.getAttribute('href') || el.getAttribute('data-href') || '';
    const elements = (c) => Array.from(c.children).filter((e) => e.matches('.point, .vignette'));
    function zones() {
      const z = [], p = A.ecran.querySelector('.points'); if (p) z.push({ cle: 'points', el: p });
      A.ecran.querySelectorAll('.groupes-gerant .titre-groupe').forEach((h) => { const c = h.nextElementSibling; if (c && c.classList.contains('vignettes')) z.push({ cle: 'g:' + h.textContent.trim(), el: c }); });
      return z;
    }
    const nomDe = (el) => ((el.querySelector('.v-texte b') || el.querySelector('span') || el).textContent || '').trim();

    // ---------- ordre gardé ----------
    function appliquer() {
      const saved = lire()[A.role()]; if (!saved) return;
      zones().forEach(({ cle, el }) => {
        const l = saved[cle]; if (!Array.isArray(l)) return;
        const items = elements(el), rang = (e) => { const i = l.indexOf(idDe(e)); return i < 0 ? 1e6 + items.indexOf(e) : i; };
        items.slice().sort((a, b) => rang(a) - rang(b)).forEach((e) => el.appendChild(e));
      });
    }
    function sauver() {
      const o = lire(), r = A.role(), s = {};
      zones().forEach(({ cle, el }) => { s[cle] = elements(el).map(idDe); });
      o[r] = s; ecrire(o);
    }
    function remettre() {
      const o = lire(); delete o[A.role()]; ecrire(o);
      const y = window.scrollY; A.afficher(); window.scrollTo(0, y);
      dire('Ordre d\'origine remis.');
    }
    const dire = (t) => { const z = $('#rg-etat'); if (z) z.textContent = t; };

    // ---------- mode Ranger ----------
    function entrer() {
      if (actif || !enAccueil()) return;
      actif = true; preparer();
      const b = $('#rg-fini'); if (b && document.activeElement === document.body) b.focus({ preventScroll: true });
    }
    function sortir() {
      if (!actif) return; actif = false; arreterGlisse();
      A.ecran.classList.remove('mode-ranger');
      const b = $('#rg-barre'); if (b) b.remove();
      A.ecran.querySelectorAll('.rg-cible').forEach((e) => { e.classList.remove('rg-cible'); e.removeAttribute('data-rg-nom'); e.querySelectorAll('.rg-poignee, .rg-boutons').forEach((x) => x.remove()); });
      const o = $('#ranger-ouvrir'); if (o) o.focus({ preventScroll: true });
    }
    function preparer() {
      if (!actif || !enAccueil()) { actif = false; return; }
      A.ecran.classList.add('mode-ranger');
      if (!$('#rg-barre')) {
        const enc = document.querySelector('.entete'), haut = enc && getComputedStyle(enc).display !== 'none' ? enc.offsetHeight + 6 : 6;
        const barre = document.createElement('div'); barre.id = 'rg-barre'; barre.className = 'rg-barre'; barre.setAttribute('role', 'region'); barre.setAttribute('aria-label', 'Ranger l\'écran'); barre.style.top = haut + 'px';
        barre.innerHTML = `<p><b>Mode Ranger.</b> Glissez par la poignée, ou touchez Monter et Descendre.</p>
          <div class="rangee"><button class="bouton orange" id="rg-fini" type="button">Terminé</button><button class="bouton clair" id="rg-origine" type="button">Remettre l'ordre d'origine</button></div>
          <p class="petit" id="rg-etat" role="status" aria-live="polite"></p>`;
        const ou = A.ecran.querySelector('.barre-gerant'); if (ou) ou.after(barre); else A.ecran.insertBefore(barre, A.ecran.firstChild);
      }
      A.ecran.querySelectorAll(CIBLES).forEach((e) => {
        if (e.classList.contains('rg-cible')) return;
        const nom = nomDe(e); e.classList.add('rg-cible'); e.setAttribute('data-rg-nom', nom);
        e.insertAdjacentHTML('beforeend', `<span class="rg-poignee" aria-hidden="true" title="Glisser pour déplacer"><i></i><i></i><i></i></span>
          <span class="rg-boutons"><button class="rg-btn rg-haut" type="button" data-sens="-1" aria-label="Monter : ${nom.replace(/"/g, '&quot;')}">Monter</button><button class="rg-btn rg-bas" type="button" data-sens="1" aria-label="Descendre : ${nom.replace(/"/g, '&quot;')}">Descendre</button></span>`);
      });
      majBoutons();
    }
    function majBoutons() {
      zones().forEach(({ el }) => { const l = elements(el); l.forEach((e, i) => { const h = e.querySelector('.rg-haut'), b = e.querySelector('.rg-bas'); if (h) h.disabled = i === 0; if (b) b.disabled = i === l.length - 1; }); });
    }
    function deplacer(btn) {
      const el = btn.closest('.rg-cible'), c = el && el.parentElement; if (!c) return;
      const sens = Number(btn.dataset.sens), l = elements(c), i = l.indexOf(el), j = i + sens; if (j < 0 || j >= l.length) return;
      if (sens < 0) c.insertBefore(el, l[j]); else c.insertBefore(l[j], el);
      majBoutons(); sauver();
      const a = el.querySelector(sens < 0 ? '.rg-haut' : '.rg-bas'), b = el.querySelector(sens < 0 ? '.rg-bas' : '.rg-haut');
      (a && !a.disabled ? a : b).focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest' });
      dire(el.dataset.rgNom + ' : place ' + (j + 1) + ' sur ' + l.length + '.');
    }

    // ---------- glisser ----------
    const bloquer = (e) => { if (g && g.glisse && e.cancelable) e.preventDefault(); };
    function commencer(e, el, tout) {
      g = { el, pid: e.pointerId, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, r0: el.getBoundingClientRect(), glisse: false, type: e.pointerType };
      window.addEventListener('pointermove', surMouvement); window.addEventListener('pointerup', surFin); window.addEventListener('pointercancel', surFin);
      if (tout) demarrerGlisse();
    }
    function demarrerGlisse() {
      if (!g || g.glisse) return;
      g.glisse = true; g.r0 = g.el.getBoundingClientRect(); g.ox = g.x; g.oy = g.y;
      g.el.classList.add('rg-glisse'); document.body.classList.add('rg-en-glisse');
      window.addEventListener('touchmove', bloquer, { passive: false });
      document.documentElement.style.touchAction = 'none';
      raf = requestAnimationFrame(boucle);
      dire(g.el.dataset.rgNom + ' : déplacement en cours.');
    }
    function surMouvement(e) {
      if (!g || e.pointerId !== g.pid) return;
      g.x = e.clientX; g.y = e.clientY;
      if (!g.glisse && Math.hypot(g.x - g.ox, g.y - g.oy) > 6) demarrerGlisse();
      if (g.glisse) placer();
    }
    function surFin(e) {
      if (!g || e.pointerId !== g.pid) return;
      const etait = g.glisse; arreterGlisse();
      if (etait) { ignorerJusque = Date.now() + 400; sauver(); majBoutons(); }
    }
    function arreterGlisse() {
      cancelAnimationFrame(raf); raf = 0;
      window.removeEventListener('pointermove', surMouvement); window.removeEventListener('pointerup', surFin); window.removeEventListener('pointercancel', surFin);
      window.removeEventListener('touchmove', bloquer); document.documentElement.style.touchAction = '';
      if (g) {
        const el = g.el; el.style.transform = ''; el.classList.remove('rg-glisse');
        if (g.glisse) { const l = elements(el.parentElement); dire(el.dataset.rgNom + ' : place ' + (l.indexOf(el) + 1) + ' sur ' + l.length + '.'); }
      }
      document.body.classList.remove('rg-en-glisse'); g = null;
    }
    // la carte suit le doigt ; elle prend la place de la carte survolée
    function placer() {
      const el = g.el, c = el.parentElement;
      el.style.transform = 'none';
      let r = el.getBoundingClientRect();
      const cible = elements(c).find((s) => { if (s === el) return false; const q = s.getBoundingClientRect(); return g.x >= q.left && g.x <= q.right && g.y >= q.top && g.y <= q.bottom; });
      if (cible) {
        // la carte tenue prend la place de la carte survolée : ce sont les autres qui se décalent (la carte tenue ne quitte jamais la page, pour que le doigt la garde)
        const l = elements(c), i = l.indexOf(el), j = l.indexOf(cible);
        if (i < j) for (let k = i + 1; k <= j; k++) c.insertBefore(l[k], el);
        else for (let k = i - 1; k >= j; k--) c.insertBefore(l[k], el.nextSibling);
        r = el.getBoundingClientRect();
      }
      el.style.transform = 'translate(' + Math.round(g.r0.left + (g.x - g.ox) - r.left) + 'px,' + Math.round(g.r0.top + (g.y - g.oy) - r.top) + 'px) scale(1.03)';
    }
    function boucle() {
      if (!g || !g.glisse) return;
      const h = window.innerHeight, barre = document.getElementById('rg-barre'), ref = barre && barre.getBoundingClientRect().top <= 12 ? barre : document.querySelector('.entete') /* la barre ne compte que collée en haut de l'écran */, haut = (ref ? ref.getBoundingClientRect().bottom : 0) + MARGE_DEFIL;
      let v = 0;
      if (g.y < haut) v = -Math.ceil(Math.min(1, (haut - g.y) / MARGE_DEFIL) * 18);
      else if (g.y > h - MARGE_DEFIL) v = Math.ceil(Math.min(1, (g.y - (h - MARGE_DEFIL)) / MARGE_DEFIL) * 18);
      if (v) { const avant = window.scrollY; window.scrollBy(0, v); if (window.scrollY !== avant) placer(); }
      raf = requestAnimationFrame(boucle);
    }

    // ---------- appui long (hors mode Ranger) ----------
    function annulerAppui() {
      if (!appui) return; clearTimeout(appui.t);
      window.removeEventListener('pointermove', appui.m); window.removeEventListener('pointerup', annulerAppui); window.removeEventListener('pointercancel', annulerAppui);
      appui = null;
    }
    function appuiLong(e, el) {
      annulerAppui();
      const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId, type = e.pointerType;
      appui = {
        m: (ev) => { if (ev.pointerId === pid && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) annulerAppui(); },
        t: setTimeout(() => {
          const dernier = { pointerId: pid, clientX: x0, clientY: y0, pointerType: type };
          const hautAvant = el.getBoundingClientRect().top;
          annulerAppui(); entrer();
          // les cartes grandissent en mode Ranger : on recale le défilement pour que la carte tenue reste sous le doigt
          if (el.isConnected) { const d = el.getBoundingClientRect().top - hautAvant; if (d) window.scrollBy(0, d); }
          ignorerJusque = Date.now() + 900; // le relâchement qui suit ne doit rien ouvrir
          const cel = el.isConnected ? el : null;
          if (cel && cel.classList.contains('rg-cible')) commencer(dernier, cel, true);
        }, DUREE_APPUI),
      };
      window.addEventListener('pointermove', appui.m); window.addEventListener('pointerup', annulerAppui); window.addEventListener('pointercancel', annulerAppui);
    }

    // ---------- écouteurs : un seul jeu, sur la zone d'écran (ils ne s'accumulent pas) ----------
    // écouteur présent dès le début du geste : sans lui, le navigateur lance le défilement avant la fin de l'appui long et annule le glisser
    A.ecran.addEventListener('touchmove', bloquer, { passive: false });
    // écouteur présent dès le début du geste : sans lui, le navigateur lance le défilement avant la fin de l'appui long et annule le glisser
    window.addEventListener('touchmove', (e) => { if (g && g.glisse && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
    A.ecran.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = e.target.closest && e.target.closest(CIBLES); if (!el) return;
      if (actif) {
        if (e.target.closest('.rg-btn')) return;
        if (e.target.closest('.rg-poignee') || e.pointerType !== 'touch') { if (e.cancelable && e.pointerType !== 'touch') e.preventDefault(); commencer(e, el, false); }
        return;
      }
      if (enAccueil()) appuiLong(e, el);
    });
    A.ecran.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest && t.closest('#ranger-ouvrir')) { e.preventDefault(); entrer(); return; }
      if (t.closest && t.closest('#rg-fini')) { e.preventDefault(); sortir(); return; }
      if (t.closest && t.closest('#rg-origine')) { e.preventDefault(); remettre(); return; }
      if (!actif && Date.now() >= ignorerJusque) return;
      const cible = t.closest && (t.closest('.rg-cible') || t.closest(CIBLES)); if (!cible) return;
      const b = t.closest('.rg-btn'); if (b && actif) deplacer(b);
      e.preventDefault(); e.stopPropagation();
    }, true);
    A.ecran.addEventListener('dragstart', (e) => { if (actif || appui) e.preventDefault(); });
    A.ecran.addEventListener('contextmenu', (e) => { if ((actif || appui || Date.now() < ignorerJusque) && e.target.closest && e.target.closest(CIBLES)) e.preventDefault(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && actif && !g) sortir(); });

    return {
      // après le dessin de l'accueil : remet l'ordre gardé et, si le mode est ouvert, ses poignées
      apresDessin() { annulerAppui(); arreterGlisse(); appliquer(); if (actif) preparer(); else A.ecran.classList.remove('mode-ranger'); },
      // à chaque changement d'écran : le mode se ferme si on quitte l'accueil
      route(h) { if (!(h[0] === 'gerant' && !h[1])) { actif = false; annulerAppui(); arreterGlisse(); A.ecran.classList.remove('mode-ranger'); } },
      actif: () => actif,
    };
  };
})();
