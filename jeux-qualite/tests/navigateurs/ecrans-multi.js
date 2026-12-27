/*
 * Les mesures de jeux-qualite/tests/ecrans/mise-en-page.js (E1, E2, E3 pour les
 * sept jeux sans serveur), rejouées sous un moteur au choix, SANS modifier ce
 * fichier : il fait `const { chromium } = require('playwright')` ; ici, pour
 * ce seul chargement, `require('playwright')` rend un objet dont `chromium`
 * est le moteur demandé. Tout le reste (jeux, configurations, séries, jugement)
 * est celui du banc d'origine, à l'octet près.
 *
 *   node jeux-qualite/tests/navigateurs/ecrans-multi.js <chromium|firefox|webkit> [arguments de mise-en-page.js]
 *   node jeux-qualite/tests/navigateurs/ecrans-multi.js firefox tous --repli
 *
 * Moteur non installé : message « SAUTÉ … » et code 0 (voir moteur.js).
 */
'use strict';
const path = require('path');
const Module = require('module');
const { moteurDemande } = require('./moteur');

const nom = process.argv[2];
if (!nom) { console.error('usage : node ecrans-multi.js <chromium|firefox|webkit> [<jeu>|tous] [e1] [e2] [e3] [--detail] [--repli]'); process.exit(2); }
const moteur = moteurDemande(nom);

const pw = require('playwright');
let dit = false;
const substitut = new Proxy(pw, {
  get: (cible, cle) => {
    if (cle !== 'chromium') return cible[cle];
    /* preuve que la substitution a lieu : le nom vient du moteur lui-même */
    if (!dit) { dit = true; console.log('moteur fourni à mise-en-page.js sous le nom « chromium » : ' + moteur.type.name()); }
    return moteur.type;
  }
});
const origine = Module.prototype.require;
Module.prototype.require = function (id) {
  if (id === 'playwright') return substitut;
  return origine.apply(this, arguments);
};

/* mise-en-page.js lit process.argv.slice(2) : on retire le nom du moteur */
process.argv.splice(2, 1);
console.log('moteur : ' + nom + ' (' + moteur.exe + ')');
require(path.resolve(__dirname, '../ecrans/mise-en-page.js'));
