# Styles au choix — consigne commune aux huit jeux

Le joueur choisit l'apparence du jeu dans ses réglages. Quatre styles :

| Clé          | Nom affiché          | Source                                             |
|--------------|----------------------|----------------------------------------------------|
| `classique`  | Classique            | le dessin actuel du jeu, dans la page (par défaut) |
| `moderne`    | Moderne              | `styles/v1/moderne/<jeu>/*.webp`                   |
| `realiste`   | Matières réalistes   | `styles/v1/realiste/<jeu>/*.webp`                  |
| `annees50`   | Années 1950          | `styles/v1/annees50/<jeu>/*.webp`                  |

Les images (WebP, 37 pièces par style, de 134 à 259 Ko par style, 20 à 90 Ko
par jeu) sont déjà dans le dépôt : `styles/v1/<style>/<jeu>/<pièce>.webp`.
Le serveur les sert en `image/webp`, gardées un an (`immutable`) : le dossier
`v1` porte la version, une image ne change jamais sous ce nom. Les scripts de
mise en ligne copient le dossier. Banc : `jeux-qualite/tests/styles/fichiers.js`.

## Pièces disponibles

- **bataille** : `porte-avions` (5 cases, 640×128), `croiseur` (4), `contre-torpilleur` (3), `sous-marin` (3), `torpilleur` (2) — vus de profil (réaliste, années 50) ou de dessus (moderne), 128 px de haut par case, fond transparent, proue à droite ; `touche` (éclat d'explosion), `coule` (grosse explosion), `a-leau` (gerbe d'eau), 192×192.
- **solitaire** : `plateau-33-trous` (768×768, plateau complet en croix), `bille`, `bille-selectionnee`, `trou-vide` (192×192).
- **puissance4** : `case-percee` (case du cadre avec son trou), `jeton-jaune`, `jeton-rouge` (192×192), `ligne-victoire` (trait horizontal, 768 de large, rogné).
- **morpion** : `case-papier` (fond de case), `croix-posee`, `croix-gagnante`, `croix-neutre`, `rond-posee`, `rond-gagnante` (rond cerclé de vert), `rond-neutre` (192×192).
- **dames** : `case-claire`, `case-sombre` (textures), `pion-clair`, `pion-sombre`, `dame-clair`, `dame-sombre` (192×192).
- **awale** : `plateau` (768 de large, rogné, 2 rangées de 6 creux + 2 greniers), `graine` (256×256, beaucoup de marge transparente), `tas-4`, `tas-12`.
- **memory** : `dos` (dos de carte, 288×384), `retournement` (carte inclinée, pour l'animation du retournement si utile).
- **taquin** : `tuile` (tuile vierge, le numéro reste écrit par la page), `case-vide` (192×192).

Une pièce n'a pas à être utilisée si elle ne sert pas le jeu (ex. `tas-12`) :
le dire dans le rapport.

## Règles

1. **Classique reste le défaut** et ne change pas d'un pixel : aucune image
   chargée, aucune requête nouvelle tant que le joueur n'a pas choisi un autre
   style.
2. **Un seul réglage pour tout le site** : `localStorage['recre.style']`
   (`classique` | `moderne` | `realiste` | `annees50`). Un choix fait dans un
   jeu vaut pour les autres. Valeur inconnue ou stockage indisponible
   (navigation privée, `try/catch`) → classique.
3. **Le choix** se fait dans les réglages existants du jeu (ou un petit
   bouton « Style » dans l'en-tête si le jeu n'a pas de réglages) : quatre
   boutons radio avec leur nom, utilisables au clavier et au lecteur d'écran.
   Changer de style en cours de partie ne touche pas la partie.
4. **Chargement** : à la sélection (ou à l'ouverture si un style est
   mémorisé), précharger les images du jeu (`new Image()`, `decode()` quand
   il existe), puis seulement appliquer le style — pas de pièces à moitié
   dessinées. Pendant le chargement, le jeu reste jouable en classique. Si une
   image échoue (hors ligne, 404) : rester ou revenir en classique et le dire
   dans la zone d'état existante (« Le style X n'a pas pu être chargé, retour
   au style classique. »), sans effacer le choix mémorisé (il sera retenté à
   la prochaine ouverture).
5. **Chemin relatif** : `../styles/v1/<style>/<jeu>/<pièce>.webp`, pour que le
   jeu marche à la fois servi par le site et ouvert en fichier.
6. **Mise en page identique** : le plateau garde exactement ses dimensions et
   ses zones cliquables quel que soit le style ; aucun débordement horizontal à
   320 px ; les images s'adaptent à la case (`background-size`, `<image>` SVG
   ou `<img>`, au choix selon la façon dont le jeu dessine). Les libellés
   accessibles (aria-label, textes d'état) ne changent pas.
7. **Lisibilité** : les deux camps restent distinguables (contraste, et pas
   seulement la couleur quand le jeu le fait déjà) ; la case ou pièce
   sélectionnée, le dernier coup, l'alignement gagnant restent visibles dans
   chaque style (ajouter un liseré CSS si l'image seule ne suffit pas).
8. **Hors ligne** : le service worker du jeu met en cache, à la demande, les
   images de style qu'il voit passer : cache commun `styles-v1`, stratégie
   « cache d'abord » pour `/styles/v1/`, jamais purgé par un jeu (comme
   `polices-v1`). Rien n'est téléchargé à l'installation. Monter la version du
   cache du jeu (`<jeu>-vN` → `vN+1`).
9. **Thème sombre** : si le jeu a un thème sombre, le fond autour du plateau
   suit le thème ; les images, elles, ne changent pas.
10. **Mouvement réduit** : toute animation nouvelle respecte
    `prefers-reduced-motion`.
11. **Contraintes inchangées** : un fichier HTML par jeu, ES5 côté page
    (`var`, `function`, pas de flèches, pas de `let/const`, pas de modèles
    `` ` ``), aucune dépendance, aucun build, interface et commentaires en
    français. Conserver `<!--ARTIFACT-START-->` / `<!--ARTIFACT-END-->`. Les
    crochets d'essai `window.__<jeu>` restent compatibles ; y ajouter
    `style()` (clé du style appliqué).

## Bataille navale : touches de modernité

Demandé explicitement par le propriétaire : navires en image, explosions en
image **et en son**.

- Styles image : les navires du joueur apparaissent sur sa grille (image
  étirée sur leurs cases, tournée de 90° quand le navire est vertical) ; ceux
  de l'adversaire seulement quand ils sont coulés. Tir à l'eau → `a-leau`,
  touché → `touche`, coulé → `coule` sur les cases du navire.
- Animation courte (≈ 400 ms) d'apparition de l'explosion et de la gerbe,
  dans tous les styles, y compris classique (sur le dessin actuel), sauf
  mouvement réduit.
- **Son** synthétisé par Web Audio (aucun fichier) : gerbe d'eau (bruit filtré
  bref), touche (détonation courte), coulé (détonation grave plus longue).
  Réglage « Son » **coupé par défaut**, mémorisé dans
  `localStorage['recre.son']` (`oui`/`non`), commun au site. Le contexte audio
  n'est créé qu'au premier geste du joueur après activation. Aucun son quand
  la page est cachée.

## Bancs d'essai attendus (un par jeu, `jeux-qualite/tests/<jeu>/styles.js`)

Contre le vrai serveur (`jeux-serveur/serveur.js`, port propre à chaque banc,
voir la consigne de l'agent), sur `localhost` pour le service worker :

1. Classique par défaut : aucune requête vers `/styles/`.
2. Pour chacun des trois styles image : choix dans les réglages → toutes les
   images du jeu chargées (`naturalWidth > 0` ou équivalent), style appliqué,
   `__<jeu>.style()` juste, plateau aux mêmes dimensions qu'en classique (±1
   px), pas de débordement à 320 px, une partie se joue (quelques coups).
3. Le choix survit au rechargement ; il vaut dans un autre jeu
   (`localStorage['recre.style']`).
4. Hors ligne après un premier choix (serveur arrêté) : les images viennent
   du cache `styles-v1`.
5. Image en échec (route qui renvoie 404) : retour au classique, message
   affiché, partie intacte.
6. Aucune erreur de script dans la console.
7. Bataille en plus : sons coupés par défaut (aucun `AudioContext` créé) ;
   une fois activés, un tir crée le contexte (espionné) ; navires visibles en
   image sur sa grille, navire adverse visible seulement après coulé.

Captures d'écran des quatre styles (320 px et 1280 px) dans
`/tmp/…` à joindre au rapport, à deviceScaleFactor 1.
