/* Relance tous les bancs du morpion, l'un apres l'autre.
 *   node jeux-qualite/tests/morpion/tout.js            (environ 3 minutes)
 *   node jeux-qualite/tests/morpion/tout.js --long     (ajoute le tournoi fort 11 x 11 de 60 parties, environ 4 minutes)
 */
'use strict';
var path = require('path');
var spawnSync = require('child_process').spawnSync;
var ici = function (f) { return path.resolve(__dirname, f); };
var LISTE = [
  [ici('f1-bornes.js')],
  [ici('f3-latence.js')],
  [ici('f3-latence.js'), '--navigateur'],
  [ici('tournoi.js'), '--niveau', 'moyen', '--parties', '60', '--graine', '5', '--seuil', '30'],
  [ici('tournoi.js'), '--niveau', 'fort', '--grille', '3', '--parties', '60', '--graine', '5', '--seuil', '50'],
  [ici('f2-antisymetrie.js')],
  [ici('transitions.js')],
  [ici('ligne.js')],
  [ici('revue5.js')],
  [ici('arbitrages.js')],
  [ici('distance.js')]
];
if (process.argv.indexOf('--long') >= 0) LISTE.push([ici('tournoi.js'), '--niveau', 'fort', '--parties', '60', '--graine', '5', '--seuil', '35']);
var ko = 0;
LISTE.forEach(function (cmd) {
  console.log('\n=== node ' + path.relative(process.cwd(), cmd[0]) + ' ' + cmd.slice(1).join(' '));
  var r = spawnSync(process.execPath, cmd, { stdio: 'inherit' });
  if (r.status !== 0) ko++;
});
console.log('\n' + (ko ? 'ECHEC ' + ko + ' banc(s) du morpion en echec' : 'ok    tous les bancs du morpion passent'));
process.exit(ko ? 1 : 0);
