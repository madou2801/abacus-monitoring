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

## L3 — aucune reconnexion automatique — reproduit [E], corrigé

**Avant** (fausse socket, horloge figée, `visibilitychange` et `online` provoqués par le banc) :

```
ECHEC L3-a connexion perdue puis page de nouveau visible : 1 connexion(s) a 0,9 s, 1 a 1,1 s (attendu 1 puis 2) ; messages de la reprise : [] ; ensuite panneau ouvert (« Connexion perdue »), 1 connexion(s) 30 s plus tard (attendu 2)
ECHEC L3-b retour du reseau, serveur injoignable : connexions ouvertes … = 1,1,1,1,1,1,1 (attendu 1,2,2,3,3,4,4) ; apres le troisieme echec : panneau « Connexion perdue », boutons ["Reprendre"]
ECHEC L3-c essai reste sans ouverture : connexions … = 1,1,1 (attendu 2,2,3)
ok    L3-d rien a reprendre : sur l'accueil sans salon, 1 connexion(s) 15 s apres les evenements (attendu 1) ; salon et connexion ouverte, 1 connexion(s) 5 s apres (attendu 1)
ECHEC L3-e reseau revenu page cachee : 1 connexion(s) apres 15 s cachee (attendu 1), 1 une seconde apres le retour de la page (attendu 2)
ECHEC L3-f « Revenir au jeu à deux » pendant la serie : bouton ABSENT, mode ligne, 1 connexion(s) 30 s plus tard (attendu 2)
ECHEC L3-g reprise automatique refusee (salon disparu) : panneau « Connexion perdue » — …, 1 connexion(s) 30 s plus tard (attendu 2)
```

**Changement** : `lancerReprise()`, appelée sur `visibilitychange` (page visible) et sur `online`. Conditions : mode
`ligne`, page visible, une place tenue (`salon` avec code et jeton), socket fermée, pas de série déjà en cours.
`programmerReprise()` attend 1 s, 3 s puis 8 s avant chacun des trois appels à `reprendre()`. Un essai manqué
(fermeture avant la place confirmée, ou délai d'ouverture de 10 s) mène au suivant ; après le troisième, le panneau
habituel (« Le serveur de jeu ne répond pas », « Réessayer ») revient et la suite est un geste du joueur. La série
s'arrête dès que le serveur répond (place confirmée ou refus), sur une fermeture 1008, et sur toute sortie voulue
(« Quitter le salon », retour au jeu local). Pendant la série, le panneau dit « Reconnexion automatique, essai n sur
3… » avec « Revenir au jeu à deux ».

**Décidé seul** :
- lecture de « trois essais (1 s, 3 s, 8 s) » : chaque délai précède son essai (pas d'essai immédiat) ;
- la condition porte sur la place tenue en mémoire vive (`salon`), pas sur `localStorage` : sur l'accueil du jeu à
  distance (aucune place tenue, y compris après une fermeture 1008) rien ne se rouvre tout seul, et la reprise
  fonctionne aussi sans `localStorage` ;
- `online` reçu page cachée : rien ne part, c'est le retour de la page qui déclenche (L3-e) ;
- une fermeture subie (1006, 1012) n'ouvre PAS de série d'elle-même : le panneau « Connexion perdue / Reprendre »
  s'affiche comme avant. Les déclencheurs sont ceux du constat (retour de la page, retour du réseau), plus la socket
  morte de L4. Les bancs existants (R3, R4 : « aucune boucle » après redémarrage du serveur) restent donc valables.

**Reste** : exécuté sur fausse socket et événements synthétiques uniquement ; pas d'essai sur un vrai téléphone ni
avec une vraie coupure réseau.

## L4 — socket morte non détectée par la page — reproduit [E], corrigé

**Avant** (aucun `ping` n'est jamais envoyé ; une socket muette reste « ouverte » indéfiniment) :

```
ECHEC L4-a en salon, page visible : 0 ping a 19,9 s, 0 a 20,1 s (attendu 0 puis 1)
ECHEC L4-b aucun pong : socket encore ouverte 7,8 s apres le ping, TOUJOURS ouverte a 8,2 s ; panneau absent ; 1 connexion(s) une seconde plus tard (attendu 2), demande : []
ECHEC L4-c pong recu a chaque fois : 0 ping(s) en 65 s (attendu 3), 1 connexion(s), socket ouverte, panneau ferme
ECHEC L4-d page cachee 65 s : 0 ping (attendu 0) ; au retour de la page : 0 ping aussitot (attendu 1), socket ouverte
ECHEC L4-e coup envoye (1) et reste sans etat : socket ouverte a 4,8 s, TOUJOURS ouverte a 5,2 s ; panneau absent ; 1 connexion(s) une seconde plus tard (attendu 2)
ok    L4-f coup suivi de sa reponse : apres un etat, socket ouverte 10 s plus tard ; apres un refus, socket ouverte
ok    L4-g sur l'accueil, connexion ouverte sans salon : 0 message(s) en 65 s (attendu 0)
ECHEC L4-h vrai serveur : 0 ping envoye en 20 s (attendu 1) ; …
```

**Changement** :
- `sonder()` : toutes les 20 s (minuterie posée à l'ouverture de la socket), si la socket est ouverte, la place
  confirmée et la page visible, envoi de `{type:'ping'}` et attente de 8 s. Tout message reçu annule l'attente ;
- `attendreReponseAuCoup()` : après l'envoi d'un coup, 5 s pour recevoir un `etat` ou une `erreur` (un refus du
  serveur est une réponse : la socket vit) ;
- délai dépassé → `socketMorte()` : `fermerConnexion()`, panneau « Connexion perdue », puis `lancerReprise()` (L3) ;
- au retour de la page et du réseau, `sonder()` est appelée tout de suite : une socket restée « ouverte » mais morte
  pendant le sommeil du téléphone est détectée en 8 s au lieu de 28.

**Décidé seul** :
- pas de `ping` hors salon : le serveur n'y répond que pour un joueur assis (ailleurs il rend l'erreur « Rejoignez
  d'abord un salon », que la page afficherait sur l'accueil) [L, `jeux-serveur/serveur.js`] ; L4-g le vérifie côté page ;
- un refus (`erreur`) solde l'attente du coup, pas seulement un `etat` : sinon un coup refusé (case prise, manche
  périmée) couperait une connexion saine.

**Reste** : la minuterie d'un onglet en arrière-plan est ralentie par le navigateur ; si la page est cachée entre le
ping et son délai, la fermeture peut tomber à tort — la reprise suit au retour de la page. Non essayé sur téléphone.

## L8 — anciens noms affichés au changement de salon (R2-24) — reproduit [E], corrigé

**Avant** (fausse socket ; salon Alice / Bob, puis sortie) :

```
ECHEC L8-a salon quitte (en salon : « Alice » / « Bob ») ; sur l'accueil : etiquettes « Alice » / « Bob », au trait « Alice », en memoire « Alice » / « Bob », presents true/true (attendu Croix / Rond, absents)
ECHEC L8-b changement de salon : avant le premier etat du nouveau salon, etiquettes « Alice » / « Bob », au trait « Alice », en memoire « Alice » / « Bob », presents true/true ; apres : « Chloe » / « Rond » (attendu Chloe / Rond)
ECHEC L8-c salon disparu a la reprise, retour a l'accueil : etiquettes « Alice » / « Bob », … presents true/true
ok    L8-d reprise reussie du meme salon : etiquettes « Alice » / « Bob » … (attendu Alice / Bob, presents)
```

Précision sur le constat : une fois le premier état du nouveau salon reçu, les noms étaient déjà justes (le serveur
envoie toujours les deux places). Ce qui se voyait, c'est l'intervalle : l'accueil du jeu à distance, puis le nouveau
salon jusqu'à son premier état, gardaient les étiquettes de l'ancien.

**Changement** : `oublierNoms()` remet `nomsLigne` et `presents` à leurs valeurs de départ. Elle est appelée dans
`fermerConnexion()` (la correction demandée) et dans `accueilLigne()`, qui repeint ensuite les étiquettes par
`refresh()`.

**Décidé seul** : l'appel dans `accueilLigne()`. Vider les variables dans `fermerConnexion()` seulement ne changeait
rien à l'écran (rien ne repeint les étiquettes avant le prochain état), et ne couvrait pas le salon disparu à la
reprise, où la connexion reste ouverte (L8-c).

**Reste** : sur l'accueil, le rail montre encore le score et le trait du dernier salon (ou de la partie locale)
jusqu'au prochain état ; seuls les noms étaient visés.

## L7 — prénom perdu sans `localStorage` (M16, P11) — reproduit [E], corrigé

**Avant** (fausse socket ; `window.localStorage` remplacé par un accesseur qui lève) :

```
ECHEC L7-a localStorage leve a chaque acces ; prenom saisi « Zoé », « creer » parti avec nom = "" ; erreurs de script []
ECHEC L7-b apres un refus (accueil reconstruit) : champ du prenom = "", « rejoindre » parti avec nom = "" (attendu "Zoé" deux fois)
ok    L7-c avec localStorage : enregistre "Léa", champ apres rechargement "Léa", « creer » avec nom = "Léa" (attendu "Léa" partout)
```

**Changement** : variable `prenomSaisi` (nulle tant que rien n'est tapé), écrite à chaque saisie avant la tentative
d'écriture dans `localStorage` ; `monNom()` la lit d'abord, puis `localStorage` comme avant.

**Après** : `creer` et `rejoindre` partent avec « Zoé », le champ retrouve le prénom quand l'accueil est reconstruit.

**Reste** : sans `localStorage`, le prénom ne survit pas à un rechargement (rien d'autre où le garder).

## L6 — champ du code sur clavier mobile — reproduit [E], corrigé

**Avant** :

```
ECHEC L6 champ du code : autocapitalize=null, autocorrect=null, spellcheck=null, enterkeyhint=null (attendu characters, off, false, go) ; Entree envoie 1 « rejoindre » avec le code ABCD
```

**Changement** : le champ `#champCode` reçoit `autocapitalize="characters"`, `autocorrect="off"`,
`spellcheck="false"`, `enterkeyhint="go"`. Entrée envoyait déjà la demande : la touche « Aller » fait donc de même.

**Reste** : le banc lit les attributs ; l'effet sur un vrai clavier de téléphone (capitales, touche « Aller ») n'est
pas exécuté ici. Le champ du prénom n'est pas touché (non demandé).

## L5 — lien d'invitation — fonction absente, constatée par le banc [E], ajoutée

**Avant** :

```
ECHEC L5-a J2 ouvre /morpion/?salon=LHK9 (vrai serveur) : mode duo, salon aucun, panneau de J1 encore ouvert, adresse apres entree « ?salon=LHK9 » (attendu vide) ; joueurs cote serveur 1 -> 1 ; …
ECHEC L5-b « ?x=1&salon=abcd&y=2 » : 0 connexion(s), messages [], adresse ensuite « ?x=1&salon=abcd&y=2 » (attendu « ?x=1&y=2 »), mode duo
ECHEC L5-c, L5-d, L5-e (le parametre est ignore et reste dans l'adresse)
ECHEC L5-f panneau d'attente, boutons ["Quitter le salon"] ; « Inviter » avec navigator.share : PAS appele
ECHEC L5-g, L5-h (pas de bouton)
ok    L5-i page ouverte en file: : panneau « En attente de votre adversaire », boutons ["Quitter le salon"] (attendu sans « Inviter »)
```

**Changement** :
- au démarrage, `codeInvitation()` lit `salon` dans l'adresse, le retire par `window.history.replaceState` (les
  autres paramètres et l'ancre sont gardés), le met en capitales et ne l'accepte que s'il a la forme d'un code
  (lettres et chiffres, 4 à 8 signes). Code valide : mode `ligne`, `entrerEnLigne(code)` affiche l'accueil du jeu à
  distance et envoie `rejoindre` ;
- le rechargement suivant passe par L2 (place mémorisée → `reprendre`) : pas de seconde entrée (L5-a : 2 joueurs
  avant et après, même place) ;
- panneau d'attente : bouton « Inviter », seulement si `location.protocol` est `http:` ou `https:`.
  `navigator.share({ title, text, url })` s'il existe ; sinon `navigator.clipboard.writeText`, puis la copie par
  sélection (`execCommand`), et en dernier recours le lien affiché en clair. Message « Lien copié. Collez-le dans un
  message à votre adversaire. » Le lien est `location.origin + location.pathname + '?salon=' + code`.

**Décidé seul** :
- le lien de son propre salon (place mémorisée de même code) fait `reprendre`, pas `rejoindre` (L5-e) : sinon le
  créateur qui ouvre son lien se voyait refuser l'entrée (« complet ») ou s'asseyait en face de lui-même ;
- `history` est, dans ces pages, la liste des coups : c'est `window.history.replaceState` qui est appelé ;
- un code de 4 à 8 signes est admis dans l'adresse (le serveur tranche) ; le champ de saisie reste à 4 ;
- une feuille de partage refermée sans choisir (`AbortError`) ne déclenche pas la copie ;
- « pas dans l'aperçu claude.ai » : l'aperçu est servi en https, donc le test du protocole ne l'écarte pas ; mais le
  bouton n'existe que dans le panneau d'attente, qu'on n'atteint qu'avec un salon créé, donc avec le serveur de jeu :
  l'aperçu, qui ne peut pas joindre le serveur, n'y arrive jamais [L, non exécuté dans l'aperçu].

**Reste** :
- le partage et le presse-papiers sont remplacés par des doublures dans le banc : ni la vraie feuille de partage
  d'un téléphone ni le vrai presse-papiers ne sont exécutés ;
- l'invité arrive sans prénom s'il n'en a jamais saisi (le serveur l'appelle « Joueur 2 ») ;
- un joueur qui tient déjà une place dans un AUTRE salon et suit une invitation perd sa place mémorisée ; l'ancien
  salon garde son siège jusqu'à expiration (pas de `quitter` possible sans s'y reconnecter). Non traité.

## E1 — débordement horizontal sur petit téléphone — reproduit [E], corrigé

**Avant** (contexte « téléphone » de Playwright : tactile, `isMobile`) :

```
ECHEC E1 largeur 320 px, 9 situations (modes, grilles, panneaux) : 7 debordent, page la plus large 397 px — a deux, grille 3 : page 343 px, innerWidth 343 px, bord droit 343.2 px (div.board-col) | machine + chrono, grille 3 : page 343 px … | a deux, grille 11 : page 343 px … | machine + chrono, grille 11 : page 343 px …
ECHEC E1 largeur 360 px, 9 situations (modes, grilles, panneaux) : 3 debordent, page la plus large 396 px — en ligne, grille 3 : page 396 px, innerWidth 396 px, bord droit 395.6 px (div.board-col) | en ligne, grille 11 : page 396 px … | en ligne, connexion perdue : page 396 px …
```

Deux causes, mesurées séparément :
1. **le score** (`dl.score`, cause donnée par les relecteurs) : en ligne, des prénoms longs (18 signes, le maximum du
   serveur) élargissaient la colonne jusqu'à 396 px, **y compris à 360 px** ;
2. **les trois boutons** (`.controls`), non signalés : en jeu local, « Annuler », « Nouvelle manche » et « Remettre à
   zéro » demandent 333 px à eux trois (marges et pictogrammes compris), pour 300 px disponibles à 320. C'est la
   cause des 343 px mesurés à 320 px hors ligne ; la seule correction du score ne suffisait pas (banc relancé entre
   les deux : 320 px restait à 343).

**Piège du banc** : le critère d'acceptation « `scrollWidth === innerWidth` » est vrai même quand la page déborde, car
en émulation de téléphone `innerWidth` grandit avec la page (343 = 343). Le banc compare donc à la largeur demandée
(320, 340, 360) et vérifie aussi le bord droit de chaque élément.

**Changement** (CSS seulement) :
- `.score { grid-template-columns: repeat(3, minmax(0, 1fr)) }`, `min-width: 0` sur ses cellules et sur `.board-col`
  (la correction demandée) ;
- `min-width: 0` sur `.rail` ;
- sous 360 px (`@media (max-width: 359px)`), les trois boutons ont des marges intérieures, un écart et un corps plus
  petits (.8rem au lieu de .88rem) : 283 px à eux trois.

**Après** : 320, 340 et 360 px, aucun débordement dans 9 situations (morpion) ou 12 (Puissance 4) : chaque grille à
deux et contre la machine avec chrono, accueil et attente du jeu à distance, chaque grille en ligne avec des prénoms
de 18 signes, connexion perdue.

**Reste** : les largeurs sont mesurées avec les polices que Chromium charge ici ; marge de 17 px à 320 px si une
police de repli est plus large. La hauteur des boutons au doigt (46 px) n'est pas touchée.

## E2 — téléphone en paysage — reproduit [E], corrigé

**Avant** (contexte « téléphone », page non défilée) :

```
ECHEC E2 paysage 740 × 360, 6 situations avec plateau : 6 en defaut — a deux, grille 3 : bas du plateau a 389 px pour 360, reglages (12) ou score (12) pas a droite du plateau (492), titre affiche | machine + chrono, grille 3 : bas du plateau a 421 px pour 360 … | a deux, grille 11 : bas du plateau a 389 px pour 360 …
ECHEC E2 paysage 667 × 375 … bas du plateau a 396 px pour 375 (428 avec le chrono)
ECHEC E2 paysage 844 × 390 … (446 avec le chrono) ; ECHEC E2 paysage 568 × 320 … bas du plateau a 355 px pour 320 (458 avec le chrono)
ok    E2 hors paysage serre : portrait 360 × 740, titre affiche, reglages au-dessus du plateau ; 1280 × 800, titre affiche, reglages au-dessus du plateau
```

**Changement** (CSS, plus une ligne de script au Puissance 4) : bloc
`@media (orientation: landscape) and (max-height: 500px)` en fin de feuille de style.
- `.shell` devient une grille à deux colonnes ; `.play` et `.board-col` passent en `display: contents`, si bien que
  le plateau (ou le panneau du jeu à distance) occupe la colonne de gauche, et que les réglages, la barre du chrono
  et le rail (tour, score, verdict, boutons) s'empilent à droite ; la règle du jeu reste dessous, sur toute la largeur ;
- côté du plateau : `min(60vw, (100dvh − 2 marges) × rapport)`, avec repli sur `100vh` sans `dvh` ;
- le titre (`.wordmark`) est rogné à 1 px : plus affiché, toujours lu par les lecteurs d'écran ;
- les boutons se rangent par `repeat(auto-fit, minmax(7rem, 1fr))` : trois, deux ou un par ligne selon la place ;
- Puissance 4 : `geometry()` publie `--board-ratio` (largeur / hauteur du plateau, qui n'est pas carré) ; le morpion
  garde la valeur par défaut 1.

**Décidé seul** : la barre du chrono passe dans la colonne de droite au lieu de rester au-dessus du plateau (elle lui
prenait 32 px de hauteur) ; cinq tailles sont essayées et non la seule 740 × 360 ; le premier essai échouait à 667 et
568 px de large (boutons trop larges pour la colonne de droite), d'où l'`auto-fit`.

**Après** : à 740 × 360, 667 × 375, 844 × 390, 915 × 412 et 568 × 320, pour chaque grille, à deux, contre la machine
avec chrono et en ligne : bas du plateau ≤ hauteur de fenêtre (plateau de 340 px à 740 × 360), réglages et score à
droite, titre masqué, aucune largeur de page supérieure à la fenêtre. Portrait et grand écran inchangés.
Captures regardées à 740 × 360 (morpion 11 × 11 avec chrono, Puissance 4 8 × 7 en ligne, panneau d'attente).

**Reste** : la colonne de droite dépasse la hauteur de la fenêtre (réglages + score + boutons) : la page défile pour
atteindre les boutons du bas et la règle. Mesuré dans Chromium émulé seulement ; pas d'essai sur téléphone (barres du
navigateur, `100dvh` réel).

## E6 — encoche — reproduit [E] (marges émulées), corrigé ; non vérifié sur iPhone

**Avant** :

```
ECHEC E6-a la page declare viewport-fit=cover (oui) et lit env(safe-area-inset-*) pour 0 cote(s) sur 4 : aucun
ok    E6-b marges de securite nulles : 4 tailles d'ecran, 8 blocs et les 4 marges compares a la page sans env() (0 expression(s) retiree(s)) : aucun ecart
ECHEC E6-c paysage 844 × 390 (marges emulees haut 0, droite 47, bas 21, gauche 47) : marges de la page 10.5568px 13.196px 10.5568px 13.196px ; .settings finit a 830.81 px, sous la marge droite ; .board-wrap commence a 13.19 px, sous la marge gauche de 47 ; …
ECHEC E6-d portrait 390 × 844 (marges emulees haut 47, droite 0, bas 34, gauche 0) : marges de la page 15.872px 9.92px 23.808px 9.92px ; marge basse de la page 23.808px < 34
```

**Changement** (CSS) : les marges de `.shell` deviennent
`max(marge habituelle, env(safe-area-inset-…, 0px))` sur les quatre côtés ; dans la mise en page « paysage » (E2),
la hauteur du plateau retranche les marges haute et basse ainsi calculées.

**Après** :
- E6-b : marges nulles (cas de tout navigateur sans encoche) : à 320 × 640, 360 × 740, 740 × 360 et 1280 × 800, les
  8 blocs mesurés et les 4 marges sont identiques à ceux de la même page privée de ses `env()` ;
- comparaison hors banc avec le commit précédent (`98838bb`), six tailles d'écran, deux jeux : 1 158 boîtes
  comparées, 0 écart (`/tmp/claude-0/s/713657618418/scratchpad/mp4/cmp-e6.js`, non versé au dépôt) ;
- E6-c et E6-d : avec les marges de sécurité **émulées par Chromium** (commande `Emulation.setSafeAreaInsetsOverride`),
  aucun bloc sous l'encoche, et en paysage le bas du plateau s'arrête à la marge basse (369 px pour 369 utiles).

**Ce qui n'est PAS vérifié** : aucun essai sur un iPhone ni dans Safari. Les valeurs émulées (47 px sur les côtés,
21 et 34 px en bas) sont celles qu'on lit habituellement pour un iPhone à encoche, pas une mesure. Si le Chromium
du banc ne connaît pas la commande d'émulation, E6-c et E6-d l'écrivent et ne comptent pas comme échec.

**Reste** : seul le conteneur principal est traité ; il n'y a pas d'élément fixe (barre, bouton flottant) dans ces
deux pages. Le fond de page continue de s'étendre sous l'encoche, comme le veut `viewport-fit=cover`.

## Synthèse

| Constat | Statut | Commit | Banc (`revue5.js <id>`) |
|---|---|---|---|
| L1 | reproduit puis corrigé | `e017d07` | L1-a à L1-c, vrai serveur |
| L2 | reproduit puis corrigé | `9bdd2cb` | L2-a, L2-b vrai serveur ; L2-c à L2-e fausse socket |
| L3 | reproduit puis corrigé | `2f7de68` | L3-a à L3-g, fausse socket, horloge figée |
| L4 | reproduit puis corrigé | `e80dfb2` | L4-a à L4-g fausse socket ; L4-h vrai serveur |
| L8 | reproduit puis corrigé | `90dc535` | L8-a à L8-d, fausse socket |
| L7 | reproduit puis corrigé | `882ce92` | L7-a à L7-c, `localStorage` qui lève |
| L6 | reproduit puis corrigé | `419494a` | L6, lecture des attributs |
| L5 | fonction absente, ajoutée | `311f22e` | L5-a vrai serveur ; L5-b à L5-i fausse socket, doublures de partage |
| E1 | reproduit puis corrigé (deux causes, dont une non signalée) | `6072744` | E1 à 320, 340, 360 px |
| E2 | reproduit puis corrigé | `98838bb` | E2, cinq tailles en paysage + deux hors paysage |
| E6 | reproduit avec des marges émulées, corrigé ; non vérifié sur iPhone | `b6a291e` | E6-a à E6-d |

Le banc `revue5.js` compte 53 contrôles par jeu.

### Exécuté, ou seulement lu

- **Exécuté** : tout ce que citent les lignes de banc ci-dessus, dans le Chromium de Playwright (contexte
  « téléphone » émulé pour E1, E2, E6), contre une instance du serveur lancée par le banc ou contre une fausse
  socket ; les bancs existants (`ligne.js`, `transitions.js`) après chaque constat ; les deux `tout.js` complets
  (tournois compris, sans `--long`) à la fin.
- **Lu seulement** : le fait que le serveur ne répond à `ping` que pour un joueur assis (L4) ; le comportement dans
  l'aperçu claude.ai (L5) ; l'effet réel des attributs du champ sur un clavier de téléphone (L6).
- **Non vérifié** : aucun essai sur un vrai téléphone, ni dans Safari, ni avec une vraie coupure réseau ; la feuille
  de partage et le presse-papiers sont des doublures ; les marges d'encoche sont émulées.

### À savoir pour l'intégration

- `jeux-qualite/tests/outils/banc-ligne.js` n'est plus appelé par ces deux jeux (copie adaptée dans
  `tests/morpion/banc-ligne.js`) ; appelé directement, son essai b-4 échoue depuis L2. À supprimer ou à aligner.
- `revue5-banc.js` et `banc-ligne.js` vivent dans `tests/morpion/` et servent aussi au Puissance 4 (ses `ligne.js`
  et `revue5.js` les appellent par `../morpion/`). Ils dépendent, en lecture, de `outils/page-grille.js`
  (`JEUX`, `lire`, `demarrerServeur`, `journal`, `fusion`, `RACINE`) et de `outils/ws.js` (`connecter`).
- Les pages envoient désormais `{type:'ping'}` en salon : le serveur y répond déjà (`pong`). Elles lisent le
  paramètre d'adresse `salon`.
