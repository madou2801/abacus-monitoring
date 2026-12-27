/*
 * Bataille navale — B1 : le placement en cours ne doit pas être effacé par un
 * état venu du serveur (« Prêt » de l'adversaire, sa déconnexion, son retour).
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-b1.js
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT.
 */
const O = require('./revue5-outils');

O.executer(async (nav, c) => {
  const err = [];
  const B = O.adresse(O.PORT);
  const brouillon = (page) => page.evaluate(() => {
    const e = window.__bataille.etat();
    return { navires: e.flottes[1].length, coques: document.querySelectorAll('#grilleMoi .nav').length,
             pretInactif: document.getElementById('btnPret').disabled, phase: e.phase,
             panneau: !document.getElementById('panneau').hidden };
  });

  const A = await O.ouvrir(nav, B, null, err);
  const code = await O.creerSalon(A);
  c.dire(!!code, 'B1a salon créé : ' + code);

  const ctxBob = await nav.newContext();
  let Bob = await O.ouvrir(nav, B, null, err, ctxBob);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);

  /* Alice pose ses cinq navires sans valider. */
  await A.click('#btnHasard');
  let b = await brouillon(A);
  c.dire(b.navires === 5 && !b.pretInactif, 'B1b Alice a posé 5 navires sans valider : ' + b.navires + ' navires');

  /* Bob valide : le serveur diffuse un état où maFlotte vaut null pour Alice. */
  await Bob.click('#btnHasard');
  await Bob.click('#btnPret');
  await O.jusqua(A, () => window.__bataille.etat().pret[2] === true);
  b = await brouillon(A);
  c.dire(b.navires === 5 && b.coques === 5 && !b.pretInactif,
    'B1c après le « Prêt » de Bob, le brouillon d’Alice tient : ' + b.navires + ' navires, ' + b.coques +
    ' coques, bouton Prêt ' + (b.pretInactif ? 'désactivé' : 'actif'));

  /* Bob se déconnecte : Alice attend, son brouillon reste en mémoire. */
  await Bob.close();
  await O.jusqua(A, () => !document.getElementById('panneau').hidden);
  b = await brouillon(A);
  c.dire(b.navires === 5 && b.panneau, 'B1d après la déconnexion de Bob : ' + b.navires + ' navires gardés, panneau d’attente ' +
    (b.panneau ? 'ouvert' : 'fermé'));

  /* Bob revient (même navigateur, donc même place mémorisée). */
  Bob = await O.ouvrir(nav, B, null, err, ctxBob);
  await O.passerEnLigne(Bob);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  b = await brouillon(A);
  c.dire(b.navires === 5 && b.coques === 5 && !b.pretInactif && !b.panneau,
    'B1e après le retour de Bob : ' + b.navires + ' navires, ' + b.coques + ' coques, bouton Prêt ' +
    (b.pretInactif ? 'désactivé' : 'actif'));

  /* Le brouillon se valide tel quel, et la manche suivante repart d'une mer vide. */
  await A.click('#btnPret');
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');
  const e = await O.etat(A);
  c.dire(e.phase === 'bataille' && e.flottes[1].length === 5, 'B1f le brouillon validé ouvre la bataille : phase ' + e.phase);

  /* Changement de salon : le brouillon de l'ancien ne doit pas suivre. */
  const C = await O.ouvrir(nav, B, null, err);
  const code2 = await O.creerSalon(C);
  const D = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(D, code2);
  await O.jusqua(C, () => document.getElementById('panneau').hidden);
  await C.click('#btnHasard');
  await D.close();
  await O.jusqua(C, () => /attente/i.test(document.getElementById('panTitre').textContent) && !document.getElementById('panneau').hidden);
  await C.getByRole('button', { name: 'Quitter le salon' }).click();
  await O.jusqua(C, () => /distance/i.test(document.getElementById('panTitre').textContent));
  const code3 = await O.creerSalon(C);
  const D2 = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(D2, code3);
  await O.jusqua(C, () => document.getElementById('panneau').hidden);
  b = await brouillon(C);
  c.dire(code3 && code3 !== code2 && b.navires === 0,
    'B1g dans un autre salon, le brouillon repart de zéro : ' + b.navires + ' navire(s)');

  c.dire(err.length === 0, 'B1h aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
