# Les Taupes — validation par l'exécution des corrections 341d4af / af273e3

Fichier éprouvé : `taupes/index.html`. Version de référence des bancs « avant » : `af273e3`
(option `--avant`, le crochet de test actuel y est greffé en mémoire).
Je n'ai fait aucun commit ni aucune écriture git. Seul `taupes/index.html` a été modifié, plus ce dossier de bancs.
(Des commits « Point d'étape » faits par ailleurs pendant ce travail contiennent déjà ces fichiers : l'écart complet se lit par
`git diff af273e3 -- taupes/index.html` — 7 blocs, 63 lignes ajoutées, 6 retirées.)

Convention : **[EXÉCUTÉ]** = constaté par un banc de ce dossier ; **[LU]** = déduit à la lecture du code, non exécuté.

## Modifications faites à `taupes/index.html`

| # | Quoi | Pourquoi (banc) |
|---|------|-----------------|
| M0 | Crochet de test `window.__taupes` : ajout de `creuser`, `creuserCercle`, `poser`, `fermerTerrier`, `placer`, `toutes`, `donner`, `gel` | accès manquants pour poser une situation ; aucun effet sur le jeu |
| M1 | Perceuse : la sonde 9..14 ignore les colonnes hors terrain | `d1-perceuse.js` : avant 2 échecs, après 0 |
| M2 | Bâtisseuse : appui contrôlé AVANT la pose, à chaque pas | `d3-batisseuse.js` : marche détruite → avant 4 échecs, après 0 |
| M3 | Bâtisseuse : le plafond (`solide(x, y - HAUTEUR_TAUPE)`) arrête le chantier | `d3-batisseuse.js` : plafond bas + vrais niveaux 2 et 3 → avant 6 échecs, après 0 |
| M4 | `abandonnerClavier` : l'annonce dit « le jeu reste en pause » quand il l'est | `d6-gel.js` : avant 1 échec, après 0 |
| M5 | `charger()` remet `data-choix="false"` sur la palette | `d6-gel.js` : avant 2 échecs, après 0 |
| M6 | CSS : `@media (prefers-reduced-motion: reduce)` coupe les transitions de la palette, de la loupe et du voile | `d7-palette.js` : avant 2 échecs, après 0 |

Extraits du diff :

```diff
       case BATIT: {
+        if (!solide(t.x, t.y)) { t.etat = CHUTE; t.chute = 0; return; }      (M2)
         t.compteur++;
 ...
-        if (solide(t.x + t.dir, t.y - 3) || t.x <= 1 || t.x >= LARGEUR - 2) {
+        if (solide(t.x + t.dir, t.y - 3) || solide(t.x, t.y - HAUTEUR_TAUPE) ||   (M3)
+            t.x <= 1 || t.x >= LARGEUR - 2) {
 ...
       case PERCE:
-          for (var xx = 9; xx <= 14; xx++) if (solide(t.x + t.dir * xx, yy)) { reste = true; break; }
+          for (var xx = 9; xx <= 14; xx++) {                                    (M1)
+            var sx = t.x + t.dir * xx;
+            if (sx >= 0 && sx < LARGEUR && solide(sx, yy)) { reste = true; break; }
+          }
```

## D1 — Perceuse

Bancs : `d1-perceuse.js` (38 contrôles, tout passe ; `--avant` : 2 échecs), `d1-perceuse-constantes.js` (5 contrôles).

**[EXÉCUTÉ]**
- Parois de 1, 5, 46, 100 px, droite ET gauche : toutes percées de part en part (0 px de paroi restant à hauteur de corps),
  métier rendu au coup de foret même qui achève la paroi (0 pas de trop), sol et paroi au-dessus du tunnel intacts.
  Durées : 2 pas (1 et 5 px), 80 pas = 2,7 s (46 px), 188 pas = 6,3 s (100 px). Résultats strictement symétriques.
- Elle ne s'arrête jamais dans une paroi épaisse (état PERCE continu jusqu'à la percée).
- Distance de départ : le métier perce si la première colonne de paroi est à **15 px ou moins** ; à 16 px et plus il est rendu en 2 pas (métier dépensé pour rien).
- Deux parois séparées par du vide : la seconde est attaquée si elle commence à 14 px ou moins devant la taupe au coup de foret qui achève la première
  → vide franchi de **5 px** quand la première paroi fait ≥ 10 px (6 px : s'arrête dans le vide, entre les deux). Une paroi fine avalée d'un seul coup de foret laisse plus de marge (vide de 6 px encore franchi).
- Bord du niveau (parois 470..479, 380..479, 0..9, 0..99) : x reste dans [1, 478], demi-tour au bord, taupe vivante, `dehors` = 1.
- Sol détruit sous la perceuse : quitte PERCE en 1 à 2 pas, tombe (fosse sans fond : morte ; fosse de 20 px : atterrit, redevient marcheuse).
- **Défaut reproduit et corrigé (M1)** : à moins de 15 px du bord, sans rien devant elle, la perceuse forait le vide jusqu'au bord (20 pas au lieu de 2), parce que `solide()` rend vrai hors terrain. Avant : `ECHEC en plein air a 10 px du bord droit : metier rendu en 20 pas, en x=478` (idem à gauche). Après : 2 pas. Gravité faible (0,6 s de ralenti, aucun niveau concerné).
- Constantes, mesurées sur copies en mémoire :

| sonde | parois 46 / 100 px | départ max | vide franchi |
|-------|--------------------|-----------|--------------|
| 1 à 8 (ancienne) | NON (390 et 930 px restants) | 5 | 0 |
| 8 à 14 | oui | 15 | 5 |
| **9 à 14 (actuelle)** | oui | 15 | 5 |
| 10 à 14 | NON (reste la dernière colonne, 10 px) | 5 | 0 |
| 9 à 9 | oui | 10 | 0 |
| 9 à 11 | oui | 12 | 2 |
| 9 à 20 | oui | 21 | 11 |

**Formule proposée (non appliquée : aucun défaut ne l'exige)** — `premier = LARGEUR_FORET - AVANCE = 10 - 1 = 9` est dérivable et exact (8 est équivalent, 10 est faux).
`dernier = premier + PORTEE - 1` avec `PORTEE = 6` : ce n'est PAS une donnée géométrique mais un réglage (départ max = dernier + 1, vide franchi = dernier − 9). Il coïncide avec la largeur dessinée du corps (6 px) sans en dépendre.

**[LU]** Une perceuse perd son métier dès une descente de 1 px (elle « tombe ») : sans effet sur les trois niveaux, dont les sols sont plats.

## D2 — Mineuse

Banc : `d2-mineuse.js` (28 contrôles, tout passe, y compris `--avant` : la correction d'origine tient).

**[EXÉCUTÉ]**
- 6 terrains × 2 sens (sol plein, pied de paroi, pente montante, pente descendante, plateforme de 12 px, bord du niveau) : à chaque pas en MINE,
  appui perdu 0 fois, corps dessiné dans le sol 0 fois après le premier coup de pioche. Symétrie droite/gauche exacte.
- Plateforme fine : 35 pas, perce, retombe vivante sur le sol du dessous. Bord : demi-tour, vivante.
- **Cortège : une mineuse + 6 marcheuses**, plateau → falaise → terrasse, mur au bout : 7/7 vivantes après 3000 pas, 7/7 ont descendu le tunnel, **7/7 l'ont remonté en sens inverse**, 7/7 l'ont redescendu ; 0 demi-tour dans le tunnel après la fin du percement ; hauteur libre minimale 13 px (corps : 9), plus grande marche du plancher 1 px. Idem en miroir.
- Contre-épreuve : en remettant `HAUTEUR_TAUPE` rangées sur une copie, la mineuse abandonne après 2 pas → le banc voit bien le défaut d'origine.

**Constats sans correction**
- [EXÉCUTÉ] Selon la parité du départ, la mineuse (et la bâtisseuse) fait demi-tour sur la colonne 0 ou 479, 1 px au-delà de la borne de marche (1..478), mais dans la toile. Aucune conséquence mesurée.
- [EXÉCUTÉ] Au premier coup de pioche contre une paroi, la rangée y−10 (non dessinée) reste pleine pendant 3 pas.
- [EXÉCUTÉ] Sur le vrai niveau 2 (sol plein jusqu'en bas), une mineuse laissée à elle-même descend jusqu'au fond : **12 mortes sur 12**, la file la suit dans le trou. Comportement « à la Lemmings », mais le niveau offre 2 mineuses et 2 creuseuses qui sont donc des pièges → arbitrage produit.

## D3 — Bâtisseuse

Banc : `d3-batisseuse.js` (29 contrôles, tout passe ; `--avant` : 10 échecs).

**[EXÉCUTÉ]**
- Fossé de 20 px sans fond, 2 sens : 12 marches, 0 pas sans appui, 0 case posée dans du plein, métier rendu de l'autre côté.
- Fin du stock : 12 marches en 51 pas (48 + 3 d'attente), +12 px de haut, +24 px d'avance, puis **repart en sens inverse** (elle redescend son escalier). Stock du métier épuisé : refus annoncé « Il ne reste plus de bâtisseuse. ».
- Bords : aucune sortie de la toile ; les cases de marche demandées hors toile (2 à 6) sont rognées. En haut du terrain elle retombe proprement.
- **À quel instant le moteur contrôlait-il l'appui ?** Après la pose ET après le déplacement — c'est-à-dire sur la marche qu'elle vient de poser, donc toujours vrai (sauf en haut du terrain). Ce n'était pas le bon instant.
  **Défaut reproduit et corrigé (M2)** : marche détruite sous ses pieds au milieu du fossé (cratère direct, ou vraie bombe portée par la taupe suivante) → avant : 5 à 6 marches posées dans le vide, 23 à 24 pas encore en BATIT, un demi-pont suspendu ; après : chute au pas suivant, 0 marche.
- **Défaut reproduit et corrigé (M3)** : plafond bas. Avant : avec 12 ou 16 px libres, elle monte la tête dans la roche (20 à 24 pas, jusqu'à 42 cases du corps), puis reste **coincée à vie** (300 demi-tours en 300 pas, course 0). Reproduit sur les vrais niveaux : niveau 3 (bâtisseuse relancée vers la gauche sous la plateforme haute : coincée en x=160 y=66) et **niveau 2 (bâtisseuse donnée dans le tunnel de la perceuse : coincée, et 0/3 des suivantes passent encore)**. Après : elle s'arrête sous le plafond, repart à pied, 3/3 suivantes passent.
- Obstacle devant (paroi à 4, 8, 14 px) : demi-tour, repart à pied.

**Constat sans correction** [EXÉCUTÉ] : contre une paroi, les 2 dernières marches débordent dedans — 6 cases repeintes en couleur de brique dans la roche. Le masque physique ne change pas (cases déjà pleines) : purement visuel. Correctif possible : ne peindre que les cases vides dans `poserRect` → arbitrage.

## D4 — Niveau 1 « Le premier pont »

Banc : `d4-niveau1.js` (≈ 25 s ; 139 positions × 3 stratégies × 4 terrains, chaque partie jouée jusqu'au verdict). Tout est **[EXÉCUTÉ]**.
Aucune modification du fichier : les variantes sont jouées sur des copies en mémoire.

Stratégies : **A** solution connue (bâtisseuse en X, bloqueuse sur la suivante vers 146..152, bombe sur la bloqueuse) ; **B** bâtisseuse seule en X ; **C** bâtisseuse en X relancée une fois quand ses 12 marches sont posées (2 métiers sur 6 en stock). X balayé de 61 à 199, quota 7/10.

### Cartographie du niveau actuel (fossé 200..219)

| X du déclenchement | A (solution connue) | B (bâtisseuse seule) | C (relancée 1 fois) |
|---|---|---|---|
| 61..167 | 0 | 0 | 0 |
| 168..171 | 0 | 0 | 7 |
| 172..185 | 0 | 0 | 8 |
| 186..191 | 0 | 0 | 9 |
| **192..199** | **8** | **9** | 9 |

- **La fenêtre réelle de la solution connue est 192..199 : 8 px, soit 267 ms** (et non 5 px : 194..198 n'était que la plage visée par le plan enregistré). Bord dur des deux côtés : 191 → 0 sauvée, 200 n'existe pas (le sol s'arrête en 199).
- Explication mesurée par D3 : 12 marches = 24 px d'avance, la dernière marche couvre X+22..X+27 ; il faut X+27 ≥ 219. Fenêtre = 28 − largeur du fossé.
- Vitesse : 1 px par pas, 30 pas/s → 33,3 ms par pixel ; mesuré sur la vraie boucle : 119 px en 3983 ms = 29,9 px/s (une seule mesure d'horloge, indicative).
- **La bloqueuse et la bombe ne servent à rien** : la bâtisseuse seule sauve 9 taupes, la solution connue 8 (elle sacrifie la bloqueuse). Partie finie en 27 à 31 s sur 180.

### Autres solutions (niveau actuel)

- Bâtisseuse seule en x=196 donnée à la n-ième taupe sortie : 1re → 9, 2e → 8, **3e → 7**, 4e → 6. Le joueur a donc **trois passages** de 267 ms, espacés de 14 pas (467 ms).
- **Relance (C)** : fenêtre **168..199 = 32 px = 1067 ms**, 7 à 9 sauvées. Demande un second appui sur la bâtisseuse elle-même au moment où elle finit.
- **Rattrapage** : première bâtisseuse lancée trop tôt (X = 100, 150 ou 170), seconde donnée à la marcheuse suivante passant en x=196 → 9 sauvées. Le stock de 6 pardonne donc un premier essai raté (sauf X ≈ 185, où l'escalier raté recouvre la zone utile : 0 avec cette politique, autres rattrapages non explorés).
- Sans aucun métier : 0 sauvée. Aucune solution sans bâtisseuse n'a été cherchée au-delà (bombe et bloqueuse ne franchissent pas un fossé).

### Ajustements locaux simulés (objectif : fenêtre de 15 à 20 px pour la bâtisseuse seule)

| Variante (retouche du tableau `terrain`) | Fenêtre A | Fenêtre B | Fenêtre C | Sauvées dans la fenêtre (B) | Sans rien faire | Durée max |
|---|---|---|---|---|---|---|
| actuel — fossé 20 px | 192..199 = 8 px / 267 ms | 8 px | 168..199 = 32 px | 9 | 0 | 29 s |
| **V1** rive droite avancée : `sol(210, 270, 120)`, fossé 10 px | 182..199 = **18 px / 600 ms** | 18 px | 158..199 = 42 px | 9 à 10 | 0 | 29 s |
| **V2** rive gauche prolongée : `sol(0, 208, 120)`, fossé 12 px | 192..207 = **16 px / 533 ms** | 16 px | 168..207 = 40 px | 9 à 10 | 0 | 29 s |
| **V3** banquette au pied de la rive droite : ajout de `sol(208, 12, 126)` (marche de 6 px, vide réel 200..207) | 180..199 = **20 px / 667 ms** | 20 px | 156..199 = 44 px | 9 à 10 | 0 | 29 s |

Effet sur le reste du niveau, identique pour les trois : le pont reste obligatoire (0 sauvée sans métier), la durée ne change pas, la sortie et le quota ne sont pas touchés ; dans la moitié haute de la fenêtre la bâtisseuse seule sauve 10/10 au lieu de 9 (les taupes qui la doublent retombent sur la rive au lieu du vide). V3 garde l'aspect d'un fossé large ; V1 et V2 le rétrécissent à l'écran.

**Arbitrage laissé ouvert** : choisir V1, V2 ou V3 — ou ne rien toucher et réécrire la solution de référence (bâtisseuse seule, 3 passages, relance possible), puisque le niveau est déjà plus tolérant que le plan enregistré ne le laissait croire.

## D6 — Gel de la simulation

Banc : `d6-gel.js` (31 contrôles, tout passe ; `--avant` : 3 échecs). Les causes sont posées par de vraies entrées (clic sur Pause, flèche sur la toile, doigt via CDP) ; « terminée » en déroulant `T.pas()` jusqu'au verdict. Le verdict « tourne / figée » est lu sur l'état du jeu après **30 images réelles** de la boucle, pas sur les drapeaux ni sur un délai.

**Y a-t-il une fonction unique ?** [LU] Non. La décision est une expression en ligne, à un seul endroit : `var anime = !enPause && !geleParVisee && !geleParClavier && !finie;` dans `image()`. Une seconde expression voisine décide du repeint. Aucune autre partie du code ne décide si la simulation tourne.

**[EXÉCUTÉ]**
- **16 combinaisons sur 16 conformes** : la simulation avance si et seulement si aucune des quatre causes n'est active (1 cas « avance », 15 « figée »). Avec `finie`, la boucle d'animation est arrêtée (`boucle: false`) dans les 8 cas.
- Sélection clavier puis Échap : tout levé, reprise. Visée tactile (doigt posé) puis Échap : idem.
- **Annuler ne lève jamais la pause** : pause + sélection clavier + Échap → pause conservée ; pause + visée tactile annulée → pause conservée ; pause + métier donné au doigt → métier parti (stock 2 → 1), pause conservée ; état chargé (palette ouverte à la souris + sélection clavier + pause) + Échap → visée et sélection levées, pause conservée.
- **Aucun gel résiduel** après changement de niveau ni après « Recommencer », lancés depuis l'état chargé (trois causes actives) : quatre drapeaux à faux, voile fermé, simulation relancée.
- **Une partie terminée ne reprend pas** : bouton Pause, Espace, flèche, Entrée, Échap, `visibilitychange` → `finie` reste vrai, aucun autre drapeau ne se pose, rien ne bouge. Seul le bouton du verdict relance.

**Verdict sur la centralisation** : aucun banc ne montre d'incohérence de la décision elle-même → **je n'ai pas centralisé** (consigne : seulement si une incohérence est montrée). Si on veut l'écrire quand même : extraire `function simulationTourne()` et l'exposer dans `gel()` — 3 lignes, comportement inchangé.

**Défauts reproduits et corrigés (périphériques à la décision)**
- **M4** — pause + sélection clavier + Échap : l'annonce (lecteur d'écran) disait « Sélection abandonnée, le jeu reprend. » alors que le jeu restait en pause.
  ```diff
  -    annoncer('Sélection abandonnée, le jeu reprend.');
  +    annoncer(enPause ? 'Sélection abandonnée, le jeu reste en pause.' : 'Sélection abandonnée, le jeu reprend.');
  ```
- **M5** — changer de niveau ou relancer pendant le choix d'un métier laissait la palette avec `data-choix="true"` (`charger()` ne passe pas par `fermerVisee`). Aucune conséquence visible démontrée (la palette est alors cachée par `visibility`) ; état résiduel incohérent, corrigé par une ligne.
  ```diff
       $('palette').setAttribute('data-actif', 'false');
  +    $('palette').setAttribute('data-choix', 'false');
  ```

**Constats sans correction**
- [EXÉCUTÉ] Un clic de souris sur la toile ne lui donne pas le focus clavier (`pointerdown` est annulé par `preventDefault`) : les flèches ne répondent qu'après Tab. Le premier jet du banc l'a révélé.
- [LU, non exécuté] Pendant une sélection clavier, bouger la souris sur la toile remplace `survol` : le cadre de la taupe sélectionnée disparaît alors que le jeu reste gelé par le clavier. Les causes « visée » et « clavier » se cumulent sans s'exclure (combinaison testée : figée, cohérente).

## D7 — Palette des métiers

Banc : `d7-palette.js` (16 contrôles, tout passe ; `--avant` : 2 échecs). Les instants de l'animation sont obtenus en figeant les transitions CSS par l'API Web Animations (aucune attente d'horloge), puis sondés par `elementFromPoint`, `focus()` et un vrai clic de souris.

**[EXÉCUTÉ] — mouvement normal**
- **Au repos, la palette est inerte** : `visibility: hidden`, hors du test de collision, `focus()` refusé, 0 arrêt de tabulation sur 40 Tab, un vrai clic à son emplacement ne dépense rien.
- **L'animation ne décide pas de l'attribution** : ouverture figée à 0 ms (opacité 0, échelle 0,9) → bouton déjà cliquable et focalisable, le clic donne le métier (stock 2 → 1). À l'inverse, pendant le fondu de fermeture le clic ne donne rien : c'est le garde JavaScript `if (!visee || !visee.choix) return;` qui tranche, pas le CSS.
- **Fermeture puis réouverture immédiate** (Échap puis clic sans attendre) : la palette est `visible` tout de suite, cliquable, le métier part, puis retour complet au repos.
- **Constat, non corrigé** : pendant le fondu de fermeture (110 ms), la palette **reste sous le pointeur et accepte le focus** — mesuré à 100 ms sur 110, opacité 0,005. Le clic est alors avalé (aucun métier donné, aucune visée ouverte, mais il n'atteint pas non plus ce qui est dessous). Fenêtre de 0,11 s, sans effet sur l'état du jeu.
  Deux correctifs possibles, **laissés à l'arbitrage** : (a) supprimer le délai de `visibility` → inertie immédiate, mais plus de fondu de fermeture ; (b) `.palette[data-actif="false"] .palette-btn { pointer-events: none; }` → le fondu reste, le clic traverse (un double-clic rapide sur un bouton atteindrait alors la toile dessous et pourrait donner le métier retenu à une taupe placée là), le focus reste possible 0,11 s.

**[EXÉCUTÉ] — `prefers-reduced-motion: reduce`**
- **Défaut reproduit et corrigé (M6)** : la page ignorait la préférence (transitions `0.11s, 0.11s, 0s`, délai `0.11s`), contrairement à neuf autres pages du dépôt. Après : `transition: none` → plus de fondu, donc plus de fenêtre : la palette fermée est inerte immédiatement (clic traversant, focus refusé). Ouverture, attribution et réouverture immédiate fonctionnent à l'identique.
  ```diff
  +  @media (prefers-reduced-motion: reduce) {
  +    .visee, .palette, .palette[data-actif="true"] { transition: none; }
  +    .voile { animation: none; }
  +  }
  ```

**[LU, non exécuté]** Après un métier donné au clavier depuis la palette (Tab + Entrée sur un bouton), `construirePalette()` détruit le bouton focalisé : le focus retombe sur `body`. Les autres transitions de la page (`.outil`, flèche du `<details>`) ne sont pas couvertes par M6.

## Bloqueuse (correction 341d4af : elle tombe si le sol disparaît)

Banc : `d3b-bloqueuse.js` (5 contrôles, tout passe, y compris `--avant`). **[EXÉCUTÉ]** Tant que le sol tient : immobile, renvoie la marcheuse. Sol retiré : CHUTE dès le pas suivant ; 40 px → atterrit vivante et **redevient marcheuse** (elle ne bloque plus) ; 80 px → morte (seuil 64) ; rien dessous → morte. La correction tient.

## D5 — Solutions des niveaux 2 et 3 sous décalage (PARTIEL)

Banc : `d5-decalages.js` (7 contrôles exigés, tout passe ; les décalages sont des lignes « constat », `--strict` en fait des échecs). Enregistrement complet (séquences, rangs, pas, stocks, 60 rejeux décalés) : `d5-enregistrement.json`.
Fait : enregistrement, rejeu identique, décalage de chaque attribution seule puis de toutes ensemble, à −6, −3, −1, +1, +3, +6 pas. **Non fait** : recherche d'une solution plus robuste pour le niveau 3 ; cartographie au pixel des niveaux 2 et 3 comme en D4.

**[EXÉCUTÉ]** Résultats identiques sur la version de référence et sur le fichier corrigé (M1 à M6 ne changent aucune des trois solutions).

| Niveau | Séquence enregistrée (taupe, pas) | Résultat | Stock restant utile | Décalage d'une attribution | Toutes ensemble |
|---|---|---|---|---|---|
| 1 (non-régression) | bâtisseuse (1re, pas 149, x=194) ; bloqueuse (5e, 157) ; bombe (5e, 201) | 8 / quota 7, 794 pas | bâtisseuse 5, bloqueuse 1, bombe 1 | bâtisseuse : −1, +1, +3 → 8 ; **−3, −6 → 0 ; +6 → 0 (refus : en chute)** ; bloqueuse et bombe : 8 partout | perdu à −6, −3, +6 |
| 2 | perceuse (1re, pas 195, x=224) | **12 / quota 9**, 966 pas | perceuse 3 | −6 à +3 → 12 ; **+6 → 0** (la taupe a déjà fait demi-tour contre la dalle) | idem |
| 3 | bâtisseuse (1re, pas 238) ; relance (282) ; relance (326) | **10 / quota 10**, 612 pas | bâtisseuse 5 | 1re : −6, −3, −1, +1 → **9** ; +3, +6 → 10. 2e : **9 pour les six décalages**. 3e : −1 et +3 → **9**, sinon 10 | −6 → 0 ; −3 → 9 ; −1 à +6 → 10 |

- **Niveau 2 : la solution tient** de −6 à +3 pas, avec 3 taupes de marge sur le quota et 3 perceuses de rechange. Elle est déclenchée à 5 px du bord tardif de sa fenêtre (D1 : 15 px, soit x = 215..229) ; la viser vers x = 220 la centrerait.
- **Niveau 3 : la solution enregistrée ne tient pas.** Elle atteint le quota sans aucune marge (10 pour 10) et 12 des 18 décalages d'une seule attribution, y compris ±1 pas (33 ms), font tomber à 9 : le niveau est alors perdu. Elle ne prouve donc que la faisabilité, pas la jouabilité. Les 2 bloqueuses, 2 bombes et 5 bâtisseuses restantes laissent de quoi construire une solution plus sûre, **non cherchée ici**.

## D5 bis — Niveau 3 : une solution robuste existe (ajout du 2026-12-09)

Banc : `d5b-niveau3-robuste.js`. Tout est **[EXÉCUTÉ]**. Écrit après la relecture du brief n° 5, qui reprochait à la question du niveau 3 de ne pouvoir être tranchée faute de recherche.

La solution enregistrée plus haut (bâtisseuse seule) était simplement mauvaise. En retenant la file entre deux bloqueuses pendant que le pont se construit, puis en la libérant à la bombe, on sauve **12 taupes sur 14** pour un quota de 10 :

1. la 1re taupe bâtit le pont, relancée trois fois ;
2. la 2e devient bloqueuse à droite, avant le départ du pont ;
3. la 3e, renvoyée vers la gauche, devient bloqueuse avant le bord gauche de la plateforme ;
4. le pont fini, une bombe libère la bloqueuse de droite.

Les deux bloqueuses sont perdues : 12 est le maximum de cette méthode. Stock consommé : 4 bâtisseuses sur 8, 2 bloqueuses sur 2, 1 bombe sur 2.

Tolérance de chaque geste, les autres s'adaptant (la taupe marche à 30 px/s) :

| Geste | Plage qui donne 12 sauvées | Durée |
|---|---|---|
| départ du pont, avec 3 relances | x de 240 à 269 (30 px, toute la plage essayée) | 1,0 s |
| départ du pont, avec 2 relances | x de 258 à 269 (12 px) | 0,4 s |
| bloqueuse de droite | x de 190 à 258 (68 px) ; à 262 : 9 | 2,3 s |
| bloqueuse de gauche | x de 152 à 176 (24 px) ; au-delà : 7 ou moins | 0,8 s |
| bombe | de 0 à 400 pas après la fin du pont | 13 s au moins |

Plan rejoué à instants fixes, un geste décalé à la fois de −12 à +12 pas : 46 essais sur 56 tiennent le quota. Tous tiennent entre −6 et +3 pas ; les dix qui perdent sont à ±12 pas, plus la bloqueuse de droite à +6 (8 sauvées). Ce rejeu est plus sévère que le jeu réel : un joueur qui pose une bloqueuse en retard ajuste les gestes suivants, et il lui reste quatre bâtisseuses pour rattraper une relance manquée.

**Conclusion.** Le niveau 3 est jouable tel qu'il est réglé. Ce qui n'est pas établi : qu'un joueur trouve cette solution sans indice.

## Fichiers créés (tous dans `jeux-qualite/tests/taupes/`)

| Fichier | Rôle |
|---|---|
| `outils.js` | ouverture de la page (travail / `--avant` / copie transformée), bibliothèque injectée, compte rendu ok / ECHEC |
| `d1-perceuse.js`, `d1-perceuse-constantes.js` | D1 |
| `d2-mineuse.js` | D2 |
| `d3-batisseuse.js`, `d3b-bloqueuse.js` | D3 et bloqueuse |
| `d4-niveau1.js` | D4 |
| `d5-decalages.js`, `d5-enregistrement.json` | D5 |
| `d5b-niveau3-robuste.js` | D5 bis : recherche d'une solution robuste du niveau 3 |
| `d6-gel.js` | D6 |
| `d7-palette.js` | D7 |
| `nr-interface.js`, `nr-tactile-verdict.js` | non-régression : copies adaptées de `verif-taupes2.js`, `t13t24.js`, `t24bis.js` |
| `tout.js` | lance les 11 bancs à la suite |
| `RAPPORT.md` | ce rapport |

Tout relancer, depuis la racine du dépôt : `node jeux-qualite/tests/taupes/tout.js` (durée non chronométrée, de l'ordre de quelques minutes ; dernier passage : 11 bancs sur 11).
Un banc seul : `node jeux-qualite/tests/taupes/<nom>.js` ; état avant correction : ajouter `--avant` (d1, d2, d3, d3b, d5, d6, d7).

## Arbitrages produit laissés ouverts

1. **Niveau 1** : élargir la fenêtre (V1 fossé 10 px → 18 px ; V2 → 16 px ; V3 banquette → 20 px) ou garder le terrain et changer la solution de référence (bâtisseuse seule : 9 sauvées, trois passages, relance possible sur 32 px).
2. **Niveau 3** : quota 10/14 atteint sans marge par la solution connue, perdu pour ±1 pas → chercher une solution robuste, ou revoir quota / cadence.
3. **Niveau 2** : mineuses et creuseuses en stock sont des pièges mortels sur un sol plein jusqu'en bas (12 mortes sur 12 mesurées avec une mineuse).
4. **Bâtisseuse en fin de stock** : elle repart en sens inverse. Voulu ?
5. **Marches peintes dans la roche** contre une paroi (6 cases, visuel seulement) : corriger `poserRect` ou non.
6. **Palette** : fondu de fermeture de 110 ms pendant lequel elle avale encore le clic — le garder, le supprimer, ou la rendre traversante.
7. **Perceuse** : nommer les constantes (9 dérivable = 10 − 1 ; 14 = réglage de portée) — utile à la lecture, sans effet.
8. **Gel** : extraire `simulationTourne()` par principe (aucune incohérence mesurée ne l'impose).
9. **M3** (plafond de la bâtisseuse) touche à la règle d'un métier : c'est la correction la plus discutable du lot, bien qu'elle répare une taupe coincée à vie sur deux niveaux réels. À relire en priorité.
10. Focus : un clic sur la toile ne lui donne pas le focus clavier ; après un métier donné au clavier dans la palette, le focus retombe sur `body` (ce dernier point lu, non exécuté).
