# Ce qui a été vérifié, et ce qui n'a pas pu l'être

Aucune carte graphique n'était disponible pour ce travail. La machine de vérification était un serveur Linux : 4 cœurs, 16 Go de RAM, Python 3.11, PyTorch 2.15 (version processeur), sans GPU.

Trois niveaux, toujours séparés :

- **VÉRIFIÉ** : exécuté ici, résultat observé.
- **ESTIMÉ** : calculé ou déduit, pas mesuré.
- **NON TESTÉ** : rien ne le prouve.

## 1. Ce qui a été vérifié

### 1.1 Tests automatiques sans carte graphique (simulations)

78 tests, tous réussis (`python -m pytest`, environ 20 secondes). Ils utilisent les vraies classes de réseau de Wan 2.1 en taille miniature avec des poids aléatoires, un faux VAE, un faux CLIP, un faux encodeur de texte, une fausse sonde de RAM, et le vrai ffmpeg.

| Fichier de test | Ce qu'il vérifie |
|---|---|
| `test_stio.py` | lecture exacte des tenseurs quelle que soit la taille du tampon ; conversion de type ; fichier tronqué détecté ; la lecture n'accumule pas de RAM |
| `test_memguard.py` | arrêt propre sous 800 Mo ; arrêt d'urgence sous 400 Mo ; refus de lancer une étape trop grosse ; rapport par étape |
| `test_models.py` | un transformer rempli depuis un fichier donne exactement la même sortie que l'original (T2V, Fun InP, base + module VACE) ; tenseur manquant ou de mauvaise forme signalé ; couche int8 ; secours d'attention sans flash-attn |
| `test_pipeline_sim.py` | les trois modes ; un seul passage de l'encodeur pour le prompt et le prompt négatif ; cache sur disque ; transformer libéré avant l'encodeur de texte ; arrêt entre deux pas |
| `test_video.py` | conversion Lab ; correction de couleur qui retire une dérive ; nombre d'images exact après assemblage ; fondu progressif |
| `test_chain_sim.py` | chaîne complète ; reprise sans recalcul ; arrêt mémoire en cours de chaîne puis reprise ; scénario ; 12 et 14 morceaux pour une minute |
| `test_cli.py` | ligne de commande, fichiers manquants signalés sans plantage |

### 1.2 Contrôle des vrais fichiers de poids

Les six fichiers utilisés par Wan2GP ont été téléchargés depuis le dépôt public `DeepBeepMeep/Wan2.1` et contrôlés par `python -m wanmini check` : **noms et formes de tous les tenseurs identiques à ceux attendus par le code de référence.**

| Fichier | Tenseurs | Résultat |
|---|---|---|
| `models_t5_umt5-xxl-enc-quanto_int8.safetensors` | 818 | conforme |
| `Wan2.1_VAE.safetensors` | 194 | conforme |
| `wan2.1_text2video_1.3B_mbf16.safetensors` | 825 | conforme |
| `wan2.1_Fun_InP_1.3B_bf16.safetensors` | 983 | conforme |
| `wan2.1_Vace_1_3B_module.safetensors` | 439 | conforme (avec le fichier T2V) |
| `models_clip_open-clip-xlm-roberta-large-vit-huge-14-bf16.safetensors` | 784 | conforme (partie image) |

Le fichier `wan2.1_text2video_1.3B_bf16.safetensors` (ancien nom) n'a été contrôlé que par son en-tête : mêmes 825 noms.

### 1.3 Déquantification int8 de umt5

Trois tenseurs du fichier int8, reconstruits par `données × échelle`, ont été comparés aux mêmes tenseurs du fichier bfloat16 d'origine. Écart maximal : 0,75 pas de quantification ; écart relatif moyen : environ 1 %. La formule de reconstruction est donc la bonne.

### 1.4 Générations réelles sur processeur, avec les vrais poids

Petits formats, car un processeur est très lent pour ce calcul. Les fichiers sont dans [`../essais-cpu/`](../essais-cpu).

| Essai | Réglages | Résultat observé | Fichiers |
|---|---|---|---|
| Texte → vidéo | 416×240, 5 images, 16 pas | renard roux marchant dans la neige, conforme au prompt | `t2v_416x240.mp4`, `t2v_416x240_planche.png` |
| Chaîne Fun InP | 416×240, 2 morceaux de 9 images, 10 pas, image de départ fournie | le premier morceau part bien de l'image ; le second continue la marche sans rupture ; 17 images au total | `chaine_inp.mp4`, `chaine_inp_planche.png` |
| Chaîne VACE | 416×240, 2 morceaux de 9 images, recouvrement 5, fondu 5, 10 pas | le second morceau reprend le même renard et continue ; 13 images au total | `chaine_vace.mp4`, `chaine_vace_planche.png` |

Mesure de continuité sur ces deux chaînes (écart moyen par pixel, échelle 0 à 255) :

| | Entre deux images voisines d'un même morceau | À la jonction des morceaux | Entre images éloignées |
|---|---|---|---|
| Fun InP | 5,2 | 7,1 (instants voisins) | 14,9 |
| VACE | 4,5 | 4,9 (mêmes instants, version d'origine contre version régénérée) | 10,0 |

Lecture : la jonction ressemble à un passage normal d'une image à la suivante.

Défauts observés, dits franchement :

- Un essai en **256×144** a donné une image inutilisable (aplats saturés). Le même essai en 416×240 est correct. Ce modèle ne fonctionne pas en très petit format. Le format 640×352 de la demande n'a pas été essayé (trop lent sur processeur).
- En texte → vidéo et en VACE, un **grain en forme de trame** est visible sur les images qui suivent la première. Cause non déterminée. Hypothèse non vérifiée : trop peu de pas (10 à 16) et vidéos très courtes (5 à 9 images).
- Les essais sont très courts (0,3 à 1,1 seconde). Ils prouvent que la mécanique fonctionne, pas la qualité d'une vidéo de 5 secondes.

### 1.5 Autres vérifications réelles

- **Cache d'embeddings** : après `encode`, les générations suivantes affichent « 3 prompt(s) from cache, 0 to encode » et ne chargent pas umt5.
- **Lecteur en flux** : lire les 6 421 Mo du fichier umt5 vers une destination sans stockage ajoute 67 Mo à la RAM du processus (31 Mo pour le fichier Fun InP).
- **Garde-fou, par la vraie ligne de commande** : avec un seuil placé au-dessus de la RAM disponible, le programme s'arrête avant de charger le transformer, code de sortie 3, aucun fichier vidéo écrit. L'arrêt d'urgence a aussi été déclenché de la même façon (code 3).
- **Citations de l'analyse** : les 145 lignes citées dans `ANALYSE.md` ont été comparées par script au code des deux dépôts.

### 1.6 Mesures de mémoire sur processeur (à ne pas transposer)

Sur processeur, les poids sont forcément en RAM. Ces chiffres ne disent donc **rien** de la RAM sur la machine visée, où les poids iront en VRAM. Ils donnent seulement la taille des modèles une fois chargés.

| Étape | Pic de RAM du processus (processeur) |
|---|---|
| umt5 int8 chargé + encodage | 7,5 Go |
| CLIP, partie image (float32) | 2,8 Go |
| Transformer Fun InP (float32) + débruitage | 7,1 Go |
| Transformer T2V + module VACE (float32) + débruitage | 9,5 Go |
| Décodage VAE (9 images en 416×240) | environ 1,8 Go de plus |

Détail par étape : fichiers `*_memoire.json` du dossier `essais-cpu`.

## 2. Ce qui n'a PAS pu être testé

### 2.1 Tout ce qui touche à la carte graphique

1. **Aucune exécution sur GPU.** Le chemin CUDA du programme n'a jamais tourné.
2. **La RAM réellement utilisée sur la machine visée.** Le gain attendu (poids envoyés directement en VRAM, un modèle à la fois) est un raisonnement, pas une mesure. C'est le point le plus important à vérifier en premier.
3. **La VRAM réellement utilisée.** Estimations : 6,3 Go pour umt5, 5,7 Go pour le transformer, 8,6 Go avec VACE. Non mesurées. Le calcul en 640×352 sur 81 images ajoute une quantité inconnue.
4. **La précision mixte sur GPU** (calcul en bfloat16 avec des poids float32, zones en float32 du code de référence). Sur processeur, tout tourne en float32.
5. **umt5 en bfloat16 sur GPU.** Sur processeur, il a tourné en float32. Les embeddings produits sur GPU seront légèrement différents ; l'effet sur l'image n'est pas connu.
6. **L'attention de secours** (`scaled_dot_product_attention`) sur GPU avec de longues séquences (18 480 éléments pour 640×352 sur 81 images).
7. **Le contrôle de VRAM libre avant chargement** (`torch.cuda.mem_get_info`).
8. **La vitesse.** Aucune mesure sur carte. Aucune comparaison avec les 5 min 21 s de Wan2GP. Le code de référence n'a aucune des optimisations de vitesse de Wan2GP : il est possible que `wanmini` soit plus lent.
9. **La limite de puissance de 120 W** du portable : sans effet connu sur le programme, non testée.

### 2.2 Tout ce qui touche à Windows

10. **Aucune exécution sous Windows.** Chemins de fichiers, activation de l'environnement, ffmpeg fourni par `imageio-ffmpeg` : non testés.
11. **PyTorch 2.10 (cu130).** La vérification a utilisé PyTorch 2.15 version processeur.
12. **Le comportement de la RAM disponible sous Windows** pendant la lecture des fichiers (cache de fichiers de Windows) et pendant les allocations de VRAM (mémoire validée du système).
13. **L'arrêt d'urgence** (`os._exit`) pendant une vraie opération CUDA bloquée.
14. **Le garde-fou face à une vraie chute de RAM.** Il a été déclenché par un seuil placé haut et par simulation, pas par une vraie pénurie.

### 2.3 Qualité et durée

15. **Le format de la demande : 640×352, 81 images, 25 ou 30 pas.** Jamais généré.
16. **Une vidéo d'une minute** (12 à 14 morceaux). Seules des chaînes de 2 morceaux ont été générées avec les vrais poids ; des chaînes de 3 morceaux en simulation.
17. **La dérive de qualité au fil des morceaux** et l'efficacité de la correction de couleur sur de vraies images qui dérivent. La correction a été testée sur une dérive fabriquée.
18. **La qualité du fondu VACE** sur un recouvrement de 9 images en 81 images.
19. **Le chaînage Fun InP sans image de départ** (premier morceau en texte → vidéo) avec les vrais poids : testé en simulation seulement.
20. **La commande `vace --continue-from`** (reprise d'un fichier vidéo existant) avec les vrais poids : la lecture vidéo est testée, la génération dans ce cas précis ne l'est pas.
21. **La comparaison image par image avec Wan2GP.** `wanmini` suit le code de référence. Wan2GP ajoute des traitements absents ici (réinjection des latents de recouvrement, redimensionnement Lanczos avant CLIP). Les images ne seront pas identiques à celles de Wan2GP.

### 2.4 Analyse

22. **L'explication complète de la chute de RAM à 24 Mo dans Wan2GP.** Le code lu ne l'explique qu'en partie (voir `ANALYSE.md`, § 5). Les pistes données sont des hypothèses.
23. **Les réglages de Wan2GP proposés comme leviers** (profil, `--perc-reserved-mem-max`, `smart_memory_pinning`) : lus dans le code, jamais essayés.
24. **Le code externe `optimum-quanto`** et le code natif des allocateurs de mmgp : non lus.
25. **La licence des poids Fun InP** : non vérifiée.

## 3. Première vérification conseillée sur la machine visée

Dans cet ordre, en s'arrêtant au premier échec :

1. `python -m wanmini check` — tout doit être `OK`.
2. Un essai d'une seconde : `python -m wanmini t2v --prompt "..." --frames 17 --steps 10 --out essai.mp4 --report essai.json`.
3. Ouvrir `essai.json` : regarder `ram_available_min_mb` (RAM disponible minimale) et `vram_allocated_peak_mb` par étape. C'est la réponse à la question de la demande.
4. Seulement ensuite : 81 images, puis Fun InP, puis VACE, puis une chaîne de 2 morceaux.

Si l'étape 2 échoue ou si la RAM disponible tombe quand même, le levier ne marche pas sur cette machine et il faudra le dire tel quel.
