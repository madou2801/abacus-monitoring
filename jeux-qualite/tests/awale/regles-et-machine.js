/*
 * Awalé — règles contre une implémentation de référence, antisymétrie, tournois des trois niveaux (long : plusieurs minutes).
 *
 *   node jeux-qualite/tests/awale/regles-et-machine.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../awale/index.html');

/* Implementation de reference, ecrite autrement que celle du jeu : le plateau
   est parcouru par joueur et non par indice, et les prises se font a rebours
   sur une liste. */
function refSemer(cases, i, joueur) {
  const b = cases.slice(); let n = b[i]; b[i] = 0; let p = i; 
  while (n) { p = p === 11 ? 0 : p + 1; if (p === i) continue; b[p] += 1; n -= 1; }
  const camp = joueur === 1 ? [6, 7, 8, 9, 10, 11] : [0, 1, 2, 3, 4, 5];
  const aPrendre = [];
  let q = p;
  while (camp.includes(q) && (b[q] === 2 || b[q] === 3)) { aPrendre.push(q); q = q === 0 ? 11 : q - 1; }
  const apres = b.slice(); let pris = 0;
  aPrendre.forEach((x) => { pris += apres[x]; apres[x] = 0; });
  const reste = camp.reduce((s, x) => s + apres[x], 0);
  if (pris && reste === 0) return { cases: b, pris: 0, dernier: p };
  return { cases: apres, pris, dernier: p };
}
function refLegaux(cases, joueur) {
  const mien = joueur === 1 ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11];
  const sien = joueur === 1 ? [6, 7, 8, 9, 10, 11] : [0, 1, 2, 3, 4, 5];
  const vide = sien.every((x) => cases[x] === 0);
  return mien.filter((i) => cases[i] > 0 && (!vide || sien.some((x) => refSemer(cases, i, joueur).cases[x] > 0)));
}

(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const page = await nav.newPage({ viewport: { width: 1180, height: 860 } });
  const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await page.goto(URL);
  await page.waitForFunction(() => window.__awale);

  /* ---- 1. cas de regle poses a la main ---- */
  const r1 = await page.evaluate(() => {
    const A = window.__awale, out = {};
    /* a) semailles simples depuis l'ouverture : case 2 du sud, 4 graines -> 3,4,5,6 */
    out.simple = A.semer([4,4,4,4,4,4,4,4,4,4,4,4], 2, 1);
    /* b) prise simple : la derniere graine porte une case adverse a 2 */
    out.prise = A.semer([0,0,0,0,0,1, 1,0,0,0,0,5], 5, 1);
    /* c) prise en chaine : cases 6,7,8 a 1,2,1 ; trois graines depuis la case 5 -> 2,3,2 */
    out.chaine = A.semer([0,0,0,0,0,3, 1,2,1,0,0,6], 5, 1);
    /* d) la chaine s'arrete a une case qui n'est ni a 2 ni a 3 */
    out.coupee = A.semer([0,0,0,0,0,3, 1,4,1,0,0,6], 5, 1);
    /* e) douze graines : on saute la case de depart */
    out.tour = A.semer([12,0,0,0,0,0, 0,0,0,0,0,3], 0, 1);
    /* f) grand chelem : la prise viderait le camp adverse -> aucune prise */
    out.chelem = A.semer([0,0,0,0,0,2, 1,1,0,0,0,0], 5, 1);
    /* g) une prise ne se fait jamais dans son propre camp */
    out.chezSoi = A.semer([2,1,0,0,0,0, 0,0,0,0,0,5], 0, 1);
    /* h) obligation de nourrir : le nord est vide, seul un coup qui passe la frontiere est permis */
    out.nourrir = A.coupsLegaux({ cases: [1,0,0,0,0,3, 0,0,0,0,0,0], greniers: [0,20,24], trait: 1, sansPrise: 0, fini: 0 });
    /* i) impossible de nourrir : le joueur ramasse son camp et la partie s'arrete */
    out.affame = A.jouerCoup({ cases: [0,0,0,0,1,0, 0,0,0,0,0,1], greniers: [0,22,24], trait: 2, sansPrise: 0, fini: 0 }, 11);
    return out;
  });
  dire(r1.simple.cases.join('') === '440555544444'.replace(/(\d)/g, '$1') && r1.simple.dernier === 6 && r1.simple.pris === 0,
    '1a semailles simples : ' + r1.simple.cases.join(',') + ' (dernière en ' + r1.simple.dernier + ')');
  dire(r1.prise.pris === 2 && r1.prise.cases[6] === 0, '1b prise simple : ' + r1.prise.pris + ' graines, case 6 vidée');
  dire(r1.chaine.pris === 7 && r1.chaine.prises.join(',') === '8,7,6',
    '1c prise en chaîne : ' + r1.chaine.pris + ' graines sur les cases ' + r1.chaine.prises.join(', '));
  dire(r1.coupee.pris === 2 && r1.coupee.prises.join(',') === '8' && r1.coupee.cases[7] === 5 && r1.coupee.cases[6] === 2,
    '1d chaîne coupée par une case à 5 : ' + r1.coupee.pris + ' graines, case 6 à ' + r1.coupee.cases[6] + ' non prise');
  dire(r1.tour.cases[0] === 0 && r1.tour.cases[1] === 2 && r1.tour.dernier === 1,
    '1e douze graines : case de départ sautée (' + r1.tour.cases.join(',') + ')');
  dire(r1.chelem.pris === 0 && r1.chelem.chelem === true && r1.chelem.cases[6] === 2 && r1.chelem.cases[7] === 2,
    '1f grand chelem : aucune prise, les graines restent (' + r1.chelem.cases.slice(6).join(',') + ')');
  dire(r1.chezSoi.pris === 0, '1g pas de prise dans son propre camp : ' + r1.chezSoi.pris);
  dire(r1.nourrir.join(',') === '5', '1h obligation de nourrir : seul le coup ' + r1.nourrir.join(',') + ' est permis');
  dire(r1.affame.fini === 3 && r1.affame.raison === 'bloque' && r1.affame.greniers[1] === 24 && r1.affame.greniers[2] === 24,
    '1i fin : ' + JSON.stringify(r1.affame.greniers) + ', vainqueur ' + r1.affame.fini + ' (' + r1.affame.raison + ')');

  /* ---- 2. confrontation a l'implementation de reference sur des parties au hasard ---- */
  const positions = await page.evaluate(() => {
    const A = window.__awale, out = [];
    for (let partie = 0; partie < 400; partie++) {
      let e = A.etatInitial(1 + (partie % 2));
      let garde = 0;
      while (!e.fini && garde++ < 300) {
        const l = A.coupsLegaux(e);
        const semis = l.map((i) => { const r = A.semer(e.cases, i, e.trait); return { i, cases: r.cases, pris: r.pris, dernier: r.dernier }; });
        out.push({ cases: e.cases.slice(), trait: e.trait, greniers: e.greniers.slice(), legaux: l, semis });
        if (!l.length) break;
        e = A.jouerCoup(e, l[(Math.random() * l.length) | 0]);
      }
      out.push({ fin: true, cases: e.cases.slice(), greniers: e.greniers.slice(), fini: e.fini });
    }
    return out;
  });
  let compares = 0, ecarts = 0, conserve = 0, fins = 0, finsJustes = 0;
  for (const p of positions) {
    const total = p.cases.reduce((a, b) => a + b, 0) + p.greniers[1] + p.greniers[2];
    if (total === 48) conserve++;
    if (p.fin) {
      fins++;
      const g = p.greniers;
      const attendu = g[1] > g[2] ? 1 : g[2] > g[1] ? 2 : 3;
      if (p.fini === attendu || p.fini === 0) finsJustes++;
      continue;
    }
    compares++;
    const ref = refLegaux(p.cases, p.trait);
    if (ref.join(',') !== p.legaux.join(',')) { ecarts++; continue; }
    for (const s of p.semis) {
      const r = refSemer(p.cases, s.i, p.trait);
      if (r.cases.join(',') !== s.cases.join(',') || r.pris !== s.pris || r.dernier !== s.dernier) { ecarts++; break; }
    }
  }
  dire(ecarts === 0, '2a ' + compares + ' positions de 400 parties : ' + ecarts + ' écart avec l’implémentation de référence');
  dire(conserve === positions.length, '2b conservation des 48 graines : ' + conserve + '/' + positions.length + ' positions');
  dire(finsJustes === fins, '2c ' + fins + ' fins de partie : vainqueur conforme aux greniers (' + finsJustes + ')');

  /* ---- 3. evaluation antisymetrique ---- */
  const r3 = await page.evaluate(() => {
    const A = window.__awale; let ok = 0, n = 0;
    for (let k = 0; k < 500; k++) {
      let e = A.etatInitial(1);
      for (let m = 0; m < (k % 40); m++) { const l = A.coupsLegaux(e); if (!l.length || e.fini) break; e = A.jouerCoup(e, l[(Math.random() * l.length) | 0]); }
      n++;
      if (A.evaluer(e, 1) === -A.evaluer(e, 2)) ok++;
    }
    return { ok, n };
  });
  dire(r3.ok === r3.n, '3 évaluation antisymétrique : ' + r3.ok + '/' + r3.n + ' positions');

  /* ---- 4. force des niveaux : tournois machine contre machine ---- */
  const tournoi = async (a, b, parties) => page.evaluate(({ a, b, parties }) => {
    const A = window.__awale; let va = 0, vb = 0, nul = 0, tMax = 0;
    for (let p = 0; p < parties; p++) {
      let e = A.etatInitial(1 + (p % 2));
      const niv = { 1: p % 4 < 2 ? a : b, 2: p % 4 < 2 ? b : a };
      let garde = 0;
      while (!e.fini && garde++ < 400) {
        const t0 = performance.now();
        const c = A.choisirCoup(e, niv[e.trait]);
        tMax = Math.max(tMax, performance.now() - t0);
        if (c < 0) break;
        e = A.jouerCoup(e, c);
      }
      if (e.fini === 3 || !e.fini) nul++;
      else if (niv[e.fini] === a) va++; else vb++;
    }
    return { va, vb, nul, tMax: Math.round(tMax) };
  }, { a, b, parties });

  const t1 = await tournoi('moyen', 'facile', 40);
  dire(t1.va > t1.vb * 2, '4a Habitué contre Débutant sur 40 parties : ' + t1.va + ' victoires, ' + t1.vb + ' défaites, ' + t1.nul + ' partages');
  const t2 = await tournoi('fort', 'moyen', 24);
  dire(t2.va > t2.vb, '4b Ancien contre Habitué sur 24 parties : ' + t2.va + ' victoires, ' + t2.vb + ' défaites, ' + t2.nul + ' partages (coup le plus long : ' + t2.tMax + ' ms)');
  dire(t2.tMax < 900, '4c budget de temps de l’Ancien tenu : ' + t2.tMax + ' ms au pire');

  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
})();
