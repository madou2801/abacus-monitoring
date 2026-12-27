/*
 * Taquin — revue n° 5, constat J3 : les flèches ne déplacent pas de tuile quand
 * le focus est sur une commande (bouton, résumé de la règle). Elles restent
 * actives sur le plateau, tuiles comprises, et sur la page sans focus.
 *
 *   node jeux-qualite/tests/taquin/j3-fleches-focus.js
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

  /* le vide au centre d'un 3 × 3 : les quatre flèches ont chacune une tuile à pousser */
  const DEPART = [1, 2, 3, 4, 0, 5, 7, 8, 6];
  const poser = () => page.evaluate((c) => {
    const s = document.getElementById('selTaille');
    s.value = '3'; s.dispatchEvent(new Event('change'));
    window.__taquin.poser(c);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }, DEPART);
  const etat = () => page.evaluate(() => { const e = window.__taquin.etat(); return { cases: e.cases.join(','), coups: e.coups, focus: document.activeElement ? (document.activeElement.id || document.activeElement.tagName.toLowerCase()) : '' }; });
  const FLECHES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

  /* 1. focus sur une commande : aucune flèche ne joue */
  for (const [sel, nom] of [['#btnMelanger', 'bouton « Mélanger »'], ['details.regle summary', 'résumé « Règle du jeu »']]) {
    for (const f of FLECHES) {
      await poser();
      await page.focus(sel);
      await page.keyboard.press(f);
      const e = await etat();
      dire(e.cases === DEPART.join(',') && e.coups === 0, '1 focus sur le ' + nom + ', ' + f + ' : aucune tuile ne bouge (coups=' + e.coups + ', cases=' + e.cases + ')');
    }
  }
  /* le bouton « Annuler » n'est focalisable qu'après un coup */
  await poser();
  await page.evaluate(() => window.__taquin.jouer(5));
  await page.focus('#btnAnnuler');
  await page.keyboard.press('ArrowRight');
  let e = await etat();
  dire(e.coups === 1, '1 focus sur le bouton « Annuler », ArrowRight : aucune tuile ne bouge (coups=' + e.coups + ')');

  /* 2. le plateau garde ses flèches : sans focus, et le focus sur une tuile */
  await poser();
  await page.keyboard.press('ArrowLeft');
  e = await etat();
  dire(e.coups === 1 && e.cases === '1,2,3,4,5,0,7,8,6', '2 sans focus, ArrowLeft pousse la tuile de droite (cases=' + e.cases + ')');
  await poser();
  await page.focus('#bac .tuile[data-tuile="4"]');
  await page.keyboard.press('ArrowRight');
  e = await etat();
  dire(e.coups === 1 && e.cases === '1,2,3,0,4,5,7,8,6', '2 focus sur une tuile, ArrowRight pousse la tuile de gauche (cases=' + e.cases + ')');
  await poser();
  await page.click('#bac .tuile[data-tuile="2"]');       /* un clic joue et laisse le focus sur la tuile */
  await page.keyboard.press('ArrowUp');
  e = await etat();
  dire(e.coups === 2 && e.cases === DEPART.join(','), '2 après un clic sur une tuile, ArrowUp joue encore (coups=' + e.coups + ', cases=' + e.cases + ')');

  /* 3. Ctrl+Z reste disponible, focus sur un bouton compris */
  await poser();
  await page.keyboard.press('ArrowLeft');
  await page.focus('#btnMelanger');
  await page.keyboard.press('Control+z');
  e = await etat();
  dire(e.coups === 0 && e.cases === DEPART.join(','), '3 focus sur un bouton, Ctrl+Z annule toujours le coup (coups=' + e.coups + ')');

  dire(err.length === 0, 'aucune erreur de page (' + err.join(' | ') + ')');
  await nav.close();
  console.log(ko ? '\n' + ko + ' échec(s)' : '\ntout passe');
  process.exit(ko ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
