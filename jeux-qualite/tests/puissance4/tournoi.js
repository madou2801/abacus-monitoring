/* Tournoi entre deux versions de l'IA du Puissance 4.
 *
 *   node jeux-qualite/tests/puissance4/tournoi.js [--a avant] [--b actuel]
 *        [--niveau moyen|difficile|expert] [--parties 60] [--grille 7x6]
 *        [--graine 1] [--budget 900] [--seuil 0] [--moyen-ancien]
 *
 * Versions : « avant » (commit de reference), « actuel » (fichier de travail),
 * « actuel+eval-avant » (recherche actuelle, evaluation d'avant : isole F1 de
 * F2), « avant+racine-actuelle » n'existe pas — ou un chemin de fichier HTML.
 *
 * Protocole : chaque ouverture (deux premiers coups tires au hasard) est jouee
 * deux fois, couleurs echangees. Le score de B compte 1 par gain, 1/2 par
 * nulle. Avec --seuil S (en %), le code de sortie est non nul si le score de B
 * est sous S : --seuil 0 (defaut) ne fait que mesurer.
 */
'use strict';
var fs = require('fs');
var o = require('./outils.js');

function option(nom, defaut) {
  var i = process.argv.indexOf('--' + nom);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : defaut;
}

function charger(spec, graine, niveaux) {
  var opts = { hasard: o.alea(graine), niveaux: niveaux };
  if (spec === 'avant') return o.moteur(o.lireAvant(), opts);
  if (spec === 'actuel') return o.moteur(o.lireActuel(), opts);
  if (spec === 'actuel+eval-avant') {
    var ancienne = o.texteFonction(o.entre(o.scriptPrincipal(o.lireAvant()),
      '/* ---------------- Moteur ---------------- */', '/* ---------------- Rendu ---------------- */'), 'evaluate');
    opts.retouche = function (corps) {
      var nouvelle = o.texteFonction(corps, 'evaluate');
      return corps.replace(nouvelle, ancienne);
    };
    return o.moteur(o.lireActuel(), opts);
  }
  return o.moteur(fs.readFileSync(spec, 'utf8'), opts);
}

function partie(rouge, jaune, w, h, ouverture) {
  var joueurs = [null, rouge, jaune], coups = [];
  rouge.nouvelle(w, h); jaune.nouvelle(w, h);
  function poser(c, p) {
    var r = rouge.poser(c, p); jaune.poser(c, p); coups.push(c);
    return rouge.ligne(r, c) ? p : (rouge.pleine() ? 3 : 0);
  }
  var p = 1, fin = 0, i;
  for (i = 0; i < ouverture.length && !fin; i++) { fin = poser(ouverture[i], p); p = 3 - p; }
  while (!fin) {
    var c = joueurs[p].choisir(p);
    if (c < 0 || !rouge.jouable(c)) throw new Error('coup illegal ' + c + ' apres ' + coups.join(''));
    fin = poser(c, p);
    p = 3 - p;
  }
  return { fin: fin, coups: coups.length };
}

function tournoi(cfg) {
  var niveaux = cfg.budget ? { expert: { depth: 8, noise: 0, budget: cfg.budget } } : null;
  /* --moyen-ancien : les deux moteurs jouent le Moyen d'avant l'arbitrage Q6
     (profondeur 4, bruit 24). Le tournoi « actuel contre avant » mesure la
     correction de la recherche (F1) a reglage egal ; le Moyen adouci, lui,
     est mesure par q6-moyen.js. */
  if (cfg.moyenAncien) { niveaux = niveaux || {}; niveaux.moyen = { depth: 4, noise: 24, budget: 0 }; }
  var A = charger(cfg.a, cfg.graine * 7919 + 1, niveaux), B = charger(cfg.b, cfg.graine * 104729 + 2, niveaux);
  A.niveau(cfg.niveau); B.niveau(cfg.niveau);
  var tirage = o.alea(cfg.graine);
  var dims = cfg.grille.split('x').map(Number), w = dims[0], h = dims[1];
  var res = { gB: 0, nul: 0, gA: 0, n: 0, coups: 0, bRouge: 0, bJaune: 0, nRouge: 0, nJaune: 0 };
  for (var k = 0; k < cfg.parties / 2; k++) {
    var ouverture = [(tirage() * w) | 0, (tirage() * w) | 0];
    for (var sens = 0; sens < 2; sens++) {
      var bEstRouge = sens === 0;
      var r = partie(bEstRouge ? B : A, bEstRouge ? A : B, w, h, ouverture);
      var pourB = r.fin === 3 ? 0.5 : ((r.fin === 1) === bEstRouge ? 1 : 0);
      res.n++; res.coups += r.coups;
      if (pourB === 1) res.gB++; else if (pourB === 0.5) res.nul++; else res.gA++;
      if (bEstRouge) { res.bRouge += pourB; res.nRouge++; } else { res.bJaune += pourB; res.nJaune++; }
    }
  }
  return res;
}

function resume(cfg, res) {
  var score = (res.gB + res.nul / 2) / res.n;
  /* Ecart-type du score par partie (gain 1, nulle 1/2, perte 0). */
  var v = (res.gB * Math.pow(1 - score, 2) + res.nul * Math.pow(0.5 - score, 2) + res.gA * Math.pow(score, 2)) / res.n;
  var e = 1.96 * Math.sqrt(v / res.n);
  return cfg.niveau + ' ' + cfg.grille + ' : B=' + cfg.b + ' contre A=' + cfg.a + ' — ' + res.n + ' parties, B gagne ' + res.gB +
    ', nulles ' + res.nul + ', A gagne ' + res.gA + ' ; score de B ' + (100 * score).toFixed(1) + ' % (IC 95 % ± ' +
    (100 * e).toFixed(1) + ') ; B en rouge ' + res.bRouge + '/' + res.nRouge + ', en jaune ' + res.bJaune + '/' + res.nJaune +
    ' ; ' + (res.coups / res.n).toFixed(1) + ' coups par partie';
}

if (require.main === module) {
  var cfg = {
    a: option('a', 'avant'), b: option('b', 'actuel'), niveau: option('niveau', 'moyen'),
    parties: Number(option('parties', 60)), grille: option('grille', '7x6'),
    graine: Number(option('graine', 1)), budget: Number(option('budget', 0)), seuil: Number(option('seuil', 0)),
    moyenAncien: process.argv.indexOf('--moyen-ancien') >= 0
  };
  var t0 = Date.now();
  var res = tournoi(cfg);
  var score = 100 * (res.gB + res.nul / 2) / res.n;
  var ok = score >= cfg.seuil;
  console.log((ok ? 'ok    ' : 'ECHEC ') + resume(cfg, res) + ' ; ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  process.exit(ok ? 0 : 1);
}

module.exports = { tournoi: tournoi, resume: resume, charger: charger, partie: partie };
