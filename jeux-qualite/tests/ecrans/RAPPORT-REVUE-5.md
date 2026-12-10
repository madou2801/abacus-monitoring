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

## E2 — téléphone couché

Le banc mesure 740 × 360 (l'écran du constat) et quatre autres téléphones couchés (568 × 320, 667 × 375, 844 × 390,
932 × 430), pour que la règle ne soit pas ajustée à une seule taille. Avant correction : 33 lignes en échec sur 35
(les deux qui passaient : taupes à 667 × 375, mots à 932 × 430).

Même principe dans chaque jeu, en CSS seulement, sous `@media (orientation: landscape) and (max-height: 500px)` :
la coque devient une grille à deux colonnes ; le plateau prend la colonne de gauche, dimensionné sur
`min(100dvh − marges − zones sûres, 60vw)` ; les réglages (en-tête) et le tableau de bord passent à droite ; le conteneur
intermédiaire est mis en `display: contents` pour que plateau et rail soient placés par la même grille ; le `h1` est
masqué aux yeux mais reste dans le document (lecteurs d'écran) ; la règle du jeu reste dessous, sur toute la largeur.
Au-dessus de 500 px de haut, ou debout, rien ne change.

### taquin — reproduit, corrigé

Avant : le plateau tenait mais ne faisait que 178 px de côté à 740 × 360 (166 à 568 × 320) : tuiles de 33 px en 5 × 5.
Après : 344 px de côté (bac de 315 px), bas à 352 px. Les chiffres des tuiles suivent le plateau : leur taille, écrite
en JS sur `min(1vw, 0.66dvh)`, lit maintenant `var(--unite, …)`, et `--unite` n'est définie que dans ce bloc.
Banc : `mise-en-page.js taquin e2`, 5 écrans × 3 tailles, vert avec Archivo et en repli.

### memory — reproduit, corrigé

Avant : bas du tapis à 564 px à 740 × 360 (589 à 568 × 320). Après : 344 px ; toutes les cartes à l'écran pour les
quatre tailles et de un à quatre joueurs. La largeur de la grille est calculée pour que ses rangées tiennent dans la
hauteur (carte de 5 sur 6), bornée à 60 % de la largeur. Le script pose pour cela une variable de plus, `--rangees`,
à côté de `--colonnes` (`poserGrille()`, appelée à la construction et au redimensionnement) ; le nombre de colonnes
n'est pas changé. Le tapis est en `position: sticky` : à quatre joueurs sur un petit écran la colonne de droite est
plus haute que l'écran, la page défile et le tapis reste visible. Plus petite carte mesurée : 44 × 52 px (30 cartes à
568 × 320).
Banc : `mise-en-page.js memory e2`, 5 écrans × 16 configurations, vert avec Archivo et en repli.

### dames — reproduit, corrigé

Avant : bas du damier à 432 px à 740 × 360. Après : 344 px, damier de 344 px de côté (cases de 33 px, contre 31 px
debout à 360 px de large). Les deux bandeaux de camp (« Noirs · 20 pièces / La machine ») quittent le dessus et le
dessous du damier pour la colonne de droite, sinon ils coûtaient 52 px de hauteur au damier (cases de 24 px à
568 × 320). Le sous-titre fixe « 100 cases · 20 pions par camp » n'est plus affiché, comme le titre. Sous 700 px de
large, les trois commandes perdent leur icône (sinon « Zéro » sortait de l'écran à 568 × 320 : vu au banc).
La colonne de droite reste plus haute que l'écran sur les plus petits téléphones (443 px de page à 740 × 360) : la
page défile de 83 px et le damier, en `position: sticky`, reste entier à l'écran.
Banc : `mise-en-page.js dames e2`, 5 écrans × 2 modes, vert avec Archivo et en repli.

### mots — reproduit, corrigé

Avant : bas de la grille à 378,5 px à 740 × 360 ; à 844 × 390 elle tenait mais ne faisait que 232 px. Après : 344 px
de côté, bas à 352 px. La grille est en `position: sticky`. Le sous-titre (thème, taille, nombre de mots : tout est
déjà à droite) n'est plus affiché, et les deux listes sont resserrées pour tenir sur une rangée : à 740 × 360 la liste
des seize mots d'une grille 12 × 12 est entièrement visible à côté de la grille, sans défiler.
Le banc a été corrigé au passage : il comptait comme « dépassant à droite » un texte placé dans une boîte d'un pixel
qui le rogne (le sous-titre masqué) ; il ignore maintenant tout élément dont un ancêtre est une telle boîte.
Banc : `mise-en-page.js mots e2`, 5 écrans × 18 configurations (3 tailles × 6 thèmes), vert avec Archivo et en repli.

### awale — reproduit, corrigé

Avant : bas du plateau à 407 px à 740 × 360 (405 à 568 × 320). Après : 204 px ; plateau de 444 × 168 px avec ses deux
bandeaux de camp, à gauche, en `position: sticky`. Le plateau est large (1240 sur 470, ou 924 sur 470 sans ses
greniers quand l'écran fait moins de 620 px de large : ce recadrage existait) : sa largeur est bornée par 60 % de
l'écran, et par la hauteur avec la forme la plus haute des deux. La colonne de droite garde au moins 13,5 rem ;
dans ses cellules étroites le nom d'un camp passe sur deux lignes (« La / machine ») au lieu d'être coupé par des
points de suspension, et sous 840 px de large les trois commandes perdent leur icône.
**Écart assumé.** Un plateau aussi large serait plus grand en pleine largeur (708 × 268 px à 740 × 360), mais le trait
et les commandes passeraient alors sous le pli : j'ai suivi la consigne (plateau à gauche, 60 % de la largeur).
Le banc a gagné un contrôle au passage : un libellé centré qui sort de son bouton (il déborde des deux côtés sans
changer `scrollWidth`) est maintenant compté comme texte rogné ; rejoué sur les jeux déjà traités, rien de plus.
Banc : `mise-en-page.js awale e2`, 5 écrans × 2 modes, vert avec Archivo et en repli.

### taupes — reproduit, corrigé

Avant : bas du terrain à 404 px à 740 × 360 (452 à 844 × 390, 491 à 932 × 430) ; la boîte à outils et les commandes
étaient sous le pli. Après : terrain de 533 × 222 px, bas à 231 px, et **tout le jeu tient dans l'écran sans défiler** à
740 × 360 : bandeau, cinq commandes sous le terrain, choix du niveau et huit métiers à droite.
**Écart assumé par rapport à la consigne.** Le terrain est large (480 sur 200) : « 60 % de la largeur » le laissait
à 444 × 185 px avec les métiers sous le pli (essayé : trois colonnes de métiers, terrain de 461 px, 289 px seulement
à 568 × 320). J'ai borné le terrain par la hauteur (`(hauteur utile − bandeau − commandes) × 2,4`) et rangé les métiers
sur deux colonnes de 10 rem : le terrain fait 72 % de la largeur à 740 × 360, 64 % à 568 × 320.
Les boutons « Cadence » gardent leur icône (moins, plus : c'est elle qui les distingue), les trois autres la perdent.
Sous 340 px de haut, l'étiquette « Niveau » n'est plus affichée et les icônes des métiers passent à 16 px.
Ni la géométrie des niveaux, ni le dessin, ni les quotas ne sont touchés : seule la taille affichée du canevas change.
Banc : `mise-en-page.js taupes e2`, 5 écrans × 3 niveaux, vert avec Archivo et en repli ; `taupes/tout.js` : 14 bancs verts.

### solitaire — reproduit, corrigé

Avant : bas du plateau à 427,5 px à 740 × 360 (459,5 avec la barre du temps par coup), plateau de 245 px. Après :
344 px de côté, bas à 352 px, pour les cinq plateaux, les trois modes et les deux rythmes (30 configurations). Le
plateau est en `position: sticky`. Quand la barre du temps par coup est affichée au-dessus de lui, il lui laisse 2,5 rem
(`.board-col:has(.pace:not([hidden]))` ; `:has()` était déjà employé dans cette feuille ; un navigateur qui l'ignore
laisse le plateau dépasser de la hauteur de la barre). Les quatre listes de réglages se partagent la colonne de droite,
deux par rangée quand elle le permet : « Plateau » y est tronqué (« Octogone français — 37 tr… »), la ligne « trous,
pions, objectif » juste au-dessus reste affichée. Les panneaux du défi prennent la colonne de gauche et défilent avec
la page. Sous 860 px de large, les commandes perdent leur icône et passent à la ligne au besoin.
Banc : `mise-en-page.js solitaire e2`, 5 écrans × 30 configurations, vert avec Archivo et en repli.

**Bilan E2.** `node mise-en-page.js tous e2` : 35 lignes sur 35 (33 en échec au départ). Sur les plus petits téléphones
la colonne de droite peut rester plus haute que l'écran (dames, memory à quatre joueurs, solitaire) : la page défile
alors verticalement, le plateau reste entier à l'écran. Rien de tout cela n'est vérifié sur un téléphone réel :
Chromium, fenêtre aux dimensions du téléphone, `hasTouch`.

## E3 — tablette et portable en paysage

Au départ : memory, dames, taupes et solitaire défilaient à 1024 × 768 (800 à 834 px de page) ; les cartes du memory
passaient sous le pli à 1366 × 650 (bas à 720 px, 833 px à 30 cartes) ; le solitaire aussi quand la barre du temps par
coup est affichée (660 px, non signalé par les relecteurs). Taquin, mots et awalé tenaient déjà.
Le banc dit maintenant, pour E3, où s'arrête le dernier élément visible : la coque fait au moins la hauteur de l'écran,
`scrollHeight` seul ne dit donc pas la marge restante.

### memory — reproduit, corrigé

Avant : `scrollHeight` de 832 px (doigt) et 821 px (souris) à 1024 × 768 ; 932 px à 30 cartes ; bas des cartes à
720 px à 1366 × 650. Après : 768 px, toutes configurations (4 tailles × 1 à 4 joueurs) ; bas des cartes à 517 px à
1366 × 650. À partir de 860 px de large (mise en page à deux colonnes), la largeur de la grille est bornée par la
hauteur : `100dvh − 16,5 rem` pour les rangées, avec la variable `--rangees` introduite pour E2. Sous 860 px de large
rien ne change : sur un téléphone debout, borner par la hauteur donnerait des cartes de 41 px à 30 cartes.
Marge mesurée à 1024 × 768 au doigt : environ 20 px (16 px ajoutés à la réserve après une première mesure à 5 px).

### dames — reproduit, corrigé

Avant : `scrollHeight` de 834 px (doigt) et 823 px (souris) à 1024 × 768. Après : 768 px, dernier élément à 737 px
(marge de 15 px au doigt, 26 px à la souris). Resserrer les marges ne suffisait pas (50 px à gagner au plus, 66 px à
trouver) : au-dessus de 900 px de large le damier laisse 15 rem au reste de la page
(`max(100dvh − 15rem, 30rem)`, borné comme avant par 74dvh) et, sous 860 px de haut, les marges verticales de la coque
passent de 1,6 / 2,4 / 1,15 pas à 0,9 / 1,1 / 0,8. À 1024 × 768 le damier passe de 568 à 528 px de côté (−7 %). Le
plancher de 30 rem laisse les écrans plus bas comme avant : à 1366 × 650 le damier fait 480 px (481 avant) et la ligne
« Règle du jeu » reste sous le pli, comme avant.

### taupes — reproduit, corrigé

Avant : `scrollHeight` de 821 px (doigt) et 796 px (souris) à 1024 × 768. Après : 768 px, dernier élément à 737 px
(marge de 15 px au doigt, 40 px à la souris). Resserrer les marges gagnait 47 px sur les 53 à trouver : entre 740 et
900 px de haut (et au-dessus de 900 px de large) les marges verticales sont resserrées **et** le terrain laisse
23,5 rem au reste de la page. À 1024 × 768 le terrain passe de 990 × 412 à 941 × 392 px (−5 %) ; le canevas garde ses
480 × 200 points, la géométrie des niveaux n'est pas touchée. Sous 740 px de haut rien ne change (à 1366 × 650 le
terrain reste entier à l'écran, 555 px, et les outils sous le pli, comme avant) : y appliquer la même borne aurait
réduit le terrain de 38 %, ce que le constat ne demandait pas. `taupes/tout.js` : 14 bancs verts.

### solitaire — reproduit, corrigé

Avant : `scrollHeight` de 812 px (doigt) et 800 px (souris) à 1024 × 768, 844 et 832 px avec la barre du temps par
coup ; à 1366 × 650 le bas du plateau passait à 660 px avec cette barre (12 configurations sur 30 ; non signalé par les
relecteurs, vu au banc). Après : 768 px à 1024 × 768 pour les 30 configurations, bas du plateau à 611 px à 1366 × 650.
Même principe que les dames : au-dessus de 860 px de large le plateau laisse 14,5 rem au reste de la page (16,5 rem
quand la barre du temps est affichée, par `:has()`), avec un plancher de 30 rem (28 rem avec la barre), et les marges
verticales sont resserrées sous 860 px de haut. À 1024 × 768 le plateau passe de 568 à 536 px (−6 %).
Marge mesurée à 1024 × 768 au doigt : environ 14 px.

**Bilan E3.** `node mise-en-page.js tous e3` : 21 lignes sur 21 (10 en échec au départ), avec Archivo et en repli.
Taquin, mots et awalé n'ont pas été touchés. Les pages restent plus hautes que l'écran à 1366 × 650 pour les dames
(696 px), les taupes (832 px) et l'awalé (752 px) : le plateau y est entier, le constat ne demandait que les cartes du
memory à cette taille.
