// Données de démonstration — TOUT EST FICTIF sauf ce qui est marqué « source ».
// Pour modifier les textes fixes (horaires, infos, balades, contact), changez ce fichier.
// Les événements et la caisse se modifient dans l'application (mode gérant).
window.DEMO = {
  // Lien du bouton « Réserver » : à renseigner (laisser vide tant qu'il n'est pas connu).
  lienReserver: 'https://premium-camplive.com/fr/campingamitieetnature',   // lien « Réserver » du site officiel
  contact: {
    texte: "Accueil du camping, aux heures d'ouverture.",
    telephone: '',   // à renseigner
    courriel: '',    // à renseigner
  },
  // Horaires affichés dans « Aujourd'hui ». Source : site officiel du camping (vérifié le 8/12/2026), sauf « fictif ».
  horaires: [
    { nom: 'Camping', quand: "Ouvert toute l'année", ou: 'nouvelle équipe 2026' },
    { nom: 'Piscine couverte et chauffée', quand: 'Tous les jours, du matin au soir', ou: 'du 1er avril au 30 septembre' },
    { nom: 'Pizza', quand: '18 h – 21 h', ou: 'food-truck, mardi et vendredi', fictif: true },
  ],
  infos: [
    { titre: "Ouvert toute l'année", texte: "Le camping est ouvert toute l'année (site officiel, 2026). 137 emplacements numérotés sur le plan officiel 2026. 11 mobil-homes à louer (site officiel)." },
    { titre: 'Piscine couverte et chauffée', texte: 'Ouverte du 1er avril au 30 septembre, tous les jours, du matin au soir. Verrière qui s\'ouvre aux beaux jours, pataugeoire sécurisée pour les petits, transats (site officiel du camping).' },
    { titre: 'Pain le matin', texte: "Dépôt de pain le matin (site officiel du camping, lu le 8/12/2026). Commande et heures : à l'accueil." },
    { titre: 'Pizza', texte: 'Food-truck pizza. Jours et horaires : mardi et vendredi, 18 h – 21 h (fictif).' },
    { titre: 'Laverie et espace bébé', texte: "Laverie avec machine à laver, sanitaires accessibles aux personnes handicapées et espace bébé (site officiel du camping). Tarifs de la laverie à l'accueil." },
    { titre: 'Wi-Fi', texte: "Wi-Fi payant. Tarifs et code à l'accueil." },
    { titre: 'Animaux', texte: 'Les animaux sont acceptés (office de tourisme du Pays de Saint-Gilles).' },
    { titre: 'Plage', texte: 'Plage des Dunes à 500 m (site officiel du camping ; 600 m sur le plan officiel). Écoles de surf sur la plage.' },
    { titre: 'Le camping', texte: 'Camping associatif depuis 1955, classé 2 étoiles, environ 80 emplacements semi-ombragés sur 2 hectares, 11 mobil-homes de 2 ou 3 chambres (site officiel du camping).' },
    { titre: 'Paiements acceptés', texte: 'Carte bancaire, espèces, chèques vacances, virement ; camping agréé Vacaf (site officiel du camping).' },
    { titre: 'Accessibilité', texte: 'Camping accessible aux personnes à mobilité réduite, sauf les locations (site officiel du camping).' },
    { titre: 'Pétanque', texte: "Terrain de pétanque du camping : la Place des Boulistes. Concours de pétanque en saison (site du camping) : dates et inscriptions à l'accueil." },
    { titre: 'Parc des Dunes', texte: "Parc d'attractions juste à côté du camping : environ 630 m à pied par la route." },
  ],
  // Balades à pied. Distance calculée sur la maquette 3D (données IGN et OpenStreetMap).
  balades: [
    { nom: 'La plage des Dunes', depart: 'Entrée du camping', metres: 810, minutes: 11, image: 'images/chemin-plage.webp',
      source: "Tracé calculé sur les chemins IGN et OpenStreetMap jusqu'à l'arrivée sur le sable, à 4,5 km/h. Photo aérienne IGN.",
      etapes: ["Sortir par l'entrée, rue du Gournail", 'Suivre la rue jusqu\'au parking de la plage', 'Prendre le chemin dans la dune : la plage des Dunes est au bout'] },
  ],
  // Événements de départ (dates : jours après aujourd'hui).
  evenements: [
    { jour: 0, heure: '21:00', type: 'Soirée', titre: 'Soirée guinguette', texte: 'Musique et lampions sur la place.', photo: 'images/camping/soiree.jpg' },
    { jour: 0, heure: '16:00', type: 'Spectacle', titre: 'Spectacle de magie', texte: 'Pour les enfants, devant la piscine.', photo: 'images/demo-spectacle.svg' },
    { jour: 1, heure: '18:30', type: 'Animation', titre: 'Pizza party', texte: 'Le food-truck vient au camping.', photo: 'images/demo-pizza.jpg' },
  ],
  // Boutons de caisse de départ.
  boutons: [
    { nom: 'Glace', prix: 2, categorie: 'Glaces', couleur: '#E6DB55', forme: 'arrondi', police: 'titres', taille: 'grand', affichage: 'texte' },
    { nom: 'Boisson', prix: 1.5, categorie: 'Boissons', couleur: '#789CF2', forme: 'arrondi', police: 'titres', taille: 'grand', affichage: 'texte' },
    { nom: 'Crêpe', prix: 2.5, categorie: 'Snack', couleur: '#FE8D4F', forme: 'rond', police: 'titres', taille: 'grand', affichage: 'texte' },
    { nom: 'Pizza', prix: 9, categorie: 'Snack', couleur: '#C02B0A', forme: 'carre', police: 'titres', taille: 'grand', affichage: 'photo-texte', photo: 'images/demo-pizza.jpg' },
  ],
  // Arrivées du jour : personnes fictives.
  arrivees: [
    { emplacement: 'MH 12', nom: 'Famille A (fictif)', personnes: 4, heure: '15:00' },
    { emplacement: 'T 3', nom: 'M. B (fictif)', personnes: 2, heure: '16:30' },
    { emplacement: 'MH 7', nom: 'Famille C (fictif)', personnes: 5, heure: '17:00' },
  ],
};
