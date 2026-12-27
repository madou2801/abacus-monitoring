/*
 * Mots mêlés — 1 080 grilles contrôlées par un comptage indépendant, tracé aimanté, clavier, sauvegardes hostiles.
 *
 *   node jeux-qualite/tests/mots/grilles-et-interface.js
 */
const { chromium, devices } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../mots/index.html');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };

/* Comptage indépendant : on parcourt chaque ligne de lecture de la grille comme
   une chaîne, dans les deux sens, et on y cherche le mot. */
function lignes(g, n) {
  const out = [];
  for (let l = 0; l < n; l++) { let s = ''; for (let c = 0; c < n; c++) s += g[l * n + c]; out.push(s); }
  for (let c = 0; c < n; c++) { let s = ''; for (let l = 0; l < n; l++) s += g[l * n + c]; out.push(s); }
  for (let d = -(n - 1); d <= n - 1; d++) { let s = ''; for (let l = 0; l < n; l++) { const c = l + d; if (c >= 0 && c < n) s += g[l * n + c]; } out.push(s); }
  for (let d = 0; d <= 2 * (n - 1); d++) { let s = ''; for (let l = 0; l < n; l++) { const c = d - l; if (c >= 0 && c < n) s += g[l * n + c]; } out.push(s); }
  return out;
}
function compte(g, n, mot) {
  const env = mot.split('').reverse().join(''); let t = 0;
  for (const s of lignes(g, n)) {
    for (let i = s.indexOf(mot); i >= 0; i = s.indexOf(mot, i + 1)) t++;
    if (env !== mot) for (let i = s.indexOf(env); i >= 0; i = s.indexOf(env, i + 1)) t++;
  }
  return t;
}
const MALVENUS = ['CON', 'CUL', 'PUTE', 'BITE', 'MERDE', 'NIQUE', 'SEXE', 'ANUS', 'CHIER', 'NAZI', 'VIOL', 'SALOPE', 'ENCULE'];

(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1200, height: 900 } });
  const erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
  await page.goto(URL);

  /* --- 1. listes de mots --- */
  const themes = await page.evaluate(() => { const t = window.__mots.themes(), o = {}; for (const k in t) o[k] = t[k].map(m => [m, window.__mots.formeGrille(m)]); return o; });
  let pb = [];
  for (const k in themes) {
    const f = themes[k].map(x => x[1]);
    if (f.length !== 24) pb.push(k + ' : ' + f.length + ' mots');
    if (new Set(f).size !== f.length) pb.push(k + ' : doublon');
    for (const w of f) if (!/^[A-Z]{3,12}$/.test(w)) pb.push(k + ' : forme ' + w);
    for (const a of f) for (const b of f) if (a !== b && (b.includes(a) || b.includes(a.split('').reverse().join('')))) pb.push(k + ' : ' + a + ' dans ' + b);
    if (f.filter(w => w.length <= 8).length < 8) pb.push(k + ' : pas assez de mots courts pour le 8x8');
  }
  dire(pb.length === 0, '1 six thèmes de 24 mots, sans doublon ni mot contenu dans un autre' + (pb.length ? ' — ' + pb.join(' ; ') : ''));

  /* --- 2. génération : 60 grilles par thème et par taille --- */
  const lots = await page.evaluate(() => {
    const out = [], th = window.__mots.themes(), ta = window.__mots.tailles();
    let tMax = 0;
    for (const k in th) for (const t in ta) for (let i = 0; i < 60; i++) {
      const t0 = performance.now(); const g = window.__mots.generer(k, t); const dt = performance.now() - t0;
      if (dt > tMax) tMax = dt;
      out.push(g ? { k, t, n: g.n, lettres: g.lettres, mots: g.mots.map(m => ({ grille: m.grille, cases: m.cases, dir: m.dir })), attendu: ta[t].mots, dirs: ta[t].dirs } : { k, t, echec: true });
    }
    return { out, tMax };
  });
  let echecs = 0, multi = 0, faux = 0, horsDir = 0, vilains = 0, croises = 0, total = 0, incomplets = 0;
  for (const g of lots.out) {
    total++;
    if (g.echec) { echecs++; continue; }
    if (g.mots.length !== g.attendu || g.lettres.length !== g.n * g.n || g.lettres.some(x => !/^[A-Z]$/.test(x))) incomplets++;
    const occupe = {};
    for (const m of g.mots) {
      if (compte(g.lettres, g.n, m.grille) !== 1) multi++;
      if (m.cases.map(c => g.lettres[c]).join('') !== m.grille) faux++;
      if (!g.dirs.some(d => d[0] === m.dir[0] && d[1] === m.dir[1])) horsDir++;
      const dl = Math.floor(m.cases[1] / g.n) - Math.floor(m.cases[0] / g.n), dc = m.cases[1] % g.n - m.cases[0] % g.n;
      if (dl !== m.dir[0] || dc !== m.dir[1]) horsDir++;
      for (const c of m.cases) { if (occupe[c]) croises++; occupe[c] = 1; }
    }
    const nu = g.lettres.map((x, i) => occupe[i] ? x : '#');
    for (const v of MALVENUS) if (compte(g.lettres, g.n, v) > compte(nu, g.n, v)) vilains++;
  }
  dire(echecs === 0 && incomplets === 0, '2a ' + total + ' grilles composées, toutes complètes (' + echecs + ' échecs, ' + incomplets + ' incomplètes), au pire ' + Math.round(lots.tMax) + ' ms');
  dire(multi === 0, '2b chaque mot ne se lit qu’à un seul endroit, d’après un comptage indépendant : ' + multi + ' écart');
  dire(faux === 0 && horsDir === 0, '2c les lettres posées épellent le mot, dans une direction permise par la taille : ' + faux + ' / ' + horsDir + ' écarts');
  dire(vilains === 0, '2d aucun mot malvenu né du remplissage : ' + vilains);
  dire(croises > 0, '2e les croisements existent bien (' + croises + ' lettres partagées sur ' + total + ' grilles)');

  /* --- 3. jeu à la souris --- */
  const centreEcran = async (p) => page.evaluate((p) => { const r = document.querySelector('[data-case="' + p + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }, p);
  const glisser = async (a, b, decalage) => {
    const ca = await centreEcran(a), cb = await centreEcran(b), d = decalage || 0;
    await page.mouse.move(ca.x, ca.y); await page.mouse.down();
    await page.mouse.move((ca.x + cb.x) / 2 + d, (ca.y + cb.y) / 2 - d, { steps: 4 });
    await page.mouse.move(cb.x + d, cb.y - d, { steps: 4 }); await page.mouse.up();
  };
  let e = await page.evaluate(() => window.__mots.etat());
  dire(e.n === 10 && e.mots.length === 12 && (await page.textContent('#chrono')) === '0:00', '3a grille de départ 10 × 10, 12 mots, chrono à l’arrêt');
  let m = e.mots[0];
  await glisser(m.cases[0], m.cases[m.cases.length - 1]);
  e = await page.evaluate(() => window.__mots.etat());
  dire(e.mots[0].trouve && (await page.textContent('#avancement')) === '1 / 12', '3b glisser du début à la fin relève le mot (' + m.affiche + ')');
  m = e.mots[1];
  await glisser(m.cases[m.cases.length - 1], m.cases[0]);
  e = await page.evaluate(() => window.__mots.etat());
  dire(e.mots[1].trouve, '3c glisser de la fin vers le début compte aussi');
  m = e.mots[2];
  const larg = (await centreEcran(0)).w;
  await glisser(m.cases[0], m.cases[m.cases.length - 1], larg * 0.42);
  e = await page.evaluate(() => window.__mots.etat());
  dire(e.mots[2].trouve, '3d un relâcher décalé de 0,42 case est ramené sur la ligne');
  /* débordement hors de la grille : le tracé est borné au bord */
  const bord = e.mots.findIndex((x, i) => !x.trouve && x.dir[0] === 0 && x.dir[1] === 1);
  if (bord >= 0) {
    m = e.mots[bord];
    const ca = await centreEcran(m.cases[0]), cb = await centreEcran(m.cases[m.cases.length - 1]);
    await page.mouse.move(ca.x, ca.y); await page.mouse.down();
    await page.mouse.move(cb.x, cb.y, { steps: 5 }); await page.mouse.up();
    e = await page.evaluate(() => window.__mots.etat());
    dire(e.mots[bord].trouve, '3e mot horizontal relevé (' + m.affiche + ')');
  }
  /* mauvaise sélection */
  const avant = e.mots.filter(x => x.trouve).length;
  const libre = e.mots.find(x => !x.trouve);
  await glisser(libre.cases[0], libre.cases[libre.cases.length - 2]);
  e = await page.evaluate(() => window.__mots.etat());
  dire(e.mots.filter(x => x.trouve).length === avant && e.depart === -1 && /n’est pas dans la liste/.test(await page.textContent('#annonce')),
    '3f un mot tronqué est refusé et annoncé, la sélection retombe');
  /* deux touchers */
  let cible = e.mots.findIndex(x => !x.trouve); m = e.mots[cible];
  let c1 = await centreEcran(m.cases[0]); await page.mouse.click(c1.x, c1.y);
  let mi = await page.evaluate(() => window.__mots.etat().depart);
  let c2 = await centreEcran(m.cases[m.cases.length - 1]); await page.mouse.click(c2.x, c2.y);
  e = await page.evaluate(() => window.__mots.etat());
  dire(mi === m.cases[0] && e.mots[cible].trouve, '3g toucher la première lettre puis la dernière relève le mot');
  /* toucher puis glisser ailleurs : nouvelle sélection */
  cible = e.mots.findIndex(x => !x.trouve); m = e.mots[cible];
  const ailleurs = e.mots.find((x, i) => !x.trouve && i !== cible);
  c1 = await centreEcran(ailleurs.cases[0]); await page.mouse.click(c1.x, c1.y);
  await glisser(m.cases[0], m.cases[m.cases.length - 1]);
  e = await page.evaluate(() => window.__mots.etat());
  dire(e.mots[cible].trouve, '3h un début posé puis un glissement ailleurs : le glissement est une sélection neuve');
  /* tremblement au coin d'une case : reste un toucher */
  cible = e.mots.findIndex(x => !x.trouve); m = e.mots[cible];
  c1 = await centreEcran(m.cases[0]);
  await page.mouse.move(c1.x + larg * 0.4, c1.y + larg * 0.4); await page.mouse.down();
  await page.mouse.move(c1.x + larg * 0.4 + 4, c1.y + larg * 0.4 + 3); await page.mouse.up();
  mi = await page.evaluate(() => window.__mots.etat().depart);
  dire(mi === m.cases[0], '3i un doigt qui tremble de 5 px au coin d’une case pose un début, pas un tracé');
  await page.keyboard.press('Escape');

  /* --- 4. clavier --- */
  e = await page.evaluate(() => window.__mots.etat());
  cible = e.mots.findIndex(x => !x.trouve && x.dir[0] === 0 && x.dir[1] === 1);
  if (cible < 0) cible = e.mots.findIndex(x => !x.trouve && x.dir[0] === 1 && x.dir[1] === 0);
  if (cible >= 0) {
    m = e.mots[cible];
    await page.focus('[data-case="' + m.cases[0] + '"]');
    await page.keyboard.press('Enter');
    for (let k = 1; k < m.cases.length; k++) await page.keyboard.press(m.dir[0] ? 'ArrowDown' : 'ArrowRight');
    const foc = await page.evaluate(() => +document.activeElement.getAttribute('data-case'));
    await page.keyboard.press('Enter');
    e = await page.evaluate(() => window.__mots.etat());
    const foc2 = await page.evaluate(() => +document.activeElement.getAttribute('data-case'));
    dire(foc === m.cases[m.cases.length - 1] && e.mots[cible].trouve && foc2 === foc, '4a clavier : Entrée, flèches, Entrée relèvent le mot, le focus reste en place');
  } else dire(true, '4a (aucun mot droit restant, cas non tiré)');
  await page.focus('[data-case="0"]'); await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  dire((await page.evaluate(() => window.__mots.etat().depart)) === -1, '4b Échap abandonne la sélection');

  /* --- 5. fin de grille, record --- */
  await page.waitForTimeout(1200);
  e = await page.evaluate(() => window.__mots.etat());
  for (const x of e.mots) if (!x.trouve) await glisser(x.cases[0], x.cases[x.cases.length - 1]);
  e = await page.evaluate(() => window.__mots.etat());
  const verdict = await page.evaluate(() => ({ montre: document.getElementById('verdict').getAttribute('data-montre'), texte: document.getElementById('verdictTexte').textContent, rec: document.getElementById('record').textContent, chrono: document.getElementById('chrono').textContent }));
  dire(e.fini && verdict.montre === 'true' && /12 mots en \d+:\d\d\. Record battu\./.test(verdict.texte) && verdict.rec === verdict.chrono && verdict.rec !== '0:00',
    '5a grille terminée : verdict « ' + verdict.texte + ' », record ' + verdict.rec);
  const c0 = await page.textContent('#chrono'); await page.waitForTimeout(1300);
  dire((await page.textContent('#chrono')) === c0, '5b le chrono s’arrête à la fin');
  const sauve = await page.evaluate(() => JSON.parse(localStorage.getItem('mots.v1')));
  dire(sauve.records['10'] > 0 && sauve.theme === 'animaux', '5c record et réglages enregistrés : ' + JSON.stringify(sauve));
  await page.selectOption('#selTaille', '12'); await page.selectOption('#selTheme', 'villes');
  e = await page.evaluate(() => window.__mots.etat());
  dire(e.n === 12 && e.mots.length === 16 && !e.fini && e.theme === 'villes' && (await page.getAttribute('#verdict', 'data-montre')) === 'false' && (await page.textContent('#record')) === '—',
    '5d changer de taille et de thème recompose une grille, verdict effacé, record propre à la taille');
  await page.reload();
  e = await page.evaluate(() => window.__mots.etat());
  dire(e.n === 12 && e.theme === 'villes' && e.records['10'] > 0, '5e au rechargement : réglages et record retrouvés');

  /* --- 6. sauvegardes hostiles --- */
  const hostiles = ['{', 'null', '[]', '"x"', '{"theme":"__proto__","taille":"constructor","records":{"10":-5,"12":"abc","8":1e99,"toString":3}}',
    '{"theme":7,"taille":null,"records":[1,2]}', '{"records":{"10":null,"__proto__":{"8":4}}}'];
  let tenus = 0;
  for (const h of hostiles) {
    const p2 = await nav.newPage(); const errs = []; p2.on('pageerror', x => errs.push(x.message));
    await p2.addInitScript((h) => { try { localStorage.setItem('mots.v1', h); } catch (e) {} }, h);
    await p2.goto(URL);
    const s = await p2.evaluate(() => { const e = window.__mots.etat(); return { n: e.n, m: e.mots.length, r: e.records, rec: document.getElementById('record').textContent }; });
    if (!errs.length && s.n === 10 && s.m === 12 && Object.keys(s.r).length === 0 && s.rec === '—') tenus++;
    else console.log('   hostile', h, JSON.stringify(s), errs);
    await p2.close();
  }
  dire(tenus === hostiles.length, '6 ' + tenus + '/' + hostiles.length + ' sauvegardes hostiles écartées sans erreur');

  /* --- 7. téléphone, au doigt --- */
  const ctx = await nav.newContext({ ...devices['iPhone 13'] });
  const tel = await ctx.newPage(); const errsT = []; tel.on('pageerror', x => errsT.push(x.message));
  await tel.goto(URL);
  await tel.selectOption('#selTaille', '12');
  const geo = await tel.evaluate(() => { const r = document.querySelector('[data-case="0"]').getBoundingClientRect(); return { w: r.width, deb: document.documentElement.scrollWidth - window.innerWidth }; });
  dire(geo.deb <= 0 && geo.w >= 26, '7a téléphone 390 px, grille 12 × 12 : cases de ' + geo.w.toFixed(1) + ' px, pas de défilement horizontal');
  const cdp = await ctx.newCDPSession(tel);
  const touche = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const centreTel = async (p) => tel.evaluate((p) => { const el = document.querySelector('[data-case="' + p + '"]'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, p);
  let et = await tel.evaluate(() => window.__mots.etat());
  /* un mot en diagonale si possible, tracé imparfait */
  let ci = et.mots.findIndex(x => x.dir[0] !== 0 && x.dir[1] !== 0); if (ci < 0) ci = 0;
  let mt = et.mots[ci];
  await centreTel(mt.cases[Math.floor(mt.cases.length / 2)]);
  const A = await tel.evaluate((p) => { const r = document.querySelector('[data-case="' + p + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, mt.cases[0]);
  const B = await tel.evaluate((p) => { const r = document.querySelector('[data-case="' + p + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, mt.cases[mt.cases.length - 1]);
  const y0 = await tel.evaluate(() => window.scrollY);
  await touche('touchStart', A.x, A.y);
  for (let k = 1; k <= 6; k++) await touche('touchMove', A.x + (B.x - A.x) * k / 6 + (k % 2 ? 5 : -4), A.y + (B.y - A.y) * k / 6 + (k % 2 ? -4 : 5));
  await touche('touchEnd', 0, 0);
  et = await tel.evaluate(() => window.__mots.etat());
  const y1 = await tel.evaluate(() => window.scrollY);
  dire(et.mots[ci].trouve && y0 === y1, '7b au doigt, un tracé en zigzag de ±5 px relève le mot (' + mt.affiche + ', direction ' + mt.dir + ') sans faire défiler la page');
  dire(errsT.length === 0 && erreurs.length === 0, '7c aucune erreur de script (' + (errsT.concat(erreurs).join(' | ') || 'néant') + ')');
  await tel.screenshot({ path: require('path').join(require('os').tmpdir(), 'mots-tel.png') });
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.screenshot({ path: require('path').join(require('os').tmpdir(), 'mots-bureau.png') });

  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
})();
