# Arbitrages Q1 à Q10 — part serveur et déploiement

Tenu au fil de l'eau, une section par point, commitée avec le point.
Départ : `7749f73`. Fichiers touchés : `jeux-serveur/serveur.js`,
`jeux-serveur/deploy-jeux.sh`, `jeux-serveur/nginx-jeux.conf`, et les bancs de
`jeux-qualite/tests/serveur/` et `jeux-qualite/tests/deploiement/`.

Outil commun : `tests/serveur/ws2.js` enveloppe `tests/outils/ws.js` (non
modifié) pour que `creer`, `rejoindre` et `reprendre` partent avec
`protocole: 2`, et regroupe lancement de serveur, attente de message, `GET`.
Les bancs serveur existants l'utilisent désormais. Ports : 3941 à 3949
(`lot-c` 3942/3943, `reseau-partage` 3944, `redemarrage` 3945 ; ils étaient
sur 3891-3899). Les bancs qui demandent un serveur déjà lancé
(`salons.js`, `bataille-depart.js`) ont été joués contre une instance sur 3949.

## 1. Q1 — codes à six caractères, protocole 2

**Avant.** Codes de 4 signes tirés par `randomBytes(4)` modulo 32 (sans biais,
256 étant multiple de 32, mais pas la fonction demandée). `PROTOCOLE = 1`, aucun
contrôle du protocole annoncé par la page.

**Banc** `serveur/q1-protocole.js` (14 contrôles). Sur `7749f73` : 10 échecs,
dont « 200 salons créés : codes de 6 caractères … (0/200, ex. ZG5R SE6V BE7T) »
et « creer sans protocole : refus MISE_A_JOUR (KMNK) » — le salon était créé.

**Changé.**
- `codeNeuf` : 6 signes, chacun `ALPHABET[crypto.randomInt(32)]`.
- `PROTOCOLE = 2`. `creer`, `rejoindre`, `reprendre` sans `protocole` numérique
  `>= 2` (absent, `1`, `"2"` en chaîne) : `{type:'erreur', code:'MISE_A_JOUR',
  message:'Le jeu a été mis à jour : rechargez la page pour continuer.'}`
  **avant tout autre examen** (même avant « déjà dans un salon ») : rien créé,
  aucun code regardé, aucun essai compté (mesuré : 30 refus puis 20 codes faux
  du même réseau, les 20 examinés).
- Codes à 4 signes : toujours acceptés (un code n'est qu'une clé de la table ;
  la relecture accepte 4 à 8 signes). Mesuré : un salon `K7MP` repris d'une
  sauvegarde du protocole 1 se reprend par jeton et se rejoint (en minuscules).
- **Sauvegarde et protocole** (décision prise seul) : l'ancienne relecture
  exigeait `protocole === PROTOCOLE` dans le fichier ; passer à 2 aurait jeté
  au déploiement toutes les parties écrites par l'ancien serveur, et un retour
  arrière aurait jeté celles du nouveau. La forme d'un salon n'a pas changé :
  le fichier reste marqué `protocole: 1` à l'écriture, et la relecture
  accepte 1 ou 2. Seule `VERSION_SAUVEGARDE` (inchangée, 1) dit la forme.

**Bancs existants** : `lot-c`, `salons`, `mise-en-ligne`, `bataille-depart`,
`reseau-partage`, `redemarrage`, `deploiement/deploy` passent (protocole 2
envoyé via `ws2.js` ; `lot-c` attend désormais `protocole === 2`).

**Reste.** Les bancs des pages en ligne (morpion, P4, bataille) échouent tant que
les pages n'envoient pas `protocole: 2` : attendu, non modifiés ici.
