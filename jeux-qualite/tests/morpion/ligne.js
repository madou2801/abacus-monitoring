/* Partie a distance du morpion : cycle de vie de la connexion, serveur durci.
   node jeux-qualite/tests/morpion/ligne.js [--avant] */
'use strict';
require(require('path').resolve(__dirname, '..', 'outils', 'banc-ligne.js')).executer('morpion');
