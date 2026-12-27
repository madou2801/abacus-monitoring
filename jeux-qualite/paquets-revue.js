/*
 * Fabrique les paquets à remettre aux relecteurs : un fichier par conversation,
 * qui contient le compte rendu des dernières corrections, le brief, puis les
 * fichiers à relire ensemble (section 1 du brief). Il suffit de joindre ou de coller un paquet dans une conversation
 * neuve.
 *
 *     node jeux-qualite/paquets-revue.js <dossier de sortie>
 *
 * Les paquets sont des copies : on ne les range pas dans le dépôt.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const RACINE = path.join(__dirname, '..');
const sortie = process.argv.slice(2).filter((a) => a.indexOf('--') !== 0)[0];
if (!sortie) { console.error('usage : node jeux-qualite/paquets-revue.js <dossier de sortie>'); process.exit(2); }
fs.mkdirSync(sortie, { recursive: true });

/* Un paquet part chez un tiers : l'adresse du serveur de production n'a pas à
   y figurer. Toute adresse IPv4 autre que la boucle locale est masquée. */
const masquer = (t) => t.replace(/\b(?!127\.0\.0\.1\b)(\d{1,3}\.){3}\d{1,3}\b/g, 'ADRESSE-MASQUEE');
const lire = (f) => masquer(fs.readFileSync(path.join(RACINE, f), 'utf8'));
const brief = lire('jeux-qualite/BRIEF-REVUE-5.md');
/* Le compte rendu de la dernière vague de corrections passe avant le brief :
   c'est lui qui dit ce qu'il faut attaquer maintenant. */
let version = '', versionLongue = '';
try {
  version = execSync('git rev-parse --short HEAD', { cwd: RACINE }).toString().trim();
  versionLongue = execSync('git rev-parse HEAD', { cwd: RACINE }).toString().trim();
} catch (e) {}
/* Les comptes rendus, du plus récent au plus ancien : le premier dit ce qu'il
   faut attaquer maintenant, les suivants donnent le contexte. */
const COMPTES_RENDUS = ['jeux-qualite/COMPTE-RENDU-ARBITRAGES.md', 'jeux-qualite/COMPTE-RENDU-REVUE-6.md'];
const recette = (process.argv.find((a) => a.indexOf('--recette=') === 0) || '').slice(10);
const compteRendu = COMPTES_RENDUS.filter((f) => fs.existsSync(path.join(RACINE, f)))
  .map((f) => lire(f).replace(/COMMIT_EXACT/g, '`' + (versionLongue || 'inconnue') + '`')
    .replace(/RESULTAT_RECETTE/g, recette || 'non renseigné').replace(/\s+$/, '') + '\n\n---\n\n').join('');
/* --seulement=01-serveur,02-bataille : ne fabriquer que ces paquets */
const seulement = (process.argv.find((a) => a.indexOf('--seulement=') === 0) || '').slice(12).split(',').filter(Boolean);

/* Le seul module « bataille » du serveur : de « bataille: { » à l'accolade
   fermante de même retrait. */
function moduleBataille() {
  const lignes = lire('jeux-serveur/serveur.js').split('\n');
  const debut = lignes.findIndex((l) => /^  bataille: \{/.test(l));
  if (debut < 0) throw new Error('module bataille introuvable dans serveur.js');
  let fin = debut + 1;
  while (fin < lignes.length && !/^  \},?\s*$/.test(lignes[fin])) fin++;
  return { texte: lignes.slice(debut, fin + 1).join('\n') + '\n', de: debut + 1, a: fin + 1 };
}

const JEUX = ['solitaire', 'morpion', 'puissance4', 'taupes', 'dames', 'awale', 'mots', 'memory', 'taquin'];
const paquets = [];
paquets.push({ nom: '01-serveur', titre: 'serveur multijoueur', fichiers: ['jeux-serveur/nginx-jeux.conf', 'jeux-serveur/deploy-jeux.sh', 'jeux-serveur/retour-arriere.sh', 'jeux-serveur/serveur.js'] });
paquets.push({ nom: '02-bataille', titre: 'bataille navale', fichiers: ['bataille/sw.js', 'bataille/manifest.webmanifest', 'bataille/index.html'], bataille: true });
JEUX.forEach((j, i) => paquets.push({
  nom: ('0' + (i + 3)).slice(-2) + '-' + j, titre: j,
  fichiers: [j + '/sw.js', j + '/manifest.webmanifest', j + '/index.html']
}));
paquets.push({ nom: '12-accueil', titre: 'page d’accueil', fichiers: ['site/sw.js', 'site/manifest.webmanifest', 'site/index.html'] });

function bloc(nom, texte) {
  if (texte.indexOf('`````') >= 0) throw new Error(nom + ' contient la clôture utilisée par les paquets');
  const nb = texte.split('\n').length - (texte.slice(-1) === '\n' ? 1 : 0);
  return '\n\n---\n\n## FICHIER À RELIRE : `' + nom + '` (' + nb + ' lignes)\n\n`````\n' + texte + (texte.slice(-1) === '\n' ? '' : '\n') + '`````\n';
}

paquets.filter((p) => !seulement.length || seulement.indexOf(p.nom) >= 0).forEach((p) => {
  const noms = p.fichiers.slice();
  let corps = '';
  p.fichiers.forEach((f) => { if (fs.existsSync(path.join(RACINE, f))) corps += bloc(f, lire(f)); else noms.splice(noms.indexOf(f), 1); });
  if (p.bataille) {
    const m = moduleBataille();
    const nom = 'jeux-serveur/serveur.js, module bataille seul (lignes ' + m.de + ' à ' + m.a + ')';
    corps += bloc(nom, m.texte); noms.push(nom);
  }
  const tete = '> **Paquet de revue — ' + p.titre + '.** Version ' + (version || 'inconnue') + ' de la branche.\n'
    + '> Ce document contient ' + (compteRendu ? 'les comptes rendus des dernières corrections (le plus récent d’abord), le brief n° 5' : 'le brief') + ', puis ' + noms.length + ' fichier' + (noms.length > 1 ? 's' : '') + ' à relire :\n'
    + noms.map((n) => '> - `' + n + '`').join('\n') + '\n'
    + (compteRendu
      ? '> Lisez les comptes rendus, puis le brief, avant le code. Cibles prioritaires : la section 3 du premier compte rendu, puis ses écarts (section 2). Répondez selon la section 3 du brief.\n\n'
      : '> Lisez le brief en entier avant le code. Répondez selon la section 3, et aux questions de la section 6 qui portent sur ces fichiers.\n\n');
  const texte = tete + compteRendu + brief.replace(/\s+$/, '') + corps;
  const cible = path.join(sortie, 'revue-' + p.nom + '.md');
  fs.writeFileSync(cible, texte);
  console.log(path.basename(cible) + '  ' + Math.round(Buffer.byteLength(texte) / 1024) + ' Ko');
});
