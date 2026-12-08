// Fichier fabriqué par outils/fabriquer-client.py à partir de messages.js : ne pas le modifier à la main.
// Écrire au camping (côté campeurs) : messages, demandes, réclamations et boîte à idées.
// Les envois passent par la liaison Wi-Fi de l'accueil (relais.js) : si elle est injoignable, le message est gardé
// sur le téléphone et repart tout seul plus tard. Reçoit aussi les réponses du camping et les mises à jour (« etat »).
// Chargé par l'appli des campeurs et par celle du personnel (qui n'y écoute rien : voir app.js).
(function () {
  'use strict';
  const CLE = 'camping10_messages';
  // Seules ces clés d'état sont acceptées depuis la liaison Wi-Fi (liste blanche).
  const CLES_ETAT = ['evenements', 'infos', 'restos', 'petanque'];
  const TYPES = [
    ['message', 'Message', "Un mot pour l'accueil."],
    ['demande', 'Demande', 'Un renseignement ou un besoin.'],
    ['reclamation', 'Réclamation', 'Un souci à signaler au camping.'],
    ['idee', 'Idée pour le camping', 'Boîte à idées : vos idées comptent, le camping les lit toutes.'],
  ];
  const LIBELLE = {}; TYPES.forEach((t) => { LIBELLE[t[0]] = t[1]; });

  window.MessagesModule = function (A) {
    const $ = A.$, echap = A.echap;
    const R = () => window.Relais;
    const site = () => (window.DEMO.existant && window.DEMO.existant.site) || '';
    const deux = (n) => String(n).padStart(2, '0');
    const quand = (t) => { const d = new Date(t); return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' à ' + deux(d.getHours()) + ' h ' + deux(d.getMinutes()); };

    // ---------- messages envoyés par ce téléphone ----------
    function lire() {
      try { const l = JSON.parse(localStorage.getItem(CLE) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; }
    }
    function sauver(l) { if (A.apercu) return; try { localStorage.setItem(CLE, JSON.stringify(l.slice(-200))); } catch (e) { /* mémoire pleine : rien */ } }
    const nouvelles = () => lire().reduce((n, m) => n + (m.reponses || []).filter((r) => !r.vue).length, 0);

    // renvoie ce qui est resté en attente (liaison absente au moment de l'envoi)
    function relancer() {
      if (A.apercu || !R() || !R().disponible()) return;
      const l = lire(); let change = false;
      l.forEach((m) => {
        if (m.etat === 'attente' && !m.file) {
          m.file = true; change = true;
          R().envoyer({ id: m.id, type: m.type, texte: m.texte, prenom: m.prenom, emplacement: m.emplacement }).then((r) => {
            const g = lire(), x = g.find((y) => y.id === m.id); if (!x) return;
            if (r && r.envoye) { x.etat = 'envoye'; x.file = false; } else if (r && r.indisponible) { x.file = false; }
            sauver(g);
          });
        }
      });
      if (change) sauver(l);
      // la file de relais.js est vide : tout ce qui était gardé est parti
      if (R().enAttente() === 0) {
        const g = lire(); let c = false;
        g.forEach((m) => { if (m.file && m.etat === 'attente') { m.etat = 'envoye'; m.file = false; c = true; } });
        if (c) sauver(g);
      }
    }

    // ---------- écran « Écrire au camping » ----------
    function autresMoyens() {
      const s = site();
      return `<div class="carte autres-moyens"><h2>Autres moyens de nous joindre</h2>
        <p>L'appli est un moyen de plus, pas le seul : vous pouvez aussi passer à l'accueil${s ? ' ou utiliser la rubrique contact du site officiel' : ''}.</p>
        ${s ? `<a class="bouton large clair" href="${echap(s)}#contact" target="_blank" rel="noopener">Rubrique contact du site officiel</a>` : ''}</div>`;
    }
    function texteEtat(r) {
      const s = site();
      const lien = s ? ` <a href="${echap(s)}#contact" target="_blank" rel="noopener">Rubrique contact du site officiel</a>` : '';
      if (r.envoye) return 'Envoyé au camping. Merci !';
      if (r.indisponible) return "Votre message est gardé ici, mais cet appareil ne peut pas joindre l'accueil (la liaison Wi-Fi existe seulement dans l'appli Android). Vous pouvez aussi passer à l'accueil ou utiliser la rubrique contact du site officiel." + lien;
      return "Message gardé sur ce téléphone : il partira tout seul dès que la liaison avec l'accueil sera possible. Vous pouvez aussi passer à l'accueil ou utiliser la rubrique contact du site officiel." + lien;
    }
    function ecrire(sous) {
      if (sous === 'mes') return mes();
      let type = 'message';
      const n = lire().length;
      A.page(`<h1>Écrire au camping</h1>
        <p>Un message, une demande, une réclamation ou une idée : l'accueil du camping vous lit. Le prénom et l'emplacement sont facultatifs.</p>
        <form class="carte" id="form-ecrire">
          <div class="filtres" role="group" aria-label="Type de message">${TYPES.map((t, i) => `<button type="button" class="puce-filtre${i ? '' : ' actif'}" data-t="${t[0]}">${echap(t[1])}</button>`).join('')}</div>
          <p class="petit" id="e-aide">${echap(TYPES[0][2])}</p>
          <label for="e-texte">Votre texte</label><textarea id="e-texte" required maxlength="1000" rows="5"></textarea>
          <label for="e-prenom">Prénom (facultatif)</label><input id="e-prenom" maxlength="40" autocomplete="off">
          <label for="e-empl">Emplacement (facultatif)</label><input id="e-empl" maxlength="20" autocomplete="off" placeholder="Le numéro de votre emplacement">
          <button class="bouton large orange" id="e-envoyer" type="submit">Envoyer</button>
          <p class="ok" id="e-etat" role="status"></p>
        </form>
        <a class="bouton large clair" href="#ecrire/mes" id="vers-mes">Mes messages${n ? ' (' + n + ')' : ''}</a>
        ${autresMoyens()}`);
      $('#form-ecrire').querySelector('.filtres').onclick = (ev) => {
        const b = ev.target.closest('.puce-filtre'); if (!b) return;
        type = b.dataset.t;
        $('#form-ecrire').querySelectorAll('.puce-filtre').forEach((x) => x.classList.toggle('actif', x === b));
        $('#e-aide').textContent = (TYPES.find((t) => t[0] === type) || TYPES[0])[2];
      };
      $('#form-ecrire').onsubmit = async (ev) => {
        ev.preventDefault();
        const texte = $('#e-texte').value.trim(); if (!texte) return;
        if (A.apercu) { $('#e-etat').textContent = "Aperçu pour le patron : rien n'est envoyé."; $('#e-etat').className = 'petit'; return; }
        const m = { id: A.id() + A.id(), type, texte, prenom: $('#e-prenom').value.trim(), emplacement: $('#e-empl').value.trim(), quand: Date.now(), etat: 'attente', file: !!(R() && R().disponible()), reponses: [] };
        const l = lire(); l.push(m); sauver(l);
        $('#e-envoyer').disabled = true; $('#e-etat').textContent = 'Envoi…';
        let r = { envoye: false, indisponible: true };
        try { r = await R().envoyer({ id: m.id, type: m.type, texte: m.texte, prenom: m.prenom, emplacement: m.emplacement }); } catch (e) { /* gardé */ }
        const g = lire(), x = g.find((y) => y.id === m.id);
        if (x) { if (r.envoye) { x.etat = 'envoye'; x.file = false; } else x.file = !r.indisponible; sauver(g); }
        if ($('#e-etat')) {
          $('#e-etat').innerHTML = texteEtat(r); $('#e-etat').className = r.envoye ? 'ok' : 'petit';
          $('#e-texte').value = ''; $('#e-envoyer').disabled = false;
          const v = $('#vers-mes'); if (v) v.textContent = 'Mes messages (' + lire().length + ')';
        }
      };
    }

    // ---------- « Mes messages » ----------
    function mes() {
      const l = lire().slice().reverse();
      A.page(`<h1>Mes messages</h1><a class="bouton clair" href="#ecrire">Écrire au camping</a>
        ${l.length ? l.map((m) => `<div class="carte message-carte" data-id="${echap(m.id)}">
          <p class="petit"><b>${echap(LIBELLE[m.type] || 'Message')}</b> · ${echap(quand(m.quand))} · <span class="etat-msg ${m.etat === 'envoye' ? 'envoye' : 'attente'}">${m.etat === 'envoye' ? 'Envoyé' : 'En attente d\'envoi'}</span></p>
          <p>${echap(m.texte)}</p>
          ${(m.reponses || []).map((r) => `<div class="reponse-camping"><p class="petit"><b>Réponse du camping</b> · ${echap(quand(r.quand))}</p><p>${echap(r.texte)}</p></div>`).join('')}
        </div>`).join('') : '<p class="carte">Vous n\'avez encore rien envoyé.</p>'}
        ${l.some((m) => m.etat !== 'envoye') ? autresMoyens() : ''}`);
      // les réponses sont maintenant lues
      const g = lire(); let c = false;
      g.forEach((m) => (m.reponses || []).forEach((r) => { if (!r.vue) { r.vue = true; c = true; } }));
      if (c) sauver(g);
    }

    // ---------- test de la liaison (campeurs) ----------
    function blocLiaison() {
      return `<div class="carte"><h2>Liaison Wi-Fi du camping</h2>
        <p>Elle sert à envoyer vos messages à l'accueil et à recevoir ses réponses, sans internet, sur le Wi-Fi du camping.</p>
        <button class="bouton large clair" id="tester-liaison" type="button">Tester la liaison</button><p class="petit" id="liaison-r" role="status"></p></div>`;
    }
    function brancherLiaison() {
      const b = $('#tester-liaison'); if (!b) return;
      b.onclick = async () => {
        b.disabled = true; $('#liaison-r').textContent = 'Test en cours…';
        let t = ''; try { t = await R().tester(); } catch (e) { t = 'Le test a échoué.'; }
        if ($('#liaison-r')) { $('#liaison-r').textContent = t; b.disabled = false; }
      };
    }

    // ---------- réception : réponses du camping et mises à jour ----------
    const photoSure = (p) => (typeof p === 'string' && /^images\/[\w\-./]+$/.test(p) && p.indexOf('..') < 0) ? p : '';
    const chaine = (v, n) => String(v == null ? '' : v).slice(0, n);
    function appliquerEtat(cle, v) {
      if (CLES_ETAT.indexOf(cle) < 0 || A.apercu) return false;
      const e = A.etat;
      if (cle === 'evenements') {
        if (!Array.isArray(v)) return false;
        e.evenements = v.filter((x) => x && typeof x.titre === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date || '')).slice(0, 200)
          .map((x) => ({ id: chaine(x.id, 40) || A.id(), titre: chaine(x.titre, 60), texte: chaine(x.texte, 200), type: chaine(x.type || 'Animation', 30), date: x.date, heure: /^\d\d:\d\d$/.test(x.heure || '') ? x.heure : '', photo: photoSure(x.photo) }));
      } else if (cle === 'infos') {
        if (!v || typeof v !== 'object') return false;
        const rem = {}; Object.keys(v.remplace || {}).slice(0, 60).forEach((k) => { rem[chaine(k, 80)] = chaine(v.remplace[k], 600); });
        e.infosModif = { remplace: rem, ajouts: (Array.isArray(v.ajouts) ? v.ajouts : []).slice(0, 30).filter((x) => x && x.titre).map((x) => ({ titre: chaine(x.titre, 80), texte: chaine(x.texte, 600) })) };
      } else if (cle === 'restos') {
        if (!v || typeof v !== 'object') return false;
        const r = {}; Object.keys(v).slice(0, 200).forEach((k) => { const x = v[k]; if (x && (x.etat === 'ferme' || x.etat === 'ouvert') && /^\d{4}-\d\d-\d\d$/.test(x.jour || '')) r[chaine(k, 100)] = { etat: x.etat, jour: x.jour }; });
        e.restosEtat = r;
      } else if (cle === 'petanque') {
        if (!v || !Array.isArray(v.concours) || !Array.isArray(v.palmares) || JSON.stringify(v).length > 400000) return false;
        const ok = (c) => c && typeof c.id === 'string' && typeof c.nom === 'string';
        e.petanque = e.petanque || {};
        e.petanque.concours = JSON.parse(JSON.stringify(v.concours.filter(ok)));
        e.petanque.palmares = JSON.parse(JSON.stringify(v.palmares.filter((p) => p && typeof p.id === 'string')));
      }
      A.enregistrer();
      if (A.surMiseAJour) A.surMiseAJour(cle);
      return true;
    }
    function surElement(el) {
      if (!el || typeof el.type !== 'string') return;
      if (el.type === 'etat') { appliquerEtat(el.cle, el.valeur); return; }
      if (el.type === 'reponse') {
        if (!R() || !R().appareil || el.destinataire !== R().appareil()) return;
        const l = lire(), m = l.find((x) => x.id === el.idMessage); if (!m) return;
        m.reponses = m.reponses || [];
        if (m.reponses.some((r) => r.id === el.id)) return;
        m.reponses.push({ id: chaine(el.id, 60), texte: chaine(el.texte, 1000), quand: el.quand || Date.now(), vue: false });
        m.etat = 'envoye';
        sauver(l);
        if (A.surMiseAJour) A.surMiseAJour('messages');
      }
    }
    let minuteur = null;
    function demarrer() {
      if (A.apercu || !R()) return;
      R().ecouter(surElement);
      relancer();
      if (!minuteur) minuteur = setInterval(relancer, 15000);
    }

    return { ecrire, mes, blocLiaison, brancherLiaison, demarrer, nouvelles, appliquerEtat, TYPES, LIBELLE };
  };
})();
