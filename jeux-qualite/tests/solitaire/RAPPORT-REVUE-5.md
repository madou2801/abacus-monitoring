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
