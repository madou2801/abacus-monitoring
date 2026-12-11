/*
 * Bataille navale — L7 : le prénom saisi tient même quand localStorage est
 * indisponible (navigation privée stricte, stockage refusé).
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l7.js
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT.
 */
const O = require('./revue5-outils');

O.executer(async (nav, c) => {
  const err = [];
  const B = O.adresse(O.PORT);
  const PRENOM = 'input[aria-label="Votre prénom"]';

  const ctxZ = await nav.newContext();
  await ctxZ.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true,
      get: function () { throw new DOMException('Accès refusé', 'SecurityError'); } });
  });
  const Z = await O.ouvrir(nav, B, null, err, ctxZ);
  await O.passerEnLigne(Z);
  await Z.fill(PRENOM, 'Zoé');
  await Z.getByRole('button', { name: 'Créer un salon' }).click();
  await O.jusqua(Z, () => /attente/i.test(document.getElementById('panTitre').textContent));
  const codeZ = await Z.evaluate(() => (document.querySelector('.code-salon') || {}).textContent || null);
  c.dire(/^[A-Z0-9]{4,6}$/.test(codeZ || ''), 'L7a sans localStorage, le salon se crée : ' + codeZ);

  const Bob = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Bob, codeZ);
  await O.jusqua(Z, () => document.getElementById('panneau').hidden);
  const vuParBob = await Bob.evaluate(() => document.getElementById('scoreNom1').textContent);
  c.dire(vuParBob === 'Zoé', 'L7b le prénom saisi arrive au serveur : l’adversaire voit « ' + vuParBob + ' »');

  /* Revenue à l'accueil, elle retrouve son prénom dans le champ. */
  for (const q of [Z, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(Z, () => window.__bataille.etat().phase === 'bataille');
  await Z.click('#btnZero');
  await O.jusqua(Z, () => /distance/i.test(document.getElementById('panTitre').textContent));
  const preZ = await Z.evaluate((s) => document.querySelector(s).value, PRENOM);
  c.dire(preZ === 'Zoé', 'L7c de retour à l’accueil, le champ garde le prénom : « ' + preZ + ' »');

  /* Avec localStorage, rien ne change : le prénom survit au rechargement. */
  const N = await O.ouvrir(nav, B, null, err);
  await O.passerEnLigne(N);
  await N.fill(PRENOM, 'Noé');
  await N.reload();
  await N.waitForFunction(() => window.__bataille);
  await O.passerEnLigne(N);
  const preN = await N.evaluate((s) => document.querySelector(s).value, PRENOM);
  c.dire(preN === 'Noé', 'L7d avec localStorage, le prénom survit au rechargement : « ' + preN + ' »');

  c.dire(err.length === 0, 'L7e aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
