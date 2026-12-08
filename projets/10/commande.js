// Suivi de commande côté client : « Ma commande » et la page d'une commande (état en direct).
// Chargé par les deux applis (campeurs et personnel). Les prévenances arrivent par ntfy (internet) et par la liaison Wi-Fi de l'accueil.
(function () {
  'use strict';
  const NTFY = 'https://ntfy.sh/';
  const MENTION_NTFY = 'Notification par un service gratuit (ntfy.sh) ; seul le numéro de commande est envoyé.';
  window.CommandeModule = function (A) {
    const $ = A.$, echap = A.echap;
    const sources = []; let minuteurs = []; let arretRelais = null; let ctxSon = null;
    function nettoyer() {
      sources.splice(0).forEach((s) => { try { s.close(); } catch (e) { /* rien */ } }); minuteurs.forEach(clearInterval); minuteurs = [];
      if (arretRelais) { try { arretRelais(); } catch (e) { /* rien */ } arretRelais = null; }
    }
    // <personnel>
    const lireLocal = () => { try { return JSON.parse(localStorage.getItem('camping10')) || {}; } catch (e) { return {}; } };
    // </personnel>
    const aujourdhui = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
    function ecouter(sujet, surMsg, surEtat) {
      try {
        const es = new EventSource(NTFY + sujet + '/sse?since=12h'); sources.push(es);
        es.onmessage = (e) => { try { const j = JSON.parse(e.data); if (j.event && j.event !== 'message') return; surMsg(JSON.parse(j.message)); } catch (x) { /* ignoré */ } };
        es.onopen = () => surEtat(true); es.onerror = () => surEtat(false);
      } catch (e) { surEtat(false); }
    }
    function bip(n = 1) { try { ctxSon = ctxSon || new (window.AudioContext || window.webkitAudioContext)(); for (let i = 0; i < n; i++) { const o = ctxSon.createOscillator(), g = ctxSon.createGain(); o.connect(g); g.connect(ctxSon.destination); o.frequency.value = 880; g.gain.value = 0.2; o.start(ctxSon.currentTime + i * 0.35); o.stop(ctxSon.currentTime + i * 0.35 + 0.2); } } catch (e) { /* pas de son */ } }
    const LIBELLES = { prepa: ['En préparation', 'Nous préparons votre commande.'], bientot: ['Bientôt prête', 'Encore un petit instant.'], prete: ['Prête !', 'Venez la chercher au comptoir.'], remise: ['Remise', 'Bon appétit !'], annulee: ['Annulée', 'Cette commande est annulée.'] };
    function ecranClientCommande(sujet, num) {
      nettoyer();
      const m = /^camping-an-([a-z0-9]+)-(\d{4}-\d\d-\d\d)-(\d+)$/.exec(sujet || '');
      if (!m || String(m[3]) !== String(num)) { A.page('<h1>Ma commande</h1><p class="carte">Ce lien ne marche pas. Scannez de nouveau le code de votre ticket.</p><a class="bouton large" href="#macommande">Taper mon numéro</a>'); return; }
      try { localStorage.setItem('camping10_vendeur', m[1]); } catch (e) { /* rien */ }
      let etat = '', dernier = '';
      A.page(`<h1>Commande n° ${echap(num)}</h1><div class="carte etat-client" id="etat-client" aria-live="assertive"><p class="etat-gros" id="etat-gros">Recherche...</p><p id="etat-detail"></p></div>
        <div class="carte"><button class="bouton large orange" id="notif">Me prévenir sur ce téléphone (son et notification)</button><p class="petit" id="notif-r" role="status"></p><p class="petit">${MENTION_NTFY}</p><p class="petit" id="hors"></p></div>
        <a class="bouton large clair" href="#aujourdhui">Retour à l'accueil</a>`);
      const poser = (e, signaler) => {
        if (!e || e === dernier) return; const avant = dernier; dernier = e; const l = LIBELLES[e] || [e, ''];
        $('#etat-gros').textContent = l[0]; $('#etat-detail').textContent = l[1]; const z = $('#etat-client'); z.className = 'carte etat-client ' + e;
        if (avant && (e === 'prete' || e === 'bientot')) {
          if (navigator.vibrate) navigator.vibrate([300, 150, 300]); bip(e === 'prete' ? 3 : 1);
          if ('Notification' in window && Notification.permission === 'granted') { try { navigator.serviceWorker && navigator.serviceWorker.getRegistration().then((r) => r ? r.showNotification('Commande n° ' + num, { body: l[0] }) : new Notification('Commande n° ' + num, { body: l[0] })).catch(() => new Notification('Commande n° ' + num, { body: l[0] })); } catch (x) { try { new Notification('Commande n° ' + num, { body: l[0] }); } catch (y) { /* rien */ } } }
        }
      };
      $('#notif').onclick = async () => { bip(1); if (navigator.vibrate) navigator.vibrate(100); if (!('Notification' in window)) { $('#notif-r').textContent = 'Les notifications ne marchent pas sur ce téléphone. Le son et la vibration restent actifs.'; return; } const p = await Notification.requestPermission(); $('#notif-r').textContent = p === 'granted' ? 'C\'est activé.' : 'Notifications refusées. Gardez cette page ouverte : le son et la vibration marchent.'; };
      // <personnel>
      const local = () => { const L = lireLocal(); if (L.reglCaisse && L.reglCaisse.idAppareil === m[1]) { const c = (L.commandes || []).find((x) => x.jour === m[2] && x.num === Number(num)); if (c) poser(c.etat); } };
      local(); minuteurs.push(setInterval(local, 1500));
      // </personnel>
      ecouter(sujet, (x) => { if (Number(x.num) === Number(num)) poser(x.etat); }, (ok) => { $('#hors').textContent = ok ? '' : 'Pas de connexion internet : demandez au comptoir.'; });
      // liaison Wi-Fi de l'accueil : « commande-prete » (en plus de ntfy)
      if (window.Relais) arretRelais = window.Relais.ecouter((el) => { if (el && el.type === 'commande-prete' && (el.sujet === sujet || (Number(el.num) === Number(num) && el.jour === m[2]))) poser(el.etat); });
    }
    function ecranMaCommande() {
      nettoyer();
      const v = localStorage.getItem('camping10_vendeur');
      A.page(`<h1>Ma commande</h1><form class="carte" id="form-mc"><label for="mc-num">Numéro de ma commande (sur le ticket)</label><input id="mc-num" type="number" inputmode="numeric" min="1" required>
        <button class="bouton large orange gros-bouton" type="submit">Suivre ma commande</button><p class="erreur" id="mc-err" role="alert"></p></form>
        <p class="petit carte">${v ? 'Taper le numéro suffit.' : 'La première fois, scannez le code (QR) de votre ticket avec l\'appareil photo.'}</p>`);
      $('#form-mc').onsubmit = (e) => { e.preventDefault(); const n = parseInt($('#mc-num').value, 10); if (!v) { $('#mc-err').textContent = 'Scannez d\'abord le code de votre ticket.'; return; } location.hash = '#commande/camping-an-' + v + '-' + aujourdhui() + '-' + n + '/' + n; };
    }

    return { nettoyer, client: ecranClientCommande, maCommande: ecranMaCommande };
  };
})();
