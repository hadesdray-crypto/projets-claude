// Textes fixes de l'application (horaires, infos, balades, contact) : rien d'inventé côté campeur.
// Les événements, les infos et les restaurants se modifient dans l'application du personnel.
window.DEMO = {
  // Lien du bouton « Réserver » : à renseigner (laisser vide tant qu'il n'est pas connu).
  lienReserver: 'https://premium-camplive.com/fr/campingamitieetnature',   // lien « Réserver » du site officiel
  // Ce qui existe déjà (vérifié le 8/12/2026). L'appli complète ces outils, elle ne les remplace pas :
  // tout reste utilisable sans l'appli. Chaque lien est facultatif : vide = pas affiché.
  existant: {
    site: 'https://camping-amitie-nature.fr/',
    siteAnglais: 'https://camping-amitie-nature.fr/en/',
    rubriques: [
      ['Le camping', 'https://camping-amitie-nature.fr/#camping'],
      ['La piscine', 'https://camping-amitie-nature.fr/#piscine'],
      ['Les locations', 'https://camping-amitie-nature.fr/#locations'],
      ['Services et activités', 'https://camping-amitie-nature.fr/#services'],
      ['Aux alentours', 'https://camping-amitie-nature.fr/#alentours'],
      ['Nous contacter', 'https://camping-amitie-nature.fr/#contact'],
    ],
    documents: [
      ['Grille de prix 2026', 'https://camping-amitie-nature.fr/wp-content/uploads/2026/05/GRILLE-DE-PRIX-2026.pdf'],
      ['Contrat de réservation 2026', 'https://camping-amitie-nature.fr/wp-content/uploads/2026/02/Contrat-de-reservation-camping-Amitie-et-Nature-2026-09-02-2026-site.pdf'],
      ['Plan du camping', 'https://camping-amitie-nature.fr/wp-content/uploads/2026/03/800x1000.pdf'],
    ],
    facebook: 'https://www.facebook.com/380774201987702',
    officeTourisme: 'https://www.payssaintgilles-tourisme.fr/camping/camping-amitie-et-nature/',
  },
  contact: {
    texte: "Accueil du camping, aux heures d'ouverture.",
    telephone: '',   // à renseigner
    courriel: '',    // à renseigner
  },
  // Horaires affichés dans « Aujourd'hui ». Source : site officiel du camping (vérifié le 8/12/2026).
  horaires: [
    { nom: 'Camping', quand: "Ouvert toute l'année", ou: 'nouvelle équipe 2026' },
    { nom: 'Piscine couverte et chauffée', quand: 'Tous les jours, du matin au soir', ou: 'du 1er avril au 30 septembre', piscine: true },
  ],
  // La piscine n'est ouverte que du 1er avril au 30 septembre (site officiel du camping).
  piscineOuverte(d) { const m = (d || new Date()).getMonth() + 1; return m >= 4 && m <= 9; },
  plage: "810 m à pied depuis l'entrée (environ 11 min) ; le site du camping annonce 500 m",
  infos: [
    { titre: "Ouvert toute l'année", texte: "Le camping est ouvert toute l'année (site officiel, 2026). 137 emplacements (80 nus, 10 camping-cars, 13 locatifs, environ 40 résidentiels), d'après l'office de tourisme du Pays de Saint-Gilles." },
    { titre: 'Piscine couverte et chauffée', texte: 'Ouverte du 1er avril au 30 septembre, tous les jours, du matin au soir. Verrière qui s\'ouvre aux beaux jours, pataugeoire sécurisée pour les petits, transats (site officiel du camping).' },
    { titre: 'Pain le matin', texte: "Dépôt de pain le matin (site officiel du camping, lu le 8/12/2026). Commande et heures : à l'accueil." },
    { titre: 'Laverie et espace bébé', texte: "Laverie avec machine à laver, sanitaires accessibles aux personnes handicapées et espace bébé (site officiel du camping). Tarifs de la laverie à l'accueil." },
    { titre: 'Wi-Fi', texte: "Wi-Fi payant. Tarifs et code à l'accueil." },
    { titre: 'Animaux', texte: 'Les animaux sont acceptés (office de tourisme du Pays de Saint-Gilles).' },
    { titre: 'Plage', texte: 'Plage des Dunes : 810 m à pied depuis l\'entrée (environ 11 min) ; le site du camping annonce 500 m. Écoles de surf sur la plage.' },
    { titre: 'Le camping', texte: 'Camping associatif depuis 1955, classé 2 étoiles, emplacements semi-ombragés sur 2 hectares, 11 mobil-homes de 2 ou 3 chambres (site officiel du camping).' },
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
};
