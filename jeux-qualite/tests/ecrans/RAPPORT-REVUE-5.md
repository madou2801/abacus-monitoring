# Écrans — revue n° 5, constats E1, E2, E3 sur les sept jeux sans serveur

Banc unique : `mise-en-page.js <jeu|tous> [e1] [e2] [e3] [--detail] [--repli]`. Il ouvre chaque page en `file://`, applique
chaque configuration du jeu sur une page neuve (plateau, taille de grille, mode, rythme, nombre de joueurs, niveau, thème)
et mesure dans la page.

| série | écran | critère |
|---|---|---|
| E1 | 320 × 568 et 360 × 640, au doigt | `scrollWidth === innerWidth`, aucun élément au-delà du bord droit, aucun texte rogné par sa boîte |
| E2 | 740 × 360, au doigt | bas du plateau ≤ hauteur de fenêtre, pas de défilement horizontal, plateau encore jouable (carré : hauteur ≥ 60 % de la fenêtre ; large : largeur ≥ 50 %), aucune commande sur le plateau ni coupée |
| E3 | 1024 × 768, au doigt et à la souris | `scrollHeight <= innerHeight` en partie |
| E3 | 1366 × 650, à la souris | bas du plateau (des cartes pour le memory) ≤ hauteur de fenêtre |

« Au doigt » : contexte `hasTouch`, donc `pointer: coarse`, donc commandes de 46 px. Les pages demandent Archivo et
Bricolage Grotesque à Google Fonts : le banc attend leur chargement et dit avec quelles polices il a mesuré ; `--repli`
coupe ces requêtes (appareil hors ligne). Les deux passes sont jouées.

## État de départ (8f64860), exécuté

`node mise-en-page.js tous` : 19 lignes en échec sur 42, identiques avec et sans `--repli` aux chiffres près.

| jeu | E1 320 / 360 | E2 740 × 360 (bas du plateau) | E3 1024 × 768 (scrollHeight, doigt / souris) | E3 1366 × 650 (bas du plateau) |
|---|---|---|---|---|
| solitaire | **368 px** (377 en repli) | **427,5** | **812 / 800** | **660** (rythme chronométré seulement) |
| taquin | ok | tient, mais plateau de **178 px** | ok | ok |
| taupes | ok | **404** | **821 / 796** | ok (555) |
| memory | ok | **564** | **832 / 821** | **720** |
| dames | ok | **432** | **834 / 823** | ok (611) |
| mots | ok | **378,5** | ok | ok (550) |
| awale | ok | **407** | ok | ok (523) |

Les chiffres des relecteurs sont retrouvés : 377 px (polices de repli), 721 px pour le memory à 1366 × 650, 812 à 865 px
à 1024 × 768.

## E1 — débordement horizontal

**Solitaire : reproduit, corrigé.** Détail dans `../solitaire/RAPPORT-REVUE-5.md`. La cause n'est pas `dl.stats` seul :
ce sont les trois boutons de commande (icône + libellé, 358 px au minimum) qui élargissaient la colonne.

**Les six autres jeux : mesurés, pas de débordement** à 320 et 360 px, toutes configurations (taquin 3, taupes 3,
memory 16, dames 2, mots 18, awale 2). Rien n'a été changé.

Après correction, `node mise-en-page.js tous e1` et `… e1 --repli` : 14 lignes sur 14.
