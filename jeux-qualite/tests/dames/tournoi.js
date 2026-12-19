/*
 * Dames — force des trois niveaux par tournoi (long : une dizaine de minutes).
 *
 *   node jeux-qualite/tests/dames/tournoi.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../dames/index.html');
(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage();
  await page.goto(URL);
  const duel = (a, b, parties) => page.evaluate(({ a, b, parties }) => {
    const D = window.__dames; const r = { a: 0, b: 0, nul: 0, tMax: 0, profs: [], demi: 0 };
    for (let g = 0; g < parties; g++) {
      const blancA = g % 2 === 0; let e = D.etatInitial(), n = 0;
      while (!e.fini && n < 240) {
        const niveau = (e.trait === 1) === blancA ? a : b;
        const t0 = performance.now(); const c = D.choisirCoup(e, niveau); const dt = performance.now() - t0;
        if (niveau === a) { if (dt > r.tMax) r.tMax = dt; const bl = D.bilan(); if (bl.prof) r.profs.push(bl.prof); }
        e = D.jouerCoup(e, c); n++;
      }
      r.demi += n;
      if (!e.fini || e.vainqueur === 0) r.nul++;
      else if ((e.vainqueur === 1) === blancA) r.a++; else r.b++;
    }
    r.profMoy = r.profs.length ? (r.profs.reduce((x, y) => x + y, 0) / r.profs.length).toFixed(1) : '-';
    r.profMin = r.profs.length ? Math.min(...r.profs) : '-'; delete r.profs;
    r.tMax = Math.round(r.tMax); return r;
  }, { a, b, parties });
  const t1 = await duel('moyen', 'facile', 30);
  console.log((t1.a > t1.b * 3 ? 'ok    ' : 'ECHEC ') + 'Habitué contre Débutant sur 30 parties : ' + JSON.stringify(t1));
  const t2 = await duel('fort', 'moyen', 14);
  console.log((t2.a > t2.b ? 'ok    ' : 'ECHEC ') + 'Expert contre Habitué sur 14 parties : ' + JSON.stringify(t2));
  console.log((t2.tMax < 900 ? 'ok    ' : 'ECHEC ') + 'budget de l’Expert : ' + t2.tMax + ' ms au pire, profondeur moyenne ' + t2.profMoy + ' (min ' + t2.profMin + ')');
  await nav.close();
})();
