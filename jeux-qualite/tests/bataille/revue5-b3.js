/*
 * Bataille navale — B3 : un geste relâché hors de la mer adverse ne tire pas.
 *
 *   node jeux-qualite/tests/bataille/revue5-b3.js
 *
 * Aucun serveur : la page est ouverte depuis le disque.
 */
const path = require('path');
const O = require('./revue5-outils');
const FICHIER = 'file://' + path.resolve(__dirname, '../../../bataille/index.html');

O.executer(async (nav, c) => {
  const err = [];
  const page = await O.ouvrir(nav, FICHIER, { viewport: { width: 1280, height: 900 } }, err);
  const centre = (sel) => page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel);
  const tires = async () => (await O.etat(page)).tirs[1].reduce((n, v, i) => (v ? n.concat(i) : n), []);

  /* ---------- B3 ---------- */
  await page.evaluate(() => {
    const B = window.__bataille;
    B.regler('10', 'ia', 'facile');
    B.flotteAuHasard(1);
    B.forcerBataille();
  });
  const e0 = await O.etat(page);
  c.dire(e0.phase === 'bataille' && e0.trait === 1, 'B3a en bataille, au joueur de tirer : phase ' + e0.phase + ', trait ' + e0.trait);

  const depart = await centre('#grilleCible [data-case="0"]');
  const chezMoi = await centre('#grilleMoi [data-case="37"]');
  await page.mouse.move(depart.x, depart.y);
  await page.mouse.down();
  await page.mouse.move((depart.x + chezMoi.x) / 2, (depart.y + chezMoi.y) / 2, { steps: 4 });
  await page.mouse.move(chezMoi.x, chezMoi.y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  let t = await tires();
  c.dire(t.length === 0, 'B3b geste commencé sur la mer adverse, relâché sur sa propre grille : ' +
    (t.length ? 'tir parti en case ' + t.join(',') : 'aucun tir'));

  /* Le glissement à l'intérieur de la mer adverse reste une correction de visée. */
  await page.evaluate(() => {
    const B = window.__bataille;
    B.regler('10', 'ia', 'facile');
    B.flotteAuHasard(1);
    B.forcerBataille();
  });
  const a = await centre('#grilleCible [data-case="0"]');
  const b = await centre('#grilleCible [data-case="15"]');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  t = await tires();
  c.dire(t.length === 1 && t[0] === 15, 'B3c glissé de A1 à F2 dans la mer adverse : tir en case ' + t.join(','));

  c.dire(err.length === 0, 'B3d aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
