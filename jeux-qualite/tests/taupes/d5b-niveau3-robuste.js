/* D5 bis — Niveau 3 : existe-t-il une solution qui tolere l'imprecision d'un
 * joueur ? La solution connue (une batisseuse relancee deux fois) sauve
 * exactement le quota et perd pour un pas de decalage.
 *
 * Idee essayee ici : retenir la file entre deux bloqueuses pendant que le pont
 * se construit, puis la liberer a la bombe.
 *   1. la 1re taupe batit le pont, relancee tant qu'il le faut ;
 *   2. une taupe suivante devient bloqueuse a droite, avant le depart du pont ;
 *   3. une taupe renvoyee vers la gauche devient bloqueuse avant le bord gauche ;
 *   4. le pont fini, une bombe libere la bloqueuse de droite.
 *
 * Le banc cartographie chaque reglage, puis decale chaque geste de la
 * meilleure solution pour mesurer sa marge.
 *
 *   node jeux-qualite/tests/taupes/d5b-niveau3-robuste.js
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');
var QUOTA = 10, TAUPES = 14;

/* Dans la page : joue la politique et rend le resultat et la liste des gestes. */
function jouer(c) {
  var T = window.__taupes, E = T.ETATS;
  T.charger(2); T.pause(true);
  var pas = 0, bat = -1, bd = -1, bg = -1, relances = 0, finPont = -1, bombe = false, gestes = [];
  var donner = function (n, cle) { if (T.donner(n, cle)) { gestes.push({ pas: pas, n: n, metier: cle, x: T.toutes()[n].x }); return true; } return false; };
  while (!T.etat().finie && pas < 9000) {
    var ts = T.toutes(), i, t;
    var bas = function (t) { return t.vivante && t.y > 100 && t.y < 112; };          /* sur la plateforme basse */
    if (bat < 0) { for (i = 0; i < ts.length; i++) { t = ts[i]; if (bas(t) && t.etat === E.MARCHE && t.dir > 0 && t.x >= c.xBat) { if (donner(i, 'batisseuse')) bat = i; break; } } }
    else if (ts[bat].vivante && ts[bat].etat === E.BATIT && ts[bat].briques <= 1 && relances < c.relances) { if (donner(bat, 'batisseuse')) relances++; }
    if (bat >= 0 && finPont < 0 && (!ts[bat].vivante || ts[bat].etat !== E.BATIT) && relances >= c.relances) finPont = pas;
    if (c.bloqueuses && bat >= 0) {
      if (bd < 0) { for (i = 0; i < ts.length; i++) { t = ts[i]; if (i !== bat && bas(t) && t.etat === E.MARCHE && t.dir > 0 && t.x >= c.xD) { if (donner(i, 'bloqueuse')) bd = i; break; } } }
      if (bd >= 0 && bg < 0) { for (i = 0; i < ts.length; i++) { t = ts[i]; if (i !== bat && i !== bd && bas(t) && t.etat === E.MARCHE && t.dir < 0 && t.x <= c.xG) { if (donner(i, 'bloqueuse')) bg = i; break; } } }
      if (bd >= 0 && !bombe && finPont >= 0 && pas >= finPont + c.attente) { if (donner(bd, 'bombe')) bombe = true; }
    }
    T.pas(1); pas++;
  }
  var e = T.etat();
  return { sorties: e.sorties, pas: pas, gestes: gestes, finPont: finPont, temps: e.temps };
}

/* Dans la page : rejoue une liste de gestes (taupe, pas), sans politique. */
function rejouer(liste) {
  var T = window.__taupes;
  T.charger(2); T.pause(true);
  var pas = 0, refus = 0;
  while (!T.etat().finie && pas < 9000) {
    for (var i = 0; i < liste.length; i++) if (liste[i].pas === pas) { if (!T.donner(liste[i].n, liste[i].metier)) refus++; }
    T.pas(1); pas++;
  }
  return { sorties: T.etat().sorties, refus: refus };
}

module.exports = { jouer: jouer, rejouer: rejouer, QUOTA: QUOTA };

if (require.main === module) (async function () {
  var R = O.rapport('D5 bis niveau 3 : recherche d\'une solution robuste');
  var nav = await chromium.launch(), page = await O.ouvrir(nav, {});

  /* temoin : la solution connue */
  var connue = await page.evaluate(jouer, { xBat: 262, relances: 2, bloqueuses: false });
  R.note('solution connue (batisseuse seule, deux relances) : ' + connue.sorties + ' sauvees sur ' + TAUPES + ', quota ' + QUOTA);

  /* 1. combien de relances, et d'ou partir ? */
  var lignes = [];
  for (var rel = 1; rel <= 4; rel++) {
    var serie = [];
    for (var x = 240; x <= 269; x++) serie.push((await page.evaluate(jouer, { xBat: x, relances: rel, bloqueuses: true, xD: 236, xG: 168, attente: 0 })).sorties);
    lignes.push({ rel: rel, serie: serie });
    var ok = serie.map(function (v, k) { return v >= QUOTA ? 240 + k : null; }).filter(function (v) { return v !== null; });
    R.note(rel + ' relance(s), depart du pont de 240 a 269 : ' + serie.join(' ') + (ok.length ? '  → quota atteint de x=' + ok[0] + ' a x=' + ok[ok.length - 1] + ' (' + ok.length + ' positions)' : '  → quota jamais atteint'));
  }
  var meilleur = null;
  lignes.forEach(function (l) { l.serie.forEach(function (v, k) { if (v >= QUOTA) { var larg = l.serie.filter(function (w) { return w >= QUOTA; }).length; if (!meilleur || larg > meilleur.larg || (larg === meilleur.larg && v > meilleur.v)) meilleur = { rel: l.rel, larg: larg, v: v, serie: l.serie }; } }); });
  if (!meilleur) { R.dire(false, 'aucun reglage n\'atteint le quota avec deux bloqueuses'); await nav.close(); return R.fin(); }
  var bons = meilleur.serie.map(function (v, k) { return v >= QUOTA ? 240 + k : null; }).filter(function (v) { return v !== null; });
  var xBat = bons[Math.floor(bons.length / 2)];
  R.note('retenu : ' + meilleur.rel + ' relance(s), depart vise au milieu de la fenetre, x=' + xBat);

  /* 2. ou poser les bloqueuses ? */
  var gD = [], gG = [];
  for (var xd = 190; xd <= 262; xd += 4) gD.push((await page.evaluate(jouer, { xBat: xBat, relances: meilleur.rel, bloqueuses: true, xD: xd, xG: 168, attente: 0 })).sorties);
  R.note('bloqueuse de droite posee de x=190 a x=262 (pas de 4) : ' + gD.join(' '));
  for (var xg = 152; xg <= 200; xg += 4) gG.push((await page.evaluate(jouer, { xBat: xBat, relances: meilleur.rel, bloqueuses: true, xD: 236, xG: xg, attente: 0 })).sorties);
  R.note('bloqueuse de gauche posee de x=152 a x=200 (pas de 4) : ' + gG.join(' '));
  var gA = [];
  for (var at = 0; at <= 400; at += 50) gA.push((await page.evaluate(jouer, { xBat: xBat, relances: meilleur.rel, bloqueuses: true, xD: 236, xG: 168, attente: at })).sorties);
  R.note('bombe allumee de 0 a 400 pas apres la fin du pont (pas de 50) : ' + gA.join(' '));

  /* 3. la solution retenue, et sa marge quand chaque geste est decale */
  var sol = await page.evaluate(jouer, { xBat: xBat, relances: meilleur.rel, bloqueuses: true, xD: 236, xG: 168, attente: 0 });
  R.note('solution retenue : ' + sol.sorties + ' sauvees ; gestes : ' + sol.gestes.map(function (g) { return g.metier + ' taupe ' + (g.n + 1) + ' au pas ' + g.pas + ' (x=' + g.x + ')'; }).join(' ; '));
  var identique = await page.evaluate(rejouer, sol.gestes);
  R.dire(identique.sorties === sol.sorties && identique.refus === 0, 'le rejeu des gestes enregistres donne le meme resultat (' + identique.sorties + ')');
  var DEC = [-12, -6, -3, -1, 1, 3, 6, 12], pires = [], perdus = 0, essais = 0;
  for (var g = 0; g < sol.gestes.length; g++) {
    var res = [];
    for (var d = 0; d < DEC.length; d++) {
      var liste = sol.gestes.map(function (x, k) { return { pas: x.pas + (k === g ? DEC[d] : 0), n: x.n, metier: x.metier }; });
      var r = await page.evaluate(rejouer, liste); res.push(r.sorties); essais++; if (r.sorties < QUOTA) perdus++;
    }
    R.note('  ' + sol.gestes[g].metier + ' (taupe ' + (sol.gestes[g].n + 1) + ') decalee de ' + DEC.join(', ') + ' pas : ' + res.join(' '));
    pires.push(Math.min.apply(null, res));
  }
  var tous = [];
  for (var d2 = 0; d2 < DEC.length; d2++) { var l2 = sol.gestes.map(function (x) { return { pas: x.pas + DEC[d2], n: x.n, metier: x.metier }; }); tous.push((await page.evaluate(rejouer, l2)).sorties); }
  R.note('  tous les gestes decales ensemble de ' + DEC.join(', ') + ' pas : ' + tous.join(' '));
  R.dire(sol.sorties > QUOTA, 'la solution retenue depasse le quota : ' + sol.sorties + ' pour ' + QUOTA);
  R.note('bilan : ' + perdus + ' decalage(s) perdant(s) sur ' + essais + ' ; pire resultat sous decalage : ' + Math.min.apply(null, pires));
  await nav.close();
  R.fin();
})();
