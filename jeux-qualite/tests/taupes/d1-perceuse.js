/* D1 — La perceuse.
 *
 * Correction attaquee (341d4af) : la perceuse sonde les colonnes 9 a 14 devant
 * elle (avant : 1 a 8, c'est-a-dire son propre tunnel).
 *
 * Chaque scenario pose un terrain nu : un sol plein (rangees 150 a 199) et une
 * ou plusieurs parois de 50 px de haut (rangees 100 a 149). Une taupe marche
 * vers la paroi et recoit le metier a d px de sa face. On avance pas a pas et
 * on note : l'instant ou la paroi est percee de part en part sur la hauteur du
 * corps, l'instant ou la taupe quitte l'etat PERCE, et ou elle se trouve.
 *
 *   node jeux-qualite/tests/taupes/d1-perceuse.js            fichier de travail
 *   node jeux-qualite/tests/taupes/d1-perceuse.js --avant    version af273e3
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

/* Execute dans la page. cfg : { parois: [{x, l}], dir, depart, donneA,
   sabotage: {quand, fond}, suite } */
function scenario(cfg) {
  var T = window.__taupes, E = T.ETATS;
  B.nu(1);
  B.bloc(0, 150, 480, 50);
  cfg.parois.forEach(function (p) { B.bloc(p.x, 100, p.l, 50); });
  var Y = 150;
  var n = T.placer({ x: cfg.depart, y: Y, dir: cfg.dir });
  var r = { donne: -1, perce: -1, fin: -1, xFin: null, etatFin: null, pasPerce: 0,
            xMin: 1e9, xMax: -1e9, horsTerrain: 0, refus: null, sabote: -1, chuteApres: -1 };
  var mur = function () {       /* cellules de paroi encore pleines a hauteur de corps */
    var c = 0;
    cfg.parois.forEach(function (p) { c += B.compterSolides(Math.max(0, p.x), Y - 10, Math.min(479, p.x + p.l - 1), Y - 1); });
    return c;
  };
  var parParoi = function () {
    return cfg.parois.map(function (p) { return B.compterSolides(Math.max(0, p.x), Y - 10, Math.min(479, p.x + p.l - 1), Y - 1); });
  };
  var t, pas;
  for (pas = 1; pas <= 4000; pas++) {
    t = B.t(n);
    if (!t.vivante) break;
    if (r.donne < 0 && t.etat === E.MARCHE && t.x === cfg.donneA) {
      if (T.donner(n, 'perceuse')) r.donne = pas; else { r.refus = document.getElementById('annonce').textContent; break; }
    }
    if (cfg.sabotage && r.sabote < 0 && r.donne > 0 && t.etat === E.PERCE &&
        Math.abs(t.x - cfg.donneA) >= cfg.sabotage.quand) {
      T.creuser(t.x - 6, 150, 13, cfg.sabotage.fond);
      r.sabote = pas;
    }
    T.pas(1);
    t = B.t(n);
    r.xMin = Math.min(r.xMin, t.x); r.xMax = Math.max(r.xMax, t.x);
    if (t.x < 1 || t.x > 478) r.horsTerrain++;
    if (r.donne > 0) {
      if (t.etat === E.PERCE) r.pasPerce++;
      if (r.perce < 0 && mur() === 0) r.perce = pas;
      if (r.sabote > 0 && r.chuteApres < 0 && t.etat !== E.PERCE) r.chuteApres = pas - r.sabote;
      if (r.fin < 0 && t.etat !== E.PERCE) {
        r.fin = pas; r.xFin = t.x; r.etatFin = B.nom(t.etat); r.dirFin = t.dir;
        r.resteParParoi = parParoi();
        break;
      }
    }
  }
  /* la suite : on laisse marcher, pour voir ou elle va une fois le metier rendu */
  var suite = cfg.suite === undefined ? 200 : cfg.suite;
  for (var k = 0; k < suite; k++) {
    T.pas(1); t = B.t(n);
    if (!t.vivante) break;
    r.xMin = Math.min(r.xMin, t.x); r.xMax = Math.max(r.xMax, t.x);
    if (t.x < 1 || t.x > 478) r.horsTerrain++;
  }
  t = B.t(n);
  r.final = { x: t.x, y: t.y, dir: t.dir, etat: B.nom(t.etat), vivante: t.vivante };
  r.dehors = T.etat().dehors;
  /* ce qui ne doit pas avoir ete touche */
  r.solIntact = B.compterSolides(0, 150, 479, 150) === 480 || !!cfg.sabotage;
  r.dessusIntact = cfg.parois.every(function (p) {
    var x0 = Math.max(0, p.x), x1 = Math.min(479, p.x + p.l - 1);
    return B.compterSolides(x0, 100, x1, 139) === (x1 - x0 + 1) * 40;
  });
  r.murRestant = mur();
  return r;
}

function paroi(e, dir) {             /* paroi d'epaisseur e, face d'attaque en x = 240 */
  return dir > 0 ? { x: 240, l: e } : { x: 240 - e + 1, l: e };
}

module.exports = { scenario: scenario, paroi: paroi };

if (require.main === module) (function () {
  var avant = process.argv.indexOf('--avant') >= 0;
  var R = O.rapport('D1 perceuse' + (avant ? ' — version de reference ' + O.REF_AVANT : ''));
  var nav, page;
  chromium.launch().then(function (n) { nav = n; return O.ouvrir(nav, { avant: avant }); })
  .then(function (p) { page = p; })

  /* ---- parois de 1, 5, 46 et 100 px, dans les deux sens ---- */
  .then(function () {
    R.titre('paroi simple, metier donne a 3 px de la face');
    var cas = [];
    [1, 5, 46, 100].forEach(function (e) { [1, -1].forEach(function (dir) { cas.push({ e: e, dir: dir }); }); });
    return cas.reduce(function (suite, c) {
      return suite.then(function () {
        return page.evaluate(scenario, { parois: [paroi(c.e, c.dir)], dir: c.dir,
          depart: 240 - 30 * c.dir, donneA: 240 - 3 * c.dir });
      }).then(function (r) {
        var loin = c.dir > 0 ? r.xMax >= 240 + c.e + 20 : r.xMin <= 240 - c.e - 20;
        var ok = r.donne > 0 && r.perce > 0 && r.murRestant === 0 && r.fin >= r.perce && r.fin - r.perce <= 2 &&
                 r.etatFin === 'MARCHE' && loin && r.horsTerrain === 0 && r.solIntact && r.dessusIntact && r.final.vivante;
        R.dire(ok, 'paroi ' + c.e + ' px, sens ' + (c.dir > 0 ? 'droite' : 'gauche') +
          ' : percee en ' + (r.perce - r.donne + 1) + ' pas, metier rendu en ' + (r.fin - r.donne + 1) +
          ' pas en x=' + r.xFin + ' (' + r.etatFin + '), reste ' + r.murRestant +
          ' px de paroi, est passee=' + loin + ', sol intact=' + r.solIntact + ', paroi au-dessus intacte=' + r.dessusIntact);
      });
    }, Promise.resolve());
  })

  /* ---- distance de depart : jusqu'ou peut-on donner le metier ? ---- */
  .then(function () {
    R.titre('distance de depart (paroi de 5 px) : d = ecart entre la taupe et la premiere colonne de paroi');
    var ds = []; for (var d = 1; d <= 20; d++) ds.push(d);
    var res = { 1: [], '-1': [] };
    return [1, -1].reduce(function (s0, dir) {
      return ds.reduce(function (suite, d) {
        return suite.then(function () {
          return page.evaluate(scenario, { parois: [paroi(5, dir)], dir: dir, depart: 240 - 40 * dir,
            donneA: 240 - d * dir, suite: 0 });
        }).then(function (r) { res[dir].push(r.murRestant === 0 ? 'oui' : 'non'); });
      }, s0);
    }, Promise.resolve()).then(function () {
      var borne = function (l) { var i = l.lastIndexOf('oui'); return l.indexOf('non') === i + 1 || l.indexOf('non') < 0 ? i + 1 : -1; };
      var bd = borne(res[1]), bg = borne(res['-1']);
      R.note('droite : ' + res[1].map(function (v, i) { return (i + 1) + ':' + v; }).join(' '));
      R.note('gauche : ' + res['-1'].map(function (v, i) { return (i + 1) + ':' + v; }).join(' '));
      R.dire(bd === 15 && bg === 15, 'la paroi est percee si le metier est donne a 15 px ou moins (mesure : droite ' +
        bd + ', gauche ' + bg + ') ; au-dela le metier est rendu aussitot');
    });
  })

  /* ---- deux parois separees par du vide ----
     La regle mesuree n'est pas « un vide de g px » mais « la seconde paroi
     commence a 14 px ou moins devant la taupe au coup de foret qui acheve la
     premiere ». Avec une premiere paroi de 20 px, la percee tombe pile au bout
     du foret (colonne +8) et le vide franchissable vaut 14 - 9 = 5 px. Avec
     une paroi de 5 px avalee d'un seul coup de foret (10 px), il reste de la
     marge et un vide de 6 ou 7 px est encore franchi : cas note plus bas. */
  .then(function () {
    R.titre('deux parois (20 px puis 5 px) separees par un vide de g px');
    var attendu = { 1: 2, 3: 2, 5: 2, 6: 1, 10: 1, 30: 1 };
    return [1, -1].reduce(function (s0, dir) {
      return Object.keys(attendu).reduce(function (suite, g) {
        g = +g;
        return suite.then(function () {
          var a = paroi(20, dir);
          var b = dir > 0 ? { x: 260 + g, l: 5 } : { x: 221 - g - 5, l: 5 };
          return page.evaluate(scenario, { parois: [a, b], dir: dir, depart: 240 - 30 * dir, donneA: 240 - 3 * dir, suite: 0 });
        }).then(function (r) {
          var percees = r.resteParParoi.filter(function (v) { return v === 0; }).length;
          var entre = dir > 0 ? (r.xFin < 260 + g) : (r.xFin > 221 - g - 1);
          R.dire(percees === attendu[g] && r.resteParParoi[0] === 0 && r.etatFin === 'MARCHE' && (percees === 2 || entre),
            'vide de ' + g + ' px, sens ' + (dir > 0 ? 'droite' : 'gauche') + ' : ' + percees + ' paroi(s) percee(s), metier rendu en x=' +
            r.xFin + (percees === 1 ? ' (dans le vide, avant la seconde paroi : ' + entre + ')' : '') + ' — attendu ' + attendu[g]);
        });
      }, s0);
    }, Promise.resolve())
    .then(function () {
      return page.evaluate(scenario, { parois: [paroi(5, 1), { x: 251, l: 5 }], dir: 1, depart: 210, donneA: 237, suite: 0 });
    }).then(function (r) {
      R.note('pour memoire, paroi de 5 px avalee d\'un coup puis vide de 6 px : ' +
        r.resteParParoi.filter(function (v) { return v === 0; }).length + ' paroi(s) percee(s) (la seconde est a 13 px de la taupe)');
    });
  })

  /* ---- paroi au bord du niveau ---- */
  .then(function () {
    R.titre('paroi collee au bord du niveau');
    var cas = [
      { nom: 'paroi 470..479, vers la droite', parois: [{ x: 470, l: 10 }], dir: 1, depart: 440, donneA: 467 },
      { nom: 'paroi 380..479 (100 px), vers la droite', parois: [{ x: 380, l: 100 }], dir: 1, depart: 350, donneA: 377 },
      { nom: 'paroi 0..9, vers la gauche', parois: [{ x: 0, l: 10 }], dir: -1, depart: 40, donneA: 12 },
      { nom: 'paroi 0..99 (100 px), vers la gauche', parois: [{ x: 0, l: 100 }], dir: -1, depart: 130, donneA: 102 }
    ];
    return cas.reduce(function (suite, c) {
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        /* Le demi-tour se constate a la fin de la suite (200 pas de marche) :
           selon la version, il est fait par la perceuse elle-meme ou par la
           marcheuse qu'elle redevient une fois la paroi percee jusqu'au bord. */
        var ok = r.horsTerrain === 0 && r.xMin >= 1 && r.xMax <= 478 && r.final.vivante && r.dehors === 1 &&
                 r.etatFin === 'MARCHE' && r.final.dir === -c.dir && r.murRestant === 0 &&
                 (c.dir > 0 ? r.xMax === 478 : r.xMin === 1);
        R.dire(ok, c.nom + ' : x reste dans [' + r.xMin + ', ' + r.xMax + '], demi-tour au bord=' + (r.final.dir === -c.dir) +
          ', vivante=' + r.final.vivante + ', dehors=' + r.dehors + ', paroi restante ' + r.murRestant + ' px, metier rendu en ' + (r.fin - r.donne + 1) + ' pas en x=' + r.xFin);
      });
    }, Promise.resolve());
  })

  /* ---- perce-t-elle le vide ? ---- */
  .then(function () {
    R.titre('aucune paroi devant : le metier doit etre rendu au premier coup de foret (2 pas)');
    var cas = [
      { nom: 'en plein air au milieu (x=300, droite)', dir: 1, depart: 290, donneA: 300 },
      { nom: 'en plein air au milieu (x=300, gauche)', dir: -1, depart: 310, donneA: 300 },
      { nom: 'en plein air a 20 px du bord droit (x=459)', dir: 1, depart: 450, donneA: 459 },
      { nom: 'en plein air a 10 px du bord droit (x=469)', dir: 1, depart: 460, donneA: 469 },
      { nom: 'en plein air a 10 px du bord gauche (x=10)', dir: -1, depart: 20, donneA: 10 }
    ];
    return cas.reduce(function (suite, c) {
      c.parois = []; c.suite = 0;
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        R.dire(r.fin - r.donne + 1 <= 2, c.nom + ' : metier rendu en ' + (r.fin - r.donne + 1) + ' pas, en x=' + r.xFin);
      });
    }, Promise.resolve());
  })
  .then(function () {
    R.titre('paroi percee a moins de 15 px du bord : continue-t-elle dans le vide ?');
    var cas = [
      { nom: 'paroi 440..449 puis 30 px de vide (droite)', parois: [{ x: 440, l: 10 }], dir: 1, depart: 410, donneA: 437 },
      { nom: 'paroi 462..471 puis 8 px de vide (droite)', parois: [{ x: 462, l: 10 }], dir: 1, depart: 430, donneA: 459 },
      { nom: 'paroi 8..17 puis 8 px de vide (gauche)', parois: [{ x: 8, l: 10 }], dir: -1, depart: 50, donneA: 20 }
    ];
    return cas.reduce(function (suite, c) {
      c.suite = 0;
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        R.dire(r.perce > 0 && r.fin - r.perce <= 2 && r.horsTerrain === 0,
          c.nom + ' : percee en ' + (r.perce - r.donne + 1) + ' pas, metier rendu en ' + (r.fin - r.donne + 1) +
          ' pas (soit ' + (r.fin - r.perce) + ' pas de trop dans le vide), en x=' + r.xFin);
      });
    }, Promise.resolve());
  })

  /* ---- sol detruit sous la perceuse ---- */
  .then(function () {
    R.titre('sol detruit sous la perceuse, au milieu d\'une paroi de 100 px');
    var cas = [
      { nom: 'fosse sans fond, droite', dir: 1, fond: 50 }, { nom: 'fosse sans fond, gauche', dir: -1, fond: 50 },
      { nom: 'fosse de 20 px, droite', dir: 1, fond: 20 }, { nom: 'fosse de 20 px, gauche', dir: -1, fond: 20 }
    ];
    return cas.reduce(function (suite, c) {
      return suite.then(function () {
        return page.evaluate(scenario, { parois: [paroi(100, c.dir)], dir: c.dir, depart: 240 - 30 * c.dir,
          donneA: 240 - 3 * c.dir, sabotage: { quand: 40, fond: c.fond }, suite: 120 });
      }).then(function (r) {
        var attenduFinal = c.fond === 50 ? !r.final.vivante : (r.final.vivante && r.final.y === 170 && r.final.etat === 'MARCHE');
        R.dire(r.sabote > 0 && r.chuteApres >= 1 && r.chuteApres <= 2 && r.etatFin === 'CHUTE' && attenduFinal && r.murRestant > 0,
          c.nom + ' : quitte PERCE ' + r.chuteApres + ' pas apres la destruction, etat ' + r.etatFin +
          ', a la fin ' + JSON.stringify(r.final) + ', paroi non finie (' + r.murRestant + ' px restants)');
      });
    }, Promise.resolve());
  })

  .then(function () {
    R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
