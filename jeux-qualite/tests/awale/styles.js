/*
 * Awalé — styles au choix (jeux-qualite/STYLES.md, points 1 à 6) : classique
 * par défaut sans aucune image, trois styles en images (plateau, une image par
 * graine, un tas au-delà de 22), choix commun au site, hors ligne par le cache
 * « styles-v1 », retour au classique sur une image absente, aucune erreur.
 *
 *   node jeux-qualite/tests/awale/styles.js      (port 4042)
 */
'use strict';
const banc = require('../outils/banc-styles.js');

banc({
  nom: 'awale', port: 4042, autre: 'memory',
  /* tas-4 n'est pas utilisé par la page (voir le commentaire de PIECES_STYLE) */
  pieces: ['plateau', 'graine', 'tas-12'],
  plateau: '#plateau',
  preparer: (page) => page.selectOption('#selNiveau', 'facile'),
  libelles: (page) => page.evaluate(() => document.getElementById('plateau').getAttribute('aria-label') + '|' +
    Array.prototype.map.call(document.querySelectorAll('#plateau [data-case]'), (c) => c.getAttribute('aria-label').replace(', jouable', '')).join('|')),
  partie: (page) => page.evaluate(() => { const e = window.__awale.etat(); return JSON.stringify([e.etat.cases, e.etat.greniers, e.etat.trait, e.coups]); }),
  /* quelques semailles par de vrais clics sur les cases du sud ; la machine répond */
  jouer: async (page) => {
    let n = 0;
    for (let k = 0; k < 3; k++) {
      await page.waitForFunction(() => { const e = window.__awale.etat(); return !e.occupe && (e.etat.fini || e.etat.trait === 1); }, null, { timeout: 15000 });
      const i = await page.evaluate(() => { const e = window.__awale.etat(); return e.etat.fini ? -1 : window.__awale.coupsLegaux(e.etat)[0]; });
      if (i < 0) break;
      const avant = await page.evaluate(() => window.__awale.etat().coups);
      await page.click('#plateau [data-case="' + i + '"]');
      if ((await page.evaluate(() => window.__awale.etat().coups)) > avant) n++;
    }
    await page.waitForFunction(() => { const e = window.__awale.etat(); return !e.occupe && (e.etat.fini || e.etat.trait === 1); }, null, { timeout: 15000 });
    return n;
  }
});
