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

