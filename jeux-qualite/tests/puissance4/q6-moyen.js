/* Q6 — Puissance 4 : le niveau « Moyen » doit se placer NETTEMENT entre Facile
 * et Difficile : il bat Facile et perd contre Difficile, chaque fois avec un
 * score d'au moins 75 % pour le plus fort (gain 1, nulle 1/2, perte 0).
 *
 *   node jeux-qualite/tests/puissance4/q6-moyen.js [--parties 100] [--graine 11] [--explorer]
 *
 * Tournoi : chaque ouverture (deux premiers coups tires au hasard) est jouee
 * deux fois, couleurs echangees ; graines fixees, donc rejouable a l'identique.
 * Le tableau donne toujours l'ancien Moyen (commit 7749f73) a cote du Moyen
 * du fichier de travail. --explorer ajoute les reglages candidats essayes pour
 * choisir (profondeur et bruit).
 */
'use strict';
var childProcess = require('child_process');
var o = require('./outils.js');
var partie = require('./tournoi.js').partie;

function option(nom, defaut) {
  var i = process.argv.indexOf('--' + nom);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : defaut;
}
var PARTIES = Number(option('parties', 100));
var GRAINE = Number(option('graine', 11));
var SEUIL = 0.75;

function lire7749() {
  return childProcess.execFileSync('git', ['show', '7749f73:puissance4/index.html'],
    { cwd: o.RACINE, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

/* Un moteur dont le niveau « moyen » peut etre remplace par un reglage d'essai. */
function moteur(html, graine, moyen) {
  var opts = { hasard: o.alea(graine) };
  if (moyen) opts.niveaux = { moyen: moyen };
  return o.moteur(html, opts);
}

/* Score du joueur « fort » contre le « faible », couleurs alternees. */
function duel(fort, faible, graine) {
  var tirage = o.alea(graine);
  var r = { g: 0, n: 0, p: 0, parties: 0 };
  for (var k = 0; k < PARTIES / 2; k++) {
    var ouverture = [(tirage() * 7) | 0, (tirage() * 7) | 0];
    for (var sens = 0; sens < 2; sens++) {
      var fortRouge = sens === 0;
      var res = partie(fortRouge ? fort : faible, fortRouge ? faible : fort, 7, 6, ouverture);
      r.parties++;
      if (res.fin === 3) r.n++;
      else if ((res.fin === 1) === fortRouge) r.g++;
      else r.p++;
    }
  }
  r.score = (r.g + r.n / 2) / r.parties;
  return r;
}

function cellule(r) {
  return (100 * r.score).toFixed(1) + ' % (' + r.g + ' g, ' + r.n + ' n, ' + r.p + ' p)';
}

function mesurer(nom, html, moyen) {
  /* Moyen contre Facile : Moyen est le « fort ». */
  var m1 = moteur(html, GRAINE * 7919 + 1, moyen), f = moteur(html, GRAINE * 104729 + 2, moyen);
  m1.niveau('moyen'); f.niveau('facile');
  var contreFacile = duel(m1, f, GRAINE);
  /* Difficile contre Moyen : Difficile est le « fort ». */
  var m2 = moteur(html, GRAINE * 7919 + 3, moyen), d = moteur(html, GRAINE * 104729 + 4, moyen);
  m2.niveau('moyen'); d.niveau('difficile');
  var contreDifficile = duel(d, m2, GRAINE + 1);
  /* Ancien Moyen contre ce Moyen : l'ancien doit l'emporter, sinon rien n'est adouci. */
  var a = moteur(ANCIEN, GRAINE * 7919 + 5, null), m3 = moteur(html, GRAINE * 104729 + 6, moyen);
  a.niveau('moyen'); m3.niveau('moyen');
  var contreAncien = duel(a, m3, GRAINE + 2);
  return { nom: nom, facile: contreFacile, difficile: contreDifficile, ancien: contreAncien };
}

var ANCIEN = lire7749();
var j = o.journal();
var t0 = Date.now();
var actuel = o.lireActuel(), ancien = ANCIEN;
var lignes = [];
lignes.push(mesurer('ancien Moyen (7749f73)', ancien, null));
var nouveau = mesurer('Moyen du fichier de travail ' + JSON.stringify(o.moteur(actuel).niveaux.moyen), actuel, null);
lignes.push(nouveau);
if (process.argv.indexOf('--explorer') >= 0) {
  [[4, 48], [4, 80], [3, 24], [3, 48], [3, 80], [3, 150], [2, 24], [2, 80]].forEach(function (c) {
    lignes.push(mesurer('essai profondeur ' + c[0] + ', bruit ' + c[1], actuel, { depth: c[0], noise: c[1], budget: 0 }));
  });
}
console.log('      ' + PARTIES + ' parties par paire, graine ' + GRAINE + ' ; score du plus fort attendu de la paire');
console.log('      | Reglage | Moyen contre Facile (score de Moyen) | Difficile contre Moyen (score de Difficile) | ancien Moyen contre ce Moyen (score de l\'ancien) |');
lignes.forEach(function (l) {
  console.log('      | ' + l.nom + ' | ' + cellule(l.facile) + ' | ' + cellule(l.difficile) + ' | ' + cellule(l.ancien) + ' |');
});
j.dire(nouveau.facile.score >= SEUIL, 'Moyen bat Facile nettement : ' + (100 * nouveau.facile.score).toFixed(1) + ' % (seuil 75 %)');
j.dire(nouveau.difficile.score >= SEUIL, 'Difficile bat Moyen nettement : ' + (100 * nouveau.difficile.score).toFixed(1) + ' % (seuil 75 %)');
/* L'ancien contre lui-meme fait 48 a 55 % selon la graine : 60 % ecarte ce bruit. */
j.dire(nouveau.ancien.score >= 0.6, 'Moyen adouci : l\'ancien Moyen le bat, score ' + (100 * nouveau.ancien.score).toFixed(1) + ' % (seuil 60 %)');
j.note(((Date.now() - t0) / 1000).toFixed(0) + ' s');
j.finir('Q6 Moyen adouci');
