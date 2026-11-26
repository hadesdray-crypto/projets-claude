# Guide d'installation sous Windows 11

Ce guide vise la machine de la demande : Windows 11, Python 3.11, PyTorch 2.10 (cu130), RTX 3080 Laptop 16 Go, 15,4 Go de RAM, Wan2GP 19.21 déjà installé.

**Important :** ces étapes n'ont pas pu être exécutées sous Windows ni sur une carte graphique. Le programme a été essayé sous Linux, sur processeur seulement. Voir `NON-TESTE.md`.

## 1. Ce qu'il faut déjà avoir

- Wan2GP installé et fonctionnel.
- Les modèles déjà téléchargés par Wan2GP (dossier `ckpts` de Wan2GP) :

| Mode | Fichiers nécessaires |
|---|---|
| tous | `umt5-xxl\models_t5_umt5-xxl-enc-quanto_int8.safetensors`, les fichiers du tokenizer dans `umt5-xxl\`, `Wan2.1_VAE.safetensors` |
| texte → vidéo (`t2v`) | `wan2.1_text2video_1.3B_mbf16.safetensors` (ou `…_bf16.safetensors`) |
| image → vidéo (`inp`) | `wan2.1_Fun_InP_1.3B_bf16.safetensors`, `xlm-roberta-large\models_clip_open-clip-xlm-roberta-large-vit-huge-14-bf16.safetensors` |
| fenêtres (`vace`) | le fichier `t2v` ci-dessus + `wan2.1_Vace_1_3B_module.safetensors` |

Si un fichier manque, lancez une fois le modèle correspondant dans Wan2GP : il le télécharge.

Aucun nouveau téléchargement de poids n'est nécessaire. `wanmini` lit les fichiers de Wan2GP sans les modifier.

## 2. Récupérer le projet

Téléchargez le dossier `projets/11` de ce dépôt (bouton « Code » puis « Download ZIP » sur GitHub, ou `git clone`). Placez-le où vous voulez. Dans la suite, on suppose qu'il est dans `C:\outils\wanmini-projet`.

## 3. Utiliser l'environnement Python de Wan2GP

Le plus simple est de réutiliser l'environnement Python de Wan2GP : il contient déjà tout ce qu'il faut (torch, torchvision, diffusers, transformers, safetensors, psutil, ftfy, einops, imageio-ffmpeg, Pillow, NumPy).

Ouvrez une invite de commandes (`cmd`) et activez cet environnement, comme vous le faites pour lancer Wan2GP. Par exemple :

```bat
REM si Wan2GP utilise un environnement venv
C:\chemin\vers\Wan2GP\venv\Scripts\activate.bat

REM ou, si Wan2GP utilise conda
conda activate wan2gp
```

Vérifiez :

```bat
python -c "import torch; print(torch.__version__, torch.cuda.is_available())"
```

La réponse doit se terminer par `True`.

### Variante : un environnement séparé

Seulement si vous ne voulez pas toucher à l'environnement de Wan2GP :

```bat
py -3.11 -m venv C:\outils\wanmini-env
C:\outils\wanmini-env\Scripts\activate.bat
pip install torch==2.10.0 torchvision==0.25.0 --index-url https://download.pytorch.org/whl/cu130
pip install diffusers==0.36.0 transformers==4.54.0 safetensors psutil ftfy einops imageio-ffmpeg pillow numpy sentencepiece
```

Ces versions sont celles du fichier d'installation de Wan2GP 19.21.

## 4. Se placer dans le dossier du programme

```bat
cd /d C:\outils\wanmini-projet\src
set WANMINI_WEIGHTS=C:\chemin\vers\Wan2GP\ckpts
```

La variable `WANMINI_WEIGHTS` évite de répéter `--weights-dir` à chaque commande.

## 5. Premier contrôle (ne charge aucun modèle)

```bat
python -m wanmini check
```

Cette commande :

- cherche les fichiers de poids ;
- lit leurs en-têtes et vérifie que les noms et les formes correspondent au programme ;
- affiche la RAM disponible, la VRAM libre et l'emplacement de ffmpeg.

Tout doit être marqué `OK`. La dernière ligne indique les modes utilisables.

## 6. Premier essai court

Fermez Wan2GP avant (deux programmes sur la même carte se gênent).

```bat
python -m wanmini t2v --prompt "A red fox walking in a snowy forest, cinematic" --frames 17 --steps 10 --out essai.mp4 --report essai.json
```

17 images = 1 seconde. C'est un essai rapide pour vérifier que tout fonctionne. Le fichier `essai.json` contient les mesures de RAM et de VRAM étape par étape : c'est lui qu'il faut regarder pour comparer avec Wan2GP.

## 7. Commandes utiles

```bat
REM texte → vidéo, 5 secondes en 640x352
python -m wanmini t2v --prompt "..." --out a.mp4

REM image de départ → vidéo
python -m wanmini inp --prompt "..." --image depart.png --out b.mp4

REM continuer une vidéo existante à partir de ses 9 dernières images
python -m wanmini vace --prompt "..." --continue-from a.mp4 --out suite.mp4

REM encoder d'avance tous les prompts d'un scénario (umt5 est chargé une seule fois, puis libéré)
python -m wanmini encode --scenario ..\scenarios\exemple.txt

REM vidéo longue : une ligne du scénario = un morceau
python -m wanmini chain --scenario ..\scenarios\exemple.txt --mode vace --out longue.mp4
python -m wanmini chain --scenario ..\scenarios\exemple.txt --mode inp --image depart.png --out longue.mp4
```

Réglages communs : `--width 640 --height 352 --frames 81 --steps 30 --guide 5 --seed 0`.
Largeur et hauteur : multiples de 16. Nombre d'images : 4n+1 (17, 33, 49, 65, 81).

Aide complète : `python -m wanmini --help` et `python -m wanmini chain --help`.

## 8. Le garde-fou mémoire

- `--ram-floor-mb 800` (valeur par défaut) : si la RAM disponible passe sous 800 Mo, le programme s'arrête proprement au prochain point sûr (entre deux tenseurs pendant un chargement, entre deux pas de calcul). Il libère les modèles et sort avec le code 3.
- `--hard-floor-mb` (par défaut la moitié, soit 400 Mo) : si la RAM continue de tomber pendant une opération longue, le programme se termine lui-même immédiatement. La vidéo en cours est perdue, mais le PC ne gèle pas.
- Pour une vidéo longue, les morceaux déjà terminés sont gardés. **Relancez la même commande** : elle reprend au morceau suivant.

## 9. Pour une vidéo d'une minute

À 16 images par seconde, une minute = 960 images.

| Mode | Morceaux de 81 images | Lignes de scénario |
|---|---|---|
| `inp` (1 image commune) | 12 | 12 |
| `vace` (9 images communes) | 14 | 14 |

Le temps total sur la carte n'a pas été mesuré. Repère donné par la demande : 5 min 21 s pour un morceau de 5 s en 25 pas avec Wan2GP. Rien ne dit que `wanmini` fait mieux ou moins bien.

## 10. Lancer les tests (facultatif, sans carte graphique)

```bat
cd /d C:\outils\wanmini-projet
pip install pytest
python -m pytest
```

78 tests doivent passer en moins d'une minute. Ils n'utilisent ni la carte graphique ni les poids.

## 11. En cas de problème

| Message | Cause probable | Que faire |
|---|---|---|
| `no file for 't5' in …` | mauvais dossier de poids | vérifier `WANMINI_WEIGHTS`, relancer `check` |
| `CUDA is not available` | mauvais environnement Python | activer l'environnement de Wan2GP |
| `not enough free VRAM for …` | un autre programme occupe la carte | fermer Wan2GP, le navigateur, les jeux |
| `STOPPED by the memory guard` | RAM disponible sous 800 Mo | fermer des programmes, relancer la même commande |
| `ffmpeg not found` | paquet absent | `pip install imageio-ffmpeg` |
