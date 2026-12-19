#!/bin/bash
# Revient à la version déployée avant la dernière : celle que deploy-jeux.sh a
# gardée dans $DISTANT/precedent/. À lancer depuis le dépôt :
#     bash jeux-serveur/retour-arriere.sh
#
# Ne touche jamais salons.json. Le serveur en place est redémarré par PM2
# (SIGTERM) : il écrit ses salons dans salons.json, que la version restaurée
# relit au démarrage. Les parties en cours survivent donc au retour arrière,
# tant que les deux versions ont la même VERSION_SAUVEGARDE (sinon la version
# restaurée ignore le fichier, en le journalisant, et les parties sont perdues).
# Le dossier precedent/ n'est pas modifié : relancer ce script ne change rien.

set -e

VPS="${JEUX_VPS:-root@76.13.59.88}"
DISTANT="${JEUX_DISTANT:-/home/abacus/jeux}"
PORT="${JEUX_PORT:-3860}"
# Nom du service PM2 : « jeux » en production. Une préproduction sur le même
# VPS prend un autre nom, un autre port et un autre dossier (voir
# jeux-qualite/PREPRODUCTION.md), sans quoi elle redémarrerait la production.
NOM="${JEUX_NOM:-jeux}"
DOSSIERS="site solitaire puissance4 morpion taupes bataille taquin memory awale mots dames echecs polices styles"

if ! ssh "$VPS" "test -f $DISTANT/precedent/serveur.js"; then
  echo "Aucune version précédente dans $DISTANT/precedent/ : rien à restaurer." >&2
  exit 1
fi

echo "=== Retour à la version précédente sur $VPS ==="

# 1. Fichiers : serveur.js, puis chaque dossier servi présent dans precedent/,
#    copié à côté puis échangé (un dossier n'est jamais à moitié restauré).
ssh "$VPS" "cd $DISTANT && cp -p precedent/serveur.js serveur.js.retour && mv serveur.js.retour serveur.js && \
  for d in $DOSSIERS; do if [ -d precedent/\$d ]; then \
    rm -rf \$d.retour && cp -a precedent/\$d \$d.retour && rm -rf \$d && mv \$d.retour \$d; fi; done"

# 2. Redémarrage, avec les mêmes variables que deploy-jeux.sh.
ssh "$VPS" "cd $DISTANT && export JEUX_PORT=$PORT JEUX_RACINE=$DISTANT JEUX_SAUVEGARDE=$DISTANT/salons.json && \
  ( pm2 describe $NOM > /dev/null 2>&1 \
      && pm2 restart $NOM --update-env \
      || pm2 start serveur.js --name $NOM --update-env --exp-backoff-restart-delay=200 ) && \
  pm2 save"

# 3. Vérification, comme au déploiement.
echo ""
echo "--- /sante ---"
ssh "$VPS" "sleep 1; curl -s http://127.0.0.1:$PORT/sante" || true
echo ""
if ssh "$VPS" "curl -sf -o /dev/null http://127.0.0.1:$PORT/site/"; then
  echo "--- page d'accueil servie : retour arrière fait ---"
else
  echo "ÉCHEC : après le retour arrière, le serveur ne sert pas la page d'accueil (/site/)." >&2
  echo "Voir « pm2 logs $NOM »." >&2
  exit 1
fi
