/*
 * Échecs — petit tournoi entre les trois niveaux de la machine.
 *
 *   node jeux-qualite/tests/echecs/tournoi.js      (cinq à dix minutes)
 *
 * Chaque partie part de la position initiale ; les couleurs alternent. Les
 * parties se jouent quatre à la fois, chacune dans son propre navigateur
 * (un processus par partie : la recherche est limitée par l'horloge, il ne
 * faut pas que deux parties se partagent un même processus). Une partie qui
 * dépasse 160 demi-coups est arbitrée sur l'évaluation du moteur : avance
 * d'au moins 300 centipions → gain, sinon nulle ; c'est dit dans la sortie.
 *
 * Limite connue de la mesure : chaque coup est demandé par le crochet
 * choisir(fen, niveau), qui repart de la FEN : la machine n'y connaît pas
 * les positions déjà vues et n'évite donc pas la répétition comme elle le
 * fait en partie réelle (choisirCoup reçoit alors l'état complet). La
 * répétition est quand même détectée et arbitrée par l'état de la page.
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const URL = 'file://' + path.resolve(__dirname, '../../../echecs/index.html');
const INITIALE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const NOMS = { facile: 'débutant', moyen: 'habitué', fort: 'expert' };
const LIMITE = { facile: 400, moyen: 900, fort: 1600 };
const PLAFOND = 160;
const PARALLELE = Math.max(1, Math.min(4, os.cpus().length));
let ko = 0, n = 0;
const dire = (ok, t) => { n++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

/* [blancs, noirs] ; quatre parties par appariement, deux de chaque couleur */
const PARTIES = [];
for (const [a, b] of [['facile', 'moyen'], ['moyen', 'fort'], ['facile', 'fort']]) {
  for (let k = 0; k < 4; k++) PARTIES.push(k % 2 ? [b, a] : [a, b]);
}

async function partie(blancs, noirs) {
  const nav = await chromium.launch();
  const erreurs = [];
  try {
    const page = await nav.newPage();
    page.on('pageerror', (e) => erreurs.push(e.message));
    await page.goto(URL);
    await page.selectOption('#selMode', 'duo');
    await page.evaluate((f) => window.__echecs.poser(f), INITIALE);
    const temps = { facile: [], moyen: [], fort: [] };
    let illegal = 0;
    for (let ply = 0; ply < PLAFOND; ply++) {
      const r = await page.evaluate(([b, nn]) => {
        const E = window.__echecs, st = E.etat();
        if (st.fini) return { fini: true, raison: st.raison, vainqueur: st.vainqueur, n: st.sans.length };
        const niv = st.trait === 1 ? b : nn;
        const t0 = performance.now(), c = E.choisir(st.fen, niv), ms = performance.now() - t0;
        return { niv, ms, joue: c ? E.jouerSan(c) : false, prof: E.bilan().prof };
      }, [blancs, noirs]);
      if (r.fini) return { blancs, noirs, raison: r.raison, vainqueur: r.vainqueur, n: r.n, temps, illegal, erreurs };
      temps[r.niv].push(r.ms);
      if (!r.joue) { illegal++; break; }
    }
    const st = await page.evaluate(() => { const s = window.__echecs.etat(); return { fini: s.fini, raison: s.raison, vainqueur: s.vainqueur, n: s.sans.length, ev: window.__echecs.evaluer(s.fen) }; });
    if (st.fini) return { blancs, noirs, raison: st.raison, vainqueur: st.vainqueur, n: st.n, temps, illegal, erreurs };
    return { blancs, noirs, raison: 'arbitrée (évaluation ' + st.ev + ')', vainqueur: st.ev >= 300 ? 1 : st.ev <= -300 ? -1 : 0, n: st.n, temps, illegal, erreurs };
  } finally { await nav.close(); }
}

(async () => {
  const t0 = Date.now();
  const resultats = [];
  let suivant = 0;
  async function ouvrier() {
    while (suivant < PARTIES.length) {
      const i = suivant++;
      const r = await partie(PARTIES[i][0], PARTIES[i][1]);
      resultats[i] = r;
      console.log('       partie ' + (i + 1) + ' : ' + NOMS[r.blancs] + ' (blancs) – ' + NOMS[r.noirs] + ' (noirs) : ' +
        (r.vainqueur === 1 ? '1-0' : r.vainqueur === -1 ? '0-1' : '½-½') + ', ' + r.raison + ', ' + r.n + ' demi-coups');
    }
  }
  await Promise.all(Array.from({ length: PARALLELE }, ouvrier));

  /* points par appariement */
  const points = {};
  const tous = { facile: [], moyen: [], fort: [] };
  let illegaux = 0, erreurs = [];
  for (const r of resultats) {
    const cle = [r.blancs, r.noirs].sort().join('-');
    points[cle] = points[cle] || {};
    const pb = r.vainqueur === 1 ? 1 : r.vainqueur === 0 ? 0.5 : 0;
    points[cle][r.blancs] = (points[cle][r.blancs] || 0) + pb;
    points[cle][r.noirs] = (points[cle][r.noirs] || 0) + 1 - pb;
    for (const k in r.temps) tous[k] = tous[k].concat(r.temps[k]);
    illegaux += r.illegal; erreurs = erreurs.concat(r.erreurs);
  }
  const score = (a, b) => (points[[a, b].sort().join('-')] || {})[b] || 0;
  dire(illegaux === 0 && erreurs.length === 0, '1 ' + resultats.length + ' parties jouées jusqu’au bout, aucun coup refusé, aucune erreur de script (' + PARALLELE + ' parties à la fois, ' + Math.round((Date.now() - t0) / 1000) + ' s)');
  for (const niv of ['facile', 'moyen', 'fort']) {
    const t = tous[niv];
    if (!t.length) continue;
    const moy = Math.round(t.reduce((a, b) => a + b, 0) / t.length), max = Math.round(Math.max.apply(null, t));
    dire(max <= LIMITE[niv] + 500, '2 ' + NOMS[niv] + ' : ' + t.length + ' coups, temps moyen ' + moy + ' ms, maximum ' + max + ' ms (limite ' + LIMITE[niv] + ' ms)');
  }
  /* Seuils volontairement modestes (quatre parties par appariement) : le plus
     fort doit marquer plus de la moitié des points. Les scores exacts sont
     affichés, c'est la mesure. */
  dire(score('facile', 'moyen') > 2, '3 habitué contre débutant : ' + score('facile', 'moyen') + ' / 4');
  dire(score('moyen', 'fort') > 2, '3 expert contre habitué : ' + score('moyen', 'fort') + ' / 4');
  dire(score('facile', 'fort') > 2, '3 expert contre débutant : ' + score('facile', 'fort') + ' / 4');
  console.log(ko ? '\nBANC EN ÉCHEC : ' + ko + ' contrôle(s) sur ' + n : '\nTous les contrôles passent (' + n + ').');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
