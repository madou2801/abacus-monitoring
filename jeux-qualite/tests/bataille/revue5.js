/*
 * Bataille navale — relance tous les bancs de la revue 5, l'un après l'autre
 * (pas de parallélisme : ils partagent le serveur et des ports), et rend un
 * code de sortie non nul si l'un d'eux échoue.
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5.js
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT (3860 par défaut ;
 * le lanceur tout.js fournit le sien). Ports pris en plus par les bancs :
 *   3912  serveur propre à revue5-b2.js (JEUX_ESSAI_PORT_PROPRE pour en changer)
 *   3916, 3917, 3918  relais TCP de revue5-l4.js, revue5-l3.js, revue5-l1.js
 *         (premier argument de chacun de ces bancs pour en changer)
 * Durée : trois minutes environ. Ces bancs ouvrent une quinzaine de salons ;
 * ils rendent leur place en fin de banc, mais un serveur qui a déjà servi
 * longtemps peut atteindre son plafond de salons par réseau (60 par défaut).
 */
'use strict';
var path = require('path');
var childProcess = require('child_process');
var BANCS = ['revue5-b1.js', 'revue5-b2.js', 'revue5-b3.js', 'revue5-b4.js', 'revue5-b5.js', 'revue5-b6.js',
             'revue5-l1.js', 'revue5-l2.js', 'revue5-l3.js', 'revue5-l4.js', 'revue5-l5.js', 'revue5-l6.js',
             'revue5-l7.js', 'revue5-l8.js', 'revue5-ecrans.js'];
var echecs = [], controles = 0;
BANCS.forEach(function (b) {
  var r = childProcess.spawnSync(process.execPath, [path.resolve(__dirname, b)], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  var lignes = (r.stdout || '').trim().split('\n');
  var ko = lignes.filter(function (l) { return /^ECHEC/.test(l); });
  var ok = lignes.filter(function (l) { return /^ok /.test(l); }).length;
  controles += ok;
  console.log((r.status === 0 ? 'ok    ' : 'ECHEC ') + b + ' — ' + ok + ' contrôles, ' + lignes[lignes.length - 1]);
  ko.forEach(function (l) { console.log('      ' + l); });
  if (r.status !== 0) echecs.push(b);
});
console.log(echecs.length ? echecs.length + ' banc(s) en echec : ' + echecs.join(', ')
  : 'tous les bancs passent (' + BANCS.length + ' bancs, ' + controles + ' contrôles)');
process.exit(echecs.length ? 1 : 0);
