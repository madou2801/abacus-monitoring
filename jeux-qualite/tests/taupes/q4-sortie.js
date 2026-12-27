/* Q4 — Comportement de la sortie fixe par un banc (decision : conserve).
 *
 * La sortie sauve toute taupe vivante dont les pieds entrent dans le
 * rectangle x de s.x-9 a s.x+9, y de s.y-4 a s.y+12 (dansLaSortie), quel que
 * soit son etat. Le proprietaire garde ce comportement ; ce banc le fige pour
 * qu'un changement futur se voie :
 *   1. une taupe qui marche dans un tunnel creuse sous la sortie (sol du
 *      tunnel a s.y+12) est sauvee ;
 *   2. un tunnel un pixel plus bas (sol a s.y+13) passe dessous sans la sauver
 *      (limite actuelle, relevee) ;
 *   3. une taupe en chute qui traverse la zone (puits sans fond sous la
 *      sortie) est sauvee pendant sa chute ;
 *   4. une taupe en chute qui tombe a cote de la zone (x = s.x+10) ne l'est pas.
 *
 *   node jeux-qualite/tests/taupes/q4-sortie.js
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

/* Dans la page : niveau 1, terrier ferme, une situation, 400 pas au plus. */
function cas(c) {
  var T = window.__taupes, E = T.ETATS;
  T.charger(0); T.pause(true); T.fermerTerrier();
  var s = { x: 436, y: 120 };
  var etats = {};
  if (c.tunnel !== undefined) {
    /* tunnel de 10 px de haut, de x=380 jusqu'au mur droit, sol en y = c.tunnel */
    T.creuser(380, c.tunnel - 10, 100, 10);
    var n = T.placer({ x: 384, y: c.tunnel, dir: 1 });
  } else {
    /* puits sans fond sous la colonne c.x, taupe lachee 40 px au-dessus */
    T.creuser(c.x - 6, 0, 13, 200);
    n = T.placer({ x: c.x, y: 60, dir: 1, etat: E.CHUTE });
  }
  var pas = 0, ymin = 999, ymax = -1, xs = [];
  while (pas < 400) {
    var t = T.toutes()[n];
    if (!t.vivante) break;
    etats[B.nom(t.etat)] = 1;
    T.pas(1); pas++;
  }
  t = T.toutes()[n];
  return { sauvee: t.sauvee, vivante: t.vivante, x: t.x, y: t.y, pas: pas, etats: Object.keys(etats), sorties: T.etat().sorties };
}

(async function () {
  var R = O.rapport('Q4 sortie : tunnel dessous et chute au travers');
  var nav = await chromium.launch(), page = await O.ouvrir(nav, {});
  var sortie = await page.evaluate(function () {
    var T = window.__taupes; T.charger(0);
    /* la sortie du niveau 1, lue dans le source (436, 120) */
    return document.documentElement.innerHTML.indexOf("sortie: { x: 436, y: 120 }") >= 0;
  });
  R.dire(sortie, 'niveau 1 : sortie en (436, 120)');
  var a = await page.evaluate(cas, { tunnel: 132 });
  R.dire(a.sauvee && a.sorties === 1 && a.etats.join() === 'MARCHE', 'tunnel sous la sortie, sol en y=132 (s.y+12), en marchant : sauvee=' + a.sauvee +
    ' en x=' + a.x + ' apres ' + a.pas + ' pas, etats ' + a.etats.join('/'));
  var b = await page.evaluate(cas, { tunnel: 133 });
  R.dire(!b.sauvee && b.sorties === 0, 'tunnel un pixel plus bas, sol en y=133 : sauvee=' + b.sauvee + ' (passe dessous ; fin en x=' + b.x + ', vivante=' + b.vivante + ')');
  var c = await page.evaluate(cas, { x: 436 });
  R.dire(c.sauvee && c.sorties === 1 && c.etats.indexOf('CHUTE') >= 0 && c.etats.indexOf('MARCHE') < 0,
    'chute dans un puits sans fond au travers de la sortie : sauvee=' + c.sauvee + ' en y=' + c.y + ', etats ' + c.etats.join('/'));
  var d = await page.evaluate(cas, { x: 446 });
  R.dire(!d.sauvee && !d.vivante, 'chute a cote de la zone (x=446, s.x+10) : sauvee=' + d.sauvee + ', vivante=' + d.vivante);
  R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
  /* Temoin : le banc voit bien un changement de regle. Sur une copie en memoire
     ou seule une taupe qui marche au niveau de la sortie est sauvee, les cas
     1 et 3 doivent basculer. */
  var regle = 't.x >= s.x - 9 && t.x <= s.x + 9 && t.y >= s.y - 4 && t.y <= s.y + 12';
  var copie = await O.ouvrir(nav, { transformer: function (h) { return O.remplacer(h, regle, 't.etat === MARCHE && t.x >= s.x - 9 && t.x <= s.x + 9 && t.y >= s.y - 4 && t.y <= s.y + 4'); } });
  var a2 = await copie.evaluate(cas, { tunnel: 132 }), c2 = await copie.evaluate(cas, { x: 436 });
  R.dire(!a2.sauvee && !c2.sauvee, 'temoin : avec une sortie qui ne sauve qu\'au niveau du sol, le banc voit le changement (tunnel sauvee=' + a2.sauvee + ', chute sauvee=' + c2.sauvee + ')');
  R.fin(nav);
})().catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
