# Solitaire — application de l'arbitrage Q8 (records en trois catégories)

Fichier : `solitaire/index.html`. Départ : `7749f73`. Convention : **[EXÉCUTÉ]** = constaté par un banc (Chromium,
Playwright, page ouverte en `file://`) ; **[LU]** = lu dans le code, non exécuté. Aucun essai sur appareil réel.

## Q8 — Partie classique, contre-la-montre, défi

Banc : `q8-records.js` (27 contrôles).

### Avant [EXÉCUTÉ sur `7749f73`]

13 échecs sur le banc, dont :
- `ECHEC 1 pendant un tour de défi, les records classiques ne bougent pas (avant {"octogone|ortho|libre":35}, pendant {"octogone|ortho|libre":35,"triangle|ortho|libre":11})`
- `ECHEC 2 le classement inscrit le record de défi triangle|ortho|libre = undefined`
- `ECHEC 3 défi abandonné après un tour : aucun record (défis undefined, classiques {"triangle|ortho|libre":10})`

Le record de pions (`records`) était inscrit dans tous les modes sauf le contre-la-montre, donc pendant chaque tour de
défi, y compris d'un défi abandonné ; il n'existait aucune catégorie défi.

### Changé

- `records` = **partie classique** : inscrit seulement en mode libre **et** sur un plateau ouvert en mode libre
  (`modePartie`, fixé par `reset()` et par la reprise d'une sauvegarde). Sans ce second contrôle, quitter un défi ou un
  contre-la-montre pour le mode libre repeignait le record avec le plateau de l'ancien mode encore affiché : le banc l'a
  trouvé (défi abandonné → record classique de 10 pions) après une première correction.
- `temps` = **contre-la-montre** : inchangé (meilleur temps pour atteindre l'objectif).
- `defis` = **défi**, nouveau : `{ pions, temps }` du gagnant, par plateau | diagonales | rythme, inscrit **au classement**
  d'un défi mené à son terme (moins de pions, puis temps en secondes). Un défi abandonné n'atteint jamais le classement ;
  le classement n'est jamais rouvert par un rechargement (le défi ne se reprend pas, J1) : une seule inscription.
- Sauvegarde : clé `defis` ajoutée à la même entrée `localStorage` (`solitaire-octogone.v3`, pas de changement de
  version). Lecture par `tableDefis` : catégories connues seulement, entiers 0..99 pions et 0..359 999 s, objets exacts,
  tout le reste jeté. Une sauvegarde sans `defis` (d'avant) garde ses `records` comme records classiques.
- Affichage : la case « Record » existante montre la catégorie du mode en cours — « Record » (libre), « Meilleur temps »
  (contre-la-montre, inchangé), « Record défi » (défi). La valeur du défi a la même forme que le record classique
  (« 13 pions ») ; le temps, qui ne sert qu'à départager, est dans l'infobulle et le texte lu (`aria-label`,
  « 13 pions en 59:59 »). Aucune case ni ligne ajoutée.

### Après [EXÉCUTÉ]

- `q8-records.js` : tout passe (27 contrôles) — 1. records classiques intacts pendant un tour et après le classement ;
  2. record de défi = gagnant, un seul, sauvegardé, non remplacé par un défi moins bon ; 3. défi abandonné après un tour,
  ou par rechargement en plein tour : aucun record ; 4. deux rechargements : rien d'inscrit, rien de perdu ;
  5. sauvegarde d'avant : records classiques et meilleur temps repris, aucun record de défi inventé ; 6. quatre
  sauvegardes hostiles (chaîne, tableau, valeurs négatives, non entières, infinies, `__proto__`, catégorie inconnue,
  `null`) : page jouable, aucune erreur, records de défi nettoyés ; 7. le libellé suit le mode ; 8. non-régression libre et
  contre-la-montre ; 9. 320 × 568, 740 × 360, 568 × 320 en défi avec un record : la case ne déborde pas, même hauteur que
  « Pions », page sans défilement horizontal.
- Bancs existants : `lot-j.js`, `objectifs.js`, `j1-defi-rechargement.js`, `e6-encoche.js` passent.
- `jeux-qualite/tests/ecrans/mise-en-page.js solitaire` : passe avec Archivo et avec `--repli` (320 × 568 : scrollWidth
  320/320 ; 740 × 360 : plateau 344 × 344, bas 352/360).
- Captures regardées (320 × 568 clair, 740 × 360 sombre, avec record de défi) : rendu propre. À 320 px, le libellé
  « Record défi » passe sur deux lignes dans sa case (la rangée des statistiques prend environ 12 px de plus en défi).
  Sur portable (1100 px), la valeur passe sur deux lignes, **exactement comme le record classique aujourd'hui**
  (« 13 pions », case de 55 px, mesuré identique sur `7749f73`).

### Reste

- Les records classiques existants ont pu être gonflés par des tours de défi joués avant cette version : impossible à
  distinguer, ils restent classiques (décision du propriétaire).
- Le nom du gagnant n'est pas gardé avec le record de défi (choix fait seul : pas de donnée nominative en mémoire locale
  sans demande).
- `solitaire/README.md` parle encore d'un seul record (fichier hors de ma part, non modifié).
- Le temps du record de défi n'est visible qu'à l'infobulle (souris) et au lecteur d'écran ; au doigt, on ne le voit
  pas hors du classement.
