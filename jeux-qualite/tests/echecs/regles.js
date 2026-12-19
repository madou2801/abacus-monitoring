/*
 * Échecs — règles : génération des coups (perft sur les positions de référence),
 * fins de partie, notation française, machine.
 *
 *   node jeux-qualite/tests/echecs/regles.js
 *
 * Les comptes perft sont ceux publiés pour ces positions (position initiale,
 * « Kiwipete », et les positions 3 à 5 de la page Perft Results du wiki de
 * programmation d'échecs) : ils éprouvent le roque, la prise en passant, les
 * promotions et les clouages.
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../echecs/index.html');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage();
  const erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
  await page.goto(URL);
  const ev = (f, ...a) => page.evaluate(f, a);

  /* --- 1. perft --- */
  const PERFT = [
    ['position initiale', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
    ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['position 3 (en passant, clouages)', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['position 4 (promotions)', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]]
  ];
  for (const [nom, fen, attendus] of PERFT) {
    const obtenus = [];
    for (let d = 1; d <= attendus.length; d++) obtenus.push(await ev(([f, d]) => window.__echecs.perft(f, d), fen, d));
    dire(obtenus.join() === attendus.join(), '1 perft ' + nom + ' : ' + obtenus.join(', '));
  }

  /* --- 2. fins de partie --- */
  const fin = (fen) => ev(([f]) => window.__echecs.lireFen(f), fen);
  let r = await fin('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
  dire(r.fini && r.raison === 'mat' && r.vainqueur === -1, '2a mat du lion : les noirs gagnent');
  r = await fin('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  dire(r.fini && r.raison === 'pat' && r.vainqueur === 0, '2b pat : partie nulle');
  r = await fin('8/8/4k3/8/8/2B5/4K3/8 w - - 0 1');
  dire(r.fini && r.raison === 'materiel', '2c roi et fou contre roi : matériel insuffisant');
  r = await fin('8/8/4k3/2b5/8/2B5/4K3/8 w - - 0 1');
  dire(r.fini && r.raison === 'materiel', '2d fous de même couleur : matériel insuffisant');
  r = await fin('8/8/4k3/3b4/8/2B5/4K3/8 w - - 0 1');
  dire(!r.fini, '2e fous de couleurs opposées : la partie continue');
  r = await fin('8/8/4k3/8/8/2N5/4K3/3R4 w - - 100 80');
  dire(r.fini && r.raison === 'cinquante', '2f cinquante coups sans prise ni pion : nulle');
  r = await fin('4k3/8/8/8/8/8/8/4K2R b K - 0 1');
  dire(!r.fini && !r.echec, '2g position ordinaire : partie en cours, pas d’échec');

  /* --- 3. notation française --- */
  const leg = (fen) => ev(([f]) => window.__echecs.legaux(f), fen);
  let l = await leg('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  dire(l.includes('O-O') && l.includes('O-O-O') && l.includes('Txa8+') && l.includes('Rf1'), '3a roques et prise avec échec : ' + l.filter(s => /O-O|Txa8/.test(s)).join(' '));
  l = await leg('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
  dire(l.includes('Tad1') && l.includes('Thd1'), '3b désambiguïsation par colonne : ' + l.filter(s => /d1/.test(s)).join(' '));
  l = await leg('4k3/8/8/8/R7/8/8/R3K3 w - - 0 1');
  dire(l.includes('T4a2') && l.includes('T1a2'), '3c désambiguïsation par rangée (T4a2, T1a2)');
  l = await leg('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1');
  dire(['b8=D+', 'b8=T+', 'b8=F', 'b8=C'].every(s => l.includes(s)), '3d promotions : ' + l.filter(s => /b8/.test(s)).join(' '));
  l = await leg('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
  dire(l.includes('exd6'), '3e prise en passant : exd6');
  l = await leg('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
  dire(l.includes('O-O'), '3f roque permis quand rien ne l’empêche');
  l = await leg('4k3/8/8/8/8/8/5r2/4K2R w K - 0 1');
  dire(!l.includes('O-O'), '3g pas de roque à travers une case attaquée');
  l = await leg('4k3/8/8/8/8/8/8/r3K2R w K - 0 1');
  dire(!l.includes('O-O') && l.every(s => /^R/.test(s)), '3h en échec : pas de roque, seul le roi bouge (' + l.join(' ') + ')');

  /* --- 4. la machine --- */
  for (const niv of ['moyen', 'fort']) {
    const c = await ev(([n]) => window.__echecs.choisir('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', n), niv);
    dire(c === 'Dxf7#', '4a ' + niv + ' : voit le mat du berger (' + c + ')');
    const d = await ev(([n]) => window.__echecs.choisir('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', n), niv);
    dire(d === 'Td8#', '4b ' + niv + ' : mat du couloir (' + d + ')');
    const f = await ev(([n]) => window.__echecs.choisir('r3k2r/ppp2ppp/2n5/3q4/8/2N5/PPP2PPP/R2QKB1R w KQkq - 0 1', n), niv);
    dire(f === 'Cxd5', '4c ' + niv + ' : prend la dame en prise (' + f + ')');
  }
  const t0 = Date.now();
  const mil = await ev(() => { const c = window.__echecs.choisir('r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8', 'fort'); return [c, window.__echecs.bilan()]; });
  dire(mil[0] && mil[1].prof >= 4 && Date.now() - t0 < 4000, '4d expert en milieu de partie : ' + mil[0] + ', profondeur ' + mil[1].prof + ', ' + mil[1].ms + ' ms');
  const partie = await ev(() => {
    const E = window.__echecs; E.poser('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    for (let i = 0; i < 200; i++) {
      const st = E.etat(); if (st.fini) return { raison: st.raison, vainqueur: st.vainqueur, n: st.sans.length };
      E.jouerSan(E.choisir(st.fen, st.trait === 1 ? 'fort' : 'facile'));
    }
    return { raison: 'limite', n: 200 };
  });
  dire(partie.raison === 'mat' && partie.vainqueur === 1, '4e expert (blancs) contre débutant : ' + partie.raison + ' en ' + partie.n + ' demi-coups');

  dire(!erreurs.length, '5 aucune erreur dans la page' + (erreurs.length ? ' : ' + erreurs.join(' | ') : ''));
  await nav.close();
  console.log(ko ? '\nBANC EN ÉCHEC : ' + ko + ' contrôle(s)' : '\nTous les contrôles passent.');
  process.exit(ko ? 1 : 0);
})();
