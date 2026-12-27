/* D1 (suite) — Les constantes 9 et 14 de la sonde de la perceuse.
 *
 * Question : peuvent-elles etre derivees de la geometrie ? On rejoue la meme
 * matrice sur des COPIES en memoire ou seules les deux bornes de la sonde
 * changent (le fichier n'est pas modifie), et on regarde ce que chaque borne
 * commande reellement :
 *   - la borne basse : la premiere colonne que le foret n'a PAS videe. Le foret
 *     vide 10 colonnes (x a x+9) puis la taupe avance de 1 : la derniere colonne
 *     videe est donc en +8, la premiere a sonder en +9 = LARGEUR_FORET - AVANCE ;
 *   - la borne haute : la portee. Elle fixe la distance maximale a laquelle on
 *     peut donner le metier (borne haute + 1) et le vide franchi entre deux
 *     parois (borne haute - borne basse).
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');
var P = require('./d1-perceuse.js');

var SONDE = 'for (var xx = 9; xx <= 14; xx++) {';

function mesurer(nav, bas, haut) {
  var page;
  return O.ouvrir(nav, { transformer: function (html) {
    return O.remplacer(html, SONDE, 'for (var xx = ' + bas + '; xx <= ' + haut + '; xx++) {');
  } }).then(function (p) {
    page = p;
    var m = { bas: bas, haut: haut, percees: {}, reste: {} };
    var suite = Promise.resolve();
    [1, 5, 46, 100].forEach(function (e) {
      [1, -1].forEach(function (dir) {
        suite = suite.then(function () {
          return page.evaluate(P.scenario, { parois: [P.paroi(e, dir)], dir: dir, depart: 240 - 30 * dir, donneA: 240 - 3 * dir, suite: 0 });
        }).then(function (r) { m.percees[e + (dir > 0 ? 'd' : 'g')] = r.murRestant === 0; m.reste[e + (dir > 0 ? 'd' : 'g')] = r.murRestant; });
      });
    });
    /* distance maximale de depart, paroi de 5 px */
    m.departMax = 0;
    for (var d = 1; d <= 40; d++) (function (d) {
      suite = suite.then(function () {
        return page.evaluate(P.scenario, { parois: [P.paroi(5, 1)], dir: 1, depart: 180, donneA: 240 - d, suite: 0 });
      }).then(function (r) { if (r.murRestant === 0 && m.departMax === d - 1) m.departMax = d; });
    })(d);
    /* vide maximal franchi entre une paroi de 20 px et la suivante */
    m.videMax = 0;
    for (var g = 1; g <= 30; g++) (function (g) {
      suite = suite.then(function () {
        return page.evaluate(P.scenario, { parois: [P.paroi(20, 1), { x: 260 + g, l: 5 }], dir: 1, depart: 210, donneA: 237, suite: 0 });
      }).then(function (r) { if (r.murRestant === 0 && m.videMax === g - 1) m.videMax = g; });
    })(g);
    return suite.then(function () { return page.close(); }).then(function () { return m; });
  });
}

(function () {
  var R = O.rapport('D1 constantes de la sonde (copies en memoire)');
  var nav;
  var essais = [[1, 8], [8, 14], [9, 14], [10, 14], [9, 9], [9, 11], [9, 20]];
  var mesures = [];
  chromium.launch().then(function (n) { nav = n; })
  .then(function () {
    return essais.reduce(function (suite, e) {
      return suite.then(function () { return mesurer(nav, e[0], e[1]); }).then(function (m) { mesures.push(m); });
    }, Promise.resolve());
  })
  .then(function () {
    var par = {};
    R.note('sonde     | parois percees (1,5,46,100 px ; d=droite g=gauche)        | depart max | vide max');
    mesures.forEach(function (m) {
      par[m.bas + '-' + m.haut] = m;
      var cles = Object.keys(m.percees);
      R.note((m.bas + ' a ' + m.haut + '      ').slice(0, 9) + ' | ' +
        cles.map(function (k) { return k + ':' + (m.percees[k] ? 'oui' : 'NON(' + m.reste[k] + ')'); }).join(' ') +
        ' | ' + m.departMax + ' px | ' + m.videMax + ' px');
    });
    var toutes = function (m) { return Object.keys(m.percees).every(function (k) { return m.percees[k]; }); };
    R.dire(!par['1-8'].percees['46d'] && !par['1-8'].percees['100d'] && !par['1-8'].percees['46g'] && !par['1-8'].percees['100g'],
      'sonde 1 a 8 (ancienne) : les parois de 46 et 100 px ne sont pas percees — le defaut d\'origine est reproduit');
    R.dire(toutes(par['9-14']), 'sonde 9 a 14 (actuelle) : les huit parois sont percees');
    R.dire(toutes(par['8-14']) && par['8-14'].departMax === par['9-14'].departMax && par['8-14'].videMax === par['9-14'].videMax,
      'sonde 8 a 14 : resultat identique a 9 a 14 — la colonne +8 est toujours vide, la sonder ne sert a rien');
    R.dire(!toutes(par['10-14']),
      'sonde 10 a 14 : au moins une paroi garde sa derniere colonne — 9 est bien la borne basse exacte (LARGEUR_FORET 10 - AVANCE 1)');
    R.dire(par['9-14'].departMax === 15 && par['9-14'].videMax === 5 && par['9-9'].departMax === 10 && par['9-9'].videMax === 0 &&
           par['9-11'].departMax === 12 && par['9-11'].videMax === 2 && par['9-20'].departMax === 21 && par['9-20'].videMax === 11,
      'borne haute h : depart max = h + 1, vide franchi = h - 9 (mesure pour h = 9, 11, 14, 20 : ' +
      [par['9-9'], par['9-11'], par['9-14'], par['9-20']].map(function (m) { return m.departMax + '/' + m.videMax; }).join(', ') + ')');
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
