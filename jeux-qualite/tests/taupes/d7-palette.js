/* D7 — La palette des metiers.
 *
 * Correction attaquee (af273e3) : palette cachee par `visibility`, avec un
 * delai de transition de 0,11 s.
 *
 * Les instants de l'animation ne sont pas attendus a l'horloge : on met les
 * transitions CSS en pause (API Web Animations) et on les place a l'instant
 * voulu, puis on sonde (elementFromPoint, focus, vrai clic).
 *
 *   node jeux-qualite/tests/taupes/d7-palette.js [--avant]
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

/* Niveau 2 en pause (la visee reste possible), une taupe qui marche ; rend ses coordonnees ecran. */
function preparer(page) {
  return page.evaluate(function () {
    var T = window.__taupes; T.charger(1); T.pause(true); T.pas(70);
    var v = T.etat().vivantes[0], r = document.getElementById('toile').getBoundingClientRect();
    return { x: Math.round(r.left + v.x * r.width / 480), y: Math.round(r.top + (v.y - 5) * r.height / 200) };
  });
}
/* Sonde le premier bouton de la palette. */
function sonder(page) {
  return page.evaluate(function () {
    var p = document.getElementById('palette'), b = p.children[0], r = b.getBoundingClientRect();
    var x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
    var n = document.elementFromPoint(x, y), touche = false;
    while (n && n !== document.body) { if (n === p) touche = true; n = n.parentNode; }
    var avant = document.activeElement; b.focus(); var focus = document.activeElement === b; if (focus && avant && avant.focus) avant.focus();
    var cs = getComputedStyle(p);
    return { x: x, y: y, touche: touche, focus: focus, visibilite: cs.visibility, opacite: +(+cs.opacity).toFixed(3),
             cle: b.getAttribute('data-palette-metier'), stock: window.__taupes.etat().stock,
             visee: window.__taupes.visee(), duree: cs.transitionDuration, delai: cs.transitionDelay };
  });
}
/* Fige les transitions de la palette a l'instant t (ms). Rend le nombre de transitions figees. */
function figer(page, t) {
  return page.evaluate(function (t) {
    var p = document.getElementById('palette'); getComputedStyle(p).opacity;
    var as = p.getAnimations();
    as.forEach(function (a) { a.pause(); a.currentTime = t; });
    return as.length;
  }, t);
}
function tabulations(page, n) {       /* combien d'arrets de tabulation tombent dans la palette ? */
  var dans = 0, suite = Promise.resolve();
  for (var i = 0; i < n; i++) suite = suite.then(function () { return page.keyboard.press('Tab'); })
    .then(function () { return page.evaluate(function () { return !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#palette')); }); })
    .then(function (v) { if (v) dans++; });
  return suite.then(function () { return dans; });
}

function essais(nav, R, avant, reduit) {
  var page, c, nom = reduit ? '[mouvement reduit] ' : '';
  return O.ouvrir(nav, { avant: avant, reducedMotion: reduit ? 'reduce' : 'no-preference' }).then(function (p) { page = p; })

  /* ---- au repos ---- */
  .then(function () { return preparer(page); }).then(function (v) { c = v; return page.evaluate(function () {
    var p = document.getElementById('palette'); p.style.left = '300px'; p.style.top = '300px'; }); })
  .then(function () { return sonder(page); })
  .then(function (s) {
    return page.mouse.click(s.x, s.y).then(function () { return sonder(page); }).then(function (s2) {
      R.dire(!s.touche && !s.focus && s.visibilite === 'hidden' && s2.stock[s.cle] === s.stock[s.cle] && s2.visee === null,
        nom + 'au repos : sous le pointeur=' + s.touche + ', focus possible=' + s.focus + ', visibility=' + s.visibilite +
        ', vrai clic a son emplacement : stock ' + s.cle + ' ' + s.stock[s.cle] + ' -> ' + s2.stock[s.cle]);
    });
  })
  .then(function () { return page.focus('#selNiveau'); }).then(function () { return tabulations(page, 40); })
  .then(function (n) { R.dire(n === 0, nom + 'au repos : ' + n + ' arret(s) de tabulation dans la palette sur 40 Tab'); })

  /* ---- transition declaree ---- */
  .then(function () { return sonder(page); })
  .then(function (s) {
    if (reduit) R.dire(/^0s(, 0s)*$/.test(s.duree) && /^0s(, 0s)*$/.test(s.delai),
      nom + 'transition de la palette au repos : durees « ' + s.duree + ' », delais « ' + s.delai + ' » (attendu : aucune)');
    else R.note('transition de la palette au repos : durees « ' + s.duree + ' », delais « ' + s.delai + ' »');
  })

  /* ---- ouverture : l'animation ne decide pas ---- */
  .then(function () { return preparer(page); }).then(function (v) { c = v; return page.mouse.click(c.x, c.y); })   /* aucun metier retenu : la palette s'ouvre */
  .then(function () { return figer(page, 0); })
  .then(function (n) {
    return sonder(page).then(function (s) {
      return page.mouse.click(s.x, s.y).then(function () { return sonder(page); }).then(function (s2) {
        R.dire(s.touche && s.focus && s.visibilite === 'visible' && s2.stock[s.cle] === s.stock[s.cle] - 1,
          nom + 'ouverture, animation figee a 0 ms (' + n + ' transition(s), opacite ' + s.opacite + ') : cliquable=' + s.touche + ', focalisable=' + s.focus +
          ', clic sur ' + s.cle + ' : stock ' + s.stock[s.cle] + ' -> ' + s2.stock[s.cle] + ' — le metier part sans attendre l\'animation');
      });
    });
  })

  /* ---- fermeture : le fondu de 0,11 s ---- */
  .then(function () { return preparer(page); }).then(function (v) { c = v; return page.mouse.click(c.x, c.y); })
  .then(function () { return O.images(page, 12); })
  .then(function () { return page.keyboard.press('Escape'); })
  .then(function () { return figer(page, 100); })
  .then(function (n) {
    return sonder(page).then(function (s) {
      return page.mouse.click(s.x, s.y).then(function () { return sonder(page); }).then(function (s2) {
        R.dire(s2.stock[s.cle] === s.stock[s.cle] && s2.visee === null,
          nom + 'fermeture, fondu fige a 100 ms sur 110 (' + n + ' transition(s), opacite ' + s.opacite + ', visibility ' + s.visibilite +
          ') : vrai clic sur le bouton -> stock ' + s.stock[s.cle] + ' -> ' + s2.stock[s.cle] + ', aucune visee ouverte');
        var texte = 'pendant ce fondu la palette ' + (s.touche ? 'INTERCEPTE encore le clic' : 'laisse passer le clic') + ' et ' +
          (s.focus ? 'ACCEPTE encore le focus' : 'refuse le focus');
        if (reduit) R.dire(!s.touche && !s.focus, nom + texte + ' (attendu : inerte, il n\'y a plus de fondu)');
        else R.note('constat — ' + texte);
      });
    });
  })
  .then(function () { return page.evaluate(function () { document.getElementById('palette').getAnimations().forEach(function (a) { a.finish(); }); }); })

  /* ---- fermeture puis reouverture immediate ---- */
  .then(function () { return preparer(page); }).then(function (v) { c = v; return page.mouse.click(c.x, c.y); })
  .then(function () { return O.images(page, 12); })
  .then(function () { return page.keyboard.press('Escape'); })
  .then(function () { return page.mouse.click(c.x, c.y); })                 /* sans attendre la fin du fondu */
  .then(function () { return sonder(page); })
  .then(function (s) {
    return page.mouse.click(s.x, s.y).then(function () { return sonder(page); }).then(function (s2) {
      R.dire(s.touche && s.visibilite === 'visible' && s.visee !== null && s2.stock[s.cle] === s.stock[s.cle] - 1 && s2.visee === null,
        nom + 'Echap puis reouverture immediate : visibility=' + s.visibilite + ', cliquable=' + s.touche + ', clic sur ' + s.cle +
        ' : stock ' + s.stock[s.cle] + ' -> ' + s2.stock[s.cle] + ', palette refermee=' + (s2.visee === null));
    });
  })
  .then(function () { return O.images(page, 12); }).then(function () { return sonder(page); })
  .then(function (s) { R.dire(!s.touche && !s.focus && s.visibilite === 'hidden', nom + 'apres ce cycle, retour au repos : sous le pointeur=' + s.touche + ', focus=' + s.focus + ', visibility=' + s.visibilite); })
  .then(function () { R.dire(page.erreurs.length === 0, nom + 'aucune erreur de script : ' + JSON.stringify(page.erreurs)); return page.close(); });
}

if (require.main === module) (function () {
  var avant = process.argv.indexOf('--avant') >= 0;
  var R = O.rapport('D7 palette' + (avant ? ' — version de reference ' + O.REF_AVANT : ''));
  var nav;
  chromium.launch().then(function (n) { nav = n; })
  .then(function () { R.titre('mouvement normal'); return essais(nav, R, avant, false); })
  .then(function () { R.titre('prefers-reduced-motion: reduce'); return essais(nav, R, avant, true); })
  .then(function () { return R.fin(nav); })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
