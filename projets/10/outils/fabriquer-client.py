#!/usr/bin/env python3
"""Fabrique les fichiers de l'appli des campeurs à partir de ceux de l'appli du personnel.

Dans les fichiers sources, tout ce qui est réservé au personnel est entouré de repères :
    // <personnel>
    ...
    // </personnel>
(en CSS : /* <personnel> */ ... /* </personnel> */).
Ce script recopie chaque fichier sans ces parties : app.js -> app-client.js, etc.
Il vérifie ensuite qu'aucun mot du personnel ne reste dans les fichiers des campeurs.

Utilisation (depuis n'importe où) :  python3 outils/fabriquer-client.py
Après chaque modification d'un fichier source, relancer ce script avant de publier.
"""
import os
import re
import sys

DOSSIER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FICHIERS = [
    ('app.js', 'app-client.js'),
    ('petanque.js', 'petanque-client.js'),
    ('commande.js', 'commande-client.js'),
    ('app.css', 'app-client.css'),
]
DEBUT = re.compile(r'^\s*(//|/\*)\s*<personnel>')
FIN = re.compile(r'^\s*(//|/\*)\s*</personnel>')
# mots qui ne doivent jamais arriver sur le téléphone d'un campeur (voir le test dans /tmp/t/separation.py)
INTERDITS = [(re.compile('caisse', re.I), 'caisse'), (re.compile('1234'), '1234'), (re.compile('gerant/'), 'gerant/'), (re.compile('Codes et sauvegarde'), 'Codes et sauvegarde'),
            (re.compile('Qui êtes-vous'), 'Qui êtes-vous'), (re.compile('Changer de personne'), 'Changer de personne'), (re.compile("Ranger l'écran"), "Ranger l'écran"),
            (re.compile('camping10_ordre'), 'camping10_ordre'), (re.compile('camping10_personne'), 'camping10_personne'), (re.compile('Code de démonstration'), 'Code de démonstration'),
            (re.compile('AccesModule|AccesMigrer|RangerModule|SHA-256'), 'module des accès ou du rangement')]
# fichiers du personnel que la page des campeurs ne doit jamais charger
PAGE_CAMPEURS = 'index.html'
SCRIPTS_PERSONNEL = ['chasse-personnel.js', 'acces.js', 'ranger.js', 'personnel.js', 'caisse.js', 'donnees-personnel.js']


def retirer_personnel(texte, nom):
    sortie, dedans, debut = [], False, 0
    for n, ligne in enumerate(texte.split('\n'), 1):
        if DEBUT.match(ligne):
            if dedans:
                sys.exit('%s ligne %d : repère <personnel> ouvert deux fois (ouvert ligne %d)' % (nom, n, debut))
            dedans, debut = True, n
            continue
        if FIN.match(ligne):
            if not dedans:
                sys.exit('%s ligne %d : repère </personnel> sans ouverture' % (nom, n))
            dedans = False
            continue
        if not dedans:
            sortie.append(ligne)
    if dedans:
        sys.exit('%s : repère <personnel> ouvert ligne %d jamais fermé' % (nom, debut))
    return '\n'.join(sortie)


def main():
    erreurs = 0
    for source, cible in FICHIERS:
        chemin = os.path.join(DOSSIER, source)
        with open(chemin, encoding='utf-8') as f:
            texte = f.read()
        sortie = retirer_personnel(texte, source)
        css = source.endswith('.css')
        entete = ('/* Fichier fabriqué par outils/fabriquer-client.py à partir de %s : ne pas le modifier à la main. */\n' if css
                  else '// Fichier fabriqué par outils/fabriquer-client.py à partir de %s : ne pas le modifier à la main.\n') % source
        with open(os.path.join(DOSSIER, cible), 'w', encoding='utf-8') as f:
            f.write(entete + sortie)
        for motif, mot in INTERDITS:
            for n, ligne in enumerate(sortie.split('\n'), 1):
                if motif.search(ligne):
                    print('MOT INTERDIT « %s » dans %s ligne %d : %s' % (mot, cible, n, ligne.strip()[:100]))
                    erreurs += 1
        print('fabriqué : %s (%d lignes)' % (cible, sortie.count('\n') + 1))
    with open(os.path.join(DOSSIER, PAGE_CAMPEURS), encoding='utf-8') as f:
        page = f.read()
    for nom in SCRIPTS_PERSONNEL:
        if re.search(r'src="[^"]*' + re.escape(nom), page):
            print('FICHIER DU PERSONNEL « %s » chargé par %s' % (nom, PAGE_CAMPEURS))
            erreurs += 1
    if erreurs:
        sys.exit('%d mot(s) du personnel restent dans les fichiers des campeurs.' % erreurs)


if __name__ == '__main__':
    main()
