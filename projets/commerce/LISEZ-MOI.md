# Modèle d'appli pour un commerce

Appli web installable, sans serveur, gratuite. Tout le contenu d'un commerce est dans `commerce.js`.
La démonstration « Chez Démo » est entièrement fictive.

Nouveau client : `python3 outils/nouveau-client.py <dossier> "<Nom>" [couleur] [couleur foncée]`, puis remplir `<dossier>/commerce.js`.

À chaque changement chez un client : modifier `commerce.js`, monter `VERSION` dans `sw.js`, `VERSION_APPLI` dans `app.js` et `version.json` (même numéro, avec la liste de ce qui change). L'appli du client propose alors la mise à jour toute seule.

Testé le 16/12/2026 : 136 vérifications sans échec (téléphone 390 et 320 de large, tablette ; ouvert/fermé ; signalement ; nouveau client ; mise à jour sur place ; hors connexion). Non testé sur un vrai téléphone ni sur iPhone.
