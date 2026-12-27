/* Tournoi entre deux versions de l'IA du morpion.
 *
 *   node jeux-qualite/tests/morpion/tournoi.js [--a avant] [--b actuel] [--niveau fort|moyen]
 *        [--grille 11|3] [--parties 60] [--graine 1] [--budget-b ms] [--seuil 0]
 *
 * Versions : « avant » (commit de reference), « actuel », « actuel+eval-avant »
 * (recherche actuelle, evaluation d'avant), ou un chemin de fichier HTML.
 * Chaque ouverture (deux premiers coups au hasard pres du centre) est jouee
 * deux fois, signes echanges. --budget-b remplace le budget de temps de B
 * (0 = sans budget), pour mesurer ce que coute un budget qui mord.
 */
'use strict';
var fs = require('fs');
var o = require('./outils.js');

function option(nom, defaut) { var i = process.argv.indexOf('--' + nom); return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : defaut; }

function charger(spec, graine) {
  var opts = { hasard: o.alea(graine) };
  if (spec === 'avant') return o.moteur(o.lireAvant(), opts);
  if (spec === 'actuel') return o.moteur(o.lireActuel(), opts);
  if (spec === 'actuel+eval-avant') {
    var vieux = o.entre(o.scriptPrincipal(o.lireAvant()), '/* ---------------- Moteur ---------------- */', '/* ---------------- Rendu ---------------- */');
    var ancienne = o.texteFonction(vieux, 'evaluate');
    opts.retouche = function (corps) { return corps.replace(o.texteFonction(corps, 'evaluate'), ancienne); };
    return o.moteur(o.lireActuel(), opts);
  }
  return o.moteur(fs.readFileSync(spec, 'utf8'), opts);
}

function partie(croix, rond, n, align, ouverture, stats) {
  var joueurs = [null, croix, rond], nb = 0, p = 1, fin = 0;
  croix.nouvelle(n, align); rond.nouvelle(n, align);
  function poser(i) {
    croix.poser(i, p); rond.poser(i, p); nb++;
    if (croix.ligne(i)) return p;
    return croix.libres().length ? 0 : 3;
  }
  for (var k = 0; k < ouverture.length && !fin; k++) { fin = poser(ouverture[k]); p = 3 - p; }
  while (!fin) {
    var t = Date.now();
    var i = joueurs[p].choisir(p);
    var d = Date.now() - t;
    if (i < 0 || croix.cases()[i]) throw new Error('coup illegal ' + i);
    var s = stats[joueurs[p] === stats.B ? 'b' : 'a'];
    s.ms.push(d);
    var dr = joueurs[p].derniere();
    if (dr && dr.visee) { s.passes++; if (dr.profondeur < dr.visee) s.coupees++; }
    fin = poser(i);
    p = 3 - p;
  }
  return { fin: fin, coups: nb };
}

function tournoi(cfg) {
  var A = charger(cfg.a, cfg.graine * 7919 + 1), B = charger(cfg.b, cfg.graine * 104729 + 2);
  A.niveau(cfg.niveau); B.niveau(cfg.niveau);
  if (cfg.budgetB !== null) B.regler('budget', cfg.budgetB);
  var n = Number(cfg.grille), align = n === 3 ? 3 : 5, tirage = o.alea(cfg.graine);
  var stats = { B: B, a: { ms: [], passes: 0, coupees: 0 }, b: { ms: [], passes: 0, coupees: 0 } };
  var res = { gB: 0, nul: 0, gA: 0, n: 0, coups: 0, bCroix: 0, bRond: 0, nCroix: 0, nRond: 0, stats: stats };
  for (var k = 0; k < cfg.parties / 2; k++) {
    var ouverture;
    if (n === 3) ouverture = [(tirage() * 9) | 0];
    else {
      var c = Math.floor(n / 2), premier = (c - 1 + ((tirage() * 3) | 0)) * n + (c - 1 + ((tirage() * 3) | 0));
      A.nouvelle(n, align); A.poser(premier, 1);
      var cand = A.candidats();
      ouverture = [premier, cand[(tirage() * cand.length) | 0]];
    }
    for (var sens = 0; sens < 2; sens++) {
      var bCroix = sens === 0;
      var r = partie(bCroix ? B : A, bCroix ? A : B, n, align, ouverture, stats);
      var pourB = r.fin === 3 ? 0.5 : ((r.fin === 1) === bCroix ? 1 : 0);
      res.n++; res.coups += r.coups;
      if (pourB === 1) res.gB++; else if (pourB === 0.5) res.nul++; else res.gA++;
      if (bCroix) { res.bCroix += pourB; res.nCroix++; } else { res.bRond += pourB; res.nRond++; }
    }
  }
  return res;
}

function resume(cfg, res) {
  var score = (res.gB + res.nul / 2) / res.n;
  var v = (res.gB * Math.pow(1 - score, 2) + res.nul * Math.pow(0.5 - score, 2) + res.gA * Math.pow(score, 2)) / res.n;
  var e = 1.96 * Math.sqrt(v / res.n), s = res.stats;
  var temps = function (x) { return x.ms.length ? 'mediane ' + o.mediane(x.ms) + ' ms, p95 ' + o.centile(x.ms, 95) + ' ms, max ' + Math.max.apply(null, x.ms) + ' ms' : '-'; };
  return cfg.niveau + ' ' + cfg.grille + 'x' + cfg.grille + ' : B=' + cfg.b + (cfg.budgetB !== null ? ' (budget ' + cfg.budgetB + ' ms)' : '') + ' contre A=' + cfg.a +
    ' — ' + res.n + ' parties, B gagne ' + res.gB + ', nulles ' + res.nul + ', A gagne ' + res.gA + ' ; score de B ' + (100 * score).toFixed(1) +
    ' % (IC 95 % ± ' + (100 * e).toFixed(1) + ') ; B en croix ' + res.bCroix + '/' + res.nCroix + ', en rond ' + res.bRond + '/' + res.nRond +
    ' ; ' + (res.coups / res.n).toFixed(1) + ' coups par partie ; temps par coup A : ' + temps(s.a) + ' ; B : ' + temps(s.b) +
    ' ; passes de B coupees par le budget : ' + s.b.coupees + '/' + s.b.passes;
}

if (require.main === module) {
  var bb = option('budget-b', null);
  var cfg = { a: option('a', 'avant'), b: option('b', 'actuel'), niveau: option('niveau', 'fort'), grille: option('grille', '11'),
    parties: Number(option('parties', 60)), graine: Number(option('graine', 1)), budgetB: bb === null ? null : Number(bb), seuil: Number(option('seuil', 0)) };
  var t0 = Date.now(), res = tournoi(cfg), score = 100 * (res.gB + res.nul / 2) / res.n, ok = score >= cfg.seuil;
  console.log((ok ? 'ok    ' : 'ECHEC ') + resume(cfg, res) + ' ; ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  process.exit(ok ? 0 : 1);
}
module.exports = { tournoi: tournoi, resume: resume };
