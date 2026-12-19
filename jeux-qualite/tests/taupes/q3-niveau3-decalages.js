/* Q3 — Niveau 3 « Au-dessus de l'eau » : une solution qui sauve au moins 10
 * taupes (quota inchange, niveau inchange) et tolere un decalage de +-3 images
 * (3 pas de simulation de 33 ms) sur CHAQUE attribution.
 *
 * Point de depart : la solution a deux bloqueuses de d5b-niveau3-robuste.js
 * (batisseuse relancee trois fois, bloqueuse a droite, bloqueuse a gauche,
 * bombe). Elle est jouee par sa politique, ses gestes (taupe, pas, metier) sont
 * enregistres, puis rejoues a instants fixes :
 *   1. chaque geste decale seul de -3 a +3 pas ;
 *   2. tous les couples de gestes, chacun decale de -3 a +3 (7 x 7 combinaisons) ;
 *   3. N tirages (1000 par defaut, au moins 500) ou TOUS les gestes sont decales
 *      ensemble, chacun tire au hasard dans [-3, +3] (generateur a graine fixe :
 *      le banc rend toujours le meme resultat).
 * Exige : au moins 10 sauvees dans chaque cas, et aucun geste refuse par le jeu.
 * --depart : eprouve la solution de D5 bis telle quelle (bloqueuse de gauche en
 * x=168) ; elle echoue. --chercher : parcourt aussi une grille de reglages et
 * rend la premiere qui tient tout (ou la meilleure).
 *
 *   node jeux-qualite/tests/taupes/q3-niveau3-decalages.js [--tirages=1000] [--depart] [--chercher]
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');
var D5B = require('./d5b-niveau3-robuste.js');
var QUOTA = 10, D = 3;

/* Dans la page : toute l'epreuve de decalages d'un plan, d'un seul tenant. */
function eprouver(cfg) {
  var T = window.__taupes;
  var g = cfg.gestes, D = cfg.D, QUOTA = cfg.QUOTA;
  function rejouer(dec) {
    T.charger(2); T.pause(true);
    var pas = 0, refus = 0;
    var liste = g.map(function (x, k) { return { pas: x.pas + dec[k], n: x.n, metier: x.metier }; });
    while (!T.etat().finie && pas < 9000) {
      for (var i = 0; i < liste.length; i++) if (liste[i].pas === pas) { if (!T.donner(liste[i].n, liste[i].metier)) refus++; }
      T.pas(1); pas++;
    }
    return { s: T.etat().sorties, refus: refus };
  }
  function zeros() { return g.map(function () { return 0; }); }
  var res = { seuls: [], couples: { essais: 0, perdus: [] , pire: 99 }, tirages: { essais: 0, perdus: [], pire: 99 }, pireSeul: 99 };
  /* 1. un geste a la fois */
  for (var k = 0; k < g.length; k++) {
    var ligne = [];
    for (var d = -D; d <= D; d++) {
      var dec = zeros(); dec[k] = d;
      var r = rejouer(dec); ligne.push(r.s + (r.refus ? 'r' : ''));
      if (r.s < QUOTA || r.refus) res.pireSeul = Math.min(res.pireSeul, r.refus ? -1 : r.s);
      else res.pireSeul = Math.min(res.pireSeul, r.s);
    }
    res.seuls.push(ligne);
  }
  /* 2. tous les couples */
  for (var a = 0; a < g.length; a++) for (var b = a + 1; b < g.length; b++) {
    for (var da = -D; da <= D; da++) for (var db = -D; db <= D; db++) {
      if (!da && !db) continue;
      var dec2 = zeros(); dec2[a] = da; dec2[b] = db;
      var r2 = rejouer(dec2); res.couples.essais++;
      res.couples.pire = Math.min(res.couples.pire, r2.s);
      if (r2.s < QUOTA || r2.refus) res.couples.perdus.push({ a: a, da: da, b: b, db: db, s: r2.s, refus: r2.refus });
    }
  }
  /* 3. tirages : tous les gestes decales ensemble (graine fixe) */
  var graine = cfg.graine >>> 0;
  function hasard() { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; }
  for (var n = 0; n < cfg.tirages; n++) {
    var dec3 = g.map(function () { return Math.floor(hasard() * (2 * D + 1)) - D; });
    var r3 = rejouer(dec3); res.tirages.essais++;
    res.tirages.pire = Math.min(res.tirages.pire, r3.s);
    if (r3.s < QUOTA || r3.refus) res.tirages.perdus.push({ dec: dec3, s: r3.s, refus: r3.refus });
  }
  return res;
}

function tientTout(e) {
  var seulsOk = e.seuls.every(function (l) { return l.every(function (v) { return /^\d+$/.test(v) && +v >= QUOTA; }); });
  return seulsOk && e.couples.perdus.length === 0 && e.tirages.perdus.length === 0;
}

(async function () {
  var arg = function (nom, def) { var a = process.argv.filter(function (x) { return x.indexOf('--' + nom + '=') === 0; })[0]; return a ? +a.split('=')[1] : def; };
  var TIRAGES = Math.max(500, arg('tirages', 1000)), chercher = process.argv.indexOf('--chercher') >= 0;
  var R = O.rapport('Q3 niveau 3 : solution tolerant +-' + D + ' pas sur chaque geste');
  var nav = await chromium.launch(), page = await O.ouvrir(nav, {});
  var niv = await page.evaluate(function () { var T = window.__taupes; T.charger(2); return T.etat().niveau; });
  R.note('niveau : ' + niv + ' ; quota ' + QUOTA + ' sur 14 ; ' + TIRAGES + ' tirages');

  var DEPART = { xBat: 255, relances: 3, bloqueuses: true, xD: 236, xG: 168, attente: 0 };
  /* Solution retenue : celle de D5 bis, bloqueuse de gauche visee au milieu de
     sa plage mesuree (152..176), en x=164 et non en x=168. DEPART (x=168) perd
     pour 1 couple sur 1008 et 15 tirages sur 1000 (pire : 8 sauvees) ; l'option
     --depart l'eprouve seul (c'est la ligne d'echec du banc). */
  var candidats = [{ xBat: 255, relances: 3, bloqueuses: true, xD: 236, xG: 164, attente: 0 }];
  if (process.argv.indexOf('--depart') >= 0) candidats = [DEPART];
  if (chercher) {
    for (var xb = 242; xb <= 268; xb += 4) for (var xd = 198; xd <= 254; xd += 8) for (var xg = 152; xg <= 176; xg += 4) for (var at = 0; at <= 100; at += 50)
      candidats.push({ xBat: xb, relances: 3, bloqueuses: true, xD: xd, xG: xg, attente: at });
  }
  var retenu = null, essais = 0, meilleur = null;
  for (var c = 0; c < candidats.length && !retenu; c++) {
    var sol = await page.evaluate(D5B.jouer, candidats[c]);
    if (sol.sorties < QUOTA) continue;
    essais++;
    var e = await page.evaluate(eprouver, { gestes: sol.gestes, D: D, QUOTA: QUOTA, tirages: TIRAGES, graine: 20261211 });
    var perdus = e.couples.perdus.length + e.tirages.perdus.length;
    if (!meilleur || perdus < meilleur.perdus) meilleur = { cfg: candidats[c], sol: sol, e: e, perdus: perdus };
    if (tientTout(e)) retenu = { cfg: candidats[c], sol: sol, e: e };
  }
  var m = retenu || meilleur;
  R.note('reglage ' + (retenu ? 'retenu' : 'le meilleur (aucun ne tient tout)') + ' : ' + JSON.stringify(m.cfg) + ' ; ' + essais + ' plan(s) eprouve(s)');
  R.note('plan : ' + m.sol.sorties + ' sauvees ; ' + m.sol.gestes.map(function (g, k) { return (k + 1) + '. ' + g.metier + ' taupe ' + (g.n + 1) + ' pas ' + g.pas + ' x=' + g.x; }).join(' ; '));
  m.e.seuls.forEach(function (l, k) { R.note('  geste ' + (k + 1) + ' (' + m.sol.gestes[k].metier + ') decale de -3 a +3 : ' + l.join(' ')); });
  R.dire(m.sol.sorties >= QUOTA, 'le plan sauve ' + m.sol.sorties + ' taupes (quota ' + QUOTA + ')');
  R.dire(m.e.seuls.every(function (l) { return l.every(function (v) { return /^\d+$/.test(v) && +v >= QUOTA; }); }),
    'chaque geste decale seul de -3 a +3 pas : quota tenu, aucun refus (' + (m.e.seuls.length * 6) + ' essais)');
  R.dire(m.e.couples.perdus.length === 0, 'tous les couples de gestes decales dans [-3, +3] : ' + m.e.couples.perdus.length + ' perdu(s) sur ' + m.e.couples.essais + ', pire ' + m.e.couples.pire + ' sauvees' +
    (m.e.couples.perdus.length ? ' ; ex. ' + JSON.stringify(m.e.couples.perdus.slice(0, 3)) : ''));
  R.dire(m.e.tirages.perdus.length === 0, TIRAGES + ' tirages, tous les gestes decales ensemble dans [-3, +3] : ' + m.e.tirages.perdus.length + ' perdu(s), pire ' + m.e.tirages.pire + ' sauvees' +
    (m.e.tirages.perdus.length ? ' ; ex. ' + JSON.stringify(m.e.tirages.perdus.slice(0, 3)) : ''));
  R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
  R.fin(nav);
})().catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
