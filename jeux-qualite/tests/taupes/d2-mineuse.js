/* D2 — La mineuse.
 *
 * Correction attaquee (341d4af) : la mineuse creuse HAUTEUR_TAUPE - 1 rangees
 * (avant : HAUTEUR_TAUPE, elle sapait la rangee ou elle posait le pied).
 *
 * A chaque pas passe en etat MINE on controle deux invariants :
 *   - l'appui : la case sous les pieds (x, y) est pleine ;
 *   - le corps : les cases que la taupe occupe a l'ecran sont vides. Le corps
 *     est dessine (peindreTaupe) de x-3 a x+2, rangees y-9 a y-2, avec le museau
 *     en x+3 ou x-4 selon le sens, rangees y-7 et y-6.
 * La rangee y-1 n'est pas controlee : derriere une mineuse qui descend, c'est
 * la marche de l'escalier qu'elle vient de tailler (un premier jet de ce banc
 * la comptait a tort comme « corps dans le sol »). La rangee y-10
 * (HAUTEUR_TAUPE au-dessus des pieds, non dessinee) est comptee a part, pour
 * information, de meme que les pas passes sur la colonne 0 ou 479, qui est
 * dans la toile mais au-dela de la borne de marche (1 a 478).
 *
 *   node jeux-qualite/tests/taupes/d2-mineuse.js [--avant]
 */
'use strict';
var chromium = require('playwright').chromium;
var O = require('./outils.js');

/* Execute dans la page. m(x) : miroir horizontal quand dir = -1. */
function scenario(cfg) {
  var T = window.__taupes, E = T.ETATS;
  var dir = cfg.dir;
  var mx = function (x, l) { return dir > 0 ? x : 480 - x - (l || 1); };
  var bloc = function (x, y, l, h) { B.bloc(mx(x, l), y, l, h); };
  B.nu(1);
  var depart, Y, c;
  if (cfg.terrain === 'plein') { bloc(0, 100, 480, 100); depart = 200; Y = 100; }
  else if (cfg.terrain === 'paroi') { bloc(0, 150, 480, 50); bloc(250, 60, 230, 90); depart = 249; Y = 150; }
  else if (cfg.terrain === 'montee') {            /* le sol monte de 1 px toutes les 2 colonnes */
    bloc(0, 150, 480, 50);
    for (c = 200; c < 480; c++) bloc(c, 150 - Math.min(40, Math.floor((c - 200) / 2)), 1, 60);
    depart = 198; Y = 150;
  }
  else if (cfg.terrain === 'descente') {          /* le sol descend de 1 px toutes les 2 colonnes */
    bloc(0, 100, 200, 100);
    for (c = 200; c < 480; c++) bloc(c, 100 + Math.min(40, Math.floor((c - 200) / 2)), 1, 60);
    depart = 198; Y = 100;
  }
  else if (cfg.terrain === 'fine') { bloc(100, 100, 280, 12); bloc(0, 160, 480, 40); depart = 200; Y = 100; }
  else if (cfg.terrain === 'bord') { bloc(0, 100, 480, 100); depart = 455; Y = 100; }
  var n = T.placer({ x: mx(depart), y: Y, dir: dir });
  var r = { ok: T.donner(n, 'mineuse'), pasMine: 0, appuiPerdu: 0, corpsDansLeSol: 0, tete10: 0,
            xMin: 1e9, xMax: -1e9, hors: 0, auBord: 0, avantPioche: 0, yMax: -1 };
  var t, pas, x, y, q;
  for (pas = 1; pas <= 2500; pas++) {
    T.pas(1);
    t = B.t(n);
    if (!t.vivante) { r.mortAuPas = pas; break; }
    r.xMin = Math.min(r.xMin, t.x); r.xMax = Math.max(r.xMax, t.x);
    if (t.x < 0 || t.x > 479) r.hors++;
    if (t.x === 0 || t.x === 479) r.auBord++;
    if (t.etat !== E.MINE) { r.finAuPas = pas; r.etatFin = B.nom(t.etat); r.fin = { x: t.x, y: t.y, dir: t.dir }; break; }
    r.pasMine++; r.yMax = t.y;
    if (!T.solide(t.x, t.y)) r.appuiPerdu++;
    var plein = 0;
    for (y = t.y - 9; y <= t.y - 2; y++) for (q = -3; q <= 2; q++) {
      x = t.x + q;
      if (x >= 0 && x < 480 && T.solide(x, y)) plein++;
    }
    x = t.dir > 0 ? t.x + 3 : t.x - 4;                       /* le museau */
    if (x >= 0 && x < 480 && (T.solide(x, t.y - 7) || T.solide(x, t.y - 6))) plein++;
    /* Les deux pas qui precedent le premier coup de pioche ne comptent pas :
       une taupe arretee contre une paroi la chevauche deja de 2 px a l'ecran
       (collision ponctuelle, valable pour toute marcheuse), mineuse ou non. */
    if (plein) { if (pas >= 3) r.corpsDansLeSol++; else r.avantPioche++; }
    if (T.solide(t.x, t.y - 10)) r.tete10++;
  }
  /* la suite : 150 pas pour voir ou elle retombe */
  for (var k = 0; k < 150; k++) { T.pas(1); t = B.t(n); if (!t.vivante) break; if (t.x < 0 || t.x > 479) r.hors++; }
  t = B.t(n);
  r.final = { x: t.x, y: t.y, dir: t.dir, etat: B.nom(t.etat), vivante: t.vivante };
  r.depart = { x: mx(depart), y: Y };
  return r;
}

/* Une mineuse suivie de six marcheuses, sur un plateau qui domine une terrasse :
   le tunnel debouche a flanc de falaise, 2 px au-dessus de la terrasse, si bien
   qu'il est praticable a la descente ET a la remontee. Un mur au bout de la
   terrasse renvoie tout le monde vers le tunnel. */
function cortege(cfg) {
  var T = window.__taupes, E = T.ETATS;
  var dir = cfg.dir;
  var mx = function (x, l) { return dir > 0 ? x : 480 - x - (l || 1); };
  var bloc = function (x, y, l, h) { B.bloc(mx(x, l), y, l, h); };
  B.nu(1);
  bloc(0, 100, 300, 100);            /* plateau, surface y=100 */
  bloc(300, 144, 180, 56);           /* terrasse, surface y=144 */
  bloc(440, 60, 40, 84);             /* mur au bout de la terrasse */
  var rangs = [T.placer({ x: mx(216), y: 100, dir: dir })];
  for (var k = 1; k <= cfg.suiveuses; k++) rangs.push(T.placer({ x: mx(216 - 14 * k), y: 100, dir: dir }));
  var r = { donne: T.donner(rangs[0], 'mineuse'), mineFinie: -1 };
  var suivi = rangs.map(function () { return { enBas: -1, remontee: -1, redescendue: -1, demiToursTunnel: 0, dirPrec: dir, chuteMax: 0, yPrec: 100 }; });
  var dansTunnel = function (x) { var u = dir > 0 ? x : 479 - x; return u >= 210 && u <= 305; };
  for (var pas = 1; pas <= cfg.pas; pas++) {
    T.pas(1);
    var ts = T.toutes();
    if (r.mineFinie < 0 && ts[rangs[0]].etat !== E.MINE) { r.mineFinie = pas; r.mineuseA = { x: ts[rangs[0]].x, y: ts[rangs[0]].y, etat: B.nom(ts[rangs[0]].etat) }; }
    rangs.forEach(function (n, i) {
      var t = ts[n], s = suivi[i];
      if (!t.vivante) { if (s.morte === undefined) s.morte = pas; return; }
      var u = dir > 0 ? t.x : 479 - t.x;
      if (s.enBas < 0 && u >= 330 && t.y === 144) s.enBas = pas;
      if (s.enBas > 0 && s.remontee < 0 && u <= 190 && t.y === 100) s.remontee = pas;
      if (s.remontee > 0 && s.redescendue < 0 && u >= 330 && t.y === 144) s.redescendue = pas;
      if (t.dir !== s.dirPrec) {
        /* un demi-tour dans le tunnel apres la fin du percement = un blocage */
        if (r.mineFinie > 0 && pas > r.mineFinie && dansTunnel(t.x) && t.etat === E.MARCHE) s.demiToursTunnel++;
        s.dirPrec = t.dir;
      }
      if (t.y - s.yPrec > s.chuteMax) s.chuteMax = t.y - s.yPrec;
      s.yPrec = t.y;
    });
  }
  r.suivi = suivi;
  r.vivantes = T.toutes().filter(function (t) { return t.vivante; }).length;
  /* profil du tunnel : hauteur libre au-dessus du plancher, colonne par colonne */
  var hMin = 1e9, marcheMax = 0, plancherPrec = null;
  for (var u = 216; u <= 299; u++) {
    var x = dir > 0 ? u : 479 - u, y = 60;
    while (y < 200 && T.solide(x, y)) y++;            /* on saute un eventuel toit… il n'y en a pas avant le plateau */
    /* plancher = premiere case pleine en partant du bas du tunnel */
    var plancher = 199; while (plancher > 0 && T.solide(x, plancher)) plancher--;   /* derniere case vide en remontant */
    plancher++;
    var libre = 0, yy = plancher - 1; while (yy >= 0 && !T.solide(x, yy)) { libre++; yy--; }
    if (libre < hMin) hMin = libre;
    if (plancherPrec !== null) marcheMax = Math.max(marcheMax, Math.abs(plancher - plancherPrec));
    plancherPrec = plancher;
  }
  r.hauteurLibreMin = hMin; r.marcheMax = marcheMax;
  return r;
}

/* Sur le vrai niveau 2 : sol plein jusqu'en bas. */
function niveau2(cfg) {
  var T = window.__taupes, E = T.ETATS;
  T.charger(1); T.pause(true);
  var donne = false, pas = 0, mineuse = -1;
  while (!T.etat().finie && pas < 4000) {
    var ts = T.toutes();
    if (!donne && ts.length && ts[0].etat === E.MARCHE && ts[0].x >= 150) { donne = T.donner(0, 'mineuse'); mineuse = 0; }
    T.pas(1); pas++;
  }
  var e = T.etat(), tt = T.toutes();
  return { pas: pas, sorties: e.sorties, mortes: tt.filter(function (t) { return !t.vivante && !t.sauvee; }).length,
           apparues: e.apparues, finie: e.finie, donne: donne };
}

if (require.main === module) (function () {
  var avant = process.argv.indexOf('--avant') >= 0;
  var R = O.rapport('D2 mineuse' + (avant ? ' — version de reference ' + O.REF_AVANT : ''));
  var nav, page;
  chromium.launch().then(function (n) { nav = n; return O.ouvrir(nav, { avant: avant }); })
  .then(function (p) { page = p; })
  .then(function () {
    R.titre('appui et corps de la mineuse, pas a pas');
    var noms = { plein: 'sol plein', paroi: 'depart au pied d\'une paroi', montee: 'pente montante', descente: 'pente descendante',
                 fine: 'plateforme fine (12 px)', bord: 'a 25 px du bord du niveau' };
    var cas = [];
    Object.keys(noms).forEach(function (t) { [1, -1].forEach(function (dir) { cas.push({ terrain: t, dir: dir }); }); });
    return cas.reduce(function (suite, c) {
      return suite.then(function () { return page.evaluate(scenario, c); }).then(function (r) {
        var attendu;
        if (c.terrain === 'fine') attendu = r.final.vivante && r.final.y === 160 && r.pasMine >= 30;          /* perce et retombe sur le sol du dessous */
        else if (c.terrain === 'bord') attendu = r.final.vivante && r.etatFin === 'MARCHE' && r.fin.dir === -c.dir;   /* demi-tour au bord */
        else attendu = r.pasMine >= 100;                                                                   /* descend longtemps */
        var ok = r.ok && r.appuiPerdu === 0 && r.corpsDansLeSol === 0 && r.hors === 0 && attendu;
        R.dire(ok, noms[c.terrain] + ', sens ' + (c.dir > 0 ? 'droite' : 'gauche') + ' : ' + r.pasMine + ' pas en MINE, descend de ' +
          (r.yMax - r.depart.y) + ' px, appui perdu ' + r.appuiPerdu + ' fois, corps dans le sol ' + r.corpsDansLeSol +
          ' fois apres le premier coup de pioche (' + r.avantPioche + ' avant ; rangee y-10 pleine ' + r.tete10 + ' fois), hors toile ' + r.hors + ', sur la colonne de bord ' + r.auBord + ' pas, fin : ' +
          (r.mortAuPas ? 'morte au pas ' + r.mortAuPas : r.etatFin + ' en x=' + r.fin.x + ' y=' + r.fin.y) +
          ', puis ' + JSON.stringify(r.final));
      });
    }, Promise.resolve());
  })
  .then(function () {
    R.titre('une mineuse suivie de six marcheuses : tunnel praticable dans les deux sens ?');
    return [1, -1].reduce(function (suite, dir) {
      return suite.then(function () { return page.evaluate(cortege, { dir: dir, suiveuses: 6, pas: 3000 }); }).then(function (r) {
        var s = r.suivi;
        var descendues = s.filter(function (v) { return v.enBas > 0; }).length;
        var remontees = s.filter(function (v) { return v.remontee > 0; }).length;
        var redescendues = s.filter(function (v) { return v.redescendue > 0; }).length;
        var blocages = s.reduce(function (a, v) { return a + v.demiToursTunnel; }, 0);
        var chute = Math.max.apply(null, s.map(function (v) { return v.chuteMax; }));
        var sens = dir > 0 ? 'droite' : 'gauche';
        R.dire(r.donne && r.mineFinie > 0 && r.mineuseA.etat !== 'MORTE', 'sens ' + sens + ' : la mineuse debouche au pas ' + r.mineFinie + ' en ' + JSON.stringify(r.mineuseA));
        R.dire(r.vivantes === 7, 'sens ' + sens + ' : ' + r.vivantes + ' taupes vivantes sur 7 apres 3000 pas');
        R.dire(descendues === 7, 'sens ' + sens + ' : ' + descendues + '/7 ont descendu le tunnel jusqu\'a la terrasse');
        R.dire(remontees === 7, 'sens ' + sens + ' : ' + remontees + '/7 ont remonte le tunnel jusqu\'au plateau (sens inverse)');
        R.dire(redescendues === 7, 'sens ' + sens + ' : ' + redescendues + '/7 l\'ont redescendu une seconde fois');
        R.dire(blocages === 0, 'sens ' + sens + ' : ' + blocages + ' demi-tour dans le tunnel une fois le percement fini');
        R.dire(r.hauteurLibreMin >= 9 && r.marcheMax <= 4, 'sens ' + sens + ' : hauteur libre minimale du tunnel ' + r.hauteurLibreMin +
          ' px (corps : 9), plus grande marche du plancher ' + r.marcheMax + ' px (montee possible : 6, descente : 4), plus grande descente d\'un pas ' + chute + ' px');
      });
    }, Promise.resolve());
  })
  .then(function () {
    R.titre('pour information : mineuse laissee a elle-meme sur le vrai niveau 2 (sol plein jusqu\'en bas)');
    return page.evaluate(niveau2, {}).then(function (r) {
      R.note('metier donne=' + r.donne + ' ; apres ' + r.pas + ' pas : ' + r.sorties + ' sauvee(s), ' + r.mortes + ' morte(s) sur ' + r.apparues +
        ' — le tunnel debouche sous le niveau et la file qui suit y tombe');
    });
  })
  /* Le banc voit-il le defaut d'origine ? On le remet sur une copie en memoire. */
  .then(function () {
    if (avant) return;
    R.titre('contre-epreuve : copie ou la mineuse creuse de nouveau HAUTEUR_TAUPE rangees');
    return O.ouvrir(nav, { transformer: function (html) {
      return O.remplacer(html, 'creuserRect(mx, t.y - HAUTEUR_TAUPE + 2, 10, HAUTEUR_TAUPE - 1);',
                               'creuserRect(mx, t.y - HAUTEUR_TAUPE + 2, 10, HAUTEUR_TAUPE);');
    } }).then(function (copie) {
      return copie.evaluate(scenario, { terrain: 'plein', dir: 1 }).then(function (r) {
        R.dire(r.pasMine <= 6, 'avec l\'ancienne hauteur, la mineuse quitte son metier apres ' + r.pasMine +
          ' pas (' + r.etatFin + ') : le banc detecte bien le defaut que la correction visait');
        return copie.close();
      });
    });
  })
  .then(function () {
    R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
    return R.fin(nav);
  })
  .catch(function (e) { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
})();
