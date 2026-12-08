// Données réservées à l'appli du personnel (non envoyées aux téléphones des campeurs).
// Elles complètent window.DEMO (donnees-demo.js).
Object.assign(window.DEMO, {
  // Boutons de caisse de départ.
  boutons: [
    { nom: 'Glace', prix: 2, categorie: 'Glaces', couleur: '#E6DB55', forme: 'arrondi', police: 'titres', taille: 'grand', affichage: 'texte' },
    { nom: 'Boisson', prix: 1.5, categorie: 'Boissons', couleur: '#789CF2', forme: 'arrondi', police: 'titres', taille: 'grand', affichage: 'texte' },
    { nom: 'Crêpe', prix: 2.5, categorie: 'Plats chauds', prep: 10, couleur: '#FE8D4F', forme: 'rond', police: 'titres', taille: 'grand', affichage: 'texte' },
    { nom: 'Pizza', prix: 9, categorie: 'Plats chauds', prep: 10, couleur: '#C02B0A', forme: 'carre', police: 'titres', taille: 'grand', affichage: 'photo-texte', photo: 'images/demo-pizza.jpg' },
  ],
  // Exemples pour essayer : chargés seulement à la demande du gérant, jamais créés d'office.
  exemples: {
    evenements: [
      { jour: 0, heure: '21:00', type: 'Soirée', titre: 'Soirée guinguette', texte: 'Musique et lampions sur la place.', photo: 'images/camping/soiree.jpg' },
      { jour: 0, heure: '16:00', type: 'Spectacle', titre: 'Spectacle de magie', texte: 'Pour les enfants, devant la piscine.', photo: 'images/demo-spectacle.svg' },
      { jour: 1, heure: '18:30', type: 'Animation', titre: 'Soirée pizzas', texte: 'Venez goûter.', photo: 'images/demo-pizza.jpg' },
    ],
    arrivees: [
      { emplacement: 'MH 12', nom: 'Famille A', personnes: 4, heure: '15:00' },
      { emplacement: 'T 3', nom: 'M. B', personnes: 2, heure: '16:30' },
      { emplacement: 'MH 7', nom: 'Famille C', personnes: 5, heure: '17:00' },
    ],
  },
});
