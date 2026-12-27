# La Récré — compte rendu n° 7 pour contre-revue ciblée

Version relue : COMMIT_EXACT (branche `claude/jeu-solitaire-octogonal-uarhvf`).
Référence déjà relue : `08e550e` (compte rendu des arbitrages Q1 à Q10).
Recette générale sur cette version : RESULTAT_RECETTE

Ce paquet ne couvre que les fichiers modifiés depuis la référence, regroupés par
sujet, plus le paquet des échecs fabriqué en entier. Chaque paquet donne
l'empreinte SHA-256 de chaque fichier, le différentiel, le fichier complet et les
bancs qui le contrôlent. L'adresse du serveur de production est masquée.

## Ce qui est demandé au relecteur

1. Vérifier que chaque correction fait ce qui est écrit, sans effet de bord.
2. Vérifier que chaque banc échouerait réellement si la correction était retirée
   (les « avant » cités ici ont été mesurés, mais par l'auteur).
3. Signaler tout risque non listé plus bas.
4. Pour les échecs : audit indépendant du moteur (règles, perft, recherche,
   sauvegardes). Le jeu à distance des échecs ne commencera pas avant.

## Décisions du propriétaire appliquées (2026-12-27)

| Décision | Ce qui a été fait | Commit | Banc |
|---|---|---|---|
| D1 | Code inexistant, expiré, complet ou d'un autre jeu consomme un jeton dans les seaux réseau et connexion ; seau vide : même réponse quel que soit le code ; un salon expiré répond comme un code inexistant | `07a53ca` | `serveur/d1-recherches.js` |
| D2 | `manche` exigée sur `coup` et `nouvelle`, `numero` exigé sur chaque coup ; absent : `MESSAGE_INCOMPLET`, faux : `PERIME` ; les trois pages envoient les deux champs | `2a97db5`, `63e3fc5` | `serveur/d2-numeros.js`, `distance.js D2` |
| D3 | Même règle dans les trois jeux : le côté le plus récent juge ; refus `MISE_A_JOUR` → panneau, place gardée, aucune reprise d'office ; modes locaux disponibles | `262c07e` | `distance.js D3`, matrice P1 |
| D4 | Salons écrits toutes les 5 s s'ils ont changé, 250 ms après une transition, à l'arrêt ; écriture atomique en droits 600 ; mise de côté après 3 démarrages ratés | `5d975b0` | `serveur/d4-persistance.js` |
| D5 | Procédure de rotation de `HEALTH_API_KEY` préparée, non exécutée | `dd11ab5` | — |
| D6 | Modèles nginx, systemd et DNS paramétrables ; rien de réservé ni d'installé | `f4ef508` | `nginx -t` local |
| D7 | Plan de migration vers un dépôt privé ; essai local seulement | `49860c3` | essai `git filter-repo` local |
| D8 | Styles des échecs ; bancs du moteur ; moteur et règles inchangés | `57ab728`, `e729dca`, `01e6908` | `echecs/*.js` |

## Autres corrections

- Fin de socket : un client qui envoie FIN sans trame de fermeture est vu absent en 3 ms (`c63e4ca`, `serveur/fin-socket.js`).
- Places fantômes du morpion et du Puissance 4 : l'ancienne place n'est rendue qu'une fois le nouveau salon obtenu ; place datée, oubliée après 2 h ; accueil nettoyé (`899b4a2`, `c4248db`, `61bd811`).
- Bataille : brouillon de placement repris après rechargement, lié au salon, à la manche et à la place ; aucune donnée de la flotte adverse transmise (`898ab1c`).
- Deux onglets sur le même jeton : comportement identique dans les trois jeux, y compris face au serveur du protocole 1 (`a27e6b2`).
- Bataille : la touche R garde le focus (`03da931`).
- Banc des styles du taquin rendu déterministe, 100 passages sur 100 (`ea0a733`).
- Lanceur de recette : port réglable, arrêt net si le serveur ne démarre pas.

## Défauts constatés, non corrigés

| Identifiant | Défaut | Pourquoi non corrigé |
|---|---|---|
| EC-D1 | Échecs : la case de prise en passant d'une FEN n'est pas vérifiée ; une sauvegarde forgée fait disparaître le roi | moteur gelé jusqu'à autorisation |
| EC-D2 | Échecs : un mat au 100ᵉ demi-coup est vu comme une nulle par la recherche | idem |
| DEV-PAY | Morpion, Puissance 4, bataille : en paysage sur petit téléphone, les boutons du rail sont sous la ligne de flottaison | refonte de mise en page, à arbitrer |

## Risques résiduels connus

- D1 : `SALON_COMPLET` et `JEU_INCOMPATIBLE` révèlent encore l'existence d'un code tant qu'il reste des jetons (chaque essai coûte un jeton).
- D4 : un coup ordinaire peut être perdu s'il survient moins de 5 s avant un arrêt brutal ; environ 128 Kio/s écrits à 1 000 salons actifs ; une boucle de pannes plus lente que 60 s n'est pas détectée.
- Pages : la durée de 2 h de validité d'une place est recopiée du serveur.
- Deux onglets : la règle « fermeture 1000 dans un salon = remplacée » face au serveur du protocole 1 repose sur la lecture de ce serveur.
- Tous les bancs navigateur tournent sous Chromium sans affichage. Firefox et WebKit ne sont pas installés sur la machine de recette ; aucun test sur téléphone réel.
