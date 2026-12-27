# Qualité des jeux — registre et bancs d'essai

**Reprise du projet : lire d'abord `REPRISE.md`** (état vérifié, tableau
consolidé, décisions en attente).

Ce dossier n'est ni servi ni déployé : le serveur ne publie que les dossiers de
jeux, et `deploy-jeux.sh` ne copie que ceux-là.

## Le registre

`REGISTRE-ANOMALIES.md` tient un constat par ligne pour toutes les revues
reçues, jamais supprimé : identifiant, statut, commit, test associé. Toute
nouvelle revue y reçoit sa section **avant** le début des corrections — c'est
l'étape dont l'absence a fait oublier un lot entier.

## Les bancs

```
node jeux-qualite/tests/tout.js            # les bancs courants, quelques minutes
node jeux-qualite/tests/tout.js --long     # avec les tournois des machines
node jeux-qualite/tests/tout.js dames      # un seul jeu
node jeux-qualite/tests/dames/regles.js    # un seul banc
```

Chaque banc écrit une ligne `ok` ou `ECHEC` par contrôle et sort avec un code
non nul en cas d'échec. Le lanceur démarre sa propre instance du serveur sur le
port 3894 et l'arrête à la fin.

Seul outillage : Node.js et Playwright avec son Chromium, pour piloter les
pages. Les jeux eux-mêmes n'en dépendent pas.

| Banc | Ce qu'il établit |
|---|---|
| `serveur/lot-c.js` | adresse du joueur derrière un mandataire, plafonds par réseau, rétention bornée, origine, arrêt contrôlé, coup périmé |
| `serveur/salons.js` | salons, cloisonnement entre jeux, reprise après coupure, arbitrage, départ volontaire |
| `pwa/hors-ligne.js` | les onze pages gardent chacune leur cache et s'ouvrent sans réseau |
| `site/accueil.js` | onze cartes, liens, fichiers PWA servis |
| `solitaire/lot-j.js` | constats J01 à J16 : fins de partie, phases du défi, règles figées, glisser, sauvegardes, chronomètre |
| `solitaire/objectifs.js` | l'objectif de chaque plateau est atteignable (suite rejouée) et ne peut pas être battu |
| `bataille/jeu.js`, `serveur.js`, `en-ligne.js` | placement et tirs, machine qui ne triche pas, vue par joueur sans fuite, partie à deux navigateurs |
| `dames/regles.js` | perft 1 à 6, 500 parties contre une implémentation de référence, nulles |
| `dames/interface.js` | rafle pas à pas, dame volante, clavier, damier retourné, sauvegardes hostiles |
| `awale/interface.js`, `mots/…`, `memory/…`, `taquin/…` | règles, interface, clavier, téléphone, sauvegardes hostiles |
| `taupes/…` | perceuse, mineuse, bâtisseuse, niveau 1 (voir `taupes/RAPPORT.md`) |
| `awale/regles-et-machine.js`, `dames/tournoi.js` (`--long`) | force des trois niveaux par tournoi |

### Ce qu'un banc prouve, et ce qu'il ne prouve pas

- Un banc pilote un vrai navigateur ou un vrai serveur : ses lignes `ok` sont
  des faits observés sur la version présente, pas des déductions.
- Il ne prouve que ce qu'il contrôle. Navigateur : Chromium seul — ni Firefox
  ni Safari n'ont été essayés. Téléphone : émulé, jamais un appareil réel.
- Les temps mesurés (latence des machines) dépendent de la machine d'essai.

### Écrire un banc

Reproduire d'abord le défaut sur la version qui le contient, puis corriger :
`solitaire/lot-j.js` accepte en argument le chemin d'une autre version du
fichier, et c'est ainsi que ses dix-neuf lignes ont d'abord été vues en échec.
Quand un banc échoue, soupçonner le banc avant le jeu.

Les pages exposent un crochet d'essai (`window.__solitaire`, `__dames`,
`__awale`, `__mots`, `__memory`, `__taquin`, `__bataille`, `__taupes`) pour lire
l'état et poser une position ; il ne sert qu'aux bancs.

## Préparer une revue externe

`BRIEF-REVUE-5.md` est le brief à remettre aux relecteurs. Pour ne pas avoir à
copier le code à la main, un script assemble un paquet par conversation — le
brief suivi des fichiers à relire ensemble :

```
node jeux-qualite/paquets-revue.js <dossier de sortie>
```

Il produit douze fichiers `revue-NN-<nom>.md` (60 à 120 Ko chacun). Un paquet
par conversation neuve, en pièce jointe ou collé tel quel. Ce sont des copies :
on ne les range pas dans le dépôt, on les refait après chaque changement.

