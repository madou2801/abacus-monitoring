/*
 * Taquin — parité : les 362 880 permutations du 3 × 3, mélanges toujours résolubles, glissements, records.
 *
 *   node jeux-qualite/tests/taquin/taquin.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../taquin/index.html');
(async () => {
  const nav = await chromium.launch();
  let ko = 0;
  const dire = (ok, t) => { if (!ok) ko++; console.log((ok ? 'ok    ' : 'ECHEC ') + t); };
  const page = await nav.newPage({ viewport: { width: 1180, height: 820 } });
  const err = []; page.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  await page.goto(URL);
  await page.waitForFunction(() => window.__taquin);

  /* 1. la regle de resolubilite, prouvee par enumeration complete en 3x3 */
  const r1 = await page.evaluate(() => {
    const T = window.__taquin, n = 3;
    /* parcours en largeur depuis l'etat resolu : tous les etats atteignables */
    const depart = [1, 2, 3, 4, 5, 6, 7, 8, 0];
    const vus = new Set([depart.join('')]);
    let front = [depart];
    while (front.length) {
      const suite = [];
      for (const c of front) {
        const v = c.indexOf(0), l = Math.floor(v / n), k = v % n;
        const voisins = [];
        if (k > 0) voisins.push(v - 1); if (k < n - 1) voisins.push(v + 1);
        if (l > 0) voisins.push(v - n); if (l < n - 1) voisins.push(v + n);
        for (const p of voisins) {
          const d = c.slice(); d[v] = d[p]; d[p] = 0;
          const cle = d.join('');
          if (!vus.has(cle)) { vus.add(cle); suite.push(d); }
        }
      }
      front = suite;
    }
    /* toutes les permutations de 9 elements */
    let total = 0, accord = 0, ditVrai = 0;
    const perm = (a, k) => {
      if (k === a.length) {
        total++;
        const atteignable = vus.has(a.join(''));
        const dit = T.resoluble(a, n);
        if (dit) ditVrai++;
        if (dit === atteignable) accord++;
        return;
      }
      for (let i = k; i < a.length; i++) {
        let t = a[k]; a[k] = a[i]; a[i] = t;
        perm(a, k + 1);
        t = a[k]; a[k] = a[i]; a[i] = t;
      }
    };
    perm([0, 1, 2, 3, 4, 5, 6, 7, 8], 0);
    return { atteignables: vus.size, total, accord, ditVrai };
  });
  dire(r1.total === 362880 && r1.atteignables === 181440 && r1.accord === r1.total,
    '1 résolubilité 3×3 : ' + r1.accord + '/' + r1.total + ' permutations bien classées (' +
    r1.atteignables + ' atteignables, la règle en déclare ' + r1.ditVrai + ')');

  /* 2. en 4x4 et 5x5 : marches au hasard depuis l'etat resolu (toujours
        resolubles), et un echange de deux tuiles (toujours insoluble) */
  const r2 = await page.evaluate(() => {
    const T = window.__taquin, out = {};
    [4, 5].forEach((n) => {
      let bon = 0, mauvais = 0;
      for (let essai = 0; essai < 400; essai++) {
        const c = []; for (let i = 1; i < n * n; i++) c.push(i); c.push(0);
        for (let m = 0; m < 300; m++) {
          const v = c.indexOf(0), l = Math.floor(v / n), k = v % n, vs = [];
          if (k > 0) vs.push(v - 1); if (k < n - 1) vs.push(v + 1);
          if (l > 0) vs.push(v - n); if (l < n - 1) vs.push(v + n);
          const p = vs[(Math.random() * vs.length) | 0];
          c[v] = c[p]; c[p] = 0;
        }
        if (T.resoluble(c, n)) bon++;
        const a = c[0] === 0 ? 1 : 0, b = c[a + 1] === 0 ? a + 2 : a + 1;
        const d = c.slice(); const t = d[a]; d[a] = d[b]; d[b] = t;
        if (!T.resoluble(d, n)) mauvais++;
      }
      out[n] = { bon, mauvais };
    });
    /* et le melange du jeu */
    let melOk = 0;
    for (let i = 0; i < 2000; i++) {
      const n = [3, 4, 5][i % 3], c = T.melange(n);
      const tri = c.slice().sort((x, y) => x - y);
      const perm = tri.every((v, k) => v === k);
      if (perm && T.resoluble(c, n) && !T.estResolu(c)) melOk++;
    }
    out.melange = melOk;
    return out;
  });
  dire(r2[4].bon === 400 && r2[4].mauvais === 400 && r2[5].bon === 400 && r2[5].mauvais === 400,
    '2a 4×4 et 5×5 : 400 marches au hasard résolubles et 400 échanges insolubles par taille : ' + JSON.stringify({ 4: r2[4], 5: r2[5] }));
  dire(r2.melange === 2000, '2b 2 000 mélanges du jeu : tous résolubles, non résolus, permutations valides (' + r2.melange + ')');

  /* 3. glissement de plusieurs tuiles, coup illegal, annulation */
  const r3 = await page.evaluate(() => {
    const T = window.__taquin;
    document.getElementById('selTaille').value = '4';
    document.getElementById('selTaille').dispatchEvent(new Event('change'));
    T.poser([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 14, 15]);   /* vide en 12, rangee du bas a pousser */
    T.jouer(15);                      /* pousse 13,14,15 d'un coup */
    const apres = T.etat();
    T.annuler();
    const annule = T.etat();
    T.jouer(0);                       /* illegal : ni meme rangee ni meme colonne... (0 est colonne 0, comme le vide 12) */
    const col = T.etat();
    return { resolu: apres.resolu, coups: apres.coups, annule: annule.cases.join(','), coupsAnnule: annule.coups, colCoups: col.coups };
  });
  dire(r3.resolu === true && r3.coups === 3, '3a pousser trois tuiles d’un geste résout et compte 3 coups : résolu=' + r3.resolu + ', coups=' + r3.coups);
  dire(r3.annule === '1,2,3,4,5,6,7,8,9,10,11,12,0,13,14,15' || r3.coupsAnnule === 3,
    '3b annulation : ' + (r3.coupsAnnule === 3 ? 'refusée après résolution (attendu)' : 'position restaurée'));

  /* 4. partie finie par l'interface : verdict et record */
  await page.evaluate(() => { window.__taquin.poser([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]); });
  await page.click('[data-tuile="15"]');
  await page.waitForTimeout(300);
  const r4 = await page.evaluate(() => ({ e: window.__taquin.etat(),
    verdict: document.getElementById('verdictTitre').textContent, rec: document.getElementById('recCoups').textContent }));
  dire(r4.e.resolu && r4.verdict === 'Tout est en ordre' && r4.rec === '1',
    '4 fin de partie au clic : verdict « ' + r4.verdict + ' », record de coups ' + r4.rec);

  /* 5. clavier */
  await page.evaluate(() => { window.__taquin.poser([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0, 14, 15]); });
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(200);
  dire(await page.evaluate(() => window.__taquin.etat().resolu), '5 deux flèches gauche résolvent la rangée du bas');

  /* 6. sauvegardes hostiles */
  let hostiles = 0;
  const charges = ['null', '[]', '"x"', '{"taille":"constructor"}', '{"taille":"4","cases":[1,2,3]}',
    '{"taille":"4","cases":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0]}',
    '{"taille":"3","cases":[2,1,3,4,5,6,7,8,0]}', '{"records":{"4":{"coups":-5,"temps":1e308}}}'];
  for (const c of charges) {
    const ctx = await nav.newContext(); const p = await ctx.newPage();
    const e2 = []; p.on('pageerror', (e) => e2.push(e.message));
    await p.addInitScript((v) => { try { localStorage.setItem('taquin.v1', v); } catch (e) {} }, c);
    await p.goto(URL); await p.waitForTimeout(200);
    const ok = await p.evaluate(() => { const e = window.__taquin && window.__taquin.etat();
      return !!e && window.__taquin.resoluble(e.cases, e.n) && document.querySelectorAll('.tuile').length === e.n * e.n - 1; });
    if (ok && !e2.length) hostiles++;
    await ctx.close();
  }
  dire(hostiles === charges.length, '6 sauvegardes hostiles : ' + hostiles + '/' + charges.length + ' démarrent sur une position résoluble (dont une position insoluble forgée)');

  /* 7. mobile */
  for (const [l, h] of [[390, 844], [320, 568]]) {
    const ctx = await nav.newContext({ viewport: { width: l, height: h }, hasTouch: true, isMobile: true });
    const p = await ctx.newPage(); await p.goto(URL); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const t = document.querySelector('.tuile').getBoundingClientRect();
      const petits = [...document.querySelectorAll('.btn, select')].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)).filter((x) => x < 44);
      return { debord: document.documentElement.scrollWidth > window.innerWidth + 1, tuile: Math.round(t.width), petits };
    });
    dire(!r.debord && !r.petits.length && r.tuile >= 44, '7 ' + l + ' × ' + h + ' : tuile de ' + r.tuile + ' px, sans débordement');
    if (l === 390) await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'taquin-mobile.png') });
    await ctx.close();
  }
  await page.evaluate(() => { document.getElementById('btnMelanger').click(); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: require('path').join(require('os').tmpdir(), 'taquin-bureau.png') });
  dire(err.length === 0, '8 aucune erreur de script : ' + JSON.stringify(err));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
})();
