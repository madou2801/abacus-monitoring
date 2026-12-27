/*
 * Paquets de contre-revue ciblés : seulement les fichiers réellement modifiés
 * depuis une version de référence déjà relue, plus le paquet des échecs.
 *
 *     node jeux-qualite/paquets-cibles.js <dossier de sortie> [--depuis=<commit>] [--recette="…"]
 *
 * Chaque paquet porte : le commit exact, le chemin et l'empreinte SHA-256 de
 * chaque fichier, le différentiel depuis la référence, le fichier complet, et
 * le compte rendu (corrections, bancs, résultats, risques résiduels). Les
 * paquets sont des copies : on ne les range pas dans le dépôt.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const RACINE = path.join(__dirname, '..');
const args = process.argv.slice(2);
const sortie = args.filter((a) => a.indexOf('--') !== 0)[0];
const opt = (n, d) => { const a = args.find((x) => x.indexOf('--' + n + '=') === 0); return a ? a.slice(n.length + 3) : d; };
if (!sortie) { console.error('usage : node jeux-qualite/paquets-cibles.js <dossier> [--depuis=<commit>] [--recette="…"]'); process.exit(2); }
const git = (...a) => execFileSync('git', a, { cwd: RACINE, maxBuffer: 64 * 1024 * 1024 }).toString();
const DEPUIS = opt('depuis', '08e550e');
const TETE = git('rev-parse', 'HEAD').trim();
const DEPUIS_LONG = git('rev-parse', DEPUIS).trim();
fs.mkdirSync(sortie, { recursive: true });

/* Un paquet part chez un tiers : l'adresse du serveur de production n'y figure pas. */
const masquer = (t) => t.replace(/\b(?!127\.0\.0\.1\b)(\d{1,3}\.){3}\d{1,3}\b/g, 'ADRESSE-MASQUEE');
const lire = (f) => fs.readFileSync(path.join(RACINE, f));
const sha = (f) => crypto.createHash('sha256').update(lire(f)).digest('hex');
const modifies = new Set(git('diff', '--name-only', DEPUIS_LONG, TETE).split('\n').filter(Boolean));
const existe = (f) => fs.existsSync(path.join(RACINE, f));

const COMPTE_RENDU = 'jeux-qualite/COMPTE-RENDU-REVUE-7.md';
const recette = opt('recette', 'non renseigné');
const compteRendu = existe(COMPTE_RENDU)
  ? masquer(lire(COMPTE_RENDU).toString()).replace(/COMMIT_EXACT/g, '`' + TETE + '`').replace(/RESULTAT_RECETTE/g, recette)
  : '';

/* Groupes : un paquet par conversation. Les bancs sont joints pour que le
   relecteur voie ce qui est réellement contrôlé. */
const GROUPES = [
  { nom: '01-serveur', titre: 'serveur multijoueur (arbitrages D1, D2, D4)', motifs: [/^jeux-serveur\/(serveur\.js|deploy-jeux\.sh|retour-arriere\.sh|nginx-jeux\.conf)$/, /^jeux-qualite\/tests\/serveur\/.*\.js$/] },
  { nom: '02-bataille', titre: 'bataille navale', motifs: [/^bataille\/(index\.html|sw\.js)$/, /^jeux-qualite\/tests\/bataille\/.*\.js$/] },
  { nom: '03-morpion', titre: 'morpion', motifs: [/^morpion\/(index\.html|sw\.js)$/, /^jeux-qualite\/tests\/morpion\/(?!tournoi).*\.js$/] },
  { nom: '04-puissance4', titre: 'Puissance 4', motifs: [/^puissance4\/(index\.html|sw\.js)$/, /^jeux-qualite\/tests\/puissance4\/(?!tournoi).*\.js$/] },
  { nom: '05-domaines', titre: 'domaines, nginx et isolation sur le VPS', motifs: [/^jeux-serveur\/domaines\//] },
  { nom: '06-taquin', titre: 'taquin (banc des styles)', motifs: [/^jeux-qualite\/tests\/taquin\/.*\.js$/, /^taquin\//] },
  { nom: '08-outils', titre: 'outillage des bancs (jeu à distance, lanceur de recette)', motifs: [/^jeux-qualite\/tests\/outils\/.*\.js$/, /^jeux-qualite\/tests\/tout\.js$/] }
];
/* Le paquet des échecs est toujours fabriqué, fichiers modifiés ou non. */
const ECHECS = { nom: '07-echecs', titre: 'échecs — revue indépendante du moteur', toujours: true,
  fichiers: ['jeux-qualite/tests/echecs/RAPPORT.md', 'echecs/index.html', 'echecs/sw.js', 'echecs/manifest.webmanifest']
    .concat(fs.readdirSync(path.join(RACINE, 'jeux-qualite/tests/echecs')).filter((f) => /\.js$/.test(f)).map((f) => 'jeux-qualite/tests/echecs/' + f)) };

function bloc(titre, texte, langue) {
  if (texte.indexOf('`````') >= 0) throw new Error(titre + ' contient la clôture des paquets');
  return '\n\n---\n\n## ' + titre + '\n\n`````' + (langue || '') + '\n' + texte + (texte.slice(-1) === '\n' ? '' : '\n') + '`````\n';
}

const paquets = GROUPES.map((g) => ({ nom: g.nom, titre: g.titre, fichiers: [...modifies].filter((f) => existe(f) && g.motifs.some((m) => m.test(f))).sort() }))
  .filter((p) => p.fichiers.length).concat([ECHECS]);

paquets.forEach((p) => {
  const fichiers = p.fichiers.filter(existe);
  let corps = '';
  fichiers.forEach((f) => {
    const nouveau = !git('ls-tree', '--name-only', DEPUIS_LONG, '--', f).trim();
    if (modifies.has(f) && !nouveau && !/\.md$/.test(f)) corps += bloc('DIFFÉRENTIEL : `' + f + '` (`' + DEPUIS + '` → `' + TETE.slice(0, 7) + '`)', masquer(git('diff', DEPUIS_LONG, TETE, '--', f)), 'diff');
    corps += bloc('FICHIER COMPLET : `' + f + '`' + (nouveau ? ' (nouveau)' : modifies.has(f) ? '' : ' (inchangé depuis la référence)'), masquer(lire(f).toString()));
  });
  const tete = '> **Paquet de contre-revue — ' + p.titre + '.**\n'
    + '> Commit exact : `' + TETE + '` (branche `claude/jeu-solitaire-octogonal-uarhvf`). Référence déjà relue : `' + DEPUIS_LONG + '`.\n'
    + '> Rien n\'est déployé : ce n\'est pas une validation de production.\n>\n'
    + '> | Fichier | SHA-256 | État |\n> |---|---|---|\n'
    + fichiers.map((f) => '> | `' + f + '` | `' + sha(f) + '` | ' + (modifies.has(f) ? 'modifié' : 'inchangé') + ' |').join('\n') + '\n\n';
  const texte = tete + (compteRendu ? compteRendu.replace(/\s+$/, '') + '\n' : '') + corps;
  const cible = path.join(sortie, 'contre-revue-' + p.nom + '.md');
  fs.writeFileSync(cible, texte);
  console.log(path.basename(cible) + '  ' + fichiers.length + ' fichiers, ' + Math.round(Buffer.byteLength(texte) / 1024) + ' Ko');
});
