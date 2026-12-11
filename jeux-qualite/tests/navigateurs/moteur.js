/* Choix du moteur de Playwright pour les bancs d'écran : chromium, firefox ou webkit.
 *
 * Ici seul Chromium est installé, et rien ne doit l'être en plus. Un moteur
 * absent n'est pas un échec : le banc le dit et sort avec le code 0, pour que
 * le lanceur général ne le compte pas comme cassé. Ailleurs (poste de
 * développement, CI) : `npx playwright install firefox webkit`, puis relancer
 * le même banc avec le nom du moteur.
 */
'use strict';
const fs = require('fs');

const MOTEURS = ['chromium', 'firefox', 'webkit'];

/* Rend { nom, type } ou sort proprement (code 0) si le moteur n'est pas là. */
function moteurDemande(nom) {
  if (MOTEURS.indexOf(nom) < 0) {
    console.error('moteur inconnu « ' + nom + ' » : attendu ' + MOTEURS.join('|'));
    process.exit(2);
  }
  const pw = require('playwright');
  let exe = null;
  try { exe = pw[nom].executablePath(); } catch (e) { exe = null; }
  if (!exe || !fs.existsSync(exe)) {
    console.log('SAUTÉ : le moteur ' + nom + ' n’est pas installé sur cette machine' + (exe ? ' (attendu : ' + exe + ')' : '') +
      '. Rien n’a été mesuré. Pour le faire tourner : npx playwright install ' + nom + ' (hors de cette machine), puis relancer.');
    process.exit(0);
  }
  return { nom, type: pw[nom], exe, version: null };
}

module.exports = { MOTEURS, moteurDemande };
