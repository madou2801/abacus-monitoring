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
- **`d5-enregistrement.json`** (réécrit par `d5-decalages.js` à chaque passage) : la solution enregistrée du niveau 1
  sauve maintenant 9 au lieu de 8, et tient à −6 et −3 pas sur la bâtisseuse (0 avant) ; seul +6 perd encore (refus :
  la taupe est déjà en chute). Niveaux 2 et 3 inchangés.
- **Reste** : rien de touché à la solution de référence du niveau 1 dans `d5-decalages.js` (x = 194..198 : toujours dans la
  fenêtre). Le niveau est plus tolérant ; qu'un joueur réel le trouve aisé n'est pas mesuré.

## Q3 — Niveau 3 : solution qui tolère ±3 images sur chaque geste

Banc : `q3-niveau3-decalages.js` (5 contrôles, ≈ 25 s ; `--tirages=N` pour plus de tirages, `--depart` pour éprouver la
solution de D5 bis telle quelle, `--chercher` pour parcourir une grille). **Niveau et quota non modifiés** (14 taupes,
quota 10). `d5b-niveau3-robuste.js` exporte maintenant `jouer` et `rejouer` (aucun changement de comportement).

Méthode [EXÉCUTÉ] : la solution est jouée par sa politique, ses 7 gestes (taupe, pas, métier) enregistrés, puis rejoués à
instants fixes ; un pas = une image de 33 ms. Exigé dans chaque cas : au moins 10 sauvées et aucun geste refusé.
1. chaque geste seul décalé de −3 à +3 (7 × 6 = 42 essais) ;
2. tous les couples de gestes (21 couples × 48 combinaisons non nulles de [−3, +3]² = 1 008 essais) ;
3. tirages où les 7 gestes sont décalés ensemble, chacun au hasard dans [−3, +3] (générateur à graine fixe) :
   1 000 dans le banc, 5 000 lors d'un passage long.

- **Avant** (solution de D5 bis, bloqueuse de gauche en x = 168, `--depart`) : seuls 42/42 ; mais
  `ECHEC tous les couples de gestes decales dans [-3, +3] : 1 perdu(s) sur 1008, pire 8 sauvees` (bloqueuse de droite +3 et
  bloqueuse de gauche −3) et `ECHEC 1000 tirages … : 15 perdu(s), pire 8 sauvees`. Cause : la 3e taupe, renvoyée par la
  bloqueuse de droite, arrive 6 px plus tard ; la bloqueuse de gauche posée 3 pas plus tôt tombe en x = 177, hors de sa
  plage utile (152..176 mesurée en D5 bis).
- **Retenu** : même méthode, bloqueuse de gauche visée **au milieu de sa plage, x = 164**. Plan : 1. bâtisseuse taupe 1
  pas 231 (x = 255) ; 2. bloqueuse taupe 2 pas 231 (x = 239) ; 3. relance bâtisseuse pas 275 ; 4. bloqueuse taupe 3 pas 313
  (x = 164) ; 5. relance pas 319 ; 6. relance pas 363 ; 7. bombe sur la taupe 2 pas 415. **12 sauvées sur 14.**
- **Mesuré** [EXÉCUTÉ] : seuls 42/42 à 12 ; couples 0 perdu sur 1 008 (pire 12) ; 1 000 tirages 0 perdu (pire 12) ;
  passage long de 5 000 tirages : 0 perdu, pire 12. Aucun cas ne descend sous 12 : la marge sur le quota reste de 2.
- **Reste** : l'espace complet des décalages simultanés (7⁷ = 823 543 cas) n'est pas parcouru, seulement échantillonné.
  Le rejeu à instants fixes ne dit rien de la découvrabilité : qu'un joueur trouve sans indice la méthode à deux bloqueuses
  et la bombe n'est pas établi. La précision demandée au joueur reste ±3 images (±100 ms) par geste, en plus de viser les
  bonnes taupes. Le passage du quota à 9 sur 14 n'est donc pas nécessaire au sens du critère fixé ; décision au propriétaire.

## Q4 — Sortie : comportement conservé, fixé par un banc

Banc : `q4-sortie.js` (7 contrôles). **Aucune modification de `taupes/index.html`** : le banc passe sur le code actuel,
comme voulu (il fige un comportement, il ne corrige rien ; la règle « le banc échoue d'abord » ne s'applique pas).

Règle actuelle [LU puis EXÉCUTÉ] : `dansLaSortie` sauve toute taupe vivante dont les pieds sont dans x ∈ [s.x − 9, s.x + 9],
y ∈ [s.y − 4, s.y + 12], quel que soit son état. Sur le niveau 1 (sortie 436, 120), terrier fermé :
- tunnel creusé sous la sortie, sol en y = 132 (s.y + 12), taupe qui y marche : **sauvée** (43 pas, état MARCHE seul) ;
- même tunnel un pixel plus bas (sol en y = 133) : passe dessous, **non sauvée** (limite actuelle relevée) ;
- puits sans fond sous la sortie, taupe lâchée 40 px plus haut : **sauvée pendant la chute** (en y = 117, état CHUTE seul) ;
- même chute en x = 446 (s.x + 10) : non sauvée, morte au fond.
- Témoin : sur une copie en mémoire où seule une marcheuse au niveau du sol est sauvée, le tunnel et la chute basculent
  (non sauvées) : le banc voit bien un changement de la règle.
