# -*- coding: utf-8 -*-
"""
Mesure ce que pèseraient les deux polices si on cessait de les demander à
Google Fonts (question Q5 du brief de revue n° 5).

Outil de mesure, pas une dépendance du projet : il demande fonttools et brotli
(pip install fonttools brotli), et les deux fichiers woff2 « latin » tels que
Google les sert, rangés dans un dossier sous les noms archivo.woff2 et
bricolage.woff2.

    python3 mesure-polices.py <racine du dépôt> <dossier des deux woff2>

Résultat du 2026-12-09, à quelques centaines d'octets près d'une exécution à
l'autre : 113 Ko telles quelles ; 70 Ko réduites aux caractères des pages ;
44 Ko avec le corps optique de Bricolage figé ; 62 Ko en six fichiers statiques.
"""
import sys, os, io, glob, tempfile
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer
os.chdir(sys.argv[2])
sortie = tempfile.mkdtemp()
depot = sys.argv[1]
# Caractères réellement présents dans les douze pages
car = set()
for f in glob.glob(depot + '/*/index.html'):
    car |= set(io.open(f, encoding='utf-8').read())
car = set(c for c in car if ord(c) >= 32)
print('caracteres distincts dans les pages :', len(car))
def taille(font, nom):
    font.flavor = 'woff2'; nom = os.path.join(sortie, nom); font.save(nom); return os.path.getsize(nom)
def reduire(src, axes=None):
    f = TTFont(src)
    if axes: f = instancer.instantiateVariableFont(f, axes)
    o = subset.Options(); o.layout_features = ['kern', 'liga', 'locl', 'ccmp', 'mark', 'mkmk']; o.flavor = 'woff2'
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in car]); s.subset(f)
    return f
for nom in ('archivo', 'bricolage'):
    f = TTFont(nom + '.woff2')
    print(nom, 'axes :', [(a.axisTag, a.minValue, a.maxValue) for a in f['fvar'].axes], 'glyphes :', len(f.getGlyphOrder()))
    present = set(f.getBestCmap().keys())
    print('  caracteres des pages absents de la police :', len([c for c in car if ord(c) not in present]))
    print('  variable, reduite aux caracteres des pages :', taille(reduire(nom + '.woff2'), 'v-' + nom + '.woff2'))
tot = 0
for nom, poids in (('archivo', (400, 500, 600)), ('bricolage', (400, 600, 800))):
    for p in poids:
        axes = {'wght': p}
        f = TTFont(nom + '.woff2')
        for a in f['fvar'].axes:
            if a.axisTag == 'wdth': axes['wdth'] = 100
            if a.axisTag == 'opsz': axes['opsz'] = 14 if p == 400 else 48  # corps optique figé : texte ou titre
        t = taille(reduire(nom + '.woff2', axes), 's-%s-%d.woff2' % (nom, p)); tot += t
        print('  statique', nom, p, ':', t)
print('six statiques :', tot)
# Variante : Bricolage variable en graisse seulement (corps optique figé), Archivo variable
f = TTFont('bricolage.woff2'); ax = {}
for a in f['fvar'].axes:
    if a.axisTag != 'wght': ax[a.axisTag] = a.defaultValue
print('bricolage, graisse variable seule, axes figes', ax, ':', taille(reduire('bricolage.woff2', ax), 'w-bricolage.woff2'))
f = TTFont('archivo.woff2'); ax = {}
for a in f['fvar'].axes:
    if a.axisTag != 'wght': ax[a.axisTag] = a.defaultValue
print('archivo, graisse variable seule, axes figes', ax, ':', taille(reduire('archivo.woff2', ax), 'w-archivo.woff2'))
