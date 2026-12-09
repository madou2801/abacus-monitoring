# Revue 5 — morpion et Puissance 4 : jeu en ligne sur mobile (L1 à L8), écrans (E1, E2, E6)

Tenu au fil de l'eau, une section par constat. Point de départ : commit `8f64860`.
Les deux pages sont jumelles : chaque constat est traité dans `morpion/index.html` et `puissance4/index.html`,
par un seul commit. Ce rapport vaut pour les deux jeux ; `jeux-qualite/tests/puissance4/RAPPORT-REVUE-5.md`
ne garde que les lignes de banc propres au Puissance 4.

Convention : **[E]** = vérifié par exécution (ligne de banc citée) ; **[L]** = lu dans le code, non exécuté.

## Le banc

- `jeux-qualite/tests/morpion/revue5-banc.js` : banc commun aux deux jeux (il vit dans le dossier du morpion
  parce que `outils/` est réservé à d'autres pendant cette revue).
- `node jeux-qualite/tests/morpion/revue5.js [L1 E2 …]` et `node jeux-qualite/tests/puissance4/revue5.js [L1 E2 …]` :
  sans argument, tous les constats ; avec, seulement ceux nommés. `BANC_PORT` choisit le port du serveur lancé par le banc.
- Les deux `tout.js` enchaînent désormais `revue5.js` après `ligne.js`.
- Le banc sert une copie en mémoire de la page, avec une sonde de lecture greffée (`window.__r5`) ; selon l'essai il
  parle au vrai serveur (instance lancée par le banc, joueurs « bruts » par `outils/ws.js`) ou pilote une fausse
  socket (ouverture, messages et coupures sur ordre) avec l'horloge de Playwright figée.

## L1 — quitter le mode en ligne par le sélecteur n'envoie pas `quitter` — reproduit [E], corrigé

**Avant** (vrai serveur, J1 = page, J2 = connexion brute) :

```
ECHEC L1-a J1 repasse en « a deux » par le selecteur : le serveur comptait 2 joueur(s), en compte 2 (attendu 1) ; dernier etat recu par J2 : place 1 toujours tenue par « Joueur 1 »
ECHEC L1-b un troisieme joueur saisit le code apres le depart de J1 : refuse (SALON_COMPLET : Ce salon est complet.)
ECHEC L1-c depart par le selecteur en pleine manche : J2 ne recoit aucun forfait (score 0-0), place 1 toujours tenue ; J1 est en mode ia, erreurs de script []
```

**Changement** : dans le `change` de `#modeSel`, `envoyer({ type: 'quitter' })` avant `revenirAuLocal(…)`.

**Après** : `/sante` compte 1 joueur, J2 reçoit un état où la place 1 est libre (et le forfait, score 0-1, si une
manche était entamée), un troisième joueur est admis avec le même code.

**Reste** : si la socket est déjà fermée au moment du changement de mode (connexion perdue), rien ne part : la
place reste tenue côté serveur jusqu'à l'expiration du salon. Hors du constat, non traité.

## L2 — la partie en ligne n'est pas reprise après rechargement — reproduit [E], corrigé

**Avant** :

```
ECHEC L2-a rechargement en pleine partie a distance (vrai serveur) : la page rouvre en mode « duo », salon aucun (attendu KES6), 0 pion(s) sur le plateau (attendu 1), panneau ferme, 2 joueur(s) cote serveur ; erreurs de script []
ECHEC L2-b salon memorise disparu (vrai serveur) : mode « ia » (attendu le mode local enregistre, ia), place memorisee gardee, message a l'ecran : AUCUN, score local 2-1 (attendu 2-1) ; erreurs de script []
ECHEC L2-c demarrage avec un salon memorise (fausse socket) : 0 connexion(s) ouverte(s) au chargement (attendu 1), messages partis : [] ; apres la reponse du serveur : mode duo, panneau ferme
ok    L2-d demarrage sans salon memorise : mode duo, 0 connexion(s) ouverte(s) (attendu 0), panneau ferme
ECHEC L2-e serveur injoignable au demarrage : panneau absent, place memorisee gardee
```

**Changement** :
- au démarrage, après la construction du plateau local, si `salonMemorise()` rend code et jeton : mode `ligne`,
  `entrerEnLigne()` (qui met de côté grille, score et ouvreur locaux et appelle `reprendre()`) ;
- `repriseDemarrage` garde le mode local chargé (`duo` ou `ia`). Si le serveur refuse la reprise parce que le salon a
  disparu (`SALON_EXPIRE`, `SALON_INCONNU`, `JETON_INVALIDE`, `JEU_INCOMPATIBLE`), la place est oubliée, la page
  revient à ce mode local avec son score, et la carte de verdict dit « Partie à distance terminée — Ce salon n'existe
  plus. Vous revoici en jeu sur cet écran. » (plus la zone d'annonce). Le drapeau tombe dès que le joueur a la main
  (place confirmée, accueil du jeu à distance, retour au local) : hors démarrage, un refus mène comme avant à l'accueil
  du jeu à distance ;
- `save()` et `load()` ne changent pas : la partie locale enregistrée reste intacte pendant la partie à distance.

**Décidé seul** : `panneauInjoignable()` prend la branche « Le serveur de jeu ne répond pas » (avec « Réessayer » et
« Votre place dans le salon reste gardée ») dès qu'une place est mémorisée, et plus seulement quand une connexion a
déjà abouti depuis cette page. Sans cela, un rechargement serveur éteint affichait « Le jeu à distance n'est pas
disponible ici … bac à sable », faux dans ce cas (L2-e).

**Banc existant adapté** : l'essai b-4 de `outils/banc-ligne.js` déposait une place mémorisée puis choisissait le mode
« en ligne » à la main ; avec L2 la page entre d'elle-même au chargement, par une vraie socket que le banc n'avait pas
encore remplacée. `outils/` étant réservé, le banc est copié dans `jeux-qualite/tests/morpion/banc-ligne.js`, b-4 y
ouvre la page avec la fausse socket active dès le départ, et les deux `ligne.js` appellent la copie.
**`outils/banc-ligne.js` (non modifié) échoue désormais sur b-4 s'il est appelé directement : à supprimer ou à
aligner par qui tient `outils/`.**

**Reste** : tant que le serveur reste injoignable et que la place est mémorisée, chaque ouverture de la page montre
le panneau « ne répond pas » avant le jeu local (un clic sur « Revenir au jeu à deux »). La place mémorisée ne porte
pas de date : non traité.
