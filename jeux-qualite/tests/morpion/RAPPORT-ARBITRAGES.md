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

## Point 1 — pages en cache : `MISE_A_JOUR`, protocole supérieur ou inférieur

Banc : `arbitrages.js P1`, matrice client (ancien = `7749f73`, nouveau = fichier de travail)
× serveur simulé (ancien = protocole 1, nouveau = protocole 2, futur = protocole 3) ×
trois entrées (créer un salon, reprise d'une place mémorisée au chargement, lien
d'invitation). Point de départ : 7 échecs par jeu (le nouveau client jouait sans rien
dire sur un vieux serveur, et lisait `MISE_A_JOUR` comme un refus quelconque, sans
« Recharger » ni mise à jour du service worker).

**Changé (les deux pages).**
- `MISE_A_JOUR` reçu, ou `protocole` supérieur dans `salon`/`etat` : connexion fermée,
  `registration.update()` demandé au service worker, panneau « Une nouvelle version est
  disponible » avec « Recharger » (attend la mise à jour 3 s au plus, puis
  `location.reload()`) et « Revenir au jeu à deux ». La place mémorisée est gardée.
- `protocole` inférieur (vieux serveur) : panneau « Le serveur de jeu n'est pas encore à
  jour. » avec « Revenir au jeu à deux » et « Réessayer ». **Décision prise seul** : on
  ne joue pas en mélangeant deux versions du dialogue. Une place neuve (`creer`,
  `rejoindre`) est rendue (`quitter`) et oubliée ; une place **reprise** est gardée (la
  partie n'est pas perdue par forfait parce que le serveur a du retard).

**Mesuré (fausse socket, Chromium), les deux jeux :**

| Client × serveur | créer | reprise | invitation |
|---|---|---|---|
| nouveau × nouveau | en salon | en salon | en salon |
| nouveau × ancien | « pas encore à jour », `quitter`, place oubliée | « pas encore à jour », place gardée | « pas encore à jour », `quitter`, place oubliée |
| nouveau × futur (`MISE_A_JOUR`) | « nouvelle version », `update()` 1 fois, « Recharger » recharge | idem | idem |
| nouveau × futur qui accepte (`protocole: 3` dans `salon`) | « nouvelle version », `update()` 1 fois | — | — |
| ancien × nouveau | accueil « Jouer à distance » avec le texte du serveur | idem, place gardée | idem |
| ancien × ancien | en salon | en salon | en salon |

**L'ancien client face au nouveau serveur, honnêtement :** il **affiche** bien le
message du serveur (« Le jeu a été mis à jour : rechargez la page pour continuer. »)
sur l'accueil du jeu à distance — ce n'est pas un échec muet. Mais : pas de bouton
« Recharger », pas de mise à jour demandée au service worker ; « Créer » et « Rejoindre »
restent proposés et reçoivent le même refus ; la place mémorisée (reprise) est gardée,
donc chaque ouverture de l'ancienne page retente la reprise et redit le message. Le
joueur doit recharger lui-même ; le service worker sert la page **réseau d'abord**, donc
un rechargement en ligne apporte la nouvelle page.

**Reste.** Le vrai serveur de cette copie est encore au protocole 1 : face à lui, le
nouveau client affiche « pas encore à jour ». Les bancs existants qui jouent contre le
vrai serveur (revue5 L1, L2-a, L4-h, L5-a ; ligne.js) échouent donc tant que le serveur
du protocole 2 n'est pas intégré (voir la fin de ce rapport).

## Point 2 — deux onglets, même place (fermeture 4001)

Banc : `arbitrages.js P2`. Deux onglets du même navigateur (même `localStorage`, même
place mémorisée), un faux serveur au protocole 2 qui ferme en **4001** la connexion
remplacée à chaque reprise ; 30 s simulées par pas de 100 ms, et toutes les 2 s les deux
onglets « redeviennent visibles » et « retrouvent le réseau ».

**Avant (mesuré, morpion) :** boucle d'expulsions — 9 ouvertures de socket dans A et 8
dans B en 30 s ; A affichait « Connexion perdue » et relançait la reprise à chaque retour
de l'onglet ; une page seule fermée en 4001 lançait encore 3 essais automatiques.

**Changé (les deux pages).** Fermeture 4001 : aucune reprise automatique (drapeau
`remplacee`, qui bloque aussi `visibilitychange` et `online`), panneau « Partie ouverte
dans un autre onglet » avec « Reprendre ici » (geste manuel, le seul qui relance) et
« Revenir au jeu à deux ». La place mémorisée est gardée.

**Mesuré après (les deux jeux) :** 1 ouverture dans A, 1 dans B en 30 s ; après
« Reprendre ici » dans A, 10 s : 2 dans A, 1 dans B, B affiche le panneau à son tour ;
page seule en 4001 : 1 socket en 30 s.

**Reste.** Rouvrir (recharger) un onglet reprend la place d'office au chargement et
expulse l'autre une fois : c'est un geste du joueur, pas une boucle. Le vrai serveur de
cette copie ferme encore en 1000 (protocole 1) : contre lui, l'ancien comportement
subsiste jusqu'à l'intégration du serveur.

## Point 3 — reconnexion : délais au hasard, coups numérotés

Banc : `arbitrages.js P3`. Point de départ : 3 échecs sur 4 par jeu (délais fixes de
1 s, 3 s, 8 s ; aucun `numero` dans `coup`). Le 4e contrôle (pas de renvoi après reprise,
`PERIME` silencieux) passait déjà : la page n'a jamais renvoyé un coup d'elle-même, et
`PERIME` était déjà absorbé sans message.

**Changé (les deux pages).**
- Délai de chaque essai de reprise : `1 s, 3 s, 8 s × (0,75 + 0,5 × Math.random())`.
  Mesuré avec le hasard figé : à 0 → essais à 750, 2 250 et 6 000 ms ; à 0,999 → 1 249,
  3 746 et 9 992 ms (sockets comptées 60 ms avant et après chaque échéance).
- `coupsSalon` = `partie.coups` du dernier état reçu ; chaque `coup` part avec
  `numero: coupsSalon` (mesuré : `{"type":"coup","coup":60,"numero":4,"manche":1}` sur un
  état à 4 coups).
- Coup resté sans réponse → socket tenue pour morte (5 s) → reprise → état à 5 coups :
  0 coup renvoyé ; un `PERIME` reçu ensuite ne laisse rien à l'écran ni dans la zone
  d'annonce, la place reste tenue.

**Bancs existants ajustés (outils de mon dossier) :**
- `revue5-banc.js` L3/L4 : `Math.random` figé à 0,5 (facteur 1) pour garder les
  échéances 1 s / 3 s / 8 s qu'ils visent.
- La fausse socket de `revue5-banc.js`, `banc-ligne.js` et des transitions parle
  désormais le protocole 2 (`protocole: 2` dans `salon` et `etat`) : au protocole 1, la
  nouvelle page affiche à bon droit « pas encore à jour ». `outils/banc-transitions.js`
  (commun) n'est pas modifié : il est **copié** dans `morpion/banc-transitions.js`, que
  les deux `transitions.js` appellent désormais.

**Reste.** Les échecs de L4-h (vrai serveur, protocole 1) sont attendus jusqu'à
l'intégration du serveur.

## Point 5 — lien d'invitation

Banc : `arbitrages.js P5`. Point de départ : 7 échecs sur 8 par jeu.

- **`?salon=` retiré une fois entré : vérifié, déjà fait** (P5-a passait avant : adresse
  vide après l'entrée, et un rechargement envoie `reprendre`, pas un second `rejoindre`).
- **Partie à distance en cours dans un autre salon.** Avant : la page rejoignait le
  nouveau salon d'office, l'ancienne place restait occupée jusqu'à expiration.
  Maintenant : rien n'est envoyé, panneau « Quitter votre partie en cours ? » (« … votre
  place y sera rendue, et une manche entamée sera perdue. »), boutons « Rejoindre le
  salon WXY789 » et « Reprendre ma partie ».
  - Oui : connexion jetable `reprendre` (avec `protocole: 2`) puis `quitter` — portée de
    `rendrePlace()` de la bataille —, place oubliée, puis `rejoindre` sur la connexion
    principale (mesuré : `["reprendre ABC234, quitter", "rejoindre WXY789"]`).
  - Non : une seule `reprendre` de l'ancienne place ; le lien est oublié (le paramètre est
    déjà retiré de l'adresse). Si l'ancienne partie a disparu, retour au mode local
    enregistré, comme toute reprise au chargement.
- **Lien vers un salon expiré, complet ou d'un autre jeu** : message qui parle du lien au
  lieu de la phrase brute du serveur (« Aucun salon ne porte ce code. » devient « Ce lien
  d'invitation ne mène plus à aucune partie : le salon a expiré ou a été fermé. Demandez
  un nouveau lien, ou créez votre salon. » ; idem `SALON_EXPIRE`, `REPRISE_IMPOSSIBLE`,
  `SALON_COMPLET`, `JEU_INCOMPATIBLE`). Un code saisi à la main garde le texte du serveur.

Banc existant ajusté : `revue5-banc.js` L5-e attendait le `rejoindre` immédiat ; il
attend maintenant la question, puis `rejoindre` après « Rejoindre le salon WXYZ ».

**Reste.** Pendant la question, changer de mode par le sélecteur oublie l'ancienne place
sans la rendre (elle expire d'elle-même). Sans réseau au moment du « oui », la place
n'est pas rendue (même limite qu'à la bataille).

## `TROP_DE_TENTATIVES` avec `attente` (contrôles « Q7 » du banc)

Banc : `arbitrages.js Q7`. Point de départ : 3 échecs sur 3 par jeu (la page montrait la
phrase du serveur, « Trop de codes essayés depuis ce réseau. Réessayez dans un
instant. », sans durée).

**Changé (les deux pages).** `TROP_DE_TENTATIVES` : « Trop d'essais, réessayez dans N s. »
avec N = `attente` arrondie à la seconde supérieure (4 200 ms → 5 s) ; sans `attente`
valable, « Trop d'essais, réessayez dans un instant. » (décision prise seul). Le message
s'affiche sur l'accueil du jeu à distance, y compris arrivé par un lien d'invitation.
Aucun nouvel essai automatique : mesuré, 1 seul `rejoindre` et 1 socket une minute
simulée plus tard.

**Reste.** Pas de compte à rebours ni de bouton grisé pendant l'attente : le joueur peut
réessayer plus tôt, le serveur refusera encore.

## Relance finale des bancs du morpion et du Puissance 4

`BANC_PORT=3921 node jeux-qualite/tests/morpion/tout.js` puis `…/puissance4/tout.js`, à la
tête de la branche (vrai serveur de cette copie : **protocole 1**).

| Banc | Morpion | Puissance 4 |
|---|---|---|
| f1-bornes, f2-antisymétrie, f3-latence (morpion), tournois, q6-moyen (P4) | passent | passent |
| transitions (copie `morpion/banc-transitions.js`) | passe | passe |
| arbitrages (Q1, P1, P2, P3, P5, Q7) | passe | passe |
| ligne.js | **2 échecs** : R1 (« salon créé sur le vrai serveur : code null »), puis banc interrompu | idem |
| revue5.js | **4 échecs** : L1, L2 (interrompus : le plateau reste caché), L4-h, L5-a | idem |

**Ces échecs viennent du seul protocole 2.** Tous jouent contre le vrai serveur, qui
annonce `protocole: 1` : la nouvelle page répond « Le serveur de jeu n'est pas encore à
jour. », ferme la connexion et ne joue pas — c'est le comportement voulu au point 1.
Vérification faite : dans un clone jetable (`git clone --shared`, hors du dépôt), le seul
changement `const PROTOCOLE = 2;` dans `jeux-serveur/serveur.js` suffit pour que
`revue5.js` et `ligne.js` **passent entièrement** pour les deux jeux. Ce clone n'est pas
le serveur du protocole 2 de l'autre lot (ni 4001, ni `PERIME` sur `numero`, ni codes à
six caractères) : à refaire après intégration.

`banc-ligne.js` (b-3, b-4, R8) attendait la phrase du serveur pour `TROP_DE_TENTATIVES` ;
il accepte maintenant « Trop d'essais, réessayez dans … » pour la version de travail.
