/*
 * Bataille navale — B5 : à deux sur le même écran, aucune flotte ne doit se
 * trouver dans le DOM des grilles pendant un écran « Passez l'appareil ».
 *
 *   node jeux-qualite/tests/bataille/revue5-b5.js
 *
 * Aucun serveur : la page est ouverte depuis le disque.
 */
const path = require('path');
const O = require('./revue5-outils');
const FICHIER = 'file://' + path.resolve(__dirname, '../../../bataille/index.html');

O.executer(async (nav, c) => {
  const err = [];
  const page = await O.ouvrir(nav, FICHIER, { viewport: { width: 1280, height: 900 } }, err);

  /* Ce que les grilles contiennent, visible ou non : coques dessinées, et
     libellés de cases qui nomment un navire (lus par un lecteur d'écran, ou
     par quiconque ouvre l'inspecteur). */
  const fuite = () => page.evaluate(() => {
    const noms = /Porte-avions|Croiseur|Contre-torpilleur|Sous-marin|Torpilleur/;
    const grilles = document.querySelectorAll('#grilleMoi, #grilleCible');
    let coques = 0, libelles = 0;
    grilles.forEach((g) => {
      coques += g.querySelectorAll('.nav').length;
      g.querySelectorAll('[aria-label]').forEach((n) => { if (noms.test(n.getAttribute('aria-label'))) libelles++; });
    });
    return { coques, libelles, panneau: !document.getElementById('panneau').hidden,
             titre: document.getElementById('panTitre').textContent };
  });
  const dit = (f) => f.coques + ' coque(s), ' + f.libelles + ' libellé(s) de navire';

  await page.evaluate(() => window.__bataille.regler('10', 'duo', 'moyen'));
  await page.click('#btnHasard');
  await page.click('#btnPret');
  let f = await fuite();
  c.dire(f.panneau && f.coques === 0 && f.libelles === 0,
    'B5a « ' + f.titre + ' » : ' + dit(f));

  await page.click('#panBtn');
  f = await fuite();
  c.dire(!f.panneau && f.coques === 0, 'B5b le joueur 2 place sur une mer vierge : ' + dit(f));
  await page.click('#btnHasard');
  f = await fuite();
  c.dire(f.coques === 5 && f.libelles === 17, 'B5c sa flotte posée se voit bien chez lui : ' + dit(f));
  await page.click('#btnPret');
  f = await fuite();
  c.dire(f.panneau && f.coques === 0 && f.libelles === 0,
    'B5d « ' + f.titre + ' » : ' + dit(f));

  await page.click('#panBtn');
  f = await fuite();
  c.dire(!f.panneau && f.coques === 5 && f.libelles === 17,
    'B5e après « Je suis prêt », le joueur au trait retrouve sa flotte : ' + dit(f));

  /* Un tir, puis l'écran de passage vers l'autre joueur. */
  await page.click('#grilleCible [data-case="0"]');
  await O.jusqua(page, () => !document.getElementById('panneau').hidden, null, 3000);
  f = await fuite();
  c.dire(f.panneau && f.coques === 0 && f.libelles === 0,
    'B5f après un tir, « ' + f.titre + ' » : ' + dit(f));
  await page.click('#panBtn');
  f = await fuite();
  c.dire(!f.panneau && f.coques >= 5 && f.libelles === 17,
    'B5g le joueur suivant retrouve sa flotte : ' + dit(f));

  /* Changer de mode pendant un écran de passage ne laisse pas la mer vide. */
  await page.click('#grilleCible [data-case="1"]');
  await O.jusqua(page, () => !document.getElementById('panneau').hidden, null, 3000);
  await page.selectOption('#selMode', 'ia');
  await page.click('#btnHasard');
  f = await fuite();
  c.dire(!f.panneau && f.coques === 5, 'B5h retour contre la machine pendant un passage : la mer se dessine, ' + dit(f));

  c.dire(err.length === 0, 'B5i aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
