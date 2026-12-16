#!/usr/bin/env python3
"""Crée l'appli d'un nouveau commerce à partir du modèle.
Usage : python3 outils/nouveau-client.py <dossier> "<Nom du commerce>" [couleur principale] [couleur foncée]
Exemple : python3 outils/nouveau-client.py boulangerie-exemple "Boulangerie Exemple" "#8a5a2b" "#3e2712"
Ensuite : remplir <dossier>/commerce.js (horaires, carte, adresse). Rien d'autre à toucher."""
import json, re, shutil, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

modele = Path(__file__).resolve().parent.parent

def icones(dossier, nom, fond, texte='#ffffff'):
    lettres = ''.join(m[0] for m in re.findall(r"[A-Za-zÀ-ÿ]+", nom) if m.lower() not in ('chez', 'le', 'la', 'les', 'de', 'du', 'des', 'au', 'aux'))[:2].upper() or nom[:1].upper()
    polices = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', 'C:/Windows/Fonts/arialbd.ttf']
    for t in (192, 512):
        im = Image.new('RGB', (t, t), fond); d = ImageDraw.Draw(im)
        f = next((ImageFont.truetype(p, int(t * .46)) for p in polices if Path(p).exists()), ImageFont.load_default())
        b = d.textbbox((0, 0), lettres, font=f)
        d.text(((t - (b[2] - b[0])) / 2 - b[0], (t - (b[3] - b[1])) / 2 - b[1]), lettres, font=f, fill=texte)
        (dossier / 'icones').mkdir(exist_ok=True); im.save(dossier / 'icones' / f'icone-{t}.png')

def manifeste(dossier, nom, fond):
    (dossier / 'manifest.webmanifest').write_text(json.dumps({
        'name': nom, 'short_name': nom[:12], 'lang': 'fr', 'start_url': './', 'scope': './', 'display': 'standalone',
        'background_color': '#ffffff', 'theme_color': fond,
        'icons': [{'src': f'icones/icone-{t}.png', 'sizes': f'{t}x{t}', 'type': 'image/png', 'purpose': 'any maskable'} for t in (192, 512)]}, ensure_ascii=False, indent=1), encoding='utf-8')

if __name__ == '__main__':
    if len(sys.argv) < 3: sys.exit(__doc__)
    slug, nom = sys.argv[1], sys.argv[2]
    principale = sys.argv[3] if len(sys.argv) > 3 else '#7a1f2b'
    fonce = sys.argv[4] if len(sys.argv) > 4 else '#3d0f16'
    if not re.fullmatch(r'[a-z0-9-]+', slug): sys.exit('Nom de dossier : minuscules, chiffres et tirets seulement.')
    cible = modele if slug == '.' else modele.parent / slug
    if cible != modele:
        if cible.exists(): sys.exit(f'Le dossier {cible} existe déjà.')
        shutil.copytree(modele, cible, ignore=shutil.ignore_patterns('outils', 'LISEZ-MOI.md', '__pycache__'))
        js = (cible / 'commerce.js').read_text(encoding='utf-8')
        js = js.replace("nom: 'Chez Démo'", 'nom: ' + json.dumps(nom, ensure_ascii=False)).replace("metier: 'Restaurant (commerce fictif de démonstration)'", "metier: ''   /* à compléter */")
        js = js.replace("principale: '#7a1f2b'", f"principale: '{principale}'").replace("fonce: '#3d0f16'", f"fonce: '{fonce}'").replace('// Commerce de démonstration : entièrement fictif.', '// Contenu de départ recopié de la démonstration : TOUT est à remplacer par les vraies informations.')
        (cible / 'commerce.js').write_text(js, encoding='utf-8')
        sw = (cible / 'sw.js').read_text(encoding='utf-8').replace("'commerce-modele-'", f"'commerce-{slug}-'")
        (cible / 'sw.js').write_text(sw, encoding='utf-8')
        h = (cible / 'index.html').read_text(encoding='utf-8').replace('<title>Commerce</title>', f'<title>{nom}</title>').replace('content="#3d0f16"', f'content="{fonce}"')
        (cible / 'index.html').write_text(h, encoding='utf-8')
    icones(cible, nom, fonce); manifeste(cible, nom, fonce)
    print('Créé :', cible)
