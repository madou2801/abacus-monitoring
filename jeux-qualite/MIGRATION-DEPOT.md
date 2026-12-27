# La Récré — plan de séparation dans un dépôt indépendant

**Statut : plan, rien d'exécuté à distance.** Le dépôt `madou2801/la-recre`
n'est pas créé ; aucune branche, aucun service, aucun secret n'a été touché.
L'extraction a été **essayée en local** (copie jetable dans le dossier de
travail temporaire) pour vérifier la méthode ; ses résultats sont donnés en
section 4. L'exécution attend le GO du propriétaire (décision D7).

## 1. Pourquoi

- `madou2801/abacus-monitoring` mélange La Récré et les outils de
  MONPERMISCPF.COM (supervision, CRM, COMMS). Sa branche `master` est la
  branche de production du projet Vercel `crm-monpermiscpf` : fusionner les jeux
  y déclencherait un déploiement d'un autre produit.
- **Ce dépôt est public**, et il contient en clair la clé `HEALTH_API_KEY` du
  service de supervision (voir `securite/ROTATION-HEALTH_API_KEY.md`). La Récré doit
  vivre dans un dépôt **privé** qui ne transporte rien de cela.

## 2. Inventaire : ce qui part, ce qui reste

| Part dans `la-recre` | Contenu |
|---|---|
| `site/` | catalogue (accueil, cartes, vignettes, service worker) |
| `solitaire/ taquin/ awale/ memory/ mots/ dames/ morpion/ puissance4/ bataille/ taupes/ echecs/` | les onze jeux : `index.html`, `sw.js`, `manifest.webmanifest`, `icon.svg` |
| `jeux-serveur/` | `serveur.js`, `nginx-jeux.conf`, `deploy-jeux.sh`, `retour-arriere.sh`, `domaines/` (modèles nginx, systemd, DNS) |
| `polices/` | deux woff2 hébergés + `LICENCE-OFL.txt` |
| `styles/v1/` | illustrations des styles (WebP, 920 Ko) |
| `jeux-qualite/` | bancs (128 fichiers), registre des anomalies, briefs, comptes rendus, `REPRISE.md`, mode d'emploi, outils de paquets de revue |

| Reste dans `abacus-monitoring` (jamais copié) | Raison |
|---|---|
| `deploy.sh`, `health-server.js`, `health-check.sh`, `nginx-health.conf`, `config.json` | supervision du VPS ; contient la clé exposée |
| `COMMS.md`, `LOOP_TEMPLATES.md`, `README.md`, `ft/`, `lucie/` | CRM, COMMS, autres projets |
| `.claude/worktrees/` | copies de travail locales des agents, non versionnées |
| `securite/ROTATION-HEALTH_API_KEY.md` | concerne la supervision, pas les jeux (dossier hors de la liste extraite) |

**Dépendances avec le dépôt actuel : aucune dans le code.** Les 384 fichiers de
la branche sont tous sous les dossiers ci-dessus ; aucun commit de La Récré ne
modifie un fichier du CRM (vérifié : `git diff --name-only db20c7d HEAD`). Les
jeux n'importent rien d'extérieur. Seuls liens : le VPS partagé et l'adresse IP
écrite par défaut dans `jeux-serveur/deploy-jeux.sh` (voir risques).

**CI** : aucune configuration (pas de `.github/`). Le seul automatisme lié est
l'application Vercel installée sur `abacus-monitoring`, qui ne doit **pas**
être installée sur `la-recre`.

**Licences** : polices sous OFL (fichier joint) ; illustrations des styles
produites pour le propriétaire (prompts dans `PROMPTS-IMAGES.md`) ; code écrit
pour le propriétaire. Ajouter à la racine un `LICENCE` (« tous droits
réservés », dépôt privé) et un `NOTICE` qui renvoie à l'OFL des polices.

## 3. Méthode : historique conservé, sans les fichiers du CRM

`git filter-repo` (outil de développement, installé hors du projet ; aucune
dépendance ajoutée au site) réécrit une **copie** en ne gardant que les chemins
de La Récré. Les commits qui ne touchent aucun de ces chemins (tout le CRM)
disparaissent ; les autres gardent message, auteur et date.

```
# 0. Copie de sécurité intégrale de l'existant (réversibilité)
git clone --mirror https://github.com/madou2801/abacus-monitoring.git sauvegarde-abacus.git

# 1. Copie de travail de la seule branche des jeux
git clone --single-branch -b claude/jeu-solitaire-octogonal-uarhvf \
  https://github.com/madou2801/abacus-monitoring.git la-recre
cd la-recre

# 2. Extraction (chemins de la section 2)
git filter-repo --force \
  --path site/ --path solitaire/ --path taquin/ --path awale/ --path memory/ \
  --path mots/ --path dames/ --path morpion/ --path puissance4/ --path bataille/ \
  --path taupes/ --path echecs/ --path jeux-serveur/ --path jeux-qualite/ \
  --path polices/ --path styles/

# 3. Contrôles (section 5), puis branches
git branch -m main
git branch develop main

# 4. Seulement sur GO : création du dépôt privé et envoi
#    (création dans l'interface GitHub, « Private », sans README ni licence)
git remote add origin https://github.com/madou2801/la-recre.git
git push -u origin main develop
```

## 4. Essai local déjà fait (copie jetable, aucune action distante)

| Mesure | Résultat |
|---|---|
| Commits avant / après | 247 → **197** (les 50 commits du CRM retirés) |
| Fichiers | 403 → **384** |
| Racine du dépôt extrait | les 16 dossiers de la section 2, rien d'autre |
| Contenu | **identique** blob par blob à la branche (`git ls-tree` comparés) |
| Clé `HEALTH_API_KEY` dans tout l'historique extrait | **0** occurrence |
| Fichiers du CRM dans tout l'historique extrait | **0** |
| Recherche de secrets (motifs `key/secret/token/password = …`, longues chaînes) | rien |
| Adresses e-mail des auteurs | `noreply@anthropic.com` seule |
| Adresse IP publique | celle du VPS, 2 fois (défaut de `deploy-jeux.sh`) |

## 5. Vérifications avant de déclarer la migration réussie

1. Même contenu que la branche source (`git diff` vide entre les deux arbres,
   chemins de La Récré).
2. Aucun secret : la valeur de la clé, recherchée dans `git log --all -p` du
   nouveau dépôt, absente ; aucun fichier de la liste « reste ».
3. Recette complète dans le nouveau dépôt : `node jeux-qualite/tests/tout.js`,
   même résultat qu'à la source.
4. Dépôt **privé** confirmé (`gh api repos/madou2801/la-recre --jq .private` →
   `true`) ; aucune application Vercel installée dessus.
5. `abacus-monitoring` inchangé : même `master`, même PR n° 16 ouverte, mêmes
   branches.

**Critères de réussite** : les cinq points ci-dessus, plus un déploiement de
préproduction (sur GO séparé) fait depuis `la-recre` et non plus depuis
`abacus-monitoring`.

## 6. Organisation du nouveau dépôt

- `main` : versions validées, seule source d'un déploiement de production.
  Protégée : fusion par demande de fusion uniquement, recette verte exigée.
- `develop` : intégration ; source de la préproduction.
- Branches de fonctionnalité : `fonc/<sujet>` depuis `develop`.
- **Périmètres distincts pour Claude Code et Codex**, pour qu'ils ne se
  marchent pas dessus :
  - par dossier : un agent par jeu ou par couple serveur/pages ;
  - par préfixe de branche : `claude/<sujet>`, `codex/<sujet>` ;
  - fichier `CODEOWNERS` indicatif (`jeux-serveur/` → relecture obligatoire) ;
  - règle commune : toute modification passe par un banc et la recette ;
    `jeux-qualite/REPRISE.md` est mis à jour à chaque fin de lot.
- `.gitignore` : `jeux-serveur/domaines/rendu/`, `jeux-serveur/domaines/parametres`,
  `salons.json`, `node_modules/` (Playwright des bancs, jamais livré).
- CI (à décider, sans dépendance de production) : une action GitHub qui lance
  `node jeux-qualite/tests/tout.js` sur Chromium à chaque demande de fusion.

## 7. Secrets, configurations, sauvegardes, environnements

- **Secrets** : le serveur de jeu n'en utilise aucun. Les accès au VPS (clé SSH
  de déploiement) restent hors du dépôt ; si une CI déploie un jour, clé dédiée
  à La Récré, limitée au compte `larecre`, rangée dans les secrets GitHub du
  nouveau dépôt.
- **Configurations** : `jeux-serveur/domaines/parametres` (non versionné)
  porte les noms de domaine, ports et dossiers ; l'adresse du VPS passe en
  variable obligatoire (`JEUX_VPS`) au lieu d'un défaut écrit dans le script.
- **Sauvegardes** : miroir `sauvegarde-abacus.git` gardé hors ligne ; sur le
  VPS, `precedent/` (version précédente) et `donnees/salons.json` par
  environnement ; une copie quotidienne de `donnees/` hors du VPS est à décider.
- **Environnements** : préproduction `staging` et production séparées par
  compte, port, dossier, service, hôte nginx et certificat (section 8 et
  `jeux-serveur/domaines/DOMAINES.md`).

## 8. Héberger La Récré sur le VPS existant, isolée

Faisable sans toucher aux autres applications, à ces conditions :

| Mesure | But |
|---|---|
| Compte système dédié `larecre`, sans shell, propriétaire de `/home/larecre/` | les jeux ne lisent ni n'écrivent les fichiers des autres applications, et inversement |
| Un service par environnement : unité systemd `larecre-prod` / `larecre-staging` (modèle `jeux-serveur/domaines/larecre.service.modele`), ou PM2 lancé par le compte `larecre` (et non par root) | arrêt, relance et journaux indépendants ; aucune collision de nom avec les services PM2 existants |
| `MemoryMax=256M`, `CPUQuota=50%`, `TasksMax=64`, `ProtectSystem=strict`, écriture limitée à `donnees/` | une surcharge des jeux ne prive pas les autres services |
| Écoute sur `127.0.0.1` seulement (ports 3860 et 3861) ; seul nginx est exposé | aucune ouverture de pare-feu supplémentaire |
| Blocs nginx séparés par nom d'hôte, certificats séparés, `nginx -t` avant tout rechargement | les autres sites ne sont jamais rechargés avec une configuration fausse |
| Plafonds internes du serveur déjà mesurés (500 connexions → refus 503 ; CPU 0,1 à 1,2 % d'un cœur et RSS 43 à 58 Mo pour 20 à 500 connexions) | coût connu |

**À vérifier sur le VPS avant le GO** (non visible d'ici) : mémoire et CPU
libres, version de Node.js et de nginx, présence de systemd ou de PM2, ports
3860 et 3861 libres, gestion actuelle de nginx (fichiers à la main ou outil),
politique de sauvegarde existante.

## 9. Risques et parades

| Risque | Parade |
|---|---|
| Copier par erreur un fichier du CRM ou la clé | liste de chemins explicite (jamais « tout sauf ») ; contrôles 2 de la section 5 avant tout envoi |
| Créer le dépôt en public | création manuelle en « Private », vérifiée par l'API avant l'envoi |
| Perte de travail | miroir intégral avant toute réécriture ; la réécriture se fait sur une copie, l'original n'est jamais réécrit |
| Deux dépôts divergent pendant la transition | gel de la branche `claude/jeu-solitaire-octogonal-uarhvf` le jour de la bascule ; la PR n° 16 reste ouverte et annotée « déplacé vers la-recre », sans fusion ni fermeture tant que le propriétaire ne le décide pas |
| Adresse IP du VPS dans l'historique | dépôt privé ; option `git filter-repo --replace-text` pour la masquer dans l'historique |
| Hashes de commits changés | attendu : le registre et les comptes rendus citent des hashes de l'ancien dépôt ; une table de correspondance (`.git/filter-repo/commit-map`) est jointe au nouveau dépôt dans `jeux-qualite/CORRESPONDANCE-COMMITS.txt` |

## 10. Réversibilité

Rien n'est détruit : l'ancien dépôt, sa branche et la PR n° 16 restent tels
quels. Pour revenir en arrière : archiver ou supprimer `la-recre` (sur décision
du propriétaire) et reprendre le travail sur la branche d'origine, inchangée.
Le miroir `sauvegarde-abacus.git` permet de reconstituer l'état exact
d'avant la migration.
