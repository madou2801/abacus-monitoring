#!/bin/bash
# Écrit les fichiers nginx et systemd de La Récré à partir des modèles et d'un
# fichier de paramètres, dans un dossier local, pour relecture.
# Ne touche ni au DNS, ni à nginx, ni aux certificats, ni au VPS.
#
#   bash jeux-serveur/domaines/rendre-config.sh [parametres] [dossier-sortie]
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
PARAMS="${1:-$ICI/parametres.exemple}"
SORTIE="${2:-$ICI/rendu}"
# shellcheck disable=SC1090
source "$PARAMS"
for v in DOMAINE_PRINCIPAL DOMAINES_SECONDAIRES DOMAINE_PREPROD PORT_PROD PORT_PREPROD RACINE_PROD RACINE_PREPROD UTILISATEUR; do
  [ -n "${!v:-}" ] || { echo "Paramètre manquant : $v" >&2; exit 1; }
done
nom_ok() { [[ "$1" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]]; }
for d in $DOMAINE_PRINCIPAL $DOMAINES_SECONDAIRES $DOMAINE_PREPROD; do
  nom_ok "$d" || { echo "Nom de domaine invalide : $d" >&2; exit 1; }
done
[ "$PORT_PROD" != "$PORT_PREPROD" ] || { echo "Production et préproduction sur le même port" >&2; exit 1; }
[ "$RACINE_PROD" != "$RACINE_PREPROD" ] || { echo "Production et préproduction dans le même dossier" >&2; exit 1; }
mkdir -p "$SORTIE"
PREMIER_SECONDAIRE="${DOMAINES_SECONDAIRES%% *}"
remplacer() {
  sed -e "s|@DOMAINE_PRINCIPAL@|$DOMAINE_PRINCIPAL|g" -e "s|@DOMAINES_SECONDAIRES@|$DOMAINES_SECONDAIRES|g" \
      -e "s|@PREMIER_SECONDAIRE@|$PREMIER_SECONDAIRE|g" -e "s|@DOMAINE_PREPROD@|$DOMAINE_PREPROD|g" \
      -e "s|@PORT_PROD@|$PORT_PROD|g" -e "s|@PORT_PREPROD@|$PORT_PREPROD|g" -e "s|@UTILISATEUR@|$UTILISATEUR|g" "$@"
}
remplacer "$ICI/nginx-principal.conf.modele"   > "$SORTIE/larecre-prod.conf"
remplacer "$ICI/nginx-secondaires.conf.modele" > "$SORTIE/larecre-redirections.conf"
remplacer "$ICI/nginx-preprod.conf.modele"     > "$SORTIE/larecre-staging.conf"
remplacer "$ICI/larecre.service.modele" | sed -e "s|@ENVIRONNEMENT@|production|" -e "s|@RACINE@|$RACINE_PROD|g" \
  -e "s|@PORT@|$PORT_PROD|g" -e "s|@ORIGINES@|https://$DOMAINE_PRINCIPAL|" > "$SORTIE/larecre-prod.service"
remplacer "$ICI/larecre.service.modele" | sed -e "s|@ENVIRONNEMENT@|préproduction|" -e "s|@RACINE@|$RACINE_PREPROD|g" \
  -e "s|@PORT@|$PORT_PREPROD|g" -e "s|@ORIGINES@|https://$DOMAINE_PREPROD|" > "$SORTIE/larecre-staging.service"
if grep -l "@[A-Z_]*@" "$SORTIE"/* >/dev/null; then echo "Repère non remplacé :" >&2; grep -n "@[A-Z_]*@" "$SORTIE"/* >&2; exit 1; fi
echo "Fichiers écrits dans $SORTIE (à relire, rien n'est installé) :"; ls -1 "$SORTIE"
