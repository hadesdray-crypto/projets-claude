// Chasse au trésor (côté personnel) : créer, préparer et envoyer une chasse à une famille.
// Ce fichier n'est JAMAIS chargé par l'appli des campeurs. Les chasses sont dans etat.chasses (sur cet appareil).
(function () {
  'use strict';
  const O = window.ChasseOutils;
  window.ChassePersonnelModule = function (A) {
    const $ = A.$, echap = A.echap;
    const liste = () => (A.etat.chasses = A.etat.chasses || []);
    const STATUT = { prete: 'À envoyer', envoyee: 'Envoyée', trouvee: 'Trésor trouvé' };
    const fr = (j) => { const [a, m, d] = j.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };

    function accueil() {
      const l = liste().slice().reverse();
      A.page(A.barreGerant('Chasse au trésor') + `<div class="ch">
        <a class="bouton large orange" href="#gerant/chasse/nouvelle">Créer une chasse</a>
        ${l.length ? l.map((c) => `<div class="carte" data-c="${echap(c.id)}"><h2>${echap(c.nom)}</h2><p>${c.famille ? '<b>Pour :</b> ' + echap(c.famille) + '<br>' : ''}<b>Jour :</b> ${echap(fr(c.jour))}<br><b>Trésor :</b> ${echap(c.tresor)}<br><b>Niveau :</b> ${O.DIFFICULTES[c.diff][0]}</p>
          <div class="filtres">${Object.entries(STATUT).map(([k, t]) => `<button type="button" class="puce-filtre${c.statut === k ? ' actif' : ''}" data-s="${k}">${t}</button>`).join('')}</div>
          <div class="rangee"><a class="bouton orange" href="#gerant/chasse/envoyer/${echap(c.id)}">Envoyer</a><a class="bouton clair" href="#gerant/chasse/modifier/${echap(c.id)}">Modifier</a><button type="button" class="bouton clair" data-a="copie">Refaire pour une autre famille</button><button type="button" class="bouton clair" data-a="efface">Effacer</button></div></div>`).join('')
          : '<div class="carte"><p><b>Comment ça marche</b></p><p>1. Choisissez la famille, le trésor et le niveau.<br>2. Touchez la carte pour placer le départ, les étapes et le trésor.<br>3. Cachez le trésor au bon endroit.<br>4. Envoyez la chasse : la famille scanne le code ou reçoit un lien.</p></div>'}</div>`);
      A.brancherQuitter();
      A.ecran.querySelectorAll('[data-c]').forEach((z) => z.addEventListener('click', (ev) => {
        const c = liste().find((y) => y.id === z.dataset.c), s = ev.target.closest('[data-s]'), a = ev.target.closest('[data-a]'); if (!c) return;
        if (s) { c.statut = s.dataset.s; A.enregistrer(); accueil(); }
        if (a && a.dataset.a === 'copie') { const n = JSON.parse(JSON.stringify(c)); n.id = A.id() + A.id(); n.famille = ''; n.statut = 'prete'; n.jour = A.aujourdhui(); liste().push(n); A.enregistrer(); location.hash = '#gerant/chasse/modifier/' + n.id; }
        if (a && a.dataset.a === 'efface' && confirm('Effacer la chasse « ' + c.nom + ' » ?')) { A.etat.chasses = liste().filter((y) => y !== c); A.enregistrer(); accueil(); }
      }));
    }

    // repère le plus proche sur le plan, pour proposer un indice tout prêt
    function repere(l, p) {
      if (l === 'c' && window.PLAN) {
        const P = window.PLAN, L = P.bat.map((b) => [b[0].replace(/ \(.*|,.*/g, ''), b[3]]).concat(P.autres.map((a) => [a[0].replace(/,.*/, ''), a[2]]));
        const q = L.map((x) => [x[0], Math.hypot(x[1][0] - p[0], x[1][1] - p[1])]).sort((a, b) => a[1] - b[1])[0];
        if (q[1] < 16) return 'Cherche près de : ' + q[0] + '.';
        const e = P.emp.map((x) => [x[0], Math.hypot(x[3][0] - p[0], x[3][1] - p[1])]).sort((a, b) => a[1] - b[1])[0];
        return 'Cherche près de l\'emplacement ' + e[0] + '.';
      }
      return '';
    }
    // la mer recouvre-t-elle cet endroit à marée haute ?
    function sousLaMer(p) {
      const q = window.CARTE_MAREE && O.ligneHaute(); if (!q) return false;
      const r = q.concat([[-6000, q[q.length - 1][1]], [-6000, q[0][1]]]); let o = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) o = !o;
      return o;
    }
    const EXEMPLE = () => [[125.6, 199, 'Pars de l\'accueil.'], [133.4, 111, 'On y lance des boules, et un tout petit cochonnet.'], [139.9, 72, 'On y nage, même quand il pleut.'], [113.8, 46.4, 'Ici, les enfants grimpent et s\'amusent. Le trésor est caché tout près !']];

    async function editer(id) {
      await O.chargerPlan();
      if (!/^#gerant\/chasse\/(nouvelle|modifier)/.test(location.hash)) return;
      const ancien = id && liste().find((y) => y.id === id); if (id && !ancien) return accueil();
      const c = ancien ? JSON.parse(JSON.stringify(ancien)) : { id: A.id() + A.id(), nom: 'Le trésor de la mouette', famille: '', jour: A.aujourdhui(), tresor: O.TRESORS[0], diff: 'carte', lieu: 'c', ou: '', mot: '', points: [], statut: 'prete' };
      const familles = [...new Set((A.etat.demandes || []).filter((d) => d.statut !== 'refusée').map((d) => d.nom).concat((A.etat.arrivees || []).map((a) => a.nom)).filter(Boolean))];
      const chips = (nom, l, v) => `<div class="filtres" role="group">${l.map(([k, t]) => `<button type="button" class="puce-filtre${k === v ? ' actif' : ''}" data-${nom}="${echap(k)}">${echap(t)}</button>`).join('')}</div>`;
      const autre = !O.TRESORS.slice(0, 3).includes(c.tresor);
      A.page(A.barreGerant(ancien ? 'Modifier la chasse' : 'Créer une chasse') + `<form class="ch" id="f-ch">
        <div class="carte"><label for="c-nom">Nom de la chasse</label><input id="c-nom" maxlength="50" value="${echap(c.nom)}" required>
          <label for="c-fam">Famille ou personne (choisir ou écrire)</label><input id="c-fam" maxlength="50" list="c-l" value="${echap(c.famille)}" autocomplete="off" placeholder="Pour tout le monde si vide"><datalist id="c-l">${familles.map((f) => `<option value="${echap(f)}">`).join('')}</datalist>
          <label for="c-jour">Jour</label><input id="c-jour" type="date" value="${c.jour}" required>
          <b>Le trésor</b>${chips('tr', O.TRESORS.map((t) => [t, t]), autre ? O.TRESORS[3] : c.tresor)}<input id="c-tr" maxlength="50" aria-label="Quel trésor" placeholder="Quel trésor ?" value="${autre ? echap(c.tresor) : ''}"${autre ? '' : ' hidden'}>
          <b>Le niveau</b>${chips('df', Object.entries(O.DIFFICULTES).map(([k, d]) => [k, d[0]]), c.diff)}<p class="petit" id="c-df">${O.DIFFICULTES[c.diff][1]}</p></div>
        <div class="carte"><b>Où est-ce ?</b>${chips('li', [['c', 'Dans le camping'], ['p', 'Chemin et plage'], ['a', 'Ailleurs']], c.lieu)}
          <input id="c-ou" maxlength="70" aria-label="Nom du lieu" placeholder="Nom du lieu (parc, village…)" value="${echap(c.ou)}"${c.lieu === 'a' ? '' : ' hidden'}>
          <div id="c-carte"></div><div id="c-points"></div></div>
        <div class="carte"><label for="c-mot">Mot secret à écrire sur un papier, avec le trésor (facultatif)</label><input id="c-mot" maxlength="25" value="${echap(c.mot)}" autocomplete="off" placeholder="Exemple : mouette"><p class="petit">La famille tape ce mot pour prouver qu'elle a trouvé. Laissez vide pour les tout-petits.</p></div>
        <p id="c-err" class="ch-erreur" role="alert"></p><button class="bouton large orange" type="submit">Enregistrer et envoyer</button><a class="bouton large clair" href="#gerant/chasse">Annuler</a></form>`);
      A.brancherQuitter();
      const lire = () => { A.ecran.querySelectorAll('[data-i]').forEach((i) => { if (c.points[i.dataset.i]) c.points[i.dataset.i][2] = i.value; }); };
      const role = (i) => i === 0 ? 'Départ' : i === c.points.length - 1 && i > 0 ? 'Trésor' : 'Étape ' + i;
      function dessiner() {
        const m = c.lieu !== 'a';
        $('#c-carte').innerHTML = m ? `<p>Touchez la carte : d'abord le <b>départ</b>, puis les <b>étapes</b>. Le <b>dernier point</b> est le trésor.</p>${O.carte({ l: c.lieu, s: c.points }, { chemin: true, points: true, croix: true })}` : '<p>Sans carte : écrivez un indice pour chaque étape. Le dernier est celui du trésor.</p>';
        $('#c-points').innerHTML = `${c.points.map((p, i) => `<div class="ch-pt"><b>${role(i)}</b>${m && c.lieu === 'p' && sousLaMer(p) ? '<p class="ch-erreur">La mer recouvre cet endroit à marée haute : choisissez plus haut sur la plage.</p>' : ''}<textarea data-i="${i}" rows="2" maxlength="140" aria-label="Indice ${role(i)}" placeholder="${i === 0 ? 'D\'où part-on ?' : 'Indice pour trouver cet endroit'}">${echap(p[2])}</textarea><button type="button" class="bouton clair" data-x="${i}">Retirer</button></div>`).join('')}
          <div class="rangee">${m ? '' : '<button type="button" class="bouton" data-plus="1">Ajouter une étape</button>'}${c.lieu === 'c' && !c.points.length ? '<button type="button" class="bouton" data-ex="1">Remplir avec un exemple</button>' : ''}${c.points.length ? '<button type="button" class="bouton clair" data-vide="1">Tout effacer</button>' : ''}</div>`;
        const svg = $('#c-carte svg');
        if (svg) svg.addEventListener('click', (ev) => {
          if (c.points.length >= 8) { $('#c-err').textContent = 'Huit points au maximum.'; return; }
          const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); lire();
          const p = [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]; c.points.push([p[0], p[1], c.points.length ? repere(c.lieu, p) : c.lieu === 'c' ? repere('c', p).replace('Cherche près de', 'Pars de') : 'Pars du camping.']); dessiner();
        });
      }
      dessiner();
      $('#f-ch').addEventListener('click', (ev) => {
        const b = ev.target.closest('button[type=button]'); if (!b) return; const d = b.dataset;
        const actif = () => b.parentNode.querySelectorAll('.puce-filtre').forEach((x) => x.classList.toggle('actif', x === b));
        if (d.tr) { actif(); $('#c-tr').hidden = d.tr !== O.TRESORS[3]; c.tresor = d.tr; if (!$('#c-tr').hidden) $('#c-tr').focus(); }
        if (d.df) { actif(); c.diff = d.df; $('#c-df').textContent = O.DIFFICULTES[d.df][1]; }
        if (d.li && d.li !== c.lieu) { lire(); if (c.points.length && !confirm('Changer de lieu efface les points déjà placés. Continuer ?')) return; actif(); c.lieu = d.li; c.points = d.li === 'a' ? [[null, null, ''], [null, null, '']] : []; $('#c-ou').hidden = d.li !== 'a'; dessiner(); }
        if (d.x) { lire(); c.points.splice(Number(d.x), 1); dessiner(); }
        if (d.plus) { lire(); if (c.points.length < 8) c.points.push([null, null, '']); dessiner(); }
        if (d.ex) { c.points = EXEMPLE(); dessiner(); }
        if (d.vide) { c.points = []; dessiner(); }
      });
      $('#f-ch').onsubmit = (ev) => {
        ev.preventDefault(); lire(); const err = (t) => { $('#c-err').textContent = t; $('#c-err').scrollIntoView({ block: 'center' }); };
        c.nom = $('#c-nom').value.trim(); c.famille = $('#c-fam').value.trim(); c.jour = $('#c-jour').value; c.mot = $('#c-mot').value.trim(); c.ou = $('#c-ou').value.trim();
        if (!$('#c-tr').hidden) c.tresor = $('#c-tr').value.trim();
        c.points.forEach((p) => { p[2] = p[2].trim(); });
        if (!c.tresor) return err('Écrivez quel est le trésor.');
        if (c.points.length < 2) return err('Il faut au moins un départ et un trésor.');
        if (c.points.slice(1).some((p) => !p[2]) && (c.diff !== 'carte' || c.lieu === 'a')) return err('Il manque un indice.');
        if (c.lieu === 'p' && sousLaMer(c.points[c.points.length - 1])) return err('Le trésor serait sous l\'eau à marée haute. Déplacez-le plus haut sur la plage.');
        const i = liste().findIndex((y) => y.id === c.id); if (i >= 0) liste()[i] = c; else liste().push(c);
        A.enregistrer(); location.hash = '#gerant/chasse/envoyer/' + c.id;
      };
    }
    const lien = (c) => A.lienAppli() + '#chasse/r/' + O.coder({ i: c.id, n: c.nom, p: c.famille, d: c.diff, l: c.lieu, o: c.ou, t: c.tresor, j: c.jour, w: c.mot ? O.empreinte(c.mot) : '', s: c.points });
    function envoyer(id) {
      const c = liste().find((y) => y.id === id); if (!c) return accueil();
      const u = lien(c), txt = `${c.famille ? c.famille + ', une' : 'Une'} chasse au trésor vous attend au camping (${fr(c.jour)}) ! Ouvrez ce lien pour commencer :`;
      let qr = ''; try { qr = A.qrSvg(u); } catch (e) { qr = ''; }
      A.page(A.barreGerant('Envoyer la chasse') + `<div class="ch"><div class="carte qr-accueil"><p class="grand-texte">${echap(c.nom)}</p><p>${c.famille ? 'Pour ' + echap(c.famille) + '. ' : ''}La famille vise ce carré avec l'appareil photo du téléphone :</p>${qr ? `<div class="qr ch-qr">${qr}</div>` : '<p>Les indices sont trop longs pour un code : envoyez le lien.</p>'}</div>
        <button class="bouton large orange" id="c-part">Envoyer le lien (message, WhatsApp…)</button><button class="bouton large clair" id="c-cop">Copier le lien</button><p class="petit" id="c-ok" role="status"></p>
        <div class="carte"><b>Avant d'envoyer</b><p>Cachez le trésor (${echap(c.tresor)})${c.mot ? `, avec un papier où est écrit : <b>${echap(c.mot)}</b>` : ''}.</p></div>
        <a class="bouton large clair" href="${echap(u.slice(u.indexOf('#')))}">Essayer la chasse</a><a class="bouton large" href="#gerant/chasse">Toutes les chasses</a></div>`);
      A.brancherQuitter();
      const fait = (t) => { if (c.statut === 'prete') { c.statut = 'envoyee'; A.enregistrer(); } if ($('#c-ok')) $('#c-ok').textContent = t; };
      const copier = async () => { try { if (window.AppCamping && window.AppCamping.copier) window.AppCamping.copier(txt + ' ' + u); else await navigator.clipboard.writeText(txt + ' ' + u); fait('Lien copié : collez-le dans un message.'); } catch (e) { $('#c-ok').textContent = 'Copie impossible ici : montrez le code.'; } };
      $('#c-cop').onclick = copier;
      $('#c-part').onclick = async () => { if (window.AppCamping && window.AppCamping.partagerTexte) { window.AppCamping.partagerTexte(txt + ' ' + u); return fait('Choisissez à qui l\'envoyer.'); } if (!navigator.share) return copier(); try { await navigator.share({ text: txt, url: u }); fait('Envoyée.'); } catch (e) { /* annulé */ } };
    }
    function page(h) { if (!A.peut('evenements')) return A.refus(); if (h[0] === 'nouvelle') return editer(); if (h[0] === 'modifier') return editer(h[1]); if (h[0] === 'envoyer') return envoyer(h[1]); accueil(); }
    return { page };
  };
})();
