/* Arbitrages du proprietaire, morpion : Q1, points 1, 2, 3, 5, TROP_DE_TENTATIVES.
   BANC_PORT=3921 node jeux-qualite/tests/morpion/arbitrages.js [Q1 P1 P2 P3 P5 Q7] */
'use strict';
require(require('path').resolve(__dirname, 'arbitrages-banc.js')).executer('morpion');
