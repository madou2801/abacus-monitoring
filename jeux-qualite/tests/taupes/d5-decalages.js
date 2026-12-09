/* D5 — Robustesse des solutions enregistrees (niveaux 2 et 3 ; le niveau 1 est
 * rejoue aussi, comme non-regression).
 *
 * 1. On joue chaque solution par sa politique (les memes conditions que le banc
 *    d'origine faisabilite2.js) et on ENREGISTRE les attributions : pas de
 *    simulation, rang de naissance de la taupe, metier.
 * 2. On rejoue l'enregistrement seul, sans politique : meme resultat attendu.
 * 3. On decale chaque attribution, une a la fois puis toutes ensemble, de
 *    -6, -3, -1, +1, +3, +6 pas, et on note le resultat.
 * L'enregistrement et les resultats sont ecrits dans d5-enregistrement.json.
 *
 * Le code de sortie ne porte que sur ce qui est exige : chaque solution atteint
 * son quota et son rejeu est identique. La tenue aux decalages est un CONSTAT
 * (lignes « constat ») ; avec --strict, un decalage qui fait perdre un niveau
 * devient un ECHEC.
 *
 *   node jeux-qualite/tests/taupes/d5-decalages.js [--avant] [--strict]
 */
'use strict';
var fs = require('fs');
var path = require('path');
var chromium = require('playwright').chromium;
var O = require('./outils.js');

var QUOTAS = [7, 9, 10];
var DECALAGES = [-6, -3, -1, 1, 3, 6];

/* Dans la page : joue par politique et rend la liste des attributions. */
function enregistrer(idx) {
  var T = window.__taupes, E = T.ETATS;
  T.charger(idx); T.pause(true);
  var liste = [], pas = 0, etape = 0, bat = -1, bloc = -1, segments = 0;
  var donner = function (n, cle) { if (T.donner(n, cle)) { liste.push({ pas: pas, n: n, metier: cle }); return true; } return false; };
  while (!T.etat().finie && pas < 9000) {
    var ts = T.toutes(), i, t;
    if (idx === 0) {
      if (etape === 0) { for (i = 0; i < ts.length; i++) { t = ts[i]; if (t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x >= 194 && t.x <= 198) { if (donner(i, 'batisseuse')) { bat = i; etape = 1; } break; } } }
      else if (etape === 1) { for (i = 0; i < ts.length; i++) { t = ts[i]; if (t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x >= 146 && t.x <= 152) { if (donner(i, 'bloqueuse')) { bloc = i; etape = 2; } break; } } }
      else if (etape === 2 && ts[bat].etat !== E.BATIT) { if (donner(bloc, 'bombe')) etape = 3; }
    } else if (idx === 1) {
      if (etape === 0) { for (i = 0; i < ts.length; i++) { t = ts[i]; if (t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x >= 224 && t.x <= 228) { if (donner(i, 'perceuse')) etape = 1; break; } } }
    } else {
      if (etape === 0) { for (i = 0; i < ts.length; i++) { t = ts[i]; if (t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x >= 262 && t.x <= 268 && t.y > 100) { if (donner(i, 'batisseuse')) { bat = i; segments = 1; etape = 1; } break; } } }
      else if (segments < 3 && ts[bat].vivante && ts[bat].etat === E.BATIT && ts[bat].briques <= 1) { if (donner(bat, 'batisseuse')) segments++; }
    }
    T.pas(1); pas++;
  }
  var e = T.etat();
  return { liste: liste, sorties: e.sorties, pas: pas, temps: e.temps, stock: e.stock };
}

/* Dans la page : rejoue une liste d'attributions, sans politique. */
function rejouer(cfg) {
  var T = window.__taupes;
  T.charger(cfg.idx); T.pause(true);
  var pas = 0, refus = [];
  var liste = cfg.liste.slice().sort(function (a, b) { return a.pas - b.pas; });
  while (!T.etat().finie && pas < 9000) {
    for (var i = 0; i < liste.length; i++) if (liste[i].pas === pas) {
      if (!T.donner(liste[i].n, liste[i].metier)) refus.push(liste[i].metier + '@' + pas + ' : ' + document.getElementById('annonce').textContent);
    }
    T.pas(1); pas++;
  }
  var e = T.etat();
  return { sorties: e.sorties, pas: pas, refus: refus, stock: e.stock };
}

if (require.main === module) (function () {
  var avant = process.argv.indexOf('--avant') >= 0, strict = process.argv.indexOf('--strict') >= 0;
  var R = O.rapport('D5 solutions enregistrees et decalages' + (avant ? ' — version de reference ' + O.REF_AVANT : ''));
  var nav, page, journal = { reference: O.REF_AVANT, niveaux: [] };
  chromium.launch().then(function (n) { nav = n; return O.ouvrir(nav, { avant: avant }); })
  .then(function (p) { page = p; })
  .then(function () {
    return [0, 1, 2].reduce(function (suite, idx) {
      var enr, bloc = { niveau: idx + 1, quota: QUOTAS[idx], decalages: [] };
      return suite.then(function () { return page.evaluate(enregistrer, idx); })
      .then(function (r) {
        enr = r; bloc.attributions = r.liste; bloc.sorties = r.sorties; bloc.pas = r.pas; bloc.stockFinal = r.stock;
        R.titre('niveau ' + (idx + 1) + (idx === 0 ? ' (non-regression)' : ''));
        R.dire(r.sorties >= QUOTAS[idx], 'solution jouee : ' + r.sorties + ' sauvees (quota ' + QUOTAS[idx] + '), ' + r.pas + ' pas, attributions ' +
          r.liste.map(function (a) { return a.metier + ' a la taupe ' + (a.n + 1) + ' au pas ' + a.pas; }).join(' ; '));
        R.note('stock final : ' + JSON.stringify(r.stock));
        return page.evaluate(rejouer, { idx: idx, liste: r.liste });
      })
      .then(function (r) {
        R.dire(r.sorties === enr.sorties && r.pas === enr.pas && r.refus.length === 0,
          'rejeu de l\'enregistrement seul : ' + r.sorties + ' sauvees en ' + r.pas + ' pas (identique=' + (r.sorties === enr.sorties && r.pas === enr.pas) + ')');
        var cas = [];
        enr.liste.forEach(function (a, i) { DECALAGES.forEach(function (d) { cas.push({ qui: i, d: d }); }); });
        DECALAGES.forEach(function (d) { cas.push({ qui: -1, d: d }); });
        return cas.reduce(function (s, c) {
          return s.then(function () {
            var liste = enr.liste.map(function (a, i) { return { pas: a.pas + ((c.qui === -1 || c.qui === i) ? c.d : 0), n: a.n, metier: a.metier }; });
            return page.evaluate(rejouer, { idx: idx, liste: liste });
          }).then(function (r) { bloc.decalages.push({ attribution: c.qui === -1 ? 'toutes' : c.qui + 1, decalage: c.d, sorties: r.sorties, reussi: r.sorties >= QUOTAS[idx], refus: r.refus }); });
        }, Promise.resolve());
      })
      .then(function () {
        var noms = enr.liste.map(function (a, i) { return (i + 1) + '. ' + a.metier + ' (taupe ' + (a.n + 1) + ', pas ' + a.pas + ')'; }).concat(['toutes ensemble']);
        noms.forEach(function (nom, k) {
          var cle = k === enr.liste.length ? 'toutes' : k + 1;
          var l = bloc.decalages.filter(function (x) { return x.attribution === cle; });
          var tient = l.every(function (x) { return x.reussi; });
          var texte = nom + ' : ' + l.map(function (x) { return (x.decalage > 0 ? '+' : '') + x.decalage + '→' + x.sorties + (x.refus.length ? '(refus)' : ''); }).join('  ');
          var perdus = l.filter(function (x) { return !x.reussi; }).map(function (x) { return (x.decalage > 0 ? '+' : '') + x.decalage; });
          texte = 'constat — ' + texte + (tient ? '  — tient' : '  — PERDU pour ' + perdus.join(', '));
          if (strict && idx > 0) R.dire(tient, texte); else R.note(texte);
        });
        journal.niveaux.push(bloc);
      });
    }, Promise.resolve());
  })
  .then(function () {
    if (!avant) {
      fs.writeFileSync(path.resolve(__dirname, 'd5-enregistrement.json'), JSON.stringify(journal, null, 1) + '\n');
      R.note('enregistrement ecrit : jeux-qualite/tests/taupes/d5-enregistrement.json');
    }
    R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
