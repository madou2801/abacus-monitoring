/*
 * Échecs — la machine : temps de calcul par niveau sur des positions chargées,
 * profondeur atteinte, tactiques élémentaires, et un défaut connu de la
 * recherche (D2, voir RAPPORT.md), reproduit sans être corrigé.
 *
 *   node jeux-qualite/tests/echecs/ia.js
 *
 * Les temps sont MESURÉS sur la machine qui lance le banc (ils s'affichent) :
 * la recherche s'arrête sur une limite d'horloge (400 ms débutant, 900 ms
 * habitué, 1 600 ms expert), le contrôle vérifie que le dépassement reste
 * borné. Le petit tournoi entre niveaux est dans tournoi.js (plus long).
 */
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../../../echecs/index.html');
let ko = 0, n = 0;
const dire = (ok, t) => { n++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
const constat = (present, t, corrige) => { if (present) console.log('CONSTAT ' + t); else dire(false, corrige); };

/* Positions chargées : beaucoup de coups, beaucoup de prises possibles
   (Kiwipete, positions 5 et 6 du wiki Chess Programming, un gambit dame
   refusé, une finale de tours et pions, la position initiale). */
const POSITIONS = [
  ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'],
  ['pos6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10'],
  ['pos5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'],
  ['GDR', 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ - 0 8'],
  ['finale', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'],
  ['initiale', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1']
];
const LIMITE = { facile: 400, moyen: 900, fort: 1600 };
const NOMS = { facile: 'débutant', moyen: 'habitué', fort: 'expert' };
const ESSAIS = 2;

(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage();
  const erreurs = []; page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(URL);
  await page.selectOption('#selMode', 'duo');
  const choisir = (fen, niv) => page.evaluate(([f, n]) => {
    const t0 = performance.now();
    const c = window.__echecs.choisir(f, n);
    const b = window.__echecs.bilan();
    return { coup: c, mur: Math.round(performance.now() - t0), ms: b.ms, prof: b.prof, noeuds: b.noeuds };
  }, [fen, niv]);

  /* ================= 1. temps et profondeur par niveau ================= */
  for (const niv of ['facile', 'moyen', 'fort']) {
    const mesures = [];
    for (const [nom, fen] of POSITIONS) {
      for (let k = 0; k < ESSAIS; k++) mesures.push(Object.assign({ nom }, await choisir(fen, niv)));
    }
    const murs = mesures.map((m) => m.mur), profs = mesures.map((m) => m.prof), nds = mesures.map((m) => m.noeuds);
    const moy = Math.round(murs.reduce((a, b) => a + b, 0) / murs.length), max = Math.max.apply(null, murs);
    const kn = Math.round(nds.reduce((a, b) => a + b, 0) / mesures.reduce((a, m) => a + Math.max(1, m.ms), 0));
    const tous = mesures.every((m) => typeof m.coup === 'string' && m.coup.length >= 2);
    console.log('       ' + NOMS[niv] + ' : ' + mesures.map((m) => m.nom + ' ' + m.coup + ' p' + m.prof + ' ' + m.mur + ' ms').join(' · '));
    dire(tous && max <= LIMITE[niv] + 500,
      '1 ' + NOMS[niv] + ' (limite ' + LIMITE[niv] + ' ms) sur ' + mesures.length + ' recherches : moyenne ' + moy + ' ms, maximum ' + max + ' ms, profondeur ' +
      Math.min.apply(null, profs) + ' à ' + Math.max.apply(null, profs) + ', environ ' + kn + '000 nœuds/s');
  }

  /* ================= 2. tactiques ================= */
  /* le mat de Légal : la position s'obtient en jouant la partie */
  const legal = await page.evaluate(() => {
    const E = window.__echecs; E.poser('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    ['e4', 'e5', 'Cf3', 'd6', 'Fc4', 'Fg4', 'Cc3', 'g6', 'Cxe5', 'Fxd1'].forEach((s) => E.jouerSan(s));
    return E.etat().fen;
  });
  const TACTIQUES = [
    ['mat en un (berger)', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', ['Dxf7#']],
    ['mat en deux (mat de Légal : Fxf7+ Re7 Cd5#)', legal, ['Fxf7+']],
    ['fourchette de cavalier roi-dame', '2q1k3/8/8/1N6/8/8/8/4K3 w - - 0 1', ['Cd6+']],
    ['parer la menace de mat du couloir (Ta1#)', '6k1/5ppp/8/8/8/8/r4PPP/6K1 w - - 0 1', ['f3', 'f4', 'g3', 'g4', 'h3', 'h4', 'Rf1']]
  ];
  for (const niv of ['moyen', 'fort']) {
    for (const [nom, fen, bons] of TACTIQUES) {
      const c = await choisir(fen, niv);
      dire(bons.includes(c.coup), '2 ' + NOMS[niv] + ' — ' + nom + ' : ' + c.coup + ' (profondeur ' + c.prof + ', ' + c.mur + ' ms)');
    }
  }
  /* le débutant, lui, se trompe parfois : sur vingt essais du mat en un, il ne le trouve pas toujours */
  let trouves = 0;
  for (let k = 0; k < 20; k++) if ((await choisir(TACTIQUES[0][1], 'facile')).coup === 'Dxf7#') trouves++;
  dire(trouves >= 5 && trouves <= 20, '2 débutant — mat en un trouvé ' + trouves + ' fois sur 20 (coup au hasard dans 30 % des cas, bruit sur l’évaluation)');

  /* ================= 3. défaut connu D2 ================= */
  /* Le mat du couloir Td8# au centième demi-coup est un mat (contrôlé dans
     moteur.js, 7d) ; mais la recherche renvoie 0 pour toute position dont le
     compteur atteint 100 avant de regarder s'il reste des coups : elle voit
     ce mat comme une nulle et ne le joue pas. */
  const fen99 = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 99 80', fen0 = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 80';
  const a = await choisir(fen0, 'fort'), b1 = await choisir(fen99, 'fort'), b2 = await choisir(fen99, 'moyen');
  dire(a.coup === 'Td8#', '3 contrôle : compteur à 0, l’expert joue le mat Td8#');
  constat(b1.coup !== 'Td8#' && b2.coup !== 'Td8#',
    '3 D2 — même position, compteur des cinquante coups à 99 : expert ' + b1.coup + ', habitué ' + b2.coup + ' au lieu de Td8# (la recherche voit le mat comme une nulle). Non corrigé : attend la revue du moteur.',
    '3 D2 n’est plus reproduit (expert ' + b1.coup + ', habitué ' + b2.coup + ') : mettre à jour ce banc et RAPPORT.md');

  dire(!erreurs.length, '4 aucune erreur dans la page' + (erreurs.length ? ' : ' + erreurs.join(' | ') : ''));
  await nav.close();
  console.log(ko ? '\nBANC EN ÉCHEC : ' + ko + ' contrôle(s) sur ' + n : '\nTous les contrôles passent (' + n + ').');
  process.exit(ko ? 1 : 0);
})();
