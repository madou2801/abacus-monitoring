/*
 * Dames — perft 1 à 6, cas de règles, 500 parties contre une implémentation de référence, nulles, antisymétrie.
 *
 *   node jeux-qualite/tests/dames/regles.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../dames/index.html');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

/* Implémentation de référence, écrite autrement que celle du jeu : en
   coordonnées (rangée, colonne), sans table de rayons, sans modifier le
   damier (la case de départ est traitée comme vide par exception, les pièces
   prises sont une liste). `immediat` simule la règle FAUSSE où une pièce
   prise disparaît aussitôt, pour vérifier que le cas se présente vraiment. */
function refCoups(p, camp, immediat) {
  const dans = (r, c) => r >= 0 && r < 10 && c >= 0 && c < 10;
  const D = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const rafles = [];
  for (let sq = 0; sq < 100; sq++) {
    if (Math.sign(p[sq]) !== camp) continue;
    const dame = Math.abs(p[sq]) === 2;
    const occupe = (x, pris) => x !== sq && p[x] !== 0 && !(immediat && pris.includes(x));
    const explorer = (r, c, pris, chemin) => {
      let suite = false;
      for (const [dr, dc] of D) {
        if (!dame) {
          const tr = r + 2 * dr, tc = c + 2 * dc;
          if (!dans(tr, tc)) continue;
          const m = (r + dr) * 10 + c + dc, t = tr * 10 + tc;
          if (Math.sign(p[m]) === -camp && !pris.includes(m) && !occupe(t, pris)) { suite = true; explorer(tr, tc, pris.concat(m), chemin.concat(t)); }
        } else {
          let k = 1;
          while (dans(r + k * dr, c + k * dc) && !occupe((r + k * dr) * 10 + c + k * dc, pris)) k++;
          if (!dans(r + k * dr, c + k * dc)) continue;
          const m = (r + k * dr) * 10 + c + k * dc;
          if (Math.sign(p[m]) !== -camp || pris.includes(m)) continue;
          let j = k + 1;
          while (dans(r + j * dr, c + j * dc) && !occupe((r + j * dr) * 10 + c + j * dc, pris)) {
            suite = true; explorer(r + j * dr, c + j * dc, pris.concat(m), chemin.concat((r + j * dr) * 10 + c + j * dc)); j++;
          }
        }
      }
      if (!suite && pris.length) rafles.push({ de: sq, chemin, pris });
    };
    explorer(Math.floor(sq / 10), sq % 10, [], []);
  }
  if (rafles.length) {
    const max = Math.max(...rafles.map(x => x.pris.length));
    return rafles.filter(x => x.pris.length === max).map(x => x.de + ':' + x.chemin.join('-')).sort();
  }
  const out = [];
  for (let sq = 0; sq < 100; sq++) {
    if (Math.sign(p[sq]) !== camp) continue;
    const r = Math.floor(sq / 10), c = sq % 10;
    if (Math.abs(p[sq]) === 1) {
      for (const dc of [-1, 1]) { const tr = r - camp, tc = c + dc; if (dans(tr, tc) && p[tr * 10 + tc] === 0) out.push(sq + ':' + (tr * 10 + tc)); }
    } else {
      for (const [dr, dc] of D) { let k = 1; while (dans(r + k * dr, c + k * dc) && p[(r + k * dr) * 10 + c + k * dc] === 0) { out.push(sq + ':' + ((r + k * dr) * 10 + c + k * dc)); k++; } }
    }
  }
  return out.sort();
}

(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1200, height: 900 } });
  const erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
  await page.goto(URL);
  await page.selectOption('#selMode', 'duo');

  /* --- 0. perft : nombres publiés pour le damier de cent cases --- */
  const perft = await page.evaluate(() => {
    const D = window.__dames;
    const compter = (e, n) => { if (e.fini) return 0; const cs = D.coupsLegaux(e.p, e.trait); if (n === 1) return cs.length; let t = 0; for (const c of cs) t += compter(D.jouerCoup(e, c), n - 1); return t; };
    const out = []; const t0 = performance.now();
    for (let n = 1; n <= 6; n++) out.push(compter(D.etatInitial(), n));
    return { out, ms: Math.round(performance.now() - t0) };
  });
  dire(perft.out.join(',') === '9,81,658,4265,27117,167140', '0 perft 1 à 6 depuis la position initiale : ' + perft.out.join(', ') + ' (attendu 9, 81, 658, 4265, 27117, 167140) en ' + perft.ms + ' ms');

  /* --- 1. cas posés à la main (cases en notation Manoury, 1 à 50) --- */
  const cas = await page.evaluate(() => {
    const D = window.__dames, N = (n) => D.caseNumero(n), num = (p) => D.numero(p);
    const pos = (pieces) => { const p = []; for (let i = 0; i < 100; i++) p.push(0); for (const k in pieces) p[N(+k)] = pieces[k]; return p; };
    const lire = (cs) => cs.map(c => num(c.de) + (c.pris.length ? 'x' : '-') + c.chemin.map(num).join(c.pris.length ? 'x' : '-')).sort();
    const etat = (pieces, trait, extra) => { const e = D.etatInitial(); e.p = pos(pieces); e.trait = trait; e.vus = {}; Object.assign(e, extra || {}); return e; };
    const r = {};
    r.arriere = lire(D.coupsLegaux(pos({ 28: 1, 33: -1 }), 1));                 /* pion blanc en 28, noir derrière lui en 33, 39 libre */
    r.majorite = lire(D.coupsLegaux(pos({ 28: 1, 22: -1, 23: -1, 12: -1 }), 1)); /* 28x19 ne prend qu'une pièce, 28x17x8 en prend deux */
    r.obligatoire = lire(D.coupsLegaux(pos({ 28: 1, 32: 1, 23: -1 }), 1));
    r.dameLoin = lire(D.coupsLegaux(pos({ 46: 2, 28: -1 }), 1));               /* dame en 46, pion en 28 sur la grande diagonale */
    r.dameBloquee = lire(D.coupsLegaux(pos({ 46: 2, 28: -1, 23: -1 }), 1));    /* deux pièces accolées : pas de prise */
    r.passage = (() => { const e = etat({ 12: 1, 8: -1, 9: -1 }, 1); const cs = D.coupsLegaux(e.p, 1); const n = D.jouerCoup(e, cs[0]); return { coups: lire(cs), piece: n.p[N(14)], rangee: n.p.slice(0, 10).filter(x => x).length }; })();
    r.promotion = (() => { const e = etat({ 7: 1, 40: -1 }, 1); const cs = D.coupsLegaux(e.p, 1); const c = cs.find(x => num(x.vers) === 1); const n = D.jouerCoup(e, c); return n.p[N(1)]; })();
    r.capture = (() => { const e = etat({ 28: 1, 23: -1 }, 1); const n = D.jouerCoup(e, D.coupsLegaux(e.p, 1)[0]); return [n.fini, n.vainqueur, n.raison]; })();
    r.blocage = (() => { const e = etat({ 6: -1, 11: 1, 17: 1, 22: 1, 50: 1 }, 1); const cs = D.coupsLegaux(e.p, 1); const c = cs.find(x => num(x.de) === 50); const n = D.jouerCoup(e, c); return [n.fini, n.vainqueur, n.raison, lire(D.coupsLegaux(n.p, -1)).length]; })();
    /* répétition : deux dames vont et viennent */
    r.repetition = (() => {
      let e = etat({ 50: 2, 1: -2, 46: 1, 5: -1 }, 1); e.vus = {}; let n = 0;
      const va = (de, vers) => { const c = D.coupsLegaux(e.p, e.trait).find(x => num(x.de) === de && num(x.vers) === vers); e = D.jouerCoup(e, c); n++; };
      const tours = [[50, 44], [1, 7], [44, 50], [7, 1]];
      while (!e.fini && n < 40) { const t = tours[n % 4]; va(t[0], t[1]); }
      return [e.fini, e.vainqueur, e.raison, n];
    })();
    /* 25 coups : dames qui se promènent sans jamais répéter trois fois — on force le compteur */
    r.vingtcinq = (() => { const e = etat({ 46: 2, 5: -2, 50: 1, 1: -1, 45: 1, 6: -1 }, 1, { sansProgres: 49 }); const c = D.coupsLegaux(e.p, 1).find(x => num(x.de) === 46); const n = D.jouerCoup(e, c); const e2 = etat({ 46: 2, 5: -2, 50: 1, 1: -1, 45: 1, 6: -1 }, 1, { sansProgres: 49 }); const cp = D.coupsLegaux(e2.p, 1).find(x => num(x.de) === 45); const n2 = D.jouerCoup(e2, cp); return [n.fini, n.raison, n.sansProgres, n2.fini, n2.sansProgres]; })();
    /* finales : la règle se déclenche au bon compte, pas avant */
    r.finales = (() => {
      const joue = (pieces, limite) => {
        let e = etat(pieces, 1); e.finaleClasse = 0; let n = 0;
        /* premier coup : la classe naît, puis on compte */
        while (!e.fini && n < 80) {
          /* un coup tranquille : pas de prise offerte, pas de troisième répétition */
          const cs = D.coupsLegaux(e.p, e.trait); let suivant = null;
          for (let k = 0; k < cs.length && !suivant; k++) {
            const x = D.jouerCoup(e, cs[(k + n * 7 + 3) % cs.length]);
            if (x.raison === 'repetition' || x.raison === 'capture' || x.raison === 'blocage') continue;
            if (!x.fini && D.coupsLegaux(x.p, x.trait)[0].pris.length) continue;
            suivant = x;
          }
          if (!suivant) return ['impasse', n];
          e = suivant; n++;
        }
        return [e.raison, n, e.finale, e.finaleClasse];
      };
      return { trois: joue({ 47: 2, 48: 2, 49: 2, 3: -2 }), deux: joue({ 47: 2, 49: 2, 3: -2 }), un: joue({ 48: 2, 3: -2 }), hors: (() => { const e = etat({ 46: 2, 47: 2, 48: 2, 49: 2, 5: -2 }, 1); return D.jouerCoup(e, D.coupsLegaux(e.p, 1)[0]).finaleClasse; })() };
    })();
    return r;
  });
  dire(cas.arriere.join() === '28x39', '1a un pion prend en arrière : ' + cas.arriere);
  dire(cas.majorite.join() === '28x17x8', '1b rafle majoritaire : la prise de deux pièces s’impose (' + cas.majorite + ')');
  dire(cas.obligatoire.join() === '28x19', '1c prise obligatoire : seul ' + cas.obligatoire + ' est permis, les coups simples sont écartés');
  dire(cas.dameLoin.join() === '46x23,46x19,46x14,46x10,46x5'.split(',').sort().join(), '1d dame volante : prise à distance et pose libre derrière (' + cas.dameLoin.join(' ') + ')');
  dire(cas.dameBloquee.every(c => c.indexOf('x') < 0) && cas.dameBloquee.length > 0, '1e deux pièces accolées ne se prennent pas (' + cas.dameBloquee.length + ' coups simples)');
  dire(cas.passage.coups.join() === '12x3x14' && cas.passage.piece === 1 && cas.passage.rangee === 0, '1f un pion qui passe par la dernière rangée en cours de rafle reste pion (' + cas.passage.coups + ')');
  dire(cas.promotion === 2, '1g un pion qui finit sur la dernière rangée devient dame');
  dire(cas.capture.join() === 'true,1,capture', '1h plus de pièce adverse : ' + cas.capture);
  dire(cas.blocage.join() === 'true,1,blocage,0', '1i adversaire bloqué : ' + cas.blocage);
  dire(cas.repetition[0] === true && cas.repetition[1] === 0 && cas.repetition[2] === 'repetition' && cas.repetition[3] === 9, '1j la position du premier coup revient aux demi-coups 5 et 9 : nulle par ' + cas.repetition[2] + ' au demi-coup ' + cas.repetition[3]);
  dire(cas.vingtcinq.join() === 'true,vingtcinq,50,false,0', '1k vingt-cinq coups : nulle au cinquantième demi-coup de dame, compteur remis à zéro par un pion (' + cas.vingtcinq + ')');
  dire(cas.finales.trois[0] === 'seize' && cas.finales.trois[1] === 33 && cas.finales.deux[0] === 'cinq' && cas.finales.deux[1] === 11 && cas.finales.un[0] === 'cinq' && cas.finales.un[1] === 11 && cas.finales.hors === 0,
    '1l finales à dame seule : ' + JSON.stringify(cas.finales));

  /* --- 2. parties au hasard, comparées à la référence --- */
  const parties = await page.evaluate(() => {
    const D = window.__dames, positions = [], fins = {}; let anomalies = 0, plusLong = 0, dames = 0;
    for (let g = 0; g < 500; g++) {
      let e = D.etatInitial(), n = 0, avant = 40;
      while (!e.fini && n < 600) {
        const cs = D.coupsLegaux(e.p, e.trait);
        if (positions.length < 40000 || cs[0].pris.length > 1) positions.push({ p: e.p.slice(), t: e.trait, c: cs.map(c => c.de + ':' + c.chemin.join('-')).sort(), pris: cs[0].pris.length });
        /* on préfère garder des dames en vie pour visiter les positions difficiles */
        e = D.jouerCoup(e, cs[(Math.random() * cs.length) | 0]); n++;
        let total = 0;
        for (let i = 0; i < 100; i++) { const v = e.p[i]; if (v) total++; if ((v === 1 && i < 10) || (v === -1 && i >= 90)) anomalies++; if (v && ((Math.floor(i / 10) + i % 10) % 2 === 0)) anomalies++; if (Math.abs(v) === 2) dames++; }
        if (total > avant) anomalies++;
        avant = total;
      }
      if (!e.fini) anomalies++;
      if (n > plusLong) plusLong = n;
      fins[e.raison] = (fins[e.raison] || 0) + 1;
      if (e.fini && e.vainqueur !== 0) { if (D.coupsLegaux(e.p, e.trait).length !== 0 || e.vainqueur !== -e.trait) anomalies++; }
    }
    return { positions, fins, anomalies, plusLong, dames };
  });
  let ecarts = 0, turcs = 0, rafles = 0, longues = 0, exemple = null;
  for (const q of parties.positions) {
    const r = refCoups(q.p, q.t, false);
    if (r.join('|') !== q.c.join('|')) { ecarts++; if (!exemple) exemple = { p: q.p, t: q.t, jeu: q.c, ref: r }; }
    if (q.pris) { rafles++; if (q.pris > 2) longues++; if (refCoups(q.p, q.t, true).join('|') !== r.join('|')) turcs++; }
  }
  dire(ecarts === 0, '2a ' + parties.positions.length + ' positions de 500 parties : ' + ecarts + ' écart avec l’implémentation de référence' + (exemple ? ' — ' + JSON.stringify(exemple) : ''));
  dire(rafles > 1000 && longues > 20 && parties.dames > 1000, '2b le lot contient ' + rafles + ' positions de prise, dont ' + longues + ' rafles de trois pièces ou plus, et des dames');
  dire(turcs > 0, '2c le « coup turc » s’est présenté ' + turcs + ' fois : retirer les pièces aussitôt aurait donné d’autres coups, le jeu ne le fait pas');
  dire(parties.anomalies === 0, '2d 500 parties menées à leur terme sans anomalie (pion non promu, pièce sur case claire, gain sans blocage) ; la plus longue : ' + parties.plusLong + ' demi-coups ; fins : ' + JSON.stringify(parties.fins));

  /* --- 3. évaluation antisymétrique --- */
  const anti = await page.evaluate(() => {
    const D = window.__dames; let bons = 0, total = 0;
    for (let g = 0; g < 60 && total < 600; g++) {
      let e = D.etatInitial(), n = 0;
      while (!e.fini && n < 160 && total < 600) {
        const cs = D.coupsLegaux(e.p, e.trait); e = D.jouerCoup(e, cs[(Math.random() * cs.length) | 0]); n++;
        if (n % 5) continue;
        const m = []; for (let i = 0; i < 100; i++) m.push(-e.p[99 - i] || 0);
        total++; if (D.evaluer(e.p) === -D.evaluer(m)) bons++;
      }
    }
    return { bons, total };
  });
  dire(anti.bons === anti.total && anti.total >= 500, '3 évaluation antisymétrique : ' + anti.bons + '/' + anti.total + ' positions');
  dire(erreurs.length === 0, '4 aucune erreur de script : ' + JSON.stringify(erreurs));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
})();
