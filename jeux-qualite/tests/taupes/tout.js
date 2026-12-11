/* Relance tous les bancs des Taupes, l'un apres l'autre (la machine est
 * partagee : pas de parallelisme), et rend un code de sortie non nul si l'un
 * d'eux echoue.   node jeux-qualite/tests/taupes/tout.js
 */
'use strict';
var path = require('path');
var childProcess = require('child_process');
var BANCS = ['d1-perceuse.js', 'd1-perceuse-constantes.js', 'd2-mineuse.js', 'd3-batisseuse.js', 'd3b-bloqueuse.js',
             'd4-niveau1.js', 'd5-decalages.js', 'd5b-niveau3-robuste.js', 'd6-gel.js', 'd7-palette.js', 'nr-interface.js', 'nr-tactile-verdict.js',
             'e4-rotation.js', 'e5-fondu-fermeture.js', 'q2-niveau1-banquette.js', 'q3-niveau3-decalages.js', 'q4-sortie.js'];
var echecs = [];
BANCS.forEach(function (b) {
  var r = childProcess.spawnSync(process.execPath, [path.resolve(__dirname, b)], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  var lignes = (r.stdout || '').trim().split('\n');
  var ko = lignes.filter(function (l) { return /^ECHEC/.test(l); });
  console.log((r.status === 0 ? 'ok    ' : 'ECHEC ') + b + ' — ' + lignes[lignes.length - 1]);
  ko.forEach(function (l) { console.log('      ' + l); });
  if (r.status !== 0) echecs.push(b);
});
console.log(echecs.length ? echecs.length + ' banc(s) en echec : ' + echecs.join(', ') : 'tous les bancs passent (' + BANCS.length + ')');
process.exit(echecs.length ? 1 : 0);
