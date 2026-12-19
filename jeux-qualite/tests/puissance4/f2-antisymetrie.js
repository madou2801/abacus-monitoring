/* F2 — Ecart d'antisymetrie de l'evaluation du Puissance 4, mesure sur un corpus.
 *
 * Pour chaque position, E(croix) + E(rond) vaudrait 0 si l'evaluation etait
 * antisymetrique. Ce banc MESURE ; il n'asserte que sa propre coherence
 * (l'ecart est nul sur le plateau vide). Voir le rapport pour la decision.
 *
 *   node jeux-qualite/tests/puissance4/f2-antisymetrie.js
 */
'use strict';
var o = require('./outils.js');
var J = o.journal();
var m = o.moteur(o.lireActuel()), tirage = o.alea(77);
[[7, 6, 2, 34, 300], [6, 5, 2, 24, 200], [8, 7, 2, 46, 200]].forEach(function (c) {
  var ecarts = [], relatifs = [], deuxNegatifs = 0, n = 0;
  while (n < c[4]) {
    var coups = o.positionAuHasard(m, c[0], c[1], c[2] + ((tirage() * (c[3] - c[2] + 1)) | 0), tirage);
    if (!coups) continue;
    n++;
    var a = m.evaluer(1), b = m.evaluer(2), e = Math.abs(a + b);
    ecarts.push(e);
    relatifs.push(e / Math.max(1, Math.abs(a), Math.abs(b)));
    if (a < 0 && b < 0) deuxNegatifs++;
  }
  var nonNuls = ecarts.filter(function (x) { return x > 1e-9; }).length;
  J.note(c[0] + 'x' + c[1] + ' : ' + n + ' positions ; |E(1)+E(2)| non nul sur ' + nonNuls + ' ; mediane ' + o.mediane(ecarts).toFixed(2) +
    ', p95 ' + o.centile(ecarts, 95).toFixed(2) + ', maximum ' + Math.max.apply(null, ecarts).toFixed(2) +
    ' ; rapporte a la plus grande des deux notes : mediane ' + (100 * o.mediane(relatifs)).toFixed(1) + ' %, maximum ' + (100 * Math.max.apply(null, relatifs)).toFixed(1) +
    ' % ; positions jugees mauvaises pour LES DEUX camps : ' + deuxNegatifs);
});
m.nouvelle(7, 6);
J.dire(m.evaluer(1) + m.evaluer(2) === 0, 'F2 plateau vide : ecart nul (controle du banc)');
J.finir('F2 mesure puissance 4');
