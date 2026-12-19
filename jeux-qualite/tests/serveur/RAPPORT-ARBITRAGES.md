# Arbitrages Q1 à Q10 — part serveur et déploiement

Tenu au fil de l'eau, une section par point, commitée avec le point.
Départ : `7749f73`. Fichiers touchés : `jeux-serveur/serveur.js`,
`jeux-serveur/deploy-jeux.sh`, `jeux-serveur/nginx-jeux.conf`, et les bancs de
`jeux-qualite/tests/serveur/` et `jeux-qualite/tests/deploiement/`.

Outil commun : `tests/serveur/ws2.js` enveloppe `tests/outils/ws.js` (non
modifié) pour que `creer`, `rejoindre` et `reprendre` partent avec
`protocole: 2`, et regroupe lancement de serveur, attente de message, `GET`.
Les bancs serveur existants l'utilisent désormais. Ports : 3941 à 3949
(`lot-c` 3942/3943, `reseau-partage` 3944, `redemarrage` 3945 ; ils étaient
sur 3891-3899). Les bancs qui demandent un serveur déjà lancé
(`salons.js`, `bataille-depart.js`) ont été joués contre une instance sur 3949.

## 1. Q1 — codes à six caractères, protocole 2

**Avant.** Codes de 4 signes tirés par `randomBytes(4)` modulo 32 (sans biais,
256 étant multiple de 32, mais pas la fonction demandée). `PROTOCOLE = 1`, aucun
contrôle du protocole annoncé par la page.

**Banc** `serveur/q1-protocole.js` (14 contrôles). Sur `7749f73` : 10 échecs,
dont « 200 salons créés : codes de 6 caractères … (0/200, ex. ZG5R SE6V BE7T) »
et « creer sans protocole : refus MISE_A_JOUR (KMNK) » — le salon était créé.

**Changé.**
- `codeNeuf` : 6 signes, chacun `ALPHABET[crypto.randomInt(32)]`.
- `PROTOCOLE = 2`. `creer`, `rejoindre`, `reprendre` sans `protocole` numérique
  `>= 2` (absent, `1`, `"2"` en chaîne) : `{type:'erreur', code:'MISE_A_JOUR',
  message:'Le jeu a été mis à jour : rechargez la page pour continuer.'}`
  **avant tout autre examen** (même avant « déjà dans un salon ») : rien créé,
  aucun code regardé, aucun essai compté (mesuré : 30 refus puis 20 codes faux
  du même réseau, les 20 examinés).
- Codes à 4 signes : toujours acceptés (un code n'est qu'une clé de la table ;
  la relecture accepte 4 à 8 signes). Mesuré : un salon `K7MP` repris d'une
  sauvegarde du protocole 1 se reprend par jeton et se rejoint (en minuscules).
- **Sauvegarde et protocole** (décision prise seul) : l'ancienne relecture
  exigeait `protocole === PROTOCOLE` dans le fichier ; passer à 2 aurait jeté
  au déploiement toutes les parties écrites par l'ancien serveur, et un retour
  arrière aurait jeté celles du nouveau. La forme d'un salon n'a pas changé :
  le fichier reste marqué `protocole: 1` à l'écriture, et la relecture
  accepte 1 ou 2. Seule `VERSION_SAUVEGARDE` (inchangée, 1) dit la forme.

**Bancs existants** : `lot-c`, `salons`, `mise-en-ligne`, `bataille-depart`,
`reseau-partage`, `redemarrage`, `deploiement/deploy` passent (protocole 2
envoyé via `ws2.js` ; `lot-c` attend désormais `protocole === 2`).

**Reste.** Les bancs des pages en ligne (morpion, P4, bataille) échouent tant que
les pages n'envoient pas `protocole: 2` : attendu, non modifiés ici.

## 2. Q9 — deux seaux à jetons

**Avant.** Par connexion : 20 codes refusés coupaient la connexion (1008). Par
réseau : 120 échecs en dix minutes, puis un code examiné par seconde
(`MAX_ECHECS_PAR_IP`, `FENETRE_ECHECS_MS`, `RALENTI_MS`, `creneauRalenti`,
`MAX_ECHECS_PAR_CONNEXION`). `JEU_INCOMPATIBLE`, `SALON_COMPLET` et les
reprises fausses comptaient aussi comme échecs.

**Banc** `serveur/q9-seaux.js` (13 contrôles, ~50 s). Sur le code du point 1 :
8 échecs, dont « 500 codes faux … : 138 examinés, 335 refusés sans examen,
2 connexion coupée » et « débit examiné : … 5.07 par seconde ».

**Changé** (`serveur.js`).
- Seau par réseau (`cleReseau`, /64 en IPv6) : `JEUX_SEAU_RESEAU_JETONS` = 20,
  `JEUX_SEAU_RESEAU_RECHARGE_MS` = 1000. Seau par connexion :
  `JEUX_SEAU_CONNEXION_JETONS` = 3, `JEUX_SEAU_CONNEXION_RECHARGE_MS` = 2000.
  Jetons fractionnaires recalculés à la demande (aucune minuterie par seau).
- `rejoindre` : si l'un des deux seaux a moins d'un jeton, refus immédiat
  `{code:'TROP_DE_TENTATIVES', attente:<ms>, message:'Trop d’essais, réessayez
  dans N s.'}`, code non examiné, rien en file, connexion jamais coupée.
  Sinon le code est examiné ; **seul `SALON_INCONNU` coûte un jeton**, dans les
  deux seaux.
- Ne coûtent rien : entrée réussie, `JEU_INCOMPATIBLE`, `SALON_COMPLET`
  (décision prise seul : le code désigne un salon existant, ce n'est pas un
  code « faux » ; aucun balayage n'y gagne), toute reprise.
- Table des seaux de réseau : un réseau n'a de seau qu'après un code faux ;
  bornée par `JEUX_MAX_SEAUX` (20 000, le moins récemment utilisé sort) ; le
  balayage de 5 s retire les seaux redevenus pleins. Le seau de connexion vit
  dans la connexion. `/sante` donne `seaux` (nombre de seaux de réseau).
- Supprimés : `MAX_ECHECS_PAR_CONNEXION`, `MAX_ECHECS_PAR_IP`,
  `FENETRE_ECHECS_MS`, `RALENTI_MS`, `MAX_IPS_SUIVIES` (les variables
  `JEUX_` correspondantes n'ont plus d'effet).

**Chiffres mesurés** (q9-seaux.js, Node 22, boucle locale) :

| Cas | Mesure |
|---|---|
| 20 joueurs, même X-Real-IP, connexions distinctes, chacun rejoint un salon existant | 20/20, le dernier en 3 à 4 ms |
| 50 joueurs | 50/50, le dernier en 7 à 13 ms |
| 100 joueurs | 100/100, le dernier en 12 à 15 ms (100 = `MAX_CONNEXIONS_PAR_IP`, plafond de connexions par réseau, inchangé) |
| 500 codes faux d'une adresse, 10 connexions, un envoi toutes les 50 ms (25 s) | 45 examinés, 455 refusés sans examen, aucune connexion coupée |
| Débit examiné | 21 la première seconde, puis 24 entre 2 s et 25 s : **1,04 par seconde** |
| Une seule connexion | 3 codes faux examinés, 4e refusé avec `attente` 1 999 ms ; après l'attente, le suivant est examiné |
| Après 30 entrées réussies et 30 reprises fausses | les 20 jetons du réseau sont intacts |
| Autre adresse pendant l'attaque | code faux examiné, bon code accepté |
| Seaux | 2 → 1 → 0 en 23 s d'inactivité ; plafond 50 tenu avec 81 réseaux fautifs |

**Réponse à la question de la revue 6** (un attaquant sur le réseau d'un
joueur légitime). Mesuré, sans assertion : pendant l'attaque ci-dessus, un
joueur de la même adresse, bon code en main, un essai par seconde à phase
aléatoire : **1 à 2 entrées sur 19 à 21 essais** (trois passages). Avec un attaquant qui
reste sous le plafond de messages (10 connexions, un envoi toutes les 55 ms
chacune, script jetable hors dépôt) : **0 entrée sur 18 essais** en 20 s.
Un attaquant en boucle fermée, lui, est coupé par le plafond de 200 messages
en 10 s par connexion (18/18 pour le joueur légitime). Conclusion : sur une
adresse partagée avec un attaquant actif, le joueur légitime est bloqué tant
que dure l'attaque ; les autres adresses ne le sont pas, et l'attaquant
n'examine qu'un code par seconde. Ce qu'il lui faut pour tomber sur **un**
salon dépend du nombre de salons ouverts : 32^6 / S secondes en moyenne, soit
~34 ans avec un salon, ~124 jours avec 100 salons ouverts, ~12 jours avec
1 000 (contre 1 048 576 / S avec quatre signes : ~3 h avec 100 salons). Le
lien d'invitation ne change rien (il passe par `rejoindre`). Piste non
implémentée : ne pas exiger de jeton de réseau quand le code est bon serait
un oracle ; une piste saine serait un jeton d'invitation joint au lien.

**Bancs existants mis à jour.** `lot-c.js` : « 20 codes refusés ferment la
connexion » devient « 3 codes vident le seau de la connexion, le 4e est
refusé avec une attente, sans coupure, un succès ne rend rien » ; « 120 codes
puis ralenti » devient « 20 codes puis seau vide ». `reseau-partage.js` :
21 codes (20 examinés, seau vide), rafale bornée à un code par seconde depuis
le seau vide (mesuré : 4 examinés en ~4 s, 37 000 écartés). `salons.js` (3) :
trois codes examinés puis refus sans coupure. Tous passent.

**Reste.** La reprise fausse renvoie encore des codes distincts
(`SALON_EXPIRE`, `JETON_INVALIDE`) : uniformisée au point 3.

## 3. Reprise uniforme et fermeture 4001 (point 2 du propriétaire)

**Avant.** Échec de reprise : `SALON_EXPIRE`, `JETON_INVALIDE` ou
`JEU_INCOMPATIBLE` selon la cause — un oracle sur l'existence d'un salon
(depuis le point 2, sans aucun plafond : état intermédiaire de la branche,
jamais déployé). Reprise réussie : ancienne connexion fermée en **1000**.

**Banc** `serveur/q3-reprise.js` (11 contrôles). Sur le code du point 2 :
8 échecs, dont « salon inconnu : SALON_EXPIRE » et « chaque ancienne reçoit
4001 « remplacée » (1000/) ».

**Changé.**
- Tout échec de `reprendre` : `{code:'REPRISE_IMPOSSIBLE', message:'Cette
  partie n’est plus disponible.'}` — salon inconnu, salon d'un autre jeu (même
  avec le bon jeton), jeton faux ou absent, code absent ; les cinq réponses
  sont identiques octet pour octet. Aucun jeton consommé (mesuré : 55 reprises
  refusées, puis 20 codes faux tous examinés). Une reprise valide passe même
  seau du réseau vide.
- Reprise réussie : l'ancienne connexion du même jeton reçoit une trame Close
  **4001**, motif « remplacée » (`Connexion.fermer(code, motif)`).
- Mesuré : dix reprises alternées entre deux adresses, chaque nouvelle entre
  (10/10), chaque ancienne reçoit 4001/remplacée ; ensuite 1,5 s de silence
  sur la dernière connexion, nombre de connexions stable : pas de boucle côté
  serveur (une boucle ne peut venir que d'une page qui se reconnecte sur 4001,
  ce que le protocole lui interdit).

**Bancs existants mis à jour.** `salons.js` (2a, 2b) et `reseau-partage.js`
attendent `REPRISE_IMPOSSIBLE`. Les pages qui distinguaient `SALON_EXPIRE`
(retour au mode local, L2) doivent traiter `REPRISE_IMPOSSIBLE` : c'est la part
des agents des pages.

**Constaté en passant, non corrigé (hors des points demandés).** Le défaut
connu de la revue 6 (section 8) se mesure : une connexion que le client ferme
sans trame Close (FIN seul) reste comptée dans `/sante` et « présente » jusqu'à
la sonde de vie (25 à 50 s). Le banc ne compare donc pas le nombre absolu de
connexions.

## 4. Coups numérotés (`numero`, `PERIME`)

**Avant.** Seul le numéro de **manche** était contrôlé. Un coup renvoyé après
une reprise était rejugé comme un coup neuf : refusé par chance s'il visait
une case prise ou si ce n'était pas le tour de son auteur, mais **appliqué**
s'il revenait quand c'était de nouveau son tour.

**Banc** `serveur/q4-coups.js` (12 contrôles). Sur le code du point 3 :
10 échecs, dont « puissance 4 — renvoi tardif d’un coup déjà joué, arrivé
quand c’est de nouveau son tour : refusé (appliqué, coups = 5) » — le jeton
était posé une seconde fois.

**Changé.** Dans `coup`, si `numero` est présent et diffère de
`etat.coups.length` (comparaison stricte : `"1"` en chaîne est refusé), refus
`PERIME` (« Ce coup ne correspond plus à la partie : elle a déjà avancé. »),
sans pénalité ni changement d'état. La pose de flotte (bataille, coup objet)
ignore `numero`. Le contrôle de manche existant (`manche`, `PERIME`) reste :
les deux se complètent (un `numero` 0 d'une manche précédente serait sinon
valide au premier coup de la suivante). Les pages devraient envoyer les deux.

**Mesuré.** Coup renvoyé aussitôt : `PERIME`. Coup renvoyé après coupure et
reprise (nouvelle connexion, l'état repris montre déjà le coup) : `PERIME`.
Numéro d'avance, numéro en chaîne, coup qui ignore le dernier coup adverse :
`PERIME`. Le bon numéro passe ensuite. Bataille : flotte posée avec un
numéro quelconque ou sans ; tir renvoyé refusé. Coup sans `numero` : accepté.

**Faut-il exiger `numero` ?** Mon avis : oui, mais plus tard. Toute page du
protocole 2 l'envoie, et le refus `MISE_A_JOUR` écarte déjà les autres ; un
coup sans `numero` ne peut donc venir que d'un banc ou d'un client modifié
(qui ne gagne rien à l'omettre : il est rejugé sur l'état réel). Je le laisse
facultatif tant que les bancs internes (`salons.js`, `lot-c.js`, bancs des
pages) jouent sans ; l'exiger est une ligne (`msg.numero === undefined` →
`PERIME`) à ajouter quand les pages du protocole 2 sont livrées.

**Bancs existants** : `lot-c`, `salons`, `bataille-depart`, `redemarrage`
passent (ils jouent sans `numero`).

## 5. Sauvegarde des salons (point 4 du propriétaire)

**Avant** (mesuré par le banc sur le code du point 4, 9 échecs) :
- `JEUX_SAUVEGARDE=<racine>/site/salons.json` acceptée sans un mot : le
  fichier, qui porte les jetons, devenait téléchargeable par
  `/site/salons.json` ;
- un provisoire `salons.json.tmp` resté en mode 644 gardait son mode
  (`writeFileSync` n'applique `mode` qu'à la création) : sauvegarde écrite en
  **644** ;
- disque plein : le provisoire **partiel**, avec des jetons, restait sur
  disque ; un provisoire abandonné n'était jamais effacé ;
- pas de `fsync` avant le renommage ;
- salons expirés (2 h 30 sans un mot) et orphelins (jamais complets, 20 min)
  **repris**, avec un nouveau délai de deux heures ;
- fichier trop ancien ignoré sans le journaliser.

**Banc** `serveur/q5-sauvegarde.js` (17 contrôles, dossier racine jetable).
Disque plein simulé par `ulimit -f 1` (le noyau refuse l'écriture au-delà de
1 Kio : `EFBIG`, traité comme `ENOSPC`).

**Changé** (`serveur.js`).
- Au démarrage, `JEUX_SAUVEGARDE` est résolu (chemin absolu, puis dossier
  parent par `realpath`) et comparé aux onze dossiers servis (eux aussi par
  `realpath`) : dedans, la sauvegarde est **désactivée** (ni lue ni écrite) et
  le journal dit « Sauvegarde des salons désactivée : … est dans le dossier
  servi « site » ». Couvert : chemin direct, `..`, lien symbolique. Le serveur
  démarre quand même. (Le fichier par défaut du déploiement,
  `$DISTANT/salons.json`, est à la racine, non servie : 404 vérifié.)
- Écriture : provisoire effacé puis créé neuf (`openSync(…, 'wx', 0o600)` :
  ni fichier ni lien qui traînait), `writeFileSync(fd)`, `fsyncSync`, fermeture,
  `renameSync`. En cas d'échec, provisoire effacé, l'ancienne sauvegarde reste
  entière, l'erreur remonte à `arretControle` qui la journalise
  (« Salons non écrits : EFBIG… »), ferme les connexions en 1012 et sort en 0.
- Démarrage : un provisoire abandonné est effacé (et journalisé). Fichier
  illisible (tronqué, vide, binaire), d'une autre version, trop ancien
  (> 2 h) : journalisé, ignoré, le serveur démarre sans salon.
- Chaque salon garde `touche` dans le fichier. À la relecture, un salon
  inactif depuis plus de deux heures, ou jamais complet et ouvert depuis plus
  de dix minutes, n'est pas repris ; `touche` est gardé tel quel (plus remis à
  « maintenant »). Une sauvegarde de l'ancienne version, sans `touche`, prend
  l'heure d'écriture du fichier.
- Points : déjà sains, vérifiés — le score n'est compté qu'au coup qui finit
  la manche (`enregistrerFin`), jamais à la relecture. Mesuré : `{1:1}` avant
  l'arrêt, `{1:1}` à la reprise, `{1:1}` après la revanche.

**Garantie exacte.** La sauvegarde n'a lieu **qu'à l'arrêt demandé**
(`SIGTERM`, `SIGINT` : `pm2 restart`, `pm2 stop`, déploiement). Elle n'a pas
lieu sur `SIGKILL`, panne de la machine, OOM-killer, ni après une exception
non rattrapée (choix voulu : l'état n'est plus fiable). Dans ces cas, **tous
les salons et tous les coups confirmés depuis le dernier démarrage sont
perdus** ; les pages reçoivent `REPRISE_IMPOSSIBLE` à la reprise. Un arrêt
demandé dont l'écriture échoue (disque plein) perd aussi les salons, mais
laisse la sauvegarde précédente intacte — qui sera relue au démarrage si elle
a moins de deux heures (cas rare : elle a normalement été consommée au
démarrage précédent). Le fichier est consommé (effacé) à la relecture : il ne
resservira jamais une seconde fois.

**Écriture périodique — proposée, non implémentée.** Écrire toutes les 10 s si
un salon a changé (drapeau « sale »), par la même écriture atomique, et ne
plus effacer le fichier à la relecture. Gain : un arrêt brutal ne perd que les
10 dernières secondes. Coûts :
1. Boucle d'événements bloquée pendant `JSON.stringify` + écriture + `fsync`
   (synchrones). Taille estimée (non mesurée en charge) : ~250 octets par
   salon de morpion (mesuré : ~3 Kio pour 12 salons), ~2 Kio pour une
   bataille ; au plafond de 2 000 salons, ~4 Mo, soit quelques dizaines de ms
   de gel toutes les 10 s. Passer en asynchrone éviterait le gel mais demande
   de figer un instantané.
2. Usure disque : jusqu'à 4 Mo × 8 640 = ~35 Go/jour au plafond ; ~0,5 Go/jour
   avec cinquante salons actifs.
3. **Boucle de pannes** : un état de salon qui fait lever le serveur serait
   écrit avant la panne et relu à chaque redémarrage. Il faudrait écarter le
   salon fautif (ou ne relire qu'un instantané plus ancien que la panne).
4. Fenêtre : un coup confirmé dans les 10 s avant la panne est toujours perdu,
   et les pages doivent toujours savoir traiter `REPRISE_IMPOSSIBLE`.

## 6. Compression (point 6 du propriétaire)

**Avant.** À chaque requête : `readFile`, SHA-1 et `zlib.gzip` recalculés.
Pas de `Content-Length` (réponse en morceaux) ; `HEAD` passait par le même
chemin (corps retiré par Node, mais gzip calculé pour rien et pas de
longueur). Le banc sur le code du point 5 : 9 échecs, dont « Content-Length
undefined » et « fichier de moins de 1 Kio (icon.svg) : servi en clair » (en
clair, mais sans longueur).

**Banc** `serveur/q6-compression.js` (13 contrôles), copie jetable de
`taquin`, `site`, `memory` ; sous `JEUX_ESSAI=1`, le serveur journalise
« gzip calculé : <chemin> » à chaque compression.

**Changé** (`serveur.js`, `servirFichier`).
- `fs.stat` puis cache en mémoire par chemin réel : `{version = mtimeMs:taille,
  contenu, empreinte SHA-1, gz}`. Même version : ni lecture, ni empreinte, ni
  compression. Variante gzip calculée à la première demande, une seule fois
  même pour des requêtes simultanées (file d'attente de rappels).
- Cache borné : `JEUX_MAX_CACHE_FICHIERS` (256) et `JEUX_MAX_CACHE_OCTETS`
  (64 Mio, clair + gzip), le moins récemment servi sort.
- `Content-Length` toujours posé ; `HEAD` : mêmes en-têtes que `GET`, sans
  corps. ETag inchangé : `"<sha1[0..20]>"` en clair, `"<sha1>-gz"` compressé ;
  `W/` accepté dans `If-None-Match`. `Vary: Accept-Encoding` sur 200 et 304.
  Échec de gzip : servi en clair avec l'ETag en clair.
- Crochet d'essai `?essai-panne-fichier` déplacé dans le rappel de `fs.stat`
  (sinon un fichier en cache ne passait plus par le rappel de lecture).

**Mesuré.** 20 requêtes gzip de `/taquin/` (10 à la suite, 10 en parallèle) :
**1** compression, 20 réponses identiques (9 437 octets pour 28 738). Fichier
modifié : 1 compression de plus, nouvel ETag ; même taille et date changée :
recalculé. Cache borné à 2 : trois pages puis la première → 4 compressions
(3 sans borne). Sans gzip (`Accept-Encoding` absent ou `identity`) : en clair,
aucune compression. `HEAD` : corps vide, `Content-Length` 9 437 / 28 738.

**nginx** (`nginx-jeux.conf`) : documenté qu'il ne faut pas recompresser.
L'affirmation « nginx ne recompresse pas une réponse qui a déjà
`Content-Encoding` » est **vérifiée dans le code source de nginx** (branche
`master`, `ngx_http_gzip_filter_module.c`, lignes 233-234 du filtre
d'en-têtes), **pas sur le VPS** ni sur sa version de nginx.

**Bancs existants** : `mise-en-ligne.js` (S3, S5) et `lot-c.js` passent.

## 7. `ipClient` (point 8 du propriétaire)

**Banc** `serveur/q7-ipclient.js` (11 contrôles). L'adresse retenue est
observée par le plafond de salons par réseau réglé à 1 (`TROP_DE_SALONS` =
même réseau).

**Confirmé sur le code du point 6** (9 contrôles sur 11 passaient déjà) :
depuis un mandataire déclaré, X-Real-IP est lu (IPv4, `::ffff:` ramené à
l'IPv4, IPv6 regroupé par /64) ; vide, invalide, « adresse:port », deux
valeurs sur une ligne, deux en-têtes (Node les joint par une virgule) :
ignoré, l'adresse de la connexion compte ; venu d'un pair non déclaré
(`JEUX_PROXYS=10.9.9.9`), X-Real-IP et X-Forwarded-For sont ignorés.

**Défaut trouvé** (2 échecs) : depuis un mandataire déclaré, X-Real-IP
absent ou invalide, le serveur se rabattait sur la **dernière entrée de
X-Forwarded-For**. Le bloc nginx fourni ne réécrit pas cet en-tête : il
arrive tel que le client l'a écrit. Mesuré : `X-Forwarded-For: 10.0.0.8,
10.0.0.9` sans X-Real-IP ouvrait un salon de plus, hors plafond. Avec le bloc
nginx livré (qui pose toujours `X-Real-IP $remote_addr`), ce n'est pas
exploitable ; ce l'est dès qu'une `location` oublie la ligne.

**Changé** : X-Forwarded-For n'est plus lu ; X-Real-IP valide unique, sinon
l'adresse de la connexion (décision prise seul, la plus petite correction).

**Bancs existants** : `lot-c.js` (« pair non déclaré ») et
`reseau-partage.js` passent.

## 8. Déploiement et retour arrière (section 3 du propriétaire)

**Avant.** `deploy-jeux.sh` écrasait la version en place sans la garder ;
aucun moyen de revenir en arrière autrement qu'en redéployant un ancien
commit à la main.

**Choix : un script**, `jeux-serveur/retour-arriere.sh`, plutôt qu'une
procédure écrite. Raisons : il rejoue exactement le redémarrage du
déploiement (mêmes variables, dont `JEUX_SAUVEGARDE`), ce qu'une procédure
tapée à la main sous stress risque d'oublier — et sans `JEUX_SAUVEGARDE`, le
redémarrage efface les parties ; il est court, ne supprime que des dossiers
servis qu'il remplace aussitôt, et se joue à blanc. Risques connus, écrits
en tête du script : un seul niveau de retour (deux déploiements de la même
version font de `precedent/` une copie de la version en place) ; un retour à
travers un changement de `VERSION_SAUVEGARDE` perd les parties (la version
restaurée ignore le fichier en le journalisant).

**Changé.**
- `deploy-jeux.sh` : avant la copie, si `$DISTANT/serveur.js` existe,
  `serveur.js` et les dossiers servis présents sont copiés dans
  `precedent.nouveau/`, qui remplace `precedent/` une fois complet.
  `salons.json` n'est jamais copié ni touché. Rien sur un dossier vierge.
- `retour-arriere.sh` (nouveau) : refuse sans `precedent/serveur.js` ;
  restaure `serveur.js` puis chaque dossier présent dans `precedent/` (copie
  à côté puis échange) ; redémarre par PM2 avec les variables du déploiement
  (SIGTERM : le serveur en place écrit `salons.json`, la version restaurée le
  relit) ; vérifie `/sante` et `/site/`, échoue si l'accueil ne répond pas ;
  ne touche ni `salons.json` ni `precedent/`.
- Rappel du point 1 : le nouveau serveur écrit sa sauvegarde marquée
  `protocole: 1`, sans quoi le serveur de `7749f73` (qui exige
  `lu.protocole === 1`, lu ligne 705) l'ignorerait au retour arrière.

**Banc** `deploiement/retour-arriere.js` (15 contrôles ; doublures de
`ssh`, `scp` — qui copie réellement vers un dossier local —, `pm2`,
`curl`). Contre le `deploy-jeux.sh` de `7749f73` et sans script de retour :
5 échecs (« la version en place … est gardée dans precedent/ », « retour
arrière : … restaurés (code 127) »…). Établi, à blanc :
- dossier vierge : déploiement réussi, onze dossiers en place, ni
  `precedent/` ni `salons.json` ; retour arrière refusé (code 1), rien touché ;
- installation existante avec `salons.json` (600) : ancienne version dans
  `precedent/`, nouvelle en place, `salons.json` identique octet pour octet et
  toujours 600, absent de `precedent/`, pas de reste `precedent.nouveau` ;
- retour arrière : ancienne version restaurée à l'identique (un fichier
  ajouté par la nouvelle disparaît), `salons.json` intact, `pm2 restart` avec
  port, racine et `JEUX_SAUVEGARDE`, `/site/` vérifié, échec si l'accueil est
  muet.
Puis **pour de vrai** (deux vrais serveurs, ports 3946-3947) : le serveur de
`7749f73` reprend un salon écrit à l'arrêt par le nouveau (« 1 salon(s)
repris ») ; le nouveau reprend un salon à code de 4 signes écrit par celui
de `7749f73`.

**Bancs existants** : `deploiement/deploy.js` passe.

**Ce que les bancs ne prouvent pas** : rien n'a été joué sur le VPS ; `ssh`
réel (guillemets, `$` échappés) n'est simulé que par `bash -c` local, comme
dans `deploy.js` ; PM2 n'est pas lancé.

## 9. Bilan à la tête de la branche

Bancs de ce lot, tous joués à la tête (Node 22, boucle locale) :

| Banc | Contrôles | Résultat |
|---|---|---|
| `serveur/q1-protocole.js` | 14 | passe |
| `serveur/q9-seaux.js` | 13 | passe |
| `serveur/q3-reprise.js` | 11 | passe |
| `serveur/q4-coups.js` | 12 | passe |
| `serveur/q5-sauvegarde.js` | 17 | passe |
| `serveur/q6-compression.js` | 13 | passe |
| `serveur/q7-ipclient.js` | 11 | passe |
| `deploiement/retour-arriere.js` | 15 | passe |
| `serveur/lot-c.js`, `reseau-partage.js`, `redemarrage.js`, `mise-en-ligne.js`, `salons.js`, `bataille-depart.js`, `deploiement/deploy.js` (existants) | 16, 6, 12, 23, 9, 6, 8 | passent |

Les nouveaux bancs ne sont pas dans `tests/tout.js` (fichier hors de ma
part) : à y ajouter. Ports : les bancs réutilisent 3941-3948 ; ne pas les
lancer en parallèle entre eux.

**Bancs existants qui échouent, et pourquoi** (attendu : les pages n'envoient
pas encore `protocole: 2`, le serveur répond `MISE_A_JOUR`) :
- `bataille/serveur.js` (banc serveur du dossier bataille, hors de ma part) :
  « 1a salon de bataille navale : null », puis exception ;
- `bataille/en-ligne.js` : « 1a salon créé : null » ;
- `morpion/ligne.js` : « R1 salon cree sur le vrai serveur : code null » ;
- `morpion/revue5.js`, `puissance4/revue5.js` : 4 échecs chacun (L1, L2,
  L4-h, L5-a), tous sur le vrai serveur ;
- non joués ici (ports fixes hors de 3941-3949, pour ne pas gêner les autres
  lots) : `bataille/revue5*.js`, `pwa/hors-ligne.js`, `site/hors-ligne.js`
  et `tests/tout.js` (port 3894). Les bancs bataille à distance échoueront
  pour la même raison. `site/accueil.js` passe.
