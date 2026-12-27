/*
 * Dames — styles au choix (jeux-qualite/STYLES.md, points 1 à 6) : classique
 * par défaut sans aucune image, trois styles en images, choix commun au site,
 * hors ligne par le cache « styles-v1 », retour au classique sur une image
 * absente, aucune erreur de script.
 *
 *   node jeux-qualite/tests/dames/styles.js      (port 4041)
 */
'use strict';
const banc = require('../outils/banc-styles.js');

/* Un coup du joueur par de vrais clics sur les cases, puis la réponse de la machine. */
async function unCoup(page) {
  await page.waitForFunction(() => { const e = window.__dames.etat(); return !e.pense && (e.mode === 'duo' || e.trait === e.couleur); }, null, { timeout: 10000 });
  const c = await page.evaluate(() => {
    const e = window.__dames.etat();
    const coups = window.__dames.coupsLegaux(e.p, e.trait).filter((c) => c.chemin.length === 1);
    return coups.length ? { de: coups[0].de, vers: coups[0].vers } : null;
  });
  if (!c) return false;
  const avant = (await page.evaluate(() => window.__dames.etat().historique));
  await page.click('#damier [data-case="' + c.de + '"]');
  await page.click('#damier [data-case="' + c.vers + '"]');
  return (await page.evaluate(() => window.__dames.etat().historique)) > avant;
}

banc({
  nom: 'dames', port: 4041, autre: 'awale',
  pieces: ['case-claire', 'case-sombre', 'pion-clair', 'pion-sombre', 'dame-clair', 'dame-sombre'],
  plateau: '#damier',
  preparer: (page) => page.selectOption('#selNiveau', 'facile'),
  libelles: (page) => page.evaluate(() => document.getElementById('damier').getAttribute('aria-label') + '|' +
    Array.prototype.map.call(document.querySelectorAll('#damier [data-case]'), (c) => c.getAttribute('aria-label')).join('|')),
  partie: (page) => page.evaluate(() => { const e = window.__dames.etat(); return JSON.stringify([e.p, e.trait, e.historique]); }),
  jouer: async (page) => {
    let n = 0;
    for (let k = 0; k < 3; k++) if (await unCoup(page)) n++;
    await page.waitForFunction(() => !window.__dames.etat().pense, null, { timeout: 10000 });
    return n;
  }
});
