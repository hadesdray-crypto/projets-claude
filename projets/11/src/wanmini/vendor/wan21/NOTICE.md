# Code tiers : Wan 2.1 (Apache 2.0)

Les fichiers de ce dossier viennent du dépôt public
<https://github.com/Wan-Video/Wan2.1> (commit `9737cba9c1c3c4d04b33fcad41c111989865d315`),
« Copyright 2024-2025 The Alibaba Wan Team Authors », sous licence Apache 2.0
(texte complet : `LICENSE.txt` dans ce dossier).

Fichiers copiés depuis `wan/modules/` : `attention.py`, `model.py`, `t5.py`,
`tokenizers.py`, `vae.py`, `vace_model.py`, `clip.py`, `xlm_roberta.py`.
Fichier copié depuis `wan/utils/` : `fm_solvers_unipc.py`.

Modifications apportées (les seules) :

1. `modules/attention.py` : ajout de la fonction `_sdpa_fallback` et d'un
   aiguillage au début de `flash_attention`, pour fonctionner sans le paquet
   optionnel `flash-attn` (absent sous Windows). Le reste est inchangé.
2. `modules/t5.py` : la valeur par défaut `device=torch.cuda.current_device()`
   du constructeur de `T5EncoderModel` est remplacée par `device=None`, pour
   que le fichier puisse être importé sur une machine sans carte NVIDIA.
3. Les fichiers `__init__.py` sont écrits pour ce projet (ils n'importent rien).

Aucun code de Wan2GP (licence « WanGP Community License 2.0 ») ni de mmgp
n'est copié dans ce projet.
