/*
 * Dames — interface : rafle pas à pas, dame volante, fin de partie, clavier, noirs, sauvegardes hostiles, téléphone.
 *
 *   node jeux-qualite/tests/dames/interface.js
 */
const { chromium, devices } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../dames/index.html');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1200, height: 900 } });
  const erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
  await page.goto(URL);
  const E = () => page.evaluate(() => window.__dames.etat());
  const sel = (n) => page.evaluate((n) => '[data-case="' + window.__dames.caseNumero(n) + '"]', n);
  const clic = async (n) => page.click(await sel(n));
  const piece = async (n) => page.evaluate((n) => window.__dames.etat().p[window.__dames.caseNumero(n)], n);
  const poser = (pieces, trait, extra) => page.evaluate(({ pieces, trait, extra }) => window.__dames.poser(pieces, trait, extra), { pieces, trait, extra });
  const annonce = () => page.textContent('#annonce');

  /* --- 1. départ --- */
  let e = await E();
  const vue = await page.evaluate(() => ({ pieces: document.querySelectorAll('#pieces .piece').length, mobiles: document.querySelectorAll('#pieces .piece.mobile').length,
    bas: document.getElementById('campBasNom').textContent + ' / ' + document.getElementById('campBasPieces').textContent, haut: document.getElementById('campHautNom').textContent,
    label: document.querySelector('[data-case="' + window.__dames.caseNumero(32) + '"]').getAttribute('aria-label'), annuler: document.getElementById('btnAnnuler').disabled }));
  dire(e.mode === 'ia' && e.trait === 1 && vue.pieces === 40 && vue.mobiles === 5 && vue.annuler && /Vous \/ Blancs · 20 pièces/.test(vue.bas) && vue.haut === 'La machine',
    '1 départ : 40 pièces, 5 pions cerclés, « ' + vue.bas + ' », étiquette « ' + vue.label + ' »');

  /* --- 2. un coup, la machine répond --- */
  await page.selectOption('#selNiveau', 'facile');
  await clic(32);
  let s = (await E()).selection;
  const cibles = await page.evaluate(() => document.querySelectorAll('#cibles .cible').length);
  await clic(28);
  e = await E();
  dire(s && s.prefixe.length === 0 && cibles === 2 && e.trait === -1 && e.historique === 1 && (await piece(28)) === 1 && (await piece(32)) === 0,
    '2a toucher 32 puis 28 : deux arrivées proposées, l’état est décidé au second toucher');
  await clic(33); await clic(29);
  const pendant = await E();
  dire(pendant.trait === -1 && pendant.historique === 1 && pendant.selection === null, '2b toucher pendant le tour de la machine : ignoré');
  await page.waitForFunction(() => window.__dames.etat().trait === 1, null, { timeout: 8000 });
  e = await E();
  dire(e.historique === 2 && !e.pense && (await page.textContent('#traitIndice')).length > 0, '2c la machine a répondu, le trait revient (' + (await annonce()) + ')');
  await page.click('#btnAnnuler');
  e = await E();
  dire(e.historique === 0 && e.trait === 1 && (await piece(32)) === 1 && (await page.isDisabled('#btnAnnuler')), '2d Annuler reprend votre coup et la réponse de la machine');

  /* --- 3. prise obligatoire, rafle pas à pas --- */
  await page.selectOption('#selMode', 'duo');
  await poser({ 28: 1, 32: 1, 22: -1, 12: -1, 23: -1, 1: -1 }, 1);
  await clic(32);
  e = await E();
  dire(e.selection === null && /Prise obligatoire/.test(await annonce()) && /Prise obligatoire : 2 pièces/.test(await page.textContent('#traitIndice')),
    '3a une pièce qui ne prend pas est refusée : « ' + (await annonce()) + ' »');
  const cercles = await page.evaluate(() => [...document.querySelectorAll('#pieces .piece.mobile')].map(n => window.__dames.numero(+n.getAttribute('data-p'))));
  dire(cercles.join() === '28', '3b seule la pièce de la rafle la plus longue est cerclée : ' + cercles);
  await clic(28);
  const c1 = await page.evaluate(() => ({ pleines: [...document.querySelectorAll('#cibles .cible')].length, finales: document.querySelectorAll('#cibles .cible-finale').length }));
  await clic(17);
  e = await E();
  const mi = await page.evaluate(() => ({ en17: !!document.querySelector('#pieces [data-p="' + window.__dames.caseNumero(17) + '"]'), en28: !!document.querySelector('#pieces [data-p="' + window.__dames.caseNumero(28) + '"]'),
    grises: [...document.querySelectorAll('#pieces .piece.prise')].map(n => window.__dames.numero(+n.getAttribute('data-p'))).join() }));
  dire(c1.pleines === 1 && c1.finales === 1 && e.selection && e.selection.prefixe.length === 1 && e.historique === 0 && (await piece(28)) === 1 && mi.en17 && !mi.en28 && mi.grises === '22',
    '3c rafle en cours : la pièce est montrée en 17, le pion 22 grisé, l’état n’a pas bougé');
  await page.keyboard.press('Escape');
  e = await E();
  dire(e.selection === null && (await page.evaluate(() => !!document.querySelector('#pieces [data-p="' + window.__dames.caseNumero(28) + '"]'))), '3d Échap repose la pièce en 28');
  await clic(28); await clic(17); await clic(8);
  e = await E();
  dire(e.trait === -1 && (await piece(8)) === 1 && (await piece(22)) === 0 && (await piece(12)) === 0 && (await piece(23)) === -1 && e.historique === 1, '3e rafle achevée case après case : 28×17×8, deux pièces ôtées');
  await page.click('#btnAnnuler');
  await clic(28); await clic(8);
  e = await E();
  dire(e.trait === -1 && (await piece(8)) === 1 && (await piece(12)) === 0, '3f toucher directement la case finale joue la rafle quand un seul chemin y mène');

  /* --- 4. dame : plusieurs poses --- */
  await poser({ 46: 2, 28: -1, 1: -1, 50: 1 }, 1);
  await clic(46);
  const poses = await page.evaluate(() => document.querySelectorAll('#cibles .cible').length);
  await clic(14);
  e = await E();
  dire(poses === 5 && (await piece(14)) === 2 && (await piece(28)) === 0, '4a dame volante : cinq cases de pose proposées, la dame se pose en 14');
  /* promotion affichée */
  await poser({ 7: 1, 40: -1 }, 1);
  await clic(7); await clic(1);
  const couronnes = await page.evaluate(() => document.querySelectorAll('#pieces .couronne').length);
  dire((await piece(1)) === 2 && couronnes === 1, '4b le pion arrivé en 1 est couronné');

  /* --- 5. fin de partie, score, annulation du gain --- */
  await poser({ 28: 1, 23: -1 }, 1);
  await clic(28); await clic(19);
  e = await E();
  const v = await page.evaluate(() => ({ montre: document.getElementById('verdict').getAttribute('data-montre'), titre: document.getElementById('verdictTitre').textContent, texte: document.getElementById('verdictTexte').textContent, s1: document.getElementById('score1').textContent }));
  dire(e.fini && e.vainqueur === 1 && v.montre === 'true' && v.titre === 'Les blancs gagnent' && v.s1 === '1', '5a gain : « ' + v.titre + ' — ' + v.texte + ' », score 1');
  await clic(19);
  dire((await E()).selection === null, '5b partie finie : le damier ne répond plus');
  await page.click('#btnAnnuler');
  e = await E();
  dire(!e.fini && e.score['1'] === 0 && (await page.getAttribute('#verdict', 'data-montre')) === 'false', '5c annuler le coup gagnant retire le point et le verdict');
  await poser({ 50: 2, 1: -2, 46: 1, 5: -1 }, 1);
  for (const [a, b] of [[50, 44], [1, 7], [44, 50], [7, 1], [50, 44], [1, 7], [44, 50], [7, 1], [50, 44]]) { await clic(a); await clic(b); }
  e = await E();
  dire(e.fini && e.vainqueur === 0 && e.raison === 'repetition' && e.score.n === 1 && (await page.textContent('#verdictTitre')) === 'Partie nulle', '5d répétition jouée à la main : partie nulle comptée');

  /* --- 6. clavier --- */
  await page.click('#btnPartie');
  await page.focus(await sel(33));
  await page.keyboard.press('ArrowLeft');
  let foc = await page.evaluate(() => window.__dames.numero(+document.activeElement.getAttribute('data-case')));
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  const foc2 = await page.evaluate(() => window.__dames.numero(+document.activeElement.getAttribute('data-case')));
  await page.keyboard.press('Enter');
  e = await E();
  dire(foc === 32 && (foc2 === 27 || foc2 === 28) && e.trait === -1 && (await piece(foc2)) === 1, '6a clavier : flèches de 33 à 32 puis vers ' + foc2 + ', Entrée joue');
  await page.keyboard.press('Control+z');
  dire((await E()).historique === 0, '6b Ctrl+Z annule');

  /* --- 7. jouer les noirs --- */
  await page.selectOption('#selMode', 'ia');
  await page.selectOption('#selCouleur', '-1');
  e = await E();
  const geo = await page.evaluate(() => { const a = document.querySelector('[data-case="' + window.__dames.caseNumero(1) + '"] rect'), b = document.querySelector('[data-case="' + window.__dames.caseNumero(50) + '"] rect');
    return { y1: +a.getAttribute('y'), y50: +b.getAttribute('y'), bas: document.getElementById('campBasPieces').textContent, annuler: document.getElementById('btnAnnuler').disabled }; });
  dire(e.couleur === -1 && geo.y1 === 900 && geo.y50 === 0 && /Noirs/.test(geo.bas), '7a aux noirs, le damier se retourne : la case 1 est en bas (' + geo.bas + ')');
  await page.waitForFunction(() => window.__dames.etat().trait === -1, null, { timeout: 8000 });
  e = await E();
  dire(e.historique === 1 && (await page.isDisabled('#btnAnnuler')), '7b la machine ouvre ; son ouverture ne s’annule pas');
  await page.focus(await sel(18)); await page.keyboard.press('ArrowRight');
  foc = await page.evaluate(() => window.__dames.numero(+document.activeElement.getAttribute('data-case')));
  dire(foc === 17, '7c damier retourné : la flèche droite va vers la case affichée à droite (18 → ' + foc + ')');
  const mob = await page.evaluate(() => [...document.querySelectorAll('#pieces .piece.mobile')].map(n => window.__dames.numero(+n.getAttribute('data-p'))));
  const de = mob[0]; await clic(de);
  const vers = await page.evaluate(() => { const c = window.__dames.coupsLegaux(window.__dames.etat().p, -1).find(x => x.de === window.__dames.etat().selection.de); return window.__dames.numero(c.vers); });
  await clic(vers);
  await page.waitForFunction(() => window.__dames.etat().trait === -1 || window.__dames.etat().fini, null, { timeout: 8000 });
  e = await E();
  dire(e.historique === 3 && !(await page.isDisabled('#btnAnnuler')), '7d votre coup joué, la machine répond, Annuler s’ouvre');
  const sauve = await page.evaluate(() => JSON.parse(localStorage.getItem('dames.v1')));
  await page.reload();
  e = await E();
  dire(e.couleur === -1 && e.mode === 'ia' && JSON.stringify(e.p) === JSON.stringify(sauve.etat.p) && e.trait === -1, '7e au rechargement : même position, mêmes réglages');

  /* --- 8. sauvegardes hostiles --- */
  const plein = []; for (let i = 0; i < 100; i++) plein.push(1);
  const clair = []; for (let i = 0; i < 100; i++) clair.push(0); clair[0] = 1; clair[99] = -1;
  const nonPromu = []; for (let i = 0; i < 100; i++) nonPromu.push(0); nonPromu[1] = 1; nonPromu[98] = -1;
  const seul = []; for (let i = 0; i < 100; i++) seul.push(0); seul[45] = 1;
  const bloque = []; for (let i = 0; i < 100; i++) bloque.push(0); bloque[10] = -1; bloque[21] = 1; bloque[32] = 1;
  const hostiles = ['{', 'null', '[]', '{"mode":"__proto__","niveau":7,"couleur":"1","score":{"1":-4,"2":1e99,"n":"x"},"etat":null}',
    JSON.stringify({ etat: { p: plein, trait: 1 } }), JSON.stringify({ etat: { p: clair, trait: 1 } }), JSON.stringify({ etat: { p: nonPromu, trait: 1 } }),
    JSON.stringify({ etat: { p: seul, trait: 1 } }), JSON.stringify({ etat: { p: bloque, trait: -1 } }), JSON.stringify({ etat: { p: [1, 2, 3], trait: 1 } }),
    JSON.stringify({ etat: { p: nonPromu.map(x => x === 1 ? 5 : x), trait: 3, sansProgres: -1, finale: 1e9 } })];
  let tenus = 0;
  for (const h of hostiles) {
    const p2 = await nav.newPage(); const errs = []; p2.on('pageerror', x => errs.push(x.message));
    await p2.addInitScript((h) => { try { localStorage.setItem('dames.v1', h); } catch (e) {} }, h);
    await p2.goto(URL);
    const st = await p2.evaluate(() => { const e = window.__dames.etat(); return { n: e.p.filter(x => x).length, trait: e.trait, fini: e.fini, score: e.score, mode: e.mode, coups: e.coups }; });
    if (!errs.length && st.n === 40 && st.trait === 1 && !st.fini && st.coups === 9 && st.score['1'] === 0 && st.score['2'] === 0 && st.score.n === 0 && st.mode === 'ia') tenus++;
    else console.log('   hostile', h.slice(0, 80), JSON.stringify(st), errs);
    await p2.close();
  }
  dire(tenus === hostiles.length, '8 ' + tenus + '/' + hostiles.length + ' sauvegardes hostiles écartées : damier neuf, scores à zéro');

  /* --- 9. téléphone --- */
  for (const [nomTel, dev] of [['390 × 844', devices['iPhone 13']], ['320 × 568', { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]]) {
    const ctx = await nav.newContext({ ...dev });
    const tel = await ctx.newPage(); const et = []; tel.on('pageerror', x => et.push(x.message));
    await tel.goto(URL);
    await tel.selectOption('#selMode', 'duo');
    const g = await tel.evaluate(() => { const r = document.querySelector('[data-case="' + window.__dames.caseNumero(32) + '"] rect').getBoundingClientRect(); return { w: r.width, deb: document.documentElement.scrollWidth - window.innerWidth }; });
    const s32 = await tel.evaluate(() => '[data-case="' + window.__dames.caseNumero(32) + '"]'), s28 = await tel.evaluate(() => '[data-case="' + window.__dames.caseNumero(28) + '"]');
    await tel.tap(s32); await tel.tap(s28);
    const ok = await tel.evaluate(() => { const e = window.__dames.etat(); return e.trait === -1 && e.p[window.__dames.caseNumero(28)] === 1; });
    dire(g.deb <= 0 && ok && et.length === 0, '9 ' + nomTel + ' : cases de ' + g.w.toFixed(1) + ' px, pas de défilement horizontal, le coup au doigt passe');
    if (nomTel[1] === '9') { await tel.tap(await tel.evaluate(() => '[data-case="' + window.__dames.caseNumero(19) + '"]')); await tel.screenshot({ path: require('path').join(require('os').tmpdir(), 'dames-tel.png') }); }
    await ctx.close();
  }

  /* --- captures --- */
  await page.selectOption('#selMode', 'duo');
  await poser({ 28: 1, 32: 1, 38: 1, 43: 1, 48: 2, 22: -1, 12: -1, 23: -1, 1: -1, 7: -1, 9: -2, 16: -1, 45: 1, 50: 1, 36: 1 }, 1);
  await clic(28); await clic(17);
  await page.screenshot({ path: require('path').join(require('os').tmpdir(), 'dames-rafle.png') });
  await page.click('#btnPartie');
  await page.screenshot({ path: require('path').join(require('os').tmpdir(), 'dames-bureau.png') });
  dire(erreurs.length === 0, '10 aucune erreur de script : ' + JSON.stringify(erreurs));
  console.log(ko ? ko + ' echec(s)' : 'tout passe');
  await nav.close();
})();
