/* F1 — Bornes alpha-beta a la racine du Puissance 4.
 *
 * Constat : a la racine, les colonnes examinees apres la premiere l'etaient
 * avec une fenetre resserree ; elles revenaient avec une simple BORNE
 * superieure, que le tirage « parmi les meilleurs » prenait pour une note
 * exacte. Un coup en realite bien plus mauvais pouvait donc etre tire.
 *
 * Ce banc compare, position par position, l'ensemble des coups parmi lesquels
 * le jeu tire au hasard a celui que donne un minimax de reference SANS aucun
 * elagage, ecrit ici, qui partage seulement les primitives du moteur
 * (poser, retirer, evaluer). Les deux ensembles doivent coincider.
 *
 *   node jeux-qualite/tests/puissance4/f1-bornes.js            (actuel, asserte)
 *   node jeux-qualite/tests/puissance4/f1-bornes.js --avant    (ajoute l'ancienne version, pour constat)
 */
'use strict';
var o = require('./outils.js');
var J = o.journal();
var AVEC_AVANT = process.argv.indexOf('--avant') >= 0;
var RAPIDE = process.argv.indexOf('--rapide') >= 0;

/* Minimax de reference : memes regles de fin que le moteur, aucun elagage. */
function valeurRef(m, profondeur, moi) {
  var cols = m.colonnes();
  if (!cols.length) return 0;
  for (var i = 0; i < cols.length; i++) if (m.gagnerait(cols[i], moi)) return m.GAIN - (100 - profondeur);
  if (profondeur === 0) return m.evaluer(moi);
  var meilleur = -Infinity;
  for (var j = 0; j < cols.length; j++) {
    m.poser(cols[j], moi);
    var v = -valeurRef(m, profondeur - 1, 3 - moi);
    m.retirer(cols[j]);
    if (v > meilleur) meilleur = v;
  }
  return meilleur;
}

function meilleursRef(m, profondeur, bruit, moi) {
  var cols = m.colonnes(), notes = [];
  for (var k = 0; k < cols.length; k++) {
    m.poser(cols[k], moi);
    notes.push(-valeurRef(m, profondeur - 1, 3 - moi));
    m.retirer(cols[k]);
  }
  var top = Math.max.apply(null, notes);
  var bons = [];
  for (k = 0; k < cols.length; k++) if (notes[k] >= top - bruit) bons.push(cols[k]);
  return { bons: bons.sort(function (a, b) { return a - b; }), notes: notes, cols: cols, top: top };
}

/* Ensemble des coups que chooseMove peut rendre : on balaie le tirage. Le seul
   appel a Math.random, hors niveau facile, est le tirage final dans la liste. */
function meilleursJeu(m, tirage, moi) {
  var vus = {}, N = 16;      /* pas de 1/16 : toute liste de 8 coups au plus est couverte */
  for (var k = 0; k < N; k++) {
    tirage.valeur = (k + 0.5) / N;
    vus[m.choisir(moi)] = true;
  }
  return Object.keys(vus).map(Number).sort(function (a, b) { return a - b; });
}

function fabriquer(html, profondeur, bruit) {
  var tirage = { valeur: 0 };
  var m = o.moteur(html, {
    hasard: function () { return tirage.valeur; },
    niveaux: { essai: { depth: profondeur, noise: bruit, budget: 0 } }
  });
  m.niveau('essai');
  return { m: m, tirage: tirage };
}

/* Corpus : positions tirees au hasard, sans gain ni parade immediats (dans ces
   deux cas chooseMove repond avant toute recherche). */
function corpus(w, h, nombre, graine) {
  var tirage = o.alea(graine), m = o.moteur(o.lireActuel()), liste = [];
  var garde = 0;
  while (liste.length < nombre && garde++ < nombre * 40) {
    var n = 2 + ((tirage() * (w * h - 12)) | 0);
    var coups = o.positionAuHasard(m, w, h, n, tirage);
    if (!coups) continue;
    var moi = o.auTrait(coups), cols = m.colonnes(), direct = false;
    for (var i = 0; i < cols.length; i++) if (m.gagnerait(cols[i], moi) || m.gagnerait(cols[i], 3 - moi)) direct = true;
    if (direct || cols.length < 2) continue;
    liste.push(coups);
  }
  return liste;
}

function comparer(nom, html, w, h, positions, profondeur, bruit) {
  var f = fabriquer(html, profondeur, bruit);
  var ecarts = 0, pires = 0, exemple = null, perteMax = 0;
  for (var i = 0; i < positions.length; i++) {
    var coups = positions[i], moi = o.auTrait(coups);
    o.rejouer(f.m, w, h, coups);
    var ref = meilleursRef(f.m, profondeur, bruit, moi);
    var jeu = meilleursJeu(f.m, f.tirage, moi);
    if (jeu.join(',') !== ref.bons.join(',')) {
      ecarts++;
      /* Pire coup que le jeu peut tirer, mesure par sa vraie note. */
      var perte = 0;
      for (var k = 0; k < jeu.length; k++) {
        var note = ref.notes[ref.cols.indexOf(jeu[k])];
        if (ref.top - note > perte) perte = ref.top - note;
      }
      if (perte > bruit) pires++;
      if (perte > perteMax) { perteMax = perte; exemple = { coups: coups.join(''), jeu: jeu, ref: ref.bons, perte: perte }; }
    }
  }
  return { nom: nom, ecarts: ecarts, horsBruit: pires, perteMax: perteMax, exemple: exemple, n: positions.length };
}

var CAS = [
  /* largeur, hauteur, profondeur, bruit, nombre de positions, libelle */
  [7, 6, 4, 24, 120, 'moyen (prof. 4, bruit 24)'],
  [7, 6, 6, 6, 80, 'difficile (prof. 6, bruit 6)'],
  [7, 6, 5, 0, 80, 'expert, passe de profondeur 5 (bruit 0)'],
  [7, 6, 6, 0, 80, 'expert, passe de profondeur 6 (bruit 0)'],
  [7, 6, 7, 0, 30, 'expert, passe de profondeur 7 (bruit 0)'],
  [6, 5, 6, 6, 60, 'grille 6x5, difficile'],
  [6, 5, 7, 0, 40, 'grille 6x5, profondeur 7, bruit 0'],
  [8, 7, 4, 24, 60, 'grille 8x7, moyen'],
  [8, 7, 6, 0, 30, 'grille 8x7, profondeur 6, bruit 0']
];
if (RAPIDE) CAS = CAS.map(function (c) {
  var p = Math.min(c[2], 5);
  return [c[0], c[1], p, c[3], Math.min(c[4], 25), c[5] + (p !== c[2] ? ' [ramene a la profondeur ' + p + ']' : '')];
});

var actuel = o.lireActuel(), avant = AVEC_AVANT ? o.lireAvant() : null;
var t0 = Date.now();
CAS.forEach(function (c, rang) {
  var positions = corpus(c[0], c[1], c[4], 1000 + rang);
  if (avant) {
    var a = comparer('avant', avant, c[0], c[1], positions, c[2], c[3]);
    J.note('avant   ' + c[5] + ' : ' + a.ecarts + ' position(s) sur ' + a.n + ' ou l\'ensemble differe de la reference, dont ' +
      a.horsBruit + ' ou un coup tirable perd plus que le bruit (perte max ' + a.perteMax + ')' +
      (a.exemple ? ' ; ex. coups ' + a.exemple.coups + ' jeu=[' + a.exemple.jeu + '] ref=[' + a.exemple.ref + ']' : ''));
  }
  var n = comparer('actuel', actuel, c[0], c[1], positions, c[2], c[3]);
  J.dire(n.ecarts === 0, 'F1 ' + c[5] + ' : ' + (n.n - n.ecarts) + '/' + n.n + ' ensembles identiques a la reference sans elagage' +
    (n.exemple ? ' ; ex. coups ' + n.exemple.coups + ' jeu=[' + n.exemple.jeu + '] ref=[' + n.exemple.ref + '] perte ' + n.exemple.perte : ''));
});
J.note('duree ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
J.finir('F1 puissance 4');
