/* Styles au choix du Puissance 4 (jeux-qualite/STYLES.md, points 1 à 6).
   node jeux-qualite/tests/puissance4/styles.js   (port 4032, ou BANC_PORT) */
'use strict';
require(require('path').resolve(__dirname, '..', 'styles', 'banc-grille.js')).executer({
  dossier: 'puissance4', crochet: '__puissance4', autre: 'morpion', port: 4032,
  pieces: ['case-percee', 'jeton-rouge', 'jeton-jaune', 'ligne-victoire'],
  cases: '#hitLayer [data-col]', attribut: 'data-col',
  signes: '#discLayer .disc',
  gain: [3, 4, 3, 4, 3, 4, 3],
  marquesGain: { '#winLayer .win-ring': 4, '#winLayer .win-line': 1 },
  coups: [3, 4, 3]
});
