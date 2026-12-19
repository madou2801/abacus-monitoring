# Bataille navale — corrections après la revue 5

Point de départ : commit `8f64860`. Fichiers touchés : `bataille/index.html` et `jeux-qualite/tests/bataille/`.
Chaque constat a son banc `revue5-<id>.js` ; `revue5-outils.js` porte les outils communs (serveur propre au banc,
relais TCP pour couper une connexion sans arrêter le serveur, suivi des messages envoyés par la page).

Lancer un banc : `JEUX_ESSAI_PORT=<port du serveur> node jeux-qualite/tests/bataille/revue5-b1.js`.

## B1 — le placement en cours est effacé par un état du serveur

- **Avant (exécuté)** : `ECHEC B1c après le « Prêt » de Bob, le brouillon d’Alice tient : 0 navires, 0 coques, bouton Prêt désactivé`,
  de même après la déconnexion de Bob (B1d) et son retour (B1e).
- **Changement** : dans `appliquerEtat`, quand `maFlotte` vaut `null`, la flotte locale est gardée tant que la clef
  « code du salon / manche / place » (`cleBrouillon`) est la même ; elle est vidée dès que l'un des trois change.
- **Après** : B1a à B1h passent. B1g (autre salon → brouillon vide) a été vérifié par mutation : sans la remise à zéro,
  il échoue avec « 5 navire(s) ».
- **Reste** : le brouillon ne survit pas à un rechargement de la page (il n'est pas enregistré).

## B2 — coupure non signalée après « Quitter le salon » ; « creer » multiples

- **Avant (exécuté)** : `ECHEC B2e serveur coupé après quitter puis recréer : « En attente de votre adversaire »` ;
  `ECHEC B2a … trois clics sur « Créer » : 3 message(s) creer` (connexion ouverte) et `B2b … 3 message(s)` (connexion en
  cours d'ouverture) ; les codes 1012 et 1008 donnaient tous deux « Le serveur ne répond plus » (B2f, B2h).
- **Changement** : le bloc de connexion du morpion est porté tel quel (`intention`, `demander`, `ouvrirConnexion`,
  `fermerConnexion`, `DELAI_OUVERTURE`, `demandeEnCours`, `dansSalon`, `dejaJoint`, traitement de 1008 et 1012,
  `panneauInjoignable`, `reprendre`, `revenirAuLocal`). `connecter`, `enAttente`, `fermetureVoulue`, `panneauHorsPortee`
  et `reprendreOuCreer` disparaissent.
- **Après** : B2a à B2i passent ; le banc lance ses propres serveurs (port 3912) et les arrête par leur PID.
- **Décisions** : l'accueil du jeu à distance s'affiche dès l'entrée dans le mode (avant, seulement une fois la socket
  ouverte) ; « Revenir à la machine » depuis un panneau « serveur injoignable » garde la place mémorisée (comme le
  morpion), alors que l'ancien code l'effaçait.

## B3 — tir validé sur la mauvaise grille

- **Avant (exécuté, constat seulement « lu » par les relecteurs)** : souris enfoncée sur A1 de la mer adverse, relâchée
  sur la case 37 de sa propre grille : `ECHEC B3b … tir parti en case 37`.
- **Changement** : `caseSous` rend −1 quand l'élément sous le pointeur n'appartient pas à la grille du geste
  (`svg.contains`).
- **Après** : B3b passe ; B3c vérifie que le glissement à l'intérieur de la mer adverse corrige toujours la visée.

## B4 — la touche R pivote deux fois

- **Avant (exécuté, constat seulement « lu »)** : R sur une case de sa grille : `ECHEC B4a … Horizontal → Horizontal`
  (deux pivots : celui de la grille, puis celui du document).
- **Changement** : `if (e.defaultPrevented) return;` en tête du gestionnaire global ; le gestionnaire de la grille
  faisait déjà `preventDefault`.
- **Après** : B4a à B4d passent.
- **Reste (non traité, hors constat)** : après R, la grille est redessinée et la case perd le focus clavier ; le R
  suivant passe alors par le gestionnaire du document.

## B5 — duo : la flotte du joueur suivant est dans le DOM pendant le passage

- **Avant (exécuté)** : `ECHEC B5d « Passez l’appareil à Joueur 1 » : 5 coque(s), 17 libellé(s) de navire`, et de même
  après chaque tir (B5f). Les plateaux étaient masqués, mais leur contenu était celui du joueur suivant.
- **Changement** : drapeau `enPassage`, levé par `passerAppareil` et baissé au clic sur « Je suis prêt » (et par
  `nouvelleManche`). Tant qu'il est levé, `majInterface` vide les deux grilles au lieu de les peindre ; `pivoter` ne
  redessine pas non plus.
- **Après** : B5a à B5i passent : aucune coque ni libellé de navire pendant les trois écrans de passage, flotte
  retrouvée après le clic, et la mer se redessine si l'on change de mode pendant un passage.

## L1 — quitter le mode en ligne par le sélecteur n'envoie pas `quitter`

- **Tel qu'énoncé : non reproduit.** Sur le code d'origine (`8f64860`, servi à part), connexion ouverte : le sélecteur
  envoyait déjà `quitter` (L1a : 1 message), le serveur comptait un joueur de moins (L1b), l'adversaire recevait
  l'état sans adversaire (L1c) ou le forfait (L1f). L1a à L1f passaient avant toute modification.
- **Variante reproduite (exécutée, origine et code courant)** : connexion coupée (panneau « Connexion perdue »), puis
  sortie par le sélecteur ou par « Remettre à zéro » : rien ne part, la place reste prise.
  `ECHEC L1g … le serveur compte un joueur de moins : 53 → 53`, `ECHEC L1h la place est libre pour un autre joueur :
  « Ce salon est complet. »`, `ECHEC L1j … 55 → 55`.
- **Changement** : `libererPlace()`. Connexion ouverte : `quitter` part comme avant. Sinon, si une place est
  mémorisée, une connexion jetable envoie `reprendre` puis `quitter` et se ferme (délai maximal `DELAI_OUVERTURE`) ;
  elle n'a aucun rappel vers le jeu. Appelée par le sélecteur, `quitterSalon` et `revenirAuLocal(true)`.
- **Après** : L1a à L1k passent.
- **Reste** : sans réseau du tout, la place ne peut pas être rendue ; le serveur la garde jusqu'à l'expiration du salon.
- **Relevé au passage (serveur, hors de ma part, non touché)** : `jeux-serveur/serveur.js` n'écoute pas l'événement
  `end` des sockets. Une connexion fermée par un simple FIN, sans trame de fermeture WebSocket, reste « présente »
  jusqu'au passage de la sonde de vie (25 à 50 s). Observé avec le relais du banc avant qu'il ne coupe par RST.

## L2 — la partie en ligne n'est pas reprise après rechargement

- **Avant (exécuté, constat seulement « lu »)** : `ECHEC L2a après rechargement, la page est en ligne et en bataille :
  mode ia, phase placement` ; salon disparu : `ECHEC L2f et la page le dit : aucun panneau`, `ECHEC L2g la place
  périmée est oubliée : ZZZ9`.
- **Changement** : au démarrage, si la place mémorisée rend code et jeton, `mode = 'ligne'` et la reprise part
  (`repriseAuDepart`). Si le serveur la refuse (salon expiré, jeton invalide…), `retourAuLocalAnnonce` oublie la place,
  revient au mode local enregistré (`modeLocal`, machine ou duo, avec son score) et ouvre un panneau « La partie à
  distance n'a pas pu être reprise » avec un bouton « Continuer ». Le panneau « injoignable » parle de serveur qui ne
  répond pas (avec « Réessayer ») dès qu'une place est mémorisée, même si cette page n'a encore rien joint.
- **Après** : L2a à L2k passent (reprise en pleine bataille, flotte, tirs et trait retrouvés ; refus dit à l'écran ;
  sans place mémorisée, aucun changement ni aucune connexion).
- **Reste** : deux onglets du même navigateur partagent la place mémorisée : le second reprend la place et le premier
  affiche « Connexion perdue ». Le brouillon de placement non validé ne survit pas au rechargement.

## Banc existant `en-ligne.js` — contrôle 1d instable (hors constats)

- **Observé (exécuté)** : `ECHEC 1d le tir arrive sur la mer de l’adversaire : 2 marque`, une fois sur huit sur le code
  d'origine `8f64860` aussi. Le banc comptait les éléments `.marque-touche` ; une touche en dessine deux (la croix).
  Quand la flotte tirée au hasard couvre A1, le contrôle échouait.
- **Changement (banc seulement)** : le contrôle compte `.marque-rate` et `.halo` (un halo par touche).

## L3 — aucune reconnexion automatique

- **Avant (exécuté, constat seulement « lu »)** : connexion coupée par le relais, puis événement `online` :
  `ECHEC L3c « online » : un premier essai après 1 s (0 connexion), panneau « Connexion perdue »` ; de même pour
  `visibilitychange` (L3f : 0 essai en 16 s).
- **Changement** : `relancer()` sur `visibilitychange` (page visible) et `online`, si le mode est en ligne, qu'une
  place est mémorisée et que la socket est fermée : trois essais de reprise après 1 s, 3 s puis 8 s
  (`DELAIS_RELANCE`), panneau « Reconnexion en cours — Essai n sur 3 » avec « Revenir à la machine », puis le panneau
  « Le serveur de jeu ne répond pas » (Réessayer / Revenir). Toute réponse du serveur arrête la série ; sortir du jeu
  en ligne aussi.
- **Après** : L3a à L3k passent (reprise au deuxième essai, trois essais en 12 s puis panneau, pas de quatrième,
  rien en jeu local ni connexion ouverte).
- **Décision** : une coupure constatée page visible et réseau présent affiche toujours « Connexion perdue » avec le
  bouton « Reprendre » (c'est l'acceptation de B2) ; la série automatique ne part que sur les deux événements du
  constat, ou sur une socket morte détectée (L4).
- **Outil de banc** : `revue5-outils.js` fait désormais quitter leur salon aux pages encore en ligne à la fin d'un
  banc. Sans cela les bancs laissaient leurs salons au serveur, qui en refuse plus de 60 par réseau
  (« Trop de salons ouverts depuis ce réseau », rencontré sur mon serveur après une vingtaine d'exécutions).

## L4 — socket morte non détectée par la page

- **Avant (exécuté)** : `ECHEC L4a après 20 s page visible : 0 ping envoyé` ; relais gelé (connexion ouverte, plus rien
  ne passe) : `ECHEC L4e 8 s sans pong : « aucun panneau »`, `ECHEC L4j 5 s sans état après un coup : « aucun panneau »`.
- **Changement** : `envoyerPing` toutes les 20 s (`PING_MS`) quand la page est visible et que le joueur est dans un
  salon ; `gardePong` (8 s) et `gardeCoup` (5 s après un `coup`, placement ou tir) ; tout message du serveur les
  annule. À l'échéance, `socketMorte` abandonne la socket et lance la série de L3. Au retour de la page au premier
  plan, une socket encore « ouverte » est sondée tout de suite.
- **Après** : L4a à L4m passent (ping, pong, page masquée sans ping, socket gelée détectée puis reprise, coup normal
  sans alerte, coup perdu détecté en 5 s, non joué côté serveur, rejoué après la reprise).
- **Décisions** : le ping ne part que dans un salon, car le serveur répond « Rejoignez d'abord un salon » (une
  erreur, pas un pong) à une connexion sans salon. Les délais sont ceux du constat ; le banc avance l'horloge de la
  page avec `page.clock` au lieu d'attendre.

## L5 — lien d'invitation

- **Avant (exécuté)** : `ECHEC L5a bouton « Inviter » dans le panneau d’attente : null` ;
  `ECHEC L5d Bob suit le lien : mode ia, salon null` ; `ECHEC L5e le paramètre est retiré de l’adresse :
  /bataille/?salon=MRTY`.
- **Changement** :
  - `codeInvitation()` lit `?salon=CODE` au démarrage et le retire par `history.replaceState` (les autres paramètres
    restent) ; la page entre en mode en ligne et envoie `rejoindre` (panneau « Invitation au salon CODE »).
  - Bouton « Inviter » (`#btnInviter`) sous le code du panneau d'attente, seulement en `http:` ou `https:` :
    `navigator.share({ title, text, url })` s'il existe, sinon `navigator.clipboard.writeText`, sinon
    `document.execCommand('copy')`, et à défaut le lien s'affiche pour être copié à la main. Message « Lien copié »
    (`#inviteDit`). Lien : `location.origin + location.pathname + '?salon=' + code`.
- **Décisions** (le constat ne les tranchait pas) :
  - le lien de son propre salon (place déjà mémorisée pour ce code) vaut reprise, pas entrée contre soi-même ;
  - lien suivi alors qu'une place est mémorisée dans un autre salon : le lien l'emporte s'il aboutit, et l'ancienne
    place est alors rendue au serveur (`rendrePlace`) ; s'il est refusé, la partie mémorisée reprend et sa place
    n'est pas effacée ;
  - le joueur qui entre par le lien n'a pas l'occasion de saisir un prénom : il porte celui déjà enregistré, sinon
    « Joueur 2 ».
- **Après** : L5a à L5l passent. **Lu seulement, non exécuté** : l'absence du bouton en `file:` (aucun salon ne peut
  y exister) et le repli `execCommand`.

## L6 — champ du code sur clavier mobile

- **Avant (exécuté)** : `ECHEC L6a attributs du champ du code : {"autocapitalize":null,"autocorrect":null,
  "spellcheck":null,"enterkeyhint":null}`.
- **Changement** : `autocapitalize="characters"`, `autocorrect="off"`, `spellcheck="false"`, `enterkeyhint="go"` sur
  `#champCode`.
- **Après** : L6a à L6c passent (L6b : Entrée dans le champ envoie toujours `rejoindre`, code en majuscules).
  L'effet sur un vrai clavier de téléphone n'est pas vérifiable ici : seuls les attributs le sont.

## L7 — prénom perdu quand `localStorage` est indisponible

- **La bataille avait bien le défaut du morpion (exécuté)** : `localStorage` rendu inaccessible dans le banc,
  prénom « Zoé » saisi : `ECHEC L7b le prénom saisi arrive au serveur : l’adversaire voit « Joueur 1 »`,
  `ECHEC L7c de retour à l’accueil, le champ garde le prénom : «  »`.
- **Changement** : variable `prenomSaisi`, écrite à chaque saisie et lue d'abord par `monNom()` ; `localStorage` ne
  sert plus qu'à retrouver le prénom à la visite suivante.
- **Après** : L7a à L7e passent (L7d : avec `localStorage`, le prénom survit toujours au rechargement).
- **Reste** : sans `localStorage`, ni le prénom ni la place dans le salon ne survivent à un rechargement.

## L8 — anciens noms affichés au changement de salon

- **La bataille avait le défaut, sous une forme plus large (exécuté)** : après « Remettre à zéro » (qui quitte le
  salon), l'accueil du jeu à distance s'affichait à côté du tableau de bord de l'ancienne partie :
  `ECHEC L8b à l’accueil, après avoir quitté : traitNom = « Bob » ; scoreNom1 = « Zoé » ; scoreNom2 = « Bob » — trait
  affiché, score affiché, commandes de partie affichées`. De même en passant d'une bataille locale au jeu en ligne
  (L8f). Et le score du salon devenait le score local : `ECHEC L8d retour à la machine : le score du salon (1-0) ne
  devient pas le score local (1-0)`.
- **Changement** :
  - `fermerConnexion` vide `nomsLigne` et `presents` (ce que demandait le constat) ;
  - `entrerEnLigne` finit par `majInterface()` : le tableau de bord est redessiné à l'entrée dans le jeu en ligne ;
  - `quitterSalon` repart par `nouvelleManche()` (remise à zéro de la manche, puis accueil) au lieu d'ouvrir seulement
    le panneau d'accueil ;
  - `scoreDuSalon` / `oublierScoreDuSalon()` : en quittant un salon ou en revenant à la machine, le score d'un salon
    est remis à zéro au lieu d'être repris (et enregistré) comme score local.
- **Après** : L8a à L8g passent.
- **Décision** : le dernier point (score) dépasse la lettre du constat ; il vient du même défaut (des données du
  salon qui survivent à sa sortie). Le score local d'avant l'entrée en ligne n'est pas restauré : comme avant, tout
  changement de mode par le sélecteur le remet à zéro.

## B6 — tir en deux temps sur écran tactile

- **Avant (exécuté)** : écran 390 × 844 tactile, cases de 34 px : `ECHEC B6b premier toucher en C2 : TIR en 12`.
- **Changement** : `brancherGrille` passe le `pointerType` à la validation. Sur la mer adverse, un toucher
  (`touch`) appelle `viserOuTirer` : première fois, la case est marquée (`.visee`, cadre doré), annoncée
  (« Visée en C2… ») et le bouton `#btnTirer` (« Tirer en C2 ») apparaît sous la mer adverse ; toucher une autre case
  déplace la visée ; toucher la même case ou le bouton tire. La visée tombe dès que le tir n'est plus possible
  (changement de trait, nouvelle manche, case tirée). Souris, stylet et clavier appellent `tirerIci` comme avant.
  Une ligne de la règle du jeu l'explique.
- **Après** : B6a à B6l passent (hors ligne et en ligne : un seul `coup` envoyé, à la confirmation).
- **Reste** : le placement des navires au doigt reste en un temps (il est réversible : « Tout retirer », ou reposer
  le navire). Un stylet (`pen`) tire en un geste, comme la souris.

## E2 — téléphone en paysage

- **Avant (exécuté)** : `ECHEC E2 740 × 360 mer 10, placement : bas du plateau 392 px (fenêtre 360)`, de même en
  bataille et à 667 × 375 (398 px pour 375) ; titre visible, réglages et score sous les plateaux.
- **Changement** : règle `@media (orientation: landscape) and (max-height: 500px)`. La page devient une grille à deux
  colonnes : à gauche les mers (bloc `.scene`, collant en haut de fenêtre), à droite réglages puis chantier, trait,
  score et commandes ; la règle du jeu passe dessous sur toute la largeur. Le titre et les étiquettes des listes sont
  masqués à l'œil (rognés, toujours lus par un lecteur d'écran). Tailles : une mer seule (placement)
  `min(100dvh - 46px, 60vw)` ; deux mers (bataille) `min(100dvh - 100px, (largeur utile - 200px) / 2)` chacune.
- **Après (série `e2` de `revue5-ecrans.js`)** : à 740 × 360, 844 × 390 et 667 × 375, mers de 10 et de 8 : bas des
  plateaux dans la fenêtre (347 px en placement, 287 px en bataille à 740 × 360), pas de défilement horizontal, titre
  masqué, réglages et score à droite ; le bouton « Tirer » de B6 tient sous la mer adverse (292 à 338 px pour 360).
- **Décisions** : le constat donnait `min(100dvh - marges, 60vw)` pour « le plateau » ; la bataille en a deux. La
  formule est gardée pour la mer seule ; en bataille chaque mer est plus petite (254 px à 740 × 360, cases de 24 px ;
  218 px et cases de 21 px à 667 × 375) pour laisser 180 px à la colonne de droite et la place du bouton « Tirer ».
  La colonne de droite est plus haute que la fenêtre dans certains états (chantier de placement, commandes de
  partie) : la page défile alors verticalement, les mers restant collées en haut.
- **Outil de banc** : `offsetParent` n'existe pas sur un élément SVG ; la première version du banc lisait donc
  « plateau absent » et passait à tort. La visibilité se lit maintenant aux boîtes (`getClientRects`).

## E3 — tablette en paysage, et largeurs étroites

- **Avant (exécuté)** : à 1024 × 768 pendant le placement, `ECHEC E3 1024 × 768 tactile, placement, mer 10 : hauteur
  de page 863 px (fenêtre 768)`, 812 px pour la mer de 8, 788 px à la souris (mer de 10). En bataille et sur l'écran
  de passage, la page tenait déjà (768 px).
- **Changement** : règle `@media (min-width: 900px) and (max-height: 820px)` : marges verticales de la page réduites
  (10 px en haut, 12 px en bas, 9 px entre les blocs, 7 px au-dessus de la règle du jeu), chantier un peu plus serré,
  ses quatre commandes sur deux colonnes, colonne de droite portée de 248 à 272 px pour qu'elles y tiennent sans
  retour à la ligne.
- **Après (série `e3`)** : `scrollHeight` = 768 dans les douze cas mesurés (tactile et souris, placement, bataille,
  passage, mers de 10 et de 8). Captures regardées : il reste une centaine de pixels libres sous le chantier.
- **Décision** : les marges seules ne suffisaient pas en tactile (59 px gagnés pour 95 à trouver sans descendre les
  commandes sous 46 px) ; d'où les commandes du chantier sur deux colonnes. Contrepartie : en bataille à 1024 px de
  large, chaque mer perd 12 px (case de 33 px au lieu de 34,1).
- **Largeurs de 320 et 360 px (série `largeurs`)** : `scrollWidth` égal à la largeur de fenêtre en placement, en
  bataille et sur l'écran de passage, avant comme après ; aucun élément ne dépasse à droite. Rien à corriger.
- **Non mesuré** : une vraie tablette (barres du navigateur, zoom du texte) ; la fin de manche avec son verdict
  affiché à 1024 × 768.

## Tout relancer, et ce qui reste à d'autres

- `JEUX_ESSAI_PORT=<port> node jeux-qualite/tests/bataille/revue5.js` enchaîne les quinze bancs de la revue 5
  (159 contrôles, trois minutes environ). Dernière exécution complète : tous passent, ainsi que `jeu.js` (10),
  `serveur.js` (18) et `en-ligne.js` (13).
- `jeux-qualite/tests/tout.js` n'est pas de ma part : il ne lance pas encore `bataille/revue5.js`. Une ligne
  `'bataille/revue5.js'` dans `COURANTS` suffit (c'est un lanceur, comme `taupes/tout.js`).
- Ports : `revue5-b2.js` lance son propre serveur sur 3912 ; `revue5-l4.js`, `revue5-l3.js` et `revue5-l1.js` ouvrent
  un relais TCP sur 3916, 3917 et 3918. Tous se changent par argument ou variable d'environnement (voir l'en-tête
  de chaque banc).
- Constats relevés hors de ma part, non touchés :
  - `jeux-serveur/serveur.js` n'écoute pas `end` sur ses sockets : une connexion fermée par FIN sans trame de
    fermeture reste « présente » jusqu'à la sonde de vie (voir L1) ;
  - le serveur répond par une erreur, pas par `pong`, à un `ping` envoyé hors salon (voir L4) ;
  - une flotte refusée par le serveur (`COUP_REFUSE` au placement) laisse la page sur « Flotte en place, en attente
    de l'adversaire » : non reproduit par l'interface (elle ne peut pas produire de flotte invalide), seulement lu.
