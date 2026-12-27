/*
 * Bataille navale — point 5 : le lien d'invitation (?salon=CODE).
 *   - le paramètre est retiré de l'adresse une fois suivi ; un rechargement ne
 *     rejoint pas une seconde fois ;
 *   - une partie en cours dans un AUTRE salon : confirmation avant de la quitter
 *     (avant : le lien l'emportait sans rien demander) ;
 *   - salon expiré, complet, d'un autre jeu : message clair.
 *
 *   node jeux-qualite/tests/bataille/arbitrages-p5.js      (port 3913)
 *
 * Serveur SIMULÉ du protocole 2.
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
  const n = (type) => srv.de(type).length;
  const boutons = (p) => p.evaluate(() => Array.prototype.filter.call(document.querySelectorAll('#panneau .panneau-actions button'), (b) => !b.hidden).map((b) => b.textContent.trim()));
  const adresse = (p) => p.evaluate(() => location.pathname + location.search + location.hash);

  /* ---------- 1. lien suivi, paramètre retiré, pas de second « rejoindre » ---------- */
  const Hote = await O.ouvrir(nav, URL, null, err);
  const X = await O.creerSalon(Hote);
  const r0 = n('rejoindre');
  const Inv = await O.ouvrir(nav, URL + '?salon=' + X + '&x=1#h', null, err);
  await O.jusqua(Inv, () => document.getElementById('panneau').hidden);
  const adr = await adresse(Inv);
  c.dire(n('rejoindre') === r0 + 1 && (await O.codeMemorise(Inv)) === X && adr === '/bataille/?x=1#h',
    'P5a lien suivi : ' + (n('rejoindre') - r0) + ' rejoindre, place ' + (await O.codeMemorise(Inv)) + ', adresse devenue « ' + adr + ' »');
  const p0 = n('reprendre');
  await Inv.reload();
  await O.jusqua(Inv, () => window.__bataille && document.getElementById('panneau').hidden);
  await Inv.waitForTimeout(300);
  c.dire(n('rejoindre') === r0 + 1 && n('reprendre') === p0 + 1,
    'P5b rechargement : ' + (n('rejoindre') - r0 - 1) + ' rejoindre de plus, ' + (n('reprendre') - p0) + ' reprise');

  /* ---------- 2. partie en cours ailleurs : confirmation ---------- */
  const ctx = await nav.newContext();
  const J = await O.ouvrir(nav, URL, null, err, ctx);
  const Y = await O.creerSalon(J);
  const Adv = await O.ouvrir(nav, URL, null, err);
  await O.rejoindreSalon(Adv, Y);
  const Autre = await O.ouvrir(nav, URL, null, err);
  const Z = await O.creerSalon(Autre);
  await J.close();
  await Adv.waitForTimeout(300);

  const r1 = n('rejoindre'), p1 = n('reprendre');
  let J2 = await O.ouvrir(nav, URL + '?salon=' + Z, null, err, ctx);
  await J2.waitForTimeout(800);
  let pan = await O.panneau(J2), b = await boutons(J2);
  c.dire(pan.ouvert && /partie est en cours/i.test(pan.titre) && n('rejoindre') === r1 && n('reprendre') === p1,
    'P5c lien vers ' + Z + ' avec une partie en cours dans ' + Y + ' : « ' + pan.titre + ' » / « ' + pan.texte + ' » ' + JSON.stringify(b) +
    ' ; envoyés avant réponse : ' + (n('rejoindre') - r1) + ' rejoindre, ' + (n('reprendre') - p1) + ' reprendre');
  c.dire((await adresse(J2)) === '/bataille/', 'P5d le paramètre est déjà retiré pendant la question : « ' + (await adresse(J2)) + ' »');
  await J2.getByRole('button', { name: 'Reprendre ma partie' }).click();
  await O.jusqua(J2, () => document.getElementById('panneau').hidden);
  c.dire(n('rejoindre') === r1 && n('reprendre') === p1 + 1 && (await O.codeMemorise(J2)) === Y && srv.salons.get(Z).joueurs.length === 1,
    'P5e « Reprendre ma partie » : ' + (n('reprendre') - p1) + ' reprise, ' + (n('rejoindre') - r1) + ' rejoindre, place ' + (await O.codeMemorise(J2)));
  await J2.close();

  const q2 = n('quitter');
  J2 = await O.ouvrir(nav, URL + '?salon=' + Z, null, err, ctx);
  await O.jusqua(J2, () => /partie est en cours/i.test(document.getElementById('panTitre').textContent));
  await J2.getByRole('button', { name: 'Rejoindre ' + Z }).click();
  await O.jusqua(J2, () => document.getElementById('panneau').hidden);
  await J2.waitForTimeout(500);
  const placesY = srv.salons.get(Y) ? srv.salons.get(Y).joueurs.map((j) => j.place) : [];
  c.dire(n('rejoindre') === r1 + 1 && (await O.codeMemorise(J2)) === Z && n('quitter') === q2 + 1 && placesY.join() === '2',
    'P5f « Rejoindre ' + Z + ' » : place ' + (await O.codeMemorise(J2)) + ', ancienne place rendue (' + (n('quitter') - q2) + ' quitter), salon ' + Y + ' : places ' + JSON.stringify(placesY));

  /* ---------- 3. messages clairs ---------- */
  const essai = async (code, nom) => {
    const P = await O.ouvrir(nav, URL + '?salon=' + code, null, err);
    await O.jusqua(P, () => /Jouer à distance/.test(document.getElementById('panTitre').textContent));
    const r = await O.panneau(P);
    return r.titre + ' / ' + r.texte;
  };
  srv.salonTout('PLEIN2').joueurs.push({ place: 1, nom: 'a', jeton: 'x', conn: null }, { place: 2, nom: 'b', jeton: 'y', conn: null });
  srv.salonTout('MORP23', '10', 'morpion');
  const inconnu = await essai('QQQQ22');
  c.dire(/n’existe plus/.test(inconnu) && /QQQQ22/.test(inconnu), 'P5g salon expiré ou inconnu : « ' + inconnu + ' »');
  const plein = await essai('PLEIN2');
  c.dire(/complet/.test(plein) && /PLEIN2/.test(plein), 'P5h salon complet : « ' + plein + ' »');
  const autre = await essai('MORP23');
  c.dire(/autre jeu/.test(autre) && /Morpion/.test(autre), 'P5i salon d’un autre jeu : « ' + autre + ' »');

  /* ---------- 4. lien refusé avec une partie en cours : elle reprend ---------- */
  const p4 = n('reprendre');
  const J3 = await O.ouvrir(nav, URL + '?salon=QQQQ22', null, err, ctx);
  await O.jusqua(J3, () => /partie est en cours/i.test(document.getElementById('panTitre').textContent));
  await J3.getByRole('button', { name: 'Rejoindre QQQQ22' }).click();
  await O.jusqua(J3, () => /attente|Reprise/i.test(document.getElementById('panTitre').textContent) || document.getElementById('panneau').hidden);
  await J3.waitForTimeout(500);
  pan = await O.panneau(J3);
  c.dire(n('reprendre') === p4 + 1 && (await O.codeMemorise(J3)) === Z,
    'P5j lien refusé alors qu’une partie est en cours : elle reprend (' + (n('reprendre') - p4) + ' reprise, place ' + (await O.codeMemorise(J3)) + ', « ' + pan.titre + ' »)');
  c.dire(err.length === 0, 'P5k aucune erreur de script : ' + JSON.stringify(err.slice(0, 3)));
});
