/*
 * Échecs — interface : toucher-jouer, réponse de la machine, annulation, roque,
 * promotion, prise en passant, échec, mat, clavier, noirs, sauvegardes.
 *
 *   node jeux-qualite/tests/echecs/interface.js
 */
const { chromium } = require('playwright');
const URL = 'file://' + require('path').resolve(__dirname, '../../../echecs/index.html');
let ko = 0;
const dire = (ok, t) => { console.log((ok ? 'ok    ' : 'ECHEC ') + t); if (!ok) ko++; };
(async () => {
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await ctx.newPage();
  const erreurs = []; page.on('pageerror', e => erreurs.push(e.message));
  await page.goto(URL);
  const E = () => page.evaluate(() => window.__echecs.etat());
  const sel = (c) => page.evaluate((c) => '[data-case="' + window.__echecs.caseDe(c) + '"]', c);
  const clic = async (c) => page.click(await sel(c));
  const poser = (fen) => page.evaluate((f) => window.__echecs.poser(f), fen);
  const annonce = () => page.textContent('#annonce');
  const piece = (c) => page.evaluate((c) => window.__echecs.etat().b[window.__echecs.caseDe(c)], c);

  /* --- 1. départ --- */
  let e = await E();
  const vue = await page.evaluate(() => ({ pieces: document.querySelectorAll('#pieces .piece').length, haut: document.getElementById('campHautNom').textContent,
    bas: document.getElementById('campBasNom').textContent, label: document.querySelector('[data-case="52"]').getAttribute('aria-label'), annuler: document.getElementById('btnAnnuler').disabled }));
  dire(e.mode === 'ia' && e.trait === 1 && e.coups === 20 && vue.pieces === 32 && vue.annuler && vue.haut === 'La machine' && vue.bas === 'Vous',
    '1 départ : 32 pièces, 20 coups, étiquette « ' + vue.label + ' »');

  /* --- 2. un coup, la machine répond, on annule --- */
  await page.selectOption('#selNiveau', 'facile');
  await clic('e2');
  const marques = await page.evaluate(() => ({ points: document.querySelectorAll('#cibles .cible').length, choisie: document.querySelectorAll('#marques .choisie').length }));
  await clic('e4');
  e = await E();
  dire(marques.points === 2 && marques.choisie === 1 && e.sans[0] === 'e4' && e.trait === -1, '2a toucher e2 puis e4 : deux arrivées proposées, e4 joué');
  await clic('d2'); 
  dire((await E()).selection === null, '2b toucher pendant le tour de la machine : ignoré');
  await page.waitForFunction(() => window.__echecs.etat().trait === 1, null, { timeout: 8000 });
  e = await E();
  const feuille = await page.textContent('#feuille');
  dire(e.sans.length === 2 && feuille.indexOf('1.') >= 0 && feuille.indexOf('e4') >= 0, '2c la machine a répondu (' + e.sans.join(' ') + '), la feuille de partie l’inscrit');
  await page.click('#btnAnnuler');
  e = await E();
  dire(e.historique === 0 && e.trait === 1 && (await piece('e2')) === 1 && await page.isDisabled('#btnAnnuler'), '2d Annuler reprend votre coup et la réponse de la machine');

  /* --- 3. à deux : roque, prise en passant, promotion --- */
  await page.selectOption('#selMode', 'duo');
  await poser('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
  await clic('e1');
  const roqueCibles = await page.evaluate(() => [...document.querySelectorAll('#cibles .cible')].length);
  await clic('g1');
  dire((await piece('g1')) === 6 && (await piece('f1')) === 4 && (await piece('h1')) === 0 && (await E()).sans[0] === 'O-O', '3a roque : toucher le roi puis g1 (' + roqueCibles + ' arrivées) ; la tour passe en f1');
  await clic('e8'); await clic('c8');
  dire((await piece('c8')) === -6 && (await piece('d8')) === -4 && (await piece('a8')) === 0 && (await E()).sans[1] === 'O-O-O', '3b grand roque noir : la tour passe en d8');

  await poser('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
  await clic('d7'); await clic('d5');
  await clic('e5');
  const prise = await page.evaluate(() => document.querySelectorAll('#cibles .cible-prise').length);
  await clic('d6');
  dire(prise === 1 && (await piece('d6')) === 1 && (await piece('d5')) === 0 && (await E()).sans[1] === 'exd6', '3c prise en passant : anneau sur d6, le pion d5 disparaît');

  await poser('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1');
  await clic('b7'); await clic('b8');
  const choix = await page.evaluate(() => document.querySelectorAll('.promo-choix').length);
  e = await E();
  dire(choix === 4 && e.promotion && e.sans.length === 0 && /Choisissez/.test(await page.textContent('#traitIndice')), '3d promotion : quatre pièces proposées, rien n’est joué avant le choix');
  await page.keyboard.press('Escape');
  dire(!(await E()).promotion && (await piece('b7')) === 1, '3e Échap renonce : le pion reste en b7');
  await clic('b7'); await clic('b8');
  await page.click('.promo-choix[data-promo="2"]');
  e = await E();
  dire((await piece('b8')) === 2 && e.sans[0] === 'b8=C', '3f promotion en cavalier choisie à la souris (' + e.sans[0] + ')');

  /* --- 4. échec, mat --- */
  await poser('4k3/8/8/8/8/8/3PP3/q3K3 w - - 0 1');
  const bandeau = await page.evaluate(() => [document.getElementById('traitCourant').getAttribute('data-echec'), document.querySelectorAll('#marques .echec').length, document.getElementById('traitIndice').textContent]);
  await clic('e2');
  dire(bandeau[0] === 'true' && bandeau[1] === 1 && /Échec/.test(bandeau[2]) && (await E()).selection === null && /échec/.test(await annonce()),
    '4a en échec : roi marqué, « ' + bandeau[2] + ' », une pièce qui ne protège pas est refusée');
  await poser('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  const avant = (await E()).score['1'];
  await clic('d1'); await clic('d8');
  e = await E();
  const verdict = await page.evaluate(() => [document.getElementById('verdict').getAttribute('data-montre'), document.getElementById('verdictTitre').textContent, document.getElementById('verdictTexte').textContent]);
  dire(e.fini && e.raison === 'mat' && e.score['1'] === avant + 1 && verdict[0] === 'true' && verdict[1] === 'Les blancs gagnent' && e.sans[0] === 'Td8#',
    '4b mat du couloir : « ' + verdict[1] + ' — ' + verdict[2] + ' », score compté');
  await page.click('#btnAnnuler');
  e = await E();
  dire(!e.fini && e.score['1'] === avant, '4c annuler le coup du mat retire la victoire du score');

  /* --- 5. clavier --- */
  await page.click('#btnPartie');
  await page.focus('[data-case="52"]');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  e = await E();
  dire(e.sans[0] === 'e4', '5a clavier : Entrée sur e2, deux fois ↑, Entrée joue e4');
  await page.keyboard.press('Control+z');
  dire((await E()).sans.length === 0, '5b Ctrl+Z annule');

  /* --- 6. avec les noirs contre la machine --- */
  await page.selectOption('#selMode', 'ia');
  await page.selectOption('#selCouleur', '-1');
  await page.waitForFunction(() => window.__echecs.etat().trait === -1, null, { timeout: 8000 });
  const ori = await page.evaluate(() => { const r = document.querySelector('[data-case="0"] rect').getBoundingClientRect(), s = document.querySelector('[data-case="63"] rect').getBoundingClientRect(); return [r.top > s.top, r.left > s.left]; });
  e = await E();
  dire(e.sans.length === 1 && ori[0] && ori[1] && (await page.textContent('#campBasNom')) === 'Vous', '6 avec les noirs : la machine ouvre (' + e.sans[0] + '), l’échiquier est retourné');

  /* --- 7. sauvegarde --- */
  await page.selectOption('#selCouleur', '1');
  await page.selectOption('#selMode', 'duo');
  await page.evaluate(() => { ['e4', 'e5', 'Cf3', 'Cc6'].forEach(s => window.__echecs.jouerSan(s)); });
  await page.reload();
  e = await E();
  dire(e.mode === 'duo' && e.sans.join(' ') === 'e4 e5 Cf3 Cc6' && e.historique === 4, '7a rechargement : la partie et son historique reviennent (' + e.sans.join(' ') + ')');
  const hostiles = [
    '{"mode":"duo","depart":"8/8/8/8/8/8/8/8 w - - 0 1","coups":[]}',
    '{"mode":"duo","depart":"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","coups":[[52,20,0]]}',
    '{"mode":"duo","depart":"4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1","coups":[]}',
    '{"mode":"duo","depart":"P3k3/8/8/8/8/8/8/4K3 w - - 0 1","coups":[]}',
    '{"mode":"duo","depart":"4k3/8/8/8/8/8/8/R3K3 w - - 0 1","coups":"x"}',
    'pas du json', '[1,2]'
  ];
  let tenus = 0;
  for (const h of hostiles) {
    await page.evaluate((h) => localStorage.setItem('echecs.v1', h), h);
    await page.reload();
    e = await E();
    if (e.fen.indexOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq') === 0 && !erreurs.length) tenus++;
  }
  dire(tenus === hostiles.length, '7b sauvegardes hostiles (' + tenus + '/' + hostiles.length + ') : on repart d’un échiquier neuf, sans erreur');

  /* --- 8. téléphone --- */
  const tel = await nav.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const pt = await tel.newPage(); pt.on('pageerror', x => erreurs.push(x.message));
  await pt.goto(URL);
  await pt.selectOption('#selMode', 'duo');
  await pt.tap('[data-case="52"]'); await pt.tap('[data-case="36"]');
  const tl = await pt.evaluate(() => [window.__echecs.etat().sans.join(' '), document.documentElement.scrollWidth, window.innerWidth]);
  dire(tl[0] === 'e4' && tl[1] === tl[2], '8 téléphone : toucher e2 puis e4 au doigt, sans défilement horizontal');

  dire(!erreurs.length, '9 aucune erreur dans la page' + (erreurs.length ? ' : ' + erreurs.join(' | ') : ''));
  await nav.close();
  console.log(ko ? '\nBANC EN ÉCHEC : ' + ko + ' contrôle(s)' : '\nTous les contrôles passent.');
  process.exit(ko ? 1 : 0);
})();
