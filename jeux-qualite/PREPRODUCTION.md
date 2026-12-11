# Préproduction en HTTPS — pour essayer sur iPhone et Android réels

**Rien de ceci n'a été exécuté.** C'est la procédure à suivre quand le
propriétaire donne son accord ; elle ne touche pas la production.

## Pourquoi une préproduction

- Le service worker, le jeu hors ligne et l'installation sur l'écran d'accueil
  n'existent qu'en HTTPS (ou sur `localhost`).
- Une page en HTTPS ne peut ouvrir qu'une WebSocket chiffrée (`wss://`).
- Tout ce qui a été mesuré jusqu'ici l'a été dans Chromium émulé : ni Safari
  iOS, ni Chrome Android, ni une vraie encoche, ni un vrai réseau mobile.

## Ce qu'il faut (décisions et accès du propriétaire)

1. **Un sous-domaine** qui pointe vers le VPS, par exemple
   `preprod-jeux.<domaine>` (enregistrement DNS A). Le nom de domaine des jeux
   n'est pas encore choisi : c'est une décision ouverte.
2. **Un certificat** Let's Encrypt pour ce sous-domaine (`certbot --nginx -d …`
   sur le VPS).
3. **L'accord explicite** de déployer sur le VPS, même hors production.

## Isolement de la production (même VPS)

| | Production | Préproduction |
|---|---|---|
| Service PM2 | `jeux` | `jeux-preprod` |
| Port local | 3860 | 3861 |
| Dossier | `/home/abacus/jeux` | `/home/abacus/jeux-preprod` |
| Sauvegarde des salons | `…/jeux/salons.json` | `…/jeux-preprod/salons.json` |
| Hôte nginx | domaine de production | sous-domaine de préproduction |

Les deux scripts prennent ces réglages par variables ; `JEUX_NOM` (nom du
service PM2) a été ajouté pour cela : sans lui, la préproduction aurait
redémarré la production. Banc : `tests/deploiement/deploy.js` vérifie qu'avec
`JEUX_NOM=jeux-preprod` seul ce service est décrit et redémarré.

## Étapes

1. Sur le VPS, bloc nginx du sous-domaine : le contenu de
   `jeux-serveur/nginx-jeux.conf`, en remplaçant `127.0.0.1:3860` par
   `127.0.0.1:3861` dans les deux `proxy_pass`, puis `nginx -t && systemctl
   reload nginx`.
2. Depuis le dépôt, sur la branche à essayer :

   ```
   JEUX_NOM=jeux-preprod JEUX_PORT=3861 JEUX_DISTANT=/home/abacus/jeux-preprod \
     bash jeux-serveur/deploy-jeux.sh
   ```

   Le script échoue de lui-même si `/site/` ne répond pas.
3. Vérifier depuis un poste : `https://preprod-jeux.<domaine>/sante` (protocole
   2, `pret: true`) et `https://preprod-jeux.<domaine>/` (redirige vers
   `/site/`).
4. Retour arrière éventuel, avec les mêmes trois variables :
   `bash jeux-serveur/retour-arriere.sh`.
5. Pour retirer la préproduction : `pm2 delete jeux-preprod && pm2 save`, puis
   retirer le bloc nginx du sous-domaine.

## Ce qu'il faudra essayer sur les appareils (liste de contrôle)

Pour chaque appareil (iPhone récent sous Safari, Android sous Chrome, une
tablette), noter le modèle et la version du système :

- [ ] Accueil : dix cartes, installation sur l'écran d'accueil, ouverture hors
      ligne après une première visite.
- [ ] Polices : Archivo et Bricolage chargées (pas de police du système), aucune
      requête vers Google (outil réseau de Safari via un Mac, ou
      `chrome://inspect` pour Android).
- [ ] Encoche : solitaire, morpion, Puissance 4 debout et couchés des deux
      côtés, page installée et dans le navigateur.
- [ ] Rotation pendant une partie, dans les onze pages.
- [ ] Partie à distance entre un iPhone et un Android : création, lien
      d'invitation (« Inviter » ouvre le menu de partage), rejoindre, jouer,
      couper le réseau d'un côté, verrouiller l'écran une minute, revenir :
      reprise sans perte.
- [ ] Deux onglets sur le même appareil : « Partie ouverte dans un autre
      onglet », sans boucle.
- [ ] Bataille navale au doigt : tir en deux temps ; au stylet (iPad) en un.
- [ ] Clavier du code de salon : majuscules, pas de correction automatique.
- [ ] Taupes : palette après rotation ; banquette du niveau 1 visible.
- [ ] Ce qui reste flou en émulation : barres du navigateur qui se replient
      (`dvh`), retour d'onglet en arrière-plan sur iOS.

Chaque point se note « appareil réel » dans le compte rendu, par opposition à
« émulation ».
