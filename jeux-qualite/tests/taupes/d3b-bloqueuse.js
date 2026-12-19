/* Bloqueuse — correction attaquee (341d4af) : elle tombe si le sol disparait.
 *
 *   node jeux-qualite/tests/taupes/d3b-bloqueuse.js [--avant]
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

function scenario(cfg) {
  var T = window.__taupes, E = T.ETATS;
  B.nu(1);
  B.bloc(0, 60, 480, 10);                               /* dalle de 10 px, surface y=60 */
  if (cfg.fond) B.bloc(0, 60 + 10 + cfg.fond, 480, 10); /* sol du dessous, cfg.fond px plus bas */
  var b = T.placer({ x: 240, y: 60, dir: 1 });
  var donne = T.donner(b, 'bloqueuse');
  var m = T.placer({ x: 200, y: 60, dir: 1 });
  T.pas(60);
  var renvoyee = B.t(m).dir === -1 && B.t(m).x < 240;   /* la marcheuse a fait demi-tour devant elle */
  var fixe = B.t(b).x === 240 && B.t(b).y === 60 && B.t(b).etat === E.BLOQUE;
  T.creuser(230, 60, 21, 10);                           /* on retire la dalle sous ses pieds */
  T.pas(1);
  var apres1 = B.nom(B.t(b).etat);
  T.pas(150);
  var t = B.t(b);
  return { donne: donne, renvoyee: renvoyee, fixe: fixe, apres1: apres1, final: { y: t.y, etat: B.nom(t.etat), vivante: t.vivante } };
}

if (require.main === module) (function () {
  var avant = process.argv.indexOf('--avant') >= 0;
  var R = O.rapport('Bloqueuse' + (avant ? ' — version de reference ' + O.REF_AVANT : ''));
  var nav, page;
  chromium.launch().then(function (n) { nav = n; return O.ouvrir(nav, { avant: avant }); })
  .then(function (p) { page = p; return page.evaluate(scenario, { fond: 30 }); })
  .then(function (r) {
    R.dire(r.donne && r.fixe && r.renvoyee, 'tant que le sol tient : immobile=' + r.fixe + ', renvoie la marcheuse=' + r.renvoyee);
    R.dire(r.apres1 === 'CHUTE' && r.final.vivante && r.final.y === 100 && r.final.etat === 'MARCHE',
      'sol retire, chute de 40 px : etat au pas suivant ' + r.apres1 + ', puis ' + JSON.stringify(r.final) + ' (elle redevient marcheuse)');
    return page.evaluate(scenario, { fond: 70 });
  })
  .then(function (r) {
    R.dire(r.apres1 === 'CHUTE' && !r.final.vivante, 'sol retire, chute de 80 px (mortelle a partir de 64) : ' + r.apres1 + ', puis ' + JSON.stringify(r.final));
    return page.evaluate(scenario, { fond: 0 });
  })
  .then(function (r) {
    R.dire(r.apres1 === 'CHUTE' && !r.final.vivante, 'sol retire, rien dessous : ' + r.apres1 + ', puis ' + JSON.stringify(r.final));
    R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
