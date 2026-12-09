# Brief de revue n° 5 — plateforme de jeux web

À coller **avant** le fichier à relire. **Un fichier par conversation** : ils
pèsent de 26 000 à 85 000 octets, les coller ensemble dégrade la lecture.

Ce brief remplace le n° 4. Il tient compte des deux retours reçus sur celui-ci
(ChatGPT et Gemini) : le lot solitaire a été traité avant toute nouvelle revue,
la méthode a été corrigée, et chaque affirmation renvoie à un banc que vous
pouvez relancer.

---

## 1. Le projet

Dix jeux web autonomes, une page d'accueil et un serveur multijoueur, sans
aucune dépendance. Chaque jeu est **un seul fichier HTML** (style, balisage,
moteur). Le serveur est du Node.js natif, WebSocket écrit à la main (RFC 6455).

| Fichier | Lignes | Octets | Contenu | Déjà relu par un tiers |
|---|---|---|---|---|
| `jeux-serveur/serveur.js` | 1 155 | 47 094 | serveur WebSocket + HTTP, 3 jeux arbitrés | 3 vagues + contre-revue |
| `site/index.html` | 938 | 41 089 | page d’accueil « La Récré » | vague 2 |
| `solitaire/index.html` | 2 278 | 85 115 | solitaire, 5 plateaux, 3 modes | vagues 1 et 3 |
| `morpion/index.html` | 1 861 | 73 466 | morpion 3×3 et 11×11, machine, à distance | vagues 2 et 3 |
| `puissance4/index.html` | 1 859 | 70 774 | Puissance 4, 3 grilles, machine, à distance | vagues 2 et 3 |
| `taupes/index.html` | 1 905 | 75 661 | jeu de réflexion à terrain destructible | vagues 2 et 3 |
| `bataille/index.html` | 1 844 | 72 996 | bataille navale, machine, duo, à distance | **jamais** |
| `dames/index.html` | 1 188 | 54 328 | dames internationales 10×10, machine | **jamais** |
| `awale/index.html` | 920 | 40 833 | awalé, machine | **jamais** |
| `mots/index.html` | 833 | 38 073 | mots mêlés, 6 thèmes | **jamais** |
| `memory/index.html` | 698 | 31 341 | memory, 1 à 4 joueurs | **jamais** |
| `taquin/index.html` | 673 | 26 382 | taquin 3×3, 4×4, 5×5 | **jamais** |

S'y ajoutent, par jeu, `manifest.webmanifest`, `sw.js` et `icon.svg` (courts,
à joindre au fichier du jeu si vous relisez la partie PWA), et pour le
déploiement `jeux-serveur/nginx-jeux.conf` et `deploy-jeux.sh`.

Dépôt `madou2801/abacus-monitoring`, branche
`claude/jeu-solitaire-octogonal-uarhvf`, version : la tête de la branche, qui
contient ce brief.

**Ordre de lecture conseillé**, du plus risqué au moins risqué : `bataille`
avec la partie `bataille` de `serveur.js` ; `serveur.js` ; `morpion` et
`puissance4` (réécriture récente de toute la connexion à distance) ; `dames` ;
`solitaire` ; `taupes` ; `awale` ; puis les trois petits.

## 2. Contraintes non négociables

Un constat qui propose d'en sortir sera écarté.

- Aucune dépendance de production, aucun framework, aucun moteur de jeu, aucun
  `npm install`, aucun TypeScript, aucune étape de build.
- Un seul fichier HTML par jeu. JavaScript ES5 côté navigateur.
- Node.js natif côté serveur : ni `ws` ni Express.
- Identité graphique, thèmes clair et sombre, commentaires et interfaces en
  français, fonctions PWA : conservés.
- Les repères `<!--ARTIFACT-START-->` et `<!--ARTIFACT-END-->` restent.
- Les bancs d'essai, eux, peuvent utiliser Playwright : ils vivent dans
  `jeux-qualite/tests/` et ne sont ni servis ni déployés.

## 3. Méthode

**Ne reproduisez pas les constats devenus obsolètes. En revanche, vérifiez
librement les corrections existantes, leurs effets secondaires, leur couverture
et leur résistance aux scénarios limites.** Une correction déclarée n'est pas
une correction validée : c'est précisément ce que je vous demande d'attaquer.

Distinguez dans chaque constat :

| Statut | Sens |
|---|---|
| bug confirmé | vous l'avez établi à la lecture, avec le chemin d'exécution |
| bug reproduit | vous l'avez fait apparaître par exécution |
| correction contestée | une correction existante ne tient pas, avec le scénario |
| risque résiduel | pas un bug démontré, une fragilité à surveiller |
| arbitrage produit | une règle de jeu ou un choix de déploiement, pas une correction |

Et aussi :

- Ne présentez jamais un raisonnement comme une mesure. La dernière revue a
  « simulé » une fenêtre de difficulté avec une vitesse supposée de 30 px/s :
  la vitesse réelle a depuis été mesurée, et la fenêtre fait 8 px, pas 5.
- Donnez un scénario minimal et concret : réglages, suite de coups, instants.
- Un constat marqué « à confirmer » vaut mieux qu'une affirmation fausse.
- Pas de note sur dix, pas de remarque de style ou de nommage, pas de
  réécriture générale : l'architecture tient.

**Le registre.** `jeux-qualite/REGISTRE-ANOMALIES.md` tient les 219 constats
des quatre vagues, un par ligne, avec statut, commit et test. Si vous retrouvez
un défaut, citez son identifiant. Un lot entier (solitaire J01–J18) avait été
oublié faute de ce suivi ; le registre existe pour que cela ne se reproduise
pas. Il liste aussi 32 constats anciens **sans verdict retrouvé** : c'est un
bon point de départ.

**Les bancs.** `node jeux-qualite/tests/tout.js` lance les bancs courants ;
`jeux-qualite/README.md` dit ce que chacun établit. Ce qu'un banc ne prouve
pas : il ne pilote que Chromium (ni Firefox ni Safari), le téléphone est émulé,
et les temps dépendent de la machine d'essai.

## 4. Ce qui a changé depuis le brief n° 4, fichier par fichier

Pour chaque fichier : ce qui est **établi par un banc**, puis ce dont je doute
et que je vous demande d'attaquer.

### `solitaire/index.html` — le lot J01–J18, traité

Les dix-huit constats de la revue n° 3 ont d'abord été **reproduits** sur
l'ancienne version (19 lignes en échec du banc), puis corrigés. Quatre causes :
pas de raison de fin (`finRaison` : bloqué, gagné, temps, passé), pas de phase
de défi (`defi.phase` : réglage, attente, jeu, transition, classement), règles
modifiables en cours de partie (changer diagonales ou rythme ouvre désormais une
nouvelle partie), glisser sans annulation centrale (`cancelDrag`). La sauvegarde
n'est reprise que si elle se **rejoue** coup par coup depuis le plateau initial.
Le chronomètre mesure l'horloge. Les objectifs des cinq plateaux sont prouvés :
une suite rejouée pour chacun des neuf réglages, minimum exact par énumération
pour les petits plateaux, parité pour l'octogone.

Bancs : `solitaire/lot-j.js` (24 contrôles), `solitaire/objectifs.js` (13).

À attaquer :
1. **Les phases du défi** : existe-t-il un chemin (panneau fermé au clavier,
   double clic sur « Commencer », changement de mode pendant le classement,
   « Rejouer ») qui laisse `defi.phase` et l'écran en désaccord ?
2. **La reprise du compte à rebours après rechargement** : onglet chargé en
   arrière-plan, sauvegarde écrite pendant la pause de visibilité, rythme
   changé entre deux sessions.
3. **`checkEnd` remet `finished` à faux** quand des coups existent. Est-ce
   atteignable dans un état où cela ne devrait pas l'être ?
4. **Règle tranchée sans vous** : au contre-la-montre et en défi, « Annuler »
   relance le compte à rebours ; en partie libre il attend le prochain saut.
5. **Multitactile** : un second doigt est ignoré tant que le premier glisse.
   Et si le premier est relâché hors de la fenêtre ?
6. La preuve de l'octogone repose sur un invariant de parité **que j'ai
   programmé moi-même** dans le banc : vérifiez-le.

### `jeux-serveur/serveur.js`

- **Défaut trouvé à la lecture** : derrière nginx toutes les connexions
  arrivaient de `127.0.0.1`, donc les plafonds « par IP » s'appliquaient au site
  entier. Le serveur lit maintenant `X-Real-IP`, **seulement** si la connexion
  vient d'un mandataire déclaré (`JEUX_PROXYS`).
- Plafonds par réseau calibrés pour les adresses partagées : 60 salons, 100
  connexions, 120 codes refusés par dix minutes (puis refus de rejoindre, la
  création restant possible), 20 par connexion. Un succès ne remet plus rien à
  zéro. Tous réglables par variable d'environnement. En IPv6, compte par /64.
- Exception non rattrapée : journal, fermeture 1012 pour tous, arrêt, relance
  par PM2. Plus d'exécution continuée sur un état incertain.
- Rétention bornée en durée : message fragmenté ou trame jamais finis (15 s),
  connexion sans salon (15 min), plus de 200 messages en dix secondes.
- `Origin` vérifiée, méthodes autres que GET et HEAD refusées, longueur de
  trame non minimale refusée, motif de fermeture mal encodé refusé.
- Numéro de protocole et numéro de manche dans les messages ; un coup portant
  le numéro d'une autre manche est refusé (`PERIME`).

Bancs : `serveur/lot-c.js` (14 contrôles), `serveur/salons.js` (11).

À attaquer :
1. **`ipClient`** : peut-on se faire attribuer l'adresse d'un autre ? Que se
   passe-t-il si nginx n'écrase pas `X-Real-IP`, ou derrière deux mandataires ?
2. **Le blocage par réseau est-il lui-même une arme ?** 120 codes faux
   depuis une école empêchent toute l'école de rejoindre pendant dix minutes.
3. **`cleReseau`** en IPv6 : adresses abrégées, IPv4 enchâssée, zone.
4. **L'arrêt contrôlé** : un attaquant peut-il provoquer une exception non
   rattrapée et faire redémarrer le serveur en boucle ? Chaque redémarrage
   efface tous les salons.
5. **Le contrôle d'`Origin`** compare à l'en-tête `Host` : contournable ?
6. Le compteur de connexions par réseau peut-il se désynchroniser du registre
   (fermetures concurrentes, `menageRegistre` appelé deux fois) ?
7. Les codes de salon font toujours **quatre caractères** (question Q1, section 6).

### `morpion/index.html` et `puissance4/index.html`

- **Puissance 4, bornes alpha-bêta** : le `negamax` coupe sur `alpha >= beta`,
  égalité comprise ; dès qu'un gain forcé était trouvé, toutes les autres
  colonnes revenaient « à égalité », coups perdants compris. Contre un minimax
  sans élagage, l'ensemble des coups tirables différait sur 76 positions sur 120
  au niveau moyen. Corrigé (`racine`, `meilleurs`) : 580 ensembles sur 580
  identiques à la référence. Tournoi ancienne contre nouvelle, 60 parties :
  85,8 % au niveau moyen, 85,8 % au difficile, 97,5 % à l'expert. **Les
  niveaux moyen et difficile sont donc nettement plus durs qu'avant.**
- **Morpion** : le même défaut a été cherché et **non reproduit**.
- **Morpion 11×11, niveau fort** : approfondissement itératif sous budget de
  250 ms. Latence médiane 262 → 66 ms, 95e centile 437 → 115 ms, maximum
  520 → 254 ms. Le fil principal reste bloqué pendant le calcul.
- **Connexion à distance réécrite** : la file `enAttente` est remplacée par une
  intention unique par connexion. Corrigés : trois « creer » pour trois clics,
  demande partie après un retour au jeu local, coupure non annoncée après un
  départ volontaire, socket qui ne s'ouvre jamais, grille et score du salon
  restés dans la partie locale.
- Ouvreur : après une manche gagnée, un rechargement rouvrait avec le mauvais
  ouvreur. Chronomètre : page cachée pendant l'animation d'un coup, la manche
  était perdue au retour.
- **Antisymétrie de l'évaluation : mesurée, non changée.** L'écart existe
  (274 positions sur 300 au Puissance 4), mais aucune des variantes symétriques
  essayées n'a montré un gain hors du bruit des tournois.

Bancs : `morpion/tout.js`, `puissance4/tout.js` ; détail dans
`jeux-qualite/tests/RAPPORT-MORPION-P4.md`.

À attaquer :
1. **La nouvelle connexion** (`intention`, délai d'ouverture de 10 s) : c'est
   le code le plus récent et le moins éprouvé des deux fichiers.
2. **`racine` et son plancher `alpha − bruit − 1`** : la preuve porte sur des
   profondeurs où le minimax sans élagage est praticable. Tient-elle au-delà ?
3. Les tournois sont peu nombreux et les moteurs presque déterministes : les
   écarts entre graines vont de 45 % à 72 % au morpion fort. **Ils excluent
   une forte régression, pas une petite.**
4. **Accessibilité en partie et à distance** : jamais examinée (constats M24,
   R2-28, R2-33, R2-36, R2-37 du registre, sans verdict).
5. Quitter le mode à distance par le sélecteur en pleine partie n'envoie pas
   `quitter`.

### `taupes/index.html`

Les corrections de la perceuse, de la mineuse et de la bâtisseuse, dont le
brief n° 4 doutait, ont été attaquées par onze bancs (162 contrôles) : elles
tiennent. Cinq défauts voisins ont été trouvés et corrigés, dont deux sérieux :
sous un plafond bas la bâtisseuse montait la tête dans la roche et restait
coincée à vie ; une marche détruite sous ses pieds la laissait finir son
escalier dans le vide.

Détail et chiffres : `jeux-qualite/tests/taupes/RAPPORT.md`.

À attaquer :
1. **Le plafond arrête maintenant la bâtisseuse** : c'est un changement de
   règle d'un métier. Crée-t-il un cas où elle s'arrête à tort ?
2. **Niveau 3** : la solution connue atteint le quota sans marge, un décalage
   de 33 ms la fait perdre. Trouvez une solution robuste, ou dites que le
   niveau est mal réglé.
3. **Niveau 2** : mineuses et creuseuses en stock sont des pièges mortels.
4. Pendant les 110 ms du fondu de fermeture, la palette prend encore le focus.

### Les six jeux neufs

Jamais relus. Ce qui est établi par leurs bancs figure dans
`jeux-qualite/README.md`. Ce dont je doute :

- **`bataille`** : toute **fuite d'information** — un champ de la vue, un
  message d'erreur, un ordre de messages, la reprise après coupure pendant le
  placement, l'écran de passage de l'appareil en duo (le DOM cache-t-il
  vraiment tout ?).
- **`dames`** : la sélection d'une rafle quand plusieurs chemins partagent un
  préfixe ou repassent par la case de départ ; la règle des finales quand un
  pion est promu en cours de décompte ; la recherche sans table de
  transposition ; 550 ms de fil principal au niveau Expert.
- **`awale`** : la fin par blocage (chacun ramasse son camp) et la limite de
  60 coups sans prise sont **des choix de règle** — dites-le si vous les
  contestez, ce ne sont pas des bugs.
- **`mots`** : `caseAimantee` aux bords ; le mode « deux touchers » mêlé à un
  glissement ; un mot lisible partiellement ailleurs.
- **`memory`** : un toucher pendant le délai de fermeture de deux cartes.
- **`taquin`** : la formule de parité en 4×4 et 5×5 n'est vérifiée que par
  raisonnement ; seul le 3×3 l'est par énumération.

### Transversal

- **Service workers** : les onze partagent une origine, et chacun effaçait le
  cache de tous les autres en s'activant. Corrigé ; `pwa/hors-ligne.js`.
  À attaquer : la mise à jour d'un jeu installé pendant une partie en cours.
- **Contraste** du texte secondaire porté à 4,6:1 au moins dans les onze pages,
  mesuré dans les pages rendues. Les éléments dessinés dans les plateaux (SVG,
  canvas) n'ont pas été mesurés.

## 5. Les classes de défaut déjà trouvées — cherchez les mêmes ailleurs

- **L'animation qui arbitre la règle** : état enregistré d'un côté, résultat
  tranché à la fin d'une transition de l'autre.
- **Un contrôle fait au mauvais instant** : la bâtisseuse vérifiait son appui
  après avoir posé la marche qui la portait.
- **Une sonde qui lit ce qu'elle vient de détruire**, ou qui prend le bord du
  terrain pour de la roche.
- **Une borne prise pour une valeur exacte** (alpha-bêta).
- **Une ressource partagée traitée comme privée** : les caches des service
  workers, l'adresse IP derrière un mandataire.
- **Un compteur remis à zéro par un succès** que l'attaquant peut provoquer.
- **Une clé héritée d'`Object.prototype`** qui passe un test « la clé existe ».
- **Deux variables pour un même rôle**, qui divergent sur un chemin rare.
- **`opacity: 0` pris pour « retiré »**.
- **Une valeur bornée pour l'affichage réutilisée pour la détection.**

## 6. Sept questions fermées — une réponse nette, s'il vous plaît

Ce ne sont pas des bugs mais des décisions que le propriétaire doit prendre. Il
veut **votre recommandation**, pas un panorama.

**Format de réponse attendu, pour chaque question :**

> **Q3 — B.** Une phrase de justification. Le cas où je changerais d'avis.

Répondez au moins à celles qui portent sur le fichier que vous relisez (indiqué
entre crochets). Répondez aux autres seulement si vous avez un argument ; sinon
écrivez « sans avis ». Si aucune option ne vous convient, répondez « D » et
décrivez la vôtre en trois lignes au plus. Les chiffres donnés sont mesurés par
les bancs du dépôt, sauf mention contraire.

### Q1 — Longueur des codes de salon [`serveur.js`]

Un salon s'ouvre par un code que les deux joueurs se dictent. Alphabet de 32
caractères sans lettres ambiguës.

- Aujourd'hui : **4 caractères**, soit 1 048 576 codes.
- Garde-fous en place : 20 codes refusés par connexion, 120 par réseau sur dix
  minutes ; 2 000 salons au plus.
- À ce rythme, un seul réseau met environ 60 jours à balayer tout l'espace.
  Avec *K* salons ouverts en attente d'un second joueur, il en trouve un après
  1 048 576 / *K* essais en moyenne : 6 jours pour *K* = 10. Un attaquant qui
  dispose de *N* réseaux divise ces durées par *N*.
- Ce que gagne l'attaquant : la place libre d'un salon, donc gâcher une partie
  entre deux amis. Aucune donnée personnelle n'est en jeu.
- 6 caractères : 1 073 741 824 codes, soit 1 024 fois plus.

**A.** Rester à 4 caractères : les plafonds suffisent pour un site de jeux.
**B.** Passer à 6 caractères partout.
**C.** Passer à 5 caractères (33 554 432 codes, 32 fois plus).

### Q2 — Niveau 1 des Taupes, la fenêtre du pont [`taupes`]

C'est le premier niveau, celui qui apprend le jeu. Il faut donner le métier de
bâtisseuse à une taupe qui marche vers un fossé de 20 px.

- Fenêtre de réussite mesurée au pixel : **x de 192 à 199, soit 8 px**. La
  taupe marche à 30 px/s : la fenêtre dure **267 ms**. À 191, zéro sauvée.
- Sur un téléphone de 360 px de large, 8 px logiques font environ 5,5 px
  d'écran. Le jeu se fige pendant que le doigt vise.
- La bâtisseuse seule sauve 9 taupes sur 10, pour un quota de 7.
- Le joueur a trois passages : donnée à la 1re taupe elle sauve 9, à la 2e 8,
  à la 3e 7. Les passages sont espacés de 467 ms.
- Relancer une bâtisseuse arrivée en bout de stock élargit la fenêtre à 32 px
  (de 168 à 199), mais un débutant ne le sait pas.
- Trois ajustements simulés sur copie, le reste du niveau inchangé (pont
  toujours obligatoire, même durée, même quota) :

| Variante | Fenêtre simple | Avec relance | Aspect |
|---|---|---|---|
| actuel, fossé de 20 px | 8 px, 267 ms | 32 px | — |
| fossé réduit à 10 px | 18 px, 600 ms | 42 px | fossé deux fois plus étroit |
| fossé réduit à 12 px | 16 px, 533 ms | 40 px | fossé plus étroit |
| banquette de 12 px au bord, 6 px plus bas | 20 px, 667 ms | 44 px | fossé toujours large |

**A.** Ne rien changer : trois passages et la relance suffisent.
**B.** Ajouter la banquette (20 px).
**C.** Réduire le fossé à 10 ou 12 px.

### Q3 — Niveau 3 des Taupes, une solution sans marge [`taupes`]

- Quatorze taupes, quota de 10. La seule solution connue (bâtisseuse au pas
  238, relancée aux pas 282 et 326) en sauve exactement 10.
- Chaque attribution a été décalée seule de −6, −3, −1, +1, +3 et +6 pas
  (un pas = 33 ms) : **12 décalages sur 18 font tomber à 9**, y compris ±1 pas
  sur la première. Le niveau est alors perdu.
- Aucune solution plus robuste n'a été cherchée : c'est une lacune de l'essai,
  pas la preuve qu'il n'en existe pas.

**A.** Ne rien changer tant qu'une recherche de solution robuste n'a pas été
faite ; la demander.
**B.** Abaisser le quota à 9 : les 12 décalages qui échouent réussiraient.
**C.** Garder le quota, ralentir la cadence de sortie ou ajouter une taupe de
marge.

### Q4 — Une taupe qui passe sous la sortie est-elle sauvée ? [`taupes`]

- La sortie compte toute taupe qui traverse sa zone, sans vérifier qu'elle a
  le sol sous les pieds ni qu'elle marche : un tunnel creusé **sous** la sortie
  sauve les taupes qui y passent, une taupe en chute qui la traverse aussi.
- Aucun des trois niveaux n'exige ce raccourci. L'interdire durcirait les
  trois, d'une quantité non mesurée.

**A.** Laisser : c'est une astuce de joueur, dans l'esprit du genre.
**B.** Exiger que la taupe marche sur un sol solide au moment d'entrer.

### Q5 — Polices externes [les onze pages]

- Chaque page charge deux polices depuis Google Fonts : ce sont ses deux
  seules requêtes externes. Tout le reste est dans le fichier.
- Hors ligne, les jeux s'ouvrent et se jouent (vérifié), avec la police du
  système à la place : l'aspect change, rien ne casse.
- Les intégrer au fichier ajouterait de l'ordre de 100 à 200 Ko par page
  (estimation, non mesurée), pour des fichiers de 26 à 85 Ko aujourd'hui.

**A.** Garder Google Fonts.
**B.** Polices du système seulement : zéro requête externe, identité
graphique affaiblie.
**C.** Intégrer les polices dans chaque fichier.

### Q6 — Force du Puissance 4 après correction [`puissance4`]

- Un défaut faisait tirer la machine au sort parmi toutes les colonnes, coups
  perdants compris, dès qu'elle avait trouvé un gain forcé. Il est corrigé.
- Nouvelle machine contre ancienne, 60 parties par ligne, couleurs alternées :

| Niveau, grille | Score de la nouvelle |
|---|---|
| moyen, 7 × 6 | 85,8 % |
| difficile, 7 × 6 | 85,8 % |
| expert, 7 × 6 | 97,5 % |
| moyen, 6 × 5 | 76,7 % |
| moyen, 8 × 7 | 90,0 % |

- Réglages actuels : moyen, profondeur 4 et bruit 24 ; difficile, profondeur 6
  et bruit 6 ; expert, profondeur 8 sans bruit. Le « bruit » est l'écart de
  note en deçà duquel un coup reste tirable.
- Aucune mesure contre des joueurs humains n'existe. Le niveau facile, qui
  joue presque au hasard, n'a pas changé.

**A.** Garder : c'est l'ancienne machine qui était fausse, les niveaux font
enfin ce que leur nom annonce.
**B.** Garder difficile et expert, adoucir le moyen (bruit plus large ou
profondeur 3) pour qu'il reste une marche entre facile et difficile.
**C.** Ajouter un niveau intermédiaire entre facile et moyen.

### Q7 — Les Dames à distance [`dames`, `serveur.js`]

- Morpion, Puissance 4 et bataille navale se jouent à distance, arbitrés par
  le serveur. Les Dames se jouent à deux sur le même écran ou contre la
  machine.
- Il faudrait porter les règles côté serveur (prise obligatoire, rafle
  majoritaire, dames volantes, nulles : environ 250 lignes à tenir à
  l'identique en deux endroits) et la connexion côté page.
- Les règles de la page sont vérifiées contre les nombres publiés (perft 1 à
  6) et contre une implémentation de référence sur 40 422 positions.

**A.** Ne pas le faire : le jeu se suffit, et deux copies des règles sont un
risque de divergence.
**B.** Le faire, avec un banc qui compare serveur et page position par
position.

## 7. Ce qui n'a pas été fait

- Aucun essai sur Firefox, Safari, ni sur un téléphone réel.
- Aucun essai de charge du serveur au-delà des plafonds unitaires.
- Aucun déploiement : rien de tout cela n'est en production.
- Le corpus tactique « coup par coup » demandé pour les machines n'existe pas ;
  seuls des tournois ont été joués.
- 32 constats des vagues 1 à 3 sans verdict retrouvé (voir le registre).
