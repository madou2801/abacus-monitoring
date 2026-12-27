/* D4 — Niveau 1 « Le premier pont » : cartographie de la fenetre de reussite.
 *
 * Pour chaque position X (au pixel) ou la batisseuse recoit son metier, on joue
 * la partie entiere et on compte les taupes sauvees (quota : 7 sur 10).
 * Strategies :
 *   A  solution connue : batisseuse en X, bloqueuse sur la suivante vers x=146..152,
 *      bombe sur la bloqueuse une fois le pont fini ;
 *   B  batisseuse seule en X, rien d'autre ;
 *   C  batisseuse en X, relancee une fois (2e metier) quand ses 12 marches sont posees.
 * Puis les memes cartes sur des COPIES en memoire du niveau retouche (le fichier
 * n'est pas modifie).
 *
 *   node jeux-qualite/tests/taupes/d4-niveau1.js
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

/* Execute dans la page : une partie complete du niveau 1. */
function partie(cfg) {
  var T = window.__taupes, E = T.ETATS;
  T.charger(0); T.pause(true);
  var bat = -1, bloc = -1, bombe = false, relances = 0, pas = 0, premiere = -1;
  while (!T.etat().finie && pas < 6000) {
    var ts = T.toutes(), i, t;
    if (bat < 0 && cfg.X !== undefined) {
      var rang = cfg.rang || 0;
      t = ts[rang];
      if (t && t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x === cfg.X) { if (T.donner(rang, 'batisseuse')) bat = rang; }
    } else if (bat >= 0) {
      /* rattrapage : premier pont rate, on redonne le metier a la premiere
         marcheuse suivante qui passe en x = cfg.rattrapage */
      if (cfg.rattrapage && relances < 1) {
        for (i = 0; i < ts.length; i++) {
          t = ts[i];
          if (i !== bat && t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x === cfg.rattrapage && t.y === 120) { if (T.donner(i, 'batisseuse')) relances++; break; }
        }
      }
      if (cfg.strategie === 'C' && relances < 1 && ts[bat].etat === E.BATIT && ts[bat].briques === 0) {
        if (T.donner(bat, 'batisseuse')) relances++;
      }
      if (cfg.strategie === 'A') {
        if (bloc < 0) {
          for (i = 0; i < ts.length; i++) {
            t = ts[i];
            if (i !== bat && t.vivante && t.etat === E.MARCHE && t.dir > 0 && t.x >= 146 && t.x <= 152) { if (T.donner(i, 'bloqueuse')) bloc = i; break; }
          }
        } else if (!bombe && ts[bat].etat !== E.BATIT) {
          if (T.donner(bloc, 'bombe')) bombe = true;
        }
      }
    }
    T.pas(1); pas++;
    if (premiere < 0 && T.etat().sorties > 0) premiere = pas;
  }
  var e = T.etat();
  return { s: e.sorties, pas: pas, premiere: premiere, donne: bat >= 0, temps: e.temps };
}

/* Fenetres : suites de X consecutifs ou le quota est atteint. */
function fenetres(carte, quota) {
  var f = [], debut = null, xs = Object.keys(carte).map(Number).sort(function (a, b) { return a - b; });
  xs.forEach(function (x, i) {
    var bon = carte[x].s >= quota;
    if (bon && debut === null) debut = x;
    if (debut !== null && (!bon || i === xs.length - 1)) { var fin = bon ? x : xs[i - 1]; f.push([debut, fin]); debut = null; }
  });
  return f;
}
function texteFenetres(f) {
  if (!f.length) return 'aucune';
  return f.map(function (w) { var l = w[1] - w[0] + 1; return w[0] + '..' + w[1] + ' (' + l + ' px, ' + Math.round(l * 1000 / 30) + ' ms)'; }).join(', ');
}
function plusLarge(f) { return f.reduce(function (m, w) { return Math.max(m, w[1] - w[0] + 1); }, 0); }

function cartographier(page, strategie, x0, x1) {
  var carte = {}, suite = Promise.resolve();
  for (var X = x0; X <= x1; X++) (function (X) {
    suite = suite.then(function () { return page.evaluate(partie, { X: X, strategie: strategie }); }).then(function (r) { carte[X] = r; });
  })(X);
  return suite.then(function () { return carte; });
}
function ligne(carte, x0, x1) {
  var s = ''; for (var X = x0; X <= x1; X++) s += (carte[X].s >= 10 ? 'X' : carte[X].s); return s;
}

/* Depuis Q2, le niveau porte la banquette sol(208, 12, 126) (ancienne V3).
   Les autres variantes sont mesurees sur l'ancien terrain, banquette retiree. */
function sansBanquette(h) { return O.remplacer(h, 'sol(208, 12, 126)', 'sol(208, 0, 126)'); }
var VARIANTES = [
  { nom: 'niveau actuel : banquette de 12 px (sol 208..219 en y=126 ; vide 200..207)', f: null, x1: 199 },
  { nom: 'ancien niveau (fosse 200..219, 20 px, sans banquette)', x1: 199, ancien: true, f: sansBanquette },
  { nom: 'V1 rive droite avancee de 10 px (fosse 200..209, 10 px)', x1: 199,
    f: function (h) { return O.remplacer(sansBanquette(h), 'sol(220, 260, 120)', 'sol(210, 270, 120)'); } },
  { nom: 'V2 rive gauche prolongee de 8 px (fosse 208..219, 12 px)', x1: 207,
    f: function (h) { return O.remplacer(sansBanquette(h), 'sol(0, 200, 120),', 'sol(0, 208, 120),'); } }
];

module.exports = { partie: partie, fenetres: fenetres, texteFenetres: texteFenetres, plusLarge: plusLarge };

if (require.main === module) (function () {
  var R = O.rapport('D4 niveau 1 — cartographie');
  var nav, resume = [];
  chromium.launch().then(function (n) { nav = n; })
  .then(function () {
    return VARIANTES.reduce(function (suite, v) {
      var page, cartes = {};
      return suite.then(function () { return O.ouvrir(nav, v.f ? { transformer: v.f } : {}); })
      .then(function (p) { page = p; return page.evaluate(partie, {}); })
      .then(function (r) { cartes.rien = r; })
      .then(function () { return ['A', 'B', 'C'].reduce(function (s, st) {
        return s.then(function () { return cartographier(page, st, 61, v.x1); }).then(function (c) { cartes[st] = c; });
      }, Promise.resolve()); })
      .then(function () {
        R.titre(v.nom);
        R.note('sans rien faire : ' + cartes.rien.s + ' sauvee(s)');
        var res = { nom: v.nom };
        ['A', 'B', 'C'].forEach(function (st) {
          var f = fenetres(cartes[st], 7);
          res[st] = { f: f, large: plusLarge(f) };
          R.note('strategie ' + st + ' — X de ' + Math.max(61, v.x1 - 59) + ' a ' + v.x1 + ', taupes sauvees (X = 10) :');
          R.note('  ' + ligne(cartes[st], Math.max(61, v.x1 - 59), v.x1));
          R.note('  fenetres de reussite (>= 7) sur 61..' + v.x1 + ' : ' + texteFenetres(f));
          var bon = Object.keys(cartes[st]).filter(function (x) { return cartes[st][x].s >= 7; });
          if (bon.length) {
            var pasMax = Math.max.apply(null, bon.map(function (x) { return cartes[st][x].pas; }));
            var sMin = Math.min.apply(null, bon.map(function (x) { return cartes[st][x].s; })), sMax = Math.max.apply(null, bon.map(function (x) { return cartes[st][x].s; }));
            R.note('  dans la fenetre : ' + sMin + ' a ' + sMax + ' sauvees, partie finie en ' + pasMax + ' pas au plus (' + Math.round(pasMax / 30) + ' s sur 180)');
          }
        });
        res.rien = cartes.rien.s;
        resume.push(res);
        if (v.ancien) {
          /* detail de la solution connue, 185..199, sur l'ancien terrain */
          var d = []; for (var X = 185; X <= 199; X++) d.push(X + ':' + cartes.A[X].s + '/' + cartes.B[X].s + '/' + cartes.C[X].s);
          R.note('detail X:A/B/C — ' + d.join(' '));
          R.dire([194, 195, 196, 197, 198].every(function (x) { return cartes.A[x].s >= 7; }),
            'ancien terrain : la fenetre annoncee 194..198 reussit avec la solution connue (A)');
        }
        if (!v.f) {
          R.dire([180, 190, 199].every(function (x) { return cartes.A[x].s >= 7; }) && res.B.large >= 20,
            'niveau actuel : solution connue (A) tenue en 180, 190, 199 ; batisseuse seule (B) sur ' + res.B.large + ' px');
        }
        return page.close();
      });
    }, Promise.resolve());
  })
  /* autres solutions : la batisseuse n'est pas forcement la premiere taupe */
  .then(function () { return O.ouvrir(nav); })
  .then(function (page) {
    R.titre('autres solutions sur le niveau actuel');
    var rangs = [], suite = Promise.resolve();
    for (var r = 0; r < 10; r++) (function (r) {
      suite = suite.then(function () { return page.evaluate(partie, { X: 196, strategie: 'B', rang: r }); }).then(function (v) { rangs.push(r + 1 + 'e:' + v.s); });
    })(r);
    return suite.then(function () {
      R.note('batisseuse seule en x=196 donnee a la n-ieme taupe sortie, taupes sauvees — ' + rangs.join(' '));
    })
    .then(function () {
      var res = [], s2 = Promise.resolve();
      [100, 150, 170, 185].forEach(function (X) {
        s2 = s2.then(function () { return page.evaluate(partie, { X: X, strategie: 'B', rattrapage: 196 }); }).then(function (v) { res.push(X + ':' + v.s); });
      });
      return s2.then(function () {
        R.note('rattrapage — 1re batisseuse lancee trop tot en X, 2e donnee a la marcheuse suivante qui passe en x=196, taupes sauvees — ' + res.join(' '));
      });
    })
    /* vitesse reelle : pas de simulation par seconde d'horloge de la boucle */
    .then(function () {
      return page.evaluate(function () {
        var T = window.__taupes; B.nu(1); B.bloc(0, 150, 480, 50);
        var n = T.placer({ x: 20, y: 150, dir: 1 }); T.pause(false);
        return new Promise(function (fini) {
          var x0 = null, t0 = null, k = 0;
          (function tour(t) {
            if (t !== undefined) { if (x0 === null) { x0 = B.t(n).x; t0 = t; } k++; }
            if (k >= 240) { T.pause(true); fini({ px: B.t(n).x - x0, ms: t - t0 }); } else window.requestAnimationFrame(tour);
          })();
        });
      });
    }).then(function (m) {
      var v = m.px * 1000 / m.ms;
      R.dire(v > 27 && v < 33, 'vitesse de marche reelle mesuree sur 240 images : ' + m.px + ' px en ' + Math.round(m.ms) + ' ms = ' + v.toFixed(1) +
        ' px/s (theorie : 30 pas/s x 1 px = 30 px/s, soit 33,3 ms par pixel ; une seule mesure d\'horloge, indicative)');
      return page.close();
    });
  })
  .then(function () {
    R.titre('resume — plus large fenetre continue (px) : A solution connue / B batisseuse seule / C batisseuse relancee');
    resume.forEach(function (r) {
      R.note(r.nom + ' : A ' + r.A.large + ' / B ' + r.B.large + ' / C ' + r.C.large + ' ; sans rien faire ' + r.rien + ' sauvee(s)');
    });
    R.dire(resume[0].rien === 0, 'niveau actuel : sans metier, 0 taupe sauvee (le pont reste necessaire)');
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
