# Bancs d'écran sous plusieurs moteurs, et rotation pendant une partie

Pages mesurées : celles de **`7749f73`** (aucune page n'a été modifiée). Tout a
tourné **sous Chromium 158.0.8127.88 seulement** (Playwright, `/opt/pw-browsers/chromium-1243`).

## 1. Firefox et WebKit : pas installés ici, rien n'a été mesuré sous eux

Vérifié avant tout :

```
chromium /opt/pw-browsers/chromium-1243/chrome-linux64/chrome  existe
firefox  /opt/pw-browsers/firefox-1543/firefox/firefox         N'EXISTE PAS
webkit   /opt/pw-browsers/webkit-2359/pw_run.sh                N'EXISTE PAS
```

(`require('playwright').<moteur>.executablePath()` puis `fs.existsSync`.) Consigne :
rien installer. Les deux bancs ci-dessous **sautent proprement** sous ces moteurs :
message « SAUTÉ : le moteur firefox n'est pas installé sur cette machine (attendu :
…). Rien n'a été mesuré. … », code de sortie 0 (un moteur absent n'est pas un banc
cassé). Vérifié pour `firefox` et `webkit`, sur les deux bancs.

**À faire tourner ailleurs** (poste de développement ou CI, pas cette machine) :

```
npx playwright install firefox webkit        # même version de Playwright que celle du dépôt
node jeux-qualite/tests/navigateurs/ecrans-multi.js firefox tous
node jeux-qualite/tests/navigateurs/ecrans-multi.js firefox tous --repli
node jeux-qualite/tests/navigateurs/ecrans-multi.js webkit tous
node jeux-qualite/tests/navigateurs/ecrans-multi.js webkit tous --repli
node jeux-qualite/tests/navigateurs/rotation.js firefox tous --detail
node jeux-qualite/tests/navigateurs/rotation.js webkit tous --detail
```

À savoir pour ce jour-là : WebKit de Playwright **n'est pas Safari iOS** (pas de
barre d'adresse qui se replie, pas de `100dvh` d'iPhone, pas d'encoche réelle) ; il
reste plus proche que Chromium. Firefox de Playwright ne connaît pas `isMobile` :
les bancs ne s'en servent pas (seulement `hasTouch`) ; si `hasTouch` était refusé,
`rotation.js` le dit et continue sans toucher.

## 2. `ecrans-multi.js` : `mise-en-page.js` sous un autre moteur, sans le modifier

`ecrans/mise-en-page.js` fait `const { chromium } = require('playwright')`.
`ecrans-multi.js` remplace, pour ce seul chargement, `require('playwright')` par un
objet dont la propriété `chromium` est le moteur demandé (un `Proxy` sur le module ;
tout le reste est le module d'origine), retire le nom du moteur de `process.argv`,
puis charge `mise-en-page.js`. Jeux, configurations, séries, critères : ceux du
banc d'origine, à l'octet près (`git diff 7749f73 -- jeux-qualite/tests/ecrans` est vide).
Preuve de la substitution : le banc écrit le nom donné par le moteur lui-même
(`moteur fourni à mise-en-page.js sous le nom « chromium » : <BrowserType.name()>`).

**Résultat sous Chromium** (`resultats/ecrans-chromium.log`, `…-repli.log`) :

| Passe | Lignes vertes | Échecs | Polices |
|---|---|---|---|
| `chromium tous` | 70 / 70 (E1 : 14, E2 : 35, E3 : 21 ; 7 jeux) | 0 | Archivo et Bricolage chargées |
| `chromium tous --repli` | 70 / 70 | 0 | repli (Google Fonts coupé) |

Contrôle : la sortie de `ecrans-multi.js chromium tous` (sans ses deux lignes
« moteur… ») et celle de `node ecrans/mise-en-page.js tous` lancé directement
juste après sont **identiques ligne à ligne** (`diff` vide, mesures au dixième de
pixel comprises) : l'enveloppe ne change rien à la mesure.

Cela prouve que l'enveloppe fonctionne ; cela ne dit **rien** de Firefox ni de WebKit.

## 3. `rotation.js` : rotation PENDANT une partie, dix jeux

Pour chaque jeu, téléphone 390 × 844 au doigt (`hasTouch`), page neuve
(`localStorage` vidé), depuis le disque (`file://`) :

1. commencer une partie et **jouer un coup** :
   solitaire `coup()` sur le premier saut possible ; taquin `jouer()` d'une tuile
   voisine du trou ; taupes niveau 2, une taupe sortie reçoit un métier, puis
   **pause** (le jeu est en temps réel : sans pause l'état bouge seul) ; memory une
   carte retournée ; dames premier coup légal joué par `toucher()` (la machine
   répond) ; mots premier mot validé ; awalé premier coup légal (la machine
   répond) ; bataille contre la machine, flotte au hasard, « Je suis prêt », puis
   **vrai clic** sur une case de la mer adverse (la machine répond) ; morpion et
   Puissance 4 en mode « contre la machine », **vrai clic** sur la case centrale /
   la colonne 4 (la machine répond) ;
2. attendre que l'état soit stable (quatre lectures identiques à 800 ms d'écart) ;
3. 390 × 844 → **844 × 390** → **390 × 844** (`setViewportSize`, puis un
   `orientationchange` envoyé par le banc, 700 ms d'attente) ; à chaque position :
   - **état intact** : comparé champ par champ au crochet `window.__<jeu>` (grille,
     trait, coups, scores, flottes, tirs, stock…, sans les chronomètres).
     **Le morpion et le Puissance 4 n'ont pas de crochet `window.__…`** : leur état
     est lu dans le SVG (marques `#markLayer [data-idx]`, pions `#discLayer [data-cell]`
     et leur couleur) ;
   - **plateau dans la fenêtre**, tel quel, sans faire défiler : boîte dans
     0…innerWidth × 0…innerHeight, et `scrollWidth` ≤ largeur demandée ;
   - **aucune erreur de script** (`pageerror` et `console.error`).

**Résultat sous Chromium : 10 / 10** (`resultats/rotation-chromium.log`, avec `--detail`).

Boîte du plateau (px : gauche…droite × haut…bas), avant / couché / revenu :

| Jeu | Debout, avant | Couché 844 × 390 | Debout, après |
|---|---|---|---|
| solitaire | 9,9…380,1 × 299,7…669,9 | 13,2…387,2 × 8…382 | identique à avant |
| taquin | 31…359 × 147,2…475,2 | 31,7…374,3 × 23,7…366,3 | identique |
| taupes | 17…373 × 126…274,4 | 17…654,2 × 9…274,5 | identique |
| memory (16 cartes) | 25,6…364,4 × 141,8…545,1 | 24…325,5 × 16…374 | identique |
| dames | 24,6…365,4 × 239,3…580,1 | 25…381 × 17…373 | identique |
| mots | 24,9…365,1 × 212…552,1 | 25,3…380,7 × 17,3…372,7 | identique |
| awalé | 16…374 × 159,9…342 | 16…522,4 × 35,7…227,6 | identique |
| bataille (mer adverse) | 16…374 × 227,5…585,5 | 16…306 × 33,4…323,4 | identique |
| morpion | 9,9…380,1 × 203…573,2 | 13,2…382,1 × 10,5…379,4 | identique |
| Puissance 4 | 9,9…380,1 × 203…577,2 | 13,2…378,2 × 10,5…379,4 | identique |

Toutes les mises en page reviennent **au pixel près** à leur état d'avant la
rotation ; défilement 0 partout ; `scrollWidth` = largeur de la fenêtre partout.

**Observation (pas un échec du banc)** — bataille, debout : les deux mers sont
empilées ; la mer adverse (celle où l'on tire) tient (227,5…585,5), **sa propre
mer passe sous le pli** (619,8…977,8 pour 844 de haut), avant comme après la
rotation. Ce n'est pas causé par la rotation ; c'est la mise en page portrait
actuelle. Couché, les deux mers tiennent côte à côte (16…306 et 314…604 × 33,4…323,4).
Le critère du banc porte donc sur la mer adverse ; la sienne est relevée à part.

**Défaut du banc, corrigé avant le résultat** : la première version jugeait
l'état stable après deux lectures identiques à 600 ms ; la réponse de la machine
(awalé : animation des graines ; morpion : temps de réflexion) arrivait pendant la
rotation et passait pour une perte d'état (2 faux échecs). Le banc attend
maintenant quatre lectures identiques à 800 ms.

**Contrôle du banc lui-même** (`--temoin`) : la page se recharge à la première
rotation (partie perdue). Résultat : **10 échecs sur 10**, chacun « état changé »
(et, pour la bataille, plateau absent car revenu au placement) : le banc voit bien
une perte d'état.

## Ce que ces bancs ne prouvent pas

- **Rien sur Firefox, WebKit, Safari iOS, Chrome Android réel** : seul Chromium a tourné.
- La rotation est **émulée** : changement de taille de la fenêtre + événement
  `orientationchange` synthétique. `screen.orientation` ne change pas ; pas de barre
  d'adresse qui se replie, pas d'encoche, pas de clavier virtuel ouvert.
- `hasTouch` déclare le doigt ; les clics de `rotation.js` passent par la souris de
  Playwright (`pointerType` souris). Le doigt réel de la bataille (B6 : viser puis
  tirer) n'est pas joué.
- Jeu **local** seulement (pages ouvertes depuis le disque) : la rotation pendant
  une partie **à distance** (morpion, P4, bataille en ligne, avec la connexion
  ouverte) n'est pas couverte.
- Un seul coup par partie, une seule configuration par jeu (la configuration par
  défaut, sauf mode « contre la machine » imposé) ; les configurations multiples
  sont celles de `mise-en-page.js`, qui ne joue pas de coup.

## Fichiers

- `moteur.js` — choix du moteur, saut propre s'il manque.
- `ecrans-multi.js` — `node …/ecrans-multi.js <chromium|firefox|webkit> [arguments de mise-en-page.js]`.
- `rotation.js` — `node …/rotation.js <chromium|firefox|webkit> [<jeu>|tous] [--detail] [--temoin]`.
- `resultats/` — sorties brutes sous Chromium.
