# Taquin — corrections après la revue n° 5 (départ : 8f64860)

Les mesures d'écran (E1, E2, E3) sont dans `../ecrans/RAPPORT-REVUE-5.md`.

## J2 — un record de temps de 0 seconde passait pour une absence de record

Banc : `j2-record-zero.js` (16 contrôles).

**Avant (8f64860), exécuté.** Une grille posée à un coup de la solution est résolue en 0 s :

    ECHEC 1 le record de 0 s s’affiche « 0:00 » (affiché : « — »)
    ECHEC 2 le record de temps reste à 0 s après une résolution plus lente (record : 1 s)
    ECHEC 2 le verdict n’annonce pas un record de temps battu (« 2 coups en 0:01. Record de temps battu. »)
    ECHEC 3 après rechargement, le record de 0 s est toujours là (affiché : « 0:01 »)

**Changé.** `peindre()` et `jouer()` testent `typeof r.temps === 'number'` au lieu de `r.temps` / `!r.temps`.
`charger()` ne reprend le temps que s'il est un nombre valable (entre 0 et 1e6) : sans cela `entier()` rendait 0 pour un
temps absent ou faux, et ce 0 serait devenu un record de « 0:00 » imbattable (quatre sauvegardes faussées au banc,
partie 4 ; avant correction elles échouaient autrement : le temps de la première résolution, 0 s, n'était pas affiché).

**Après, exécuté.** 16/16.

**Reste.** Une sauvegarde écrite par l'ancienne version avec `temps: 0` est désormais lue comme un record de 0 s : c'est
ce qu'elle voulait dire (l'ancienne version n'écrivait 0 que pour une résolution en moins d'une seconde).

## J3 — les flèches jouaient un coup depuis une commande

Banc : `j3-fleches-focus.js` (14 contrôles).

**Avant (8f64860 + J2), exécuté.** Focus sur « Mélanger », sur « Annuler » ou sur le résumé « Règle du jeu », puis une
flèche : une tuile glissait et le chronomètre partait (9 échecs), par exemple

    ECHEC 1 focus sur le bouton « Mélanger », ArrowLeft : aucune tuile ne bouge (coups=1, cases=1,2,3,4,5,0,7,8,6)
    ECHEC 1 focus sur le résumé « Règle du jeu », ArrowDown : aucune tuile ne bouge (coups=1, cases=1,0,3,4,2,5,7,8,6)

**Changé.** Dans l'écouteur `keydown`, les flèches sont ignorées quand la cible est un `button`, un `summary` ou un `a`
**hors du bac**. `input`, `textarea` et `select` étaient déjà écartés.

**Écart voulu par rapport à la correction demandée.** Le constat disait « ignorer si la cible est `button` ». Les tuiles
sont elles-mêmes des `button` : appliquée telle quelle, la consigne aurait coupé les flèches dès qu'on a cliqué une tuile
(le focus y reste). Le banc vérifie donc aussi que les flèches jouent sans focus, focus sur une tuile, et après un clic
sur une tuile. Ctrl+Z reste actif partout sauf dans un champ, comme avant.

**Après, exécuté.** 14/14.
