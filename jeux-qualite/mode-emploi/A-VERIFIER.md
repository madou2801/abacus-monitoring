# Mode d'emploi : points à vérifier

Ces points sont restés hors du mode d'emploi, ou y figurent avec prudence,
parce qu'ils n'ont pas été confirmés en jouant, ou parce que le code et les
textes ne disent pas la même chose. Les essais ont été faits avec Chromium
(Playwright), sur `http://127.0.0.1:3981/` servi par `jeux-serveur/serveur.js`.

## Installation et hors ligne (non essayés)

1. **Installation sur l'écran d'accueil.** Le manifeste et l'icône existent
   (`site/manifest.webmanifest`, et un manifeste par jeu), mais
   l'installation n'a été essayée sur aucun téléphone. Le mode d'emploi
   reste général (« la commande du navigateur prévue pour cela »).
2. **Jeu hors ligne.** Les service workers ne s'enregistrent qu'en HTTPS ou
   sur `localhost` ; les essais tournaient sur `127.0.0.1` en HTTP, donc le
   hors-ligne n'a pas été observé. Chaque jeu a son propre `sw.js` : il faut
   en principe avoir ouvert chaque jeu une fois en ligne. À confirmer sur le
   site déployé.

## Textes qui ne disent pas la même chose que le code

3. **Longueur du code de salon.** La page d'accueil (« un salon à quatre
   lettres ») et `jeux-serveur/README.md` (« un code de quatre lettres »)
   parlent de quatre lettres. Le serveur tire six signes, lettres et
   chiffres (`LONGUEUR_CODE = 6`) ; essai : code `CXAVM8`. Le mode d'emploi
   dit « six signes ».
4. **`jeux-serveur/README.md`** dit que seuls `site/`, `solitaire/`,
   `puissance4/` et `morpion/` sont servis ; `serveur.js` sert les dix jeux.
5. **`solitaire/README.md`** parle de polices Google Fonts ; les pages
   utilisent des polices hébergées par le site (`/polices/`).
6. **Bataille navale, règle du jeu :** « Les navires ne se touchent pas : ils
   peuvent être côte à côte » se contredit. Le code (`chevauche`) n'interdit
   que le chevauchement ; le mode d'emploi dit « côte à côte, mais pas se
   chevaucher ».
7. **Bataille navale, règle du jeu :** « Le bouton Horizontal le fait
   pivoter ». Le libellé du bouton affiche l'orientation en cours
   (« Horizontal » puis « Vertical » après un appui).
8. **Les Taupes, règle du jeu :** coquille « Bloqueuse s'plante ».

## Observations à l'écran

9. **Puissance 4 à distance :** sur l'écran « En attente de votre
   adversaire », le bandeau affiche déjà « Léa — À vous de jouer » alors que
   personne n'a rejoint (capture `puissance4-3`).
10. **Taquin :** le verdict écrit « 1 coups » au singulier (vu sur une
    position posée par le crochet d'essai, pas en partie réelle).
11. **Memory à plusieurs :** le joueur qui ne joue pas affiche « paire » sous
    son nom (capture `memory-1`) ; le sens de ce libellé n'est pas évident.

## Vérifié seulement dans le code

12. **Clavier.** Les touches citées viennent du code (gestionnaires
    `keydown`) et des règles. Seules les flèches du Taquin ont été essayées
    au clavier. Pour Les Taupes, il faut d'abord atteindre le terrain avec
    Tab (le `canvas` a `tabindex="0"`) : non essayé.
13. **Force des niveaux de la machine.** Les descriptions (Mousse, Officier,
    Amiral ; Expert à Puissance 4 ; Fort au Morpion) reprennent les règles du
    jeu, sans mesure.
14. **Qui commence la manche suivante** à l'Awalé et à la Bataille navale :
    le code tient un « ouvreur », non décrit dans le mode d'emploi.
15. **Memory :** « touchez n'importe où pour retourner les cartes tout de
    suite » vient de la règle, non essayé.
16. **Reprise de la place à distance après une coupure** (jeton gardé dans
    le navigateur) : lu dans le code, coupure non simulée.

## Vérifié en jouant

- Reprise après rechargement : Solitaire (position et annulation conservées),
  Taquin (position, coups et temps ; l'annulation est perdue). Dames : lu
  dans le code (`sauver` garde le damier).
- Lien d'invitation Puissance 4 : un second navigateur ouvert sur
  `?salon=CODE` entre directement dans le salon.
- Aperçu au doigt du Morpion, loupe des Taupes, double toucher de tir et
  placement de la Bataille navale, tracé au doigt et à la souris des Mots
  mêlés.
