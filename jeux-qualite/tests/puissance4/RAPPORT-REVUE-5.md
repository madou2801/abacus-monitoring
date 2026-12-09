# Revue 5 — Puissance 4 : lignes de banc propres au jeu

Le Puissance 4 et le morpion sont jumeaux : même constats, mêmes corrections, un seul commit par constat.
Le rapport complet (ce que montrait le banc, ce qui a changé, ce qui reste) est dans
`jeux-qualite/tests/morpion/RAPPORT-REVUE-5.md`. Ici, seulement ce que le banc du Puissance 4 a imprimé,
avant puis après chaque correction.

Banc : `node jeux-qualite/tests/puissance4/revue5.js [L1 E2 …]` (il appelle `../morpion/revue5-banc.js`).

## L1 — reproduit, corrigé

```
avant  ECHEC L1-a J1 repasse en « a deux » par le selecteur : le serveur comptait 2 joueur(s), en compte 2 (attendu 1) ; dernier etat recu par J2 : place 1 toujours tenue par « Joueur 1 »
avant  ECHEC L1-b un troisieme joueur saisit le code apres le depart de J1 : refuse (SALON_COMPLET : Ce salon est complet.)
avant  ECHEC L1-c depart par le selecteur en pleine manche : J2 ne recoit aucun forfait (score 0-0), place 1 toujours tenue ; J1 est en mode ia, erreurs de script []
apres  ok    L1-a … le serveur comptait 2 joueur(s), en compte 1 (attendu 1) ; dernier etat recu par J2 : place 1 libre
apres  ok    L1-b … admis, place 1
apres  ok    L1-c … J2 recoit le forfait (score 0-1), place 1 libre ; J1 est en mode ia, erreurs de script []
```
