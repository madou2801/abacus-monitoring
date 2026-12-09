/* Revue 5 du Puissance 4 : tenue du jeu en ligne sur mobile (L1 a L8), ecrans (E1, E2, E6).
   Le banc est commun aux deux jeux jumeaux ; il vit dans le dossier du morpion.
   node jeux-qualite/tests/puissance4/revue5.js [L1 L2 ... E6] */
'use strict';
require(require('path').resolve(__dirname, '..', 'morpion', 'revue5-banc.js')).executer('puissance4');
