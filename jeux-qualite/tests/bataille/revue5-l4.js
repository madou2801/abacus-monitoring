/*
 * Bataille navale — L4 : une socket morte (ouverte mais muette) est détectée
 * par la page : ping toutes les 20 s page visible, pong attendu sous 8 s ;
 * un coup resté 5 s sans réponse vaut le même traitement (reconnexion, L3).
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l4.js [port du relais]
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT. Alice passe par un
 * relais TCP (3916 par défaut, ou JEUX_ESSAI_PORT_RELAIS) que le banc gèle : la
 * connexion reste ouverte, plus rien ne passe. L'horloge de la page d'Alice
 * est pilotée par Playwright pour ne pas attendre les 20 s en vrai.
 */
const O = require('./revue5-outils');
const PORT_RELAIS = Number(process.argv[2] || process.env.JEUX_ESSAI_PORT_RELAIS || 3916);

O.executer(async (nav, c, menage) => {
  const err = [];
  const r = await O.relais(PORT_RELAIS, O.PORT);
  menage.push(() => r.fermer());

  const ctx = await nav.newContext();
  const A = await ctx.newPage();
  A.setDefaultTimeout(6000);
  A.on('pageerror', (e) => err.push(e.message.split('\n')[0]));
  O.suivreWs(A);
  await A.clock.install();
  await A.goto(O.adresse(PORT_RELAIS));
  await A.waitForFunction(() => window.__bataille);

  const code = await O.creerSalon(A);
  const Bob = await O.ouvrir(nav, O.adresse(O.PORT), null, err);
  await O.rejoindreSalon(Bob, code);
  await O.jusqua(A, () => document.getElementById('panneau').hidden);
  for (const q of [A, Bob]) { await q.click('#btnHasard'); await q.click('#btnPret'); }
  await O.jusqua(A, () => window.__bataille.etat().phase === 'bataille');
  const enBataille = () => A.evaluate(() => document.getElementById('panneau').hidden && window.__bataille.etat().phase === 'bataille');
  const tirsA = async () => (await O.etat(A)).tirs[1].filter(Boolean).length;

  /* ---------- 1. le ping part, le pong revient, rien ne bouge ---------- */
  await A.clock.fastForward(20500);
  await A.waitForTimeout(400);
  c.dire(O.envoisDe(A, 'ping') === 1, 'L4a après 20 s page visible : ' + O.envoisDe(A, 'ping') + ' ping envoyé');
  await A.clock.fastForward(8500);
  await A.waitForTimeout(300);
  c.dire(await enBataille(), 'L4b le pong est revenu : la partie continue, ' + (A.__ws.ouvertes) + ' connexion au total');

  /* Page masquée : pas de ping. */
  await A.evaluate(() => Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }));
  let pings = O.envoisDe(A, 'ping');
  await A.clock.fastForward(20500);
  await A.waitForTimeout(200);
  c.dire(O.envoisDe(A, 'ping') === pings, 'L4c page masquée : aucun ping (' + (O.envoisDe(A, 'ping') - pings) + ')');
  await A.evaluate(() => { delete document.hidden; });

  /* ---------- 2. socket muette : détectée, puis reprise ---------- */
  r.geler();
  pings = O.envoisDe(A, 'ping');
  let ws0 = A.__ws.ouvertes;
  await A.clock.fastForward(20500);
  await A.waitForTimeout(200);
  c.dire(O.envoisDe(A, 'ping') - pings === 1 && (await enBataille()),
    'L4d socket gelée : un ping part (' + (O.envoisDe(A, 'ping') - pings) + '), rien n’est encore signalé');
  await A.clock.fastForward(8200);
  await A.waitForTimeout(200);
  let p = await O.panneau(A);
  c.dire(p.ouvert && /Reconnexion/.test(p.titre), 'L4e 8 s sans pong : « ' + (p.ouvert ? p.titre : 'aucun panneau') + ' »');
  await A.clock.fastForward(1100);
  const repris = await O.jusqua(A, () => document.getElementById('panneau').hidden && window.__bataille.etat().phase === 'bataille', null, 4000);
  c.dire(repris && A.__ws.ouvertes - ws0 === 1,
    'L4f la reprise aboutit sur une connexion neuve : ' + (A.__ws.ouvertes - ws0) + ' connexion ouverte, phase ' + (await O.etat(A)).phase);

  /* ---------- 3. un coup normal ne déclenche rien ---------- */
  const e0 = await O.etat(A);
  c.dire(e0.trait === 1, 'L4g Alice (place 1) a le trait : ' + e0.trait);
  await A.click('#grilleCible [data-case="5"]');
  await O.jusqua(A, () => window.__bataille.etat().tirs[1][5] !== 0, null, 3000);
  await A.clock.fastForward(6000);
  await A.waitForTimeout(200);
  c.dire((await tirsA()) === 1 && (await enBataille()), 'L4h coup suivi de son état : pas d’alerte 5 s plus tard, ' + (await tirsA()) + ' tir');

  /* Bob répond, la main revient à Alice. */
  await O.jusqua(Bob, () => window.__bataille.etat().trait === 2, null, 3000);
  await Bob.click('#grilleCible [data-case="7"]');
  await O.jusqua(A, () => window.__bataille.etat().trait === 1, null, 3000);

  /* ---------- 4. un coup sans réponse : détecté en 5 s ---------- */
  r.geler();
  ws0 = A.__ws.ouvertes;
  await A.click('#grilleCible [data-case="6"]');
  await A.waitForTimeout(200);
  c.dire(O.envoisDe(A, 'coup') >= 3 && (await tirsA()) === 1, 'L4i socket gelée : le coup part, aucun état ne revient (' + (await tirsA()) + ' tir connu)');
  await A.clock.fastForward(5200);
  await A.waitForTimeout(200);
  p = await O.panneau(A);
  c.dire(p.ouvert && /Reconnexion/.test(p.titre), 'L4j 5 s sans état après un coup : « ' + (p.ouvert ? p.titre : 'aucun panneau') + ' »');
  await A.clock.fastForward(1100);
  const repris2 = await O.jusqua(A, () => document.getElementById('panneau').hidden && window.__bataille.etat().phase === 'bataille', null, 4000);
  const e1 = await O.etat(A);
  c.dire(repris2 && e1.trait === 1 && (await tirsA()) === 1,
    'L4k reprise : le coup perdu n’a pas été joué, Alice garde le trait (trait ' + e1.trait + ', ' + (await tirsA()) + ' tir)');
  await A.click('#grilleCible [data-case="6"]');
  const rejoue = await O.jusqua(A, () => window.__bataille.etat().tirs[1][6] !== 0, null, 3000);
  c.dire(rejoue, 'L4l le coup rejoué passe : ' + (await tirsA()) + ' tirs');

  c.dire(err.length === 0, 'L4m aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
