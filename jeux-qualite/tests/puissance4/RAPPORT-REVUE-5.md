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

## L3 — reproduit, corrigé

```
avant  ECHEC L3-a connexion perdue puis page de nouveau visible : 1 connexion(s) a 0,9 s, 1 a 1,1 s (attendu 1 puis 2) ; messages de la reprise : [] ; ensuite panneau ouvert (« Connexion perdue »), 1 connexion(s) 30 s plus tard (attendu 2)
avant  ECHEC L3-b … = 1,1,1,1,1,1,1 (attendu 1,2,2,3,3,4,4) ; apres le troisieme echec : panneau « Connexion perdue », boutons ["Reprendre"]
avant  ECHEC L3-c … = 1,1,1 (attendu 2,2,3)
avant  ok    L3-d rien a reprendre …
avant  ECHEC L3-e, L3-f, L3-g (aucune connexion rouverte)
apres  ok    L3-a … 1 connexion(s) a 0,9 s, 2 a 1,1 s ; messages de la reprise : ["reprendre"] ; ensuite panneau ferme, 2 connexion(s) 30 s plus tard
apres  ok    L3-b … = 1,2,2,3,3,4,4 ; apres le troisieme echec : panneau « Le serveur de jeu ne répond pas », boutons ["Réessayer","Revenir au jeu à deux"]
apres  ok    L3-c … = 2,2,3
apres  ok    L3-d, L3-e, L3-f, L3-g
```

## L4 — reproduit, corrigé

```
avant  ECHEC L4-a en salon, page visible : 0 ping a 19,9 s, 0 a 20,1 s (attendu 0 puis 1)
avant  ECHEC L4-b aucun pong : socket encore ouverte 7,8 s apres le ping, TOUJOURS ouverte a 8,2 s ; panneau absent ; 1 connexion(s) une seconde plus tard (attendu 2), demande : []
avant  ECHEC L4-c, L4-d, L4-e, L4-h (aucun ping) ; ok L4-f, L4-g
apres  ok    L4-a … 0 ping a 19,9 s, 1 a 20,1 s
apres  ok    L4-b … fermee par la page a 8,2 s ; panneau « Connexion perdue » ; 2 connexion(s) une seconde plus tard, demande : ["reprendre"]
apres  ok    L4-c 3 ping(s) en 65 s ; L4-d 0 ping page cachee, 1 au retour ; L4-e fermee a 5,2 s ; L4-f ; L4-g
apres  ok    L4-h vrai serveur : 1 ping envoye en 20 s ; 9 s plus tard : 1 connexion(s) ouverte(s) en tout, socket ouverte, place tenue
```

## L8 — reproduit, corrigé

```
avant  ECHEC L8-a salon quitte (en salon : « Alice » / « Bob ») ; sur l'accueil : etiquettes « Alice » / « Bob », au trait « Alice », en memoire « Alice » / « Bob », presents true/true (attendu Rouge / Jaune, absents)
avant  ECHEC L8-b changement de salon : avant le premier etat du nouveau salon, etiquettes « Alice » / « Bob » … ; apres : « Chloe » / « Jaune »
avant  ECHEC L8-c salon disparu a la reprise, retour a l'accueil : etiquettes « Alice » / « Bob » …
avant  ok    L8-d reprise reussie du meme salon
apres  ok    L8-a … sur l'accueil : etiquettes « Rouge » / « Jaune », au trait « Rouge », en memoire « Rouge » / « Jaune », presents false/false
apres  ok    L8-b, L8-c, L8-d
```

## L7 — reproduit, corrigé

```
avant  ECHEC L7-a localStorage leve a chaque acces ; prenom saisi « Zoé », « creer » parti avec nom = "" ; erreurs de script []
avant  ECHEC L7-b apres un refus (accueil reconstruit) : champ du prenom = "", « rejoindre » parti avec nom = ""
avant  ok    L7-c avec localStorage …
apres  ok    L7-a … « creer » parti avec nom = "Zoé"
apres  ok    L7-b … champ du prenom = "Zoé", « rejoindre » parti avec nom = "Zoé"
apres  ok    L7-c
```

## L6 — reproduit, corrigé

```
avant  ECHEC L6 champ du code : autocapitalize=null, autocorrect=null, spellcheck=null, enterkeyhint=null (attendu characters, off, false, go) ; Entree envoie 1 « rejoindre » avec le code ABCD
apres  ok    L6 champ du code : autocapitalize=characters, autocorrect=off, spellcheck=false, enterkeyhint=go ; Entree envoie 1 « rejoindre » avec le code ABCD
```

## L5 — fonction absente, ajoutée

```
avant  ECHEC L5-a J2 ouvre /puissance4/?salon=BSFV (vrai serveur) : mode duo, salon aucun, panneau de J1 encore ouvert, adresse apres entree « ?salon=BSFV » (attendu vide) ; joueurs cote serveur 1 -> 1 ; …
avant  ECHEC L5-b à L5-h ; ok L5-i
apres  ok    L5-a J2 ouvre /puissance4/?salon=AAJD (vrai serveur) : mode ligne, salon AAJD, panneau de J1 ferme, adresse apres entree «  » ; joueurs cote serveur 1 -> 2 ; apres rechargement de J2 : 2 joueur(s), salon AAJD place 2 (place 2 avant)
apres  ok    L5-b « ?x=1&salon=abcd&y=2 » : 1 connexion(s), messages ["rejoindre ABCD"], adresse ensuite « ?x=1&y=2 »
apres  ok    L5-c, L5-d, L5-e
apres  ok    L5-f … « Inviter » avec navigator.share : appele avec url=http://127.0.0.1:38671/puissance4/?salon=ABCD, title="Puissance 4", text="Rejoignez ma partie de Puissance 4 (code ABCD)."
apres  ok    L5-g « Lien copié. … » ; L5-h lien en clair ; L5-i
```

## E1 — reproduit, corrigé

```
avant  ECHEC E1 largeur 320 px, 12 situations (modes, grilles, panneaux) : 10 debordent, page la plus large 397 px — a deux, grille 7x6 : page 343 px, innerWidth 343 px, bord droit 343.2 px (div.board-col) | …
avant  ECHEC E1 largeur 360 px, 12 situations (modes, grilles, panneaux) : 4 debordent, page la plus large 396 px — en ligne, grille 7x6 : page 396 px, innerWidth 396 px, bord droit 395.6 px (div.board-col) | …
apres  ok    E1 largeur 320 px, 12 situations (modes, grilles, panneaux) : aucun debordement (page = 320 px partout)
apres  ok    E1 largeur 340 px, 12 situations : aucun debordement (page = 340 px partout)
apres  ok    E1 largeur 360 px, 12 situations : aucun debordement (page = 360 px partout)
```

## E2 — reproduit, corrigé

```
avant  ECHEC E2 paysage 740 × 360, 9 situations avec plateau : 9 en defaut — a deux, grille 7x6 : bas du plateau a 392 px pour 360, reglages (12) ou score (12) pas a droite du plateau (492), titre affiche | machine + chrono, grille 7x6 : bas du plateau a 424 px pour 360 … | a deux, grille 6x5 : bas du plateau a 392 px pour 360 …
avant  ECHEC E2 paysage 667 × 375, 844 × 390, 568 × 320 (bas du plateau a 399, 417 et 357 px ; 431, 449 et 460 avec le chrono)
apres  ok    E2 paysage 740 × 360, 9 situations avec plateau : le plateau tient dans la fenetre (hauteur minimale 340 px), reglages et score a sa droite, titre masque
apres  ok    E2 paysage 667 × 375 (356 px), 844 × 390 (369 px), 915 × 412 (390 px), 568 × 320 (303 px)
apres  ok    E2 hors paysage serre : portrait 360 × 740 et 1280 × 800 inchanges
```

Propre au Puissance 4 : `geometry()` publie `--board-ratio` pour que la feuille de style calcule la largeur du plateau
(non carré) à partir de la hauteur disponible.

## E6 — reproduit (marges émulées), corrigé ; non vérifié sur iPhone

```
avant  ECHEC E6-a la page declare viewport-fit=cover (oui) et lit env(safe-area-inset-*) pour 0 cote(s) sur 4 : aucun
avant  ECHEC E6-c paysage 844 × 390 (marges emulees haut 0, droite 47, bas 21, gauche 47) : marges de la page 10.5568px 13.196px 10.5568px 13.196px ; .settings finit a 830.82 px, sous la marge droite ; .board-wrap commence a 13.19 px, sous la marge gauche de 47 ; …
avant  ECHEC E6-d portrait 390 × 844 … marge basse de la page 23.808px < 34
apres  ok    E6-a … 4 cote(s) sur 4 : top, right, bottom, left
apres  ok    E6-b marges de securite nulles : 4 tailles d'ecran, 8 blocs et les 4 marges compares a la page sans env() (6 expression(s) retiree(s)) : aucun ecart
apres  ok    E6-c … marges de la page 10.5568px 47px 21px 47px ; aucun bloc sous l'encoche, bas du plateau a 369 px pour 369 utiles
apres  ok    E6-d … marges de la page 47px 9.92px 34px 9.92px ; aucun bloc sous l'encoche
```

## Synthèse

Les onze constats (L1 à L8, E1, E2, E6) sont traités dans les deux jeux par les mêmes commits ; tableau, part
d'exécuté et de lu, points d'intégration : fin de `jeux-qualite/tests/morpion/RAPPORT-REVUE-5.md`.
`node jeux-qualite/tests/puissance4/tout.js` passe en entier (tournois compris, sans `--long`) ; `revue5.js` y
compte 53 contrôles.
