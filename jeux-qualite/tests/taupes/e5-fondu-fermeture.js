/* E5 (revue n° 5) — Des que la palette se ferme, ses boutons ne doivent plus
 * prendre le focus ni intercepter un clic. Avant correction, elle restait
 * « visible » pendant les 0,11 s de son fondu de fermeture.
 *
 * Comme dans d7-palette.js, on n'attend pas l'animation a l'horloge : les
 * transitions CSS sont mises en pause (API Web Animations) et placees a
 * l'instant voulu, puis on sonde (elementFromPoint, focus(), Tab, vrai clic).
 *
 *   node jeux-qualite/tests/taupes/e5-fondu-fermeture.js
 */
'use strict';
const { chromium } = require('playwright');
const O = require('./outils.js');

/* Niveau 2 en pause (la visee reste possible), une taupe qui marche ; rend ses coordonnees ecran. */
const preparer = (page) => page.evaluate(() => {
  const T = window.__taupes; T.charger(1); T.pause(true); T.pas(70);
  const v = T.etat().vivantes[0], r = document.getElementById('toile').getBoundingClientRect();
  return { x: Math.round(r.left + v.x * r.width / 480), y: Math.round(r.top + (v.y - 5) * r.height / 200) };
});
/* Sonde le premier bouton de la palette. */
const sonder = (page) => page.evaluate(() => {
  const p = document.getElementById('palette'), b = p.children[0], r = b.getBoundingClientRect();
  const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
  let n = document.elementFromPoint(x, y), touche = false;
  while (n && n !== document.body) { if (n === p) touche = true; n = n.parentNode; }
  const avant = document.activeElement; b.focus(); const focus = document.activeElement === b; if (focus && avant && avant.focus) avant.focus();
  const cs = getComputedStyle(p);
  return { x, y, touche, focus, visibilite: cs.visibility, opacite: +(+cs.opacity).toFixed(3),
           cle: b.getAttribute('data-palette-metier'), stock: window.__taupes.etat().stock, visee: window.__taupes.visee() };
});
/* Fige les transitions de la palette a l'instant t (ms). Rend le nombre de transitions figees. */
const figer = (page, t) => page.evaluate((t) => {
  const p = document.getElementById('palette'); getComputedStyle(p).opacity;
  const as = p.getAnimations();
  as.forEach((a) => { a.pause(); a.currentTime = t; });
  return as.length;
}, t);
const finir = (page) => page.evaluate(() => { document.getElementById('palette').getAnimations().forEach((a) => a.finish()); });
/* Combien d'arrets de tabulation tombent dans la palette sur n appuis ? */
const tabulations = async (page, n) => {
  let dans = 0;
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#palette')))) dans++;
  }
  return dans;
};

(async () => {
  const R = O.rapport('E5 palette : fermeture');
  const nav = await chromium.launch();
  const page = await O.ouvrir(nav, {});

  /* ---- ouverture : animee, et utilisable sans attendre l'animation (non-regression) ---- */
  let c = await preparer(page);
  await page.mouse.click(c.x, c.y);
  let n = await figer(page, 40);
  let s = await sonder(page);
  R.dire(n > 0 && s.opacite > 0 && s.opacite < 1 && s.visibilite === 'visible',
    'ouverture, animation figee a 40 ms : elle est toujours animee (' + n + ' transition(s), opacite ' + s.opacite + ')');
  R.dire(s.touche && s.focus, 'ouverture, animation figee a 40 ms : deja cliquable=' + s.touche + ', focalisable=' + s.focus);
  await finir(page);

  /* ---- fermeture : sondee au tout debut, a mi-course et presque au bout de l'ancien fondu ---- */
  for (const t of [0, 50, 100]) {
    await finir(page);
    c = await preparer(page);
    if ((await sonder(page)).visee === null) await page.mouse.click(c.x, c.y);
    await O.images(page, 12);
    await page.keyboard.press('Escape');
    n = await figer(page, t);
    s = await sonder(page);
    R.dire(s.visibilite === 'hidden', 'fermeture, sondee a ' + t + ' ms : visibility=' + s.visibilite + ' (opacite ' + s.opacite + ', ' + n + ' transition(s) en cours)');
    R.dire(!s.focus, 'fermeture, a ' + t + ' ms : un bouton de la palette refuse le focus (focus obtenu=' + s.focus + ')');
    R.dire(!s.touche, 'fermeture, a ' + t + ' ms : la palette n\'est plus sous le pointeur (elementFromPoint la trouve=' + s.touche + ')');
    await page.focus('#selNiveau');
    const tab = await tabulations(page, 40);
    R.dire(tab === 0, 'fermeture, a ' + t + ' ms : ' + tab + ' arret(s) de tabulation dans la palette sur 40 Tab');
    await page.mouse.click(s.x, s.y);
    const s2 = await sonder(page);
    R.dire(s2.stock[s.cle] === s.stock[s.cle] && s2.visee === null,
      'fermeture, a ' + t + ' ms : un vrai clic a l\'emplacement du bouton ne donne aucun metier (stock ' + s.cle + ' ' + s.stock[s.cle] + ' -> ' + s2.stock[s.cle] + ')');
  }
  await finir(page);

  /* ---- au repos, puis rouverte ---- */
  await O.images(page, 12);
  s = await sonder(page);
  R.dire(!s.touche && !s.focus && s.visibilite === 'hidden', 'au repos : ni clic, ni focus, visibility=' + s.visibilite);
  c = await preparer(page);
  await page.mouse.click(c.x, c.y);
  await O.images(page, 12);
  s = await sonder(page);
  await page.mouse.click(s.x, s.y);
  const s3 = await sonder(page);
  R.dire(s.touche && s.focus && s.visibilite === 'visible' && s3.stock[s.cle] === s.stock[s.cle] - 1 && s3.visee === null,
    'rouverte : cliquable=' + s.touche + ', focalisable=' + s.focus + ', clic sur ' + s.cle + ' : stock ' + s.stock[s.cle] + ' -> ' + s3.stock[s.cle]);

  /* ---- un metier donne ferme la palette : meme regle ---- */
  c = await preparer(page);
  await page.mouse.click(c.x, c.y);
  await O.images(page, 12);
  s = await sonder(page);
  await page.mouse.click(s.x, s.y);
  await figer(page, 50);
  s = await sonder(page);
  R.dire(s.visibilite === 'hidden' && !s.focus && !s.touche, 'apres un metier donne, a 50 ms : visibility=' + s.visibilite + ', focus=' + s.focus + ', sous le pointeur=' + s.touche);
  await finir(page);

  /* ---- changement de niveau pendant que la palette est ouverte ---- */
  c = await preparer(page);
  await page.mouse.click(c.x, c.y);
  await O.images(page, 6);
  await page.evaluate(() => window.__taupes.charger(0));
  await figer(page, 60);
  s = await sonder(page);
  R.dire(!s.focus && !s.touche && s.visee === null, 'niveau recharge palette ouverte, a 60 ms : ni focus ni clic (focus=' + s.focus + ', sous le pointeur=' + s.touche + ')');
  await finir(page);

  R.dire(page.erreurs.length === 0, 'aucune erreur de script : ' + JSON.stringify(page.erreurs));
  await page.close();
  R.fin(nav);
})().catch((e) => { console.log('ECHEC banc interrompu : ' + (e && e.stack || e)); process.exit(2); });
