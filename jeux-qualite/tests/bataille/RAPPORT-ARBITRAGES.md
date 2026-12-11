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
