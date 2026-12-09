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

## L2 — reproduit, corrigé

```
avant  ECHEC L2-a rechargement en pleine partie a distance (vrai serveur) : la page rouvre en mode « duo », salon aucun (attendu JD96), 0 pion(s) sur le plateau (attendu 1), panneau ferme, 2 joueur(s) cote serveur ; erreurs de script []
avant  ECHEC L2-b salon memorise disparu (vrai serveur) : mode « ia » (attendu le mode local enregistre, ia), place memorisee gardee, message a l'ecran : AUCUN, score local 2-1 (attendu 2-1) ; erreurs de script []
avant  ECHEC L2-c demarrage avec un salon memorise (fausse socket) : 0 connexion(s) ouverte(s) au chargement (attendu 1), messages partis : [] ; apres la reponse du serveur : mode duo, panneau ferme
avant  ok    L2-d demarrage sans salon memorise : mode duo, 0 connexion(s) ouverte(s) (attendu 0), panneau ferme
avant  ECHEC L2-e serveur injoignable au demarrage : panneau absent, place memorisee gardee
apres  ok    L2-a … la page rouvre en mode « ligne », salon ZSAG (attendu ZSAG), 1 pion(s) sur le plateau (attendu 1), panneau ferme
apres  ok    L2-b … place memorisee oubliee, message a l'ecran : « Partie à distance terminée — Ce salon n’existe plus. Vous revoici en jeu sur cet écran. », score local 2-1
apres  ok    L2-c … 1 connexion(s) ouverte(s) au chargement (attendu 1), messages partis : ["reprendre ABCD"]
apres  ok    L2-e … panneau « Le serveur de jeu ne répond pas », boutons ["Réessayer","Revenir au jeu à deux"], place memorisee gardee
```

Banc existant : `ligne.js` appelle maintenant `../morpion/banc-ligne.js` (copie de `outils/banc-ligne.js`, essai b-4 adapté à L2).
