# Lot 7 — jeu en groupe : plan technique

Plan seulement : rien n'est implémenté. **Ordre retenu le 2026-12-27** (remplace
celui de Q10) : 7A awalé à distance, 7B spectateurs, 7C memory à distance de 2 à
4 joueurs, 7D dames à distance, **7E échecs à distance**, 7F courses. Préalable
commun : 7.0 (places 1..n, protocole 3). Le démarrage du lot 7 reste soumis au GO
du propriétaire. Contraintes inchangées : Node natif, aucune dépendance, un
fichier HTML par jeu, ES5 dans les pages, protocole numéroté.

## 0. Ce qui, dans le serveur d'aujourd'hui, suppose deux joueurs

Relevé dans `jeux-serveur/serveur.js` (tête de branche) :

| Endroit | Hypothèse « deux » |
|---|---|
| `JEUX.<jeu>.joueurs: 2` | le seul paramètre déjà général |
| `jouer()` des trois jeux : `etat.trait = 3 - joueur` | le tour passe « à l'autre » |
| `enregistrerFin` : `fini === 3` veut dire nulle, `score[fini]++`, `ouvreur = 3 - fini` | `fini` code à la fois le vainqueur (1, 2) et la nulle (3) |
| `vueSalon` : `joueurs: [1, 2].map(...)` | la liste des places est écrite en dur |
| `quitter` : `adverse = joueurDe(s, 3 - place)`, forfait `fini = 3 - place` | le forfait donne la manche à « l'autre » |
| `rejoindre` : `place = joueurDe(salon, 1) ? 2 : 1` | la première place libre parmi deux |
| `bataille.vue(etat, pour)` : `adverse = 3 - pour` | l'adversaire est unique |
| sauvegarde : `place !== 1 && place !== 2` refusé | contrôle de forme à élargir |

Dix-neuf lectures de `trait`, toutes dans les règles des jeux ou dans `vueSalon`.

## 1. Places 1..n (préalable commun)

**Modèle.** Une salle a `places` (2 à 4 selon le jeu et l'option choisie à la
création) ; les joueurs gardent un numéro de place stable de 1 à `places`.

- `JEUX.<jeu>` déclare `joueurs: { min, max }` (aujourd'hui `{2, 2}`) ; `creer`
  accepte `options.places` dans cet intervalle, 2 par défaut.
- Fonction commune `suivant(etat, place)` : la prochaine place occupée et non
  éliminée, dans l'ordre circulaire. Remplace tous les `3 - joueur` des règles.
- **Fin de manche** : `fini` cesse de coder la nulle. Nouvelle forme
  `fin: { gagnants: [places], nulle: bool }` dans l'état ; le score devient un
  objet `{ [place]: n, nulles: n }`. `enregistrerFin` et l'ouvreur suivent
  (ouvreur = suivant de l'ouvreur précédent, pas « le perdant »).
- **Départ** : à deux, forfait comme aujourd'hui. À trois ou plus, le partant
  est retiré de la rotation et la manche continue si au moins deux restent ;
  sa place se libère pour un remplaçant à la manche suivante seulement.
- **Compatibilité** : les trois jeux actuels restent à 2 et gardent leur
  comportement ; leurs bancs (morpion, P4, bataille, serveur) servent de
  non-régression. La sauvegarde monte de version (`VERSION_SAUVEGARDE = 2`) ;
  une sauvegarde de version 1 est convertie à la relecture (score {1,2,nulles},
  `fini` → `fin`), puisque les salons de deux joueurs ont la même forme.
- **Protocole 3** : `etat.joueurs` devient la liste des places réelles ; une page
  au protocole 2 reçoit `MISE_A_JOUR` comme prévu au point 1 de la revue.

**Bancs** : rotation à 3 et 4 avec départs à chaque position ; score et ouvreur
sur dix manches ; conversion d'une sauvegarde v1 ; les quatre bancs serveur
existants inchangés.

## 2. Awalé à distance (premier jeu)

- Règles déjà écrites dans `awale/index.html` ; elles sont portées dans
  `JEUX.awale` (≈ 120 lignes : semis, prise, famine, fin par blocage, limite
  de 60 coups sans prise — mêmes choix de règle que la page).
- **Banc comparatif page/serveur** (exigé aussi pour les dames, Q7) : un script
  charge les règles de la page dans Node (extraction du bloc moteur entre deux
  repères, ou exécution de la page dans Chromium et appel du crochet
  `window.__awale`), joue des milliers de parties aléatoires à graines fixes et
  compare, coup par coup, coups légaux, état et fin. **Première divergence =
  échec**, avec la position et la suite de coups pour la rejouer. Ce banc entre
  dans `tests/tout.js`, donc dans la recette.
- Côté page : le bloc de connexion du morpion (protocole 2, intention,
  reprise, 4001, `numero`, lien d'invitation), porté comme pour la bataille.

## 3. Spectateurs (7B)

**Première version limitée aux jeux à information publique déjà validés**
(morpion, Puissance 4, puis awalé quand 7A sera validé). La bataille et le
memory (information cachée) n'auront de spectateurs qu'après une version
dédiée et son banc de non-fuite (vue 0 ci-dessous).

- Une salle reçoit `spectateurs: [{ jeton, nom, conn }]`, plafonnée (par ex. 20,
  réglable). Message `regarder { code, jeu }` : place de spectateur, jeton de
  reprise propre, aucune place de joueur consommée. Un spectateur ne peut ni
  `coup`, ni `nouvelle` : refus `SPECTATEUR`.
- **Vue** : `vueSalon(salon, 0)` — le 0 veut dire « personne ». Chaque jeu à
  information cachée fournit `vue(etat, 0)` ; pour la bataille : tirs et
  navires coulés des deux côtés, **aucune case de flotte non touchée**. Banc :
  pour chaque état d'une partie complète, la vue 0 ne contient aucune case de
  flotte absente des tirs.
- **Seaux à jetons** : `regarder` avec un code faux consomme un jeton comme
  `rejoindre` (sinon il deviendrait l'oracle de balayage).
- **Coût** : chaque `diffuser` envoie un état de plus par spectateur ; le banc de
  charge mesure 20 spectateurs × 100 salons.
- Page : un mode « Regarder » dans le panneau à distance, plateau en lecture
  seule, liste des présents.

## 4. Memory à distance, 2 à 4 joueurs (information cachée)

- **Le paquet reste au serveur.** L'état serveur : `cartes` (valeurs mélangées
  par `crypto.randomInt`), `visibles` (indices retournés et trouvés), `trait`,
  `scores`.
- **Vue par joueur** : les valeurs des seules cartes face visible (trouvées, ou
  retournées dans le tour en cours) ; jamais le tableau complet. Banc : à chaque
  message envoyé à chaque place et aux spectateurs, aucune valeur de carte
  cachée (même test que la vue de la bataille).
- **Tour** : `coup` = indice de carte ; deux cartes retournées ; paire → même
  joueur rejoue ; sinon les deux cartes restent visibles un délai **décidé par
  le serveur** (par ex. 1,2 s, horodaté dans l'état) puis se retournent et le
  trait passe au `suivant`. Les coups pendant ce délai sont refusés
  (`ATTENTE`), ce qui évite que la vitesse du réseau arbitre la règle (même
  classe de défaut que « l'animation qui arbitre la règle »).
- Fin : toutes les paires trouvées ; gagnants = meilleur score (égalité
  possible à plusieurs : `fin.gagnants` de la section 1).
- Départ d'un joueur à 3 ou 4 : ses paires restent comptées, il sort de la
  rotation.

## 5. Dames à distance (Q7)

- Règles portées depuis `dames/index.html` (≈ 250 lignes : prise obligatoire,
  rafle majoritaire, dames volantes, coup turc, nulles par répétition et
  finales). **Banc comparatif page/serveur** de la section 2, plus les perft
  1 à 6 rejoués côté serveur sur les nombres publiés.
- Un coup se transmet comme la suite des cases de la rafle ; le serveur vérifie
  qu'elle figure dans ses coups légaux (pas de reconstruction côté serveur
  d'une rafle ambiguë).
- Durée d'un calcul de coups légaux côté serveur mesurée sur les positions les
  plus chargées du corpus de référence (le fil principal du serveur ne doit pas
  être tenu plus de quelques millisecondes).

## 5 bis. Échecs à distance (7E)

- **Condition préalable** : revue indépendante du moteur (paquet de revue des
  échecs, `tests/echecs/RAPPORT.md`) close sans défaut bloquant.
- Règles portées depuis `echecs/index.html` côté serveur ; **banc comparatif
  page/serveur** (section 2) ; perft 1 à 5 de la position initiale et des
  positions de référence rejoués côté serveur.
- Coup transmis en notation de cases (origine, arrivée, promotion) ; le
  serveur vérifie qu'il figure dans ses coups légaux, détecte mat, pat,
  répétition, 50 coups, matériel insuffisant, et reste seul arbitre des fins.
- Pas de pendule à distance dans la première version (le serveur n'arbitre
  aucun chronomètre, cf. C4-14).
- Coût du calcul des coups légaux côté serveur mesuré (quelques millisecondes
  au plus par coup sur le fil principal).

## 6. Courses (mots mêlés, taquin, solitaire) (7F)

- Pas de tour : tous jouent la même grille en même temps. Le serveur tire la
  graine et la diffuse ; chaque page génère la même grille à partir de la
  graine (générateurs déjà déterministes à graine pour mots et taquin ; à
  vérifier pour le solitaire, dont le plateau est fixe).
- Les pages envoient leurs coups ; **le serveur rejoue chaque coup** sur sa
  copie (moteurs portés comme pour l'awalé, banc comparatif identique) et
  arrête le chrono à la dernière pièce valide. Classement au temps serveur :
  le chrono de la page n'est jamais cru.
- Départ en cours : la course continue pour les autres.

## 7. Ordre de réalisation et estimation de taille

| Étape | Contenu | Taille estimée |
|---|---|---|
| 7.0 | places 1..n, `fin.gagnants`, sauvegarde v2, protocole 3, non-régression des trois jeux | serveur ≈ 150 lignes changées |
| 7A | awalé à distance + banc comparatif | serveur ≈ 150, page ≈ 400 (bloc connexion) |
| 7B | spectateurs (jeux à information publique validés) | serveur ≈ 100, pages ≈ 80 chacune |
| 7C | memory 2–4 joueurs | serveur ≈ 150, page ≈ 450 |
| 7D | dames à distance + banc comparatif | serveur ≈ 300, page ≈ 400 |
| 7E | échecs à distance + banc comparatif (après la revue du moteur) | serveur ≈ 350, page ≈ 400 |
| 7F | courses | serveur ≈ 250, trois pages ≈ 300 chacune |

Le bloc de connexion est maintenant copié dans trois pages (morpion, P4,
bataille) et le serait dans six. Puisqu'il faut un fichier HTML par jeu, il
restera copié ; un banc commun qui vérifie que les six copies sont identiques
entre deux repères (`/* CONNEXION-DEBUT */ … /* CONNEXION-FIN */`) évite
qu'elles divergent.

## 8. Décisions du propriétaire (2026-12-11)

1. **Spectateurs** : 20 au plus par salle ; tout porteur du code peut regarder,
   sans code distinct. (Le plafond borne le coût de diffusion : chaque coup
   part vers chaque spectateur ; 20 × 2 000 salles au pire reste dans les
   mesures de charge.)
2. **Memory à 3 ou 4** : un joueur qui part garde ses paires au score ; il sort
   de la rotation.
3. **Courses** (mots mêlés, taquin, solitaire) : pas d'arrivée en cours de
   course ; un retardataire regarde, puis joue la course suivante (décidé).
