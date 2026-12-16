// TOUT ce qui change d'un commerce à l'autre est dans ce seul fichier.
// Commerce de démonstration : entièrement fictif.
window.COMMERCE = {
  nom: 'Chez Démo',
  metier: 'Restaurant (commerce fictif de démonstration)',
  phrase: 'Cuisine maison, produits du marché.',
  couleurs: { principale: '#7a1f2b', fonce: '#3d0f16', accent: '#f0b429', fond: '#faf6f1' },
  adresse: '1 place de la Démonstration, 00000 Ville-Exemple',   // à compléter
  telephone: '',        // à compléter (vide = le bouton Appeler n'apparaît pas)
  reserver: '',         // lien de réservation, à compléter (vide = pas de bouton)
  signalement: '',      // adresse où envoyer les erreurs signalées, à compléter
  // Horaires : pour chaque jour, une liste de créneaux [ouverture, fermeture]. Liste vide = fermé.
  horaires: {
    lundi: [],
    mardi: [['12:00', '14:00'], ['19:00', '22:00']],
    mercredi: [['12:00', '14:00'], ['19:00', '22:00']],
    jeudi: [['12:00', '14:00'], ['19:00', '22:00']],
    vendredi: [['12:00', '14:00'], ['19:00', '23:00']],
    samedi: [['12:00', '14:30'], ['19:00', '23:00']],
    dimanche: [['12:00', '15:00']],
  },
  fermetures: [ /* { du: '2027-01-01', au: '2027-01-07', texte: 'Congés annuels' } */ ],
  titreCarte: 'La carte',
  carte: [
    { rubrique: 'Entrées', lignes: [['Soupe du jour', '6,00 €'], ['Assiette de crudités', '7,50 €']] },
    { rubrique: 'Plats', lignes: [['Plat du jour', '13,50 €', 'Change chaque midi'], ['Poisson du marché', '17,00 €'], ['Assiette végétarienne', '12,00 €']] },
    { rubrique: 'Desserts', lignes: [['Tarte maison', '5,50 €'], ['Glace deux boules', '4,00 €']] },
  ],
  actualites: [
    { date: '2026-12-16', titre: 'Menu de fêtes', texte: 'Menu de fêtes sur réservation (exemple fictif).' },
  ],
  reseaux: [ /* ['Facebook', 'https://…'], ['Instagram', 'https://…'] */ ],
  sections: [
    { titre: 'Bon à savoir', lignes: ['Terrasse en été', 'Chaises hautes pour les enfants', 'Paiement par carte accepté'] },
  ],
};
