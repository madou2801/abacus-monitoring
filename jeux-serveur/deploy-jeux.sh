#!/bin/bash
# Déploie le site de jeux et son serveur sur le VPS.
# À lancer depuis le dépôt : bash jeux-serveur/deploy-jeux.sh
#
# Aucune clé, aucun secret : le serveur de jeu n'en a pas besoin.

set -e

VPS="${JEUX_VPS:-root@76.13.59.88}"
DISTANT="${JEUX_DISTANT:-/home/abacus/jeux}"
PORT="${JEUX_PORT:-3860}"
# Nom du service PM2 : « jeux » en production. Une préproduction sur le même
# VPS prend un autre nom, un autre port et un autre dossier (voir
# jeux-qualite/PREPRODUCTION.md), sans quoi elle redémarrerait la production.
NOM="${JEUX_NOM:-jeux}"

echo "=== Déploiement du site de jeux sur $VPS ==="

DOSSIERS="site solitaire puissance4 morpion taupes bataille taquin memory awale mots dames echecs polices styles"

# 1. Dossier distant
ssh "$VPS" "mkdir -p $DISTANT"

# 1 bis. La version en place est gardée dans $DISTANT/precedent/ (serveur.js
#    et dossiers servis) pour un retour arrière : bash jeux-serveur/retour-arriere.sh
#    Copie complète dans precedent.nouveau, puis échange : une copie
#    interrompue n'écrase jamais le precedent/ qui existait.
#    salons.json n'est ni copié ni touché. Rien à garder sur un dossier vierge.
#    Attention : déployer deux fois de suite la même version fait de
#    precedent/ une copie de la version en place.
ssh "$VPS" "cd $DISTANT && if [ -f serveur.js ]; then \
  rm -rf precedent.nouveau && mkdir precedent.nouveau && cp -p serveur.js precedent.nouveau/ && \
  for d in $DOSSIERS; do if [ -d \$d ]; then cp -a \$d precedent.nouveau/; fi; done && \
  rm -rf precedent && mv precedent.nouveau precedent && echo 'Version en place gardée dans precedent/'; fi"

# 2. Copie du serveur et des dossiers servis
scp jeux-serveur/serveur.js "$VPS:$DISTANT/"
for dossier in $DOSSIERS; do
  ssh "$VPS" "mkdir -p $DISTANT/$dossier"
  scp "$dossier"/* "$VPS:$DISTANT/$dossier/"
done

# 3. Démarrage sous PM2, comme les autres services.
#    « pm2 start » échoue si le service tourne déjà, et set -e arrêterait tout :
#    on redémarre si « jeux » existe, on démarre sinon. Le script est ainsi
#    rejouable autant de fois qu'on veut.
#    Les variables sont exportées : écrites en préfixe, elles ne valaient que
#    pour « pm2 describe », et le serveur démarrait sans son dossier — tout le
#    site répondait 404 pendant que /sante répondait 200.
#    JEUX_SAUVEGARDE : le serveur y écrit ses salons toutes les 5 s quand ils
#    ont changé, 250 ms après chaque transition (création, début, fin de
#    manche, revanche, départ) et à l'arrêt, puis les relit au démarrage
#    (décision D4), pour qu'un déploiement ou un arrêt brutal n'efface pas les
#    parties en cours. Le fichier est à la racine du dossier, qui n'est pas
#    servie.
ssh "$VPS" "cd $DISTANT && export JEUX_PORT=$PORT JEUX_RACINE=$DISTANT JEUX_SAUVEGARDE=$DISTANT/salons.json && \
  ( pm2 describe $NOM > /dev/null 2>&1 \
      && pm2 restart $NOM --update-env \
      || pm2 start serveur.js --name $NOM --update-env --exp-backoff-restart-delay=200 ) && \
  pm2 save"

# 4. Vérification : le serveur répond, ET il sert le site. /sante seul ne
#    prouve rien, il répond même quand aucune page n'est trouvée.
echo ""
echo "--- /sante ---"
ssh "$VPS" "sleep 1; curl -s http://127.0.0.1:$PORT/sante" || true
echo ""
if ssh "$VPS" "curl -sf -o /dev/null http://127.0.0.1:$PORT/site/"; then
  echo "--- page d'accueil servie ---"
else
  echo "ÉCHEC : le serveur tourne mais ne sert pas la page d'accueil (/site/)." >&2
  echo "Voir « pm2 logs $NOM » : la ligne « Dossier servi » doit valoir $DISTANT." >&2
  exit 1
fi

cat <<MANUEL

--- ÉTAPE MANUELLE ---
Ajouter le bloc de jeux-serveur/nginx-jeux.conf au vhost choisi, puis :

    nginx -t && systemctl reload nginx

Le serveur doit être joignable en HTTPS : le jeu à distance utilise une
WebSocket, et un navigateur refuse une WebSocket en clair depuis une page
servie en HTTPS.
MANUEL
