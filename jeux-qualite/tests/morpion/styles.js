/* Styles au choix du morpion (jeux-qualite/STYLES.md, points 1 à 6).
   node jeux-qualite/tests/morpion/styles.js   (port 4033, ou BANC_PORT) */
'use strict';
require(require('path').resolve(__dirname, '..', 'styles', 'banc-grille.js')).executer({
  dossier: 'morpion', crochet: '__morpion', autre: 'puissance4', port: 4033,
  pieces: ['case-papier', 'croix-posee', 'croix-gagnante', 'croix-neutre', 'rond-posee', 'rond-gagnante', 'rond-neutre'],
  cases: '#hitLayer [data-idx]', attribut: 'data-idx',
  signes: '#markLayer > g',
  gain: [0, 3, 1, 4, 2],
  marquesGain: { '#strikeLayer .strike': 1, '#markLayer .mark-img[href$="-gagnante"]': 3 },
  coups: [0, 4, 8]
});
