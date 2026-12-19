/* F1 — Le tirage « parmi les meilleurs » du morpion porte-t-il sur des notes exactes ?
 *
 * On compare l'ensemble des coups que chooseMove peut rendre (balayage du
 * tirage) a celui d'un minimax de reference SANS elagage alpha-beta, ecrit
 * ici. La reference garde le meme arbre que le jeu : memes regles de fin, et,
 * en 11 x 11, la meme selection des douze meilleures cases par noeud — c'est
 * un choix d'arbre, pas un elagage alpha-beta.
 *
 *   node jeux-qualite/tests/morpion/f1-bornes.js [--avant]
 */
'use strict';
var o = require('./outils.js');
var J = o.journal();
var AVEC_AVANT = process.argv.indexOf('--avant') >= 0;

function valeurRef(m, profondeur, moi) {
  var N = m.taille(), cases = m.cases(), coups = m.candidats(), i;
  if (!coups.length) return 0;
  for (i = 0; i < coups.length; i++) {
    cases[coups[i]] = moi;
    var g = m.ligne(coups[i]);
    cases[coups[i]] = 0;
    if (g) return m.GAIN - (50 - profondeur);
  }
  if (profondeur === 0) return m.evaluer(moi);
  if (N > 5 && coups.length > 12) {
    var notes = coups.map(function (c) { cases[c] = moi; var v = m.evaluer(moi); cases[c] = 0; return { i: c, v: v }; });
    notes.sort(function (a, b) { return b.v - a.v; });
    coups = notes.slice(0, 12).map(function (x) { return x.i; });
  }
  var meilleur = -Infinity;
  for (i = 0; i < coups.length; i++) {
    cases[coups[i]] = moi;
    var v2 = -valeurRef(m, profondeur - 1, 3 - moi);
    cases[coups[i]] = 0;
    if (v2 > meilleur) meilleur = v2;
  }
  return meilleur;
}

function meilleursRef(m, profondeur, moi) {
  var cases = m.cases(), coups = m.candidats(), notes = [], top = -Infinity, k;
  for (k = 0; k < coups.length; k++) {
    cases[coups[k]] = moi;
    notes.push(-valeurRef(m, profondeur - 1, 3 - moi));
    cases[coups[k]] = 0;
    if (notes[k] > top) top = notes[k];
  }
  var bons = [];
  for (k = 0; k < coups.length; k++) if (notes[k] === top) bons.push(coups[k]);
  return bons.sort(function (a, b) { return a - b; });
}

/* Hors niveau facile, le seul appel a Math.random est le tirage final. */
function meilleursJeu(m, tirage, moi, pas) {
  var vus = {};
  for (var k = 0; k < pas; k++) { tirage.valeur = (k + 0.5) / pas; vus[m.choisir(moi)] = true; }
  return Object.keys(vus).map(Number).sort(function (a, b) { return a - b; });
}

function corpus(n, align, nombre, graine, mini, maxi) {
  var tirage = o.alea(graine), m = o.moteur(o.lireActuel()), liste = [], garde = 0;
  while (liste.length < nombre && garde++ < nombre * 60) {
    var coups = o.positionAuHasard(m, n, align, mini + ((tirage() * (maxi - mini + 1)) | 0), tirage);
    if (!coups) continue;
    var moi = o.auTrait(coups), cand = m.candidats(), direct = false, cases = m.cases();
    for (var i = 0; i < cand.length && !direct; i++) {
      cases[cand[i]] = moi; if (m.ligne(cand[i])) direct = true;
      cases[cand[i]] = 3 - moi; if (m.ligne(cand[i])) direct = true;
      cases[cand[i]] = 0;
    }
    if (!direct && cand.length >= 2) liste.push(coups);
  }
  return liste;
}

function comparer(html, n, align, niveau, profondeur, positions, pas) {
  var tirage = { valeur: 0 };
  var m = o.moteur(html, { hasard: function () { return tirage.valeur; } });
  m.niveau(niveau);
  /* Le budget de temps, s'il existe, ne doit pas interrompre la passe mesuree. */
  m.regler('budget', 0);
  var ecarts = 0, exemple = null;
  positions.forEach(function (coups) {
    var moi = o.auTrait(coups);
    o.rejouer(m, n, align, coups);
    var ref = meilleursRef(m, profondeur, moi), jeu = meilleursJeu(m, tirage, moi, pas);
    /* Le balayage couvre toute liste de « pas » coups au plus : au-dela, on ne
       verifie que l'inclusion (tout coup tirable est un meilleur coup). */
    var faux = ref.length <= pas ? ref.join(',') !== jeu.join(',')
      : jeu.some(function (c) { return ref.indexOf(c) < 0; });
    if (faux) { ecarts++; if (!exemple) exemple = coups.join(',') + ' jeu=[' + jeu + '] ref=[' + ref + ']'; }
  });
  return { ecarts: ecarts, n: positions.length, exemple: exemple };
}

/* taille, alignement, niveau, profondeur du niveau, positions, coups mini, maxi, pas du balayage */
var CAS = [
  [3, 3, 'moyen', 3, 60, 0, 5, 18, '3x3 moyen (prof. 3)'],
  [3, 3, 'fort', 9, 60, 0, 5, 18, '3x3 fort (prof. 9)'],
  [11, 5, 'moyen', 1, 40, 2, 30, 16, '11x11 moyen (prof. 1)'],
  [11, 5, 'fort', 3, 12, 2, 30, 16, '11x11 fort (prof. 3)']
];
var actuel = o.lireActuel(), avant = AVEC_AVANT ? o.lireAvant() : null, t0 = Date.now();
CAS.forEach(function (c, rang) {
  var positions = corpus(c[0], c[1], c[4], 500 + rang, c[5], c[6]);
  if (avant) {
    var a = comparer(avant, c[0], c[1], c[2], c[3], positions, c[7]);
    J.note('avant   ' + c[8] + ' : ' + a.ecarts + ' ecart(s) sur ' + a.n + (a.exemple ? ' ; ex. ' + a.exemple : ''));
  }
  var r = comparer(actuel, c[0], c[1], c[2], c[3], positions, c[7]);
  J.dire(r.ecarts === 0, 'F1 morpion ' + c[8] + ' : ' + (r.n - r.ecarts) + '/' + r.n + ' ensembles identiques a la reference sans elagage' +
    (r.exemple ? ' ; ex. ' + r.exemple : ''));
});
J.note('duree ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
J.finir('F1 morpion');
