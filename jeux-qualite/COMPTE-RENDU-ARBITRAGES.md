# Compte rendu — arbitrages Q1 à Q10 et points de vérification

À coller avant les fichiers à relire. Il complète le compte rendu n° 6 et le
brief n° 5, joints à la suite. Vous n'avez pas accès au dépôt.

**Version relue : COMMIT_EXACT** de la branche
`claude/jeu-solitaire-octogonal-uarhvf`. Rien n'est déployé : ce n'est pas une
validation de production.

## Ce que je vous demande

Relire **en priorité les points de la section 3** : ce sont les cibles fixées
par le propriétaire, chacune avec son banc. Attaquer ensuite les **écarts** de
la section 2 : chaque fois que la réalisation s'écarte de la décision, c'est
écrit, avec la raison. Même méthode et mêmes statuts que le brief n° 5.

## 1. Décisions appliquées (un commit et un banc chacune)

| Décision | Fait | Mesuré |
|---|---|---|
| Q1 codes à 6 caractères, `crypto.randomInt` ; codes à 4 encore acceptés (sauvegarde) ; jeton jamais dans le lien | serveur et trois pages | 200 codes sur 200 à 6 caractères |
| Q2 banquette de 12 px, niveau 1 des Taupes | fait | fenêtre du pont 8 px → 20 px (267 → 667 ms), pont toujours obligatoire |
| Q3 solution tolérante au niveau 3 | trouvée, quota et niveau inchangés | 12 sauvées sur 14 ; ±3 images sur chaque geste : 42/42 seuls, 1 008 couples, 5 000 tirages combinés, aucun sous 12 |
| Q4 sortie par-dessous | comportement gardé, fixé par un banc | — |
| Q5 polices hébergées | deux woff2 réduits, cache commun du service worker, licence OFL jointe | 113 Ko (Google) → 92 Ko, une fois pour tous les jeux ; aucune requête hors du site |
| Q6 Puissance 4, Moyen adouci | profondeur 3, bruit 48 | Moyen bat Facile 97–100 % ; Difficile bat Moyen 91,5–92,5 % ; l'ancien Moyen bat le nouveau 77–78,5 % |
| Q7 dames à distance | planifié (lot 7, 4ᵉ) | — |
| Q8 records du solitaire en trois catégories | fait, migration des anciens records en « classique » | 13 échecs avant, 27/27 après |
| Q9 deux seaux à jetons | fait | 20, 50, 100 joueurs d'une même adresse entrent en ≤ 15 ms ; 500 codes faux : 21 la 1re seconde puis 1,04/s |
| Q10 ordre du lot 7 | plan écrit, rien de commencé | — |

## 2. Écarts à la décision — à attaquer

1. **Q9, seul `SALON_INCONNU` consomme un jeton.** `JEU_INCOMPATIBLE` et
   `SALON_COMPLET` désignent un salon qui existe. Est-ce un oracle ? (Ils
   révèlent qu'un code existe.)
2. **Q9, limite connue** : un attaquant derrière la même adresse que des
   joueurs prend tous les jetons ; le joueur légitime de cette adresse entre
   0 à 2 fois sur ~20 essais. Les autres adresses ne sont pas touchées.
3. **`numero` reste facultatif** côté serveur (un coup sans `numero` est
   accepté). Les pages l'envoient toujours. Faut-il l'exiger ?
4. **Sauvegarde marquée `protocole: 1`** à l'écriture, relue en 1 ou 2 : pour
   que le serveur précédent relise une sauvegarde du nouveau au retour
   arrière. Vérifié avec deux vrais serveurs dans les deux sens.
5. **X-Forwarded-For n'est plus lu du tout** (il l'était quand X-Real-IP
   manquait — choisi par le client).
6. **Vieux serveur face à une nouvelle page** : le morpion et le P4 refusent
   de jouer (« le serveur n'est pas encore à jour ») ; la bataille joue quand
   même avec une note. Incohérence assumée par deux agents différents ; à
   trancher.
7. **Ancienne page en cache face au nouveau serveur** : elle affiche le
   message du serveur, sans bouton « Recharger » (on ne peut pas la corriger) ;
   elle ignore sans rien dire un lien `?salon=` à 6 caractères.
8. **Q8** : le record de défi n'affiche que les pions ; le temps, qui
   départage, est dans l'infobulle. Les anciens records classiques ont pu être
   gonflés par des défis joués avant : indiscernables.
9. **Q6** : critère « adouci » ajouté (l'ancien Moyen doit battre le nouveau à
   60 % au moins), sinon rien ne prouvait l'adoucissement.
10. **Taupes, carte de victoire** : avec la police du système, à 320 px, le
    second bouton sortait de la scène ; corrigé (carte pleine largeur).

## 3. Points de vérification du propriétaire — cibles de relecture

1. **Pages en cache, matrice ancien/nouveau client × serveur** : aucun échec
   muet de la nouvelle page (`MISE_A_JOUR`, protocole supérieur →
   `registration.update()` et « Recharger » ; inférieur → message). Bancs :
   `morpion/arbitrages.js P1`, `bataille/arbitrages-p1.js`,
   `serveur/q1-protocole.js`. Limite : l'ancien client est une copie de
   `7749f73` ; les serveurs anciens et nouveaux sont simulés côté pages.
2. **Deux onglets, même jeton** : le serveur ferme l'ancienne connexion en
   **4001** ; la page ne se reconnecte pas et affiche « Partie ouverte dans un
   autre onglet » avec « Reprendre ici ». Mesuré : 9 et 8 ouvertures de socket
   en 30 s avant, 1 et 1 après.
3. **Reconnexion** : 1 s, 3 s, 8 s × facteur 0,75–1,25 ; `reprendre` ne
   consomme jamais de jeton et répond un seul code `REPRISE_IMPOSSIBLE`
   (cinq causes, cinq réponses identiques octet pour octet) ; un coup renvoyé
   est refusé `PERIME` (avant : **appliqué** quand c'était de nouveau le tour
   de son auteur, Puissance 4).
4. **Sauvegarde** : refusée dans un dossier servi ; droits 600 ; fichier
   provisoire puis renommage, avec `fsync` ; tronquée, corrompue, autre
   version, disque plein (`ulimit -f`) : journalisé, démarrage quand même,
   ancienne sauvegarde intacte ; salon expiré non repris ; pas de point compté
   deux fois. **Garantie exacte** : la sauvegarde n'a lieu qu'à l'arrêt
   demandé (SIGTERM, SIGINT). **Un coup confirmé est perdu en cas d'arrêt
   brutal** (SIGKILL, panne, manque de mémoire, exception non rattrapée), comme
   toute la partie depuis le dernier démarrage. Écriture périodique décrite,
   non faite (risque : un état qui fait tomber le serveur serait relu à chaque
   redémarrage, d'où une boucle).
   Défauts trouvés en route et corrigés : fichier accepté dans `/site/`,
   sauvegarde héritant des droits 644 d'un provisoire, provisoire partiel
   contenant des jetons laissé après disque plein, pas de `fsync`, salons
   expirés repris.
5. **Lien d'invitation** : `?salon=` retiré une fois entré ; partie en cours
   ailleurs → confirmation avant de la quitter ; salon expiré, complet, autre
   jeu → message qui parle du lien.
6. **Compression** : gzip une fois par fichier et par (date, taille), cache
   borné ; `Vary` ; `HEAD` sans corps avec le `Content-Length` du GET ; client
   sans gzip en clair ; nginx ne recompresse pas (lu dans le code de nginx,
   non vérifié sur le VPS). Mesuré : 20 requêtes, 1 seule compression.
7. **Tir en deux temps seulement au doigt** (`pointerType === 'touch'`) ;
   souris, stylet et clavier en un temps.
8. **`ipClient`** : `X-Real-IP` lu seulement depuis `JEUX_PROXYS` ; vide,
   invalide, avec un port, en double, ou venu d'un pair non déclaré : ignoré.

## 4. Validations

- **Recette** : `node jeux-qualite/tests/tout.js` — 48 bancs. Résultat à la
  tête de branche : RESULTAT_RECETTE.
- **Charge** (serveur au protocole 2) : 20, 100, 500 connexions, CPU 0,1 à
  1,2 % d'un cœur, RSS 43 à 58 Mo, latence médiane 0,31 à 0,62 ms ; au-delà de
  500, refus 503. Mesures à 1 000 connexions et sauvegarde (750 salons écrits
  en 7,5 ms, relus en 49 ms) faites sur le serveur précédent.
- **Endurance** une heure au palier 100 : aucune erreur, mémoire de 51,0 à
  54,9 Mo sans palier (≈ 4 Mo/h). Fuite ou tas pas encore compacté : non
  tranché.
- **Navigateurs** : Chromium seulement (Firefox et WebKit absents de la
  machine d'essai). Rotation pendant une partie : 10 jeux sur 10. Bataille en
  portrait : sa propre mer sous le pli à 390 × 844.
- **Déploiement** : à blanc sur dossier vierge et installation existante ;
  retour arrière qui préserve `salons.json` ; nom du service PM2 réglable
  pour qu'une préproduction ne redémarre pas la production.
- **Rien sur appareil réel.**

## 5. Fichiers à relire

Trois paquets, un par conversation : serveur (avec nginx, déploiement, retour
arrière), bataille navale (avec le module serveur), morpion (le Puissance 4
partage la même logique de connexion).
