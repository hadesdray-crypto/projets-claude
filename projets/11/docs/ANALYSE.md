# Analyse : où part la mémoire dans Wan2GP, et que peut-on y faire

Ce rapport sépare partout trois niveaux de certitude :

- **[LU]** : vérifié en lisant le code (fichier et ligne cités).
- **[ESTIMÉ]** : calcul ou déduction à partir du code et des tailles de fichiers. Pas une mesure.
- **[NON TESTÉ]** : rien ne le prouve ici. Aucune carte graphique n'était disponible pour ce travail.

## 0. Ce qui a été lu, et comment vérifier

| Repère | Dépôt | Version lue |
|---|---|---|
| `W:` | <https://github.com/deepbeepmeep/Wan2GP> | version 19.21, commit `665e4cfdf94c6478fd1357458a3c50f86a161d7d` (8 novembre 2026), avec mmgp 4.6.0 embarqué dans le dossier `mmgp/` |
| `R:` | <https://github.com/Wan-Video/Wan2.1> | commit `9737cba9c1c3c4d04b33fcad41c111989865d315` (5 mars 2026) |

Chaque preuve est écrite ainsi : `W:fichier:ligne` · `texte de la ligne`. Un texte long est coupé par `…`.
Les 145 preuves de ce document ont été contrôlées par un script : pour chacune, la ligne citée du fichier cité contient bien le texte cité.

Les fichiers de poids ont aussi été inspectés directement (lecture de l'en-tête des fichiers publics du dépôt `DeepBeepMeep/Wan2.1` sur Hugging Face) : noms des tenseurs, formes, types. C'est noté **[EN-TÊTE]**.

Limite : le code de `optimum-quanto` (bibliothèque externe utilisée par mmgp pour les poids int8) et le code natif des allocateurs de mmgp n'ont pas été lus.

## 1. Résumé en dix lignes

1. L'hypothèse de départ (« umt5 passe par la RAM avant d'aller sur la carte ») est **vraie en partie**. Dans Wan2GP aucun poids ne va du disque à la carte sans traverser la RAM. Mais umt5 n'est jamais copié en entier en RAM privée : il est lu par morceaux à travers une projection du fichier (mmap). **[LU]**
2. La VRAM presque vide (0,6 Go) pendant l'encodage du texte est **voulue** : `wgp.py` donne à l'encodeur de texte un budget de 100 Mo de VRAM, donc il défile bloc par bloc. **[LU]**
3. Sous Windows, les pages d'un fichier projeté qui ont été lues restent comptées comme RAM utilisée jusqu'à ce que Windows (ou mmgp) les retire. C'est écrit dans un commentaire de mmgp. Lire les 6,3 Go de umt5 fait donc monter la RAM « utilisée », même sans copie. **[LU]**
4. mmgp 4.6.0 contient déjà un mécanisme qui retire ces pages après chaque bloc de l'encodeur quand la RAM disponible devient courte. La chute mesurée à 24 Mo / 399 Mo **n'est donc pas entièrement expliquée par le code lu**. Pistes au § 5. **[LU] + [NON TESTÉ]**
5. Quatre modèles restent référencés en RAM pendant toute la vie du pipeline Fun InP : transformer, VAE, umt5, CLIP. Il n'existe pas d'option « décharger seulement l'encodeur de texte ». **[LU]**
6. En profil 3, le transformer (2,7 Go) est en plus copié dans de la RAM verrouillée, non paginable. **[LU]**
7. Le levier le plus fort n'est pas un réglage de Wan2GP : c'est de **changer l'ordre et le chemin**. Lire chaque fichier par petits tampons directement vers la carte, encoder le texte, libérer, puis seulement charger le transformer. C'est ce que fait le runner `wanmini` de ce projet. **[ESTIMÉ] pour le gain en RAM, [NON TESTÉ] sur carte graphique**
8. Avec 16 Go de VRAM, les modèles 1.3B tiennent en entier sur la carte : le découpage en blocs de mmgp n'est pas nécessaire pour eux. **[ESTIMÉ]**
9. Un cache d'embeddings sur disque évite complètement de charger umt5 quand le prompt est déjà connu. Wan2GP a un cache, mais en mémoire seulement, perdu quand le modèle est déchargé. **[LU]**
10. Fenêtres glissantes : le refus de `t2v_1.3B` est une simple absence dans une liste ; la limite à 1 image pour `ti2v_2_2` et Fun InP est codée en dur ; `vace_1.3B` les accepte. **[LU]**

## 2. Les profils mmgp 0 à 5

### 2.1 Ce que définit mmgp

Le profil 0 existe (« AutoRAM_AutoVRAM »). **[LU]**

- `W:mmgp/__init__.py:24` · `AutoRAM_AutoVRAM  = 0`
- `W:mmgp/__init__.py:27` · `LowRAM_HighVRAM  = 3`
- `W:mmgp/__init__.py:29` · `VerylowRAM_LowVRAM  = 5`

| Profil | Nom | Mémoire épinglée (`pinnedMemory`) | Budget `*` | Particularité |
|---|---|---|---|---|
| 0 | AutoRAM_AutoVRAM | non | 3000 | réserve épinglée commune, calcul CPU « auto » |
| 1 | HighRAM_HighVRAM | oui, tous les modèles | 3000 | préchargement automatique en VRAM |
| 2 | HighRAM_LowVRAM | oui, tous les modèles | 3000 | — |
| 3 | LowRAM_HighVRAM | le transformer seulement | 3000 | préchargement automatique en VRAM |
| 4 | LowRAM_LowVRAM | le transformer seulement | 3000 | — |
| 5 | VerylowRAM_LowVRAM | non | 3000 | budget transformer 400 |

- `W:mmgp/offload.py:7089` · `budgets["transformer"] = 1200`
- `W:mmgp/offload.py:7092` · `asyncTransfers = True`
- `W:mmgp/offload.py:7096` · `pinnedMemory= False`
- `W:mmgp/offload.py:7100` · `pinnedMemory= True`
- `W:mmgp/offload.py:7104` · `pinnedMemory= True`
- `W:mmgp/offload.py:7108` · `pinnedMemory= "transformer"`
- `W:mmgp/offload.py:7113` · `pinnedMemory= "transformer"`
- `W:mmgp/offload.py:7118` · `pinnedMemory= False`
- `W:mmgp/offload.py:7122` · `budgets["transformer"] = 400`
- `W:mmgp/offload.py:7135` · `if profile_no in (profile_type.HighRAM_HighVRAM, profile_type.LowRAM_HighVRAM):`
- `W:mmgp/offload.py:7136` · `kwargs["autoPreload"] = True`
- `W:mmgp/offload.py:7138` · `kwargs.update(pinPool=True, cpuCompute="auto")`

Un « budget » est la quantité de VRAM (en Mo) qu'un modèle peut occuper en même temps. Au-delà, mmgp charge un bloc, l'exécute, le décharge, puis passe au suivant.

### 2.2 Ce que `wgp.py` change par-dessus

`wgp.py` remplace une partie du profil. **[LU]**

- `W:mmgp/offload.py:7155` · `for k,v in overrideKwargs.items():`
- `W:mmgp/offload.py:7156` · `kwargs[k] = overrideKwargs[k]`
- `W:wgp.py:4288` · `defaults = {"transformer": 100, "text_encoder": 100, "text_encoder_2": 100, "*": 1000 if profile == 5 else 3000}`
- `W:wgp.py:4290` · `for name, default in defaults.items(): budgets.setdefault(name, default)`
- `W:wgp.py:4282` · `kwargs["extraModelsToQuantize"]=  None`
- `W:wgp.py:4606` · `if server_config.get("smart_memory_pinning", True): kwargs["smartPinning"] = 0 …`
- `W:wgp.py:4607` · `offloadobj = offload.profile(pipe, profile_no= mmgp_profile, compile = compile_modules, quantizeTransformer = False, …`

Conséquences :

- Transformer, encodeur de texte et CLIP (`text_encoder_2`) ont tous un budget de **100 Mo** : ils défilent bloc par bloc. C'est la raison de la VRAM presque vide.
- Aucune quantification à la volée.
- Un « anneau de transit » verrouillé est créé pour tous les profils (réglage `smart_memory_pinning`, actif par défaut).

### 2.3 Profil 3 contre profil 5, tels que Wan2GP les applique

| | Profil 3 | Profil 5 |
|---|---|---|
| Transformer | copié en RAM privée verrouillée **[LU]** | simple projection du fichier **[LU]** |
| Préchargement dynamique en VRAM | oui **[LU]** | non |
| Budget `*` (VAE…) | 3000 | 1000 |
| Encodeur de texte | budget 100, non épinglé | budget 100, non épinglé |

- `W:wgp.py:4259` · `return int(profile) in (1, 3) or mode == "dynamic" or int(profile) == 0 and mode == "default"`
- `W:wgp.py:4586` · `kwargs["autoPreload"] = auto_preload_store(model_type)`
- `W:mmgp/offload.py:6597` · `if autoPreload and vram_allocator.active != "vmm":`

L'encodeur de texte est traité de la même façon dans les deux profils. La différence de pic mesurée (8,8 Go en profil 3, 9,6 Go en profil 5) ne vient donc pas de lui d'après le code. **[ESTIMÉ]**

## 3. Le chemin d'un fichier de poids, du disque à la carte

### 3.1 Chargement : une projection du fichier, sans copie

Les quatre modèles Wan sont chargés avec `writable_tensors=False`. mmgp projette le fichier en lecture seule (mmap), par tranches de 1 Go, et crée les tenseurs directement sur cette projection. Rien n'est lu en entier à ce stade. **[LU]**

- `W:models/wan/any2video.py:193` · `kwargs= { "modelClass": WanModel,"do_quantize": quantizeTransformer and not save_quantized, …`
- `W:models/wan/modules/t5.py:699` · `writable_tensors=False,`
- `W:models/wan/modules/clip.py:527` · `offload.load_model_data(self.model, checkpoint_path.replace(".pth", "-bf16.safetensors"), writable_tensors=False, default_dtype=None)`
- `W:models/wan/modules/vae.py:1386` · `offload.load_model_data(model, pretrained_path, writable_tensors=False, default_dtype=None, preprocess_sd=preprocess_sd)`
- `W:mmgp/safetensors2.py:351` · `MMAP_SIZE = 1024 * 1024 * 1024  # 1GB`
- `W:mmgp/safetensors2.py:384` · `mm = mmap.mmap(f.fileno(), map_size, offset=map_start, access=  mmap.ACCESS_COPY  if writable_tensors else mmap.ACCESS_READ)`
- `W:mmgp/safetensors2.py:406` · `t = torch.frombuffer(mv, dtype=dtype)`
- `W:mmgp/offload.py:3649` · `missing_keys , unexpected_keys = model.load_state_dict(state_dict, False,  assign = True )`

### 3.2 Où la RAM devient vraiment occupée

**(a) Conversion de type.** Seulement si le type du fichier diffère du type voulu. Le fichier `wan2.1_text2video_1.3B_mbf16` contient 71 tenseurs en float32 sur 825 **[EN-TÊTE]** : ceux-là peuvent être convertis, donc copiés. **[LU] pour le mécanisme**

- `W:mmgp/offload.py:3639` · `converted[ref] = tensor.to(target_dtype)`
- `W:mmgp/offload.py:6736` · `p.data = p.data.to(dtype)`

**(b) Épinglage durable (profils 1 à 4).** Le modèle épinglé est copié dans des blocs de RAM verrouillés (`cudaHostRegister`). Une RAM verrouillée ne peut pas être envoyée dans le fichier d'échange. Plafond : 40 % de la RAM sous Windows par défaut. Libérée seulement quand le modèle est fermé. **[LU]**

- `W:mmgp/offload.py:196` · `perc_reserved_mem_max = 0.40 if os.name == 'nt' else 0.6`
- `W:mmgp/offload.py:201` · `return min(perc_reserved_mem_max * machine_memory, physical_memory)`
- `W:mmgp/offload.py:2084` · `if max_reservable_memory > 0 and ( (pinned.total_bytes + total - registered + size) >= max_reservable_memory):`
- `W:mmgp/pinned.py:106` · `ram = numpy.empty(size + PAGE, dtype=numpy.uint8)`
- `W:mmgp/pinned.py:55` · `error = torch.cuda.cudart().cudaHostRegister(self.pointer, self.size, self.flags)`
- `W:mmgp/offload.py:2135` · `p.data = _move_to_pinned_tensor(p.data, current_big_tensor, offset, length, copier)`
- `W:mmgp/pinned.py:8` · `- given back when its owner is closed.`
- `W:wgp.py:302` · `offloadobj.release()`

**(c) Anneau de transit (tous les profils).** Trois fois le plus gros bloc non épinglé, verrouillé. **[LU]**

- `W:mmgp/offload.py:875` · `RING_DEFAULT_BLOCKS = 3 # default size of the staging ring, in largest blocks to stage`
- `W:mmgp/offload.py:4824` · `size = blocks * largest`
- `W:mmgp/offload.py:1167` · `ram = numpy.empty(size + 4096, dtype=numpy.uint8)`
- `W:mmgp/offload.py:1171` · `self.registration = pinned.Registration(self.buffer, self.buffer.data_ptr(), size, device, kind="ring")`

**(d) Deux tampons de transit verrouillés** pour les tenseurs hors blocs : le contenu de la projection y est recopié (`memmove`), puis envoyé à la carte. **[LU]**

- `W:mmgp/offload.py:755` · `self.slots = [pinned.Buffer("staging", STAGING_CHUNK_SIZE) for _ in range(2)]`
- `W:mmgp/offload.py:840` · `self._memmove(slot.data_ptr(), t.data_ptr() + offset, length, parallel)`
- `W:mmgp/offload.py:841` · `dst_bytes[offset:offset + length].copy_(slot[:length], non_blocking=True)`

**(e) Les pages de la projection elle-même.** C'est le point central pour la machine visée. Sous Windows, une page de fichier projeté qui a été lue reste dans la mémoire de travail du processus, comptée comme utilisée, jusqu'à ce que Windows la retire sous pression. mmgp le dit lui-même et les retire explicitement dans certains cas. **[LU]**

- `W:mmgp/offload.py:1305` · `# the pages of a checkpoint mapping that a copy has read stay in the process' working set beside the copy, counted as used RAM, until`
- `W:mmgp/offload.py:1313` · `_virtual_unlock(start, end - start)`
- `W:mmgp/offload.py:1285` · `POOL_RAM_FLOOR = max(4 << 30, physical_memory // 10) …`
- `W:mmgp/offload.py:1289` · `ONCE_PER_GENERATION_MODELS = ("text_encoder", "text_encoder_2", "vae") …`
- `W:mmgp/offload.py:4720` · `return mapped > 0 and psutil.virtual_memory().available < POOL_RAM_FLOOR + mapped`
- `W:mmgp/offload.py:5187` · `if self._drops_pages(model_id):`
- `W:mmgp/offload.py:5188` · `_drop_mapped_pages(self._mapped_pages(entry_name))`

Lecture : après chaque bloc d'un encodeur de texte, d'un CLIP ou d'un VAE, mmgp retire les pages lues **si** la RAM disponible est inférieure à « 4 Gio + taille projetée du modèle ». Le transformer non épinglé (profil 5) ne fait pas partie de la liste `ONCE_PER_GENERATION_MODELS`.

### 3.3 Résumé du chemin

```
fichier .safetensors
   │  mmap lecture seule (pages lues = RAM « utilisée » sous Windows)
   ▼
tampon verrouillé (anneau ou tampon de transit)        ← copie n°1, en RAM
   ▼
VRAM                                                   ← copie n°2
```

Aucun chemin « disque → carte sans RAM » n'est utilisé. mmgp possède un mode de lecture en flux avec un périphérique cible, mais il lit d'abord en RAM, et rien dans Wan2GP ne l'appelle pour ces modèles. **[LU]**

- `W:mmgp/safetensors2.py:481` · `buffer = self._streaming_handle.read(length)`
- `W:mmgp/safetensors2.py:460` · `t = t.to(self._device, non_blocking=True)`

Note : un passage par la RAM est de toute façon inévitable (un fichier se lit dans un tampon). Ce qui compte est la **taille** de ce passage : quelques dizaines de Mo pour un petit tampon réutilisé, ou plusieurs Go de pages projetées en attente d'être retirées.

## 4. L'encodeur de texte umt5 en détail

### 4.1 Le fichier

`models_t5_umt5-xxl-enc-quanto_int8.safetensors` : 6 733 337 738 octets (6,27 Gio). **[EN-TÊTE]**

- 818 tenseurs : 192 en int8, 626 en bfloat16.
- Chaque couche linéaire quantifiée est stockée en deux parties : `…weight._data` (int8) et `…weight._scale` (une échelle par ligne).
- La table des tokens (`token_embedding.weight`, 256 384 × 4 096) n'est **pas** quantifiée : elle pèse 2,1 Go en bfloat16. Elle représente un tiers du fichier.

### 4.2 Chargement et exécution dans Wan2GP

- L'encodeur est construit sur le processeur, puis appelé avec la carte comme cible. **[LU]**
  - `W:models/wan/any2video.py:127` · `self.text_encoder = T5EncoderModel(text_len=config.text_len, dtype=config.t5_dtype, device=torch.device('cpu'), …`
  - `W:models/wan/any2video.py:615` · `encode_fn = lambda prompts: self.text_encoder(prompts, self.device)`
  - `W:mmgp/offload.py:6808` · `current_model._force_device= "cuda"`
- Les poids int8 restent en int8, en RAM comme en VRAM. mmgp déplace les deux parties (`_data`, `_scale`) telles quelles ; elles sont exclues des conversions de type. La déquantification se fait pendant le calcul, couche par couche. **[LU] côté mmgp ; [NON TESTÉ] côté optimum-quanto (code externe non lu)**
  - `W:mmgp/offload.py:3511` · `quantization_map = metadata.get("quantization_map", None)`
  - `W:mmgp/offload.py:3647` · `_requantize(model, state_dict, quantization_map, default_dtype=quant_dtype)`
  - `W:mmgp/offload.py:3635` · `if target_dtype is None or key in quantized_weights or isinstance(tensor, QTensor) or …`
  - `W:mmgp/offload.py:588` · `subtensors.append(("data", data))`
  - `W:mmgp/offload.py:590` · `subtensors.append(("scale", self._scale))`
  - `W:mmgp/offload.py:854` · `q = self._pinned_copy(t, slot, 0, parallel)[0].to("cuda", non_blocking=True)`
- La table des tokens reste en RAM (projection) ; seules les lignes du prompt sont consultées, sur le processeur. **[LU]**
  - `W:models/wan/modules/t5.py:703` · `runtime.lookup_on_cpu(model.token_embedding)  # the 2 GB token table stays in RAM: mmgp looks up the prompt's rows on the CPU`
- Au premier appel, mmgp vide la VRAM des autres modèles, puis fait défiler les 24 blocs de umt5 un par un, à cause du budget de 100 Mo. Décharger un bloc ne recopie rien : le tenseur d'origine (projection) est remis en place. **[LU]**
  - `W:mmgp/offload.py:5804` · `self.unload_all(keep=[name for name in self.active_models_ids if self.cotenants_map.get(name) == "*"])`
  - `W:mmgp/offload.py:5805` · `self.gpu_load(model_id)`
  - `W:mmgp/offload.py:6873` · `if current_budget > 0 and len(submodule_name) > 0:`
  - `W:mmgp/offload.py:6135` · `self.gpu_load_blocks(model_id, blocks_name)`
  - `W:mmgp/offload.py:5223` · `_install_tensor(parent_module, n , p) # the original cpu tensor`

Conséquence : à chaque prompt nouveau, environ 4,2 Go de blocs (le fichier moins la table des tokens) sont relus à travers la projection. **[ESTIMÉ]**

### 4.3 Les autres modèles pendant ce temps

Le pipeline Wan contient quatre modules, tous gardés pendant toute sa vie. **[LU]**

- `W:models/wan/wan_handler.py:1129` · `pipe = {"transformer": wan_model.model, "vae": wan_model.vae.model}`
- `W:models/wan/wan_handler.py:1138` · `pipe["text_encoder"] = wan_model.text_encoder.model`
- `W:models/wan/wan_handler.py:1144` · `pipe["text_encoder_2"] = wan_model.clip.model`
- `W:models/wan/modules/clip.py:529` · `runtime.unused(self.model.textual)  # only the image tower runs: the text tower and its 0.5 GB token table stay in RAM`

La partie « texte » du CLIP n'est jamais exécutée. Elle occupe pourtant environ la moitié du fichier CLIP de 2,4 Go **[EN-TÊTE]** ; comme c'est une projection jamais lue, elle ne coûte pas de RAM réelle. **[ESTIMÉ]**

### 4.4 Cache et déchargement

- Wan2GP a un cache d'embeddings : 100 Mo, en mémoire, attaché à l'objet modèle. Un prompt déjà vu ne relance pas umt5 tant que le modèle reste chargé. Le cache disparaît quand le modèle est déchargé. Il n'est pas écrit sur disque. **[LU]**
  - `W:models/wan/any2video.py:128` · `self.text_encoder_cache = TextEncoderCache()`
  - `W:models/wan/any2video.py:621` · `contexts = iter(self.text_encoder_cache.encode(encode_fn, prompts, device=self.device))`
  - `W:shared/utils/text_encoder_cache.py:19` · `def __init__(self, max_size_mb: float = 100) -> None:`
  - `W:shared/utils/text_encoder_cache.py:95` · `cached_value = self._detach_to_cpu(encoded)`
- Le déchargement est global seulement. En fin de génération, seule la VRAM est vidée. **[LU]**
  - `W:wgp.py:11725` · `if "U" in preload_model_policy:`
  - `W:wgp.py:8930` · `offloadobj.unload_all()`

## 5. Où part chaque Go (cas Fun InP 1.3B, machine de 15,4 Go)

Ce tableau est une **estimation** construite à partir du code et des tailles de fichiers. Il n'a pas été mesuré.

| Poste | Taille | Nature | Certitude |
|---|---|---|---|
| Windows et les autres programmes | environ 6,4 Go (15,4 − 9 disponibles au repos) | — | donnée de la demande |
| Python, PyTorch, CUDA, Gradio, modules de Wan2GP | inconnu, souvent 2 à 4 Go | RAM privée | [NON TESTÉ] |
| Transformer Fun InP (3,1 Go sur disque) | 2,9 Gio | profil 3 : RAM privée verrouillée. Profil 5 : pages projetées, présentes à mesure qu'elles sont lues | [LU] pour la nature |
| umt5 int8, les 24 blocs | jusqu'à 4,2 Go pendant l'encodage | pages projetées, retirées bloc après bloc si la RAM est courte | [LU] pour le mécanisme |
| umt5, table des tokens | quelques Mo (seules les lignes lues) | pages projetées | [ESTIMÉ] |
| CLIP, partie image | environ 1,2 Go | pages projetées | [ESTIMÉ] |
| VAE | 0,5 Go | pages projetées | [ESTIMÉ] |
| Anneau de transit | environ 0,6 Go (3 × le plus gros bloc, environ 195 Mo) | RAM privée verrouillée | [ESTIMÉ] |
| Tampons de transit | multiples de 16 Mo | RAM privée verrouillée | [LU] |

Ce que le code explique bien :

- La somme des modèles (2,9 + 4,2 + 1,2 + 0,5 ≈ 8,8 Go) est du même ordre que les pics mesurés (8,8 et 9,6 Go). Si l'outil de mesure compte la mémoire de travail du processus, il compte les pages projetées. **[ESTIMÉ]**
- La VRAM vide : budget de 100 Mo, voulu. **[LU]**

Ce que le code n'explique pas complètement :

- Le seuil de retrait des pages de umt5 vaut « 4 Gio + taille projetée ». Sur 15,4 Go, il est franchi presque tout le temps, donc les pages devraient être retirées après chaque bloc. La RAM disponible ne devrait pas tomber à 24 Mo pour cette seule raison.

Pistes, toutes **[NON TESTÉ]** :

1. Le retrait a lieu **après** le transfert de chaque bloc. Entre-temps, l'anneau copie jusqu'à 3 blocs d'avance et une lecture anticipée lit le fichier par gros morceaux.
2. En profil 3, 2,9 Gio verrouillés (transformer) et l'anneau ne peuvent pas être retirés. Avec le socle Python/CUDA et Windows, la marge réelle est faible avant même l'encodage.
3. Le transformer non épinglé (profil 5) et les copies de conversion de type ne sont pas concernés par le retrait automatique.
4. Les pages retirées vont sur la liste « en attente » de Windows, qui compte normalement comme disponible. Si la mesure a été prise pendant le retrait, elle peut voir un creux très bref.

Pour trancher sur la machine : lancer Wan2GP avec `--verbose 2`, qui affiche si les poids sont en RAM privée ou projetés.

- `W:mmgp/offload.py:7017` · `if verboseLevel >= 2: # weights in private RAM go to the page file under memory pressure; those mapped from checkpoint files are reread instead`

## 6. Les leviers, un par un

### 6.1 Leviers sans quitter Wan2GP (réglages existants)

| Réglage | Effet attendu sur la RAM | Certitude |
|---|---|---|
| Profil 5 plutôt que 3 ou 4 | pas de transformer en RAM verrouillée | [LU] ; gain réel [NON TESTÉ] (la mesure de la demande montre un pic plus haut en profil 5) |
| `--perc-reserved-mem-max` (ex. 0.2) | plafonne la RAM verrouillée (épinglage et anneau) | [LU] ; [NON TESTÉ] |
| `smart_memory_pinning` à faux dans la configuration | supprime l'anneau verrouillé (environ 0,6 Go) | [LU] ; [NON TESTÉ] |
| `preload_model_policy` avec « U » | décharge tout après chaque génération ; ne change rien pendant la génération | [LU] |
| `--preload` | garde plus de blocs en VRAM ; réduit les relectures, pas le passage par la RAM | [LU] |

- `W:shared/cli_args.py:41` · `add("--profile", type=str, default=-1, help="Profile No")`
- `W:shared/cli_args.py:55` · `add("--perc-reserved-mem-max", type=float, default=0, …`
- `W:wgp.py:4280` · `kwargs["perc_reserved_mem_max"] = args.perc_reserved_mem_max or server_config.get("perc_reserved_mem_max", 0) / 100 …`
- `W:shared/cli_args.py:33` · `add("--preload", type=str, default="0", …`
- `W:wgp.py:3769` · `preload_model_policy = server_config.get("preload_model_policy", [])`
- `W:wgp.py:3688` · `text_encoder_quantization =server_config.get("text_encoder_quantization", "int8")`

Franchise : aucun de ces réglages ne supprime la cause de fond. Wan2GP garde quatre modèles projetés en même temps et fait défiler umt5 à travers la RAM à chaque nouveau prompt. Ces réglages peuvent donner un peu de marge ; rien ne garantit qu'ils suffisent sur 15,4 Go.

`memory_pressure.py` ne s'occupe que de la VRAM, pas de la RAM. **[LU]**

- `W:mmgp/memory_pressure.py:2` · `"""Coordinate reclaimable VRAM: optional expert copies precede streamed blocks.`
- `W:mmgp/memory_pressure.py:17` · `HEADROOM = 256 << 20  # the allocator leaves this much free beyond a new allocation (vram_headroom)`

### 6.2 Leviers utilisés par le runner `wanmini`

| Levier | Ce que fait `wanmini` | Fichier | État |
|---|---|---|---|
| Chargement direct vers la carte | lit chaque tenseur par un tampon réutilisé de 64 Mo au plus, copie tout de suite sur le périphérique final. Pas de mmap, pas de dictionnaire complet en RAM | `src/wanmini/stio.py` | exactitude vérifiée sur processeur ; gain de RAM [ESTIMÉ] ; [NON TESTÉ] sur carte |
| Ordre de chargement | umt5 seul → encodage → libération → CLIP image seul → VAE → transformer. Jamais deux gros modèles en attente en RAM | `src/wanmini/pipeline.py` | vérifié sur processeur |
| Encodage du texte sur la carte puis libération | umt5 int8 reste en int8 sur la carte (6,3 Go de VRAM), déquantifié couche par couche pendant le calcul, puis supprimé | `src/wanmini/models.py` | vérifié sur processeur ; [NON TESTÉ] sur carte |
| Tous les prompts d'un coup | pour une vidéo longue, tous les prompts du scénario sont encodés en une seule passe, avant le premier morceau | `src/wanmini/chain.py` | vérifié sur processeur |
| Cache d'embeddings sur disque | un prompt déjà encodé ne recharge jamais umt5, même après redémarrage | `src/wanmini/textcache.py` | vérifié sur processeur |
| CLIP : partie image seule | les tenseurs `textual.*` ne sont jamais lus (la moitié du fichier) | `src/wanmini/models.py` | vérifié sur processeur |
| Modèle entier en VRAM | pas de découpage en blocs : avec 16 Go, les modèles 1.3B tiennent | `src/wanmini/models.py` | [ESTIMÉ], [NON TESTÉ] sur carte |
| Garde-fou RAM | arrêt propre sous 800 Mo disponibles ; arrêt d'urgence du processus sous 400 Mo | `src/wanmini/memguard.py` | vérifié par simulation |

Leviers écartés, et pourquoi :

- **Mémoire épinglée** : elle accélère les transferts répétés RAM → VRAM. `wanmini` ne transfère chaque poids qu'une fois ; épingler coûterait de la RAM verrouillée sans bénéfice. Non utilisée.
- **Quantification du transformer** : le 1.3B pèse 2,7 Go ; il tient largement dans 16 Go de VRAM. Inutile ici.
- **Garder les poids du transformer en bfloat16 sur la carte** : le code de référence Wan 2.1 exige des poids float32 à plusieurs endroits (il vérifie le type et désactive la précision mixte par zones). `wanmini` convertit donc en float32 **sur la carte**, sans perte. Coût : environ 5,7 Go de VRAM au lieu de 2,9. **[ESTIMÉ]**
  - `R:wan/modules/model.py:296` · `assert e.dtype == torch.float32`
  - `R:wan/modules/model.py:550` · `assert e.dtype == torch.float32 and e0.dtype == torch.float32`

### 6.3 Budget prévu avec `wanmini` (estimations, non mesurées sur carte)

| Étape | VRAM estimée | RAM du processus |
|---|---|---|
| Encodage du texte (umt5 int8 sur la carte) | 6,3 Go + calcul | socle Python/PyTorch/CUDA + tampon de 64 Mo |
| CLIP image (Fun InP) | 2,5 Go (float32) | idem |
| Transformer 1.3B float32 + VAE | 5,7 Go + 0,5 Go + calcul | idem |
| Transformer + module VACE | 8,6 Go + 0,5 Go + calcul | idem |

Le socle Python/PyTorch/CUDA n'a pas pu être mesuré sous Windows. **[NON TESTÉ]**
Point d'attention : sous Windows, les allocations de VRAM peuvent aussi peser sur la mémoire « validée » du système. **[NON TESTÉ]**

## 7. Fenêtres glissantes dans Wan2GP

### 7.1 Qui y a droit

La décision tient en une ligne : une liste de types de modèles. **[LU]**

- `W:models/wan/wan_handler.py:352` · `"sliding_window" : not shotplan and (base_model_type in ["multitalk", "infinitetalk", "t2v", "t2v_2_2", "fantasy", "animate", "lynx"] or test_class_i2v(base_model_type) or test_wan_5B(base_model_type) or vace_class), …`
- `W:wgp.py:3189` · `return model_def.get("sliding_window", False)`

- **`t2v_1.3B` : refusé.** La liste contient `"t2v"` mais pas `"t2v_1.3B"`, et ce type n'est ni image→vidéo, ni 5B, ni VACE. Le code ne donne pas de raison technique : c'est une absence dans la liste.
  - `W:defaults/t2v_1.3B.json:4` · `"architecture": "t2v_1.3B",`
  - `W:models/wan/wan_handler.py:33` · `return base_model_type in ["vace_14B", "vace_14B_2_2", "vace_1.3B", "vace_multitalk_14B", "vace_standin_14B", "vace_lynx_14B", "vace_ditto_14B"]`
- **`ti2v_2_2` (5B) et `fun_inp_1.3B` : acceptés, recouvrement bloqué à 1 image**, et correction de couleur forcée à 0.
  - `W:models/wan/wan_handler.py:66` · `return base_model_type in ["ti2v_2_2", "lucy_edit", "kiwi_edit"]`
  - `W:models/wan/wan_handler.py:977` · `extra_model_def["sliding_window_defaults"] = { "overlap_min" : 1, "overlap_max" : 1, "overlap_step": 0, "overlap_default": 1}`
  - `W:models/wan/wan_handler.py:1439` · `ui_defaults["sliding_window_overlap"] = 1`
  - `W:models/wan/wan_handler.py:1440` · `ui_defaults["sliding_window_color_correction_strength"]= 0`

  Explication probable **[ESTIMÉ]** : ces modèles se conditionnent sur une seule image de départ ; seule la dernière image de la fenêtre précédente peut donc être reprise.
- **`vace_1.3B` : accepté**, avec les valeurs d'usine : fenêtre de 129 images, recouvrement de 5, correction de couleur 0, bruit de recouvrement 0.
  - `W:models/_settings.json:88` · `"sliding_window_size": 129,`
  - `W:models/_settings.json:89` · `"sliding_window_overlap": 5,`
  - `W:models/_settings.json:92` · `"sliding_window_color_correction_strength": 0,`
  - `W:models/_settings.json:93` · `"sliding_window_overlap_noise": 0,`

### 7.2 Comment une fenêtre suit l'autre

- Les dernières images décodées de la fenêtre deviennent le guide de la suivante. **[LU]**
  - `W:wgp.py:8978` · `pre_video_guide = transfer.move(sample[:, -next_overlap_frames:], "cpu") if next_overlap_frames > 0 else …`
  - `W:wgp.py:8684` · `input_video_for_model = None if new_shot else pre_video_guide`
- Assemblage : **coupe franche, sans fondu**. Les images de recouvrement de la fenêtre suivante sont supprimées, puis les fenêtres sont mises bout à bout. **[LU]**
  - `W:wgp.py:9031` · `sample = sample[: , reuse_frames:]`
  - `W:wgp.py:9125` · `frames_already_processed.append(sample)`
- Correction de couleur : désactivée par défaut. Quand elle est active, transfert de Reinhard en espace Lab, image par image, par rapport à **une seule** image de référence, puis mélange selon la force. **[LU]**
  - `W:models/wan/any2video.py:1852` · `needs_color_correction = color_correction_strength > 0 and (window_start_frame_no + prefix_frames_count) > 1`
  - `W:models/wan/multitalk/multitalk_utils.py:382` · `def match_and_blend_colors(source_chunk: torch.Tensor, reference_image: torch.Tensor, strength: float) -> torch.Tensor:`
  - `W:models/wan/multitalk/multitalk_utils.py:457` · `corrected_lab_frame[:, :, j] = (corrected_lab_frame[:, :, j] - mean_src) * (std_ref / std_src) + mean_ref`
  - `W:models/wan/multitalk/multitalk_utils.py:470` · `blended_frame_rgb_01 = (1 - strength) * source_frame_rgb_01 + strength * fully_corrected_frame_rgb_01`
- VACE, à partir de la deuxième fenêtre : Wan2GP réinjecte en plus les latents des images de recouvrement à chaque pas (avec un bruit réglable). Cela n'existe pas dans le code de référence. **[LU]**
  - `W:models/wan/any2video.py:1591` · `latents[:, :, :extended_overlapped_latents.shape[2]]   = extended_overlapped_latents  * (1.0 - latent_noise_factor) + torch.randn_like(extended_overlapped_latents ) * latent_noise_factor`
  - `W:models/wan/any2video.py:1825` · `latents[:, :, :extended_overlapped_latents.shape[2]]   = extended_overlapped_latents`

### 7.3 Conditionnement Fun InP et VACE : Wan2GP contre le code de référence

**Fun InP.** Avec une seule image de départ, le masque et l'entrée `y` de Wan2GP sont construits comme dans `image2video.py` de la référence. **[LU]**

- `W:models/wan/any2video.py:792` · `msk = torch.concat([ torch.repeat_interleave(msk[:, 0:1], repeats=4, dim=1), msk[:, 1:] ], dim=1)`
- `W:models/wan/any2video.py:811` · `y = torch.concat([msk, lat_y])`
- `R:wan/image2video.py:211` · `msk[:, 1:] = 0`
- `R:wan/image2video.py:249` · `y = torch.concat([msk, y])`

Différences relevées : Wan2GP redimensionne l'image en Lanczos (la référence en bicubique), et réinjecte le latent de la première image à chaque pas (absent de la référence). **[LU]**

- `W:models/wan/any2video.py:819` · `extended_overlapped_latents = lat_y[:, :overlapped_latents_frames_num].clone().unsqueeze(0)`
- `R:wan/image2video.py:243` · `img[None].cpu(), size=(h, w), mode='bicubic').transpose(`

Le fichier `wan2.1_Fun_InP_1.3B_bf16` annonce dans ses métadonnées : `WanModel`, type `i2v`, 36 canaux d'entrée, dimension 1536, 30 couches. Ses 983 tenseurs portent les noms attendus par la classe `WanModel` de la référence. **[EN-TÊTE]**

**VACE.** Convention commune aux deux codes : masque à 1 = « à générer » ; les images à générer sont à 0 (gris moyen). Images connues en tête avec masque 0 : c'est exactement ce que fait Wan2GP pour le recouvrement. **[LU]**

- `W:models/wan/wan_handler.py:815` · `extra_model_def["guide_inpaint_color"] = 127.5`
- `W:shared/utils/utils.py:841` · `src_mask = torch.zeros_like(pre_guide[:1]) if src_mask is None else torch.cat( [torch.zeros_like(pre_guide[:1], dtype=src_mask.dtype), src_mask], dim=1)`
- `W:models/wan/any2video.py:278` · `inactive = [i * (1 - m) + 0 * m for i, m in zip(frames, masks)]`
- `R:wan/vace.py:150` · `inactive = [i * (1 - m) + 0 * m for i, m in zip(frames, masks)]`
- `R:wan/vace.py:238` · `src_video[i] = torch.zeros(`
- `R:wan/vace.py:241` · `src_mask[i] = torch.ones_like(src_video[i], device=device)`

Le module `wan2.1_Vace_1_3B_module` contient 439 tenseurs, tous nommés `vace_blocks.*` ou `vace_patch_embedding.*` : 15 blocs VACE, 96 canaux d'entrée. Ajouté au fichier de base t2v 1.3B, il remplit la classe `VaceWanModel` de la référence. **[EN-TÊTE]**

- `W:defaults/vace_1.3B.json:7` · `["https://huggingface.co/DeepBeepMeep/Wan2.1/resolve/main/wan2.1_Vace_1_3B_module.safetensors"]`
- `W:defaults/vace_1.3B.json:10` · `"URLs": "t2v_1.3B"`
- `W:mmgp/offload.py:3505` · `state_dict.update(sd)`

### 7.4 Réglages par défaut de Wan2GP pour ces modèles

Échantillonneur UniPC, 30 pas, guidage 5, 81 images, 16 images par seconde, décalage (« flow shift ») 5 pour t2v et VACE 1.3B, 7 pour Fun InP. **[LU]**

- `W:models/wan/wan_handler.py:1242` · `"sample_solver": "unipc",`
- `W:models/_settings.json:31` · `"num_inference_steps": 30,`
- `W:models/_settings.json:39` · `"guidance_scale":5,`
- `W:wgp.py:3537` · `"flow_shift": 7.0 if "720" not in base_model_type and i2v else 5.0,`
- `W:models/wan/wan_handler.py:342` · `fps = 16`

`wanmini` reprend ces valeurs par défaut.

## 8. Fichiers de poids : noms et emplacements

Wan2GP range tout sous `ckpts/`. **[LU]** `wanmini` cherche ces mêmes noms dans le dossier donné par `--weights-dir`, sous-dossiers compris.

- `W:shared/utils/files_locator.py:8` · `default_checkpoints_paths = ["ckpts", "."]`

| Rôle | Fichier | Taille |
|---|---|---|
| Transformer t2v 1.3B | `wan2.1_text2video_1.3B_mbf16.safetensors` (ou l'ancien `…_bf16`) | 2,87 Go |
| Transformer Fun InP 1.3B | `wan2.1_Fun_InP_1.3B_bf16.safetensors` | 3,13 Go |
| Module VACE 1.3B | `wan2.1_Vace_1_3B_module.safetensors` | 1,47 Go |
| VAE | `Wan2.1_VAE.safetensors` | 0,51 Go |
| Encodeur de texte | `umt5-xxl/models_t5_umt5-xxl-enc-quanto_int8.safetensors` | 6,73 Go |
| Tokenizer | `umt5-xxl/` : `tokenizer.json`, `tokenizer_config.json`, `spiece.model`, `special_tokens_map.json` | 21 Mo |
| CLIP | `xlm-roberta-large/models_clip_open-clip-xlm-roberta-large-vit-huge-14-bf16.safetensors` | 2,39 Go |

- `W:defaults/t2v_1.3B.json:7` · `"https://huggingface.co/DeepBeepMeep/Wan2.1/resolve/main/wan2.1_text2video_1.3B_mbf16.safetensors"`
- `W:defaults/fun_inp_1.3B.json:8` · `"https://huggingface.co/DeepBeepMeep/Wan2.1/resolve/main/wan2.1_Fun_InP_1.3B_bf16.safetensors"`
- `W:models/wan/wan_handler.py:200` · `text_encoder_folder = "umt5-xxl"`
- `W:models/wan/wan_handler.py:203` · `build_hf_url("DeepBeepMeep/Wan2.1", text_encoder_folder, "models_t5_umt5-xxl-enc-quanto_int8.safetensors"),`
- `W:models/wan/any2video.py:162` · `vae_checkpoint = "Wan2.1_VAE.safetensors"`
- `W:models/wan/configs/wan_i2v_14B.py:19` · `i2v_14B.clip_checkpoint = 'xlm-roberta-large/models_clip_open-clip-xlm-roberta-large-vit-huge-14-bf16.safetensors'`

## 9. Licences

| Élément | Licence | Usage dans ce projet |
|---|---|---|
| Wan 2.1, code de référence | Apache 2.0 | neuf fichiers copiés dans `src/wanmini/vendor/wan21/`, avec le texte de la licence et la liste des modifications (`NOTICE.md`) |
| Wan2GP et mmgp | « WanGP Community License 2.0 » (ce n'est pas une licence open source classique : usage gratuit permis, revente interdite) | **aucun code copié**. Le code a seulement été lu et cité par courtes lignes pour l'analyse |
| Poids Wan 2.1 (T2V 1.3B, VAE, VACE) | Apache 2.0 d'après les dépôts d'origine de Wan-AI | non redistribués |
| Poids Fun InP 1.3B (alibaba-pai) | licence de leur dépôt d'origine — non vérifiée ici | non redistribués |
| PyTorch, diffusers, transformers, safetensors, psutil, ftfy, Pillow, imageio-ffmpeg, NumPy | BSD / Apache 2.0 / MIT / HPND selon le paquet | dépendances installées séparément |
| FFmpeg (fourni par imageio-ffmpeg) | LGPL/GPL selon la construction | programme externe appelé en ligne de commande |

- `W:mmgp/LICENSE.md:5` · `It is licensed under the WanGP Community License 2.0: see LICENSE.txt at the root of the WanGP repository.`
