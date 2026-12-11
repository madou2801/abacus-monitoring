# Bataille navale — arbitrages du propriétaire (Q1, points 1, 2, 3, 5, 7, `TROP_DE_TENTATIVES`)

Point de départ : commit `7749f73`. Fichiers touchés : `bataille/index.html` et `jeux-qualite/tests/bataille/`.
Le serveur n'est pas touché : il passe au protocole 2 dans une autre copie de travail. Tout ce qui dépend du protocole 2
est donc éprouvé contre un **serveur simulé** (`arbitrages-outils.js`) : vraie socket WebSocket (poignée de main,
trames, fermetures 1000/4001), règles de la bataille réduites au nécessaire, réglable en protocole 1 (comme `7749f73`)
ou 2 (comme `commun.md`). Ce qui est prouvé l'est donc contre MA lecture du protocole, pas contre le serveur livré.

Lancer un banc : `node jeux-qualite/tests/bataille/arbitrages-<id>.js` (ports 3913 à 3915, voir l'en-tête de chacun).

## Q1 — codes de 4 à 6 caractères, `protocole: 2` envoyé

- **Avant (exécuté)** : `ECHEC Q1a le champ du code accepte 6 caractères (maxlength 4)`,
  `ECHEC Q1b creer porte protocole: 2 : [null]` ; le lien `?salon=` n'acceptait que 4 caractères (`/^[A-Z0-9]{4}$/`,
  alors que le compte rendu 6 disait « 4 à 8 »).
- **Changé** : `PROTOCOLE = 2` ; `demander()` l'ajoute à toute demande d'entrée (creer, rejoindre, reprendre) et la
  connexion jetable de `rendrePlace()` aussi. Champ `maxlength="6"`, saisie acceptée de 4 à 6 caractères (message
  « Un code de salon compte de quatre à six caractères. »), paramètre `?salon=` de 4 à 8.
- **Mesuré** : code de 6 caractères affiché dans une boîte de 260 px à 320 px de large, sans débord ; champ de saisie
  sans défilement à 6 caractères ; un ancien code à 4 caractères (salon repris) est accepté ; 5 entrées reçues par le
  serveur simulé, toutes avec `protocole: 2`.
- **Banc existant adapté** : `revue5-l7.js` (L7a) attendait un code de 4 caractères exactement ; il accepte 4 à 6.
- **Reste** : `maxlength="6"` tronque un code collé avec des espaces autour (« ␠ABCDEF » donne « ␠ABCDE ») ; non traité,
  la saisie à la main n'en met pas.

## Point 1 — pages en cache face à un serveur d'une autre version

Banc : `arbitrages-p1.js` (ports 3913, 3914, 3915). Matrice ancien client (`git show 7749f73:bataille/index.html`) /
nouveau client × serveur simulé protocole 1 / protocole 2, sur trois gestes : créer, rejoindre, reprise au chargement
d'une place gardée. Plus un serveur simulé « d'après » (protocole 3), servi sur `localhost` pour le service worker.

- **Avant (exécuté)** : `ECHEC P1d nouveau client × serveur P1, créer : … place SZ5J` (rien ne dit que le serveur est
  en retard) ; `ECHEC P1j nouveau client, MISE_A_JOUR reçu : « Jouer à distance » / « Le jeu a été mis à jour … »
  ["Rejoindre","Créer un salon",…]` (l'accueil s'affiche comme si de rien n'était, sans « Recharger ») ;
  `ECHEC P1k registration.update() demandé : sw.js demandé 1 puis 1 fois`.
- **Changé** :
  - `erreur` de code `MISE_A_JOUR`, ou `salon`/`etat` portant un `protocole` supérieur à 2 : `versionDepassee()` ferme la
    connexion, arrête toute relance, demande `registration.update()` au service worker et ouvre le panneau « Une nouvelle
    version est disponible » avec « Recharger » (et « Revenir à la machine »). Plus rien ne se relance de soi-même
    (`pageDepassee` bloque `relancer`) ; une place reçue dans ce `salon` est mémorisée d'abord, pour que le rechargement
    la reprenne.
  - `salon`/`etat` d'un protocole inférieur (absent = 1) : note « Le serveur de jeu n'est pas encore à jour. » dans le
    rail, **sans bloquer** la partie (décision ci-dessous) ; masquée hors du jeu à distance.
- **Mesuré** : 15 contrôles passent. Après `MISE_A_JOUR`, `visibilitychange` + `online` : 0 message de plus.
  `sw.js` demandé 2 fois au lieu d'une. « Recharger » recharge la page.
- **Décision prise seul** : face à un serveur ancien, la page **continue** de jouer avec une simple note. Le serveur de
  `7749f73` ignore `protocole` et `numero` ; une partie y reste jouable (codes à 4 caractères, fermeture 1000 au lieu de
  4001). Bloquer aurait rendu le jeu à distance inutilisable entre deux déploiements, et cassé tous les bancs existants
  qui tournent contre le vrai serveur de cette copie (encore au protocole 1).
- **L'ancien client face au nouveau serveur (exécuté, lignes « info » du banc)** :
  - créer, rejoindre : l'accueil « Jouer à distance » se réaffiche avec le texte du serveur « Le jeu a été mis à jour :
    rechargez la page pour continuer. » ; pas de bouton « Recharger », mais le message est lisible : **pas muet** ;
  - reprise au chargement : même accueil, même message ; la place mémorisée est **gardée** (rien n'est oublié) ;
  - saisie d'un code à 6 caractères : impossible, le champ (maxlength 4) garde « ZX8K » — de toute façon refusé avant ;
  - lien `?salon=` à 6 caractères : **échec muet** de l'ancienne page (son filtre `{4}` ignore le paramètre, la page
    ouvre le jeu local). Non corrigeable après coup. En pratique rare : le service worker sert la page « réseau
    d'abord », donc un lien ouvert en ligne charge la nouvelle page ; l'ancienne ne sert que hors ligne, où il n'y a
    pas de serveur à joindre.
- **Reste** : « Recharger » compte sur le service worker « réseau d'abord » pour obtenir la page neuve ; non vérifié
  sur un appareil réel ni hors Chromium.
