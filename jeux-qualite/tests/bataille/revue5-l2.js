/*
 * Bataille navale — L2 : une page rechargée (onglet mobile déchargé) reprend
 * la partie en ligne mémorisée ; si le salon a disparu, elle revient au jeu
 * local en le disant.
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l2.js
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT.
 */
const O = require('./revue5-outils');

O.executer(async (nav, c) => {
  const err = [];
  const B = O.adresse(O.PORT);

  /* ---------- 1. rechargement en pleine bataille ---------- */
  const A = await O.ouvrir(nav, B, null, err);
  const code = await O.creerSalon(A);
  const Bob = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  for (const q of [A, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');
  await O.jusqua(Bob, () => window.__bataille.etat().phase === 'bataille');
  const tireur = (await O.etat(A)).trait === 1 ? A : Bob;
  await tireur.click('#grilleCible [data-case="0"]');
  await O.jusqua(A, () => { const e = window.__bataille.etat(); return e.tirs[1].concat(e.tirs[2]).some(Boolean); });
  const avant = await O.etat(A);

  await A.reload();
  await A.waitForFunction(() => window.__bataille);
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille', null, 4000);
  const apres = await O.etat(A);
  const pA = await O.panneau(A);
  c.dire(apres.mode === 'ligne' && apres.phase === 'bataille',
    'L2a après rechargement, la page est en ligne et en bataille : mode ' + apres.mode + ', phase ' + apres.phase);
  c.dire(apres.flottes[1].length === 5 && JSON.stringify(apres.tirs) === JSON.stringify(avant.tirs) && apres.trait === avant.trait,
    'L2b flotte, tirs et trait retrouvés : ' + apres.flottes[1].length + ' navires, trait ' + apres.trait);
  c.dire(!pA.ouvert && (await A.evaluate(() => document.getElementById('selMode').value)) === 'ligne',
    'L2c plateaux affichés, sélecteur sur « En ligne » : panneau ' + (pA.ouvert ? 'ouvert « ' + pA.titre + ' »' : 'fermé'));
  const pB = await O.panneau(Bob);
  c.dire(!pB.ouvert && (await O.etat(Bob)).phase === 'bataille', 'L2d l’adversaire retrouve son joueur : panneau ' + (pB.ouvert ? 'ouvert' : 'fermé'));

  /* ---------- 2. salon disparu : retour au local, dit à l'écran ---------- */
  const ctx = await nav.newContext();
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('pose')) {
      sessionStorage.setItem('pose', '1');
      localStorage.setItem('bataille.salon', JSON.stringify({ code: 'ZZZ9', place: 1, jeton: '00000000000000000000000000000000' }));
      localStorage.setItem('bataille.v1', JSON.stringify({ mer: '8', mode: 'duo', niveau: 'fort', score: { 1: 3, 2: 1 }, ouvreur: 2 }));
    }
  });
  const P = await O.ouvrir(nav, B, null, err, ctx);
  await O.jusqua(P, () => window.__bataille.etat().mode !== 'ligne' && !document.getElementById('panneau').hidden, null, 4000);
  const eP = await O.etat(P);
  const pP = await O.panneau(P);
  c.dire(eP.mode === 'duo' && eP.mer === '8' && eP.score[1] === 3,
    'L2e reprise refusée : retour au jeu local enregistré : mode ' + eP.mode + ', mer ' + eP.mer + ', score ' + eP.score[1] + '-' + eP.score[2]);
  c.dire(pP.ouvert && /n’existe plus|plus disponible/.test(pP.texte) && /même écran|sur cet écran/.test(pP.texte),
    'L2f et la page le dit : ' + (pP.ouvert ? '« ' + pP.titre + ' » — ' + pP.texte : 'aucun panneau'));
  c.dire((await O.codeMemorise(P)) === null, 'L2g la place périmée est oubliée : ' + (await O.codeMemorise(P)));
  if (pP.ouvert) await P.click('#panBtn');
  const vu = await P.evaluate(() => ({ panneau: !document.getElementById('panneau').hidden,
    chantier: !document.getElementById('chantier').hidden, plateaux: !document.getElementById('plateaux').hidden }));
  c.dire(!vu.panneau && vu.chantier && vu.plateaux, 'L2h « Continuer » rend la main au placement : ' + JSON.stringify(vu));
  await P.reload();
  await P.waitForFunction(() => window.__bataille);
  await P.waitForTimeout(500);
  const eP2 = await O.etat(P);
  c.dire(eP2.mode === 'duo' && !(await O.panneau(P)).ouvert, 'L2i au rechargement suivant, plus de reprise : mode ' + eP2.mode);

  /* ---------- 3. sans salon mémorisé : rien ne change ---------- */
  const N = await O.ouvrir(nav, B, null, err);
  await N.waitForTimeout(400);
  const eN = await O.etat(N);
  c.dire(eN.mode === 'ia' && N.__ws.ouvertes === 0, 'L2j sans salon mémorisé, démarrage local sans connexion : mode ' + eN.mode +
    ', ' + N.__ws.ouvertes + ' WebSocket');

  c.dire(err.length === 0, 'L2k aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
