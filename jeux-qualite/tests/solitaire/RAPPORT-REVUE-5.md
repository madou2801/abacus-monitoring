# Solitaire — corrections après la revue n° 5 (départ : 8f64860)

Les mesures d'écran communes aux sept jeux (E1 pour les autres jeux, E2, E3) sont dans `../ecrans/RAPPORT-REVUE-5.md`.

## J1 — un tour de défi se rouvrait en partie libre après rechargement

Banc : `j1-defi-rechargement.js` (13 contrôles).

**Avant (8f64860), exécuté.** Défi lancé, deux coups joués, page rechargée :

    ECHEC 1 pendant le tour, la sauvegarde ne contient ni plateau, ni historique, ni temps (clés : variant,pace,palette,custom,mode,temps,diagonals,cells,history,elapsed,ecoule,hints,records,finRaison,resteMs)
    ECHEC 1 après rechargement : pas de partie libre reprise au milieu du tour (coups=2, pions=12/14, temps=0 s)
    ECHEC 1 la sauvegarde écrite après rechargement est celle d’une partie libre neuve (coups enregistrés=2)
    ECHEC 2 après « Passer la main » puis rechargement : pas de partie libre reprise (coups=3, mode=libre)

**Changé.** `save()` : en mode `defi`, seuls les réglages (plateau, rythme, palette, couleurs, diagonales, aides) et les
tables `records` et `temps` sont écrits ; `cells`, `history`, `elapsed`, `ecoule`, `finRaison`, `resteMs` ne le sont plus.
`load()` n'est pas modifié : sans plateau dans la sauvegarde il renvoie déjà 1 (réglages seuls) et la page ouvre une partie
libre neuve.

**Après, exécuté.** 13/13.

**Ce qui n'a pas été reproduit.** La partie « peut inscrire un record » du constat : le rechargement n'inscrivait rien de
plus (`avant {"triangle|ortho|libre":12}, après {"triangle|ortho|libre":12}`), parce que le record de pions est inscrit
pendant le tour de défi lui-même (`peindreRecord` traite le défi comme une partie libre : `mode !== 'chrono'`). Ce
comportement existait avant et n'est pas touché ici : le constat ne le demandait pas. À décider par ailleurs : un tour
de défi doit-il compter pour le record de pions de l'appareil ?

**Conséquence assumée.** Passer en mode défi efface de la sauvegarde la partie libre en cours ; elle était déjà perdue,
puisque « Commencer » comme « Annuler » appellent `reset()`.

## E1 — débordement horizontal à 320 et 360 px

Banc : `../ecrans/mise-en-page.js solitaire e1` (32 configurations par écran : 5 plateaux × libre, contre-la-montre,
défi en cours × sans limite, Pro ; plus le formulaire du défi à quatre joueurs et le panneau « Au tour de »).

**Avant (8f64860), exécuté.**

    ECHEC E1 solitaire 320 × 568 au doigt : 30 configuration(s), 30 en défaut ; par exemple octogone / libre / rythme libre : scrollWidth 368 ≠ innerWidth 320 ; div.board-col dépasse à droite (368.1 px)
    ECHEC E1 solitaire 360 × 640 au doigt : 30 configuration(s), 30 en défaut ; par exemple octogone / libre / rythme libre : scrollWidth 368 ≠ innerWidth 360 ; div.board-col dépasse à droite (368.1 px)

Avec les polices de repli (`--repli`) : 377 px, le chiffre des relecteurs.

**Cause mesurée.** Pas `dl.stats` seul. La colonne unique de `.play` (`1fr`, donc `minmax(auto, 1fr)`) prenait la
largeur minimale de son contenu le plus large : les trois boutons « Annuler / Recommencer / Indices » avec icône
(101 + 145 + 97 px et deux gouttières : 358 px). Les compteurs suivaient (356 px).

**Changé (CSS seulement).**
- `.play` : `grid-template-columns: minmax(0, 1fr)` ; `.board-col` : `min-width: 0` et la même colonne bornée ;
  `.stats` : `repeat(3, minmax(0, 1fr))` ; `.stat` : `min-width: 0` (correction demandée).
- `.controls`, sous 480 px de large : `flex` avec passage à la ligne, sans icône, marges latérales réduites. Sans cela
  la colonne bornée aurait seulement déplacé le débordement dans les boutons. Au-dessus de 480 px rien ne change.
- Trouvé par le banc une fois le reste corrigé : le formulaire du défi débordait aussi (341 px, 375 en repli), la liste
  « Plateau » imposant sa largeur à `.panneau-carte` et `.joueurs-champs`. Ces deux grilles ont reçu
  `grid-template-columns: minmax(0, 1fr)`.

**Après, exécuté.** 32/32 à 320 et à 360 px, avec Archivo et en repli. Aucun texte rogné (« Meilleur temps » passe sur
deux lignes dans sa cellule).

## E2 — téléphone couché

Détail dans `../ecrans/RAPPORT-REVUE-5.md` (section solitaire). Avant : bas du plateau à 427,5 px à 740 × 360. Après :
352 px, plateau de 344 px, 30 configurations × 5 écrans couchés.

## E3 — tablette et portable en paysage

Détail dans `../ecrans/RAPPORT-REVUE-5.md` (section solitaire). Avant : page de 812 px à 1024 × 768 (844 avec la barre
du temps par coup). Après : 768 px pour les 30 configurations ; plateau de 568 à 536 px.
