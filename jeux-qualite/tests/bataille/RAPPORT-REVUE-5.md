# Bataille navale — corrections après la revue 5

Point de départ : commit `8f64860`. Fichiers touchés : `bataille/index.html` et `jeux-qualite/tests/bataille/`.
Chaque constat a son banc `revue5-<id>.js` ; `revue5-outils.js` porte les outils communs (serveur propre au banc,
relais TCP pour couper une connexion sans arrêter le serveur, suivi des messages envoyés par la page).

Lancer un banc : `JEUX_ESSAI_PORT=<port du serveur> node jeux-qualite/tests/bataille/revue5-b1.js`.

## B1 — le placement en cours est effacé par un état du serveur

- **Avant (exécuté)** : `ECHEC B1c après le « Prêt » de Bob, le brouillon d’Alice tient : 0 navires, 0 coques, bouton Prêt désactivé`,
  de même après la déconnexion de Bob (B1d) et son retour (B1e).
- **Changement** : dans `appliquerEtat`, quand `maFlotte` vaut `null`, la flotte locale est gardée tant que la clef
  « code du salon / manche / place » (`cleBrouillon`) est la même ; elle est vidée dès que l'un des trois change.
- **Après** : B1a à B1h passent. B1g (autre salon → brouillon vide) a été vérifié par mutation : sans la remise à zéro,
  il échoue avec « 5 navire(s) ».
- **Reste** : le brouillon ne survit pas à un rechargement de la page (il n'est pas enregistré).
