# Les Taupes — validation par l'exécution des corrections 341d4af / af273e3

Fichier éprouvé : `taupes/index.html`. Version de référence des bancs « avant » : `af273e3`
(option `--avant`, le crochet de test actuel y est greffé en mémoire).
Rien n'est committé. Seul `taupes/index.html` a été modifié dans le dépôt, plus ce dossier de bancs.

Convention : **[EXÉCUTÉ]** = constaté par un banc de ce dossier ; **[LU]** = déduit à la lecture du code, non exécuté.

## Modifications faites à `taupes/index.html`

| # | Quoi | Pourquoi (banc) |
|---|------|-----------------|
| M0 | Crochet de test `window.__taupes` : ajout de `creuser`, `creuserCercle`, `poser`, `fermerTerrier`, `placer`, `toutes`, `donner`, `gel` | accès manquants pour poser une situation ; aucun effet sur le jeu |
| M1 | Perceuse : la sonde 9..14 ignore les colonnes hors terrain | `d1-perceuse.js` : avant 2 échecs, après 0 |
| M2 | Bâtisseuse : appui contrôlé AVANT la pose, à chaque pas | `d3-batisseuse.js` : marche détruite → avant 4 échecs, après 0 |
| M3 | Bâtisseuse : le plafond (`solide(x, y - HAUTEUR_TAUPE)`) arrête le chantier | `d3-batisseuse.js` : plafond bas + vrais niveaux 2 et 3 → avant 6 échecs, après 0 |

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

