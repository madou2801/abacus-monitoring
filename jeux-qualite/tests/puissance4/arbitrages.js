/* Arbitrages du proprietaire, Puissance 4 : meme banc que le morpion (pages jumelles).
   BANC_PORT=3922 node jeux-qualite/tests/puissance4/arbitrages.js [Q1 P1 P2 P3 P5 Q7] */
'use strict';
require(require('path').resolve(__dirname, '..', 'morpion', 'arbitrages-banc.js')).executer('puissance4');
