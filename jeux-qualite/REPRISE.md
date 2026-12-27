# La Récré — document de reprise

À lire en premier par toute personne ou IA (Claude, ChatGPT, Gemini, Codex)
qui reprend le projet. Il décrit l'état **vérifié** du dépôt à la date
indiquée. Ce qui n'a pas pu être vérifié est écrit comme tel.

- **Établi le** : 2026-12-26, en lecture seule (aucun code de jeu modifié,
  aucun déploiement).
- **Dépôt** : `madou2801/abacus-monitoring`.
- **Branche de travail** : `claude/jeu-solitaire-octogonal-uarhvf`.
- **Tête décrite** : `d3a087f` (« Échecs : nouveau jeu aux règles
  complètes »), identique en local et sur GitHub.
- **Demande de fusion** : n° 16, ouverte, **brouillon**, vers `master`,
  fusionnable sans conflit (`mergeable_state: clean`), contrôle Vercel au vert,
  aucun fil de relecture, un seul commentaire (le robot Vercel).

## 0. Mise à jour du 2026-12-27 (prime sur les sections suivantes)

- **Version candidate figée** : le commit qui porte cette mise à jour
  (`git log -1 --format=%H -- jeux-qualite/REPRISE.md`) ; son empreinte exacte
  est en tête de chaque paquet de contre-revue. L'étiquette git n'a pas pu être
  poussée (connexion coupée par le serveur à chaque essai) : aucune étiquette.
  La recette générale a été jouée sur `00fda0d` : **71 bancs sur 71, 1 711
  contrôles** (`node jeux-qualite/tests/tout.js --long`), en Chromium sans
  affichage seulement : Firefox et WebKit ne sont pas installés sur la machine,
  aucun téléphone réel. Les commits suivants ne touchent que la documentation.
- **Toujours rien de fusionné ni de déployé.** La demande n° 16 reste en
  brouillon et ne doit pas être fusionnée (`master` = production Vercel du
  CRM).
- **Décisions D1 à D8** (registre §13 et §15) :

| Décision | État |
|---|---|
| D1 recherches limitées | appliquée (`07a53ca`) ; codes `SALON_COMPLET`/`JEU_INCOMPATIBLE` distincts : à trancher |
| D2 manche et numéro obligatoires | appliquée, serveur `2a97db5` et pages `63e3fc5` |
| D3 compatibilité du protocole | appliquée (`262c07e`) ; note au lieu du panneau bloquant face à un serveur plus récent : à valider |
| D4 sauvegarde périodique | appliquée (`5d975b0`) ; fenêtre de perte 5 s (coup) / 250 ms (transition) ; valeurs à valider |
| D5 rotation `HEALTH_API_KEY` | procédure prête (`securite/ROTATION-HEALTH_API_KEY.md`), **exécution sur GO** ; dépôt public : clé exposée |
| D6 domaines et préproduction | modèles prêts (`jeux-serveur/domaines/`), **rien de réservé, DNS et certificats sur GO** |
| D7 dépôt séparé `madou2801/la-recre` | plan prêt (`jeux-qualite/MIGRATION-DEPOT.md`), essai local seulement, **création sur GO** |
| D8 échecs | styles faits, bancs du moteur faits, rapport `jeux-qualite/tests/echecs/RAPPORT.md` ; deux défauts du moteur constatés non corrigés (EC-D1, EC-D2) ; jeu à distance non commencé |

- **Aussi corrigé** : places fantômes, brouillon de placement de la bataille,
  deux onglets, fin de socket, banc du taquin (100/100), banc R7.
- **Documents nouveaux** : `COMPTE-RENDU-REVUE-7.md`, `PLAN-LOT-7.md` (ordre
  7A à 7F, lot non commencé), `MIGRATION-DEPOT.md`, `paquets-cibles.js`
  (paquets ciblés avec SHA-256 : `node jeux-qualite/paquets-cibles.js <dossier>
  --recette="…"`).
- **Lancer deux recettes en même temps** sur une machine : `RECETTE_PORT=<port>`.

## 1. Contraintes permanentes (fixées par le propriétaire)

- Un fichier HTML par jeu, ES5 côté page, Node natif côté serveur, **aucune
  dépendance, aucune étape de construction**, interface et commentaires en
  français.
- Garder les repères `<!--ARTIFACT-START-->` / `<!--ARTIFACT-END-->` des pages.
- **Aucun déploiement** (production ou préproduction) sans accord explicite du
  propriétaire, donné pour cette opération précise.
- Commits uniquement sur la branche de travail ; demandes de fusion en
  brouillon ; jamais de réécriture d'historique sans accord.
- Une revue reçue est inscrite au registre **avant** toute correction ; une
  correction = un banc qui échoue avant et passe après, puis la recette.
- Jamais d'adresse électronique ni de donnée personnelle du propriétaire dans
  le dépôt ou vers un service extérieur.

## 2. Écart avec le dernier état de référence communiqué

Le dernier état communiqué aux relecteurs était `7749f73` (fin des lots 1 à 6,
30 bancs sur 30, dix jeux, trois jeux à distance, compte rendu n° 6). Depuis :
**87 commits** sur la branche. En résumé :

| Période | Commits | Contenu |
|---|---|---|
| 10–11 déc. | `22bad45` → `f51867b`, `e5752d1`, `054acad`, `87ea7ae` | Arbitrages Q1 à Q9 appliqués (détail en section 5), protocole 2, seaux à jetons, sauvegarde des salons, compression, reprise, 4001, lien d'invitation |
| 11 déc. | `be83b8f`, `2953aaf`, `abf3208` | Préproduction **préparée, non déployée** ; bancs de charge (20 à 1 000 connexions, endurance 1 h) ; navigateurs (Chromium seul) |
| 11 déc. | `cc8f8ff`, `08e550e`, `67c2689` | Plan du lot 7 et décisions du propriétaire ; compte rendu des arbitrages |
| 11–13 déc. | `b4c32e3`, `ed66272`, `2ea7479` → `268d438` | Mascotte des Taupes ; images des trois styles (`styles/v1`) ; style au choix dans 8 jeux ; mode d'emploi illustré ; bataille : navires et explosions en image, sons ; placement sans contradiction |
| 13 déc. | `3bd1517`, `adcd84e`, `8120458`, `20c0adb`, `a0e25a3` | Petites corrections de textes ; code de salon à six signes dans les notices |
| 19 déc. | `c2cae40` | Bouton « ← Jeux » dans les dix jeux (retour à l'accueil) |
| 19 déc. | `d3a087f` | **Onzième jeu : échecs** (contre la machine, à deux sur le même écran) |

**Lot 7 : non commencé** (seul le plan existe, `PLAN-LOT-7.md`).

## 3. Inventaire

| Élément | État constaté |
|---|---|
| Branche active | `claude/jeu-solitaire-octogonal-uarhvf` |
| HEAD local / distant | `d3a087f` / `d3a087f` |
| Modifications non commitées | aucune |
| Autres branches du projet | dix branches locales `worktree-agent-*` (agents d'appoint), **toutes propres et déjà fusionnées** dans la branche de travail ; aucune poussée sur GitHub. Les autres branches distantes (`master`, `feat/recrutup`, `crm-prod-backup-20260730`, etc.) ne concernent pas La Récré. |
| Branche cible | `master` : dernier commit `db20c7d` (15 juil. 2026), **sert aussi à d'autres projets** (CRM, COMMS) et est reliée au projet Vercel `crm-monpermiscpf` |
| Version en production (VPS) | **non vérifiable d'ici** : l'hôte n'est pas joignable depuis l'environnement de travail. Aucune trace d'un déploiement des jeux dans le dépôt ; `PREPRODUCTION.md` dit « rien de ceci n'a été exécuté ». |
| Versions publiées | Pages de démonstration sur claude.ai (artefacts privés), à jour de `d3a087f` : accueil `MSvRjhwZ4zMXwUsKjGdsuZ`, solitaire `2b8mCsapdxUZ2Ugtr67DPR`, puissance 4 `AYTFALy1ubE5r6VuisE2B6`, morpion `Da4sZFiUyT5k7W1S2whnvW`, taupes `8ymR4iMctiwLYXXCzT11Gq`, bataille `EgXNrDeQVsn4ZQVYJjFLfX`, taquin `P99Wn26nMwKpzneqZyG1bW`, memory `Kcxro9UJh9x3jizQdoinQx`, awalé `MQFZeGVfUZy5gnAcnZSTa5`, mots `5w2CBUHYB5wkdt22Ej6Dfb`, dames `9xKE7hwmXMFN2v2Yj3TVwi`, échecs `1YT5p6Jqd3mGo1wCxEWdx8` (adresse `https://claude.ai/artifact/<id>`). Sans serveur : **le jeu à distance n'y fonctionne pas**. Prévisualisations Vercel automatiques de la branche (projet `crm-monpermiscpf`), non destinées aux jeux. |
| Sauvegardes | L'historique git (branche poussée). Côté VPS, prévues mais non vérifiables : `precedent/` (version précédente gardée par `deploy-jeux.sh`, retour par `retour-arriere.sh`) et `salons.json` (salons écrits toutes les 5 s, aux transitions et à l'arrêt depuis D4). |
| Bancs d'essai | `jeux-qualite/tests/` : 128 fichiers `.js` dans 20 dossiers ; la recette (`tests/tout.js`) en lance **59** (les lanceurs de Taupes, morpion et Puissance 4 en enchaînent d'autres) ; 2 bancs longs (`--long`). |
| Registre des anomalies | `REGISTRE-ANOMALIES.md`, **dernière mise à jour le 2026-12-09** (`136a180`). Les constats de la revue générale (D, S, B, L, E, J du compte rendu n° 6) et les écarts des arbitrages n'y sont **pas** inscrits : ils sont dans les comptes rendus. À régulariser (section 7). |
| Comptes rendus et briefs | `BRIEF-REVUE-5.md` (`b20ae3c`), `COMPTE-RENDU-REVUE-6.md` (`7749f73`), `COMPTE-RENDU-ARBITRAGES.md` (`08e550e`, le plus récent), `PLAN-LOT-7.md` (`67c2689`), `PREPRODUCTION.md`, `STYLES.md`, `PROMPTS-IMAGES.md`, `mode-emploi/`, `tests/RAPPORT-MORPION-P4.md`, `tests/taupes/RAPPORT.md` |
| Paquets de revue | Produits à la demande : `node jeux-qualite/paquets-revue.js <dossier>` (non rangés dans le dépôt). |

## 4. État des onze jeux

« Version » = version du cache du service worker (`<jeu>/sw.js`), qui change à
chaque livraison d'une page. Tous les jeux ont reçu le bouton « ← Jeux »
(`c2cae40`). Recette du 2026-12-26 sur `d3a087f` : 58 bancs sur 59, voir section 6.

| Jeu | Version | Modes | À distance | Corrections marquantes (commits) | Bancs | Ouvert / risques | Reste à faire |
|---|---|---|---|---|---|---|---|
| Solitaire | v5 | libre, contre-la-montre, défi à plusieurs (même appareil) ; 5 plateaux ; style au choix | non (course prévue lot 7.5) | lot J01–J18 `cf76dd5` ; J1, J2 ; records en 3 catégories Q8 `6846216` ; Style replié `268d438` | lot-j, objectifs, j1, e6, q8-records, styles | record de défi : temps seulement en infobulle ; anciens records classiques possiblement gonflés par des défis (indiscernables) | course (lot 7.5) |
| Taquin | v4 | 3×3, 4×4, 5×5 ; style | non (course 7.5) | J2 record zéro, J3 flèches et focus, singulier « 1 coup » `adcd84e` | taquin, j2, j3, styles | banc `styles.js` instable (≈ 1 fois sur 3 à 5), jeu non en cause | course (7.5) |
| Awalé | v4 | contre la machine (3 niveaux), à deux même écran ; style | non (**premier du lot 7**, 7.1) | style `ce0c30b` | interface, styles ; tournoi en `--long` | à 1366 × 650, plus haut que l'écran | à distance + banc comparatif page/serveur |
| Memory | v4 | 1 à 4 joueurs même écran, 4 tailles ; style | non (7.3, information cachée) | « paire(s) trouvée(s) » `8120458` ; style `0f8ffb9` | memory, styles | — | à distance 2–4 joueurs |
| Mots mêlés | v3 | 3 tailles, thèmes | non (course 7.5) | — | grilles-et-interface | pas de style image (non prévu) | course (7.5) |
| Dames | v4 | contre la machine (3 niveaux), à deux ; couleur ; style | non (7.4, Q7) | style `4a7c199` ; sourcil masqué < 1180 px (`c2cae40`) | regles, interface, styles ; tournoi en `--long` | à 1366 × 650, plus haut que l'écran | à distance + banc comparatif |
| Morpion | v5 | à deux, contre la machine (3), **en ligne** ; 3×3 et 11×11 ; rythme ; style | **oui** (protocole 2) | protocole 2, 4001, reprise, invitation `054acad` ; style `084800f` ; « attend son adversaire » `3bd1517` | lanceur `morpion/tout.js` (15 fichiers dont arbitrages, revue5, ligne, transitions, tournoi court), styles | ancien siège occupé après une invitation suivie ; place mémorisée sans date ; R3-02 (Fort jamais vaincu en 3×3) non vérifié exhaustivement ; paysage petit téléphone : colonne qui défile | trancher l'incohérence « vieux serveur » (section 7) ; spectateurs (7.2) |
| Puissance 4 | v5 | à deux, machine (4 niveaux), **en ligne** ; 3 grilles ; rythme ; style | **oui** | Moyen adouci Q6 `e1ea336` ; mêmes correctifs réseau que le morpion ; style `43daa8d`, `c3f2f56` | lanceur `puissance4/tout.js` (11), styles | mêmes points que le morpion | idem morpion |
| Bataille navale | v4 | machine (3 niveaux), à deux, **en ligne** ; 2 mers ; style ; sons coupés par défaut | **oui** (information cachée côté serveur) | protocole 2 `87ea7ae` ; tir en deux temps au doigt ; placement côte à côte `5a1737d` ; style et images `537fbfb`, `c913e70` | 30 fichiers (jeu, serveur, en-ligne, revue5, 8 arbitrages, styles…) | brouillon de placement perdu au rechargement ; deux onglets se disputent la place ; joue face à un vieux serveur (le morpion refuse) | spectateurs (7.2) |
| Taupes | v3 | 3 niveaux | non | perceuse INT-01 ; Q2 banquette `04b70ea`, Q3 `eccf437`, Q4 `1e17766` ; mascotte `b4c32e3` ; carte de victoire `dbb05af` ; coquille `20c0adb` | lanceur `taupes/tout.js` (19 fichiers) | C4-08 : 110 ms de fondu où la palette prend le focus ; à 1366 × 650 plus haut que l'écran ; pas de style image (non prévu) | — |
| **Échecs** (nouveau) | v1 | machine (Débutant, Habitué, Expert), à deux même écran ; couleur | non | jeu entier `d3a087f` (règles complètes, promotion, nulles, notation française) | regles (29), interface (21), mise-en-page E1–E3 | **jamais relu par un tiers** ; pas de style image ; pas de jeu à distance | revue externe ; style et jeu à distance seulement si demandés |

Accueil (`site/`, v3) : onze cartes (le banc `site/accueil.js` le vérifie ; le tableau de `README.md` dit encore « dix »).
Serveur (`jeux-serveur/serveur.js`) : protocole 2, trois jeux (`morpion`,
`puissance4`, `bataille`), tous à deux places.

## 5. Arbitrages Q1 à Q10

Tous ont été **appliqués ou planifiés**. Rien n'est à refaire.

| Q | Décision | Statut | Commits | Banc |
|---|---|---|---|---|
| Q1 | codes de salon à 6 signes (`crypto.randomInt`), codes à 4 encore acceptés, protocole 2 | terminé, vérifié | `7c84401`, `7ebafd7`, `3f43575`, `a0e25a3` | `serveur/q1-protocole.js`, `bataille/arbitrages-q1.js` |
| Q2 | Taupes niveau 1 : banquette de 12 px | terminé, vérifié | `04b70ea`, `2f12bcb` | `taupes/` (lanceur) |
| Q3 | Taupes niveau 3 : solution tolérante, quota inchangé | terminé, vérifié | `eccf437` | `taupes/` |
| Q4 | Taupes : sortie par-dessous gardée | terminé, vérifié | `1e17766` | `taupes/` |
| Q5 | polices hébergées par le site | terminé, vérifié | `22bad45` | `polices/polices.js` |
| Q6 | Puissance 4 : Moyen adouci | terminé, vérifié | `e1ea336` | `puissance4/` (tournoi court) |
| Q7 | dames à distance | planifié (lot 7.4), **non commencé** | `cc8f8ff` (plan) | — |
| Q8 | records du solitaire en 3 catégories | terminé, vérifié | `6846216` | `solitaire/q8-records.js` |
| Q9 | deux seaux à jetons par adresse | terminé, vérifié | `10ad03d`, `66201a8` | `serveur/q9-seaux.js`, `bataille/arbitrages-trop.js` |
| Q10 | ordre du lot 7 : awalé, spectateurs, memory, dames, courses | planifié, **non commencé** | `cc8f8ff`, `67c2689` | — |

Les **écarts** relevés en appliquant ces décisions attendent une décision
(section 7, lignes D1 à D6).

## 6. Recette

`node jeux-qualite/tests/tout.js`, rejouée le 2026-12-26 sur `d3a087f` :
**58 bancs sur 59 passent** (1 401 contrôles, environ 21 minutes).

Seul échec : `taquin/styles.js`, 3 contrôles « le liseré à sa place reste
visible (null) ». Relancé seul cinq fois : 4 réussites, 1 échec. **Le jeu
n'est pas en cause, c'est le banc** : il cherche une tuile déjà bien placée
après un mélange aléatoire, et environ une fois sur trois il n'y en a aucune.
Correction à faire dans le banc (poser une position connue par
`window.__taquin` avant le contrôle), non faite ici puisque l'inventaire est en
lecture seule.

Ce que la recette ne prouve pas : Chromium seul (ni Safari ni Firefox),
téléphones émulés, **aucun appareil réel**, aucun essai sur le VPS.

## 7. Tableau consolidé

| Statut | Éléments |
|---|---|
| **Terminé et vérifié** (banc dans la recette) | Lots 1 à 6 de la revue générale (compte rendu n° 6) ; Q1, Q2, Q3, Q4, Q5, Q6, Q8, Q9 ; styles au choix dans 8 jeux (`styles/*`, `*/styles.js`) ; bouton « ← Jeux » (`c2cae40`, banc `ecrans/mise-en-page.js`) ; placement de la bataille (`5a1737d`) ; échecs (`d3a087f`, `echecs/*`) |
| **Terminé mais non vérifié** | Polices et encoche sur iPhone et Android réels ; compression derrière nginx (lue dans le code de nginx, pas essayée sur le VPS) ; scripts de déploiement et de retour arrière (joués à blanc avec des doublures, jamais sur le VPS) ; mode d'emploi (`3b9b62c`, captures non contrôlées par un banc) ; échecs : force réelle des niveaux, non mesurée par tournoi |
| **Partiellement réalisé** | Registre des anomalies (arrêté au 2026-12-09 : revue n° 5 et arbitrages absents) ; C4-08 (110 ms de fondu de la palette) ; C4-13 (pas de numéro de révision de l'état) ; sauvegarde des salons (traitée le 2026-12-27 par D4, voir section 0) ; endurance (≈ 4 Mo/h, fuite non tranchée) |
| **À réaliser** | Banc `taquin/styles.js` instable (section 6) à rendre déterministe ; lot 7 entier (7.0 à 7.5, `PLAN-LOT-7.md`) ; inscription au registre des constats de la revue n° 5 et des arbitrages ; points ouverts du compte rendu n° 6 §8 (`end` des sockets non écouté, siège laissé après invitation, brouillon de placement, deux onglets, débordements en paysage) ; R3-02 (minimax exhaustif du morpion) ; essais Firefox et WebKit ; revue externe de l'échecs et des styles ; « dix cartes » du `README.md` à passer à onze |
| **Bloqué** | Essais sur appareils réels et préproduction HTTPS : sous-domaine, certificat et accord de déploiement manquants (`PREPRODUCTION.md`) ; vérification de la production : hôte non joignable d'ici |
| **En attente d'une décision du propriétaire** | **D1** Q9 : faut-il que `JEU_INCOMPATIBLE` et `SALON_COMPLET` consomment aussi un jeton (ils révèlent qu'un code existe) ? **D2** `numero` des coups : l'exiger côté serveur ? **D3** vieux serveur face à une nouvelle page : le morpion et le P4 refusent, la bataille joue — lequel garder partout ? **D4** sauvegarde : écriture périodique (protège d'un arrêt brutal, risque de boucle au redémarrage) ou à l'arrêt seulement ? **D5** INT-02 : rotation de `HEALTH_API_KEY` (en clair dans `deploy.sh`, l'historique et quatre tâches programmées) ; **D6** nom de domaine des jeux et préproduction ; **D7** fusion de la demande n° 16 dans `master` (voir section 8) ; **D8** échecs : style image et jeu à distance, oui ou non ; questions anciennes restées sans réponse écrite : T10, T26, M26, R2-21, INT-03 (registre §7) |

## 8. La fusion dans `master` — à lire avant de fusionner

- La fusion est techniquement possible : aucun conflit, `master` n'a reçu
  aucun commit depuis le point de départ de la branche.
- **Mais** `master` est la branche de production du projet Vercel
  `crm-monpermiscpf` (son robot commente la demande n° 16). Fusionner peut
  déclencher un **déploiement de production** de ce projet avec 383 fichiers
  de jeux ajoutés. Cela contredit la consigne « aucun déploiement » tant que le
  propriétaire n'a pas vérifié ce que Vercel déploie depuis `master`.
- Les jeux, eux, ne sont jamais mis en ligne par une fusion : seul
  `jeux-serveur/deploy-jeux.sh`, lancé à la main, les copie sur le VPS.

## 9. Reprendre le travail

```
git fetch origin claude/jeu-solitaire-octogonal-uarhvf
git checkout claude/jeu-solitaire-octogonal-uarhvf
node jeux-qualite/tests/tout.js            # recette, ~21 min, Playwright + Chromium
node jeux-qualite/tests/tout.js dames      # un seul jeu
node jeux-serveur/serveur.js               # serveur local (JEUX_PORT, pas PORT)
```

- Serveur local : variable `JEUX_PORT` (défaut 3860), `JEUX_HOTE`, dossiers
  servis listés dans `DOSSIERS_PUBLICS` de `serveur.js`.
- Ajouter un jeu : page `<jeu>/index.html` + `sw.js` + `manifest.webmanifest`
  + `icon.svg` ; carte et vignette dans `site/index.html` ; le dossier dans
  `DOSSIERS_PUBLICS`, `deploy-jeux.sh`, `retour-arriere.sh`, et les listes des
  bancs `pwa/hors-ligne.js`, `polices/polices.js`, `deploiement/retour-arriere.js`,
  `ecrans/mise-en-page.js`, `site/hors-ligne.js` (modèle : commit `d3a087f`).
- Pages publiées sur claude.ai : copier la page entre les repères
  `ARTIFACT-START`/`ARTIFACT-END`, remplacer `"/polices/` par `"polices/` et
  `'../styles/v1/'` par `'styles/v1/'`, joindre polices et images.
- Prochaine étape prévue : lot 7.0 (places 1..n, protocole 3), puis 7.1 (awalé
  à distance) — **seulement après accord du propriétaire**.
