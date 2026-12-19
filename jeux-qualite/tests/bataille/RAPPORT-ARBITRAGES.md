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

## Point 2 — deux onglets, une place : 4001 sans reconnexion automatique

Banc : `arbitrages-p2.js` (port 3913). Deux onglets dans le même contexte (même `localStorage`), un adversaire dans un
autre ; serveur simulé du protocole 2 (la reprise d'une place tenue ferme l'ancienne connexion par 4001 « remplacée »).

- **Avant (exécuté)** : `ECHEC P2b onglet 1 : « Connexion perdue » / « Le serveur ne répond plus. … » ["Reprendre"]` ;
  `ECHEC P2c pas de boucle : 3 × (visibilitychange + online) dans chaque onglet, puis 13,5 s : 3 reprise(s) de plus,
  4 fermeture(s) en tout` — la boucle d'expulsions est reproduite : chaque retour au premier plan d'un onglet reprenait
  la place et chassait l'autre. Puis, une fois le 4001 traité : `ECHEC P2i onglet remplacé passé contre la machine :
  1 reprise, 1 quitter, onglet 3 « Partie ouverte dans un autre onglet », place mémorisée null` — l'onglet remplacé
  qui revenait au jeu local **rendait la place de l'autre onglet** (connexion jetable `reprendre` + `quitter`) et
  effaçait la place mémorisée commune.
- **Changé** : fermeture 4001 → drapeau `remplacee`, panneau « Partie ouverte dans un autre onglet » avec « Reprendre ici »
  (geste manuel) et « Revenir à la machine ». `remplacee` bloque `relancer()` (visibilité, réseau, socket morte),
  `libererPlace()` et `memoriserSalon()` : l'onglet remplacé ne touche plus à la place, ni sur le serveur ni dans la
  mémoire commune. Il retombe à faux sur « Reprendre ici » et à toute nouvelle entrée dans le mode à distance.
- **Mesuré** : 9 contrôles passent. 3 × (`visibilitychange` + `online`) dans chacun des deux onglets puis 13,5 s :
  0 reprise de plus, 1 seule fermeture. « Reprendre ici » : 1 reprise, l'autre onglet affiche à son tour le panneau ;
  puis 12 s d'événements : 0 reprise.
- **Reste** : contre un serveur qui ferme encore par 1000 (protocole 1), l'ancien comportement demeure (« Connexion
  perdue », et la boucle sur retour au premier plan) ; il disparaît avec le serveur du protocole 2.

## Point 3 — reconnexion aléatoire, tirs numérotés

Banc : `arbitrages-p3.js` (port 3913). Délais mesurés en vrai temps entre deux créations de WebSocket, serveur simulé
qui refuse toute connexion ; `Math.random` fixé à 0 puis 0,9999 pour lire les deux bornes du facteur.

- **Avant (exécuté)** : `ECHEC P3a facteur 0,75 (Math.random = 0) : écarts [1001,3006,8003] ms, attendu ≈ [750, 2250,
  6000]` ; `ECHEC P3b … [1000,3006,8006] ms` ; `ECHEC P3d chaque tir porte numero : [{"coup":0}], 0 coups appliqués`
  (contre le protocole 2, un tir sans numéro est refusé : la partie ne pouvait plus avancer).
- **Changé** :
  - `essaiSuivant()` : délai = `DELAIS_RELANCE[k] × (0,75 + Math.random() × 0,5)`, arrondi à la milliseconde.
  - `coupsConnus` = `partie.coups` du dernier état ; chaque tir part avec `numero: coupsConnus`. La pose de flotte
    n'en porte pas (commun.md).
  - Une `erreur` de code `PERIME` (tir d'un état dépassé, ou revanche d'une manche passée) est absorbée sans message :
    l'état à jour suit ou a déjà suivi.
  - La page ne renvoie jamais un tir d'elle-même après une reprise (c'était déjà le cas) : c'est l'état repris qui dit
    si le tir est passé.
- **Mesuré** : écarts [751, 2253, 6004] ms avec le facteur 0,75 et [1250, 3755, 10004] ms avec 1,25 ; tirs numérotés
  0 puis 1 ; tir appliqué puis connexion coupée net avant l'état, « Connexion perdue », reprise : appliqué **1 fois**,
  envoyé 1 fois ; deux clics rapides sur deux cases du même tour : 2 tirs de même numéro (4), 1 appliqué, le second
  refusé PERIME sans annonce ni panneau. Mutation : sans l'absorption, `ECHEC P3g refus PERIME absorbé : annonce « Ce
  coup a déjà été joué ou n’est plus à jour. »`.
- **Bancs existants** : `jeu.js`, `en-ligne.js`, `revue5.js` (15 bancs, 159 contrôles) passent contre le vrai serveur
  de cette copie (protocole 1, qui ignore `numero`).
- **Reste** : la relance automatique ne part toujours que sur un événement (page revenue, réseau revenu, socket morte),
  pas sur une simple fermeture subie (choix L3 de la revue 6, inchangé).

## Point 5 — lien d'invitation : confirmation, messages clairs

Banc : `arbitrages-p5.js` (port 3913), serveur simulé du protocole 2.

- **Vérifié (exécuté, passait déjà)** : `?salon=` est retiré de l'adresse dès la lecture, les autres paramètres et
  l'ancre gardés (`/bataille/?salon=X&x=1#h` → `/bataille/?x=1#h`) ; au rechargement, 0 `rejoindre` de plus, 1 reprise.
- **Avant (exécuté)** : `ECHEC P5c lien vers RNMQS9 avec une partie en cours dans EZSWNU : « Invitation au salon
  RNMQS9 » / « Connexion au serveur… » ["Revenir à la machine"] ; envoyés avant réponse : 1 rejoindre, 1 reprendre` —
  le lien partait sans rien demander et rendait aussitôt l'ancienne place.
- **Changé** :
  - Place mémorisée dans un autre salon que celui du lien : panneau « Une partie est en cours » (« Vous jouez dans le
    salon Y. Suivre l'invitation au salon Z vous fera quitter cette partie : votre place y sera rendue. ») avec
    « Rejoindre Z » et « Reprendre ma partie ». Rien ne part avant la réponse.
  - Refus du lien, en clair (`refusInvitation`) : inconnu/expiré « Le salon Z n'existe plus : la partie est terminée ou
    le lien a expiré. » ; complet « Le salon Z est complet : deux joueurs y sont déjà. » ; autre jeu « Ce lien mène à un
    autre jeu, pas à la bataille navale. » suivi du message du serveur (qui nomme le jeu).
  - Inchangé : un lien refusé alors qu'une partie est en cours la fait reprendre.
- **Mesuré** : 11 contrôles passent ; « Reprendre ma partie » : 1 reprise, 0 rejoindre ; « Rejoindre Z » : 1 rejoindre,
  1 `quitter` pour l'ancienne place, qui est libre côté serveur.
- **Banc existant adapté** : `revue5-l5.js` codait l'ancienne règle (« le lien l'emporte ») : L5j et L5k cliquent
  désormais « Rejoindre … » ; L5i accepte le nouveau texte (« n'existe plus ») en plus de « Aucun salon ». Il passe
  (12 contrôles) contre le vrai serveur de cette copie.
- **Décision prise seul** : toute place mémorisée compte comme « partie en cours », même un salon où l'on attend encore
  l'adversaire (la page ne sait pas, avant de reprendre, où en est le salon).

## Point 7 de l'arbitrage — tir en deux temps au doigt seulement (confirmé, aucun changement de code)

Banc : `arbitrages-p6.js` (port 3913 ; nommé d'après l'ordre de ma consigne, où c'est le 6ᵉ point). Ajoute le
**stylet**, que B6 ne couvrait pas : événements `Input.dispatchMouseEvent` de Chromium avec `pointerType: 'pen'`
(émulation, pas un vrai stylet ni un vrai écran tactile).

- **Exécuté, passe sur le code tel quel** : souris (`pointerType` « mouse ») un clic = un tir ; stylet (« pen ») un appui
  = un tir ; clavier (flèche puis Entrée) un geste = un tir ; doigt (« touch ») premier toucher = visée, 0 tir, second
  toucher = tir. En ligne contre le serveur simulé : stylet 1 coup (numéro 0) au premier appui ; doigt 0 coup au premier
  toucher, 1 au second ; souris 1 coup.
- **Sensibilité du banc (mutation)** : avec `type !== 'mouse'` au lieu de `type === 'touch'`, `ECHEC P6b stylet
  (pointerType ["pen"]) : un appui, tirs [12]` et `ECHEC P6e en ligne, stylet : un appui, coups envoyés []`.
- **Changé** : rien dans la page — le code de la revue 6 (B6) applique déjà l'arbitrage.

## `TROP_DE_TENTATIVES` avec `attente`

Banc : `arbitrages-trop.js` (port 3913), serveur simulé du protocole 2 réglé pour refuser tout `rejoindre`.

- **Avant (exécuté)** : `ECHEC TRa code saisi, attente 12 400 ms : « Jouer à distance » / « Trop de codes essayés depuis
  ce réseau. »` (l'attente était ignorée) ; `ECHEC TRd lien d’invitation, attente 3 000 ms : « Trop de codes essayés
  depuis ce réseau. »` ; `ECHEC TRc le code saisi reste dans le champ pour un essai à la main : «  »`.
- **Changé** : `texteRefus()` : `TROP_DE_TENTATIVES` avec un `attente` numérique → « Trop d’essais, réessayez dans N s. »
  (N = attente arrondie à la seconde supérieure, au moins 1), à l'écran et dans l'annonce, pour une saisie comme pour un
  lien. Sans `attente` (vieux serveur), le message du serveur. Aucun nouvel essai automatique (il n'y en avait pas ; le
  banc le vérifie avec `visibilitychange` + `online`). L'accueil réaffiché après un refus garde le code tapé, pour que
  le joueur réessaie d'un geste.
- **Mesuré** : 12 400 ms → « 13 s » ; 3 000 ms → « 3 s » ; 1 seul `rejoindre` en 4 s dans chaque cas.
- **Décision prise seul** : garder le code tapé dans le champ (sans cela, « réessayez dans N s » obligeait à le retaper).
  Pas de compte à rebours ni de bouton grisé : la consigne demande le message, et le serveur reste juge.

## Reprise refusée : `REPRISE_IMPOSSIBLE` (protocole 2)

Trouvé en écrivant les bancs : au protocole 2, toute reprise refusée répond `REPRISE_IMPOSSIBLE` ; la page ne
connaissait que `SALON_EXPIRE`, `SALON_INCONNU`, `JETON_INVALIDE`, `JEU_INCOMPATIBLE`. Banc : `arbitrages-reprise.js`.

- **Avant (exécuté)** : `ECHEC RPa au chargement : « Jouer à distance » / « Cette partie n’est plus disponible. »,
  mode ligne, place PARTI2` ; `ECHEC RPb rechargement suivant : 1 reprise tentée` — la place morte n'était jamais
  oubliée : chaque ouverture de la page retentait la reprise et restait sur l'accueil à distance ;
  `ECHEC RPc reprise refusée en cours de jeu : … place R39G3Y`.
- **Changé** : `REPRISE_IMPOSSIBLE` rejoint la liste des refus qui font oublier la place (au chargement : retour au jeu
  local enregistré, en le disant).
- **Mesuré** : au chargement, « La partie à distance n’a pas pu être reprise » / « Cette partie n’est plus disponible.
  Vous revenez au jeu contre la machine. », place oubliée ; rechargement suivant : 0 reprise tentée.

## Recette finale et bancs existants

**Exécuté** à la tête de la branche, contre le vrai serveur de cette copie (`7749f73`, protocole 1) sur le port 3911,
et contre le serveur simulé pour les bancs `arbitrages-*` :

| Banc | Contrôles | Résultat |
|---|---|---|
| `arbitrages-q1.js` | 11 | passe |
| `arbitrages-p1.js` | 15 (+ 8 lignes « info ») | passe |
| `arbitrages-p2.js` | 9 | passe |
| `arbitrages-p3.js` | 8 | passe |
| `arbitrages-p5.js` | 11 | passe |
| `arbitrages-p6.js` | 8 | passe |
| `arbitrages-trop.js` | 5 | passe |
| `arbitrages-reprise.js` | 4 | passe |
| `jeu.js` | 10 | passe |
| `serveur.js` | 18 | passe |
| `en-ligne.js` | 13 | passe |
| `revue5.js` | 15 bancs, 159 | passe (après adaptation de L3f, voir ci-dessous) |

**Bancs existants adaptés aux décisions** (ils codaient l'ancienne règle) :
- `revue5-l3.js` L3f : `ECHEC L3f page redevenue visible, serveur hors d’atteinte : 3 essais en 10.6 s (attendu :
  3 essais, 12 s)` — la fenêtre 11,5–14,5 s supposait des délais fixes ; elle devient 8,5–16,5 s (9 à 15 s attendus).
  Repassé deux fois : 14,7 s puis 13,8 s.
- `revue5-l5.js` L5i, L5j, L5k (point 5), `revue5-l7.js` L7a (Q1), `revue5-l2.js` L2f (accepte « plus disponible »,
  texte de `REPRISE_IMPOSSIBLE`, en plus de « n’existe plus »).

**Échecs attendus contre le serveur du protocole 2 (lu, non exécuté : ce serveur n'est pas dans cette copie)** :
- `serveur.js` (bataille) : client WebSocket brut, ses `creer`/`rejoindre` ne portent pas `protocole` → `MISE_A_JOUR`
  dès le premier message, tout le banc tombe ; ses tirs ne portent pas `numero` → `PERIME`. À réécrire côté serveur.
- `revue5-l6.js` L6b : attend le texte « Aucun salon » du refus `SALON_INCONNU` ; échoue si le nouveau serveur change ce
  texte (inconnu ici).
- Toute vérification de longueur de code à 4 : il n'en reste pas dans `bataille/` (L7a accepte 4 à 6).
- `revue5-b*`/`revue5-l*`, `en-ligne.js`, `jeu.js` : la page envoie déjà `protocole: 2` et `numero` ; aucun autre échec
  attendu à la lecture. Les cas où deux connexions tiennent la même place (L1, `rendrePlace`) recevront 4001 au lieu
  de 1000 : la connexion visée y est déjà détachée ou coupée, sans effet attendu.
- `jeux-qualite/tests/outils/banc-ligne.js` (morpion, P4, hors de ma part) simule des messages `protocole: 1`.

## Ce qui n'est pas fait

- Rien n'est vérifié contre le vrai serveur du protocole 2 : seulement contre ma simulation de `commun.md`.
- Aucun essai sur appareil réel, Safari ou Firefox ; stylet et doigt émulés dans Chromium.
- Contre un serveur ancien (fermeture 1000), deux onglets peuvent encore s'expulser au retour au premier plan.
- Un onglet remplacé (4001) qui suit un lien d'invitation vers un autre salon : `rendrePlace` de l'ancienne place
  ferait à son tour 4001 dans l'onglet qui la tient ; cas non éprouvé.
- Les points restés ouverts au compte rendu 6 pour la bataille (brouillon non gardé au rechargement, place non rendue
  sans réseau, focus après R) ne sont pas dans cette consigne.
