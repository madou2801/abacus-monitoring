/*
 * Memory — styles au choix (jeux-qualite/STYLES.md, points 1 à 6) : classique
 * par défaut sans aucune image, trois styles où seul le dos des cartes change
 * (les faces restent celles du jeu), choix commun au site, hors ligne par le
 * cache « styles-v1 », retour au classique sur une image absente, aucune erreur.
 *
 *   node jeux-qualite/tests/memory/styles.js      (port 4043)
 */
'use strict';
const banc = require('../outils/banc-styles.js');

const calme = (page) => page.waitForFunction(() => window.__memory.etat().vues.length === 0, null, { timeout: 10000 });

banc({
  nom: 'memory', port: 4043, autre: 'dames',
  /* retournement n'est pas utilisé par la page (voir PIECES_STYLE) */
  pieces: ['dos'],
  plateau: '#cartes',
  libelles: (page) => page.evaluate(() => document.getElementById('cartes').getAttribute('aria-label') + '|' +
    Array.prototype.map.call(document.querySelectorAll('#cartes [data-carte]'), (c) => c.getAttribute('aria-label')).join('|')),
  partie: (page) => page.evaluate(() => { const e = window.__memory.etat(); return JSON.stringify([e.paquet, e.trouvees, e.vues, e.essais]); }),
  /* une paire trouvée puis une erreur, par de vrais clics sur les cartes */
  jouer: async (page) => {
    await calme(page);
    const e = await page.evaluate(() => window.__memory.etat());
    const libres = e.paquet.map((m, i) => i).filter((i) => !e.trouvees[i]);
    const a = libres[0], b = libres.filter((i) => i !== a && e.paquet[i] === e.paquet[a])[0];
    const c = libres.filter((i) => i !== a && i !== b)[0], d = libres.filter((i) => i !== a && i !== b && i !== c && e.paquet[i] !== e.paquet[c])[0];
    const avant = e.essais;
    for (const i of [a, b, c, d]) await page.click('#cartes [data-carte="' + i + '"]');
    await page.click('#cartes', { position: { x: 4, y: 4 } }).catch(() => {});
    await calme(page);
    const apres = await page.evaluate(() => window.__memory.etat());
    return (apres.essais - avant) + (apres.trouvees[a] && apres.trouvees[b] ? 0 : -10);
  }
});
