# Prompts pour ChatGPT : images des jeux

Chaque bloc se colle tel quel dans une **nouvelle** conversation ChatGPT. Le
premier bloc (« règles communes ») se colle **avant** chacun des autres, pour
que toutes les images aient le même style.

Pourquoi ces règles : chaque jeu est un seul fichier HTML léger, qui doit
rester rapide sur téléphone et fonctionner hors ligne. Les images reçues
seront redessinées en SVG (quelques Ko) ou, pour les rendus en matière (bois,
plastique), réduites en WebP de 10 à 40 Ko et intégrées au fichier. Un style
plat et lisible en petit rend ce travail possible sans trahir le dessin.

---

## Règles communes (à coller en tête de chaque demande)

```
Tu crées des illustrations pour « La Récré », un site de jeux de société en
ligne, sobre et chaleureux, joué surtout sur téléphone.

Style imposé pour toutes les images :
- Illustration vectorielle plate, aplats de couleur, contours nets et
  légèrement arrondis, ombres très discrètes (une seule teinte plus sombre),
  aucun dégradé complexe, aucune texture photographique sauf mention contraire.
- Lisible à 48 px comme à 512 px : formes simples, peu de détails fins.
- Palette de base : encre #181C19, laiton #B5862F et #735518, jade #26654C,
  pierre #E2E4DF, papier #F1F2EE. Les couleurs propres au jeu sont données
  dans chaque demande.
- Fond transparent, sujet centré et entier, sans texte, sans logo, sans
  cadre, sans décor sauf mention contraire.
- Tout est original : aucune ressemblance avec un jeu, une marque, un
  personnage ou un produit existant.
- Format : PNG carré 1024 × 1024, fond transparent. Une image par sujet,
  toutes cohérentes entre elles (même épaisseur de trait, même lumière venant
  du haut à gauche).
```

---

## 1. Bataille navale : les cinq navires, vus du dessus

```
Crée cinq navires de guerre stylisés, vus exactement du dessus (vue
verticale, proue vers la droite), pour un jeu de bataille navale sur grille.
Chaque navire doit pouvoir être posé sur une rangée de cases carrées : sa
longueur correspond à un nombre de cases, sa largeur à un peu moins d'une
case.

- Porte-avions : 5 cases de long, pont plat avec une piste et un îlot.
- Croiseur : 4 cases, deux tourelles.
- Contre-torpilleur : 3 cases, une tourelle, silhouette effilée.
- Sous-marin : 3 cases, coque ronde, kiosque au centre.
- Torpilleur : 2 cases, petit et vif.

Couleurs : coque gris-bleu #5E6B73 et #46525A, pont #8C979D, détails laiton
#B5862F. Chaque navire sur une image PNG en format allongé (longueur = nombre
de cases × 200 px, hauteur 200 px), fond transparent.

Puis, en images séparées carrées 512 × 512 sur fond transparent :
- un impact « touché » : petite explosion orange et jaune (#E8A33A, #C4442A)
  avec fumée grise, vue du dessus, qui tient dans une case ;
- un « à l'eau » : éclaboussure blanche et bleue (#2E6D87) en couronne ;
- un navire « coulé » : la même explosion, plus grande, avec de la fumée
  noire, pour couvrir tout un navire.
```

## 2. Solitaire : le plateau en bois et les billes

```
Crée un plateau de solitaire (jeu de billes à sauter), vu exactement de
dessus, en bois clair verni (#C9A272, veinage discret #A97F4E), avec des
trous ronds creusés disposés en croix de 33 trous (7 × 7 sans les coins de
2 × 2). Bords du plateau légèrement arrondis, une ombre douce sous le plateau.
Ici une texture de bois discrète est permise, mais reste simple.

Sur des images séparées, fond transparent, 512 × 512 :
- une bille en verre couleur laiton (#B5862F), avec un reflet blanc, vue de
  dessus ;
- la même bille sélectionnée, légèrement soulevée, avec un halo jade
  (#26654C) ;
- un trou vide seul (pour composer d'autres formes de plateau).
```

## 3. Puissance 4 : la grille et les jetons

```
Crée, vu de face :
- un jeton rond et épais rouge brique (#C4442A) et un jeton jaune laiton
  (#E0B53A), chacun avec un léger relief sur le bord et un motif concentrique
  discret au centre ; PNG 512 × 512 fond transparent, un fichier par couleur ;
- une case de grille : un carré bleu nuit (#22455A) percé d'un trou rond,
  bords arrondis, qui se répète sans couture pour former une grille de
  7 colonnes × 6 rangées ; PNG 512 × 512, le trou transparent ;
- une ligne de victoire : un trait lumineux jade (#26654C) qui traverse
  quatre jetons alignés, sur fond transparent.
```

## 4. Morpion : les pions en figurines

```
Crée deux pions de morpion en forme de petites figurines de bois peint,
vues de dessus avec un léger trois-quarts :
- la croix : bois teinté encre (#181C19), arêtes arrondies ;
- le rond : un anneau épais en bois teinté laiton (#B5862F).
PNG 512 × 512, fond transparent, un fichier par pion. Ajoute pour chacun une
variante « posée » avec une petite ombre portée, et une variante « gagnante »
avec un halo jade (#26654C).
Crée aussi une case de plateau : un carré de papier épais (#F1F2EE) au bord
légèrement usé, qui se répète sans couture.
```

## 5. Dames : les pions et le damier

```
Crée des pions de jeu de dames vus de dessus : disques épais à rainures
concentriques, un en bois clair (#E8D2B0), un en bois sombre (#4A331D).
Pour chacun, une variante « dame » : deux pions empilés vus de dessus, avec
une petite couronne gravée en laiton (#B5862F) au centre.
Crée une case claire (#EADBC2) et une case sombre (#7A5534) en bois, carrées,
qui se répètent sans couture pour un damier de 10 × 10.
PNG 512 × 512, fond transparent pour les pions.
```

## 6. Awalé : le plateau et les graines

```
Crée un plateau d'awalé vu de dessus : une planche de bois sombre (#6B4A2A)
avec deux rangées de six creux ronds et un grand creux à chaque extrémité,
style artisanal simple. Crée aussi une graine seule (forme de petit galet
brun-gris, #8A7A66, avec un reflet), puis un petit tas de 4 graines et un tas
de 12 graines, chacun pour tenir dans un creux. PNG, fond transparent.
```

## 7. Memory : le dos des cartes

```
Crée le dos d'une carte de memory : rectangle aux coins arrondis (rapport
3:4), fond papier (#F1F2EE), motif géométrique régulier en laiton (#B5862F)
et jade (#26654C), un petit losange au centre. Une version « retournée en
cours » légèrement inclinée. PNG 768 × 1024, fond transparent.
```

## 8. Taquin : les tuiles

```
Crée une tuile carrée de taquin en bois clair (#D8BE94), bords biseautés,
légère ombre, sans chiffre (les chiffres seront ajoutés par le jeu), et la
case vide (creux sombre #4A331D). PNG 512 × 512.
```

---

## Les sons

ChatGPT ne produit pas de fichiers son fiables. Les sons (tir à l'eau,
explosion, navire coulé, bille qui saute, jeton qui tombe, victoire) seront
**synthétisés dans la page** avec l'API audio du navigateur : aucun fichier,
quelques centaines d'octets de code, et un bouton « son » coupé par défaut,
que le joueur active (les téléphones interdisent de toute façon le son avant
un premier geste).
