/*
 * Bataille navale — L1 : quitter le mode en ligne par le sélecteur « Adversaire »
 * doit libérer la place sur le serveur (message quitter), pas seulement fermer.
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l1.js [port du relais]
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT. La troisième
 * partie fait passer un joueur par un relais TCP (3918 par défaut, ou
 * JEUX_ESSAI_PORT_RELAIS) pour couper sa connexion sans arrêter le serveur.
 */
const O = require('./revue5-outils');
const PORT_RELAIS = Number(process.argv[2] || process.env.JEUX_ESSAI_PORT_RELAIS || 3918);

O.executer(async (nav, c, menage) => {
  const err = [];
  const B = O.adresse(O.PORT);

  /* ---------- 1. pendant le placement ---------- */
  let A = await O.ouvrir(nav, B, null, err);
  let code = await O.creerSalon(A);
  let Bob = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  const s0 = await O.sante(O.PORT);

  await A.selectOption('#selMode', 'ia');
  await O.jusqua(Bob, () => !document.getElementById('panneau').hidden, null, 3000);
  const s1 = await O.sante(O.PORT);
  let p = await O.panneau(Bob);
  c.dire(O.envoisDe(A, 'quitter') === 1, 'L1a le sélecteur envoie quitter : ' + O.envoisDe(A, 'quitter') + ' message(s)');
  c.dire(s0.joueurs - s1.joueurs === 1, 'L1b le serveur compte un joueur de moins : ' + s0.joueurs + ' → ' + s1.joueurs);
  c.dire(p.ouvert && /attente/i.test(p.titre), 'L1c l’adversaire reçoit un état sans adversaire : « ' + p.titre + ' »');
  const eA = await O.etat(A);
  c.dire(eA.mode === 'ia' && eA.phase === 'placement' && (await O.codeMemorise(A)) === null,
    'L1d Alice est revenue au jeu local, place oubliée : mode ' + eA.mode);
  /* La place est vraiment libre : un troisième joueur peut la prendre. */
  const Cl = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Cl, code);
  const eC = await O.etat(Cl);
  c.dire(eC.mode === 'ligne' && eC.phase === 'placement' && (await O.codeMemorise(Cl)) === code,
    'L1e la place libérée est reprise par un autre joueur : salon ' + (await O.codeMemorise(Cl)));
  await A.context().close(); await Bob.context().close(); await Cl.context().close();

  /* ---------- 2. en pleine bataille : forfait ---------- */
  A = await O.ouvrir(nav, B, null, err);
  code = await O.creerSalon(A);
  Bob = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  for (const q of [A, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');
  await O.jusqua(Bob, () => window.__bataille.etat().phase === 'bataille');
  const tireur = (await O.etat(A)).trait === 1 ? A : Bob;
  await tireur.click('#grilleCible [data-case="0"]');
  await O.jusqua(A, () => window.__bataille.etat().tirs[1].concat(window.__bataille.etat().tirs[2]).some(Boolean));

  await A.selectOption('#selMode', 'duo');
  await O.jusqua(Bob, () => window.__bataille.etat().fini !== 0, null, 3000);
  const eB = await O.etat(Bob);
  c.dire(eB.fini === 2, 'L1f partir en pleine manche par le sélecteur vaut forfait : fini = ' + eB.fini + ' chez l’adversaire');

  await A.context().close(); await Bob.context().close();

  /* ---------- 3. connexion coupée, puis sortie par le sélecteur ---------- */
  const r = await O.relais(PORT_RELAIS, O.PORT);
  menage.push(() => r.fermer());
  A = await O.ouvrir(nav, O.adresse(PORT_RELAIS), null, err);
  code = await O.creerSalon(A);
  Bob = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  const s2 = await O.sante(O.PORT);
  r.couper();
  await O.jusqua(A, () => /perdue/i.test(document.getElementById('panTitre').textContent), null, 3000);
  await O.jusqua(Bob, () => !document.getElementById('panneau').hidden, null, 3000);
  await A.selectOption('#selMode', 'ia');
  await A.waitForTimeout(1200);
  const s3 = await O.sante(O.PORT);
  c.dire(s2.joueurs - s3.joueurs === 1,
    'L1g connexion coupée puis sortie par le sélecteur : le serveur compte un joueur de moins : ' + s2.joueurs + ' → ' + s3.joueurs);
  const Tiers = await O.ouvrir(nav, B, null, err);
  await O.passerEnLigne(Tiers);
  await Tiers.fill('#champCode', code);
  await Tiers.getByRole('button', { name: 'Rejoindre' }).click();
  await Tiers.waitForTimeout(700);
  const pT = await O.panneau(Tiers);
  c.dire(!pT.ouvert && (await O.codeMemorise(Tiers)) === code,
    'L1h la place est libre pour un autre joueur : ' + (pT.ouvert ? '« ' + pT.texte + ' »' : 'il entre dans le salon ' + code));
  const eA3 = await O.etat(A);
  c.dire(eA3.mode === 'ia' && (await O.codeMemorise(A)) === null, 'L1i Alice joue contre la machine, place oubliée : mode ' + eA3.mode);

  /* Même coupure, sortie par « Remettre à zéro » (qui quitte le salon en ligne). */
  const A2 = await O.ouvrir(nav, O.adresse(PORT_RELAIS), null, err);
  const code4 = await O.creerSalon(A2);
  const Bob2 = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Bob2, code4);
  await O.jusqua(A2, () => document.getElementById('panneau').hidden);
  for (const q of [A2, Bob2]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A2, () => window.__bataille.etat().phase === 'bataille');
  const s4 = await O.sante(O.PORT);
  r.couper();
  await O.jusqua(A2, () => /perdue/i.test(document.getElementById('panTitre').textContent), null, 3000);
  await A2.click('#btnZero');
  await A2.waitForTimeout(1200);
  const s5 = await O.sante(O.PORT);
  c.dire(s4.joueurs - s5.joueurs === 1,
    'L1j connexion coupée puis « Remettre à zéro » : le serveur compte un joueur de moins : ' + s4.joueurs + ' → ' + s5.joueurs);

  c.dire(err.length === 0, 'L1k aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
