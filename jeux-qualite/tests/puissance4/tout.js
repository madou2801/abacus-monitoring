/* Relance tous les bancs du Puissance 4, l'un apres l'autre.
 *   node jeux-qualite/tests/puissance4/tout.js            (environ 4 minutes)
 *   node jeux-qualite/tests/puissance4/tout.js --long     (ajoute le tournoi expert, environ 12 minutes de plus)
 */
'use strict';
var path = require('path');
var spawnSync = require('child_process').spawnSync;
var ici = function (f) { return path.resolve(__dirname, f); };
var LISTE = [
  [ici('f1-bornes.js')],
  [ici('tournoi.js'), '--niveau', 'moyen', '--parties', '60', '--graine', '3', '--seuil', '60', '--moyen-ancien'],
  [ici('q6-moyen.js')],
  [ici('tournoi.js'), '--niveau', 'difficile', '--parties', '60', '--graine', '3', '--seuil', '60'],
  [ici('f2-antisymetrie.js')],
  [ici('transitions.js')],
  [ici('ligne.js')],
  [ici('revue5.js')],
  [ici('arbitrages.js')],
  [ici('distance.js')]
];
if (process.argv.indexOf('--long') >= 0) LISTE.push([ici('tournoi.js'), '--niveau', 'expert', '--parties', '60', '--graine', '3', '--seuil', '60']);
var ko = 0;
LISTE.forEach(function (cmd) {
  console.log('\n=== node ' + path.relative(process.cwd(), cmd[0]) + ' ' + cmd.slice(1).join(' '));
  var r = spawnSync(process.execPath, cmd, { stdio: 'inherit' });
  if (r.status !== 0) ko++;
});
console.log('\n' + (ko ? 'ECHEC ' + ko + ' banc(s) du Puissance 4 en echec' : 'ok    tous les bancs du Puissance 4 passent'));
process.exit(ko ? 1 : 0);
