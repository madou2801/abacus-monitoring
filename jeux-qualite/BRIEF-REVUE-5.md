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
7. Les codes de salon font toujours **quatre caractères** (voir section 6).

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

## 6. Arbitrages en attente du propriétaire

Ce ne sont pas des bugs ; votre avis argumenté est bienvenu.

1. Codes de salon à **six caractères** au lieu de quatre.
2. **Niveau 1 des Taupes** : élargir la fenêtre de 8 px à 16–20 px (trois
   ajustements chiffrés dans le rapport) ou laisser.
3. **Niveau 3 des Taupes** : quota ou cadence à revoir.
4. Sortie des Taupes comptée même sans sol sous la taupe.
5. Polices Google Fonts, ou autonomie stricte hors ligne.
6. Force des niveaux moyen et difficile du Puissance 4, relevée par la
   correction des bornes : la garder ou réajuster le bruit.
7. Les Dames ne se jouent pas à distance.

## 7. Ce qui n'a pas été fait

- Aucun essai sur Firefox, Safari, ni sur un téléphone réel.
- Aucun essai de charge du serveur au-delà des plafonds unitaires.
- Aucun déploiement : rien de tout cela n'est en production.
- Le corpus tactique « coup par coup » demandé pour les machines n'existe pas ;
  seuls des tournois ont été joués.
- 32 constats des vagues 1 à 3 sans verdict retrouvé (voir le registre).
