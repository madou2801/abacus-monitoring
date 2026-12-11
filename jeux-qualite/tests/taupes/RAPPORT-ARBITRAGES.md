# Les Taupes — application des arbitrages Q2, Q3, Q4

Fichier : `taupes/index.html`. Départ : `7749f73`. Convention : **[EXÉCUTÉ]** = constaté par un banc de ce dossier
(Chromium, Playwright, simulation pas à pas par le crochet `window.__taupes`) ; **[LU]** = lu dans le code, non exécuté.
Aucun essai sur appareil réel.

## Q2 — Niveau 1 : banquette de 12 px, quota inchangé

Banc : `q2-niveau1-banquette.js` (7 contrôles). `d4-niveau1.js` adapté (voir plus bas).

- **Avant** [EXÉCUTÉ] : fenêtre de réussite de la bâtisseuse seule = x 192..199, **8 px, 267 ms**. Ligne d'échec du banc sur
  `7749f73` : `ECHEC fenetre de reussite de la batisseuse seule : 8 px continus (exige : 20 ; avant : 8)` (et la banquette
  absente : 2 échecs sur 7).
- **Changé** : `sol(208, 12, 126)` ajouté au terrain du niveau 1 (variante V3 de `RAPPORT.md`). Le vide réel va de 200 à 207 ;
  la marche, 6 px sous la rive, de 208 à 219. Quota, nombre de taupes, temps, cadence, stock : inchangés.
- **Après** [EXÉCUTÉ] :
  - bâtisseuse seule : x **180..199 = 20 px, 667 ms**, 9 à 10 sauvées sur 10 (quota 7) ;
  - solution connue (bâtisseuse, bloqueuse, bombe) tenue en 180, 190, 199 ;
  - sans métier : 0 sauvée ; sans bâtisseuse (bloqueuse au bord puis bombe sur elle) : 0 sauvée. Le pont reste obligatoire.
- **Aspect** [EXÉCUTÉ, capture regardée] : toile du niveau 1 en thème clair et sombre (`colorScheme` de Chromium). La
  banquette porte la même croûte d'herbe que les rives et se lit comme une marche au pied de la rive droite ; le fossé
  reste visiblement un fossé (8 px logiques, 16 px à l'écran à 1000 px de large). Rien ne dépend du thème dans la toile.
- **`d4-niveau1.js`** : la variante V3 est devenue le niveau ; « niveau actuel » est le niveau à banquette, l'ancien terrain
  est mesuré sur une copie en mémoire (banquette réduite à une largeur nulle), V1 et V2 sont appliquées à l'ancien terrain.
  Contrôle ajouté : sur le niveau actuel, A tenue en 180, 190, 199 et B sur 20 px au moins.
- **Reste** : rien de touché à la solution de référence du niveau 1 dans `d5-decalages.js` (x = 194..198 : toujours dans la
  fenêtre). Le niveau est plus tolérant ; qu'un joueur réel le trouve aisé n'est pas mesuré.
