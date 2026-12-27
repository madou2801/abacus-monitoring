/*
 * Bataille navale — compte rendu n° 6 §8 : au clavier, pendant le placement,
 * la touche R (pivoter le navire) faisait perdre le focus à la case de la
 * grille : le joueur au clavier devait revenir dans la grille avec Tab.
 *
 *   node jeux-qualite/tests/bataille/touche-r.js
 *
 * Demande un serveur de jeu à l'écoute (JEUX_ESSAI_PORT) : tout.js s'en charge.
 */
'use strict';
const O = require('./revue5-outils');
const URL = O.adresse(O.PORT);

O.executer(async (nav, c) => {
  const err = [];
  const page = await O.ouvrir(nav, URL, null, err);
  await page.evaluate(() => window.__bataille.regler('10', 'ia', 'moyen'));
  /* au clavier : focus sur une case de « ma flotte », flèche à droite, puis R */
  await page.focus('#grilleMoi [data-case="0"]');
  await page.keyboard.press('ArrowRight');
  const avant = await page.evaluate(() => { const a = document.activeElement; return a && a.getAttribute('data-case'); });
  const lib0 = await page.textContent('#libPivot');
  await page.keyboard.press('r');
  const apres = await page.evaluate(() => {
    const a = document.activeElement;
    return { cas: a && a.getAttribute && a.getAttribute('data-case'), dansGrille: !!(a && document.getElementById('grilleMoi').contains(a)), tag: a ? a.tagName : null };
  });
  const lib1 = await page.textContent('#libPivot');
  c.dire(avant === '1' && lib1 !== lib0 && apres.dansGrille && apres.cas === '1',
    'R1 touche R sur la case B1 : sens « ' + lib0 + ' » → « ' + lib1 + ' », focus ' + (apres.dansGrille ? 'gardé sur la case ' + apres.cas : 'PERDU (' + apres.tag + ')'));
  /* on enchaîne au clavier : la flèche et Entrée agissent sans repasser par Tab */
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const pose = await page.evaluate(() => window.__bataille.etat().flottes[1].length);
  c.dire(pose === 1, 'R2 après R, flèche puis Entrée posent le navire : ' + pose + ' navire posé');
  /* R pendant que le focus est hors de la grille : pivote, sans voler le focus */
  await page.focus('#btnHasard');
  await page.keyboard.press('r');
  const hors = await page.evaluate(() => document.activeElement && document.activeElement.id);
  c.dire(hors === 'btnHasard', 'R3 R avec le focus sur « Au hasard » : le focus y reste (' + hors + ')');
  c.dire(err.length === 0, 'R4 aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
