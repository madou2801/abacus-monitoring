/* Q2 — Niveau 1 « Le premier pont » : banquette de 12 px au pied de la rive
 * droite (decision du proprietaire), quota inchange (7 sur 10).
 *
 * La variante V3 mesuree en D4 (RAPPORT.md) ajoute sol(208, 12, 126) : une
 * marche 6 px plus bas que la rive, de x=208 a x=219 ; le vide reel va de 200
 * a 207. Ce banc exige, sur le fichier de travail :
 *   1. fenetre de reussite de la batisseuse seule (strategie B de D4), mesuree
 *      au pixel : au moins 20 px continus (avant : 8 px, 192..199) ;
 *   2. dans cette fenetre, le quota est tenu par cette solution simple ;
 *   3. le pont reste obligatoire : sans metier, 0 sauvee ; avec tous les
 *      metiers sauf la batisseuse (bloqueuses et bombes), 0 sauvee ;
 *   4. le quota et le nombre de taupes n'ont pas change.
 * La meme carte est relevee sur l'ancien terrain (banquette retiree d'une copie
 * en memoire) pour le compte rendu avant / apres.
 *
 *   node jeux-qualite/tests/taupes/q2-niveau1-banquette.js
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');
var D4 = require('./d4-niveau1.js');

/* L'ancien terrain : la banquette reduite a une largeur nulle (rien n'est peint). */
var BANQUETTE = 'sol(208, 12, 126)';
function sansBanquette(h) {
  return h.indexOf(BANQUETTE) < 0 ? h : O.remplacer(h, BANQUETTE, 'sol(208, 0, 126)');
}

/* Dans la page : sans batisseuse, avec bloqueuses et bombes donnees au bord. */
function sansPont() {
  var T = window.__taupes, E = T.ETATS;
  T.charger(0); T.pause(true);
  var pas = 0, donnes = 0, bloq = -1, quand = -1;
  while (!T.etat().finie && pas < 6000) {
    var ts = T.toutes();
    if (bloq < 0) {
      for (var i = 0; i < ts.length; i++) {
        var t = ts[i];
        if (t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x === 196) { if (T.donner(i, 'bloqueuse')) { bloq = i; quand = pas; donnes++; } break; }
      }
    } else if (donnes === 1 && pas >= quand + 200) {
      /* la file retenue, puis liberee a la bombe au bord du fosse */
      if (T.donner(bloq, 'bombe')) donnes++;
    }
    T.pas(1); pas++;
  }
  return { s: T.etat().sorties, donnes: donnes };
}

function carte(page) {
  var c = {}, suite = Promise.resolve();
  for (var X = 61; X <= 199; X++) (function (X) {
    suite = suite.then(function () { return page.evaluate(D4.partie, { X: X, strategie: 'B' }); }).then(function (r) { c[X] = r; });
  })(X);
  return suite.then(function () { return c; });
}

(async function () {
  var R = O.rapport('Q2 niveau 1 : banquette de 12 px');
  var nav = await chromium.launch();

  var vieux = await O.ouvrir(nav, { transformer: sansBanquette });
  var cv = await carte(vieux);
  var fv = D4.fenetres(cv, 7);
  R.note('ancien terrain (sans banquette), batisseuse seule : ' + D4.texteFenetres(fv));
  await vieux.close();

  var page = await O.ouvrir(nav, {});
  var niv = await page.evaluate(function () {
    var T = window.__taupes; T.charger(0); T.pause(true);
    var e = T.etat();
    return { nom: e.niveau, banquette: T.solide(208, 126) && T.solide(219, 126) && !T.solide(207, 126) && !T.solide(213, 125) && !T.solide(220, 119) };
  });
  var c = await carte(page);
  var f = D4.fenetres(c, 7), large = D4.plusLarge(f);
  R.note('terrain actuel, batisseuse seule : ' + D4.texteFenetres(f));
  var ligne = ''; for (var X = 150; X <= 199; X++) ligne += (c[X].s >= 10 ? 'X' : c[X].s);
  R.note('sauvees par X de 150 a 199 (X = 10) : ' + ligne);
  R.dire(niv.banquette, 'la banquette est en place : solide de x=208 a 219 en y=126, vide en x=207 et au-dessus');
  R.dire(large >= 20, 'fenetre de reussite de la batisseuse seule : ' + large + ' px continus (exige : 20 ; avant : ' + D4.plusLarge(fv) + ')');
  var dans = []; f.forEach(function (w) { for (var x = w[0]; x <= w[1]; x++) dans.push(c[x].s); });
  R.dire(dans.length && Math.min.apply(null, dans) >= 7, 'dans la fenetre, la solution simple tient le quota : ' +
    (dans.length ? Math.min.apply(null, dans) + ' a ' + Math.max.apply(null, dans) : '-') + ' sauvees sur 10 (quota 7)');
  var rien = await page.evaluate(D4.partie, {});
  R.dire(rien.s === 0, 'sans aucun metier : ' + rien.s + ' sauvee (le pont reste obligatoire)');
  var sp = await page.evaluate(sansPont);
  R.dire(sp.s === 0, 'sans batisseuse, une bloqueuse au bord puis une bombe sur elle (' + sp.donnes + ' metiers) : ' + sp.s + ' sauvee');
  var q = await page.evaluate(function () { return document.documentElement.innerHTML.indexOf('nombre: 10, aSauver: 7, secondes: 180, cadence: 50') >= 0; });
  R.dire(q, 'niveau 1 : toujours 10 taupes, quota 7, 180 s, cadence 50');
  R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
  R.fin(nav);
})().catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
