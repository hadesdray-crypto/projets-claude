// Accès du personnel (personnel.html) : choix de la personne, écran du code, réglage des codes par le patron.
// Ce fichier n'est JAMAIS chargé par l'appli des campeurs (index.html).
// Les codes ne sont jamais gardés en clair : on garde seulement une empreinte SHA-256 (crypto.subtle, avec un calcul de secours
// écrit à la main pour les appareils où crypto.subtle n'existe pas, par exemple une page ouverte en http sur le Wi-Fi du camping).
(function () {
  'use strict';
  const CLE_PERSONNE = 'camping10_personne'; // la personne choisie, gardée d'un lancement à l'autre (jamais un code)
  const PERSONNES = [
    ['gerant', 'Patron / Gérant', 'Tout voir et tout régler'],
    ['reception', 'Accueil', 'Arrivées, caisse, réservations'],
    ['animateur', 'Animateur', 'Événements et pétanque'],
    ['vendeur', 'Vendeur', 'Caisse et commandes'],
  ];
  const ROLES = PERSONNES.map((p) => p[0]);
  const sel = (role, code) => 'camping10|' + role + '|' + code;
  const EMPREINTE = /^[0-9a-f]{64}$/;

  // ---------- SHA-256 de secours ----------
  const K = [], H0 = [];
  (function () {
    let n = 2;
    while (K.length < 64) {
      let premier = true;
      for (let i = 2; i * i <= n; i++) if (n % i === 0) { premier = false; break; }
      if (premier) { K.push(Math.floor((Math.cbrt(n) % 1) * 4294967296)); if (H0.length < 8) H0.push(Math.floor((Math.sqrt(n) % 1) * 4294967296)); }
      n++;
    }
  })();
  function sha256js(texte) {
    const m = Array.from(new TextEncoder().encode(texte)), bits = m.length * 8;
    m.push(0x80); while (m.length % 64 !== 56) m.push(0);
    const hi = Math.floor(bits / 4294967296), lo = bits >>> 0;
    for (let i = 3; i >= 0; i--) m.push((hi >>> (i * 8)) & 255);
    for (let i = 3; i >= 0; i--) m.push((lo >>> (i * 8)) & 255);
    const H = H0.slice(), W = new Array(64);
    for (let o = 0; o < m.length; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = ((m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3]) >>> 0;
      for (let i = 16; i < 64; i++) {
        const a = W[i - 15], c = W[i - 2];
        const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
        const s1 = ((c >>> 17) | (c << 15)) ^ ((c >>> 19) | (c << 13)) ^ (c >>> 10);
        W[i] = (W[i - 16] + (s0 >>> 0) + W[i - 7] + (s1 >>> 0)) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + (S1 >>> 0) + (ch >>> 0) + K[i] + W[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = ((S0 >>> 0) + (maj >>> 0)) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((x) => x.toString(16).padStart(8, '0')).join('');
  }
  async function empreinte(role, code) {
    const t = sel(role, code);
    try {
      if (window.crypto && crypto.subtle && typeof crypto.subtle.digest === 'function') {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
        return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) { /* repli ci-dessous */ }
    return sha256js(t);
  }

  // Met les codes au bon format : un ancien code en clair (4 à 8 chiffres) devient une empreinte ; le code d'essai d'origine disparaît.
  window.AccesMigrer = function (e) {
    if (!e.codes || typeof e.codes !== 'object') e.codes = {};
    const actif = !!e.codesActifs;
    ROLES.forEach((r) => {
      const v = e.codes[r];
      if (typeof v === 'string' && EMPREINTE.test(v)) return;
      e.codes[r] = (typeof v === 'string' && /^\d{4,8}$/.test(v) && (actif || v !== '1234')) ? sha256js(sel(r, v)) : '';
    });
    return e;
  };

  window.AccesModule = function (A) {
    const $ = A.$, echap = A.echap;
    const libelle = (r) => (PERSONNES.find((p) => p[0] === r) || [r, r])[1];
    const verifie = () => !!A.etat.codesActifs;
    const aUnCode = (r) => !!(A.etat.codes && EMPREINTE.test(A.etat.codes[r] || ''));

    function souvenir() {
      try { const r = localStorage.getItem(CLE_PERSONNE); return ROLES.indexOf(r) >= 0 ? r : ''; } catch (e) { return ''; }
    }
    function oublier() { try { localStorage.removeItem(CLE_PERSONNE); } catch (e) { /* rien */ } }

    function ouvrir(r) {
      sessionStorage.setItem('camping10_role', r);
      try { localStorage.setItem(CLE_PERSONNE, r); } catch (e) { /* rien */ }
      if (!/^#gerant/.test(location.hash)) location.hash = '#gerant';
      A.afficher();
    }

    // écran « Qui êtes-vous ? »
    function choix() {
      A.page(`<h1>Qui êtes-vous ?</h1><p>Touchez votre nom pour ouvrir votre accueil.</p>
        <div class="grille-roles">${PERSONNES.map(([r, nom, sous]) => `<button class="bouton violet role" type="button" data-role="${r}"><span>${echap(nom)}</span><small>${echap(sous)}</small></button>`).join('')}</div>`);
      A.ecran.querySelectorAll('.role').forEach((b) => b.onclick = () => code(b.dataset.role));
    }

    // écran du code
    function code(r) {
      const demo = !verifie();
      A.page(`<h1>${echap(libelle(r))}</h1>
        ${demo ? `<p class="carte rappel" id="code-demo">Code de démonstration : pour l'instant n'importe quel code (ou Valider sans code) ouvre l'accès. Plus tard, chaque personne aura son propre code.</p>`
          : `<p>Tapez votre code.</p>`}
        <form id="form-code" autocomplete="off">
          <label for="code-saisie">Code</label>
          <input id="code-saisie" type="password" inputmode="numeric" autocomplete="off" maxlength="8" ${demo ? 'placeholder="Facultatif"' : ''}>
          <p class="erreur" id="code-erreur" role="alert"></p>
          <button class="bouton large orange" id="code-valider" type="submit">Valider</button>
        </form>
        <button class="bouton clair large" id="retour-roles" type="button">Changer de personne</button>`);
      let echecs = 0, bloque = false;
      const champ = $('#code-saisie'); champ.focus({ preventScroll: true });
      $('#retour-roles').onclick = () => { oublier(); choix(); };
      $('#form-code').onsubmit = async (ev) => {
        ev.preventDefault(); if (bloque) return;
        const saisi = champ.value.trim();
        if (demo || !aUnCode(r)) return ouvrir(r);
        if (await empreinte(r, saisi) === A.etat.codes[r]) return ouvrir(r);
        echecs++; champ.value = '';
        if (echecs >= 5) { bloque = true; $('#code-erreur').textContent = 'Trop d\'essais. Attendez 10 secondes.'; setTimeout(() => { bloque = false; echecs = 0; if ($('#code-erreur')) $('#code-erreur').textContent = ''; }, 10000); }
        else $('#code-erreur').textContent = 'Code faux. Recommencez.';
        champ.focus();
      };
    }

    // appelé quand personne n'est connecté : reprend la personne gardée, sinon montre le choix.
    // Rend vrai si l'accès est ouvert (l'appelant continue), faux si un écran a été affiché.
    function ouverture() {
      const r = souvenir();
      if (!r) { choix(); return false; }
      if (verifie() && aUnCode(r)) { code(r); return false; }
      sessionStorage.setItem('camping10_role', r);
      return true;
    }
    function changer() { oublier(); sessionStorage.removeItem('camping10_role'); }

    // ----- réglage des codes (réservé au patron, dans « Codes et sauvegarde ») -----
    function blocReglages() {
      return `<form class="carte" id="form-codes"><h2>Codes d'accès</h2>
        <p>Chaque personne peut avoir son code (4 à 8 chiffres). Les codes ne sont jamais gardés en clair sur l'appareil. Laissez une case vide pour ne rien changer.</p>
        ${PERSONNES.map(([r, nom]) => `<label for="code-${r}">${echap(nom)} <span class="petit">${aUnCode(r) ? '(code défini)' : '(pas de code)'}</span></label>
          <input id="code-${r}" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="new-password" placeholder="Nouveau code">
          ${aUnCode(r) ? `<label class="interrupteur" for="retire-${r}"><input type="checkbox" id="retire-${r}"> Retirer ce code</label>` : ''}`).join('')}
        <label class="interrupteur" for="codes-actifs"><input type="checkbox" id="codes-actifs" ${verifie() ? 'checked' : ''}> Demander le code à l'ouverture (désactivé : n'importe quel code ouvre l'accès)</label>
        <button class="bouton large" type="submit">Enregistrer les codes</button><p class="ok" id="codes-ok" role="status"></p></form>`;
    }
    function brancherReglages() {
      const f = $('#form-codes'); if (!f) return;
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const E = A.etat, z = $('#codes-ok'), nouveaux = {};
        for (const r of ROLES) {
          const v = $('#code-' + r).value.trim();
          if (v && !/^\d{4,8}$/.test(v)) { z.textContent = 'Le code de ' + libelle(r) + ' doit avoir de 4 à 8 chiffres.'; return; }
          if (v) nouveaux[r] = v;
        }
        for (const r of ROLES) {
          if (nouveaux[r]) E.codes[r] = await empreinte(r, nouveaux[r]);
          else if ($('#retire-' + r) && $('#retire-' + r).checked) E.codes[r] = '';
        }
        E.codesActifs = $('#codes-actifs').checked;
        if (A.enregistrer()) {
          const aucun = !ROLES.some(aUnCode);
          A.rafraichirReglages(E.codesActifs ? (aucun ? 'Vérification activée, mais aucun code n\'est défini : l\'accès reste libre.' : 'Codes enregistrés et vérification activée.') : 'Codes enregistrés (pas encore demandés).');
        }
      };
    }

    return { choix, code, ouverture, changer, ouvrir, souvenir, blocReglages, brancherReglages, libelle };
  };
})();
