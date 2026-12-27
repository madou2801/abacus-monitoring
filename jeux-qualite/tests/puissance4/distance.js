/* Jeu à distance au vrai serveur : D2 (manche et numero), D3 (compatibilité du
 * protocole), 12.1 (places fantômes), 12.2 (brouillon de placement, bataille),
 * 12.3 (deux onglets). Scénarios communs : ../outils/distance-scenarios.js.
 *
 *   node jeux-qualite/tests/puissance4/distance.js [D2 D3 P121 P122 P123]
 *
 * Demande un serveur de jeu à l'écoute (JEUX_ESSAI_PORT) : tout.js s'en charge.
 * Relais TCP du banc sur le port 3962.
 */
'use strict';
const path = require('path');
const B = require(path.resolve(__dirname, '../outils/distance-banc.js'));
const S = require(path.resolve(__dirname, '../outils/distance-scenarios.js'));
B.executer('puissance4', S.scenarios('puissance4'), Number(process.env.BANC_PORT || 3962));
