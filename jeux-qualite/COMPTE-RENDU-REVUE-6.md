# Compte rendu des corrections — revue générale de la version `8f64860`

À coller **avant** les fichiers à relire, comme le brief n° 5, qu'il complète.
Il dit ce qui a été fait de chacun des constats de votre synthèse, ce qui s'en
écarte, et ce qui reste ouvert. Vous n'avez pas accès au dépôt : tout ce qu'il
faut savoir est ici.

Version relue : la tête de la branche `claude/jeu-solitaire-octogonal-uarhvf`
du dépôt `madou2801/abacus-monitoring`. Rien n'est en production.

**Ce que je vous demande, dans l'ordre :**

1. Attaquer les corrections, surtout celles marquées **écart** : une correction
   déclarée n'est pas une correction validée.
2. Chercher ce que ces corrections ont pu casser à côté. Les connexions à
   distance du morpion, du Puissance 4 et de la bataille ont beaucoup changé
   (reprise au chargement, reconnexion, sonde de vie, lien d'invitation) : c'est
   le code le plus récent et le moins éprouvé.
3. Ne pas reproduire les constats déjà traités ci-dessous, sauf pour montrer que
   leur correction ne tient pas.

Mêmes contraintes que le brief n° 5 : un fichier HTML par jeu, ES5 dans les
pages, Node natif, aucune dépendance, aucun build. Même méthode, mêmes statuts
(bug confirmé, bug reproduit, correction contestée, risque résiduel, arbitrage
produit). Pas de note, pas de style, pas de réécriture générale.

---

## 1. Méthode suivie

Pour chaque constat : un banc d'essai qui **échoue** sur le code d'avant, puis la
correction, puis le même banc qui passe, puis les bancs existants du fichier. Un
commit par constat (63 commits depuis `8f64860`). Un constat « lu » par vous a
été rejoué avant d'être corrigé ; aucun n'a été corrigé sur simple lecture.

Les bancs pilotent Chromium (Playwright) et parlent à un vrai serveur. Ce qu'ils
ne prouvent pas : rien sur Safari, Firefox ni un téléphone réel ; le tactile, la
rotation et l'encoche sont émulés ; les coupures réseau passent par un relais
TCP qui coupe ou gèle la connexion ; les délais longs (20 s, 8 s) sont avancés
par une horloge simulée.

Recette générale : tous les bancs du dépôt passent à la tête de la branche
(voir section 9).

## 2. Lot 1 — mise en ligne

| Id | Statut | Ce qui a changé |
|---|---|---|
| D1 | reproduit, corrigé | Les variables sont **exportées** avant le bloc `pm2` ; le script vérifie aussi `curl -sf …/site/` et échoue si la page d'accueil ne répond pas. Banc : le script joué à blanc avec des doublures de `ssh`, `scp`, `pm2`, `curl`. |
| D2 | reproduit, corrigé | `listen(PORT, JEUX_HOTE \|\| '127.0.0.1')`. |
| D3 | reproduit, corrigé | `302` de `/` vers `/site/` et de `/<dossier>` vers `/<dossier>/`, **paramètres conservés** (un lien d'invitation en porte). Dossier inconnu ou caché : toujours 404. |
| D4 | reproduit, corrigé | La première réponse de `/sante` est mémorisée (`localStorage`, clé `recre.surSite`) ; relue avant la sonde ; un échec réseau ne l'efface pas. Hors ligne sur le site, le message dit « Hors ligne » et non « lien partagé ». Banc : serveur réellement arrêté, page rouverte depuis le cache du service worker. |

## 3. Lot 2 — serveur

| Id | Statut | Ce qui a changé |
|---|---|---|
| S1 | reproduit, corrigé | Tout départ d'une manche non finie appelle `manchesuivante`, coups joués ou non. Le remplaçant reçoit `maFlotte: null`, `pret` à faux, et pose sa flotte. |
| S2 | reproduit, corrigé — **écart** | Voir ci-dessous. |
| S3 | reproduit, corrigé | Les rappels de `fs.realpath`, `fs.readFile` (et maintenant `zlib.gzip`) ont leur propre `garde('http-fichier', …)`, dont le secours répond 500. Banc : exception provoquée dans le rappel sous `JEUX_ESSAI=1`. |
| S4 | corrigé | À `SIGTERM`/`SIGINT`, les salons sont écrits dans `JEUX_SAUVEGARDE` (écriture dans un fichier provisoire puis renommage, mode 600 car il contient les jetons). Relus au démarrage, puis le fichier est supprimé. Rien n'est écrit après une exception non rattrapée. Un fichier illisible, d'une autre version ou de plus de deux heures est ignoré ; chaque salon est validé seul. Le script de déploiement fournit la variable. |
| S5 | corrigé — **écart** | Fait par le serveur et non par nginx : `ETag` (empreinte SHA-1 du contenu, suffixe `-gz` pour la variante compressée), `304` sur `If-None-Match`, gzip au-delà de 1 Ko pour les types texte, `Vary: Accept-Encoding`. Taquin : 26 Ko → 8,7 Ko. Raison : ne pas dépendre de la configuration du vhost. |

**S2, l'écart.** Votre correction proposait, plafond atteint, « un essai par
seconde **et par connexion** ». Avec 100 connexions admises par réseau, cela
laisse examiner 100 codes par seconde, soit tout l'espace des codes à quatre
caractères (1 048 576) en moins de trois heures. Ce qui est fait :

- `reprendre` : salon et jeton cherchés **avant** tout plafond. Un jeton valide
  (128 bits) passe toujours. Plafond atteint, une reprise fausse reçoit
  `TROP_DE_TENTATIVES` sans dire si le salon existe.
- `rejoindre` : plafond atteint, **un code examiné par seconde pour tout le
  réseau** (`JEUX_RALENTI_MS`, 1 000 par défaut). Les essais écartés n'examinent
  rien et ne comptent pas comme échecs.
- Mesuré : après 140 codes faux, une reprise valide passe, un bon code est
  accepté au premier essai ; une rafale de deux secondes sur cinq connexions
  examine 2 codes et en écarte 25 440.

À attaquer : un réseau partagé qui subit le ralenti a un code par seconde pour
**tous** ses joueurs. Un attaquant sur ce réseau peut-il, en essayant en
continu, empêcher un joueur légitime de la même adresse de rejoindre ? (Il prend
le créneau ; le joueur réessaie — combien de fois en pratique ?)

## 4. Lot 3 — bataille navale

| Id | Statut | Ce qui a changé |
|---|---|---|
| B1 | reproduit, corrigé | Brouillon de placement gardé quand `maFlotte` vaut `null` et que salon, manche et place sont inchangés ; vidé sinon. |
| B2 | reproduit, corrigé | Bloc de connexion du morpion porté (`intention`, `demander`, `ouvrirConnexion`, `fermerConnexion`, `DELAI_OUVERTURE`, codes 1008 et 1012). Trois clics sur « Créer » : un seul `creer`. |
| B3 | reproduit (souris), corrigé | Case acceptée seulement si `svg.contains(n)`. |
| B4 | reproduit, corrigé | `if (e.defaultPrevented) return;` en tête du gestionnaire global. |
| B5 | reproduit, corrigé | En duo, les mers ne sont peintes qu'au clic sur « Je suis prêt » : pendant l'écran de passage, aucun navire ni libellé dans le DOM des grilles. |
| B6 | corrigé | Au doigt (`pointerType === 'touch'`) : premier toucher = viser, second sur la même case = tirer ; toucher ailleurs déplace la visée. Souris, stylet et clavier inchangés. Le placement reste en un temps (il est réversible). |

## 5. Lot 4 — jeu à distance sur mobile (morpion, Puissance 4, bataille)

Les trois pages ont reçu le même traitement ; les décisions ci-dessous valent
pour les trois sauf mention.

| Id | Statut | Ce qui a changé |
|---|---|---|
| L1 | morpion et P4 : reproduit, corrigé. Bataille : **non reproduit tel quel** | Morpion, P4 : `quitter` envoyé avant le retour au local. Bataille : connexion ouverte, `quitter` partait déjà ; le défaut existait **connexion coupée** (place restée prise, salon « complet »). `libererPlace()` ouvre alors une connexion jetable (`reprendre` puis `quitter`). |
| L2 | reproduit, corrigé | Place mémorisée (code, jeton) : la page entre en mode à distance au chargement et reprend. Reprise refusée (salon disparu) : retour au mode local enregistré, en le disant. Serveur injoignable : panneau « ne répond pas » avec « Réessayer ». |
| L3 | reproduit, corrigé | Sur `visibilitychange` (page visible), `online`, ou socket morte (L4) : reprise, trois essais après 1 s, 3 s, 8 s, puis le panneau habituel. **Une coupure subie (1006, 1012) ne lance pas la série d'elle-même** : le panneau « Connexion perdue / Reprendre » reste, comme l'exige B2. |
| L4 | reproduit, corrigé | `ping` toutes les 20 s page visible, **seulement dans un salon** (hors salon le serveur répond par une erreur). Sans `pong` sous 8 s : fermeture, puis L3. Un coup resté 5 s sans `etat` ni `erreur` : même traitement. Au retour de la page, sondage immédiat. |
| L5 | ajouté | `/<jeu>/?salon=CODE` : entrée directe, puis `history.replaceState` (via `window.history` : `history` désigne la liste des coups dans ces pages). Le lien de **son propre** salon vaut reprise. Bouton « Inviter » : `navigator.share`, sinon presse-papiers, sinon `execCommand`, sinon lien affiché ; absent hors http(s). Paramètre accepté de 4 à 8 signes. |
| L6 | corrigé | `autocapitalize`, `autocorrect`, `spellcheck`, `enterkeyhint`. |
| L7 | reproduit (les trois), corrigé | Prénom gardé en variable, écrit à chaque saisie, lu d'abord. |
| L8 | reproduit (les trois), corrigé | Noms vidés à la fermeture **et** à l'affichage de l'accueil (vider les variables seules ne changeait rien à l'écran). Bataille, plus large : trait, score et noms de l'ancien salon restaient affichés, et le score du salon devenait le score local au retour contre la machine. |

**Écarts et choix faits sans vous, à contester :**

- L3 : la reconnexion automatique ne part que sur un événement (page revenue,
  réseau revenu, socket morte), jamais sur la seule fermeture. Est-ce le bon
  compromis entre B2 (« la coupure se voit ») et L3 ?
- L4 : un refus du serveur solde l'attente du coup — sinon un coup refusé
  couperait une connexion saine.
- L5 : un joueur assis dans un salon qui suit une invitation : à la bataille, le
  lien l'emporte s'il aboutit et l'ancienne place est rendue ; au morpion et au
  P4, l'ancienne place reste occupée jusqu'à expiration (voir section 8).

## 6. Lot 5 — écrans

| Id | Statut | Ce qui a changé |
|---|---|---|
| E1 | reproduit (solitaire, morpion, P4), corrigé — **cause plus large** | Le score n'était qu'une cause : les rangées de boutons du bas (333 à 358 px pour 300 disponibles) élargissaient aussi la colonne. `minmax(0, 1fr)`, `min-width: 0`, et sous 360 ou 480 px des boutons plus serrés, sans icône au solitaire ; formulaire du défi borné. Les six autres jeux mesurés ne débordaient pas. Le critère `scrollWidth === innerWidth` est trompeur en émulation de téléphone (la fenêtre s'élargit avec la page) : les bancs comparent à la largeur demandée. |
| E2 | reproduit, corrigé (dix jeux) — **écarts** | `@media (orientation: landscape) and (max-height: 500px)`, plateau à gauche, réglages à droite, titre masqué aux yeux mais lu par les lecteurs d'écran, plateau en `position: sticky`. Mesuré sur cinq téléphones couchés (568 × 320 à 932 × 430). Écarts : **Taupes** borné par la hauteur, métiers sur deux colonnes (533 × 222 px à 740 × 360, tout tient sans défiler ; à 60vw les métiers passaient sous le pli). **Dames** : bandeaux des camps dans la colonne de droite. **Bataille** : deux mers, chacune `min(100dvh − 100px, (largeur utile − 200px) / 2)` (254 px à 740 × 360, cases de 24 px). |
| E3 | reproduit, corrigé (memory, dames, taupes, solitaire, bataille) | Resserrer les marges ne suffisait pas : le plateau laisse une réserve au reste de la page (dames 568 → 528 px, solitaire 568 → 536 px, terrain des taupes 990 → 941 px entre 740 et 900 px de haut). Bataille : commandes du chantier sur deux colonnes, case de 34,1 → 33 px. Trouvé en plus : au solitaire à 1366 × 650, le plateau passait sous le pli avec la barre du temps par coup. |
| E4 | reproduit, corrigé | Visée des Taupes fermée sur `resize` et `orientationchange`, jeu rendu. Sur téléphone, le repli de la barre d'adresse déclenche aussi `resize` : la palette se ferme alors, sans métier dépensé. |
| E5 | reproduit, corrigé — **écart** | `inert` gardait le fondu mais cassait un banc existant ; c'est `visibility` sans délai qui est retenu. Prix : la palette **disparaît d'un coup** à la fermeture ; l'ouverture reste animée. |
| E6 | corrigé (solitaire, morpion, P4) | `max(valeur, env(safe-area-inset-*))`. Vérifié avec des zones sûres injectées dans Chromium, **pas sur un iPhone**. Sans encoche, 1 158 boîtes comparées au commit précédent : aucun écart. |
| E7 | — | Réglé en paysage par E2 ; en portrait, limite physique, non traité. |

## 7. Lot 6 — défauts par jeu

| Id | Statut | Ce qui a changé |
|---|---|---|
| J1 | reproduit pour moitié, corrigé | Un tour de défi n'est plus sauvegardé comme partie libre. **Non reproduit** : « peut inscrire un record » au rechargement. En revanche, le record de pions est inscrit **pendant** le tour de défi lui-même ; non touché, c'est un arbitrage (section 10). |
| J2 | reproduit, corrigé | `typeof r.temps === 'number'`, et un temps absent n'est plus repris comme « 0:00 » imbattable. |
| J3 | reproduit, corrigé — **écart** | Les tuiles sont elles-mêmes des `button` : ignorer `button` aurait coupé les flèches après un clic sur une tuile. Ignorés : `button`, `summary`, `a`, `select`, `input` **hors du bac**. |
| J4 | laissé | Comme demandé. |

## 8. Ce qui reste ouvert (connu, non corrigé)

- **Serveur** : il n'écoute pas l'événement `end` des sockets. Une connexion
  fermée par FIN sans trame de fermeture reste « présente » jusqu'à la sonde de
  vie (25 à 50 s).
- **Morpion, P4** : un joueur assis qui suit une invitation laisse son ancien
  siège occupé jusqu'à expiration ; connexion déjà fermée au changement de mode,
  aucun `quitter` ne part ; la place mémorisée ne porte pas de date (serveur
  injoignable, le panneau revient à chaque ouverture) ; sur l'accueil, le rail
  garde le score et le trait du dernier salon.
- **Bataille** : le brouillon de placement ne survit pas à un rechargement ;
  sans réseau, la place ne peut pas être rendue ; deux onglets du même
  navigateur se disputent la place mémorisée ; après la touche R, la case perd
  le focus.
- **Écrans** : en paysage sur petit téléphone, la colonne de droite dépasse la
  hauteur et la page défile pour atteindre les boutons du bas (morpion, P4,
  bataille) ; à 1366 × 650, dames (696 px), taupes (832 px) et awalé (752 px)
  restent plus hautes que l'écran, plateau entier visible.
- **Tests** : aucun essai sur appareil réel, Safari ou Firefox ; tournois longs
  des machines non relancés.

## 9. Ce que les bancs établissent

Tous dans `jeux-qualite/tests/`, lancés par `node jeux-qualite/tests/tout.js`.

| Domaine | Bancs ajoutés | Contrôles |
|---|---|---|
| Déploiement | `deploiement/deploy.js` | 8 |
| Serveur | `mise-en-ligne.js`, `bataille-depart.js`, `reseau-partage.js`, `redemarrage.js` | 23 + 6 + 6 + 12 |
| Accueil | `site/hors-ligne.js` | 8 |
| Bataille | `revue5.js` (15 bancs) | 159 |
| Morpion, P4 | `revue5.js` (un par jeu) | 53 par jeu |
| Sept jeux | `j1-…`, `j2-…`, `j3-…`, `e4-…`, `e5-…`, `e6-…`, `ecrans/mise-en-page.js` | 13 + 16 + 14 + 17 + 22 + 30 + 70 |

**Recette générale à la tête de la branche : les 30 bancs passent**, sans
échec, dont les tournois courts du morpion et du Puissance 4 (96 contrôles par
jeu) et le banc de mise en page des sept jeux (70 contrôles, avec Archivo comme
avec les polices de repli). Durée : environ quinze minutes.

## 10. Décisions qui restent au propriétaire

Mêmes règles que la section 6 du brief n° 5 : une lettre, une phrase, le cas où
vous changeriez d'avis.

- **Q1 à Q7** du brief n° 5 : vos réponses sont reçues ; le propriétaire n'a
  pas encore tranché. Q1 (longueur des codes) a changé de contexte : le lien
  d'invitation (L5) existe maintenant, et un code de six caractères ne coûte
  plus rien à dicter puisqu'on ne le dicte plus. Votre proposition était « A
  tant que L5 n'est pas livré, B ensuite » : la maintenez-vous ?
- **Q8 — Le record en défi** [`solitaire`]. Un tour de défi joue sur
  l'appareil, au tour de rôle. **A.** Il compte pour le record de l'appareil,
  comme aujourd'hui. **B.** Seule une partie libre compte.
- **Q9 — Le ralenti par réseau** [`serveur.js`]. **A.** Un code par seconde pour
  tout le réseau, comme fait. **B.** Plus large (cinq par seconde), au prix d'un
  balayage cinq fois plus rapide. **C.** Autre, en trois lignes.
- **Q10 — Lot 7** (spectateurs, memory à distance, courses en parallèle, awalé
  et dames à distance) : rien n'est commencé. Par quoi commencer ?

## 11. Quels fichiers relire

Même regroupement que le brief n° 5, un groupe par conversation. Ordre
conseillé, du plus changé au moins changé :

1. `bataille/index.html` (+ module `bataille` du serveur) — +716 lignes
2. `morpion/index.html`, puis `puissance4/index.html` — +338 et +340 lignes,
   même logique dans les deux : relire l'un, survoler l'autre
3. `jeux-serveur/serveur.js` avec `nginx-jeux.conf` et `deploy-jeux.sh` —
   +213 lignes
4. `solitaire`, `taupes`, `memory` — mise en page surtout
5. `site`, `taquin`, `dames`, `awale`, `mots` — quelques dizaines de lignes
