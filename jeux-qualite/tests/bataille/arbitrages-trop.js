/*
 * Bataille navale — TROP_DE_TENTATIVES avec `attente` (millisecondes) : la page
 * affiche « Trop d'essais, réessayez dans N s. » et ne réessaie pas d'elle-même.
 *
 *   node jeux-qualite/tests/bataille/arbitrages-trop.js      (port 3913)
 *
 * Serveur SIMULÉ du protocole 2, réglé pour refuser tout « rejoindre ».
 */
'use strict';
const O = require('./revue5-outils');
const F = require('./arbitrages-outils');
const PORT = Number(process.argv[2] || 3913);
const URL = 'http://127.0.0.1:' + PORT + '/bataille/';

O.executer(async (nav, c, menage) => {
  const srv = await F.fauxServeur(PORT, { protocole: 2, trop: 12400 });
  menage.push(() => srv.fermer());
  const err = [];
  const n = () => srv.de('rejoindre').length;

  /* 1. code saisi */
  const A = await O.ouvrir(nav, URL, null, err);
  await O.passerEnLigne(A);
  await A.fill('#champCode', 'ABCDEF');
  await A.getByRole('button', { name: 'Rejoindre' }).click();
  await A.waitForTimeout(600);
  const p = await O.panneau(A);
  const ann = await A.evaluate(() => document.getElementById('annonce').textContent);
  c.dire(p.ouvert && p.texte === 'Trop d’essais, réessayez dans 13 s.' && ann === p.texte,
    'TRa code saisi, attente 12 400 ms : « ' + p.titre + ' » / « ' + p.texte + ' », annonce « ' + ann + ' »');
  await A.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
  await A.waitForTimeout(4000);
  c.dire(n() === 1, 'TRb aucun nouvel essai de soi-même en 4 s (avec visibilitychange + online) : ' + n() + ' rejoindre');
  const champ = await A.evaluate(() => document.getElementById('champCode').value);
  c.dire(champ === 'ABCDEF', 'TRc le code saisi reste dans le champ pour un essai à la main : « ' + champ + ' »');

  /* 2. lien d'invitation */
  srv.regler({ trop: 3000 });
  const B = await O.ouvrir(nav, URL + '?salon=K7M2PQ', null, err);
  await O.jusqua(B, () => /essais/.test(document.getElementById('panTexte').textContent));
  const q = await O.panneau(B);
  await B.waitForTimeout(4000);
  c.dire(q.texte === 'Trop d’essais, réessayez dans 3 s.' && n() === 2,
    'TRd lien d’invitation, attente 3 000 ms : « ' + q.texte + ' », ' + (n() - 1) + ' rejoindre en 4 s');
  c.dire(err.length === 0, 'TRe aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
