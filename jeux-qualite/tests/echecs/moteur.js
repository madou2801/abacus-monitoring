/*
 * Échecs — bancs complémentaires du moteur, sans le modifier : perft profonds
 * sur les six positions de référence, coups légaux (clouages, échec double),
 * mat et pat, roques, prise en passant, promotions, répétition, cinquante
 * coups, positions mortes, symétrie de l'évaluation, annulation, sauvegarde
 * et rechargement (y compris sauvegardes hostiles ou corrompues).
 *
 *   node jeux-qualite/tests/echecs/moteur.js
 *
 * Tout passe par le crochet d'essai window.__echecs de la page, ouverte en
 * fichier. Les comptes perft sont ceux publiés par la page « Perft Results »
 * du wiki Chess Programming (positions 1 à 6, et la position 4 en miroir).
 *
 * Les lignes « CONSTAT » décrivent un défaut connu, reproduit exprès et
 * documenté dans RAPPORT.md, qui attend la revue indépendante du moteur avant
 * d'être corrigé : elles ne sont ni « ok » ni « ECHEC ». Si le défaut
 * disparaît (correction faite), la ligne le dit et le banc échoue, pour qu'on
 * mette à jour ce banc et le rapport.
 */
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../../../echecs/index.html');
const INITIALE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let ko = 0, n = 0;
const dire = (ok, t) => { n++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const constat = (present, t, corrige) => {
  if (present) console.log('CONSTAT ' + t);
  else dire(false, corrige);
};

(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await ctx.newPage();
  const erreurs = []; page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(URL);
  /* à deux sur le même écran : la machine ne joue jamais d'elle-même */
  await page.selectOption('#selMode', 'duo');
  const ev = (f, ...a) => page.evaluate(f, a);
  const leg = (fen) => ev(([f]) => window.__echecs.legaux(f), fen);
  const fin = (fen) => ev(([f]) => window.__echecs.lireFen(f), fen);
  const poser = (fen) => ev(([f]) => window.__echecs.poser(f), fen);
  const jouer = (liste) => ev(([l]) => l.map((s) => window.__echecs.jouerSan(s)), liste);
  const E = () => ev(() => window.__echecs.etat());
  const tri = (l) => l.slice().sort().join(' ');

  /* ================= 1. perft ================= */
  const PERFT = [
    ['position initiale', INITIALE, [20, 400, 8902, 197281, 4865609]],
    ['Kiwipete (position 2)', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862, 4085603]],
    ['position 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
    ['position 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
    ['position 4 en miroir', 'r2q1rk1/pP1p2pp/Q4n2/bbp1p3/Np6/1B3NBn/pPPP1PPP/R3K2R b KQ - 0 1', [6, 264, 9467, 422333]],
    ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379, 2103487]],
    ['position 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890, 3894594]]
  ];
  for (const [nom, fen, attendus] of PERFT) {
    const obtenus = []; const t0 = Date.now();
    for (let d = 1; d <= attendus.length; d++) obtenus.push(await ev(([f, d]) => window.__echecs.perft(f, d), fen, d));
    dire(obtenus.join() === attendus.join(), '1 perft ' + nom + ', profondeurs 1 à ' + attendus.length + ' : ' + obtenus.join(', ') + ' (' + (Date.now() - t0) + ' ms)');
  }

  /* ================= 2. coups légaux, mat, pat ================= */
  let l = await leg(INITIALE);
  dire(l.length === 20, '2a position initiale : 20 coups légaux');
  l = await leg('4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1');
  dire(tri(l) === 'Rd1 Rd2 Rf1 Rf2', '2b fou cloué sur la colonne du roi : il ne bouge pas (' + l.join(' ') + ')');
  l = await leg('4k3/8/8/8/8/5n2/6B1/r3K3 w - - 0 1');
  dire(tri(l) === 'Re2 Rf2', '2c échec double (tour et cavalier) : seul le roi bouge, Fxf3 refusé (' + l.join(' ') + ')');
  l = await leg('4k3/8/8/8/8/8/3q4/4K3 w - - 0 1');
  dire(tri(l) === 'Rf1 Rxd2', '2d dame non protégée en d2 qui fait échec : le roi la prend ou va en f1, jamais en d1, e2 ou f2 attaquées (' + l.join(' ') + ')');
  let r = await fin('6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1');
  dire(r.fini && r.raison === 'mat' && r.vainqueur === 1, '2e mat à l’étouffée : les blancs gagnent');
  r = await fin('k7/8/1Q6/8/8/8/8/7K b - - 0 1');
  dire(r.fini && r.raison === 'pat' && r.vainqueur === 0 && !r.echec, '2f pat (roi en a8, dame en b6) : nulle, pas d’échec');
  r = await fin('4k3/8/8/8/8/8/3PP3/q3K3 w - - 0 1');
  dire(!r.fini && r.echec, '2g échec qui n’est pas mat : partie en cours');
  r = await fin('7k/8/8/8/8/8/5PPP/6K1 b - - 0 1');
  dire(!r.fini && !r.echec, '2h roi seul qui peut bouger : ni pat ni mat');

  /* ================= 3. roques ================= */
  l = await leg('4k3/8/8/8/8/8/6r1/4K2R w K - 0 1');
  dire(!l.includes('O-O'), '3a pas de petit roque quand la case d’arrivée g1 est attaquée');
  l = await leg('4k3/8/8/8/8/8/1r6/R3K3 w Q - 0 1');
  dire(l.includes('O-O-O'), '3b grand roque permis quand seule b1 (que le roi ne traverse pas) est attaquée');
  l = await leg('4k3/8/8/8/8/8/3r4/R3K3 w Q - 0 1');
  dire(!l.includes('O-O-O'), '3c pas de grand roque quand d1 (case de passage) est attaquée');
  l = await leg('r3k2r/8/8/8/8/8/8/RN2K1NR w KQkq - 0 1');
  dire(!l.includes('O-O') && !l.includes('O-O-O'), '3d pas de roque quand une pièce est entre le roi et la tour');
  l = await leg('4k3/8/8/8/8/8/8/4K3 w K - 0 1');
  dire(!l.includes('O-O'), '3e droit de roque sans tour en h1 (FEN incohérente) : pas de roque');
  await poser('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  await jouer(['Re2', 'Re7', 'Re1', 'Re8']);
  l = await leg();
  dire(!l.includes('O-O') && !l.includes('O-O-O'), '3f le roi est parti et revenu : plus de roque (' + (await E()).fen + ')');
  await poser('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  await jouer(['Th2', 'Th7', 'Th1', 'Th8']);
  l = await leg();
  dire(!l.includes('O-O') && l.includes('O-O-O'), '3g la tour h1 est partie et revenue : plus de petit roque, le grand reste');
  await poser('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  await jouer(['Txa8+']);
  l = await leg();
  r = await E();
  dire(!l.includes('O-O-O') && / [Kk]+ /.test(r.fen) && r.fen.split(' ')[2] === 'Kk', '3h tour prise en a8 : les noirs perdent le grand roque, les blancs le leur (droits ' + r.fen.split(' ')[2] + ')');
  await poser('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  await jouer(['O-O']);
  r = await E();
  dire(r.fen.indexOf('r3k2r/8/8/8/8/8/8/R4RK1 b kq') === 0, '3i petit roque : roi en g1, tour en f1, droits blancs perdus (' + r.fen + ')');
  await jouer(['O-O-O']);
  r = await E();
  dire(r.fen.indexOf('2kr3r/8/8/8/8/8/8/R4RK1 w - ') === 0, '3j grand roque noir : roi en c8, tour en d8 (' + r.fen + ')');

  /* ================= 4. prise en passant ================= */
  l = await leg('8/8/8/KPp4r/8/8/8/7k w - c6 0 1');
  dire(!l.includes('bxc6') && l.includes('b6'), '4a prise en passant refusée : elle ouvrirait la rangée entre le roi a5 et la tour h5');
  l = await leg('7K/8/8/3pP3/8/8/1b6/k7 w - d6 0 1');
  dire(!l.includes('exd6') && !l.includes('e6'), '4b pion cloué en diagonale (fou b2, roi h8) : ni exd6 ni e6');
  l = await leg('8/8/8/4k3/3Pp3/8/8/4K3 b - d3 0 1');
  dire(l.includes('exd3'), '4c la prise en passant pare l’échec donné par le pion qui vient d’avancer (exd3)');
  await poser('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
  await jouer(['e4']);
  const avecEp = await leg();
  await poser('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
  await jouer(['e4', 'Rd7', 'Rd1']);
  const sansEp = await leg();
  dire(avecEp.includes('dxe3') && !sansEp.includes('dxe3'), '4d prise en passant possible juste après e2-e4, plus un coup plus tard');
  await poser('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
  await jouer(['e4', 'dxe3']);
  r = await E();
  dire(r.fen.indexOf('4k3/8/8/8/8/4p3/8/4K3 w') === 0, '4e après dxe3 en passant, le pion e4 a disparu (' + r.fen + ')');

  /* ================= 5. promotions ================= */
  l = await leg('r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1');
  const avec = ['bxa8=D+', 'bxa8=T+', 'bxa8=F', 'bxa8=C'], sans = ['b8=D+', 'b8=T+', 'b8=F', 'b8=C'];
  dire(avec.concat(sans).every((s) => l.includes(s)), '5a promotion en quatre pièces, avec et sans prise : ' + l.filter((s) => /8=/.test(s)).join(' '));
  const valeurs = [];
  for (const [san, attendu] of [['bxa8=D', 5], ['bxa8=T', 4], ['bxa8=F', 3], ['bxa8=C', 2], ['b8=D', 5], ['b8=T', 4], ['b8=F', 3], ['b8=C', 2]]) {
    await poser('r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1');
    const ok = (await jouer([san]))[0];
    const b = (await E()).b;
    valeurs.push(ok && b[san.indexOf('x') > 0 ? 0 : 1] === attendu && b[9] === 0);
  }
  dire(valeurs.every(Boolean), '5b chacune des huit promotions jouée pose la bonne pièce et ôte le pion (' + valeurs.map((v) => v ? '✓' : '✗').join('') + ')');
  await poser('4k3/8/8/8/8/8/1p6/R3K3 b - - 0 1');
  await jouer(['bxa1=C']);
  r = await E();
  dire(r.b[56] === -2 && r.sans[0] === 'bxa1=C', '5c promotion noire avec prise, sous-promotion en cavalier (' + r.sans[0] + ')');

  /* ================= 6. répétition ================= */
  await poser(INITIALE);
  const aller = ['Cf3', 'Cf6', 'Cg1', 'Cg8', 'Cf3', 'Cf6', 'Cg1', 'Cg8'];
  await jouer(aller.slice(0, 7));
  const avant6 = await E();
  await jouer(aller.slice(7));
  r = await E();
  dire(!avant6.fini && r.fini && r.raison === 'repetition' && r.vainqueur === 0, '6a la position initiale revient une troisième fois : nulle par répétition (pas avant)');
  /* une prise en passant impossible ne distingue pas deux positions */
  await poser('4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1');
  await jouer(['e4', 'Rd8', 'Ta2', 'Re8', 'Ta1', 'Rd8', 'Ta2', 'Re8', 'Ta1']);
  r = await E();
  dire(r.fini && r.raison === 'repetition', '6b après e2-e4 sans pion noir pour prendre en passant, la case e3 notée dans la FEN ne compte pas : troisième occurrence au 9e demi-coup');
  /* une prise en passant possible, si */
  await poser('4k3/8/8/8/3p4/8/4P3/R3K3 w - - 0 1');
  const cycle = ['Rd8', 'Ta2', 'Re8', 'Ta1'];
  await jouer(['e4'].concat(cycle, cycle));
  const neuf = await E();
  await jouer(cycle);
  r = await E();
  dire(!neuf.fini && r.fini && r.raison === 'repetition', '6c avec dxe3 en passant possible, la première position est distincte : la répétition vient au 13e demi-coup, pas au 9e');

  /* ================= 7. cinquante coups ================= */
  await poser('4k3/8/8/8/8/8/4P3/R3K3 w - - 99 80');
  await jouer(['Ta2']);
  r = await E();
  dire(r.fini && r.raison === 'cinquante', '7a centième demi-coup sans prise ni pion : nulle');
  await poser('4k3/8/8/8/8/8/4P3/R3K3 w - - 99 80');
  await jouer(['e3']);
  r = await E();
  dire(!r.fini && / 0 80$/.test(r.fen), '7b un coup de pion remet le compteur à zéro (' + r.fen + ')');
  await poser('4k3/8/8/8/8/8/r3P3/R3K3 w - - 99 80');
  await jouer(['Txa2']);
  r = await E();
  dire(!r.fini && / 0 80$/.test(r.fen), '7c une prise remet le compteur à zéro');
  await poser('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 99 80');
  await jouer(['Td8']);
  r = await E();
  dire(r.fini && r.raison === 'mat' && r.vainqueur === 1, '7d un mat donné au centième demi-coup reste un mat');

  /* ================= 8. positions mortes ================= */
  const MORTES = [
    ['roi contre roi', '8/8/4k3/8/8/8/4K3/8 w - - 0 1', true],
    ['roi et fou contre roi', '8/8/4k3/8/8/2B5/4K3/8 w - - 0 1', true],
    ['roi et cavalier contre roi', '8/8/4k3/8/8/2n5/4K3/8 w - - 0 1', true],
    ['fous de même couleur (un de chaque camp)', '8/8/4k3/2b5/8/2B5/4K3/8 w - - 0 1', true],
    ['trois fous de même couleur', '8/8/4k3/2b5/3B4/2B5/4K3/8 w - - 0 1', true],
    ['fous de couleurs opposées', '8/8/4k3/3b4/8/2B5/4K3/8 w - - 0 1', false],
    ['cavalier contre cavalier (mat possible avec l’aide de l’adversaire)', '8/8/4k3/3n4/8/2N5/4K3/8 w - - 0 1', false],
    ['deux cavaliers contre roi', '8/8/4k3/8/8/2NN4/4K3/8 w - - 0 1', false],
    ['roi et pion contre roi', '8/8/4k3/8/8/2P5/4K3/8 w - - 0 1', false]
  ];
  for (const [nom, fen, morte] of MORTES) {
    r = await fin(fen);
    dire(morte ? (r.fini && r.raison === 'materiel') : !r.fini, '8 ' + nom + ' : ' + (morte ? 'nulle, matériel insuffisant' : 'la partie continue'));
  }
  await poser('8/8/4k3/3n4/8/8/4K3/1R6 w - - 0 1');
  await jouer(['Tb6+', 'Cxb6']);
  r = await E();
  dire(r.fini && r.raison === 'materiel', '8 la prise de la dernière tour laisse roi et cavalier contre roi : nulle aussitôt');

  /* ================= 9. évaluation : symétrie ================= */
  const miroir = (fen) => {
    const p = fen.split(' ');
    const rangs = p[0].split('/').reverse().map((x) => x.replace(/[a-z]/gi, (c) => c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
    const d = p[2] === '-' ? '-' : p[2].split('').map((c) => c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()).sort((a, b) => 'KQkq'.indexOf(a) - 'KQkq'.indexOf(b)).join('');
    const ep = p[3] === '-' ? '-' : p[3][0] + (9 - +p[3][1]);
    return [rangs.join('/'), p[1] === 'w' ? 'b' : 'w', d, ep, p[4], p[5]].join(' ');
  };
  const sym = [];
  for (const [, fen] of PERFT) {
    const a = await ev(([f]) => window.__echecs.evaluer(f), fen), b = await ev(([f]) => window.__echecs.evaluer(f), miroir(fen));
    sym.push(a + '/' + b);
    if (a !== -b) sym.push('✗');
  }
  dire(!sym.includes('✗') && sym[0] === '0/0', '9 évaluation symétrique (blancs/noirs échangés et échiquier retourné) : ' + sym.join(' '));

  /* ================= 10. annulation ================= */
  await poser(INITIALE);
  await jouer(['e4', 'd5', 'exd5', 'Dxd5', 'Cc3']);
  for (let k = 0; k < 5; k++) await page.click('#btnAnnuler');
  r = await E();
  dire(r.fen === INITIALE && r.sans.length === 0 && r.historique === 0 && await page.isDisabled('#btnAnnuler'), '10a cinq annulations ramènent à la position initiale, bouton grisé');
  await poser(INITIALE);
  await jouer(aller);
  const sc = (await E()).score.n;
  await page.click('#btnAnnuler');
  r = await E();
  const apresAnn = r;
  await jouer(['Cg8']);
  r = await E();
  dire(!apresAnn.fini && apresAnn.score.n === sc - 1 && r.fini && r.raison === 'repetition', '10b annuler la répétition la retire du score ; rejouer le même coup la retrouve (compte des positions intact)');
  await poser('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
  await jouer(['e4', 'Rd7']);
  await page.click('#btnAnnuler');
  l = await leg();
  dire(l.includes('dxe3'), '10c annuler rétablit le droit de prendre en passant');
  await poser('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  await jouer(['Rf1']);
  await page.click('#btnAnnuler');
  l = await leg();
  dire(l.includes('O-O') && l.includes('O-O-O'), '10d annuler un coup de roi rétablit les droits de roque');

  /* ================= 11. sauvegarde et rechargement ================= */
  await poser(INITIALE);
  await page.click('#btnPartie');
  await jouer(['e4', 'c5', 'Cf3', 'd6', 'd4', 'cxd4', 'Cxd4', 'Cf6', 'Cc3', 'a6']);
  const avant11 = await E();
  await page.reload();
  r = await E();
  dire(r.fen === avant11.fen && r.sans.join() === avant11.sans.join() && r.historique === 10 && r.mode === 'duo', '11a rechargement : position, feuille et historique identiques (' + r.sans.length + ' coups)');
  await page.click('#btnAnnuler');
  r = await E();
  dire(r.sans.length === 9 && r.historique === 9 && r.trait === -1 && r.fen.indexOf('rnbqkb1r/pp2pppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R b KQkq') === 0, '11b après rechargement, l’annulation fonctionne (' + r.fen + ')');
  await page.click('#btnPartie');
  await jouer(aller.slice(0, 7));
  await page.reload();
  await jouer(['Cg8']);
  r = await E();
  dire(r.fini && r.raison === 'repetition', '11c le compte des répétitions survit au rechargement');
  await page.click('#btnPartie');
  await jouer(['f3', 'e5', 'g4']);
  await page.reload();
  r = await E();
  dire(r.sans.join(' ') === 'f3 e5 g4', '11d partie en cours sauvée au coup près');
  await jouer(['Dh4']);
  await page.reload();
  r = await E();
  dire(r.fen === INITIALE && r.sans.length === 0, '11e une partie terminée (mat) n’est pas reprise au rechargement : échiquier neuf');

  const sauv = (o) => JSON.stringify(Object.assign({ mode: 'duo', depart: INITIALE, coups: [] }, o));
  const HOSTILES = [
    ['texte non JSON', '{mode:'],
    ['JSON nul', 'null'],
    ['nombre', '42'],
    ['tableau', '[]'],
    ['départ sans roi', sauv({ depart: '8/8/8/8/8/8/8/8 w - - 0 1' })],
    ['deux rois blancs', sauv({ depart: '4k3/8/8/8/8/8/8/K3K3 w - - 0 1' })],
    ['dix-sept pièces blanches', sauv({ depart: 'rnbqkbnr/pppppppp/8/8/8/P7/PPPPPPPP/RNBQKBNR w KQkq - 0 1' })],
    ['pion sur la première rangée', sauv({ depart: '4k3/8/8/8/8/8/8/P3K3 w - - 0 1' })],
    ['camp sans le trait en échec', sauv({ depart: '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1' })],
    ['droits de roque sans tour', sauv({ depart: '4k3/8/8/8/8/8/8/4K3 w K - 0 1' })],
    ['FEN trop longue', sauv({ depart: INITIALE + ' '.repeat(120) })],
    ['FEN illisible', sauv({ depart: 'xyz' })],
    ['FEN non chaîne', sauv({ depart: { a: 1 } })],
    ['coups non tableau', sauv({ coups: 'e2e4' })],
    ['coup non tableau', sauv({ coups: ['e2e4'] })],
    ['coup illégal', sauv({ coups: [[52, 28, 0], [12, 20, 0], [60, 44, 0]] })],
    ['promotion inventée', sauv({ coups: [[52, 36, 9]] })],
    ['indices hors échiquier', sauv({ coups: [[-1, 99, 0]] })],
    ['trop de coups (1 201)', sauv({ coups: Array.from({ length: 1201 }, () => [62, 45, 0]) })],
    ['clé __proto__', '{"__proto__":{"fini":true},"mode":"duo","depart":"' + INITIALE + '","coups":[[52,36,0]],"score":{"__proto__":{"1":5}}}']
  ];
  let tenus = 0; const lacunes = [];
  for (const [nom, h] of HOSTILES) {
    await page.evaluate((h) => localStorage.setItem('echecs.v1', h), h);
    await page.reload();
    r = await E();
    const neufOk = r.fen === INITIALE || (nom === 'clé __proto__' && r.sans.join() === 'e4');
    if (neufOk && !erreurs.length) tenus++; else lacunes.push(nom + ' → ' + r.fen);
  }
  dire(tenus === HOSTILES.length, '11f sauvegardes hostiles ou corrompues (' + tenus + '/' + HOSTILES.length + ') : rejetées sans erreur de script' + (lacunes.length ? ' — ' + lacunes.join(' ; ') : ''));
  const SCORES = [
    [{ '1': -5, '2': 'x', n: 1e9 }, '0/0/0'], [{ '1': 3.7, '2': NaN, n: null }, '3/0/0'], [[1, 2, 3], '0/0/0'], ['12', '0/0/0']
  ];
  const sco = [];
  for (const [s, attendu] of SCORES) {
    await page.evaluate((h) => localStorage.setItem('echecs.v1', h), sauv({ score: s }));
    await page.reload();
    r = await E();
    sco.push([r.score['1'], r.score['2'], r.score.n].join('/') + (([r.score['1'], r.score['2'], r.score.n].join('/') === attendu) ? '' : ' (attendu ' + attendu + ')'));
  }
  dire(sco.every((s) => s.indexOf('attendu') < 0), '11g scores hostiles bornés à des entiers de 0 à 99 999 : ' + sco.join(', '));
  await page.evaluate((h) => localStorage.setItem('echecs.v1', h), sauv({ mode: 'reseau', niveau: 'dieu', couleur: 7 }));
  await page.reload();
  r = await E();
  dire(r.mode === 'ia' && r.niveau === 'moyen' && r.couleur === 1, '11h mode, niveau et couleur inconnus : valeurs par défaut (' + [r.mode, r.niveau, r.couleur].join(', ') + ')');

  /* Défaut connu, documenté (RAPPORT.md, D1) : la case de prise en passant
     d'une FEN n'est pas vérifiée. Une sauvegarde forgée avec « e3 » permet
     au pion d2 de « prendre en passant » en e3 en ôtant la pièce de e2 — ici
     le roi blanc lui-même. */
  await page.evaluate((h) => localStorage.setItem('echecs.v1', h), sauv({ depart: '4k3/8/8/8/8/8/3PK3/8 w - e3 0 1', coups: [[51, 44, 0]] }));
  await page.reload();
  r = await E();
  const sansRoi = r.b.indexOf(6) < 0;
  constat(sansRoi && r.sans[0] === 'dxe3',
    '11i D1 — sauvegarde forgée « 4k3/8/8/8/8/8/3PK3/8 w - e3 0 1 » + coup d2-e3 : acceptée, « dxe3 » en passant ôte le roi blanc (FEN obtenue ' + r.fen + '). Non corrigé : attend la revue du moteur.',
    '11i D1 n’est plus reproduit (FEN obtenue ' + r.fen + ') : mettre à jour ce banc et RAPPORT.md');
  await page.evaluate(() => localStorage.removeItem('echecs.v1'));

  dire(!erreurs.length, '12 aucune erreur dans la page' + (erreurs.length ? ' : ' + erreurs.join(' | ') : ''));
  await nav.close();
  console.log(ko ? '\nBANC EN ÉCHEC : ' + ko + ' contrôle(s) sur ' + n : '\nTous les contrôles passent (' + n + ').');
  process.exit(ko ? 1 : 0);
})();
