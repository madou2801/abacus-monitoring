# Registre des anomalies — jeux web, page d'accueil et serveur de jeu

**Objet.** Suivi centralisé et permanent de tous les constats issus des revues externes (vagues 1, 2, 3 et contre-revue du brief n° 4), pour qu'aucun lot ne soit de nouveau oublié comme l'a été le lot solitaire J01–J18. Aucun constat n'est supprimé : un constat obsolète ou écarté reste inscrit avec sa justification.

**Date d'établissement.** 2026-12-09.
**Version décrite.** Commit `fc945a8` (branche `claude/jeu-solitaire-octogonal-uarhvf`). Tout ce qui est écrit ici décrit l'état à ce commit. Des travaux étaient en cours pendant la rédaction et ne sont **pas** reflétés ici : le commit `cf76dd5` (« Solitaire : le lot J01–J18 de la revue n° 3, traité en entier », 2026-12-09 02:05 UTC) est apparu sur la branche, et l'arbre de travail portait des modifications non commitées de `jeux-serveur/serveur.js` et de `taupes/index.html` ainsi que des bancs en cours de dépôt sous `jeux-qualite/tests/` (solitaire, puissance4, taupes). Rien de tout cela n'a été lu pour établir ce registre.

## Mises à jour depuis l'établissement

| Commit | Lot | Ce qui change dans ce registre |
|---|---|---|
| `cf76dd5` | B — solitaire | J01 à J16 reproduits par exécution sur la version précédente (19 lignes en échec du banc), puis corrigés ; J17 contesté ; J18 en arbitrage ; R3-01 (objectifs) prouvé. Défaut supplémentaire trouvé par le banc : « Recommencer » pendant un glisser jouait un coup fantôme (corrigé, contrôle J10). |
| `c17c15d` | C — serveur | C4-09, C4-11, C4-12, C4-13, C4-15, C4-17 traités ; sous-points ouverts de S03, S04, S07, S08, S12, S13 fermés ; R1-15, R1-19 et R1-28 fermés. Reste à arbitrer : codes de salon à six caractères. |
| `fa1c085` | D — Taupes | C4-01 à C4-04, C4-07, C4-08 traités par onze bancs (162 contrôles). Cinq défauts trouvés à côté des corrections attaquées, tous corrigés. Constat nouveau, non corrigé : la solution connue du niveau 3 n'a aucune marge (un décalage de 33 ms sur la première attribution fait perdre). Détail : `tests/taupes/RAPPORT.md`. |
| `0944672` | E et F — morpion, Puissance 4 | C4-05, C4-06, C4-10, P02, M05 traités ; M04 et P18 mesurés et laissés en l'état. Défauts supplémentaires reproduits et corrigés : chronomètre parti page cachée, refus du serveur illisibles hors salon, grille et score du salon restés dans la partie locale. Le correctif P02 rend les niveaux moyen et difficile du Puissance 4 nettement plus forts. Détail : `tests/RAPPORT-MORPION-P4.md`. |
| `6bcbbeb` | C — serveur, suite | Risque relevé par la relecture du brief n° 5 : une exception levée hors du traitement des messages redémarrait le serveur. Lu et confirmé (`socket.on('data')` sans `try/catch`), corrigé par `garde()` sur tous les points d'entrée ; relance PM2 à délai croissant. Deux contrôles ajoutés à `tests/serveur/lot-c.js` (exception dans le décodeur, octets au hasard). |
| `b20ae3c` | D — Taupes, suite | Niveau 3 : une solution robuste existe (pont relancé, deux bloqueuses, une bombe : 12 sauvées pour un quota de 10, fenêtres de 0,8 à 2,3 s). Le constat « aucune marge » ne vaut que pour la solution à bâtisseuse seule. Banc `tests/taupes/d5b-niveau3-robuste.js`. Reste un arbitrage : quota ou indice (question Q3 du brief n° 5). Statut « non retrouvé » : 27 constats restants et non plus 32 (R1-15, R1-19, R1-28 corrigés ; R2-14, R2-18 contestés). |
| `95bfe40` → 2026-12-27 | Régularisation | Sections 11 à 14 ajoutées : revue générale de `8f64860` (RG-), arbitrages Q1 à Q10 et écarts (AR-), nouveaux développements (DEV-), décisions D1 à D8, anomalies de l'inventaire (INV-). INT-02 recoupé par INV-02 : la clé est dans un dépôt **public**. |

## Vocabulaire des statuts

| Statut | Sens |
|---|---|
| **confirmé, corrigé** | Le défaut est reconnu et un correctif est dans le dépôt (commit cité). |
| **confirmé, non corrigé** | Le défaut est reconnu, aucun correctif à `fc945a8`. |
| **contesté** | Le constat est écarté, la raison est donnée dans la fiche. |
| **déjà corrigé avant la revue** | La revue décrivait un code antérieur ; le correctif existait déjà (commit cité). |
| **arbitrage produit** | Règle de jeu ou choix de déploiement : la décision revient au propriétaire. |
| **non vérifié** | Le constat n'a été ni reproduit ni réfuté (essai impossible ou non tenté). |
| **statut non retrouvé** | Aucun verdict écrit n'a été retrouvé dans les sources. Ce n'est pas un verdict. |
| **en cours — lot B** | Statut provisoire employé à l'établissement pour J01–J18 ; plus aucun constat ne le porte depuis `cf76dd5`. |

« (partiel) » après un statut signale qu'une partie du constat reste ouverte ; la fiche dit laquelle.

**Nature de la preuve**, quand la source la donne : **[E]** reproduit ou mesuré par exécution (navigateur piloté ou serveur réel) ; **[L]** jugé à la lecture du code, sans reproduction retrouvée ; **[fc945a8]** observation faite à la lecture du code de `fc945a8` lors de la constitution de ce registre — c'est un fait de lecture, pas un verdict, et rien n'a été exécuté.

## Sources consultées

1. Troisième revue complète (ChatGPT) : S01–S13, J01–J18, P01–P19, M01–M28, T01–T30. Les tableaux de synthèse donnent les priorités ; la revue précise elle-même que ses scénarios sont « déduits du code » et « n'ont pas tous été exécutés ».
2. Journal de la session : message utilisateur du 2026-12-08 01:49 UTC (vague 1), du 2026-12-08 02:16 UTC (vague 2), du 2026-12-08 10:23 UTC (vague 3), du 2026-12-08 11:05 UTC (Taupes T01–T30 intégral), du 2026-12-09 01:51 UTC (contre-revue du brief n° 4) ; sorties des bancs ; bilans de l'assistant.
3. Description de la PR n° 16, messages des commits `9455b72`, `2d507f7`, `341d4af`, `af273e3`, `33e1401`, `c3f486c`, `f99cdda`, `8a6ad40`, `fc945a8`.
4. Brief de la revue n° 4.
5. Bancs d'essai jetables (`audit/` pour les vagues 1 et 2, `audit3/` pour la vague 3 et les jeux neufs), à verser sous `jeux-qualite/tests/`. Les tests sont cités sous leur nom d'origine, préfixé de leur dossier d'origine.

**Sources non trouvées ou incomplètes — à lire avant de se fier à ce registre :**

- **Vague 1 : trois revues seulement sont distinguables** dans le message du journal, alors qu'il en annonce quatre (« manus, perplexity, chatgpt, Gemini ») et que la PR parle de « quatre modèles ». La quatrième n'a pas été retrouvée ; son contenu n'est pas inventé ici. Les revues ne sont pas signées : elles sont désignées A, B, C dans l'ordre du message.
- **Vagues 1 et 2 : les constats n'ont pas d'identifiant d'origine.** Les identifiants `R1-xx` et `R2-xx` ci-dessous sont **attribués par ce registre**. De même `R3-xx` (demandes non numérotées de la revue 3), `INT-xx` (défauts trouvés par les bancs, hors revues) et `C4-xx` (contre-revue du brief n° 4).
- **`site/index.html` n'a pas été relu en vague 3** (la revue l'annonce « à examiner » et s'arrête avant). Ses seuls constats viennent de la vague 2.
- **Les six jeux neufs** (bataille, taquin, memory, awalé, mots, dames) et le module `bataille` du serveur n'ont fait l'objet d'aucune revue externe à `fc945a8` : aucun constat à inscrire.
- **Les verdicts constat par constat ne sont pas tous écrits.** La vague 3 a été tranchée par lots ; pour plusieurs identifiants, seul le correctif (ou son absence) est constatable. Ces cas sont marqués [L] ou « statut non retrouvé ».
- Les résultats d'exécution des bancs ne sont conservés que dans le journal de session.

**Attention aux homonymes.** Les bancs de la vague 1 numérotent leurs propres essais `T1` à `T18` (`audit/audit*.js`) et `S1` à `S4` (`audit/solitaire*.js`). Ce sont des **numéros de test**, sans rapport avec les constats T01–T30 (Taupes) et S01–S13 (serveur) de la revue 3. Dans `audit3/fixtaupes2.py`, l'étiquette « T26 » désigne les libellés des boutons « Cadence » et non le constat T26 (voir R3-07).

---

## Synthèse à `fc945a8`

219 constats inscrits, dont 108 à identifiant d'origine (S, J, P, M, T) et 111 à identifiant attribué par ce registre.

| Série | Total | confirmé, corrigé | confirmé, non corrigé | contesté | déjà corrigé avant la revue | arbitrage produit | non vérifié | statut non retrouvé | en cours — lot B |
|---|---|---|---|---|---|---|---|---|---|
| S — serveur, revue 3 | 13 | 2 (dont 1 partiel) | 0 | 0 | 11 (dont 6 partiels) | 0 | 0 | 0 | 0 |
| J — solitaire, revue 3 | 18 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 18 |
| P — Puissance 4, revue 3 | 19 | 11 | 2 | 1 | 3 (dont 2 partiels) | 0 | 0 | 2 | 0 |
| M — morpion, revue 3 | 28 | 20 | 2 | 0 | 1 (partiel) | 0 | 0 | 5 | 0 |
| T — Taupes, revue 3 | 30 | 18 | 0 | 8 | 2 | 2 | 0 | 0 | 0 |
| R1 — vague 1 | 45 | 27 (dont 3 partiels) | 0 | 10 | 0 | 0 | 0 | 8 | 0 |
| R2 — vague 2 | 38 | 17 | 0 | 4 | 0 | 1 | 2 | 14 | 0 |
| R3 — revue 3, sans identifiant | 7 | 1 | 0 | 0 | 0 | 0 | 2 | 3 | 1 |
| INT — trouvés par les bancs | 4 | 2 | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| C4 — contre-revue du brief n° 4 | 17 | 0 | 0 | 0 | 0 | 0 | 17 | 0 | 0 |
| **Total** | **219** | **98** | **4** | **23** | **17** | **5** | **21** | **32** | **19** |

**Confirmés, non corrigés (4 identifiants, 3 défauts)** : P02 ; M04 et P18 ; M05. Tous trois attendent la même décision : lancer la campagne de mesure sur la force de l'IA.

**Statut non retrouvé (32)** : P11, P16 · M06, M16, M23, M24, M27 · R1-15, R1-19, R1-28, R1-29, R1-31, R1-34, R1-42, R1-44 · R2-04, R2-11, R2-14, R2-18, R2-19, R2-23, R2-24, R2-28, R2-29, R2-33, R2-35, R2-36, R2-37, R2-38 · R3-03, R3-04, R3-05.

**Constats qui semblent n'avoir jamais été traités, hors J01–J18.** Classés du plus établi au moins établi ; aucun n'a de verdict écrit.

1. *Le défaut décrit est encore lisible dans le code de `fc945a8`* : **P11 et M16** (prénom relu exclusivement depuis `localStorage`) ; **P16** (libellé de colonne sans la couleur des jetons) ; **R1-19 / sous-point de S12** (aucun contrôle d'`Origin`, demandé en vague 1 puis en vague 3) ; **R1-15** (aucun délai de lecture ni d'assemblage, repris par le sous-point de S03) ; **R1-28** (`vivante` ranimée par le seul pong) ; **longueur du code de salon** (4 caractères, sous-point de S08 et R1-24, classé P0 avant exposition par C4-09) ; **R2-18** (fond de vignette codé en dur).
2. *Aucune trace d'examen* : **M24, R2-28, R2-33, R2-36, R2-37** (accessibilité du morpion et du P4 en cours de partie et en ligne) ; **M27** (commandes distantes en attente, doubles envois) ; **M06** ; **M23 et R3-05** (cibles tactiles) ; **R2-14** (identifiants SVG des vignettes, alors que six vignettes ont été ajoutées) ; **R2-19** ; **R2-04, R2-11** (palette des Taupes : glissement sur un bouton, rotation) ; **R2-23 / R3-06** (filtre de 700 ms) ; **R2-24, R2-29, R2-35, R2-38, R3-03, R3-04** ; **R1-29** (règle : 6 alignés ou plus gagnent), **R1-31, R1-34, R1-42, R1-44**.
3. *Sous-points restés ouverts de constats classés corrigés* : S03 (durée d'assemblage), S04 (quota par période, débit de messages), S07 (encodage minimal des longueurs), S11 (héritage du score), S13 (motif UTF-8 de `Close`), P14 (horloge lue tous les 1 024 nœuds, passe initiale conservée), P17 et M21 (matrice de navigateurs), T08 (double toucher accidentel), T24 (texte à 200 %).
4. *Essais demandés et jamais faits* : **R3-02** (niveau Fort du morpion 3 × 3 contre un minimax exhaustif) ; **R2-05, R2-06 et T05** (niveau ou terrain synthétique, le harnais ne chargeant que les trois niveaux livrés) ; mesure de P01 sur le Puissance 4 lui-même.
5. *Questions posées au propriétaire, sans réponse retrouvée* : T10, T26 (avec J18), INT-02, INT-03, M26 (avec J07), R2-21 et la campagne IA (P02, M04/P18, M05).

## 1. Serveur — `jeux-serveur/serveur.js` (revue 3, S01–S13)

Dix des treize constats décrivaient un code antérieur aux vagues 1 et 2 ; la PR les écarte en bloc (« S01 à S07, S10, S12, S13 : déjà corrigés, garde-fous vérifiés en place » — vérification par recherche des garde-fous dans le code, pas par nouvelle exécution). S08, S09 et S11 ont été examinés comme « réellement nouveaux ».

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| S01 | Fichiers hors dossiers publics accessibles (cloisonnement) | P0 | déjà corrigé avant la revue | 9455b72 | audit/verif.js (7 variantes de traversée, fichier caché, lien symbolique) |
| S02 | Exception fatale sur clé héritée d'`Object.prototype` ou type inattendu | P0 | déjà corrigé avant la revue | 9455b72 | audit/verif.js (5 clés héritées) |
| S03 | Fragmentation WebSocket sans limite de fragments | P0 | déjà corrigé avant la revue ; durée d’assemblage bornée depuis | 9455b72, c17c15d | audit/verif.js ; jeux-qualite/tests/serveur/lot-c.js (message fragmenté jamais fini) |
| S04 | Épuisement par accumulation de salons et de connexions | P0 | déjà corrigé avant la revue ; débit de messages et plafonds par réseau depuis | 9455b72, c17c15d | audit/verif.js ; jeux-qualite/tests/serveur/lot-c.js (rafale, plafond de salons par réseau) |
| S05 | Pas de contre-pression à l'écriture | P1 | déjà corrigé avant la revue | 9455b72 | test : non retrouvé |
| S06 | Séquences de continuation invalides acceptées | P1 | déjà corrigé avant la revue | 9455b72 | audit/verif.js (continuation isolée, trame au milieu d'une fragmentation → 1002) |
| S07 | Trames de contrôle invalides acceptées (RSV, fragmentation, > 125 octets, encodage minimal) | P1 | déjà corrigé avant la revue ; encodage minimal des longueurs depuis | 9455b72, c17c15d | audit/verif.js ; jeux-qualite/tests/serveur/lot-c.js (longueur non minimale → 1002) |
| S08 | Codes de salon à 4 caractères et aucune limite de tentatives | P1 | confirmé, corrigé (partiel : la longueur du code reste à arbitrer) | 341d4af, c17c15d | jeux-qualite/tests/serveur/lot-c.js (par connexion, par réseau, succès sans remise à zéro) |
| S09 | Connexion gardée au registre après un départ volontaire | P1 | confirmé, corrigé | 341d4af | audit3/serveur.js (contrôle 5 : le scénario est joué, le registre n'est pas inspecté) |
| S10 | Coups mal typés acceptés (`true`, `null`, `[]`, `"2"`) | P1 | déjà corrigé avant la revue | 9455b72 | audit/verif.js (6 formes de coup refusées) |
| S11 | Un nouveau joueur remplace un partant en pleine partie et hérite de l'état | P2 | déjà corrigé avant la revue (partiel) | 9455b72 | audit/verif.js (forfait ; le nouvel arrivant n'hérite pas d'une manche en cours) |
| S12 | Négociation WebSocket incomplète (version, clé, méthode, `Origin`) | P2 | déjà corrigé avant la revue ; méthode et `Origin` vérifiées depuis | 9455b72, c17c15d | audit/verif.js ; jeux-qualite/tests/serveur/lot-c.js (origine tierce → 403, POST → 405) |
| S13 | UTF-8 non strict et trame `Close` toujours répondue 1000 | P2 | déjà corrigé avant la revue ; motif de `Close` validé depuis | 9455b72, c17c15d | audit/verif.js ; jeux-qualite/tests/serveur/lot-c.js (motif mal encodé → 1007) |

### Fiches

**S03 — partiel.** Corrigé : cumul incrémental, 64 fragments au plus, coupure en 1009 [E : +8 Mio au lieu de +32 Mio pour 400 000 fragments vides]. Reste ouvert, demandé par la revue et sans verdict retrouvé : limite de **durée** d'assemblage d'un message et budget de traitement par connexion. [fc945a8] aucun délai d'assemblage ; la sonde de vie (ping toutes les 25 s) coupe seulement une connexion qui ne répond pas au ping. Repris par C4-12.

**S04 — partiel.** Corrigé : 500 connexions, 2 000 salons, 20 salons par adresse, salon jamais rejoint effacé à 10 min. Reste ouvert, sans verdict retrouvé : quota de créations **par période**, limitation du débit de messages par connexion. Risque résiduel signalé par la contre-revue : des utilisateurs légitimes derrière une même adresse (école, entreprise, réseau mobile) peuvent buter sur le plafond de 20 (C4-17). Arbitrage attendu : calibrage des plafonds avant exposition publique.

**S07 — partiel.** [fc945a8] les bits RSV, la fragmentation et la taille des trames de contrôle sont contrôlés ; l'**encodage minimal des longueurs** (une longueur ≤ 125 annoncée sur 16 ou 64 bits) ne l'est pas. Aucun verdict retrouvé sur ce sous-point. Risque : non-conformité RFC 6455, sans effet connu sur la stabilité.

**S08 — partiel.** Scénario : ouvrir une connexion, envoyer `rejoindre` avec des codes au hasard ; l'espace est de 32⁴ = 1 048 576 codes. Corrigé en `341d4af` : 20 essais par connexion puis fermeture 1008 [E]. **Non corrigé** : le code compte toujours 4 caractères ([fc945a8] `randomBytes(4)`, 4 tirages), et le compteur est remis à zéro sur un succès et sur `quitter`. Risque résiduel : balayage par reconnexions ou connexions parallèles ; la contre-revue le classe **P0 avant exposition publique** (C4-09). Arbitrage attendu : passer à 6 caractères (changement visible du joueur) et limitation cumulée par adresse.

**S09.** Corrigé à la lecture [L] : le départ volontaire conserve le ménage du registre (`conn.menageRegistre`). La revue elle-même notait une rétention temporaire, non une fuite permanente.

**S11 — partiel.** Scénario de la revue : deux joueurs jouent quelques coups, le joueur 2 quitte, un troisième rejoint et récupère place, plateau et score. Depuis `9455b72`, quitter en pleine manche vaut forfait [E]. **Aucun verdict écrit n'a été retrouvé pour S11 en vague 3** (il est examiné avec S08 et S09 mais absent de la liste des constats écartés de la PR). Reste non vérifié : le nouvel arrivant hérite-t-il du **score** attaché à la place libérée ? La revue demandait de distinguer déconnexion temporaire, abandon définitif et nouvelle confrontation. Arbitrage attendu : remettre le score du salon à zéro quand un joueur est remplacé, ou non.

**S12 — partiel.** [fc945a8] `Upgrade`, `Connection`, version 13 et clé de 16 octets sont vérifiées ; la **méthode HTTP** ne l'est pas et **aucune politique `Origin`** n'existe. Le contrôle d'origine a été demandé dès la vague 1 (R1-19) sans qu'aucun verdict ait été rendu. Risque résiduel : une page tierce peut ouvrir une WebSocket et consommer des ressources ; pas de détournement de session en soi (jetons explicites, pas de cookie). Arbitrage attendu : liste d'origines autorisées une fois le nom de domaine choisi.

**S13 — partiel.** [fc945a8] UTF-8 strict sur les messages, code de fermeture renvoyé, charge d'un seul octet refusée, `destroy()` 2 s après `end()`. La validité UTF-8 du **motif** de la trame `Close` n'est pas contrôlée. Aucun verdict retrouvé sur ce sous-point.

---

## 2. Solitaire — `solitaire/index.html` (revue 3, J01–J18)

**Lot oublié.** Les dix-huit constats n'ont **pas été traités** lors de la vague 3 : le traitement est passé directement aux Taupes, au morpion, au Puissance 4 et au serveur. L'oubli a été constaté le 2026-12-09 à 00:49 UTC ; trois constats (J01, J04, J13) ont alors été confirmés à la lecture [L] et inscrits au brief n° 4. Le lot est **en cours de traitement par une autre personne (lot B)** ; statuts, commits et tests seront complétés par elle. Le commit `cf76dd5`, apparu pendant la rédaction, annonce ce lot « traité en entier » : il n'a pas été lu ici, et les lignes ci-dessous restent à mettre à jour par son auteur, constat par constat, avec la preuve de chaque verdict.

Les numéros de ligne de la revue portent sur une version de 2 049 lignes ; le fichier en compte 2 066 à `fc945a8`. Deux correctifs de la vague 1 (`9455b72`) touchent déjà le voisinage de J05–J07 : « Annuler » refusé après « Temps écoulé » (R1-39) et « Recommencer » refusé en plein tour de défi (R1-40).

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| J01 | Partie bloquée après activation des diagonales (`finished` reste vrai) | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J01 |
| J02 | Règles modifiables pendant un défi (plateau, rythme, diagonales) | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J02 |
| J03 | « Passer » valide un tour avant qu'il ait commencé | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J03 |
| J04 | Transition différée du défi jamais annulée (`setTimeout` sans identifiant) | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J04 |
| J05 | Annulation possible après la validation d'un tour de défi | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J05 |
| J06 | « Temps écoulé » disparaît sans réactiver le jeu | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôles J06 (2) |
| J07 | Compte à rebours neutralisé par l'annulation | P1 | confirmé, corrigé [E] — règle tranchée selon la recommandation de la revue | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôles J07 (2) |
| J08 | Rechargement : contraintes de temps perdues | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôles J08 (2) et « rechargement d’une partie libre » |
| J09 | Glisser-déposer multitactile mal protégé | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J09 |
| J10 | Pion déplacé à l'écran après l'expiration du temps | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôles J10 (2) |
| J11 | Sauvegarde corrompue empêchant le démarrage | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J11 (22 sauvegardes) et témoin |
| J12 | Chronomètre total imprécis (compte des rappels, pas du temps) | P2 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J12 |
| J13 | Record rangé dans la mauvaise catégorie | P1 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôles J13 (2) |
| J14 | Cibles tactiles sous 44 px sur petit écran | P2 | confirmé, corrigé [E] (41,5 → 45,1 px) | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J14 |
| J15 | Contrastes insuffisants des libellés secondaires | P2 | confirmé, corrigé [E] (2,78:1 → 5,53:1) | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J15 |
| J16 | Pas de focus visible sur la bascule Diagonales | P2 | confirmé, corrigé [E] | cf76dd5 | jeux-qualite/tests/solitaire/lot-j.js — contrôle J16 |
| J17 | API récentes malgré la syntaxe ES5 | P2 | contesté : la page exige déjà les propriétés CSS personnalisées et les Pointer Events, donc un navigateur récent | — | — |
| J18 | Dépendances locales (manifeste, icône, service worker) | P2 | arbitrage produit (polices Google Fonts, commun aux dix jeux) | — | — |
| R3-01 | Objectifs des cinq plateaux : séquence légale, vérificateur et preuve d'optimalité demandés ; minimum de 4 du petit octogone « restant à démontrer » | sans priorité | confirmé, corrigé [E] — objectifs prouvés | cf76dd5 | jeux-qualite/tests/solitaire/objectifs.js (9 réglages, solutions.json) |

La contre-revue du 2026-12-09 repropose les priorités suivantes, à prendre en compte par le lot B : J07 « arbitrage », J15 « à mesurer », J18 « à vérifier », les autres inchangées. Elle demande aussi une machine à états explicite et une configuration de partie figée au démarrage.

### Fiches (scénarios repris de la revue, tous déduits du code par elle)

**J01.** Partie sans diagonales ; atteindre une position bloquée à plusieurs pions ; activer les diagonales alors qu'un saut diagonal devient possible ; tenter de le jouer. Le verdict disparaît mais `finished` reste vrai : le plateau montre des coups et refuse les clics. Confirmé à la lecture [L] le 2026-12-09 (`checkEnd()` ne remet jamais `finished` à `false`). Arbitrage attendu : la revue recommande qu'activer les diagonales après le premier coup exige une nouvelle partie.

**J02.** Lancer un défi à deux, finir le premier tour, changer le plateau ou le rythme avant le second : le classement compare des résultats obtenus dans des conditions différentes.

**J03.** Au premier écran de passage de l'appareil, utiliser « Passer » avant « Commencer » (alors que `finAnnoncee` vaut `false`) : le défi peut enregistrer les pions et le temps de la partie précédente.

**J04.** Finir un tour de défi ; dans les 1 100 ms, passer en partie libre ; attendre : le rappel affiche le panneau du défi au milieu de la partie libre et peut réactiver `defi.actif`. Confirmé à la lecture [L] (ligne 1583, identifiant du `setTimeout` jeté).

**J05.** Finir un tour de défi puis « Annuler » ou Ctrl+Z pendant les 1,1 s de transition : le plateau change après l'enregistrement du score, le tour étant déjà incrémenté.

**J06.** Rythme de 3 s ; jouer un coup ; laisser le temps expirer alors que des coups restent possibles ; appuyer sur l'aide : `refresh()` → `checkEnd()` masque le verdict, `finished` reste vrai. La revue propose une raison de fin explicite (`bloque`, `victoire`, `timeout`, `abandon`).

**J07.** Rythme Pro de 3 s ; jouer plusieurs coups ; annuler le dernier ; attendre à volonté. Le code le fait exprès (commentaire) : la revue y voit une faille de conception du mode compétitif. **Arbitrage produit attendu** : garder la souplesse en partie libre, relancer le compte à rebours après annulation dans les modes chronométrés et en défi. Au morpion et au Puissance 4 la même question a été tranchée par « annuler rend un chrono neuf » (M26).

**J08.** Partie chronométrée ; jouer plusieurs coups ; recharger la page : le plateau revient, `stopCountdown()` est appelé, réflexion illimitée jusqu'au prochain saut ; une partie finie au temps peut redevenir jouable. Arbitrage attendu (dit la revue) : sauvegarder l'état temporel complet ou interdire la reprise d'une partie compétitive.

**J09.** Déplacer un pion d'un doigt ; sans le relâcher, toucher un autre trou d'un second doigt ; relâcher le premier : le pion peut garder sa transformation SVG et sa classe `dragging`.

**J10.** Rythme de 3 s ; commencer à déplacer un pion ; tenir jusqu'à l'expiration ; relâcher sur une destination valide : `play()` sort aussitôt, le pion n'est pas remis en place. Même famille : `reset()` pendant un glissement.

**J11.** Sauvegarde JSON valide dont `history` est un objet et non un tableau, ou dont les indices sortent du plateau : exception au chargement ou plus tard dans `undo()`. **À confronter à R1-45** : en vague 1, dix-sept charges corrompues n'ont produit aucune erreur [E], mais la forme « `history` objet » n'y figure pas nommément.

**J12.** `elapsed++` dans un `setInterval` de 1 s : dérive si le navigateur ralentit, et départage à la seconde entière.

**J13.** Jouer avec les diagonales ; réduire fortement le nombre de pions ; décocher les diagonales ; consulter le record orthogonal. Confirmé à la lecture [L] : `recordKey()` lit `diagonals` et `pace` courants.

**J14.** Plateaux de 33 et 37 trous affichés à 340 px : cible de 38,1 px environ. La revue précise que ce n'est pas nécessairement une non-conformité WCAG AA.

**J15.** `#8A948D` sur `#F0F2ED` : 2,78:1 ; `#6E7A73` sur `#212724` : 3,40:1 (objectif 4,5:1). Valeurs calculées par la revue, à mesurer.

**J16.** Naviguer au seul Tab jusqu'au réglage Diagonales : aucun contour de focus sur la piste visible.

**J17.** `Map`, `Math.hypot`, Pointer Events, `setPointerCapture`, `closest`, `DOMPoint`, `:has()`, `color-mix()`, `dvh`. La revue demande une matrice de navigateurs supportés, pas de polyfills. Voir aussi P17 et M21, où `:has()` tuait le script au démarrage (R2-25).

**J18.** `manifest.webmanifest`, `icon.svg`, `sw.js` référencés hors du fichier. Arbitrage attendu : préciser le brief (autonomie du moteur ou autonomie stricte). Même question que T26 et C4-16.

---

## 3. Puissance 4 — `puissance4/index.html` (revue 3, P01–P19)

P18 et P19 sont des « anomalies supplémentaires » décrites dans le corps de la revue, absentes de son tableau de synthèse : elles n'ont pas de priorité d'origine.

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| P01 | Le chrono expire pendant la chute d'un jeton déjà joué | P1 | confirmé, corrigé | 341d4af | audit3/chrono.js et audit3/verif-jeux.js — mesure faite sur le morpion (M01) ; pas de mesure propre au P4 retrouvée |
| P02 | Bornes alpha-bêta prises pour des scores exacts au choix du coup | P1 | confirmé, corrigé [E] : 580 ensembles de coups sur 580 identiques à un minimax sans élagage ; nouvelle contre ancienne 85,8 % (moyen), 85,8 % (difficile), 97,5 % (expert) | 0944672 | jeux-qualite/tests/puissance4/f1-bornes.js, tournoi.js |
| P03 | Mauvais joueur au trait après annulation d'une victoire | P1 | confirmé, corrigé | 341d4af | audit3/verif-jeux.js (séquence P4) |
| P04 | Partie contre la machine bloquée après annulation de son ouverture | P1 | confirmé, corrigé | 341d4af | audit3/arbitrage2.js |
| P05 | Ctrl+Z annule localement en mode en ligne | P1 | confirmé, corrigé | 341d4af | test : non retrouvé pour le P4 (audit3/ligne.js 1e couvre le morpion) |
| P06 | Changement de grille possible pendant une partie en ligne | P1 | déjà corrigé avant la revue | 2d507f7 | audit/mp4.js (contrôle 6) |
| P07 | Le P4 peut rejoindre un salon de morpion | P1 | confirmé, corrigé | 341d4af | audit3/ligne.js (contrôle 2), audit3/serveur.js (1b) |
| P08 | Une ancienne connexion WebSocket neutralise la nouvelle | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| P09 | Reconnexion bloquée après expiration du salon | P1 | confirmé, corrigé | 341d4af | audit3/serveur.js (2a, 2b : codes côté serveur) ; côté client : non retrouvé |
| P10 | Présence des adversaires mal mémorisée | P1 | contesté | — | — |
| P11 | Prénom ignoré quand `localStorage` est indisponible | P2 | statut non retrouvé | — | test : non retrouvé |
| P12 | Ancien chronomètre réactivé au retour d'un onglet | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| P13 | Sauvegarde JSON valide (`null`) empêchant le démarrage | P1 | confirmé, corrigé | 341d4af | audit3/arbitrage.js, audit3/arbitrage2.js (8 charges par jeu) |
| P14 | Budget de 900 ms du niveau Expert non garanti | P2 | déjà corrigé avant la revue (partiel) | 2d507f7 | audit/mp4.js (contrôle 4 : mesure) |
| P15 | Entrée maintenue : plusieurs coups | P2 | confirmé, corrigé | 341d4af | test : non retrouvé |
| P16 | Lecteur d'écran : couleur des jetons posés inconnue | P2 | statut non retrouvé | — | test : non retrouvé |
| P17 | Compatibilité réelle inférieure à la promesse ES5 | P2 | déjà corrigé avant la revue (partiel) | 2d507f7 | audit/mp4.js (contrôle 1 : `:has()`) |
| P18 | Évaluation non antisymétrique (+60 / −66, +9 / −10) | sans priorité | confirmé, non corrigé [E] : écart mesuré (274 positions sur 300), mais aucune évaluation symétrique essayée ne gagne hors du bruit des tournois (47,7 à 52,8 %) | — | jeux-qualite/tests/puissance4/f2-antisymetrie.js |
| P19 | Ctrl+Z intercepté dans les champs de saisie | sans priorité | confirmé, corrigé | 341d4af | test : non retrouvé |

### Fiches

**P01.** Corrigé « de la même main » que M01. Le défaut a été **mesuré sur le morpion** [E] ; aucune mesure propre au Puissance 4 n'a été retrouvée, alors que sa chute de jeton est plus longue. Risque résiduel : faible, le correctif est identique (arbitrage avant l'animation), mais la preuve manque pour ce jeu.

**P02 — confirmé, non corrigé.** Jugé « juste sur le fond » à la lecture [L], sans partie de démonstration. Mécanisme : à la racine, le premier coup est cherché à fenêtre pleine, les suivants à fenêtre `(-∞, -alpha)` ; un coup coupé renvoie une borne, pas sa valeur ; puis `chooseMove` tire au hasard parmi les coups à moins de `noise` du meilleur. Même en Expert (`noise` = 0) une borne égale au meilleur score entre dans le tirage. [fc945a8] le code est inchangé. Reproduction à construire : position où deux coups racine renvoient le même score alors qu'une recherche à fenêtre pleine les sépare. Raison du report : le correctif change la force de jeu et demande une campagne de mesure. Deux correctifs proposés par la revue : fenêtre pleine pour chaque coup racine, ou réévaluation des candidats incertains. **Arbitrage attendu** : lancer ou non la campagne sur la force de l'IA (question n° 5 posée au propriétaire le 2026-12-08, sans réponse retrouvée). La contre-revue demande de ne pas laisser durablement en l'état (C4-10). Au moment de la rédaction, un fichier `jeux-qualite/tests/puissance4/f1-bornes.js` est apparu dans l'arbre de travail : un travail semble engagé sur ce constat, hors de ce registre et non pris en compte ici.

**P10 — contesté.** La revue a retiré elle-même le constat après confrontation au serveur, qui transmet toujours les deux places. Rien à corriger.

**P11 — statut non retrouvé.** Scénario : bloquer le stockage local, saisir un prénom, créer un salon : le serveur reçoit une chaîne vide. [fc945a8] `monNom()` relit toujours exclusivement `localStorage` : **le défaut décrit est encore dans le code**. Aucun verdict n'a été retrouvé ; le constat semble n'avoir jamais été traité (comme M16).

**P14 — partiel.** Vague 2 [E] : 1 644 ms mesurés pour 900 annoncés — dépassement réel mais modeste ; rupture de la boucle racine ajoutée en `2d507f7`. Aucun verdict retrouvé en vague 3. [fc945a8] l'horloge n'est lue que tous les 1 024 nœuds, et la passe initiale à profondeur 4 est conservée même si elle a été interrompue — sous-points de la revue restés sans verdict. Risque résiduel : fil principal bloqué plus longtemps que le budget sur un téléphone lent.

**P16 — statut non retrouvé.** [fc945a8] le libellé d'une colonne dit toujours « Colonne n, k cases libres », sans la couleur des jetons posés. Aucun verdict retrouvé ; semble n'avoir jamais été traité (la vague 2 soulevait déjà l'absence d'annonce à chaque coup, R2-36).

**P17 — partiel.** Corrigés en `2d507f7` : `:has()` (qui tuait le script au démarrage sur Firefox < 121 et Safari < 15.4 [E]) et `Int8Array.from`. Sans verdict retrouvé : `Element.remove()`, Pointer Events, `KeyboardEvent.key`, `aspect-ratio`, `dvh`. La vague 2 a fixé le plancher réel à « un navigateur de 2013 environ » ; la matrice de navigateurs demandée par la revue n'est pas écrite. Arbitrage attendu : navigateurs minimaux supportés.

**P18 — confirmé, non corrigé.** Traité avec M04 (voir cette fiche). [fc945a8] coefficients +60 / −66, +9 / −10 inchangés.

---

## 4. Morpion — `morpion/index.html` (revue 3, M01–M28)

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| M01 | Le chrono expire pendant l'animation d'un coup déjà joué | P1 | confirmé, corrigé | 341d4af | audit3/chrono.js (reproduction), audit3/verif-jeux.js |
| M02 | Mauvais joueur au trait après annulation d'une victoire | P1 | confirmé, corrigé | 341d4af | audit3/arbitrage.js, audit3/verif-jeux.js |
| M03 | Machine bloquée après annulation de son coup d'ouverture | P1 | confirmé, corrigé | 341d4af | audit3/arbitrage.js, audit3/arbitrage2.js |
| M04 | Évaluation non antisymétrique (défense × 1,15) | P1 | confirmé, non corrigé [E] : écart mesuré (300 positions sur 300), variante symétrique non confirmée (54,2 % sur 260 parties, de 45 à 72 % selon la graine) | — | jeux-qualite/tests/morpion/f2-antisymetrie.js |
| M05 | Aucun budget de temps pour l'IA en 11 × 11 | P1 | confirmé, corrigé [E] : approfondissement itératif sous budget de 250 ms ; médiane 262 → 66 ms, p95 437 → 115 ms, maximum 520 → 254 ms ; le fil principal reste bloqué pendant le calcul | 0944672 | jeux-qualite/tests/morpion/f3-latence.js, tournoi.js |
| M06 | Positions terminales : extension implicite d'un demi-coup | P2 | statut non retrouvé | — | test : non retrouvé |
| M07 | Annulation locale possible en ligne | P1 | confirmé, corrigé | 341d4af | audit3/ligne.js (1e) |
| M08 | Changement de grille non synchronisé en ligne | P1 | confirmé, corrigé | 341d4af | audit3/ligne.js (1d) |
| M09 | Aucun contrôle du jeu du salon rejoint | P1 | confirmé, corrigé | 341d4af | audit3/ligne.js (2), audit3/serveur.js (1b) |
| M10 | Course entre connexions WebSocket | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M11 | Commandes envoyées avant l'ouverture du socket | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M12 | Reconnexion bloquée après expiration du salon | P1 | confirmé, corrigé | 341d4af | audit3/serveur.js (2a, 2b) ; côté client : non retrouvé |
| M13 | Animation locale encore active en mode distant | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M14 | Ancien chronomètre réactivé | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M15 | Sauvegarde invalide bloquant le démarrage | P1 | confirmé, corrigé | 341d4af | audit3/arbitrage.js, audit3/arbitrage2.js |
| M16 | Prénom perdu si `localStorage` est indisponible | P2 | statut non retrouvé | — | test : non retrouvé |
| M17 | Le deuxième doigt remplace le premier | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M18 | Geste commencé pendant le tour adverse puis validé | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M19 | Geste tactile conservé après changement de manche | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M20 | Ctrl+Z intercepté dans les champs texte | P2 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M21 | API récentes incompatibles (`:has()`, `Int8Array.from`, `Math.hypot`…) | P2 | déjà corrigé avant la revue (partiel) | 2d507f7 | audit/mp4.js (contrôle 1) |
| M22 | Scores du salon enregistrés dans les statistiques locales | P2 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M23 | Cases de 30 px en 11 × 11 sur téléphone | P2 | statut non retrouvé | — | test : non retrouvé |
| M24 | Annonces accessibles insuffisantes en ligne | P2 | statut non retrouvé | — | test : non retrouvé |
| M25 | Sélecteur de grille non actualisé après connexion | P2 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M26 | Chronomètre contournable par l'annulation | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| M27 | Commandes distantes non verrouillées pendant leur traitement | P2 | statut non retrouvé | — | test : non retrouvé |
| M28 | Contrôles non resynchronisés au retour en local | P2 | confirmé, corrigé | 341d4af | test : non retrouvé |

**Nature de la preuve.** Reproduits par exécution avant correction [E] : M01 (double point mesuré sur quatre instants d'un tour de 3,00 s), M02 (tour « Croix » au lieu de « Rond »), M03 (partie figée sur un plateau vide), M15 (`null` → 0 cellule). Mesuré [E] : M05. Corrigés à la lecture, sans reproduction retrouvée avant correction [L] : M07 à M14, M17 à M20, M22, M25, M26, M28 — pour ceux-là le banc, quand il existe, vérifie l'état d'après seulement (M07 : Ctrl+Z sans effet en ligne ; M08 : grille verrouillée ; M09 : code croisé refusé avec `JEU_INCOMPATIBLE` ; M12 : codes `SALON_EXPIRE` et `JETON_INVALIDE` côté serveur).

### Fiches

**M04 (avec P18) — confirmé, non corrigé.** Jugé « juste sur le fond » à la lecture [L]. Le négamax suppose E(P, X) = −E(P, O) ; or le morpion pondère la défense par 1,15 (+500 / −575 pour trois alignés) et le P4 par des coefficients distincts (+60 / −66). Effet attendu : une même position est évaluée différemment selon la parité de la profondeur. [fc945a8] inchangé dans les deux jeux. Aucune partie de démonstration n'a été produite ; la revue précise elle-même que cela ne prouve pas que le niveau Fort puisse perdre en 3 × 3 (recherche exhaustive). Raison du report : le correctif change la force de jeu. **Arbitrage attendu** : campagne de mesure sur l'IA (même question que P02). Les trois jeux à IA écrits ensuite (dames, awalé) ont une évaluation antisymétrique vérifiée.

**M05 — confirmé, non corrigé.** Scénario : morpion 11 × 11, niveau Fort, jouer quatre coups ; mesurer le plus long trou entre deux images. Mesuré [E] : **110 à 230 ms** de fil principal bloqué par coup, sans divergence sur douze coups ; appareil de mesure non précisé (machine du banc). Le gel décrit par la revue n'est pas observé, mais le blocage est réel et sera plus long sur un téléphone lent. [fc945a8] aucun budget de temps, candidats racine non plafonnés. Raison du report : un approfondissement itératif change la force de jeu. **Arbitrage attendu** : même campagne ; la contre-revue recommande l'approfondissement itératif en conservant la dernière passe achevée, et note qu'un budget ne rend pas le fil disponible (C4-10).

**M06 — statut non retrouvé.** La revue elle-même juge le choix « pas nécessairement incorrect » et demande de vérifier exhaustivement le 3 × 3 avant d'y toucher (R3-02). Aucun verdict.

**M11 — risque résiduel.** Le correctif introduit une file `enAttente` vidée à l'ouverture du socket. Doute exprimé dans le brief n° 4 et repris par la contre-revue : si le socket ne s'ouvre jamais, les rappels en attente restent-ils référencés ? Non vérifié (C4-06).

**M16 — statut non retrouvé.** Même défaut que P11. [fc945a8] `monNom()` relit exclusivement `localStorage` : **encore présent**. Semble n'avoir jamais été traité.

**M21 — partiel.** Corrigés en `2d507f7` : `:has()`, `Int8Array.from`, `Math.hypot`. Sans verdict retrouvé : `Element.remove()`, Pointer Events, `dvh`, `aspect-ratio`, et la définition des navigateurs minimaux.

**M23 — statut non retrouvé.** La revue le classe « amélioration facultative » (loupe déportée) et demande une proposition avant toute modification. Le geste appui-aperçu-relâchement (`cb86165`) compense déjà la petite taille des cases. Arbitrage attendu : loupe ou non.

**M24 — statut non retrouvé.** Demandes : annoncer le dernier coup distant et le joueur au trait, `aria-disabled` sur les cases occupées, gestion du focus entre panneaux. Aucun verdict ; semble n'avoir jamais été traité (R2-28 soulevait déjà le sujet en vague 2).

**M26 — arbitrage encore ouvert.** Le correctif retient « annuler rend un chrono neuf ». Ce choix a été tranché sans réponse du propriétaire (question n° 6 du 2026-12-08 : préfère-t-on interdire l'annulation en partie chronométrée ?). Risque résiduel : on peut encore gagner du temps de réflexion en annulant, dans la limite d'un chrono neuf par annulation.

**M27 — statut non retrouvé.** Demande : état « commande en attente », prévention des doubles envois, erreurs visibles hors de la seule région accessible. Aucun verdict ; semble n'avoir jamais été traité.

**R3-02, R3-04, R3-06** : voir la section 7.3.

---

## 5. Taupes — `taupes/index.html` (revue 3, T01–T30)

Traitée en deux passages : le premier (`341d4af`) sur l'extrait reçu avec la revue 3, le second (`af273e3`) sur la revue intégrale T01–T30.

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| T01 | Cercle d'explosion : canvas lissé et masque binaire divergent | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| T02 | Cailloux de décor débordant des plateformes | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| T03 | La mineuse détruit son propre appui | P1 | confirmé, corrigé | 341d4af | audit3/metiers.js (reproduction), audit3/apres.js |
| T04 | La perceuse peut sortir du terrain | P1 | contesté | 341d4af (garde-fou) | audit3/metiers2.js |
| T05 | La grimpeuse peut dépasser le sommet | P1 | contesté | — | test : non retrouvé |
| T06 | Bloqueuse suspendue après destruction du sol | P1 | confirmé, corrigé | 341d4af | audit3/metiers2.js, audit3/apres.js |
| T07 | Bâtisseuse continuant sans appui | P1 | contesté | 341d4af (garde-fou) | test : non retrouvé |
| T08 | Même métier redonné : stock consommé | P1 | contesté | — | audit3/faisabilite2.js (niveau 3 : trois segments) |
| T09 | Collisions dépendant de l'ordre de traitement | P2 | contesté | — | test : non retrouvé |
| T10 | Sortie validée sans contrôle du sol ni de l'état | P2 | arbitrage produit | — | — |
| T11 | Palette invisible restant interactive | P1 | confirmé, corrigé | af273e3 | audit3/t11.js (reproduction), audit3/verif-taupes2.js |
| T12 | Relâchement hors terrain retenant une taupe | P1 | confirmé, corrigé | af273e3 | audit3/verif-taupes2.js |
| T13 | Validation sur la dernière position connue, pas sur le relâchement | P1 | confirmé, corrigé | af273e3 | audit3/t13t24.js |
| T14 | Palette fuyant devant le doigt | P1 | déjà corrigé avant la revue | 2d507f7 | audit/taupes.js (A) |
| T15 | Perte de capture du pointeur non gérée | P1 | confirmé, corrigé | af273e3 | test : non retrouvé |
| T16 | Métiers incompatibles proposés | P2 | confirmé, corrigé | af273e3 | audit3/verif-taupes2.js |
| T17 | Clic droit ou central donnant un métier | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| T18 | Espace interceptant boutons et sélecteurs | P1 | confirmé, corrigé | 341d4af | test : non retrouvé |
| T19 | Aucune sélection des taupes au clavier | P1 | confirmé, corrigé | af273e3 | audit3/verif-taupes2.js |
| T20 | Chronomètre en temps simulé, ralenti avec le navigateur | P2 | contesté | — | — |
| T21 | Rendu permanent après la fin de partie | P2 | confirmé, corrigé | af273e3 | audit3/verif-taupes2.js |
| T22 | DOM du bandeau réécrit à chaque image | P2 | confirmé, corrigé | af273e3 | test : non retrouvé |
| T23 | Couleurs du canvas non actualisées au changement de thème | P2 | déjà corrigé avant la revue | 2d507f7 | audit/taupes.js (B) |
| T24 | Verdict tronqué sur petit écran | P2 | confirmé, corrigé | af273e3 | audit3/t13t24.js, audit3/t24bis.js |
| T25 | Crochet d'essai `window.__taupes` exposé en production | P2 | contesté | — | — |
| T26 | Polices Google Fonts et fichiers PWA externes | P2 | arbitrage produit | — | — |
| T27 | Compteurs non protégés contre une double résolution | P3 | confirmé, corrigé | af273e3 | audit3/verif-taupes2.js |
| T28 | Aucun retour quand un métier est refusé | P2 | confirmé, corrigé | af273e3 | audit3/verif-taupes2.js |
| T29 | Taupes superposées difficiles à distinguer | P2 | contesté | — | — |
| T30 | Aucune preuve automatisée de la faisabilité des niveaux | P1 | confirmé, corrigé | 341d4af | audit3/faisabilite2.js |

**Nature de la preuve.** Par exécution [E] : T03 (`MINE, MINE, CHUTE` : abandon au 3ᵉ pas), T04 (réfuté), T06, T11, T12, T13, T16, T19, T21 (0 peinture en 600 ms), T24 (mesuré de 280 à 390 px), T27, T28, T30 (8/7, 12/9, 10/10). À la lecture [L] : T01, T02, T05, T07, T15, T17, T18, T22.

### Fiches

**T04 — contesté.** Scénario joué [E] : enfoncer une taupe par une creuseuse, lui donner la perceuse, 2 000 pas : `x` reste entre 1 et 229, aucune sortie de carte. Le mécanisme existe dans le code (`solide()` rend « vrai » hors bornes), mais la perceuse s'arrêtait bien avant le bord — parce qu'elle ne perçait rien (INT-01). Une borne explicite a tout de même été posée en `341d4af`. **Écart entre sources** : le message de ce commit présente la sortie du niveau comme un défaut constaté, alors que le journal et le compte-rendu du 2026-12-08 le disent réfuté. Risque résiduel : à revérifier maintenant que la perceuse perce réellement (cas « paroi au bord du niveau » de C4-01).

**T05 — contesté** [L]. `solide()` rend « faux » au-dessus de la carte : l'escalade plafonne au lieu de s'emballer. La revue demandait un terrain synthétique atteignant `y = 0` ; cet essai n'a pas été fait (le harnais ne charge que les trois niveaux livrés). Risque résiduel : faible sur les niveaux actuels, non établi sur un niveau futur.

**T06.** D'abord classé « non reproduit », à tort : le scénario n'était inatteignable que parce que la mineuse était cassée. Une fois T03 corrigé, la bloqueuse sapée tombe de 12 px [E]. Classement initial reconnu comme trompeur.

**T07 — contesté** [L]. La bâtisseuse se tient sur la marche qu'elle vient de poser, donc jamais dans le vide. Garde-fou ajouté en `341d4af` (chute si le pied n'est plus solide après la marche). Doute inscrit au brief n° 4 et repris en C4-03 : peut-elle désormais tomber dans un cas légitime ? La faisabilité des niveaux 1 et 3 rejouée après correction donne les mêmes chiffres [E], ce qui écarte la régression sur les niveaux livrés seulement.

**T08 — contesté.** Recharger une bâtisseuse est voulu et nécessaire : le niveau 3 exige trois segments [E]. La revue reconnaissait qu'il s'agit d'une règle. Reste non traité : la consommation **accidentelle** par double toucher sur une bâtisseuse déjà à l'œuvre. Arbitrage attendu : l'accepter ou la distinguer.

**T09 — contesté.** L'ordre de traitement est déterministe : règle de simulation, pas défaut. La revue déconseillait elle-même de la changer et demandait seulement de la documenter.

**T10 — arbitrage produit.** Scénario : creuser un tunnel **sous** la sortie ; la taupe qui y passe est comptée sauvée ; de même une taupe en chute qui traverse la zone. Interdire durcirait les trois niveaux. Question n° 3 posée au propriétaire le 2026-12-08, sans réponse retrouvée.

**T11.** Diagnostic erroné dans `341d4af` (« la palette n'était jamais cliquable » — faux : `.palette-btn` porte `pointer-events: auto`), rectifié dans `af273e3`, dans le message de commit et dans la PR. Vrai défaut [E] : `elementFromPoint` renvoie le bouton invisible et il prend le focus. Risque résiduel inscrit au brief n° 4 : fenêtre de 0,11 s où la palette serait visible mais non cliquable (C4-08), non vérifié.

**T19 — risque résiduel.** La sélection au clavier gèle le temps (`geleParClavier`). Doute inscrit au brief n° 4 : existe-t-il un chemin où le temps reste gelé sans sélection active ? Non vérifié (C4-07).

**T20 — contesté.** Temps simulé plutôt que réel : choix délibéré, que la revue recommande elle aussi de garder. La mise en pause quand l'onglet passe en arrière-plan existe depuis `2d507f7` [E].

**T24 — risque résiduel.** Mesuré de 280 à 390 px dans ses deux formes [E]. L'agrandissement du texte à 200 %, demandé par la revue, n'a pas été essayé.

**T25 — contesté.** Crochet conservé volontairement : il rend les bancs possibles et, dans un jeu purement local, changer de niveau depuis la console n'est pas une faille. La revue recommandait de le réserver à un mode de diagnostic.

**T26 — arbitrage produit.** Le moteur est autonome ; la page fait deux requêtes externes pour ses polices et dépend d'un manifeste et d'un service worker externes. Question n° 4 du 2026-12-08, sans réponse retrouvée. Voir J18 et C4-16.

**T29 — contesté.** Classé « amélioration facultative », comme le fait la revue. Arbitrage possible si le besoin apparaît en jeu.

**T30.** La demande de la revue a révélé un niveau infinissable (INT-01). Solutions jouées : niveau 1 à 8/7 (bâtisseuse lancée entre x = 194 et 198, une bloqueuse, une bombe), niveau 2 à 12/9 (une perceuse), niveau 3 à 10/10 (trois segments de bâtisseuse). À rejouer après tout changement du moteur physique. Voir INT-03 pour la fenêtre de 5 px.

---

## 6. Page d'accueil — `site/index.html`

**Aucune revue à identifiants ne porte sur ce fichier.** La revue 3 l'annonce « à examiner » et s'arrête avant. Ses constats viennent de la vague 2 et portent les identifiants attribués R2-13 à R2-20 (section 7.2) ; la contre-revue du brief n° 4 y ajoute C4-15. Le fichier a changé depuis la vague 2 : il présente dix jeux au lieu de quatre à `fc945a8`.

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| R2-13 | Course entre le sondage de `/sante` et un clic rapide sur une carte | sans priorité | contesté | — | — |
| R2-14 | Collision possible d'identifiants SVG entre vignettes | sans priorité | contesté [E] : 21 identifiants SVG dans les dix vignettes, aucun doublon ni collision avec la page (compté par script le 2026-12-09) | — | — |
| R2-15 | Requête `/sante` jamais abandonnée après son délai | sans priorité | confirmé, corrigé | 2d507f7 | test : non retrouvé |
| R2-16 | Sondage sans `cache: 'no-store'` | sans priorité | confirmé, corrigé | 2d507f7 | test : non retrouvé |
| R2-17 | Ligne d'état sans `aria-live` | sans priorité | confirmé, corrigé | 2d507f7 | test : non retrouvé |
| R2-18 | Fond des vignettes codé en dur, discordant en thème sombre | sans priorité | contesté : parti pris de conception — les vignettes sont des objets photographiés sur leur fond, comme les plateaux dans les jeux | — | — |
| R2-19 | DOM de l'étagère entièrement reconstruit à chaque filtre | sans priorité | statut non retrouvé | — | test : non retrouvé |
| R2-20 | `fetch` et `Promise` utilisés sans garde | sans priorité | confirmé, corrigé | 2d507f7 | test : non retrouvé |

### Fiches

**R2-13 — contesté.** Écarté sciemment : deviner l'hébergement d'après le protocole aurait donné des liens relatifs morts dans le cas le plus fréquent, la page publiée étant elle aussi en HTTPS. La course subsiste (quelques centaines de millisecondes, seul cas auto-hébergé) ; la raison est consignée dans le code.

**R2-14 — statut non retrouvé.** La revue notait que les identifiants étaient alors distincts et que le risque viendrait d'un futur jeu. **Six vignettes ont été ajoutées depuis** sans que le point ait été revu. [fc945a8] une recherche de doublons sur les attributs `id="…"` écrits en clair n'en trouve aucun ; les identifiants construits par concaténation ne sont pas couverts par cette recherche. À vérifier par exécution.

**R2-15, R2-16, R2-17, R2-20.** Corrigés en `2d507f7` à la lecture [L] ; aucun essai retrouvé (`audit/site.js` ne contrôle que la présence des liens et du texte, et la sonde est inopérante en `file://`).

**R2-18 — statut non retrouvé.** [fc945a8] `#C8CCC4` figure encore trois fois dans le fichier. Défaut d'aspect, sans effet sur la lisibilité selon la revue.

**R2-19 — statut non retrouvé.** Coût multiplié par le passage de quatre à dix cartes ; non mesuré.

---

## 7. Vagues 1 et 2, et demandes non numérotées

### 7.1. Vague 1 — serveur et solitaire (identifiants R1-xx attribués par ce registre)

Trois revues retrouvées (A, B, C) sur quatre annoncées. Méthode : chaque affirmation rejouée contre un serveur neuf avant correction. Bilan annoncé par la source : « quatorze défauts confirmés, dix infirmés » ; le décompte ci-dessous, plus fin, ne se superpose pas terme à terme. Aucune priorité d'origine commune : la gravité indiquée est celle qu'emploie la revue quand elle en donne une.

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| R1-01 | Fichier hors dossier public servi (traversée) — A | critique | confirmé, corrigé | 9455b72 | audit/audit.js, audit/verif.js |
| R1-02 | Traversée par `/site/../` ou `%2e%2e` (reproduction annoncée) — A | critique | contesté | — | audit/audit2.js, audit/verif.js |
| R1-03 | `GET /site/%00` tue le processus — B | « très probable » | confirmé, corrigé | 9455b72 | audit/audit2.js, audit/verif.js |
| R1-04 | `jeu = constructor`, `__proto__`, `toString` : plantage — B | « certain » | confirmé, corrigé | 9455b72 | audit/audit.js, audit/verif.js |
| R1-05 | `options.grille` hostile : `new Array(NaN)` — B | « certain » | confirmé, corrigé | 9455b72 | audit/audit.js, audit/verif.js |
| R1-06 | Ni `try/catch` autour des messages ni `uncaughtException` — B | — | confirmé, corrigé | 9455b72 | test : non retrouvé |
| R1-07 | Continuation isolée exécutée comme un message — A, C | — | confirmé, corrigé | 9455b72 | audit/audit4.js, audit/verif.js |
| R1-08 | Nouvelle trame de données au milieu d'une fragmentation — A, B | — | confirmé, corrigé | 9455b72 | audit/audit2.js, audit/verif.js |
| R1-09 | Trames de contrôle fragmentées ou de plus de 125 octets ; ping renvoyé tel quel — A, B, C | critique (C) | confirmé, corrigé | 9455b72 | audit/audit.js, audit/verif.js |
| R1-10 | Bits RSV acceptés — A, B | — | confirmé, corrigé | 9455b72 | audit/audit2.js, audit/verif.js |
| R1-11 | Coût CPU quadratique par fragmentation — A, B, C | — | contesté | — | audit/audit5.js |
| R1-12 | Fragments vides : nombre illimité, `MAX_MESSAGE` jamais atteint — B | « certain » | confirmé, corrigé | 9455b72 | audit/audit4.js, audit/rss.js, audit/verif.js |
| R1-13 | Aucune limite de salons ni de connexions — A, B, C | haute (C) | confirmé, corrigé (partiel) | 9455b72 | audit/audit.js, audit/verif.js |
| R1-14 | Salon fantôme gardé deux heures après un départ brutal — B, C | haute (C) | confirmé, corrigé | 9455b72 | audit/audit.js |
| R1-15 | Connexions lentes : aucun délai de lecture ni de trame partielle — A, C | — | confirmé, corrigé [E] | c17c15d | jeux-qualite/tests/serveur/lot-c.js (trame jamais finie, délais HTTP) |
| R1-16 | Coups non entiers acceptés — A | — | confirmé, corrigé | 9455b72 | audit/audit5.js, audit/verif.js |
| R1-17 | `Upgrade: WebSocket` en majuscules refusé — A, C | critique (C) | confirmé, corrigé | 9455b72 | audit/audit.js, audit/verif.js |
| R1-18 | `Connection`, version 13 et clé de 16 octets non vérifiées — A | — | confirmé, corrigé | 9455b72 | audit/audit.js, audit/verif.js |
| R1-19 | Aucun contrôle d'`Origin` — A, B | — | confirmé, corrigé [E] | c17c15d | jeux-qualite/tests/serveur/lot-c.js (origine tierce → 403) |
| R1-20 | UTF-8 invalide non signalé (1007) — A | — | confirmé, corrigé | 9455b72 | audit/audit.js, audit/verif.js |
| R1-21 | Trame `Close` mal validée, toujours répondue 1000 — A, C | faible (C) | confirmé, corrigé (partiel) | 9455b72 | audit/verif.js |
| R1-22 | `socket.end()` sans `destroy()` : descripteurs qui fuient — B, C | faible (C) | confirmé, corrigé | 9455b72 | test : non retrouvé |
| R1-23 | Pas de contre-pression à l'écriture — B | — | confirmé, corrigé | 9455b72 | test : non retrouvé |
| R1-24 | Codes à 4 caractères énumérables ; pas de limite d'essais — B, C | haute (C) | confirmé, corrigé (partiel) | 341d4af | audit3/serveur.js (contrôle 3) |
| R1-25 | Lien symbolique sortant d'un dossier public — A, B | — | confirmé, corrigé | 9455b72 | audit/verif.js |
| R1-26 | Fichiers cachés d'un dossier public servis — B | — | confirmé, corrigé | 9455b72 | audit/audit3.js, audit/verif.js |
| R1-27 | Branche 400 de `upgrade` sans gestionnaire d'erreur — B | « par prudence » | confirmé, corrigé | 9455b72 | test : non retrouvé |
| R1-28 | `vivante` ne repasse à vrai que sur un pong — B | — | confirmé, corrigé [L] | c17c15d | — |
| R1-29 | Morpion 11 × 11 : un alignement de 6 ou plus gagne aussi — B | — | statut non retrouvé | — | test : non retrouvé |
| R1-30 | Départ en pleine manche : ni forfait ni fin, le suivant hérite — B, C | moyenne (C) | confirmé, corrigé | 9455b72 | audit/audit5.js, audit/verif.js |
| R1-31 | Un seul joueur peut lancer `nouvelle`, adversaire absent — B | « pas un bug » | statut non retrouvé | — | test : non retrouvé |
| R1-32 | Plusieurs en-têtes `sec-websocket-key` : plantage — C | critique (C) | contesté | — | test : non retrouvé |
| R1-33 | Dossier demandé sans barre finale (`EISDIR`) — C | critique (C) | contesté | — | audit/audit3.js |
| R1-34 | `RACINE = /` : 403 systématique — C | — | statut non retrouvé | — | test : non retrouvé |
| R1-35 | Résidu de refactorisation (`void precedente`) dans `upgrade` — C | faible | confirmé, corrigé | 9455b72 | test : non retrouvé |
| R1-36 | Opcode réservé 0x3 accepté — origine non retrouvée | — | contesté | — | audit/audit2.js, audit/verif.js |
| R1-37 | Morpion 11 × 11 gagnant sur 4 alignés (question du brief) | — | contesté | — | — |
| R1-38 | Objectifs du solitaire faux (question du brief) | — | contesté | — | — |
| R1-39 | Solitaire : « Annuler » après « Temps écoulé » remet la partie en jeu — C | — | confirmé, corrigé | 9455b72 | audit/solitaire2.js (essai S1) |
| R1-40 | Solitaire : « Recommencer » en plein tour de défi remet le chrono à zéro — C | — | confirmé, corrigé | 9455b72 | audit/solitaire2.js (essai S1b), audit/defi.js (voir fiche) |
| R1-41 | Solitaire : diagonales décochées en cours de partie puis « Annuler » — C | — | contesté | — | audit/solitaire2.js (essai S3) |
| R1-42 | Solitaire : rotation ou redimensionnement pendant un glisser — C | — | statut non retrouvé | — | test : non retrouvé |
| R1-43 | Solitaire : rayon de capture de 70 unités trop large — C | — | contesté | — | audit/solitaire2.js (essai S4) |
| R1-44 | Solitaire : annonces du lecteur d'écran qui se coupent (focus et région vivante) — C | — | statut non retrouvé | — | test : non retrouvé |
| R1-45 | Solitaire : sauvegarde corrompue (`custom`, `history`) cassant la page — C | — | contesté | — | audit/solitaire3.js |

#### Fiches

**R1-01 / R1-02.** La faille est réelle mais pas par le vecteur annoncé : `/site/../` et `%2e%2e` renvoient 404 (l'analyseur d'URL normalise) ; `..%2f` passait [E : `GET /site/..%2fdeploy.sh` → 200, 1 313 octets, clé d'API comprise]. Voir INT-02 pour la clé.

**R1-06.** Risque résiduel : le gestionnaire `uncaughtException` consigne et **continue** de servir ; la contre-revue demande un arrêt contrôlé avec redémarrage par le superviseur (C4-11). Non arbitré.

**R1-11 — contesté.** Mesuré [E] : 1 à 2 ms à 8 000 fragments. La boucle est bien quadratique, mais sa constante est négligeable devant la limite de 64 Kio. Le vrai problème était le nombre de fragments (R1-12).

**R1-13 — partiel.** Voir S04 : pas de quota de créations par période, pas d'expiration d'un salon dont le socket reste ouvert mais inactif.

**R1-15 — statut non retrouvé.** Scénario : ouvrir de nombreuses connexions, n'envoyer qu'une partie de trame ou des octets très lentement. [fc945a8] aucun `socket.setTimeout` ; protections indirectes : plafond de 500 connexions et sonde de vie à 25 s. Semble n'avoir jamais été traité ; repris par C4-12.

**R1-16.** Seul `true` a été montré accepté [E : case 1 jouée, trait passé] ; `null`, `[]`, `"2"` n'ont pas pu être départagés avant correction (essais faits hors tour). Après correction les six formes sont refusées [E].

**R1-19 — statut non retrouvé.** Voir S12. Semble n'avoir jamais été traité, en trois vagues.

**R1-21 — partiel.** Voir S13 (motif UTF-8 de la trame `Close` non validé).

**R1-22, R1-23, R1-27, R1-35.** Correctif constaté dans le code et daté de `9455b72` ; aucun verdict écrit ni essai retrouvé [L].

**R1-24 — partiel.** Aucun verdict en vague 1 ; traité en vague 3 sous S08 (limite d'essais oui, longueur du code non).

**R1-28 — statut non retrouvé.** [fc945a8] inchangé : seule la réception d'un pong ranime la connexion. Sans gravité connue.

**R1-29 — statut non retrouvé.** Règle de jeu (gomoku libre : 6 ou plus gagne). La revue : « si vous voulez exactement 5, ce n'est pas le comportement actuel ». Arbitrage produit attendu, jamais posé.

**R1-31 — statut non retrouvé.** La revue ne le tient pas pour un défaut et demande une vérification côté interface.

**R1-32, R1-33 — contestés.** Non reproduit pour le premier ; 404 et processus vivant pour le second [E].

**R1-36 — contesté.** Essai ajouté au banc sans que l'affirmation figure dans les trois revues retrouvées (peut-être dans la quatrième). Déjà refusé en 1002 [E].

**R1-37, R1-38 — contestés.** `align: 5` côté serveur, reconnu par les revues A et B ; les revues confirment les cinq objectifs du solitaire, la revue B précisant n'avoir pas vérifié le petit octogone. La preuve complète reste demandée (R3-01).

**R1-40 — banc à corriger.** Le comportement corrigé est constaté [E] : pions inchangés, chronomètre non remis à zéro, annonce « Pendant un tour de défi, utilisez « Passer la main » ». Mais `audit/defi.js` affiche « ✗ » sur ce contrôle, parce que son prédicat exige un temps identique avant et après le clic alors que le chronomètre continue normalement de courir (0:01 → 0:02). Prédicat à corriger avant de verser ce banc, faute de quoi il signalera une régression qui n'existe pas.

**R1-41 — contesté.** Aucune erreur, annulation correcte [E]. Mais l'objectif affiché et la catégorie du record après changement de règle en cours de partie relèvent de J01 et J13, toujours ouverts.

**R1-43 — contesté.** Raisonnement géométrique (70 unités pour un pas de 100 : le plus proche gagne), non un essai de glissement.

**R1-45 — contesté.** Dix-sept charges franchissant la garde de `load()`, aucune erreur [E]. Le mécanisme décrit est juste mais inatteignable. À revérifier pour la forme décrite par J11.

### 7.2. Vague 2 — Taupes, accueil, morpion, Puissance 4 (identifiants R2-xx attribués par ce registre)

Une seule revue retrouvée, non signée. Bilan annoncé par la source : « onze défauts confirmés et corrigés, quatre infirmés, deux non reproduits » (`2d507f7`). La revue ne donne pas de priorités, sauf mention.

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| R2-01 | Taupes : masque de collision et canvas désynchronisés (coordonnées flottantes) | — | contesté | — | audit/taupes.js (D, D2) |
| R2-02 | Taupes : effet de bord de l'ordre de traitement | — | contesté | — | test : non retrouvé |
| R2-03 | Taupes : la palette fuit le doigt | — | confirmé, corrigé | 2d507f7 | audit/taupes.js (A) |
| R2-04 | Taupes : appui sur un bouton de palette avec léger glissement, jeu laissé gelé | — | statut non retrouvé | — | test : non retrouvé |
| R2-05 | Taupes : bâtisseuse sous un plafond bas (tête dans le plafond, téléportation) | — | non vérifié | — | test : non retrouvé |
| R2-06 | Taupes : grimpeuse dans une cheminée d'un pixel, boucle sans fin | — | non vérifié | — | test : non retrouvé |
| R2-07 | Taupes : Espace active deux choses à la fois | — | confirmé, corrigé | 341d4af | test : non retrouvé |
| R2-08 | Taupes : injouable au clavier | — | confirmé, corrigé | af273e3 | audit3/verif-taupes2.js |
| R2-09 | Taupes : cache de couleurs jamais vidé au changement de thème | — | confirmé, corrigé | 2d507f7 | audit/taupes.js (B) |
| R2-10 | Taupes : rendu à plein régime en pause | — | confirmé, corrigé | 2d507f7 | audit/taupes.js (C) |
| R2-11 | Taupes : palette mal placée après rotation ou redimensionnement | — | statut non retrouvé | — | test : non retrouvé |
| R2-12 | Taupes : pas de pause quand l'onglet passe en arrière-plan | — | confirmé, corrigé | 2d507f7 | audit/taupes.js (E) |
| R2-13 à R2-20 | Page d'accueil : voir la section 6 | | | | |
| R2-21 | Morpion : l'IA 11 × 11 ignore quatre ouverts et doubles menaces ; le tri à 12 peut écarter une case défensive | « défaut majeur » | arbitrage produit | — | — |
| R2-22 | Morpion : pas de capture de pointeur, aperçu figé | — | confirmé, corrigé | 2d507f7 | audit/mp4.js (2), audit/tactile.js (2, 2b) |
| R2-23 | Morpion : filtre de 700 ms contre le clic synthétique (appareils hybrides) | — | statut non retrouvé | — | test : non retrouvé |
| R2-24 | Morpion en ligne : anciens noms affichés au changement de grille | — | statut non retrouvé | — | test : non retrouvé |
| R2-25 | Morpion et P4 : `:has()` sans garde, script mort au démarrage | — | confirmé, corrigé | 2d507f7 | audit/mp4.js (1) |
| R2-26 | Morpion et P4 : « Annuler » après une défaite au temps rend le point | — | confirmé, corrigé | 2d507f7 | audit/mp4.js (3) |
| R2-27 | Morpion : annulation quand la machine a ouvert (historique vide, trait à la machine) | — | confirmé, corrigé | 341d4af | audit3/arbitrage2.js |
| R2-28 | Morpion : `role="application"`, indication de tour hors région vivante | — | statut non retrouvé | — | test : non retrouvé |
| R2-29 | Morpion : filtre SVG de craie recalculé à chaque aperçu en 11 × 11 | — | statut non retrouvé | — | test : non retrouvé |
| R2-30 | Morpion et P4 : `Int8Array.from`, `Math.hypot` (ES6) | — | confirmé, corrigé | 2d507f7 | test : non retrouvé |
| R2-31 | P4 Expert : la recherche déborde son budget « de plusieurs secondes » | critique | contesté | 2d507f7 (rupture de boucle) | audit/mp4.js (4) |
| R2-32 | P4 : sélecteur de plateau actif en ligne | — | confirmé, corrigé | 2d507f7 | audit/mp4.js (6) |
| R2-33 | P4 en ligne : nouvelle manche non annoncée, colonne de focus non remise | — | statut non retrouvé | — | test : non retrouvé |
| R2-34 | P4 : jeton fantôme suspendu après un toucher | — | confirmé, corrigé | 2d507f7 | audit/mp4.js (5), audit/tactile.js (5, 5b, 5c) |
| R2-35 | P4 : défilement amorcé sur la grille pouvant déclencher un clic | — | statut non retrouvé | — | test : non retrouvé |
| R2-36 | P4 : aucun retour vocal quand un jeton est posé | — | statut non retrouvé | — | test : non retrouvé |
| R2-37 | P4 : panneau modal sans déplacement ni piège de focus | — | statut non retrouvé | — | test : non retrouvé |
| R2-38 | P4 : allocations à chaque nœud dans `orderedCols` | — | statut non retrouvé | — | test : non retrouvé |

#### Fiches

**R2-01 — contesté.** [E] 32 160 points sur trois niveaux après 3 600 pas avec des métiers au hasard : aucune valeur hors du binaire, toutes les coordonnées entières. La divergence de bord entre l'arc lissé et le masque, autre mécanisme, a été retenue en vague 3 (T01).

**R2-02 — contesté.** Sans verdict en vague 2 ; repris et écarté sous T09.

**R2-04, R2-11 — statut non retrouvé.** Le second passage sur les Taupes (`af273e3` : annulation centralisée du geste, relâchement recalculé) touche ces chemins, mais aucun essai ne porte sur ces deux scénarios.

**R2-05, R2-06 — non vérifiés.** Jugés plausibles à la lecture ; non reproduits faute de pouvoir fabriquer un niveau sur mesure (le harnais ne charge que les trois niveaux livrés). Non corrigés. Risque : nul sur les niveaux actuels s'ils n'ont ni plafond bas ni cheminée d'un pixel — ce qui n'est pas démontré. Arbitrage attendu : doter le harnais d'un chargeur de niveau synthétique.

**R2-07, R2-08, R2-27.** Sans correctif en vague 2 ; corrigés en vague 3 sous T18, T19 et M03.

**R2-21 — arbitrage produit.** Critiques jugées « justes et bien vues », mais relevant de la force de jeu : « des choix de conception, pas des défauts ». Question posée le 2026-12-08, sans réponse retrouvée. À joindre à la campagne IA (P02, M04, M05).

**R2-23 — statut non retrouvé.** La revue 3 recommande de garder ce garde-fou jusqu'à des essais sur appareils réels (R3-06).

**R2-28, R2-33, R2-36, R2-37 — statut non retrouvé.** Accessibilité des deux jeux ; recoupent M24 et P16. Semblent n'avoir jamais été traités.

**R2-30.** Le reproche « ES5 violé » venait du brief, qui disait « ES5 » sans nuance ; le plancher réel est un navigateur de 2013 environ. Le brief a été corrigé.

**R2-31 — contesté quant à l'ampleur.** Mesuré [E] : 1 644 ms pour 900 annoncés, pas « plusieurs secondes ». La rupture de boucle a tout de même été ajoutée. Voir P14.

### 7.3. Revue 3 — demandes sans identifiant (identifiants R3-xx attribués par ce registre)

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| R3-01 | Solitaire : preuves des objectifs — voir section 2 | sans priorité | confirmé, corrigé [E] — objectifs prouvés | cf76dd5 | jeux-qualite/tests/solitaire/objectifs.js (9 réglages, solutions.json) |
| R3-02 | Morpion : vérifier exhaustivement que le niveau Fort ne perd jamais en 3 × 3 (5 478 positions, minimax indépendant) | sans priorité | non vérifié | — | test : non retrouvé |
| R3-03 | P4 : tableau de performance de l'IA (`orderedCols`, `lineAt`, `wouldWin`, calcul synchrone, `appliquerEtat`) | P2 | statut non retrouvé | — | test : non retrouvé |
| R3-04 | Morpion : tableau de performance (filtres SVG, évaluation des fenêtres, tri des candidats, reconstruction des marques) | P2 à P3 | statut non retrouvé | — | test : non retrouvé |
| R3-05 | P4 : colonnes de 37,7 px à 8 colonnes sur 320 px | sans priorité | statut non retrouvé | — | test : non retrouvé |
| R3-06 | Morpion : filtre de 700 ms à garder jusqu'aux essais sur Android, iOS et ordinateurs tactiles | sans priorité | non vérifié | — | test : non retrouvé |
| R3-07 | Taupes : libellés distincts pour les deux boutons « Cadence » | sans priorité | confirmé, corrigé | af273e3 | test : non retrouvé |

**R3-02 — non vérifié.** La page affirme que le niveau Fort ne peut pas perdre en 3 × 3. Seule preuve retrouvée : quatre parties jouées sans défaite de la machine. La confrontation exhaustive demandée n'a pas été faite ; elle conditionne aussi M06.

### 7.4. Défauts trouvés par les bancs, hors revues (identifiants INT-xx attribués par ce registre)

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| INT-01 | Taupes : la perceuse ne perçait rien (elle sondait le tunnel qu'elle venait d'ouvrir) ; niveau 2 infinissable | — | confirmé, corrigé | 341d4af | audit3/perceuse.js, audit3/apres.js, audit3/faisabilite2.js |
| INT-02 | Clé `HEALTH_API_KEY` en clair dans `deploy.sh` et dans l'historique git | — | arbitrage produit | — | — |
| INT-03 | Taupes, niveau 1 : fenêtre de lancement de 5 px, bloqueuse puis bombe obligatoires | — | arbitrage produit | — | audit3/faisabilite2.js |
| INT-04 | Script de déploiement : dossier `taupes` oublié, `pm2 start` non rejouable | — | confirmé, corrigé | 6348b9c | test : non retrouvé |

**INT-01.** [E] `pasEnPerce: 1`, dalle de 46 px non traversée ; après correction 81 pas, dalle traversée, 12/12. Aucune des revues ne l'avait vu ; toutes annonçaient le défaut inverse (T04). Risque résiduel inscrit au brief n° 4 : le sondage porte sur les colonnes 9 à 14 — assez pour une paroi épaisse, pas trop pour ne pas percer au-delà du besoin ? Non vérifié (C4-01).

**INT-02 — arbitrage produit.** La traversée (R1-01) rendait la clé lisible à distance ; la faille est fermée, la clé reste dans le dépôt et son historique. Elle figure aussi en clair dans quatre tâches programmées (« Bernays Vague 2 », « Campaign Daily Tracker », « COMEX Weekly Monitor », « VPS Daily Health Check ») que sa rotation casserait si elles ne sont pas mises à jour dans le même mouvement. Décision du propriétaire du VPS, demandée deux fois, sans réponse retrouvée.

**INT-03 — arbitrage produit.** Une bâtisseuse porte exactement 28 px et les marcheuses vont deux fois plus vite qu'elle [E] : il faut la lancer entre x = 194 et 198. La contre-revue chiffre la fenêtre à environ 3,4 px d'écran sur un téléphone de 360 px et recommande 15 à 20 px logiques par un ajustement local du niveau (C4-04). Il n'est pas démontré que ce soit la seule solution.

---

## 8. Contre-revue du brief n° 4 (reçue le 2026-12-09 à 01:51 UTC, après `fc945a8`)

Retours de ChatGPT et Gemini sur le brief, non numérotés ; identifiants C4-xx attribués par ce registre. La contre-revue précise que ses « angles morts » sont « des risques à vérifier dans le nouveau code, et non des vulnérabilités reproduites ». **Aucun n'a été examiné à la date de ce registre** : tous sont « non vérifié ». C'est cette contre-revue qui demande le présent registre (son lot A), le traitement du solitaire (lot B) et le versement des bancs dans le dépôt (lot H).

| Identifiant | Description courte | Priorité d'origine | Statut | Commit | Test associé |
|---|---|---|---|---|---|
| C4-01 | Taupes : généralité du correctif de la perceuse (parois de 1, 5, 46, 100 px, deux parois, bord du niveau, vers la gauche) ; constantes 9 et 14 | P1 | confirmé [E] : la correction tient (parois de 1, 5, 46, 100 px, deux sens) ; un défaut voisin trouvé et corrigé (forage du vide à moins de 15 px du bord). Constantes : 9 se déduit de la géométrie, 14 est un réglage | fa1c085 | jeux-qualite/tests/taupes/d1-perceuse.js (38), d1-perceuse-constantes.js (5) |
| C4-02 | Taupes : tunnel de la mineuse praticable par cinq taupes suiveuses, dans les deux sens | — | confirmé [E] : la correction tient ; une mineuse et six suiveuses, 7 sur 7 vivantes dans les deux sens | fa1c085 | jeux-qualite/tests/taupes/d2-mineuse.js (28) |
| C4-03 | Taupes : la bâtisseuse peut-elle tomber dans un cas légitime ; moment du contrôle d'appui | — | confirmé, corrigé [E] : la construction au-dessus du vide tient ; deux défauts trouvés et corrigés (appui contrôlé au mauvais instant, chantier sous un plafond qui coinçait la taupe à vie) | fa1c085 | jeux-qualite/tests/taupes/d3-batisseuse.js (29), d3b-bloqueuse.js (5) |
| C4-04 | Taupes : fenêtre de 5 px du niveau 1 ; cartographier toutes les positions de lancement | — | confirmé [E], arbitrage produit : fenêtre réelle de 8 px (192 à 199, 267 ms) et non 5 ; la bâtisseuse seule sauve 9 taupes ; trois ajustements chiffrés portent la fenêtre à 16–20 px | — | jeux-qualite/tests/taupes/d4-niveau1.js |
| C4-05 | Morpion et P4 : inventaire de toutes les écritures de `opener` ; invariant « l'ouvreur ne change pas pendant une manche » | — | confirmé, corrigé [E] : inventaire des écritures fait ; un défaut trouvé (ouvreur faux après rechargement d’une manche gagnée) ; trois invariants contrôlés | 0944672 | jeux-qualite/tests/morpion/transitions.js, jeux-qualite/tests/puissance4/transitions.js |
| C4-06 | Morpion et P4 : cycle de vie de la file `enAttente` (socket jamais ouvert, clics répétés, action destinée à un ancien salon) | P1 | confirmé, corrigé [E] : la file est remplacée par une intention unique par connexion ; cinq défauts reproduits et corrigés | 0944672 | jeux-qualite/tests/morpion/ligne.js, jeux-qualite/tests/puissance4/ligne.js (21 contrôles chacun) |
| C4-07 | Taupes : gel permanent possible au clavier ; seize combinaisons des quatre causes de suspension | — | contesté [E] : les 16 combinaisons sont conformes, aucun gel résiduel ; deux défauts périphériques corrigés (annonce fausse sous pause, attribut résiduel de la palette) | fa1c085 | jeux-qualite/tests/taupes/d6-gel.js (31) |
| C4-08 | Taupes : transition de visibilité de la palette (0,11 s), fermeture puis réouverture, animations réduites | — | confirmé, corrigé (partiel) [E] : la palette au repos est inerte et l’animation ne décide pas de l’attribution ; préférence de mouvement réduit désormais respectée ; reste 110 ms de fondu où elle prend le focus sans effet sur le jeu | fa1c085 | jeux-qualite/tests/taupes/d7-palette.js (16) |
| C4-09 | Serveur : limite d'essais de code insuffisante (reconnexion, connexions parallèles, remise à zéro) ; code à 6 caractères ; limitation par adresse avec expiration | P0 avant exposition publique | confirmé, corrigé (partiel : code à 6 caractères = arbitrage produit) | c17c15d | jeux-qualite/tests/serveur/lot-c.js |
| C4-10 | IA : ne pas laisser P02, M04/P18 et M05 en l'état | — | confirmé, corrigé (partiel) [E] : P02 et M05 corrigés ; M04 et P18 mesurés et laissés, faute de gain démontré | 0944672 | voir P02, M04, P18, M05 |
| C4-11 | Serveur : `uncaughtException` qui laisse tourner un processus à l'état incertain | — | confirmé, corrigé [E] | c17c15d | jeux-qualite/tests/serveur/lot-c.js (exception hors de tout try → 1012, arrêt, code 1) |
| C4-12 | Serveur : durée de rétention (fragments incomplets, poignées de main inachevées, connexions inactives), fréquence des messages, journaux | — | confirmé, corrigé [E] (journaux : rotation laissée à PM2) | c17c15d | jeux-qualite/tests/serveur/lot-c.js (rétention, rafale) |
| C4-13 | Protocole : version, identifiant de manche, numéro de révision de l'état | — | confirmé, corrigé (partiel) : protocole et manche en place, pas de numéro de révision | c17c15d | jeux-qualite/tests/serveur/lot-c.js (coup périmé → PERIME) |
| C4-14 | Serveur : autorité unique sur le chronomètre en multijoueur ; une seule décision terminale | — | contesté : le serveur n’arbitre aucun chronomètre, le rythme est désactivé en ligne ; coups, fins, forfaits et scores sont déjà décidés par lui seul | — | audit3/serveur.js (4a à 4d) |
| C4-15 | Accueil : la sonde de santé ne distingue pas « serveur disponible » de « prêt à accepter des parties » | — | confirmé, corrigé [E] | c17c15d | jeux-qualite/tests/serveur/lot-c.js (/sante : `pret`) |
| C4-16 | PWA : manifestes, service workers et caches hors du périmètre relu ; anciennes versions en cache face à un nouveau protocole | — | non vérifié | — | — |
| C4-17 | Serveur : plafonds par adresse à calibrer pour les adresses partagées (écoles, entreprises, réseaux mobiles) | — | confirmé, corrigé [E] — et défaut trouvé : derrière nginx tous les joueurs partageaient 127.0.0.1 | c17c15d | jeux-qualite/tests/serveur/lot-c.js (X-Real-IP, isolation entre réseaux) |

**C4-09** recoupe S08 et R1-24 : le code de salon compte toujours 4 caractères à `fc945a8`. **C4-11** recoupe R1-06. **C4-14** : à `fc945a8` le serveur n'arbitre aucun chronomètre (le rythme est masqué en ligne) ; à lire comme une exigence pour un futur chronomètre distant. **C4-16** : le défaut « pages figées hors ligne » (cache avant réseau) a été corrigé en `03de772`, avant les revues ; la mise à jour d'un jeu installé face à un changement de protocole n'a jamais été essayée.

---

## 9. Jeux neufs — aucun constat

`bataille/`, `taquin/`, `memory/`, `awale/`, `mots/`, `dames/` et le module `bataille` du serveur (`33e1401`, `c3f486c`, `f99cdda`, `8a6ad40`, `fc945a8`) ont été écrits après les trois vagues et n'ont été relus par personne d'autre. Leurs bancs (`audit3/*-banc.js`, `audit3/bataille-serveur.js`, `audit3/bataille-nav.js`, `audit3/dames-ui.js`, `audit3/awale-ui.js`) vérifient les règles, non des constats de revue. Les doutes de l'auteur sont listés dans le brief n° 4, section 3 bis ; ils deviendront des lignes de ce registre quand une revue les aura confirmés ou écartés.

---

## 10. Tenue du registre

- Une ligne par constat, jamais supprimée. Un constat repris par une revue ultérieure garde sa ligne et renvoie à la nouvelle.
- Toute nouvelle revue reçoit sa section **avant** le début des corrections, avec tous ses identifiants au statut « non vérifié » : c'est l'étape qui a manqué pour J01–J18.
- Un statut ne passe à « confirmé, corrigé » qu'avec un commit et, autant que possible, un test nommé ; à défaut la mention [L] reste.
- Les identifiants attribués par ce registre (`R1-`, `R2-`, `R3-`, `INT-`, `C4-`) ne sont jamais réutilisés ni renumérotés.

---

## 11. Régularisation du 2026-12-27 — revue générale de `8f64860` (dite « revue n° 5 »)

Ces constats avaient été traités sans être inscrits ici. Les identifiants de la
revue (D, S, B, L, E, J) sont préfixés **RG-** pour ne pas les confondre avec
les décisions D1 à D8 du propriétaire (section 13). Commits : `8f64860..7749f73`.
Résultat : recette du 2026-12-26 sur `d3a087f`, 58 bancs sur 59 (section 14).
Gravité : P0 bloquant, P1 majeur, P2 moyen, P3 mineur.

| Id | Origine | Fichier | Gravité | Verdict | Commit | Banc | Résultat | Risque résiduel | Décision produit |
|---|---|---|---|---|---|---|---|---|---|
| RG-D1 | revue générale (C, G) | `jeux-serveur/deploy-jeux.sh` | P0 | reproduit, corrigé | 90598de | deploiement/deploy.js | ok | jamais joué sur le VPS | — |
| RG-D2 | revue générale | `serveur.js` | P1 | reproduit, corrigé | d20bb7b | serveur/mise-en-ligne.js | ok | — | — |
| RG-D3 | revue générale | `serveur.js` | P2 | reproduit, corrigé | af14bdc | serveur/mise-en-ligne.js | ok | — | — |
| RG-D4 | revue générale | `site/index.html` | P2 | reproduit, corrigé | 2bdda11 | site/hors-ligne.js | ok | — | — |
| RG-S1 | revue générale | `serveur.js` (bataille) | P1 | reproduit, corrigé | f318994 | serveur/bataille-depart.js | ok | — | — |
| RG-S2 | revue générale | `serveur.js` | P1 | reproduit, corrigé — écart, puis remplacé par Q9 | f37aab3, 10ad03d | serveur/reseau-partage.js, q9-seaux.js | ok | attaquant derrière la même adresse que des joueurs (AR-E2) | Q9 |
| RG-S3 | revue générale | `serveur.js` | P1 | reproduit, corrigé | f255f94 | serveur/mise-en-ligne.js | ok | — | — |
| RG-S4 | revue générale | `serveur.js` | P1 | corrigé (à l'arrêt demandé seulement) | ab553a3, fc80b09 | serveur/redemarrage.js, q5-sauvegarde.js | ok | arrêt brutal = parties perdues | D4 (section 13) |
| RG-S5 | revue générale | `serveur.js` | P2 | corrigé — écart (fait par le serveur, pas nginx) | fc48504, 1e3cf5a | serveur/q6-compression.js | ok | nginx du VPS non vérifié | — |
| RG-B1 | revue générale | `bataille/index.html` | P1 | reproduit, corrigé | a97b594 | bataille/revue5.js | ok | brouillon perdu au rechargement (RG-B1b) | — |
| RG-B1b | compte rendu n° 6 §8 | `bataille/index.html` | P2 | confirmé, non corrigé à `d3a087f` | — | — | — | — | décision : corriger (12.2) |
| RG-B2 | revue générale | `bataille/index.html` | P1 | reproduit, corrigé | cc62e62 | bataille/revue5.js | ok | — | — |
| RG-B3 | revue générale | `bataille/index.html` | P2 | reproduit, corrigé | e9bb465 | bataille/revue5.js | ok | — | — |
| RG-B4 | revue générale | `bataille/index.html` | P3 | reproduit, corrigé | c01e602 | bataille/revue5.js | ok | focus perdu après R (§8) | — |
| RG-B5 | revue générale | `bataille/index.html` | P1 | reproduit, corrigé | 5933cab | bataille/revue5.js | ok | — | — |
| RG-B6 | revue générale | `bataille/index.html` | P2 | corrigé | 1810a23 | bataille/revue5.js, arbitrages-p6.js | ok | jamais essayé au doigt réel | — |
| RG-L1 | revue générale | morpion, P4, bataille | P1 | reproduit, corrigé | e017d07, 1d768dd | revue5.js des trois jeux | ok | — | — |
| RG-L2 | revue générale | morpion, P4, bataille | P1 | reproduit, corrigé | 9bdd2cb, 5ad4edd | revue5.js | ok | place mémorisée sans date (§8) | — |
| RG-L3 | revue générale | morpion, P4, bataille | P1 | reproduit, corrigé | 2f7de68, dbcdc58 | revue5.js | ok | — | — |
| RG-L4 | revue générale | morpion, P4, bataille | P1 | reproduit, corrigé | e80dfb2, 017783b | revue5.js | ok | — | — |
| RG-L5 | revue générale | morpion, P4, bataille | P2 | ajouté | 311f22e, 4e07703 | revue5.js, arbitrages-p5.js | ok | siège laissé occupé après invitation (RG-L5b) | — |
| RG-L5b | compte rendu n° 6 §8 | morpion, P4 | P2 | confirmé, non corrigé à `d3a087f` | — | — | — | — | décision : corriger (12.1) |
| RG-L6 | revue générale | morpion, P4, bataille | P3 | corrigé | 419494a, 699b7f0 | revue5.js | ok | — | — |
| RG-L7 | revue générale | morpion, P4, bataille | P2 | reproduit, corrigé | 882ce92, 3d83bc2 | revue5.js | ok | — | — |
| RG-L8 | revue générale | morpion, P4, bataille | P2 | reproduit, corrigé | 90dc535, 06fc49d | revue5.js | ok | rail de l'accueil garde le dernier score (§8) | — |
| RG-E1 | revue générale | solitaire, morpion, P4 | P2 | reproduit, corrigé (cause plus large) | 452ff70, 6072744 | ecrans/mise-en-page.js | ok | — | — |
| RG-E2 | revue générale | dix jeux | P2 | reproduit, corrigé — écarts | 6ccaf93 … 0ce6ab1 | ecrans/mise-en-page.js | ok | colonne de droite qui défile en paysage (morpion, P4, bataille) | — |
| RG-E3 | revue générale | memory, dames, taupes, solitaire, bataille | P2 | reproduit, corrigé | fff22c2 … 0121e46 | ecrans/mise-en-page.js | ok | dames, taupes, awalé plus hauts que 1366 × 650 | — |
| RG-E4 | revue générale | `taupes/index.html` | P2 | reproduit, corrigé | 19f9bee | taupes/e4-rotation.js | ok | — | — |
| RG-E5 | revue générale | `taupes/index.html` | P3 | reproduit, corrigé — écart (disparition sans fondu) | 0d9af5d | taupes/e5-fondu-fermeture.js, d7-palette.js | ok | voir C4-08 | — |
| RG-E6 | revue générale | solitaire, morpion, P4 | P2 | corrigé | b6a291e, d373427 | solitaire/e6-encoche.js | ok | jamais vu sur un iPhone | — |
| RG-E7 | revue générale | — | P3 | réglé en paysage par E2 ; portrait : limite physique | — | — | — | — | — |
| RG-J1 | revue générale | `solitaire/index.html` | P2 | reproduit pour moitié, corrigé | c59851c | solitaire/j1-defi-rechargement.js | ok | record inscrit pendant un défi (→ Q8) | Q8 |
| RG-J2 | revue générale | solitaire, taquin | P2 | reproduit, corrigé | 244750a | taquin/j2-record-zero.js | ok | — | — |
| RG-J3 | revue générale | `taquin/index.html` | P2 | reproduit, corrigé — écart | 4b745fa | taquin/j3-fleches-focus.js | ok | — | — |
| RG-J4 | revue générale | — | — | laissé, comme demandé | — | — | — | — | — |
| RG-S6 | compte rendu n° 6 §8 | `serveur.js` | P2 | confirmé, non corrigé à `d3a087f` : `end` des sockets non écouté | — | — | — | présence fantôme 25 à 50 s | — |
| RG-B7 | compte rendu n° 6 §8 | `bataille/index.html` | P2 | confirmé, non corrigé à `d3a087f` : deux onglets se disputent la place | — | — | — | — | décision : corriger (12.3) |

**Fondu de la palette des Taupes (C4-08, RG-E5), réexaminé le 2026-12-27.** Le reste
de C4-08 (110 ms de fondu de fermeture pendant lesquels la palette prenait le focus)
est **fermé par `0d9af5d`** : à la fermeture, la palette passe en `visibility: hidden`
sans délai ; `taupes/e5-fondu-fermeture.js` le vérifie, transitions figées à chaque
instant du fondu (elementFromPoint, focus, Tab, vrai clic). Prix assumé : plus de fondu
à la fermeture. L'ouverture reste animée et cliquable dès son début : c'est le geste
du joueur, classé **préférence**, pas défaut. Aucun changement de code.

## 12. Régularisation — arbitrages Q1 à Q10 et leurs écarts (`22bad45..08e550e`)

Décisions du propriétaire du 2026-12-11. Autorisations vérifiées le 2026-12-27 :
**le quota du niveau 3 des Taupes n'a jamais changé** (10 sur 14 depuis
`093bb29` ; `eccf437` ne touche que des bancs, la solution tolérante sauve 12) ;
le Moyen du Puissance 4 a été adouci conformément à la décision « Q6 — B »
(`e1ea336`, profondeur 4 → 3, bruit 24 → 48).

| Id | Origine | Fichier | Gravité | Verdict | Commit | Banc | Résultat | Risque résiduel | Décision produit |
|---|---|---|---|---|---|---|---|---|---|
| AR-Q1 | arbitrage | serveur, trois pages | P0 avant exposition | appliqué | 7c84401, 7ebafd7, 3f43575 | serveur/q1-protocole.js, bataille/arbitrages-q1.js | ok | — | Q1 |
| AR-Q2 | arbitrage | `taupes/index.html` | P2 | appliqué | 04b70ea, 2f12bcb | taupes/q2-niveau1-banquette.js | ok | — | Q2 |
| AR-Q3 | arbitrage | `taupes` (bancs) | P2 | appliqué sans changer le quota | eccf437 | taupes/q3-niveau3-decalages.js | ok | — | Q3 |
| AR-Q4 | arbitrage | `taupes` (banc) | P3 | comportement fixé par un banc | 1e17766 | taupes/q4-sortie.js | ok | — | Q4 |
| AR-Q5 | arbitrage | onze pages, `polices/` | P2 | appliqué | 22bad45 | polices/polices.js | ok | — | Q5 |
| AR-Q6 | arbitrage | `puissance4/index.html` | P2 | appliqué | e1ea336 | puissance4/q6-moyen.js | ok | — | Q6 |
| AR-Q7 | arbitrage | dames | — | planifié (lot 7D) | cc8f8ff | — | — | — | Q7 |
| AR-Q8 | arbitrage | `solitaire/index.html` | P2 | appliqué | 6846216 | solitaire/q8-records.js | ok | voir AR-E8 | Q8 |
| AR-Q9 | arbitrage | `serveur.js` | P1 | appliqué | 10ad03d, 66201a8 | serveur/q9-seaux.js, bataille/arbitrages-trop.js | ok | voir AR-E1, AR-E2 | Q9 |
| AR-Q10 | arbitrage | lot 7 | — | planifié, non commencé ; ordre revu le 2026-12-27 (7A à 7F) | cc8f8ff, 67c2689 | — | — | — | Q10 |
| AR-E1 | écart Q9 | `serveur.js` | P2 | seul `SALON_INCONNU` consomme un jeton | — | — | — | oracle d'existence | **D1 : OUI** |
| AR-E2 | écart Q9 | `serveur.js` | P3 | limite connue (même adresse) | — | serveur/q9-seaux.js | mesuré | joueur légitime 0 à 2 entrées sur ~20 essais | — |
| AR-E3 | écart | `serveur.js` | P2 | `numero` facultatif | — | — | — | — | **D2 : OUI** |
| AR-E4 | écart | `serveur.js` | P3 | sauvegarde marquée `protocole: 1` (retour arrière) | — | serveur/q5-sauvegarde.js | ok | — | — |
| AR-E5 | écart | `serveur.js` | P3 | X-Forwarded-For plus lu | dc078ae | serveur/q7-ipclient.js | ok | — | — |
| AR-E6 | écart | trois pages | P2 | vieux serveur : morpion/P4 refusent, bataille joue | — | — | — | — | **D3 : uniformiser** |
| AR-E7 | écart | anciennes pages en cache | P3 | message sans « Recharger », lien à 6 signes ignoré | — | morpion/arbitrages.js P1 | ok | non corrigeable dans une page figée | — |
| AR-E8 | écart Q8 | `solitaire/index.html` | P3 | temps du défi en infobulle ; anciens records indiscernables | — | solitaire/q8-records.js | ok | — | — |
| AR-E9 | écart Q6 | banc | — | critère « adouci » ajouté (ancien Moyen ≥ 60 % contre le nouveau) | e1ea336 | puissance4/q6-moyen.js | ok (77–78,5 %) | — | — |
| AR-E10 | écart | `taupes/index.html` | P3 | carte de victoire à 320 px | dbb05af | taupes (lanceur) | ok | — | — |

## 13. Nouveaux développements (`2ea7479..d3a087f`) et décisions D1 à D8

Jamais relus par un tiers : aucun constat de revue, inscrits pour mémoire.

| Id | Objet | Commits | Bancs | Résultat | Risque résiduel |
|---|---|---|---|---|---|
| DEV-01 | Styles au choix (moderne, réaliste, années 1950) dans 8 jeux | 2ea7479, 537fbfb, 41c113a, 43daa8d, 084800f, 8dba1e3, 4a7c199, ce0c30b, 0f8ffb9 | styles/fichiers.js, `<jeu>/styles.js` | ok, sauf INV-01 | non relus |
| DEV-02 | Bataille : images, animations, sons coupés par défaut ; panneau Style | 537fbfb, 34536c6, c913e70 | bataille/styles.js | ok | — |
| DEV-03 | Bataille : placement côte à côte permis, bouton d'orientation | 5a1737d | bataille/jeu.js | ok | — |
| DEV-04 | Mode d'emploi illustré des dix jeux | 3b9b62c | — | non contrôlé par un banc | captures non vérifiées |
| DEV-05 | Mascotte des Taupes | b4c32e3 | taupes (lanceur) | ok | — |
| DEV-06 | Bouton « ← Jeux » dans les dix jeux | c2cae40 | ecrans/mise-en-page.js | ok | — |
| DEV-07 | Échecs, onzième jeu | d3a087f | echecs/regles.js, interface.js | ok | **revue indépendante obligatoire avant le jeu à distance** |

| Décision | Date | Contenu | Statut au 2026-12-27 |
|---|---|---|---|
| D1 | 2026-12-27 | recherches infructueuses consomment un jeton (inexistant, expiré, complet, autre jeu) | appliqué `07a53ca` (banc `serveur/d1-recherches.js`, 7 échecs avant, 10/10 après) ; reste à trancher : garder `SALON_COMPLET`/`JEU_INCOMPATIBLE` distincts (voir §15) |
| D2 | 2026-12-27 | `manche` et `numero` exigés, aucune action rejouée deux fois | appliqué : serveur `2a97db5` (banc `serveur/d2-numeros.js`, 14 échecs avant, 17/17 après), pages `63e3fc5` (banc `distance.js D2`) |
| D3 | 2026-12-27 | compatibilité du protocole uniforme dans les trois jeux | appliqué `262c07e` (banc `distance.js D3`, matrice réelle avec le serveur de `7749f73`) ; interprétation à valider (voir §15) |
| D4 | 2026-12-27 | sauvegarde toutes les 5 s (à mesurer) et aux transitions, plus à l'arrêt | appliqué `5d975b0` (banc `serveur/d4-persistance.js`, 12 échecs avant, 15/15 après ; mesures §15) ; valeurs par défaut à valider |
| D5 | 2026-12-27 | rotation de `HEALTH_API_KEY` préparée | procédure écrite (`securite/ROTATION-HEALTH_API_KEY.md`) ; **exposition confirmée, dépôt public** ; rotation effective sur GO |
| D6 | 2026-12-27 | domaines `larecre.com`, `larecre.games` (301), `staging.larecre.com` | configurations prêtes (`jeux-serveur/domaines/`) ; rien de réservé ni d'installé |
| D7 | 2026-12-27 | séparation dans `madou2801/la-recre` ; ne pas fusionner la PR n° 16 | plan écrit et essayé en local (`MIGRATION-DEPOT.md`) ; exécution sur GO |
| D8 | 2026-12-27 | styles des échecs (classique bois, moderne, rétro) autorisés ; revue du moteur avant le jeu à distance | styles faits `e729dca` (banc `echecs/styles.js` 38/38) ; bancs du moteur `57ab728` ; rapport `01e6908` ; deux défauts du moteur constatés, non corrigés (EC-D1, EC-D2, §15) ; jeu à distance non commencé |

## 14. Anomalies trouvées pendant l'inventaire du 2026-12-26

| Id | Origine | Fichier | Gravité | Verdict | Commit | Banc | Résultat | Risque résiduel | Décision produit |
|---|---|---|---|---|---|---|---|---|---|
| INV-01 | recette 2026-12-26 | `jeux-qualite/tests/taquin/styles.js` | P3 | confirmé, trois défauts du banc, jeu non en cause : (a) aucune tuile à sa place après un mélange au hasard (≈ 1 fois sur 3) → disposition connue posée par `__taquin.poser` ; (b) attente fixe de 800 ms après rechargement, trop courte sous charge (6/100) → attente de la condition ; (c) `check()` exigeait qu'un bouton reste coché alors que la page le décoche à dessein (1/100) → `click()` | `ea0a733` | taquin/styles.js | 100/100 (charge 0,68 à 3,11) ; séries intermédiaires : 97/100 (3 collisions de port avec une série lancée en parallèle, aucun contrôle en échec), 93/100 (défauts b et c) | — | correction validée |
| INV-02 | inventaire | `deploy.sh`, `health-server.js` (hors La Récré) | **P0** | confirmé : `HEALTH_API_KEY` en clair dans un **dépôt public** depuis `fce6a64` | — | — | — | clé lisible par tous | révocation à décider (D5) ; recoupe INT-02 |
| INV-03 | inventaire | `REGISTRE-ANOMALIES.md` | P2 | registre arrêté au 2026-12-09 | (ce commit) | — | régularisé | — | — |
| INV-04 | inventaire | `jeux-qualite/README.md` | P3 | « dix cartes » au lieu de onze | — | — | — | — | — |
| INV-05 | inventaire | dépôt | P1 | `master` est la branche de production Vercel `crm-monpermiscpf` : une fusion de la PR n° 16 y déclencherait un déploiement d'un autre produit | — | — | — | — | **ne pas fusionner (D7)** |
| INV-06 | inventaire | `jeux-serveur/deploy-jeux.sh` | P3 | adresse IP du VPS écrite par défaut | — | — | — | — | variable obligatoire après migration |


## 15. Corrections du 2026-12-27 (D1 à D4, jeu à distance, échecs)

Chaque banc listé a échoué sur l'ancien code puis passe après correction, sauf mention. Mesures en Chromium sans affichage uniquement ; Firefox et WebKit ne sont pas installés ici.

| Identifiant | Origine | Fichier | Gravité | Verdict | Commit | Banc | Résultat | Risque résiduel | Décision produit |
|---|---|---|---|---|---|---|---|---|---|
| DEV-D1 | arbitrage D1 | `jeux-serveur/serveur.js` | P2 | corrigé ; un salon expiré restait joignable jusqu'à 60 s (corrigé en route) | `07a53ca` | `serveur/d1-recherches.js` | 7 échecs avant, 10/10 après ; seau vide : même réponse dans 7 cas, délai médian 0,09 à 0,22 ms | `SALON_COMPLET` et `JEU_INCOMPATIBLE` révèlent encore l'existence d'un code tant qu'il reste des jetons ; une classe derrière une même adresse vide le seau réseau en 20 clics sur un salon complet | garder ou fondre les deux codes : **à trancher** |
| DEV-D2s | arbitrage D2 | `jeux-serveur/serveur.js` | P2 | corrigé ; nouveau code `MESSAGE_INCOMPLET` ; pose de flotte : `numero` facultatif, 0 s'il est présent | `2a97db5` | `serveur/d2-numeros.js` (+ 5 bancs mis au protocole, 2 contrôles de `q4-coups.js` inversés par la décision) | 14 échecs avant, 17/17 après | les pages affichent `MESSAGE_INCOMPLET` tel quel (client non conforme seulement) | — |
| DEV-D2p | arbitrage D2 | `morpion/`, `puissance4/`, `bataille/index.html` | P2 | corrigé ; « nouvelle » et la pose partaient sans `numero` | `63e3fc5` | `distance.js D2` | 1, 1 et 2 échecs avant, tout passe après | — | — |
| DEV-D3 | arbitrage D3 | les trois pages | P2 | corrigé ; refus `MISE_A_JOUR` sans reprise d'office ; serveur plus ancien : on joue | `262c07e` | `distance.js D3`, `morpion/arbitrages P1`, `bataille/arbitrages-p1` (assertions P1 alignées sur D3) | échec morpion et P4 avant, tout passe après | l'ancienne page restée en cache n'est pas corrigeable | serveur plus récent qui accepte la page : note au lieu du panneau bloquant, **à valider** |
| DEV-D4 | arbitrage D4 | `jeux-serveur/serveur.js` | P1 | corrigé ; écriture toutes les 5 s si changement, 250 ms après une transition, à l'arrêt ; mise de côté `.ecartee` après 3 démarrages ratés | `5d975b0` | `serveur/d4-persistance.js` (SIGKILL, corruption, disque plein, droits, 5 redémarrages, boucle, retour arrière) | 12 échecs avant, 15/15 après ; mesuré à 1 000 salons : 8,8 ms par écriture, 697 Kio, 128 Kio/s, mémoire 79 → 112 Mo | fenêtre de perte : un coup ordinaire au plus 5 s, une transition 250 ms ; environ 11 Go écrits par jour à 1 000 salons ; boucle de pannes au-delà de 60 s non détectée | valeurs 5 s / 250 ms / 60 s / 3 : **à valider** |
| DEV-FIN | AR-Q socket | `jeux-serveur/serveur.js` | P2 | corrigé ; FIN sans trame de fermeture vu en 3 ms au lieu de 25 à 50 s | `c63e4ca` | `serveur/fin-socket.js` | 2 échecs avant, 4/4 après | — | — |
| DEV-121 | §12.1 | `morpion/`, `puissance4/` | P1 | corrigé ; un lien d'invitation refusé faisait perdre la partie (forfait) | `899b4a2`, `c4248db`, `61bd811` | `distance.js P121`, `P121D`, `P121R` | 4 échecs par jeu avant, tout passe après | 2 h de validité recopiées en dur dans les pages | — |
| DEV-122 | §12.2 | `bataille/index.html` | P2 | corrigé ; brouillon de placement repris après rechargement, aucune donnée de la flotte adverse transmise (95 états relus) | `898ab1c` | `distance.js P122` | 3 échecs avant, tout passe après | — | — |
| DEV-123 | §12.3 | les trois pages | P2 | corrigé ; boucle d'expulsions face au serveur de protocole 1 (6 et 6 ouvertures en 20 s) | `a27e6b2` | `distance.js P123` | morpion 4 et bataille 5 échecs avant, tout passe après | la règle « fermeture 1000 = remplacée » repose sur la lecture du serveur `7749f73` | — |
| DEV-R | §8 | `bataille/index.html` | P3 | corrigé ; focus perdu après la touche R | `03da931` | `bataille/touche-r.js` | 2 échecs avant, tout passe après | — | — |
| DEV-PAY | §8 | les trois pages à distance | P2 | **confirmé, non corrigé** : en paysage 568×320 à 844×390, boutons du rail sous la ligne de flottaison (jusqu'à 746 px pour 320 visibles) | — | mesure en émulation | — | jeu gênant en téléphone couché | refonte paysage : **à arbitrer** |
| EC-D1 | revue échecs | `echecs/index.html` (`lireFen`, `positionValide`) | P2 | **confirmé, non corrigé** (moteur gelé) : case de prise en passant d'une FEN non vérifiée, une sauvegarde forgée fait disparaître le roi | — | `echecs/moteur.js` (ligne CONSTAT) | reproduit | sauvegarde forgée à la main ou crochet de test seulement | correction du moteur : **à autoriser** |
| EC-D2 | revue échecs | `echecs/index.html` (`negamax`) | P3 | **confirmé, non corrigé** : un mat au 100ᵉ demi-coup est vu comme une nulle | — | `echecs/ia.js` (ligne CONSTAT) | reproduit | — | correction du moteur : **à autoriser** |
| EC-C | revue échecs | style classique | P3 | constaté : pion blanc sur case sombre 2,8:1 | — | `echecs/styles.js` (CONSTAT) | — | — | règle 1 (classique inchangé) : **à arbitrer** |
| INT-PORT | intégration | `jeux-qualite/tests/tout.js` | P3 | corrigé ; trois copies de travail se disputaient le port 3894 ; port réglable (`RECETTE_PORT`, `JEUX_RECETTE_PORT`, `JEUX_TOUT_PORT`), arrêt net si le serveur ne démarre pas | `68e2ab7`, `770d16d`, `b0cd233`, fusions `f7f850d`, `df3ad69` | recette générale | voir REPRISE.md | — | — |
| INT-R7 | recette `df3ad69` | `jeux-qualite/tests/morpion/banc-ligne.js`, `outils/page-grille.js` | P3 | confirmé, défaut du banc (jeu et serveur non en cause) : R7 exigeait « Trop d'essais » après vingt codes refusés, mais le seau de la connexion se recharge toutes les 2 s et le vingtième essai peut recevoir SALON_INCONNU à bon droit ; échec au morpion et au P4 dans la recette, 0 sur 3 passages isolés | `00fda0d` | `morpion/ligne.js`, `puissance4/ligne.js` | reproduit à volonté avec `JEUX_SEAU_CONNEXION_RECHARGE_MS=400` (dernier refus SALON_INCONNU) ; contrôle renforcé (au moins un TROP_DE_TENTATIVES, aucun autre refus, panneau = dernier refus) : passe dans les deux cas | — | — |

Mécanisme nouveau, à valider : la ligne `CONSTAT` d'un banc signale un défaut connu sans le compter en échec ; elle devient `ECHEC` le jour où le défaut disparaît, pour forcer la mise à jour du banc et du registre.
