/*
 * Bataille navale — L8 : rien de l'ancien salon (noms, trait, score, verdict)
 * ne reste à l'écran une fois qu'on l'a quitté.
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l8.js
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT.
 */
const O = require('./revue5-outils');

O.executer(async (nav, c) => {
  const err = [];
  const B = O.adresse(O.PORT);
  const PRENOM = 'input[aria-label="Votre prénom"]';
  /* Les libellés du tableau de bord encore visibles qui portent un des deux prénoms. */
  const restes = (page) => page.evaluate(() => {
    const vus = [];
    document.querySelectorAll('#scoreNom1, #scoreNom2, #traitNom, #titreMoi, #titreCible, #verdictTitre, #verdictTexte').forEach((n) => {
      if (n.offsetParent && /Zoé|Bob/.test(n.textContent)) vus.push(n.id + ' = « ' + n.textContent + ' »');
    });
    const visible = (id) => !!document.getElementById(id).offsetParent;
    return { vus, trait: visible('traitCourant'), score: visible('tableauScore'), commandes: visible('commandesPartie') };
  });
  const dit = (r) => (r.vus.length ? r.vus.join(' ; ') : 'aucun nom') + ' — trait ' + (r.trait ? 'affiché' : 'masqué') +
    ', score ' + (r.score ? 'affiché' : 'masqué') + ', commandes de partie ' + (r.commandes ? 'affichées' : 'masquées');

  const Z = await O.ouvrir(nav, B, null, err);
  await O.passerEnLigne(Z);
  await Z.fill(PRENOM, 'Zoé');
  const code = await O.creerSalon(Z);
  const Bob = await O.ouvrir(nav, B, null, err);
  await O.passerEnLigne(Bob);
  await Bob.fill(PRENOM, 'Bob');
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(Z, () => document.getElementById('panneau').hidden);
  for (const q of [Z, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(Bob, () => window.__bataille.etat().phase === 'bataille');
  await O.jusqua(Z, () => window.__bataille.etat().phase === 'bataille');
  const noms = await Bob.evaluate(() => [document.getElementById('scoreNom1').textContent, document.getElementById('scoreNom2').textContent]);
  c.dire(noms[0] === 'Zoé' && noms[1] === 'Bob', 'L8a pendant la partie, les deux prénoms sont affichés : ' + JSON.stringify(noms));
  await Z.click('#grilleCible [data-case="0"]');
  await O.jusqua(Bob, () => window.__bataille.etat().trait === 2, null, 3000);

  /* Bob quitte par « Remettre à zéro » : accueil du jeu à distance. */
  await Bob.click('#btnZero');
  await O.jusqua(Bob, () => /distance/i.test(document.getElementById('panTitre').textContent));
  let r = await restes(Bob);
  c.dire(r.vus.length === 0 && !r.trait && !r.score && !r.commandes, 'L8b à l’accueil, après avoir quitté : ' + dit(r));
  const pre = await Bob.evaluate((s) => document.querySelector(s).value, PRENOM);
  c.dire(pre === 'Bob', 'L8c le prénom du joueur reste dans son champ : « ' + pre + ' »');

  /* « Revenir à la machine » : ni les noms ni le score du salon ne suivent. */
  await O.jusqua(Z, () => window.__bataille.etat().fini !== 0, null, 3000);
  const scoreSalon = (await O.etat(Z)).score;
  await Z.click('#btnZero');
  await O.jusqua(Z, () => /distance/i.test(document.getElementById('panTitre').textContent));
  await Z.getByRole('button', { name: 'Revenir à la machine' }).click();
  await O.jusqua(Z, () => window.__bataille.etat().mode === 'ia');
  const eZ = await O.etat(Z);
  r = await restes(Z);
  c.dire(scoreSalon[1] === 1 && eZ.score[1] === 0 && eZ.score[2] === 0 && r.vus.length === 0,
    'L8d retour à la machine : le score du salon (' + scoreSalon[1] + '-' + scoreSalon[2] + ') ne devient pas le score local (' +
    eZ.score[1] + '-' + eZ.score[2] + '), ' + (r.vus.length ? r.vus.join(' ; ') : 'aucun nom'));

  /* Salon suivant de Bob : seul, il n'y voit pas l'ancien adversaire. */
  await Bob.getByRole('button', { name: 'Créer un salon' }).click();
  await O.jusqua(Bob, () => /attente/i.test(document.getElementById('panTitre').textContent));
  const noms2 = await Bob.evaluate(() => [document.getElementById('scoreNom1').textContent, document.getElementById('scoreNom2').textContent]);
  c.dire(noms2[0] === 'Bob' && noms2[1] === 'Joueur 2', 'L8e dans le salon suivant : ' + JSON.stringify(noms2));

  /* Du jeu local vers le jeu en ligne : le tableau de bord local ne reste pas non plus. */
  const L = await O.ouvrir(nav, B, null, err);
  await L.evaluate(() => { window.__bataille.flotteAuHasard(1); window.__bataille.forcerBataille(); });
  await L.selectOption('#selMode', 'ligne');
  await O.jusqua(L, () => !document.getElementById('panneau').hidden);
  r = await restes(L);
  c.dire(!r.trait && !r.score && !r.commandes, 'L8f en passant d’une bataille locale au jeu en ligne : ' + dit(r));

  c.dire(err.length === 0, 'L8g aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
