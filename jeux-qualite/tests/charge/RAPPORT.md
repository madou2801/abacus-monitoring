# Banc de charge du serveur de jeu — mesures sur `7749f73`

**Version mesurée : `jeux-serveur/serveur.js` de `7749f73`** (dernier changement du
fichier : `ab553a3` ; le banc vérifie et écrit « identique à 7749f73 » dans ses
résultats). Protocole 1, codes à 4 caractères, sans seaux à jetons. Le serveur du
protocole 2 est en cours d'écriture ailleurs : ces chiffres **ne valent pas** pour lui ;
le banc se relance tel quel dessus (voir « Relancer »).

Tout est local : aucune mesure sur le VPS. Rien n'a été modifié dans le serveur.

## Comment c'est mesuré

`node jeux-qualite/tests/charge/charge.js` (paliers + sauvegarde),
`node jeux-qualite/tests/charge/charge.js endurance 60 100` (endurance).

- **Instance isolée** : le banc lance son propre `node jeux-serveur/serveur.js`
  (processus enfant, port 3951, 3952 pour l'endurance), `JEUX_SAUVEGARDE` dans un
  dossier temporaire neuf (`mkdtemp`), supprimé à la fin.
- **Plafonds par réseau non relevés.** Chaque salon reçoit sa propre adresse
  `X-Real-IP` (10.x.y.z) ; le serveur la croit parce que la connexion vient de
  127.0.0.1, son mandataire déclaré par défaut. Les deux joueurs d'un salon
  partagent l'adresse (même foyer). Seul le plafond **global** est relevé :
  `JEUX_MAX_CONNEXIONS=1100` pour le palier 1 000, après avoir mesuré le refus à 500.
- **Clients hors du serveur et hors du banc** : deux sous-processus Node (`fork`),
  client WebSocket minimal copié de `tests/outils/ws.js` (masquage, réponse aux
  sondes de vie). Machine : 4 cœurs Xeon 2,1 GHz, 16 Go, Node 22.23.5. Le serveur
  occupe un cœur, les clients en consomment chacun ≤ 1 % (mesuré, colonne
  « CPU clients ») : ils ne faussent pas la mesure.
- **Charge d'un palier N** : N/2 connexions jouent, par salons de deux (morpion
  3 × 3), **un coup par salon toutes les 2 s**, phases décalées ; partie finie,
  « nouvelle » manche (ce tour-là ne compte pas de coup, d'où un débit un peu
  inférieur à N/4 ÷ 2 coups/s). N/2 connexions ouvrent chacune un salon et
  attendent, muettes (elles ne répondent qu'aux sondes de vie).
  Montée par lots de 25, puis 10 s de mise en route, puis **60 s de mesure**.
- **CPU** : `utime + stime` de `/proc/<pid>/stat` du processus serveur, différence
  sur la fenêtre ÷ durée, en % **d'un** cœur. **Mémoire** : `VmRSS` et `VmHWM` de
  `/proc/<pid>/status`, toutes les 5 s. **Latence** : envoi du coup → réception,
  par le même client, de l'état qui le contient (`partie.coups` augmenté), horloge
  `process.hrtime`. Comprend donc la boucle locale et l'ordonnancement du client.
- Entre deux paliers, chaque client envoie `quitter` puis une trame de fermeture ;
  le banc attend que `/sante` revienne à 0 connexion et 0 salon (2,0 s à chaque fois).
- La machine était **partagée** pendant les mesures : l'endurance (palier 100, port
  3952) tournait en même temps, ainsi que d'autres serveurs de test d'autres lots
  (charge machine relevée : 0,5 à 2,3). Cela pèse sur la latence (max), pas sur le
  CPU du processus serveur, qui est compté pour lui seul.

## Paliers (60 s de mesure chacun) — chiffres bruts

| Palier | Connexions ouvertes | Salons qui jouent / muets | Montée | CPU serveur (% d'un cœur) | CPU clients | RSS min–max (fin) | VmHWM | Coups (débit) | Latence médiane / p95 / p99 / max | Erreurs |
|---|---|---|---|---|---|---|---|---|---|---|
| 20 | 20 / 20 | 5 / 10 | 0,029 s | **0,1 %** | 0,1 / 0 % | 42,6–44,0 Mo (44,0) | 44,1 Mo | 132 (2,2/s) | 0,53 / 1,10 / 4,43 / 4,81 ms | aucune |
| 100 | 100 / 100 | 25 / 50 | 0,047 s | **0,4 %** | 0,3 / 0,2 % | 49,8–51,0 Mo (51,0) | 51,3 Mo | 664 (11,1/s) | 0,45 / 0,78 / 2,07 / 4,38 ms | aucune |
| 500 | 500 / 500 | 125 / 250 | 0,165 s | **0,9 %** | 0,7 / 0,7 % | 57,0–59,7 Mo (59,7) | 60,2 Mo | 3 322 (55,3/s) | 0,26 / 0,45 / 1,58 / 4,30 ms | aucune |
| 1 000 | 1 000 / 1 000 | 250 / 500 | 0,336 s | **1,7 %** | 1,0 / 0,9 % | 60,5–68,4 Mo (65,7) | 68,0 Mo | 6 641 (110,6/s) | 0,24 / 0,61 / 2,56 / **16,75** ms | aucune |

RSS relevée toutes les 5 s (Mo) :

- 20 : 42,6 42,7 42,9 43,0 43,1 43,2 43,4 43,5 43,6 43,8 43,9 44,0
- 100 : 49,8 49,8 50,1 50,1 50,1 50,1 50,4 50,8 51,0 51,0 51,0 51,0
- 500 : 57,0 57,4 58,3 58,7 59,1 59,5 59,7 59,7 59,7 59,7 59,7 59,7
- 1 000 : 68,4 60,5 60,5 60,9 62,1 63,1 64,5 65,1 65,6 65,7 65,7 65,7 (le ramasse-miettes
  rend ~8 Mo juste après la montée ; `VmHWM` lu en fin de fenêtre, 68,0, est
  légèrement sous le premier relevé de RSS, 68,4 : le noyau met ce pic à jour par
  à-coups, les deux se lisent à ±0,5 Mo)

`/sante` à chaque palier : `connexions` = palier, `salons` = 3N/4, `joueurs` = N.

Lecture : à 1 000 connexions et 110 coups/s, le serveur utilise **1,7 % d'un cœur
et ~66 Mo**. Le coût marginal est d'environ 25 Mo par 1 000 connexions
(42,6 Mo à 20, 65,7 Mo à 1 000). Rien n'approche une limite de la machine ; les
plafonds du serveur (500 connexions, 2 000 salons, 60 salons et 100 connexions par
réseau) arrivent bien avant. Le max de 16,75 ms à 1 000 est un seul coup sur 6 641
(p99 2,56 ms) ; machine partagée, non attribuable avec certitude au serveur.

**Compteur de fermetures** : le journal brut (`resultats/paliers-7749f73.json`)
indique `fermetures: {"1000": 20 / 120 / 620}` aux paliers 100, 500, 1 000. C'était
un compteur du banc **non remis à zéro** entre deux relevés : ce sont les fermetures
propres (code 1000) des paliers précédents, cumulées (20, 20+100, 20+100+500).
Aucune connexion n'a été fermée pendant une fenêtre de mesure. Corrigé dans le banc
(remise à zéro à chaque relevé), vérifié sur un essai court : `fermetures: {}`.

## Plafond de 500 connexions (valeur par défaut)

Au palier 500, serveur aux réglages par défaut, 20 connexions de plus (chacune
avec sa propre adresse) : **20 refusées sur 20, `HTTP/1.1 503`** à la poignée de
main ; `/sante` : `"pret": false`, `connexions: 500`. Les 500 déjà ouvertes jouent
sans erreur pendant ce temps. Le palier 1 000 a ensuite été mesuré sur un serveur
relancé avec `JEUX_MAX_CONNEXIONS=1100`.

## Sauvegarde au palier 1 000 (SIGTERM pendant le jeu, puis redémarrage)

État au moment du signal : 750 salons, 1 000 joueurs, 1 000 connexions, coups en cours.

| Mesure | Valeur |
|---|---|
| Taille du fichier écrit | 300 040 octets (750 salons) |
| SIGTERM → ligne « 750 salon(s) écrit(s) » | **7,5 ms** (sérialisation + écriture + renommage, et `serveur.close()`) |
| SIGTERM → sortie du processus | 347,4 ms (dont l'attente fixe de 300 ms avant `process.exit`), code 0 |
| Démarrage à vide → écoute | 39,9 ms (premier démarrage du palier : 37,9 ms) |
| Démarrage avec la sauvegarde → « 750 salon(s) repris » | 49,2 ms |
| Démarrage avec la sauvegarde → écoute | 57,8 ms (relecture ≈ 10 à 18 ms de plus qu'à vide) |
| RSS juste après relecture | 62,3 Mo |
| `/sante` après redémarrage | 750 salons, 1 000 joueurs, 0 connexion, `pret: true` |
| Reprise de chaque place par son jeton (1 000 connexions neuves, lots de 25) | **1 000 / 1 000 réussies** en 0,32 s ; latence médiane 0,50 ms, p95 3,68, max 13,37 ms |

Les durées sont lues à l'arrivée des lignes du journal du serveur dans le banc
(horloge du banc), pas par une sonde dans le serveur : elles comprennent le
passage par le tube stdout (sous la milliseconde ici).

## Endurance

`charge.js endurance 60 100` : **une heure complète** (60 relevés, 14:51 → 15:51
UTC), palier 100 (25 salons qui jouent, 50 muets), serveur aux réglages par défaut,
port 3952. Lancé quand la tête était encore `7749f73` (le champ `serveur` du JSON
n'existait pas encore ; `serveur.js` est inchangé depuis). Pendant les 25 premières
minutes, la machine portait aussi les paliers 500/1 000 et les bancs Chromium.

RSS du serveur, une valeur par minute (Mo) :

```
49,2 51,0 50,9 51,0 51,2 51,4 51,4 51,5 51,5 51,7 | 51,7 51,9 52,1 52,2 52,3 52,3 52,4 52,4 52,5 52,6
52,6 52,7 52,7 52,8 52,6 52,7 52,8 52,8 52,9 53,0 | 53,0 53,1 53,1 53,2 53,5 53,5 53,6 53,6 53,7 53,8
53,8 53,9 53,9 54,0 54,0 54,1 54,1 54,2 54,3 54,4 | 54,4 54,5 54,5 54,6 54,6 54,7 54,7 54,8 54,8 54,9
```

VmHWM toutes les 10 min : 52,9 52,9 53,0 53,8 54,4 54,9.

| Mesure | Valeur |
|---|---|
| Fin (`/sante`) | **75 salons, 100 joueurs, 100 connexions**, `pret: true`, 3 603 s de marche — identiques au départ |
| Coups joués | 39 768 (11,0/s ; 652 à 670 par minute, sans dérive), 5 207 manches |
| CPU serveur sur l'heure | 0,1 % d'un cœur (4,1 s de CPU cumulées en 3 600 s) |
| Latence d'un coup | médiane 0,47 ms, p95 1,55, p99 3,77, max 20,19 ms |
| Erreurs du serveur, fermetures subies | aucune, aucune |

**Fuite ?** Non tranché. La RSS monte **régulièrement, sans palier** : +3,9 Mo de la
minute 2 à la minute 60 (51,0 → 54,9), soit ~0,07 Mo/min, ~4 Mo/h, alors que le
nombre de salons et de connexions est constant. À ce rythme ce n'est pas un danger
à court terme (≈ 100 Mo par jour au palier 100 si c'était linéaire, ce qui n'est
pas démontré). Mais la RSS seule ne sépare pas une vraie fuite (un objet retenu à
chaque coup ou à chaque manche) d'un tas V8 qui grossit avant son prochain
ramasse-miettes majeur. Pour trancher, sans toucher au serveur : relancer
l'endurance plus longtemps (4 h) ou avec `NODE_OPTIONS=--trace-gc` dans
l'environnement du serveur et comparer la taille du tas après chaque « Mark-Compact ».
Pas fait ici faute de temps.

## Ce qui n'est pas mesuré, et pourquoi

- **Le serveur du protocole 2** (seaux à jetons, codes à 6 caractères, `PERIME`,
  4001) : il n'existe pas encore dans cette copie. Le banc envoie déjà
  `protocole: 2` dans `creer`/`rejoindre`/`reprendre` et `numero` dans chaque coup
  (ignorés par le serveur de `7749f73`) ; il compte les refus par code
  (`MISE_A_JOUR`, `PERIME`, `TROP_DE_TENTATIVES`…). Si les seaux à jetons limitent
  aussi `creer` par réseau, l'adresse distincte par salon devrait suffire ; sinon
  les refus apparaîtront dans « refus » à l'ouverture du palier.
- **nginx et TLS** : le banc parle en clair au serveur Node, sans mandataire. Le
  coût du chiffrement et du relais nginx sur le VPS n'est pas mesuré.
- **Le VPS lui-même** (autre CPU, autre mémoire, autres processus) : interdit ici.
- **Réseau réel** : tout passe par la boucle locale ; la latence mesurée est celle
  du traitement, pas celle d'un téléphone en 4G.
- **Morpion seulement** : Puissance 4 et bataille ont des états plus gros (la
  bataille, une vue par joueur) ; non mesurés séparément. La taille de la
  sauvegarde croît avec eux.
- **Rafales de connexion** au-delà de 25 simultanées, attaques (codes faux en
  série) : hors du sujet de ce banc (voir `tests/serveur/reseau-partage.js`).

## Relancer

```
node jeux-qualite/tests/charge/charge.js --json=resultats.json      # ~6 min
node jeux-qualite/tests/charge/charge.js paliers 20 100 --mesure=10 # essai court
node jeux-qualite/tests/charge/charge.js endurance 60 100           # une heure
```

Options : `--mesure=<s>`, `--port=<n>`, `--clients=<n>`, `--json=<fichier>`.
Résultats bruts de ce rapport : `resultats/paliers-7749f73.json` et `.log`,
`resultats/endurance-7749f73.json` et `.log`.
