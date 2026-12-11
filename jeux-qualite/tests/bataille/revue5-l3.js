/*
 * Bataille navale — L3 : reconnexion automatique quand la page redevient
 * visible ou que le réseau revient : trois essais (1 s, 3 s, 8 s), puis le
 * panneau « le serveur ne répond pas ».
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l3.js [port du relais]
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT. Alice passe par un
 * relais TCP (3917 par défaut, ou JEUX_ESSAI_PORT_RELAIS) que le banc coupe
 * sans arrêter le serveur : le salon survit. Durée : une trentaine de secondes,
 * les délais de reprise sont ceux de la page.
 */
const O = require('./revue5-outils');
const PORT_RELAIS = Number(process.argv[2] || process.env.JEUX_ESSAI_PORT_RELAIS || 3917);

O.executer(async (nav, c, menage) => {
  const err = [];
  const r = await O.relais(PORT_RELAIS, O.PORT);
  menage.push(() => r.fermer());

  const A = await O.ouvrir(nav, O.adresse(PORT_RELAIS), null, err);
  const code = await O.creerSalon(A);
  const Bob = await O.ouvrir(nav, O.adresse(O.PORT), null, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  for (const q of [A, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');

  /* Connexion ouverte : les événements ne rouvrent rien. */
  let ws0 = A.__ws.ouvertes;
  await A.evaluate(() => { window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); });
  await A.waitForTimeout(1500);
  c.dire(A.__ws.ouvertes === ws0 && !(await O.panneau(A)).ouvert,
    'L3a connexion ouverte : « online » et « visibilitychange » ne rouvrent rien (' + (A.__ws.ouvertes - ws0) + ' connexion)');

  /* ---------- 1. coupure, retour du réseau au deuxième essai ---------- */
  r.refuser(true); r.couper();
  await O.jusqua(A, () => /perdue/i.test(document.getElementById('panTitre').textContent), null, 3000);
  let p = await O.panneau(A);
  c.dire(p.ouvert && /Connexion perdue/.test(p.titre), 'L3b coupure : « ' + p.titre + ' »');
  ws0 = A.__ws.ouvertes;
  await A.evaluate(() => window.dispatchEvent(new Event('online')));
  await A.waitForTimeout(1700);                       /* le premier essai (1 s) a échoué */
  const apres1 = A.__ws.ouvertes - ws0;
  p = await O.panneau(A);
  c.dire(apres1 === 1 && p.ouvert && /Reconnexion/.test(p.titre),
    'L3c « online » : un premier essai après 1 s (' + apres1 + ' connexion), panneau « ' + p.titre + ' » — ' + p.texte);
  r.refuser(false);                                   /* le réseau revient avant le deuxième essai (3 s plus tard) */
  const revenu = await O.jusqua(A, () => document.getElementById('panneau').hidden && window.__bataille.etat().phase === 'bataille', null, 5000);
  const e = await O.etat(A);
  c.dire(revenu && A.__ws.ouvertes - ws0 === 2 && e.flottes[1].length === 5,
    'L3d le deuxième essai aboutit : partie reprise (' + (A.__ws.ouvertes - ws0) + ' connexions, phase ' + e.phase + ', ' + e.flottes[1].length + ' navires)');
  await O.jusqua(Bob, () => document.getElementById('panneau').hidden, null, 3000);
  c.dire(!(await O.panneau(Bob)).ouvert, 'L3e l’adversaire retrouve son joueur');

  /* ---------- 2. trois essais sans succès, puis le panneau ---------- */
  r.refuser(true); r.couper();
  await O.jusqua(A, () => /perdue/i.test(document.getElementById('panTitre').textContent), null, 3000);
  ws0 = A.__ws.ouvertes;
  const t0 = Date.now();
  await A.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const rendu = await O.jusqua(A, () => /ne répond pas/.test(document.getElementById('panTitre').textContent), null, 18000);
  const duree = Math.round((Date.now() - t0) / 100) / 10;
  p = await O.panneau(A);
  /* Arbitrage du propriétaire (point 3) : chaque délai × 0,75 à 1,25, soit 9 à 15 s pour les trois. */
  c.dire(rendu && A.__ws.ouvertes - ws0 === 3 && duree >= 8.5 && duree <= 16.5,
    'L3f page redevenue visible, serveur hors d’atteinte : ' + (A.__ws.ouvertes - ws0) + ' essais en ' + duree +
    ' s (attendu : 3 essais, 9 à 15 s), puis « ' + p.titre + ' »');
  await A.waitForTimeout(2500);
  c.dire(A.__ws.ouvertes - ws0 === 3, 'L3g pas de quatrième essai : ' + (A.__ws.ouvertes - ws0) + ' connexions');

  /* « Réessayer » à la main, réseau revenu : la partie reprend. */
  r.refuser(false);
  await A.getByRole('button', { name: 'Réessayer' }).click();
  const repris = await O.jusqua(A, () => document.getElementById('panneau').hidden && window.__bataille.etat().phase === 'bataille', null, 4000);
  c.dire(repris, 'L3h « Réessayer » reprend la partie : phase ' + (await O.etat(A)).phase);

  /* ---------- 3. hors du jeu en ligne : rien ---------- */
  const L = await O.ouvrir(nav, O.adresse(O.PORT), null, err);
  await L.evaluate(() => { window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')); });
  await L.waitForTimeout(1500);
  c.dire(L.__ws.ouvertes === 0 && !(await O.panneau(L)).ouvert, 'L3i en jeu local, aucun essai de connexion : ' + L.__ws.ouvertes);

  /* Renoncer pendant une série d'essais l'arrête. */
  r.refuser(true); r.couper();
  await O.jusqua(A, () => /perdue/i.test(document.getElementById('panTitre').textContent), null, 3000);
  ws0 = A.__ws.ouvertes;
  await A.evaluate(() => window.dispatchEvent(new Event('online')));
  await A.waitForTimeout(300);
  await A.getByRole('button', { name: 'Revenir à la machine' }).click();
  await A.waitForTimeout(4500);
  const eA = await O.etat(A);
  c.dire(eA.mode === 'ia' && A.__ws.ouvertes - ws0 === 0 && !(await O.panneau(A)).ouvert,
    'L3j « Revenir à la machine » pendant la série l’arrête : mode ' + eA.mode + ', ' + (A.__ws.ouvertes - ws0) + ' connexion');

  c.dire(err.length === 0, 'L3k aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
