// Remplit les listes du site depuis les mêmes données que l'appli (../donnees-demo.js, ../equipements.js, ../autour.js, ../restos.js).
// Si un fichier manque, le texte déjà présent dans la page reste affiché.
(function () {
  'use strict';
  function echap(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mettre(id, html) { var e = document.getElementById(id); if (e && html) e.innerHTML = html; }
  function metres(m) { return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'; }
  function pastille(s) { return '<span class="statut ' + (s === 'vérifié' ? 'ok' : 'conf') + '">' + (s === 'vérifié' ? 'confirmé' : 'à confirmer') + '</span>'; }

  var D = window.DEMO;
  if (D) {
    if (D.lienReserver) document.querySelectorAll('[data-reserver]').forEach(function (a) { a.href = D.lienReserver; });
    var x = D.existant || {};
    [['data-facebook', x.facebook], ['data-office', x.officeTourisme], ['data-site', x.site]].forEach(function (p) {
      if (p[1]) document.querySelectorAll('[' + p[0] + ']').forEach(function (a) { a.href = p[1]; });
    });
    if (x.site) document.querySelectorAll('[data-contact]').forEach(function (a) { a.href = x.site + '#contact'; });
    var docs = {};
    (x.documents || []).forEach(function (d) { docs[d[0]] = d[1]; });
    document.querySelectorAll('a[href$=".pdf"]').forEach(function (a) {
      var t = a.textContent;
      if (/Grille/.test(t) && docs['Grille de prix 2026']) a.href = docs['Grille de prix 2026'];
      else if (/Contrat/.test(t) && docs['Contrat de réservation 2026']) a.href = docs['Contrat de réservation 2026'];
      else if (/Plan/.test(t) && docs['Plan du camping']) a.href = docs['Plan du camping'];
    });
  }

  // Services : on regroupe les équipements par statut
  var E = window.EQUIP;
  if (E && E.liste && E.lieux) {
    var sur = [], conf = [];
    E.liste.forEach(function (it) {
      var cle = it[0], lib = it[1], statut = null, noms = [];
      Object.keys(E.lieux).forEach(function (l) {
        var v = E.lieux[l].items[cle];
        if (!v || v[0] !== 'oui') return;
        if (v[1] === 'vérifié') statut = 'vérifié'; else if (!statut) statut = 'à confirmer';
        if (noms.indexOf(E.lieux[l].nom) < 0 && l !== 'camping') noms.push(E.lieux[l].nom);
      });
      if (!statut) return;
      var ligne = '<li>' + echap(lib) + '' + '</li>';
      (statut === 'vérifié' ? sur : conf).push(ligne);
    });
    (E.autres || []).forEach(function (a) {
      if (/Prix|Capacit|Horaires/.test(a[0])) return;
      (a[2] === 'vérifié' ? sur : conf).push('<li><strong>' + echap(a[0]) + '</strong> : ' + echap(a[1]) + '</li>');
    });
    var h = '<div><h3>Confirmé</h3><ul>' + sur.join('') + '</ul></div><div><h3>À confirmer à l\'accueil</h3><ul>' + conf.join('') + '</ul>' +
      '<p class="petit">Mise à jour des données : ' + echap(E.maj || '') + '.</p></div>';
    mettre('liste-services', h);
  }

  var A = window.AUTOUR;
  if (A && A.agenda) {
    mettre('agenda', A.agenda.map(function (e) {
      return '<li><strong>' + echap(e.titre) + '</strong>' + pastille(e.statut) + '<br>' + echap(e.quand) + ' · ' + echap(e.ou) + '</li>';
    }).join(''));
  }
  if (A && A.lieux) {
    var phares = ['Parc des Dunes', 'Plage des Dunes', 'Vendée Miniature', 'Parc des Morinières', 'Dolmen de la Pierre Levée', 'Le Havre de la Gachère', 'Lac du Jaunay', 'Saint-Gilles-Croix-de-Vie'];
    var cartes = [];
    phares.forEach(function (n) {
      var l = A.lieux.filter(function (z) { return z.nom === n; })[0];
      if (!l) return;
      cartes.push('<article class="carte"><h3>' + echap(l.nom) + '</h3><p class="petit">' + echap(l.ville || '') + '</p><p>' + echap(l.texte || '') + '</p>' +
        '<p class="dist">' + (l.pied ? 'À pied : ' + metres(l.pied) + ' · ' : '') + (l.autoMin ? 'En voiture : ' + l.autoMin + ' min' : '') + '</p>' +
        (l.saison ? '<p class="petit">' + echap(l.saison) + '</p>' : '') +
        (l.site ? '<p><a href="' + echap(l.site) + '" rel="noopener">Site du lieu</a></p>' : '') + '</article>');
    });
    mettre('lieux', cartes.join(''));
  }
  var R = window.RESTOS;
  if (R && R.length) {
    mettre('restos', R.slice(0, 8).map(function (r) {
      return '<li><strong>' + echap(r.nom) + '</strong> · ' + echap(r.type) + (r.cuisine ? ' (' + echap(r.cuisine) + ')' : '') + ' · à ' + metres(r.vol) + '</li>';
    }).join(''));
  }
})();

// Photo absente ou introuvable : dessin « Photo pas encore disponible » à la place
document.addEventListener('error', function (e) {
  var i = e.target;
  if (i && i.tagName === 'IMG' && !i.dataset.manquante && !/logo/.test(i.getAttribute('src') || '')) {
    i.dataset.manquante = '1'; i.src = '../images/photo-manquante.svg'; i.alt = 'Photo pas encore disponible'; i.style.objectFit = 'contain';
  }
}, true);
