// Module du personnel (appli du camping, personnel.html) : messages des campeurs, relais Wi-Fi de l'accueil,
// mises à jour envoyées aux téléphones, « Voir comme », infos et restaurants, point du jour du patron.
// Ce fichier n'est JAMAIS chargé par l'appli des campeurs (index.html).
(function () {
  'use strict';
  const CLES_ETAT = ['evenements', 'infos', 'restos', 'petanque'];
  const TYPES_MSG = { message: 'Message', demande: 'Demande', reclamation: 'Réclamation', idee: 'Idée pour le camping' };
  const REEL = 'camping10_role_reel'; // rôle réel du patron pendant « Voir comme »
  const NOM_ROLE = { gerant: 'Gérant', reception: 'Accueil', animateur: 'Animateur', vendeur: 'Vendeur' };
  const URL_VENT = 'https://api.open-meteo.com/v1/forecast?latitude=46.6059&longitude=-1.8453&hourly=wind_gusts_10m&forecast_days=2&timezone=Europe%2FParis';
  const URL_VIGILANCE = 'https://vigilance.meteofrance.fr/fr/vendee';

  window.PersonnelModule = function (A) {
    const $ = A.$, echap = A.echap;
    const R = () => window.Relais;
    const deux = (n) => String(n).padStart(2, '0');
    const quand = (t) => { const d = new Date(t); return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' à ' + deux(d.getHours()) + ' h ' + deux(d.getMinutes()); };
    const chaine = (v, n) => String(v == null ? '' : v).slice(0, n);
    const sansAccent = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const pont = () => { try { return window.AppCamping || null; } catch (e) { return null; } };

    // ================= MESSAGES DES CAMPEURS =================
    const liste = () => (A.etat.messagesCampeurs = A.etat.messagesCampeurs || []);
    const nonLus = () => liste().filter((m) => !m.lu && !m.traite).length;
    function recevoir(el) {
      if (!el || !TYPES_MSG[el.type] || !el.id) return;
      const l = liste(); if (l.some((m) => m.id === String(el.id))) return;
      const texte = chaine(el.texte, 1000).trim(); if (!texte) return;
      l.push({ id: chaine(el.id, 60), de: chaine(el.de, 60), type: el.type, texte, prenom: chaine(el.prenom, 40), emplacement: chaine(el.emplacement, 20), quand: Number(el.quand) || Date.now(), lu: false, traite: false, reponses: [] });
      while (l.length > 500) l.shift();
      A.enregistrer();
      rafraichir();
    }
    // redessine l'écran ouvert s'il montre les messages (sans toucher à une saisie en cours)
    function rafraichir() {
      const h = (location.hash || '#gerant').slice(1).split('/');
      if (h[0] !== 'gerant' || !(h[1] === undefined || h[1] === 'messages')) return;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
      const y = window.scrollY; A.afficher(); window.scrollTo(0, y);
    }
    function messages(filtre) {
      if (!A.peut('messages')) return A.refus();
      filtre = TYPES_MSG[filtre] ? filtre : 'tous';
      const tous = liste();
      const nb = (t) => t === 'tous' ? tous.length : tous.filter((m) => m.type === t).length;
      const nl = (m) => !m.lu && !m.traite;
      const vus = tous.filter((m) => filtre === 'tous' || m.type === filtre)
        .sort((a, b) => (nl(b) - nl(a)) || ((a.traite ? 1 : 0) - (b.traite ? 1 : 0)) || (b.quand - a.quand));
      const carte = (m) => `<div class="carte message-carte${nl(m) ? ' non-lu' : ''}${m.traite ? ' traite' : ''}" data-id="${echap(m.id)}">
        <p class="petit"><b>${echap(TYPES_MSG[m.type])}</b> · ${echap(quand(m.quand))} · ${m.prenom || m.emplacement ? echap([m.prenom, m.emplacement].filter(Boolean).join(' · ')) : 'sans nom'}
          ${nl(m) ? ' · <span class="etiquette-nl">non lu</span>' : ''}${m.traite ? ' · <span class="etiquette-ok">traité</span>' : ''}</p>
        <p class="texte-msg">${echap(m.texte)}</p>
        ${(m.reponses || []).map((r) => `<div class="reponse-camping"><p class="petit"><b>Votre réponse</b> · ${echap(quand(r.quand))} · ${r.etat === 'envoye' ? 'envoyée' : r.etat === 'attente' ? 'en attente d\'envoi' : 'non partie'}</p><p>${echap(r.texte)}</p></div>`).join('')}
        <div class="rangee"><button class="bouton clair m-traite" data-id="${echap(m.id)}" type="button">${m.traite ? 'Remettre à traiter' : 'Marquer traité'}</button><button class="bouton orange m-rep-ouvrir" data-id="${echap(m.id)}" type="button">Répondre</button></div>
        <form class="m-rep" data-id="${echap(m.id)}" hidden><label for="rep-${echap(m.id)}">Votre réponse (elle part vers le téléphone de cette personne)</label>
          <textarea id="rep-${echap(m.id)}" maxlength="1000" rows="3" required></textarea><button class="bouton large orange" type="submit">Envoyer la réponse</button><p class="petit m-rep-etat" role="status"></p></form>
      </div>`;
      A.page(A.barreGerant('Messages des campeurs') + `
        <p>Messages, demandes, réclamations et idées envoyés depuis l'appli des campeurs. Les non lus sont en premier.</p>
        <div class="filtres" role="group" aria-label="Type de message"><a class="puce-filtre${filtre === 'tous' ? ' actif' : ''}" href="#gerant/messages">Tous (${nb('tous')})</a>${Object.keys(TYPES_MSG).map((t) => `<a class="puce-filtre${filtre === t ? ' actif' : ''}" href="#gerant/messages/${t}">${echap(TYPES_MSG[t])} (${nb(t)})</a>`).join('')}</div>
        <div class="rangee"><button class="bouton clair" id="m-tout-lu" type="button"${nonLus() ? '' : ' disabled'}>Tout marquer comme lu</button></div>
        <div id="liste-messages">${vus.map(carte).join('') || '<p class="carte">Aucun message pour le moment.</p>'}</div>
        <div class="carte"><h2>Liaison Wi-Fi</h2><button class="bouton clair" id="m-tester" type="button">Tester la liaison</button><p class="petit" id="m-tester-r" role="status"></p></div>`);
      A.brancherQuitter();
      const redessiner = () => { const y = window.scrollY; messages(filtre); window.scrollTo(0, y); };
      $('#m-tout-lu').onclick = () => { tous.forEach((m) => { m.lu = true; }); A.enregistrer(); redessiner(); };
      $('#m-tester').onclick = () => testerLiaison($('#m-tester-r'), $('#m-tester'));
      A.ecran.querySelectorAll('.m-traite').forEach((b) => b.onclick = () => {
        const m = tous.find((x) => x.id === b.dataset.id); if (!m) return;
        m.traite = !m.traite; if (m.traite) m.lu = true; A.enregistrer(); redessiner();
      });
      A.ecran.querySelectorAll('.m-rep-ouvrir').forEach((b) => b.onclick = () => {
        const f = A.ecran.querySelector('.m-rep[data-id="' + b.dataset.id + '"]'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('textarea').focus();
      });
      A.ecran.querySelectorAll('.m-rep').forEach((f) => f.onsubmit = async (ev) => {
        ev.preventDefault();
        const m = tous.find((x) => x.id === f.dataset.id), texte = f.querySelector('textarea').value.trim(); if (!m || !texte) return;
        const etatZ = f.querySelector('.m-rep-etat'); etatZ.textContent = 'Envoi…';
        let r = { envoye: false, indisponible: true };
        try { r = await R().envoyer({ type: 'reponse', destinataire: m.de, idMessage: m.id, texte }); } catch (e) { /* gardé */ }
        m.reponses = m.reponses || []; m.reponses.push({ texte, quand: Date.now(), etat: r.envoye ? 'envoye' : (r.indisponible ? 'non' : 'attente') });
        m.lu = true; A.enregistrer();
        redessiner();
        // phrase honnête après l'envoi
        const c = A.ecran.querySelector('.message-carte[data-id="' + m.id + '"]');
        if (c && !r.envoye) { const p = document.createElement('p'); p.className = 'petit'; p.setAttribute('role', 'status'); p.textContent = r.indisponible ? "La réponse est notée ici mais ne peut pas partir : la liaison Wi-Fi existe seulement dans l'appli Android." : "La liaison Wi-Fi est injoignable : la réponse est gardée et partira toute seule dès que possible."; c.appendChild(p); }
      });
    }
    async function testerLiaison(zone, bouton) {
      if (bouton) bouton.disabled = true; zone.textContent = 'Test en cours…';
      let t = ''; try { t = await R().tester(); } catch (e) { t = 'Le test a échoué.'; }
      zone.textContent = t; if (bouton) bouton.disabled = false;
    }

    // ================= MISES À JOUR ENVOYÉES AUX TÉLÉPHONES =================
    const valeurs = {
      evenements: () => A.etat.evenements.map((e) => ({ id: e.id, titre: e.titre, texte: e.texte, type: e.type, date: e.date, heure: e.heure, photo: /^images\//.test(e.photo || '') ? e.photo : '' })),
      infos: () => A.etat.infosModif || { remplace: {}, ajouts: [] },
      restos: () => A.etat.restosEtat || {},
      petanque: () => ({ concours: (A.etat.petanque || {}).concours || [], palmares: (A.etat.petanque || {}).palmares || [] }),
    };
    const vide = (cle, v) => cle === 'evenements' ? !v.length : cle === 'infos' ? !Object.keys(v.remplace || {}).length && !(v.ajouts || []).length : cle === 'restos' ? !Object.keys(v).length : !v.concours.length && !v.palmares.length;
    let minut = null, enCours = false, repasser = false;
    function suivreEtat() { clearTimeout(minut); minut = setTimeout(() => { envoyerEtat(false); }, 700); }
    // envoie ce qui a changé (ou tout, si force) ; ne retient « envoyé » que si la liaison existe
    async function envoyerEtat(force) {
      if (!R()) return 0;
      if (enCours) { repasser = true; return 0; } // un envoi est en cours : on repasse juste après
      enCours = true; let n = 0;
      try {
        const e = A.etat; e.relaisEnvoye = e.relaisEnvoye || {};
        for (const cle of CLES_ETAT) {
          const v = valeurs[cle](), sig = JSON.stringify(v), avant = e.relaisEnvoye[cle];
          if (avant === undefined && vide(cle, v)) continue;
          if (!force && avant === sig) continue;
          const r = await R().envoyer({ type: 'etat', cle, valeur: v });
          if (r && r.indisponible) break;
          e.relaisEnvoye[cle] = sig; n++;
        }
        if (n) A.enregistrer();
      } finally { enCours = false; }
      if (repasser) { repasser = false; suivreEtat(); }
      return n;
    }

    // ================= RELAIS WI-FI DE L'ACCUEIL =================
    function etatRelais() { const p = pont(); if (!p || typeof p.relaisEtat !== 'function') return null; try { return JSON.parse(p.relaisEtat()); } catch (e) { return {}; } }
    function relais() {
      if (!A.peut('reglages')) return A.refus();
      const dispo = R() && R().disponible();
      const e = dispo ? etatRelais() : null, actif = !!(e && e.actif);
      const adresse = e && Array.isArray(e.adresses) && e.adresses.length ? e.adresses.join(' ou ') : (e && (e.adresse || e.ip) ? String(e.adresse || e.ip) : '');
      A.page(A.barreGerant("Relais Wi-Fi de l'accueil") + `
        <div class="carte"><h2>À quoi ça sert</h2>
          <p>Le relais permet aux téléphones du camping et à la tablette de l'accueil de s'échanger des messages, des réponses et les mises à jour (événements, infos, restaurants, pétanque, commandes prêtes) sur le Wi-Fi du camping, sans internet.</p>
          <p>La tablette de l'accueil reste allumée avec l'appli ouverte. Certains Wi-Fi empêchent les appareils de se parler entre eux : on le vérifie avec « Tester la liaison ».</p></div>
        <div class="carte" id="etat-relais"><h2>État</h2>
          ${dispo ? `<p class="grand"><b>${actif ? 'Allumé' : 'Éteint'}</b></p>
            <p>Adresse : ${adresse ? '<b>' + echap(adresse) + '</b>' : actif ? 'non communiquée par l\'appli' : 'aucune tant que le relais est éteint'}</p>
            <p>Éléments gardés : <b>${actif ? Number(e.nombre) || 0 : 0}</b></p>`
            : '<p class="grand"><b>Disponible seulement dans l\'appli Android.</b></p><p class="petit">Dans un navigateur, le relais ne peut pas être allumé.</p>'}
          <div class="rangee"><button class="bouton orange" id="r-allumer" type="button"${dispo && !actif ? '' : ' disabled'}>Allumer</button><button class="bouton rouge" id="r-eteindre" type="button"${dispo && actif ? '' : ' disabled'}>Éteindre</button></div>
          <div class="rangee"><button class="bouton clair" id="r-tester" type="button">Tester la liaison</button><button class="bouton clair" id="r-renvoyer" type="button"${dispo ? '' : ' disabled'}>Renvoyer l'état aux téléphones</button></div>
          <p class="petit" id="r-r" role="status"></p></div>`);
      A.brancherQuitter();
      const p = pont();
      const action = (nom) => () => { try { p[nom](); } catch (err) { /* rien */ } setTimeout(relais, 700); };
      if (dispo && p && typeof p.relaisDemarrer === 'function') $('#r-allumer').onclick = action('relaisDemarrer');
      if (dispo && p && typeof p.relaisArreter === 'function') $('#r-eteindre').onclick = action('relaisArreter');
      $('#r-tester').onclick = () => testerLiaison($('#r-r'), $('#r-tester'));
      $('#r-renvoyer').onclick = async () => { $('#r-r').textContent = 'Envoi…'; const n = await envoyerEtat(true); $('#r-r').textContent = n ? 'État renvoyé aux téléphones (' + n + (n > 1 ? ' rubriques).' : ' rubrique).') : 'Rien à renvoyer pour le moment.'; };
    }

    // ================= VOIR COMME =================
    const voirComme = () => !!sessionStorage.getItem(REEL);
    function blocVoirComme() {
      if (!A.peut('voircomme')) return '';
      return `<h2 class="titre-groupe">Voir comme</h2><div class="carte voir-comme"><p>Voyez l'appli comme vos campeurs ou vos équipes. Vous pouvez revenir à tout moment.</p>
        <div class="rangee"><a class="bouton orange" id="vc-campeur" href="#gerant/voir-campeur">Campeur</a><a class="bouton" id="vc-reception" href="#gerant/voir-comme/reception">Accueil</a><a class="bouton" id="vc-animateur" href="#gerant/voir-comme/animateur">Animateur</a><a class="bouton" id="vc-vendeur" href="#gerant/voir-comme/vendeur">Vendeur</a></div></div>`;
    }
    function voirCommeRole(r) {
      if (!A.peut('voircomme')) return A.refus();
      if (!NOM_ROLE[r] || r === 'gerant') { location.hash = '#gerant'; return; }
      sessionStorage.setItem(REEL, 'gerant'); A.changerRole(r);
      location.hash = '#gerant'; A.afficher();
    }
    function revenir() {
      sessionStorage.removeItem(REEL); A.changerRole('gerant');
      document.body.classList.remove('voir-plein');
      if (location.hash === '#gerant') A.afficher(); else location.hash = '#gerant';
    }
    function bandeau() {
      const ancien = document.getElementById('bandeau-voir'); if (ancien) ancien.remove();
      const r = A.role();
      if (!voirComme() || !r || r === 'gerant') return;
      const b = document.createElement('div'); b.id = 'bandeau-voir'; b.className = 'bandeau-voir'; b.setAttribute('role', 'status');
      b.innerHTML = `<span>Vous voyez l'appli comme : <b>${echap(NOM_ROLE[r] || r)}</b></span><button class="bouton clair" id="voir-revenir" type="button">Revenir</button>`;
      document.body.insertBefore(b, document.body.firstChild);
      $('#voir-revenir').onclick = revenir;
    }
    function voirCampeur() {
      if (!A.peut('voircomme')) return A.refus();
      document.body.classList.add('voir-plein');
      A.ecran.innerHTML = `<div class="voir-campeur"><div class="voir-barre"><span>Vous voyez l'appli comme : <b>Campeur</b></span><button class="bouton clair" id="voir-revenir" type="button">Revenir</button></div>
        <iframe class="voir-cadre" title="Appli des campeurs" src="index.html?apercu=1#aujourdhui"></iframe></div>`;
      $('#voir-revenir').onclick = () => { document.body.classList.remove('voir-plein'); location.hash = '#gerant'; };
    }
    function nettoyer() { document.body.classList.remove('voir-plein'); }

    // ================= INFOS ET RESTAURANTS (modifiables en direct) =================
    function infosRestos() {
      if (!A.peut('contenu')) return A.refus();
      const E = A.etat, M = E.infosModif = E.infosModif || { remplace: {}, ajouts: [] };
      M.remplace = M.remplace || {}; M.ajouts = M.ajouts || [];
      const R_ = window.RESTOS || [], auj = A.aujourdhui(), cle = (l) => l.nom + '@' + l.vol;
      E.restosEtat = E.restosEtat || {};
      Object.keys(E.restosEtat).forEach((k) => { if (E.restosEtat[k].jour < auj) delete E.restosEtat[k]; });
      const actuel = (i) => M.remplace[i.titre] !== undefined && M.remplace[i.titre] !== '' ? M.remplace[i.titre] : i.texte;
      A.page(A.barreGerant('Infos et restaurants') + `
        <p>Ce que vous changez ici est enregistré sur cet appareil et envoyé aux téléphones des campeurs par le relais Wi-Fi de l'accueil.</p>
        <form class="carte" id="form-infos"><h2>Infos pratiques</h2><p class="petit">Vider un texte remet le texte d'origine.</p>
          ${window.DEMO.infos.map((i, n) => `<label for="info-${n}">${echap(i.titre)}</label><textarea id="info-${n}" data-titre="${echap(i.titre)}" rows="3" maxlength="600">${echap(actuel(i))}</textarea>`).join('')}
          <button class="bouton large orange" type="submit">Enregistrer les infos</button><p class="ok" id="info-ok" role="status"></p></form>
        <form class="carte" id="form-ajout"><h2>Ajouter une info</h2>
          <label for="aj-titre">Titre</label><input id="aj-titre" maxlength="80" required><label for="aj-texte">Texte</label><textarea id="aj-texte" rows="3" maxlength="600" required></textarea>
          <button class="bouton large" type="submit">Ajouter</button>
          ${M.ajouts.length ? `<h3>Infos ajoutées</h3>${M.ajouts.map((x, n) => `<div class="ligne-ev"><div><b>${echap(x.titre)}</b><br><span class="petit">${echap(x.texte)}</span></div><button class="bouton rouge aj-suppr" data-n="${n}" type="button">Retirer</button></div>`).join('')}` : ''}</form>
        <div class="carte" id="bloc-restos"><h2>Restaurants et commerces : fermé ou ouvert aujourd'hui</h2>
          <p class="petit">L'annonce s'affiche seulement aujourd'hui dans « Où manger » des campeurs. Les horaires restent à vérifier auprès de chaque adresse.</p>
          <label for="rs-q">Chercher un lieu</label><input id="rs-q" type="search" autocomplete="off" placeholder="Nom du restaurant ou du commerce">
          <div id="rs-res"></div><h3>Annonces d'aujourd'hui</h3><div id="rs-actifs"></div></div>`);
      A.brancherQuitter();
      $('#form-infos').onsubmit = (ev) => {
        ev.preventDefault(); const rem = {};
        A.ecran.querySelectorAll('#form-infos textarea').forEach((t) => { const orig = window.DEMO.infos.find((i) => i.titre === t.dataset.titre); const v = t.value.trim(); if (orig && v && v !== orig.texte) rem[t.dataset.titre] = v; });
        M.remplace = rem; if (A.enregistrer()) $('#info-ok').textContent = 'Enregistré et envoyé aux téléphones.';
      };
      $('#form-ajout').onsubmit = (ev) => { ev.preventDefault(); M.ajouts.push({ titre: $('#aj-titre').value.trim(), texte: $('#aj-texte').value.trim() }); if (A.enregistrer()) infosRestos(); };
      A.ecran.querySelectorAll('.aj-suppr').forEach((b) => b.onclick = () => { M.ajouts.splice(Number(b.dataset.n), 1); A.enregistrer(); infosRestos(); });
      const dessinerActifs = () => {
        const k = Object.keys(E.restosEtat);
        $('#rs-actifs').innerHTML = k.length ? k.map((c) => { const nom = c.replace(/@\d+$/, '');
          return `<div class="ligne-ev"><div><b>${echap(nom)}</b><br><span class="petit">${E.restosEtat[c].etat === 'ferme' ? "Fermé aujourd'hui" : "Ouvert aujourd'hui"}</span></div><button class="bouton clair rs-retirer" data-c="${echap(c)}" type="button">Retirer</button></div>`; }).join('') : '<p class="petit">Aucune annonce aujourd\'hui.</p>';
        A.ecran.querySelectorAll('.rs-retirer').forEach((b) => b.onclick = () => { delete E.restosEtat[b.dataset.c]; A.enregistrer(); dessinerActifs(); });
      };
      const chercher = () => {
        const q = sansAccent($('#rs-q').value.trim());
        const res = q ? R_.filter((l) => sansAccent(l.nom).indexOf(q) >= 0).slice(0, 8) : [];
        $('#rs-res').innerHTML = res.map((l) => `<div class="ligne-ev"><div><b>${echap(l.nom)}</b><br><span class="petit">${echap(l.type)}</span></div><div class="rangee"><button class="bouton rs-set" data-c="${echap(cle(l))}" data-e="ferme" type="button">Fermé aujourd'hui</button><button class="bouton clair rs-set" data-c="${echap(cle(l))}" data-e="ouvert" type="button">Ouvert aujourd'hui</button></div></div>`).join('') || (q ? '<p class="petit">Aucun lieu trouvé.</p>' : '');
        A.ecran.querySelectorAll('.rs-set').forEach((b) => b.onclick = () => { E.restosEtat[b.dataset.c] = { etat: b.dataset.e, jour: auj }; A.enregistrer(); dessinerActifs(); });
      };
      $('#rs-q').oninput = chercher; dessinerActifs();
    }

    // ================= POINT DU JOUR DU PATRON : tempête et visibilité =================
    function pointDuJourPlus() {
      if (!A.peut('voircomme')) return '';
      const E = window.DEMO.existant || {};
      const lien = (t, u) => u ? `<a class="bouton clair" href="${echap(u)}" target="_blank" rel="noopener">${echap(t)}</a>` : '';
      return `<div class="carte tempete" id="tempete"><h3>Vent des prochaines 48 heures</h3><p id="tempete-texte" role="status">Chargement de la météo…</p>${lien('Vigilance Météo-France Vendée', URL_VIGILANCE)}</div>
        <div class="carte visibilite" id="visibilite"><h3>Le camping sur internet</h3><p class="petit">Ce que voient les visiteurs. Pour information : l'appli ne modifie rien sur ces sites.</p>
          <div class="rangee">${lien('Voir le camping sur Google', 'https://www.google.com/search?q=' + encodeURIComponent('camping Amitié et Nature Bretignolles'))}${lien('Page Facebook', E.facebook)}${lien('Fiche office de tourisme', E.officeTourisme)}${lien('Site officiel', E.site)}</div></div>`;
    }
    // niveaux : moins de 60 km/h calme, de 60 à 80 vent fort, plus de 80 risque de tempête
    function niveauVent(max) {
      const m = Math.round(max);
      if (max > 80) return { cl: 'tempete', texte: 'Risque de tempête : prévoir la sécurité des installations. Rafales jusqu\'à ' + m + ' km/h.' };
      if (max >= 60) return { cl: 'fort', texte: 'Vent fort : rafales jusqu\'à ' + m + ' km/h.' };
      return { cl: 'calme', texte: 'Calme : rafales jusqu\'à ' + m + ' km/h (moins de 60 km/h).' };
    }
    // le vent est relevé au plus une fois toutes les 10 minutes (et jamais deux relevés en même temps), quel que soit le nombre de fois où l'accueil est redessiné
    let ventRes = null, ventPromesse = null, ventQuand = 0;
    function releveVent() {
      if (ventRes && Date.now() - ventQuand < 600000) return Promise.resolve(ventRes);
      if (ventPromesse) return ventPromesse;
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
      ventPromesse = fetch(URL_VENT, { signal: ctl.signal }).then((r) => { if (!r.ok) throw new Error('http'); return r.json(); }).then((j) => {
        const h = j.hourly || {}, v = h.wind_gusts_10m || [], tps = h.time || [];
        const maintenant = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T').slice(0, 13);
        let vals = v.filter((x, i) => typeof x === 'number' && (!tps[i] || tps[i].slice(0, 13) >= maintenant));
        if (!vals.length) vals = v.filter((x) => typeof x === 'number');
        if (!vals.length) throw new Error('vide');
        ventRes = niveauVent(Math.max.apply(null, vals)); ventQuand = Date.now(); return ventRes;
      }).catch(() => ({ cl: 'nd', texte: 'Météo indisponible' })).finally(() => { clearTimeout(t); ventPromesse = null; });
      return ventPromesse;
    }
    function brancherPointDuJourPlus() {
      const z = $('#tempete-texte'); if (!z) return;
      releveVent().then((n) => { if (document.body.contains(z)) { z.textContent = n.texte; z.className = 'vent-' + n.cl; } });
    }

    // ================= DÉMARRAGE =================
    function demarrer() {
      if (!R()) return;
      R().ecouter(recevoir);
      suivreEtat();
      setInterval(() => envoyerEtat(false), 60000);
    }

    return {
      demarrer, nettoyer, nonLus, messages, relais, infosRestos, pointDuJourPlus, brancherPointDuJourPlus,
      blocVoirComme, voirCommeRole, voirCampeur, voirComme, revenir, bandeau, suivreEtat, envoyerEtat,
    };
  };
})();
