# Rapport — morpion et Puissance 4 (lots E et F)

Tenu au fil de l'eau : chaque point est consigné dès qu'il est établi. Version « avant » = commit `fc945a8`.
Convention : **[E]** = vérifié par exécution (banc cité, chiffres) ; **[L]** = lu dans le code, non exécuté.

Tout relancer : voir la dernière section.

## F1 — Bornes alpha-bêta à la racine

### Puissance 4 — défaut reproduit [E], corrigé

**Mécanisme (lu, puis confirmé par exécution sur un exemple).** À la racine, `searchAt` cherchait chaque colonne
après la première avec la fenêtre `(-inf, -alpha)`. Le `negamax` coupe sur `alpha >= beta`, égalité comprise : dès
que l'adversaire a UNE réponse valant exactement `-alpha`, la colonne revient notée `alpha`, à égalité apparente
avec la meilleure. Ce n'est qu'une borne supérieure. Le tirage `v >= top - bruit` la prenait pour une note exacte.
Cas le plus grave : un gain forcé est trouvé, et toutes les autres colonnes reviennent « à égalité » avec lui.

Exemple exécuté (`/tmp/claude-0/s/713657618418/scratchpad/ef/dbg1.js`), position `34266151532005524116061`,
profondeur 6, jaune au trait — note de chaque colonne, fenêtre pleine puis fenêtre de l'ancienne racine :

| colonne | 3 | 2 | 4 | 1 | 5 | 0 | 6 |
|---|---|---|---|---|---|---|---|
| note exacte (fenêtre pleine) | 999904 | 54 | 999904 | −999901 | −999901 | −61 | 999902 |
| note rendue par l'ancienne racine | 999904 | 999904 | 999904 | 999904 | 999904 | 999904 | 999904 |

L'ancienne IA tirait donc au hasard parmi les sept colonnes, dont deux qui perdent de force, alors que trois gagnent.

**Mesure sur corpus, version d'avant [E]** — `node jeux-qualite/tests/puissance4/f1-bornes.js --avant`.
Référence : minimax SANS élagage écrit dans le banc (`valeurRef`), qui ne partage avec le moteur que
poser / retirer / évaluer. Positions tirées au hasard (graine fixe), sans gain ni parade immédiats.
« Écart » = l'ensemble des coups que `chooseMove` peut rendre (balayage du tirage) diffère de l'ensemble de référence.

| cas | positions | écarts (avant) | dont coup tirable perdant plus que le bruit | perte maximale |
|---|---|---|---|---|
| moyen (prof. 4, bruit 24), 7×6 | 120 | 76 | 76 | 1 000 101 |
| difficile (prof. 6, bruit 6), 7×6 | 80 | 61 | 61 | 1 999 805 |
| expert, passe de profondeur 5 (bruit 0) | 80 | 17 | 17 | 999 845 |
| expert, passe de profondeur 6 (bruit 0) | 80 | 28 | 28 | 999 790 |
| expert, passe de profondeur 7 (bruit 0) | 30 | 14 | 14 | 999 925 |
| 6×5, difficile | 60 | 48 | 48 | 1 999 801 |
| 6×5, profondeur 7, bruit 0 | 40 | 20 | 20 | 1 999 807 |
| 8×7, moyen | 60 | 40 | 40 | 1 999 801 |
| 8×7, profondeur 6, bruit 0 | 30 | 17 | 17 | 1 999 805 |

Une perte de l'ordre de 1 000 000 = un coup perdant de force tiré alors que le meilleur ne perd pas ;
de l'ordre de 2 000 000 = un coup perdant de force tiré alors qu'un gain forcé existait.
(Pour l'expert, le banc fixe la profondeur par un niveau d'essai : le budget de temps réel n'est pas reproductible.)

**Correctif** (`puissance4/index.html`, fonctions `racine`, `meilleurs`, `chooseMove`) : chaque colonne est cherchée
avec un plancher placé SOUS la zone de tirage (`alpha - bruit - 1`). Ce qui dépasse le plancher est exact ; ce qui
reste dessous est une borne, marquée `exacte: false`, et certainement hors du tirage. Le tirage ne porte que sur
les notes exactes.

```js
  function racine(me, cols, depth, marge) {
    var notes = [], alpha = -Infinity;
    for (var k = 0; k < cols.length; k++) {
      var plancher = alpha - marge - 1;
      drop(cols[k], me);
      var v = -negamax(depth - 1, -Infinity, -plancher, 3 - me);
      undrop(cols[k]);
      if (aborted) return null;
      notes.push({ c: cols[k], v: v, exacte: v > plancher });
      if (v > alpha) alpha = v;
    }
    return notes;
  }
```

Changements annexes dans la même fonction, à connaître :
- niveau expert : la première passe (profondeur 4) va toujours à son terme, le budget ne peut plus l'interrompre.
  Avant, une passe 4 interrompue laissait une liste vide et `good[...]` levait une exception [L — jamais observé :
  la passe 4 prend ~10 ms pour 900 ms de budget] ;
- `derniereRecherche` (profondeur de la dernière passe achevée) : variable de diagnostic lue par les bancs seulement.

Le diff complet à ce stade : `/tmp/claude-0/s/713657618418/scratchpad/ef/p4-f1.diff`.

**Après correctif [E]** : voir plus bas « F1 puissance 4, résultats après correctif » (banc complet et tournois).
Premier passage, version rapide (25 positions par cas, profondeur ramenée à 5 au plus) : 9 cas sur 9, 25/25 ensembles
identiques à la référence. Premier tournoi, niveau moyen, 200 parties : nouvelle 157 gains, 12 nulles, 31 défaites,
soit 81,5 % (IC 95 % ± 5,1).

## F2 — Antisymétrie de l'évaluation (mesure préliminaire, Puissance 4)

Tournois [E] de quatre variantes d'évaluation contre « F1 seul » (même recherche corrigée, évaluation d'avant +60/−66,
+9/−10), 600 parties chacun, graine 11, ouvertures appariées :

| variante (poids attaque / défense) | moyen : score de la variante | difficile : score de la variante |
|---|---|---|
| symétrique 60/60, 9/9 | 47,7 % ± 3,7 | 51,8 % ± 3,6 |
| symétrique 66/66, 10/10 | 49,1 % ± 3,7 | 48,4 % ± 3,7 |
| symétrique 63/63, 10/10 | 51,0 % ± 3,7 | 52,8 % ± 3,6 |
| asymétrie inversée 66/60, 10/9 (témoin) | 50,8 % ± 3,8 | 51,9 % ± 3,6 |

Aucune variante ne se distingue de l'évaluation d'avant au-delà du bruit (tous les intervalles contiennent 50 %),
témoin compris. Décision provisoire : évaluation inchangée. (Suite en fin de rapport, F2 étant traité en dernier.)

### F1 puissance 4, résultats après correctif [E]

`node jeux-qualite/tests/puissance4/f1-bornes.js` (corpus complet, mêmes positions que le constat « avant ») :

| cas | ensembles identiques à la référence sans élagage |
|---|---|
| moyen (prof. 4, bruit 24), 7×6 | 120/120 |
| difficile (prof. 6, bruit 6), 7×6 | 80/80 |
| expert, passe de profondeur 5 | 80/80 |
| expert, passe de profondeur 6 | 80/80 |
| expert, passe de profondeur 7 | 30/30 |
| 6×5, difficile | 60/60 |
| 6×5, profondeur 7, bruit 0 | 40/40 |
| 8×7, moyen | 60/60 |
| 8×7, profondeur 6, bruit 0 | 30/30 |

Tournois ancienne (A, `fc945a8`) contre nouvelle (B), 60 parties, couleurs alternées (chaque ouverture de deux coups
au hasard est jouée deux fois, couleurs échangées), graine 3 — `node jeux-qualite/tests/puissance4/tournoi.js --niveau <n> --parties 60 --graine 3` :

| niveau, grille | B gagne | nulles | A gagne | score de B | B en rouge | B en jaune |
|---|---|---|---|---|---|---|
| moyen, 7×6 | 50 | 3 | 7 | 85,8 % ± 8,4 | 26,5/30 | 25/30 |
| difficile, 7×6 | 51 | 1 | 8 | 85,8 % ± 8,7 | 23,5/30 | 28/30 |
| expert (budget réel 900 ms), 7×6 | 58 | 1 | 1 | 97,5 % ± 3,6 | 28,5/30 | 30/30 |
| moyen, 6×5 | 41 | 10 | 9 | 76,7 % ± 9,4 | 25,5/30 | 20,5/30 |
| moyen, 8×7 | 54 | 0 | 6 | 90,0 % ± 7,6 | 26/30 | 28/30 |

Le niveau facile n'est pas concerné : `chooseMove` y répond avant toute recherche [L — code inchangé sur ce chemin].
Le tournoi expert a tourné pendant que d'autres bancs occupaient la machine : les deux versions jouent en alternance
dans le même processus et subissent la même charge, mais les profondeurs atteintes sont celles d'une machine chargée.

**Conséquence à dire au propriétaire du produit :** la nouvelle IA est nettement plus forte à tous les niveaux
(l'ancienne jetait des gains forcés). Les niveaux « moyen » et « difficile » sont donc plus durs qu'avant pour un
joueur humain. C'est le comportement voulu par les réglages (profondeur, bruit) ; si la difficulté d'avant était
appréciée, c'est le bruit des niveaux qu'il faudra régler, pas remettre le défaut.

### Morpion — même défaut cherché, NON reproduit [E]

Lu : la racine du morpion cherche chaque case avec la fenêtre pleine `(-inf, +inf)` ; les notes sont exactes et le
tirage ne porte que sur `v === bestV`. Exécuté : `node jeux-qualite/tests/morpion/f1-bornes.js --avant`
(référence sans élagage alpha-bêta, même arbre que le jeu, y compris la sélection des douze meilleures cases par
nœud en 11×11, qui est un choix d'arbre et non un élagage alpha-bêta) :

| cas | version d'avant | version actuelle |
|---|---|---|
| 3×3 moyen (prof. 3) | 60/60 | 60/60 |
| 3×3 fort (prof. 9) | 60/60 | 60/60 |
| 11×11 moyen (prof. 1) | 40/40 | 40/40 |
| 11×11 fort (prof. 3) | 12/12 | 12/12 |

Aucun correctif F1 au morpion. (Limite du banc : au-delà de 16 coups à égalité en 11×11, seule l'inclusion
« tout coup tirable est un meilleur coup » est vérifiée, pas l'égalité des ensembles.)

## b — Clients face au serveur durci, et E2 — cycle de vie de la connexion

Bancs : `node jeux-qualite/tests/morpion/ligne.js [--avant]` et `node jeux-qualite/tests/puissance4/ligne.js [--avant]`
(code commun : `jeux-qualite/tests/outils/banc-ligne.js`, pilotage : `jeux-qualite/tests/outils/page-grille.js`).
Deux familles d'essais : FAUSSE socket pilotée par le banc (ouverture, messages et coupure sur ordre — déterministe),
et VRAI serveur (instance lancée par le banc sur le port 3871, relancée avec des plafonds bas pour les refus).
Avec `--avant`, les essais à fausse socket sont rejoués sur `fc945a8` et rendus comme constats.
Résultat sur la version actuelle : **morpion 21/21 ok, Puissance 4 21/21 ok** [E].

### Défauts reproduits sur la version d'avant [E] — identiques dans les deux jeux sauf mention

| essai | version d'avant (`fc945a8`) | version actuelle |
|---|---|---|
| E2-a trois clics sur « Créer » pendant l'ouverture | 3 messages `creer` partent à l'ouverture (file `enAttente`) | 1 seul |
| E2-b « Créer » puis « Revenir au jeu à deux » avant l'ouverture | le `creer` part quand même ; la réponse du serveur écrase la partie locale : panneau « En attente de votre adversaire » en mode local, salon mémorisé, score local 7-7 (celui du salon), socket jamais fermée | rien ne part, socket fermée, partie locale intacte |
| E2-c « Quitter le salon », nouveau salon, puis vraie coupure | AUCUN panneau : `fermetureVoulue` (global) n'avait pas été consommé par la socket quittée, il fait taire la coupure suivante | panneau « Connexion perdue », bouton « Reprendre » |
| E2-d socket qui ne s'ouvre jamais | après 11 s : aucun panneau, socket laissée ouverte, une ouverture tardive est encore acceptée | panneau au bout de 10 s, socket fermée, ouverture tardive ignorée |
| E2-e demande pour un ancien salon rejouée sur la connexion suivante | **non reproduit** (0 rejoué) | 0 rejoué |
| E1/E2-f retour au local par le panneau | grille du salon gardée (11 au lieu de 3 ; 6×5 au lieu de 7×6), score du salon 5-4-3 gardé ET enregistré dans la sauvegarde locale ; morpion seulement : grille verrouillée et « Annuler » caché | grille, score (2-1-0) et ouvreur locaux reviennent |
| E1/E2-g retour au local par le sélecteur | grille du salon gardée | grille locale ; score à zéro comme pour tout changement de mode |
| b-1 serveur ferme une connexion sans salon (1001, 15 min d'inactivité) | « Connexion perdue… Votre place est gardée » (il n'y a pas de place) | l'accueil reste ; la demande suivante rouvre une connexion |
| b-2 fermeture 1008 | pas de boucle (1 socket), mais « Votre place est gardée » | pas de boucle (1 socket), « Le serveur a fermé la connexion après trop d'essais refusés… » sur l'accueil |
| b-3 TROP_DE_SALONS, SERVEUR_PLEIN, TROP_DE_TENTATIVES hors salon | les trois ILLISIBLES (zone aria-live seulement) | les trois lisibles dans le panneau |
| b-4 `reprendre` refusé pour trop de tentatives | illisible | lisible, place mémorisée gardée |
| b-5 `manche` avec `coup` et `nouvelle`, PERIME | non envoyé ; PERIME annoncé | `manche` envoyé ; PERIME ignoré (l'état reçu fait foi) |

« File réutilisée entre connexions » et « reconnexion automatique après retour au local » : non reproduits tels quels
(la file était remise à neuf à chaque nouvelle socket ; aucune reconnexion automatique n'existait) — mais E2-b montre
la variante réelle du second : une socket laissée ouverte en mode local dont les messages agissaient encore.

### Vrai serveur durci (version actuelle) [E]

| essai | résultat |
|---|---|
| R1–R2 créer, rejoindre, jouer | coup envoyé avec `manche=1`, accepté, trait passé chez l'adversaire |
| R3 arrêt contrôlé (SIGTERM → 1012) | panneau « Connexion perdue — Le serveur redémarre… », bouton « Reprendre » |
| R4 redémarrage puis « Reprendre » | `SALON_EXPIRE` → accueil « Jouer à distance — Ce salon n'existe plus. », place oubliée, 2 connexions en tout (pas de boucle) |
| R6 `JEUX_MAX_SALONS_PAR_IP=1` | « Trop de salons ouverts depuis ce réseau. » lisible |
| R7 vingt codes refusés → 1008 | message lisible ; 1 connexion en tout 2,5 s après : aucune reconnexion automatique |
| R8 `JEUX_MAX_ECHECS_PAR_IP=22` | « Trop de codes essayés depuis ce réseau… » lisible |
| R9 `JEUX_MAX_SALONS=1` | « Impossible de créer un salon pour le moment. » lisible |

### Ce qui a changé dans les deux fichiers (même code, mêmes noms)

- **Intention unique à la place de la file** : `enAttente` (file de fonctions) est supprimée. Une connexion porte au plus
  UNE demande d'entrée (`intention` : créer, rejoindre ou reprendre) ; la dernière remplace la précédente ; elle est
  effacée à la fermeture, à l'échec, au délai et au changement de mode. Taille bornée par construction (0 ou 1).
  Connexion ouverte : une seule demande à la fois (`demandeEnCours`) jusqu'à la réponse du serveur.
- **Délai maximal d'ouverture : 10 s** (`DELAI_OUVERTURE`), puis fermeture et panneau.
- **Fermeture choisie** (`fermerConnexion`) : les rappels de la socket sont détachés avant `close()` ; le drapeau global
  `fermetureVoulue` disparaît.
- **Sortie du jeu à distance par un seul chemin** (`revenirAuLocal`) : ferme la connexion, rend la grille locale, et
  le score et l'ouvreur locaux (boutons des panneaux) ou un score à zéro (sélecteur de mode, comme avant).
- **Refus hors salon** affichés dans le panneau d'accueil ; `PERIME` ignoré ; `manche` renvoyé avec `coup` et `nouvelle`.
- **Fermetures du serveur** : 1008 → accueil avec explication, sans reconnexion ; 1012 → « le serveur redémarre » ;
  fermeture sans salon → rien (l'accueil reste).
- L'accueil s'affiche dès l'entrée en mode « en ligne » (avant : seulement à l'ouverture de la socket) ; un salon
  mémorisé affiche « Reprise de la partie — Connexion au serveur… » avec une sortie.
- Si une connexion a déjà abouti depuis la page, un échec de connexion affiche « Le serveur de jeu ne répond pas »
  (Réessayer / Revenir au jeu à deux) au lieu de l'explication « bac à sable ».
- « Créer un salon » utilise la grille LOCALE du joueur, pas celle du dernier salon visité.

Extrait (cœur du correctif, identique dans les deux fichiers) :

```js
  function fermerConnexion() {
    var s = ws;
    ws = null; intention = null; demandeEnCours = false; dansSalon = false;
    annulerGarde();
    if (s) {
      s.onopen = s.onmessage = s.onerror = s.onclose = null;
      try { s.close(); } catch (e) {}
    }
  }

  function demander(objet) {
    if (mode !== 'ligne') return;
    if (ws && ws.readyState === 1) {
      if (dansSalon || demandeEnCours) return;
      demandeEnCours = true;
      ws.send(JSON.stringify(objet));
      return;
    }
    if (ws && ws.readyState > 1) fermerConnexion();
    intention = objet;
    if (!ws) ouvrirConnexion();
    ...
  }
```

### Non changé, et pourquoi
- Quitter le mode « en ligne » par le sélecteur en pleine partie ferme la connexion sans envoyer `quitter` et oublie la
  place (comportement d'avant, conservé) : l'adversaire voit le joueur absent, pas un forfait. Arbitrage produit.
- Aucune reconnexion automatique n'a été ajoutée : la reprise reste un geste du joueur (« Reprendre »).

### Défaut de banc rencontré (corrigé dans le banc, pas dans le jeu)
Servir la page par interception Playwright (`route.fulfill`) faisait refuser la WebSocket par Chromium
(`ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`) : le jeu affichait à juste titre « pas disponible ici ». Le banc sert
maintenant la copie greffée par une petite façade HTTP qui relaie `/ws` vers le serveur de jeu.

### Changements serveur jugés utiles (non faits : `serveur.js` n'est pas à moi)
- L'état ne dit pas qui a OUVERT la manche en cours (`ouvreur`) : le client ne peut ni l'afficher ni le contrôler.
  Ajouter `ouvreur` à `partie` permettrait un invariant de bout en bout (E1).
- Un `quitter` suivi d'une fermeture immédiate dépend de l'ordre d'arrivée ; le serveur le traite bien aujourd'hui
  [L]. Rien à changer, à garder en tête si le client garde un jour la connexion ouverte après un départ.

## F3 — Morpion 11×11, niveau fort : latence et budget de temps

### Mesure [E] — `node jeux-qualite/tests/morpion/f3-latence.js` (Node) et `… --navigateur` (Chromium, page réelle)

Corpus : 120 positions tirées au hasard dans le voisinage des signes (graine fixe), 40 par famille — ouverture (2 à 6
signes), milieu (12 à 24), dense (40 à 70) — sans gain ni parade immédiats (cas où `chooseMove` répond avant toute
recherche). Ancienne et nouvelle version alternées position par position dans le même passage. Durée de `chooseMove`, en ms :

| | avant : médiane | p95 | max | actuel : médiane | p95 | max | passes de prof. 3 achevées |
|---|---|---|---|---|---|---|---|
| Chromium, ouverture | 132,8 | 205,6 | 223,8 | 38,8 | 64,1 | 70,5 | 40/40 |
| Chromium, milieu | 339,3 | 457,0 | 520,3 | 89,9 | 125,0 | 251,6 | 39/40 |
| Chromium, dense | 294,1 | 436,9 | 451,3 | 69,4 | 112,0 | 253,8 | 39/40 |
| **Chromium, ensemble** | **262,0** | **436,9** | **520,3** | **66,2** | **115,0** | **253,8** | 118/120 |
| Node, ensemble | 256,6 | 394,8 | 481,0 | 69,0 | 116,6 | 251,2 | 118/120 |

La version d'avant bloquait donc plus longtemps que les 110–230 ms annoncés sur ce corpus (positions au hasard, plus de
cases candidates qu'une vraie partie). Dans les parties de tournoi ci-dessous, l'ancienne IA mesure : médiane 135–165 ms,
p95 273–324 ms, maximum 395–416 ms par coup.

### Changement (`morpion/index.html` : `passe`, `chercherSousBudget`, garde d'horloge dans `negamax`)

- Approfondissement itératif 1 → 2 → 3 (même profondeur finale qu'avant), chaque passe ordonnant les cases pour la
  suivante. Seule une passe ACHEVÉE compte ; la passe 1 n'est pas interruptible (il y a toujours un coup).
- Budget : 250 ms (`reglages.budget`). L'horloge est lue un nœud sur seize.
- La racine n'explore plus chaque case à fenêtre pleine : plancher juste sous la meilleure note (même principe que
  F1), ce qui donne l'essentiel du gain de temps. L'égalité des ensembles de meilleurs coups avec la référence sans
  élagage est vérifiée par `f1-bornes.js` (voir F1 morpion, colonne « version actuelle », relancé après ce changement).
- 3×3 et niveau moyen : chemin d'avant, inchangé.

**Ce que le budget apporte :** une borne du pire cas — 253,8 ms mesurés contre 520,3 ms, soit budget + quelques ms.
**Ce qu'il n'apporte pas :** le fil principal reste bloqué pendant tout le calcul (jusqu'à 250 ms) ; aucune image
n'est dessinée, aucun clic n'est traité pendant ce temps. Seul un Web Worker le libérerait. Au vu des mesures
(médiane 66 ms, p95 115 ms), je ne le PROPOSE pas pour le morpion. En revanche le niveau expert du Puissance 4 bloque
le fil 900 ms par coup, par construction (budget consommé en entier) : c'est là qu'un Worker se justifierait [L — non mesuré ici, hors périmètre].
Quand le budget mord (2 positions sur 120 ici ; 26 passes sur 1071 dans les tournois), le coup est celui de la passe
de profondeur 2.

### Tournois [E] — `node jeux-qualite/tests/morpion/tournoi.js …`, ouvertures appariées, signes échangés

| niveau, grille | parties | B (actuel) gagne | nulles | A (avant) gagne | score de B | passes de B coupées |
|---|---|---|---|---|---|---|
| fort 11×11, graine 5 | 30 | 16 | 0 | 14 | 53,3 % ± 17,9 | 8/471 |
| fort 11×11, graine 6 | 30 | 15 | 4 | 11 | 56,7 % ± 16,5 | 18/600 |
| **fort 11×11, cumul** | **60** | **31** | **4** | **25** | **55,0 %** | 26/1071 |
| fort 11×11, budget forcé à 25 ms (graine 7) | 40 | 21 | 2 | 17 | 55,0 % ± 15,0 | 556/593 |
| moyen 11×11 (graine 5) | 60 | 30 | 0 | 30 | 50,0 % ± 12,7 | — |
| fort 3×3 | 60 | 0 | 60 | 0 | 50,0 % | — |
| moyen 3×3 | 60 | 0 | 60 | 0 | 50,0 % | — |

Lecture : aucune dégradation décelable à 60 parties (l'intervalle à 95 % est large, ± 13 points environ sur le cumul :
ce tournoi exclut une forte régression, pas une petite). Quand la passe 3 s'achève, l'ensemble des coups tirables est
le même qu'avant par construction (banc F1) ; la seule source possible de régression est un budget qui mord. Le
tournoi à budget forcé (25 ms : la passe 3 est coupée 94 fois sur 100, B joue à profondeur 2) ne montre pas non plus
de perte à 40 parties. Temps par coup de B dans ces parties : médiane 38–43 ms, p95 86–95 ms, maximum 251–253 ms.
À noter : en 11×11 moyen, le premier joueur gagne 20/30 quelle que soit la version (B en croix 20/30, en rond 10/30).

## E1 — Ouvreur : inventaire des écritures [L] et banc d'invariant [E]

Mêmes variables dans les deux fichiers. Numéros de ligne : morpion / Puissance 4, version actuelle.

| variable | ligne | fonction | raison |
|---|---|---|---|
| `opener` | 1017 / 1050 | `newRound` | SEULE écriture en cours de partie : l'ouvreur de la manche = `ouvreurSuivant` |
| `opener` | 1831 / 1829 | `load` | au chargement, avant la première manche |
| `ouvreurSuivant` | 1062 / 1094 | `place` (alignement) | le perdant ouvre la suivante |
| `ouvreurSuivant` | 1071 / 1103 | `place` (grille pleine) | nulle : l'ouverture alterne |
| `ouvreurSuivant` | 1114 / 1151 | `undo` | la manche reprend : retour à l'ouvreur en cours |
| `ouvreurSuivant` | 1206 / 1246 | `timeUp` | le perdant au temps ouvre la suivante |
| `ouvreurSuivant` | 1594, 1597 / 1666, 1669 | `revenirAuLocal` | retour du jeu à distance : valeur locale rendue, ou 1 si le score repart de zéro |
| `ouvreurSuivant` | 1752 / 1766 | bouton « Remettre à zéro » | repart de 1 |
| `ouvreurSuivant` | 1762 / 1779 | sélecteur de mode | repart de 1 |
| `ouvreurSuivant` | 1831 / 1829 | `load` | valeur enregistrée |
| `turn` | 1018 / 1051 | `newRound` | l'ouvreur a le trait |
| `turn` | 1076 / 1108 | `place` (fin d'animation) | passe à l'adversaire |
| `turn` | 1124 / 1162 | `undo` | recalculé depuis le nombre de coups et l'ouvreur (`toMove`) |
| `turn` | 1436 / 1509 | `appliquerEtat` | en ligne : `partie.trait`, le serveur fait foi |
| `winner` (« fini ») | 1013 / 1046 | `newRound` | remise à 0 |
| `winner` | 1060, 1070 / 1092, 1102 | `place` | alignement ; grille pleine (3) |
| `winner` | 1115 / 1152 | `undo` | la manche reprend |
| `winner` | 1206 / 1244 | `timeUp` | l'adversaire gagne au temps |
| `winner` | 1437 / 1510 | `appliquerEtat` | en ligne : `partie.fini` |
| `winner` | 1556 / 1628 | `entrerEnLigne` | l'état local s'efface devant celui du serveur |
| `finChrono` | 1013 / 1046 ; 1203 / 1241 | `newRound` ; `timeUp` | remise à faux ; manche perdue au temps |

Changement fait pour rendre l'invariant strict : « Remettre à zéro » et le sélecteur de mode écrivaient `opener = 1`
juste avant `newRound()` ; ils n'écrivent plus que `ouvreurSuivant`. Comportement identique, mais `opener` n'est plus
écrit qu'en un seul endroit pendant le jeu.

**Banc** — `node jeux-qualite/tests/morpion/transitions.js [--avant]`, `node jeux-qualite/tests/puissance4/transitions.js [--avant]`.
La sonde greffée note l'état à chaque rafraichissement ; trois invariants sont contrôlés sur le journal de chaque
scénario : I1 l'ouvreur ne change pas pendant la manche ; I2 sans vainqueur, l'ouvreur suivant est l'ouvreur ;
I3 une manche ne rapporte jamais plus d'un point. Résultat version actuelle : **morpion 10/10, Puissance 4 9/9**
(pas de nulle praticable à la main au Puissance 4), invariants tenus partout.

| scénario | avant | actuel |
|---|---|---|
| victoire de l'ouvreur → le perdant ouvre | ok | ok |
| victoire du second → l'ouvreur battu rouvre | ok | ok |
| nulle → alternance (morpion) | ok | ok |
| annulation d'une victoire : point rendu, trait au bon joueur, ouvreur inchangé | ok | ok |
| défaite au chronomètre : un seul point ; clic, Ctrl+Z et 8 s d'attente n'y changent rien ; le perdant ouvre | ok | ok |
| remise à zéro ; changement de grille en cours de manche (l'ouvreur ne change pas) | ok | ok |
| **rechargement après une manche gagnée** | **défaut reproduit** : le verdict annonce « la manche suivante sera ouverte par » le perdant, la page rechargée rouvre avec le même ouvreur (enregistrait `opener`) | corrigé : enregistre `ouvreurSuivant` |
| entrée en ligne, reconnexion, retour au local | trait du serveur respecté ; **grille du salon gardée au retour** (voir E2-g) | ok |

« Abandon » : il n'existe qu'en ligne (quitter le salon en pleine manche vaut forfait) et c'est le serveur qui compte le
point [L — `serveur.js`, non exécuté ici ; le client n'écrit aucun score en ligne, il affiche celui de l'état reçu].

## E3 — Chronomètre [E]

Même banc (`transitions.js`), horloge de Playwright figée : le temps n'avance que sur ordre.

| scénario | avant | actuel |
|---|---|---|
| coup gagnant joué 5 ms avant l'échéance | accepté, 1 point au vainqueur, pas de « temps écoulé » | idem |
| échéance sans coup | 1 point à l'adversaire, total 1, « Annuler » sans effet | idem |
| **page cachée pendant l'animation d'un coup** (ou pendant que la machine joue) | **défaut reproduit** : le chronomètre du joueur suivant démarre page cachée ; au retour la manche est perdue au temps | corrigé : le compte à rebours attend le retour, puis part plein (vérifié : rien à 2 s, temps écoulé à 3,5 s, total 1) |

Correctif (les deux fichiers, `restartCountdown`) :

```js
    if (document.hidden) { stopCountdown(); leftMs = limitMs(); suspendu = true; return; }
```

« Échéance pendant une animation » au sens strict (chronomètre qui court pendant qu'un pion se pose) : non reproduit —
`place()` arrête le compte à rebours dès que le coup est accepté, et tranche l'échéance avant [E : scénario des 5 ms].
Non changé : après « Annuler » jusqu'à une grille vide, le chronomètre repart alors que le premier coup d'une manche
n'est normalement pas chronométré [L] — choix délibéré de l'auteur (« Annuler » n'est pas une pause), laissé tel quel.

Défaut de banc rencontré : l'horloge de Playwright, installée sans être figée, continue de couler au rythme réel
entre deux ordres ; un clic de 40 ms franchissait l'échéance visée à 5 ms près et faisait croire à un défaut du jeu.
Le banc fige l'horloge (`clock.pauseAt`).

## F2 — Antisymétrie : mesure, et décision de ne pas changer l'évaluation

**Mesure de l'écart [E]** — `node jeux-qualite/tests/<jeu>/f2-antisymetrie.js` : `|E(position, joueur 1) + E(position, joueur 2)|`.

| jeu, grille | positions | écart non nul | médiane | p95 | max | médiane rapportée à la plus grande des deux notes | positions « mauvaises pour les deux camps » |
|---|---|---|---|---|---|---|---|
| Puissance 4, 7×6 | 300 | 274 | 14 | 49 | 86 | 20,0 % | 12 |
| Puissance 4, 6×5 | 200 | 180 | 9 | 28 | 44 | 15,3 % | 5 |
| Puissance 4, 8×7 | 200 | 191 | 26 | 64 | 83 | 26,6 % | 15 |
| morpion 3×3 | 200 | 172 | 8,25 | 23,25 | 30 | 17,4 % | 24 |
| morpion 11×11 | 300 | 300 | 1131 | 10 657 | 16 347 | 31,6 % | 40 |

L'écart est réel et pas marginal. **Nuance de lecture [L] :** le négamax n'appelle `evaluate(me)` qu'avec `me` = le
joueur au trait à la feuille ; à profondeur fixe toutes les feuilles ont le même joueur au trait, et l'arbre reste un
minimax cohérent d'une évaluation « prudente pour celui qui doit jouer ». Ce que l'asymétrie fausse vraiment, c'est la
comparaison entre profondeurs paires et impaires (niveau expert du Puissance 4, qui approfondit de 4 à 14).

**Tournois [E].** Puissance 4 : voir « F2 mesure préliminaire » en tête de rapport — trois évaluations symétriques et un
témoin, 600 parties chacun aux niveaux moyen et difficile : toutes entre 47,7 % et 52,8 %, ± 3,7. Morpion 11×11,
variante symétrique (poids défensif 1,15 retiré) contre l'actuelle : voir ci-dessous.

**Décision : évaluation INCHANGÉE dans les deux jeux.** Aucune variante antisymétrique ne se montre plus forte, aucune
plus faible, au-delà du bruit. Changer sans gain mesurable n'est pas justifié.
**Non fait, faute de temps (périmètre resserré par le coordinateur) :** le tournoi F2 au niveau expert du Puissance 4
(c'est pourtant là que l'asymétrie pèse en théorie), et le corpus tactique coup par coup. La mesure est rendue seule
sur ces deux points.

### F2 au morpion 11×11 : variante symétrique contre l'actuelle [E]

Variante : la ligne `s -= (…) * 1.15` devient `s -= (…)` (copie hors dépôt :
`/tmp/claude-0/s/713657618418/scratchpad/ef/morpion-sym.html`). B = variante symétrique.

| niveau | adversaire A | graine | parties | B gagne | nulles | A gagne | score de B |
|---|---|---|---|---|---|---|---|
| fort | actuel | 9 | 60 | 43 | 0 | 17 | 71,7 % ± 11,4 |
| fort | actuel | 10 | 100 | 42 | 7 | 51 | 45,5 % ± 9,4 |
| fort | actuel | 11 | 100 | 52 | 1 | 47 | 52,5 % ± 9,7 |
| **fort, cumul** | actuel | | **260** | **137** | **8** | **115** | **54,2 %** |
| fort | avant | 12 | 60 | 26 | 4 | 30 | 46,7 % ± 12,2 |
| moyen | actuel | 9 | 600 | 318 | 0 | 282 | 53,0 % ± 4,0 |
| moyen | actuel | 21 | 600 | 307 | 0 | 293 | 51,2 % ± 4,0 |

Le premier tournoi (71,7 %) aurait fait adopter la variante ; les deux répliques sur d'autres graines ne le confirment
pas (45,5 % et 52,5 %). **Évaluation inchangée.** Leçon de méthode, valable pour TOUS les tournois de ce rapport : les
ouvertures sont appariées et les moteurs presque déterministes (le hasard ne joue qu'entre coups à égalité), les
parties ne sont donc pas indépendantes et les intervalles « ± » affichés, calculés comme si elles l'étaient, sont trop
étroits. L'écart entre graines (45 % à 72 %) en donne la vraie mesure au morpion fort. Les conclusions tirées plus
haut n'en dépendent pas : le gain F1 du Puissance 4 (76 % à 97 % sur cinq tournois) est très au-delà de ce bruit ; pour
F3 la conclusion est seulement « pas de forte régression », et l'identité des ensembles de coups est prouvée par le banc F1.

## État final et relance

Dernier passage complet sur l'état final des deux fichiers [E] : `node jeux-qualite/tests/morpion/tout.js` → tous les
bancs passent ; `node jeux-qualite/tests/puissance4/tout.js` → tous les bancs passent. Le banc F1 du morpion a été
relancé APRÈS le changement F3 (nouvelle racine) : 60/60, 60/60, 40/40, 12/12.
Aucun commit, aucun push. `jeux-serveur/serveur.js` n'a pas été touché. ES5 : aucun `let`, `const`, fonction fléchée
ni gabarit dans les deux pages (recherché) ; repères `<!--ARTIFACT-START-->` / `<!--ARTIFACT-END-->` en place.

Fichiers modifiés : `morpion/index.html`, `puissance4/index.html`.

Fichiers créés :
- `jeux-qualite/tests/RAPPORT-MORPION-P4.md` (ce rapport)
- `jeux-qualite/tests/outils/page-grille.js` (sonde greffée, fausse WebSocket, façade HTTP, lancement du serveur)
- `jeux-qualite/tests/outils/banc-ligne.js`, `jeux-qualite/tests/outils/banc-transitions.js` (bancs communs aux deux jeux)
- `jeux-qualite/tests/morpion/` : `outils.js`, `f1-bornes.js`, `f2-antisymetrie.js`, `f3-latence.js`, `tournoi.js`, `ligne.js`, `transitions.js`, `tout.js`
- `jeux-qualite/tests/puissance4/` : `outils.js`, `f1-bornes.js`, `f2-antisymetrie.js`, `tournoi.js`, `ligne.js`, `transitions.js`, `tout.js`

Tout relancer, depuis la racine du dépôt (le port 3871 doit être libre ; `BANC_PORT=…` pour en changer) :

```sh
node jeux-qualite/tests/morpion/tout.js          # ~3 min ; --long ajoute le tournoi fort 11x11 (60 parties)
node jeux-qualite/tests/puissance4/tout.js       # ~4 min ; --long ajoute le tournoi expert (60 parties, ~12 min)
```

Constats « avant / après » : ajouter `--avant` à `f1-bornes.js`, `ligne.js`, `transitions.js` (la version de
référence est lue par `git show fc945a8:…`). Les variantes d'évaluation F2 ne sont pas dans le dépôt : copies dans
`/tmp/claude-0/s/713657618418/scratchpad/ef/` (`p4-s60.html`, `p4-s63.html`, `p4-s66.html`, `p4-inv.html`, `morpion-sym.html`).

## Ce qui reste ouvert

- F2 : tournoi au niveau expert du Puissance 4 et corpus tactique coup par coup non faits.
- F3 : le fil principal reste bloqué pendant le calcul (≤ 250 ms au morpion fort ; 900 ms au Puissance 4 expert, non traité).
- Niveaux « moyen » et « difficile » du Puissance 4 nettement plus forts qu'avant (F1) : à valider côté produit.
- Serveur : `ouvreur` absent de l'état envoyé aux clients (voir E2).
- Les intervalles de confiance des tournois sont sous-estimés (parties appariées, moteurs presque déterministes).
