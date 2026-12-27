# Échecs — rapport pour la revue indépendante du moteur

Version décrite : branche `claude/echecs-styles-bancs`, partie de
`95bfe40` (jeu introduit par `d3a087f`). Fichier unique :
`echecs/index.html` (ES5, aucune dépendance). Le moteur (règles, génération
des coups, recherche, évaluation, lecture FEN, sauvegarde) **n'a pas été
modifié** depuis `d3a087f` ; seuls l'affichage (styles) et les bancs ont été
ajoutés.

Convention de ce rapport :

- **[banc]** : contrôlé par un banc reproductible (fichier et numéro de contrôle) ;
- **[code]** : lu dans le code, non éprouvé par un banc ;
- **CONSTAT** : défaut reproduit par un banc, volontairement non corrigé
  (le moteur doit d'abord passer la revue). La ligne du banc commence par
  `CONSTAT` : ni `ok`, ni `ECHEC`. Si le défaut disparaît, la ligne devient
  `ECHEC` pour forcer la mise à jour du banc et de ce rapport.

Bancs (tous par le crochet `window.__echecs` de la page) :

| Fichier | Contrôles | Durée mesurée | Objet |
|---|---|---|---|
| `regles.js` | 29 | ≈ 20 s | perft courts, fins de partie, notation, machine (préexistant) |
| `interface.js` | 21 | ≈ 3 s | toucher-jouer, annulation, promotion, clavier, sauvegardes (préexistant) |
| `moteur.js` | 64 + 1 constat | ≈ 5 s | perft profonds, règles fines, répétition, 50 coups, positions mortes, symétrie, annulation, sauvegardes hostiles |
| `ia.js` | 14 + 1 constat | ≈ 25 s | temps et profondeur par niveau, tactiques |
| `tournoi.js` | 7 | ≈ 2 min (4 cœurs) | 12 parties entre niveaux (rangé dans les bancs longs) |
| `styles.js` | 38 + 2 constats | ≈ 13 s | styles d'affichage (voir la dernière partie) |

`node jeux-qualite/tests/tout.js echecs` lance les six (le filtre inclut les
bancs longs).

---

## 1. Règles implémentées

| Règle | Statut | Preuve |
|---|---|---|
| Déplacements des six pièces, prises | [banc] | perft (moteur.js 1, regles.js 1) |
| Coups légaux seulement (roi jamais laissé en échec), clouages, échec double | [banc] | moteur.js 2b, 2c, 2d |
| Roque des deux côtés ; interdit si roi en échec, case de passage ou d'arrivée attaquée, pièce intermédiaire, tour absente | [banc] | moteur.js 3a–3e, regles.js 3f–3h |
| Perte des droits de roque : roi ou tour qui bouge, tour prise sur sa case | [banc] | moteur.js 3f–3j, 10d (rétablis par l'annulation) |
| Prise en passant, seulement au coup suivant ; refusée si elle expose le roi (clouage horizontal par la rangée, clouage diagonal) ; permise pour parer un échec | [banc] | moteur.js 4a–4e |
| Promotion en dame, tour, fou ou cavalier, avec ou sans prise, des deux camps | [banc] | moteur.js 5a–5c, interface.js 3d–3f |
| Échec et mat, pat | [banc] | moteur.js 2e–2h, regles.js 2a–2b |
| Nulle par triple répétition ; la case de prise en passant n'entre dans la clé que si la prise est réellement jouable | [banc] | moteur.js 6a–6c, 10b, 11c |
| Nulle des cinquante coups (100 demi-coups sans prise ni pion), compteur remis à zéro ; un mat au 100ᵉ demi-coup reste un mat | [banc] | moteur.js 7a–7d |
| Nulle faute de matériel : R/R, R+F/R, R+C/R, fous tous de même couleur ; pas nulle : fous de couleurs opposées, C/C, CC/R, pion | [banc] | moteur.js 8, regles.js 2c–2e |
| Notation française (R D T F C, désambiguïsation par colonne puis rangée puis case, `+`, `#`, `O-O`, `=D`) | [banc] | regles.js 3a–3e, moteur.js 5a |

Simplifications assumées par rapport aux règles FIDE **[code]** :

- La triple répétition et la règle des cinquante coups terminent la partie
  **automatiquement** (FIDE : nulle sur réclamation ; automatique à la
  quintuple répétition et aux 75 coups). Choix d'interface pour un jeu grand
  public ; à valider par le propriétaire.
- Les positions mortes ne sont reconnues que par le **matériel** ; une
  position bloquée (chaînes de pions imbriquées, aucun coup de prise possible)
  n'est pas déclarée nulle.
- Pas de pendule, pas d'abandon ni de proposition de nulle.

## 2. Structure du moteur [code]

**Représentation.** Tableau de 64 entiers, case `r * 8 + c`, rangée 0 = la
huitième (côté noir), colonne 0 = a. Pièces 1 à 6 (pion, cavalier, fou, tour,
dame, roi), positives pour les blancs, négatives pour les noirs. Position :
`{ b, trait, roque, ep, demi, roi: { '1', '-1' } }`, droits de roque en
4 bits (1 petit blanc, 2 grand blanc, 4 petit noir, 8 grand noir). Tables
précalculées : rayons par direction (`RAYONS`), sauts de cavalier (`BONDS`),
voisins du roi (`VOISINS`), masque de droits de roque par case (`MASQUE`).

**Coups.** `{ de, vers, promo, special }` (`special` 1 pion de deux cases,
2 prise en passant, 3 petit roque, 4 grand roque). `faire()` modifie la
position sur place et renvoie de quoi la rétablir ; `defaire()` la rétablit.

**Génération.** `generer(pos, out, tactiques)` produit les coups
pseudo-légaux (avec `tactiques` : prises, prises en passant, promotions en
dame seulement). `legaux()` joue chaque coup et rejette ceux qui laissent le
roi attaqué (`attaque(b, case, camp)` : pions, cavaliers, roi, puis rayons).
Le roque est généré par `roques()` avec les contrôles de cases attaquées
(roi, case de passage, case d'arrivée). `perft()` suit le même chemin.

**États de partie.** Immuables : chaque coup crée un nouvel état
(`jouerCoup`), avec la feuille de partie (`sans`) et le compte des positions
vues (`vus`, effacé après une prise ou un coup de pion). `finirEtat()` décide
dans cet ordre : mat ou pat (aucun coup légal), répétition (≥ 3), cinquante
coups (`demi ≥ 100`), matériel insuffisant. L'annulation reprend l'état
précédent (pile `historique`) : comptes de répétition, droits de roque et de
prise en passant reviennent d'eux-mêmes (moteur.js 10a–10d).

**Recherche** (`choisirCoup`). Négamax alpha-bêta, extension d'un demi-coup
sur échec, recherche des prises au calme (`calme` : évaluation statique
comme plancher, prises et promotions en dame, ordre MVV-LVA, arrêt à 30
demi-coups), approfondissement itératif avec le meilleur coup précédent en
tête, arrêt sur l'horloge (contrôlée tous les 1 024 nœuds). Scores de mat
`± (100 000 − ply)`. À la racine, un coup qui mènerait à une position déjà
vue deux fois (troisième répétition) est plafonné à 0. Pas de table de
transposition, ni coups meurtriers, ni coup nul.

| Niveau | Interface | Profondeur max | Limite d'horloge | Particularités |
|---|---|---|---|---|
| `facile` | Débutant | 1 | 400 ms | 30 % de coups au hasard, bruit de 0 à 59 centipions |
| `moyen` | Habitué | 4 | 900 ms | — |
| `fort` | Expert | 12 | 1 600 ms | — |

L'interface ajoute 380 ms (60 ms en mouvement réduit) avant que la machine
commence à chercher.

**Évaluation** (`evaluer`). Matériel (100, 320, 330, 500, 900) + tables de
position calculées par formule (avance et centralisation des pions,
centralisation des pièces mineures, tour en septième, roi abrité en milieu de
partie et centralisé en finale, mélangés selon la phase = matériel lourd
/ 6 200) + paire de fous (30). Symétrique : la position retournée, couleurs
échangées, donne l'opposé exact **[banc]** (moteur.js 9, sur les sept positions
de référence).

## 3. Format de sauvegarde [code, banc]

`localStorage['echecs.v1']`, JSON :

```json
{ "mode": "ia" | "duo", "niveau": "facile" | "moyen" | "fort", "couleur": 1 | -1,
  "score": { "1": n, "2": n, "n": n },
  "depart": "<FEN de la position de départ>",
  "coups": [[de, vers, promo], ...] }
```

Au chargement, chaque coup est rejoué en le cherchant parmi les coups légaux :
l'historique, les répétitions et l'annulation reviennent tels quels
(moteur.js 11a–11d). Garde-fous : `depart` chaîne de 100 caractères au plus,
1 200 coups au plus, position de départ « possible » (`positionValide` : un
roi par camp, seize pièces au plus par camp, aucun pion sur une rangée du bout,
le camp sans le trait hors d'échec, droits de roque cohérents avec le roi et
les tours en place) ; un seul coup introuvable → échiquier neuf ; partie
terminée → échiquier neuf ; scores bornés à des entiers de 0 à 99 999 ;
mode, niveau ou couleur inconnus → valeurs par défaut. 20 sauvegardes
hostiles ou corrompues rejetées sans erreur de script (moteur.js 11f–11h,
interface.js 7b). Le style d'affichage est rangé à part, dans
`localStorage['recre.style']`, commun au site.

## 4. Résultats chiffrés [banc]

Mesures du 27 décembre 2026, conteneur Linux à 4 cœurs, Chromium de
Playwright (headless). Les temps dépendent de la machine.

**perft** (moteur.js 1) — tous égaux aux comptes publiés :

| Position | Profondeurs | Comptes | Temps total |
|---|---|---|---|
| initiale | 1–5 | 20, 400, 8 902, 197 281, 4 865 609 | ≈ 0,55 s |
| Kiwipete | 1–4 | 48, 2 039, 97 862, 4 085 603 | ≈ 0,6 s |
| position 3 | 1–5 | 14, 191, 2 812, 43 238, 674 624 | ≈ 0,1 s |
| position 4 et son miroir | 1–4 | 6, 264, 9 467, 422 333 | ≈ 0,06 s chacune |
| position 5 | 1–4 | 44, 1 486, 62 379, 2 103 487 | ≈ 0,3 s |
| position 6 | 1–4 | 46, 2 079, 89 890, 3 894 594 | ≈ 0,7 s |

**Temps de calcul par coup** (ia.js 1 : six positions chargées, deux
recherches chacune, temps mesuré autour de l'appel) :

| Niveau | Moyenne | Maximum | Profondeur atteinte | Débit |
|---|---|---|---|---|
| Débutant | 2 ms | 12 ms | 1 | ≈ 0,2 M nœuds/s |
| Habitué | 66 ms | 241 ms | 4 (plafond) | ≈ 1,5 M nœuds/s |
| Expert | 1 601 ms | 1 603 ms | 4 à 7 | ≈ 1,6 M nœuds/s |

L'expert utilise toujours toute sa limite (il ne s'arrête que sur un mat
trouvé) ; le dépassement mesuré est de 3 ms au plus. En partie (tournoi),
l'expert a joué 254 coups en 1 454 ms en moyenne, 1 608 ms au plus.

**Tactiques** (ia.js 2) : habitué et expert trouvent le mat du berger, le mat
de Légal en deux (`Fxf7+`), la fourchette `Cd6+`, et parent la menace de mat
du couloir. Le débutant trouve le mat en un 14 fois sur 20 (essai aléatoire).

**Tournoi** (tournoi.js, quatre parties par appariement, couleurs
alternées, coups demandés par `choisir(fen, niveau)`) :

| Appariement | Score du plus fort | Fins |
|---|---|---|
| habitué – débutant | 4 / 4 | 4 mats (13 à 41 demi-coups) |
| expert – habitué | 4 / 4 | 4 mats (61 à 150 demi-coups) |
| expert – débutant | 4 / 4 | 4 mats (17 à 56 demi-coups) |

(Première exécution isolée, 120 s. Une seconde exécution, dans la recette
complète `tout.js echecs ecrans pwa styles`, a passé ses 7 contrôles en
107 s — donc plus de 2 points sur 4 pour le plus fort de chaque appariement —
mais le lanceur n'affiche pas le détail des scores.) Limite de la mesure : `choisir(fen)`
repart de la FEN, la machine y ignore les positions déjà vues ; la répétition
reste détectée par l'état de la page.

## 5. Défauts et limites connus

### D1 — case de prise en passant d'une FEN non vérifiée (CONSTAT, moteur.js 11i)

`lireFen` accepte n'importe quelle case en quatrième champ et
`positionValide` ne la contrôle pas. `generer` propose alors une prise en
passant vers cette case et `faire` ôte la pièce située derrière, quelle
qu'elle soit.

Reproduction : sauvegarde
`{"mode":"duo","depart":"4k3/8/8/8/8/8/3PK3/8 w - e3 0 1","coups":[[51,44,0]]}`
→ acceptée, `dxe3` « en passant » ôte le **roi blanc** ; FEN obtenue
`4k3/8/8/8/8/4P3/8/8 b - - 0 1`, la partie continue sans roi blanc.
Variante : case `ep` occupée par une pièce de son propre camp (le pion s'y
pose en l'écrasant).

Portée : seulement une sauvegarde forgée à la main ou le crochet d'essai
`poser` ; aucune partie jouée normalement ne produit une telle FEN.
Correction proposée (non faite) : dans `positionValide` (ou `lireFen`),
n'accepter `ep` que si la case est vide, sur la sixième rangée (trait aux
blancs) ou la troisième (trait aux noirs), avec un pion adverse juste devant
et la case de départ de ce pion vide ; sinon remettre `ep` à −1.

### D2 — la recherche voit un mat au centième demi-coup comme une nulle (CONSTAT, ia.js 3)

`negamax` renvoie 0 dès que `pos.demi >= 100`, avant de regarder s'il reste
des coups légaux. Les règles de la page, elles, donnent la priorité au mat
(`finirEtat`, contrôlé par moteur.js 7d).

Reproduction : `6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 99 80`. Avec le compteur
à 0, l'expert joue `Td8#` ; à 99, l'expert a joué `h4` et l'habitué `g4`
(le coup varie, ce n'est jamais `Td8#`). Correction proposée (non faite) :
dans `negamax`, ne rendre 0 pour les cinquante coups qu'après avoir
constaté qu'il existe un coup légal (ou tester le mat d'abord).

### Observations, sans défaut avéré [code]

- **O1** `calme` ne sait pas si le camp au trait est en échec : il prend
  l'évaluation statique comme plancher même en échec. L'extension d'échec de
  `negamax` évite le cas à l'horizon principal, pas à l'intérieur de la
  recherche des prises. Approximation courante, à juger en revue.
- **O2** Pas de table de transposition ni de coups meurtriers : l'expert
  n'atteint que la profondeur 4 ou 5 dans les milieux de partie chargés
  (position 6, ia.js 1).
- **O3** `cle()` appelle `legaux()` quand une case `ep` est notée, pour
  savoir si la prise est jouable : correct, mais coûteux à la racine
  (appel pour chaque coup racine). Sans effet mesuré sur les temps.
- **O4** Le crochet `poser(fen)` (essais seulement) ne passe pas par
  `positionValide`.
- **O5** `lireFen` tolère des compteurs illisibles (`demi` → 0, numéro → 1).

## 6. Styles d'affichage (lot D8)

Le propriétaire a validé trois orientations : **classique** (bois et pièces
traditionnelles), **moderne** (épuré, vectoriel, lisible), **rétro**
(années 1950–1960). Le réglage de style est commun au site, à quatre clés
(`classique`, `moderne`, `realiste`, `annees50`, `jeux-qualite/STYLES.md`).

| Clé | Nom affiché | Orientation | Rendu aux échecs |
|---|---|---|---|
| `classique` (défaut) | Classique | 1. Classique | Le dessin d'origine : échiquier de bois (érable clair, noyer), pièces d'ivoire et d'ébène. **Inchangé au pixel près.** |
| `moderne` | Moderne | 2. Moderne | À plat, crème et chocolat (mêmes teintes que les dames modernes), silhouettes géométriques propres, contour net : sombre pour les blancs, crème pour les noirs. |
| `realiste` | Matières réalistes | 1. Classique, en matières | Érable et noyer veinés, pièces de buis et d'ébène dégradées avec reflet et ombre portée, silhouettes du classique. |
| `annees50` | Années 1950 | 3. Rétro | Affiche imprimée : miel et olive tramé, cadre corail, pièces de bakélite rondes cernées d'encre, léger décalage de couleur comme une impression mal calée, coordonnées en italique à empattements. |

Justification :

- **Le classique est déjà l'orientation 1** (bois et pièces
  traditionnelles) : le garder comme défaut respecte la règle 1 de
  STYLES.md (aucun changement pour un joueur qui n'a rien choisi) et
  l'orientation validée en même temps.
- **`annees50` porte le rétro** : c'est la clé qui porte ce nom dans tous
  les jeux ; ses teintes reprennent celles des dames années 50 (miel, olive,
  pièces sombres vert-olive, couronne moutarde).
- **`moderne` porte le moderne**, avec les teintes des dames modernes.
- **`realiste`** n'a pas d'orientation propre aux échecs, mais un joueur qui
  l'a choisie dans un autre jeu doit trouver ici quelque chose de cohérent
  (aux dames : érable et noyer veinés, pions de bois veiné). C'est donc une
  variante « matière » de l'orientation classique : mêmes silhouettes
  traditionnelles, bois et buis rendus en relief. Si le propriétaire préfère
  que `realiste` affiche simplement le classique, il suffit de retirer ses
  règles CSS et ses deux branches dans `formes()` et `defsStyle()`.

Choix techniques : **SVG dessiné dans la page**, ni image ni WebP — les
pièces d'échecs n'existent pas dans `styles/v1/` et le dessin vectoriel reste
net à toutes les tailles, sans téléchargement. Conséquences : aucune requête,
rien à précharger, aucun échec de chargement possible (la zone « style non
chargé » des autres jeux est sans objet), fonctionnement hors ligne immédiat.
La page passe de 74 496 à 91 525 octets (21 599 → 26 105 compressée gzip).
`echecs/sw.js` n'a aucun fichier nouveau à ranger ; sa version monte quand
même (`echecs-v2`) selon la règle 8. Le sous-titre décoratif de l'en-tête
(« 64 cases · 16 pièces par camp ») est masqué à toutes les largeurs : avec le
réglage Style, il ne tenait plus sur la ligne et faisait descendre
l'échiquier de 33 px à 1 280 px de large.

Mesures (styles.js) :

- classique : même SVG et même capture au pixel près que la version
  `95bfe40`, à 1 280 × 900 (styles.js 1) ;
- dimensions de l'échiquier identiques dans les quatre styles : 274 px
  (téléphone 320 × 640), 701 px (tablette 768 × 1024), 628 px (ordinateur
  1280 × 900), 356 px (téléphone couché 844 × 390) ; aucun débordement
  horizontal, réglage ouvert compris ;
- contraste mesuré sur capture (corps du pion, contour plein, couleur
  moyenne de la case), clair et sombre identiques : entre camps 13,3 (moderne),
  11,3 (réalistes), 9,9 (années 50) ; pièce sur sa case (contour ou corps),
  au plus bas 5,8 (moderne), 3,2 (réalistes, pièce noire sur noyer),
  4,9 (années 50) ;
- **CONSTAT** classique : pion blanc sur case sombre 2,8:1 (contour
  `#4A3A28` et bas du dégradé ivoire sur `#A97548`), sous le seuil de 3:1
  des éléments graphiques. C'est le dessin d'origine, que la règle 1 interdit
  de changer ; à arbitrer par le propriétaire (par exemple un contour plus
  sombre pour les pièces blanches).
- changer de style ne touche ni la partie, ni la pièce choisie, ni une
  promotion en attente, ni la machine qui réfléchit ; le focus clavier
  revient sur la même case ; libellés accessibles identiques ;
- choix mémorisé au rechargement et valable dans les dames ; valeur inconnue
  ou stockage refusé → classique ; servi par le site : aucune requête hors
  de l'origine ni vers `/styles/` ; serveur coupé : la page revient du cache
  dans le style mémorisé, avec sa partie, et on peut changer de style.
