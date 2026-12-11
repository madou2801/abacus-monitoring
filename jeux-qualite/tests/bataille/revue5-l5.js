/*
 * Bataille navale — L5 : lien d'invitation /bataille/?salon=CODE et bouton
 * « Inviter » du panneau d'attente.
 *
 *   JEUX_ESSAI_PORT=3911 node jeux-qualite/tests/bataille/revue5-l5.js
 *
 * Demande un serveur de jeu à l'écoute sur JEUX_ESSAI_PORT.
 */
const O = require('./revue5-outils');

O.executer(async (nav, c) => {
  const err = [];
  const B = O.adresse(O.PORT);
  const ORIGINE = 'http://127.0.0.1:' + O.PORT;
  const adresseDe = (page) => page.evaluate(() => location.pathname + location.search);

  /* ---------- 1. bouton « Inviter » : copie du lien ---------- */
  const ctxA = await nav.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  await ctxA.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); } catch (e) {} });
  const A = await O.ouvrir(nav, B, null, err, ctxA);
  const code = await O.creerSalon(A);
  const bouton = await A.evaluate(() => {
    const b = document.getElementById('btnInviter');
    return b && b.offsetParent ? { texte: b.textContent, h: Math.round(b.getBoundingClientRect().height) } : null;
  });
  c.dire(!!bouton && bouton.texte === 'Inviter', 'L5a bouton « Inviter » dans le panneau d’attente : ' + JSON.stringify(bouton));
  let presse = null, dit = null;
  if (bouton) {
    await A.click('#btnInviter');
    await O.jusqua(A, () => document.getElementById('inviteDit').textContent !== '', null, 2000);
    dit = await A.evaluate(() => document.getElementById('inviteDit').textContent);
    presse = await A.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  }
  c.dire(dit === 'Lien copié' && presse === ORIGINE + '/bataille/?salon=' + code,
    'L5b sans partage système : « ' + dit + ' », presse-papiers = ' + presse);

  /* ---------- 2. bouton « Inviter » : partage du système ---------- */
  const ctxS = await nav.newContext();
  await ctxS.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'share', { configurable: true,
      value: function (d) { window.__partage = d; return Promise.resolve(); } });
  });
  const S = await O.ouvrir(nav, B, null, err, ctxS);
  const codeS = await O.creerSalon(S);
  if (await S.evaluate(() => !!document.getElementById('btnInviter'))) await S.click('#btnInviter');
  const partage = await S.evaluate(() => window.__partage || null);
  c.dire(!!partage && partage.url === ORIGINE + '/bataille/?salon=' + codeS && !!partage.title && !!partage.text,
    'L5c avec navigator.share : ' + JSON.stringify(partage));

  /* ---------- 3. le lien fait entrer dans le salon ---------- */
  const ctxB = await nav.newContext();
  let Bob = await O.ouvrir(nav, B + '?salon=' + code, null, err, ctxB);
  await O.jusqua(Bob, () => window.__bataille.etat().mode === 'ligne' && document.getElementById('panneau').hidden, null, 4000);
  await O.jusqua(A, () => document.getElementById('panneau').hidden, null, 3000);
  const eB = await O.etat(Bob);
  c.dire(eB.mode === 'ligne' && eB.phase === 'placement' && (await O.codeMemorise(Bob)) === code && !(await O.panneau(A)).ouvert,
    'L5d Bob suit le lien : mode ' + eB.mode + ', salon ' + (await O.codeMemorise(Bob)) + ', la partie commence chez Alice');
  c.dire((await adresseDe(Bob)) === '/bataille/', 'L5e le paramètre est retiré de l’adresse : ' + (await adresseDe(Bob)));
  c.dire(O.envoisDe(Bob, 'rejoindre') === 1, 'L5f un seul message rejoindre : ' + O.envoisDe(Bob, 'rejoindre'));

  /* Rechargement : reprise de la place, pas une seconde entrée. */
  await Bob.close();
  Bob = await O.ouvrir(nav, B, null, err, ctxB);
  await O.jusqua(Bob, () => window.__bataille.etat().mode === 'ligne' && document.getElementById('panneau').hidden, null, 4000);
  c.dire(O.envoisDe(Bob, 'rejoindre') === 0 && O.envoisDe(Bob, 'reprendre') === 1 && (await O.etat(Bob)).phase === 'placement',
    'L5g au rechargement : ' + O.envoisDe(Bob, 'rejoindre') + ' rejoindre, ' + O.envoisDe(Bob, 'reprendre') + ' reprendre, phase ' + (await O.etat(Bob)).phase);

  /* ---------- 4. son propre lien : reprise, pas d'entrée contre soi-même ---------- */
  const S2 = await O.ouvrir(nav, B + '?salon=' + codeS, null, err, ctxS);
  await O.jusqua(S2, () => /attente/i.test(document.getElementById('panTitre').textContent) && !document.getElementById('panneau').hidden, null, 4000);
  const pS2 = await O.panneau(S2);
  c.dire(O.envoisDe(S2, 'rejoindre') === 0 && O.envoisDe(S2, 'reprendre') === 1 && /attente/i.test(pS2.titre) &&
    (await adresseDe(S2)) === '/bataille/',
    'L5h le créateur ouvre son propre lien : ' + O.envoisDe(S2, 'reprendre') + ' reprendre, « ' + pS2.titre + ' », adresse ' + (await adresseDe(S2)));

  /* ---------- 5. lien vers un salon inconnu ---------- */
  const X = await O.ouvrir(nav, B + '?salon=ZZZ8&x=1', null, err);
  await O.jusqua(X, () => /distance/i.test(document.getElementById('panTitre').textContent), null, 4000);
  const pX = await O.panneau(X);
  c.dire(pX.ouvert && /Jouer à distance/.test(pX.titre) && /Aucun salon|n’existe plus/.test(pX.texte) && (await adresseDe(X)) === '/bataille/?x=1',
    'L5i code inconnu : « ' + pX.titre + ' » — ' + pX.texte + ' ; adresse ' + (await adresseDe(X)));

  /* ---------- 6. lien suivi alors qu'une autre partie est mémorisée ---------- */
  const ctxC = await nav.newContext();
  let Carol = await O.ouvrir(nav, B, null, err, ctxC);
  const codeC = await O.creerSalon(Carol);
  const Dave = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Dave, codeC);
  await O.jusqua(Carol, () => document.getElementById('panneau').hidden);
  /* a) lien refusé : la partie mémorisée reprend, la place n'est pas perdue */
  await Carol.close();
  Carol = await O.ouvrir(nav, B + '?salon=ZZZ7', null, err, ctxC);
  /* Arbitrage du propriétaire (point 5) : une confirmation précède le départ. */
  await Carol.getByRole('button', { name: 'Rejoindre ZZZ7' }).click();
  await O.jusqua(Carol, () => window.__bataille.etat().mode === 'ligne' && document.getElementById('panneau').hidden, null, 4000);
  c.dire((await O.codeMemorise(Carol)) === codeC && (await O.etat(Carol)).phase === 'placement' && !(await O.panneau(Carol)).ouvert,
    'L5j lien refusé pendant une autre partie : la partie ' + codeC + ' reprend (salon mémorisé ' + (await O.codeMemorise(Carol)) + ')');
  /* b) lien accepté : entrée dans le nouveau salon, ancienne place rendue */
  await Carol.close();
  await O.jusqua(Dave, () => !document.getElementById('panneau').hidden, null, 3000);
  Carol = await O.ouvrir(nav, B + '?salon=' + codeS, null, err, ctxC);
  await Carol.getByRole('button', { name: 'Rejoindre ' + codeS }).click();
  await O.jusqua(Carol, () => window.__bataille.etat().mode === 'ligne' && document.getElementById('panneau').hidden, null, 4000);
  await Carol.waitForTimeout(800);
  const Tiers = await O.ouvrir(nav, B, null, err);
  await O.rejoindreSalon(Tiers, codeC);
  c.dire((await O.codeMemorise(Carol)) === codeS && (await O.codeMemorise(Tiers)) === codeC && !(await O.panneau(Tiers)).ouvert,
    'L5k lien accepté pendant une autre partie : Carol est dans ' + (await O.codeMemorise(Carol)) +
    ', son ancienne place dans ' + codeC + ' est libre (un tiers y entre : ' + ((await O.codeMemorise(Tiers)) === codeC) + ')');

  c.dire(err.length === 0, 'L5l aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
