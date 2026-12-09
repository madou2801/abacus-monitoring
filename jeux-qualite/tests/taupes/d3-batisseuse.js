/* D3 — La batisseuse.
 *
 * Correction attaquee (341d4af) : la batisseuse tombe si son pied n'est plus
 * soutenu apres la marche posee.
 *
 * Les marches sont observees a la source : on espionne fillRect sur le canvas
 * du terrain (une marche = un rectangle 6 x 1 de couleur #A8762F), et pour
 * chaque marche on releve, AVANT qu'elle ne soit ecrite dans le masque, combien
 * de ses six cases etaient deja pleines et combien tombent hors de la toile.
 *
 *   node jeux-qualite/tests/taupes/d3-batisseuse.js [--avant]
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

/* Pose l'espion une fois par page. */
function espion() {
  if (window.__marches) return;
  window.__marches = [];
  var vrai = CanvasRenderingContext2D.prototype.fillRect;
  CanvasRenderingContext2D.prototype.fillRect = function (x, y, l, h) {
    if (l === 6 && h === 1 && String(this.fillStyle).toLowerCase() === '#a8762f' && this.canvas.id !== 'toile') {
      var T = window.__taupes, deja = 0, hors = 0;
      for (var c = x; c < x + 6; c++) {
        if (c < 0 || c > 479 || y < 0 || y > 199) hors++;
        else if (T.solide(c, y)) deja++;
      }
      window.__marches.push({ x: x, y: y, deja: deja, hors: hors });
    }
    return vrai.apply(this, arguments);
  };
}

/* Execute dans la page. */
function scenario(cfg) {
  var T = window.__taupes, E = T.ETATS;
  var dir = cfg.dir || 1;
  var mx = function (x, l) { return dir > 0 ? x : 480 - x - (l || 1); };
  var bloc = function (x, y, l, h) { B.bloc(mx(x, l), y, l, h); };
  B.nu(cfg.niveau === undefined ? 1 : cfg.niveau);
  var depart = 196, Y = 150;
  if (cfg.terrain === 'fosse') { bloc(0, 150, 200, 50); bloc(220, 150, 260, 50); }
  else if (cfg.terrain === 'plat') { bloc(0, 150, 480, 50); }
  else if (cfg.terrain === 'obstacle') { bloc(0, 150, 480, 50); bloc(196 + cfg.ecart, 100, 20, 50); }
  else if (cfg.terrain === 'plafond') { bloc(0, 150, 480, 50); bloc(0, 100, 480, 150 - cfg.libre - 100); }
  else if (cfg.terrain === 'bord') { bloc(0, 150, 480, 50); depart = cfg.depart; }
  else if (cfg.terrain === 'haut') { bloc(0, 8, 480, 12); Y = 8; }
  var n = T.placer({ x: mx(depart), y: Y, dir: dir });
  window.__marches.length = 0;
  var r = { donne: T.donner(n, 'batisseuse'), pasBatit: 0, sansAppui: 0, corpsDansLeSol: 0, hors: 0, auBord: 0,
            explosion: -1, marchesApresExplosion: 0, pasBatitApresExplosion: 0, chuteApres: -1 };
  var t, pas, bombe = -1, bombeACePas = false;
  var corps = function (t) {
    var plein = 0, x, y, q;
    for (y = t.y - 9; y <= t.y - 2; y++) for (q = -3; q <= 2; q++) {
      x = t.x + q; if (x >= 0 && x < 480 && T.solide(x, y)) plein++;
    }
    return plein;
  };
  for (pas = 1; pas <= 400; pas++) {
    t = B.t(n);
    /* le sabotage : une fois six marches posees, juste avant le coup de truelle suivant */
    if (cfg.sabotage && r.explosion < 0 && t.etat === E.BATIT && t.briques === 6 && (pas % 4) === 0) {
      if (cfg.sabotage === 'cercle') T.creuserCercle(t.x, t.y, 10);
      else bombe = T.placer({ x: t.x - 2 * dir, y: t.y + 1, dir: dir, minuterie: 1 });
      r.explosion = pas; r.marchesAvant = window.__marches.length; r.a = { x: t.x, y: t.y };
      bombeACePas = cfg.sabotage === 'bombe';
    }
    T.pas(1);
    t = B.t(n);
    /* La bombe saute PENDANT ce pas, apres le tour de la batisseuse (les taupes
       sont traitees dans l'ordre de naissance) : la marche posee a ce pas-la
       l'a ete avant l'explosion. Un premier jet du banc la comptait « apres ». */
    if (bombeACePas) { bombeACePas = false; r.marchesAvant = window.__marches.length; r.explosion = pas + 1; }
    if (!t.vivante) { r.mortAuPas = pas; break; }
    if (t.x < 0 || t.x > 479) r.hors++;
    if (t.x === 0 || t.x === 479) r.auBord++;
    if (r.explosion > 0 && pas >= r.explosion) {
      if (t.etat === E.BATIT) r.pasBatitApresExplosion++;
      if (r.chuteApres < 0 && t.etat === E.CHUTE) r.chuteApres = pas - r.explosion + 1;
    }
    if (t.etat !== E.BATIT) { if (r.finAuPas === undefined) { r.finAuPas = pas; r.etatFin = B.nom(t.etat); r.fin = { x: t.x, y: t.y, dir: t.dir }; } if (!cfg.sabotage) break; else continue; }
    r.pasBatit++;
    if (!T.solide(t.x, t.y)) r.sansAppui++;
    if (corps(t)) r.corpsDansLeSol++;
  }
  r.marches = window.__marches.slice();
  if (r.explosion > 0) r.marchesApresExplosion = r.marches.length - r.marchesAvant;
  /* la suite : coincee ou non ? */
  var demiTours = 0, dirPrec = B.t(n).dir, x0 = B.t(n).x, xMin = x0, xMax = x0;
  for (var k = 0; k < (cfg.suite || 0); k++) {
    T.pas(1); t = B.t(n);
    if (!t.vivante) break;
    if (t.dir !== dirPrec) { demiTours++; dirPrec = t.dir; }
    xMin = Math.min(xMin, t.x); xMax = Math.max(xMax, t.x);
  }
  t = B.t(n);
  r.suite = { demiTours: demiTours, course: xMax - xMin, corps: t.vivante ? corps(t) : 0 };
  r.final = { x: t.x, y: t.y, dir: t.dir, etat: B.nom(t.etat), vivante: t.vivante };
  r.depart = mx(depart);
  return r;
}

/* Sur le vrai niveau 3 : la plateforme basse (y=104) passe sous la plateforme
   haute (rangees 50 a 63) entre x=150 et x=175. Une batisseuse relancee trois
   fois vers la gauche monte dessous. */
function niveau3() {
  var T = window.__taupes, E = T.ETATS;
  T.charger(2); T.pause(true); T.fermerTerrier();
  var n = T.placer({ x: 236, y: 104, dir: -1 });
  var donnees = 0, pas;
  for (pas = 0; pas < 400; pas++) {
    var t = B.t(n);
    if (t.etat !== E.BATIT && donnees === 0) { if (T.donner(n, 'batisseuse')) donnees++; }
    else if (t.etat === E.BATIT && t.briques === 0 && donnees < 4) { if (T.donner(n, 'batisseuse')) donnees++; }
    T.pas(1);
    if (B.t(n).etat !== E.BATIT && donnees >= 2) break;
  }
  var a = B.t(n), demiTours = 0, dirPrec = a.dir, xMin = a.x, xMax = a.x;
  for (var k = 0; k < 600; k++) {
    T.pas(1); var u = B.t(n);
    if (!u.vivante) break;
    if (u.dir !== dirPrec) { demiTours++; dirPrec = u.dir; }
    xMin = Math.min(xMin, u.x); xMax = Math.max(xMax, u.x);
  }
  var f = B.t(n);
  return { donnees: donnees, arret: { x: a.x, y: a.y, etat: B.nom(a.etat) }, demiTours: demiTours, course: xMax - xMin,
           final: { x: f.x, y: f.y, etat: B.nom(f.etat), vivante: f.vivante }, stock: T.etat().stock.batisseuse };
}

/* Sur le vrai niveau 2 : une perceuse traverse la dalle (tunnel de 10 px de
   haut), puis une taupe recoit « batisseuse » au milieu du tunnel. Reste-t-elle
   coincee, et les suivantes passent-elles encore ? */
function niveau2Tunnel() {
  var T = window.__taupes, E = T.ETATS;
  T.charger(1); T.pause(true); T.fermerTerrier();
  var p = T.placer({ x: 226, y: 120, dir: 1 });
  T.donner(p, 'perceuse');
  var pas = 0;
  while (B.t(p).vivante && B.t(p).x < 300 && pas++ < 400) T.pas(1);      /* la perceuse est sortie de l'autre cote */
  var perce = B.colonneVide(250, 110, 119);
  var b = T.placer({ x: 236, y: 120, dir: 1 });
  var donne = T.donner(b, 'batisseuse');
  for (pas = 0; pas < 80; pas++) T.pas(1);
  var a = B.t(b), demiTours = 0, dirPrec = a.dir, xMin = a.x, xMax = a.x;
  var suivantes = [T.placer({ x: 150, y: 120, dir: 1 }), T.placer({ x: 164, y: 120, dir: 1 }), T.placer({ x: 178, y: 120, dir: 1 })];
  for (var k = 0; k < 400; k++) {
    T.pas(1); var u = B.t(b);
    if (u.vivante) { if (u.dir !== dirPrec) { demiTours++; dirPrec = u.dir; } xMin = Math.min(xMin, u.x); xMax = Math.max(xMax, u.x); }
  }
  var passees = suivantes.filter(function (n) { var t = B.t(n); return t.sauvee || t.x > 290; }).length;
  var f = B.t(b);
  return { perce: perce, donne: donne, demiTours: demiTours, course: xMax - xMin, passees: passees,
           batisseuse: { x: f.x, y: f.y, etat: B.nom(f.etat), vivante: f.vivante, sauvee: f.sauvee } };
}

module.exports = { scenario: scenario, espion: espion };

if (require.main === module) (function () {
  var avant = process.argv.indexOf('--avant') >= 0;
  var R = O.rapport('D3 batisseuse' + (avant ? ' — version de reference ' + O.REF_AVANT : ''));
  var nav, page;
  var sens = function (d) { return d > 0 ? 'droite' : 'gauche'; };
  var somme = function (l, k) { return l.reduce(function (a, v) { return a + v[k]; }, 0); };
  chromium.launch().then(function (n) { nav = n; return O.ouvrir(nav, { avant: avant }); })
  .then(function (p) { page = p; return page.evaluate(espion); })

  .then(function () {
    R.titre('au-dessus d\'un fosse de 20 px sans fond : elle doit continuer, sur ses propres marches');
    return [1, -1].reduce(function (suite, dir) {
      return suite.then(function () { return page.evaluate(scenario, { terrain: 'fosse', dir: dir, suite: 60 }); }).then(function (r) {
        R.dire(r.donne && r.marches.length === 12 && r.sansAppui === 0 && r.etatFin === 'MARCHE' && r.final.vivante &&
               somme(r.marches, 'deja') === 0 && somme(r.marches, 'hors') === 0,
          'sens ' + sens(dir) + ' : ' + r.marches.length + ' marches posees, ' + r.pasBatit + ' pas en BATIT, sans appui ' + r.sansAppui +
          ' fois, cases deja pleines ' + somme(r.marches, 'deja') + ', metier rendu en x=' + r.fin.x + ' y=' + r.fin.y + ' (' + r.etatFin +
          ', sens ' + sens(r.fin.dir) + '), vivante=' + r.final.vivante);
      });
    }, Promise.resolve());
  })

  .then(function () {
    R.titre('marche detruite sous ses pieds, au milieu du fosse : elle doit tomber');
    var cas = [];
    ['cercle', 'bombe'].forEach(function (s) { [1, -1].forEach(function (dir) { cas.push({ terrain: 'fosse', dir: dir, sabotage: s }); }); });
    return cas.reduce(function (suite, c) {
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        R.dire(r.explosion > 0 && r.marchesApresExplosion === 0 && r.chuteApres >= 1 && r.chuteApres <= 4 && !r.final.vivante,
          (c.sabotage === 'cercle' ? 'cratere de rayon 10 sous ses pieds' : 'vraie bombe portee par la taupe qui la suit') + ', sens ' + sens(c.dir) +
          ' : en x=' + r.a.x + ' y=' + r.a.y + ' ; apres l\'explosion ' + r.marchesApresExplosion + ' marche(s) posee(s) dans le vide, ' +
          r.pasBatitApresExplosion + ' pas encore en BATIT, ' + (r.chuteApres > 0 ? 'chute au bout de ' + r.chuteApres + ' pas' : 'aucune chute') +
          ', a la fin ' + JSON.stringify(r.final));
      });
    }, Promise.resolve());
  })

  .then(function () {
    R.titre('obstacle devant (paroi de 50 px de haut)');
    var cas = [];
    [4, 8, 14].forEach(function (e) { [1, -1].forEach(function (dir) { cas.push({ terrain: 'obstacle', ecart: e, dir: dir, suite: 80 }); }); });
    return cas.reduce(function (suite, c) {
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        R.dire(r.etatFin === 'MARCHE' && r.fin.dir === -c.dir && r.final.vivante && r.suite.course > 20,
          'paroi a ' + c.ecart + ' px, sens ' + sens(c.dir) + ' : ' + r.marches.length + ' marche(s), demi-tour en x=' + r.fin.x +
          ', repart a pied (course ' + r.suite.course + ' px)');
        /* Constat, pas un controle : les marches posees contre une paroi
           debordent dedans. Le masque ne change pas (ces cases etaient pleines),
           seule la couleur de la paroi est repeinte. Voir le rapport. */
        R.note('constat — paroi a ' + c.ecart + ' px, sens ' + sens(c.dir) + ' : ' + somme(r.marches, 'deja') +
          ' case(s) de marche posee(s) dans du plein (' + r.marches.filter(function (m) { return m.deja; }).length + ' marche(s) concernee(s))');
      });
    }, Promise.resolve());
  })

  .then(function () {
    R.titre('plafond bas (hauteur libre sous plafond, sol plat)');
    var cas = [];
    [12, 16, 22].forEach(function (h) { [1, -1].forEach(function (dir) { cas.push({ terrain: 'plafond', libre: h, dir: dir, suite: 300 }); }); });
    return cas.reduce(function (suite, c) {
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        var coincee = r.suite.demiTours > 100 && r.suite.course <= 2;
        R.dire(!coincee && r.corpsDansLeSol === 0 && r.suite.corps === 0 && r.final.vivante,
          libreTexte(c.libre) + ', sens ' + sens(c.dir) + ' : ' + r.marches.length + ' marche(s), corps dans le plafond pendant ' + r.corpsDansLeSol +
          ' pas de BATIT, metier rendu en y=' + r.fin.y + ' ; 300 pas plus tard : ' + r.suite.demiTours + ' demi-tours, course ' + r.suite.course +
          ' px, ' + r.suite.corps + ' case(s) du corps dans le plafond' + (coincee ? ' — COINCEE' : ''));
      });
    }, Promise.resolve());
    function libreTexte(h) { return h + ' px libres'; }
  })
  .then(function () {
    return page.evaluate(niveau3).then(function (r) {
      var coincee = r.demiTours > 100 && r.course <= 2;
      R.dire(!coincee, 'vrai niveau 3, batisseuse partie de x=236 vers la gauche sous la plateforme haute, ' + r.donnees + ' metiers donnes (stock restant ' +
        r.stock + ') : arret en ' + JSON.stringify(r.arret) + ' ; 600 pas plus tard ' + r.demiTours + ' demi-tours, course ' + r.course + ' px' +
        (coincee ? ' — COINCEE' : '') + ', ' + JSON.stringify(r.final));
    });
  })

  .then(function () {
    return page.evaluate(niveau2Tunnel).then(function (r) {
      var coincee = r.demiTours > 100 && r.course <= 2;
      R.dire(r.perce && r.donne && !coincee && r.passees === 3,
        'vrai niveau 2, batisseuse dans le tunnel de la perceuse (dalle percee=' + r.perce + ') : 400 pas plus tard ' + r.demiTours +
        ' demi-tours, course ' + r.course + ' px' + (coincee ? ' — COINCEE' : '') + ', ' + JSON.stringify(r.batisseuse) + ' ; ' +
        r.passees + '/3 marcheuses suivantes ont traverse le tunnel');
    });
  })
  .then(function () {
    R.titre('fin du stock de marches');
    return [1, -1].reduce(function (suite, dir) {
      return suite.then(function () { return page.evaluate(scenario, { terrain: 'plat', dir: dir, suite: 40 }); }).then(function (r) {
        R.dire(r.marches.length === 12 && r.pasBatit === 51 && r.etatFin === 'MARCHE' && r.fin.dir === -dir &&
               r.fin.y === 138 && Math.abs(r.fin.x - r.depart) === 24 && somme(r.marches, 'deja') === 0,
          'sens ' + sens(dir) + ' : ' + r.marches.length + ' marches en ' + r.pasBatit + ' pas, monte de ' + (150 - r.fin.y) + ' px, avance de ' +
          Math.abs(r.fin.x - r.depart) + ' px, puis ' + r.etatFin + ' en sens INVERSE (' + sens(r.fin.dir) + ')');
      });
    }, Promise.resolve())
    .then(function () {
      return page.evaluate(function () {
        var T = window.__taupes; B.nu(1); B.bloc(0, 150, 480, 50);
        var res = [];
        for (var i = 0; i < 5; i++) { var n = T.placer({ x: 60 + 40 * i, y: 150, dir: 1 }); res.push(T.donner(n, 'batisseuse')); }
        return { res: res, stock: T.etat().stock.batisseuse, annonce: document.getElementById('annonce').textContent };
      });
    }).then(function (r) {
      R.dire(r.res.join() === 'true,true,true,true,false' && r.stock === 0,
        'stock du metier (4 au niveau 2) : attributions ' + r.res.join(', ') + ', stock final ' + r.stock + ', annonce « ' + r.annonce + ' »');
    });
  })

  .then(function () {
    R.titre('bords du terrain');
    var cas = [
      { nom: 'vers le bord droit, depart x=465', terrain: 'bord', dir: 1, depart: 465, suite: 60 },
      { nom: 'vers le bord droit, depart x=466', terrain: 'bord', dir: 1, depart: 466, suite: 60 },
      { nom: 'vers le bord gauche, depart x=14', terrain: 'bord', dir: -1, depart: 465, suite: 60 },
      { nom: 'vers le bord gauche, depart x=13', terrain: 'bord', dir: -1, depart: 466, suite: 60 },
      { nom: 'vers le haut du terrain (sol en y=8)', terrain: 'haut', dir: 1, suite: 60 }
    ];
    return cas.reduce(function (suite, c) {
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        R.dire(r.hors === 0 && r.final.vivante && r.final.y >= 0 && r.final.x >= 0 && r.final.x <= 479,
          c.nom + ' : ' + r.marches.length + ' marche(s), ' + somme(r.marches, 'hors') + ' case(s) demandee(s) hors de la toile (rognees), taupe hors toile ' +
          r.hors + ' pas, sur la colonne de bord ' + r.auBord + ' pas, fin ' + r.etatFin + ' en x=' + r.fin.x + ' y=' + r.fin.y + ', puis ' + JSON.stringify(r.final));
      });
    }, Promise.resolve());
  })

  .then(function () {
    R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
