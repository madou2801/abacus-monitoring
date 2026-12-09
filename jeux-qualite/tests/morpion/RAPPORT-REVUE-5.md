# Revue 5 — morpion et Puissance 4 : jeu en ligne sur mobile (L1 à L8), écrans (E1, E2, E6)

Tenu au fil de l'eau, une section par constat. Point de départ : commit `8f64860`.
Les deux pages sont jumelles : chaque constat est traité dans `morpion/index.html` et `puissance4/index.html`,
par un seul commit. Ce rapport vaut pour les deux jeux ; `jeux-qualite/tests/puissance4/RAPPORT-REVUE-5.md`
ne garde que les lignes de banc propres au Puissance 4.

Convention : **[E]** = vérifié par exécution (ligne de banc citée) ; **[L]** = lu dans le code, non exécuté.

## Le banc

- `jeux-qualite/tests/morpion/revue5-banc.js` : banc commun aux deux jeux (il vit dans le dossier du morpion
  parce que `outils/` est réservé à d'autres pendant cette revue).
- `node jeux-qualite/tests/morpion/revue5.js [L1 E2 …]` et `node jeux-qualite/tests/puissance4/revue5.js [L1 E2 …]` :
  sans argument, tous les constats ; avec, seulement ceux nommés. `BANC_PORT` choisit le port du serveur lancé par le banc.
- Les deux `tout.js` enchaînent désormais `revue5.js` après `ligne.js`.
- Le banc sert une copie en mémoire de la page, avec une sonde de lecture greffée (`window.__r5`) ; selon l'essai il
  parle au vrai serveur (instance lancée par le banc, joueurs « bruts » par `outils/ws.js`) ou pilote une fausse
  socket (ouverture, messages et coupures sur ordre) avec l'horloge de Playwright figée.

## L1 — quitter le mode en ligne par le sélecteur n'envoie pas `quitter` — reproduit [E], corrigé

**Avant** (vrai serveur, J1 = page, J2 = connexion brute) :

```
ECHEC L1-a J1 repasse en « a deux » par le selecteur : le serveur comptait 2 joueur(s), en compte 2 (attendu 1) ; dernier etat recu par J2 : place 1 toujours tenue par « Joueur 1 »
ECHEC L1-b un troisieme joueur saisit le code apres le depart de J1 : refuse (SALON_COMPLET : Ce salon est complet.)
ECHEC L1-c depart par le selecteur en pleine manche : J2 ne recoit aucun forfait (score 0-0), place 1 toujours tenue ; J1 est en mode ia, erreurs de script []
```

**Changement** : dans le `change` de `#modeSel`, `envoyer({ type: 'quitter' })` avant `revenirAuLocal(…)`.

**Après** : `/sante` compte 1 joueur, J2 reçoit un état où la place 1 est libre (et le forfait, score 0-1, si une
manche était entamée), un troisième joueur est admis avec le même code.

**Reste** : si la socket est déjà fermée au moment du changement de mode (connexion perdue), rien ne part : la
place reste tenue côté serveur jusqu'à l'expiration du salon. Hors du constat, non traité.
