/* E4 (revue n° 5) — La palette des metiers apres une rotation de l'ecran.
 *
 * placerPalette() n'est appele qu'a l'ouverture : si la fenetre change de
 * taille pendant que la palette attend un choix (telephone que l'on tourne),
 * elle reste aux anciennes coordonnees, eventuellement hors de l'ecran, et le
 * temps reste gele. Attendu : un changement de taille ou d'orientation ferme
 * la visee et rend la main au jeu.
 *
 *   node jeux-qualite/tests/taupes/e4-rotation.js
 */
'use strict';
const { chromium } = require('playwright');
const O = require('./outils.js');

/* Niveau 2, le jeu tourne ; une taupe marche. Rend ses coordonnees ecran. */
const preparer = (page) => page.evaluate(() => {
  const T = window.__taupes;
  T.charger(1); T.pause(false);
  let g = 0; while (T.etat().vivantes.length === 0 && g++ < 400) T.pas(1);
  T.pas(40);
  const v = T.etat().vivantes[0], r = document.getElementById('toile').getBoundingClientRect();
  return { x: Math.round(r.left + v.x * r.width / 480), y: Math.round(r.top + (v.y - 5) * r.height / 200), stock: T.etat().stock };
});
const lire = (page) => page.evaluate(() => {
  const T = window.__taupes, p = document.getElementById('palette'), r = p.getBoundingClientRect(), cs = getComputedStyle(p);
  const b = p.children[0], rb = b ? b.getBoundingClientRect() : null;
  return {
    visee: T.visee(), gel: T.gel(), actif: p.getAttribute('data-actif'), choix: p.getAttribute('data-choix'),
    voile: !document.getElementById('voile').hidden, visibilite: cs.visibility,
    rect: { g: Math.round(r.left), d: Math.round(r.right), h: Math.round(r.top), b: Math.round(r.bottom) },
    iw: window.innerWidth, ih: window.innerHeight,
    dedans: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
    bouton: rb ? { x: Math.round(rb.left + rb.width / 2), y: Math.round(rb.top + rb.height / 2) } : null,
    stock: T.etat().stock, pas: T.etat().apparues + '/' + T.etat().vivantes.map((v) => v.x + ',' + v.y).join(' ')
  };
});
/* Le jeu avance-t-il tout seul ? On compare deux lectures a 600 ms d'ecart. */
const avance = async (page) => {
  const a = (await lire(page)).pas;
  await page.waitForTimeout(600);
  const b = (await lire(page)).pas;
  return a !== b;
};

(async () => {
  const R = O.rapport('E4 palette et rotation');
  const nav = await chromium.launch();

  /* ---- 1. au doigt, palette en attente d'un choix, on tourne le telephone ---- */
  R.titre('au doigt : 740 × 360 couche, puis 360 × 740 debout');
  let page = await O.ouvrir(nav, { viewport: { width: 740, height: 360 }, tactile: true });
  let cdp = await page.context().newCDPSession(page);
  let c = await preparer(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] });
  await page.waitForTimeout(150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  let s = await lire(page);
  R.dire(s.visee !== null && s.gel.visee && s.actif === 'true' && s.choix === 'true' && s.dedans,
    'preparation : palette ouverte en attente d\'un choix, temps gele, dans l\'ecran (rect ' + JSON.stringify(s.rect) + ' sur ' + s.iw + ' × ' + s.ih + ')');
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(250);
  s = await lire(page);
  R.dire(s.actif === 'false' || s.dedans,
    'apres rotation, aucune palette ouverte hors de l\'ecran (ouverte=' + s.actif + ', rect ' + JSON.stringify(s.rect) + ' sur ' + s.iw + ' × ' + s.ih + ')');
  R.dire(s.visee === null && s.actif === 'false' && s.choix === 'false' && !s.voile,
    'apres rotation, la visee est fermee (visee=' + JSON.stringify(s.visee) + ', palette=' + s.actif + ', voile=' + s.voile + ')');
  R.dire(!s.gel.visee, 'apres rotation, le temps n\'est plus gele par la visee (gel=' + JSON.stringify(s.gel) + ')');
  R.dire(await avance(page), 'apres rotation, le jeu avance tout seul');
  R.dire(JSON.stringify(s.stock) === JSON.stringify(c.stock), 'la rotation ne depense aucun metier');
  /* et l'on peut rouvrir : la palette se place dans le nouvel ecran */
  c = await preparer(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 2 }] });
  await page.waitForTimeout(150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  s = await lire(page);
  R.dire(s.visee !== null && s.actif === 'true' && s.dedans,
    'rouverte apres rotation, la palette tient dans l\'ecran (rect ' + JSON.stringify(s.rect) + ' sur ' + s.iw + ' × ' + s.ih + ')');
  R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
  await page.close();

  /* ---- 2. au doigt, le doigt encore pose, on tourne ---- */
  R.titre('au doigt : rotation pendant que le doigt vise');
  page = await O.ouvrir(nav, { viewport: { width: 740, height: 360 }, tactile: true });
  cdp = await page.context().newCDPSession(page);
  c = await preparer(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] });
  await page.waitForTimeout(150);
  s = await lire(page);
  R.dire(s.visee !== null && s.gel.visee, 'preparation : le doigt vise, temps gele');
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(250);
  s = await lire(page);
  R.dire(s.visee === null && !s.gel.visee && s.actif === 'false', 'apres rotation, la visee est fermee et le temps repart (visee=' + JSON.stringify(s.visee) + ', gel=' + JSON.stringify(s.gel) + ')');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  s = await lire(page);
  R.dire(s.visee === null && JSON.stringify(s.stock) === JSON.stringify(c.stock) && page.erreurs.length === 0,
    'lever le doigt ensuite ne donne aucun metier et ne casse rien (erreurs : ' + JSON.stringify(page.erreurs) + ')');
  await page.close();

  /* ---- 3. a la souris, fenetre redimensionnee ; puis l'evenement orientationchange seul ---- */
  R.titre('a la souris : fenetre redimensionnee, puis orientationchange');
  page = await O.ouvrir(nav, { viewport: { width: 1280, height: 900 } });
  c = await preparer(page);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(150);
  s = await lire(page);
  R.dire(s.visee !== null && s.choix === 'true', 'preparation : palette ouverte par un clic sur une taupe');
  await page.setViewportSize({ width: 700, height: 500 });
  await page.waitForTimeout(250);
  s = await lire(page);
  R.dire(s.visee === null && !s.gel.visee && (s.actif === 'false' || s.dedans),
    'fenetre reduite a 700 × 500 : visee fermee, temps degele (palette=' + s.actif + ', rect ' + JSON.stringify(s.rect) + ')');
  c = await preparer(page);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(150);
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  await page.waitForTimeout(100);
  s = await lire(page);
  R.dire(s.visee === null && !s.gel.visee && s.actif === 'false', 'evenement orientationchange : visee fermee, temps degele (visee=' + JSON.stringify(s.visee) + ')');
  /* une pause voulue par le joueur n'est pas levee par la rotation */
  c = await preparer(page);
  await page.evaluate(() => window.__taupes.pause(true));
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(150);
  await page.setViewportSize({ width: 900, height: 600 });
  await page.waitForTimeout(250);
  s = await lire(page);
  R.dire(s.visee === null && s.gel.pause === true, 'en pause voulue : la rotation ferme la visee mais garde la pause (gel=' + JSON.stringify(s.gel) + ')');
  /* sans visee ouverte, un redimensionnement ne change rien */
  await page.evaluate(() => window.__taupes.pause(false));
  const avant = (await lire(page)).stock;
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(150);
  s = await lire(page);
  R.dire(s.visee === null && JSON.stringify(s.stock) === JSON.stringify(avant) && (await avance(page)), 'sans visee ouverte, redimensionner ne change rien : le jeu continue');
  R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
  await page.close();

  R.fin(nav);
})().catch((e) => { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
