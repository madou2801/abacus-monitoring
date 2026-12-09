/* D6 — Le gel de la simulation.
 *
 * Quatre causes : pause volontaire, visee tactile, selection au clavier, partie
 * terminee. On ne se fie pas aux drapeaux : pour chaque combinaison on attend
 * 30 images REELLES de la boucle de la page et on regarde si l'etat du jeu a
 * bouge. Les causes sont posees par les vraies entrees (bouton, touche, doigt
 * via CDP) ; seule « terminee » est obtenue en deroulant T.pas(), qui ignore
 * le gel, jusqu'au verdict.
 *
 *   node jeux-qualite/tests/taupes/d6-gel.js [--avant]
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

function preparer(page) {          /* niveau 2, deux taupes qui marchent, jeu courant */
  return page.evaluate(function () {
    var T = window.__taupes; T.charger(1); T.pause(true); T.pas(70); T.pause(false);
    var v = T.etat().vivantes[0], r = document.getElementById('toile').getBoundingClientRect();
    return { x: Math.round(r.left + v.x * r.width / 480), y: Math.round(r.top + (v.y - 5) * r.height / 200) };
  });
}
function signature(page) { return page.evaluate(function () { var e = window.__taupes.etat(); return JSON.stringify([e.vivantes, e.apparues, e.temps, e.sorties]); }); }
function gel(page) { return page.evaluate(function () { return window.__taupes.gel(); }); }
function avance(page) {
  var a;
  return signature(page).then(function (s) { a = s; return O.images(page, 30); }).then(function () { return signature(page); }).then(function (b) { return a !== b; });
}
function coordTaupe(page) {
  return page.evaluate(function () {
    var v = window.__taupes.etat().vivantes[0], r = document.getElementById('toile').getBoundingClientRect();
    return { x: Math.round(r.left + v.x * r.width / 480), y: Math.round(r.top + (v.y - 5) * r.height / 200) };
  });
}

if (require.main === module) (function () {
  var avant = process.argv.indexOf('--avant') >= 0;
  var R = O.rapport('D6 gel' + (avant ? ' — version de reference ' + O.REF_AVANT : ''));
  var nav, page, cdp;
  var poser = {
    pause: function () { return page.click('#btnPause'); },
    clavier: function () { return page.focus('#toile').then(function () { return page.keyboard.press('ArrowRight'); }); },
    visee: function () {
      return coordTaupe(page).then(function (c) {
        return cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] });
      });
    },
    finie: function () { return page.evaluate(function () { var T = window.__taupes, g = 0; while (!T.etat().finie && g++ < 9000) T.pas(1); }); }
  };
  var lacher = function () { return cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }).catch(function () {}); };

  chromium.launch().then(function (n) { nav = n; return O.ouvrir(nav, { avant: avant }); })
  .then(function (p) { page = p; return page.context().newCDPSession(page); })
  .then(function (c) { cdp = c; })

  /* ---- les 16 combinaisons ---- */
  .then(function () {
    R.titre('16 combinaisons : la simulation tourne si et seulement si aucune cause n\'est active');
    var ordre = ['pause', 'clavier', 'visee', 'finie'], combos = [];
    for (var m = 0; m < 16; m++) combos.push(m);
    return combos.reduce(function (suite, m) {
      var actives = ordre.filter(function (c, i) { return m & (1 << i); });
      var g;
      return suite.then(function () { return preparer(page); })
      .then(function () { return actives.reduce(function (s, c) { return s.then(poser[c]); }, Promise.resolve()); })
      .then(function () { return gel(page); }).then(function (v) { g = v; return avance(page); })
      .then(function (bouge) {
        var poses = ordre.every(function (c) { return g[c] === (actives.indexOf(c) >= 0); });
        R.dire(poses && bouge === (actives.length === 0),
          (actives.length ? actives.join(' + ') : 'aucune cause') + ' : drapeaux ' + JSON.stringify(g) + ', la simulation ' + (bouge ? 'avance' : 'est figee'));
        return lacher();
      });
    }, Promise.resolve());
  })

  /* ---- transitions ---- */
  .then(function () { R.titre('transitions'); return preparer(page); })
  .then(poser.clavier).then(function () { return page.keyboard.press('Escape'); }).then(function () { return gel(page); })
  .then(function (g) { return avance(page).then(function (b) { R.dire(!g.clavier && !g.pause && b, 'selection clavier puis Echap : drapeaux ' + JSON.stringify(g) + ', reprise=' + b); }); })

  .then(function () { return preparer(page); }).then(poser.visee).then(function () { return page.keyboard.press('Escape'); }).then(function () { return gel(page); })
  .then(function (g) { return avance(page).then(function (b) { R.dire(!g.visee && b, 'visee tactile (doigt pose) puis Echap : drapeaux ' + JSON.stringify(g) + ', reprise=' + b); return lacher(); }); })

  .then(function () { return preparer(page); }).then(poser.pause).then(poser.clavier).then(function () { return page.keyboard.press('Escape'); })
  .then(function () { return Promise.all([gel(page), page.evaluate(function () { return document.getElementById('annonce').textContent; })]); })
  .then(function (v) {
    return avance(page).then(function (b) {
      R.dire(v[0].pause && !v[0].clavier && !b, 'pause volontaire + selection clavier, puis Echap : la pause tient (' + JSON.stringify(v[0]) + '), simulation figee=' + !b);
      R.dire(!/reprend/i.test(v[1]), 'l\'annonce ne pretend pas que le jeu reprend alors qu\'il est en pause : « ' + v[1] + ' »');
    });
  })

  .then(function () { return preparer(page); }).then(poser.pause).then(poser.visee)
  .then(function () { return cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 5, y: 5, id: 1 }] }); })
  .then(function () { return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); })
  .then(function () { return O.images(page, 3); }).then(function () { return gel(page); })
  .then(function (g) { return avance(page).then(function (b) { R.dire(g.pause && !g.visee && !b, 'pause volontaire + visee tactile annulee (relachement loin de toute taupe) : la pause tient (' + JSON.stringify(g) + '), figee=' + !b); }); })

  /* visee tactile aboutie sous pause : le metier part, la pause reste */
  .then(function () { return preparer(page); }).then(function () { return page.evaluate(function () { window.__taupes.choisir('bloqueuse'); }); })
  .then(poser.pause).then(poser.visee)
  .then(function () { return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); })
  .then(function () { return O.images(page, 3); })
  .then(function () { return Promise.all([gel(page), page.evaluate(function () { return window.__taupes.etat().stock.bloqueuse; })]); })
  .then(function (v) { R.dire(v[0].pause && !v[0].visee && v[1] === 1, 'pause volontaire + metier donne au doigt : metier parti (stock bloqueuse 2 -> ' + v[1] + '), pause conservee (' + JSON.stringify(v[0]) + ')'); })

  /* changement de niveau et relance depuis l'etat le plus charge : palette ouverte a la souris + selection clavier + pause */
  .then(function () {
    var etatInterface = function () {
      return page.evaluate(function () {
        var p = document.getElementById('palette');
        return { gel: window.__taupes.gel(), actif: p.getAttribute('data-actif'), choix: p.getAttribute('data-choix'),
                 voile: !document.getElementById('voile').hidden, visee: window.__taupes.visee(), niveau: window.__taupes.etat().niveau };
      });
    };
    var charge = function () {
      /* Le focus est donne a la toile explicitement : un clic de souris ne le
         lui donne pas (pointerdown est annule par preventDefault), constat note
         au rapport. */
      return preparer(page).then(function (c) { return page.focus('#toile').then(function () { return page.mouse.click(c.x, c.y); }); })   /* aucun metier retenu : la palette s'ouvre */
        .then(function () { return page.keyboard.press('ArrowRight'); })                      /* la toile a le focus : selection clavier */
        .then(function () { return page.keyboard.press(' '); });                              /* pause au clavier */
    };
    return charge().then(etatInterface).then(function (e) {
      R.dire(e.gel.pause && e.gel.visee && e.gel.clavier && e.voile && e.choix === 'true',
        'etat charge obtenu par de vraies entrees (clic, fleche, espace) : ' + JSON.stringify(e.gel) + ', palette en choix=' + e.choix);
      return page.evaluate(function () { var s = document.getElementById('selNiveau'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    }).then(etatInterface).then(function (e) {
      return avance(page).then(function (b) {
        var g = e.gel;
        R.dire(!g.pause && !g.visee && !g.clavier && !g.finie && b && e.visee === null && !e.voile,
          'changement de niveau depuis cet etat : drapeaux ' + JSON.stringify(g) + ', voile ferme=' + !e.voile + ', simulation relancee=' + b + ' (' + e.niveau + ')');
        R.dire(e.actif === 'false' && e.choix === 'false', 'changement de niveau : palette refermee (data-actif=' + e.actif + ', data-choix=' + e.choix + ')');
      });
    }).then(charge).then(function () { return page.evaluate(function () { document.getElementById('btnRecommencer').click(); }); })
    .then(etatInterface).then(function (e) {
      return avance(page).then(function (b) {
        var g = e.gel;
        R.dire(!g.pause && !g.visee && !g.clavier && !g.finie && b && e.visee === null && !e.voile,
          'Recommencer depuis cet etat : drapeaux ' + JSON.stringify(g) + ', simulation relancee=' + b);
        R.dire(e.actif === 'false' && e.choix === 'false', 'Recommencer : palette refermee (data-actif=' + e.actif + ', data-choix=' + e.choix + ')');
      });
    }).then(charge).then(function () { return page.keyboard.press('Escape'); }).then(etatInterface).then(function (e) {
      R.dire(e.gel.pause && !e.gel.visee && !e.gel.clavier && !e.voile && e.choix === 'false',
        'Echap depuis cet etat : visee et selection levees, pause conservee (' + JSON.stringify(e.gel) + ')');
    });
  })

  /* ---- une partie terminee ne reprend pas ---- */
  .then(function () { return preparer(page); }).then(poser.finie)
  .then(function () { return page.click('#btnPause'); })
  .then(function () { return page.focus('#toile'); })
  .then(function () { return page.keyboard.press(' '); }).then(function () { return page.keyboard.press('ArrowRight'); })
  .then(function () { return page.keyboard.press('Enter'); }).then(function () { return page.keyboard.press('Escape'); })
  .then(function () { return page.evaluate(function () { document.dispatchEvent(new Event('visibilitychange')); }); })
  .then(function () { return gel(page); })
  .then(function (g) {
    return avance(page).then(function (b) {
      R.dire(g.finie && !g.pause && !g.clavier && !g.visee && !g.boucle && !b,
        'partie terminee, puis bouton Pause, Espace, fleche, Entree, Echap : ' + JSON.stringify(g) + ', simulation figee=' + !b);
    });
  })
  .then(function () { return page.click('#verdictBtn'); }).then(function () { return gel(page); })
  .then(function (g) { return avance(page).then(function (b) { R.dire(!g.finie && g.boucle && b, 'bouton du verdict : nouvelle partie, drapeaux ' + JSON.stringify(g) + ', simulation relancee=' + b); }); })

  .then(function () {
    R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
