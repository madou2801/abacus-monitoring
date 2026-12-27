# La Récré — domaines, HTTPS et préproduction (préparé, rien d'exécuté)

**État : préparé seulement.** Aucun domaine réservé, aucun enregistrement DNS
modifié, aucun certificat demandé, rien d'installé sur le VPS. Chaque étape
ci-dessous attend le GO explicite du propriétaire (décision D6).

## Architecture cible (paramétrable)

| Rôle | Nom (par défaut) | Service local | Dossier |
|---|---|---|---|
| Production | `larecre.com` | 127.0.0.1:3860 | `/home/larecre/prod` |
| Redirections 301 | `www.larecre.com`, `larecre.games`, `www.larecre.games` | — | — |
| Préproduction | `staging.larecre.com` (variante : `larecre.abacus-rh.com`) | 127.0.0.1:3861 | `/home/larecre/staging` |

Tous les noms se règlent dans `parametres.exemple`, copié en `parametres` (ce
fichier n'est pas versionné). `bash jeux-serveur/domaines/rendre-config.sh
parametres` écrit les fichiers à installer dans `rendu/`, refuse un nom de
domaine invalide et refuse le même port ou le même dossier pour la production
et la préproduction.

**Vérifié ici** (nginx 1.24 local, certificats factices) : syntaxe acceptée
(`nginx -t`) ; `http://` des trois noms → 301 vers `https://larecre.com` en
gardant le chemin et `?salon=` ; `https://larecre.games` → 301 vers le
principal ; la préproduction renvoie `X-Robots-Tag: noindex`. **Non vérifié** :
la version de nginx du VPS (au-delà de 1.25.1, `listen … ssl http2` est
déprécié au profit de `http2 on;`), l'unité systemd (`systemd-analyze verify`
non lancé), le comportement réel derrière Hostinger.

## Étapes (chacune sur GO)

1. **Réservation** des domaines chez Hostinger (le propriétaire).
2. **DNS**, dans la zone de chaque domaine (TTL 300 pendant la mise en place) :

   | Nom | Type | Valeur |
   |---|---|---|
   | `larecre.com` | A | adresse IPv4 du VPS |
   | `www.larecre.com` | CNAME | `larecre.com.` |
   | `staging.larecre.com` | A | adresse IPv4 du VPS |
   | `larecre.games` | A | adresse IPv4 du VPS |
   | `www.larecre.games` | CNAME | `larecre.games.` |

   AAAA seulement si le VPS a une IPv6 joignable ; sinon n'en créer aucune
   (une AAAA fausse casse l'accès des réseaux mobiles IPv6). Vérification :
   `dig +short larecre.com A` depuis deux réseaux.
3. **Certificats** Let's Encrypt (webroot, sans toucher aux autres sites) :
   ```
   certbot certonly --webroot -w /var/www/certbot -d larecre.com
   certbot certonly --webroot -w /var/www/certbot -d www.larecre.com -d larecre.games -d www.larecre.games
   certbot certonly --webroot -w /var/www/certbot -d staging.larecre.com
   ```
   Le renouvellement automatique de certbot couvre ces trois certificats ; un
   `certbot renew --dry-run` le vérifie.
4. **nginx** : copier `rendu/larecre-*.conf` dans `/etc/nginx/sites-available/`,
   lier dans `sites-enabled/`, puis `nginx -t && systemctl reload nginx`. Un
   rechargement ne coupe pas les autres sites ; un `nginx -t` en échec n'est
   jamais suivi du rechargement.
5. **Service** de préproduction d'abord (`larecre-staging`), voir
   `MIGRATION-DEPOT.md` §8 pour l'isolation (compte `larecre`, systemd ou PM2
   dédié), puis le déploiement par `deploy-jeux.sh` avec les variables
   `JEUX_NOM`, `JEUX_PORT`, `JEUX_DISTANT`.
6. **Contrôles de santé** : `curl -s https://staging.larecre.com/sante` →
   `protocole`, `pret: true` ; `https://staging.larecre.com/` → 302 vers
   `/site/` ; une partie à distance entre deux appareils (WSS) ;
   `jeux-qualite/PREPRODUCTION.md`, liste de contrôle des appareils.
7. **Production** seulement après la recette sur appareils réels en
   préproduction et un GO distinct.

## Retour arrière

- Version : `bash jeux-serveur/retour-arriere.sh` avec les mêmes variables
  (garde `salons.json`).
- nginx : retirer le lien de `sites-enabled/`, `nginx -t && systemctl reload
  nginx` ; les autres sites ne sont pas touchés.
- DNS : supprimer les enregistrements ajoutés (aucun enregistrement existant
  n'est modifié par ce plan).
- Certificats : `certbot delete --cert-name <nom>` (sans effet sur les autres).
