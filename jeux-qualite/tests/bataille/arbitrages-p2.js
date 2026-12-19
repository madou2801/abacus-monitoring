/*
 * Bataille navale — point 2 : deux onglets du même navigateur partagent la
 * place mémorisée. La reprise réussie de l'un ferme l'autre avec le code 4001 ;
 * celui-ci ne se reconnecte JAMAIS de lui-même et propose « Reprendre ici ».
 *
 *   node jeux-qualite/tests/bataille/arbitrages-p2.js      (port 3913)
 *
 * Serveur SIMULÉ du protocole 2 (4001 « remplacée » à la reprise d'une place
 * déjà tenue). Les retours au premier plan et du réseau sont provoqués par
 * des événements `visibilitychange` et `online` : ce sont eux qui, avant,
 * relançaient la reprise et faisaient s'expulser les onglets l'un l'autre.
 */
'use strict';
const O = require('./revue5-outils');
const F = require('./arbitrages-outils');
const PORT = Number(process.argv[2] || 3913);
const URL = 'http://127.0.0.1:' + PORT + '/bataille/';

O.executer(async (nav, c, menage) => {
  const srv = await F.fauxServeur(PORT, { protocole: 2 });
  menage.push(() => srv.fermer());
  const err = [];
  const ctx = await nav.newContext();

  /* Onglet 1 crée le salon, un adversaire le rejoint (autre navigateur). */
  const T1 = await O.ouvrir(nav, URL, null, err, ctx);
  const code = await O.creerSalon(T1);
  const Adv = await O.ouvrir(nav, URL, null, err);
  await O.rejoindreSalon(Adv, code);
  await O.jusqua(T1, () => document.getElementById('panneau').hidden);

  /* Onglet 2, même navigateur : il trouve la place mémorisée et la reprend. */
  const T2 = await O.ouvrir(nav, URL, null, err, ctx);
  await O.jusqua(T2, () => document.getElementById('panneau').hidden, null, 4000);
  await T1.waitForTimeout(500);
  const f = srv.fermetures.map((x) => x.code);
  const p1 = await O.panneau(T1);
  c.dire(f.length === 1 && f[0] === 4001, 'P2a la reprise par l’onglet 2 ferme l’onglet 1 avec 4001 : ' + JSON.stringify(f));
  const boutons = await T1.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('#panneau .panneau-actions button'), (b) => !b.hidden).map((b) => b.textContent.trim()));
  c.dire(p1.ouvert && p1.titre === 'Partie ouverte dans un autre onglet' && boutons[0] === 'Reprendre ici',
    'P2b onglet 1 : « ' + p1.titre + ' » / « ' + p1.texte.slice(0, 100) + ' » ' + JSON.stringify(boutons));

  /* Ni le retour au premier plan, ni le réseau revenu ne relancent l'onglet 1. */
  const reprises = () => srv.de('reprendre').length;
  const avant = reprises();
  for (let k = 0; k < 3; k++) {
    for (const t of [T1, T2]) {
      await t.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
    }
    await T1.waitForTimeout(1500);
  }
  /* au-delà du plus long délai de relance (8 s × 1,25) */
  await T1.waitForTimeout(9000);
  const apres = reprises();
  c.dire(apres === avant && srv.fermetures.length === 1,
    'P2c pas de boucle : 3 × (visibilitychange + online) dans chaque onglet, puis 13,5 s : ' + (apres - avant) + ' reprise(s) de plus, ' +
    srv.fermetures.length + ' fermeture(s) en tout');
  const e2 = await O.panneau(T2);
  c.dire(!e2.ouvert, 'P2d l’onglet 2 joue toujours (' + (e2.ouvert ? 'panneau « ' + e2.titre + ' »' : 'pas de panneau') + ')');

  /* « Reprendre ici » : geste manuel, l'onglet 1 reprend, l'onglet 2 passe la main. */
  await T1.getByRole('button', { name: 'Reprendre ici' }).click();
  await O.jusqua(T1, () => document.getElementById('panneau').hidden);
  await T2.waitForTimeout(500);
  const p2 = await O.panneau(T2), q1 = await O.panneau(T1);
  c.dire(!q1.ouvert && reprises() === apres + 1 && p2.titre === 'Partie ouverte dans un autre onglet',
    'P2e « Reprendre ici » : onglet 1 ' + (q1.ouvert ? '« ' + q1.titre + ' »' : 'en jeu') + ', onglet 2 « ' + p2.titre + ' », ' + (reprises() - apres) + ' reprise');
  const n = reprises();
  for (const t of [T1, T2]) await t.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
  await T1.waitForTimeout(12000);
  c.dire(reprises() === n, 'P2f puis, 12 s après visibilitychange + online : ' + (reprises() - n) + ' reprise(s) de plus');

  /* L'onglet remplacé ne rend pas la place en revenant à la machine : elle est à l'autre. */
  const quitter = srv.de('quitter').length;
  await T2.getByRole('button', { name: 'Revenir à la machine' }).click();
  await T2.waitForTimeout(400);
  const q = await O.panneau(T1);
  c.dire(srv.de('quitter').length === quitter && !q.ouvert && (await O.etat(T2)).mode === 'ia',
    'P2g « Revenir à la machine » dans l’onglet remplacé : ' + (srv.de('quitter').length - quitter) + ' quitter envoyé, onglet 1 ' + (q.ouvert ? '« ' + q.titre + ' »' : 'toujours en jeu'));

  /* L'onglet remplacé qui quitte le jeu à distance par la liste des modes ne
     rend pas la place (elle est à l'autre) et ne l'efface pas de la mémoire
     commune : sinon l'onglet qui joue la perdait à son prochain rechargement. */
  const T3 = await O.ouvrir(nav, URL, null, err, ctx);
  await O.jusqua(T3, () => document.getElementById('panneau').hidden);
  await O.jusqua(T1, () => document.getElementById('panTitre').textContent === 'Partie ouverte dans un autre onglet');
  const r0 = reprises(), q0 = srv.de('quitter').length;
  await T1.selectOption('#selMode', 'ia');
  await T1.waitForTimeout(1500);
  const p3 = await O.panneau(T3);
  c.dire(reprises() === r0 && srv.de('quitter').length === q0 && !p3.ouvert && (await O.codeMemorise(T3)) === code,
    'P2i onglet remplacé passé contre la machine : ' + (reprises() - r0) + ' reprise, ' + (srv.de('quitter').length - q0) +
    ' quitter, onglet 3 ' + (p3.ouvert ? '« ' + p3.titre + ' »' : 'toujours en jeu') + ', place mémorisée ' + (await O.codeMemorise(T3)));
  c.dire(err.length === 0, 'P2h aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
