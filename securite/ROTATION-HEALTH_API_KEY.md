# Rotation de `HEALTH_API_KEY` — procédure préparée (rien d'exécuté)

Arbitrage D5. Ce document ne contient **aucune valeur de clé**. Il concerne le
service de supervision de MONPERMISCPF.COM, pas La Récré : il reste dans
`abacus-monitoring` et n'est pas copié dans le futur dépôt des jeux.

## 1. Pourquoi la remplacer : exposition confirmée

| Où | Depuis | Constat |
|---|---|---|
| `health-server.js`, valeur par défaut écrite dans le code | `fce6a64`, 15 avril 2026 | clé complète en clair |
| `deploy.sh`, ligne de lancement PM2 | `fce6a64` | clé complète en clair |
| Historique git | `fce6a64`, `6c8b7df` | présente dans deux commits |
| Visibilité du dépôt | — | **`madou2801/abacus-monitoring` est public** : la clé est lisible par n'importe qui depuis avril 2026 |
| Quatre tâches programmées (« Bernays Vague 2 », « Campaign Daily Tracker », « COMEX Weekly Monitor », « VPS Daily Health Check ») | — | clé écrite en clair dans leur consigne |
| Fichiers de La Récré, branche des jeux, 12 paquets de revue envoyés aux IA | — | **absente** (vérifié par recherche de la valeur, sans l'afficher) |

Une clé publiée ne peut pas être « dépubliée » : effacer l'historique ne retire
pas les copies déjà faites. **Seule la révocation la neutralise.**

## 2. Ce qu'elle protège

`health-server.js` (service PM2 `health-aggregator`) exige
`Authorization: Bearer <clé>` sur `/health-report`, exposé par nginx
(`nginx-health.conf`, 10 requêtes/heure). Avec la clé, un tiers peut lire l'état
du VPS rapporté par ce service, et y écrire si le service accepte des envois.
Le contenu exact des rapports est à confirmer.

## 3. Procédure (chaque étape sur GO du propriétaire)

1. **Nouvelle clé générée sur le VPS**, jamais dans une conversation ni un
   dépôt : `umask 077; openssl rand -hex 32 > /root/.secrets/health_api_key`.
2. **Retirer la valeur par défaut du code** (`health-server.js` : refuser de
   démarrer si `HEALTH_API_KEY` manque) et la valeur de `deploy.sh` (lecture
   depuis le fichier de l'étape 1). Commit dans `abacus-monitoring`, sur une
   branche autre que `master`, à relire. **Ne modifie pas `master` sans GO.**
3. **Fenêtre de double clé (option sans coupure)** : le service accepte
   l'ancienne **et** la nouvelle clé pendant la mise à jour des appelants
   (variable `HEALTH_API_KEY_ANCIENNE`, à retirer ensuite).
4. **Mettre à jour les quatre tâches programmées** avec la nouvelle clé (par le
   propriétaire, ou par Claude sur autorisation explicite). Mieux : qu'elles
   lisent la clé depuis un réglage de l'environnement plutôt que de l'écrire
   dans leur consigne.
5. **Retirer l'ancienne clé** du service, redémarrer `health-aggregator`,
   vérifier qu'un appel avec l'ancienne clé reçoit 401 et qu'un appel avec la
   nouvelle reçoit 200.
6. **Rendre le dépôt privé** (décision du propriétaire) : il contient aussi le
   code du CRM et des adresses d'infrastructure.
7. Facultatif : purger la clé de l'historique (`git filter-repo
   --replace-text`). Cela réécrit `master` et exige un `push --force` : risque
   pour Vercel et pour les autres branches. À ne faire qu'après la
   révocation, et seulement si le propriétaire le décide.

## 4. Vérifications

- `git grep` de l'ancienne valeur sur la tête : 0 résultat après l'étape 2.
- Journaux de `health-aggregator` : aucun 401 inattendu venant des quatre
  tâches après l'étape 5.
- Les quatre tâches s'exécutent avec succès à leur prochaine échéance.
