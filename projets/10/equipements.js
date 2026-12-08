// Équipements du camping, bâtiment par bâtiment. Mis à jour le 8 décembre 2026.
// statut : « vérifié » = écrit sur le site du camping ou le plan officiel ; « à confirmer » = avis de campeurs ou guide, à vérifier sur place.
// Le gérant peut compléter ou corriger chaque ligne dans l'appli (Gérant → Plan → Équipements des bâtiments).
window.EQUIP = {
  maj: '8 décembre 2026',
  liste: [
    ['wc', 'Toilettes'], ['douches', 'Douches à eau chaude'], ['lavabos', 'Lavabos'], ['pmr', 'Accès personnes handicapées'],
    ['bebe', 'Espace bébé'], ['vaisselle', 'Bacs à vaisselle'], ['vaisselle_mer', 'Bacs à vaisselle à l\'eau de mer'], ['linge', 'Bacs à linge'],
    ['laverie', 'Machine à laver le linge'], ['sechage', 'Sèche-linge'], ['chauffage', 'Sanitaires chauffés'],
    ['vidange', 'Vidange des toilettes de camping-car'], ['eaux_usees', 'Vidange des eaux usées de camping-car'], ['eau_cc', 'Plein d\'eau pour camping-car'],
    ['points_eau', 'Points d\'eau potable'], ['wifi', 'Wifi'], ['tri', 'Tri des déchets'],
  ],
  // valeur : 'oui', 'non' ou absente (= non renseigné, à demander à l'accueil)
  lieux: {
    refuge: { nom: 'Refuge (sanitaires)', items: {
      wc: ['oui', 'vérifié', 'Plan officiel du camping 2026 : bloc sanitaires'] } },
    central: { nom: 'Sanitaires, laverie, accès handicapé', items: {
      wc: ['oui', 'vérifié', 'Plan officiel du camping 2026 : bloc sanitaires'],
      pmr: ['oui', 'vérifié', 'Site du camping (« blocs sanitaires récents et PMR ») et plan officiel'],
      laverie: ['oui', 'vérifié', 'Site du camping (« une laverie avec machine à laver ») et plan officiel'] } },
    est: { nom: 'Sanitaires (près de l\'accueil)', items: {
      wc: ['oui', 'vérifié', 'Plan officiel du camping 2026 : bloc sanitaires près de l\'entrée'] } },
    poubelles: { nom: 'Local poubelle', items: {
      tri: ['oui', 'à confirmer', 'Document transmis au gérant, source non indiquée'] } },
    camping: { nom: 'Tout le camping', items: {
      chauffage: ['oui', 'à confirmer', 'Fiche toocamp (ancienne)'],
      vidange: ['oui', 'à confirmer', 'Fiche campercontact (2026) : endroit non précisé'],
      eaux_usees: ['oui', 'à confirmer', 'Fiche campercontact (2026)'],
      eau_cc: ['oui', 'à confirmer', 'Fiche campercontact (2026)'],
      wifi: ['oui', 'vérifié', 'Site du camping : Wifi payant, code et tarif à l\'accueil'],
      bebe: ['oui', 'vérifié', 'Site du camping : espace bébé (bloc non précisé)'],
      pmr: ['oui', 'vérifié', 'Site du camping'],
      laverie: ['oui', 'vérifié', 'Site du camping'] } },
  },
  autres: [
    ['Camping-cars', '10 emplacements camping-car, label « Stop Accueil Camping-Car » (office de tourisme, 2026). Longueur conseillée : 7 m maximum (campercontact).', 'vérifié', 'Office de tourisme du Pays de Saint-Gilles (2026) ; longueur : campercontact'],
    ['Jeux et loisirs', 'Aire de jeux pour les enfants, tables de ping-pong, salle d\'animation, terrain de pétanque (Place des Boulistes).', 'vérifié', 'Site officiel du camping et plan officiel 2026'],
    ['Horaires de l\'accueil', '9 h – 12 h et 14 h – 18 h.', 'à confirmer', 'Document transmis au gérant, source non indiquée ; absent du site officiel'],
    ['Piscine', 'Bassin couvert et chauffé avec verrière ouvrable et pataugeoire, du 1er avril au 30 septembre. Pas de bassin extérieur ni de toboggan sur le site officiel.', 'vérifié', 'Site officiel du camping'],
    ['Prix de base 2026', 'Emplacement nu + 1 voiture + 2 personnes : de 26,50 € à 28,40 € la nuit ; mobil-home : de 311 € à 847 € la semaine (office de tourisme, 2026). Taxe de séjour : à l\'accueil.', 'vérifié', 'Office de tourisme du Pays de Saint-Gilles (2026)'],
    ['Capacité', '137 emplacements : 80 emplacements nus, 10 camping-cars, 13 mobil-homes à louer, 40 résidentiels.', 'vérifié', 'Office de tourisme du Pays de Saint-Gilles'],
  ],
};
// fusion avec les corrections du gérant enregistrées sur cet appareil
(function () {
  try {
    const e = JSON.parse(localStorage.getItem('camping10') || '{}').equipements;
    if (!e) return;
    for (const lieu in e) for (const cle in e[lieu]) {
      const L = window.EQUIP.lieux[lieu]; if (!L) continue;
      const v = e[lieu][cle];
      if (v === '?') delete L.items[cle]; else L.items[cle] = [v, 'vérifié', 'Renseigné par le gérant'];
    }
  } catch (x) { /* rien */ }
})();
// lieu du plan → clé
window.EQUIP.cle = function (nom) {
  if (/Refuge/.test(nom)) return 'refuge';
  if (/laverie/i.test(nom)) return 'central';
  if (/^Sanitaires$/.test(nom)) return 'est';
  if (/poubelle/i.test(nom)) return 'poubelles';
  return null;
};
// texte d'une fiche (HTML) ; echap : fonction d'échappement
window.EQUIP.fiche = function (cle, echap, court) {
  const E = window.EQUIP, L = E.lieux[cle]; if (!L) return '';
  const oui = [], conf = [], non = [];
  for (const [k, lib] of E.liste) {
    const it = L.items[k];
    if (!it) { if (cle !== 'poubelles') non.push(lib); continue; }
    (it[1] === 'vérifié' ? oui : conf).push(`<li><b>${it[0] === 'oui' ? 'Oui' : 'Non'}</b> : ${echap(lib)}<br><small>${echap(it[2])}</small></li>`);
  }
  let h = '';
  if (oui.length) h += `<p><b>Équipements</b></p><ul class="equip">${oui.join('')}</ul>`;
  if (conf.length) h += `<p><b>À confirmer sur place</b></p><ul class="equip">${conf.join('')}</ul>`;
  if (non.length && !court) h += `<p class="petit">Pas encore renseigné : ${non.map(echap).join(', ')}. Demandez à l'accueil.</p>`;
  return h;
};
