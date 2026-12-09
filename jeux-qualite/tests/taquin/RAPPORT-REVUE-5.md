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
