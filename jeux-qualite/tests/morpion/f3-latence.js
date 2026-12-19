/* F3 — Latence du niveau fort du morpion 11 x 11, avant / apres.
 *
 * Corpus : positions tirees au hasard dans le voisinage des signes (graine
 * fixe), en trois familles — ouverture (2 a 6 signes), milieu (12 a 24), dense
 * (40 a 70) — sans gain ni parade immediats (dans ces cas chooseMove repond
 * avant toute recherche, en moins d'une milliseconde).
 * Mesure : duree de chooseMove, ancienne et nouvelle version ALTERNEES sur
 * chaque position dans le meme passage (la machine est partagee).
 *
 *   node jeux-qualite/tests/morpion/f3-latence.js             sous Node
 *   node jeux-qualite/tests/morpion/f3-latence.js --navigateur   dans Chromium
 *   options : --positions 40 (par famille)  --plafond 400 (ms, code de sortie)
 */
'use strict';
var o = require('./outils.js');
var J = o.journal();

function option(nom, defaut) { var i = process.argv.indexOf('--' + nom); return i >= 0 ? Number(process.argv[i + 1]) : defaut; }
var PAR_FAMILLE = option('positions', 40), PLAFOND = option('plafond', 400);
var NAVIGATEUR = process.argv.indexOf('--navigateur') >= 0;
var FAMILLES = [['ouverture', 2, 6], ['milieu', 12, 24], ['dense', 40, 70]];

function corpus() {
  var tirage = o.alea(4242), m = o.moteur(o.lireActuel()), tout = [];
  FAMILLES.forEach(function (f) {
    var liste = [], garde = 0;
    while (liste.length < PAR_FAMILLE && garde++ < PAR_FAMILLE * 80) {
      var coups = o.positionAuHasard(m, 11, 5, f[1] + ((tirage() * (f[2] - f[1] + 1)) | 0), tirage);
      if (!coups) continue;
      var moi = o.auTrait(coups), cand = m.candidats(), cases = m.cases(), direct = false;
      for (var i = 0; i < cand.length && !direct; i++) {
        cases[cand[i]] = moi; if (m.ligne(cand[i])) direct = true;
        cases[cand[i]] = 3 - moi; if (m.ligne(cand[i])) direct = true;
        cases[cand[i]] = 0;
      }
      if (!direct) liste.push(coups);
    }
    tout.push({ nom: f[0], positions: liste });
  });
  return tout;
}

function ligne(nom, t) {
  return nom + ' : mediane ' + o.mediane(t).toFixed(1) + ' ms, p95 ' + o.centile(t, 95).toFixed(1) + ' ms, maximum ' +
    Math.max.apply(null, t).toFixed(1) + ' ms (' + t.length + ' positions)';
}

function rapport(mesures) {
  var tousAvant = [], tousApres = [], inachevees = 0, total = 0;
  mesures.forEach(function (f) {
    J.note(ligne('avant  ' + f.nom, f.avant));
    J.note(ligne('actuel ' + f.nom, f.apres) + ' ; passes de profondeur 3 achevees : ' + f.achevees + '/' + f.apres.length);
    tousAvant = tousAvant.concat(f.avant); tousApres = tousApres.concat(f.apres);
    inachevees += f.apres.length - f.achevees; total += f.apres.length;
  });
  J.note(ligne('avant  ENSEMBLE', tousAvant));
  J.note(ligne('actuel ENSEMBLE', tousApres));
  var pire = Math.max.apply(null, tousApres);
  J.dire(pire <= PLAFOND, 'F3 pire cas actuel ' + pire.toFixed(1) + ' ms (plafond du banc ' + PLAFOND + ' ms ; budget du jeu 250 ms)');
  J.dire(o.mediane(tousApres) <= o.mediane(tousAvant), 'F3 mediane actuelle ' + o.mediane(tousApres).toFixed(1) + ' ms <= mediane d\'avant ' + o.mediane(tousAvant).toFixed(1) + ' ms');
  J.note('passes de profondeur 3 interrompues par le budget : ' + inachevees + '/' + total);
  J.finir('F3 latence morpion');
}

function sousNode() {
  var A = o.moteur(o.lireAvant(), { hasard: o.alea(1) }), B = o.moteur(o.lireActuel(), { hasard: o.alea(1) });
  A.niveau('fort'); B.niveau('fort');
  var chrono = function (m, coups) {
    o.rejouer(m, 11, 5, coups);
    var t = process.hrtime.bigint();
    m.choisir(o.auTrait(coups));
    return Number(process.hrtime.bigint() - t) / 1e6;
  };
  /* Echauffement : le compilateur a la volee fausserait les premieres mesures. */
  var c = corpus();
  c[1].positions.slice(0, 6).forEach(function (p) { chrono(A, p); chrono(B, p); });
  rapport(c.map(function (f) {
    var r = { nom: f.nom, avant: [], apres: [], achevees: 0 };
    f.positions.forEach(function (p, k) {
      /* Ordre alterne d'une position a l'autre. */
      if (k % 2) { r.apres.push(chrono(B, p)); r.avant.push(chrono(A, p)); }
      else { r.avant.push(chrono(A, p)); r.apres.push(chrono(B, p)); }
      if (B.derniere() && B.derniere().profondeur === 3) r.achevees++;
    });
    return r;
  }));
}

/* Dans Chromium : la page reelle, a laquelle on greffe une fonction de mesure. */
function dansChromium() {
  var chromium = require('playwright').chromium;
  var G = require(require('path').resolve(__dirname, '..', 'outils', 'page-grille.js'));
  var GREFFE = [
    '  window.__mesure = function (coups) {',
    '    N = 11; ALIGN = 5; cells = new Int8Array(121); buildWindows(); level = "fort";',
    '    for (var i = 0; i < coups.length; i++) cells[coups[i]] = 1 + (i % 2);',
    '    var t = performance.now(), c = chooseMove(1 + (coups.length % 2));',
    '    return { ms: performance.now() - t, coup: c, prof: (typeof derniereRecherche !== "undefined" && derniereRecherche) ? derniereRecherche.profondeur : 3 };',
    '  };', ''].join('\n');
  var greffer = function (html) { var k = html.lastIndexOf('})();'); return html.slice(0, k) + GREFFE + html.slice(k); };
  var http = require('http');
  var srv = http.createServer(function (req, res) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(greffer(/avant/.test(req.url) ? o.lireAvant() : o.lireActuel()));
  });
  var nav;
  return new Promise(function (r) { srv.listen(0, '127.0.0.1', r); })
    .then(function () { return chromium.launch(); })
    .then(function (n) { nav = n; return Promise.all([nav.newPage(), nav.newPage()]); })
    .then(function (pages) {
      var base = 'http://127.0.0.1:' + srv.address().port;
      return pages[0].goto(base + '/avant').then(function () { return pages[1].goto(base + '/actuel'); }).then(function () {
        var c = corpus(), mesures = [], suite = Promise.resolve();
        var mesurer = function (page, coups) { return page.evaluate(function (x) { return window.__mesure(x); }, coups); };
        c[1].positions.slice(0, 6).forEach(function (p) { suite = suite.then(function () { return mesurer(pages[0], p); }).then(function () { return mesurer(pages[1], p); }); });
        c.forEach(function (f) {
          var r = { nom: f.nom, avant: [], apres: [], achevees: 0 };
          mesures.push(r);
          f.positions.forEach(function (p, k) {
            var avant = function () { return mesurer(pages[0], p).then(function (x) { r.avant.push(x.ms); }); };
            var apres = function () { return mesurer(pages[1], p).then(function (x) { r.apres.push(x.ms); if (x.prof === 3) r.achevees++; }); };
            suite = suite.then(k % 2 ? apres : avant).then(k % 2 ? avant : apres);
          });
        });
        return suite.then(function () { return nav.close(); }).then(function () { srv.close(); rapport(mesures); });
      });
    });
}

if (NAVIGATEUR) dansChromium().catch(function (e) { console.error(e); process.exit(1); });
else sousNode();
