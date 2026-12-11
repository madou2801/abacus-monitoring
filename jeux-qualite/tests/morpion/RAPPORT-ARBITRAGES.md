# Arbitrages du propriétaire — morpion et Puissance 4

Point de départ : `7749f73`. Une section par point : avant, changé, reste.
Les bancs du protocole 2 parlent à une **fausse socket** (le serveur de cette copie
est encore en protocole 1) ; le reste parle au vrai serveur. Tout est exécuté dans
Chromium (Playwright) sauf mention ; rien n'est essayé sur un téléphone réel.

## Q6 — Puissance 4, niveau « Moyen » adouci

Banc : `jeux-qualite/tests/puissance4/q6-moyen.js` (100 parties par paire, ouvertures
tirées au hasard et jouées deux fois couleurs échangées, graines fixées ;
`--explorer` ajoute les réglages candidats ; `--graine` pour une autre série).

**Avant.** L'ancien Moyen (profondeur 4, bruit 24) tenait déjà les deux seuils de 75 %,
mais de justesse contre Difficile (77 à 81 % selon la graine) : il était presque un
Difficile. Le banc échouait sur le seul critère « adouci » : l'ancien Moyen contre
lui-même fait 54,5 % (graine 11), sous le seuil de 60 %.

**Mesuré** (score du plus fort attendu ; g = gains, n = nulles, p = pertes) :

| Réglage | Moyen contre Facile | Difficile contre Moyen | ancien Moyen contre ce Moyen |
|---|---|---|---|
| graine 11 — ancien (4, 24) | 99,0 % (99 g, 0 n, 1 p) | 81,0 % (77 g, 8 n, 15 p) | 54,5 % |
| graine 11 — (4, 48) | 100,0 % | 85,5 % | 67,0 % |
| graine 11 — (4, 80) | 96,5 % | 97,0 % | 83,0 % |
| graine 11 — (3, 24) | 99,0 % | 89,0 % | 66,0 % |
| **graine 11 — (3, 48), retenu** | **100,0 % (100 g)** | **92,5 % (91 g, 3 n, 6 p)** | **77,0 %** |
| graine 11 — (3, 80) | 96,5 % | 96,0 % | 90,5 % |
| graine 11 — (3, 150) | 94,5 % | 97,5 % | 94,0 % |
| graine 11 — (2, 24) | 97,0 % | 89,0 % | 73,0 % |
| graine 11 — (2, 80) | 94,0 % | 96,5 % | 91,0 % |
| graine 23 — ancien (4, 24) | 100,0 % | 77,0 % (73 g, 8 n, 19 p) | 48,0 % |
| **graine 23 — (3, 48), retenu** | **97,0 % (97 g, 0 n, 3 p)** | **91,5 % (91 g, 1 n, 8 p)** | **78,5 %** |

**Changé.** `LEVELS.moyen` = `{ depth: 3, noise: 48 }` (profondeur 3 **et** bruit élargi),
aide du jeu : « Moyen anticipe trois coups et choisit large parmi les bons ».
Choix par la mesure : c'est le réglage le plus doux qui ne perd presque rien contre
Facile (≥ 97 %) ; au-delà (bruit 80 et plus), il commence à perdre contre Facile
(3 à 6 parties sur 100) et devient aussi faible contre Difficile qu'un niveau quasi
aléatoire, sans marche nette.

Banc existant touché : le tournoi « actuel contre `fc945a8` » au niveau moyen
(`tournoi.js`, seuil 60 %) mesurait la correction de la recherche (F1) à réglage égal ;
avec le Moyen adouci il tombe à 55 %. Il prend l'option `--moyen-ancien` (les deux
moteurs jouent l'ancien Moyen) dans `puissance4/tout.js` : 85,8 %, comme au brief.
`q6-moyen.js` est ajouté à `puissance4/tout.js`.

**Reste.** Aucune mesure contre des humains. Grilles 6 × 5 et 8 × 7 non mesurées pour Q6.

## Q1 côté page — codes de 4 à 6 caractères, `protocole: 2`

Banc : `arbitrages.js Q1` (morpion et Puissance 4, fausse socket), point de départ :
5 échecs sur 5 par jeu (`maxlength=4`, « abc234 » tronqué en ABC2, aucun `protocole`).

**Changé (les deux pages).** `PROTOCOLE = 2`, ajouté par `demander()` à chaque demande
d'entrée : `creer`, `rejoindre` (saisi ou par invitation), `reprendre`. Champ
`maxlength=6`, validation `^[A-Z0-9]{4,6}$` avec un message **à l'écran** (« Un code de
salon compte de 4 à 6 caractères, lettres et chiffres. ») et non plus dans la seule
zone d'annonce. Code en attente : six caractères tiennent à 320 px (mesuré : ni le
champ ni le cadre du code ne débordent). `REPRISE_IMPOSSIBLE` rejoint les codes qui
font oublier la place mémorisée (sinon une place morte serait retentée à chaque
ouverture). Le paramètre `?salon=` acceptait déjà 4 à 8 signes.

**Reste.** Les caractères hors alphabet (I, O, 0, 1) ne sont pas corrigés à la saisie :
le serveur répond « aucun salon ».
