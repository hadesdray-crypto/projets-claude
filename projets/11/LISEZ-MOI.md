# Demande 11 — Wan2GP : analyse et runner vidéo minimal « wanmini »

Machine visée : portable Windows 11, RTX 3080 Laptop 16 Go de VRAM, 15,4 Go de RAM, Wan2GP 19.21.

## Ce que contient ce dossier

| Élément | Rôle |
|---|---|
| [`docs/ANALYSE.md`](docs/ANALYSE.md) | Rapport : où part la mémoire dans Wan2GP et mmgp, profils 0 à 5, leviers réels. 145 lignes de code citées, toutes contrôlées par script. |
| [`docs/INSTALLATION-WINDOWS.md`](docs/INSTALLATION-WINDOWS.md) | Guide d'installation et d'utilisation sous Windows. |
| [`docs/NON-TESTE.md`](docs/NON-TESTE.md) | Ce qui a été vérifié, comment, et la liste de ce qui n'a **pas** pu être testé faute de carte graphique. |
| [`src/wanmini/`](src/wanmini) | Le runner : Python, sans interface, en ligne de commande. |
| [`scenarios/exemple.txt`](scenarios/exemple.txt) | Exemple de scénario : une ligne par morceau de vidéo. |
| [`tests/`](tests) | 78 tests sans carte graphique (simulations). |
| [`essais-cpu/`](essais-cpu) | Petites vidéos et mesures produites pendant la vérification, sur processeur, avec les vrais poids. |

## À lire d'abord : l'état réel

- **Aucune carte graphique n'était disponible.** Rien n'a été exécuté sur GPU ni sous Windows.
- Le runner a été exécuté **sur processeur, sous Linux, avec les vrais fichiers de poids** de Wan2GP, en petit format. Il produit des vidéos correctes dans les trois modes. Détails dans [`docs/NON-TESTE.md`](docs/NON-TESTE.md).
- Le gain de RAM attendu sur la machine visée est **estimé**, pas mesuré. Le résultat n'est pas garanti.
- Aucune vitesse n'est annoncée.

## Le résultat de l'analyse en bref

1. Dans Wan2GP, tout poids traverse la RAM avant d'aller sur la carte. L'encodeur de texte umt5 n'est pas copié en entier : il est lu par morceaux à travers une projection du fichier, et défile bloc par bloc sur la carte (budget de 100 Mo de VRAM, d'où la VRAM presque vide).
2. Sous Windows, les pages de fichier déjà lues restent comptées comme RAM utilisée tant qu'elles ne sont pas retirées. Quatre modèles restent ouverts en même temps (transformer, umt5, CLIP, VAE). En profil 3, le transformer est en plus copié en RAM verrouillée.
3. mmgp 4.6.0 retire déjà ces pages quand la RAM est courte. La chute mesurée à 24 Mo n'est donc **pas entièrement expliquée** par le code lu. Le rapport dit lesquelles des explications sont des hypothèses.
4. Le levier principal n'est pas un réglage : c'est l'ordre et le chemin de chargement. C'est ce que change `wanmini`.

## Ce que fait `wanmini`

- **Mêmes fichiers de poids que Wan2GP**, lus sans modification. Rien à télécharger.
- **Trois modes** : texte → vidéo (T2V 1.3B), image de départ → vidéo (Fun InP 1.3B), fenêtres avec reprise d'images (VACE 1.3B).
- **Un seul gros modèle à la fois** : umt5 → encodage → libération → CLIP image → VAE → transformer.
- **Chargement direct vers la carte** : chaque tenseur passe par un tampon de 64 Mo au plus, puis va sur son périphérique final. Mesuré ici : lire les 6,4 Gio du fichier umt5 n'ajoute que 67 Mo à la RAM du processus quand la destination n'est pas la RAM.
- **umt5 int8 reste en int8 sur la carte**, déquantifié couche par couche pendant le calcul.
- **Cache d'embeddings sur disque** : un prompt déjà encodé ne recharge plus jamais umt5.
- **Garde-fou mémoire** : mesure de la RAM et de la VRAM à chaque étape, arrêt propre sous 800 Mo de RAM disponible, arrêt d'urgence sous 400 Mo.
- **Vidéo longue** : un scénario d'une ligne par morceau, continuité entre morceaux, correction de couleur, assemblage ffmpeg avec fondu, reprise après un arrêt.

## Utilisation rapide

Depuis le dossier `src`, dans l'environnement Python de Wan2GP :

```bat
set WANMINI_WEIGHTS=C:\chemin\vers\Wan2GP\ckpts

python -m wanmini check
python -m wanmini t2v   --prompt "A red fox walking in a snowy forest, cinematic" --out a.mp4
python -m wanmini inp   --prompt "The fox starts running" --image depart.png --out b.mp4
python -m wanmini vace  --prompt "The fox reaches a frozen lake" --continue-from a.mp4 --out c.mp4
python -m wanmini chain --scenario ..\scenarios\exemple.txt --mode vace --out longue.mp4
```

Réglages par défaut : 640×352, 81 images (5 s à 16 images/s), 30 pas, guidage 5 — les mêmes valeurs par défaut que Wan2GP pour ces modèles.

Le guide complet est dans [`docs/INSTALLATION-WINDOWS.md`](docs/INSTALLATION-WINDOWS.md).

## Vidéo longue : comment la continuité est faite

| | Mode `inp` (Fun InP) | Mode `vace` (VACE) |
|---|---|---|
| Ce qui est repris | la dernière image du morceau précédent devient l'image de départ | les 9 dernières images (réglable : 5, 9, 13, 17) sont redonnées au modèle, qui les régénère puis continue |
| Premier morceau | image fournie (`--image`), sinon texte → vidéo | image fournie, sinon texte seul |
| Correction de couleur | oui, calculée sur l'image commune | oui, calculée sur les images communes |
| Fondu ffmpeg | non : une seule image commune, l'image en double est retirée et les morceaux sont collés | oui : fondu enchaîné (`xfade`) sur les images communes |
| Morceaux pour 1 minute | 12 | 14 |

Correction de couleur : les images communes montrent le même instant dans les deux morceaux. Leur différence de moyenne et de contraste (en espace Lab) est donc une dérive de couleur ; elle est retirée sur tout le nouveau morceau.

Reprise : chaque morceau terminé est écrit sur disque avec ses dernières images (sans perte). Si le garde-fou arrête le programme, relancer la même commande reprend au morceau suivant.

Limite connue de ce genre de chaînage : la qualité peut se dégrader au fil des morceaux (dérive). Sur une minute entière, ce n'est pas testé.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `src/wanmini/stio.py` | lecteur de fichiers safetensors en flux, disque → périphérique |
| `src/wanmini/models.py` | construction des réseaux et remplissage direct ; couche int8 ; contrôle des en-têtes |
| `src/wanmini/memguard.py` | mesure RAM/VRAM, arrêt propre, arrêt d'urgence |
| `src/wanmini/textcache.py` | cache d'embeddings de prompt sur disque |
| `src/wanmini/pipeline.py` | les trois modes de génération et l'ordre de chargement |
| `src/wanmini/video.py` | lecture/écriture vidéo, correction de couleur, assemblage avec fondu |
| `src/wanmini/chain.py` | vidéo longue à partir d'un scénario |
| `src/wanmini/cli.py` | ligne de commande |
| `src/wanmini/weights.py` | recherche des fichiers de poids de Wan2GP |
| `src/wanmini/vendor/wan21/` | code de référence Wan 2.1 (Apache 2.0), copié avec deux adaptations décrites dans `NOTICE.md` |

## Licences

- Code de ce projet (`src/wanmini` hors `vendor`, `tests`) : écrit pour cette demande.
- `src/wanmini/vendor/wan21/` : code de Wan 2.1, © The Alibaba Wan Team Authors, **licence Apache 2.0**. Le texte de la licence et la liste des modifications sont dans ce dossier (`LICENSE.txt`, `NOTICE.md`). `pipeline.py` reprend aussi la logique d'échantillonnage et de conditionnement des scripts de référence, et le prompt négatif par défaut.
- **Wan2GP et mmgp** sont sous « WanGP Community License 2.0 ». Ce n'est pas une licence open source classique (usage gratuit autorisé, revente interdite). **Aucun code de Wan2GP ni de mmgp n'est copié ici** : il a été lu, et cité par courtes lignes dans l'analyse.
- Aucun poids de modèle n'est dans ce dépôt.
- Tout est gratuit : aucune clé, aucun compte, aucun service payant.

Le détail des licences des dépendances est à la fin de [`docs/ANALYSE.md`](docs/ANALYSE.md).
