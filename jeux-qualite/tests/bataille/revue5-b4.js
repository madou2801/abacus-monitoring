/*
 * Bataille navale — B4 : la touche R ne fait pivoter qu'une fois.
 *
 *   node jeux-qualite/tests/bataille/revue5-b4.js
 *
 * Aucun serveur : la page est ouverte depuis le disque.
 */
const path = require('path');
const O = require('./revue5-outils');
const FICHIER = 'file://' + path.resolve(__dirname, '../../../bataille/index.html');

O.executer(async (nav, c) => {
  const err = [];
  const page = await O.ouvrir(nav, FICHIER, { viewport: { width: 1280, height: 900 } }, err);
  /* ---------- B4 ---------- */
  await page.evaluate(() => window.__bataille.regler('10', 'ia', 'facile'));
  const lib = () => page.evaluate(() => document.getElementById('libPivot').textContent);
  const avant = await lib();
  await page.focus('#grilleMoi [data-case="0"]');
  await page.keyboard.press('r');
  const apres = await lib();
  c.dire(avant === 'Horizontal' && apres === 'Vertical',
    'B4a R sur une case de sa grille : ' + avant + ' → ' + apres);
  await page.keyboard.press('r');
  c.dire((await lib()) === 'Horizontal', 'B4b un second R revient à l’horizontale : ' + (await lib()));

  /* Hors de la grille, R pivote toujours (une fois). */
  await page.focus('#btnHasard');
  await page.keyboard.press('r');
  c.dire((await lib()) === 'Vertical', 'B4c R hors de la grille pivote une fois : ' + (await lib()));

  c.dire(err.length === 0, 'B4d aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
