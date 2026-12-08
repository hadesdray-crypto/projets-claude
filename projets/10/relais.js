/* Relais du camping : échanges entre téléphones par le Wi-Fi du camping, sans internet ni compte.
   La tablette de l'accueil (appli « personnel ») garde les éléments ; les téléphones des campeurs
   (appli cliente) lui en envoient et lisent les nouveaux. Hors appli Android, tout répond proprement
   sans erreur (disponible() = false). */
(function () {
  'use strict';

  var PORT = 8765;
  var CLE_ADRESSE = 'camping10_relais';
  var CLE_APPAREIL = 'camping10_relais_appareil';
  var CLE_ATTENTE = 'camping10_relais_attente';
  var CLE_SEQ = 'camping10_relais_seq';
  var DELAI_MAX = 8000;      // attente maximale d'une réponse de l'appli
  var MAX_ATTENTE = 500;     // éléments gardés hors ligne
  var MAX_VUS = 1000;        // identifiants déjà remis, retenus pour ne rien remettre deux fois

  var Relais = {};
  window.Relais = Relais;
  Relais.delaiReleve = 15000; // relève toutes les 15 secondes quand la page est visible

  // ---------- petits outils ----------
  function lire(cle) { try { return window.localStorage.getItem(cle); } catch (e) { return null; } }
  function ecrire(cle, v) { try { window.localStorage.setItem(cle, v); } catch (e) { } }
  function effacer(cle) { try { window.localStorage.removeItem(cle); } catch (e) { } }
  function pont() { try { return window.AppCamping || null; } catch (e) { return null; } }
  function adresseValide(ip) { return typeof ip === 'string' && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip); }
  function aleatoire() { return Math.random().toString(36).slice(2, 10); }

  function appareil() {
    var a = lire(CLE_APPAREIL);
    if (!a) { a = 'a' + Date.now().toString(36) + aleatoire(); ecrire(CLE_APPAREIL, a); }
    return a;
  }

  // identifiant anonyme de cet appareil (sert de destinataire pour les réponses du camping)
  Relais.appareil = appareil;

  function fileAttente() {
    try {
      var t = JSON.parse(lire(CLE_ATTENTE) || '[]');
      return Object.prototype.toString.call(t) === '[object Array]' ? t : [];
    } catch (e) { return []; }
  }
  function sauverAttente(f) { ecrire(CLE_ATTENTE, JSON.stringify(f)); }

  function seqLu() { var n = parseInt(lire(CLE_SEQ) || '0', 10); return isNaN(n) || n < 0 ? 0 : n; }
  function sauverSeq(n) { ecrire(CLE_SEQ, String(n)); }

  // ---------- appels vers l'appli Android (réponse asynchrone par _retour) ----------
  var enAttenteReponse = {};
  var compteur = 0;

  function appeler(nom, args) {
    return new Promise(function (resolve, reject) {
      var p = pont();
      if (!p || typeof p[nom] !== 'function') { reject(new Error('indisponible')); return; }
      var cle = 'r' + (++compteur) + '_' + aleatoire();
      var minuterie = setTimeout(function () {
        if (enAttenteReponse[cle]) { delete enAttenteReponse[cle]; reject(new Error('delai')); }
      }, DELAI_MAX);
      enAttenteReponse[cle] = { resolve: resolve, reject: reject, minuterie: minuterie };
      try {
        p[nom].apply(p, [cle].concat(args));
      } catch (e) {
        clearTimeout(minuterie);
        delete enAttenteReponse[cle];
        reject(e);
      }
    });
  }

  Relais._retour = function (cle, texte, ok) {
    var a = enAttenteReponse[cle];
    if (!a) return;
    clearTimeout(a.minuterie);
    delete enAttenteReponse[cle];
    if (ok) a.resolve(texte); else a.reject(new Error(String(texte)));
  };

  // ---------- état de l'appareil ----------
  Relais.disponible = function () {
    var p = pont();
    return !!(p && typeof p.relaisLire === 'function');
  };

  Relais.estRelais = function () {
    var p = pont();
    if (!p || typeof p.relaisEtat !== 'function') return false;
    try { return JSON.parse(p.relaisEtat()).actif === true; } catch (e) { return false; }
  };

  Relais.adresse = function () {
    if (Relais.estRelais()) return '127.0.0.1';
    var a = lire(CLE_ADRESSE);
    return adresseValide(a) ? a : '';
  };

  Relais.choisirAdresse = function (ip) {
    ip = String(ip || '').replace(/^\s+|\s+$/g, '');
    if (!adresseValide(ip)) return false;
    ecrire(CLE_ADRESSE, ip);
    return true;
  };

  Relais.enAttente = function () { return fileAttente().length; };

  // ---------- recherche du relais ----------
  var connexionEnCours = null;

  function pinger(ip) {
    return appeler('relaisPing', [ip]).then(function (t) {
      var r = JSON.parse(t);
      if (!r || r.ok !== true) throw new Error('pas un relais');
      return ip;
    });
  }

  // premier de la liste qui répond
  function premierQuiRepond(liste) {
    return new Promise(function (resolve) {
      var restant = liste.length;
      var fini = false;
      if (!restant) { resolve(null); return; }
      liste.forEach(function (ip) {
        pinger(ip).then(function (a) {
          if (!fini) { fini = true; resolve(a); }
        }, function () {
          restant--;
          if (restant === 0 && !fini) { fini = true; resolve(null); }
        });
      });
    });
  }

  Relais.connecter = function () {
    if (!Relais.disponible()) return Promise.resolve(null);
    if (Relais.estRelais()) return Promise.resolve('127.0.0.1');
    if (connexionEnCours) return connexionEnCours;
    var connue = Relais.adresse();
    var essai = connue ? pinger(connue).then(function (a) { return a; }, function () { return null; }) : Promise.resolve(null);
    connexionEnCours = essai.then(function (a) {
      if (a) return a;
      return appeler('relaisDecouvrir', []).then(function (t) {
        var liste = [];
        try { liste = JSON.parse(t); } catch (e) { }
        liste = liste.filter(adresseValide);
        return premierQuiRepond(liste);
      }, function () { return null; });
    }).then(function (a) {
      connexionEnCours = null;
      if (a) ecrire(CLE_ADRESSE, a);
      return a;
    }, function () {
      connexionEnCours = null;
      return null;
    });
    return connexionEnCours;
  };

  // adresse utilisable maintenant (cherche le relais s'il le faut)
  function adresseOuChercher() {
    var a = Relais.adresse();
    if (a) return Promise.resolve(a);
    return Relais.connecter();
  }

  // ---------- envoi avec file d'attente ----------
  var envoiEnCours = null;

  // erreur définitive (message refusé) : inutile de le renvoyer
  function refuse(e) { return /Erreur 4\d\d/.test(String(e && e.message)); }

  function viderAttente() {
    if (envoiEnCours) return envoiEnCours;
    if (!Relais.disponible() || !fileAttente().length) return Promise.resolve(fileAttente().length);
    function suite() {
      var f = fileAttente();
      if (!f.length) return Promise.resolve(0);
      return adresseOuChercher().then(function (ip) {
        if (!ip) return f.length;
        return appeler('relaisEnvoyer', [ip, JSON.stringify(f[0])]).then(function () {
          var g = fileAttente();
          if (g.length && g[0].id === f[0].id) g.shift();
          sauverAttente(g);
          return suite();
        }, function (e) {
          if (refuse(e)) {
            var g = fileAttente();
            if (g.length && g[0].id === f[0].id) g.shift();
            sauverAttente(g);
            return suite();
          }
          // relais injoignable : on retentera, et on cherchera de nouveau le relais
          if (!Relais.estRelais()) effacer(CLE_ADRESSE);
          return f.length;
        });
      });
    }
    envoiEnCours = suite().then(function (n) { envoiEnCours = null; return n; }, function () { envoiEnCours = null; return fileAttente().length; });
    return envoiEnCours;
  }

  // Résultat : { envoye: vrai si le relais a confirmé, enAttente: nombre d'éléments restant à envoyer, id }
  Relais.envoyer = function (objet) {
    var el = {};
    if (objet && typeof objet === 'object') { for (var k in objet) { if (Object.prototype.hasOwnProperty.call(objet, k)) el[k] = objet[k]; } }
    else el.valeur = objet;
    if (el.id === undefined || el.id === null || el.id === '') el.id = Date.now().toString(36) + aleatoire() + aleatoire();
    el.de = appareil();
    el.quand = Date.now();
    if (!Relais.disponible()) return Promise.resolve({ envoye: false, enAttente: 0, id: el.id, indisponible: true });
    var f = fileAttente();
    f.push(el);
    while (f.length > MAX_ATTENTE) f.shift();
    sauverAttente(f);
    demarrerMinuterie();
    return viderAttente().then(function (reste) {
      var encore = fileAttente().some(function (x) { return x.id === el.id; });
      return { envoye: !encore, enAttente: fileAttente().length, id: el.id };
    });
  };

  // ---------- lecture des nouveaux éléments ----------
  var auditeurs = [];
  var vus = {};
  var vusOrdre = [];
  var lectureEnCours = null;
  var dernierEtatBon = true;

  function retenir(id) {
    if (vus[id]) return false;
    vus[id] = true; vusOrdre.push(id);
    if (vusOrdre.length > MAX_VUS) delete vus[vusOrdre.shift()];
    return true;
  }

  function remettre(entree) {
    var d = entree.donnee;
    var el = {};
    if (d && typeof d === 'object') { for (var k in d) { if (Object.prototype.hasOwnProperty.call(d, k)) el[k] = d[k]; } }
    el.seq = entree.seq;
    // un élément sans identifiant n'arrive pas par ce relais ; on se protège quand même
    if (d && d.id !== undefined && !retenir(String(d.id))) return;
    auditeurs.slice().forEach(function (f) { try { f(el); } catch (e) { } });
  }

  function releve(tours, remisAZero) {
    return adresseOuChercher().then(function (ip) {
      if (!ip) { dernierEtatBon = false; return false; }
      var depuis = seqLu();
      return appeler('relaisLire', [ip, depuis]).then(function (t) {
        var r = JSON.parse(t);
        dernierEtatBon = true;
        if (typeof r.seq === 'number' && r.seq < depuis && !remisAZero) {
          // le relais a perdu ses données (tablette remise à zéro) : on relit depuis le début
          sauverSeq(0);
          return releve(tours, true);
        }
        var liste = r.elements || [];
        var dernier = depuis;
        liste.forEach(function (e) {
          if (typeof e.seq !== 'number' || e.seq <= dernier) return;
          remettre(e);
          dernier = e.seq;
          sauverSeq(dernier);
        });
        if (typeof r.seq === 'number' && r.seq > dernier && !liste.length) { dernier = r.seq; sauverSeq(dernier); }
        // réponse limitée par le relais : on continue tout de suite
        if (liste.length && typeof r.seq === 'number' && tours < 40 && liste.length >= 500) return releve(tours + 1, remisAZero);
        return true;
      }, function () {
        dernierEtatBon = false;
        if (!Relais.estRelais()) effacer(CLE_ADRESSE);
        return false;
      });
    });
  }

  function lireNouveaux() {
    if (!Relais.disponible() || !auditeurs.length) return Promise.resolve(false);
    if (lectureEnCours) return lectureEnCours;
    lectureEnCours = releve(0, false).then(function (b) { lectureEnCours = null; return b; }, function () { lectureEnCours = null; return false; });
    return lectureEnCours;
  }

  // Une relève complète : renvoie ce qui attend, puis lit les nouveaux
  Relais.actualiser = function () {
    return viderAttente().then(function () { return lireNouveaux(); }, function () { return false; });
  };

  // Chaque nouvel élément (le contenu envoyé + seq) arrive une seule fois. Renvoie une fonction pour arrêter d'écouter.
  Relais.ecouter = function (fonction) {
    if (typeof fonction !== 'function') return function () { };
    if (!Relais.disponible()) return function () { };
    auditeurs.push(fonction);
    demarrerMinuterie();
    lireNouveaux();
    return function () {
      var i = auditeurs.indexOf(fonction);
      if (i >= 0) auditeurs.splice(i, 1);
    };
  };

  // ---------- relève régulière ----------
  var minuterie = null;
  var ecouteursPage = false;

  function pageVisible() {
    try { return !document.visibilityState || document.visibilityState === 'visible'; } catch (e) { return true; }
  }
  function tic() {
    if (pageVisible()) Relais.actualiser();
  }
  function demarrerMinuterie() {
    if (!Relais.disponible()) return;
    if (!minuterie) minuterie = setInterval(tic, Relais.delaiReleve);
    if (!ecouteursPage) {
      ecouteursPage = true;
      try { document.addEventListener('visibilitychange', function () { if (pageVisible()) tic(); }); } catch (e) { }
      try { window.addEventListener('focus', function () { tic(); }); } catch (e) { }
    }
  }

  // ---------- test pour l'utilisateur ----------
  Relais.tester = function () {
    if (!Relais.disponible()) {
      return Promise.resolve('Cet appareil ne peut pas joindre le relais du camping. Utilisez l’appli du camping installée sur le téléphone.');
    }
    var attente = Relais.enAttente();
    var suffixe = attente ? ' ' + attente + (attente > 1 ? ' messages attendent' : ' message attend') + ' d’être envoyé' + (attente > 1 ? 's.' : '.') : '';
    if (Relais.estRelais()) {
      var n = 0;
      try { n = JSON.parse(pont().relaisEtat()).nombre || 0; } catch (e) { }
      return Promise.resolve('Cette tablette est le relais du camping. Il garde ' + n + (n > 1 ? ' éléments.' : ' élément.'));
    }
    return Relais.connecter().then(function (ip) {
      if (!ip) {
        return 'Aucun relais trouvé. Le Wi-Fi du camping ne laisse peut-être pas les appareils se parler entre eux : demandez à l’accueil.' + suffixe;
      }
      var t0 = Date.now();
      return pinger(ip).then(function () {
        var ms = Date.now() - t0;
        return 'Relais trouvé (adresse ' + ip + '). Il répond en ' + ms + ' millisecondes.' + suffixe;
      }, function () {
        return 'Un relais a été trouvé (adresse ' + ip + ') mais il ne répond plus. Réessayez dans un instant ou demandez à l’accueil.' + suffixe;
      });
    }, function () {
      return 'Aucun relais trouvé. Le Wi-Fi du camping ne laisse peut-être pas les appareils se parler entre eux : demandez à l’accueil.' + suffixe;
    });
  };
})();
